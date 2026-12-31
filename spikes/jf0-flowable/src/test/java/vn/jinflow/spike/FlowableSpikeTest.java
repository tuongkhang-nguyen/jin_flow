package vn.jinflow.spike;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static vn.jinflow.spike.LeaveFixture.Action.APPROVE;
import static vn.jinflow.spike.LeaveFixture.Action.REAPPLY;
import static vn.jinflow.spike.LeaveFixture.Action.REJECT;
import static vn.jinflow.spike.LeaveFixture.Action.SEND_BACK;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.BrokenBarrierException;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import javax.sql.DataSource;

import org.flowable.common.engine.api.FlowableObjectNotFoundException;
import org.flowable.common.engine.api.FlowableOptimisticLockingException;
import org.flowable.engine.HistoryService;
import org.flowable.engine.RepositoryService;
import org.flowable.engine.RuntimeService;
import org.flowable.engine.TaskService;
import org.flowable.engine.repository.ProcessDefinition;
import org.flowable.task.api.Task;
import org.flowable.task.api.history.HistoricTaskInstance;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.boot.SpringBootConfiguration;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Bean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.JdbcTransactionManager;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import vn.jinflow.spike.LeaveFixture.Actor;
import vn.jinflow.spike.LeaveFixture.InactiveTask;
import vn.jinflow.spike.LeaveFixture.Leave;

@SpringBootTest(classes = FlowableSpikeTest.Config.class, webEnvironment = SpringBootTest.WebEnvironment.NONE,
        properties = {
                "flowable.database-schema-update=true",
                "flowable.history-level=full",
                "flowable.async-executor-activate=false",
                "flowable.idm.enabled=false",
                "flowable.eventregistry.enabled=false"
        })
class FlowableSpikeTest {
    @SpringBootConfiguration
    @EnableAutoConfiguration
    static class Config {
        @Bean
        static BeanFactoryPostProcessor migrateBeforeProcessEngine() {
            return factory -> factory.getBeanDefinition("processEngine").setDependsOn("flywayInitializer");
        }

