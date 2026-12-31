package vn.jinflow.spike;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.flowable.engine.RepositoryService;
import org.flowable.engine.RuntimeService;
import org.flowable.engine.TaskService;
import org.flowable.engine.repository.ProcessDefinition;
import org.flowable.task.api.Task;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.transaction.support.TransactionTemplate;

final class LeaveFixture {
    enum Action { APPROVE, REJECT, SEND_BACK, REAPPLY }

    record Actor(String id, Set<String> memberships) {}
    record Leave(UUID id, String processId) {}

    static final class InactiveTask extends RuntimeException {}

    private final RepositoryService repository;
    private final RuntimeService runtime;
    private final TaskService tasks;
    private final JdbcTemplate jdbc;
    private final TransactionTemplate transaction;

    LeaveFixture(RepositoryService repository, RuntimeService runtime, TaskService tasks,
                 JdbcTemplate jdbc, TransactionTemplate transaction) {
        this.repository = repository;
        this.runtime = runtime;
        this.tasks = tasks;
        this.jdbc = jdbc;
        this.transaction = transaction;
    }

    Leave submit(Actor actor, String tenant, String definitionId, List<String> reviewers) {
        requireMembership(actor, tenant);
        ProcessDefinition definition = repository.createProcessDefinitionQuery()
                .processDefinitionId(definitionId).processDefinitionTenantId(tenant).singleResult();
        if (definition == null) {
            throw new AccessDeniedException("Definition outside workspace");
        }
        return transaction.execute(status -> {
            UUID id = UUID.randomUUID();
            jdbc.update("""
                    insert into spike_leave (tenant_id, id, requester, status)
                    values (?, ?, ?, 'SUBMITTED')
                    """, tenant, id, actor.id());
            var process = runtime.startProcessInstanceById(definition.getId(), id.toString(),
                    Map.of("requester", actor.id(), "reviewers", String.join(",", reviewers)));
            jdbc.update("update spike_leave set process_id = ? where tenant_id = ? and id = ?",
                    process.getId(), tenant, id);
            return new Leave(id, process.getId());
        });
    }

    List<Task> list(Actor actor, String tenant) {
        requireMembership(actor, tenant);
        return tasks.createTaskQuery().taskTenantId(tenant).list().stream()
                .filter(task -> canHandle(actor, task)).toList();
    }

    Task detail(Actor actor, String tenant, String taskId) {
        requireMembership(actor, tenant);
        Task task = tasks.createTaskQuery().taskTenantId(tenant).taskId(taskId).singleResult();
        if (task == null) {
            throw new InactiveTask();
        }
        if (!canHandle(actor, task)) {
            throw new AccessDeniedException("Task unavailable to actor");
        }
        return task;
    }

    void act(Actor actor, String tenant, String taskId, Action action) {
        act(actor, tenant, taskId, action, () -> {}, () -> {});
    }

    void act(Actor actor, String tenant, String taskId, Action action,
             Runnable beforeComplete, Runnable beforeCommit) {
        transaction.executeWithoutResult(status -> {
            Task task = detail(actor, tenant, taskId);
            boolean validAction = switch (task.getTaskDefinitionKey()) {
                case "review" -> action != Action.REAPPLY;
                case "revise" -> action == Action.REAPPLY;
                default -> false;
            };
            if (!validAction) {
                throw new IllegalArgumentException("Action invalid for task");
            }
            UUID leaveId = jdbc.queryForObject("""
                    select id from spike_leave where tenant_id = ? and process_id = ?
                    """, UUID.class, tenant, task.getProcessInstanceId());
            beforeComplete.run();
            tasks.complete(task.getId(), actor.id(), Map.of("decision", action.name()));
            String leaveStatus = switch (action) {
                case APPROVE -> "APPROVED";
                case REJECT -> "REJECTED";
                case SEND_BACK -> "NEEDS_REVISION";
                case REAPPLY -> "SUBMITTED";
            };
            jdbc.update("update spike_leave set status = ? where tenant_id = ? and id = ?",
                    leaveStatus, tenant, leaveId);
            jdbc.update("""
                    insert into spike_decision (tenant_id, leave_id, task_id, actor, decision)
                    values (?, ?, ?, ?, ?)
                    """, tenant, leaveId, taskId, actor.id(), action.name());
            beforeCommit.run();
        });
    }

    private boolean canHandle(Actor actor, Task task) {
        if (task.getAssignee() != null) {
            return task.getAssignee().equals(actor.id());
        }
        return tasks.getIdentityLinksForTask(task.getId()).stream()
                .anyMatch(link -> "candidate".equals(link.getType()) && actor.id().equals(link.getUserId()));
    }

    private static void requireMembership(Actor actor, String tenant) {
        if (tenant.isBlank() || !actor.memberships().contains(tenant)) {
            throw new AccessDeniedException("Workspace membership required");
        }
    }
}
