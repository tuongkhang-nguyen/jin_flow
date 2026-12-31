package vn.jinflow.backend.infrastructure.database;

import java.util.stream.Stream;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.context.annotation.Import;
import org.springframework.core.env.Environment;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionTemplate;
import vn.jinflow.backend.workflow.engine.FlowableConfiguration;

/**
 * One-off release step, run as the role that owns the schema: application tables, engine tables, then the rights of the
 * role that serves users. Deliberately not a component, so the application never picks it up.
 */
@EnableAutoConfiguration
@Import({DatabaseConfiguration.class, FlowableConfiguration.class})
public class DatabaseMigration {
    public static final String COMMAND = "migrate";
    private static final String RUNTIME_ROLE = "jinflow.database.runtime-role";

    public static void run(String[] args) {
        var application = new SpringApplication(DatabaseMigration.class);
        application.setWebApplicationType(WebApplicationType.NONE);
        // Before any connection, so a wrong setting leaves the schema untouched.
        application.addInitializers(context -> requireSeparateRoles(context.getEnvironment()));
        var options = Stream.concat(Stream.of(args).filter(arg -> !COMMAND.equals(arg)),
                Stream.of("--flowable.database-schema-update=true"));
        try (var context = application.run(options.toArray(String[]::new))) {
            String role = context.getEnvironment().getRequiredProperty(RUNTIME_ROLE);
            var jdbc = context.getBean(JdbcClient.class);
            context.getBean(TransactionTemplate.class).executeWithoutResult(status -> grant(jdbc, role));
        }
    }

    private static void requireSeparateRoles(Environment environment) {
        String role = environment.getRequiredProperty(RUNTIME_ROLE);
        if (!role.matches("[a-z_][a-z0-9_]{0,62}")) {
            throw new IllegalArgumentException(RUNTIME_ROLE + " is not a plain role name");
        }
        if (role.equals(environment.getRequiredProperty("spring.datasource.username"))) {
            throw new IllegalArgumentException("The migration must not run as the runtime role");
        }
    }

    /** Repeated after every migration, because new tables start without rights for the runtime role. */
    private static void grant(JdbcClient jdbc, String role) {
        Stream.of("revoke all privileges on schema public from public",
                "grant usage on schema public to %s",
                "grant select, insert, update, delete on all tables in schema public to %s",
                "grant usage, select on all sequences in schema public to %s",
                "revoke insert, update, delete on flyway_schema_history from %s",
                // History is only ever appended.
                "revoke update, delete on audit_event, approval_event from %s")
                .forEach(statement -> jdbc.sql(statement.formatted(role)).update());
    }
}
