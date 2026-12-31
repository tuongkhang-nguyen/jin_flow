package vn.jinflow.backend.workflow;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import vn.jinflow.backend.identity.Account;
import vn.jinflow.backend.identity.ApiTest;
import vn.jinflow.backend.organization.Assignments;
import vn.jinflow.backend.organization.BusinessDate;
import vn.jinflow.backend.organization.Structure;

/** Employee reports to lead, lead to head, head to nobody. Reader works in the department that is told. */
class DeadlinesIT extends ApiTest {
    private static final LocalDate TODAY = BusinessDate.today();

    @Autowired private Assignments assignments;
    @Autowired private Structure structure;
    @Autowired private Deadlines deadlines;

    private Account employee;
    private Account lead;
    private Account head;
    private Account reader;
    private UUID employeeId;
    private UUID leadId;
    private UUID headId;
    private UUID readerId;
    private UUID accounting;

    @BeforeEach
    void people() {
        employee = account(false);
        lead = account(false);
        head = account(false);
        reader = account(false);
        employeeId = join(workspaceA, employee);
        leadId = join(workspaceA, lead);
        headId = join(workspaceA, head);
        readerId = join(workspaceA, reader);
        accounting = structure.createDepartment(adminA.id(), workspaceA, "Kế toán", null, readerId);
        assign(employeeId, null, leadId);
        assign(leadId, null, headId);
        assign(readerId, accounting, null);
    }

    @Test
    void theApproverIsRemindedOnceBeforeAndOnceAfterTheDeadline() throws Exception {
        UUID id = submit(publish(manager("DAYS", 2, 1, false)));
        assertThat(kinds(leadId)).containsExactly("APPROVAL_NEEDED");
        assertThat(detail(employee, id).get("dueAt").isNull()).isFalse();
        assertThat(detail(employee, id).get("overdue").asBoolean()).isFalse();
        deadlines.run();
        assertThat(kinds(leadId)).containsExactly("APPROVAL_NEEDED");

        read(lead, id);
        pass(id, "remind_at");
        deadlines.run();
        assertThat(kinds(leadId)).containsExactly("DUE_SOON");
        assertThat(unread(lead)).isEqualTo(1);
        read(lead, id);
        deadlines.run();
        assertThat(unread(lead)).isZero();

        pass(id, "due_at");
        deadlines.run();
        assertThat(kinds(leadId)).containsExactly("OVERDUE");
        assertThat(detail(employee, id).get("overdue").asBoolean()).isTrue();
        assertThat(item(lead, "requests/inbox").at("/request/overdue").asBoolean()).isTrue();
        read(lead, id);
        deadlines.run();
        assertThat(unread(lead)).isZero();
        // Being late changes nothing about the right to decide, and the version the lead saw is still good.
        assertThat(decide(lead, id, 1)).isEqualTo(204);
        assertThat(state(id)).isEqualTo("APPROVED 1/1");
        assertThat(kinds(leadId)).isEmpty();
    }

    @Test
    void theManagerTakesOverUntilNobodyIsLeft() throws Exception {
        UUID id = submit(publish(manager("HOURS", 4, null, true)));
        pass(id, "due_at");
        deadlines.run();
        assertThat(approvers(id)).containsExactly(headId);
        assertThat(kinds(leadId)).isEmpty();
        assertThat(kinds(headId)).containsExactly("APPROVAL_NEEDED");
        assertThat(jdbc.sql("select due_at > now() and not overdue from approval_slot where request_id = ?").param(id)
                .query(Boolean.class).single()).isTrue();
        // The lead lost the request together with the task.
        assertThat(get(lead, "requests/" + id).statusCode()).isEqualTo(404);
        var event = detail(employee, id).get("events").get(1);
        assertThat(event.get("kind").asString()).isEqualTo("ESCALATED");
        assertThat(event.get("actor").asString()).isEqualTo(lead.displayName());
        assertThat(event.get("related").asString()).isEqualTo(head.displayName());
        assertThat(auditActions(workspaceA)).contains("REQUEST_ESCALATED");

        UUID adminId = membership(adminA);
        pass(id, "due_at");
        deadlines.run();
        deadlines.run();
        assertThat(approvers(id)).containsExactly(headId);
        assertThat(kinds(headId)).containsExactly("OVERDUE");
        assertThat(kinds(adminId)).containsExactly("UNATTENDED");
        assertThat(unread(adminA)).isEqualTo(1);
        assertThat(item(adminA, "pending-requests").get("overdue").asBoolean()).isTrue();
        assertThat(decide(head, id, 2)).isEqualTo(204);
        assertThat(state(id)).isEqualTo("APPROVED 1/1");
        assertThat(kinds(adminId)).isEmpty();
    }

