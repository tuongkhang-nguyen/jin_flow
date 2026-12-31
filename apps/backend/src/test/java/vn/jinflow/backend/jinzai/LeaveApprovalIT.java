package vn.jinflow.backend.jinzai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.stream.Stream;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import vn.jinflow.backend.identity.Account;
import vn.jinflow.backend.identity.ApiTest;
import vn.jinflow.backend.identity.Role;
import vn.jinflow.backend.organization.Assignments;
import vn.jinflow.backend.organization.BusinessDate;
import vn.jinflow.backend.organization.Delegations;
import vn.jinflow.backend.organization.RequestType;
import vn.jinflow.backend.workflow.Approvals;

/** Employee reports to lead, lead to head, head to nobody. The administrator is outside the line. */
class LeaveApprovalIT extends ApiTest {
    private static final LocalDate TODAY = BusinessDate.today();

    @Autowired private Assignments assignments;
    @Autowired private Approvals approvals;
    @Autowired private Delegations delegations;

    private Account employee;
    private Account lead;
    private Account head;
    private UUID employeeId;
    private UUID leadId;
    private UUID headId;
    private Browser employeeBrowser;
    private Browser leadBrowser;
    private Browser headBrowser;
    private Browser adminBrowser;

    @BeforeEach
    void people() throws Exception {
        employee = account(false);
        lead = account(false);
        head = account(false);
        employeeId = join(workspaceA, employee);
        leadId = join(workspaceA, lead);
        headId = join(workspaceA, head);
        manager(employeeId, leadId);
        manager(leadId, headId);
        employeeBrowser = signedIn(employee);
        leadBrowser = signedIn(lead);
        headBrowser = signedIn(head);
        adminBrowser = signedIn(adminA);
        // These tests must not depend on the weekday they run on.
        everyDayIsAWorkday(workspaceA);
    }

    @Test
    void requestsStayInsideTheWorkspaceAndBetweenThePeopleInvolved() throws Exception {
        UUID id = submit();
        String dates = dates(TODAY, TODAY);
        record Route(String method, String path, String body) {}
        var record = List.of(new Route("GET", "requests/" + id, null),
                new Route("POST", "requests/" + id + "/decision", decision(1, "APPROVE", null)),
                new Route("POST", "requests/" + id + "/withdraw", "{\"version\":1}"),
                new Route("POST", "leave-requests/" + id + "/resubmit", "{\"version\":1," + leave(TODAY, TODAY) + "}"));
        var tenantWide = List.of(new Route("GET", "requests/inbox", null),
                new Route("GET", "requests/mine", null), new Route("GET", "leave-requests/route", null),
                new Route("GET", "leave-drafts", null),
                new Route("PUT", "leave-drafts/" + UUID.randomUUID(), "{" + dates + "}"),
                new Route("DELETE", "leave-drafts/" + UUID.randomUUID(), null),
                new Route("GET", "notifications", null), new Route("GET", "notifications/unread", null),
                new Route("POST", "notifications/read", null),
                new Route("POST", "notifications/" + id + "/read", null),
                new Route("POST", "leave-requests", submission(UUID.randomUUID(), TODAY, TODAY)));
        var admin = List.of(new Route("GET", "pending-requests", null),
                new Route("POST", "pending-requests/" + id + "/reroute", "{\"version\":1}"),
                new Route("POST", "pending-requests/" + id + "/approver", reassignment(1, headId, "Thử")));

        for (var outsider : List.of(signedIn(adminB), signedIn(platform))) {
            for (var route : Stream.of(record, tenantWide, admin).flatMap(List::stream).toList()) {
                assertThat(call(outsider, route.method(), route.path(), route.body()).statusCode())
                        .as("%s", route).isEqualTo(404);
            }
        }
        // Colleagues, the next level and the workspace administrator are not involved yet.
        for (var uninvolved : List.of(headBrowser, adminBrowser)) {
            for (var route : record) {
                assertThat(call(uninvolved, route.method(), route.path(), route.body()).statusCode())
                        .as("%s", route).isEqualTo(404);
            }
        }
        for (var route : admin) {
            assertThat(call(leadBrowser, route.method(), route.path(), route.body()).statusCode())
                    .as("%s", route).isEqualTo(403);
        }
        // The ID of workspace A does not resolve through workspace B, even for a member of both.
        join(workspaceB, lead);
        for (var route : record) {
            assertThat(leadBrowser.send(route.method(), "/api/workspaces/" + workspaceB + "/" + route.path(),
                    route.body(), true).statusCode()).as("%s", route).isEqualTo(404);
        }
        // The requester sees the request but cannot decide. The approver cannot act as the requester.
        assertThat(decide(employeeBrowser, id, 1, "APPROVE", null).statusCode()).isEqualTo(403);
        assertThat(withdraw(leadBrowser, id, 1).statusCode()).isEqualTo(403);
        assertThat(call(leadBrowser, "POST", "leave-requests/" + id + "/resubmit", "{\"version\":1," + leave(TODAY, TODAY) + "}")
                .statusCode()).isEqualTo(403);
        assertThat(ids(headBrowser, "inbox")).isEmpty();
        assertThat(ids(leadBrowser, "mine")).isEmpty();
        assertThat(ids(leadBrowser, "inbox")).containsExactly(id);
        assertThat(detail(employeeBrowser, id).get("request").get("status").asString()).isEqualTo("PENDING");
    }

