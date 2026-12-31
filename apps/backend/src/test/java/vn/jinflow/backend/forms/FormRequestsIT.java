package vn.jinflow.backend.forms;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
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
import vn.jinflow.backend.organization.Structure;

/** Employee reports to lead, lead to head, head to nobody. The administrator configures types and is outside the line. */
class FormRequestsIT extends ApiTest {
    private static final LocalDate TODAY = BusinessDate.today();
    private static final String MANAGER = "{\"kind\":\"MANAGER\",\"level\":1}";

    @Autowired private Assignments assignments;
    @Autowired private Structure structure;
    @Autowired private Delegations delegations;
    @Autowired private FormRequests forms;

    private Account employee;
    private Account lead;
    private Account head;
    private UUID employeeId;
    private UUID leadId;
    private UUID headId;
    private Browser employeeBrowser;
    private Browser leadBrowser;
    private Browser headBrowser;
    private Browser hrBrowser;
    private Browser adminBrowser;

    @BeforeEach
    void people() throws Exception {
        employee = account(false);
        lead = account(false);
        head = account(false);
        var hr = account(false);
        employeeId = join(workspaceA, employee);
        leadId = join(workspaceA, lead);
        headId = join(workspaceA, head);
        join(workspaceA, hr, Role.HR);
        assign(employeeId, null, null, leadId);
        assign(leadId, null, null, headId);
        employeeBrowser = signedIn(employee);
        leadBrowser = signedIn(lead);
        headBrowser = signedIn(head);
        hrBrowser = signedIn(hr);
        adminBrowser = signedIn(adminA);
    }

    @Test
    void typesAndRequestsStayInsideTheWorkspace() throws Exception {
        String type = overtime();
        UUID id = submit(type, 1, "2");
        record Route(String method, String path, String body) {}
        String data = "{\"release\":1,\"data\":{}}";
        var configuration = List.of(new Route("GET", "form-types", null),
                new Route("POST", "form-types", create("Khác", MANAGER)),
                new Route("GET", "form-types/" + type, null),
                new Route("PUT", "form-types/" + type, save(2, "Khác", MANAGER)),
                new Route("POST", "form-types/" + type + "/publish", "{\"revision\":1}"),
                new Route("PUT", "form-types/" + type + "/archived", "{\"archived\":true}"));
        var everyone = List.of(new Route("GET", "request-types", null),
                new Route("GET", "request-types/" + type + "/form", null),
                new Route("POST", "request-types/" + type + "/route", data),
                new Route("POST", "form-requests", submission(UUID.randomUUID(), type, 1, "2")),
                new Route("POST", "form-requests/" + id + "/resubmit", "{\"version\":1,\"data\":{}}"),
                new Route("GET", "form-drafts", null),
                new Route("PUT", "form-drafts/" + UUID.randomUUID(), draft(type, "2")),
                new Route("DELETE", "form-drafts/" + UUID.randomUUID(), null));
        for (var outsider : List.of(signedIn(adminB), signedIn(platform))) {
            for (var route : Stream.concat(configuration.stream(), everyone.stream()).toList()) {
                assertThat(call(outsider, route.method(), route.path(), route.body()).statusCode())
                        .as("%s", route).isEqualTo(404);
            }
        }
        for (var route : configuration) {
            for (var member : List.of(employeeBrowser, hrBrowser)) {
                assertThat(call(member, route.method(), route.path(), route.body()).statusCode())
                        .as("%s", route).isEqualTo(403);
            }
        }
        // A type or request of workspace A does not resolve through workspace B, even for a member of both.
        join(workspaceB, employee, Role.TENANT_ADMIN);
        for (String path : List.of("form-types/" + type, "request-types/" + type + "/form", "requests/" + id)) {
            assertThat(employeeBrowser.get("/api/workspaces/" + workspaceB + "/" + path).statusCode())
                    .as(path).isEqualTo(404);
        }
        assertThat(employeeBrowser.post("/api/workspaces/" + workspaceB + "/form-requests",
                submission(UUID.randomUUID(), type, 1, "2")).statusCode()).isEqualTo(404);
        // Colleagues who are not involved do not see the content, not even the ones who configured the type.
        for (var uninvolved : List.of(headBrowser, hrBrowser, adminBrowser)) {
            assertThat(call(uninvolved, "GET", "requests/" + id, null).statusCode()).isEqualTo(404);
        }
        assertThat(call(leadBrowser, "GET", "requests/" + id, null).body()).contains("\"hours\":\"2\"");
        assertThat(auditActions(workspaceA)).contains("REQUEST_TYPE_CREATED", "REQUEST_TYPE_PUBLISHED");
        assertThat(jdbc.sql("select string_agg(detail, ';') from audit_event where tenant_id = ?").param(workspaceA)
                .query(String.class).single()).doesNotContain("Bàn giao");
    }

