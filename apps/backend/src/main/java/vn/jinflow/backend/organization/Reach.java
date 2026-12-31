package vn.jinflow.backend.organization;

import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import vn.jinflow.backend.identity.Permission;
import vn.jinflow.backend.identity.Scope;
import vn.jinflow.backend.identity.WorkspaceActor;

/** Limits a query to the people a permission counts for, so rows and totals are cut in the database alike. */
@Component
public class Reach {
    /** Values for a query that contains {@link #condition}. */
    public record People(boolean everyone, boolean team, UUID member, UUID[] departments) {
        public JdbcClient.StatementSpec bind(JdbcClient.StatementSpec statement) {
            return statement.param("reachEveryone", everyone).param("reachTeam", team).param("reachMember", member)
                    .param("reachDepartments", departments).param("date", BusinessDate.today());
        }
    }

    private final JdbcClient jdbc;

    Reach(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** {@code column} is a membership ID and a constant of the caller, who also binds :tenant. */
    public static String condition(String column) {
        return "(:reachEveryone or " + column + " in (select placed.membership_id from (" + Assignments.IN_FORCE + """
                ) placed where (:reachTeam and placed.manager_id = :reachMember)
                    or placed.department_id = any (:reachDepartments)))
                """;
    }

    /** Refuses a caller without the permission in any scope. */
    public People require(WorkspaceActor actor, Permission permission) {
        var scopes = actor.requireScopes(permission);
        return new People(scopes.contains(Scope.WORKSPACE), scopes.contains(Scope.TEAM), actor.membershipId(),
                departments(actor, scopes));
    }

    private UUID[] departments(WorkspaceActor actor, Set<Scope> scopes) {
        boolean tree = scopes.contains(Scope.DEPARTMENT_TREE);
        if (!tree && !scopes.contains(Scope.DEPARTMENT)) {
            return new UUID[0];
        }
        return jdbc.sql("with recursive own as (select department_id from (" + Assignments.IN_FORCE + """
                ) placed where membership_id = :member and department_id is not null), within as (
                    select department_id as id from own
                    union
                    select d.id from department d join within w on w.id = d.parent_id
                    where d.tenant_id = :tenant and :tree
                ) select id from within
                """).param("tenant", actor.context().tenantId()).param("date", BusinessDate.today())
                .param("member", actor.membershipId()).param("tree", tree).query(UUID.class).list()
                .toArray(UUID[]::new);
    }
}
