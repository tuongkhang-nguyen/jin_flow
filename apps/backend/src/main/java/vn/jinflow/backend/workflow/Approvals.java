package vn.jinflow.backend.workflow;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;
import vn.jinflow.backend.audit.AuditLog;
import vn.jinflow.backend.identity.Memberships;
import vn.jinflow.backend.identity.Permission;
import vn.jinflow.backend.identity.WorkspaceActor;
import vn.jinflow.backend.organization.Assignments;
import vn.jinflow.backend.organization.BusinessDate;
import vn.jinflow.backend.organization.Delegations;
import vn.jinflow.backend.organization.Reach;
import vn.jinflow.backend.organization.RequestType;
import vn.jinflow.backend.organization.Responsibles;
import vn.jinflow.backend.shared.DomainException;
import vn.jinflow.backend.shared.PageResult;
import vn.jinflow.backend.tenant.TenantContext;
import vn.jinflow.backend.workflow.engine.ApprovalEngine;

/**
 * Approval in steps for any request type (AP-01 to AP-05, AP-09 to AP-12). Every command locks the request row, then
 * reads the caller's membership and the request again before it touches the engine.
 */
@Service
public class Approvals {

    public enum Decision { APPROVE, RETURN, REJECT }

    public enum Status { PENDING, RETURNED, APPROVED, REJECTED, WITHDRAWN }

    public enum Kind { SUBMITTED, APPROVED, RETURNED, SENT_BACK, REJECTED, WITHDRAWN, REROUTED, REASSIGNED,
        ESCALATED }

    /** {@code replayed} means the same command was stored before and nothing changed now. */
    public record Applied(UUID id, int round, boolean replayed) {}

    /** Name of the person expected at a step today. Null when nobody can be found. */
    public record Step(int level, String approver) {}

    /**
     * {@code approver} names everyone the step still waits for, separated by commas. {@code onBehalfOf} is the approver
     * the reader stands in for, and null for own work. {@code dueAt} is the earliest deadline of the step.
     */
    public record Summary(UUID id, RequestType requestType, int number, Status status, String requester,
            int level, int levels, String approver, String onBehalfOf, OffsetDateTime dueAt, boolean overdue,
            OffsetDateTime createdAt, OffsetDateTime updatedAt) {}

    /**
     * {@code related} is whom a delegate decided for, or who received a reassigned request. {@code targetLevel} is the
     * step it was sent back to. When a request is {@code ESCALATED}, the actor is whose time ran out and the related
     * person took over.
     */
    public record Event(Kind kind, int round, int level, Integer targetLevel, String actor, String related,
            String reason, OffsetDateTime occurredAt) {}

    /**
     * {@code mode} is present while several people decide at once. {@code blocked} means that someone is missing.
     * {@code viewers} may read the request without deciding on it. {@code stepNames} has an entry for every level of
     * this round, null where the workspace gave the step no name.
     */
    public record Detail(UUID id, RequestType requestType, int number, Status status, int version,
            String requester, int round, int level, int levels, RouteStep.Mode mode, String approver, boolean blocked,
            OffsetDateTime dueAt, boolean overdue, OffsetDateTime updatedAt, List<String> viewers, List<String> stepNames,
            boolean canDecide, String onBehalfOf, boolean canWithdraw, boolean canResubmit, List<Event> events) {}

    /** Enough to move a request on. The administrator does not see what was requested. */
    public record Pending(UUID id, RequestType requestType, int number, int version, String requester, int level,
            int levels, RouteStep.Mode mode, List<Place> approvers, boolean blocked, boolean own,
            OffsetDateTime dueAt, boolean overdue, OffsetDateTime updatedAt) {}

    /** One approver of the current step. The name is null when nobody was found. */
    public record Place(int slot, String approver, boolean active, boolean decided) {}

    /** For someone who follows other people's requests. {@code department} is the requester's department today. */
    public record Overview(UUID id, RequestType requestType, int number, Status status, String requester,
            String department, OffsetDateTime createdAt) {}

    private record Row(UUID id, RequestType requestType, int number, UUID requesterId, int levels, String steps,
            String informs,
            Status status, int round, int level, int version, int stepVersion, String processInstanceId,
            OffsetDateTime updatedAt) {}

    private record Slot(int slot, UUID approverId, boolean active, boolean decided, String taskId) {}

    private record Due(OffsetDateTime remindAt, OffsetDateTime dueAt) {}

    private record Command(WorkspaceActor actor, Row row) {
        TenantContext context() {
            return actor.context();
        }

        UUID tenant() {
            return actor.context().tenantId();
        }

        boolean byRequester() {
            return actor.membershipId().equals(row.requesterId());
        }
    }

    private static final String SUMMARY = """
            select r.id, r.request_type, r.number, r.status, requester.display_name as requester, r.level, r.levels,
                   (select string_agg(w.name, ', ' order by w.place) filter (where w.place <= 4)
                           || case when count(*) > 4 then ' và ' || count(*) - 4 || ' người khác' else '' end from (
                       select a.display_name as name, row_number() over (order by min(s.slot)) as place
                       from approval_slot s
                       join membership m on m.tenant_id = s.tenant_id and m.id = s.approver_id
                       join user_account a on a.id = m.account_id
                       where s.tenant_id = r.tenant_id and s.request_id = r.id and not s.decided
                       group by m.id, a.display_name) w) as approver,
                   case when r.requester_id <> :member and not exists (select 1 from approval_slot s
                       where s.tenant_id = r.tenant_id and s.request_id = r.id and not s.decided
                           and s.approver_id = :member)
                   then (select a.display_name from approval_slot s
                       join membership m on m.tenant_id = s.tenant_id and m.id = s.approver_id
                       join user_account a on a.id = m.account_id
                       where s.tenant_id = r.tenant_id and s.request_id = r.id and not s.decided
                           and (r.request_type, s.approver_id) in (:approvers) order by s.slot limit 1)
                   end as on_behalf_of,
                   d.due_at, coalesce(d.due_at <= now(), false) as overdue, r.created_at, r.updated_at
            from approval_request r
            cross join lateral (select min(s.due_at) as due_at from approval_slot s
                where s.tenant_id = r.tenant_id and s.request_id = r.id and not s.decided) d
            join membership rm on rm.tenant_id = r.tenant_id and rm.id = r.requester_id
            join user_account requester on requester.id = rm.account_id
            """;

