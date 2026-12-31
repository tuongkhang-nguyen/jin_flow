package vn.jinflow.backend;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.security.autoconfigure.UserDetailsServiceAutoConfiguration;
import vn.jinflow.backend.infrastructure.database.DatabaseMigration;

@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
public class JinFlowApplication {
    public static void main(String[] args) {
        if (args.length > 0 && DatabaseMigration.COMMAND.equals(args[0])) {
            DatabaseMigration.run(args);
            return;
        }
        SpringApplication.run(JinFlowApplication.class, args);
    }
}
