package vn.jinflow.backend.workflow;

import java.util.List;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import vn.jinflow.backend.tenant.TenantContext;

/**
 * Acts on deadlines that have passed. Every request is handled in a transaction of its own that also stores that it was
 * handled, so a restart or a second node repeats nothing.
 */
@Service
class Deadlines {
    private static final Logger LOGGER = LoggerFactory.getLogger(Deadlines.class);
    private static final int BATCH = 100;

    private record Due(UUID tenantId, UUID requestId) {}

    private final JdbcClient jdbc;
    private final Approvals approvals;

    Deadlines(JdbcClient jdbc, Approvals approvals) {
        this.jdbc = jdbc;
        this.approvals = approvals;
    }

    void run() {
        var last = new Due(new UUID(0, 0), new UUID(0, 0));
        List<Due> batch;
        do {
            batch = after(last);
            for (var due : batch) {
                try {
                    // The workspace comes from the request itself, not from a caller.
                    approvals.enforceDeadlines(new TenantContext(due.tenantId()), due.requestId());
                } catch (RuntimeException failure) {
                    // The others must not wait for it. It is tried again on the next run.
                    LOGGER.warn("Deadline of request {} was not handled: {}", due.requestId(),
                            failure.getClass().getSimpleName());
                }
                last = due;
            }
        } while (batch.size() == BATCH);
    }

    /** Nothing happens in a suspended workspace. */
    private List<Due> after(Due last) {
        return jdbc.sql("""
                select distinct s.tenant_id, s.request_id
                from approval_slot s join workspace w on w.id = s.tenant_id and w.status = 'ACTIVE'
                where not s.decided and (s.remind_at <= now() or (s.due_at <= now() and not s.overdue))
                    and (s.tenant_id, s.request_id) > (:tenant, :request)
                order by s.tenant_id, s.request_id limit :limit
                """).param("tenant", last.tenantId()).param("request", last.requestId()).param("limit", BATCH)
                .query(Due.class).list();
    }

    @Configuration
    @EnableScheduling
    @ConditionalOnProperty(name = "jinflow.deadlines.enabled", matchIfMissing = true)
    static class Schedule {
        private final Deadlines deadlines;

        Schedule(Deadlines deadlines) {
            this.deadlines = deadlines;
        }

        @Scheduled(initialDelayString = "PT30S", fixedDelayString = "PT1M")
        void run() {
            deadlines.run();
        }
    }
}