    @Test
    void theNextLevelGetsTheRequestOnlyAfterThePreviousOneApproved() throws Exception {
        levels(2);
        assertThat(body(call(employeeBrowser, "GET", "leave-requests/route", null)).valueStream()
                .map(step -> step.get("approver").asString()).toList())
                .containsExactly(lead.displayName(), head.displayName());
        UUID id = submit();
        assertThat(ids(headBrowser, "inbox")).isEmpty();
        assertThat(decide(headBrowser, id, 1, "APPROVE", null).statusCode()).isEqualTo(404);

        assertThat(decide(leadBrowser, id, 1, "APPROVE", null).statusCode()).isEqualTo(204);
        assertThat(ids(leadBrowser, "inbox")).isEmpty();
        assertThat(ids(headBrowser, "inbox")).containsExactly(id);
        var waiting = detail(employeeBrowser, id).get("request");
        assertThat(waiting.get("status").asString()).isEqualTo("PENDING");
        assertThat(waiting.get("level").asInt()).isEqualTo(2);
        assertThat(waiting.get("approver").asString()).isEqualTo(head.displayName());
        // Having decided once keeps the record readable but gives no second vote.
        assertThat(detail(leadBrowser, id).get("request").get("canDecide").asBoolean()).isFalse();
        assertThat(decide(leadBrowser, id, 2, "APPROVE", null).statusCode()).isEqualTo(403);

        assertThat(decide(headBrowser, id, 2, "APPROVE", null).statusCode()).isEqualTo(204);
        var done = detail(employeeBrowser, id).get("request");
        assertThat(done.get("status").asString()).isEqualTo("APPROVED");
        assertThat(kinds(done)).containsExactly("SUBMITTED", "APPROVED", "APPROVED");
        assertThat(openTasks(id)).isZero();
        assertThat(auditActions(workspaceA)).endsWith("REQUEST_SUBMITTED", "REQUEST_APPROVED", "REQUEST_APPROVED");
    }

    @Test
    void aReturnedRequestStartsANewRoundAndKeepsItsHistory() throws Exception {
        levels(2);
        UUID id = submit();
        decide(leadBrowser, id, 1, "APPROVE", null);
        for (String reason : new String[] {null, "  "}) {
            assertThat(code(decide(headBrowser, id, 2, "RETURN", reason))).isEqualTo("REASON_REQUIRED");
            assertThat(code(decide(headBrowser, id, 2, "REJECT", reason))).isEqualTo("REASON_REQUIRED");
        }
        assertThat(decide(headBrowser, id, 2, "RETURN", "Đổi ngày").statusCode()).isEqualTo(204);
        assertThat(ids(headBrowser, "inbox")).isEmpty();
        assertThat(detail(employeeBrowser, id).get("request").get("canResubmit").asBoolean()).isTrue();

        LocalDate later = TODAY.plusDays(7);
        assertThat(resubmit(id, 3, later).statusCode()).isEqualTo(204);
        // The first level decides again, although it had approved the earlier round.
        assertThat(ids(leadBrowser, "inbox")).containsExactly(id);
        assertThat(ids(headBrowser, "inbox")).isEmpty();
        var detail = detail(leadBrowser, id);
        assertThat(detail.get("periods").size()).isEqualTo(2);
        assertThat(detail.get("periods").get(0).get("startsOn").asString()).isEqualTo(TODAY.toString());
        assertThat(detail.get("periods").get(1).get("startsOn").asString()).isEqualTo(later.toString());
        assertThat(kinds(detail.get("request")))
                .containsExactly("SUBMITTED", "APPROVED", "RETURNED", "SUBMITTED");

        assertThat(decide(leadBrowser, id, 4, "REJECT", "Trùng lịch bàn giao").statusCode()).isEqualTo(204);
        var ended = detail(employeeBrowser, id).get("request");
        assertThat(ended.get("status").asString()).isEqualTo("REJECTED");
        assertThat(ended.get("events").get(4).get("reason").asString()).isEqualTo("Trùng lịch bàn giao");
        assertThat(openTasks(id)).isZero();
        assertThat(code(resubmit(id, 5, later))).isEqualTo("STALE");
        // Reasons can be personal. They stay out of the workspace-wide audit log.
        assertThat(call(adminBrowser, "GET", "audit", null).body()).contains("REQUEST_REJECTED")
                .doesNotContain("Trùng lịch", "Đổi ngày");
    }

