package vn.jinflow.backend.forms;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.stream.Stream;

import org.flowable.engine.RepositoryService;
import org.flowable.engine.RuntimeService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import vn.jinflow.backend.identity.Account;
import vn.jinflow.backend.identity.ApiTest;
import vn.jinflow.backend.organization.Assignments;
import vn.jinflow.backend.organization.BusinessDate;
import vn.jinflow.backend.organization.Delegations;
import vn.jinflow.backend.organization.RequestType;
import vn.jinflow.backend.organization.Structure;
import vn.jinflow.backend.workflow.Approvals;

/**
 * Several approvers at once and returning to an earlier step, the scenarios of spike JF.0b against the real API.
 * Employee reports to lead, lead to head. Finance holds a position outside the line.
 */
class ApprovalStepsIT extends ApiTest {
    private static final LocalDate TODAY = BusinessDate.today();
    private static final String LEAD = "\"kind\":\"MANAGER\",\"level\":1";
    private static final String HEAD = "\"kind\":\"MANAGER\",\"level\":2";

    @Autowired private Assignments assignments;
    @Autowired private Structure structure;
    @Autowired private Delegations delegations;
    @Autowired private Approvals approvals;
    @Autowired private RepositoryService repository;
    @Autowired private RuntimeService runtime;

    private Account lead;
    private Account finance;
    private UUID employeeId;
    private UUID leadId;
    private UUID headId;
    private UUID financeId;
    private UUID position;
    private Browser employeeBrowser;
    private Browser leadBrowser;
    private Browser headBrowser;
    private Browser financeBrowser;
    private Browser adminBrowser;

    @BeforeEach
    void people() throws Exception {
        var employee = account(false);
        lead = account(false);
        var head = account(false);
        finance = account(false);
        employeeId = join(workspaceA, employee);
        leadId = join(workspaceA, lead);
        headId = join(workspaceA, head);
        financeId = join(workspaceA, finance);
        position = structure.createPosition(adminA.id(), workspaceA, "Tài chính");
        assign(employeeId, null, leadId);
        assign(leadId, null, headId);
        assign(financeId, position, null);
        employeeBrowser = signedIn(employee);
        leadBrowser = signedIn(lead);
        headBrowser = signedIn(head);
        financeBrowser = signedIn(finance);
        adminBrowser = signedIn(adminA);
    }

    @Test
    void everyoneMustAgreeBeforeTheNextStepStarts() throws Exception {
        UUID id = submit(publish(together("ALL"), step(HEAD)));
        assertThat(inbox(leadBrowser)).containsExactly(id);
        assertThat(inbox(financeBrowser)).containsExactly(id);
        call(financeBrowser, "POST", "notifications/" + id + "/read", null);

        assertThat(decide(leadBrowser, id, 1, "APPROVE", null, null).statusCode()).isEqualTo(204);
        assertThat(state(id)).isEqualTo("PENDING 1/2 v2");
        assertThat(inbox(leadBrowser)).isEmpty();
        assertThat(inbox(headBrowser)).isEmpty();
        assertThat(openTasks(id)).isEqualTo(1);
        var waiting = request(employeeBrowser, id);
        assertThat(waiting.get("approver").asString()).isEqualTo(finance.displayName());
        assertThat(waiting.get("mode").asString()).isEqualTo("ALL");
        // One consent is a decision already.
        assertThat(waiting.get("canWithdraw").asBoolean()).isFalse();
        assertThat(code(call(employeeBrowser, "POST", "requests/" + id + "/withdraw", "{\"version\":2}")))
                .isEqualTo("NOT_WITHDRAWABLE");
        // A colleague's decision does not make a read notification unread.
        assertThat(body(call(financeBrowser, "GET", "notifications/unread", null)).get("count").asInt()).isZero();
        assertThat(notifications(leadBrowser)).isEmpty();
        // The lost answer is repeated, a second opinion is not accepted.
        assertThat(decide(leadBrowser, id, 1, "APPROVE", null, null).statusCode()).isEqualTo(204);
        assertThat(code(decide(leadBrowser, id, 1, "REJECT", "Đổi ý", null))).isEqualTo("STALE");
        assertThat(decide(leadBrowser, id, 2, "APPROVE", null, null).statusCode()).isEqualTo(403);
        assertThat(state(id)).isEqualTo("PENDING 1/2 v2");

        // Finance read version 1 and is not turned away because the lead was faster.
        assertThat(decide(financeBrowser, id, 1, "APPROVE", null, null).statusCode()).isEqualTo(204);
        assertThat(state(id)).isEqualTo("PENDING 2/2 v3");
        assertThat(inbox(headBrowser)).containsExactly(id);
        assertThat(request(headBrowser, id).get("mode").isNull()).isTrue();
        // What was seen in the first step does not count for the second one.
        assertThat(code(decide(headBrowser, id, 2, "APPROVE", null, null))).isEqualTo("STALE");
        assertThat(decide(headBrowser, id, 3, "APPROVE", null, null).statusCode()).isEqualTo(204);
        assertThat(state(id)).isEqualTo("APPROVED 2/2 v4");
        assertThat(openTasks(id)).isZero();
    }

