package vn.jinflow.backend.organization;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.jinflow.backend.audit.AuditLog;
import vn.jinflow.backend.identity.MembershipRevoked;
import vn.jinflow.backend.identity.Memberships;
import vn.jinflow.backend.identity.Permission;
import vn.jinflow.backend.shared.DomainException;
import vn.jinflow.backend.tenant.TenantContext;

/** Time-limited delegation of approval work for one request type (OPEN-01). */
@Service
public class Delegations {
    static final int MAX_DAYS = 366;

    public record Delegation(UUID id, String delegator, String delegate, RequestType requestType, LocalDate startsOn,
            LocalDate endsOn) {}

    /** Someone whose approval work the delegate may do for this type. */
    public record Principal(RequestType type, UUID delegatorId) {}

    private static final String IN_FORCE = """
            from delegation g
            join membership giver on giver.tenant_id = g.tenant_id and giver.id = g.delegator_id
            join membership taker on taker.tenant_id = g.tenant_id and taker.id = g.delegate_id
            where g.tenant_id = :tenant and g.revoked_at is null and :date between g.starts_on and g.ends_on
                and giver.status = 'ACTIVE' and taker.status = 'ACTIVE'
            """;

    private final JdbcClient jdbc;
    private final Memberships memberships;
    private final Assignments assignments;
    private final RequestTypes requestTypes;
    private final AuditLog audit;

