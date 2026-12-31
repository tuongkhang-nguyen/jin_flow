package vn.jinflow.backend.workflow;

import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import vn.jinflow.backend.identity.Memberships;
import vn.jinflow.backend.identity.Permission;
import vn.jinflow.backend.identity.WorkspaceActor;
import vn.jinflow.backend.identity.WorkspaceRoles;
import vn.jinflow.backend.organization.BusinessDate;
import vn.jinflow.backend.organization.Delegations;
import vn.jinflow.backend.organization.RequestType;
import vn.jinflow.backend.shared.PageResult;
import vn.jinflow.backend.tenant.TenantContext;

/**
 * Tells people inside JinFlow what the current state of a request means for them. Rows carry no request content,
 * and reading filters by the rights a person has now.
 */
@Service
class Notifications {
    /**
     * {@code DUE_SOON} and {@code OVERDUE} take the place of {@code APPROVAL_NEEDED}. {@code UNATTENDED} tells
     * administrators that a deadline passed and nobody could take over.
     */
    enum Kind { APPROVAL_NEEDED, DUE_SOON, OVERDUE, BLOCKED, UNATTENDED, INFORMED, RETURNED, APPROVED, REJECTED }

    record Item(UUID requestId, Kind kind, RequestType requestType, int number, OffsetDateTime createdAt,
            boolean read) {}

    private static final String VISIBLE = """
            from notification n
            join approval_request r on r.tenant_id = n.tenant_id and r.id = n.request_id
            where n.tenant_id = :tenant and n.member_id = :member and case n.kind
                when 'BLOCKED' then :unblocks
                when 'UNATTENDED' then :unblocks and exists (select 1 from approval_slot s
                    where s.tenant_id = r.tenant_id and s.request_id = r.id and not s.decided and s.overdue)
                else n.kind not in ('APPROVAL_NEEDED', 'DUE_SOON', 'OVERDUE') or exists (
                    select 1 from approval_slot s
                    where s.tenant_id = r.tenant_id and s.request_id = r.id and not s.decided
                        and (s.approver_id = :member or (r.request_type, s.approver_id) in (:approvers))) end
            """;

    private final JdbcClient jdbc;
    private final Memberships memberships;
    private final WorkspaceRoles roles;
    private final Delegations delegations;

    Notifications(JdbcClient jdbc, Memberships memberships, WorkspaceRoles roles, Delegations delegations) {
        this.jdbc = jdbc;
        this.memberships = memberships;
        this.roles = roles;
        this.delegations = delegations;
    }

    /**
     * Joins the command that changed the request. Within the same step, people who are still concerned keep their
     * notification, so it does not turn unread again when a colleague decides.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    void replace(TenantContext context, UUID requestId, RequestType type, UUID requester, Approvals.Status status,
            List<UUID> approvers, boolean blocked, boolean moved) {
        UUID tenant = context.tenantId();
        var wanted = new LinkedHashMap<UUID, Kind>();
        switch (status) {
            case PENDING -> {
                concerned(context, type, requester, approvers)
                        .forEach(member -> wanted.put(member, Kind.APPROVAL_NEEDED));
                if (blocked) {
                    roles.holders(tenant, Permission.REQUEST_UNBLOCK)
                            .forEach(member -> wanted.putIfAbsent(member, Kind.BLOCKED));
                }
            }
            case RETURNED, APPROVED, REJECTED -> wanted.put(requester, Kind.valueOf(status.name()));
            case WITHDRAWN -> { }
        }
        record Existing(UUID memberId, Kind kind) {}
        var existing = jdbc.sql("""
                select member_id, kind from notification where tenant_id = :tenant and request_id = :id
                """).param("tenant", tenant).param("id", requestId).query(Existing.class).list();
        for (var row : existing) {
            var next = wanted.get(row.memberId());
            boolean keep = switch (row.kind()) {
                case INFORMED -> next == null;
                case UNATTENDED -> next == null && !moved;
                case DUE_SOON, OVERDUE -> next == Kind.APPROVAL_NEEDED && !moved;
                default -> next == row.kind() && !moved;
            };
            if (!keep) {
                jdbc.sql("""
                        delete from notification
                        where tenant_id = :tenant and request_id = :id and member_id = :member
                        """).param("tenant", tenant).param("id", requestId).param("member", row.memberId()).update();
            }
        }
        add(tenant, requestId, wanted);
    }

    /** Turns the notification of the approvers unread again with a more urgent meaning. */
    @Transactional(propagation = Propagation.MANDATORY)
    void remind(TenantContext context, UUID requestId, RequestType type, UUID requester, List<UUID> soon,
            List<UUID> late, boolean unattended) {
        var urgent = new LinkedHashMap<UUID, Kind>();
        concerned(context, type, requester, soon).forEach(member -> urgent.put(member, Kind.DUE_SOON));
        concerned(context, type, requester, late).forEach(member -> urgent.put(member, Kind.OVERDUE));
        urgent.forEach((member, kind) -> jdbc.sql("""
                insert into notification (tenant_id, member_id, request_id, kind)
                values (:tenant, :member, :id, :kind)
                on conflict (tenant_id, member_id, request_id) do update
                set kind = excluded.kind, created_at = now(), read_at = null
                """).param("tenant", context.tenantId()).param("member", member).param("id", requestId)
                .param("kind", kind.name()).update());
        if (unattended) {
            // An administrator who has to decide or who already knows of a problem keeps that notification.
            roles.holders(context.tenantId(), Permission.REQUEST_UNBLOCK).forEach(member -> jdbc.sql("""
                    insert into notification (tenant_id, member_id, request_id, kind)
                    values (:tenant, :member, :id, 'UNATTENDED')
                    on conflict (tenant_id, member_id, request_id) do update
                    set kind = excluded.kind, created_at = now(), read_at = null where notification.kind = 'INFORMED'
                    """).param("tenant", context.tenantId()).param("member", member).param("id", requestId).update());
        }
    }

