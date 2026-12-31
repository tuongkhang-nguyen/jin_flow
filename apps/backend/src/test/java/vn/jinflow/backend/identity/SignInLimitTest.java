package vn.jinflow.backend.identity;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

import org.junit.jupiter.api.Test;

class SignInLimitTest {
    private Instant now = Instant.parse("2026-12-25T01:00:00Z");
    private final SignInLimit limit = new SignInLimit(3, new Clock() {
        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    });

    @Test
    void pausesOnlyTheAddressThatKeepsFailingUntilItsWindowEnds() {
        limit.failed("a");
        now = now.plus(Duration.ofMinutes(10));
        limit.failed("a");
        assertThatCode(() -> limit.check("a")).doesNotThrowAnyException();
        limit.failed("a");
        assertThatThrownBy(() -> limit.check("a")).hasMessage("TOO_MANY_ATTEMPTS");
        assertThatCode(() -> limit.check("b")).doesNotThrowAnyException();

        now = now.plus(Duration.ofMinutes(5));
        assertThatCode(() -> limit.check("a")).doesNotThrowAnyException();
    }

    @Test
    void forgetsTheOldestAddressInsteadOfGrowingWithoutBound() {
        for (int i = 0; i < 3; i++) {
            limit.failed("first");
        }
        for (int i = 0; i < 10_000; i++) {
            limit.failed("address-" + i);
        }
        assertThatCode(() -> limit.check("first")).doesNotThrowAnyException();
    }
}
