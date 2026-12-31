package vn.jinflow.backend.identity;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import vn.jinflow.backend.audit.AuditLog;
import vn.jinflow.backend.shared.DomainException;
import vn.jinflow.backend.workspace.Workspaces;

/** One-time invitation links. The administrator hands over the link; no password is ever shared. */
@Service
public class Invitations {
    public record Issued(UUID id, String token, OffsetDateTime expiresAt) {}

    public record Pending(UUID id, String email, List<String> roles, OffsetDateTime expiresAt, boolean expired) {}

    public record Preview(String workspaceName, String email, boolean accountExists) {}

    private record Open(UUID id, UUID tenantId, String email, List<String> roles, String workspaceName) {}

    private static final String PROMISED = """
            array(select r.code from invitation_role p
                  join workspace_role r on r.tenant_id = p.tenant_id and r.id = p.role_id
                  where p.tenant_id = i.tenant_id and p.invitation_id = i.id order by r.code) as roles
            """;

    private final JdbcClient jdbc;
    private final Accounts accounts;
    private final Passwords passwords;
    private final Memberships memberships;
    private final WorkspaceRoles workspaceRoles;
    private final Workspaces workspaces;
    private final AuditLog audit;
    private final TransactionTemplate transaction;

    Invitations(JdbcClient jdbc, Accounts accounts, Passwords passwords, Memberships memberships,
            WorkspaceRoles workspaceRoles, Workspaces workspaces, AuditLog audit, TransactionTemplate transaction) {
        this.jdbc = jdbc;
        this.accounts = accounts;
        this.passwords = passwords;
        this.memberships = memberships;
        this.workspaceRoles = workspaceRoles;
        this.workspaces = workspaces;
        this.audit = audit;
        this.transaction = transaction;
    }

    @Transactional
    public Issued invite(UUID accountId, UUID workspaceId, String email, Set<Role> roles) {
        var actor = memberships.resolveForUpdate(accountId, workspaceId).require(Permission.MEMBER_MANAGE);
        if (!roles.isEmpty()) {
            actor.require(Permission.ROLE_ASSIGN);
        }
        return issue(actor.context().tenantId(), accountId, email, roles);
    }

    /**
     * Platform use case, only while a workspace has no administrator. Otherwise a platform
     * administrator could enter a running workspace by inviting themselves.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public Issued inviteFirstAdmin(UUID actorId, UUID workspaceId, String email) {
        if (workspaces.lock(workspaceId).status() != Workspaces.Status.ACTIVE) {
            throw DomainException.conflict("WORKSPACE_SUSPENDED");
        }
        if (memberships.hasAdmin(workspaceId)) {
            throw DomainException.conflict("ADMIN_EXISTS");
        }
        return issue(workspaceId, actorId, email, Set.of(Role.TENANT_ADMIN));
    }

    @Transactional(readOnly = true)
    public List<Pending> listPending(UUID accountId, UUID workspaceId) {
        var actor = memberships.resolve(accountId, workspaceId).require(Permission.MEMBER_MANAGE);
        return jdbc.sql("select i.id, i.email, i.expires_at, i.expires_at <= now() as expired, " + PROMISED + """
                from invitation i
                where i.tenant_id = :tenant and i.status = 'PENDING' order by i.created_at desc, i.id limit 200
                """).param("tenant", actor.context().tenantId())
                .query((rs, n) -> new Pending(rs.getObject("id", UUID.class), rs.getString("email"),
                        Memberships.textArray(rs.getArray("roles")),
                        rs.getObject("expires_at", OffsetDateTime.class), rs.getBoolean("expired"))).list();
    }

    @Transactional
    public void cancel(UUID accountId, UUID workspaceId, UUID invitationId) {
        var actor = memberships.resolveForUpdate(accountId, workspaceId).require(Permission.MEMBER_MANAGE);
        int changed = jdbc.sql("""
                update invitation set status = 'CANCELLED'
                where tenant_id = :tenant and id = :id and status = 'PENDING'
                """).param("tenant", actor.context().tenantId()).param("id", invitationId).update();
        if (changed == 0) {
            throw DomainException.notFound();
        }
        audit.record(actor.context().tenantId(), accountId, AuditLog.Action.INVITATION_CANCELLED, invitationId, null);
    }

    Preview preview(String token) {
        var invitation = open(token);
        return new Preview(invitation.workspaceName(), invitation.email(),
                accounts.findByEmail(invitation.email()).isPresent());
    }

    /** An existing account proves itself with its own password. Password hashing stays outside the transaction. */
    Account accept(String token, String displayName, String password) {
        var invitation = open(token);
        var existing = accounts.findByEmail(invitation.email())
                .map(account -> accounts.authenticate(account.email(), password));
        if (existing.isEmpty() && (displayName == null || displayName.isBlank())) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "DISPLAY_NAME_REQUIRED");
        }
        String hash = existing.isPresent() ? null : passwords.hash(password);
        return transaction.execute(status -> {
            // Same lock order as every workspace command, then the invitation is read again.
            workspaces.lock(invitation.tenantId());
            var current = open(token);
            var account = existing.orElseGet(() -> accounts.create(current.email(), displayName, hash, false));
            UUID membership = memberships.activate(current.tenantId(), account.id(), Role.parse(current.roles()));
            jdbc.sql("update invitation set status = 'ACCEPTED' where tenant_id = :tenant and id = :id")
                    .param("tenant", current.tenantId()).param("id", current.id()).update();
            audit.record(current.tenantId(), account.id(), AuditLog.Action.INVITATION_ACCEPTED, membership,
                    String.join(",", current.roles()));
            return account;
        });
    }

    private Issued issue(UUID tenantId, UUID actorId, String rawEmail, Set<Role> roles) {
        String email = Accounts.normalize(rawEmail);
        if (memberships.hasActiveMember(tenantId, email)) {
            throw DomainException.conflict("ALREADY_MEMBER");
        }
        // A new link replaces the previous one for the same person.
        jdbc.sql("""
                update invitation set status = 'CANCELLED'
                where tenant_id = :tenant and email = :email and status = 'PENDING'
                """).param("tenant", tenantId).param("email", email).update();
        String token = OneTimeToken.create();
        var id = UUID.randomUUID();
        var expiresAt = jdbc.sql("""
                insert into invitation (id, tenant_id, email, token_hash, expires_at, created_by)
                values (:id, :tenant, :email, :hash, now() + interval '7 days', :actor) returning expires_at
                """).param("id", id).param("tenant", tenantId).param("email", email)
                .param("hash", OneTimeToken.hash(token)).param("actor", actorId)
                .query(OffsetDateTime.class).single();
        workspaceRoles.promise(tenantId, id, roles);
        audit.record(tenantId, actorId, AuditLog.Action.INVITATION_CREATED, id, Role.describe(roles));
        return new Issued(id, token, expiresAt);
    }

    private Open open(String token) {
        return jdbc.sql("select i.id, i.tenant_id, i.email, w.name, " + PROMISED + """
                from invitation i
                join workspace w on w.id = i.tenant_id
                where i.token_hash = :hash and i.status = 'PENDING' and i.expires_at > now() and w.status = 'ACTIVE'
                """).param("hash", OneTimeToken.hash(token))
                .query((rs, n) -> new Open(rs.getObject("id", UUID.class), rs.getObject("tenant_id", UUID.class),
                        rs.getString("email"), Memberships.textArray(rs.getArray("roles")), rs.getString("name")))
                .optional().orElseThrow(() -> new DomainException(HttpStatus.NOT_FOUND, "LINK_INVALID"));
    }
}
