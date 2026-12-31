package vn.jinflow.backend.tenant;

import java.util.UUID;

/**
 * Explicit tenant scope for use cases. Build it only from trusted workspace resolution.
 * Authorization for the current actor and record is independent of this value.
 */
public record TenantContext(UUID tenantId) {
    public TenantContext {
        if (tenantId == null) {
            throw new IllegalArgumentException("Tenant ID is required");
        }
    }

    public static TenantContext require(TenantContext context) {
        if (context == null) {
            throw new IllegalStateException("Verified tenant context is required");
        }
        return context;
    }
}
