package vn.jinflow.backend.forms;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;
import vn.jinflow.backend.audit.AuditLog;
import vn.jinflow.backend.identity.Memberships;
import vn.jinflow.backend.identity.Permission;
import vn.jinflow.backend.identity.WorkspaceActor;
import vn.jinflow.backend.organization.RequestType;
import vn.jinflow.backend.organization.RequestTypes;
import vn.jinflow.backend.organization.Structure;
import vn.jinflow.backend.shared.DomainException;
import vn.jinflow.backend.workflow.RouteStep;

/** Configuration of request types (AP-07, AP-08, AP-13). Publishing freezes a copy; editing goes on in the draft. */
@Service
public class FormTypes {
    static final int MAX_TYPES = 50;

    /**
     * {@code changed} means the draft differs from what members use. {@code running} counts requests that are
     * waiting for an approver or for changes. Publication data are empty until the first release.
     */
    public record Managed(RequestType code, String name, String category, Integer release, boolean changed,
            boolean archived, int running, Instant publishedAt, String publishedBy) {}

    /** {@code people} are the names behind the persons in the definition. */
    public record Draft(RequestType code, String name, FormDefinition definition, int revision, Integer release,
            boolean changed, boolean archived, Map<UUID, String> people) {}

    /** What members fill in. */
    public record Form(RequestType code, String name, int release, FormDefinition definition) {}

    private record Row(String name, String draft, int revision, Integer release, boolean changed, boolean archived) {}

    private static final String CHANGED = """
            (f.release is null or f.draft_name <> t.name or f.draft <> (
                select r.definition from form_release r
                where r.tenant_id = f.tenant_id and r.code = f.code and r.release = f.release)) as changed
            """;

    private final JdbcClient jdbc;
    private final Memberships memberships;
    private final RequestTypes requestTypes;
    private final Structure structure;
    private final JsonMapper json;
    private final AuditLog audit;

