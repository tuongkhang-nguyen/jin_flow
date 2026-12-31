package vn.jinflow.backend.identity;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import vn.jinflow.backend.audit.AuditLog;
import vn.jinflow.backend.shared.DomainException;

/** Creates the first platform administrator from process variables. Does nothing once one exists. */
@Component
class PlatformBootstrap implements ApplicationRunner {
    private static final Logger LOGGER = LoggerFactory.getLogger(PlatformBootstrap.class);

    private final JdbcClient jdbc;
    private final Accounts accounts;
    private final Passwords passwords;
    private final AuditLog audit;
    private final TransactionTemplate transaction;
    private final String email;
    private final String password;

    PlatformBootstrap(JdbcClient jdbc, Accounts accounts, Passwords passwords, AuditLog audit,
            TransactionTemplate transaction,
            @Value("${jinflow.bootstrap-admin.email:}") String email,
            @Value("${jinflow.bootstrap-admin.password:}") String password) {
        this.jdbc = jdbc;
        this.accounts = accounts;
        this.passwords = passwords;
        this.audit = audit;
        this.transaction = transaction;
        this.email = email;
        this.password = password;
    }

    @Override
    public void run(ApplicationArguments arguments) {
        if (email.isBlank() || password.isBlank()) {
            return;
        }
        if (!email.strip().matches("[^\\s@]+@[^\\s@]+")) {
            LOGGER.error("Bootstrap administrator ignored: JINFLOW_BOOTSTRAP_ADMIN_EMAIL is not an email address");
            return;
        }
        try {
            if (create(email, password)) {
                LOGGER.info("First platform administrator created. Remove the bootstrap variables.");
            }
        } catch (DomainException rejected) {
            // A mistyped variable must not take the whole service down.
            LOGGER.error("Bootstrap administrator ignored: JINFLOW_BOOTSTRAP_ADMIN_PASSWORD needs at least {} "
                    + "characters and at most {} bytes", Passwords.MIN_LENGTH, Passwords.MAX_BYTES);
        }
    }

    boolean create(String adminEmail, String adminPassword) {
        String hash = passwords.hash(adminPassword);
        return Boolean.TRUE.equals(transaction.execute(status -> {
            if (jdbc.sql("select exists (select 1 from user_account where platform_admin)")
                    .query(Boolean.class).single()) {
                return false;
            }
            var account = accounts.create(adminEmail, "Quản trị nền tảng", hash, true);
            audit.record(null, null, AuditLog.Action.PLATFORM_ADMIN_BOOTSTRAPPED, account.id(), null);
            return true;
        }));
    }
}
