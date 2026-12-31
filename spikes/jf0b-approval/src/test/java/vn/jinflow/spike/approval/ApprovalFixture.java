package vn.jinflow.spike.approval;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.flowable.engine.RuntimeService;
import org.flowable.engine.TaskService;
import org.flowable.task.api.Task;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Commands for the spike. Every command authorizes, changes the engine and writes business state in one transaction.
 * With rowLock the request row is locked first, so commands on the same request run one at a time.
 */
final class ApprovalFixture {
    enum Decision { APPROVE, REJECT }
    enum ReturnStyle { BPMN, ENGINE_API }

    record Request(UUID id, String processId) {}

    static final class InactiveTask extends RuntimeException {}
    static final class NotAllowed extends RuntimeException {
        NotAllowed(String message) {
            super(message);
        }
    }

    private static final List<String> STEPS = List.of("step1", "step2", "step3");

    private final RuntimeService runtime;
    private final TaskService tasks;
    private final JdbcTemplate jdbc;
    private final TransactionTemplate transaction;
    private final String tenant;
    private final boolean rowLock;
    /** Runs after authorization and before the engine call. */
    Runnable beforeEngine = () -> {};
    /** Runs after all writes and before commit. */
    Runnable beforeCommit = () -> {};

    ApprovalFixture(RuntimeService runtime, TaskService tasks, JdbcTemplate jdbc, TransactionTemplate transaction,
                    String tenant, boolean rowLock) {
        this.runtime = runtime;
        this.tasks = tasks;
        this.jdbc = jdbc;
        this.transaction = transaction;
        this.tenant = tenant;
        this.rowLock = rowLock;
    }

    Request submit(String requester, String definitionId, long amount, String mode) {
        return transaction.execute(status -> {
            UUID id = UUID.randomUUID();
            jdbc.update("insert into spike_request (tenant_id, id, requester, status) values (?, ?, ?, 'IN_REVIEW')",
                    tenant, id, requester);
            var process = runtime.startProcessInstanceById(definitionId, id.toString(),
                    Map.of("requester", requester, "amount", amount, "mode", mode));
            jdbc.update("update spike_request set process_id = ? where tenant_id = ? and id = ?",
                    process.getId(), tenant, id);
            return new Request(id, process.getId());
        });
    }

    void decide(String actor, String taskId, Decision decision) {
        transaction.executeWithoutResult(status -> {
            var work = authorize(actor, taskId);
            beforeEngine.run();
            tasks.complete(taskId, actor, Map.of("decision", decision.name()));
            audit(work.request(), taskId, work.step(), actor, decision.name(), null);
            if (decision == Decision.REJECT) {
                setStatus(work.request(), "REJECTED");
            } else if (runtime.createProcessInstanceQuery().processInstanceId(work.request().processId()).count() == 0) {
                setStatus(work.request(), "APPROVED");
            }
            beforeCommit.run();
        });
    }

    void returnTo(String actor, String taskId, String target, ReturnStyle style) {
        transaction.executeWithoutResult(status -> {
            var work = authorize(actor, taskId);
            boolean passed = jdbc.queryForObject("""
                    select count(*) from spike_audit
                    where tenant_id = ? and request_id = ? and step = ? and action = 'APPROVE'
                    """, Long.class, tenant, work.request().id(), target) > 0;
            if (!passed || STEPS.indexOf(target) >= STEPS.indexOf(work.step())) {
                throw new NotAllowed("Return only to an earlier completed step");
            }
            beforeEngine.run();
            if (style == ReturnStyle.BPMN) {
                tasks.complete(taskId, actor, Map.of("decision", "RETURN", "returnTo", target));
            } else {
                runtime.createChangeActivityStateBuilder().processInstanceId(work.request().processId())
                        .moveActivityIdTo(work.step(), target.equals("step2") ? "prepareStep2" : target).changeState();
            }
            audit(work.request(), taskId, work.step(), actor, "RETURN", target);
            beforeCommit.run();
        });
    }

    void withdraw(String actor, Request request) {
        transaction.executeWithoutResult(status -> {
            lock(request.id());
            var row = jdbc.queryForMap("select requester, status from spike_request where tenant_id = ? and id = ?",
                    tenant, request.id());
            if (!actor.equals(row.get("requester"))) {
                throw new AccessDeniedException("Only the requester can withdraw");
            }
            long decisions = jdbc.queryForObject("""
                    select count(*) from spike_audit where tenant_id = ? and request_id = ?
                    and action in ('APPROVE', 'REJECT', 'RETURN')
                    """, Long.class, tenant, request.id());
            if (!"IN_REVIEW".equals(row.get("status")) || decisions > 0) {
                throw new NotAllowed("A decision was already made");
            }
            beforeEngine.run();
            runtime.deleteProcessInstance(request.processId(), "WITHDRAWN");
            setStatus(request, "WITHDRAWN");
            audit(request, null, null, actor, "WITHDRAW", null);
            beforeCommit.run();
        });
    }

    /** The caller is assumed to hold the workflow administrator permission. */
    void reassign(String admin, String taskId, String newApprover, String reason) {
        transaction.executeWithoutResult(status -> {
            var work = locate(taskId);
            boolean eligible = jdbc.queryForObject("""
                    select count(*) from spike_member m join spike_request r on r.tenant_id = m.tenant_id
                    where m.tenant_id = ? and m.id = ? and r.id = ? and r.requester <> m.id
                    """, Long.class, tenant, newApprover, work.request().id()) == 1;
            boolean alreadyAssigned = tasks.createTaskQuery().processInstanceId(work.request().processId())
                    .taskAssignee(newApprover).count() > 0;
            if (reason.isBlank() || !eligible || alreadyAssigned) {
                throw new NotAllowed("Reassignment needs a reason and an eligible member without a pending task");
            }
            beforeEngine.run();
            tasks.setAssignee(taskId, newApprover);
            audit(work.request(), taskId, work.step(), admin, "REASSIGN", work.assignee() + "->" + newApprover);
            beforeCommit.run();
        });
    }

    private record Work(Request request, String step, String assignee) {}

    private Work authorize(String actor, String taskId) {
        var work = locate(taskId);
        if (!actor.equals(work.assignee())) {
            throw new AccessDeniedException("Task unavailable to actor");
        }
        return work;
    }

    private Work locate(String taskId) {
        String processId = task(taskId).getProcessInstanceId();
        UUID id = jdbc.queryForObject("select id from spike_request where tenant_id = ? and process_id = ?",
                UUID.class, tenant, processId);
        lock(id);
        // Read again. Another command may have finished while this one waited for the lock.
        Task current = task(taskId);
        return new Work(new Request(id, processId), current.getTaskDefinitionKey(), current.getAssignee());
    }

    private Task task(String taskId) {
        Task task = tasks.createTaskQuery().taskTenantId(tenant).taskId(taskId).singleResult();
        if (task == null) {
            throw new InactiveTask();
        }
        return task;
    }

    private void lock(UUID id) {
        if (rowLock) {
            jdbc.queryForObject("select status from spike_request where tenant_id = ? and id = ? for update",
                    String.class, tenant, id);
        }
    }

    private void setStatus(Request request, String status) {
        jdbc.update("update spike_request set status = ? where tenant_id = ? and id = ?", status, tenant, request.id());
    }

    private void audit(Request request, String taskId, String step, String actor, String action, String detail) {
        jdbc.update("""
                insert into spike_audit (tenant_id, request_id, task_id, step, actor, action, detail)
                values (?, ?, ?, ?, ?, ?, ?)
                """, tenant, request.id(), taskId, step, actor, action, detail);
    }
}