    @Test
    void theAnswerDecidesWhoApproves() throws Exception {
        String type = overtime();
        assertThat(applies(type, "3.99")).containsExactly("true", "false");
        assertThat(applies(type, "4")).containsExactly("true", "true");
        assertThat(applies(type, "")).containsExactly("true", "null");

        UUID small = submit(type, 1, "3.99");
        assertThat(decide(leadBrowser, small, 1, "APPROVE", null)).isEqualTo(204);
        assertThat(status(small)).isEqualTo("APPROVED");

        UUID large = submit(type, 1, "4");
        assertThat(decide(leadBrowser, large, 1, "APPROVE", null)).isEqualTo(204);
        assertThat(status(large)).isEqualTo("PENDING");
        assertThat(decide(headBrowser, large, 2, "APPROVE", null)).isEqualTo(204);
        assertThat(status(large)).isEqualTo("APPROVED");
    }

    @Test
    void aRevisedAnswerCanLengthenOrShortenTheRoute() throws Exception {
        String type = overtime();
        UUID id = submit(type, 1, "8");
        assertThat(decide(leadBrowser, id, 1, "APPROVE", null)).isEqualTo(204);
        assertThat(decide(headBrowser, id, 2, "RETURN", "Giảm số giờ")).isEqualTo(204);
        String body = "{\"version\":3,\"data\":" + data("2") + "}";
        assertThat(call(employeeBrowser, "POST", "form-requests/" + id + "/resubmit", body).statusCode())
                .isEqualTo(204);
        // Repeating is harmless, other answers under the same version are not accepted.
        assertThat(call(employeeBrowser, "POST", "form-requests/" + id + "/resubmit", body).statusCode())
                .isEqualTo(204);
        assertThat(code(call(employeeBrowser, "POST", "form-requests/" + id + "/resubmit",
                "{\"version\":3,\"data\":" + data("3") + "}"))).isEqualTo("STALE");
        var detail = body(call(employeeBrowser, "GET", "requests/" + id, null));
        assertThat(detail.get("request").get("levels").asInt()).isEqualTo(1);
        assertThat(detail.get("form").get("rounds").valueStream().map(round -> round.get("hours").asString()))
                .containsExactly("8", "2");
        assertThat(decide(leadBrowser, id, 4, "RETURN", "Thêm giờ")).isEqualTo(204);
        assertThat(call(employeeBrowser, "POST", "form-requests/" + id + "/resubmit",
                "{\"version\":5,\"data\":" + data("9") + "}").statusCode()).isEqualTo(204);
        assertThat(decide(leadBrowser, id, 6, "APPROVE", null)).isEqualTo(204);
        assertThat(decide(headBrowser, id, 7, "APPROVE", null)).isEqualTo(204);
        assertThat(status(id)).isEqualTo("APPROVED");
        // The leave endpoint does not accept a request of another type.
        assertThat(call(employeeBrowser, "POST", "leave-requests/" + id + "/resubmit", "{\"version\":8,\"leave\":{"
                + "\"type\":\"UNPAID\",\"startsOn\":\"" + TODAY + "\",\"endsOn\":\"" + TODAY + "\"}}").statusCode()).isEqualTo(404);
    }

