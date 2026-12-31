package vn.jinflow.backend.tenant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.UUID;

import org.junit.jupiter.api.Test;

class TenantContextTest {
    @Test
    void tenantOperationRejectsMissingContext() {
        assertThatThrownBy(() -> TenantContext.require(null))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> new TenantContext(null))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void explicitContextPreservesEachTenantId() {
        var first = new TenantContext(UUID.randomUUID());
        var second = new TenantContext(UUID.randomUUID());
        assertThat(TenantContext.require(first)).isSameAs(first);
        assertThat(TenantContext.require(second).tenantId()).isNotEqualTo(first.tenantId());
    }
}
