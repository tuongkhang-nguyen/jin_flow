package vn.jinflow.backend.infrastructure.database;

import org.flywaydb.core.Flyway;
import org.springframework.boot.flyway.autoconfigure.FlywayMigrationStrategy;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

/** The serving process has no right to change the schema. It refuses to start on a schema of another release. */
@Configuration(proxyBeanMethods = false)
@Profile("production")
class ProductionDatabaseConfiguration {
    @Bean
    FlywayMigrationStrategy validateOnly() {
        return Flyway::validate;
    }
}
