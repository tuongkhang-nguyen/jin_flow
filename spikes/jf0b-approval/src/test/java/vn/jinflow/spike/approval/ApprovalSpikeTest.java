package vn.jinflow.spike.approval;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.catchThrowable;
import static vn.jinflow.spike.approval.ApprovalFixture.Decision.APPROVE;
import static vn.jinflow.spike.approval.ApprovalFixture.Decision.REJECT;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.TreeMap;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import javax.sql.DataSource;

import org.flowable.engine.HistoryService;
import org.flowable.engine.RepositoryService;
import org.flowable.engine.RuntimeService;
import org.flowable.engine.TaskService;
import org.flowable.task.api.Task;
import org.flowable.task.api.history.HistoricTaskInstance;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;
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
import vn.jinflow.spike.approval.ApprovalFixture.InactiveTask;
import vn.jinflow.spike.approval.ApprovalFixture.NotAllowed;
import vn.jinflow.spike.approval.ApprovalFixture.Request;
import vn.jinflow.spike.approval.ApprovalFixture.ReturnStyle;
import vn.jinflow.spike.approval.Approvers.NoApprover;

@SpringBootTest(classes = ApprovalSpikeTest.Config.class, webEnvironment = SpringBootTest.WebEnvironment.NONE,
        properties = {
                "flowable.database-schema-update=true",
                "flowable.history-level=full",
                "flowable.async-executor-activate=false",
                "flowable.idm.enabled=false",
                "flowable.eventregistry.enabled=false"
        })
class ApprovalSpikeTest {
    private static final long LIMIT = 10_000_000;
    private static final int ROUNDS = 20;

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

