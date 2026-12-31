package vn.jinflow.backend.workflow;

import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.jinflow.backend.identity.Account;
import vn.jinflow.backend.shared.PageResult;

/** Who holds which open request. Workspace administrators only. */
@RestController
@RequestMapping("/api/workspaces/{workspaceId}")
class ApprovalAdminController {
    record Version(@NotNull @Min(1) Integer version) {}

    record Reassignment(@NotNull @Min(1) Integer version, @NotNull @Min(0) Integer slot, @NotNull UUID approverId,
            @Size(max = 500) String reason) {}

    private final Approvals approvals;

    ApprovalAdminController(Approvals approvals) {
        this.approvals = approvals;
    }

    @GetMapping("/pending-requests")
    PageResult<Approvals.Pending> pending(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @RequestParam(defaultValue = "1") @Min(1) @Max(100_000) int page) {
        return approvals.pending(account.id(), workspaceId, page);
    }

    @PostMapping("/pending-requests/{requestId}/approver")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void reassign(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable UUID requestId, @Valid @RequestBody Reassignment body) {
        approvals.reassign(account.id(), workspaceId, requestId, body.version(), body.slot(), body.approverId(),
                body.reason());
    }

    @PostMapping("/pending-requests/{requestId}/reroute")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void reroute(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable UUID requestId, @Valid @RequestBody Version body) {
        approvals.reroute(account.id(), workspaceId, requestId, body.version());
    }
}