    @Test
    void aRequestNeverComesBackToItsSenderOrTwiceToTheSamePerson() throws Exception {
        // The requester is the manager of the person who has to decide.
        assign(employeeId, null, null);
        assign(leadId, null, employeeId);
        String person = "{\"kind\":\"PERSON\",\"memberId\":\"" + leadId + "\",";
        UUID id = submit(publish(person + deadline("DAYS", 1, null, true) + "}"));
        pass(id, "due_at");
        deadlines.run();
        assertThat(approvers(id)).containsExactly(leadId);
        assertThat(kinds(employeeId)).isEmpty();
        assertThat(kinds(leadId)).containsExactly("OVERDUE");
        assertThat(kinds(membership(adminA))).containsExactly("UNATTENDED");

        assign(leadId, null, headId);
        assign(headId, null, readerId);
        id = submit(publish(person + deadline("DAYS", 1, null, true) + ",\"mode\":\"ALL\",\"others\":["
                + "{\"kind\":\"PERSON\",\"memberId\":\"" + headId + "\"}]}"));
        assertThat(decide(head, id, 1)).isEqualTo(204);
        pass(id, "due_at");
        deadlines.run();
        // The head has already agreed and must not give both consents.
        assertThat(approvers(id)).containsExactly(readerId, headId);
        assertThat(state(id)).isEqualTo("PENDING 1/1");
        assertThat(decide(reader, id, 3)).isEqualTo(204);
        assertThat(state(id)).isEqualTo("APPROVED 1/1");
    }

    @Test
    void twoRunsAtOnceDoItOnce() throws Exception {
        assign(headId, null, readerId);
        UUID id = submit(publish(manager("DAYS", 1, null, true)));
        pass(id, "due_at");
        CompletableFuture.allOf(CompletableFuture.runAsync(deadlines::run), CompletableFuture.runAsync(deadlines::run),
                CompletableFuture.runAsync(deadlines::run)).join();
        assertThat(approvers(id)).containsExactly(headId);
        assertThat(jdbc.sql("select count(*) from approval_event where request_id = ? and kind = 'ESCALATED'")
                .param(id).query(Long.class).single()).isEqualTo(1);
    }

    @Test
    void aRequestSomebodyIsDecidingOnIsLeftForTheNextRun() throws Exception {
        UUID id = submit(publish(manager("DAYS", 1, null, true)));
        pass(id, "due_at");
        transaction.executeWithoutResult(deciding -> {
            jdbc.sql("select id from approval_request where id = ? for update").param(id).query(UUID.class).single();
            assertThat(CompletableFuture.runAsync(deadlines::run)).succeedsWithin(Duration.ofSeconds(10));
        });
        assertThat(approvers(id)).containsExactly(leadId);
        deadlines.run();
        assertThat(approvers(id)).containsExactly(headId);
    }

