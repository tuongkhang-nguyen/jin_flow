package vn.jinflow.backend.organization;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import vn.jinflow.backend.identity.Account;
import vn.jinflow.backend.identity.ApiTest;
import vn.jinflow.backend.identity.Role;
import vn.jinflow.backend.tenant.TenantContext;

class OrganizationIT extends ApiTest {
    private static final LocalDate TODAY = BusinessDate.today();

    @Autowired private Assignments assignments;
    @Autowired private Delegations delegations;

    private Account hr;
    private Account employee;
    private UUID adminMembership;
    private UUID hrMembership;
    private UUID employeeMembership;
    private Browser hrBrowser;
    private Browser adminBrowser;

    @BeforeEach
    void people() throws Exception {
        hr = account(false);
        employee = account(false);
        adminMembership = memberships.resolve(adminA.id(), workspaceA).membershipId();
        hrMembership = join(workspaceA, hr, Role.HR);
        employeeMembership = join(workspaceA, employee);
        hrBrowser = signedIn(hr);
        adminBrowser = signedIn(adminA);
    }

    @Test
    void routesHideOtherWorkspacesAndFollowRoles() throws Exception {
        var employeeBrowser = signedIn(employee);
        UUID departmentA = create(adminBrowser, workspaceA, "departments", "{\"name\":\"Kế toán\"}");
        UUID positionA = create(adminBrowser, workspaceA, "positions", "{\"name\":\"Trưởng phòng\"}");
        UUID delegationA = delegate(employeeBrowser, hrMembership, TODAY, TODAY);
        String assignment = "assignments/" + employeeMembership + "/" + TODAY;
        String delegation = delegation(hrMembership, TODAY.plusDays(5), TODAY.plusDays(5));

        record Route(String method, String path, String body, boolean everyMember) {}
        var routes = List.of(
                new Route("GET", "departments", null, false), new Route("GET", "positions", null, false),
                new Route("GET", "assignments", null, false),
                new Route("GET", "assignments/" + employeeMembership, null, false),
                new Route("POST", "departments", "{\"name\":\"X\"}", false),
                new Route("PUT", "departments/" + departmentA, "{\"name\":\"X\"}", false),
                new Route("DELETE", "departments/" + departmentA, null, false),
                new Route("POST", "positions", "{\"name\":\"X\"}", false),
                new Route("PUT", "positions/" + positionA, "{\"name\":\"X\"}", false),
                new Route("DELETE", "positions/" + positionA, null, false),
                new Route("PUT", assignment, "{}", false),
                new Route("DELETE", "assignments/" + employeeMembership + "/" + TODAY.plusDays(1), null, false),
                new Route("GET", "delegations", null, false),
                new Route("GET", "my-organization", null, true), new Route("GET", "colleagues?query=Ng", null, true),
                new Route("POST", "delegations", delegation, true),
                new Route("DELETE", "delegations/" + delegationA, null, true));
        for (var outsider : List.of(signedIn(adminB), signedIn(platform))) {
            for (var route : routes) {
                assertThat(call(outsider, route.method(), workspaceA, route.path(), route.body()).statusCode())
                        .as("%s", route).isEqualTo(404);
            }
        }
        for (var route : routes) {
            if (!route.everyMember()) {
                for (var member : List.of(employeeBrowser, hrBrowser)) {
                    assertThat(call(member, route.method(), workspaceA, route.path(), route.body()).statusCode())
                            .as("%s", route).isEqualTo(403);
                }
            }
        }
        assertThat(call(employeeBrowser, "GET", workspaceA, "colleagues?query=Ng", null).body())
                .contains(hrMembership.toString()).doesNotContain("@", adminB.displayName());
        assertThat(call(employeeBrowser, "GET", workspaceA, "colleagues?query=N", null).statusCode()).isEqualTo(400);
        assertThat(call(employeeBrowser, "GET", workspaceA, "colleagues?query=%25%25", null).body()).isEqualTo("[]");
    }

