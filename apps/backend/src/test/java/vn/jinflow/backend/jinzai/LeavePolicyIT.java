package vn.jinflow.backend.jinzai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.net.http.HttpResponse;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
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

/** The policy the owner chose for JF.7 and JF.7a. Employee reports to lead, lead to HR. */
class LeavePolicyIT extends ApiTest {
    private static final LocalDate TODAY = BusinessDate.today();
    /** A working Monday whose fortnight stays within one year. */
    private static final LocalDate MONDAY = monday();

    @Autowired private Assignments assignments;
    @Autowired private LeaveRequests leaves;

    private Account employeeAccount;
    private UUID employeeId;
    private Browser employee;
    private Browser lead;
    private Browser hr;
    private Browser admin;

    @BeforeEach
    void people() throws Exception {
        employeeAccount = account(false);
        var leadAccount = account(false);
        var hrAccount = account(false);
        employeeId = join(workspaceA, employeeAccount);
        UUID leadId = join(workspaceA, leadAccount);
        UUID hrId = join(workspaceA, hrAccount, Role.HR);
        assignments.assign(adminA.id(), workspaceA, employeeId, TODAY, null, null, leadId);
        // Lets the lead send requests too, so that refusals below are about access and not about the route.
        assignments.assign(adminA.id(), workspaceA, leadId, TODAY, null, null, hrId);
        employee = signedIn(employeeAccount);
        lead = signedIn(leadAccount);
        hr = signedIn(hrAccount);
        admin = signedIn(adminA);
    }

    @Test
    void waitingAndApprovedRequestsTakeDaysAndEndedOnesGiveThemBack() throws Exception {
        assertBalance("12", "0", "0", "12");
        // Friday to Monday costs two days.
        UUID id = submit("ANNUAL", MONDAY.plusDays(4), MONDAY.plusDays(7));
        assertBalance("12", "0", "2", "10");
        assertThat(detail(employee, id).get("periods").get(0).get("days").decimalValue()).isEqualByComparingTo("2");
        assertThat(decide(id, 1, "RETURN")).isEqualTo(204);
        assertBalance("12", "0", "0", "12");
        assertThat(call(employee, "POST", "leave-requests/" + id + "/resubmit",
                "{\"version\":2,\"leave\":" + entry("ANNUAL", MONDAY, MONDAY.plusDays(2)) + "}").statusCode())
                .isEqualTo(204);
        assertBalance("12", "0", "3", "9");
        assertThat(decide(id, 3, "APPROVE")).isEqualTo(204);
        assertBalance("12", "3", "0", "9");

        UUID refused = submit("ANNUAL", MONDAY.plusDays(7), MONDAY.plusDays(7));
        decide(refused, 1, "REJECT");
        UUID withdrawn = submit("ANNUAL", MONDAY.plusDays(7), MONDAY.plusDays(7));
        call(employee, "POST", "requests/" + withdrawn + "/withdraw", "{\"version\":1}");
        submit("UNPAID", MONDAY.plusDays(7), MONDAY.plusDays(11));
        assertBalance("12", "3", "0", "9");
    }

    @Test
    void annualLeaveCannotExceedTheBalanceEvenWhenSentTwiceAtOnce() throws Exception {
        entitle(admin, "2");
        assertThat(code(send("ANNUAL", MONDAY, MONDAY.plusDays(2)))).isEqualTo("LEAVE_BALANCE_EXCEEDED");
        assertThat(count("select count(*) from approval_request where tenant_id = ?", workspaceA)).isZero();
        assertThat(send("UNPAID", MONDAY, MONDAY.plusDays(2)).statusCode()).isEqualTo(201);

        // Two returned requests are sent again at the same moment, and only one still fits.
        UUID first = submit("ANNUAL", MONDAY, MONDAY);
        UUID second = submit("ANNUAL", MONDAY.plusDays(1), MONDAY.plusDays(1));
        decide(first, 1, "RETURN");
        decide(second, 1, "RETURN");
        var entry = new LeaveRequests.Entry("ANNUAL", MONDAY, MONDAY.plusDays(1), null, null);
        var late = transaction.execute(status -> {
            leaves.resubmit(employeeAccount.id(), workspaceA, first, 2, entry);
            var other = async(() -> call(employee, "POST", "leave-requests/" + second + "/resubmit",
                    "{\"version\":2,\"leave\":" + entry("ANNUAL", MONDAY, MONDAY.plusDays(1)) + "}"));
            // The second one must wait here. Otherwise it would not see that the days are about to be taken.
            assertThatThrownBy(() -> other.get(2, TimeUnit.SECONDS)).isInstanceOf(TimeoutException.class);
            return other;
        });
        assertThat(code(late.join())).isEqualTo("LEAVE_BALANCE_EXCEEDED");
        assertBalance("2", "0", "2", "0");
    }