    FormTypes(JdbcClient jdbc, Memberships memberships, RequestTypes requestTypes, Structure structure,
            JsonMapper json, AuditLog audit) {
        this.jdbc = jdbc;
        this.memberships = memberships;
        this.requestTypes = requestTypes;
        this.structure = structure;
        this.json = json;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public List<Managed> managed(UUID accountId, UUID workspaceId) {
        UUID tenant = memberships.resolve(accountId, workspaceId).require(Permission.REQUEST_TYPE_MANAGE).context()
                .tenantId();
        return jdbc.sql("select f.code, f.draft_name as name, f.draft ->> 'category' as category, f.release, "
                + "t.archived, " + CHANGED + """
                , (select count(*) from approval_request a where a.tenant_id = f.tenant_id
                    and a.request_type = f.code and a.status in ('PENDING', 'RETURNED')) as running,
                r.published_at, p.display_name as published_by
                from form_type f join request_type t on t.tenant_id = f.tenant_id and t.code = f.code
                left join form_release r on r.tenant_id = f.tenant_id and r.code = f.code and r.release = f.release
                left join user_account p on p.id = r.published_by
                where f.tenant_id = :tenant order by t.archived, lower(f.draft_name), f.code
                """).param("tenant", tenant).query(Managed.class).list();
    }

    @Transactional(readOnly = true)
    public Draft draft(UUID accountId, UUID workspaceId, RequestType type) {
        UUID tenant = memberships.resolve(accountId, workspaceId).require(Permission.REQUEST_TYPE_MANAGE).context()
                .tenantId();
        var row = find(tenant, type, "");
        var definition = json.readValue(row.draft(), FormDefinition.class);
        return new Draft(type, row.name(), definition, row.revision(), row.release(), row.changed(), row.archived(),
                people(tenant, definition));
    }

    @Transactional
    public RequestType create(UUID accountId, UUID workspaceId, String name, FormDefinition definition) {
        UUID tenant = editor(accountId, workspaceId).context().tenantId();
        requireFreeName(name);
        FormRules.requireStorable(definition);
        int count = jdbc.sql("select count(*) from form_type where tenant_id = :tenant").param("tenant", tenant)
                .query(Integer.class).single();
        if (count >= MAX_TYPES) {
            throw DomainException.conflict("FORM_LIMIT");
        }
        var type = RequestType.create();
        requestTypes.create(tenant, type, name.strip());
        jdbc.sql("""
                insert into form_type (tenant_id, code, draft_name, draft)
                values (:tenant, :code, :name, cast(:draft as jsonb))
                """).param("tenant", tenant).param("code", type.code()).param("name", name.strip())
                .param("draft", json.writeValueAsString(definition)).update();
        audit.record(tenant, accountId, AuditLog.Action.REQUEST_TYPE_CREATED, UUID.fromString(type.code()),
                name.strip());
        return type;
    }

    /** Returns the new revision. Repeating a save whose answer was lost succeeds. */
    @Transactional
    public int save(UUID accountId, UUID workspaceId, RequestType type, int revision, String name,
            FormDefinition definition) {
        UUID tenant = editor(accountId, workspaceId).context().tenantId();
        requireFreeName(name);
        FormRules.requireStorable(definition);
        var row = find(tenant, type, "for update of f");
        if (row.revision() != revision) {
            boolean repeated = row.revision() == revision + 1 && jdbc.sql("""
                    select draft_name = :name and draft = cast(:draft as jsonb) from form_type
                    where tenant_id = :tenant and code = :code
                    """).param("name", name.strip()).param("draft", json.writeValueAsString(definition))
                    .param("tenant", tenant).param("code", type.code()).query(Boolean.class).single();
            if (repeated) {
                return row.revision();
            }
            throw DomainException.conflict("STALE");
        }
        jdbc.sql("""
                update form_type set draft_name = :name, draft = cast(:draft as jsonb), revision = revision + 1
                where tenant_id = :tenant and code = :code
                """).param("name", name.strip()).param("draft", json.writeValueAsString(definition))
                .param("tenant", tenant).param("code", type.code()).update();
        return revision + 1;
    }

    /** Applies to new requests. Running ones keep the release they were filled in with. */
    @Transactional
    public void publish(UUID accountId, UUID workspaceId, RequestType type, int revision) {
        UUID tenant = editor(accountId, workspaceId).context().tenantId();
        var row = find(tenant, type, "for update of f");
        if (row.revision() != revision) {
            throw DomainException.conflict("STALE");
        }
        if (row.archived()) {
            throw DomainException.conflict("FORM_ARCHIVED");
        }
        if (!row.changed()) {
            return;
        }
        var definition = json.readValue(row.draft(), FormDefinition.class);
        requirePublishable(tenant, definition);
        int release = row.release() == null ? 1 : row.release() + 1;
        jdbc.sql("""
                insert into form_release (tenant_id, code, release, definition, published_by)
                select tenant_id, code, :release, draft, :account from form_type
                where tenant_id = :tenant and code = :code
                """).param("release", release).param("account", accountId).param("tenant", tenant)
                .param("code", type.code()).update();
        jdbc.sql("update form_type set release = :release where tenant_id = :tenant and code = :code")
                .param("release", release).param("tenant", tenant).param("code", type.code()).update();
        requestTypes.publish(tenant, type, row.name(), definition.category(), definition.description());
        audit.record(tenant, accountId, AuditLog.Action.REQUEST_TYPE_PUBLISHED, UUID.fromString(type.code()),
                row.name() + "," + release);
    }

    /** Stops new requests. Running ones go on. */
    @Transactional
    public void archive(UUID accountId, UUID workspaceId, RequestType type, boolean archived) {
        UUID tenant = editor(accountId, workspaceId).context().tenantId();
        var row = find(tenant, type, "for update of f");
        if (row.archived() == archived) {
            return;
        }
        String name = requestTypes.archive(tenant, type, archived);
        audit.record(tenant, accountId, archived ? AuditLog.Action.REQUEST_TYPE_ARCHIVED
                : AuditLog.Action.REQUEST_TYPE_RESTORED, UUID.fromString(type.code()), name);
    }

    @Transactional(readOnly = true)
    public Form form(UUID accountId, UUID workspaceId, RequestType type) {
        UUID tenant = memberships.resolve(accountId, workspaceId).context().tenantId();
        record Current(String name, int release, String definition) {}
        var current = jdbc.sql("""
                select t.name, f.release, r.definition::text as definition
                from form_type f
                join request_type t on t.tenant_id = f.tenant_id and t.code = f.code and not t.archived
                join form_release r on r.tenant_id = f.tenant_id and r.code = f.code and r.release = f.release
                where f.tenant_id = :tenant and f.code = :code
                """).param("tenant", tenant).param("code", type.code()).query(Current.class).optional()
                .orElseThrow(DomainException::notFound);
        return new Form(type, current.name(), current.release(),
                json.readValue(current.definition(), FormDefinition.class));
    }

    /** Also older releases, which running requests still use. */
    FormDefinition release(UUID tenant, RequestType type, int release) {
        return jdbc.sql("""
                select definition::text from form_release
                where tenant_id = :tenant and code = :code and release = :release
                """).param("tenant", tenant).param("code", type.code()).param("release", release)
                .query(String.class).optional().map(text -> json.readValue(text, FormDefinition.class))
                .orElseThrow(DomainException::notFound);
    }

    /** Holds until commit, so a release cannot be replaced while a request is being sent with it. */
    void requireCurrent(UUID tenant, RequestType type, int release) {
        Optional<Integer> current = jdbc.sql("""
                select f.release from form_type f
                join request_type t on t.tenant_id = f.tenant_id and t.code = f.code
                where f.tenant_id = :tenant and f.code = :code and not t.archived for share of f, t
                """).param("tenant", tenant).param("code", type.code()).query(Integer.class).optional();
        if (current.isEmpty()) {
            throw DomainException.conflict("FORM_ARCHIVED");
        }
        if (current.get() != release) {
            throw DomainException.conflict("FORM_CHANGED");
        }
    }

    private Row find(UUID tenant, RequestType type, String lock) {
        return jdbc.sql("select f.draft_name as name, f.draft::text as draft, f.revision, f.release, t.archived, "
                + CHANGED + """
                from form_type f join request_type t on t.tenant_id = f.tenant_id and t.code = f.code
                where f.tenant_id = :tenant and f.code = :code
                """ + lock).param("tenant", tenant).param("code", type.code()).query(Row.class).optional()
                .orElseThrow(DomainException::notFound);
    }

    /** Everything it names must exist in this workspace and be in use. */
    void requirePublishable(UUID tenant, FormDefinition definition) {
        FormRules.requirePublishable(definition);
        for (var step : definition.stops()) {
            for (var approver : step.people()) {
                requireKnown("FORM_POSITION_INVALID", () -> structure.requirePosition(tenant, approver.positionId()));
                requireKnown("FORM_DEPARTMENT_INVALID",
                        () -> structure.requireDepartment(tenant, approver.departmentId()));
                if (approver.memberId() != null) {
                    requireKnown("FORM_PERSON_INVALID",
                            () -> structure.requireActiveMember(tenant, approver.memberId()));
                }
            }
        }
        for (var check : definition.checks()) {
            if (check.subject() != FormDefinition.Subject.FIELD) {
                for (String value : check.values()) {
                    boolean position = check.subject() == FormDefinition.Subject.POSITION;
                    requireKnown(position ? "FORM_POSITION_INVALID" : "FORM_DEPARTMENT_INVALID", () -> {
                        if (position) {
                            structure.requirePosition(tenant, UUID.fromString(value));
                        } else {
                            structure.requireDepartment(tenant, UUID.fromString(value));
                        }
                    });
                }
            }
        }
    }

    private static void requireKnown(String code, Runnable check) {
        try {
            check.run();
        } catch (DomainException exception) {
            throw FormRules.invalid(code);
        }
    }

    private Map<UUID, String> people(UUID tenant, FormDefinition definition) {
        var ids = definition.stops().stream().flatMap(step -> step.people().stream())
                .map(RouteStep.Approver::memberId).filter(Objects::nonNull).distinct().toList();
        if (ids.isEmpty()) {
            return Map.of();
        }
        record Person(UUID id, String name) {}
        return jdbc.sql("""
                select m.id, a.display_name as name from membership m join user_account a on a.id = m.account_id
                where m.tenant_id = :tenant and m.id in (:ids)
                """).param("tenant", tenant).param("ids", ids).query(Person.class).list().stream()
                .collect(Collectors.toMap(Person::id, Person::name));
    }

    /** The built-in type has no row whose name could clash. */
    private static void requireFreeName(String name) {
        if (name.strip().equalsIgnoreCase("Nghỉ phép")) {
            throw DomainException.conflict("CONFLICT");
        }
    }

    private WorkspaceActor editor(UUID accountId, UUID workspaceId) {
        return memberships.resolveForUpdate(accountId, workspaceId).require(Permission.REQUEST_TYPE_MANAGE);
    }
}
