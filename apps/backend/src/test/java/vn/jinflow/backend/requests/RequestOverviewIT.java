package vn.jinflow.backend.requests;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import vn.jinflow.backend.identity.Account;
import vn.jinflow.backend.identity.ApiTest;
import vn.jinflow.backend.identity.Role;
import vn.jinflow.backend.organization.Assignments;
import vn.jinflow.backend.organization.BusinessDate;
import vn.jinflow.backend.organization.Structure;

/** Department A has a team below it. Department B stands next to them. Everybody reports to the same manager. */
class RequestOverviewIT extends ApiTest {
    private static final LocalDate TODAY = BusinessDate.today();

    @Autowired private Assignments assignments;
    @Autowired private Structure structure;

    private UUID departmentA;
    private UUID teamOfA;
    private UUID departmentB;
    private Account manager;
    private UUID managerId;
    private Account head;
    private UUID headId;
    private Browser headBrowser;
    private Person inA;
    private Person inTeam;
    private Person inB;
    private Person nowhere;

    private record Person(Account account, UUID id, UUID request) {}

    @BeforeEach
    void departments() throws Exception {
        everyDayIsAWorkday(workspaceA);
        departmentA = structure.createDepartment(adminA.id(), workspaceA, "Phòng A", null, null);
        teamOfA = structure.createDepartment(adminA.id(), workspaceA, "Tổ A1", departmentA, null);
        departmentB = structure.createDepartment(adminA.id(), workspaceA, "Phòng B", null, null);
        manager = account(false);
        managerId = join(workspaceA, manager);
        head = account(false);
        headId = join(workspaceA, head, Role.DEPARTMENT_HEAD);
        place(headId, departmentA, null);
        inA = person(departmentA);
        inTeam = person(teamOfA);
        inB = person(departmentB);
        nowhere = person(null);
        headBrowser = signedIn(head);
    }

    @Test
    void aHeadSeesTheDepartmentAndEverythingBelowItOnly() throws Exception {
        assertSees(headBrowser, inA, inTeam);
        var page = overview(headBrowser);
        assertThat(page.toString()).doesNotContain(inB.account().displayName(), nowhere.account().displayName(),
                "Phòng B");
        assertThat(page.get("items").valueStream().map(item -> item.at("/request/department").asString()).toList())
                .containsExactlyInAnyOrder("Phòng A", "Tổ A1");
        // Past the end the total still counts nobody else.
        var beyond = body(get(headBrowser, "requests/overview?page=2"));
        assertThat(beyond.get("items").size()).isZero();
        assertThat(beyond.get("total").asInt()).isEqualTo(2);
        // Following a request does not open it.
        for (Person person : List.of(inA, inTeam, inB)) {
            assertThat(get(headBrowser, "requests/" + person.request()).statusCode()).isEqualTo(404);
        }
    }

    @Test
    void theOverviewLeavesOutWhatWasWritten() throws Exception {
        assertThat(signedIn(manager).send("POST", path("requests/" + inA.request() + "/decision"),
                "{\"version\":1,\"decision\":\"RETURN\",\"reason\":\"Lý do riêng tư\"}", true).statusCode()).isEqualTo(204);
        var page = overview(headBrowser);
        assertThat(page.toString()).doesNotContain("Lý do riêng tư", "UNPAID", "không lương", "days",
                manager.displayName());
        for (var item : page.get("items").valueStream().toList()) {
            assertThat(item.get("request").propertyNames()).containsExactlyInAnyOrder("id", "requestType", "number",
                    "status", "requester", "department", "createdAt");
            assertThat(item.get("leave").propertyNames())
                    .containsExactlyInAnyOrder("startsOn", "endsOn", "cancels", "cancelled");
            assertThat(item.at("/leave/startsOn").asString()).isEqualTo(TODAY.plusDays(3).toString());
        }
        assertThat(page.get("items").valueStream().map(item -> item.at("/request/status").asString()).toList())
                .containsExactlyInAnyOrder("RETURNED", "PENDING");
    }

