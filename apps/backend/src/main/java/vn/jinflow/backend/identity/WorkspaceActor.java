package vn.jinflow.backend.identity;

import java.util.Map;
import java.util.Set;
import java.util.UUID;

import vn.jinflow.backend.shared.DomainException;
import vn.jinflow.backend.tenant.TenantContext;

/** Verified active member of an active workspace. Only {@link Memberships} creates it. */
public record WorkspaceActor(TenantContext context, UUID accountId, UUID membershipId,
        Map<Permission, Set<Scope>> permissions) {
    /** For the whole workspace. A narrower scope is not enough, because the caller does not apply it. */
    public boolean can(Permission permission) {
        return permissions.getOrDefault(permission, Set.of()).contains(Scope.WORKSPACE);
    }

    public WorkspaceActor require(Permission permission) {
        if (!can(permission)) {
            throw DomainException.forbidden();
        }
        return this;
    }

    /** Never empty. The caller has to limit what it returns to these scopes together. */
    public Set<Scope> requireScopes(Permission permission) {
        var scopes = permissions.getOrDefault(permission, Set.of());
        if (scopes.isEmpty()) {
            throw DomainException.forbidden();
        }
        return scopes;
    }
}