    @Test
    void withdrawalIsPossibleOnlyBeforeADecisionOrWhileReturned() throws Exception {
        levels(2);
        UUID untouched = submit();
        assertThat(withdraw(employeeBrowser, untouched, 1).statusCode()).isEqualTo(204);
        assertThat(ids(leadBrowser, "inbox")).isEmpty();
        assertThat(openTasks(untouched)).isZero();
        assertThat(decide(leadBrowser, untouched, 2, "APPROVE", null).statusCode()).isEqualTo(404);
        assertThat(detail(employeeBrowser, untouched).get("request").get("status").asString()).isEqualTo("WITHDRAWN");

        UUID approvedOnce = submit();
        decide(leadBrowser, approvedOnce, 1, "APPROVE", null);
        assertThat(detail(employeeBrowser, approvedOnce).get("request").get("canWithdraw").asBoolean()).isFalse();
        assertThat(code(withdraw(employeeBrowser, approvedOnce, 2))).isEqualTo("NOT_WITHDRAWABLE");

        decide(headBrowser, approvedOnce, 2, "RETURN", "Bổ sung");
        assertThat(withdraw(employeeBrowser, approvedOnce, 3).statusCode()).isEqualTo(204);
        assertThat(openTasks(approvedOnce)).isZero();
        assertThat(count("select count(*) from audit_event where action = 'REQUEST_WITHDRAWN' and tenant_id = ?",
                workspaceA)).isEqualTo(2);
    }

    @Test
    void competingCommandsLeaveExactlyOneResult() throws Exception {
        var secondTab = signedIn(lead);
        for (int attempt = 0; attempt < 5; attempt++) {
            UUID raced = submit();
            var codes = statuses(async(() -> withdraw(employeeBrowser, raced, 1)),
                    async(() -> decide(leadBrowser, raced, 1, "APPROVE", null)));
            assertThat(codes.getFirst() == 204 ^ codes.getLast() == 204).as("%s", codes).isTrue();
            assertThat(detail(employeeBrowser, raced).get("request").get("status").asString())
                    .isEqualTo(codes.getFirst() == 204 ? "WITHDRAWN" : "APPROVED");
            assertThat(events(raced)).isEqualTo(2);

            UUID contradicted = submit();
            assertThat(statuses(async(() -> decide(leadBrowser, contradicted, 1, "APPROVE", null)),
                    async(() -> decide(secondTab, contradicted, 1, "REJECT", "Không phù hợp"))))
                    .containsExactlyInAnyOrder(204, 409);
            assertThat(events(contradicted)).isEqualTo(2);

            UUID repeated = submit();
            assertThat(statuses(async(() -> decide(leadBrowser, repeated, 1, "APPROVE", null)),
                    async(() -> decide(secondTab, repeated, 1, "APPROVE", null)))).containsExactly(204, 204);
            assertThat(events(repeated)).isEqualTo(2);
        }
    }

    @Test
    void repeatingASubmissionReturnsTheFirstResult() throws Exception {
        var key = UUID.randomUUID();
        String body = submission(key, TODAY, TODAY.plusDays(1));
        var secondTab = signedIn(employee);
        var responses = List.of(async(() -> call(employeeBrowser, "POST", "leave-requests", body)),
                async(() -> call(secondTab, "POST", "leave-requests", body))).stream()
                .map(CompletableFuture::join).toList();
        assertThat(responses).allMatch(response -> response.statusCode() == 201);
        assertThat(body(responses.getFirst()).get("id")).isEqualTo(body(responses.getLast()).get("id"));
        assertThat(ids(employeeBrowser, "mine")).hasSize(1);
        assertThat(code(call(employeeBrowser, "POST", "leave-requests", submission(key, TODAY, TODAY))))
                .isEqualTo("KEY_REUSED");
        // Another person may use the same key without learning anything.
        assertThat(call(leadBrowser, "POST", "leave-requests", body).statusCode()).isEqualTo(201);

        // The answer to a resubmission got lost and the client sends it again.
        UUID id = ids(employeeBrowser, "mine").getFirst();
        decide(leadBrowser, id, 1, "RETURN", "Đổi ngày");
        assertThat(resubmit(id, 2, TODAY.plusDays(3)).statusCode()).isEqualTo(204);
        assertThat(resubmit(id, 2, TODAY.plusDays(3)).statusCode()).isEqualTo(204);
        assertThat(code(resubmit(id, 2, TODAY.plusDays(4)))).isEqualTo("STALE");
        assertThat(detail(employeeBrowser, id).get("periods").size()).isEqualTo(2);
    }

    @Test
    void aMissingApproverIsReportedBeforeAnythingIsCreated() throws Exception {
        assertThat(code(call(headBrowser, "POST", "leave-requests", submission(UUID.randomUUID(), TODAY, TODAY))))
                .isEqualTo("NO_APPROVER");
        levels(3);
        assertThat(code(call(employeeBrowser, "POST", "leave-requests",
                submission(UUID.randomUUID(), TODAY, TODAY)))).isEqualTo("NO_APPROVER");
        assertThat(body(call(employeeBrowser, "GET", "leave-requests/route", null)).get(2).get("approver").isNull())
                .isTrue();
        assertThat(count("select count(*) from approval_request where tenant_id = ?", workspaceA)).isZero();
        assertThat(jdbc.sql("select count(*) from act_ru_execution where tenant_id_ = ?").param(workspaceA.toString())
                .query(Long.class).single()).isZero();

        levels(1);
        submit();
        assertThat(jdbc.sql("select number from approval_request where tenant_id = ?").param(workspaceA)
                .query(Integer.class).single()).isEqualTo(1);
    }

