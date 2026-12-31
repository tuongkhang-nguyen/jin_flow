package vn.jinflow.backend.identity;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import vn.jinflow.backend.audit.AuditLog;
import vn.jinflow.backend.shared.DomainException;
import vn.jinflow.backend.shared.PageResult;
import vn.jinflow.backend.tenant.TenantContext;
import vn.jinflow.backend.workspace.Workspaces;

@Service
public class Memberships {
    public record MyWorkspace(UUID id, String name, List<String> roles, Set<Permission> permissions) {}

    public record Member(UUID id, String displayName, String email, List<String> roles, String status) {}

    private final JdbcClient jdbc;
    private final Workspaces workspaces;
    private final WorkspaceRoles roles;
    private final AuditLog audit;
    private final ApplicationEventPublisher events;

    Memberships(JdbcClient jdbc, Workspaces workspaces, WorkspaceRoles roles, AuditLog audit,
            ApplicationEventPublisher events) {
        this.jdbc = jdbc;
        this.workspaces = workspaces;
        this.roles = roles;
        this.audit = audit;
        this.events = events;
    }

    /**
     * The only source of tenant context for a request. The workspace ID is a selector, not a proof.
     * Unknown, suspended and foreign workspaces are indistinguishable.
     */
    public WorkspaceActor resolve(UUID accountId, UUID workspaceId) {
        record Row(UUID id, Map<Permission, Set<Scope>> permissions) {}
        var row = jdbc.sql("select m.id, " + WorkspaceRoles.GRANTED + """
                from membership m join workspace w on w.id = m.tenant_id
                where m.tenant_id = :tenant and m.account_id = :account
                    and m.status = 'ACTIVE' and w.status = 'ACTIVE'
                """).param("tenant", workspaceId).param("account", accountId)
                .query((rs, n) -> new Row(rs.getObject("id", UUID.class), permissions(rs)))
                .optional().orElseThrow(DomainException::notFound);
        return new WorkspaceActor(new TenantContext(workspaceId), accountId, row.id(), row.permissions());
    }

    /** Takes the workspace lock first, so the grants checked here cannot change before commit. */
    @Transactional(propagation = Propagation.MANDATORY)
    public WorkspaceActor resolveForUpdate(UUID accountId, UUID workspaceId) {
        // Checked before locking too, so outsiders cannot hold another tenant's lock.
        resolve(accountId, workspaceId);
        workspaces.lock(workspaceId);
        return resolve(accountId, workspaceId);
    }

    List<MyWorkspace> listMine(UUID accountId) {
        return jdbc.sql("select w.id, w.name, " + WorkspaceRoles.GRANTED + """
                from membership m join workspace w on w.id = m.tenant_id
                where m.account_id = :account and m.status = 'ACTIVE' and w.status = 'ACTIVE'
                order by w.name, w.id
                """).param("account", accountId)
                .query((rs, n) -> new MyWorkspace(rs.getObject("id", UUID.class), rs.getString("name"),
                        textArray(rs.getArray("roles")), WorkspaceRoles.usable(permissions(rs)))).list();
    }

    @Transactional(readOnly = true)
    public PageResult<Member> page(UUID accountId, UUID workspaceId, int page) {
        UUID tenant = resolve(accountId, workspaceId).require(Permission.MEMBER_READ).context().tenantId();
        var items = jdbc.sql("select m.id, a.display_name, a.email, m.status, " + WorkspaceRoles.GRANTED + """
                from membership m join user_account a on a.id = m.account_id
                where m.tenant_id = :tenant
                order by m.status, a.display_name, m.id limit :limit offset :offset
                """).param("tenant", tenant).param("limit", PageResult.SIZE).param("offset", PageResult.offset(page))
                .query((rs, n) -> new Member(rs.getObject("id", UUID.class), rs.getString("display_name"),
                        rs.getString("email"), textArray(rs.getArray("roles")), rs.getString("status"))).list();
        long total = jdbc.sql("select count(*) from membership where tenant_id = :tenant")
                .param("tenant", tenant).query(Long.class).single();
        return PageResult.of(items, page, total);
    }

    @Transactional
    public void changeRoles(UUID accountId, UUID workspaceId, UUID membershipId, Set<Role> granted) {
        var actor = resolveForUpdate(accountId, workspaceId).require(Permission.ROLE_ASSIGN);
        UUID tenant = actor.context().tenantId();
        boolean active = jdbc.sql("""
                select exists (select 1 from membership
                    where tenant_id = :tenant and id = :id and status = 'ACTIVE')
                """).param("tenant", tenant).param("id", membershipId).query(Boolean.class).single();
        if (!active) {
            throw DomainException.notFound();
        }
        roles.replace(tenant, membershipId, granted);
        finish(actor, membershipId, AuditLog.Action.MEMBER_ROLES_CHANGED, Role.describe(granted));
    }

    @Transactional
    public void revoke(UUID accountId, UUID workspaceId, UUID membershipId) {
        var actor = resolveForUpdate(accountId, workspaceId).require(Permission.MEMBER_MANAGE);
        int changed = jdbc.sql("""
                update membership set status = 'REVOKED'
                where tenant_id = :tenant and id = :id and status = 'ACTIVE'
                """).param("tenant", actor.context().tenantId()).param("id", membershipId).update();
        if (changed == 0) {
            throw DomainException.notFound();
        }
        roles.replace(actor.context().tenantId(), membershipId, Set.of());
        finish(actor, membershipId, AuditLog.Action.MEMBER_REVOKED, null);
        events.publishEvent(new MembershipRevoked(actor.context().tenantId(), membershipId, accountId));
    }

    /** Called with the workspace locked. A returning member keeps the same membership ID. */
    UUID activate(UUID tenantId, UUID accountId, Set<Role> granted) {
        boolean returning = jdbc.sql("""
                select exists (select 1 from membership
                    where tenant_id = :tenant and account_id = :account and status = 'REVOKED')
                """).param("tenant", tenantId).param("account", accountId).query(Boolean.class).single();
        UUID id = jdbc.sql("""
                insert into membership (id, tenant_id, account_id) values (:id, :tenant, :account)
                on conflict (tenant_id, account_id) do update set status = 'ACTIVE'
                returning id
                """).param("id", UUID.randomUUID()).param("tenant", tenantId).param("account", accountId)
                .query(UUID.class).single();
        roles.replace(tenantId, id, granted);
        if (returning) {
            events.publishEvent(new MembershipRestored(tenantId, id));
        }
        return id;
    }

    boolean hasActiveMember(UUID tenantId, String email) {
        return jdbc.sql("""
                select exists (select 1 from membership m join user_account a on a.id = m.account_id
                    where m.tenant_id = :tenant and m.status = 'ACTIVE' and a.email = :email)
                """).param("tenant", tenantId).param("email", email).query(Boolean.class).single();
    }

    boolean hasAdmin(UUID tenantId) {
        return roles.hasAdmin(tenantId);
    }

    private void finish(WorkspaceActor actor, UUID membershipId, AuditLog.Action action, String detail) {
        if (!hasAdmin(actor.context().tenantId())) {
            throw DomainException.conflict("LAST_ADMIN");
        }
        audit.record(actor.context().tenantId(), actor.accountId(), action, membershipId, detail);
    }

    private static Map<Permission, Set<Scope>> permissions(ResultSet rs) throws SQLException {
        return WorkspaceRoles.effective(textArray(rs.getArray("roles")), textArray(rs.getArray("permissions")));
    }

    static List<String> textArray(java.sql.Array array) throws SQLException {
        return List.of((String[]) array.getArray());
    }
}
