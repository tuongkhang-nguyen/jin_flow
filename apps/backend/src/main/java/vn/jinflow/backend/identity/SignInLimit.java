package vn.jinflow.backend.identity;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import vn.jinflow.backend.shared.DomainException;

/**
 * Stops one address from trying passwords across many accounts, which the per-account lock does not see.
 * Kept in the memory of this process, like the sessions. A successful sign-in does not reset the count.
 */
@Component
class SignInLimit {
    static final Duration WINDOW = Duration.ofMinutes(15);
    private static final int MAX_ADDRESSES = 10_000;
    private static final Logger LOGGER = LoggerFactory.getLogger(SignInLimit.class);

    private record Failures(Instant since, int count) {}

    private final int maxFailures;
    private final Clock clock;
    /** Oldest window first, so expired and surplus entries leave from the head. */
    private final Map<String, Failures> byAddress = new LinkedHashMap<>();

    @Autowired
    SignInLimit(@Value("${jinflow.sign-in.max-failures-per-address}") int maxFailures) {
        this(maxFailures, Clock.systemUTC());
    }

    SignInLimit(int maxFailures, Clock clock) {
        this.maxFailures = maxFailures;
        this.clock = clock;
    }

    synchronized void check(String address) {
        dropExpired();
        var failures = byAddress.get(address);
        if (failures != null && failures.count() >= maxFailures) {
            throw new DomainException(HttpStatus.TOO_MANY_REQUESTS, "TOO_MANY_ATTEMPTS");
        }
    }

    synchronized void failed(String address) {
        dropExpired();
        var failures = byAddress.merge(address, new Failures(clock.instant(), 1),
                (known, first) -> new Failures(known.since(), known.count() + 1));
        if (failures.count() == maxFailures) {
            // The address is personal data and stays out of the log.
            LOGGER.warn("Sign-in paused for one address after {} failures", maxFailures);
        }
        if (byAddress.size() > MAX_ADDRESSES) {
            byAddress.remove(byAddress.keySet().iterator().next());
        }
    }

    private void dropExpired() {
        var oldest = clock.instant().minus(WINDOW);
        var entries = byAddress.values().iterator();
        while (entries.hasNext() && !entries.next().since().isAfter(oldest)) {
            entries.remove();
        }
    }
}
