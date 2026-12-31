package vn.jinflow.backend;

import org.springframework.test.context.DynamicPropertyRegistry;

public final class TestDatabase {
    private TestDatabase() {}

    public static void register(DynamicPropertyRegistry registry) {
        String url = System.getenv().getOrDefault("JINFLOW_TEST_DB_URL", "jdbc:postgresql://127.0.0.1:55442/jinflow_test");
        String user = System.getenv().getOrDefault("JINFLOW_TEST_DB_USER", "jinflow_test");
        String password = System.getenv("JINFLOW_TEST_DB_PASSWORD");
        if (!url.matches("jdbc:postgresql://127\\.0\\.0\\.1:[1-9][0-9]{0,4}/jinflow_test")
                || !"jinflow_test".equals(user) || password == null || password.isBlank()) {
            throw new IllegalStateException("Integration requires a dedicated loopback jinflow_test database and role");
        }
        registry.add("spring.datasource.url", () -> url);
        registry.add("spring.datasource.username", () -> user);
        registry.add("spring.datasource.password", () -> password);
    }
}
