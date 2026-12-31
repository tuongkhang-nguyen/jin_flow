package vn.jinflow.backend.forms;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;
import vn.jinflow.backend.identity.MembershipRevoked;
import vn.jinflow.backend.identity.Memberships;
import vn.jinflow.backend.identity.Permission;
import vn.jinflow.backend.organization.Assignments;
import vn.jinflow.backend.organization.BusinessDate;
import vn.jinflow.backend.organization.RequestType;
import vn.jinflow.backend.organization.Responsibles;
import vn.jinflow.backend.shared.DomainException;
import vn.jinflow.backend.tenant.TenantContext;
import vn.jinflow.backend.workflow.Approvals;
import vn.jinflow.backend.workflow.RouteStep;

/** Answers to configured forms, on top of the shared approval core which decides who may read or act. */
@Service
public class FormRequests {
    static final int MAX_DRAFTS = 20;
    /** Characters of all answers together. */
    static final int MAX_DRAFT = 200_000;

    /** One set of answers per submission round, oldest first, all for the same release. */
    public record Filled(int release, FormDefinition definition, List<Map<String, String>> rounds) {}

    /** {@code applies} is null while the answer it depends on is missing. Without {@code ready} it cannot be sent. */
    public record PreviewStep(Boolean applies, boolean ready, List<Candidate> approvers) {}

    /**
     * The person expected today, or null. {@code position} and {@code department} name what they are looked up by. A
     * group that decides has one entry for each of its people. People to inform have one entry per place, with all the
     * names in it.
     */
    public record Candidate(String approver, String position, String department) {}

    public record Draft(UUID id, RequestType requestType, Map<String, String> data, OffsetDateTime updatedAt) {}

    private final JdbcClient jdbc;
    private final Memberships memberships;
    private final Approvals approvals;
    private final Responsibles responsibles;
    private final Assignments assignments;
    private final FormTypes types;
    private final JsonMapper json;

    FormRequests(JdbcClient jdbc, Memberships memberships, Approvals approvals, Responsibles responsibles,
            Assignments assignments, FormTypes types, JsonMapper json) {
        this.jdbc = jdbc;
        this.memberships = memberships;
        this.approvals = approvals;
        this.responsibles = responsibles;
        this.assignments = assignments;
        this.types = types;
        this.json = json;
    }

    /** The client states the release it showed. A repeated command succeeds even if that release was replaced since. */
    @Transactional
    public UUID submit(UUID accountId, UUID workspaceId, UUID clientKey, RequestType type, int release,
            Map<String, String> data) {
        var actor = memberships.resolve(accountId, workspaceId);
        UUID tenant = actor.context().tenantId();
        var definition = types.release(tenant, type, release);
        var answers = FormRules.answers(definition, data);
        var applied = approvals.submit(accountId, workspaceId, type, clientKey,
                FormRules.route(definition, place(actor.context(), actor.membershipId()), answers));
        if (!applied.replayed()) {
            types.requireCurrent(tenant, type, release);
        }
        store(tenant, applied, type, release, answers, "KEY_REUSED");
        // A draft is sent under its own ID.
        deleteDraft(accountId, workspaceId, clientKey);
        return applied.id();
    }

    /**
     * Keeps the release of the first round. Conditions are evaluated again with the new answers and with where the
     * requester works now.
     */
    @Transactional
    public void resubmit(UUID accountId, UUID workspaceId, UUID requestId, int version, Map<String, String> data) {
        // Access is checked first, so nobody learns anything about a request they cannot see.
        var detail = approvals.detail(accountId, workspaceId, requestId);
        var actor = memberships.resolve(accountId, workspaceId);
        UUID tenant = actor.context().tenantId();
        int release = jdbc.sql("""
                select release from form_request where tenant_id = :tenant and request_id = :id and round = 1
                """).param("tenant", tenant).param("id", requestId).query(Integer.class).optional()
                .orElseThrow(DomainException::notFound);
        var definition = types.release(tenant, detail.requestType(), release);
        var answers = FormRules.answers(definition, data);
        var applied = approvals.resubmit(accountId, workspaceId, requestId, detail.requestType(), version,
                FormRules.route(definition, place(actor.context(), actor.membershipId()), answers));
        store(tenant, applied, detail.requestType(), release, answers, "STALE");
    }

