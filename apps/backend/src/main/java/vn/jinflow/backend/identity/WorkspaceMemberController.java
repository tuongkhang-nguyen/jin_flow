package vn.jinflow.backend.identity;

import java.util.List;
import java.util.Set;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.jinflow.backend.audit.AuditLog;
import vn.jinflow.backend.shared.PageResult;

/** Tenant administration. Each use case resolves the caller's membership itself. */
@RestController
@RequestMapping("/api/workspaces/{workspaceId}")
class WorkspaceMemberController {
    record Invite(@NotBlank @Email @Size(max = 254) String email, @NotNull Set<@NotNull Role> roles) {}

    record Roles(@NotNull Set<@NotNull Role> roles) {}

    private final Memberships memberships;
    private final Invitations invitations;
    private final AuditLog audit;

    WorkspaceMemberController(Memberships memberships, Invitations invitations, AuditLog audit) {
        this.memberships = memberships;
        this.invitations = invitations;
        this.audit = audit;
    }

    @GetMapping("/members")
    PageResult<Memberships.Member> members(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @RequestParam(defaultValue = "1") @Min(1) @Max(100_000) int page) {
        return memberships.page(account.id(), workspaceId, page);
    }

    @PutMapping("/members/{membershipId}/roles")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changeRoles(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable UUID membershipId, @Valid @RequestBody Roles body) {
        memberships.changeRoles(account.id(), workspaceId, membershipId, body.roles());
    }

    @DeleteMapping("/members/{membershipId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void revoke(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable UUID membershipId) {
        memberships.revoke(account.id(), workspaceId, membershipId);
    }

    @GetMapping("/invitations")
    List<Invitations.Pending> pending(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId) {
        return invitations.listPending(account.id(), workspaceId);
    }

    @PostMapping("/invitations")
    @ResponseStatus(HttpStatus.CREATED)
    Invitations.Issued invite(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @Valid @RequestBody Invite body) {
        return invitations.invite(account.id(), workspaceId, body.email(), body.roles());
    }

    @DeleteMapping("/invitations/{invitationId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void cancel(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable UUID invitationId) {
        invitations.cancel(account.id(), workspaceId, invitationId);
    }

    @GetMapping("/audit")
    PageResult<AuditLog.Entry> audit(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @RequestParam(defaultValue = "1") @Min(1) @Max(100_000) int page) {
        var actor = memberships.resolve(account.id(), workspaceId).require(Permission.AUDIT_READ);
        return audit.page(actor.context(), page);
    }
}
