package vn.jinflow.backend.organization;

import java.time.LocalDate;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.jinflow.backend.audit.AuditLog;
import vn.jinflow.backend.identity.Memberships;
import vn.jinflow.backend.identity.Permission;
import vn.jinflow.backend.shared.DomainException;
import vn.jinflow.backend.shared.PageResult;
import vn.jinflow.backend.tenant.TenantContext;

/** Department, position and direct manager of each member over time. */
@Service
public class Assignments {
    public record Current(UUID membershipId, String displayName, String department, String position,
            String manager, boolean managerActive, LocalDate nextChange) {}

    public record Period(LocalDate validFrom, UUID departmentId, String department, UUID positionId, String position,
            UUID managerId, String manager) {}

    /** What any member may see about a colleague, without the email address. */
    public record Colleague(UUID membershipId, String displayName, String department) {}

    /** Rows in force on :date. Callers bind :tenant and :date. */
    static final String IN_FORCE = """
            select distinct on (membership_id) membership_id, department_id, position_id, manager_id
            from assignment
            where tenant_id = :tenant and replaced_at is null and valid_from <= :date
            order by membership_id, valid_from desc
            """;

    private final JdbcClient jdbc;
    private final Memberships memberships;
    private final Structure structure;
    private final AuditLog audit;

