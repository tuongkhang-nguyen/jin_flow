package vn.jinflow.backend.identity;

import java.util.UUID;

/** Published inside the revoking transaction, with the workspace locked. */
public record MembershipRevoked(UUID tenantId, UUID membershipId, UUID actorId) {}
