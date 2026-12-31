package vn.jinflow.backend.forms;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.util.List;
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

/** Employee sells and reports to lead. Two people keep the books, one of them in a team below accounting. */
class RouteDesignIT extends ApiTest {
    private static final LocalDate TODAY = BusinessDate.today();
    private static final String MANAGER = "{\"kind\":\"MANAGER\",\"level\":1}";

    @Autowired private Assignments assignments;
    @Autowired private Structure structure;

    private Account lead;
    private Account bookkeeper;
    private Account clerk;
    private UUID employeeId;
    private UUID leadId;
    private UUID bookkeeperId;
    private UUID clerkId;
    private UUID sales;
    private UUID accounting;
    private UUID payables;
    private UUID chief;
    private Browser employeeBrowser;
    private Browser leadBrowser;
    private Browser bookkeeperBrowser;
    private Browser clerkBrowser;
    private Browser adminBrowser;

    @BeforeEach
    void people() throws Exception {
        var employee = account(false);
        lead = account(false);
        bookkeeper = account(false);
        clerk = account(false);
        employeeId = join(workspaceA, employee);
        leadId = join(workspaceA, lead);
        bookkeeperId = join(workspaceA, bookkeeper);
        clerkId = join(workspaceA, clerk);
        sales = structure.createDepartment(adminA.id(), workspaceA, "Kinh doanh", null, null);
        accounting = structure.createDepartment(adminA.id(), workspaceA, "Kế toán", null, bookkeeperId);
        payables = structure.createDepartment(adminA.id(), workspaceA, "Công nợ", accounting, null);
        chief = structure.createPosition(adminA.id(), workspaceA, "Kế toán trưởng");
        assign(employeeId, sales, null, leadId);
        assign(bookkeeperId, accounting, chief, null);
        assign(clerkId, payables, null, bookkeeperId);
        employeeBrowser = signedIn(employee);
        leadBrowser = signedIn(lead);
        bookkeeperBrowser = signedIn(bookkeeper);
        clerkBrowser = signedIn(clerk);
        adminBrowser = signedIn(adminA);
    }

    @Test
    void theRequestFollowsItsBranchOnly() throws Exception {
        String type = publish(MANAGER, fork(branch("Lớn", rule("ANY", least("50")), group(accounting, null)),
                branch("Kinh doanh nhỏ", rule("ALL", in("DEPARTMENT", sales),
                        "{\"subject\":\"FIELD\",\"fieldId\":\"cost\",\"operator\":\"BELOW\",\"to\":10}")),
                branch("Còn lại", null, headOf(accounting))));
        assertThat(applies(type, "")).containsExactly("true", "null", "null");
        assertThat(applies(type, "60")).containsExactly("true", "true", "false");

        UUID small = submit(type, "9");
        assertThat(decide(leadBrowser, small, 1, "APPROVE")).isEqualTo(204);
        assertThat(state(small)).isEqualTo("APPROVED 1/1");

        UUID medium = submit(type, "10");
        assertThat(state(medium)).isEqualTo("PENDING 1/2");
        assertThat(decide(leadBrowser, medium, 1, "APPROVE")).isEqualTo(204);
        assertThat(decide(clerkBrowser, medium, 2, "APPROVE")).isEqualTo(404);
        assertThat(decide(bookkeeperBrowser, medium, 2, "APPROVE")).isEqualTo(204);
        assertThat(state(medium)).isEqualTo("APPROVED 2/2");

        // The branch depends on where the requester works on the day of sending.
        assign(employeeId, null, null, leadId);
        assertThat(applies(type, "9")).containsExactly("true", "false", "true");
        assertThat(state(submit(type, "9"))).isEqualTo("PENDING 1/2");
    }