    @Test
    void onePersonIsEnoughWhereAnyoneCanDecide() throws Exception {
        String type = publish(together("ANY"), step(HEAD));
        UUID id = submit(type);
        assertThat(decide(financeBrowser, id, 1, "APPROVE", null, null).statusCode()).isEqualTo(204);
        assertThat(state(id)).isEqualTo("PENDING 2/2 v2");
        assertThat(openTasks(id)).isEqualTo(1);
        // The other place is closed, together with the access it gave.
        assertThat(inbox(leadBrowser)).isEmpty();
        assertThat(notifications(leadBrowser)).isEmpty();
        assertThat(decide(leadBrowser, id, 1, "APPROVE", null, null).statusCode()).isEqualTo(404);

        // A missing person neither prevents sending nor blocks the others.
        assign(financeId, null, null);
        UUID withoutFinance = submit(type);
        assertThat(request(leadBrowser, withoutFinance).get("blocked").asBoolean()).isFalse();
        assertThat(notifications(adminBrowser)).isEmpty();
        assertThat(code(reroute(withoutFinance, 1))).isEqualTo("NOT_BLOCKED");
        assertThat(decide(leadBrowser, withoutFinance, 1, "APPROVE", null, null).statusCode()).isEqualTo(204);
        assertThat(state(withoutFinance)).isEqualTo("PENDING 2/2 v2");
    }

    @Test
    void oneRejectionOrReturnEndsTheStepForAll() throws Exception {
        for (String mode : List.of("ALL", "ANY")) {
            String type = publish(together(mode));
            for (String decision : List.of("REJECT", "RETURN")) {
                UUID id = submit(type);
                assertThat(decide(financeBrowser, id, 1, decision, "Thiếu ngân sách", null).statusCode())
                        .isEqualTo(204);
                assertThat(state(id)).startsWith(decision.equals("REJECT") ? "REJECTED" : "RETURNED");
                assertThat(inbox(leadBrowser)).isEmpty();
                assertThat(decide(leadBrowser, id, 1, "APPROVE", null, null).statusCode()).isEqualTo(404);
                assertThat(count("select count(*) from approval_slot where request_id = ?", id)).isZero();
            }
        }
    }