    @Test
    void aVacancyAtALaterLevelKeepsTheDecisionAndWaitsForAnAdministrator() throws Exception {
        levels(2);
        UUID id = submit();
        manager(leadId, null);
        assertThat(decide(leadBrowser, id, 1, "APPROVE", null).statusCode()).isEqualTo(204);
        var waiting = detail(employeeBrowser, id).get("request");
        assertThat(waiting.get("status").asString()).isEqualTo("PENDING");
        assertThat(waiting.get("approver").isNull()).isTrue();
        assertThat(kinds(waiting)).containsExactly("SUBMITTED", "APPROVED");
        assertThat(ids(leadBrowser, "inbox")).isEmpty();

        var blocked = pending();
        assertThat(blocked.get(0).get("id").asString()).isEqualTo(id.toString());
        assertThat(blocked.get(0).get("blocked").asBoolean()).isTrue();
        assertThat(notifications(adminBrowser)).containsExactly("BLOCKED");
        assertThat(blocked.toString()).doesNotContain(TODAY.toString() + "\",\"endsOn", "startsOn");
        assertThat(code(reroute(id, 2))).isEqualTo("NO_APPROVER");

        manager(leadId, headId);
        assertThat(reroute(id, 2).statusCode()).isEqualTo(204);
        assertThat(reroute(id, 2).statusCode()).isEqualTo(204);
        assertThat(code(reroute(id, 3))).isEqualTo("NOT_BLOCKED");
        assertThat(pending().get(0).get("blocked").asBoolean()).isFalse();
        assertThat(notifications(adminBrowser)).isEmpty();
        // Unblocking does not let the administrator read or decide.
        assertThat(call(adminBrowser, "GET", "requests/" + id, null).statusCode()).isEqualTo(404);
        assertThat(decide(adminBrowser, id, 3, "APPROVE", null).statusCode()).isEqualTo(404);
        assertThat(decide(headBrowser, id, 3, "APPROVE", null).statusCode()).isEqualTo(204);
        assertThat(detail(employeeBrowser, id).get("request").get("status").asString()).isEqualTo("APPROVED");
        assertThat(auditActions(workspaceA)).contains("REQUEST_REROUTED");
    }

    @Test
    void organizationChangesDoNotMoveAWaitingStepButRevocationEndsAccessAtOnce() throws Exception {
        UUID id = submit();
        manager(employeeId, headId);
        assertThat(ids(leadBrowser, "inbox")).containsExactly(id);
        assertThat(ids(headBrowser, "inbox")).isEmpty();
        assertThat(code(reroute(id, 1))).isEqualTo("NOT_BLOCKED");

        memberships.revoke(adminA.id(), workspaceA, leadId);
        assertThat(decide(leadBrowser, id, 1, "APPROVE", null).statusCode()).isEqualTo(404);
        assertThat(call(leadBrowser, "GET", "requests/" + id, null).statusCode()).isEqualTo(404);
        assertThat(pending().get(0).get("blocked").asBoolean()).isTrue();
        assertThat(reroute(id, 1).statusCode()).isEqualTo(204);
        assertThat(ids(headBrowser, "inbox")).containsExactly(id);
        // A returning member does not get the request back.
        join(workspaceA, lead);
        assertThat(decide(leadBrowser, id, 2, "APPROVE", null).statusCode()).isEqualTo(404);
        assertThat(decide(headBrowser, id, 2, "APPROVE", null).statusCode()).isEqualTo(204);
    }

    @Test
    void theNumberOfLevelsIsFixedAtSubmission() throws Exception {
        UUID oneLevel = submit();
        levels(2);
        UUID twoLevels = submit();
        assertThat(decide(leadBrowser, oneLevel, 1, "APPROVE", null).statusCode()).isEqualTo(204);
        assertThat(decide(leadBrowser, twoLevels, 1, "APPROVE", null).statusCode()).isEqualTo(204);
        assertThat(detail(employeeBrowser, oneLevel).get("request").get("status").asString()).isEqualTo("APPROVED");
        assertThat(detail(employeeBrowser, twoLevels).get("request").get("status").asString()).isEqualTo("PENDING");
    }

    @Test
    void engineBusinessStateAndAuditRollBackTogether() throws Exception {
        levels(2);
        UUID id = submit();
        failBeforeCommit(() -> approvals.decide(lead.id(), workspaceA, id, 1, Approvals.Decision.APPROVE, null, null));
        assertUntouched(id, leadId, 1);
        failBeforeCommit(() -> approvals.withdraw(employee.id(), workspaceA, id, 1));
        assertUntouched(id, leadId, 1);
        assertThat(decide(leadBrowser, id, 1, "APPROVE", null).statusCode()).isEqualTo(204);
        assertUntouched(id, headId, 2);

        long before = count("select count(*) from approval_request where tenant_id = ?", workspaceA);
        failBeforeCommit(() -> approvals.submit(employee.id(), workspaceA,
                vn.jinflow.backend.organization.RequestType.LEAVE, UUID.randomUUID(),
                vn.jinflow.backend.workflow.Route.of(vn.jinflow.backend.workflow.RouteStep.managers(2))));
        assertThat(count("select count(*) from approval_request where tenant_id = ?", workspaceA)).isEqualTo(before);
        assertThat(jdbc.sql("select count(*) from act_ru_task where tenant_id_ = ?").param(workspaceA.toString())
                .query(Long.class).single()).isEqualTo(1);
    }