    @Test
    void aRunningRequestKeepsTheReleaseItWasSentWith() throws Exception {
        String type = overtime();
        UUID id = submit(type, 1, "8");
        UUID key = UUID.randomUUID();
        assertThat(call(employeeBrowser, "POST", "form-requests", submission(key, type, 1, "2")).statusCode())
                .isEqualTo(201);
        // The new release drops the second approver and renames the type.
        assertThat(call(adminBrowser, "PUT", "form-types/" + type, save(1, "Tăng ca", MANAGER)).statusCode())
                .isEqualTo(200);
        assertThat(body(call(employeeBrowser, "GET", "request-types", null)).get(0).get("name").asString())
                .isEqualTo("Làm thêm giờ");
        assertThat(call(adminBrowser, "POST", "form-types/" + type + "/publish", "{\"revision\":2}").statusCode())
                .isEqualTo(204);
        assertThat(body(call(employeeBrowser, "GET", "request-types", null)).get(0).get("name").asString())
                .isEqualTo("Tăng ca");

        assertThat(body(call(employeeBrowser, "GET", "requests/" + id, null)).get("form").get("definition")
                .get("steps").size()).isEqualTo(2);
        assertThat(decide(leadBrowser, id, 1, "APPROVE", null)).isEqualTo(204);
        assertThat(status(id)).isEqualTo("PENDING");
        // Someone who still has the old form open has to look at the new one first.
        assertThat(code(call(employeeBrowser, "POST", "form-requests",
                submission(UUID.randomUUID(), type, 1, "2")))).isEqualTo("FORM_CHANGED");
        // The repeated command was accepted before the change.
        assertThat(call(employeeBrowser, "POST", "form-requests", submission(key, type, 1, "2")).statusCode())
                .isEqualTo(201);
        assertThat(code(call(employeeBrowser, "POST", "form-requests", submission(key, type, 1, "3"))))
                .isEqualTo("KEY_REUSED");
        assertThat(count("select count(*) from approval_request where tenant_id = ?", workspaceA)).isEqualTo(2);
        assertThat(count("select count(*) from form_request where tenant_id = ?", workspaceA)).isEqualTo(2);
    }

    @Test
    void theListOfTypesCountsRunningRequestsAndNamesTheLastPublisher() throws Exception {
        String type = overtime();
        submit(type, 1, "2");
        assertThat(decide(leadBrowser, submit(type, 1, "2"), 1, "RETURN", "Thiếu lý do")).isEqualTo(204);
        assertThat(decide(leadBrowser, submit(type, 1, "2"), 1, "REJECT", "Không cần")).isEqualTo(204);
        assertThat(call(adminBrowser, "POST", "form-types", create("Zalo", MANAGER)).statusCode()).isEqualTo(201);

        var managed = body(call(adminBrowser, "GET", "form-types", null));
        var published = managed.get(0);
        assertThat(published.get("running").asInt()).isEqualTo(2);
        assertThat(published.get("publishedBy").asString()).isEqualTo(adminA.displayName());
        assertThat(published.get("publishedAt").asString()).startsWith("20");
        var draft = managed.get(1);
        assertThat(draft.get("running").asInt()).isZero();
        assertThat(draft.get("publishedBy").isNull()).isTrue();
        assertThat(draft.get("publishedAt").isNull()).isTrue();
        // Another workspace sees neither the types nor the counts, and members see none of it.
        assertThat(body(signedIn(adminB).get("/api/workspaces/" + workspaceB + "/form-types"))).isEmpty();
        assertThat(call(employeeBrowser, "GET", "form-types", null).statusCode()).isEqualTo(403);
    }

    @Test
    void anArchivedTypeTakesNoNewRequestsButFinishesRunningOnes() throws Exception {
        String type = overtime();
        UUID id = submit(type, 1, "2");
        assertThat(call(adminBrowser, "PUT", "form-types/" + type + "/archived", "{\"archived\":true}").statusCode())
                .isEqualTo(204);
        assertThat(code(call(employeeBrowser, "POST", "form-requests",
                submission(UUID.randomUUID(), type, 1, "2")))).isEqualTo("FORM_ARCHIVED");
        assertThat(call(employeeBrowser, "GET", "request-types/" + type + "/form", null).statusCode())
                .isEqualTo(404);
        assertThat(code(call(adminBrowser, "POST", "form-types/" + type + "/publish", "{\"revision\":1}")))
                .isEqualTo("FORM_ARCHIVED");
        assertThatThrownBy(() -> delegations.create(lead.id(), workspaceA, headId, new RequestType(type), TODAY,
                TODAY)).hasMessage("NOT_FOUND");
        // Older requests still need the name.
        assertThat(body(call(employeeBrowser, "GET", "request-types", null)).get(0).get("available").asBoolean())
                .isFalse();
        assertThat(decide(leadBrowser, id, 1, "APPROVE", null)).isEqualTo(204);
        // The name is free again, and cannot be taken back while someone else uses it.
        assertThat(call(adminBrowser, "POST", "form-types", create("làm thêm giờ", MANAGER)).statusCode())
                .isEqualTo(201);
        assertThat(call(adminBrowser, "PUT", "form-types/" + type + "/archived", "{\"archived\":false}").statusCode())
                .isEqualTo(409);
    }