        @Bean
        Approvers approvers(JdbcTemplate jdbc) {
            return new Approvers(jdbc);
        }
    }

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry properties) {
        String url = System.getenv().getOrDefault("JF0B_JDBC_URL", "jdbc:postgresql://127.0.0.1:55433/jf0b_approval");
        if (!url.matches("jdbc:postgresql://127\\.0\\.0\\.1:[0-9]{1,5}/jf0b_approval")) {
            throw new IllegalArgumentException("Use a dedicated loopback PostgreSQL database named jf0b_approval");
        }
        String password = System.getenv("JF0B_DB_PASSWORD");
        if (password == null || password.isBlank()) {
            throw new IllegalStateException("Set JF0B_DB_PASSWORD for the dedicated spike database");
        }
        properties.add("spring.datasource.url", () -> url);
        properties.add("spring.datasource.username", () -> "jf0b_spike");
        properties.add("spring.datasource.password", () -> password);
    }

    @Autowired private RepositoryService repository;
    @Autowired private RuntimeService runtime;
    @Autowired private TaskService tasks;
    @Autowired private HistoryService history;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private PlatformTransactionManager transactionManager;
    @Autowired private Approvers approvers;

    private String tenant;
    private String definition;
    private ApprovalFixture workflow;

    @BeforeAll
    static void recordDatabase(@Autowired JdbcTemplate jdbc) {
        System.out.println("PostgreSQL " + jdbc.queryForObject("show server_version", String.class));
    }

    @BeforeEach
    void createWorkspace() throws Exception {
        tenant = "t-" + UUID.randomUUID();
        member("director", null, "DIRECTOR");
        member("manager", "director", null);
        member("other-manager", "director", null);
        member("finance-a", "director", "FINANCE");
        member("finance-b", "director", "FINANCE");
        member("employee", "manager", null);
        definition = deploy("Approval v1");
        workflow = fixture(true);
    }

    @Test
    void jf0b01ConditionalRouteUsesTheLimitItself() {
        Request below = submit(LIMIT - 1, "ALL");
        approveStep2(below);
        assertFinished(below, "APPROVED");

        Request atLimit = submit(LIMIT, "ALL");
        approveStep2(atLimit);
        assertThat(open(atLimit)).containsExactly("step3:director");
        workflow.decide("director", task(atLimit, "director"), APPROVE);
        assertFinished(atLimit, "APPROVED");
    }

    @Test
    void jf0b02ParallelAllWaitsForEveryone() {
        Request request = atStep2("ALL");
        assertThat(open(request)).containsExactly("step2:finance-a", "step2:finance-b");
        workflow.decide("finance-b", task(request, "finance-b"), APPROVE);
        assertThat(open(request)).containsExactly("step2:finance-a");
        assertThat(status(request)).isEqualTo("IN_REVIEW");
        workflow.decide("finance-a", task(request, "finance-a"), APPROVE);
        assertThat(open(request)).containsExactly("step3:director");
    }

    @Test
    void jf0b03ParallelAnyClosesTheRemainingTask() {
        Request request = atStep2("ANY");
        String unused = task(request, "finance-b");
        workflow.decide("finance-a", task(request, "finance-a"), APPROVE);
        assertThat(open(request)).containsExactly("step3:director");
        assertThatThrownBy(() -> workflow.decide("finance-b", unused, APPROVE)).isInstanceOf(InactiveTask.class);
        assertThat(historic(unused).getCompletedBy()).isNull();
        System.out.println("JF0B-03 cancelled sibling deleteReason: " + historic(unused).getDeleteReason());
    }

    @ParameterizedTest
    @ValueSource(strings = {"ALL", "ANY"})
    void jf0b04OneRejectionEndsTheParallelStep(String mode) {
        Request request = atStep2(mode);
        String unused = task(request, "finance-b");
        workflow.decide("finance-a", task(request, "finance-a"), REJECT);
        assertFinished(request, "REJECTED");
        assertThatThrownBy(() -> workflow.decide("finance-b", unused, APPROVE)).isInstanceOf(InactiveTask.class);
    }

    @ParameterizedTest
    @EnumSource(ReturnStyle.class)
    void jf0b05ReturnRepeatsEveryLaterStep(ReturnStyle style) {
        Request request = atStep3();
        String returned = task(request, "director");
        workflow.returnTo("director", returned, "step1", style);
        assertThat(open(request)).containsExactly("step1:manager");
        System.out.println("JF0B-05 " + style + " acting task completedBy=" + historic(returned).getCompletedBy()
                + " deleteReason=" + historic(returned).getDeleteReason());
        approveStep1(request);
        assertThat(open(request)).containsExactly("step2:finance-a", "step2:finance-b");
        approveFinance(request);
        workflow.decide("director", task(request, "director"), APPROVE);
        assertFinished(request, "APPROVED");
        assertThat(audit(request)).containsExactly("manager:APPROVE", "finance-a:APPROVE", "finance-b:APPROVE",
                "director:RETURN", "manager:APPROVE", "finance-a:APPROVE", "finance-b:APPROVE", "director:APPROVE");
        assertThat(history.createHistoricTaskInstanceQuery().processInstanceId(request.processId()).finished().count())
                .isEqualTo(8);
    }

    @ParameterizedTest
    @EnumSource(ReturnStyle.class)
    void jf0b06ReturnIntoAndOutOfAParallelStep(ReturnStyle style) {
        Request request = atStep3();
        workflow.returnTo("director", task(request, "director"), "step2", style);
        assertThat(open(request)).containsExactly("step2:finance-a", "step2:finance-b");
        // One reviewer already approved this round when the other returns it.
        workflow.decide("finance-a", task(request, "finance-a"), APPROVE);
        workflow.returnTo("finance-b", task(request, "finance-b"), "step1", style);
        assertThat(open(request)).containsExactly("step1:manager");
        approveStep1(request);
        assertThat(open(request)).containsExactly("step2:finance-a", "step2:finance-b");
        // The earlier approval must not count in the new round.
        workflow.decide("finance-a", task(request, "finance-a"), APPROVE);
        assertThat(open(request)).containsExactly("step2:finance-b");
        workflow.decide("finance-b", task(request, "finance-b"), APPROVE);
        assertThat(open(request)).containsExactly("step3:director");
    }

    @Test
    void jf0b07InvalidReturnTargetsAreRefusedByTheApplication() {
        Request request = atStep2("ALL");
        String task = task(request, "finance-a");
        for (String target : List.of("step2", "step3", "missing")) {
            assertThatThrownBy(() -> workflow.returnTo("finance-a", task, target, ReturnStyle.BPMN))
                    .isInstanceOf(NotAllowed.class);
        }
        assertThatThrownBy(() -> workflow.returnTo("manager", task, "step1", ReturnStyle.BPMN))
                .isInstanceOf(AccessDeniedException.class);

        // The engine API has no such rule. It skips the pending reviewers when asked to.
        runtime.createChangeActivityStateBuilder().processInstanceId(request.processId())
                .moveActivityIdTo("step2", "step3").changeState();
        assertThat(open(request)).containsExactly("step3:director");
    }

    @Test
    void jf0b08WithdrawOnlyBeforeTheFirstDecision() {
        Request request = submit(LIMIT, "ALL");
        String pending = task(request, "manager");
        assertThatThrownBy(() -> workflow.withdraw("manager", request)).isInstanceOf(AccessDeniedException.class);
        workflow.withdraw("employee", request);
        assertFinished(request, "WITHDRAWN");
        assertThat(audit(request)).containsExactly("employee:WITHDRAW");
        assertThatThrownBy(() -> workflow.decide("manager", pending, APPROVE)).isInstanceOf(InactiveTask.class);
        assertThatThrownBy(() -> workflow.withdraw("employee", request)).isInstanceOf(NotAllowed.class);
        assertThat(history.createHistoricProcessInstanceQuery().processInstanceId(request.processId()).singleResult()
                .getDeleteReason()).isEqualTo("WITHDRAWN");

        Request decided = atStep2("ALL");
        assertThatThrownBy(() -> workflow.withdraw("employee", decided)).isInstanceOf(NotAllowed.class);
        assertThat(open(decided)).hasSize(2);
    }

    @Test
    void jf0b09ReassignMovesTheRightToDecide() {
        Request request = submit(LIMIT, "ALL");
        String first = task(request, "manager");
        workflow.reassign("admin", first, "other-manager", "Manager on leave");
        assertThatThrownBy(() -> workflow.decide("manager", first, APPROVE)).isInstanceOf(AccessDeniedException.class);
        workflow.decide("other-manager", first, APPROVE);

        String parallel = task(request, "finance-a");
        for (String invalid : List.of("employee", "finance-b", "outsider")) {
            assertThatThrownBy(() -> workflow.reassign("admin", parallel, invalid, "x")).isInstanceOf(NotAllowed.class);
        }
        assertThatThrownBy(() -> workflow.reassign("admin", parallel, "manager", " ")).isInstanceOf(NotAllowed.class);
        workflow.reassign("admin", parallel, "manager", "Reviewer left");
        assertThat(open(request)).containsExactly("step2:finance-b", "step2:manager");
        workflow.decide("manager", parallel, APPROVE);
        workflow.decide("finance-b", task(request, "finance-b"), APPROVE);
        assertThat(open(request)).containsExactly("step3:director");
        assertThat(audit(request)).startsWith("admin:REASSIGN", "other-manager:APPROVE", "admin:REASSIGN");
    }

    @Test
    void jf0b10OrganizationChangesAffectOnlyLaterSteps() {
        Request request = submit(LIMIT, "ALL");
        jdbc.update("update spike_member set manager_id = 'other-manager' where tenant_id = ? and id = 'employee'", tenant);
        assertThat(open(request)).containsExactly("step1:manager");
        jdbc.update("update spike_member set role = null where tenant_id = ? and id = 'finance-b'", tenant);
        int before = approvers.groupLookups.get();
        approveStep1(request);
        assertThat(open(request)).containsExactly("step2:finance-a");
        int entered = approvers.groupLookups.get();
        member("finance-c", "director", "FINANCE");
        assertThat(open(request)).containsExactly("step2:finance-a");
        workflow.decide("finance-a", task(request, "finance-a"), APPROVE);
        assertThat(entered - before).isEqualTo(1);
        assertThat(approvers.groupLookups.get()).isEqualTo(entered);
        assertThat(open(request)).containsExactly("step3:director");
        workflow.returnTo("director", task(request, "director"), "step1", ReturnStyle.BPMN);
        assertThat(open(request)).containsExactly("step1:other-manager");
    }

    @Test
    void jf0b11PendingReviewerCanFinishAfterLosingTheGroupRole() {
        Request request = atStep2("ANY");
        jdbc.update("update spike_member set role = null where tenant_id = ? and role = 'FINANCE'", tenant);
        workflow.decide("finance-a", task(request, "finance-a"), APPROVE);
        assertThat(open(request)).containsExactly("step3:director");
    }

    @Test
    void jf0b12SelfApprovalEscalatesAndMissingApproverRollsBack() {
        Request byReviewer = workflow.submit("finance-a", definition, LIMIT, "ALL");
        assertThat(open(byReviewer)).containsExactly("step1:director");
        workflow.decide("director", task(byReviewer, "director"), APPROVE);
        assertThat(open(byReviewer)).containsExactly("step2:director", "step2:finance-b");

        long requests = requestCount();
        assertThat(catchThrowable(() -> workflow.submit("director", definition, LIMIT, "ALL")))
                .hasRootCauseInstanceOf(NoApprover.class);
        assertThat(requestCount()).isEqualTo(requests);
        assertThat(runtime.createProcessInstanceQuery().processInstanceTenantId(tenant).count()).isEqualTo(1);

        // A gap at a later step cancels the decision that would have entered it.
        Request request = atStep2("ANY");
        jdbc.update("update spike_member set role = null where tenant_id = ? and id = 'director'", tenant);
        String task = task(request, "finance-a");
        assertThat(catchThrowable(() -> workflow.decide("finance-a", task, APPROVE)))
                .hasRootCauseInstanceOf(NoApprover.class);
        assertThat(open(request)).containsExactly("step2:finance-a", "step2:finance-b");
        assertThat(audit(request)).containsExactly("manager:APPROVE");
    }

    @ParameterizedTest
    @EnumSource(ReturnStyle.class)
    void jf0b13FailureBeforeCommitRestoresEverything(ReturnStyle style) {
        Request request = atStep3();
        String task = task(request, "director");
        List<String> audit = audit(request);
        workflow.beforeCommit = () -> {
            throw new IllegalStateException("Synthetic failure");
        };
        assertThatThrownBy(() -> workflow.returnTo("director", task, "step2", style)).hasMessage("Synthetic failure");
        assertThat(task(request, "director")).isEqualTo(task);
        assertThat(audit(request)).isEqualTo(audit);

        workflow.beforeCommit = () -> {};
        Request fresh = submit(LIMIT, "ALL");
        workflow.beforeCommit = () -> {
            throw new IllegalStateException("Synthetic failure");
        };
        assertThatThrownBy(() -> workflow.withdraw("employee", fresh)).hasMessage("Synthetic failure");
        assertThat(open(fresh)).containsExactly("step1:manager");
        assertThat(status(fresh)).isEqualTo("IN_REVIEW");
    }

    @Test
    void jf0b14ReturnStaysOnThePinnedVersion() throws Exception {
        Request request = atStep3();
        String next = deploy("Approval v2");
        workflow.returnTo("director", task(request, "director"), "step1", ReturnStyle.BPMN);
        assertThat(tasks.createTaskQuery().processInstanceId(request.processId()).singleResult()
                .getProcessDefinitionId()).isEqualTo(definition).isNotEqualTo(next);
    }

    @Test
    void jf0b15RowLockSerializesBothOrders() throws Exception {
        for (int round = 0; round < 5; round++) {
            Request request = submit(LIMIT, "ALL");
            String task = task(request, "manager");
            Command withdraw = w -> w.withdraw("employee", request);
            Command approve = w -> w.decide("manager", task, APPROVE);
            assertThat(overlap(withdraw, approve)).isInstanceOf(InactiveTask.class);
            assertFinished(request, "WITHDRAWN");
            assertConsistent(request);

            Request approved = submit(LIMIT, "ALL");
            String first = task(approved, "manager");
            assertThat(overlap(w -> w.decide("manager", first, APPROVE), w -> w.withdraw("employee", approved)))
                    .isInstanceOf(NotAllowed.class);
            assertThat(open(approved)).hasSize(2);
            assertConsistent(approved);

            Request parallel = atStep2("ALL");
            String a = task(parallel, "finance-a");
            String b = task(parallel, "finance-b");
            assertThat(overlap(w -> w.decide("finance-a", a, APPROVE), w -> w.decide("finance-b", b, APPROVE))).isNull();
            assertThat(open(parallel)).containsExactly("step3:director");
            assertConsistent(parallel);

            Request returned = atStep2("ALL");
            String c = task(returned, "finance-a");
            String d = task(returned, "finance-b");
            assertThat(overlap(w -> w.returnTo("finance-a", c, "step1", ReturnStyle.BPMN),
                    w -> w.decide("finance-b", d, APPROVE))).isInstanceOf(InactiveTask.class);
            assertThat(open(returned)).containsExactly("step1:manager");
            assertConsistent(returned);

            Request lateReturn = atStep2("ALL");
            String e = task(lateReturn, "finance-a");
            String f = task(lateReturn, "finance-b");
            assertThat(overlap(w -> w.decide("finance-b", f, APPROVE),
                    w -> w.returnTo("finance-a", e, "step1", ReturnStyle.BPMN))).isNull();
            assertThat(open(lateReturn)).containsExactly("step1:manager");
            assertConsistent(lateReturn);

            Request moved = submit(LIMIT, "ALL");
            String g = task(moved, "manager");
            assertThat(overlap(w -> w.reassign("admin", g, "other-manager", "x"),
                    w -> w.decide("manager", g, APPROVE))).isInstanceOf(AccessDeniedException.class);
            assertThat(open(moved)).containsExactly("step1:other-manager");
            assertConsistent(moved);

            Request lateMove = submit(LIMIT, "ALL");
            String h = task(lateMove, "manager");
            assertThat(overlap(w -> w.decide("manager", h, APPROVE),
                    w -> w.reassign("admin", h, "other-manager", "x"))).isInstanceOf(InactiveTask.class);
            assertConsistent(lateMove);
        }
    }

    @Test
    void jf0b16EngineOnlyCompetitionStaysAtomicButNeedsRetry() throws Exception {
        var outcomes = new TreeMap<String, Integer>();
        for (int round = 0; round < ROUNDS; round++) {
            Request withdrawn = submit(LIMIT, "ALL");
            String task = task(withdrawn, "manager");
            count(outcomes, "withdraw/approve", raceWithoutLock(w -> w.withdraw("employee", withdrawn),
                    w -> w.decide("manager", task, APPROVE)));
            assertConsistent(withdrawn);

            Request parallel = atStep2("ALL");
            String a = task(parallel, "finance-a");
            String b = task(parallel, "finance-b");
            count(outcomes, "approve/approve", raceWithoutLock(w -> w.decide("finance-a", a, APPROVE),
                    w -> w.decide("finance-b", b, APPROVE)));
            assertConsistent(parallel);

            Request moved = submit(LIMIT, "ALL");
            String e = task(moved, "manager");
            count(outcomes, "reassign/approve", raceWithoutLock(w -> w.reassign("admin", e, "other-manager", "x"),
                    w -> w.decide("manager", e, APPROVE)));
            assertConsistent(moved);
        }
        outcomes.forEach((key, value) -> System.out.println("JF0B-16 no lock " + key + " x" + value));
    }

    private interface Command {
        void run(ApprovalFixture workflow);
    }

    /**
     * The first command holds the row lock while the second starts. Returns the error of the second command.
     * The first command must succeed, and the second must still be waiting just before the first commits.
     */
    private Throwable overlap(Command first, Command second) throws Exception {
        var locked = new CountDownLatch(1);
        var secondFinished = new AtomicBoolean();
        var holder = fixture(true);
        holder.beforeEngine = locked::countDown;
        holder.beforeCommit = () -> {
            try {
                Thread.sleep(150);
            } catch (InterruptedException exception) {
                throw new IllegalStateException(exception);
            }
            assertThat(secondFinished).isFalse();
        };
        try (var executor = Executors.newFixedThreadPool(2)) {
            var winner = executor.submit(() -> first.run(holder));
            var waiter = executor.submit(() -> {
                assertThat(locked.await(10, TimeUnit.SECONDS)).isTrue();
                try {
                    second.run(fixture(true));
                    return (Throwable) null;
                } catch (RuntimeException exception) {
                    return exception;
                } finally {
                    secondFinished.set(true);
                }
            });
            winner.get(30, TimeUnit.SECONDS);
            return waiter.get(30, TimeUnit.SECONDS);
        }
    }

    /** Both commands pass authorization before either touches the engine. No row lock is taken. */
    private List<Throwable> raceWithoutLock(Command left, Command right) throws Exception {
        var barrier = new CyclicBarrier(2);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var futures = Stream.of(left, right).map(command -> executor.submit(() -> {
                var competing = fixture(false);
                competing.beforeEngine = () -> await(barrier);
                try {
                    command.run(competing);
                    return (Throwable) null;
                } catch (RuntimeException exception) {
                    return exception;
                }
            })).toList();
            var results = new ArrayList<Throwable>();
            for (var future : futures) {
                results.add(future.get(30, TimeUnit.SECONDS));
            }
            return results;
        }
    }

    private static void await(CyclicBarrier barrier) {
        try {
            barrier.await(10, TimeUnit.SECONDS);
        } catch (Exception exception) {
            throw new IllegalStateException("Both commands must reach the barrier", exception);
        }
    }

    private static void count(TreeMap<String, Integer> outcomes, String pair, List<Throwable> results) {
        String text = results.stream().map(error -> error == null ? "OK" : error.getClass().getSimpleName())
                .collect(Collectors.joining(" | "));
        outcomes.merge(pair + ": " + text, 1, Integer::sum);
    }

    /** Business status, audit and engine state must describe the same outcome. */
    private void assertConsistent(Request request) {
        var audit = audit(request);
        boolean running = runtime.createProcessInstanceQuery().processInstanceId(request.processId()).count() == 1;
        assertThat(running).isEqualTo("IN_REVIEW".equals(status(request)));
        assertThat(open(request).isEmpty()).isEqualTo(!running);
        if (audit.contains("employee:WITHDRAW")) {
            assertThat(audit).containsExactly("employee:WITHDRAW");
            assertThat(status(request)).isEqualTo("WITHDRAWN");
        }
        long decided = audit.stream().filter(entry -> entry.matches(".*:(APPROVE|REJECT|RETURN)")).count();
        assertThat(history.createHistoricTaskInstanceQuery().processInstanceId(request.processId()).finished().list())
                .filteredOn(task -> task.getCompletedBy() != null).hasSize((int) decided);
    }

    private ApprovalFixture fixture(boolean rowLock) {
        return new ApprovalFixture(runtime, tasks, jdbc, new TransactionTemplate(transactionManager), tenant, rowLock);
    }

    private void member(String id, String manager, String role) {
        jdbc.update("insert into spike_member (tenant_id, id, manager_id, role) values (?, ?, ?, ?)",
                tenant, id, manager, role);
    }

    private String deploy(String name) throws Exception {
        String model;
        try (var stream = Objects.requireNonNull(getClass().getResourceAsStream("/spike/approval.bpmn20.xml"))) {
            model = new String(stream.readAllBytes(), StandardCharsets.UTF_8).replace("Approval v1", name);
        }
        var deployment = repository.createDeployment().tenantId(tenant).addString("approval.bpmn20.xml", model).deploy();
        return repository.createProcessDefinitionQuery().deploymentId(deployment.getId()).singleResult().getId();
    }

    private Request submit(long amount, String mode) {
        return workflow.submit("employee", definition, amount, mode);
    }

    private Request atStep2(String mode) {
        Request request = submit(LIMIT, mode);
        approveStep1(request);
        return request;
    }

    private Request atStep3() {
        Request request = submit(LIMIT, "ALL");
        approveStep2(request);
        return request;
    }

    private void approveStep1(Request request) {
        workflow.decide("manager", task(request, "manager"), APPROVE);
    }

    private void approveStep2(Request request) {
        approveStep1(request);
        approveFinance(request);
    }

    private void approveFinance(Request request) {
        workflow.decide("finance-a", task(request, "finance-a"), APPROVE);
        workflow.decide("finance-b", task(request, "finance-b"), APPROVE);
    }

    private List<String> open(Request request) {
        return tasks.createTaskQuery().processInstanceId(request.processId()).list().stream()
                .map(task -> task.getTaskDefinitionKey() + ":" + task.getAssignee()).sorted().toList();
    }

    private String task(Request request, String assignee) {
        Task task = tasks.createTaskQuery().processInstanceId(request.processId()).taskAssignee(assignee).singleResult();
        assertThat(task).as("open task of " + assignee).isNotNull();
        return task.getId();
    }

    private HistoricTaskInstance historic(String taskId) {
        return history.createHistoricTaskInstanceQuery().taskId(taskId).singleResult();
    }

    private String status(Request request) {
        return jdbc.queryForObject("select status from spike_request where tenant_id = ? and id = ?",
                String.class, tenant, request.id());
    }

    private List<String> audit(Request request) {
        return jdbc.queryForList("""
                select actor || ':' || action from spike_audit where tenant_id = ? and request_id = ? order by seq
                """, String.class, tenant, request.id());
    }

    private long requestCount() {
        return jdbc.queryForObject("select count(*) from spike_request where tenant_id = ?", Long.class, tenant);
    }

    private void assertFinished(Request request, String expected) {
        assertThat(status(request)).isEqualTo(expected);
        assertThat(open(request)).isEmpty();
        assertThat(runtime.createProcessInstanceQuery().processInstanceId(request.processId()).count()).isZero();
    }
}
