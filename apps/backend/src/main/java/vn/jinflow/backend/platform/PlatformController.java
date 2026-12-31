package vn.jinflow.backend.platform;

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
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.jinflow.backend.identity.Account;
import vn.jinflow.backend.identity.Accounts;
import vn.jinflow.backend.identity.Invitations;
import vn.jinflow.backend.identity.WorkspaceRoles;
import vn.jinflow.backend.shared.PageResult;
import vn.jinflow.backend.workspace.Workspaces;

/**
 * Platform administration. The security chain requires the platform authority for this whole path.
 * Nothing here reads tenant data; a platform administrator needs a membership for that.
 */
@RestController
@RequestMapping("/api/platform")
public class PlatformController {
    record NewWorkspace(@NotBlank @Size(max = 120) String name, @NotBlank @Email @Size(max = 254) String adminEmail) {}

    record CreatedWorkspace(Workspaces.Workspace workspace, Invitations.Issued invitation) {}

    record StatusChange(@NotNull Workspaces.Status status) {}

    record AdminInvite(@NotBlank @Email @Size(max = 254) String email) {}

    record ResetRequest(@NotBlank @Email @Size(max = 254) String email, @NotBlank @Size(max = 200) String reason) {}

    record IssuedReset(String token) {}

    private final Workspaces workspaces;
    private final WorkspaceRoles roles;
    private final Invitations invitations;
    private final Accounts accounts;

    PlatformController(Workspaces workspaces, WorkspaceRoles roles, Invitations invitations, Accounts accounts) {
        this.workspaces = workspaces;
        this.roles = roles;
        this.invitations = invitations;
        this.accounts = accounts;
    }

    @GetMapping("/workspaces")
    PageResult<Workspaces.Workspace> list(@RequestParam(defaultValue = "1") @Min(1) @Max(100_000) int page) {
        return workspaces.page(page);
    }

    @PostMapping("/workspaces")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public CreatedWorkspace create(@AuthenticationPrincipal Account account, @Valid @RequestBody NewWorkspace body) {
        var workspace = workspaces.create(account.id(), body.name());
        roles.install(workspace.id());
        return new CreatedWorkspace(workspace,
                invitations.inviteFirstAdmin(account.id(), workspace.id(), body.adminEmail()));
    }

    @PutMapping("/workspaces/{workspaceId}/status")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void setStatus(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @Valid @RequestBody StatusChange body) {
        workspaces.setStatus(account.id(), workspaceId, body.status());
    }

    @PostMapping("/workspaces/{workspaceId}/admin-invitations")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Invitations.Issued inviteAdmin(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @Valid @RequestBody AdminInvite body) {
        return invitations.inviteFirstAdmin(account.id(), workspaceId, body.email());
    }

    @PostMapping("/password-resets")
    @ResponseStatus(HttpStatus.CREATED)
    IssuedReset resetPassword(@AuthenticationPrincipal Account account, @Valid @RequestBody ResetRequest body) {
        return new IssuedReset(accounts.issuePasswordReset(account.id(), body.email(), body.reason()));
    }
}