    @Test
    void returningToAPassedStepRepeatsEverythingAfterIt() throws Exception {
        UUID id = submit(publish(step(LEAD), together("ALL"), step(HEAD)));
        assertThat(code(decide(leadBrowser, id, 1, "RETURN", "Sớm quá", 1))).isEqualTo("RETURN_TARGET_INVALID");
        decide(leadBrowser, id, 1, "APPROVE", null, null);
        decide(leadBrowser, id, 2, "APPROVE", null, null);
        decide(financeBrowser, id, 2, "APPROVE", null, null);
        assertThat(state(id)).isEqualTo("PENDING 3/3 v4");

        for (int target : new int[] {3, 4}) {
            assertThat(code(decide(headBrowser, id, 4, "RETURN", "Xem lại", target)))
                    .isEqualTo("RETURN_TARGET_INVALID");
        }
        assertThat(decide(headBrowser, id, 4, "RETURN", "Xem lại", 0).statusCode()).isEqualTo(400);
        assertThat(decide(headBrowser, id, 4, "APPROVE", null, 1).statusCode()).isEqualTo(400);
        assertThat(code(decide(headBrowser, id, 4, "RETURN", null, 2))).isEqualTo("REASON_REQUIRED");

        // Into the parallel step: both consents are needed again.
        assertThat(decide(headBrowser, id, 4, "RETURN", "Xem lại chi phí", 2).statusCode()).isEqualTo(204);
        assertThat(decide(headBrowser, id, 4, "RETURN", "Xem lại chi phí", 2).statusCode()).isEqualTo(204);
        assertThat(code(decide(headBrowser, id, 4, "RETURN", "Xem lại chi phí", 1))).isEqualTo("STALE");
        assertThat(state(id)).isEqualTo("PENDING 2/3 v5");
        assertThat(inbox(leadBrowser)).containsExactly(id);
        assertThat(inbox(financeBrowser)).containsExactly(id);
        assertThat(code(decide(financeBrowser, id, 3, "APPROVE", null, null))).isEqualTo("STALE");
        assertThat(decide(leadBrowser, id, 5, "APPROVE", null, null).statusCode()).isEqualTo(204);
        assertThat(state(id)).isEqualTo("PENDING 2/3 v6");

        // Out of the parallel step, and the requester cannot withdraw although the first step is open again.
        assertThat(decide(financeBrowser, id, 5, "RETURN", "Quản lý xác nhận lại", 1).statusCode()).isEqualTo(204);
        assertThat(state(id)).isEqualTo("PENDING 1/3 v7");
        assertThat(code(call(employeeBrowser, "POST", "requests/" + id + "/withdraw", "{\"version\":7}")))
                .isEqualTo("NOT_WITHDRAWABLE");
        decide(leadBrowser, id, 7, "APPROVE", null, null);
        decide(leadBrowser, id, 8, "APPROVE", null, null);
        decide(financeBrowser, id, 8, "APPROVE", null, null);
        decide(headBrowser, id, 10, "APPROVE", null, null);
        assertThat(state(id)).isEqualTo("APPROVED 3/3 v11");

        var events = request(employeeBrowser, id).get("events");
        assertThat(events.valueStream().map(event -> event.get("kind").asString()).toList()).containsExactly(
                "SUBMITTED", "APPROVED", "APPROVED", "APPROVED", "SENT_BACK", "APPROVED", "SENT_BACK", "APPROVED",
                "APPROVED", "APPROVED", "APPROVED");
        assertThat(events.get(4).get("targetLevel").asInt()).isEqualTo(2);
        assertThat(events.get(4).get("reason").asString()).isEqualTo("Xem lại chi phí");
        assertThat(auditActions(workspaceA)).contains("REQUEST_SENT_BACK");
        assertThat(call(adminBrowser, "GET", "audit", null).body()).doesNotContain("Xem lại chi phí");
    }

    @Test
    void competingDecisionsInOneStepAreAllCounted() throws Exception {
        String type = publish(together("ALL"), step(HEAD));
        for (int attempt = 0; attempt < 5; attempt++) {
            UUID both = submit(type);
            assertThat(statuses(async(() -> decide(leadBrowser, both, 1, "APPROVE", null, null)),
                    async(() -> decide(financeBrowser, both, 1, "APPROVE", null, null)))).containsExactly(204, 204);
            assertThat(state(both)).isEqualTo("PENDING 2/2 v3");
            assertThat(openTasks(both)).isEqualTo(1);

            UUID contradicted = submit(type);
            var codes = statuses(async(() -> decide(leadBrowser, contradicted, 1, "APPROVE", null, null)),
                    async(() -> decide(financeBrowser, contradicted, 1, "REJECT", "Vượt mức", null)));
            assertThat(codes.getLast()).isEqualTo(204);
            assertThat(codes.getFirst()).isIn(204, 404);
            assertThat(state(contradicted)).startsWith("REJECTED");

            UUID withdrawn = submit(type);
            codes = statuses(async(() -> call(employeeBrowser, "POST", "requests/" + withdrawn + "/withdraw",
                    "{\"version\":1}")), async(() -> decide(leadBrowser, withdrawn, 1, "APPROVE", null, null)));
            assertThat(codes.getFirst() == 204 ^ codes.getLast() == 204).as("%s", codes).isTrue();
        }
    }