    @Test
    void anyoneInAGroupCanDecideOnceForAll() throws Exception {
        String type = publish(group(accounting, null));
        assertThat(names(type, "1")).containsExactlyInAnyOrder(bookkeeper.displayName(), clerk.displayName());
        UUID id = submit(type, "1");
        for (var member : List.of(bookkeeperBrowser, clerkBrowser)) {
            assertThat(inbox(member)).containsExactly(id);
        }
        assertThat(decide(leadBrowser, id, 1, "APPROVE")).isEqualTo(404);
        assertThat(decide(clerkBrowser, id, 1, "APPROVE")).isEqualTo(204);
        assertThat(state(id)).isEqualTo("APPROVED 1/1");
        // It leaves the other inbox, and someone who did not decide can no longer read it.
        assertThat(inbox(bookkeeperBrowser)).isEmpty();
        assertThat(call(bookkeeperBrowser, "GET", "requests/" + id, null).statusCode()).isEqualTo(404);
        assertThat(call(clerkBrowser, "GET", "requests/" + id, null).statusCode()).isEqualTo(200);

        // Both a department and a position narrow the group.
        assertThat(names(publish(group(accounting, chief)), "1")).containsExactly(bookkeeper.displayName());
        assertThat(names(publish(group(null, chief)), "1")).containsExactly(bookkeeper.displayName());
        assertThat(names(publish(group(sales, null)), "1")).containsExactly(lead.displayName());
    }

    @Test
    void nobodyDecidesForThemselvesThroughAGroupPersonOrHead() throws Exception {
        String group = publish(group(accounting, null));
        String person = publish("{\"kind\":\"PERSON\",\"memberId\":\"" + clerkId + "\"}");
        String head = publish(headOf(accounting));
        assertThat(names(clerkBrowser, group)).containsExactly(bookkeeper.displayName());
        assertThat(names(clerkBrowser, person)).containsExactly(bookkeeper.displayName());
        assertThat(names(employeeBrowser, person)).containsExactly(clerk.displayName());
        // The head has nobody above, so their own request finds no one.
        assertThat(names(bookkeeperBrowser, head)).containsExactly((String) null);
        assertThat(names(employeeBrowser, head)).containsExactly(bookkeeper.displayName());

        memberships.revoke(adminA.id(), workspaceA, clerkId);
        assertThat(names(employeeBrowser, person)).containsExactly((String) null);
        assertThat(names(employeeBrowser, group)).containsExactly(bookkeeper.displayName());
        assertThat(code(call(employeeBrowser, "POST", "form-requests", submission(person, "1"))))
                .isEqualTo("NO_APPROVER");
    }

    @Test
    void anEmptyGroupWaitsUntilSomeoneJoins() throws Exception {
        String type = publish(MANAGER, group(payables, null));
        UUID id = submit(type, "1");
        assign(clerkId, null, null, null);
        assertThat(decide(leadBrowser, id, 1, "APPROVE")).isEqualTo(204);
        assertThat(state(id)).isEqualTo("PENDING 2/2");
        assertThat(code(reroute(id, 2))).isEqualTo("NO_APPROVER");
        assign(clerkId, payables, null, null);
        assertThat(reroute(id, 2).statusCode()).isEqualTo(204);
        assertThat(decide(clerkBrowser, id, 3, "APPROVE")).isEqualTo(204);
        assertThat(state(id)).isEqualTo("APPROVED 2/2");
    }

    @Test
    void aGroupThatIsTooLargeIsNobody() throws Exception {
        String type = publish(group(accounting, null));
        for (int count = 2; count < 30; count++) {
            assign(join(workspaceA, account(false)), accounting, null, null);
        }
        assertThat(names(type, "1")).hasSize(30);
        UUID id = submit(type, "1");
        var detail = body(call(clerkBrowser, "GET", "requests/" + id, null)).get("request");
        assertThat(detail.get("approver").asString()).endsWith(" và 26 người khác");
        assign(join(workspaceA, account(false)), accounting, null, null);
        assertThat(names(type, "1")).containsExactly((String) null);
        assertThat(code(call(employeeBrowser, "POST", "form-requests", submission(type, "1"))))
                .isEqualTo("NO_APPROVER");
    }

