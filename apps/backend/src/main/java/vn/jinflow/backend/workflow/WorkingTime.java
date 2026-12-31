package vn.jinflow.backend.workflow;

import java.time.OffsetDateTime;

import vn.jinflow.backend.tenant.TenantContext;

/** The working calendar of a workspace. Whoever owns it implements this and the approval core need not know. */
public interface WorkingTime {
    enum Unit { HOURS, DAYS }

    /** The moment that much working time later. */
    OffsetDateTime after(TenantContext context, OffsetDateTime from, Unit unit, int amount);
}