    @Test
    void editorsDoNotOverwriteEachOther() throws Exception {
        String type = create(adminBrowser, "Đi muộn", MANAGER);
        assertThat(body(call(employeeBrowser, "GET", "request-types", null))).isEmpty();
        String first = save(1, "Đi muộn", MANAGER, MANAGER);
        assertThat(call(adminBrowser, "PUT", "form-types/" + type, first).statusCode()).isEqualTo(200);
        assertThat(body(call(adminBrowser, "PUT", "form-types/" + type, first)).get("revision").asInt()).isEqualTo(2);
        assertThat(code(call(adminBrowser, "PUT", "form-types/" + type, save(1, "Khác", MANAGER))))
                .isEqualTo("STALE");
        assertThat(code(call(adminBrowser, "POST", "form-types/" + type + "/publish", "{\"revision\":1}")))
                .isEqualTo("STALE");
        String publish = "{\"revision\":2}";
        assertThat(List.of(async(() -> call(adminBrowser, "POST", "form-types/" + type + "/publish", publish)),
                async(() -> call(adminBrowser, "POST", "form-types/" + type + "/publish", publish))).stream()
                .map(answer -> answer.join().statusCode())).containsExactly(204, 204);
        assertThat(count("select count(*) from form_release where tenant_id = ?", workspaceA)).isEqualTo(1);
        assertThat(call(adminBrowser, "POST", "form-types", create("đi MUỘN", MANAGER)).statusCode()).isEqualTo(409);
        assertThat(call(adminBrowser, "POST", "form-types", create("Nghỉ phép", MANAGER)).statusCode()).isEqualTo(409);
        // Draft and release limits are enforced by the server too.
        assertThat(call(adminBrowser, "PUT", "form-types/" + type,
                save(2, "Đi muộn", "{\"kind\":\"MANAGER\",\"level\":4}")).statusCode()).isEqualTo(400);
        assertThat(call(adminBrowser, "GET", "form-types/khong-phai-ma", null).statusCode()).isEqualTo(400);
        assertThat(call(adminBrowser, "GET", "form-types/LEAVE", null).statusCode()).isEqualTo(404);
        String foreign = create(adminBrowser, "Vị trí", position(UUID.randomUUID()));
        assertThat(code(call(adminBrowser, "POST", "form-types/" + foreign + "/publish", "{\"revision\":1}")))
                .isEqualTo("FORM_POSITION_INVALID");
    }

    @Test
    void positionsAndDepartmentHeadsAreFoundNearTheRequester() throws Exception {
        var director = structure.createPosition(adminA.id(), workspaceA, "Giám đốc");
        var division = structure.createDepartment(adminA.id(), workspaceA, "Khối", null, headId);
        var team = structure.createDepartment(adminA.id(), workspaceA, "Nhóm", division, null);
        assign(employeeId, team, null, leadId);
        String type = publish(create(adminBrowser, "Tuyến", position(director), "{\"kind\":\"DEPARTMENT_HEAD\"}"));

        // Nobody holds the position yet. The head comes from the department above.
        assertThat(approvers(employeeBrowser, type)).containsExactly(null, head.displayName());
        assertThat(code(call(employeeBrowser, "POST", "form-requests",
                submission(UUID.randomUUID(), type, 1, "2")))).isEqualTo("NO_APPROVER");
        assign(leadId, null, director, headId);
        assertThat(approvers(employeeBrowser, type)).containsExactly(lead.displayName(), head.displayName());
        // Two holders elsewhere are ambiguous until one of them is closer.
        assign(headId, null, director, null);
        assertThat(approvers(employeeBrowser, type)).containsExactly(null, head.displayName());
        assign(headId, division, director, null);
        assertThat(approvers(employeeBrowser, type)).containsExactly(head.displayName(), head.displayName());
        // Holding the role yourself passes the step to your manager, never to you.
        assign(leadId, team, director, headId);
        assertThat(approvers(leadBrowser, type)).containsExactly(head.displayName(), head.displayName());
        structure.updateDepartment(adminA.id(), workspaceA, team, "Nhóm", division, leadId);
        assertThat(approvers(leadBrowser, type).get(1)).isEqualTo(head.displayName());
        // The top person has nobody above and cannot approve for themselves.
        assertThat(approvers(headBrowser, type)).containsExactly(null, null);

        // An inactive head is skipped, and a member of another workspace cannot become one.
        assertThat(approvers(employeeBrowser, type).get(1)).isEqualTo(lead.displayName());
        memberships.revoke(adminA.id(), workspaceA, leadId);
        assertThat(approvers(employeeBrowser, type).get(1)).isEqualTo(head.displayName());
        UUID stranger = join(workspaceB, lead);
        assertThatThrownBy(() -> structure.updateDepartment(adminA.id(), workspaceA, team, "Nhóm", division,
                stranger)).hasMessage("NOT_FOUND");
    }