    @Test
    void anAdministratorFillsOnlyTheMissingPlace() throws Exception {
        String type = publish(step(LEAD), together("ALL"));
        UUID id = submit(type);
        assign(financeId, null, null);
        assertThat(code(call(employeeBrowser, "POST", "form-requests", submission(type)))).isEqualTo("NO_APPROVER");
        decide(leadBrowser, id, 1, "APPROVE", null, null);
        assertThat(notifications(leadBrowser)).containsExactly("APPROVAL_NEEDED");
        assertThat(notifications(adminBrowser)).containsExactly("BLOCKED");
        var row = body(call(adminBrowser, "GET", "pending-requests", null)).get("items").get(0);
        assertThat(row.get("blocked").asBoolean()).isTrue();
        assertThat(row.get("approvers").get(1).get("approver").isNull()).isTrue();

        // Whoever is there can go on. The step then waits for the vacant place.
        assertThat(decide(leadBrowser, id, 2, "APPROVE", null, null).statusCode()).isEqualTo(204);
        assertThat(state(id)).isEqualTo("PENDING 2/2 v3");
        assertThat(code(reroute(id, 3))).isEqualTo("NO_APPROVER");
        assertThat(code(reassign(id, 3, 0, headId))).isEqualTo("STALE");
        assertThat(code(reassign(id, 3, 7, headId))).isEqualTo("STALE");
        assertThat(code(reassign(id, 3, 1, leadId))).isEqualTo("SAME_APPROVER");
        assign(financeId, position, null);
        assertThat(reroute(id, 3).statusCode()).isEqualTo(204);
        assertThat(inbox(financeBrowser)).containsExactly(id);
        assertThat(inbox(leadBrowser)).isEmpty();
        assertThat(notifications(adminBrowser)).isEmpty();

        assertThat(reassign(id, 4, 1, headId).statusCode()).isEqualTo(204);
        assertThat(inbox(financeBrowser)).isEmpty();
        assertThat(decide(financeBrowser, id, 4, "APPROVE", null, null).statusCode()).isEqualTo(404);
        assertThat(decide(headBrowser, id, 5, "APPROVE", null, null).statusCode()).isEqualTo(204);
        assertThat(state(id)).isEqualTo("APPROVED 2/2 v6");
    }

    @Test
    void onePersonInTwoPlacesDecidesOnce() throws Exception {
        assign(financeId, null, null);
        assign(leadId, position, headId);
        UUID id = submit(publish(together("ALL"), step(HEAD)));
        assertThat(openTasks(id)).isEqualTo(2);
        assertThat(request(employeeBrowser, id).get("approver").asString()).isEqualTo(lead.displayName());
        assertThat(decide(leadBrowser, id, 1, "APPROVE", null, null).statusCode()).isEqualTo(204);
        assertThat(state(id)).isEqualTo("PENDING 2/2 v2");
    }

    @Test
    void aDelegateOfTwoApproversDecidesForEachByName() throws Exception {
        var helper = account(false);
        UUID helperId = join(workspaceA, helper);
        var helperBrowser = signedIn(helper);
        String type = publish(together("ALL"));
        for (var approver : List.of(lead, finance)) {
            delegations.create(approver.id(), workspaceA, helperId, new RequestType(type), TODAY, TODAY);
        }
        UUID id = submit(type);
        assertThat(request(helperBrowser, id).get("onBehalfOf").asString()).isEqualTo(lead.displayName());
        assertThat(decide(helperBrowser, id, 1, "APPROVE", null, null).statusCode()).isEqualTo(204);
        assertThat(state(id)).isEqualTo("PENDING 1/1 v2");
        assertThat(notifications(helperBrowser)).containsExactly("APPROVAL_NEEDED");
        // Sending the first decision again does not speak for the second approver.
        assertThat(decide(helperBrowser, id, 1, "APPROVE", null, null).statusCode()).isEqualTo(204);
        assertThat(state(id)).isEqualTo("PENDING 1/1 v2");
        assertThat(request(helperBrowser, id).get("onBehalfOf").asString()).isEqualTo(finance.displayName());
        assertThat(decide(helperBrowser, id, 2, "APPROVE", null, null).statusCode()).isEqualTo(204);
        assertThat(state(id)).startsWith("APPROVED");
        assertThat(request(leadBrowser, id).get("events").valueStream().skip(1)
                .map(event -> event.get("related").asString()).toList())
                .containsExactly(lead.displayName(), finance.displayName());
    }