    @Test
    void idsFromAnotherWorkspaceAreRejectedByTheServiceAndTheDatabase() throws Exception {
        var browserB = signedIn(adminB);
        UUID departmentB = create(browserB, workspaceB, "departments", "{\"name\":\"Kho\"}");
        UUID positionB = create(browserB, workspaceB, "positions", "{\"name\":\"Thủ kho\"}");
        UUID memberB = memberships.resolve(adminB.id(), workspaceB).membershipId();
        for (String body : List.of("{\"departmentId\":\"" + departmentB + "\"}",
                "{\"positionId\":\"" + positionB + "\"}", "{\"managerId\":\"" + memberB + "\"}")) {
            assertThat(assign(employeeMembership, TODAY, body).statusCode()).isEqualTo(404);
        }
        assertThat(assign(memberB, TODAY, "{}").statusCode()).isEqualTo(404);
        assertThat(call(adminBrowser, "POST", workspaceA, "departments",
                "{\"name\":\"Y\",\"parentId\":\"" + departmentB + "\"}").statusCode()).isEqualTo(404);
        assertThat(call(adminBrowser, "DELETE", workspaceA, "departments/" + departmentB, null).statusCode())
                .isEqualTo(404);
        assertThat(call(hrBrowser, "POST", workspaceA, "delegations", delegation(memberB, TODAY, TODAY)).statusCode())
                .isEqualTo(404);
        assertThatThrownBy(() -> jdbc.sql("""
                insert into assignment (id, tenant_id, membership_id, valid_from, manager_id, created_by)
                values (?, ?, ?, current_date, ?, ?)
                """).params(UUID.randomUUID(), workspaceA, employeeMembership, memberB, hr.id()).update())
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void managerFollowsTheDateAndSkipsRevokedPeople() throws Exception {
        var context = new TenantContext(workspaceA);
        assertThat(assignments.resolveManager(context, employeeMembership, TODAY)).isEmpty();
        assertThat(assign(employeeMembership, TODAY, manager(hrMembership)).statusCode()).isEqualTo(204);
        assertThat(assign(hrMembership, TODAY, manager(adminMembership)).statusCode()).isEqualTo(204);
        assertThat(assign(employeeMembership, TODAY.plusDays(10), manager(adminMembership)).statusCode())
                .isEqualTo(204);

        assertThat(assignments.resolveManager(context, employeeMembership, TODAY.minusDays(1))).isEmpty();
        assertThat(assignments.resolveManager(context, employeeMembership, TODAY.plusDays(9))).contains(hrMembership);
        assertThat(assignments.resolveManager(context, employeeMembership, TODAY.plusDays(10)))
                .contains(adminMembership);
        assertThat(assignments.resolveManager(new TenantContext(workspaceB), employeeMembership, TODAY)).isEmpty();

        // The direct manager leaves: the next level takes over. At the top nobody is left.
        memberships.revoke(adminA.id(), workspaceA, hrMembership);
        assertThat(assignments.resolveManager(context, employeeMembership, TODAY)).contains(adminMembership);
        assertThat(assignments.resolveManager(context, adminMembership, TODAY)).isEmpty();
        assertThat(call(signedIn(adminA), "GET", workspaceA, "assignments", null).body())
                .contains("\"managerActive\":false");
    }

    @Test
    void historyIsKeptAndThePastCannotBeRewritten() throws Exception {
        assertThat(code(assign(employeeMembership, TODAY.minusDays(1), "{}"))).isEqualTo("DATE_IN_PAST");
        assign(employeeMembership, TODAY, manager(hrMembership));
        assign(employeeMembership, TODAY, manager(adminMembership));
        assertThat(count("select count(*) from assignment where replaced_at is not null and tenant_id = ?",
                workspaceA)).isEqualTo(1);

        String path = "assignments/" + employeeMembership + "/";
        assertThat(code(call(adminBrowser, "DELETE", workspaceA, path + TODAY, null))).isEqualTo("DATE_IN_PAST");
        assign(employeeMembership, TODAY.plusDays(3), "{}");
        assertThat(body(call(adminBrowser, "GET", workspaceA, path.substring(0, path.length() - 1), null)).size())
                .isEqualTo(2);
        assertThat(call(adminBrowser, "DELETE", workspaceA, path + TODAY.plusDays(3), null).statusCode()).isEqualTo(204);
        assertThat(call(adminBrowser, "DELETE", workspaceA, path + TODAY.plusDays(3), null).statusCode()).isEqualTo(404);
        assertThat(assignments.resolveManager(new TenantContext(workspaceA), employeeMembership, TODAY.plusDays(4)))
                .contains(adminMembership);
        assertThat(auditActions(workspaceA)).contains("ASSIGNMENT_CHANGED", "ASSIGNMENT_CANCELLED");
    }

    @Test
    void managersCannotFormACycleOnAnyDay() throws Exception {
        assertThat(code(assign(hrMembership, TODAY, manager(hrMembership)))).isEqualTo("MANAGER_CYCLE");
        assign(employeeMembership, TODAY, manager(hrMembership));
        assertThat(code(assign(hrMembership, TODAY, manager(employeeMembership)))).isEqualTo("MANAGER_CYCLE");

        // HR reports to the employee from day 5, after the employee has moved away on day 4.
        assertThat(assign(employeeMembership, TODAY.plusDays(4), manager(adminMembership)).statusCode())
                .isEqualTo(204);
        assertThat(assign(hrMembership, TODAY.plusDays(5), manager(employeeMembership)).statusCode()).isEqualTo(204);
        // Taking the move back, or ending the chain in a loop later, is refused.
        assertThat(code(call(adminBrowser, "DELETE", workspaceA,
                "assignments/" + employeeMembership + "/" + TODAY.plusDays(4), null))).isEqualTo("MANAGER_CYCLE");
        assertThat(code(assign(adminMembership, TODAY, manager(hrMembership)))).isEqualTo("MANAGER_CYCLE");
        assertThat(assignments.resolveManager(new TenantContext(workspaceA), adminMembership, TODAY.plusDays(9)))
                .isEmpty();

        // Two changes that are harmless alone and a loop together.
        var one = account(false);
        var two = account(false);
        UUID first = join(workspaceA, one);
        UUID second = join(workspaceA, two);
        var adminBrowser = signedIn(adminA);
        var codes = List.of(async(() -> assign(first, TODAY, manager(second))),
                async(() -> call(adminBrowser, "PUT", workspaceA, "assignments/" + second + "/" + TODAY,
                        manager(first)))).stream().map(CompletableFuture::join).map(HttpResponse::statusCode).toList();
        assertThat(codes).containsExactlyInAnyOrder(204, 409);
    }

    @Test
    void departmentsKeepATreeAndStayWhileInUse() throws Exception {
        UUID root = create(adminBrowser, workspaceA, "departments", "{\"name\":\"Khối A\"}");
        UUID child = create(adminBrowser, workspaceA, "departments",
                "{\"name\":\"Kế toán\",\"parentId\":\"" + root + "\"}");
        assertThat(code(call(adminBrowser, "POST", workspaceA, "departments", "{\"name\":\" khối a \"}")))
                .isEqualTo("CONFLICT");
        assertThat(call(adminBrowser, "POST", workspaceA, "departments", "{\"name\":\"Kế toán\"}").statusCode())
                .isEqualTo(201);
        for (UUID parent : List.of(child, root)) {
            assertThat(code(call(adminBrowser, "PUT", workspaceA, "departments/" + root,
                    "{\"name\":\"Khối A\",\"parentId\":\"" + parent + "\"}"))).isEqualTo("DEPARTMENT_CYCLE");
        }
        assertThat(code(call(adminBrowser, "DELETE", workspaceA, "departments/" + root, null))).isEqualTo("IN_USE");

        UUID position = create(adminBrowser, workspaceA, "positions", "{\"name\":\"Nhân viên\"}");
        assign(employeeMembership, TODAY,
                "{\"departmentId\":\"" + child + "\",\"positionId\":\"" + position + "\"}");
        assertThat(code(call(adminBrowser, "DELETE", workspaceA, "departments/" + child, null))).isEqualTo("IN_USE");
        assertThat(code(call(adminBrowser, "DELETE", workspaceA, "positions/" + position, null))).isEqualTo("IN_USE");
        assertThat(call(signedIn(employee), "GET", workspaceA, "my-organization", null).body())
                .contains("Kế toán", "Nhân viên");

        assign(employeeMembership, TODAY, "{}");
        assertThat(call(adminBrowser, "DELETE", workspaceA, "departments/" + child, null).statusCode()).isEqualTo(204);
        assertThat(assign(employeeMembership, TODAY, "{\"departmentId\":\"" + child + "\"}").statusCode())
                .isEqualTo(404);
    }

    @Test
    void delegationIsLimitedDirectAndEndsAtOnce() throws Exception {
        var context = new TenantContext(workspaceA);
        var giver = signedIn(employee);
        LocalDate end = TODAY.plusDays(3);
        record Bad(UUID delegate, LocalDate from, LocalDate to, String code) {}
        for (var bad : List.of(new Bad(employeeMembership, TODAY, end, "SELF_DELEGATION"),
                new Bad(hrMembership, TODAY.minusDays(1), end, "DATE_IN_PAST"),
                new Bad(hrMembership, end, TODAY, "PERIOD_INVALID"),
                new Bad(hrMembership, TODAY, TODAY.plusDays(Delegations.MAX_DAYS), "PERIOD_INVALID"))) {
            assertThat(code(call(giver, "POST", workspaceA, "delegations",
                    delegation(bad.delegate(), bad.from(), bad.to())))).isEqualTo(bad.code());
        }
        UUID id = delegate(giver, hrMembership, TODAY, end);
        assertThat(code(call(giver, "POST", workspaceA, "delegations", delegation(adminMembership, end, end))))
                .isEqualTo("DELEGATION_OVERLAP");

        assertThat(canAct(context, hrMembership, employeeMembership, TODAY.minusDays(1))).isFalse();
        assertThat(canAct(context, hrMembership, employeeMembership, TODAY)).isTrue();
        assertThat(canAct(context, hrMembership, employeeMembership, end)).isTrue();
        assertThat(canAct(context, hrMembership, employeeMembership, end.plusDays(1))).isFalse();
        assertThat(canAct(new TenantContext(workspaceB), hrMembership, employeeMembership, TODAY)).isFalse();

        // HR delegates onwards, which covers only HR's own work.
        delegate(hrBrowser, adminMembership, TODAY, end);
        assertThat(canAct(context, adminMembership, hrMembership, TODAY)).isTrue();
        assertThat(canAct(context, adminMembership, employeeMembership, TODAY)).isFalse();

        // The delegate cannot end it. The delegator can.
        assertThat(call(hrBrowser, "DELETE", workspaceA, "delegations/" + id, null).statusCode()).isEqualTo(404);
        assertThat(call(giver, "DELETE", workspaceA, "delegations/" + id, null).statusCode()).isEqualTo(204);
        assertThat(canAct(context, hrMembership, employeeMembership, TODAY)).isFalse();
    }

    @Test
    void aReturningMemberDoesNotRegainDelegations() throws Exception {
        var context = new TenantContext(workspaceA);
        delegate(signedIn(employee), hrMembership, TODAY, TODAY.plusDays(3));
        var admin = signedIn(adminA);
        assertThat(call(admin, "GET", workspaceA, "delegations", null).body()).contains(hr.displayName());
        assertThat(call(admin, "DELETE", workspaceA, "members/" + hrMembership, null).statusCode()).isEqualTo(204);
        assertThat(canAct(context, hrMembership, employeeMembership, TODAY)).isFalse();
        assertThat(join(workspaceA, hr, Role.HR)).isEqualTo(hrMembership);
        assertThat(canAct(context, hrMembership, employeeMembership, TODAY)).isFalse();
        assertThat(auditActions(workspaceA)).contains("MEMBER_REVOKED", "DELEGATION_REVOKED");
    }

    private boolean canAct(TenantContext context, UUID delegate, UUID delegator, LocalDate date) {
        return delegations.canActFor(context, delegate, delegator, RequestType.LEAVE, date);
    }

    private HttpResponse<String> assign(UUID member, LocalDate from, String body) throws Exception {
        return call(adminBrowser, "PUT", workspaceA, "assignments/" + member + "/" + from, body);
    }

    private UUID delegate(Browser browser, UUID delegate, LocalDate from, LocalDate to) throws Exception {
        return create(browser, workspaceA, "delegations", delegation(delegate, from, to));
    }

    private UUID create(Browser browser, UUID workspace, String path, String body) throws Exception {
        var response = call(browser, "POST", workspace, path, body);
        assertThat(response.statusCode()).isEqualTo(201);
        return UUID.fromString(body(response).get("id").asString());
    }

    private static HttpResponse<String> call(Browser browser, String method, UUID workspace, String path, String body)
            throws Exception {
        return browser.send(method, "/api/workspaces/" + workspace + "/" + path, body, true);
    }

    private static String manager(UUID id) {
        return "{\"managerId\":\"" + id + "\"}";
    }

    private static String delegation(UUID delegate, LocalDate from, LocalDate to) {
        return "{\"delegateId\":\"" + delegate + "\",\"requestType\":\"LEAVE\",\"startsOn\":\"" + from
                + "\",\"endsOn\":\"" + to + "\"}";
    }
}