    private final JdbcClient jdbc;
    private final Memberships memberships;
    private final Assignments assignments;
    private final Reach reach;
    private final Responsibles responsibles;
    private final JsonMapper json;
    private final Delegations delegations;
    private final Notifications notifications;
    private final ApprovalEngine engine;
    private final WorkingTime workingTime;
    private final AuditLog audit;

    Approvals(JdbcClient jdbc, Memberships memberships, Assignments assignments, Reach reach, Responsibles responsibles,
            JsonMapper json, Delegations delegations, Notifications notifications, ApprovalEngine engine,
            WorkingTime workingTime, AuditLog audit) {
        this.jdbc = jdbc;
        this.memberships = memberships;
        this.assignments = assignments;
        this.reach = reach;
        this.responsibles = responsibles;
        this.json = json;
        this.delegations = delegations;
        this.notifications = notifications;
        this.engine = engine;
        this.workingTime = workingTime;
        this.audit = audit;
    }

    /** Fails without a trace when any step has no approver. The caller stores its own data in the same transaction. */
    @Transactional(propagation = Propagation.MANDATORY)
    public Applied submit(UUID accountId, UUID workspaceId, RequestType type, UUID clientKey, Route route) {
        var actor = memberships.resolve(accountId, workspaceId);
        UUID tenant = actor.context().tenantId();
        // The route lock orders submissions of one workspace, which keeps numbers and client keys unique.
        lockRoute(tenant, type);
        actor = memberships.resolve(accountId, workspaceId);
        var existing = jdbc.sql("""
                select id, request_type from approval_request
                where tenant_id = :tenant and requester_id = :member and client_key = :key
                """).param("tenant", tenant).param("member", actor.membershipId()).param("key", clientKey)
                .query((rs, n) -> new Object[] {rs.getObject("id", UUID.class), rs.getString("request_type")})
                .optional();
        if (existing.isPresent()) {
            if (!type.name().equals(existing.get()[1])) {
                throw DomainException.conflict("KEY_REUSED");
            }
            return new Applied((UUID) existing.get()[0], 1, true);
        }
        var steps = route.steps();
        var first = requireRoute(actor.context(), actor.membershipId(), steps);
        int number = jdbc.sql("""
                update approval_route set last_number = last_number + 1
                where tenant_id = :tenant and request_type = :type returning last_number
                """).param("tenant", tenant).param("type", type.name()).query(Integer.class).single();
        var id = UUID.randomUUID();
        var process = engine.start(actor.context(), id, actor.membershipId(), first, steps.size());
        var state = engine.state(actor.context(), process.instanceId());
        jdbc.sql("""
                insert into approval_request (id, tenant_id, request_type, number, requester_id, client_key, levels,
                    steps, informs, status, process_instance_id, process_definition_id)
                values (:id, :tenant, :type, :number, :member, :key, :levels, cast(:steps as jsonb),
                    cast(:informs as jsonb), 'PENDING', :instance, :definition)
                """).param("id", id).param("tenant", tenant).param("type", type.name()).param("number", number)
                .param("member", actor.membershipId()).param("key", clientKey).param("levels", steps.size())
                .param("steps", json.writeValueAsString(steps))
                .param("informs", json.writeValueAsString(route.informs()))
                .param("instance", process.instanceId()).param("definition", process.definitionId()).update();
        startStep(actor.context(), id, actor.membershipId(), state, steps.getFirst());
        event(tenant, id, 0, 1, 1, 1, Kind.SUBMITTED, null, actor.membershipId(), null, null);
        notify(actor.context(), id, type, actor.membershipId(), Status.PENDING, steps.getFirst().any(), true);
        inform(actor.context(), id, actor.membershipId(), route.informs(), 0);
        audit(actor, AuditLog.Action.REQUEST_SUBMITTED, id, type, number, null, null);
        return new Applied(id, 1, false);
    }

