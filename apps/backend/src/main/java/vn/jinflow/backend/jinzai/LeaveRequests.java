package vn.jinflow.backend.jinzai;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonFormat;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.jinflow.backend.identity.Memberships;
import vn.jinflow.backend.organization.BusinessDate;
import vn.jinflow.backend.organization.RequestType;
import vn.jinflow.backend.shared.DomainException;
import vn.jinflow.backend.workflow.Approvals;
import vn.jinflow.backend.workflow.Route;
import vn.jinflow.backend.workflow.RouteStep;

/** Leave on top of the shared approval core. The approval core decides who may read or act. */
@Service
public class LeaveRequests {
    /** Longest period, and how far from today it may lie. Catches a mistyped year. */
    static final int MAX_DAYS = 366;

    /** What the requester enters. Times are both null for whole days, and need a single day otherwise. */
    public record Entry(@NotBlank @Size(max = 40) String type, @NotNull LocalDate startsOn, @NotNull LocalDate endsOn,
            @JsonFormat(pattern = "HH:mm") LocalTime startTime, @JsonFormat(pattern = "HH:mm") LocalTime endTime) {}

    /** {@code type}, {@code typeName} and {@code days} are null for requests from before leave types existed. */
    public record Period(String type, String typeName, LocalDate startsOn, LocalDate endsOn,
            @JsonFormat(pattern = "HH:mm") LocalTime startTime, @JsonFormat(pattern = "HH:mm") LocalTime endTime,
            BigDecimal days) {}

    /** {@code cancels} is the number of the request this one wants to cancel. */
    public record Listed(Period period, Integer cancels, boolean cancelled) {}

    /** The latest attempt to cancel a request that is still open or was granted. */
    public record Cancellation(UUID id, int number, Approvals.Status status) {}

    public record Links(Integer cancels, Cancellation cancellation, boolean canCancel) {}

    /** {@code remaining} is before this request, and null for types without a balance. */
    public record YearQuote(int year, BigDecimal days, BigDecimal remaining) {}

    /**
     * {@code overlaps} are the numbers of the requester's other requests on the same days. It is only a warning.
     * {@code route} is who has to agree to a leave of this length.
     */
    public record Quote(BigDecimal days, List<YearQuote> years, boolean enough, List<Integer> overlaps,
            List<Approvals.Step> route) {}

    private record Cost(BigDecimal days, List<YearQuote> years, boolean enough) {}

    private record Row(UUID requestId, String type, LocalDate startsOn, LocalDate endsOn, LocalTime startTime,
            LocalTime endTime, BigDecimal days) {
        Period view(LeaveCatalog catalog) {
            return new Period(type, catalog.name(type), startsOn, endsOn, startTime, endTime, days);
        }

        Entry entry() {
            return new Entry(type, startsOn, endsOn, startTime, endTime);
        }
    }

    private static final String COLUMNS = "request_id, type, starts_on, ends_on, start_time, end_time, days";

    private final JdbcClient jdbc;
    private final Memberships memberships;
    private final Approvals approvals;
    private final LeaveDrafts drafts;
    private final LeavePolicies policies;

    LeaveRequests(JdbcClient jdbc, Memberships memberships, Approvals approvals, LeaveDrafts drafts,
            LeavePolicies policies) {
        this.jdbc = jdbc;
        this.memberships = memberships;
        this.approvals = approvals;
        this.drafts = drafts;
        this.policies = policies;
    }

    @Transactional
    public UUID submit(UUID accountId, UUID workspaceId, UUID clientKey, Entry entry) {
        validate(entry);
        var applied = approvals.submit(accountId, workspaceId, RequestType.LEAVE, clientKey,
                approvers(workspaceId, entry));
        store(accountId, workspaceId, applied, entry, "KEY_REUSED");
        // A draft is sent under its own ID.
        drafts.delete(accountId, workspaceId, clientKey);
        return applied.id();
    }