    @Test
    void nothingHappensInASuspendedWorkspaceOrOnceDecided() throws Exception {
        UUID id = submit(publish(manager("DAYS", 1, null, true)));
        pass(id, "due_at");
        jdbc.sql("update workspace set status = 'SUSPENDED' where id = ?").param(workspaceA).update();
        deadlines.run();
        assertThat(approvers(id)).containsExactly(leadId);
        jdbc.sql("update workspace set status = 'ACTIVE' where id = ?").param(workspaceA).update();
        assertThat(decide(lead, id, 1)).isEqualTo(204);
        deadlines.run();
        assertThat(state(id)).isEqualTo("APPROVED 1/1");
        assertThat(kinds(headId)).isEmpty();
    }

    @Test
    void viewersReadFromTheirPointOnButNeverDecide() throws Exception {
        UUID id = submit(publish(manager("DAYS", 1, null, false), inform(group())));
        assertThat(get(reader, "requests/" + id).statusCode()).isEqualTo(404);
        assertThat(item(reader, "requests/informed")).isNull();
        assertThat(decide(lead, id, 1)).isEqualTo(204);
        assertThat(kinds(readerId)).containsExactly("INFORMED");
        assertThat(item(reader, "requests/informed").at("/request/id").asString()).isEqualTo(id.toString());
        var seen = detail(reader, id);
        assertThat(seen.get("canDecide").asBoolean()).isFalse();
        assertThat(detail(employee, id).get("viewers").valueStream().map(JsonNode::asString))
                .containsExactly(reader.displayName());
        assertThat(item(reader, "requests/inbox")).isNull();
        // Another workspace and a colleague who was not told see nothing.
        assertThat(get(head, "requests/" + id).statusCode()).isEqualTo(404);

        id = submit(publish(inform(group()), manager("DAYS", 1, null, false)));
        assertThat(kinds(readerId)).containsExactlyInAnyOrder("INFORMED", "INFORMED");
        assertThat(decide(reader, id, 1)).isEqualTo(403);
        assertThat(post(reader, "requests/" + id + "/withdraw", "{\"version\":1}").statusCode()).isEqualTo(403);
        assertThat(post(lead, "requests/" + id + "/decision",
                "{\"version\":1,\"decision\":\"REJECT\",\"reason\":\"Không\"}").statusCode()).isEqualTo(204);
        assertThat(get(reader, "requests/" + id).statusCode()).isEqualTo(200);
        memberships.revoke(adminA.id(), workspaceA, readerId);
        assertThat(detail(employee, id).get("viewers").size()).isZero();
    }

    @Test
    void nobodyIsToldInPlaceOfSomeoneElse() throws Exception {
        // The requester heads the department and is alone in it. For a decision their manager would step in.
        UUID own = structure.createDepartment(adminA.id(), workspaceA, "Riêng", null, employeeId);
        assign(employeeId, own, headId);
        String type = publish("{\"kind\":\"PERSON\",\"memberId\":\"" + leadId + "\"}",
                inform("{\"kind\":\"HEAD_OF\",\"departmentId\":\"" + own + "\"}",
                        "{\"kind\":\"GROUP\",\"departmentId\":\"" + own + "\"}", "{\"kind\":\"DEPARTMENT_HEAD\"}",
                        "{\"kind\":\"PERSON\",\"memberId\":\"" + employeeId + "\"}"));
        var step = body(post(employee, "request-types/" + type + "/route", "{\"release\":1,\"data\":{}}")).get(1);
        assertThat(step.get("ready").asBoolean()).isTrue();
        assertThat(step.get("approvers").valueStream().map(item -> item.get("approver").isNull())).hasSize(4)
                .containsOnly(true);
        UUID id = submit(type);
        assertThat(decide(lead, id, 1)).isEqualTo(204);
        assertThat(detail(employee, id).get("viewers").size()).isZero();
        assertThat(kinds(headId)).isEmpty();
    }

    /** Moves a deadline into the past without waiting for it. */
    private void pass(UUID id, String column) {
        jdbc.sql("update approval_slot set " + column + " = now() - interval '1 minute' where request_id = ?")
                .param(id).update();
    }