    @Test
    void datesAreValidatedByTheServer() throws Exception {
        record Bad(LocalDate from, LocalDate to, String code) {}
        for (var bad : List.of(new Bad(TODAY.plusDays(1), TODAY, "PERIOD_INVALID"),
                new Bad(TODAY, TODAY.plusDays(LeaveRequests.MAX_DAYS), "PERIOD_INVALID"),
                new Bad(TODAY.plusYears(10), TODAY.plusYears(10), "DATE_OUT_OF_RANGE"),
                new Bad(TODAY.minusYears(10), TODAY.minusYears(10), "DATE_OUT_OF_RANGE"))) {
            assertThat(code(call(employeeBrowser, "POST", "leave-requests",
                    submission(UUID.randomUUID(), bad.from(), bad.to())))).as("%s", bad).isEqualTo(bad.code());
        }
        for (String body : List.of("{}", "{\"key\":\"" + UUID.randomUUID() + "\",\"startsOn\":\"2026-02-30\","
                + "\"endsOn\":\"2026-03-01\"}")) {
            assertThat(call(employeeBrowser, "POST", "leave-requests", body).statusCode()).isEqualTo(400);
        }
        assertThat(ids(employeeBrowser, "mine")).isEmpty();
    }

    @Test
    void aDelegateDecidesInTheNameOfTheApproverUntilTheDelegationEnds() throws Exception {
        var helper = account(false);
        UUID helperId = join(workspaceA, helper);
        var helperBrowser = signedIn(helper);
        UUID waiting = submit();
        assertThat(ids(helperBrowser, "inbox")).isEmpty();
        UUID future = delegations.create(lead.id(), workspaceA, helperId, RequestType.LEAVE, TODAY.plusDays(1),
                TODAY.plusDays(2));
        assertThat(ids(helperBrowser, "inbox")).isEmpty();
        assertThat(decide(helperBrowser, waiting, 1, "APPROVE", null).statusCode()).isEqualTo(404);
        delegations.revoke(lead.id(), workspaceA, future);

        UUID delegation = delegations.create(lead.id(), workspaceA, helperId, RequestType.LEAVE, TODAY, TODAY);
        assertThat(ids(helperBrowser, "inbox")).containsExactly(waiting);
        assertThat(ids(leadBrowser, "inbox")).containsExactly(waiting);
        UUID announced = submit();
        assertThat(notifications(helperBrowser)).containsExactly("APPROVAL_NEEDED");
        var shown = detail(helperBrowser, waiting).get("request");
        assertThat(shown.get("canDecide").asBoolean()).isTrue();
        assertThat(shown.get("onBehalfOf").asString()).isEqualTo(lead.displayName());
        assertThat(shown.get("approver").asString()).isEqualTo(lead.displayName());

        assertThat(decide(helperBrowser, waiting, 1, "APPROVE", null).statusCode()).isEqualTo(204);
        assertThat(decide(helperBrowser, waiting, 1, "APPROVE", null).statusCode()).isEqualTo(204);
        assertThat(code(decide(leadBrowser, waiting, 1, "APPROVE", null))).isEqualTo("STALE");
        // The represented approver can read what was decided in their name.
        var event = detail(leadBrowser, waiting).get("request").get("events").get(1);
        assertThat(event.get("actor").asString()).isEqualTo(helper.displayName());
        assertThat(event.get("related").asString()).isEqualTo(lead.displayName());
        var entry = body(call(adminBrowser, "GET", "audit", null)).get("items").get(0);
        assertThat(entry.get("action").asString()).isEqualTo("REQUEST_APPROVED");
        assertThat(entry.get("actorName").asString()).isEqualTo(helper.displayName());
        assertThat(entry.get("relatedName").asString()).isEqualTo(lead.displayName());

        delegations.revoke(lead.id(), workspaceA, delegation);
        assertThat(ids(helperBrowser, "inbox")).isEmpty();
        assertThat(notifications(helperBrowser)).isEmpty();
        assertThat(call(helperBrowser, "GET", "requests/" + announced, null).statusCode()).isEqualTo(404);
        assertThat(decide(helperBrowser, announced, 1, "APPROVE", null).statusCode()).isEqualTo(404);
        // An own earlier decision stays readable.
        assertThat(detail(helperBrowser, waiting).get("request").get("canDecide").asBoolean()).isFalse();
    }