    @Transactional
    public void resubmit(UUID accountId, UUID workspaceId, UUID requestId, int version, Entry entry) {
        validate(entry);
        // The period may have changed, and with it the number of levels.
        var applied = approvals.resubmit(accountId, workspaceId, requestId, RequestType.LEAVE, version,
                approvers(workspaceId, entry));
        if (target(workspaceId, requestId) != null) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "BAD_REQUEST");
        }
        store(accountId, workspaceId, applied, entry, "STALE");
    }

    /** The approvers of a leave request decide on its cancellation. Its days come back only once they agree. */
    @Transactional
    public UUID cancel(UUID accountId, UUID workspaceId, UUID targetId, UUID clientKey) {
        BigDecimal days = jdbc.sql("select " + COLUMNS + """
                 from leave_request where tenant_id = :tenant and request_id = :id
                order by round desc limit 1
                """).param("tenant", workspaceId).param("id", targetId).query(Row.class).optional().map(Row::days)
                .orElse(null);
        var applied = approvals.submit(accountId, workspaceId, RequestType.LEAVE, clientKey,
                approvers(workspaceId, days));
        if (applied.replayed()) {
            if (!targetId.equals(target(workspaceId, applied.id()))) {
                throw DomainException.conflict("KEY_REUSED");
            }
            return applied.id();
        }
        UUID member = lockMember(accountId, workspaceId);
        requireCancellable(workspaceId, member, targetId, applied.id());
        jdbc.sql("insert into leave_cancellation (tenant_id, request_id, target_id) values (:tenant, :id, :target)")
                .param("tenant", workspaceId).param("id", applied.id()).param("target", targetId).update();
        copyPeriod(workspaceId, targetId, applied);
        return applied.id();
    }

    /** There is nothing to edit in a cancellation, only to ask again. */
    @Transactional
    public void resubmitCancellation(UUID accountId, UUID workspaceId, UUID requestId, int version) {
        var applied = approvals.resubmit(accountId, workspaceId, requestId, RequestType.LEAVE, version, null);
        UUID targetId = target(workspaceId, requestId);
        if (targetId == null) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "BAD_REQUEST");
        }
        if (!applied.replayed()) {
            requireCancellable(workspaceId, lockMember(accountId, workspaceId), targetId, requestId);
            copyPeriod(workspaceId, targetId, applied);
        }
    }

    /** The same calculation as on sending, without sending. */
    @Transactional(readOnly = true)
    public Quote quote(UUID accountId, UUID workspaceId, Entry entry) {
        validate(entry);
        UUID member = memberships.resolve(accountId, workspaceId).membershipId();
        var cost = cost(workspaceId, member, entry);
        return new Quote(cost.days(), cost.years(), cost.enough(), overlaps(workspaceId, member, entry),
                approvals.preview(accountId, workspaceId, approvers(workspaceId, cost.days()).steps()));
    }

    @Transactional(readOnly = true)
    public List<Approvals.Step> route(UUID accountId, UUID workspaceId) {
        return approvals.preview(accountId, workspaceId, approvers(workspaceId, (BigDecimal) null).steps());
    }

    /** One entry per submission round, oldest first. The caller has checked access to the request. */
    @Transactional(readOnly = true)
    public List<Period> periods(UUID tenant, UUID requestId) {
        var rows = jdbc.sql("select " + COLUMNS + """
                 from leave_request where tenant_id = :tenant and request_id = :id order by round
                """).param("tenant", tenant).param("id", requestId).query(Row.class).list();
        if (rows.isEmpty()) {
            return List.of();
        }
        var catalog = policies.current(tenant).catalog();
        return rows.stream().map(row -> row.view(catalog)).toList();
    }

    /** Null for other request types. The caller has checked access to the request. */
    @Transactional(readOnly = true)
    public Links links(UUID accountId, UUID tenant, UUID requestId) {
        var member = memberships.resolve(accountId, tenant).membershipId();
        var request = jdbc.sql("""
                select requester_id = :member and status = 'APPROVED' from approval_request
                where tenant_id = :tenant and id = :id and request_type = 'LEAVE'
                """).param("member", member).param("tenant", tenant).param("id", requestId)
                .query(Boolean.class).optional();
        if (request.isEmpty()) {
            return null;
        }
        Integer cancels = jdbc.sql("""
                select r.number from leave_cancellation c
                join approval_request r on r.tenant_id = c.tenant_id and r.id = c.target_id
                where c.tenant_id = :tenant and c.request_id = :id
                """).param("tenant", tenant).param("id", requestId).query(Integer.class).optional().orElse(null);
        var cancellation = cancellation(tenant, requestId, null);
        return new Links(cancels, cancellation, request.get() && cancels == null && cancellation == null);
    }

    /** The current content of those requests that are leave requests. The caller has checked access to them. */
    @Transactional(readOnly = true)
    public Map<UUID, Listed> latest(UUID tenant, Collection<UUID> requestIds) {
        Map<UUID, Listed> latest = new HashMap<>();
        if (requestIds.isEmpty()) {
            return latest;
        }
        var catalog = policies.current(tenant).catalog();
        record Link(UUID requestId, Integer cancels, boolean cancelled) {}
        var links = new HashMap<UUID, Link>();
        jdbc.sql("""
                select r.id as request_id,
                       (select t.number from leave_cancellation c
                           join approval_request t on t.tenant_id = c.tenant_id and t.id = c.target_id
                           where c.tenant_id = r.tenant_id and c.request_id = r.id) as cancels,
                       exists (select 1 from leave_cancellation c
                           join approval_request cr on cr.tenant_id = c.tenant_id and cr.id = c.request_id
                           where c.tenant_id = r.tenant_id and c.target_id = r.id and cr.status = 'APPROVED')
                           as cancelled
                from approval_request r where r.tenant_id = :tenant and r.id in (:ids)
                """).param("tenant", tenant).param("ids", requestIds).query(Link.class).list()
                .forEach(link -> links.put(link.requestId(), link));
        jdbc.sql("select distinct on (request_id) " + COLUMNS + """
                 from leave_request
                where tenant_id = :tenant and request_id in (:ids) order by request_id, round desc
                """).param("tenant", tenant).param("ids", requestIds).query(Row.class).list()
                .forEach(row -> latest.put(row.requestId(), new Listed(row.view(catalog),
                        links.get(row.requestId()).cancels(), links.get(row.requestId()).cancelled())));
        return latest;
    }

    private static void validate(Entry entry) {
        if (entry.endsOn().isBefore(entry.startsOn())
                || ChronoUnit.DAYS.between(entry.startsOn(), entry.endsOn()) >= MAX_DAYS) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "PERIOD_INVALID");
        }
        var today = BusinessDate.today();
        if (entry.startsOn().isBefore(today.minusDays(MAX_DAYS))
                || entry.startsOn().isAfter(today.plusDays(MAX_DAYS))) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "DATE_OUT_OF_RANGE");
        }
        boolean wholeDays = entry.startTime() == null && entry.endTime() == null;
        if (!wholeDays && (entry.startTime() == null || entry.endTime() == null
                || !entry.startsOn().equals(entry.endsOn()) || !entry.startTime().isBefore(entry.endTime()))) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "TIME_INVALID");
        }
    }

    /** A repeated command must carry the same content. The workspace was verified by the approval core. */
    private void store(UUID accountId, UUID tenant, Approvals.Applied applied, Entry entry, String mismatch) {
        if (applied.replayed()) {
            var stored = jdbc.sql("select " + COLUMNS + """
                     from leave_request where tenant_id = :tenant and request_id = :id and round = :round
                    """).param("tenant", tenant).param("id", applied.id()).param("round", applied.round())
                    .query(Row.class).single();
            if (target(tenant, applied.id()) != null || !stored.entry().equals(entry)) {
                throw DomainException.conflict(mismatch);
            }
            return;
        }
        // Two requests sent at once must not both take the last days.
        var cost = cost(tenant, lockMember(accountId, tenant), entry);
        if (!cost.enough()) {
            throw DomainException.conflict("LEAVE_BALANCE_EXCEEDED");
        }
        jdbc.sql("""
                insert into leave_request (tenant_id, request_id, round, type, starts_on, ends_on, start_time, end_time,
                    days)
                values (:tenant, :id, :round, :type, :start, :end, :startTime, :endTime, :days)
                """).param("tenant", tenant).param("id", applied.id()).param("round", applied.round())
                .param("type", entry.type()).param("start", entry.startsOn()).param("end", entry.endsOn())
                .param("startTime", entry.startTime()).param("endTime", entry.endTime()).param("days", cost.days())
                .update();
        for (var year : cost.years()) {
            jdbc.sql("""
                    insert into leave_usage (tenant_id, request_id, round, year, days)
                    values (:tenant, :id, :round, :year, :days)
                    """).param("tenant", tenant).param("id", applied.id()).param("round", applied.round())
                    .param("year", year.year()).param("days", year.days()).update();
        }
    }

    /** Managers for the length of this leave, by the rules in force today. */
    private Route approvers(UUID tenant, Entry entry) {
        var perYear = policies.current(tenant).days(entry.startsOn(), entry.endsOn(), entry.startTime(),
                entry.endTime());
        return approvers(tenant, sum(perYear));
    }

    /** {@code days} is null while the length is unknown. */
    private Route approvers(UUID tenant, BigDecimal days) {
        return Route.of(RouteStep.managers(policies.current(tenant).at(BusinessDate.today()).levels(days)));
    }

    private static BigDecimal sum(Map<Integer, BigDecimal> perYear) {
        return perYear.values().stream().reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    /** A request that is being sent has no content yet, so it takes no days here. */
    private Cost cost(UUID tenant, UUID member, Entry entry) {
        var policy = policies.current(tenant);
        if (!policy.catalog().offers(entry.type())) {
            throw DomainException.conflict("LEAVE_TYPE_UNAVAILABLE");
        }
        var perYear = policy.days(entry.startsOn(), entry.endsOn(), entry.startTime(), entry.endTime());
        if (perYear.isEmpty()) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "NO_WORKING_TIME");
        }
        boolean balanced = entry.type().equals(LeaveCatalog.ANNUAL);
        var years = new ArrayList<YearQuote>();
        perYear.forEach((year, days) -> years.add(new YearQuote(year, days,
                balanced ? policies.balance(tenant, member, year).remaining() : null)));
        return new Cost(sum(perYear), years, years.stream()
                .allMatch(year -> year.remaining() == null || year.days().compareTo(year.remaining()) <= 0));
    }

    private List<Integer> overlaps(UUID tenant, UUID member, Entry entry) {
        return jdbc.sql("""
                select r.number from approval_request r
                join leave_request l on l.tenant_id = r.tenant_id and l.request_id = r.id and l.round = r.round
                where r.tenant_id = :tenant and r.requester_id = :member and r.status in ('PENDING', 'APPROVED')
                    and l.starts_on <= :end and l.ends_on >= :start
                    and (l.start_time is null or cast(:startTime as time) is null
                        or (l.start_time < cast(:endTime as time) and l.end_time > cast(:startTime as time)))
                    and not exists (select 1 from leave_cancellation c
                        where c.tenant_id = r.tenant_id and c.request_id = r.id)
                    and not exists (select 1 from leave_cancellation c
                        join approval_request cr on cr.tenant_id = c.tenant_id and cr.id = c.request_id
                        where c.tenant_id = r.tenant_id and c.target_id = r.id and cr.status = 'APPROVED')
                order by r.number limit 5
                """).param("tenant", tenant).param("member", member).param("start", entry.startsOn())
                .param("end", entry.endsOn()).param("startTime", entry.startTime())
                .param("endTime", entry.endTime()).query(Integer.class).list();
    }

    /** Orders everything that takes one person's days. Always taken after the lock on a request. */
    private UUID lockMember(UUID accountId, UUID tenant) {
        UUID member = memberships.resolve(accountId, tenant).membershipId();
        jdbc.sql("select pg_advisory_xact_lock(hashtextextended(:key, 0))").param("key", "leave:" + member)
                .query((rs, n) -> true).single();
        return member;
    }

    private void requireCancellable(UUID tenant, UUID member, UUID targetId, UUID self) {
        boolean approved = jdbc.sql("""
                select r.status = 'APPROVED' and not exists (select 1 from leave_cancellation c
                    where c.tenant_id = r.tenant_id and c.request_id = r.id)
                from approval_request r
                where r.tenant_id = :tenant and r.id = :id and r.requester_id = :member and r.request_type = 'LEAVE'
                """).param("tenant", tenant).param("id", targetId).param("member", member)
                .query(Boolean.class).optional().orElseThrow(DomainException::notFound);
        if (!approved || cancellation(tenant, targetId, self) != null) {
            throw DomainException.conflict("NOT_CANCELLABLE");
        }
    }

    private Cancellation cancellation(UUID tenant, UUID targetId, UUID except) {
        return jdbc.sql("""
                select r.id, r.number, r.status from leave_cancellation c
                join approval_request r on r.tenant_id = c.tenant_id and r.id = c.request_id
                where c.tenant_id = :tenant and c.target_id = :target
                    and r.status in ('PENDING', 'RETURNED', 'APPROVED')
                    and (cast(:except as uuid) is null or r.id <> :except)
                """).param("tenant", tenant).param("target", targetId).param("except", except)
                .query(Cancellation.class).optional().orElse(null);
    }

    private UUID target(UUID tenant, UUID requestId) {
        return jdbc.sql("select target_id from leave_cancellation where tenant_id = :tenant and request_id = :id")
                .param("tenant", tenant).param("id", requestId).query(UUID.class).optional().orElse(null);
    }

    private void copyPeriod(UUID tenant, UUID targetId, Approvals.Applied applied) {
        jdbc.sql("""
                insert into leave_request (tenant_id, request_id, round, type, starts_on, ends_on, start_time, end_time,
                    days)
                select tenant_id, :id, :round, type, starts_on, ends_on, start_time, end_time, days from leave_request
                where tenant_id = :tenant and request_id = :target order by round desc limit 1
                """).param("id", applied.id()).param("round", applied.round()).param("tenant", tenant)
                .param("target", targetId).update();
    }
}
