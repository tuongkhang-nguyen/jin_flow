package vn.jinflow.backend.identity;

import java.util.List;
import java.util.UUID;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.jinflow.backend.shared.DomainException;

/** Sign-in, one-time links and the caller's own account. */
@RestController
class SessionController {
    record AccountView(UUID id, String email, String displayName, boolean platformAdmin) {}

    record SessionView(AccountView account, List<Memberships.MyWorkspace> workspaces) {}

    record Login(@NotBlank @Size(max = 254) String email, @NotBlank @Size(max = 200) String password) {}

    record Token(@NotBlank @Size(max = 100) String token) {}

    record Acceptance(@NotBlank @Size(max = 100) String token, @Size(max = 100) String displayName,
            @NotBlank @Size(max = 200) String password) {}

    record Reset(@NotBlank @Size(max = 100) String token, @NotBlank @Size(max = 200) String password) {}

    record PasswordChange(@NotBlank @Size(max = 200) String currentPassword,
            @NotBlank @Size(max = 200) String newPassword) {}

    private final Accounts accounts;
    private final Memberships memberships;
    private final Invitations invitations;
    private final SessionManager sessions;
    private final SignInLimit limit;

    SessionController(Accounts accounts, Memberships memberships, Invitations invitations, SessionManager sessions,
            SignInLimit limit) {
        this.accounts = accounts;
        this.memberships = memberships;
        this.invitations = invitations;
        this.sessions = sessions;
        this.limit = limit;
    }

    /** Public. Also hands the browser its CSRF cookie. */
    @GetMapping("/api/session")
    SessionView session(@AuthenticationPrincipal Account account) {
        return account == null ? new SessionView(null, List.of()) : view(account);
    }

    @PostMapping("/api/session/login")
    SessionView login(@Valid @RequestBody Login body, HttpServletRequest request, HttpServletResponse response) {
        limit.check(request.getRemoteAddr());
        Account account;
        try {
            account = accounts.authenticate(body.email(), body.password());
        } catch (DomainException rejected) {
            limit.failed(request.getRemoteAddr());
            throw rejected;
        }
        return signIn(account, request, response);
    }

    @PostMapping("/api/session/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void logout(HttpServletRequest request) {
        sessions.signOut(request);
    }

    @PostMapping("/api/invitations/preview")
    Invitations.Preview previewInvitation(@Valid @RequestBody Token body) {
        return invitations.preview(body.token());
    }

    @PostMapping("/api/invitations/accept")
    SessionView acceptInvitation(@Valid @RequestBody Acceptance body, HttpServletRequest request,
            HttpServletResponse response) {
        return signIn(invitations.accept(body.token(), body.displayName(), body.password()), request, response);
    }

    @PostMapping("/api/password-resets/complete")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void completeReset(@Valid @RequestBody Reset body, HttpServletRequest request) {
        accounts.completePasswordReset(body.token(), body.password());
        // The page returns to sign-in, so no earlier session may stay open in this browser.
        sessions.signOut(request);
    }

    @PostMapping("/api/account/password")
    SessionView changePassword(@AuthenticationPrincipal Account account, @Valid @RequestBody PasswordChange body,
            HttpServletRequest request, HttpServletResponse response) {
        return signIn(accounts.changePassword(account, body.currentPassword(), body.newPassword()),
                request, response);
    }

    private SessionView signIn(Account account, HttpServletRequest request, HttpServletResponse response) {
        sessions.signIn(account, request, response);
        return view(account);
    }

    private SessionView view(Account account) {
        return new SessionView(new AccountView(account.id(), account.email(), account.displayName(),
                account.platformAdmin()), memberships.listMine(account.id()));
    }
}