    @Test
    void hoursCountAsAShareOfTheDay() throws Exception {
        String hours = entry("ANNUAL", MONDAY, MONDAY, "14:00", "16:00");
        var quote = body(call(employee, "POST", "leave-requests/quote", hours));
        assertThat(quote.get("days").decimalValue()).isEqualByComparingTo("0.25");
        assertThat(quote.get("enough").asBoolean()).isTrue();
        assertThat(quote.get("overlaps").isEmpty()).isTrue();
        var response = call(employee, "POST", "leave-requests", submission(UUID.randomUUID(), hours));
        assertThat(response.statusCode()).as(response.body()).isEqualTo(201);
        assertBalance("12", "0", "0.25", "11.75");
        var period = detail(lead, UUID.fromString(body(response).get("id").asString())).get("periods").get(0);
        assertThat(period.get("startTime").asString()).isEqualTo("14:00");
        assertThat(period.get("typeName").asString()).isEqualTo("Phép năm");

        // Only a warning, and only when the hours really meet.
        assertThat(overlaps(entry("UNPAID", MONDAY, MONDAY, "15:30", "17:00"))).hasSize(1);
        assertThat(overlaps(entry("UNPAID", MONDAY, MONDAY, "16:00", "17:00"))).isEmpty();
        assertThat(overlaps(entry("UNPAID", MONDAY.minusDays(1), MONDAY))).hasSize(1);

        for (String bad : List.of(entry("ANNUAL", MONDAY, MONDAY.plusDays(1), "14:00", "16:00"),
                entry("ANNUAL", MONDAY, MONDAY, "16:00", "14:00"),
                "{\"type\":\"ANNUAL\",\"startsOn\":\"" + MONDAY + "\",\"endsOn\":\"" + MONDAY
                        + "\",\"startTime\":\"14:00\"}")) {
            assertThat(code(call(employee, "POST", "leave-requests", submission(UUID.randomUUID(), bad))))
                    .isEqualTo("TIME_INVALID");
        }
        assertThat(code(send("ANNUAL", MONDAY.minusDays(2), MONDAY.minusDays(1)))).isEqualTo("NO_WORKING_TIME");
    }

    @Test
    void eachYearHasItsOwnBalanceAndNothingIsCarriedOver() throws Exception {
        everyDayIsAWorkday(workspaceA);
        int year = TODAY.getYear();
        var newYear = LocalDate.of(year + 1, 1, 1);
        submit("ANNUAL", newYear.minusDays(1), newYear.plusDays(1));
        var balances = body(call(employee, "GET", "leave-options", null)).get("balances");
        assertThat(balances.get(0).get("remaining").decimalValue()).isEqualByComparingTo("11");
        assertThat(balances.get(1).get("remaining").decimalValue()).isEqualByComparingTo("10");
        // Enough days next year do not make up for this year.
        call(admin, "PUT", "leave-balances/" + employeeId, "{\"year\":" + year + ",\"days\":1}");
        assertThat(code(send("ANNUAL", newYear.minusDays(1), newYear.plusDays(1))))
                .isEqualTo("LEAVE_BALANCE_EXCEEDED");
    }

