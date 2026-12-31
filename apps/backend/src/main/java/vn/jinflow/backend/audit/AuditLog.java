package vn.jinflow.backend.audit;

import java.time.OffsetDateTime;
import java.util.UUID;

import org.slf4j.MDC;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import vn.jinflow.backend.shared.PageResult;
import vn.jinflow.backend.tenant.TenantContext;

/** Append-only from the application. Callers check the actor's permission before querying. */
@Repository
public class AuditLog {
    public enum Action {
        PLATFORM_ADMIN_BOOTSTRAPPED, WORKSPACE_CREATED, WORKSPACE_SUSPENDED, WORKSPACE_ACTIVATED,
        INVITATION_CREATED, INVITATION_CANCELLED, INVITATION_ACCEPTED,
        MEMBER_ROLES_CHANGED, MEMBER_REVOKED, PASSWORD_RESET_ISSUED, PASSWORD_RESET_COMPLETED, PASSWORD_CHANGED,
        DEPARTMENT_CREATED, DEPARTMENT_CHANGED, DEPARTMENT_ARCHIVED,
        POSITION_CREATED, POSITION_CHANGED, POSITION_ARCHIVED,
        ASSIGNMENT_CHANGED, ASSIGNMENT_CANCELLED, DELEGATION_CREATED, DELEGATION_REVOKED,
        REQUEST_SUBMITTED, REQUEST_RESUBMITTED, REQUEST_APPROVED, REQUEST_RETURNED, REQUEST_REJECTED,
        REQUEST_SENT_BACK, REQUEST_WITHDRAWN, REQUEST_REROUTED, REQUEST_REASSIGNED,
        REQUEST_ESCALATED,
        REQUEST_TYPE_CREATED, REQUEST_TYPE_PUBLISHED, REQUEST_TYPE_ARCHIVED, REQUEST_TYPE_RESTORED,
        LEAVE_POLICY_CHANGED, LEAVE_RULES_CHANGED, LEAVE_RULES_CANCELLED, LEAVE_ENTITLEMENT_CHANGED,
        LEAVE_EMPLOYMENT_CHANGED
    }

    /**
     * {@code relatedName} is whom a delegate acted for, or who received a reassigned request. {@code actorName} is null
     * for what the system did by itself.
     */
    public record Entry(long id, OffsetDateTime occurredAt, String actorName, String action, String targetLabel,
            String detail, String relatedName) {}

    private final JdbcClient jdbc;

    AuditLog(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Joins the transaction of the audited command, so both commit or roll back together. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void record(UUID tenantId, UUID actorId, Action action, UUID targetId, String detail) {
        record(tenantId, actorId, action, targetId, detail, null);
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void record(UUID tenantId, UUID actorId, Action action, UUID targetId, String detail,
            UUID relatedMembershipId) {
        jdbc.sql("""
                insert into audit_event (tenant_id, actor_id, action, target_id, detail, correlation_id, related_id)
                values (:tenant, :actor, :action, :target, :detail, :correlation, :related)
                """)
                .param("tenant", tenantId).param("actor", actorId).param("action", action.name())
                .param("target", targetId).param("detail", detail).param("correlation", MDC.get("correlation_id"))
                .param("related", relatedMembershipId)
                .update();
    }

    @Transactional(readOnly = true)
    public PageResult<Entry> page(TenantContext context, int page) {
        UUID tenant = TenantContext.require(context).tenantId();
        // Target joins repeat the tenant predicate, so an ID from elsewhere never resolves to a name.
        var items = jdbc.sql("""
                select e.id, e.occurred_at, actor.display_name as actor_name, e.action,
                       coalesce(target.display_name, i.email) as target_label, e.detail,
                       related.display_name as related_name
                from audit_event e
                left join user_account actor on actor.id = e.actor_id
                left join membership m on m.tenant_id = e.tenant_id and m.id = e.target_id
                left join user_account target on target.id = m.account_id
                left join invitation i on i.tenant_id = e.tenant_id and i.id = e.target_id
                left join membership rm on rm.tenant_id = e.tenant_id and rm.id = e.related_id
                left join user_account related on related.id = rm.account_id
                where e.tenant_id = :tenant
                order by e.id desc limit :limit offset :offset
                """)
                .param("tenant", tenant).param("limit", PageResult.SIZE).param("offset", PageResult.offset(page))
                .query(Entry.class).list();
        long total = jdbc.sql("select count(*) from audit_event where tenant_id = :tenant")
                .param("tenant", tenant).query(Long.class).single();
        return PageResult.of(items, page, total);
    }
}