    @Test
    void delegationNeverLeadsToAnOwnRequestOrToAThirdPerson() throws Exception {
        delegations.create(lead.id(), workspaceA, employeeId, RequestType.LEAVE, TODAY, TODAY);
        delegations.create(employee.id(), workspaceA, headId, RequestType.LEAVE, TODAY, TODAY);
        UUID own = submit();
        assertThat(ids(employeeBrowser, "inbox")).isEmpty();
        assertThat(notifications(employeeBrowser)).isEmpty();
        assertThat(detail(employeeBrowser, own).get("request").get("canDecide").asBoolean()).isFalse();
        assertThat(decide(employeeBrowser, own, 1, "APPROVE", null).statusCode()).isEqualTo(403);
        assertThat(ids(headBrowser, "inbox")).isEmpty();
        assertThat(decide(headBrowser, own, 1, "APPROVE", null).statusCode()).isEqualTo(404);

        var colleague = account(false);
        manager(join(workspaceA, colleague), leadId);
        UUID other = submit(signedIn(colleague));
        assertThat(ids(employeeBrowser, "inbox")).containsExactly(other);
        // A revoked approver takes the delegate's right along.
        memberships.revoke(adminA.id(), workspaceA, leadId);
        assertThat(decide(employeeBrowser, other, 1, "APPROVE", null).statusCode()).isEqualTo(404);
    }

    @Test
    void anAdministratorMovesARequestWithAReasonButCannotTakeItOver() throws Exception {
        UUID id = submit();
        assertThat(pending().toString()).doesNotContain("startsOn", "endsOn");
        assertThat(code(reassign(adminBrowser, id, 1, headId, " "))).isEqualTo("REASON_REQUIRED");
        assertThat(code(reassign(adminBrowser, id, 1, adminId(), "Nghỉ ốm"))).isEqualTo("SELF_ASSIGN");
        assertThat(code(reassign(adminBrowser, id, 1, employeeId, "Nghỉ ốm"))).isEqualTo("REQUESTER_ASSIGN");
        assertThat(code(reassign(adminBrowser, id, 1, leadId, "Nghỉ ốm"))).isEqualTo("SAME_APPROVER");
        UUID foreign = join(workspaceB, account(false));
        assertThat(reassign(adminBrowser, id, 1, foreign, "Nghỉ ốm").statusCode()).isEqualTo(404);
        assertUntouched(id, leadId, 1);

        assertThat(reassign(adminBrowser, id, 1, headId, "Quản lý vắng").statusCode()).isEqualTo(204);
        assertThat(reassign(adminBrowser, id, 1, headId, "Quản lý vắng").statusCode()).isEqualTo(204);
        assertThat(code(reassign(adminBrowser, id, 1, leadId, "Quản lý vắng"))).isEqualTo("STALE");
        assertUntouched(id, headId, 2);
        assertThat(decide(leadBrowser, id, 2, "APPROVE", null).statusCode()).isEqualTo(404);
        assertThat(notifications(leadBrowser)).isEmpty();
        assertThat(notifications(headBrowser)).containsExactly("APPROVAL_NEEDED");
        assertThat(call(adminBrowser, "GET", "requests/" + id, null).statusCode()).isEqualTo(404);
        assertThat(decide(adminBrowser, id, 2, "APPROVE", null).statusCode()).isEqualTo(404);
        var event = detail(employeeBrowser, id).get("request").get("events").get(1);
        assertThat(event.get("related").asString()).isEqualTo(head.displayName());
        assertThat(event.get("reason").asString()).isEqualTo("Quản lý vắng");
        assertThat(call(adminBrowser, "GET", "audit", null).body()).contains("REQUEST_REASSIGNED")
                .doesNotContain("Quản lý vắng");
        assertThat(decide(headBrowser, id, 2, "APPROVE", null).statusCode()).isEqualTo(204);

        // Being an administrator does not help with an own request.
        memberships.changeRoles(adminA.id(), workspaceA, employeeId, java.util.Set.of(Role.TENANT_ADMIN));
        UUID own = submit();
        assertThat(code(reassign(employeeBrowser, own, 1, headId, "Quản lý vắng"))).isEqualTo("OWN_REQUEST");
        assertUntouched(own, leadId, 1);
    }

    @Test
    void movingARequestCompetesWithTheDecision() throws Exception {
        for (int attempt = 0; attempt < 5; attempt++) {
            UUID raced = submit();
            var codes = statuses(async(() -> reassign(adminBrowser, raced, 1, headId, "Quản lý vắng")),
                    async(() -> decide(leadBrowser, raced, 1, "APPROVE", null)));
            assertThat(codes.getFirst() == 204 ^ codes.getLast() == 204).as("%s", codes).isTrue();
            assertThat(detail(employeeBrowser, raced).get("request").get("status").asString())
                    .isEqualTo(codes.getFirst() == 204 ? "PENDING" : "APPROVED");
            assertThat(events(raced)).isEqualTo(2);
        }
        UUID id = submit();
        failBeforeCommit(() -> approvals.reassign(adminA.id(), workspaceA, id, 1, 0, headId, "Quản lý vắng"));
        assertUntouched(id, leadId, 1);
        assertThat(jdbc.sql("select member_id from notification where request_id = ?").param(id)
                .query(UUID.class).list()).containsExactly(leadId);
    }

