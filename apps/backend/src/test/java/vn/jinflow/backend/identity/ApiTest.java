package vn.jinflow.backend.identity;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.CookieManager;
import java.net.HttpCookie;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import vn.jinflow.backend.TestDatabase;
import vn.jinflow.backend.workspace.Workspaces;

/** Synthetic accounts and workspaces with random names, so the persistent test cluster can be reused. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
public abstract class ApiTest {
    protected static final String PASSWORD = "synthetic-password-1";
    protected static final String NEW_PASSWORD = "synthetic-password-2";
    protected static String passwordHash;

    @LocalServerPort protected int port;
    @Autowired protected JdbcClient jdbc;
    @Autowired protected JsonMapper json;
    @Autowired protected TransactionTemplate transaction;
    @Autowired protected Accounts accounts;
    @Autowired protected Passwords passwords;
    @Autowired protected Memberships memberships;
    @Autowired protected Workspaces workspaces;
    @Autowired protected WorkspaceRoles workspaceRoles;

    protected Account platform;
    protected Account adminA;
    protected Account adminB;
    protected UUID workspaceA;
    protected UUID workspaceB;

    @DynamicPropertySource
    protected static void testDatabase(DynamicPropertyRegistry registry) {
        TestDatabase.register(registry);
    }

    @BeforeEach
    protected void twoWorkspaces() {
        if (passwordHash == null) {
            passwordHash = passwords.hash(PASSWORD);
        }
        platform = account(true);
        adminA = account(false);
        adminB = account(false);
        workspaceA = workspace("A");
        workspaceB = workspace("B");
        join(workspaceA, adminA, Role.TENANT_ADMIN);
        join(workspaceB, adminB, Role.TENANT_ADMIN);
    }

    protected Account account(boolean platformAdmin) {
        String email = email();
        return accounts.create(email, "Người " + email.substring(0, 8), passwordHash, platformAdmin);
    }

    protected static String email() {
        return UUID.randomUUID() + "@example.test";
    }

    protected UUID workspace(String name) {
        var id = UUID.randomUUID();
        jdbc.sql("insert into workspace (id, name, created_by) values (?, ?, ?)")
                .params(id, "Workspace " + name, platform.id()).update();
        transaction.executeWithoutResult(status -> workspaceRoles.install(id));
        return id;
    }

    protected void everyDayIsAWorkday(UUID workspace) {
        jdbc.sql("""
                insert into leave_rules (tenant_id, valid_from, content) values (?, date '2000-01-01', cast(? as jsonb))
                """).param(workspace).param("""
                {"workdays":["MONDAY","TUESDAY","WEDNESDAY","THURSDAY","FRIDAY","SATURDAY","SUNDAY"],
                "workStart":"08:00","workEnd":"17:00","breakStart":"12:00","breakEnd":"13:00",
                "annualDays":12,"seniorityYears":5,"levels":1,"longFrom":null,"longLevels":null}
                """).update();
    }

    protected UUID join(UUID workspace, Account account, Role... roles) {
        return memberships.activate(workspace, account.id(), Set.of(roles));
    }

    protected List<Role> roles(Account account, UUID workspace) {
        return memberships.listMine(account.id()).stream().filter(item -> item.id().equals(workspace))
                .flatMap(item -> item.roles().stream()).map(Role::valueOf).toList();
    }

    protected Browser signedIn(Account account) throws Exception {
        var browser = new Browser();
        assertThat(browser.login(account.email(), PASSWORD).statusCode()).isEqualTo(200);
        return browser;
    }

    protected long count(String sql, UUID tenant) {
        return jdbc.sql(sql).param(tenant).query(Long.class).single();
    }

    protected List<String> auditActions(UUID tenant) {
        return jdbc.sql("select action from audit_event where tenant_id = ? order by id").param(tenant)
                .query(String.class).list();
    }

    protected JsonNode body(HttpResponse<String> response) {
        return json.readTree(response.body());
    }

    protected String code(HttpResponse<String> response) {
        return body(response).path("code").asString();
    }

    public interface Call {
        HttpResponse<String> run() throws Exception;
    }

    protected static CompletableFuture<HttpResponse<String>> async(Call call) {
        return CompletableFuture.supplyAsync(() -> {
            try {
                return call.run();
            } catch (Exception failure) {
                throw new IllegalStateException(failure);
            }
        }, task -> Thread.ofVirtual().start(task));
    }

    /** Separate cookie jar per user, like a separate browser. */
    public final class Browser {
        private final CookieManager cookies = new CookieManager();
        private final HttpClient client = HttpClient.newBuilder().cookieHandler(cookies)
                .connectTimeout(Duration.ofSeconds(5)).build();

        public HttpResponse<String> login(String email, String password) throws Exception {
            return post("/api/session/login", "{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}");
        }

        public HttpResponse<String> get(String path) throws Exception {
            return send("GET", path, null, false);
        }

        public HttpResponse<String> post(String path, String body) throws Exception {
            return send("POST", path, body, true);
        }

        public HttpResponse<String> send(String method, String path, String body, boolean csrf) throws Exception {
            var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                    .timeout(Duration.ofSeconds(20))
                    .method(method, body == null ? HttpRequest.BodyPublishers.noBody()
                            : HttpRequest.BodyPublishers.ofString(body))
                    .header("Content-Type", "application/json");
            if (csrf) {
                if (cookie("XSRF-TOKEN") == null) {
                    get("/api/session");
                }
                request.header("X-XSRF-TOKEN", cookie("XSRF-TOKEN"));
            }
            return client.send(request.build(), HttpResponse.BodyHandlers.ofString());
        }

        public String cookie(String name) {
            return cookies.getCookieStore().getCookies().stream().filter(cookie -> cookie.getName().equals(name))
                    .map(HttpCookie::getValue).findFirst().orElse(null);
        }
    }
}