    @Test
    void approvedLeaveIsCancelledByARequestOfItsOwn() throws Exception {
        UUID id = submit("ANNUAL", MONDAY, MONDAY.plusDays(1));
        assertThat(code(cancel(employee, id, UUID.randomUUID()))).isEqualTo("NOT_CANCELLABLE");
        decide(id, 1, "APPROVE");
        assertThat(detail(employee, id).get("leave").get("canCancel").asBoolean()).isTrue();
        assertThat(detail(lead, id).get("leave").get("canCancel").asBoolean()).isFalse();
        // Neither the approver nor a stranger can ask for it.
        assertThat(cancel(lead, id, UUID.randomUUID()).statusCode()).isEqualTo(404);
        assertThat(cancel(signedIn(adminB), id, UUID.randomUUID()).statusCode()).isEqualTo(404);

        var key = UUID.randomUUID();
        UUID cancellation = UUID.fromString(body(cancel(employee, id, key)).get("id").asString());
        assertThat(body(cancel(employee, id, key)).get("id").asString()).isEqualTo(cancellation.toString());
        assertThat(code(cancel(employee, id, UUID.randomUUID()))).isEqualTo("NOT_CANCELLABLE");
        assertThat(code(cancel(employee, cancellation, UUID.randomUUID()))).isEqualTo("NOT_CANCELLABLE");
        // The days stay taken until the approver agrees.
        assertBalance("12", "2", "0", "10");
        var asked = detail(lead, cancellation);
        assertThat(asked.get("leave").get("cancels").asInt()).isEqualTo(1);
        assertThat(asked.get("periods").get(0).get("startsOn").asString()).isEqualTo(MONDAY.toString());

        decide(cancellation, 1, "RETURN");
        assertThat(call(employee, "POST", "leave-requests/" + cancellation + "/resubmit", "{\"version\":2,\"leave\":"
                + entry("UNPAID", MONDAY, MONDAY) + "}").statusCode()).isEqualTo(400);
        for (int repeat = 0; repeat < 2; repeat++) {
            assertThat(call(employee, "POST", "leave-requests/" + cancellation + "/resubmit-cancellation",
                    "{\"version\":2}").statusCode()).isEqualTo(204);
        }
        assertThat(decide(cancellation, 3, "APPROVE")).isEqualTo(204);
        assertBalance("12", "0", "0", "12");
        assertThat(detail(employee, id).get("leave").get("cancellation").get("status").asString())
                .isEqualTo("APPROVED");
        var mine = body(call(employee, "GET", "requests/mine", null)).get("items").valueStream()
                .map(item -> item.get("leave")).toList();
        assertThat(mine).extracting(leave -> leave.get("cancelled").asBoolean()).containsExactlyInAnyOrder(true, false);
        assertThat(overlaps(entry("ANNUAL", MONDAY, MONDAY))).isEmpty();
    }

    @Test
    void aRefusedCancellationChangesNothingAndMayBeAskedAgain() throws Exception {
        UUID id = submit("ANNUAL", MONDAY, MONDAY);
        decide(id, 1, "APPROVE");
        UUID first = UUID.fromString(body(cancel(employee, id, UUID.randomUUID())).get("id").asString());
        decide(first, 1, "REJECT");
        assertBalance("12", "1", "0", "11");
        var secondTab = List.of(async(() -> cancel(employee, id, UUID.randomUUID())),
                async(() -> cancel(employee, id, UUID.randomUUID()))).stream().map(CompletableFuture::join)
                .map(HttpResponse::statusCode).toList();
        assertThat(secondTab).containsExactlyInAnyOrder(201, 409);
    }

    @Test
    void aChangedPolicyAppliesToNewRequestsOnly() throws Exception {
        UUID id = submit("ANNUAL", MONDAY, MONDAY.plusDays(1));
        var catalog = new LeaveCatalog(Stream.concat(LeaveCatalog.DEFAULT.types().stream()
                .map(type -> type.code().equals("UNPAID")
                        ? new LeaveCatalog.Type("UNPAID", "Không lương", true) : type),
                Stream.of(new LeaveCatalog.Type("X1", "Đi học", false))).toList(),
                List.of(new LeaveCatalog.Holiday(MONDAY, "Nghỉ lễ")));
        assertThat(save(0, catalog).statusCode()).isEqualTo(200);
        assertThat(code(save(0, catalog))).isEqualTo("CONFLICT");
        assertThat(saveRules(1, TODAY, rules("15", 1, null, null)).statusCode()).isEqualTo(200);
        assertThat(code(saveRules(1, TODAY, rules("16", 1, null, null)))).isEqualTo("CONFLICT");
        assertBalance("15", "0", "2", "13");
        assertThat(detail(employee, id).get("periods").get(0).get("days").decimalValue()).isEqualByComparingTo("2");
        assertThat(quote(entry("ANNUAL", MONDAY, MONDAY.plusDays(1)))).isEqualByComparingTo("1");
        assertThat(code(send("UNPAID", MONDAY.plusDays(1), MONDAY.plusDays(1)))).isEqualTo("LEAVE_TYPE_UNAVAILABLE");
        assertThat(send("X1", MONDAY.plusDays(1), MONDAY.plusDays(1)).statusCode()).isEqualTo(201);

        // A type that requests may point to cannot disappear.
        assertThat(code(save(2, LeaveCatalog.DEFAULT))).isEqualTo("LEAVE_POLICY_INVALID");
        assertThat(auditActions(workspaceA)).contains("LEAVE_POLICY_CHANGED", "LEAVE_RULES_CHANGED");
    }