    @Test
    void draftsArePrivateAndDisappearOnceSent() throws Exception {
        var id = UUID.randomUUID();
        assertThat(code(saveDraft(employeeBrowser, id, "{}"))).isEqualTo("DRAFT_EMPTY");
        assertThat(saveDraft(employeeBrowser, id, "{\"startsOn\":\"" + TODAY + "\"}").statusCode()).isEqualTo(204);
        assertThat(saveDraft(employeeBrowser, id, "{\"endsOn\":\"" + TODAY + "\"}").statusCode()).isEqualTo(204);
        var drafts = drafts(employeeBrowser);
        assertThat(drafts.size()).isEqualTo(1);
        assertThat(drafts.get(0).get("startsOn").isNull()).isTrue();
        assertThat(count("select count(*) from approval_request where tenant_id = ?", workspaceA)).isZero();

        // Others neither see it nor can they change it by using the same ID.
        for (var other : List.of(leadBrowser, adminBrowser)) {
            assertThat(drafts(other).size()).isZero();
            assertThat(call(other, "DELETE", "leave-drafts/" + id, null).statusCode()).isEqualTo(204);
        }
        assertThat(saveDraft(leadBrowser, id, "{\"endsOn\":\"" + TODAY.plusDays(9) + "\"}").statusCode())
                .isEqualTo(204);
        assertThat(drafts(employeeBrowser).get(0).get("endsOn").asString()).isEqualTo(TODAY.toString());

        String body = submission(id, TODAY, TODAY);
        assertThat(call(employeeBrowser, "POST", "leave-requests", body).statusCode()).isEqualTo(201);
        assertThat(drafts(employeeBrowser).size()).isZero();
        assertThat(drafts(leadBrowser).size()).isEqualTo(1);
        assertThat(code(saveDraft(employeeBrowser, id, "{\"endsOn\":\"" + TODAY + "\"}"))).isEqualTo("DRAFT_SENT");

        for (int number = 0; number < LeaveDrafts.MAX_DRAFTS; number++) {
            saveDraft(employeeBrowser, UUID.randomUUID(), "{\"endsOn\":\"" + TODAY + "\"}");
        }
        assertThat(code(saveDraft(employeeBrowser, UUID.randomUUID(), "{\"endsOn\":\"" + TODAY + "\"}")))
                .isEqualTo("DRAFT_LIMIT");
        memberships.revoke(adminA.id(), workspaceA, employeeId);
        assertThat(jdbc.sql("select count(*) from leave_draft where member_id = ?").param(employeeId)
                .query(Long.class).single()).isZero();
    }

    @Test
    void notificationsFollowTheStateOfTheRequest() throws Exception {
        UUID id = submit();
        assertThat(notifications(leadBrowser)).containsExactly("APPROVAL_NEEDED");
        assertThat(unread(leadBrowser)).isEqualTo(1);
        // Marking somebody else's request as read changes nothing for them.
        assertThat(call(headBrowser, "POST", "notifications/" + id + "/read", null).statusCode()).isEqualTo(204);
        assertThat(unread(leadBrowser)).isEqualTo(1);
        assertThat(call(leadBrowser, "POST", "notifications/" + id + "/read", null).statusCode()).isEqualTo(204);
        assertThat(unread(leadBrowser)).isZero();
        assertThat(notifications(leadBrowser)).hasSize(1);

        decide(leadBrowser, id, 1, "RETURN", "Đổi ngày");
        assertThat(notifications(leadBrowser)).isEmpty();
        assertThat(notifications(employeeBrowser)).containsExactly("RETURNED");
        assertThat(call(employeeBrowser, "GET", "notifications", null).body()).doesNotContain("Đổi ngày", "startsOn");
        resubmit(id, 2, TODAY.plusDays(1));
        assertThat(notifications(employeeBrowser)).isEmpty();
        assertThat(unread(leadBrowser)).isEqualTo(1);
        decide(leadBrowser, id, 3, "APPROVE", null);
        assertThat(notifications(employeeBrowser)).containsExactly("APPROVED");
        assertThat(call(employeeBrowser, "POST", "notifications/read", null).statusCode()).isEqualTo(204);
        assertThat(unread(employeeBrowser)).isZero();

        UUID withdrawn = submit();
        withdraw(employeeBrowser, withdrawn, 1);
        assertThat(notifications(leadBrowser)).isEmpty();
    }

    private void failBeforeCommit(Runnable command) {
        assertThatThrownBy(() -> transaction.executeWithoutResult(status -> {
            command.run();
            throw new IllegalStateException("Synthetic rollback");
        })).hasMessage("Synthetic rollback");
    }

    /** The open engine task, the business row and the history agree. */
    private void assertUntouched(UUID id, UUID approver, int version) {
        assertThat(jdbc.sql("""
                select count(*) from approval_request r join approval_slot s on s.request_id = r.id and not s.decided
                join act_ru_task t on t.id_ = s.task_id
                where r.id = ? and r.status = 'PENDING' and r.version = ? and s.approver_id = ?
                    and t.assignee_ = s.approver_id::text and t.tenant_id_ = r.tenant_id::text
                """).params(id, version, approver).query(Long.class).single()).isEqualTo(1);
        assertThat(events(id)).isEqualTo(version);
        assertThat(jdbc.sql("select count(*) from audit_event where target_id = ?").param(id)
                .query(Long.class).single()).isEqualTo(version);
    }

