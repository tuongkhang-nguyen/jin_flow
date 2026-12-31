package vn.jinflow.backend.identity;

import static org.assertj.core.api.Assertions.assertThatCode;

import org.junit.jupiter.api.Test;

class PlatformBootstrapTest {
    @Test
    void invalidVariablesDoNotStopTheApplication() {
        for (String[] input : new String[][]{{"admin@example.test", "short"}, {"not-an-email", "long-enough-password"}}) {
            // No database is reachable here, so an accepted value would fail.
            var bootstrap = new PlatformBootstrap(null, null, new Passwords(), null, null, input[0], input[1]);
            assertThatCode(() -> bootstrap.run(null)).doesNotThrowAnyException();
        }
    }
}
