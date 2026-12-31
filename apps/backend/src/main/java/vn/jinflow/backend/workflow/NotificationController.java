package vn.jinflow.backend.workflow;

import java.util.UUID;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.jinflow.backend.identity.Account;
import vn.jinflow.backend.shared.PageResult;

/** Always the caller's own notifications. */
@RestController
@RequestMapping("/api/workspaces/{workspaceId}/notifications")
class NotificationController {
    record Unread(long count) {}

    private final Notifications notifications;

    NotificationController(Notifications notifications) {
        this.notifications = notifications;
    }

    @GetMapping
    PageResult<Notifications.Item> page(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @RequestParam(defaultValue = "1") @Min(1) @Max(100_000) int page) {
        return notifications.page(account.id(), workspaceId, page);
    }

    @GetMapping("/unread")
    Unread unread(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId) {
        return new Unread(notifications.unread(account.id(), workspaceId));
    }

    @PostMapping("/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void readAll(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId) {
        notifications.markRead(account.id(), workspaceId, null);
    }

    @PostMapping("/{requestId}/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void read(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable UUID requestId) {
        notifications.markRead(account.id(), workspaceId, requestId);
    }
}
