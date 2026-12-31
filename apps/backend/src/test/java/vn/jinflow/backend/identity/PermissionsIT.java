package vn.jinflow.backend.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.util.EnumSet;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.env.Environment;
import org.springframework.dao.DataIntegrityViolationException;

class PermissionsIT extends ApiTest {
    private static final String NOBODY = UUID.randomUUID().toString();

    @Autowired private Environment environment;

    private record Probe(Permission permission, String method, String path, String body) {}

    /** IDs do not exist, so an allowed write answers 404 instead of changing anything. */
    private static final List<Probe> PROBES = List.of(
            new Probe(Permission.MEMBER_READ, "GET", "members", null),
            new Probe(Permission.MEMBER_MANAGE, "GET", "invitations", null),
            new Probe(Permission.MEMBER_MANAGE, "DELETE", "invitations/" + NOBODY, null),
            new Probe(Permission.MEMBER_MANAGE, "DELETE", "members/" + NOBODY, null),
            new Probe(Permission.ROLE_ASSIGN, "PUT", "members/" + NOBODY + "/roles", "{\"roles\":[]}"),
            new Probe(Permission.ORGANIZATION_READ, "GET", "departments", null),
            new Probe(Permission.ORGANIZATION_READ, "GET", "positions", null),
            new Probe(Permission.ORGANIZATION_READ, "GET", "assignments", null),
            new Probe(Permission.ORGANIZATION_READ, "GET", "delegations", null),
            new Probe(Permission.STRUCTURE_MANAGE, "DELETE", "departments/" + NOBODY, null),
            new Probe(Permission.STRUCTURE_MANAGE, "PUT", "positions/" + NOBODY, "{\"name\":\"X\"}"),
            new Probe(Permission.ASSIGNMENT_MANAGE, "PUT", "assignments/" + NOBODY + "/" + LocalDate.now().plusDays(9),
                    "{}"),
            new Probe(Permission.REQUEST_UNBLOCK, "GET", "pending-requests", null),
            new Probe(Permission.REQUEST_UNBLOCK, "POST", "pending-requests/" + NOBODY + "/reroute",
                    "{\"version\":1}"),
            new Probe(Permission.REQUEST_SUMMARY_READ, "GET", "requests/overview", null),
            new Probe(Permission.REQUEST_TYPE_MANAGE, "GET", "form-types", null),
            new Probe(Permission.LEAVE_BALANCE_READ, "GET", "leave-balances?year=2027", null),
            new Probe(Permission.LEAVE_BALANCE_MANAGE, "GET", "leave-balances/" + NOBODY + "/closing", null),
            new Probe(Permission.LEAVE_BALANCE_MANAGE, "PUT", "leave-balances/" + NOBODY + "/employment", "{}"),
            new Probe(Permission.LEAVE_POLICY_MANAGE, "GET", "leave-policy", null),
            new Probe(Permission.AUDIT_READ, "GET", "audit", null));

    @Test
    void eachPermissionOpensItsOwnOperationsOnly() throws Exception {
        assertThat(PROBES.stream().map(Probe::permission).collect(Collectors.toSet()))
                .isEqualTo(EnumSet.allOf(Permission.class));
        var member = account(false);
        join(workspaceA, member, Role.HR);
        join(workspaceB, member, Role.HR);
        var browser = signedIn(member);
        for (Permission held : Permission.values()) {
            hrHolds(workspaceA, held, Scope.WORKSPACE);
            for (Probe probe : PROBES) {
                int status = browser.send(probe.method(), path(workspaceA, probe), probe.body(), true).statusCode();
                if (probe.permission() == held) {
                    assertThat(status).as("%s with %s", probe, held).isIn(200, 204, 404);
                } else {
                    assertThat(status).as("%s with %s", probe, held).isEqualTo(403);
                }
            }
        }
        // The same role in the other workspace kept its own permissions.
        for (Probe probe : PROBES) {
            int status = browser.send(probe.method(), path(workspaceB, probe), probe.body(), true).statusCode();
            assertThat(status == 403).as("%s in B", probe).isEqualTo(probe.permission() != Permission.LEAVE_BALANCE_READ);
        }
    }