        @Bean
        PlatformTransactionManager jdbcTransactionManager(DataSource dataSource) {
            return new JdbcTransactionManager(dataSource);
        }
    }

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry properties) {
        String url = System.getenv().getOrDefault("JF0_JDBC_URL", "jdbc:postgresql://127.0.0.1:55432/jf0_flowable");
        if (!url.matches("jdbc:postgresql://127\\.0\\.0\\.1:[0-9]{1,5}/jf0_flowable")) {
            throw new IllegalArgumentException("Use a dedicated loopback PostgreSQL database named jf0_flowable");
        }
        String password = System.getenv("JF0_DB_PASSWORD");
        if (password == null || password.isBlank()) {
            throw new IllegalStateException("Set JF0_DB_PASSWORD for the dedicated spike database");
        }
        properties.add("spring.datasource.url", () -> url);
        properties.add("spring.datasource.username", () -> "jf0_spike");
        properties.add("spring.datasource.password", () -> password);
    }

    @Autowired private RepositoryService repository;
    @Autowired private RuntimeService runtime;
    @Autowired private TaskService tasks;
    @Autowired private HistoryService history;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private PlatformTransactionManager transactionManager;

    private String tenant;
    private Actor employee;
    private Actor manager;
    private LeaveFixture workflow;

    @BeforeAll
    static void recordDatabase(@Autowired JdbcTemplate jdbc) {
        System.out.println("PostgreSQL " + jdbc.queryForObject("show server_version", String.class));
    }

    @BeforeEach
    void createFixture() {
        tenant = "a-" + UUID.randomUUID();
        employee = new Actor("employee-a", Set.of(tenant));
        manager = new Actor("manager-a", Set.of(tenant));
        workflow = new LeaveFixture(repository, runtime, tasks, jdbc, new TransactionTemplate(transactionManager));
    }

    @Test
    @DisplayName("SPIKE-01 Start process")
    void spike01Start() throws IOException {
        ProcessDefinition definition = deploy(tenant, false);
        Leave leave = submit(definition, manager);
        Task review = onlyTask(leave);
        assertThat(runtime.createProcessInstanceQuery().processInstanceId(leave.processId()).singleResult())
                .satisfies(instance -> {
                    assertThat(instance.getTenantId()).isEqualTo(tenant);
                    assertThat(instance.getBusinessKey()).isEqualTo(leave.id().toString());
                });
        assertThat(review.getTenantId()).isEqualTo(tenant);
        assertThat(review.getTaskDefinitionKey()).isEqualTo("review");
        assertThat(workflow.list(manager, tenant)).extracting(Task::getId).containsExactly(review.getId());
        assertThat(workflow.list(employee, tenant)).isEmpty();
        assertThat(status(leave)).isEqualTo("SUBMITTED");
    }

    @Test
    @DisplayName("SPIKE-02 Approve")
    void spike02Approve() throws IOException {
        Leave leave = submit(deploy(tenant, false), manager);
        workflow.act(manager, tenant, onlyTask(leave).getId(), APPROVE);
        assertEnded(leave, "APPROVED", "approved");
        assertThat(decisions(leave)).containsExactly("manager-a:APPROVE");
    }

    @Test
    @DisplayName("SPIKE-03 Reject")
    void spike03Reject() throws IOException {
        Leave leave = submit(deploy(tenant, false), manager);
        workflow.act(manager, tenant, onlyTask(leave).getId(), REJECT);
        assertEnded(leave, "REJECTED", "rejected");
        assertThat(decisions(leave)).containsExactly("manager-a:REJECT");
    }

    @Test
    @DisplayName("SPIKE-04 Send back and reapply")
    void spike04Reapply() throws IOException {
        Leave leave = submit(deploy(tenant, false), manager);
        Task first = onlyTask(leave);
        workflow.act(manager, tenant, first.getId(), SEND_BACK);
        Task revision = onlyTask(leave);
        assertThat(status(leave)).isEqualTo("NEEDS_REVISION");
        assertThat(revision.getTaskDefinitionKey()).isEqualTo("revise");
        assertThat(revision.getAssignee()).isEqualTo(employee.id());
        workflow.act(employee, tenant, revision.getId(), REAPPLY);
        Task second = onlyTask(leave);
        assertThat(second.getTaskDefinitionKey()).isEqualTo("review");
        assertThat(second.getId()).isNotIn(first.getId(), revision.getId());
        assertThat(status(leave)).isEqualTo("SUBMITTED");
        assertThat(history.createHistoricTaskInstanceQuery().processInstanceId(leave.processId())
                .finished().list()).extracting(HistoricTaskInstance::getId)
                .containsExactlyInAnyOrder(first.getId(), revision.getId());
        assertThat(decisions(leave)).containsExactlyInAnyOrder("manager-a:SEND_BACK", "employee-a:REAPPLY");
    }

    @Test
    @DisplayName("SPIKE-05 Engine history and business audit")
    void spike05History() throws IOException {
        Leave leave = submit(deploy(tenant, false), manager);
        Task task = onlyTask(leave);
        workflow.act(manager, tenant, task.getId(), APPROVE);
        var process = history.createHistoricProcessInstanceQuery()
                .processInstanceId(leave.processId()).processInstanceTenantId(tenant)
                .includeProcessVariables().singleResult();
        assertThat(process.getEndTime()).isNotNull();
        assertThat(process.getProcessVariables()).containsEntry("decision", "APPROVE");
        var historicTask = history.createHistoricTaskInstanceQuery().taskTenantId(tenant)
                .taskId(task.getId()).finished().singleResult();
        assertThat(historicTask.getCompletedBy()).isEqualTo(manager.id());
        assertThat(decisions(leave)).containsExactly("manager-a:APPROVE");
    }

    @Test
    @DisplayName("SPIKE-06 Workflow versioning")
    void spike06Versioning() throws IOException {
        ProcessDefinition v1 = deploy(tenant, false);
        Leave old = submit(v1, manager);
        ProcessDefinition v2 = deploy(tenant, true);
        assertThat(v2.getVersion()).isEqualTo(v1.getVersion() + 1);
        assertThat(repository.createProcessDefinitionQuery().processDefinitionKey("spikeLeave")
                .processDefinitionTenantId(tenant).latestVersion().singleResult().getId()).isEqualTo(v2.getId());
        Leave next = submit(v2, manager);
        Leave explicitlyOld = submit(v1, manager);
        assertThat(onlyTask(old).getProcessDefinitionId()).isEqualTo(v1.getId());
        assertThat(onlyTask(next).getProcessDefinitionId()).isEqualTo(v2.getId());
        assertThat(onlyTask(explicitlyOld).getProcessDefinitionId()).isEqualTo(v1.getId());
        assertThat(onlyTask(next).getName()).isEqualTo("Manager review v2");
        workflow.act(manager, tenant, onlyTask(old).getId(), APPROVE);
        assertEnded(old, "APPROVED", "approved");
    }

    @Test
    @DisplayName("SPIKE-07 Tenant and task isolation")
    void spike07TenantGuard() throws IOException {
        String tenantB = "b-" + UUID.randomUUID();
        Actor employeeB = new Actor("employee-b", Set.of(tenantB));
        Actor managerB = new Actor("manager-b", Set.of(tenantB));
        ProcessDefinition definitionA = deploy(tenant, false);
        ProcessDefinition definitionB = deploy(tenantB, false);
        Leave a = submit(definitionA, manager);
        Leave b = workflow.submit(employeeB, tenantB, definitionB.getId(), List.of(managerB.id()));
        Task taskA = onlyTask(a);
        Task taskB = onlyTask(b);
        assertThat(workflow.list(manager, tenant)).extracting(Task::getId).containsExactly(taskA.getId());
        assertThat(workflow.list(managerB, tenantB)).extracting(Task::getId).containsExactly(taskB.getId());
        assertThat(workflow.detail(manager, tenant, taskA.getId()).getId()).isEqualTo(taskA.getId());
        assertThat(workflow.detail(managerB, tenantB, taskB.getId()).getId()).isEqualTo(taskB.getId());
        assertThatThrownBy(() -> workflow.list(manager, tenantB)).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> workflow.detail(manager, tenantB, taskB.getId()))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> workflow.detail(manager, tenant, taskB.getId())).isInstanceOf(InactiveTask.class);
        assertThatThrownBy(() -> workflow.act(manager, tenant, taskB.getId(), APPROVE))
                .isInstanceOf(InactiveTask.class);
        assertThatThrownBy(() -> workflow.act(manager, tenantB, taskB.getId(), APPROVE))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> workflow.act(employee, tenant, taskA.getId(), APPROVE))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> workflow.submit(employee, tenant, definitionB.getId(), List.of(manager.id())))
                .isInstanceOf(AccessDeniedException.class);
        assertThat(tasks.createTaskQuery().taskId(taskB.getId()).singleResult().getTenantId()).isEqualTo(tenantB);
        assertThat(onlyTask(b).getId()).isEqualTo(taskB.getId());
        workflow.act(managerB, tenantB, taskB.getId(), APPROVE);
        assertThat(history.createHistoricProcessInstanceQuery().processInstanceId(b.processId())
                .processInstanceTenantId(tenant).count()).isZero();
        assertThat(onlyTask(a).getId()).isEqualTo(taskA.getId());
    }

    @Test
    @DisplayName("SPIKE-08 Concurrent approval")
    void spike08Concurrent() throws Exception {
        Actor secondManager = new Actor("second-manager-a", Set.of(tenant));
        Leave leave = submit(deploy(tenant, false), manager, secondManager);
        String taskId = onlyTask(leave).getId();
        CyclicBarrier afterAuthorization = new CyclicBarrier(2);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var first = executor.submit(() -> approveConcurrently(manager, taskId, afterAuthorization));
            var second = executor.submit(() -> approveConcurrently(secondManager, taskId, afterAuthorization));
            var outcomes = List.of(first.get(30, TimeUnit.SECONDS), second.get(30, TimeUnit.SECONDS));
            assertThat(outcomes).filteredOn(ApprovalAttempt::succeeded).hasSize(1);
            ApprovalAttempt winner = outcomes.stream().filter(ApprovalAttempt::succeeded).findFirst().orElseThrow();
            ApprovalAttempt loser = outcomes.stream().filter(attempt -> !attempt.succeeded()).findFirst().orElseThrow();
            assertThat(loser.error()).isInstanceOfAny(FlowableOptimisticLockingException.class,
                    FlowableObjectNotFoundException.class);
            System.out.println("SPIKE-08 conflicting request: " + loser.error().getClass().getSimpleName());
            assertThat(decisions(leave)).containsExactly(winner.actor().id() + ":APPROVE");
            assertThat(history.createHistoricTaskInstanceQuery().processInstanceId(leave.processId())
                    .finished().list()).extracting(HistoricTaskInstance::getCompletedBy)
                    .containsExactly(winner.actor().id());
        }
        assertEnded(leave, "APPROVED", "approved");
    }

    @Test
    @DisplayName("SPIKE-09 Atomic rollback")
    void spike09Rollback() throws IOException {
        Leave leave = submit(deploy(tenant, false), manager);
        String taskId = onlyTask(leave).getId();
        assertThatThrownBy(() -> workflow.act(manager, tenant, taskId, APPROVE, () -> {}, () -> {
            assertThat(status(leave)).isEqualTo("APPROVED");
            assertThat(decisions(leave)).containsExactly("manager-a:APPROVE");
            assertThat(tasks.createTaskQuery().taskId(taskId).count()).isZero();
            throw new IllegalStateException("Synthetic failure before commit");
        })).isInstanceOf(IllegalStateException.class).hasMessage("Synthetic failure before commit");
        assertThat(status(leave)).isEqualTo("SUBMITTED");
        assertThat(decisions(leave)).isEmpty();
        assertThat(onlyTask(leave).getId()).isEqualTo(taskId);
        assertThat(history.createHistoricTaskInstanceQuery().taskId(taskId).finished().count()).isZero();
        workflow.act(manager, tenant, taskId, APPROVE);
        assertEnded(leave, "APPROVED", "approved");
        assertThat(decisions(leave)).containsExactly("manager-a:APPROVE");
    }

    @Test
    @DisplayName("SPIKE-10 Stale and duplicate action")
    void spike10Stale() throws IOException {
        Leave leave = submit(deploy(tenant, false), manager);
        String review = onlyTask(leave).getId();
        workflow.act(manager, tenant, review, SEND_BACK);
        assertThatThrownBy(() -> workflow.act(manager, tenant, review, APPROVE)).isInstanceOf(InactiveTask.class);
        workflow.act(employee, tenant, onlyTask(leave).getId(), REAPPLY);
        String next = onlyTask(leave).getId();
        workflow.act(manager, tenant, next, APPROVE);
        assertThatThrownBy(() -> workflow.act(manager, tenant, next, APPROVE)).isInstanceOf(InactiveTask.class);
        assertEnded(leave, "APPROVED", "approved");
        assertThat(decisions(leave)).containsExactlyInAnyOrder(
                "manager-a:SEND_BACK", "employee-a:REAPPLY", "manager-a:APPROVE");
    }

    private ProcessDefinition deploy(String workspace, boolean revised) throws IOException {
        String model;
        try (var stream = Objects.requireNonNull(getClass().getResourceAsStream("/spike/leave.bpmn20.xml"))) {
            model = new String(stream.readAllBytes(), StandardCharsets.UTF_8);
        }
        if (revised) {
            model = model.replace("Leave workflow v1", "Leave workflow v2")
                    .replace("Manager review", "Manager review v2");
        }
        var deployment = repository.createDeployment().tenantId(workspace)
                .addString("leave.bpmn20.xml", model).deploy();
        return repository.createProcessDefinitionQuery().deploymentId(deployment.getId())
                .processDefinitionTenantId(workspace).singleResult();
    }

    private Leave submit(ProcessDefinition definition, Actor... reviewers) {
        return workflow.submit(employee, tenant, definition.getId(),
                List.of(reviewers).stream().map(Actor::id).toList());
    }

    private Task onlyTask(Leave leave) {
        Task task = tasks.createTaskQuery().processInstanceId(leave.processId()).singleResult();
        assertThat(task).isNotNull();
        return task;
    }

    private String status(Leave leave) {
        return jdbc.queryForObject("select status from spike_leave where tenant_id = ? and id = ?",
                String.class, tenant, leave.id());
    }

    private List<String> decisions(Leave leave) {
        return jdbc.queryForList("""
                select actor || ':' || decision from spike_decision where tenant_id = ? and leave_id = ?
                """, String.class, tenant, leave.id());
    }

    private void assertEnded(Leave leave, String expectedStatus, String end) {
        assertThat(status(leave)).isEqualTo(expectedStatus);
        assertThat(runtime.createProcessInstanceQuery().processInstanceId(leave.processId()).count()).isZero();
        assertThat(tasks.createTaskQuery().processInstanceId(leave.processId()).count()).isZero();
        assertThat(history.createHistoricActivityInstanceQuery().processInstanceId(leave.processId())
                .activityId(end).finished().count()).isEqualTo(1);
    }

    private ApprovalAttempt approveConcurrently(Actor actor, String taskId, CyclicBarrier barrier) {
        try {
            workflow.act(actor, tenant, taskId, APPROVE, () -> await(barrier), () -> {});
            return new ApprovalAttempt(actor, null);
        } catch (FlowableOptimisticLockingException | FlowableObjectNotFoundException exception) {
            return new ApprovalAttempt(actor, exception);
        }
    }

    private static void await(CyclicBarrier barrier) {
        try {
            barrier.await(10, TimeUnit.SECONDS);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Approval thread interrupted", exception);
        } catch (BrokenBarrierException | TimeoutException exception) {
            throw new IllegalStateException("Both requests must pass authorization before completion", exception);
        }
    }

    private record ApprovalAttempt(Actor actor, RuntimeException error) {
        boolean succeeded() {
            return error == null;
        }
    }
}