    /** Who would approve for the caller, one entry per configured step. Incomplete answers are fine. */
    @Transactional(readOnly = true)
    public List<PreviewStep> preview(UUID accountId, UUID workspaceId, RequestType type, int release,
            Map<String, String> data) {
        var actor = memberships.resolve(accountId, workspaceId);
        return expect(actor.context(), actor.membershipId(),
                types.release(actor.context().tenantId(), type, release), data);
    }

    /**
     * What would happen if the member sent these answers under a definition that need not be saved. Nothing is stored
     * and nobody is notified. It shows who is responsible for that member, so it needs both permissions.
     */
    @Transactional(readOnly = true)
    public List<PreviewStep> simulate(UUID accountId, UUID workspaceId, UUID memberId, FormDefinition definition,
            Map<String, String> data) {
        var actor = memberships.resolve(accountId, workspaceId).require(Permission.REQUEST_TYPE_MANAGE)
                .require(Permission.ORGANIZATION_READ);
        assignments.requireActiveMember(actor.context().tenantId(), memberId);
        types.requirePublishable(actor.context().tenantId(), definition);
        return expect(actor.context(), memberId, definition, data);
    }

    private List<PreviewStep> expect(TenantContext context, UUID requester, FormDefinition definition,
            Map<String, String> data) {
        var steps = new ArrayList<PreviewStep>();
        for (var planned : FormRules.plan(definition, place(context, requester), data)) {
            var places = planned.step().people();
            var candidates = new ArrayList<Candidate>();
            if (planned.step().informing()) {
                for (var place : places) {
                    var names = approvals.recipients(context, requester, place);
                    candidates.add(candidate(context, place, names.isEmpty() ? null : Approvals.shortened(names)));
                }
                // Nobody to tell does not stop a request.
                steps.add(new PreviewStep(planned.applies().orElse(null), true, candidates));
                continue;
            }
            var route = planned.step().route();
            var names = approvals.names(context, requester, route);
            for (String name : names) {
                candidates.add(candidate(context, places.get(Math.min(candidates.size(), places.size() - 1)), name));
            }
            steps.add(new PreviewStep(planned.applies().orElse(null), Approvals.enough(route, names), candidates));
        }
        return steps;
    }

    private Candidate candidate(TenantContext context, RouteStep.Approver place, String name) {
        return new Candidate(name, responsibles.positionName(context, place.positionId()),
                responsibles.departmentName(context, place.departmentId()));
    }

    private Responsibles.Place place(TenantContext context, UUID requester) {
        return responsibles.place(context, requester, BusinessDate.today());
    }

    /** Empty for the built-in type. The caller has checked access to the request. */
    @Transactional(readOnly = true)
    public Optional<Filled> filled(UUID tenant, UUID requestId) {
        record Row(String code, int release, String data) {}
        var rows = jdbc.sql("""
                select code, release, data::text as data from form_request
                where tenant_id = :tenant and request_id = :id order by round
                """).param("tenant", tenant).param("id", requestId).query(Row.class).list();
        if (rows.isEmpty()) {
            return Optional.empty();
        }
        var first = rows.getFirst();
        return Optional.of(new Filled(first.release(),
                types.release(tenant, new RequestType(first.code()), first.release()),
                rows.stream().map(row -> read(row.data())).toList()));
    }

    @Transactional(readOnly = true)
    public List<Draft> drafts(UUID accountId, UUID workspaceId) {
        var actor = memberships.resolve(accountId, workspaceId);
        record Row(UUID id, RequestType code, String data, OffsetDateTime updatedAt) {}
        return jdbc.sql("""
                select id, code, data::text as data, updated_at from form_draft
                where tenant_id = :tenant and member_id = :member order by updated_at desc, id
                """).param("tenant", actor.context().tenantId()).param("member", actor.membershipId())
                .query(Row.class).list().stream()
                .map(row -> new Draft(row.id(), row.code(), read(row.data()), row.updatedAt())).toList();
    }