    /** People who also have to decide keep the notification that says so. */
    @Transactional(propagation = Propagation.MANDATORY)
    void inform(TenantContext context, UUID requestId, List<UUID> members) {
        var wanted = new LinkedHashMap<UUID, Kind>();
        members.forEach(member -> wanted.put(member, Kind.INFORMED));
        add(context.tenantId(), requestId, wanted);
    }

    /** The approvers and whoever stands in for them today. */
    private Set<UUID> concerned(TenantContext context, RequestType type, UUID requester, List<UUID> approvers) {
        var members = new LinkedHashSet<UUID>();
        for (UUID approver : approvers) {
            members.add(approver);
            delegations.delegates(context, approver, type, BusinessDate.today()).stream()
                    .filter(delegate -> !delegate.equals(requester)).forEach(members::add);
        }
        return members;
    }

    @Transactional(readOnly = true)
    PageResult<Item> page(UUID accountId, UUID workspaceId, int page) {
        var actor = memberships.resolve(accountId, workspaceId);
        var items = visible("""
                select n.request_id, n.kind, r.request_type, r.number, n.created_at, n.read_at is not null as read
                """ + VISIBLE + "order by n.created_at desc, n.request_id limit :limit offset :offset", actor)
                .param("limit", PageResult.SIZE).param("offset", PageResult.offset(page)).query(Item.class).list();
        return PageResult.of(items, page, visible("select count(*) " + VISIBLE, actor).query(Long.class).single());
    }

    @Transactional(readOnly = true)
    long unread(UUID accountId, UUID workspaceId) {
        return visible("select count(*) " + VISIBLE + " and n.read_at is null",
                memberships.resolve(accountId, workspaceId)).query(Long.class).single();
    }

    /** Only the caller's own rows. A request without one is not an error, so nothing can be learned from it. */
    @Transactional
    void markRead(UUID accountId, UUID workspaceId, UUID requestId) {
        var actor = memberships.resolve(accountId, workspaceId);
        jdbc.sql("""
                update notification set read_at = now()
                where tenant_id = :tenant and member_id = :member and read_at is null
                    and request_id = coalesce(cast(:id as uuid), request_id)
                """).param("tenant", actor.context().tenantId()).param("member", actor.membershipId())
                .param("id", requestId).update();
    }

    private JdbcClient.StatementSpec visible(String sql, WorkspaceActor actor) {
        return jdbc.sql(sql).param("tenant", actor.context().tenantId()).param("member", actor.membershipId())
                .param("approvers", delegations.approverPairs(actor.context(), actor.membershipId()))
                .param("unblocks", actor.can(Permission.REQUEST_UNBLOCK));
    }

    private void add(UUID tenant, UUID requestId, Map<UUID, Kind> members) {
        members.forEach((member, kind) -> jdbc.sql("""
                insert into notification (tenant_id, member_id, request_id, kind)
                values (:tenant, :member, :id, :kind) on conflict do nothing
                """).param("tenant", tenant).param("member", member).param("id", requestId)
                .param("kind", kind.name()).update());
    }
}
