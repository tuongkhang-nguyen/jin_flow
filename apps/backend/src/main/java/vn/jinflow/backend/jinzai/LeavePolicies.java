package vn.jinflow.backend.jinzai;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.TreeMap;
import java.util.UUID;

import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;
import vn.jinflow.backend.audit.AuditLog;
import vn.jinflow.backend.identity.MembershipRestored;
import vn.jinflow.backend.identity.MembershipRevoked;
import vn.jinflow.backend.identity.Memberships;
import vn.jinflow.backend.identity.Permission;
import vn.jinflow.backend.organization.BusinessDate;
import vn.jinflow.backend.shared.DomainException;
import vn.jinflow.backend.shared.PageResult;
import vn.jinflow.backend.tenant.TenantContext;
import vn.jinflow.backend.workflow.WorkingTime;

/**
 * Leave policy and annual leave balances. Only administrators change anything. HR reads the totals per person, never
 * the requests behind them.
 */
@Service
public class LeavePolicies implements WorkingTime {
    /** The first rules of a workspace also cover the time before they were entered. */
    static final LocalDate ALWAYS = LocalDate.of(2000, 1, 1);

    public record Dated(LocalDate validFrom, LeaveRules rules) {}

    /** Revision 0 is the default that was never saved. {@code rules} are the ones in force, then the scheduled ones. */
    public record Managed(int revision, LeaveCatalog catalog, List<Dated> rules) {}

    /** {@code pending} is reserved by requests that still wait for a decision. */
    public record Balance(int year, BigDecimal entitled, BigDecimal used, BigDecimal pending, BigDecimal remaining) {}

    /** {@code individual} is false while the number of days follows from the policy. */
    public record MemberBalance(UUID membershipId, String displayName, BigDecimal entitled, boolean individual,
            LocalDate startedOn, LocalDate endedOn, BigDecimal used, BigDecimal pending, BigDecimal remaining) {}

    /** What the leave form needs. */
    public record Options(List<LeaveCatalog.Type> types, List<Dated> rules, List<Balance> balances) {}

    private record Stored(int revision, LeavePolicy policy) {}

    private record Row(UUID membershipId, String displayName, BigDecimal individual, LocalDate startedOn,
            LocalDate endedOn, BigDecimal used, BigDecimal pending) {}

    /**
     * Reads the state of requests. A request whose cancellation was approved no longer takes days, and neither does
     * leave that would have begun after the last day of work.
     */
    private static final String BALANCES = """
            with taken as (
                select r.requester_id as member_id,
                       sum(u.days) filter (where r.status = 'APPROVED') as used,
                       sum(u.days) filter (where r.status = 'PENDING') as pending
                from approval_request r
                join leave_request l on l.tenant_id = r.tenant_id and l.request_id = r.id and l.round = r.round
                join leave_usage u on u.tenant_id = l.tenant_id and u.request_id = l.request_id and u.round = l.round
                join membership m on m.tenant_id = r.tenant_id and m.id = r.requester_id
                left join leave_employment w on w.tenant_id = r.tenant_id and w.member_id = r.requester_id
                where r.tenant_id = :tenant and r.status in ('PENDING', 'APPROVED') and l.type = 'ANNUAL'
                    and u.year = :year and (cast(:only as uuid) is null or r.requester_id = :only)
                    and (cast(:lastDay as date) is null or l.starts_on <= :lastDay)
                    and (m.status = 'ACTIVE' or w.ended_on is null or l.starts_on <= w.ended_on)
                    and not exists (select 1 from leave_cancellation c
                        join approval_request cr on cr.tenant_id = c.tenant_id and cr.id = c.request_id
                        where c.tenant_id = r.tenant_id and c.target_id = r.id and cr.status = 'APPROVED')
                group by r.requester_id
            )
            select m.id as membership_id, a.display_name, e.days as individual, w.started_on, w.ended_on,
                   coalesce(t.used, 0) as used, coalesce(t.pending, 0) as pending
            from membership m
            join user_account a on a.id = m.account_id
            left join leave_entitlement e on e.tenant_id = m.tenant_id and e.member_id = m.id and e.year = :year
            left join leave_employment w on w.tenant_id = m.tenant_id and w.member_id = m.id
            left join taken t on t.member_id = m.id
            where m.tenant_id = :tenant and (cast(:only as uuid) is null or m.id = :only)
                and (m.status = 'ACTIVE') = :active
            order by a.display_name, m.id limit :limit offset :offset
            """;