    /** Unfinished answers are kept as typed. They are checked when the request is sent. */
    @Transactional
    public void saveDraft(UUID accountId, UUID workspaceId, UUID draftId, RequestType type,
            Map<String, String> data) {
        if (data.values().stream().allMatch(value -> value == null || value.isBlank())) {
            throw FormRules.invalid("DRAFT_EMPTY");
        }
        // A sent request is held to the limits of each field, a draft only to this one.
        if (data.values().stream().anyMatch(value -> value != null && value.indexOf(0) >= 0)
                || data.values().stream().filter(Objects::nonNull).mapToInt(String::length).sum() > MAX_DRAFT) {
            throw FormRules.invalid("FORM_DATA_INVALID");
        }
        var actor = memberships.resolve(accountId, workspaceId);
        UUID tenant = actor.context().tenantId();
        types.form(accountId, workspaceId, type);
        // Another tab may have sent this draft already.
        if (approvals.submitted(actor, draftId)) {
            throw DomainException.conflict("DRAFT_SENT");
        }
        int others = jdbc.sql("""
                select count(*) from form_draft where tenant_id = :tenant and member_id = :member and id <> :id
                """).param("tenant", tenant).param("member", actor.membershipId()).param("id", draftId)
                .query(Integer.class).single();
        if (others >= MAX_DRAFTS) {
            throw DomainException.conflict("DRAFT_LIMIT");
        }
        int saved = jdbc.sql("""
                insert into form_draft (tenant_id, member_id, id, code, data)
                values (:tenant, :member, :id, :code, cast(:data as jsonb))
                on conflict (tenant_id, member_id, id) do update set data = excluded.data, updated_at = now()
                    where form_draft.code = excluded.code
                """).param("tenant", tenant).param("member", actor.membershipId()).param("id", draftId)
                .param("code", type.code()).param("data", json.writeValueAsString(data)).update();
        if (saved == 0) {
            throw DomainException.conflict("KEY_REUSED");
        }
    }

    /** Also after sending. Deleting twice is harmless. */
    @Transactional
    public void deleteDraft(UUID accountId, UUID workspaceId, UUID draftId) {
        var actor = memberships.resolve(accountId, workspaceId);
        jdbc.sql("delete from form_draft where tenant_id = :tenant and member_id = :member and id = :id")
                .param("tenant", actor.context().tenantId()).param("member", actor.membershipId())
                .param("id", draftId).update();
    }

    /** Nobody else can read a draft, so there is no reason to keep it. */
    @EventListener
    public void onMembershipRevoked(MembershipRevoked event) {
        jdbc.sql("delete from form_draft where tenant_id = :tenant and member_id = :member")
                .param("tenant", event.tenantId()).param("member", event.membershipId()).update();
    }

    /** A repeated command must carry the same answers. */
    private void store(UUID tenant, Approvals.Applied applied, RequestType type, int release,
            Map<String, String> answers, String mismatch) {
        String data = json.writeValueAsString(answers);
        if (applied.replayed()) {
            boolean same = jdbc.sql("""
                    select release = :release and data = cast(:data as jsonb) from form_request
                    where tenant_id = :tenant and request_id = :id and round = :round
                    """).param("release", release).param("data", data).param("tenant", tenant)
                    .param("id", applied.id()).param("round", applied.round()).query(Boolean.class).single();
            if (!same) {
                throw DomainException.conflict(mismatch);
            }
            return;
        }
        jdbc.sql("""
                insert into form_request (tenant_id, request_id, round, code, release, data)
                values (:tenant, :id, :round, :code, :release, cast(:data as jsonb))
                """).param("tenant", tenant).param("id", applied.id()).param("round", applied.round())
                .param("code", type.code()).param("release", release).param("data", data).update();
    }

    private Map<String, String> read(String data) {
        return json.readValue(data, new TypeReference<>() {});
    }
}
