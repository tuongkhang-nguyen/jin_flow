package vn.jinflow.backend.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.net.http.HttpResponse;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.stream.Stream;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class IdentityIT extends ApiTest {
    @Autowired private PlatformBootstrap bootstrap;
    @Autowired private SessionController sessionController;
    @Autowired private SignInLimit limit;

    @Test
    void loginOpensAFreshHttpOnlySessionAndHidesTheFailureReason() throws Exception {
        var browser = new Browser();
        assertThat(browser.get("/api/session").body()).isEqualTo("{\"account\":null,\"workspaces\":[]}");
        assertThat(browser.cookie("JINFLOW_SESSION")).isNull();

        var wrong = browser.login(adminA.email(), "wrong-password-value");
        var unknown = browser.login("nobody-" + UUID.randomUUID() + "@example.test", PASSWORD);
        for (var failure : List.of(wrong, unknown)) {
            assertThat(failure.statusCode()).isEqualTo(401);
            assertThat(code(failure)).isEqualTo("INVALID_CREDENTIALS");
        }

        var success = browser.login("  " + adminA.email().toUpperCase() + " ", PASSWORD);
        assertThat(success.statusCode()).isEqualTo(200);
        assertThat(success.headers().allValues("Set-Cookie"))
                .anySatisfy(cookie -> assertThat(cookie).contains("JINFLOW_SESSION=", "HttpOnly", "SameSite=Strict"));
        assertThat(success.body()).contains(workspaceA.toString()).doesNotContain(workspaceB.toString(), "bcrypt");

        var firstSession = browser.cookie("JINFLOW_SESSION");
        browser.login(adminA.email(), PASSWORD);
        assertThat(browser.cookie("JINFLOW_SESSION")).isNotEqualTo(firstSession);

        assertThat(browser.post("/api/session/logout", "{}").statusCode()).isEqualTo(204);
        assertThat(browser.get(members(workspaceA)).statusCode()).isEqualTo(401);
    }

    @Test
    void writesRequireTheCsrfTokenAndAnonymousCallersAreRejected() throws Exception {
        var browser = signedIn(adminA);
        var body = "{\"email\":\"x@example.test\",\"roles\":[]}";
        var forged = browser.send("POST", invitations(workspaceA), body, false);
        assertThat(forged.statusCode()).isEqualTo(403);
        assertThat(count("select count(*) from invitation where tenant_id = ?", workspaceA)).isZero();
        assertThat(new Browser().send("POST", "/api/session/login", "{}", false).statusCode()).isEqualTo(403);

        for (String path : List.of(members(workspaceA), "/api/platform/workspaces", "/api/account/password")) {
            var response = new Browser().get(path);
            assertThat(response.statusCode()).isEqualTo(401);
            assertThat(code(response)).isEqualTo("UNAUTHORIZED");
        }
    }

    @Test
    void repeatedFailuresLockTheAccountTemporarily() throws Exception {
        var browser = new Browser();
        for (int attempt = 0; attempt < Accounts.MAX_FAILURES; attempt++) {
            assertThat(browser.login(adminA.email(), "wrong-password-value").statusCode()).isEqualTo(401);
        }
        assertThat(code(browser.login(adminA.email(), PASSWORD))).isEqualTo("INVALID_CREDENTIALS");
        jdbc.sql("update user_account set locked_until = now() - interval '1 second' where id = ?")
                .param(adminA.id()).update();
        assertThat(browser.login(adminA.email(), PASSWORD).statusCode()).isEqualTo(200);
    }

    @Test
    void oneAddressCannotKeepGuessingAcrossAccounts() {
        for (int attempt = 0; attempt < 999; attempt++) {
            limit.failed("192.0.2.1");
        }
        assertThatThrownBy(() -> login("192.0.2.1", "nobody@example.test")).hasMessage("INVALID_CREDENTIALS");
        assertThatThrownBy(() -> login("192.0.2.1", adminA.email())).hasMessage("TOO_MANY_ATTEMPTS");
        assertThat(login("192.0.2.2", adminA.email()).account().email()).isEqualTo(adminA.email());
    }

    private SessionController.SessionView login(String address, String email) {
        var request = new MockHttpServletRequest();
        request.setRemoteAddr(address);
        return sessionController.login(new SessionController.Login(email, PASSWORD), request,
                new MockHttpServletResponse());
    }

    @Test
    void everyTenantRouteHidesOtherWorkspaces() throws Exception {
        var victim = account(false);
        UUID victimMembership = join(workspaceB, victim, Role.HR);
        var pending = signedIn(adminB).post(invitations(workspaceB), "{\"email\":\"p@example.test\",\"roles\":[]}");
        assertThat(pending.statusCode()).isEqualTo(201);
        String invitationB = body(pending).get("id").asString();

        // Administrator of A, a platform administrator without membership, and a revoked member of B.
        var revoked = account(false);
        UUID revokedMembership = join(workspaceB, revoked, Role.TENANT_ADMIN);
        var revokedBrowser = signedIn(revoked);
        assertThat(revokedBrowser.get(members(workspaceB)).statusCode()).isEqualTo(200);
        assertThat(signedIn(adminB).send("DELETE", members(workspaceB) + "/" + revokedMembership, null, true)
                .statusCode()).isEqualTo(204);

        for (var outsider : List.of(signedIn(adminA), signedIn(platform), revokedBrowser)) {
            for (var response : List.of(
                    outsider.get(members(workspaceB)),
                    outsider.get(invitations(workspaceB)),
                    outsider.get("/api/workspaces/" + workspaceB + "/audit"),
                    outsider.post(invitations(workspaceB), "{\"email\":\"q@example.test\",\"roles\":[]}"),
                    outsider.send("PUT", members(workspaceB) + "/" + victimMembership + "/roles",
                            "{\"roles\":[]}", true),
                    outsider.send("DELETE", members(workspaceB) + "/" + victimMembership, null, true),
                    outsider.send("DELETE", invitations(workspaceB) + "/" + invitationB, null, true))) {
                assertThat(response.statusCode()).isEqualTo(404);
                assertThat(code(response)).isEqualTo("NOT_FOUND");
            }
        }

        // IDs from B used through the caller's own workspace.
        var browserA = signedIn(adminA);
        assertThat(browserA.send("PUT", members(workspaceA) + "/" + victimMembership + "/roles", "{\"roles\":[]}",
                true).statusCode()).isEqualTo(404);
        assertThat(browserA.send("DELETE", members(workspaceA) + "/" + victimMembership, null, true)
                .statusCode()).isEqualTo(404);
        assertThat(browserA.send("DELETE", invitations(workspaceA) + "/" + invitationB, null, true)
                .statusCode()).isEqualTo(404);

        assertThat(roles(victim, workspaceB)).containsExactly(Role.HR);
        assertThat(count("select count(*) from invitation where tenant_id = ? and status = 'PENDING'", workspaceB))
                .isEqualTo(1);
        assertThat(browserA.get(members(workspaceA)).body()).doesNotContain(victim.email());
        assertThat(browserA.get("/api/workspaces/" + workspaceA + "/audit").body())
                .doesNotContain("p@example.test", adminB.displayName());
    }

    @Test
    void rolesLimitWhatMembersOfTheSameWorkspaceCanDo() throws Exception {
        var hr = account(false);
        var employee = account(false);
        join(workspaceA, hr, Role.HR);
        UUID target = join(workspaceA, employee);
        var hrBrowser = signedIn(hr);
        var employeeBrowser = signedIn(employee);

        for (var browser : List.of(hrBrowser, employeeBrowser)) {
            assertThat(browser.get(members(workspaceA)).statusCode()).isEqualTo(403);
            assertThat(browser.get(invitations(workspaceA)).statusCode()).isEqualTo(403);
            assertThat(browser.get("/api/workspaces/" + workspaceA + "/audit").statusCode()).isEqualTo(403);
            assertThat(browser.post(invitations(workspaceA), "{\"email\":\"q@example.test\",\"roles\":[]}")
                    .statusCode()).isEqualTo(403);
            assertThat(browser.send("PUT", members(workspaceA) + "/" + target + "/roles",
                    "{\"roles\":[\"TENANT_ADMIN\"]}", true).statusCode()).isEqualTo(403);
            assertThat(browser.get("/api/platform/workspaces").statusCode()).isEqualTo(403);
        }
        assertThat(roles(employee, workspaceA)).isEmpty();
    }

    @Test
    void grantsAndWorkspaceStatusApplyToOpenSessionsAtOnce() throws Exception {
        var second = account(false);
        UUID membership = join(workspaceA, second);
        var browser = signedIn(second);
        var admin = signedIn(adminA);
        assertThat(admin.send("PUT", members(workspaceA) + "/" + membership + "/roles", "{\"roles\":[\"TENANT_ADMIN\"]}", true)
                .statusCode()).isEqualTo(204);
        assertThat(browser.get(members(workspaceA)).statusCode()).isEqualTo(200);

        var operator = signedIn(platform);
        var status = "/api/platform/workspaces/" + workspaceA + "/status";
        assertThat(operator.send("PUT", status, "{\"status\":\"SUSPENDED\"}", true).statusCode()).isEqualTo(204);
        assertThat(browser.get(members(workspaceA)).statusCode()).isEqualTo(404);
        assertThat(browser.get("/api/session").body()).doesNotContain(workspaceA.toString());
        assertThat(operator.send("PUT", status, "{\"status\":\"ACTIVE\"}", true).statusCode()).isEqualTo(204);
        assertThat(browser.get(members(workspaceA)).statusCode()).isEqualTo(200);
    }

    @Test
    void platformAdminCreatesAWorkspaceAndOnlyInvitesItsFirstAdmin() throws Exception {
        var operator = signedIn(platform);
        String email = email();
        var created = operator.post("/api/platform/workspaces",
                "{\"name\":\"Công ty mẫu\",\"adminEmail\":\"" + email + "\"}");
        assertThat(created.statusCode()).isEqualTo(201);
        var workspace = UUID.fromString(body(created).at("/workspace/id").asString());
        String firstToken = body(created).at("/invitation/token").asString();
        assertThat(count("select count(*) from invitation where token_hash = '" + firstToken + "' and tenant_id = ?",
                workspace)).isZero();

        // Reissuing before acceptance replaces the first link.
        var inviteAdmin = "/api/platform/workspaces/" + workspace + "/admin-invitations";
        var reissued = operator.post(inviteAdmin, "{\"email\":\"" + email + "\"}");
        String token = body(reissued).get("token").asString();
        assertThat(code(new Browser().post("/api/invitations/preview", "{\"token\":\"" + firstToken + "\"}")))
                .isEqualTo("LINK_INVALID");

        var invitee = new Browser();
        assertThat(body(invitee.post("/api/invitations/preview", "{\"token\":\"" + token + "\"}"))
                .get("accountExists").asBoolean()).isFalse();
        assertThat(code(invitee.post("/api/invitations/accept", acceptance(token, "Người A", "short"))))
                .isEqualTo("PASSWORD_REJECTED");
        assertThat(code(invitee.post("/api/invitations/accept", acceptance(token, " ", PASSWORD))))
                .isEqualTo("DISPLAY_NAME_REQUIRED");
        assertThat(invitee.post("/api/invitations/accept", acceptance(token, "Người A", PASSWORD)).statusCode())
                .isEqualTo(200);
        assertThat(invitee.get(members(workspace)).body()).contains("TENANT_ADMIN", email);

        assertThat(code(operator.post(inviteAdmin, "{\"email\":\"" + platform.email() + "\"}")))
                .isEqualTo("ADMIN_EXISTS");
        assertThat(auditActions(workspace)).containsExactly("WORKSPACE_CREATED", "INVITATION_CREATED",
                "INVITATION_CREATED", "INVITATION_ACCEPTED");
    }

    @Test
    void anExistingAccountJoinsAnotherWorkspaceOnlyWithItsOwnPassword() throws Exception {
        var issued = signedIn(adminB).post(invitations(workspaceB),
                "{\"email\":\"" + adminA.email() + "\",\"roles\":[\"HR\"]}");
        String token = body(issued).get("token").asString();
        var holder = new Browser();
        assertThat(code(holder.post("/api/invitations/accept", acceptance(token, "X", NEW_PASSWORD))))
                .isEqualTo("INVALID_CREDENTIALS");
        assertThat(holder.post("/api/invitations/accept", acceptance(token, null, PASSWORD)).statusCode())
                .isEqualTo(200);

        assertThat(roles(adminA, workspaceA)).containsExactly(Role.TENANT_ADMIN);
        assertThat(roles(adminA, workspaceB)).containsExactly(Role.HR);
        assertThat(holder.get(invitations(workspaceA)).statusCode()).isEqualTo(200);
        assertThat(holder.get(invitations(workspaceB)).statusCode()).isEqualTo(403);
    }

    @Test
    void invitationLinksExpireAndWorkOnce() throws Exception {
        var admin = signedIn(adminA);
        String expired = invite(admin, email());
        jdbc.sql("update invitation set expires_at = now() - interval '1 second' where token_hash = ?")
                .param(OneTimeToken.hash(expired)).update();
        assertThat(code(new Browser().post("/api/invitations/accept", acceptance(expired, "X", PASSWORD))))
                .isEqualTo("LINK_INVALID");

        String email = email();
        String token = invite(admin, email);
        var attempts = Stream.generate(() -> async(() -> new Browser()
                .post("/api/invitations/accept", acceptance(token, "Người B", PASSWORD)))).limit(2).toList();
        var codes = attempts.stream().map(CompletableFuture::join).map(HttpResponse::statusCode).toList();
        assertThat(codes).containsOnlyOnce(200).doesNotContain(500);
        assertThat(count("select count(*) from membership m join user_account a on a.id = m.account_id "
                + "where a.email = '" + email + "' and m.tenant_id = ?", workspaceA)).isEqualTo(1);
        assertThat(code(admin.post(invitations(workspaceA), "{\"email\":\"" + email + "\",\"roles\":[]}")))
                .isEqualTo("ALREADY_MEMBER");
    }

    @Test
    void aWorkspaceAlwaysKeepsAnAdministrator() throws Exception {
        UUID own = memberships.resolve(adminA.id(), workspaceA).membershipId();
        var first = signedIn(adminA);
        assertThat(code(first.send("DELETE", members(workspaceA) + "/" + own, null, true))).isEqualTo("LAST_ADMIN");
        assertThat(code(first.send("PUT", members(workspaceA) + "/" + own + "/roles", "{\"roles\":[\"HR\"]}", true)))
                .isEqualTo("LAST_ADMIN");
        assertThat(roles(adminA, workspaceA)).containsExactly(Role.TENANT_ADMIN);

        var other = account(false);
        UUID otherMembership = join(workspaceA, other, Role.TENANT_ADMIN);
        join(workspaceA, account(false), Role.TENANT_ADMIN);
        var second = signedIn(other);
        // Mutual removal: whoever commits first wins, the other has already lost the grant.
        var results = List.of(
                async(() -> first.send("DELETE", members(workspaceA) + "/" + otherMembership, null, true)),
                async(() -> second.send("DELETE", members(workspaceA) + "/" + own, null, true)))
                .stream().map(CompletableFuture::join).map(HttpResponse::statusCode).toList();
        assertThat(results).containsExactlyInAnyOrder(204, 404);
        assertThat(auditActions(workspaceA)).containsOnlyOnce("MEMBER_REVOKED");
    }

    @Test
    void passwordChangeAndResetEndOtherSessions() throws Exception {
        var current = signedIn(adminA);
        var other = signedIn(adminA);
        assertThat(code(current.post("/api/account/password", change("wrong-password-value", NEW_PASSWORD))))
                .isEqualTo("INVALID_CREDENTIALS");
        assertThat(current.post("/api/account/password", change(PASSWORD, NEW_PASSWORD)).statusCode()).isEqualTo(200);
        assertThat(current.get(members(workspaceA)).statusCode()).isEqualTo(200);
        assertThat(other.get(members(workspaceA)).statusCode()).isEqualTo(401);

        var issued = signedIn(platform).post("/api/platform/password-resets",
                "{\"email\":\"" + adminA.email() + "\",\"reason\":\"Quên mật khẩu\"}");
        String token = body(issued).get("token").asString();
        assertThat(current.get(members(workspaceA)).statusCode()).isEqualTo(200);
        var reset = "{\"token\":\"" + token + "\",\"password\":\"synthetic-password-3\"}";
        assertThat(new Browser().post("/api/password-resets/complete", reset).statusCode()).isEqualTo(204);
        assertThat(code(new Browser().post("/api/password-resets/complete", reset))).isEqualTo("LINK_INVALID");
        assertThat(current.get(members(workspaceA)).statusCode()).isEqualTo(401);
        assertThat(new Browser().login(adminA.email(), NEW_PASSWORD).statusCode()).isEqualTo(401);
        assertThat(new Browser().login(adminA.email(), "synthetic-password-3").statusCode()).isEqualTo(200);
        assertThat(auditActions(workspaceA)).contains("PASSWORD_RESET_ISSUED");
        assertThat(auditActions(workspaceB)).doesNotContain("PASSWORD_RESET_ISSUED");
    }

    @Test
    void auditAndChangeRollBackTogether() {
        var member = account(false);
        UUID membership = join(workspaceA, member, Role.HR);
        assertThatThrownBy(() -> transaction.executeWithoutResult(status -> {
            memberships.revoke(adminA.id(), workspaceA, membership);
            assertThat(auditActions(workspaceA)).contains("MEMBER_REVOKED");
            throw new IllegalStateException("Synthetic rollback");
        })).hasMessage("Synthetic rollback");
        assertThat(roles(member, workspaceA)).containsExactly(Role.HR);
        assertThat(auditActions(workspaceA)).doesNotContain("MEMBER_REVOKED");
    }

    @Test
    void bootstrapCreatesOnlyTheFirstPlatformAdministrator() {
        transaction.executeWithoutResult(status -> {
            assertThat(bootstrap.create(email(), PASSWORD)).isFalse();
            jdbc.sql("update user_account set platform_admin = false").update();
            String email = email();
            assertThat(bootstrap.create(email, PASSWORD)).isTrue();
            assertThat(accounts.findByEmail(email).orElseThrow().platformAdmin()).isTrue();
            assertThat(bootstrap.create(email(), PASSWORD)).isFalse();
            status.setRollbackOnly();
        });
    }

    @Test
    void invalidInputIsRejectedWithoutDetails() throws Exception {
        var admin = signedIn(adminA);
        for (String body : List.of("{\"email\":\"not-an-email\",\"roles\":[]}", "{\"email\":\"a@example.test\"}",
                "{\"email\":\"a@example.test\",\"roles\":[\"PLATFORM_ADMIN\"]}", "{")) {
            var response = admin.post(invitations(workspaceA), body);
            assertThat(response.statusCode()).isEqualTo(400);
            assertThat(response.body()).contains("\"code\":\"BAD_REQUEST\"").doesNotContain("not-an-email", "Role");
        }
        assertThat(admin.get(members(workspaceA) + "?page=0").statusCode()).isEqualTo(400);
        assertThat(admin.get("/api/workspaces/not-a-uuid/members").statusCode()).isEqualTo(400);
    }

    private String invite(Browser admin, String email) throws Exception {
        return body(admin.post(invitations(workspaceA), "{\"email\":\"" + email + "\",\"roles\":[]}"))
                .get("token").asString();
    }

    private static String members(UUID workspace) {
        return "/api/workspaces/" + workspace + "/members";
    }

    private static String invitations(UUID workspace) {
        return "/api/workspaces/" + workspace + "/invitations";
    }

    private static String acceptance(String token, String name, String password) {
        return "{\"token\":\"" + token + "\",\"displayName\":" + (name == null ? "null" : "\"" + name + "\"")
                + ",\"password\":\"" + password + "\"}";
    }

    private static String change(String current, String next) {
        return "{\"currentPassword\":\"" + current + "\",\"newPassword\":\"" + next + "\"}";
    }
}
