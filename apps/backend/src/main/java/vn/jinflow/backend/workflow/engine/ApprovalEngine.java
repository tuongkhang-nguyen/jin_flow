package vn.jinflow.backend.workflow.engine;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.flowable.engine.HistoryService;
import org.flowable.engine.RepositoryService;
import org.flowable.engine.RuntimeService;
import org.flowable.engine.TaskService;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import vn.jinflow.backend.shared.DomainException;
import vn.jinflow.backend.tenant.TenantContext;

/**
 * The only door to Flowable for approvals. Callers authorize and lock the request first. Every method joins the
 * caller's transaction and reports where the engine actually stands afterwards.
 */
@Component
public class ApprovalEngine implements ApplicationRunner {
    private static final String PROCESS = "approval";
    private static final String RESOURCE = "processes/approval.bpmn20.xml";
    /** Requests sent before JF.5c finish on this model, which has one approver per step. */
    private static final String SEQUENTIAL = "sequentialApproval";

    /** {@code RETURN} goes to the requester, {@code SEND_BACK} to an earlier step. */
    public enum Decision { APPROVE, RETURN, SEND_BACK, REJECT }

    public enum Phase { APPROVAL, REVISION, APPROVED, REJECTED }

    public record Process(String instanceId, String definitionId) {}

    /** Who has to decide next. An approver is null when nobody was found. The index in the list is the slot. */
    public record Step(int level, List<UUID> approvers, boolean any) {}

    public record Task(int slot, String id, UUID assignee) {}

    /** Open approval tasks by slot. Empty in every phase but {@code APPROVAL}. */
    public record State(Phase phase, List<Task> tasks) {}

    private final RepositoryService repository;
    private final RuntimeService runtime;
    private final TaskService tasks;
    private final HistoryService history;

    ApprovalEngine(RepositoryService repository, RuntimeService runtime, TaskService tasks, HistoryService history) {
        this.repository = repository;
        this.runtime = runtime;
        this.tasks = tasks;
        this.history = history;
    }

