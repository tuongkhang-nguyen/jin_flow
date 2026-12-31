package vn.jinflow.backend.workflow;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/**
 * How long an approver has, in working time from the moment a step reaches them (AP-14). {@code remindBefore} uses the
 * same unit. With {@code escalate} the approver's manager takes over once the time is up. Nobody is ever taken to have
 * agreed.
 */
public record Deadline(@Min(1) @Max(MAX_HOURS) Integer amount, @NotNull WorkingTime.Unit unit,
        @Min(1) @Max(MAX_HOURS) Integer remindBefore, boolean escalate) {
    static final int MAX_HOURS = 200;
    static final int MAX_DAYS = 60;

    /** Drafts may be unfinished. */
    public boolean complete() {
        return amount != null && amount <= (unit == WorkingTime.Unit.DAYS ? MAX_DAYS : MAX_HOURS)
                && (remindBefore == null || remindBefore < amount);
    }
}