    @Test
    void aSimulationShowsTheRealRouteAndLeavesNothingBehind() throws Exception {
        String[] steps = {MANAGER, fork(branch("Lớn", rule("ANY", least("50")), group(accounting, null)),
                branch("Còn lại", null, headOf(accounting)))};
        String type = publish(steps);
        long audited = count("select count(*) from audit_event where tenant_id = ?", workspaceA);
        for (String cost : List.of("", "10", "50")) {
            assertThat(simulate(adminBrowser, employeeId, cost, steps).body()).as(cost)
                    .isEqualTo(route(employeeBrowser, type, cost).body());
        }
        assertThat(count("select count(*) from approval_request where tenant_id = ?", workspaceA)).isZero();
        assertThat(count("select count(*) from audit_event where tenant_id = ?", workspaceA)).isEqualTo(audited);

        assertThat(code(simulate(adminBrowser, employeeId, "10", fork(branch("Lớn", rule("ANY", least("50")), MANAGER),
                branch("Còn lại", null))))).isEqualTo("FORM_STEPS_REQUIRED");
        // The same people cannot be looked up from outside, for a stranger, or without the right to.
        UUID stranger = join(workspaceB, account(false));
        assertThat(simulate(adminBrowser, stranger, "10", steps).statusCode()).isEqualTo(404);
        assertThat(simulate(signedIn(adminB), employeeId, "10", steps).statusCode()).isEqualTo(404);
        assertThat(simulate(employeeBrowser, employeeId, "10", steps).statusCode()).isEqualTo(403);
        var hr = account(false);
        join(workspaceA, hr, Role.HR);
        for (String permission : List.of("REQUEST_TYPE_MANAGE", "ORGANIZATION_READ")) {
            jdbc.sql("""
                    update workspace_role_permission set permission = ?, scope = 'WORKSPACE' where role_id = (
                        select id from workspace_role where tenant_id = ? and code = 'HR')
                    """).params(permission, workspaceA).update();
            assertThat(simulate(signedIn(hr), employeeId, "10", steps).statusCode()).as(permission).isEqualTo(403);
        }
    }

    @Test
    void whatADefinitionNamesMustBeInUseHere() throws Exception {
        UUID elsewhere = structure.createDepartment(adminB.id(), workspaceB, "Nơi khác", null, null);
        UUID stranger = join(workspaceB, account(false));
        UUID position = structure.createPosition(adminB.id(), workspaceB, "Nơi khác");
        assertThat(refused(headOf(elsewhere))).isEqualTo("FORM_DEPARTMENT_INVALID");
        assertThat(refused(group(elsewhere, null))).isEqualTo("FORM_DEPARTMENT_INVALID");
        assertThat(refused(group(accounting, position))).isEqualTo("FORM_POSITION_INVALID");
        assertThat(refused("{\"kind\":\"PERSON\",\"memberId\":\"" + stranger + "\"}")).isEqualTo("FORM_PERSON_INVALID");
        assertThat(refused(fork(branch("A", rule("ANY", in("DEPARTMENT", elsewhere)), MANAGER),
                branch("Còn lại", null, MANAGER)))).isEqualTo("FORM_DEPARTMENT_INVALID");
        assertThat(refused(fork(branch("A", rule("ANY", in("POSITION", position)), MANAGER),
                branch("Còn lại", null, MANAGER)))).isEqualTo("FORM_POSITION_INVALID");
        // The name of a person of another workspace does not leak either.
        String type = create("{\"kind\":\"PERSON\",\"memberId\":\"" + stranger + "\"}");
        assertThat(body(call(adminBrowser, "GET", "form-types/" + type, null)).get("people").size()).isZero();
        type = create("{\"kind\":\"PERSON\",\"memberId\":\"" + clerkId + "\"}");
        assertThat(body(call(adminBrowser, "GET", "form-types/" + type, null)).get("people").get(clerkId.toString())
                .asString()).isEqualTo(clerk.displayName());
        // Neither approvers nor branches, and both at once.
        assertThat(call(adminBrowser, "POST", "form-types", create("X", "{}")).statusCode()).isEqualTo(400);
        assertThat(call(adminBrowser, "POST", "form-types", create("X", "{\"kind\":\"MANAGER\",\"level\":1,\"branches\":["
                + branch("Còn lại", null, MANAGER) + "]}")).statusCode()).isEqualTo(400);
    }

