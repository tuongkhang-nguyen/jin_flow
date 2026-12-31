package vn.jinflow.backend.jinzai;

import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.jinflow.backend.identity.Account;
import vn.jinflow.backend.workflow.Approvals;

/** Each use case resolves the caller's membership and access to the request itself. */
@RestController
@RequestMapping("/api/workspaces/{workspaceId}/leave-requests")
class LeaveRequestController {
    record Submission(@NotNull UUID key, @NotNull @Valid LeaveRequests.Entry leave) {}

    record Resubmission(@NotNull @Min(1) Integer version, @NotNull @Valid LeaveRequests.Entry leave) {}

    record Cancellation(@NotNull UUID key) {}

    record Version(@NotNull @Min(1) Integer version) {}

    record Created(UUID id) {}

    private final LeaveRequests leaves;

    LeaveRequestController(LeaveRequests leaves) {
        this.leaves = leaves;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    Created submit(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @Valid @RequestBody Submission body) {
        return new Created(leaves.submit(account.id(), workspaceId, body.key(), body.leave()));
    }

    /** Reads only. POST keeps the dates out of the address. */
    @PostMapping("/quote")
    LeaveRequests.Quote quote(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @Valid @RequestBody LeaveRequests.Entry body) {
        return leaves.quote(account.id(), workspaceId, body);
    }

    /** For a short leave. The quote names the approvers for the days entered. */
    @GetMapping("/route")
    List<Approvals.Step> route(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId) {
        return leaves.route(account.id(), workspaceId);
    }

    @PostMapping("/{requestId}/resubmit")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void resubmit(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable UUID requestId, @Valid @RequestBody Resubmission body) {
        leaves.resubmit(account.id(), workspaceId, requestId, body.version(), body.leave());
    }

    @PostMapping("/{requestId}/cancellation")
    @ResponseStatus(HttpStatus.CREATED)
    Created cancel(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable UUID requestId, @Valid @RequestBody Cancellation body) {
        return new Created(leaves.cancel(account.id(), workspaceId, requestId, body.key()));
    }

    /** Asks again after a cancellation was returned. The ID is that of the cancellation. */
    @PostMapping("/{requestId}/resubmit-cancellation")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void resubmitCancellation(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable UUID requestId, @Valid @RequestBody Version body) {
        leaves.resubmitCancellation(account.id(), workspaceId, requestId, body.version());
    }
}