    @Test
    void scheduledRulesApplyFromTheirDayAndCanBeTakenBack() throws Exception {
        assertThat(code(saveRules(0, TODAY.minusDays(1), rules("15", 1, null, null)))).isEqualTo("DATE_IN_PAST");
        assertThat(code(saveRules(0, TODAY, rules("15", 2, "3", 2)))).isEqualTo("LEAVE_POLICY_INVALID");
        for (String bad : List.of("\"levels\":0", "\"levels\":4", "\"levels\":null")) {
            assertThat(call(admin, "PUT", "leave-policy/rules/" + TODAY, "{\"revision\":0,\"rules\":"
                    + json.writeValueAsString(LeaveRules.DEFAULT).replace("\"levels\":1", bad) + "}").statusCode())
                    .isEqualTo(400);
        }
        // From Tuesday on only Monday is a working day.
        var tuesday = MONDAY.plusDays(1);
        var normal = LeaveRules.DEFAULT;
        var mondays = new LeaveRules(Set.of(DayOfWeek.MONDAY), normal.workStart(), normal.workEnd(), null,
                null, new BigDecimal("30"), 5, 1, null, null);
        assertThat(saveRules(0, tuesday, mondays).statusCode()).isEqualTo(200);
        assertThat(quote(entry("ANNUAL", MONDAY, MONDAY.plusDays(4)))).isEqualByComparingTo("1");
        if (MONDAY.getYear() == TODAY.getYear()) {
            assertBalance("12", "0", "0", "12");
        }
        assertThat(saveRules(1, TODAY, rules("13", 1, null, null)).statusCode()).isEqualTo(200);
        var stored = body(call(admin, "GET", "leave-policy", null));
        assertThat(stored.get("revision").asInt()).isEqualTo(2);
        assertThat(stored.get("rules").valueStream().map(rule -> rule.get("validFrom").asString()).toList())
                .containsExactly("2000-01-01", tuesday.toString());

        assertThat(cancelRules(2, TODAY).statusCode()).isEqualTo(400);
        assertThat(cancelRules(2, tuesday.plusDays(1)).statusCode()).isEqualTo(404);
        assertThat(cancelRules(1, tuesday).statusCode()).isEqualTo(409);
        assertThat(cancelRules(2, tuesday).statusCode()).isEqualTo(200);
        assertThat(quote(entry("ANNUAL", MONDAY, MONDAY.plusDays(4)))).isEqualByComparingTo("5");
        assertThat(auditActions(workspaceA)).contains("LEAVE_RULES_CANCELLED");
    }

    @Test
    void longLeaveGoesThroughMoreLevels() throws Exception {
        saveRules(0, TODAY, rules("12", 1, "3", 2));
        assertThat(route(entry("ANNUAL", MONDAY, MONDAY.plusDays(1)))).isEqualTo(1);
        assertThat(route(entry("ANNUAL", MONDAY, MONDAY.plusDays(2)))).isEqualTo(2);
        UUID id = submit("ANNUAL", MONDAY, MONDAY.plusDays(1));
        assertThat(levels(id)).isEqualTo(1);
        // Making the leave longer when sending it again must not avoid the second level.
        decide(id, 1, "RETURN");
        assertThat(call(employee, "POST", "leave-requests/" + id + "/resubmit",
                "{\"version\":2,\"leave\":" + entry("ANNUAL", MONDAY, MONDAY.plusDays(2)) + "}").statusCode())
                .isEqualTo(204);
        assertThat(levels(id)).isEqualTo(2);
        assertThat(decide(id, 3, "APPROVE")).isEqualTo(204);
        assertThat(detail(employee, id).get("request").get("status").asString()).isEqualTo("PENDING");
        assertThat(call(hr, "POST", "requests/" + id + "/decision", "{\"version\":4,\"decision\":\"APPROVE\"}")
                .statusCode()).isEqualTo(204);
        // Taking it back needs the same people.
        UUID cancellation = UUID.fromString(body(cancel(employee, id, UUID.randomUUID())).get("id").asString());
        assertThat(levels(cancellation)).isEqualTo(2);
    }

