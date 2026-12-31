package vn.jinflow.backend.identity;

import java.util.UUID;

/** A person came back after their membership was revoked. Published inside that transaction. */
public record MembershipRestored(UUID tenantId, UUID membershipId) {}