    @Test
    void aVacantPositionLaterWaitsForAnAdministrator() throws Exception {
        var director = structure.createPosition(adminA.id(), workspaceA, "Giám đốc");
        assign(headId, null, director, null);
        String type = publish(create(adminBrowser, "Tuyến", MANAGER, position(director)));
        UUID id = submit(type, 1, "2");
        assign(headId, null, null, null);
        assertThat(decide(leadBrowser, id, 1, "APPROVE", null)).isEqualTo(204);
        assertThat(status(id)).isEqualTo("PENDING");
        assertThat(code(call(adminBrowser, "POST", "pending-requests/" + id + "/reroute", "{\"version\":2}")))
                .isEqualTo("NO_APPROVER");
        assign(headId, null, director, null);
        assertThat(call(adminBrowser, "POST", "pending-requests/" + id + "/reroute", "{\"version\":2}").statusCode())
                .isEqualTo(204);
        assertThat(decide(headBrowser, id, 3, "APPROVE", null)).isEqualTo(204);
        assertThat(status(id)).isEqualTo("APPROVED");
    }

    @Test
    void delegationsAreBoundToTheirType() throws Exception {
        String type = overtime();
        var helper = account(false);
        UUID helperId = join(workspaceA, helper);
        var helperBrowser = signedIn(helper);
        UUID id = submit(type, 1, "2");
        delegations.create(lead.id(), workspaceA, helperId, RequestType.LEAVE, TODAY, TODAY);
        assertThat(call(helperBrowser, "GET", "requests/" + id, null).statusCode()).isEqualTo(404);
        assertThat(body(call(helperBrowser, "GET", "requests/inbox", null)).get("total").asInt()).isZero();
        assertThat(call(leadBrowser, "POST", "delegations", "{\"delegateId\":\"" + helperId + "\",\"requestType\":\""
                + type + "\",\"startsOn\":\"" + TODAY + "\",\"endsOn\":\"" + TODAY + "\"}").statusCode())
                .isEqualTo(201);
        assertThat(body(call(helperBrowser, "GET", "requests/inbox", null)).get("items").get(0).get("request")
                .get("requestType").asString()).isEqualTo(type);
        assertThat(decide(helperBrowser, id, 1, "APPROVE", null)).isEqualTo(204);
    }

    @Test
    void draftsArePrivateAndDisappearOnceSent() throws Exception {
        String type = overtime();
        UUID id = UUID.randomUUID();
        assertThat(code(call(employeeBrowser, "PUT", "form-drafts/" + id, draft(type, "")))).isEqualTo("DRAFT_EMPTY");
        assertThat(call(employeeBrowser, "PUT", "form-drafts/" + id, draft(type, "chưa rõ")).statusCode())
                .isEqualTo(204);
        assertThat(body(call(employeeBrowser, "GET", "form-drafts", null)).get(0).get("data").get("hours")
                .asString()).isEqualTo("chưa rõ");
        assertThat(body(call(leadBrowser, "GET", "form-drafts", null))).isEmpty();
        assertThat(call(leadBrowser, "DELETE", "form-drafts/" + id, null).statusCode()).isEqualTo(204);
        assertThat(body(call(employeeBrowser, "GET", "form-drafts", null))).hasSize(1);
        assertThat(code(call(employeeBrowser, "POST", "form-requests", submission(id, type, 1, "chưa rõ"))))
                .isEqualTo("FORM_DATA_INVALID");
        assertThat(call(employeeBrowser, "POST", "form-requests", submission(id, type, 1, "2")).statusCode())
                .isEqualTo(201);
        assertThat(body(call(employeeBrowser, "GET", "form-drafts", null))).isEmpty();
        assertThat(code(call(employeeBrowser, "PUT", "form-drafts/" + id, draft(type, "3")))).isEqualTo("DRAFT_SENT");
        assertThat(call(employeeBrowser, "PUT", "form-drafts/" + UUID.randomUUID(), draft(type, "3")).statusCode())
                .isEqualTo(204);
        memberships.revoke(adminA.id(), workspaceA, employeeId);
        assertThat(count("select count(*) from form_draft where tenant_id = ?", workspaceA)).isZero();
    }