    @Test
    void theDaysFollowFromTheEmployment() throws Exception {
        int year = MONDAY.getYear();
        employ(employeeId, LocalDate.of(year, 7, 1), null, 204);
        assertBalance("6", "0", "0", "6");
        employ(employeeId, LocalDate.of(year - 10, 1, 1), null, 204);
        assertBalance("14", "0", "0", "14");
        // A number entered by the administrator wins.
        entitle(admin, "20");
        assertBalance("20", "0", "0", "20");
        entitle(admin, "null");
        employ(employeeId, LocalDate.of(year, 7, 1), LocalDate.of(year, 6, 1), 400);
        employ(join(workspaceB, account(false)), LocalDate.of(year, 7, 1), null, 404);
        employ(employeeId, null, null, 204);
        assertBalance("12", "0", "0", "12");
        assertThat(auditActions(workspaceA)).contains("LEAVE_EMPLOYMENT_CHANGED");
    }

    @Test
    void theRemainingDaysOfSomeoneWhoLeavesAreKept() throws Exception {
        everyDayIsAWorkday(workspaceA);
        int year = TODAY.getYear();
        // Approved leave after the last day will not be taken any more.
        submitApproved(TODAY, TODAY);
        submitApproved(TODAY.plusDays(1), TODAY.plusDays(1));
        var expected = new LeavePolicy(LeaveCatalog.DEFAULT, new TreeMap<>(Map.of(
                LeavePolicies.ALWAYS, new LeaveRules(Set.of(DayOfWeek.values()), LocalTime.of(8, 0),
                        LocalTime.of(17, 0), null, null, new BigDecimal("12"), 5, 1, null, null))))
                .entitled(year, null, TODAY, TODAY).subtract(BigDecimal.ONE);
        var closing = body(call(admin, "GET", "leave-balances/" + employeeId + "/closing", null));
        assertThat(closing.get("remaining").decimalValue()).isEqualByComparingTo(expected);

        memberships.revoke(adminA.id(), workspaceA, employeeId);
        assertThat(balanceRow(hr, year, false)).isEmpty();
        var left = balanceRow(hr, year, true).orElseThrow();
        assertThat(left.get("endedOn").asString()).isEqualTo(TODAY.toString());
        assertThat(left.get("remaining").decimalValue()).isEqualByComparingTo(expected);
        // The real last day can still be corrected.
        employ(employeeId, LocalDate.of(year, 1, 1), LocalDate.of(year, 1, 31), 204);
        assertThat(balanceRow(hr, year, true).orElseThrow().get("entitled").decimalValue()).isEqualByComparingTo("1");

        // Coming back starts a new employment.
        join(workspaceA, employeeAccount);
        assertThat(balanceRow(hr, year, false).orElseThrow().get("endedOn").isNull()).isTrue();
    }

