package vn.jinflow.backend.organization;

import java.time.LocalDate;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.jinflow.backend.tenant.TenantContext;

/**
 * Finds the person responsible for a member through departments and positions (AP-07). The member is never the
 * answer: where they hold the role themselves, their manager steps in (OPEN-11). That only makes sense for a decision,
 * so callers that merely inform somebody turn it off with {@code standIn}.
 */
@Service
public class Responsibles {
    /** More people than this are nobody's job, and all of them could read the request. */
    public static final int MAX_GROUP = 30;

    /** Where somebody works: their department with everything above it, and their position or null. */
    public record Place(Set<UUID> departments, UUID position) {}

    private final JdbcClient jdbc;
    private final Assignments assignments;

    Responsibles(JdbcClient jdbc, Assignments assignments) {
        this.jdbc = jdbc;
        this.assignments = assignments;
    }

    /** The head of the member's department, or of the nearest department above that has an active one. */
    @Transactional(readOnly = true)
    public Optional<UUID> departmentHead(TenantContext context, UUID member, LocalDate date, boolean standIn) {
        record Level(UUID headId, boolean active) {}
        var heads = jdbc.sql(DEPARTMENTS + """
                select up.head_id, coalesce(m.status = 'ACTIVE', false) as active
                from up left join membership m on m.tenant_id = :tenant and m.id = up.head_id
                order by up.depth
                """).param("tenant", TenantContext.require(context).tenantId()).param("member", member)
                .param("date", date).query(Level.class).list().stream().filter(Level::active).map(Level::headId)
                .toList();
        var other = heads.stream().filter(head -> !head.equals(member)).findFirst();
        return other.isPresent() || heads.isEmpty() ? other : standIn(context, member, date, standIn);
    }

    /**
     * The holder of a position closest to the member: same department, then the departments above, then the whole
     * workspace. Several holders at the closest place are ambiguous, and nobody is chosen at random.
     */
    @Transactional(readOnly = true)
    public Optional<UUID> positionHolder(TenantContext context, UUID member, UUID positionId, LocalDate date,
            boolean standIn) {
        UUID tenant = TenantContext.require(context).tenantId();
        record Holder(UUID membershipId, UUID departmentId) {}
        var holders = jdbc.sql("select a.membership_id, a.department_id from (" + Assignments.IN_FORCE + """
                ) a join membership m on m.tenant_id = :tenant and m.id = a.membership_id and m.status = 'ACTIVE'
                where a.position_id = :position
                """).param("tenant", tenant).param("date", date).param("position", positionId)
                .query(Holder.class).list();
        var departments = jdbc.sql(DEPARTMENTS + "select id from up order by depth").param("tenant", tenant)
                .param("member", member).param("date", date).query(UUID.class).list();
        for (UUID department : departments) {
            var near = holders.stream().filter(holder -> Objects.equals(holder.departmentId(), department))
                    .map(Holder::membershipId).toList();
            if (!near.isEmpty()) {
                return only(context, member, near, date, standIn);
            }
        }
        return only(context, member, holders.stream().map(Holder::membershipId).toList(), date, standIn);
    }

    /** A named person while they are an active member. */
    @Transactional(readOnly = true)
    public Optional<UUID> person(TenantContext context, UUID member, UUID person, LocalDate date, boolean standIn) {
        return only(context, member, active(context, person), date, standIn);
    }

    /** The head of a named department. Departments above it do not step in. */
    @Transactional(readOnly = true)
    public Optional<UUID> headOf(TenantContext context, UUID member, UUID departmentId, LocalDate date,
            boolean standIn) {
        return jdbc.sql("select head_id from department where tenant_id = :tenant and id = :id and not archived")
                .param("tenant", TenantContext.require(context).tenantId()).param("id", departmentId)
                .query((rs, n) -> Optional.ofNullable(rs.getObject("head_id", UUID.class))).optional()
                .flatMap(head -> head).flatMap(head -> person(context, member, head, date, standIn));
    }