    @Test
    void aFailedSubmissionLeavesNothingBehind() throws Exception {
        String type = overtime();
        assertThatThrownBy(() -> transaction.executeWithoutResult(status -> {
            forms.submit(employee.id(), workspaceA, UUID.randomUUID(), new RequestType(type), 1,
                    Map.of("hours", "2"));
            throw new IllegalStateException("stop");
        })).hasMessage("stop");
        for (String table : List.of("approval_request", "form_request", "approval_event", "notification")) {
            assertThat(count("select count(*) from " + table + " where tenant_id = ?", workspaceA)).as(table)
                    .isZero();
        }
    }

    /** One approver, and the manager above from four hours. */
    private String overtime() throws Exception {
        return publish(create(adminBrowser, "Làm thêm giờ", MANAGER,
                "{\"kind\":\"MANAGER\",\"level\":2,\"condition\":{\"fieldId\":\"hours\",\"atLeast\":4}}"));
    }

    private String create(Browser browser, String name, String... steps) throws Exception {
        var response = call(browser, "POST", "form-types", create(name, steps));
        assertThat(response.statusCode()).as(response.body()).isEqualTo(201);
        return body(response).get("code").asString();
    }

    @Test
    void aTableIsStoredWithItsProductsAndItsTotalDecidesWhoApproves() throws Exception {
        String steps = MANAGER + ",{\"kind\":\"MANAGER\",\"level\":2,\"condition\":{\"fieldId\":\"items\","
                + "\"atLeast\":1000}}";
        String type = body(call(adminBrowser, "POST", "form-types", "{\"name\":\"Mua hàng\",\"definition\":{"
                + "\"fields\":[{\"id\":\"items\",\"label\":\"Mặt hàng\",\"kind\":\"TABLE\",\"required\":true,"
                + "\"totalOf\":\"sum\",\"columns\":["
                + "{\"id\":\"what\",\"label\":\"Tên\",\"kind\":\"TEXT\",\"required\":true},"
                + "{\"id\":\"count\",\"label\":\"Số lượng\",\"kind\":\"NUMBER\",\"required\":true},"
                + "{\"id\":\"price\",\"label\":\"Đơn giá\",\"kind\":\"MONEY\",\"required\":true},"
                + "{\"id\":\"sum\",\"label\":\"Thành tiền\",\"kind\":\"MONEY\",\"required\":false,"
                + "\"factors\":[\"count\",\"price\"]}]}],\"steps\":[" + steps + "]}}")).get("code").asString();
        publish(type);

        // The client claims a small amount to skip the second approver.
        String key = UUID.randomUUID().toString();
        String sent = items(key, type, "[{\"what\":\"Ghế\",\"count\":\"2.0\",\"price\":\"500\",\"sum\":\"1\"},{}]");
        var response = call(employeeBrowser, "POST", "form-requests", sent);
        assertThat(response.statusCode()).as(response.body()).isEqualTo(201);
        UUID id = UUID.fromString(body(response).get("id").asString());
        assertThat(call(employeeBrowser, "POST", "form-requests", sent).statusCode()).isEqualTo(201);
        assertThat(code(call(employeeBrowser, "POST", "form-requests", items(key, type,
                "[{\"what\":\"Ghế\",\"count\":\"3\",\"price\":\"500\"}]")))).isEqualTo("KEY_REUSED");
        var detail = body(call(leadBrowser, "GET", "requests/" + id, null));
        assertThat(detail.get("request").get("levels").asInt()).isEqualTo(2);
        assertThat(detail.at("/form/rounds/0/items").asString())
                .isEqualTo("[{\"count\":\"2\",\"price\":\"500\",\"sum\":\"1000\",\"what\":\"Ghế\"}]");
        assertThat(detail.at("/form/definition/fields/0/columns/3/factors/1").asString()).isEqualTo("price");

        response = call(employeeBrowser, "POST", "form-requests", items(UUID.randomUUID().toString(), type,
                "[{\"what\":\"Bút\",\"count\":\"1\",\"price\":\"999\"}]"));
        id = UUID.fromString(body(response).get("id").asString());
        assertThat(body(call(leadBrowser, "GET", "requests/" + id, null)).get("request").get("levels").asInt())
                .isEqualTo(1);
        assertThat(code(call(employeeBrowser, "POST", "form-requests", items(UUID.randomUUID().toString(), type,
                "[{\"what\":\"Bút\"}]")))).isEqualTo("FORM_DATA_INVALID");

        // Unfinished rows can be kept as a draft, within reason.
        String draft = "form-drafts/" + UUID.randomUUID();
        String row = "[{\"count\":\"hai\"}]";
        assertThat(call(employeeBrowser, "PUT", draft, "{\"requestType\":\"" + type + "\",\"data\":{\"items\":\""
                + escaped(row) + "\"}}").statusCode()).isEqualTo(204);
        assertThat(body(call(employeeBrowser, "GET", "form-drafts", null)).get(0).at("/data/items").asString())
                .isEqualTo(row);
        String large = "x".repeat(90_000);
        assertThat(code(call(employeeBrowser, "PUT", draft, "{\"requestType\":\"" + type + "\",\"data\":{\"a\":\""
                + large + "\",\"b\":\"" + large + "\",\"c\":\"" + large + "\"}}"))).isEqualTo("FORM_DATA_INVALID");
    }