    @Test
    void onlyAdministratorsManageLeaveAndHrReadsTheTotals() throws Exception {
        UUID id = submit("OTHER", MONDAY, MONDAY);
        record Route(String method, String path, String body) {}
        String year = String.valueOf(MONDAY.getYear());
        var managed = List.of(new Route("GET", "leave-policy", null),
                new Route("PUT", "leave-policy", "{\"revision\":0,\"catalog\":" + json.writeValueAsString(
                        LeaveCatalog.DEFAULT) + "}"),
                new Route("PUT", "leave-policy/rules/" + TODAY.plusDays(1), "{\"revision\":1,\"rules\":"
                        + json.writeValueAsString(LeaveRules.DEFAULT) + "}"),
                new Route("DELETE", "leave-policy/rules/" + TODAY.plusDays(1) + "?revision=2", null),
                new Route("GET", "leave-balances/" + employeeId + "/closing", null),
                new Route("PUT", "leave-balances/" + employeeId + "/employment", "{}"),
                new Route("PUT", "leave-balances/" + employeeId, "{\"year\":" + year + ",\"days\":20}"));
        for (var route : managed) {
            for (var member : List.of(employee, lead, hr)) {
                assertThat(call(member, route.method(), route.path(), route.body()).statusCode()).as("%s", route)
                        .isEqualTo(403);
            }
            assertThat(call(signedIn(adminB), route.method(), route.path(), route.body()).statusCode())
                    .as("%s", route).isEqualTo(404);
            assertThat(call(admin, route.method(), route.path(), route.body()).statusCode()).as("%s", route)
                    .isLessThan(300);
        }
        assertThat(call(employee, "GET", "leave-balances?year=" + year, null).statusCode()).isEqualTo(403);
        assertThat(call(signedIn(adminB), "GET", "leave-balances?year=" + year, null).statusCode()).isEqualTo(404);
        for (var route : List.of(new Route("GET", "leave-options", null),
                new Route("POST", "leave-requests/quote", entry("ANNUAL", MONDAY, MONDAY)))) {
            assertThat(call(signedIn(adminB), route.method(), route.path(), route.body()).statusCode()).isEqualTo(404);
        }
        // A member of another workspace cannot be given days here.
        assertThat(call(admin, "PUT", "leave-balances/" + join(workspaceB, account(false)),
                "{\"year\":" + year + ",\"days\":1}").statusCode()).isEqualTo(404);
        assertThat(call(hr, "GET", "requests/" + id, null).statusCode()).isEqualTo(404);
        assertThat(call(hr, "GET", "leave-balances?year=" + year, null).body())
                .doesNotContain("OTHER", "startsOn", MONDAY.toString());

        var row = body(call(hr, "GET", "leave-balances?year=" + year, null)).get("items").valueStream()
                .filter(item -> item.get("membershipId").asString().equals(employeeId.toString())).findFirst()
                .orElseThrow();
        assertThat(row.get("individual").asBoolean()).isTrue();
        assertThat(row.get("entitled").decimalValue()).isEqualByComparingTo("20");
        entitle(admin, "null");
        assertBalance("12", "0", "0", "12");
        for (String days : List.of("-1", "367", "1.234")) {
            assertThat(call(admin, "PUT", "leave-balances/" + employeeId, "{\"year\":" + year + ",\"days\":" + days + "}")
                    .statusCode()).isEqualTo(400);
        }
        assertThat(auditActions(workspaceA)).contains("LEAVE_ENTITLEMENT_CHANGED");
    }

    @Test
    void requestsFromBeforeLeaveTypesStayReadableAndTakeNoDays() throws Exception {
        UUID id = submit("ANNUAL", MONDAY, MONDAY);
        jdbc.sql("delete from leave_usage where request_id = ?").param(id).update();
        jdbc.sql("update leave_request set type = null, days = null where request_id = ?").param(id).update();
        assertBalance("12", "0", "0", "12");
        var period = detail(lead, id).get("periods").get(0);
        assertThat(period.get("typeName").isNull()).isTrue();
        assertThat(period.get("days").isNull()).isTrue();
        assertThat(decide(id, 1, "APPROVE")).isEqualTo(204);
        UUID cancellation = UUID.fromString(body(cancel(employee, id, UUID.randomUUID())).get("id").asString());
        assertThat(decide(cancellation, 1, "APPROVE")).isEqualTo(204);
    }

    private static LocalDate monday() {
        var next = TODAY.plusDays(7).with(TemporalAdjusters.nextOrSame(DayOfWeek.MONDAY));
        return next.plusDays(14).getYear() == next.getYear() && next.getYear() == next.minusDays(2).getYear() ? next
                : next.plusDays(21);
    }

    private void assertBalance(String entitled, String used, String pending, String remaining) throws Exception {
        var balance = body(call(employee, "GET", "leave-options", null)).get("balances").valueStream()
                .filter(year -> year.get("year").asInt() == MONDAY.getYear()).findFirst().orElseThrow();
        var actual = new ArrayList<BigDecimal>();
        for (String field : List.of("entitled", "used", "pending", "remaining")) {
            actual.add(balance.get(field).decimalValue());
        }
        assertThat(actual).usingElementComparator(BigDecimal::compareTo)
                .containsExactly(new BigDecimal(entitled), new BigDecimal(used), new BigDecimal(pending),
                        new BigDecimal(remaining));
    }

    private void entitle(Browser browser, String days) throws Exception {
        assertThat(call(browser, "PUT", "leave-balances/" + employeeId,
                "{\"year\":" + MONDAY.getYear() + ",\"days\":" + days + "}").statusCode()).isEqualTo(204);
    }

    private HttpResponse<String> save(int revision, LeaveCatalog catalog) throws Exception {
        return call(admin, "PUT", "leave-policy",
                "{\"revision\":" + revision + ",\"catalog\":" + json.writeValueAsString(catalog) + "}");
    }

