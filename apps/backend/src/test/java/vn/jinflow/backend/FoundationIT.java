package vn.jinflow.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.UUID;
import javax.sql.DataSource;

import org.flowable.engine.RepositoryService;
import org.flowable.engine.RuntimeService;
import org.flowable.engine.TaskService;
import org.flowable.spring.SpringProcessEngineConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@SpringBootTest(classes = {JinFlowApplication.class, FoundationIT.TestRoutes.class},
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class FoundationIT {
    @LocalServerPort private int port;
    @Autowired private ApplicationContext context;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private DataSource dataSource;
    @Autowired private PlatformTransactionManager transactionManager;
    @Autowired private RepositoryService repository;
    @Autowired private RuntimeService runtime;
    @Autowired private TaskService tasks;
    @Autowired private SpringProcessEngineConfiguration engineConfiguration;

    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    @DynamicPropertySource
    static void testDatabase(DynamicPropertyRegistry registry) {
        TestDatabase.register(registry);
    }

    @Test
    void flywayAppliedTheApplicationAndTestMigrations() {
        assertThat(jdbc.queryForObject("select current_database()", String.class)).isEqualTo("jinflow_test");
        assertThat(jdbc.queryForList("""
                select version from flyway_schema_history where success and version is not null order by installed_rank
                """, String.class)).containsExactlyInAnyOrder("1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "9000");
        assertThat(jdbc.queryForObject("""
                select current_user from pg_roles where rolname=current_user and not rolsuper
                """, String.class)).isEqualTo("jinflow_test");
    }

    @Test
    void flowableRunsATestProcessToCompletion() {
        var deployment = deploy();
        try {
            var instance = runtime.startProcessInstanceByKey("foundationSmoke");
            var task = tasks.createTaskQuery().processInstanceId(instance.getId()).singleResult();
            assertThat(task.getTaskDefinitionKey()).isEqualTo("verifyLifecycle");
            tasks.complete(task.getId());
            assertThat(runtime.createProcessInstanceQuery().processInstanceId(instance.getId()).count()).isZero();
            assertThat(tasks.createTaskQuery().processInstanceId(instance.getId()).count()).isZero();
        } finally {
            repository.deleteDeployment(deployment, true);
        }
    }

    @Test
    void applicationAndEngineChangesRollBackAndCanBeRetried() throws Exception {
        assertThat(engineConfiguration.getTransactionManager()).isSameAs(transactionManager);
        assertThat(jdbc.getDataSource()).isSameAs(dataSource);
        var receipt = UUID.randomUUID();
        var deployment = deploy();
        try (AutoCloseable deleteDeployment = () -> repository.deleteDeployment(deployment, true);
             AutoCloseable deleteReceipt = () -> jdbc.update("delete from foundation_test_receipt where id = ?", receipt)) {
            String processId = runtime.startProcessInstanceByKey("foundationSmoke").getId();
            String taskId = tasks.createTaskQuery().processInstanceId(processId).singleResult().getId();
            var transaction = new TransactionTemplate(transactionManager);

            assertThatThrownBy(() -> transaction.executeWithoutResult(status -> {
                tasks.complete(taskId);
                jdbc.update("insert into foundation_test_receipt(id) values (?)", receipt);
                assertThat(tasks.createTaskQuery().taskId(taskId).count()).isZero();
                assertThat(receiptCount(receipt)).isEqualTo(1);
                throw new IllegalStateException("Synthetic rollback");
            })).isInstanceOf(IllegalStateException.class).hasMessage("Synthetic rollback");

            assertThat(tasks.createTaskQuery().taskId(taskId).count()).isEqualTo(1);
            assertThat(runtime.createProcessInstanceQuery().processInstanceId(processId).count()).isEqualTo(1);
            assertThat(receiptCount(receipt)).isZero();

            transaction.executeWithoutResult(status -> {
                tasks.complete(taskId);
                jdbc.update("insert into foundation_test_receipt(id) values (?)", receipt);
            });
            assertThat(runtime.createProcessInstanceQuery().processInstanceId(processId).count()).isZero();
            assertThat(receiptCount(receipt)).isEqualTo(1);
        }
        assertThat(receiptCount(receipt)).isZero();
    }

    @Test
    void publicEndpointsExposeOnlyStatusWithoutTenantOrCredentials() throws Exception {
        for (String path : new String[]{"/api/status", "/actuator/health/liveness", "/actuator/health/readiness"}) {
            var response = get(path);
            assertThat(response.statusCode()).isEqualTo(200);
            assertThat(response.body()).isEqualTo("{\"status\":\"UP\"}");
            assertThat(response.headers().firstValue("X-Correlation-ID")).isPresent();
            assertThat(response.headers().firstValue("Set-Cookie")).isEmpty();
        }
    }

    @Test
    void securityDeniesOtherRoutesIncludingAnExistingController() throws Exception {
        assertThat(context.getBeansOfType(UserDetailsService.class)).isEmpty();
        assertThat(context.getBeansOfType(ProtectedFixture.class)).hasSize(1);
        for (String path : new String[]{"/test-only/protected", "/actuator/health", "/actuator/env", "/v3/api-docs",
                "/swagger-ui/index.html", "/process-api/runtime/tasks", "/api/status/extra"}) {
            var response = get(path);
            assertThat(response.statusCode()).isEqualTo(403);
            assertThat(response.headers().firstValue("Content-Type")).hasValue("application/problem+json");
            assertThat(response.headers().firstValue("WWW-Authenticate")).isEmpty();
            assertThat(response.body()).contains("\"code\":\"FORBIDDEN\"")
                    .contains(response.headers().firstValue("X-Correlation-ID").orElseThrow())
                    .doesNotContain("private fixture", "trace", path);
        }
        var post = send(request("/api/status").POST(HttpRequest.BodyPublishers.noBody()));
        assertThat(post.statusCode()).isEqualTo(403);
    }

    @Test
    void arbitraryOriginsAndSuppliedCorrelationIdsAreNotTrusted() throws Exception {
        var first = send(request("/api/status").header("Origin", "https://example.invalid")
                .header("X-Correlation-ID", "client-supplied").GET());
        assertThat(first.headers().firstValue("Access-Control-Allow-Origin")).isEmpty();
        var firstId = first.headers().firstValue("X-Correlation-ID").orElseThrow();
        var secondId = get("/api/status").headers().firstValue("X-Correlation-ID").orElseThrow();
        assertThat(firstId).isNotIn("client-supplied", secondId);
    }

    private String deploy() {
        return repository.createDeployment().addClasspathResource("fixture/foundation.bpmn20.xml").deploy().getId();
    }

    private long receiptCount(UUID receipt) {
        return jdbc.queryForObject("select count(*) from foundation_test_receipt where id = ?", Long.class, receipt);
    }

    private HttpResponse<String> get(String path) throws Exception {
        return send(request(path).GET());
    }

    private HttpResponse<String> send(HttpRequest.Builder builder) throws Exception {
        return client.send(builder.build(), HttpResponse.BodyHandlers.ofString());
    }

    private HttpRequest.Builder request(String path) {
        return HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path)).timeout(Duration.ofSeconds(10));
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class TestRoutes {
        @Bean
        ProtectedFixture protectedFixture() {
            return new ProtectedFixture();
        }
    }

    @RestController
    static class ProtectedFixture {
        @GetMapping("/test-only/protected")
        String protectedRoute() {
            return "private fixture";
        }
    }
}