    /**
     * Everyone in a parallel step can decide on what they saw, even if a colleague was faster (AP-09). Rejecting or
     * returning ends the step for all. {@code toLevel} returns to a completed step instead of the requester (AP-11).
     */
    @Transactional
    public void decide(UUID accountId, UUID workspaceId, UUID requestId, int version, Decision decision,
            String reason, Integer toLevel) {
        String why = reason == null || reason.isBlank() ? null : reason.strip();
        if ((decision == Decision.APPROVE) != (why == null)) {
            throw new DomainException(HttpStatus.BAD_REQUEST, why == null ? "REASON_REQUIRED" : "BAD_REQUEST");
        }
        if (toLevel != null && decision != Decision.RETURN) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "BAD_REQUEST");
        }
        var command = lock(accountId, workspaceId, requestId);
        var row = command.row();
        var actor = command.actor();
        var kind = switch (decision) {
            case APPROVE -> Kind.APPROVED;
            case RETURN -> toLevel == null ? Kind.RETURNED : Kind.SENT_BACK;
            case REJECT -> Kind.REJECTED;
        };
        if (replayed(command, version, kind, why, null, toLevel)) {
            return;
        }
        // Holds even if organization data ever pointed back at the requester.
        if (command.byRequester()) {
            throw DomainException.forbidden();
        }
        if (row.status() != Status.PENDING || version < row.stepVersion() || version > row.version()) {
            throw DomainException.conflict("STALE");
        }
        if (toLevel != null && (toLevel < 1 || toLevel >= row.level())) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "RETURN_TARGET_INVALID");
        }
        UUID approver = represented(actor, row).orElseThrow(() ->
                version == row.version() ? DomainException.forbidden() : DomainException.conflict("STALE"));
        UUID related = approver.equals(actor.membershipId()) ? null : approver;
        var step = steps(row).get(row.level() - 1);
        // Someone who holds several places of one step decides for all of them at once.
        var open = slots(command.tenant(), row.id()).stream().filter(slot -> !slot.decided()).toList();
        var own = open.stream().filter(slot -> approver.equals(slot.approverId())).map(Slot::taskId).toList();
        boolean ends = decision != Decision.APPROVE || step.any() || own.size() == open.size();
        int target = toLevel == null ? row.level() + 1 : toLevel;
        // The next approvers are looked up now. If someone is missing the decision still counts and the request waits.
        var next = ends && (decision == Decision.APPROVE || toLevel != null)
                ? stepAt(command.context(), row, target) : null;
        var state = engine.decide(command.context(), row.processInstanceId(), own, actor.membershipId(), approver,
                toLevel == null ? ApprovalEngine.Decision.valueOf(decision.name()) : ApprovalEngine.Decision.SEND_BACK,
                next);
        int level = ends && state.phase() == ApprovalEngine.Phase.APPROVAL ? target : row.level();
        store(command.context(), row, status(state), row.round(), level, state, ends);
        if (ends && decision == Decision.APPROVE) {
            inform(command.context(), row.id(), row.requesterId(), informs(row), row.level());
        }
        event(command, version, kind, toLevel, related, why);
        audit(actor, switch (kind) {
            case RETURNED -> AuditLog.Action.REQUEST_RETURNED;
            case SENT_BACK -> AuditLog.Action.REQUEST_SENT_BACK;
            case REJECTED -> AuditLog.Action.REQUEST_REJECTED;
            default -> AuditLog.Action.REQUEST_APPROVED;
        }, row.id(), row.requestType(), row.number(), row.level() + "/" + row.levels()
                + (toLevel == null ? "" : "," + toLevel), related);
    }

    /** While nobody has decided in the current round, or while the request is back with the requester (OPEN-02). */
    @Transactional
    public void withdraw(UUID accountId, UUID workspaceId, UUID requestId, int version) {
        var command = lock(accountId, workspaceId, requestId);
        var row = command.row();
        requireRequester(command);
        if (replayed(command, version, Kind.WITHDRAWN, null, null, null)) {
            return;
        }
        requireCurrent(row, version, null);
        if (!withdrawable(command.tenant(), row)) {
            throw DomainException.conflict("NOT_WITHDRAWABLE");
        }
        engine.withdraw(command.context(), row.processInstanceId());
        store(command.context(), row, Status.WITHDRAWN, row.round(), row.level(), null, true);
        event(command, version, Kind.WITHDRAWN, null, null, null);
        audit(command.actor(), AuditLog.Action.REQUEST_WITHDRAWN, row.id(), row.requestType(), row.number(), null,
                null);
    }

    /**
     * Starts a new round at the first step. A route of null keeps the steps the request was first sent with. The
     * caller stores the revised data for the returned round.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public Applied resubmit(UUID accountId, UUID workspaceId, UUID requestId, RequestType type, int version,
            Route route) {
        var command = lock(accountId, workspaceId, requestId);
        var row = command.row();
        if (!row.requestType().equals(type)) {
            throw DomainException.notFound();
        }
        requireRequester(command);
        if (replayed(command, version, Kind.SUBMITTED, null, null, null)) {
            return new Applied(row.id(), row.round(), true);
        }
        requireCurrent(row, version, Status.RETURNED);
        var steps = route == null ? steps(row) : route.steps();
        var informs = route == null ? informs(row) : route.informs();
        var first = requireRoute(command.context(), row.requesterId(), steps);
        var state = engine.resubmit(command.context(), row.processInstanceId(), row.requesterId(), first,
                steps.size());
        jdbc.sql("""
                update approval_request set steps = cast(:steps as jsonb), informs = cast(:informs as jsonb),
                    levels = :levels, level = 1
                where tenant_id = :tenant and id = :id
                """).param("steps", json.writeValueAsString(steps)).param("informs", json.writeValueAsString(informs))
                .param("levels", steps.size())
                .param("tenant", command.tenant()).param("id", row.id()).update();
        int round = row.round() + 1;
        store(command.context(), row, status(state), round, 1, state, true);
        inform(command.context(), row.id(), row.requesterId(), informs, 0);
        event(command.tenant(), row.id(), version, row.version() + 1, round, 1, Kind.SUBMITTED, null,
                row.requesterId(), null, null);
        audit(command.actor(), AuditLog.Action.REQUEST_RESUBMITTED, row.id(), row.requestType(), row.number(), null,
                null);
        return new Applied(row.id(), round, false);
    }

    /** Looks missing approvers up again after the organization was corrected. It does not let anyone pick a person. */
    @Transactional
    public void reroute(UUID accountId, UUID workspaceId, UUID requestId, int version) {
        memberships.resolve(accountId, workspaceId).require(Permission.REQUEST_UNBLOCK);
        var command = lock(accountId, workspaceId, requestId, true);
        var actor = command.actor().require(Permission.REQUEST_UNBLOCK);
        var row = command.row();
        if (replayed(command, version, Kind.REROUTED, null, null, null)) {
            return;
        }
        requireCurrent(row, version, Status.PENDING);
        var step = steps(row).get(row.level() - 1);
        var slots = slots(command.tenant(), row.id());
        if (!blocked(step.any(), slots)) {
            throw DomainException.conflict("NOT_BLOCKED");
        }
        var found = new HashMap<String, UUID>();
        // The number of places was settled when the step began, so a group fills the ones there are.
        var group = step.group() ? approvers(command.context(), row.requesterId(), step).iterator() : null;
        for (var slot : slots) {
            if (slot.decided() || slot.active()) {
                continue;
            }
            var approver = group == null
                    ? approver(command.context(), row.requesterId(), step.approvers().get(slot.slot()))
                    : group.hasNext() ? Optional.ofNullable(group.next()) : Optional.<UUID>empty();
            approver.ifPresent(member -> found.put(slot.taskId(), member));
        }
        if (found.isEmpty()) {
            throw DomainException.conflict("NO_APPROVER");
        }
        var state = engine.assign(command.context(), row.processInstanceId(), found);
        store(command.context(), row, Status.PENDING, row.round(), row.level(), state, false);
        event(command, version, Kind.REROUTED, null, null, null);
        audit(actor, AuditLog.Action.REQUEST_REROUTED, row.id(), row.requestType(), row.number(),
                row.level() + "/" + row.levels(), null);
    }

    /**
     * An administrator names another approver for one place in the current step. The right to move a request is not a
     * right to decide on it: nobody moves their own request or moves one to themselves.
     */
    @Transactional
    public void reassign(UUID accountId, UUID workspaceId, UUID requestId, int version, int slot,
            UUID approverId, String reason) {
        memberships.resolve(accountId, workspaceId).require(Permission.REQUEST_UNBLOCK);
        if (reason == null || reason.isBlank()) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "REASON_REQUIRED");
        }
        String why = reason.strip();
        var command = lock(accountId, workspaceId, requestId, true);
        var actor = command.actor().require(Permission.REQUEST_UNBLOCK);
        var row = command.row();
        if (replayed(command, version, Kind.REASSIGNED, why, approverId, null)) {
            return;
        }
        if (command.byRequester()) {
            throw DomainException.conflict("OWN_REQUEST");
        }
        requireCurrent(row, version, Status.PENDING);
        if (approverId.equals(actor.membershipId())) {
            throw DomainException.conflict("SELF_ASSIGN");
        }
        if (approverId.equals(row.requesterId())) {
            throw DomainException.conflict("REQUESTER_ASSIGN");
        }
        assignments.requireActiveMember(command.tenant(), approverId);
        var slots = slots(command.tenant(), row.id());
        // One person must not be made to give two of the consents a step asks for.
        if (slots.stream().anyMatch(other -> approverId.equals(other.approverId()))) {
            throw DomainException.conflict("SAME_APPROVER");
        }
        var place = slots.stream().filter(candidate -> candidate.slot() == slot && !candidate.decided()).findFirst()
                .orElseThrow(() -> DomainException.conflict("STALE"));
        var state = engine.assign(command.context(), row.processInstanceId(), Map.of(place.taskId(), approverId));
        store(command.context(), row, Status.PENDING, row.round(), row.level(), state, false);
        event(command, version, Kind.REASSIGNED, null, approverId, why);
        audit(actor, AuditLog.Action.REQUEST_REASSIGNED, row.id(), row.requestType(), row.number(),
                row.level() + "/" + row.levels(), approverId);
    }

    /**
     * Reminds the approvers of one request whose time is nearly or completely up. Where the step says so, the manager
     * of a late approver takes over their place with a deadline of their own. If there is no one left above, the
     * administrators are told. The system never decides.
     */
    @Transactional
    void enforceDeadlines(TenantContext context, UUID requestId) {
        UUID tenant = TenantContext.require(context).tenantId();
        // Somebody is working on it right now. The next run looks at what is left.
        var found = find(tenant, requestId, " for update skip locked").filter(row -> row.status() == Status.PENDING);
        if (found.isEmpty()) {
            return;
        }
        var row = found.get();
        record Expired(int slot, UUID approverId, String taskId, boolean late) {}
        var expired = jdbc.sql("""
                update approval_slot set remind_at = null, overdue = overdue or due_at <= now()
                where tenant_id = :tenant and request_id = :id and not decided
                    and (remind_at <= now() or (due_at <= now() and not overdue))
                returning slot, approver_id, task_id, due_at <= now() as late
                """).param("tenant", tenant).param("id", requestId).query(Expired.class).list().stream()
                .sorted(Comparator.comparingInt(Expired::slot)).toList();
        var deadline = steps(row).get(row.level() - 1).deadline();
        var late = new ArrayList<UUID>();
        boolean unattended = false;
        for (var place : expired) {
            if (!place.late()) {
                continue;
            }
            var superior = deadline == null || !deadline.escalate() ? Optional.<UUID>empty()
                    : superior(context, row, place.approverId());
            if (superior.isEmpty()) {
                late.add(place.approverId());
                unattended |= deadline != null && deadline.escalate();
                continue;
            }
            var state = engine.assign(context, row.processInstanceId(), Map.of(place.taskId(), superior.get()));
            store(context, row, Status.PENDING, row.round(), row.level(), state, false);
            event(tenant, row.id(), row.version(), row.version() + 1, row.round(), row.level(), Kind.ESCALATED, null,
                    place.approverId(), superior.get(), null);
            audit.record(tenant, null, AuditLog.Action.REQUEST_ESCALATED, row.id(), row.requestType() + ","
                    + row.number() + "," + row.level() + "/" + row.levels(), superior.get());
            row = find(tenant, requestId, "").orElseThrow();
        }
        notifications.remind(context, row.id(), row.requestType(), row.requesterId(),
                expired.stream().filter(place -> !place.late()).map(Expired::approverId).toList(), late, unattended);
    }

    /** The nearest manager above who is neither the requester nor already part of the step. */
    private Optional<UUID> superior(TenantContext context, Row row, UUID approver) {
        var taken = slots(context.tenantId(), row.id()).stream().map(Slot::approverId)
                .collect(Collectors.toCollection(HashSet::new));
        taken.add(row.requesterId());
        var visited = new HashSet<UUID>();
        var member = approver;
        while (visited.add(member)) {
            var manager = assignments.resolveManager(context, member, BusinessDate.today());
            if (manager.isEmpty() || !taken.contains(manager.get())) {
                return manager;
            }
            member = manager.get();
        }
        return Optional.empty();
    }

    /** Includes the work of everyone who delegated to the caller, except the caller's own requests. */
    @Transactional(readOnly = true)
    public PageResult<Summary> inbox(UUID accountId, UUID workspaceId, int page) {
        var actor = memberships.resolve(accountId, workspaceId);
        return list(actor, """
                r.status = 'PENDING' and r.requester_id <> :member and exists (select 1 from approval_slot s
                    where s.tenant_id = r.tenant_id and s.request_id = r.id and not s.decided
                        and (s.approver_id = :member or (r.request_type, s.approver_id) in (:approvers)))
                """, "d.due_at nulls last, r.updated_at, r.id", page);
    }

    /** What the caller was told about, whether or not they also decided on it. */
    @Transactional(readOnly = true)
    public PageResult<Summary> informed(UUID accountId, UUID workspaceId, int page) {
        var actor = memberships.resolve(accountId, workspaceId);
        return list(actor, """
                exists (select 1 from approval_viewer v
                    where v.tenant_id = r.tenant_id and v.request_id = r.id and v.member_id = :member)
                """, "r.updated_at desc, r.id", page);
    }

    @Transactional(readOnly = true)
    public PageResult<Summary> mine(UUID accountId, UUID workspaceId, int page) {
        var actor = memberships.resolve(accountId, workspaceId);
        return list(actor, "r.requester_id = :member", "r.created_at desc, r.id", page);
    }

    /** Requests of the people the caller's permission counts for, newest first. It does not open the requests. */
    @Transactional(readOnly = true)
    public PageResult<Overview> overview(UUID accountId, UUID workspaceId, int page) {
        var actor = memberships.resolve(accountId, workspaceId);
        var people = reach.require(actor, Permission.REQUEST_SUMMARY_READ);
        UUID tenant = actor.context().tenantId();
        String where = "where r.tenant_id = :tenant and " + Reach.condition("r.requester_id");
        var items = people.bind(jdbc.sql("""
                select r.id, r.request_type, r.number, r.status, a.display_name as requester,
                       (select d.name from assignment s
                           left join department d on d.tenant_id = s.tenant_id and d.id = s.department_id
                           where s.tenant_id = r.tenant_id and s.membership_id = r.requester_id
                               and s.replaced_at is null and s.valid_from <= :date
                           order by s.valid_from desc limit 1) as department,
                       r.created_at
                from approval_request r
                join membership m on m.tenant_id = r.tenant_id and m.id = r.requester_id
                join user_account a on a.id = m.account_id
                """ + where + "order by r.created_at desc, r.id limit :limit offset :offset"))
                .param("tenant", tenant).param("limit", PageResult.SIZE).param("offset", PageResult.offset(page))
                .query(Overview.class).list();
        long total = people.bind(jdbc.sql("select count(*) from approval_request r " + where)).param("tenant", tenant)
                .query(Long.class).single();
        return PageResult.of(items, page, total);
    }

    /** Whether the member already sent something under this client key. */
    @Transactional(readOnly = true)
    public boolean submitted(WorkspaceActor actor, UUID clientKey) {
        return jdbc.sql("""
                select exists (select 1 from approval_request
                    where tenant_id = :tenant and requester_id = :member and client_key = :key)
                """).param("tenant", actor.context().tenantId()).param("member", actor.membershipId())
                .param("key", clientKey).query(Boolean.class).single();
    }

    /**
     * For the requester, the current approvers with delegates, everyone who decided on it or was represented, and those
     * it was shared with.
     * Others cannot tell that it exists.
     */
    @Transactional(readOnly = true)
    public Detail detail(UUID accountId, UUID workspaceId, UUID requestId) {
        var actor = memberships.resolve(accountId, workspaceId);
        UUID tenant = actor.context().tenantId();
        var row = find(tenant, requestId, "").filter(found -> visible(actor, found))
                .orElseThrow(DomainException::notFound);
        var summary = jdbc.sql(SUMMARY + "where r.tenant_id = :tenant and r.id = :id")
                .param("tenant", tenant).param("id", requestId).param("member", actor.membershipId())
                .param("approvers", delegations.approverPairs(actor.context(), actor.membershipId()))
                .query(Summary.class).single();
        var events = jdbc.sql("""
                select e.kind, e.round, e.level, e.target_level, a.display_name as actor,
                       ra.display_name as related, e.reason,
                       e.occurred_at
                from approval_event e
                join membership m on m.tenant_id = e.tenant_id and m.id = e.actor_id
                join user_account a on a.id = m.account_id
                left join membership rm on rm.tenant_id = e.tenant_id and rm.id = e.related_id
                left join user_account ra on ra.id = rm.account_id
                where e.tenant_id = :tenant and e.request_id = :id order by e.version
                """).param("tenant", tenant).param("id", requestId).query(Event.class).list();
        boolean requester = actor.membershipId().equals(row.requesterId());
        var steps = steps(row);
        var step = steps.get(row.level() - 1);
        boolean pending = row.status() == Status.PENDING;
        return new Detail(row.id(), row.requestType(), row.number(), row.status(), row.version(),
                summary.requester(), row.round(), row.level(), row.levels(), pending ? step.mode() : null,
                summary.approver(), pending && blocked(step.any(), slots(tenant, row.id())), summary.dueAt(),
                summary.overdue(), row.updatedAt(), viewers(tenant, row.id()),
                steps.stream().map(RouteStep::name).toList(),
                represented(actor, row).isPresent(), summary.onBehalfOf(),
                requester && withdrawable(tenant, row), requester && row.status() == Status.RETURNED, events);
    }

    /** What the requester can expect before sending. */
    @Transactional(readOnly = true)
    public List<Step> preview(UUID accountId, UUID workspaceId, List<RouteStep> route) {
        var actor = memberships.resolve(accountId, workspaceId);
        var steps = new ArrayList<Step>();
        for (var step : route) {
            steps.add(new Step(steps.size() + 1, names(actor.context(), actor.membershipId(), step).getFirst()));
        }
        return steps;
    }

    /**
     * Who would hold each place of a step today, for a requester the caller may ask about. Null where nobody can be
     * found.
     */
    @Transactional(readOnly = true)
    public List<String> names(TenantContext context, UUID requester, RouteStep step) {
        return approvers(context, requester, step).stream()
                .map(id -> id == null ? null : name(context.tenantId(), id)).toList();
    }

    /** Who would be told, by name. The requester knows already. */
    @Transactional(readOnly = true)
    public List<String> recipients(TenantContext context, UUID requester, RouteStep.Approver place) {
        return find(context, requester, place, false).stream().map(id -> name(context.tenantId(), id)).toList();
    }

    /** At most four names, then how many more there are. */
    public static String shortened(List<String> names) {
        return String.join(", ", names.subList(0, Math.min(4, names.size())))
                + (names.size() > 4 ? " và " + (names.size() - 4) + " người khác" : "");
    }

    /** Requests nobody can decide come first, then the ones past their deadline, then those that wait longest. */
    @Transactional(readOnly = true)
    public PageResult<Pending> pending(UUID accountId, UUID workspaceId, int page) {
        var actor = memberships.resolve(accountId, workspaceId).require(Permission.REQUEST_UNBLOCK);
        UUID tenant = actor.context().tenantId();
        record Waiting(UUID id, RequestType requestType, int number, int version, String requester, int level,
                int levels, RouteStep.Mode mode, boolean blocked, boolean own, OffsetDateTime dueAt, boolean overdue,
                OffsetDateTime updatedAt) {}
        var rows = jdbc.sql("""
                select r.id, r.request_type, r.number, r.version, requester.display_name as requester, r.level,
                       r.levels, r.steps -> (r.level - 1) ->> 'mode' as mode, o.blocked,
                       r.requester_id = :member as own, o.due_at, coalesce(o.due_at <= now(), false) as overdue,
                       r.updated_at
                from approval_request r
                join membership rm on rm.tenant_id = r.tenant_id and rm.id = r.requester_id
                join user_account requester on requester.id = rm.account_id
                cross join lateral (
                    select case when r.steps -> (r.level - 1) ->> 'mode' = 'ANY'
                        then not bool_or(m.status is not distinct from 'ACTIVE')
                        else bool_or(m.status is distinct from 'ACTIVE') end as blocked, min(s.due_at) as due_at
                    from approval_slot s left join membership m on m.tenant_id = s.tenant_id and m.id = s.approver_id
                    where s.tenant_id = r.tenant_id and s.request_id = r.id and not s.decided) o
                where r.tenant_id = :tenant and r.status = 'PENDING'
                order by o.blocked desc, coalesce(o.due_at <= now(), false) desc, r.updated_at, r.id
                limit :limit offset :offset
                """).param("tenant", tenant).param("member", actor.membershipId()).param("limit", PageResult.SIZE)
                .param("offset", PageResult.offset(page)).query(Waiting.class).list();
        var places = places(tenant, rows.stream().map(Waiting::id).toList());
        var items = rows.stream().map(row -> new Pending(row.id(), row.requestType(), row.number(), row.version(),
                row.requester(), row.level(), row.levels(), row.mode(), places.get(row.id()), row.blocked(), row.own(),
                row.dueAt(), row.overdue(), row.updatedAt())).toList();
        long total = jdbc.sql("select count(*) from approval_request where tenant_id = :tenant and status = 'PENDING'")
                .param("tenant", tenant).query(Long.class).single();
        return PageResult.of(items, page, total);
    }

    /** One entry per slot, null where nobody can be found. */
    private List<UUID> approvers(TenantContext context, UUID requester, RouteStep step) {
        if (step.group()) {
            var group = find(context, requester, step.approvers().getFirst(), true);
            return group.isEmpty() ? Collections.singletonList(null) : group;
        }
        return step.approvers().stream().map(place -> approver(context, requester, place).orElse(null)).toList();
    }

    /** Beyond the last step nobody is looked up. The engine ends the request there. */
    private ApprovalEngine.Step stepAt(TenantContext context, Row row, int level) {
        if (level > row.levels()) {
            return new ApprovalEngine.Step(level, List.of(), false);
        }
        var step = steps(row).get(level - 1);
        return new ApprovalEngine.Step(level, approvers(context, row.requesterId(), step), step.any());
    }

    /**
     * As the organization stands today (OPEN-09). The same person can appear at several steps but never for their
     * own request.
     */
    private Optional<UUID> approver(TenantContext context, UUID requester, RouteStep.Approver place) {
        return find(context, requester, place, true).stream().findFirst();
    }

    /** Several people only for a group. {@code standIn} is for decisions. Nobody is informed in place of another. */
    private List<UUID> find(TenantContext context, UUID requester, RouteStep.Approver place, boolean standIn) {
        var today = BusinessDate.today();
        return switch (place.kind()) {
            case MANAGER -> manager(context, requester, place.level()).stream().toList();
            case DEPARTMENT_HEAD -> responsibles.departmentHead(context, requester, today, standIn).stream().toList();
            case POSITION -> responsibles.positionHolder(context, requester, place.positionId(), today, standIn)
                    .stream().toList();
            case PERSON -> responsibles.person(context, requester, place.memberId(), today, standIn).stream().toList();
            case HEAD_OF -> responsibles.headOf(context, requester, place.departmentId(), today, standIn).stream()
                    .toList();
            case GROUP -> responsibles.group(context, requester, place.departmentId(), place.positionId(), today,
                    standIn);
        };
    }

    /** The n-th active manager above the requester. */
    private Optional<UUID> manager(TenantContext context, UUID requester, int level) {
        var today = BusinessDate.today();
        UUID member = requester;
        for (int step = 1; step <= level; step++) {
            var manager = assignments.resolveManager(context, member, today);
            if (manager.isEmpty() || manager.get().equals(requester)) {
                return Optional.empty();
            }
            member = manager.get();
        }
        return Optional.of(member);
    }

    /** Every step needs enough approvers today. Returns the first step. */
    private ApprovalEngine.Step requireRoute(TenantContext context, UUID requester, List<RouteStep> steps) {
        var people = steps.stream().map(step -> approvers(context, requester, step)).toList();
        for (int index = 0; index < steps.size(); index++) {
            if (!enough(steps.get(index), people.get(index))) {
                throw DomainException.conflict("NO_APPROVER");
            }
        }
        return new ApprovalEngine.Step(1, people.getFirst(), steps.getFirst().any());
    }

    /** One person is enough where any of them can decide. */
    public static boolean enough(RouteStep step, List<?> approvers) {
        return step.any() ? approvers.stream().anyMatch(Objects::nonNull)
                : approvers.stream().allMatch(Objects::nonNull);
    }

    private List<RouteStep> steps(Row row) {
        return parse(row.steps());
    }

    private List<RouteStep> parse(String steps) {
        return json.readValue(steps, new TypeReference<>() {});
    }

    private List<Route.Inform> informs(Row row) {
        return json.readValue(row.informs(), new TypeReference<>() {});
    }

    private Command lock(UUID accountId, UUID workspaceId, UUID requestId) {
        return lock(accountId, workspaceId, requestId, false);
    }

    private Command lock(UUID accountId, UUID workspaceId, UUID requestId, boolean administrator) {
        var before = memberships.resolve(accountId, workspaceId);
        UUID tenant = before.context().tenantId();
        // Checked before locking too, so nobody can hold the lock of a request they cannot see.
        find(tenant, requestId, "").filter(row -> administrator || visible(before, row))
                .orElseThrow(DomainException::notFound);
        var row = find(tenant, requestId, " for update").orElseThrow(DomainException::notFound);
        var actor = memberships.resolve(accountId, workspaceId);
        if (!administrator && !visible(actor, row)) {
            throw DomainException.notFound();
        }
        return new Command(actor, row);
    }

    private Optional<Row> find(UUID tenant, UUID requestId, String suffix) {
        return jdbc.sql("""
                select id, request_type, number, requester_id, levels, steps, informs, status, round, level, version,
                       step_version, process_instance_id, updated_at
                from approval_request where tenant_id = :tenant and id = :id""" + suffix)
                .param("tenant", tenant).param("id", requestId).query(Row.class).optional();
    }

    private boolean visible(WorkspaceActor actor, Row row) {
        UUID member = actor.membershipId();
        return member.equals(row.requesterId()) || represented(actor, row).isPresent()
                || jdbc.sql("""
                select exists (select 1 from approval_event
                    where tenant_id = :tenant and request_id = :id and :member in (actor_id, related_id)
                        and kind in ('APPROVED', 'RETURNED', 'SENT_BACK', 'REJECTED'))
                    or exists (select 1 from approval_viewer
                    where tenant_id = :tenant and request_id = :id and member_id = :member)
                """).param("tenant", actor.context().tenantId()).param("id", row.id()).param("member", member)
                .query(Boolean.class).single();
    }

    /**
     * The approver whose open place the caller can decide for now: their own first, then the first one who delegated to
     * them. Someone who stands in for several people decides once for each. Never for an own request.
     */
    private Optional<UUID> represented(WorkspaceActor actor, Row row) {
        UUID member = actor.membershipId();
        if (row.status() != Status.PENDING || member.equals(row.requesterId())) {
            return Optional.empty();
        }
        var open = slots(actor.context().tenantId(), row.id()).stream()
                .filter(slot -> !slot.decided() && slot.approverId() != null).map(Slot::approverId).toList();
        if (open.contains(member)) {
            return Optional.of(member);
        }
        return open.stream().filter(approver -> delegations.canActFor(actor.context(), member, approver,
                row.requestType(), BusinessDate.today())).findFirst();
    }

    private List<Slot> slots(UUID tenant, UUID requestId) {
        return jdbc.sql("""
                select s.slot, s.approver_id, coalesce(m.status = 'ACTIVE', false) as active, s.decided, s.task_id
                from approval_slot s left join membership m on m.tenant_id = s.tenant_id and m.id = s.approver_id
                where s.tenant_id = :tenant and s.request_id = :id order by s.slot
                """).param("tenant", tenant).param("id", requestId).query(Slot.class).list();
    }

    private List<String> viewers(UUID tenant, UUID requestId) {
        return jdbc.sql("""
                select a.display_name from approval_viewer v
                join membership m on m.tenant_id = v.tenant_id and m.id = v.member_id and m.status = 'ACTIVE'
                join user_account a on a.id = m.account_id
                where v.tenant_id = :tenant and v.request_id = :id order by a.display_name, m.id
                """).param("tenant", tenant).param("id", requestId).query(String.class).list();
    }

    private Map<UUID, List<Place>> places(UUID tenant, List<UUID> requestIds) {
        record Named(UUID requestId, int slot, String approver, boolean active, boolean decided) {}
        if (requestIds.isEmpty()) {
            return Map.of();
        }
        return jdbc.sql("""
                select s.request_id, s.slot, a.display_name as approver,
                       coalesce(m.status = 'ACTIVE', false) as active, s.decided
                from approval_slot s left join membership m on m.tenant_id = s.tenant_id and m.id = s.approver_id
                left join user_account a on a.id = m.account_id
                where s.tenant_id = :tenant and s.request_id in (:ids) order by s.slot
                """).param("tenant", tenant).param("ids", requestIds).query(Named.class).list().stream()
                .collect(Collectors.groupingBy(Named::requestId, Collectors.mapping(
                        row -> new Place(row.slot(), row.approver(), row.active(), row.decided()),
                        Collectors.toList())));
    }

    /** The people who are left cannot complete the step. */
    private static boolean blocked(boolean any, List<Slot> slots) {
        var open = slots.stream().filter(slot -> !slot.decided()).toList();
        return any ? open.stream().noneMatch(Slot::active) : !open.stream().allMatch(Slot::active);
    }

    /** The answer to an earlier identical command got lost and the client sent it again. */
    private boolean replayed(Command command, int version, Kind kind, String reason, UUID assigned, Integer toLevel) {
        record Stored(UUID relatedId, Integer targetLevel, String reason) {}
        return command.row().version() > version && jdbc.sql("""
                select related_id, target_level, reason from approval_event
                where tenant_id = :tenant and request_id = :id and based_on = :version and actor_id = :member
                    and kind = :kind
                """).param("tenant", command.tenant()).param("id", command.row().id()).param("version", version)
                .param("member", command.actor().membershipId()).param("kind", kind.name()).query(Stored.class).list()
                .stream().anyMatch(stored -> Objects.equals(stored.reason(), reason)
                        && Objects.equals(stored.targetLevel(), toLevel)
                        && (kind != Kind.REASSIGNED || stored.relatedId().equals(assigned)));
    }

    private static void requireRequester(Command command) {
        if (!command.byRequester()) {
            throw DomainException.forbidden();
        }
    }

    private static void requireCurrent(Row row, int version, Status status) {
        if (row.version() != version || (status != null && row.status() != status)) {
            throw DomainException.conflict("STALE");
        }
    }

    /** Nobody has decided in this round, not even one of several approvers. */
    private boolean withdrawable(UUID tenant, Row row) {
        return row.status() == Status.RETURNED || (row.status() == Status.PENDING && !jdbc.sql("""
                select exists (select 1 from approval_event where tenant_id = :tenant and request_id = :id
                    and round = :round and kind in ('APPROVED', 'SENT_BACK'))
                """).param("tenant", tenant).param("id", row.id()).param("round", row.round())
                .query(Boolean.class).single());
    }

    private static Status status(ApprovalEngine.State state) {
        return switch (state.phase()) {
            case APPROVAL -> Status.PENDING;
            case REVISION -> Status.RETURNED;
            case APPROVED -> Status.APPROVED;
            case REJECTED -> Status.REJECTED;
        };
    }

    /** {@code moved} means that the step ended. Otherwise only the places within it changed. */
    private void store(TenantContext context, Row row, Status status, int round, int level, ApprovalEngine.State state,
            boolean moved) {
        UUID tenant = context.tenantId();
        UUID id = row.id();
        var steps = jdbc.sql("""
                update approval_request set status = :status, round = :round, level = :level, version = version + 1,
                    step_version = case when :moved then version + 1 else step_version end, updated_at = now()
                where tenant_id = :tenant and id = :id returning steps
                """).param("status", status.name()).param("round", round).param("level", level).param("moved", moved)
                .param("tenant", tenant).param("id", id).query(String.class).single();
        var step = parse(steps).get(level - 1);
        if (moved) {
            jdbc.sql("delete from approval_slot where tenant_id = :tenant and request_id = :id")
                    .param("tenant", tenant).param("id", id).update();
            if (status == Status.PENDING) {
                startStep(context, id, row.requesterId(), state, step);
            }
        } else {
            jdbc.sql("""
                    update approval_slot set decided = true
                    where tenant_id = :tenant and request_id = :id and task_id not in (:open)
                    """).param("tenant", tenant).param("id", id)
                    .param("open", state.tasks().stream().map(ApprovalEngine.Task::id).toList()).update();
            // Whoever takes over a place gets the full time.
            var due = due(context, step);
            for (var task : state.tasks()) {
                jdbc.sql("""
                        update approval_slot set approver_id = :approver, remind_at = :remindAt, due_at = :dueAt,
                            overdue = false
                        where tenant_id = :tenant and request_id = :id and slot = :slot
                            and approver_id is distinct from :approver
                        """).param("approver", task.assignee()).param("remindAt", due.remindAt())
                        .param("dueAt", due.dueAt()).param("tenant", tenant).param("id", id)
                        .param("slot", task.slot()).update();
            }
        }
        notify(context, id, row.requestType(), row.requesterId(), status, step.any(), moved);
    }

    private void startStep(TenantContext context, UUID requestId, UUID requester, ApprovalEngine.State state,
            RouteStep step) {
        var due = due(context, step);
        for (var task : state.tasks()) {
            // The time of a vacant place starts when somebody is found for it.
            boolean vacant = task.assignee() == null;
            jdbc.sql("""
                    insert into approval_slot (tenant_id, request_id, slot, requester_id, approver_id, task_id,
                        remind_at, due_at)
                    values (:tenant, :id, :slot, :requester, :approver, :task, :remindAt, :dueAt)
                    """).param("tenant", context.tenantId()).param("id", requestId).param("slot", task.slot())
                    .param("requester", requester).param("approver", task.assignee()).param("task", task.id())
                    .param("remindAt", vacant ? null : due.remindAt()).param("dueAt", vacant ? null : due.dueAt())
                    .update();
        }
    }

    private Due due(TenantContext context, RouteStep step) {
        var deadline = step.deadline();
        if (deadline == null) {
            return new Due(null, null);
        }
        var now = OffsetDateTime.now();
        return new Due(deadline.remindBefore() == null ? null : workingTime.after(context, now, deadline.unit(),
                deadline.amount() - deadline.remindBefore()),
                workingTime.after(context, now, deadline.unit(), deadline.amount()));
    }

    /** Lets people read the request once {@code after} steps are approved. They keep that right. */
    private void inform(TenantContext context, UUID requestId, UUID requester, List<Route.Inform> informs, int after) {
        var people = informs.stream().filter(inform -> inform.after() == after)
                .flatMap(inform -> inform.people().stream())
                .flatMap(place -> find(context, requester, place, false).stream()).distinct()
                .filter(member -> jdbc.sql("""
                        insert into approval_viewer (tenant_id, request_id, member_id) values (:tenant, :id, :member)
                        on conflict do nothing
                        """).param("tenant", context.tenantId()).param("id", requestId).param("member", member)
                        .update() == 1).toList();
        notifications.inform(context, requestId, people);
    }

    private void notify(TenantContext context, UUID requestId, RequestType type, UUID requester, Status status,
            boolean any, boolean moved) {
        var slots = slots(context.tenantId(), requestId);
        var waiting = slots.stream().filter(slot -> !slot.decided() && slot.active()).map(Slot::approverId).toList();
        notifications.replace(context, requestId, type, requester, status, waiting,
                status == Status.PENDING && blocked(any, slots), moved);
    }

    /** An event in the step where the command found the request. */
    private void event(Command command, int basedOn, Kind kind, Integer targetLevel, UUID related, String reason) {
        var row = command.row();
        event(command.tenant(), row.id(), basedOn, row.version() + 1, row.round(), row.level(), kind, targetLevel,
                command.actor().membershipId(), related, reason);
    }

    private void event(UUID tenant, UUID requestId, int basedOn, int version, int round, int level, Kind kind,
            Integer targetLevel, UUID actor, UUID related, String reason) {
        jdbc.sql("""
                insert into approval_event (tenant_id, request_id, based_on, version, round, level, kind, target_level,
                    actor_id, related_id, reason)
                values (:tenant, :id, :basedOn, :version, :round, :level, :kind, :target, :actor, :related, :reason)
                """).param("tenant", tenant).param("id", requestId).param("basedOn", basedOn)
                .param("version", version).param("round", round).param("level", level).param("kind", kind.name())
                .param("target", targetLevel).param("actor", actor).param("related", related)
                .param("reason", reason).update();
    }

    /** The free-text reason stays with the request. The audit log only says what happened to which number. */
    private void audit(WorkspaceActor actor, AuditLog.Action action, UUID requestId, RequestType type, int number,
            String step, UUID related) {
        audit.record(actor.context().tenantId(), actor.accountId(), action, requestId,
                type + "," + number + (step == null ? "" : "," + step), related);
    }

    private PageResult<Summary> list(WorkspaceActor actor, String condition, String order, int page) {
        UUID tenant = actor.context().tenantId();
        String where = "where r.tenant_id = :tenant and " + condition;
        var approvers = delegations.approverPairs(actor.context(), actor.membershipId());
        var items = jdbc.sql(SUMMARY + where + " order by " + order + " limit :limit offset :offset")
                .param("tenant", tenant).param("member", actor.membershipId())
                .param("approvers", approvers).param("limit", PageResult.SIZE)
                .param("offset", PageResult.offset(page)).query(Summary.class).list();
        long total = jdbc.sql("select count(*) from approval_request r " + where)
                .param("tenant", tenant).param("member", actor.membershipId())
                .param("approvers", approvers).query(Long.class).single();
        return PageResult.of(items, page, total);
    }

    private void lockRoute(UUID tenant, RequestType type) {
        jdbc.sql("""
                insert into approval_route (tenant_id, request_type) values (:tenant, :type) on conflict do nothing
                """).param("tenant", tenant).param("type", type.name()).update();
        jdbc.sql("""
                select last_number from approval_route where tenant_id = :tenant and request_type = :type for update
                """).param("tenant", tenant).param("type", type.name()).query(Integer.class).single();
    }

    private String name(UUID tenant, UUID membershipId) {
        return jdbc.sql("""
                select a.display_name from membership m join user_account a on a.id = m.account_id
                where m.tenant_id = :tenant and m.id = :id
                """).param("tenant", tenant).param("id", membershipId).query(String.class).single();
    }
}
