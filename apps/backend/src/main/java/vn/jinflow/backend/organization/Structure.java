package vn.jinflow.backend.organization;

import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.jinflow.backend.audit.AuditLog;
import vn.jinflow.backend.identity.Memberships;
import vn.jinflow.backend.identity.Permission;
import vn.jinflow.backend.identity.WorkspaceActor;
import vn.jinflow.backend.shared.DomainException;

/** Departments and positions. Archived entries stay for history and cannot be assigned again. */
@Service
public class Structure {
    public record Department(UUID id, String name, UUID parentId, UUID headId, String head, boolean headActive) {}

    public record Position(UUID id, String name) {}

    private final JdbcClient jdbc;
    private final Memberships memberships;
    private final AuditLog audit;

    Structure(JdbcClient jdbc, Memberships memberships, AuditLog audit) {
        this.jdbc = jdbc;
        this.memberships = memberships;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public List<Department> departments(UUID accountId, UUID workspaceId) {
        return jdbc.sql("""
                select d.id, d.name, d.parent_id, d.head_id, a.display_name as head,
                       coalesce(m.status = 'ACTIVE', false) as head_active
                from department d
                left join membership m on m.tenant_id = d.tenant_id and m.id = d.head_id
                left join user_account a on a.id = m.account_id
                where d.tenant_id = :tenant and not d.archived
                order by lower(d.name), d.id
                """).param("tenant", reader(accountId, workspaceId)).query(Department.class).list();
    }

    @Transactional(readOnly = true)
    public List<Position> positions(UUID accountId, UUID workspaceId) {
        return jdbc.sql("""
                select id, name from job_position where tenant_id = :tenant and not archived order by lower(name), id
                """).param("tenant", reader(accountId, workspaceId)).query(Position.class).list();
    }

    @Transactional
    public UUID createDepartment(UUID accountId, UUID workspaceId, String name, UUID parentId, UUID headId) {
        var actor = editor(accountId, workspaceId);
        UUID tenant = actor.context().tenantId();
        requireDepartment(tenant, parentId);
        requireHead(tenant, headId);
        var id = UUID.randomUUID();
        jdbc.sql("""
                insert into department (id, tenant_id, parent_id, name, head_id)
                values (:id, :tenant, :parent, :name, :head)
                """).param("id", id).param("tenant", tenant).param("parent", parentId).param("name", name.strip())
                .param("head", headId).update();
        audit.record(tenant, accountId, AuditLog.Action.DEPARTMENT_CREATED, id, name.strip());
        return id;
    }

    @Transactional
    public void updateDepartment(UUID accountId, UUID workspaceId, UUID id, String name, UUID parentId,
            UUID headId) {
        var actor = editor(accountId, workspaceId);
        UUID tenant = actor.context().tenantId();
        requireDepartment(tenant, id);
        requireDepartment(tenant, parentId);
        if (parentId != null && isWithin(tenant, parentId, id)) {
            throw DomainException.conflict("DEPARTMENT_CYCLE");
        }
        requireHead(tenant, headId);
        jdbc.sql("""
                update department set name = :name, parent_id = :parent, head_id = :head
                where tenant_id = :tenant and id = :id
                """).param("name", name.strip()).param("parent", parentId).param("head", headId)
                .param("tenant", tenant).param("id", id).update();
        audit.record(tenant, accountId, AuditLog.Action.DEPARTMENT_CHANGED, id, name.strip());
    }

    @Transactional
    public void archiveDepartment(UUID accountId, UUID workspaceId, UUID id) {
        var actor = editor(accountId, workspaceId);
        UUID tenant = actor.context().tenantId();
        requireDepartment(tenant, id);
        boolean hasChildren = jdbc.sql("""
                select exists (select 1 from department
                    where tenant_id = :tenant and parent_id = :id and not archived)
                """).param("tenant", tenant).param("id", id).query(Boolean.class).single();
        if (hasChildren || isAssigned(tenant, "department_id", id)) {
            throw DomainException.conflict("IN_USE");
        }
        String name = jdbc.sql("update department set archived = true where tenant_id = :tenant and id = :id returning name")
                .param("tenant", tenant).param("id", id).query(String.class).single();
        audit.record(tenant, accountId, AuditLog.Action.DEPARTMENT_ARCHIVED, id, name);
    }

    @Transactional
    public UUID createPosition(UUID accountId, UUID workspaceId, String name) {
        var actor = editor(accountId, workspaceId);
        UUID tenant = actor.context().tenantId();
        var id = UUID.randomUUID();
        jdbc.sql("insert into job_position (id, tenant_id, name) values (:id, :tenant, :name)")
                .param("id", id).param("tenant", tenant).param("name", name.strip()).update();
        audit.record(tenant, accountId, AuditLog.Action.POSITION_CREATED, id, name.strip());
        return id;
    }

    @Transactional
    public void renamePosition(UUID accountId, UUID workspaceId, UUID id, String name) {
        var actor = editor(accountId, workspaceId);
        UUID tenant = actor.context().tenantId();
        requirePosition(tenant, id);
        jdbc.sql("update job_position set name = :name where tenant_id = :tenant and id = :id")
                .param("name", name.strip()).param("tenant", tenant).param("id", id).update();
        audit.record(tenant, accountId, AuditLog.Action.POSITION_CHANGED, id, name.strip());
    }

    @Transactional
    public void archivePosition(UUID accountId, UUID workspaceId, UUID id) {
        var actor = editor(accountId, workspaceId);
        UUID tenant = actor.context().tenantId();
        requirePosition(tenant, id);
        if (isAssigned(tenant, "position_id", id)) {
            throw DomainException.conflict("IN_USE");
        }
        String name = jdbc.sql("update job_position set archived = true where tenant_id = :tenant and id = :id returning name")
                .param("tenant", tenant).param("id", id).query(String.class).single();
        audit.record(tenant, accountId, AuditLog.Action.POSITION_ARCHIVED, id, name);
    }

    /** Null means no department and is accepted. */
    public void requireDepartment(UUID tenant, UUID id) {
        requireActive("department", tenant, id);
    }

    public void requirePosition(UUID tenant, UUID id) {
        requireActive("job_position", tenant, id);
    }

    public void requireActiveMember(UUID tenant, UUID membershipId) {
        if (!jdbc.sql("""
                select exists (select 1 from membership
                    where tenant_id = :tenant and id = :id and status = 'ACTIVE')
                """).param("tenant", tenant).param("id", membershipId).query(Boolean.class).single()) {
            throw DomainException.notFound();
        }
    }

    private void requireHead(UUID tenant, UUID headId) {
        if (headId != null) {
            requireActiveMember(tenant, headId);
        }
    }

    private void requireActive(String table, UUID tenant, UUID id) {
        if (id != null && !jdbc.sql("select exists (select 1 from " + table
                        + " where tenant_id = :tenant and id = :id and not archived)")
                .param("tenant", tenant).param("id", id).query(Boolean.class).single()) {
            throw DomainException.notFound();
        }
    }

    /** True when {@code id} is {@code ancestor} or lies below it. */
    private boolean isWithin(UUID tenant, UUID id, UUID ancestor) {
        return jdbc.sql("""
                with recursive up as (
                    select id, parent_id from department where tenant_id = :tenant and id = :id
                    union
                    select d.id, d.parent_id from department d join up on d.id = up.parent_id
                    where d.tenant_id = :tenant
                ) select exists (select 1 from up where id = :ancestor)
                """).param("tenant", tenant).param("id", id).param("ancestor", ancestor)
                .query(Boolean.class).single();
    }

    /** In force today or scheduled later, for an active member. Column is a constant of this class. */
    private boolean isAssigned(UUID tenant, String column, UUID id) {
        return jdbc.sql("select exists (select 1 from assignment a "
                + "join membership m on m.tenant_id = a.tenant_id and m.id = a.membership_id and m.status = 'ACTIVE' "
                + "where a.tenant_id = :tenant and a.replaced_at is null and a." + column + " = :id "
                + "and not exists (select 1 from assignment later where later.tenant_id = a.tenant_id "
                + "and later.membership_id = a.membership_id and later.replaced_at is null "
                + "and later.valid_from > a.valid_from and later.valid_from <= :today))")
                .param("tenant", tenant).param("id", id).param("today", BusinessDate.today())
                .query(Boolean.class).single();
    }

    private UUID reader(UUID accountId, UUID workspaceId) {
        return memberships.resolve(accountId, workspaceId).require(Permission.ORGANIZATION_READ)
                .context().tenantId();
    }

    private WorkspaceActor editor(UUID accountId, UUID workspaceId) {
        return memberships.resolveForUpdate(accountId, workspaceId).require(Permission.STRUCTURE_MANAGE);
    }
}