    @Test
    void movingPeopleOrTakingTheRoleBackCountsForTheNextRequest() throws Exception {
        place(inTeam.id(), departmentB, managerId);
        assertSees(headBrowser, inA);
        place(headId, departmentB, null);
        assertSees(headBrowser, inTeam, inB);
        // A change that starts tomorrow does not count yet.
        assignments.assign(adminA.id(), workspaceA, headId, TODAY.plusDays(1), departmentA, null, null);
        assertSees(headBrowser, inTeam, inB);
        place(headId, null, null);
        assertSees(headBrowser);

        memberships.changeRoles(adminA.id(), workspaceA, headId, Set.of());
        assertThat(get(headBrowser, "requests/overview").statusCode()).isEqualTo(403);
    }

    @Test
    void eachScopeCountsForItsOwnPeopleAndTheyAddUp() throws Exception {
        scopes("DEPARTMENT");
        assertSees(headBrowser, inA);
        scopes("TEAM");
        assertSees(headBrowser);
        place(inB.id(), departmentB, headId);
        assertSees(headBrowser, inB);
        scopes("WORKSPACE");
        assertSees(headBrowser, inA, inTeam, inB, nowhere);

        // HR is given a second scope of the same permission.
        scopes("DEPARTMENT");
        jdbc.sql("""
                insert into workspace_role_permission (tenant_id, role_id, permission, scope)
                select tenant_id, id, 'REQUEST_SUMMARY_READ', 'TEAM' from workspace_role
                where tenant_id = ? and code = 'HR'
                """).param(workspaceA).update();
        memberships.changeRoles(adminA.id(), workspaceA, headId, Set.of(Role.HR, Role.DEPARTMENT_HEAD));
        assertSees(headBrowser, inA, inB);
    }

    @Test
    void nobodyElseGetsAnOverview() throws Exception {
        var hr = account(false);
        join(workspaceA, hr, Role.HR);
        for (var member : List.of(adminA, hr, inA.account())) {
            assertThat(get(signedIn(member), "requests/overview").statusCode()).isEqualTo(403);
        }
        // Heading a department elsewhere is worth nothing here, and the other way round.
        for (var outsider : List.of(adminB, platform)) {
            assertThat(get(signedIn(outsider), "requests/overview").statusCode()).isEqualTo(404);
        }
        join(workspaceB, head);
        String inOther = "/api/workspaces/" + workspaceB + "/requests/overview";
        assertThat(headBrowser.get(inOther).statusCode()).isEqualTo(403);
        join(workspaceB, head, Role.DEPARTMENT_HEAD);
        jdbc.sql("""
                update workspace_role_permission set scope = 'WORKSPACE'
                where tenant_id = ? and permission = 'REQUEST_SUMMARY_READ'
                """).param(workspaceB).update();
        assertThat(body(headBrowser.get(inOther)).get("total").asInt()).isZero();
    }

    private Person person(UUID department) throws Exception {
        var account = account(false);
        UUID id = join(workspaceA, account);
        place(id, department, managerId);
        var day = TODAY.plusDays(3);
        var response = signedIn(account).post(path("leave-requests"), "{\"key\":\"" + UUID.randomUUID()
                + "\",\"leave\":{\"type\":\"UNPAID\",\"startsOn\":\"" + day + "\",\"endsOn\":\"" + day + "\"}}");
        assertThat(response.statusCode()).as(response.body()).isEqualTo(201);
        return new Person(account, id, UUID.fromString(body(response).get("id").asString()));
    }

    private void place(UUID member, UUID department, UUID manager) {
        assignments.assign(adminA.id(), workspaceA, member, TODAY, department, null, manager);
    }

    private void scopes(String scope) {
        jdbc.sql("""
                update workspace_role_permission set scope = ? where tenant_id = ? and permission = 'REQUEST_SUMMARY_READ'
                """).params(scope, workspaceA).update();
    }

    private void assertSees(Browser browser, Person... people) throws Exception {
        var page = overview(browser);
        assertThat(page.get("items").valueStream().map(item -> UUID.fromString(item.at("/request/id").asString()))
                .toList()).containsExactlyInAnyOrder(
                        List.of(people).stream().map(Person::request).toArray(UUID[]::new));
        assertThat(page.get("total").asInt()).isEqualTo(people.length);
    }

    private JsonNode overview(Browser browser) throws Exception {
        var response = get(browser, "requests/overview");
        assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
        return body(response);
    }

    private HttpResponse<String> get(Browser browser, String path) throws Exception {
        return browser.get(path(path));
    }

    private String path(String path) {
        return "/api/workspaces/" + workspaceA + "/" + path;
    }
}