    /**
     * Everyone in the department or below it, in the position, or both where both are given. Empty as well when there
     * are more than {@link #MAX_GROUP}.
     */
    @Transactional(readOnly = true)
    public List<UUID> group(TenantContext context, UUID member, UUID departmentId, UUID positionId,
            LocalDate date, boolean standIn) {
        var found = jdbc.sql("""
                with recursive within as (
                    select id from department where tenant_id = :tenant and id = :department
                    union
                    select d.id from department d join within w on w.id = d.parent_id where d.tenant_id = :tenant
                )
                select a.membership_id from (""" + Assignments.IN_FORCE + """
                ) a join membership m on m.tenant_id = :tenant and m.id = a.membership_id and m.status = 'ACTIVE'
                where (cast(:department as uuid) is null or a.department_id in (select id from within))
                    and (cast(:position as uuid) is null or a.position_id = :position)
                order by a.membership_id
                """).param("tenant", TenantContext.require(context).tenantId()).param("date", date)
                .param("department", departmentId).param("position", positionId).query(UUID.class).list();
        var others = found.stream().filter(id -> !id.equals(member)).toList();
        if (others.isEmpty() && !found.isEmpty()) {
            return standIn(context, member, date, standIn).stream().toList();
        }
        return others.size() > MAX_GROUP ? List.of() : others;
    }

    @Transactional(readOnly = true)
    public Place place(TenantContext context, UUID member, LocalDate date) {
        UUID tenant = TenantContext.require(context).tenantId();
        var departments = jdbc.sql(DEPARTMENTS + "select id from up").param("tenant", tenant)
                .param("member", member).param("date", date).query(UUID.class).set();
        var position = jdbc.sql("select a.position_id from (" + Assignments.IN_FORCE + """
                ) a where a.membership_id = :member and a.position_id is not null
                """).param("tenant", tenant).param("date", date).param("member", member).query(UUID.class)
                .optional().orElse(null);
        return new Place(departments, position);
    }

    @Transactional(readOnly = true)
    public String positionName(TenantContext context, UUID positionId) {
        return name(context, "job_position", positionId);
    }

    @Transactional(readOnly = true)
    public String departmentName(TenantContext context, UUID departmentId) {
        return name(context, "department", departmentId);
    }

    private String name(TenantContext context, String table, UUID id) {
        return id == null ? null : jdbc.sql("select name from " + table + " where tenant_id = :tenant and id = :id")
                .param("tenant", TenantContext.require(context).tenantId()).param("id", id).query(String.class)
                .optional().orElse(null);
    }

    private List<UUID> active(TenantContext context, UUID person) {
        return jdbc.sql("select id from membership where tenant_id = :tenant and id = :id and status = 'ACTIVE'")
                .param("tenant", TenantContext.require(context).tenantId()).param("id", person).query(UUID.class)
                .list();
    }

    private Optional<UUID> standIn(TenantContext context, UUID member, LocalDate date, boolean wanted) {
        return wanted ? assignments.resolveManager(context, member, date) : Optional.empty();
    }

    private Optional<UUID> only(TenantContext context, UUID member, List<UUID> found, LocalDate date,
            boolean standIn) {
        var others = found.stream().filter(id -> !id.equals(member)).toList();
        if (others.isEmpty() && !found.isEmpty()) {
            return standIn(context, member, date, standIn);
        }
        return others.size() == 1 ? Optional.of(others.getFirst()) : Optional.empty();
    }

    /** The member's department on :date and everything above it, nearest first. */
    private static final String DEPARTMENTS = "with recursive own as (" + Assignments.IN_FORCE + """
            ), up as (
                select d.id, d.parent_id, d.head_id, 0 as depth
                from department d join own on own.department_id = d.id and own.membership_id = :member
                where d.tenant_id = :tenant
                union all
                select d.id, d.parent_id, d.head_id, up.depth + 1
                from department d join up on d.id = up.parent_id where d.tenant_id = :tenant
            )
            """;
}