    private String group() {
        return "{\"kind\":\"GROUP\",\"departmentId\":\"" + accounting + "\"}";
    }

    private static String inform(String... people) {
        return "{\"informs\":[" + String.join(",", people) + "]}";
    }

    private static String manager(String unit, int amount, Integer remind, boolean escalate) {
        return "{\"kind\":\"MANAGER\",\"level\":1," + deadline(unit, amount, remind, escalate) + "}";
    }

    private static String deadline(String unit, int amount, Integer remind, boolean escalate) {
        return "\"deadline\":{\"amount\":" + amount + ",\"unit\":\"" + unit + "\",\"remindBefore\":" + remind
                + ",\"escalate\":" + escalate + "}";
    }

    private String publish(String... steps) throws Exception {
        var response = post(adminA, "form-types", "{\"name\":\"Mua " + UUID.randomUUID() + "\",\"definition\":{"
                + "\"fields\":[{\"id\":\"note\",\"label\":\"Ghi chú\",\"kind\":\"TEXT\",\"required\":false}],"
                + "\"steps\":[" + String.join(",", steps) + "]}}");
        assertThat(response.statusCode()).as(response.body()).isEqualTo(201);
        String type = body(response).get("code").asString();
        response = post(adminA, "form-types/" + type + "/publish", "{\"revision\":1}");
        assertThat(response.statusCode()).as(response.body()).isEqualTo(204);
        return type;
    }

    private UUID submit(String type) throws Exception {
        var response = post(employee, "form-requests", "{\"key\":\"" + UUID.randomUUID() + "\",\"requestType\":\""
                + type + "\",\"release\":1,\"data\":{}}");
        assertThat(response.statusCode()).as(response.body()).isEqualTo(201);
        return UUID.fromString(body(response).get("id").asString());
    }

    private int decide(Account account, UUID id, int version) throws Exception {
        return post(account, "requests/" + id + "/decision", "{\"version\":" + version
                + ",\"decision\":\"APPROVE\"}").statusCode();
    }

    private void read(Account account, UUID id) throws Exception {
        jdbc.sql("update notification set read_at = now() where request_id = ? and member_id = ?")
                .params(id, membership(account)).update();
    }

    private long unread(Account account) {
        return jdbc.sql("select count(*) from notification where member_id = ? and read_at is null")
                .param(membership(account)).query(Long.class).single();
    }

    private List<String> kinds(UUID member) {
        return jdbc.sql("select kind from notification where member_id = ?").param(member).query(String.class).list();
    }

    private List<UUID> approvers(UUID id) {
        return jdbc.sql("select approver_id from approval_slot where request_id = ? order by slot").param(id)
                .query(UUID.class).list();
    }

    private String state(UUID id) {
        return jdbc.sql("select status || ' ' || level || '/' || levels from approval_request where id = ?").param(id)
                .query(String.class).single();
    }

    private UUID membership(Account account) {
        return jdbc.sql("select id from membership where tenant_id = ? and account_id = ?")
                .params(workspaceA, account.id()).query(UUID.class).single();
    }

    private JsonNode detail(Account account, UUID id) throws Exception {
        return body(get(account, "requests/" + id)).get("request");
    }

    /** The first entry of a list, or null. */
    private JsonNode item(Account account, String list) throws Exception {
        return body(get(account, list)).get("items").get(0);
    }

    private void assign(UUID member, UUID department, UUID manager) {
        assignments.assign(adminA.id(), workspaceA, member, TODAY, department, null, manager);
    }

    private HttpResponse<String> get(Account account, String path) throws Exception {
        return signedIn(account).get("/api/workspaces/" + workspaceA + "/" + path);
    }

    private HttpResponse<String> post(Account account, String path, String body) throws Exception {
        return signedIn(account).post("/api/workspaces/" + workspaceA + "/" + path, body);
    }
}
