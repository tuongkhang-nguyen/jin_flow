package vn.jinflow.backend.identity;

import java.nio.charset.StandardCharsets;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.DelegatingPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import vn.jinflow.backend.shared.DomainException;

@Component
class Passwords {
    static final int MIN_LENGTH = 12;
    /** BCrypt reads at most 72 bytes. Longer input is rejected instead of being cut silently. */
    static final int MAX_BYTES = 72;

    // The {bcrypt} prefix lets a later algorithm coexist with stored hashes.
    private final PasswordEncoder encoder =
            new DelegatingPasswordEncoder("bcrypt", Map.of("bcrypt", new BCryptPasswordEncoder(12)));
    private final String unknownAccountHash = encoder.encode("no-account-uses-this-value");

    String hash(String password) {
        if (password.codePointCount(0, password.length()) < MIN_LENGTH || tooLong(password)) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "PASSWORD_REJECTED");
        }
        return encoder.encode(password);
    }

    /** Spends the same work when the account does not exist. */
    boolean matches(String password, String hash) {
        boolean usable = !tooLong(password);
        boolean matched = encoder.matches(usable ? password : "", hash == null ? unknownAccountHash : hash);
        return usable && hash != null && matched;
    }

    private static boolean tooLong(String password) {
        return password.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES;
    }
}
