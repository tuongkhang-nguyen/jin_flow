package vn.jinflow.backend.workspace;

import java.time.OffsetDateTime;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import vn.jinflow.backend.audit.AuditLog;
import vn.jinflow.backend.shared.DomainException;
import vn.jinflow.backend.shared.PageResult;

/** Workspace lifecycle. Platform operations are authorized by the platform use cases. */
@Repository
public class Workspaces {
    public enum Status { ACTIVE, SUSPENDED }

    public record Workspace(UUID id, String name, Status status, OffsetDateTime createdAt) {}

    private final JdbcClient jdbc;
    private final AuditLog audit;

    Workspaces(JdbcClient jdbc, AuditLog audit) {
        this.jdbc = jdbc;
        this.audit = audit;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public Workspace create(UUID actorId, String name) {
        var id = UUID.randomUUID();
        jdbc.sql("insert into workspace (id, name, created_by) values (:id, :name, :actor)")
                .param("id", id).param("name", name.strip()).param("actor", actorId).update();
        audit.record(id, actorId, AuditLog.Action.WORKSPACE_CREATED, id, null);
        return lock(id);
    }

    /** Serializes membership, invitation and lifecycle commands of one workspace. */
    @Transactional(propagation = Propagation.MANDATORY)
    public Workspace lock(UUID id) {
        return jdbc.sql("select id, name, status, created_at from workspace where id = :id for update")
                .param("id", id).query(Workspace.class).optional().orElseThrow(DomainException::notFound);
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void setStatus(UUID actorId, UUID id, Status status) {
        if (lock(id).status() == status) {
            return;
        }
        jdbc.sql("update workspace set status = :status where id = :id")
                .param("status", status.name()).param("id", id).update();
        audit.record(id, actorId, status == Status.ACTIVE
                ? AuditLog.Action.WORKSPACE_ACTIVATED : AuditLog.Action.WORKSPACE_SUSPENDED, id, null);
    }

    @Transactional(readOnly = true)
    public PageResult<Workspace> page(int page) {
        var items = jdbc.sql("""
                select id, name, status, created_at from workspace
                order by created_at desc, id limit :limit offset :offset
                """)
                .param("limit", PageResult.SIZE).param("offset", PageResult.offset(page))
                .query(Workspace.class).list();
        return PageResult.of(items, page, jdbc.sql("select count(*) from workspace").query(Long.class).single());
    }
}