    @Test
    void aTypeIsFiledUnderItsLineOfWorkAndItsStepsKeepTheirNames() throws Exception {
        String options = "\"options\":[{\"id\":\"bank\",\"label\":\"Chuyển khoản\"},"
                + "{\"id\":\"cash\",\"label\":\"Tiền mặt\"}]";
        String definition = "{\"category\":\"%s\",\"description\":\"Trả tiền cho đối tác\",\"fields\":["
                + "{\"id\":\"how\",\"label\":\"Cách trả\",\"kind\":\"CHOICE\",\"required\":true," + options + "},"
                + "{\"id\":\"account\",\"label\":\"Tài khoản\",\"kind\":\"TEXT\",\"required\":true,"
                + "\"showWhen\":{\"fieldId\":\"how\",\"optionIds\":[\"bank\"]}}],\"steps\":["
                + "{\"kind\":\"MANAGER\",\"level\":1,\"name\":\"Kiểm tra chứng từ\"},"
                + "{\"kind\":\"MANAGER\",\"level\":2}]}";
        String type = body(call(adminBrowser, "POST", "form-types", "{\"name\":\"Thanh toán\",\"definition\":"
                + definition.formatted("Tài chính") + "}")).get("code").asString();
        publish(type);
        var listed = body(call(employeeBrowser, "GET", "request-types", null)).get(0);
        assertThat(listed.get("category").asString()).isEqualTo("Tài chính");
        assertThat(listed.get("description").asString()).isEqualTo("Trả tiền cho đối tác");

        // Members see the new place once it is published.
        assertThat(call(adminBrowser, "PUT", "form-types/" + type, "{\"revision\":1,\"name\":\"Thanh toán\","
                + "\"definition\":" + definition.formatted("Kế toán") + "}").statusCode()).isEqualTo(200);
        var managed = body(call(adminBrowser, "GET", "form-types", null)).get(0);
        assertThat(managed.get("category").asString()).isEqualTo("Kế toán");
        assertThat(managed.get("changed").asBoolean()).isTrue();
        assertThat(body(call(employeeBrowser, "GET", "request-types", null)).get(0).get("category").asString())
                .isEqualTo("Tài chính");

        var response = call(employeeBrowser, "POST", "form-requests", "{\"key\":\"" + UUID.randomUUID()
                + "\",\"requestType\":\"" + type + "\",\"release\":1,\"data\":{\"how\":\"cash\","
                + "\"account\":\"0123456789\"}}");
        assertThat(response.statusCode()).as(response.body()).isEqualTo(201);
        var detail = body(call(leadBrowser, "GET", "requests/" + body(response).get("id").asString(), null));
        assertThat(detail.at("/request/stepNames/0").asString()).isEqualTo("Kiểm tra chứng từ");
        assertThat(detail.at("/request/stepNames/1").isNull()).isTrue();
        // An account number that is not needed is not stored either.
        assertThat(detail.at("/form/rounds/0").has("account")).isFalse();
    }

