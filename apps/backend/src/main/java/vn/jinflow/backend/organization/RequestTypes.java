package vn.jinflow.backend.organization;

import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import vn.jinflow.backend.identity.Memberships;
import vn.jinflow.backend.shared.DomainException;

/** Which configured request types a workspace has and what they are called. Forms own their content. */
@Service
public class RequestTypes {
    /**
     * {@code available} is false once archived. The name is still needed for older requests. {@code category} is the
     * line of work the workspace files it under.
     */
    public record Listed(RequestType code, String name, String category, String description, boolean available) {}

    private final JdbcClient jdbc;
    private final Memberships memberships;

    RequestTypes(JdbcClient jdbc, Memberships memberships) {
        this.jdbc = jdbc;
        this.memberships = memberships;
    }

    /** For every member. Types that were never published stay unknown. */
    @Transactional(readOnly = true)
    public List<Listed> published(UUID accountId, UUID workspaceId) {
        UUID tenant = memberships.resolve(accountId, workspaceId).context().tenantId();
        return jdbc.sql("""
                select code, name, category, description, not archived as available from request_type
                where tenant_id = :tenant and published order by lower(name), code
                """).param("tenant", tenant).query(Listed.class).list();
    }

    public boolean available(UUID tenant, RequestType type) {
        return type.equals(RequestType.LEAVE) || jdbc.sql("""
                select exists (select 1 from request_type
                    where tenant_id = :tenant and code = :code and published and not archived)
                """).param("tenant", tenant).param("code", type.code()).query(Boolean.class).single();
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void create(UUID tenant, RequestType type, String name) {
        jdbc.sql("insert into request_type (tenant_id, code, name) values (:tenant, :code, :name)")
                .param("tenant", tenant).param("code", type.code()).param("name", name).update();
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void publish(UUID tenant, RequestType type, String name, String category, String description) {
        jdbc.sql("""
                update request_type set published = true, name = :name, category = :category,
                    description = :description
                where tenant_id = :tenant and code = :code
                """).param("name", name).param("category", trimmed(category))
                .param("description", trimmed(description)).param("tenant", tenant).param("code", type.code())
                .update();
    }

    private static String trimmed(String text) {
        return text == null || text.isBlank() ? null : text.strip();
    }

    /** Returns the name. Running requests are not affected. */
    @Transactional(propagation = Propagation.MANDATORY)
    public String archive(UUID tenant, RequestType type, boolean archived) {
        return jdbc.sql("""
                update request_type set archived = :archived where tenant_id = :tenant and code = :code returning name
                """).param("archived", archived).param("tenant", tenant).param("code", type.code())
                .query(String.class).optional().orElseThrow(DomainException::notFound);
    }
}