    Delegations(JdbcClient jdbc, Memberships memberships, Assignments assignments, RequestTypes requestTypes,
            AuditLog audit) {
        this.jdbc = jdbc;
        this.memberships = memberships;
        this.assignments = assignments;
        this.requestTypes = requestTypes;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public List<Delegation> given(UUID accountId, UUID workspaceId) {
        var actor = memberships.resolve(accountId, workspaceId);
        return open(actor.context().tenantId(), "g.delegator_id = :member", actor.membershipId());
    }

    @Transactional(readOnly = true)
    public List<Delegation> received(UUID accountId, UUID workspaceId) {
        var actor = memberships.resolve(accountId, workspaceId);
        return open(actor.context().tenantId(), "g.delegate_id = :member", actor.membershipId());
    }

    @Transactional(readOnly = true)
    public List<Delegation> all(UUID accountId, UUID workspaceId) {
        var actor = memberships.resolve(accountId, workspaceId).require(Permission.ORGANIZATION_READ);
        return open(actor.context().tenantId(), "cast(:member as uuid) is null", null);
    }

    /** A member delegates only their own approval work. */
    @Transactional
    public UUID create(UUID accountId, UUID workspaceId, UUID delegateId, RequestType type, LocalDate startsOn,
            LocalDate endsOn) {
        var actor = memberships.resolveForUpdate(accountId, workspaceId);
        UUID tenant = actor.context().tenantId();
        if (startsOn.isBefore(BusinessDate.today())) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "DATE_IN_PAST");
        }
        if (endsOn.isBefore(startsOn) || endsOn.isAfter(startsOn.plusDays(MAX_DAYS - 1L))) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "PERIOD_INVALID");
        }
        if (delegateId.equals(actor.membershipId())) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "SELF_DELEGATION");
        }
        assignments.requireActiveMember(tenant, delegateId);
        if (!requestTypes.available(tenant, type)) {
            throw DomainException.notFound();
        }
        boolean overlaps = jdbc.sql("""
                select exists (select 1 from delegation where tenant_id = :tenant and delegator_id = :member
                    and request_type = :type and revoked_at is null and starts_on <= :end and ends_on >= :start)
                """).param("tenant", tenant).param("member", actor.membershipId()).param("type", type.name())
                .param("start", startsOn).param("end", endsOn).query(Boolean.class).single();
        if (overlaps) {
            throw DomainException.conflict("DELEGATION_OVERLAP");
        }
        var id = UUID.randomUUID();
        jdbc.sql("""
                insert into delegation (id, tenant_id, delegator_id, delegate_id, request_type, starts_on, ends_on)
                values (:id, :tenant, :member, :delegate, :type, :start, :end)
                """).param("id", id).param("tenant", tenant).param("member", actor.membershipId())
                .param("delegate", delegateId).param("type", type.name()).param("start", startsOn)
                .param("end", endsOn).update();
        audit.record(tenant, accountId, AuditLog.Action.DELEGATION_CREATED, delegateId,
                type + "," + startsOn + "," + endsOn);
        return id;
    }

    /** By the delegator, or by someone who manages assignments. Others cannot tell that the delegation exists. */
    @Transactional
    public void revoke(UUID accountId, UUID workspaceId, UUID delegationId) {
        var actor = memberships.resolveForUpdate(accountId, workspaceId);
        boolean manager = actor.can(Permission.ASSIGNMENT_MANAGE);
        int changed = close(actor.context().tenantId(), accountId,
                "id = :id and (:manager or delegator_id = :member)", jdbc -> jdbc
                        .param("id", delegationId).param("manager", manager).param("member", actor.membershipId()));
        if (changed == 0) {
            throw DomainException.notFound();
        }
    }

    /** Joins the revoking transaction, so a member who later returns does not regain old delegations. */
    @EventListener
    public void onMembershipRevoked(MembershipRevoked event) {
        close(event.tenantId(), event.actorId(), "(delegator_id = :member or delegate_id = :member)",
                jdbc -> jdbc.param("member", event.membershipId()));
    }

    /**
     * Direct delegation only: a delegate cannot pass the right on. The caller still has to check that the
     * delegate does not decide on their own request.
     */
    @Transactional(readOnly = true)
    public boolean canActFor(TenantContext context, UUID delegateId, UUID delegatorId, RequestType type,
            LocalDate date) {
        return principals(context, delegateId, date).contains(new Principal(type, delegatorId));
    }

    @Transactional(readOnly = true)
    public List<Principal> principals(TenantContext context, UUID delegateId, LocalDate date) {
        return jdbc.sql("select g.request_type as type, g.delegator_id " + IN_FORCE + "and g.delegate_id = :delegate")
                .param("tenant", TenantContext.require(context).tenantId()).param("delegate", delegateId)
                .param("date", date).query(Principal.class).list();
    }

    /** The member and everyone they stand in for today, as (request type, approver) pairs for SQL. Never empty. */
    @Transactional(readOnly = true)
    public List<Object[]> approverPairs(TenantContext context, UUID member) {
        var pairs = new ArrayList<Object[]>();
        pairs.add(new Object[] {RequestType.LEAVE.code(), member});
        principals(context, member, BusinessDate.today())
                .forEach(principal -> pairs.add(new Object[] {principal.type().code(), principal.delegatorId()}));
        return pairs;
    }

    @Transactional(readOnly = true)
    public List<UUID> delegates(TenantContext context, UUID delegatorId, RequestType type, LocalDate date) {
        return jdbc.sql("select g.delegate_id " + IN_FORCE
                        + "and g.delegator_id = :delegator and g.request_type = :type")
                .param("tenant", TenantContext.require(context).tenantId()).param("delegator", delegatorId)
                .param("type", type.name()).param("date", date).query(UUID.class).list();
    }

    private List<Delegation> open(UUID tenant, String condition, UUID member) {
        return jdbc.sql("""
                select g.id, giver.display_name as delegator, taker.display_name as delegate, g.request_type,
                       g.starts_on, g.ends_on
                from delegation g
                join membership gm on gm.tenant_id = g.tenant_id and gm.id = g.delegator_id
                join user_account giver on giver.id = gm.account_id
                join membership tm on tm.tenant_id = g.tenant_id and tm.id = g.delegate_id
                join user_account taker on taker.id = tm.account_id
                where g.tenant_id = :tenant and g.revoked_at is null and g.ends_on >= :today and\s""" + condition + """

                order by g.starts_on, g.id limit 200
                """).param("tenant", tenant).param("today", BusinessDate.today()).param("member", member)
                .query(Delegation.class).list();
    }

    private int close(UUID tenant, UUID actorId, String condition,
            java.util.function.UnaryOperator<JdbcClient.StatementSpec> parameters) {
        record Closed(UUID delegateId, String requestType, LocalDate startsOn, LocalDate endsOn) {}
        var statement = jdbc.sql("""
                update delegation set revoked_at = now()
                where tenant_id = :tenant and revoked_at is null and ends_on >= :today and\s""" + condition + """

                returning delegate_id, request_type, starts_on, ends_on
                """).param("tenant", tenant).param("today", BusinessDate.today());
        var closed = parameters.apply(statement).query(Closed.class).list();
        closed.forEach(row -> audit.record(tenant, actorId, AuditLog.Action.DELEGATION_REVOKED, row.delegateId(),
                row.requestType() + "," + row.startsOn() + "," + row.endsOn()));
        return closed.size();
    }
}