    private static String items(String key, String type, String rows) {
        return "{\"key\":\"" + key + "\",\"requestType\":\"" + type + "\",\"release\":1,\"data\":{\"items\":\""
                + escaped(rows) + "\"}}";
    }

    private static String escaped(String json) {
        return json.replace("\"", "\\\"");
    }

    private String publish(String type) throws Exception {
        var response = call(adminBrowser, "POST", "form-types/" + type + "/publish", "{\"revision\":1}");
        assertThat(response.statusCode()).as(response.body()).isEqualTo(204);
        return type;
    }

    private static String create(String name, String... steps) {
        return "{\"name\":\"" + name + "\",\"definition\":" + definition(steps) + "}";
    }

    private static String save(int revision, String name, String... steps) {
        return "{\"revision\":" + revision + ",\"name\":\"" + name + "\",\"definition\":" + definition(steps) + "}";
    }

    private static String definition(String... steps) {
        return "{\"fields\":[{\"id\":\"hours\",\"label\":\"Số giờ\",\"kind\":\"NUMBER\",\"required\":true,"
                + "\"unit\":\"giờ\"},{\"id\":\"note\",\"label\":\"Nội dung\",\"kind\":\"LONG_TEXT\",\"required\":false}],"
                + "\"steps\":[" + String.join(",", steps) + "]}";
    }

    private static String position(UUID id) {
        return "{\"kind\":\"POSITION\",\"positionId\":\"" + id + "\"}";
    }

    private static String data(String hours) {
        return "{\"hours\":\"" + hours + "\"" + (hours.isEmpty() ? "}" : ",\"note\":\"Bàn giao\"}");
    }

    private static String draft(String type, String hours) {
        return "{\"requestType\":\"" + type + "\",\"data\":" + data(hours) + "}";
    }

    private static String submission(UUID key, String type, int release, String hours) {
        return "{\"key\":\"" + key + "\",\"requestType\":\"" + type + "\",\"release\":" + release + ",\"data\":"
                + data(hours) + "}";
    }

    private UUID submit(String type, int release, String hours) throws Exception {
        var response = call(employeeBrowser, "POST", "form-requests",
                submission(UUID.randomUUID(), type, release, hours));
        assertThat(response.statusCode()).as(response.body()).isEqualTo(201);
        return UUID.fromString(body(response).get("id").asString());
    }

    private int decide(Browser browser, UUID id, int version, String decision, String reason) throws Exception {
        return call(browser, "POST", "requests/" + id + "/decision", "{\"version\":" + version + ",\"decision\":\""
                + decision + "\"" + (reason == null ? "}" : ",\"reason\":\"" + reason + "\"}")).statusCode();
    }

    private String status(UUID id) {
        return jdbc.sql("select status from approval_request where id = ?").param(id).query(String.class).single();
    }

    private JsonNode route(Browser browser, String type, String hours) throws Exception {
        return body(call(browser, "POST", "request-types/" + type + "/route",
                "{\"release\":1,\"data\":" + data(hours) + "}"));
    }

    private List<String> applies(String type, String hours) throws Exception {
        return route(employeeBrowser, type, hours).valueStream().map(step -> step.get("applies").toString()).toList();
    }

    private List<String> approvers(Browser browser, String type) throws Exception {
        return route(browser, type, "2").valueStream()
                .map(step -> step.get("approvers").get(0).get("approver"))
                .map(name -> name.isNull() ? null : name.asString()).toList();
    }

    /** Replaces whatever applies today. */
    private void assign(UUID member, UUID department, UUID position, UUID manager) {
        assignments.assign(adminA.id(), workspaceA, member, TODAY, department, position, manager);
    }

    private HttpResponse<String> call(Browser browser, String method, String path, String body) throws Exception {
        return browser.send(method, "/api/workspaces/" + workspaceA + "/" + path, body, true);
    }
}