    /** A release from before branches existed is stored in the old form and must still equal its own draft. */
    @Test
    void savingAnEarlierDefinitionAgainChangesNothing() throws Exception {
        String type = publish(MANAGER);
        String stored = "{\"fields\":[{\"id\":\"cost\",\"label\":\"Chi phí\",\"kind\":\"MONEY\",\"required\":true,"
                + "\"hint\":null,\"unit\":null,\"options\":null}],\"steps\":[{\"kind\":\"MANAGER\",\"level\":1,"
                + "\"positionId\":null,\"condition\":null,\"mode\":null,\"others\":null}]}";
        jdbc.sql("update form_release set definition = cast(? as jsonb) where tenant_id = ? and code = ?")
                .params(stored, workspaceA, type).update();
        assertThat(call(adminBrowser, "PUT", "form-types/" + type, "{\"revision\":1,\"name\":\"" + name(type)
                + "\",\"definition\":" + stored + "}").statusCode()).isEqualTo(200);
        assertThat(body(call(adminBrowser, "GET", "form-types/" + type, null)).get("changed").asBoolean()).isFalse();
        UUID id = submit(type, "1");
        assertThat(decide(leadBrowser, id, 1, "APPROVE")).isEqualTo(204);
        assertThat(state(id)).isEqualTo("APPROVED 1/1");
    }

    private static String fork(String... branches) {
        return "{\"branches\":[" + String.join(",", branches) + "]}";
    }

    private static String branch(String name, String rule, String... steps) {
        return "{\"name\":\"" + name + "\",\"when\":" + rule + ",\"steps\":[" + String.join(",", steps) + "]}";
    }

    private static String rule(String match, String... checks) {
        return "{\"match\":\"" + match + "\",\"checks\":[" + String.join(",", checks) + "]}";
    }

    private static String least(String from) {
        return "{\"subject\":\"FIELD\",\"fieldId\":\"cost\",\"operator\":\"AT_LEAST\",\"from\":" + from + "}";
    }

    private static String in(String subject, UUID id) {
        return "{\"subject\":\"" + subject + "\",\"operator\":\"IN\",\"values\":[\"" + id + "\"]}";
    }

    private static String headOf(UUID department) {
        return "{\"kind\":\"HEAD_OF\",\"departmentId\":\"" + department + "\"}";
    }

    private static String group(UUID department, UUID position) {
        return "{\"kind\":\"GROUP\"" + (department == null ? "" : ",\"departmentId\":\"" + department + "\"")
                + (position == null ? "" : ",\"positionId\":\"" + position + "\"") + "}";
    }

    private static String definition(String... steps) {
        return "{\"fields\":[{\"id\":\"cost\",\"label\":\"Chi phí\",\"kind\":\"MONEY\",\"required\":true}],"
                + "\"steps\":[" + String.join(",", steps) + "]}";
    }

    private static String create(String name, String... steps) {
        return "{\"name\":\"" + name + "\",\"definition\":" + definition(steps) + "}";
    }

    private String create(String step) throws Exception {
        var response = call(adminBrowser, "POST", "form-types", create("Mua " + UUID.randomUUID(), step));
        assertThat(response.statusCode()).as(response.body()).isEqualTo(201);
        return body(response).get("code").asString();
    }