    @Test
    void engineAndBusinessStateRollBackTogether() throws Exception {
        UUID id = submit(publish(together("ALL"), step(HEAD)));
        failBeforeCommit(() -> approvals.decide(lead.id(), workspaceA, id, 1, Approvals.Decision.APPROVE, null, null));
        assertThat(openTasks(id)).isEqualTo(2);
        decide(leadBrowser, id, 1, "APPROVE", null, null);
        failBeforeCommit(() -> approvals.decide(finance.id(), workspaceA, id, 1, Approvals.Decision.APPROVE, null,
                null));
        assertThat(state(id)).isEqualTo("PENDING 1/2 v2");
        assertThat(count("select count(*) from approval_slot where request_id = ? and decided", id)).isEqualTo(1);
        assertThat(openTasks(id)).isEqualTo(1);
        assertThat(decide(financeBrowser, id, 1, "APPROVE", null, null).statusCode()).isEqualTo(204);
        assertThat(state(id)).isEqualTo("PENDING 2/2 v3");
    }

    /** Requests sent before JF.5c finish on the earlier process model and can be returned to a step as well. */
    @Test
    void aRequestOnTheEarlierModelKeepsRunning() throws Exception {
        UUID id = submit(publish(step(LEAD), step(HEAD)));
        repository.createDeployment().name("legacy").addClasspathResource("legacy/sequential-approval.bpmn20.xml")
                .enableDuplicateFiltering().deploy();
        String current = jdbc.sql("select process_instance_id from approval_request where id = ?").param(id)
                .query(String.class).single();
        runtime.deleteProcessInstance(current, "Replaced by the test");
        var old = runtime.createProcessInstanceBuilder().processDefinitionKey("sequentialApproval")
                .overrideProcessDefinitionTenantId(workspaceA.toString()).businessKey(id.toString())
                .variable("requester", employeeId.toString()).variable("approver", leadId.toString())
                .variable("level", 1).variable("levels", 2).start();
        jdbc.sql("update approval_request set process_instance_id = ? where id = ?").params(old.getId(), id).update();
        jdbc.sql("""
                update approval_slot set task_id = (select id_ from act_ru_task where proc_inst_id_ = ?)
                where request_id = ?
                """).params(old.getId(), id).update();

        assertThat(decide(leadBrowser, id, 1, "APPROVE", null, null).statusCode()).isEqualTo(204);
        assertThat(decide(headBrowser, id, 2, "RETURN", "Xem lại", 1).statusCode()).isEqualTo(204);
        assertThat(state(id)).isEqualTo("PENDING 1/2 v3");
        assertThat(inbox(leadBrowser)).containsExactly(id);
        assertThat(decide(leadBrowser, id, 3, "RETURN", "Sửa số giờ", null).statusCode()).isEqualTo(204);
        assertThat(state(id)).startsWith("RETURNED");
        assertThat(call(employeeBrowser, "POST", "form-requests/" + id + "/resubmit",
                "{\"version\":4,\"data\":{\"hours\":\"3\"}}").statusCode()).isEqualTo(204);
        assertThat(reassign(id, 5, 0, financeId).statusCode()).isEqualTo(204);
        assertThat(decide(financeBrowser, id, 6, "APPROVE", null, null).statusCode()).isEqualTo(204);
        assertThat(decide(headBrowser, id, 7, "APPROVE", null, null).statusCode()).isEqualTo(204);
        assertThat(state(id)).isEqualTo("APPROVED 2/2 v8");
        assertThat(openTasks(id)).isZero();
    }

    private void failBeforeCommit(Runnable command) {
        assertThatThrownBy(() -> transaction.executeWithoutResult(status -> {
            command.run();
            throw new IllegalStateException("stop");
        })).hasMessage("stop");
    }

    private static String step(String approver) {
        return "{" + approver + "}";
    }

