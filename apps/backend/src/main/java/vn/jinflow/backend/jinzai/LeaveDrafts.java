package vn.jinflow.backend.jinzai;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonFormat;
import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.jinflow.backend.identity.MembershipRevoked;
import vn.jinflow.backend.identity.Memberships;
import vn.jinflow.backend.shared.DomainException;
import vn.jinflow.backend.workflow.Approvals;

/** Unfinished requests (AP-06). Every statement is bound to the caller's own membership. */
@Service
public class LeaveDrafts {
    static final int MAX_DRAFTS = 20;

    public record Draft(UUID id, String type, LocalDate startsOn, LocalDate endsOn,
            @JsonFormat(pattern = "HH:mm") LocalTime startTime, @JsonFormat(pattern = "HH:mm") LocalTime endTime,
            OffsetDateTime updatedAt) {}

    private final JdbcClient jdbc;
    private final Memberships memberships;
    private final Approvals approvals;

    LeaveDrafts(JdbcClient jdbc, Memberships memberships, Approvals approvals) {
        this.jdbc = jdbc;
        this.memberships = memberships;
        this.approvals = approvals;
    }

    @Transactional(readOnly = true)
    public List<Draft> mine(UUID accountId, UUID workspaceId) {
        var actor = memberships.resolve(accountId, workspaceId);
        return jdbc.sql("""
                select id, type, starts_on, ends_on, start_time, end_time, updated_at from leave_draft
                where tenant_id = :tenant and member_id = :member order by updated_at desc, id
                """).param("tenant", actor.context().tenantId()).param("member", actor.membershipId())
                .query(Draft.class).list();
    }

    /** The client chooses the ID, so saving again after a lost answer does not create a second draft. */
    @Transactional
    public void save(UUID accountId, UUID workspaceId, UUID draftId, String type, LocalDate startsOn,
            LocalDate endsOn, LocalTime startTime, LocalTime endTime) {
        if (startsOn == null && endsOn == null && type == null) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "DRAFT_EMPTY");
        }
        var actor = memberships.resolve(accountId, workspaceId);
        // Another tab may have sent this draft already.
        if (approvals.submitted(actor, draftId)) {
            throw DomainException.conflict("DRAFT_SENT");
        }
        int others = jdbc.sql("""
                select count(*) from leave_draft
                where tenant_id = :tenant and member_id = :member and id <> :id
                """).param("tenant", actor.context().tenantId()).param("member", actor.membershipId())
                .param("id", draftId).query(Integer.class).single();
        if (others >= MAX_DRAFTS) {
            throw DomainException.conflict("DRAFT_LIMIT");
        }
        jdbc.sql("""
                insert into leave_draft (tenant_id, member_id, id, type, starts_on, ends_on, start_time, end_time)
                values (:tenant, :member, :id, :type, :start, :end, :startTime, :endTime)
                on conflict (tenant_id, member_id, id) do update
                    set type = excluded.type, starts_on = excluded.starts_on, ends_on = excluded.ends_on,
                        start_time = excluded.start_time, end_time = excluded.end_time, updated_at = now()
                """).param("tenant", actor.context().tenantId()).param("member", actor.membershipId())
                .param("id", draftId).param("type", type).param("start", startsOn).param("end", endsOn)
                .param("startTime", startTime).param("endTime", endTime).update();
    }

    /** Also after sending. Deleting twice is harmless. */
    @Transactional
    public void delete(UUID accountId, UUID workspaceId, UUID draftId) {
        var actor = memberships.resolve(accountId, workspaceId);
        jdbc.sql("delete from leave_draft where tenant_id = :tenant and member_id = :member and id = :id")
                .param("tenant", actor.context().tenantId()).param("member", actor.membershipId())
                .param("id", draftId).update();
    }

    /** Nobody else can read a draft, so there is no reason to keep it. */
    @EventListener
    public void onMembershipRevoked(MembershipRevoked event) {
        jdbc.sql("delete from leave_draft where tenant_id = :tenant and member_id = :member")
                .param("tenant", event.tenantId()).param("member", event.membershipId()).update();
    }
}