    private String publish(String... steps) throws Exception {
        var response = call(adminBrowser, "POST", "form-types", create("Mua " + UUID.randomUUID(), steps));
        assertThat(response.statusCode()).as(response.body()).isEqualTo(201);
        String type = body(response).get("code").asString();
        response = call(adminBrowser, "POST", "form-types/" + type + "/publish", "{\"revision\":1}");
        assertThat(response.statusCode()).as(response.body()).isEqualTo(204);
        return type;
    }

    private String refused(String step) throws Exception {
        return code(call(adminBrowser, "POST", "form-types/" + create(step) + "/publish", "{\"revision\":1}"));
    }

    private String name(String type) {
        return jdbc.sql("select draft_name from form_type where tenant_id = ? and code = ?").params(workspaceA, type)
                .query(String.class).single();
    }

    private static String data(String cost) {
        return cost.isEmpty() ? "{}" : "{\"cost\":\"" + cost + "\"}";
    }

    private static String submission(String type, String cost) {
        return "{\"key\":\"" + UUID.randomUUID() + "\",\"requestType\":\"" + type + "\",\"release\":1,\"data\":"
                + data(cost) + "}";
    }

    private UUID submit(String type, String cost) throws Exception {
        var response = call(employeeBrowser, "POST", "form-requests", submission(type, cost));
        assertThat(response.statusCode()).as(response.body()).isEqualTo(201);
        return UUID.fromString(body(response).get("id").asString());
    }

    private HttpResponse<String> simulate(Browser browser, UUID member, String cost, String... steps)
            throws Exception {
        return call(browser, "POST", "form-types/simulation", "{\"memberId\":\"" + member + "\",\"definition\":"
                + definition(steps) + ",\"data\":" + data(cost) + "}");
    }

    private HttpResponse<String> route(Browser browser, String type, String cost) throws Exception {
        return call(browser, "POST", "request-types/" + type + "/route",
                "{\"release\":1,\"data\":" + data(cost) + "}");
    }

    private List<String> applies(String type, String cost) throws Exception {
        return body(route(employeeBrowser, type, cost)).valueStream().map(step -> step.get("applies").toString())
                .toList();
    }

    private List<String> names(String type, String cost) throws Exception {
        return names(body(route(employeeBrowser, type, cost)));
    }

    private List<String> names(Browser browser, String type) throws Exception {
        return names(body(route(browser, type, "1")));
    }

    private static List<String> names(JsonNode steps) {
        return steps.get(0).get("approvers").valueStream().map(item -> item.get("approver"))
                .map(name -> name.isNull() ? null : name.asString()).toList();
    }

    private List<UUID> inbox(Browser browser) throws Exception {
        return body(call(browser, "GET", "requests/inbox", null)).get("items").valueStream()
                .map(item -> UUID.fromString(item.at("/request/id").asString())).toList();
    }

    private int decide(Browser browser, UUID id, int version, String decision) throws Exception {
        return call(browser, "POST", "requests/" + id + "/decision",
                "{\"version\":" + version + ",\"decision\":\"" + decision + "\"}").statusCode();
    }

    private HttpResponse<String> reroute(UUID id, int version) throws Exception {
        return call(adminBrowser, "POST", "pending-requests/" + id + "/reroute", "{\"version\":" + version + "}");
    }

    private String state(UUID id) {
        return jdbc.sql("select status || ' ' || level || '/' || levels from approval_request where id = ?").param(id)
                .query(String.class).single();
    }

    private void assign(UUID member, UUID department, UUID position, UUID manager) {
        assignments.assign(adminA.id(), workspaceA, member, TODAY, department, position, manager);
    }

    private HttpResponse<String> call(Browser browser, String method, String path, String body) throws Exception {
        return browser.send(method, "/api/workspaces/" + workspaceA + "/" + path, body, true);
    }
}
