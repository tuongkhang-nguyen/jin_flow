package vn.jinflow.backend.identity;

import java.util.EnumMap;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Roles of a workspace, their permissions and who holds them. */
@Repository
public class WorkspaceRoles {
    /** Columns for a query over membership {@code m}. */
    static final String GRANTED = """
            array(select r.code from role_grant g
                  join workspace_role r on r.tenant_id = g.tenant_id and r.id = g.role_id
                  where g.tenant_id = m.tenant_id and g.membership_id = m.id order by r.code) as roles,
            array(select distinct p.permission || ':' || p.scope from role_grant g
                  join workspace_role_permission p on p.tenant_id = g.tenant_id and p.role_id = g.role_id
                  where g.tenant_id = m.tenant_id and g.membership_id = m.id) as permissions
            """;

    private final JdbcClient jdbc;

    WorkspaceRoles(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Joins the transaction that creates the workspace. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void install(UUID tenantId) {
        for (Role role : Role.values()) {
            var id = UUID.randomUUID();
            jdbc.sql("insert into workspace_role (id, tenant_id, code, name) values (:id, :tenant, :code, :name)")
                    .param("id", id).param("tenant", tenantId).param("code", role.name()).param("name", role.title)
                    .update();
            role.initial.forEach((permission, scope) -> jdbc.sql("""
                    insert into workspace_role_permission (tenant_id, role_id, permission, scope)
                    values (:tenant, :role, :permission, :scope)
                    """).param("tenant", tenantId).param("role", id).param("permission", permission.name())
                    .param("scope", scope.name()).update());
        }
    }

    /** {@code stored} holds "permission:scope". Scopes of several roles add up. */
    static Map<Permission, Set<Scope>> effective(List<String> roles, List<String> stored) {
        var permissions = new EnumMap<Permission, Set<Scope>>(Permission.class);
        if (roles.contains(Role.TENANT_ADMIN.name())) {
            Permission.ADMINISTRATION.forEach(permission -> permissions.put(permission, EnumSet.of(Scope.WORKSPACE)));
        }
        for (String entry : stored) {
            var parts = entry.split(":");
            permissions.computeIfAbsent(Permission.valueOf(parts[0]), key -> EnumSet.noneOf(Scope.class))
                    .add(Scope.valueOf(parts[1]));
        }
        return permissions;
    }

    /** What opens something for the member, so the browser can hide the rest. */
    static Set<Permission> usable(Map<Permission, Set<Scope>> permissions) {
        var usable = EnumSet.noneOf(Permission.class);
        permissions.forEach((permission, scopes) -> {
            if (permission.isScoped() || scopes.contains(Scope.WORKSPACE)) {
                usable.add(permission);
            }
        });
        return usable;
    }

    /** Replaces everything the member holds. */
    void replace(UUID tenantId, UUID membershipId, Set<Role> roles) {
        jdbc.sql("delete from role_grant where tenant_id = :tenant and membership_id = :member")
                .param("tenant", tenantId).param("member", membershipId).update();
        requireAll(roles, jdbc.sql("""
                insert into role_grant (id, tenant_id, role_id, membership_id)
                select gen_random_uuid(), tenant_id, id, :member from workspace_role
                where tenant_id = :tenant and code = any (:codes)
                """).param("tenant", tenantId).param("member", membershipId).param("codes", Role.names(roles))
                .update());
    }

    void promise(UUID tenantId, UUID invitationId, Set<Role> roles) {
        requireAll(roles, jdbc.sql("""
                insert into invitation_role (tenant_id, invitation_id, role_id)
                select tenant_id, :invitation, id from workspace_role
                where tenant_id = :tenant and code = any (:codes)
                """).param("tenant", tenantId).param("invitation", invitationId).param("codes", Role.names(roles))
                .update());
    }

    private static void requireAll(Set<Role> roles, int stored) {
        if (stored != roles.size()) {
            throw new IllegalStateException("The workspace lacks a built-in role");
        }
    }

    boolean hasAdmin(UUID tenantId) {
        return jdbc.sql("""
                select exists (select 1 from membership m
                    join role_grant g on g.tenant_id = m.tenant_id and g.membership_id = m.id
                    join workspace_role r on r.tenant_id = g.tenant_id and r.id = g.role_id
                    where m.tenant_id = :tenant and m.status = 'ACTIVE' and r.code = 'TENANT_ADMIN')
                """).param("tenant", tenantId).query(Boolean.class).single();
    }

    /** Active members who hold a permission for the whole workspace now. */
    @Transactional(readOnly = true)
    public List<UUID> holders(UUID tenantId, Permission permission) {
        return jdbc.sql("""
                select m.id from membership m
                where m.tenant_id = :tenant and m.status = 'ACTIVE' and exists (select 1 from role_grant g
                    join workspace_role r on r.tenant_id = g.tenant_id and r.id = g.role_id
                    left join workspace_role_permission p on p.tenant_id = g.tenant_id and p.role_id = g.role_id
                        and p.permission = :permission and p.scope = 'WORKSPACE'
                    where g.tenant_id = m.tenant_id and g.membership_id = m.id
                        and (:administrative and r.code = 'TENANT_ADMIN' or p.permission is not null))
                """).param("tenant", tenantId).param("permission", permission.name())
                .param("administrative", Permission.ADMINISTRATION.contains(permission)).query(UUID.class).list();
    }
}
