package vn.jinflow.backend.jinzai;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonFormat;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.jinflow.backend.identity.Account;

/** Always the caller's own drafts. */
@RestController
@RequestMapping("/api/workspaces/{workspaceId}/leave-drafts")
class LeaveDraftController {
    record Body(@Size(max = 40) String type, LocalDate startsOn, LocalDate endsOn,
            @JsonFormat(pattern = "HH:mm") LocalTime startTime, @JsonFormat(pattern = "HH:mm") LocalTime endTime) {}

    private final LeaveDrafts drafts;

    LeaveDraftController(LeaveDrafts drafts) {
        this.drafts = drafts;
    }

    @GetMapping
    List<LeaveDrafts.Draft> mine(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId) {
        return drafts.mine(account.id(), workspaceId);
    }

    @PutMapping("/{draftId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void save(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId, @PathVariable UUID draftId,
            @Valid @RequestBody Body body) {
        drafts.save(account.id(), workspaceId, draftId, body.type(), body.startsOn(), body.endsOn(), body.startTime(),
                body.endTime());
    }

    @DeleteMapping("/{draftId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable UUID draftId) {
        drafts.delete(account.id(), workspaceId, draftId);
    }
}