    private final JdbcClient jdbc;
    private final Memberships memberships;
    private final JsonMapper json;
    private final AuditLog audit;

    LeavePolicies(JdbcClient jdbc, Memberships memberships, JsonMapper json, AuditLog audit) {
        this.jdbc = jdbc;
        this.memberships = memberships;
        this.json = json;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public Managed managed(UUID accountId, UUID workspaceId) {
        var stored = stored(memberships.resolve(accountId, workspaceId).require(Permission.LEAVE_POLICY_MANAGE)
                .context().tenantId());
        return new Managed(stored.revision(), stored.policy().catalog(), upcoming(stored.policy()));
    }

    /** Requests keep the number of days they were sent with. Types can be archived, not removed. */
    @Transactional
    public int save(UUID accountId, UUID workspaceId, int revision, LeaveCatalog catalog) {
        UUID tenant = editor(accountId, workspaceId, Permission.LEAVE_POLICY_MANAGE);
        var known = expect(tenant, revision).catalog();
        if (!catalog.consistent() || known.types().stream().anyMatch(type -> catalog.name(type.code()) == null)) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "LEAVE_POLICY_INVALID");
        }
        store(tenant, revision + 1, catalog);
        audit.record(tenant, accountId, AuditLog.Action.LEAVE_POLICY_CHANGED, tenant, null);
        return revision + 1;
    }

    /** Applies from {@code validFrom} on, today at the earliest. Rules for the same day are replaced. */
    @Transactional
    public int saveRules(UUID accountId, UUID workspaceId, int revision, LocalDate validFrom, LeaveRules rules) {
        UUID tenant = editor(accountId, workspaceId, Permission.LEAVE_POLICY_MANAGE);
        var policy = expect(tenant, revision);
        var today = BusinessDate.today();
        if (validFrom.isBefore(today)) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "DATE_IN_PAST");
        }
        if (!rules.consistent()) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "LEAVE_POLICY_INVALID");
        }
        boolean first = validFrom.equals(today) && policy.rules().floorKey(today) == null;
        store(tenant, revision + 1, policy.catalog());
        jdbc.sql("""
                insert into leave_rules (tenant_id, valid_from, content) values (:tenant, :from, cast(:content as jsonb))
                on conflict (tenant_id, valid_from) do update set content = excluded.content
                """).param("tenant", tenant).param("from", first ? ALWAYS : validFrom)
                .param("content", json.writeValueAsString(rules)).update();
        audit.record(tenant, accountId, AuditLog.Action.LEAVE_RULES_CHANGED, tenant, validFrom.toString());
        return revision + 1;
    }

    /** Only rules that do not apply yet can be taken back. */
    @Transactional
    public int cancelRules(UUID accountId, UUID workspaceId, int revision, LocalDate validFrom) {
        UUID tenant = editor(accountId, workspaceId, Permission.LEAVE_POLICY_MANAGE);
        var policy = expect(tenant, revision);
        if (!validFrom.isAfter(BusinessDate.today())) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "DATE_IN_PAST");
        }
        if (!policy.rules().containsKey(validFrom)) {
            throw DomainException.notFound();
        }
        store(tenant, revision + 1, policy.catalog());
        jdbc.sql("delete from leave_rules where tenant_id = :tenant and valid_from = :from").param("tenant", tenant)
                .param("from", validFrom).update();
        audit.record(tenant, accountId, AuditLog.Action.LEAVE_RULES_CANCELLED, tenant, validFrom.toString());
        return revision + 1;
    }

    /** People who left are listed on request, because their remaining days have to be settled. */
    @Transactional(readOnly = true)
    public PageResult<MemberBalance> balances(UUID accountId, UUID workspaceId, int year, boolean former, int page) {
        UUID tenant = memberships.resolve(accountId, workspaceId).require(Permission.LEAVE_BALANCE_READ).context()
                .tenantId();
        long total = jdbc.sql("""
                select count(*) from membership where tenant_id = :tenant and (status = 'ACTIVE') = :active
                """).param("tenant", tenant).param("active", !former).query(Long.class).single();
        return PageResult.of(rows(tenant, null, year, !former, null, page), page, total);
    }

    /** This year's balance if the person's last day of work were today, or the day already entered. */
    @Transactional(readOnly = true)
    public Balance closing(UUID accountId, UUID workspaceId, UUID membershipId) {
        UUID tenant = memberships.resolve(accountId, workspaceId).require(Permission.LEAVE_BALANCE_MANAGE).context()
                .tenantId();
        var today = BusinessDate.today();
        return rows(tenant, membershipId, today.getYear(), true, today, 1).stream().findFirst()
                .map(row -> view(row, today.getYear())).orElseThrow(DomainException::notFound);
    }

    /** {@code days} of null returns the person to the policy. */
    @Transactional
    public void entitle(UUID accountId, UUID workspaceId, UUID membershipId, int year, BigDecimal days) {
        UUID tenant = editor(accountId, workspaceId, Permission.LEAVE_BALANCE_MANAGE);
        requireMember(tenant, membershipId);
        if (days == null) {
            jdbc.sql("delete from leave_entitlement where tenant_id = :tenant and member_id = :member and year = :year")
                    .param("tenant", tenant).param("member", membershipId).param("year", year).update();
        } else {
            jdbc.sql("""
                    insert into leave_entitlement (tenant_id, member_id, year, days)
                    values (:tenant, :member, :year, :days)
                    on conflict (tenant_id, member_id, year) do update set days = excluded.days
                    """).param("tenant", tenant).param("member", membershipId).param("year", year)
                    .param("days", days).update();
        }
        audit.record(tenant, accountId, AuditLog.Action.LEAVE_ENTITLEMENT_CHANGED, membershipId,
                year + "," + (days == null ? "" : days.stripTrailingZeros().toPlainString()));
    }

    /** First and last day of work. Either may be unknown. */
    @Transactional
    public void employ(UUID accountId, UUID workspaceId, UUID membershipId, LocalDate startedOn, LocalDate endedOn) {
        UUID tenant = editor(accountId, workspaceId, Permission.LEAVE_BALANCE_MANAGE);
        requireMember(tenant, membershipId);
        if (startedOn != null && endedOn != null && endedOn.isBefore(startedOn)) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "PERIOD_INVALID");
        }
        forgetEmployment(tenant, membershipId);
        if (startedOn != null || endedOn != null) {
            jdbc.sql("""
                    insert into leave_employment (tenant_id, member_id, started_on, ended_on)
                    values (:tenant, :member, :start, :end)
                    """).param("tenant", tenant).param("member", membershipId).param("start", startedOn)
                    .param("end", endedOn).update();
        }
        audit.record(tenant, accountId, AuditLog.Action.LEAVE_EMPLOYMENT_CHANGED, membershipId,
                (startedOn == null ? "" : startedOn) + "," + (endedOn == null ? "" : endedOn));
    }

    /** The day access ends counts as the last day of work until an administrator enters another one. */
    @EventListener
    public void onMembershipRevoked(MembershipRevoked event) {
        jdbc.sql("""
                insert into leave_employment (tenant_id, member_id, ended_on) values (:tenant, :member, :today)
                on conflict (tenant_id, member_id) do update set ended_on = coalesce(leave_employment.ended_on,
                    greatest(leave_employment.started_on, excluded.ended_on))
                """).param("tenant", event.tenantId()).param("member", event.membershipId())
                .param("today", BusinessDate.today()).update();
    }

    /** A new employment begins, so the dates of the old one no longer hold. */
    @EventListener
    public void onMembershipRestored(MembershipRestored event) {
        forgetEmployment(event.tenantId(), event.membershipId());
    }

    /** The caller's own balance for this year and the next. */
    @Transactional(readOnly = true)
    public Options options(UUID accountId, UUID workspaceId) {
        var actor = memberships.resolve(accountId, workspaceId);
        UUID tenant = actor.context().tenantId();
        var policy = current(tenant);
        int year = BusinessDate.today().getYear();
        return new Options(policy.catalog().types(), upcoming(policy),
                List.of(balance(tenant, actor.membershipId(), year),
                        balance(tenant, actor.membershipId(), year + 1)));
    }

    Balance balance(UUID tenant, UUID membershipId, int year) {
        return view(rows(tenant, membershipId, year, true, null, 1).getFirst(), year);
    }

    /** The days and hours of the leave rules are the working calendar of the company (OPEN-04). */
    @Override
    @Transactional(readOnly = true)
    public OffsetDateTime after(TenantContext context, OffsetDateTime from, Unit unit, int amount) {
        var policy = current(TenantContext.require(context).tenantId());
        var start = from.atZoneSameInstant(BusinessDate.ZONE).toLocalDateTime();
        return (unit == Unit.DAYS ? policy.afterDays(start, amount) : policy.afterHours(start, amount))
                .atZone(BusinessDate.ZONE).toOffsetDateTime();
    }

    LeavePolicy current(UUID tenant) {
        return stored(tenant).policy();
    }

    private Stored stored(UUID tenant) {
        var rules = new TreeMap<LocalDate, LeaveRules>();
        jdbc.sql("select valid_from, content from leave_rules where tenant_id = :tenant").param("tenant", tenant)
                .query(row -> {
                    rules.put(row.getObject("valid_from", LocalDate.class),
                            json.readValue(row.getString("content"), LeaveRules.class));
                });
        return jdbc.sql("select revision, content from leave_policy where tenant_id = :tenant")
                .param("tenant", tenant)
                .query((rs, n) -> new Stored(rs.getInt("revision"), new LeavePolicy(
                        json.readValue(rs.getString("content"), LeaveCatalog.class), rules)))
                .optional().orElseGet(() -> new Stored(0, new LeavePolicy(LeaveCatalog.DEFAULT, rules)));
    }

    /** The workspace is locked, so the revision cannot change until commit. */
    private LeavePolicy expect(UUID tenant, int revision) {
        var stored = stored(tenant);
        if (stored.revision() != revision) {
            throw DomainException.conflict("CONFLICT");
        }
        return stored.policy();
    }

    private void store(UUID tenant, int revision, LeaveCatalog catalog) {
        jdbc.sql("""
                insert into leave_policy (tenant_id, revision, content) values (:tenant, :revision, cast(:content as jsonb))
                on conflict (tenant_id) do update set revision = excluded.revision, content = excluded.content
                """).param("tenant", tenant).param("revision", revision)
                .param("content", json.writeValueAsString(catalog)).update();
    }

    private static List<Dated> upcoming(LeavePolicy policy) {
        var today = BusinessDate.today();
        var rules = new TreeMap<>(policy.rules().tailMap(today, false));
        var since = policy.rules().floorKey(today);
        rules.put(since == null ? ALWAYS : since, policy.at(today));
        return rules.entrySet().stream().map(entry -> new Dated(entry.getKey(), entry.getValue())).toList();
    }

    private UUID editor(UUID accountId, UUID workspaceId, Permission permission) {
        return memberships.resolveForUpdate(accountId, workspaceId).require(permission).context().tenantId();
    }

    /** Also people who left, whose days are still being settled. */
    private void requireMember(UUID tenant, UUID membershipId) {
        if (!jdbc.sql("select exists (select 1 from membership where tenant_id = :tenant and id = :id)")
                .param("tenant", tenant).param("id", membershipId).query(Boolean.class).single()) {
            throw DomainException.notFound();
        }
    }

    private void forgetEmployment(UUID tenant, UUID membershipId) {
        jdbc.sql("delete from leave_employment where tenant_id = :tenant and member_id = :member")
                .param("tenant", tenant).param("member", membershipId).update();
    }

    private static Balance view(MemberBalance row, int year) {
        return new Balance(year, row.entitled(), row.used(), row.pending(), row.remaining());
    }

    /** {@code lastDay} stands in for a last day of work that has not been entered. */
    private List<MemberBalance> rows(UUID tenant, UUID only, int year, boolean active, LocalDate lastDay, int page) {
        var policy = current(tenant);
        var today = BusinessDate.today();
        return jdbc.sql(BALANCES).param("tenant", tenant).param("only", only).param("year", year)
                .param("active", active).param("lastDay", lastDay)
                .param("limit", PageResult.SIZE).param("offset", PageResult.offset(page))
                .query(Row.class).list().stream().map(row -> {
                    var end = row.endedOn() == null ? lastDay : row.endedOn();
                    var entitled = row.individual() != null ? row.individual()
                            : policy.entitled(year, row.startedOn(), end, today);
                    return new MemberBalance(row.membershipId(), row.displayName(), entitled,
                            row.individual() != null, row.startedOn(), row.endedOn(), row.used(), row.pending(),
                            entitled.subtract(row.used()).subtract(row.pending()));
                }).toList();
    }
}