    Assignments(JdbcClient jdbc, Memberships memberships, Structure structure, AuditLog audit) {
        this.jdbc = jdbc;
        this.memberships = memberships;
        this.structure = structure;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public PageResult<Current> page(UUID accountId, UUID workspaceId, int page) {
        UUID tenant = reader(accountId, workspaceId);
        var items = current(tenant, null, page);
        long total = jdbc.sql("select count(*) from membership where tenant_id = :tenant and status = 'ACTIVE'")
                .param("tenant", tenant).query(Long.class).single();
        return PageResult.of(items, page, total);
    }

    @Transactional(readOnly = true)
    public Current mine(UUID accountId, UUID workspaceId) {
        var actor = memberships.resolve(accountId, workspaceId);
        return current(actor.context().tenantId(), actor.membershipId(), 1).getFirst();
    }

    @Transactional(readOnly = true)
    public List<Period> history(UUID accountId, UUID workspaceId, UUID membershipId) {
        UUID tenant = reader(accountId, workspaceId);
        requireActiveMember(tenant, membershipId);
        return jdbc.sql("""
                select a.valid_from, a.department_id, d.name as department, a.position_id, p.name as position,
                       a.manager_id, account.display_name as manager
                from assignment a
                left join department d on d.tenant_id = a.tenant_id and d.id = a.department_id
                left join job_position p on p.tenant_id = a.tenant_id and p.id = a.position_id
                left join membership m on m.tenant_id = a.tenant_id and m.id = a.manager_id
                left join user_account account on account.id = m.account_id
                where a.tenant_id = :tenant and a.membership_id = :member and a.replaced_at is null
                order by a.valid_from desc
                """).param("tenant", tenant).param("member", membershipId).query(Period.class).list();
    }

    @Transactional(readOnly = true)
    public List<Colleague> search(UUID accountId, UUID workspaceId, String query) {
        UUID tenant = memberships.resolve(accountId, workspaceId).context().tenantId();
        return jdbc.sql("""
                select m.id as membership_id, account.display_name, d.name as department
                from membership m
                join user_account account on account.id = m.account_id
                left join (""" + IN_FORCE + """
                ) a on a.membership_id = m.id
                left join department d on d.tenant_id = m.tenant_id and d.id = a.department_id
                where m.tenant_id = :tenant and m.status = 'ACTIVE'
                    and position(lower(:query) in lower(account.display_name)) > 0
                order by account.display_name, m.id limit 10
                """).param("tenant", tenant).param("date", BusinessDate.today()).param("query", query.strip())
                .query(Colleague.class).list();
    }

    /** Takes effect on {@code validFrom}. An entry for the same day is replaced; the past is never rewritten. */
    @Transactional
    public void assign(UUID accountId, UUID workspaceId, UUID membershipId, LocalDate validFrom, UUID departmentId,
            UUID positionId, UUID managerId) {
        var actor = memberships.resolveForUpdate(accountId, workspaceId).require(Permission.ASSIGNMENT_MANAGE);
        UUID tenant = actor.context().tenantId();
        if (validFrom.isBefore(BusinessDate.today())) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "DATE_IN_PAST");
        }
        requireActiveMember(tenant, membershipId);
        structure.requireDepartment(tenant, departmentId);
        structure.requirePosition(tenant, positionId);
        if (managerId != null) {
            requireActiveMember(tenant, managerId);
            if (managerId.equals(membershipId)) {
                throw DomainException.conflict("MANAGER_CYCLE");
            }
        }
        replace(tenant, membershipId, validFrom);
        jdbc.sql("""
                insert into assignment
                    (id, tenant_id, membership_id, valid_from, department_id, position_id, manager_id, created_by)
                values (:id, :tenant, :member, :from, :department, :position, :manager, :actor)
                """).param("id", UUID.randomUUID()).param("tenant", tenant).param("member", membershipId)
                .param("from", validFrom).param("department", departmentId).param("position", positionId)
                .param("manager", managerId).param("actor", accountId).update();
        rejectManagerCycle(tenant, membershipId, validFrom);
        audit.record(tenant, accountId, AuditLog.Action.ASSIGNMENT_CHANGED, membershipId, validFrom.toString());
    }

    /** Only a change that has not taken effect can be withdrawn. */
    @Transactional
    public void cancelScheduled(UUID accountId, UUID workspaceId, UUID membershipId, LocalDate validFrom) {
        var actor = memberships.resolveForUpdate(accountId, workspaceId).require(Permission.ASSIGNMENT_MANAGE);
        UUID tenant = actor.context().tenantId();
        if (!validFrom.isAfter(BusinessDate.today())) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "DATE_IN_PAST");
        }
        if (replace(tenant, membershipId, validFrom) == 0) {
            throw DomainException.notFound();
        }
        // The previous period now runs longer and may collide with someone else's later change.
        rejectManagerCycle(tenant, membershipId, validFrom);
        audit.record(tenant, accountId, AuditLog.Action.ASSIGNMENT_CANCELLED, membershipId, validFrom.toString());
    }

    /**
     * Nearest active manager on that day. A vacant or revoked manager is skipped in favour of the next
     * level. Empty means nobody is left and an administrator has to step in.
     */
    @Transactional(readOnly = true)
    public Optional<UUID> resolveManager(TenantContext context, UUID membershipId, LocalDate date) {
        UUID tenant = TenantContext.require(context).tenantId();
        record Link(UUID managerId, boolean active) {}
        var visited = new HashSet<UUID>();
        UUID member = membershipId;
        while (visited.add(member)) {
            var link = jdbc.sql("select a.manager_id, m.status = 'ACTIVE' as active from (" + IN_FORCE + """
                    ) a join membership m on m.tenant_id = :tenant and m.id = a.manager_id
                    where a.membership_id = :member
                    """).param("tenant", tenant).param("date", date).param("member", member)
                    .query(Link.class).optional();
            if (link.isEmpty()) {
                return Optional.empty();
            }
            if (link.get().active()) {
                return Optional.of(link.get().managerId());
            }
            member = link.get().managerId();
        }
        return Optional.empty();
    }

    public void requireActiveMember(UUID tenant, UUID membershipId) {
        structure.requireActiveMember(tenant, membershipId);
    }

    private List<Current> current(UUID tenant, UUID onlyMember, int page) {
        return jdbc.sql("""
                select m.id as membership_id, account.display_name, d.name as department, p.name as position,
                       boss.display_name as manager, coalesce(mm.status = 'ACTIVE', false) as manager_active,
                       (select min(next.valid_from) from assignment next where next.tenant_id = m.tenant_id
                           and next.membership_id = m.id and next.replaced_at is null
                           and next.valid_from > :date) as next_change
                from membership m
                join user_account account on account.id = m.account_id
                left join (""" + IN_FORCE + """
                ) a on a.membership_id = m.id
                left join department d on d.tenant_id = m.tenant_id and d.id = a.department_id
                left join job_position p on p.tenant_id = m.tenant_id and p.id = a.position_id
                left join membership mm on mm.tenant_id = m.tenant_id and mm.id = a.manager_id
                left join user_account boss on boss.id = mm.account_id
                where m.tenant_id = :tenant and m.status = 'ACTIVE'
                    and (cast(:only as uuid) is null or m.id = :only)
                order by account.display_name, m.id limit :limit offset :offset
                """).param("tenant", tenant).param("date", BusinessDate.today()).param("only", onlyMember)
                .param("limit", PageResult.SIZE).param("offset", PageResult.offset(page))
                .query(Current.class).list();
    }

    private int replace(UUID tenant, UUID membershipId, LocalDate validFrom) {
        return jdbc.sql("""
                update assignment set replaced_at = now()
                where tenant_id = :tenant and membership_id = :member and valid_from = :from and replaced_at is null
                """).param("tenant", tenant).param("member", membershipId).param("from", validFrom).update();
    }

    /** Walks upwards from the changed member on every later day on which any manager changes. */
    private void rejectManagerCycle(UUID tenant, UUID changed, LocalDate from) {
        Map<UUID, TreeMap<LocalDate, UUID>> managers = new HashMap<>();
        var days = new TreeSet<LocalDate>();
        days.add(from);
        jdbc.sql("""
                select membership_id, valid_from, manager_id from assignment
                where tenant_id = :tenant and replaced_at is null
                """).param("tenant", tenant).query(row -> {
                    var day = row.getObject("valid_from", LocalDate.class);
                    managers.computeIfAbsent(row.getObject("membership_id", UUID.class), id -> new TreeMap<>())
                            .put(day, row.getObject("manager_id", UUID.class));
                    if (day.isAfter(from)) {
                        days.add(day);
                    }
                });
        for (var day : days) {
            var visited = new HashSet<UUID>();
            for (UUID member = changed; member != null; ) {
                if (!visited.add(member)) {
                    throw DomainException.conflict("MANAGER_CYCLE");
                }
                var entry = managers.getOrDefault(member, new TreeMap<>()).floorEntry(day);
                member = entry == null ? null : entry.getValue();
            }
        }
    }

    private UUID reader(UUID accountId, UUID workspaceId) {
        return memberships.resolve(accountId, workspaceId).require(Permission.ORGANIZATION_READ)
                .context().tenantId();
    }
}