    /** Those operations return everything, so a narrower scope must not open them. */
    @Test
    void aNarrowScopeOpensNothingThatCannotBeLimited() throws Exception {
        var member = account(false);
        join(workspaceA, member, Role.HR);
        var browser = signedIn(member);
        for (Permission held : Permission.values()) {
            hrHolds(workspaceA, held, Scope.DEPARTMENT_TREE);
            var session = browser.get("/api/session").body();
            for (Probe probe : PROBES.stream().filter(item -> item.permission() == held).toList()) {
                assertThat(browser.send(probe.method(), path(workspaceA, probe), probe.body(), true).statusCode())
                        .as("%s", probe).isEqualTo(held.isScoped() ? 200 : 403);
            }
            assertThat(session.contains(held.name())).as("%s in session", held).isEqualTo(held.isScoped());
        }
    }

    @Test
    void theSessionListsTheRightsOfEachWorkspace() throws Exception {
        join(workspaceB, adminA, Role.HR);
        var workspaces = body(signedIn(adminA).get("/api/session")).get("workspaces");
        for (var workspace : workspaces.valueStream().toList()) {
            var names = workspace.get("permissions").valueStream().map(item -> item.asString()).toList();
            if (workspace.get("id").asString().equals(workspaceA.toString())) {
                assertThat(names).doesNotContain("REQUEST_SUMMARY_READ").containsExactlyInAnyOrder(
                        Permission.ADMINISTRATION.stream().map(Enum::name).toArray(String[]::new));
            } else {
                assertThat(names).containsExactly("LEAVE_BALANCE_READ");
            }
        }
        assertThat(workspaces.size()).isEqualTo(2);
    }

    @Test
    void invitingWithARoleNeedsTheRightToAssignRoles() throws Exception {
        var member = account(false);
        join(workspaceA, member, Role.HR);
        hrHolds(workspaceA, Permission.MEMBER_MANAGE, Scope.WORKSPACE);
        var browser = signedIn(member);
        String invitations = "/api/workspaces/" + workspaceA + "/invitations";
        for (String role : List.of("HR", "TENANT_ADMIN")) {
            assertThat(browser.post(invitations, "{\"email\":\"" + email() + "\",\"roles\":[\"" + role + "\"]}")
                    .statusCode()).isEqualTo(403);
        }
        assertThat(count("select count(*) from invitation where tenant_id = ?", workspaceA)).isZero();
        assertThat(browser.post(invitations, "{\"email\":\"" + email() + "\",\"roles\":[]}").statusCode())
                .isEqualTo(201);
    }

    @Test
    void holdersFollowRolesPermissionsAndRevocation() {
        UUID admin = memberships.resolve(adminA.id(), workspaceA).membershipId();
        UUID hr = join(workspaceA, account(false), Role.HR);
        join(workspaceA, account(false));
        assertThat(workspaceRoles.holders(workspaceA, Permission.REQUEST_UNBLOCK)).containsExactly(admin);
        hrHolds(workspaceA, Permission.REQUEST_UNBLOCK, Scope.DEPARTMENT_TREE);
        assertThat(workspaceRoles.holders(workspaceA, Permission.REQUEST_UNBLOCK)).containsExactly(admin);
        assertThat(workspaceRoles.holders(workspaceA, Permission.REQUEST_SUMMARY_READ)).isEmpty();
        hrHolds(workspaceA, Permission.REQUEST_UNBLOCK, Scope.WORKSPACE);
        assertThat(workspaceRoles.holders(workspaceA, Permission.REQUEST_UNBLOCK))
                .containsExactlyInAnyOrder(admin, hr);
        memberships.revoke(adminA.id(), workspaceA, hr);
        assertThat(workspaceRoles.holders(workspaceA, Permission.REQUEST_UNBLOCK)).containsExactly(admin);
        assertThat(count("select count(*) from role_grant where tenant_id = ?", workspaceA)).isEqualTo(1);
    }