    private HttpResponse<String> saveRules(int revision, LocalDate from, LeaveRules rules) throws Exception {
        return call(admin, "PUT", "leave-policy/rules/" + from,
                "{\"revision\":" + revision + ",\"rules\":" + json.writeValueAsString(rules) + "}");
    }

    private HttpResponse<String> cancelRules(int revision, LocalDate from) throws Exception {
        return call(admin, "DELETE", "leave-policy/rules/" + from + "?revision=" + revision, null);
    }

    private static LeaveRules rules(String annualDays, int levels, String longFrom, Integer longLevels) {
        var normal = LeaveRules.DEFAULT;
        return new LeaveRules(normal.workdays(), normal.workStart(), normal.workEnd(), normal.breakStart(),
                normal.breakEnd(), new BigDecimal(annualDays), 5, levels,
                longFrom == null ? null : new BigDecimal(longFrom), longLevels);
    }

    private int route(String entry) throws Exception {
        return body(call(employee, "POST", "leave-requests/quote", entry)).get("route").size();
    }

    private int levels(UUID id) throws Exception {
        return detail(employee, id).get("request").get("levels").asInt();
    }

    private void employ(UUID member, LocalDate from, LocalDate to, int status) throws Exception {
        assertThat(call(admin, "PUT", "leave-balances/" + member + "/employment", "{\"startedOn\":" + quoted(from)
                + ",\"endedOn\":" + quoted(to) + "}").statusCode()).isEqualTo(status);
    }

    private static String quoted(LocalDate date) {
        return date == null ? null : "\"" + date + "\"";
    }

    private void submitApproved(LocalDate from, LocalDate to) throws Exception {
        assertThat(decide(submit("ANNUAL", from, to), 1, "APPROVE")).isEqualTo(204);
    }

    private Optional<JsonNode> balanceRow(Browser browser, int year, boolean former) throws Exception {
        return body(call(browser, "GET", "leave-balances?year=" + year + "&former=" + former, null)).get("items")
                .valueStream().filter(item -> item.get("membershipId").asString().equals(employeeId.toString()))
                .findFirst();
    }

    private UUID submit(String type, LocalDate from, LocalDate to) throws Exception {
        var response = send(type, from, to);
        assertThat(response.statusCode()).as(response.body()).isEqualTo(201);
        return UUID.fromString(body(response).get("id").asString());
    }

    private HttpResponse<String> send(String type, LocalDate from, LocalDate to) throws Exception {
        return call(employee, "POST", "leave-requests", submission(UUID.randomUUID(), entry(type, from, to)));
    }

    private HttpResponse<String> cancel(Browser browser, UUID id, UUID key) throws Exception {
        return call(browser, "POST", "leave-requests/" + id + "/cancellation", "{\"key\":\"" + key + "\"}");
    }

    private int decide(UUID id, int version, String decision) throws Exception {
        return call(lead, "POST", "requests/" + id + "/decision", "{\"version\":" + version + ",\"decision\":\""
                + decision + "\"" + (decision.equals("APPROVE") ? "" : ",\"reason\":\"Lý do\"") + "}").statusCode();
    }

    private JsonNode detail(Browser browser, UUID id) throws Exception {
        var response = call(browser, "GET", "requests/" + id, null);
        assertThat(response.statusCode()).isEqualTo(200);
        return body(response);
    }

    private List<Integer> overlaps(String entry) throws Exception {
        return body(call(employee, "POST", "leave-requests/quote", entry)).get("overlaps").valueStream()
                .map(JsonNode::asInt).toList();
    }

    private BigDecimal quote(String entry) throws Exception {
        return body(call(employee, "POST", "leave-requests/quote", entry)).get("days").decimalValue();
    }

    private HttpResponse<String> call(Browser browser, String method, String path, String body) throws Exception {
        return browser.send(method, "/api/workspaces/" + workspaceA + "/" + path, body, true);
    }

    private static String submission(UUID key, String entry) {
        return "{\"key\":\"" + key + "\",\"leave\":" + entry + "}";
    }

    private static String entry(String type, LocalDate from, LocalDate to) {
        return "{\"type\":\"" + type + "\",\"startsOn\":\"" + from + "\",\"endsOn\":\"" + to + "\"}";
    }

    private static String entry(String type, LocalDate from, LocalDate to, String start, String end) {
        return "{\"type\":\"" + type + "\",\"startsOn\":\"" + from + "\",\"endsOn\":\"" + to + "\",\"startTime\":\""
                + start + "\",\"endTime\":\"" + end + "\"}";
    }
}