    private void manager(UUID member, UUID manager) {
        assignments.assign(adminA.id(), workspaceA, member, TODAY, null, null, manager);
    }

    private void levels(int levels) {
        jdbc.sql("update leave_rules set content = jsonb_set(content, '{levels}', to_jsonb(?)) where tenant_id = ?")
                .params(levels, workspaceA).update();
    }

    private UUID adminId() {
        return jdbc.sql("select id from membership where tenant_id = ? and account_id = ?")
                .params(workspaceA, adminA.id()).query(UUID.class).single();
    }

    private JsonNode pending() throws Exception {
        return body(call(adminBrowser, "GET", "pending-requests", null)).get("items");
    }

    private JsonNode drafts(Browser browser) throws Exception {
        return body(call(browser, "GET", "leave-drafts", null));
    }

    private HttpResponse<String> saveDraft(Browser browser, UUID id, String body) throws Exception {
        return call(browser, "PUT", "leave-drafts/" + id, body);
    }

    private List<String> notifications(Browser browser) throws Exception {
        return body(call(browser, "GET", "notifications", null)).get("items").valueStream()
                .map(item -> item.get("kind").asString()).toList();
    }

    private int unread(Browser browser) throws Exception {
        return body(call(browser, "GET", "notifications/unread", null)).get("count").asInt();
    }

    private HttpResponse<String> reassign(Browser browser, UUID id, int version, UUID approver, String reason)
            throws Exception {
        return call(browser, "POST", "pending-requests/" + id + "/approver", reassignment(version, approver, reason));
    }

    private static String reassignment(int version, UUID approver, String reason) {
        return "{\"version\":" + version + ",\"slot\":0,\"approverId\":\"" + approver + "\",\"reason\":\"" + reason + "\"}";
    }

    private UUID submit() throws Exception {
        return submit(employeeBrowser);
    }

    private UUID submit(Browser browser) throws Exception {
        var response = call(browser, "POST", "leave-requests",
                submission(UUID.randomUUID(), TODAY, TODAY.plusDays(1)));
        assertThat(response.statusCode()).as(response.body()).isEqualTo(201);
        return UUID.fromString(body(response).get("id").asString());
    }

    private HttpResponse<String> decide(Browser browser, UUID id, int version, String decision, String reason)
            throws Exception {
        return call(browser, "POST", "requests/" + id + "/decision", decision(version, decision, reason));
    }

    private HttpResponse<String> withdraw(Browser browser, UUID id, int version) throws Exception {
        return call(browser, "POST", "requests/" + id + "/withdraw", "{\"version\":" + version + "}");
    }

    private HttpResponse<String> resubmit(UUID id, int version, LocalDate day) throws Exception {
        return call(employeeBrowser, "POST", "leave-requests/" + id + "/resubmit",
                "{\"version\":" + version + "," + leave(day, day) + "}");
    }

    private HttpResponse<String> reroute(UUID id, int version) throws Exception {
        return call(adminBrowser, "POST", "pending-requests/" + id + "/reroute", "{\"version\":" + version + "}");
    }

    private JsonNode detail(Browser browser, UUID id) throws Exception {
        var response = call(browser, "GET", "requests/" + id, null);
        assertThat(response.statusCode()).isEqualTo(200);
        return body(response);
    }

    private List<UUID> ids(Browser browser, String list) throws Exception {
        return body(call(browser, "GET", "requests/" + list, null)).get("items").valueStream()
                .map(item -> UUID.fromString(item.get("request").get("id").asString())).toList();
    }

    private static List<String> kinds(JsonNode request) {
        return request.get("events").valueStream().map(event -> event.get("kind").asString()).toList();
    }

    private long openTasks(UUID id) {
        return jdbc.sql("""
                select count(*) from act_ru_task t join approval_request r on r.process_instance_id = t.proc_inst_id_
                where r.id = ?
                """).param(id).query(Long.class).single();
    }

    private long events(UUID id) {
        return jdbc.sql("select count(*) from approval_event where request_id = ?").param(id)
                .query(Long.class).single();
    }

    @SafeVarargs
    private static List<Integer> statuses(CompletableFuture<HttpResponse<String>>... calls) {
        return Stream.of(calls).map(CompletableFuture::join).map(HttpResponse::statusCode).toList();
    }

    private HttpResponse<String> call(Browser browser, String method, String path, String body) throws Exception {
        return browser.send(method, "/api/workspaces/" + workspaceA + "/" + path, body, true);
    }

    private static String submission(UUID key, LocalDate from, LocalDate to) {
        return "{\"key\":\"" + key + "\"," + leave(from, to) + "}";
    }

    private static String dates(LocalDate from, LocalDate to) {
        return "\"type\":\"UNPAID\",\"startsOn\":\"" + from + "\",\"endsOn\":\"" + to + "\"";
    }

    private static String leave(LocalDate from, LocalDate to) {
        return "\"leave\":{" + dates(from, to) + "}";
    }

    private static String decision(int version, String decision, String reason) {
        return "{\"version\":" + version + ",\"decision\":\"" + decision + "\""
                + (reason == null ? "" : ",\"reason\":\"" + reason + "\"") + "}";
    }
}