    /** An unchanged model is not deployed again. Running requests stay on the version they started with. */
    @Override
    public void run(ApplicationArguments arguments) {
        repository.createDeployment().name(PROCESS).addClasspathResource(RESOURCE).enableDuplicateFiltering().deploy();
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public Process start(TenantContext context, UUID requestId, UUID requester, Step first, int levels) {
        var instance = runtime.createProcessInstanceBuilder().processDefinitionKey(PROCESS)
                .overrideProcessDefinitionTenantId(tenant(context)).businessKey(requestId.toString())
                .variable("requester", requester.toString()).variable("levels", levels).variables(step(first)).start();
        return new Process(instance.getId(), instance.getProcessDefinitionId());
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public State state(TenantContext context, String instanceId) {
        var open = tasks.createTaskQuery().taskTenantId(tenant(context)).processInstanceId(instanceId).list();
        if (!open.isEmpty()) {
            if (open.getFirst().getTaskDefinitionKey().equals("revise")) {
                return new State(Phase.REVISION, List.of());
            }
            return new State(Phase.APPROVAL, open.stream().map(task -> new Task(slot(task.getExecutionId()),
                    task.getId(), task.getAssignee() == null ? null : UUID.fromString(task.getAssignee())))
                    .sorted(Comparator.comparingInt(Task::slot)).toList());
        }
        var ended = history.createHistoricProcessInstanceQuery().processInstanceTenantId(tenant(context))
                .processInstanceId(instanceId).finished().singleResult();
        if (ended == null || ended.getEndActivityId() == null) {
            throw new IllegalStateException("Approval process has no readable state");
        }
        return new State(ended.getEndActivityId().equals("approved") ? Phase.APPROVED : Phase.REJECTED,
                List.of());
    }

    /**
     * Completes the given tasks, all held by the approver. The actor is that approver or a delegate the caller has
     * verified. {@code next} is the step after this one, if the decision ends it. A step beyond the last one ends the
     * request.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public State decide(TenantContext context, String instanceId, List<String> taskIds, UUID actor, UUID approver,
            Decision decision, Step next) {
        var open = require(context, instanceId, Phase.APPROVAL).tasks();
        for (String taskId : taskIds) {
            var task = open.stream().filter(candidate -> candidate.id().equals(taskId)).findFirst()
                    .orElseThrow(() -> DomainException.conflict("STALE"));
            if (!approver.equals(task.assignee())) {
                throw DomainException.forbidden();
            }
        }
        boolean sequential = sequential(instanceId);
        var values = new HashMap<String, Object>(next == null ? Map.of() : step(next));
        // The earlier model only knows how to go to the step in "level" after an approval.
        values.put("decision", (sequential && decision == Decision.SEND_BACK ? Decision.APPROVE : decision).name());
        for (String taskId : taskIds) {
            // Completing one task can close the others.
            if (state(context, instanceId).tasks().stream().anyMatch(task -> task.id().equals(taskId))) {
                complete(taskId, actor, sequential, values);
            }
        }
        return state(context, instanceId);
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public State resubmit(TenantContext context, String instanceId, UUID requester, Step first, int levels) {
        require(context, instanceId, Phase.REVISION);
        var task = tasks.createTaskQuery().taskTenantId(tenant(context)).processInstanceId(instanceId).singleResult();
        var values = step(first);
        values.put("levels", levels);
        complete(task.getId(), requester, sequential(instanceId), values);
        return state(context, instanceId);
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public State assign(TenantContext context, String instanceId, Map<String, UUID> approvers) {
        var open = require(context, instanceId, Phase.APPROVAL).tasks().stream().map(Task::id).toList();
        if (!open.containsAll(approvers.keySet())) {
            throw DomainException.conflict("STALE");
        }
        approvers.forEach((taskId, approver) -> tasks.setAssignee(taskId, approver.toString()));
        return state(context, instanceId);
    }

    /** Closes the open tasks as well. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void withdraw(TenantContext context, String instanceId) {
        var phase = state(context, instanceId).phase();
        if (phase != Phase.APPROVAL && phase != Phase.REVISION) {
            throw DomainException.conflict("STALE");
        }
        runtime.deleteProcessInstance(instanceId, "WITHDRAWN");
    }

    private void complete(String taskId, UUID actor, boolean sequential, Map<String, Object> values) {
        var variables = new HashMap<>(values);
        if (sequential) {
            // Null clears the previous approver, so a vacant step never falls back to an earlier person.
            var next = (List<?>) values.get("nextApprovers");
            boolean nobody = next == null || next.isEmpty() || next.getFirst().equals("");
            variables.put("approver", nobody ? null : next.getFirst());
        }
        tasks.complete(taskId, actor.toString(), variables);
    }

    private static Map<String, Object> step(Step step) {
        var approvers = new ArrayList<String>();
        // The engine cannot loop over null.
        step.approvers().forEach(approver -> approvers.add(approver == null ? "" : approver.toString()));
        return new HashMap<>(Map.of("level", step.level(), "nextApprovers", approvers, "nextAny", step.any()));
    }

    private int slot(String executionId) {
        var slot = runtime.getVariableLocal(executionId, "loopCounter");
        return slot == null ? 0 : (Integer) slot;
    }

    private boolean sequential(String instanceId) {
        return SEQUENTIAL.equals(runtime.createProcessInstanceQuery().processInstanceId(instanceId).singleResult()
                .getProcessDefinitionKey());
    }

    private State require(TenantContext context, String instanceId, Phase phase) {
        var active = state(context, instanceId);
        if (active.phase() != phase) {
            throw DomainException.conflict("STALE");
        }
        return active;
    }

    private static String tenant(TenantContext context) {
        return TenantContext.require(context).tenantId().toString();
    }
}
