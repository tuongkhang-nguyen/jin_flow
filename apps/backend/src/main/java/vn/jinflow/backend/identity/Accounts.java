package vn.jinflow.backend.identity;

import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import vn.jinflow.backend.audit.AuditLog;
import vn.jinflow.backend.shared.DomainException;

@Service
public class Accounts {
    static final int MAX_FAILURES = 10;
    private static final String COLUMNS = "id, email, display_name, platform_admin, credential_version";

    private final JdbcClient jdbc;
    private final Passwords passwords;
    private final AuditLog audit;
    private final TransactionTemplate transaction;

    Accounts(JdbcClient jdbc, Passwords passwords, AuditLog audit, TransactionTemplate transaction) {
        this.jdbc = jdbc;
        this.passwords = passwords;
        this.audit = audit;
        this.transaction = transaction;
    }

    static String normalize(String email) {
        return email.strip().toLowerCase(Locale.ROOT);
    }

    Optional<Account> findByEmail(String email) {
        return jdbc.sql("select " + COLUMNS + " from user_account where email = :email")
                .param("email", normalize(email)).query(Account.class).optional();
    }

    /** Empty once the password has changed after the session was opened. */
    Optional<Account> findCurrent(UUID id, int credentialVersion) {
        return jdbc.sql("select " + COLUMNS + " from user_account where id = :id and credential_version = :version")
                .param("id", id).param("version", credentialVersion).query(Account.class).optional();
    }

    /**
     * Unknown account, wrong password and temporary lock look the same to the caller.
     * Runs outside a transaction so the failure counter survives the exception.
     */
    Account authenticate(String email, String password) {
        record Credential(UUID id, String passwordHash) {}
        var credential = jdbc.sql("""
                select id, password_hash from user_account
                where email = :email and (locked_until is null or locked_until <= now())
                """).param("email", normalize(email)).query(Credential.class).optional();
        boolean matched = passwords.matches(password, credential.map(Credential::passwordHash).orElse(null));
        if (credential.isEmpty()) {
            throw invalidCredentials();
        }
        UUID id = credential.get().id();
        if (!matched) {
            jdbc.sql("""
                    update user_account set
                        locked_until = case when failed_logins + 1 >= :max then now() + interval '15 minutes' end,
                        failed_logins = case when failed_logins + 1 >= :max then 0 else failed_logins + 1 end
                    where id = :id and (locked_until is null or locked_until <= now())
                    """).param("max", MAX_FAILURES).param("id", id).update();
            throw invalidCredentials();
        }
        // The hash and lock predicates reject a password changed, or a lock set, while this one was checked.
        return jdbc.sql("""
                update user_account set failed_logins = 0, locked_until = null
                where id = :id and password_hash = :hash and (locked_until is null or locked_until <= now())
                returning\s""" + COLUMNS)
                .param("id", id).param("hash", credential.get().passwordHash())
                .query(Account.class).optional().orElseThrow(Accounts::invalidCredentials);
    }

    /** Must run in the transaction that grants the account its first access. */
    Account create(String email, String displayName, String passwordHash, boolean platformAdmin) {
        return jdbc.sql("""
                insert into user_account (id, email, display_name, password_hash, platform_admin)
                values (:id, :email, :name, :hash, :admin) returning\s""" + COLUMNS)
                .param("id", UUID.randomUUID()).param("email", normalize(email)).param("name", displayName.strip())
                .param("hash", passwordHash).param("admin", platformAdmin)
                .query(Account.class).single();
    }

    Account changePassword(Account account, String currentPassword, String newPassword) {
        authenticate(account.email(), currentPassword);
        String hash = passwords.hash(newPassword);
        return transaction.execute(status -> {
            audit.record(null, account.id(), AuditLog.Action.PASSWORD_CHANGED, account.id(), null);
            return replacePassword(account.id(), account.credentialVersion(), hash);
        });
    }

    /** Platform use case. Workspaces of the account see the event in their own audit log. */
    public String issuePasswordReset(UUID actorId, String email, String reason) {
        String token = OneTimeToken.create();
        transaction.executeWithoutResult(status -> {
            var account = findByEmail(email).orElseThrow(DomainException::notFound);
            jdbc.sql("""
                    insert into password_reset (account_id, token_hash, expires_at)
                    values (:account, :hash, now() + interval '24 hours')
                    on conflict (account_id) do update
                        set token_hash = excluded.token_hash, expires_at = excluded.expires_at
                    """).param("account", account.id()).param("hash", OneTimeToken.hash(token)).update();
            audit.record(null, actorId, AuditLog.Action.PASSWORD_RESET_ISSUED, account.id(), reason.strip());
            record Member(UUID tenantId, UUID id) {}
            jdbc.sql("select tenant_id, id from membership where account_id = :account and status = 'ACTIVE'")
                    .param("account", account.id()).query(Member.class).list()
                    .forEach(member -> audit.record(member.tenantId(), actorId,
                            AuditLog.Action.PASSWORD_RESET_ISSUED, member.id(), reason.strip()));
        });
        return token;
    }

    void completePasswordReset(String token, String newPassword) {
        String hash = passwords.hash(newPassword);
        transaction.executeWithoutResult(status -> {
            UUID accountId = jdbc.sql("""
                    delete from password_reset where token_hash = :hash and expires_at > now() returning account_id
                    """).param("hash", OneTimeToken.hash(token)).query(UUID.class).optional()
                    .orElseThrow(() -> new DomainException(HttpStatus.NOT_FOUND, "LINK_INVALID"));
            replacePassword(accountId, null, hash);
            audit.record(null, accountId, AuditLog.Action.PASSWORD_RESET_COMPLETED, accountId, null);
        });
    }

    private Account replacePassword(UUID id, Integer expectedVersion, String hash) {
        // A reset link issued earlier must not outlive the password it was meant to replace.
        jdbc.sql("delete from password_reset where account_id = :id").param("id", id).update();
        return jdbc.sql("""
                update user_account set password_hash = :hash, credential_version = credential_version + 1,
                    failed_logins = 0, locked_until = null
                where id = :id and (cast(:version as integer) is null or credential_version = :version)
                returning\s""" + COLUMNS)
                .param("hash", hash).param("id", id).param("version", expectedVersion)
                .query(Account.class).optional().orElseThrow(() -> DomainException.conflict("CONFLICT"));
    }

    private static DomainException invalidCredentials() {
        return new DomainException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS");
    }
}