    @Test
    void aRoleCannotBeGrantedAcrossWorkspaces() {
        UUID member = join(workspaceA, account(false));
        assertThatThrownBy(() -> jdbc.sql("""
                insert into role_grant (id, tenant_id, role_id, membership_id)
                select gen_random_uuid(), ?, id, ? from workspace_role where tenant_id = ? and code = 'TENANT_ADMIN'
                """).params(workspaceA, member, workspaceB).update())
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    /** Runs the real migrations in a schema of its own, stopping before V10 to add rows as JF.7a stored them. */
    @Test
    void upgradingKeepsEveryRoleOfMembersAndInvitations() {
        String schema = "upgrade_" + UUID.randomUUID().toString().replace("-", "");
        try {
            migrate(schema, "9");
            var user = UUID.randomUUID();
            var colleague = UUID.randomUUID();
            var both = UUID.randomUUID();
            var other = UUID.randomUUID();
            for (UUID id : List.of(user, colleague)) {
                sql(schema, "insert into %s.user_account (id, email, display_name, password_hash) values (?, ?, 'X', 'x')",
                        id, id + "@example.test");
            }
            for (UUID id : List.of(both, other)) {
                sql(schema, "insert into %s.workspace (id, name, created_by) values (?, 'W', ?)", id, user);
            }
            String member = "insert into %s.membership (id, tenant_id, account_id, roles, status) "
                    + "values (gen_random_uuid(), ?, ?, cast(? as text[]), ?)";
            sql(schema, member, both, user, "{TENANT_ADMIN,HR}", "ACTIVE");
            sql(schema, member, both, colleague, "{}", "ACTIVE");
            sql(schema, member, other, user, "{HR}", "ACTIVE");
            sql(schema, member, other, colleague, "{}", "REVOKED");
            String invitation = "insert into %s.invitation (id, tenant_id, email, roles, token_hash, expires_at, "
                    + "created_by) values (gen_random_uuid(), ?, ?, cast(? as text[]), ?, now(), ?)";
            sql(schema, invitation, both, "a@example.test", "{TENANT_ADMIN}", "a", user);
            sql(schema, invitation, both, "b@example.test", "{}", "b", user);

            migrate(schema, "11");

            assertThat(rows(schema, """
                    select m.status || ' ' || coalesce(string_agg(r.code, ',' order by r.code), '-')
                    from %1$s.membership m
                    left join %1$s.role_grant g on g.tenant_id = m.tenant_id and g.membership_id = m.id
                    left join %1$s.workspace_role r on r.tenant_id = g.tenant_id and r.id = g.role_id
                    group by m.id, m.status
                    """)).containsExactlyInAnyOrder("ACTIVE HR,TENANT_ADMIN", "ACTIVE -", "ACTIVE HR", "REVOKED -");
            assertThat(rows(schema, """
                    select i.email || ' ' || coalesce(string_agg(r.code, ','), '-') from %1$s.invitation i
                    left join %1$s.invitation_role p on p.tenant_id = i.tenant_id and p.invitation_id = i.id
                    left join %1$s.workspace_role r on r.tenant_id = p.tenant_id and r.id = p.role_id group by i.id
                    """)).containsExactlyInAnyOrder("a@example.test TENANT_ADMIN", "b@example.test -");
            // The migration and new workspaces must start with the same roles.
            String roles = """
                    select r.code || ' ' || r.name || ' ' || coalesce(string_agg(p.permission || ':' || p.scope, ','), '-')
                    from %1$s.workspace_role r left join %1$s.workspace_role_permission p
                        on p.tenant_id = r.tenant_id and p.role_id = r.id where r.tenant_id = '%2$s' group by r.id
                    """;
            assertThat(jdbc.sql(roles.formatted(schema, both)).query(String.class).list())
                    .containsExactlyInAnyOrderElementsOf(
                            jdbc.sql(roles.formatted("public", workspaceA)).query(String.class).list());
        } finally {
            jdbc.sql("drop schema if exists " + schema + " cascade").update();
        }
    }

    private void migrate(String schema, String version) {
        Flyway.configure().dataSource(environment.getRequiredProperty("spring.datasource.url"),
                        environment.getRequiredProperty("spring.datasource.username"),
                        environment.getRequiredProperty("spring.datasource.password"))
                .schemas(schema).locations("classpath:db/migration").target(version).load().migrate();
    }

    private void sql(String schema, String statement, Object... values) {
        jdbc.sql(statement.formatted(schema)).params(values).update();
    }

    private List<String> rows(String schema, String query) {
        return jdbc.sql(query.formatted(schema)).query(String.class).list();
    }

    private void hrHolds(UUID workspace, Permission permission, Scope scope) {
        jdbc.sql("""
                delete from workspace_role_permission p using workspace_role r
                where r.tenant_id = ? and r.code = 'HR' and p.tenant_id = r.tenant_id and p.role_id = r.id
                """).param(workspace).update();
        jdbc.sql("""
                insert into workspace_role_permission (tenant_id, role_id, permission, scope)
                select tenant_id, id, ?, ? from workspace_role where tenant_id = ? and code = 'HR'
                """).params(permission.name(), scope.name(), workspace).update();
    }

    private static String path(UUID workspace, Probe probe) {
        return "/api/workspaces/" + workspace + "/" + probe.path();
    }
}