    /** The lead in slot 0 and finance in slot 1. */
    private String together(String mode) {
        return "{" + LEAD + ",\"mode\":\"" + mode + "\",\"others\":[{\"kind\":\"POSITION\",\"positionId\":\""
                + position + "\"}]}";
    }

    private String publish(String... steps) throws Exception {
        var created = call(adminBrowser, "POST", "form-types", "{\"name\":\"Đơn " + UUID.randomUUID()
                + "\",\"definition\":{\"fields\":[{\"id\":\"hours\",\"label\":\"Số giờ\",\"kind\":\"NUMBER\","
                + "\"required\":true}],\"steps\":[" + String.join(",", steps) + "]}}");
        assertThat(created.statusCode()).as(created.body()).isEqualTo(201);
        String type = body(created).get("code").asString();
        var published = call(adminBrowser, "POST", "form-types/" + type + "/publish", "{\"revision\":1}");
        assertThat(published.statusCode()).as(published.body()).isEqualTo(204);
        return type;
    }

    private static String submission(String type) {
        return "{\"key\":\"" + UUID.randomUUID() + "\",\"requestType\":\"" + type
                + "\",\"release\":1,\"data\":{\"hours\":\"2\"}}";
    }

    private UUID submit(String type) throws Exception {
        var response = call(employeeBrowser, "POST", "form-requests", submission(type));
        assertThat(response.statusCode()).as(response.body()).isEqualTo(201);
        return UUID.fromString(body(response).get("id").asString());
    }

    private HttpResponse<String> decide(Browser browser, UUID id, int version, String decision, String reason,
            Integer toLevel) throws Exception {
        return call(browser, "POST", "requests/" + id + "/decision", "{\"version\":" + version
                + ",\"decision\":\"" + decision + "\"" + (reason == null ? "" : ",\"reason\":\"" + reason + "\"")
                + (toLevel == null ? "}" : ",\"toLevel\":" + toLevel + "}"));
    }

    private HttpResponse<String> reroute(UUID id, int version) throws Exception {
        return call(adminBrowser, "POST", "pending-requests/" + id + "/reroute", "{\"version\":" + version + "}");
    }

    private HttpResponse<String> reassign(UUID id, int version, int slot, UUID approver) throws Exception {
        return call(adminBrowser, "POST", "pending-requests/" + id + "/approver", "{\"version\":" + version
                + ",\"slot\":" + slot + ",\"approverId\":\"" + approver + "\",\"reason\":\"Vắng mặt\"}");
    }

    private String state(UUID id) {
        return jdbc.sql("""
                select status || ' ' || level || '/' || levels || ' v' || version from approval_request where id = ?
                """).param(id).query(String.class).single();
    }

    private long openTasks(UUID id) {
        return count("""
                select count(*) from act_ru_task t join approval_request r on r.process_instance_id = t.proc_inst_id_
                where r.id = ?
                """, id);
    }

    private JsonNode request(Browser browser, UUID id) throws Exception {
        var response = call(browser, "GET", "requests/" + id, null);
        assertThat(response.statusCode()).isEqualTo(200);
        return body(response).get("request");
    }

    private List<UUID> inbox(Browser browser) throws Exception {
        return body(call(browser, "GET", "requests/inbox", null)).get("items").valueStream()
                .map(item -> UUID.fromString(item.get("request").get("id").asString())).toList();
    }

    private List<String> notifications(Browser browser) throws Exception {
        return body(call(browser, "GET", "notifications", null)).get("items").valueStream()
                .map(item -> item.get("kind").asString()).toList();
    }

    @SafeVarargs
    private static List<Integer> statuses(CompletableFuture<HttpResponse<String>>... calls) {
        return Stream.of(calls).map(CompletableFuture::join).map(HttpResponse::statusCode).toList();
    }

    /** Replaces whatever applies today. */
    private void assign(UUID member, UUID held, UUID manager) {
        assignments.assign(adminA.id(), workspaceA, member, TODAY, null, held, manager);
    }

    private HttpResponse<String> call(Browser browser, String method, String path, String body) throws Exception {
        return browser.send(method, "/api/workspaces/" + workspaceA + "/" + path, body, true);
    }
}
