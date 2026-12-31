package vn.jinflow.spike.approval;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import org.flowable.engine.delegate.DelegateExecution;
import org.springframework.jdbc.core.JdbcTemplate;

/** Resolves approvers from current organization data when the engine enters a step. */
public class Approvers {
    static final class NoApprover extends RuntimeException {
        NoApprover(String step) {
            super("No eligible approver for " + step);
        }
    }

    final AtomicInteger groupLookups = new AtomicInteger();
    private final JdbcTemplate jdbc;

    Approvers(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public String one(DelegateExecution execution, String step) {
        return resolve(execution, step).getFirst();
    }

    public List<String> all(DelegateExecution execution, String step) {
        groupLookups.incrementAndGet();
        return resolve(execution, step);
    }

    private List<String> resolve(DelegateExecution execution, String step) {
        String tenant = execution.getTenantId();
        String requester = (String) execution.getVariable("requester");
        List<String> found = switch (step) {
            case "step1" -> manager(tenant, requester);
            case "step2" -> byRole(tenant, "FINANCE");
            case "step3" -> byRole(tenant, "DIRECTOR");
            default -> throw new IllegalArgumentException(step);
        };
        var eligible = new LinkedHashSet<String>();
        for (String id : found) {
            // Nobody approves their own request. Escalate to the next manager.
            eligible.addAll(id.equals(requester) ? manager(tenant, id) : List.of(id));
        }
        if (eligible.isEmpty()) {
            throw new NoApprover(step);
        }
        return List.copyOf(eligible);
    }

    private List<String> manager(String tenant, String id) {
        return jdbc.queryForList("""
                select manager_id from spike_member where tenant_id = ? and id = ? and manager_id is not null
                """, String.class, tenant, id);
    }

    private List<String> byRole(String tenant, String role) {
        return jdbc.queryForList("select id from spike_member where tenant_id = ? and role = ? order by id",
                String.class, tenant, role);
    }
}
