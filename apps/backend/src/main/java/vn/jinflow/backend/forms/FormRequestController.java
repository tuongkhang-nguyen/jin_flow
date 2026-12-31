package vn.jinflow.backend.forms;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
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
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.jinflow.backend.identity.Account;
import vn.jinflow.backend.organization.RequestType;

/** For every member. */
@RestController
@RequestMapping("/api/workspaces/{workspaceId}")
class FormRequestController {
    record Submission(@NotNull UUID key, @NotNull RequestType requestType, @NotNull @Min(1) Integer release,
            @NotNull @Size(max = 30) Map<@Pattern(regexp = FormDefinition.ID) String,
                    @Size(max = FormRules.MAX_ANSWER) String> data) {}

    record Resubmission(@NotNull @Min(1) Integer version,
            @NotNull @Size(max = 30) Map<@Pattern(regexp = FormDefinition.ID) String,
                    @Size(max = FormRules.MAX_ANSWER) String> data) {}

    record Preview(@NotNull @Min(1) Integer release,
            @NotNull @Size(max = 30) Map<@Pattern(regexp = FormDefinition.ID) String,
                    @Size(max = FormRules.MAX_ANSWER) String> data) {}

    record DraftBody(@NotNull RequestType requestType,
            @NotNull @Size(max = 30) Map<@Pattern(regexp = FormDefinition.ID) String,
                    @Size(max = FormRules.MAX_ANSWER) String> data) {}

    record Created(UUID id) {}

    private final FormTypes types;
    private final FormRequests requests;

    FormRequestController(FormTypes types, FormRequests requests) {
        this.types = types;
        this.requests = requests;
    }

    @GetMapping("/request-types/{type}/form")
    FormTypes.Form form(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable RequestType type) {
        return types.form(account.id(), workspaceId, type);
    }

    /** Reads only. The answers travel in the body so they stay out of URLs and access logs. */
    @PostMapping("/request-types/{type}/route")
    List<FormRequests.PreviewStep> preview(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable RequestType type, @Valid @RequestBody Preview body) {
        return requests.preview(account.id(), workspaceId, type, body.release(), body.data());
    }

    @PostMapping("/form-requests")
    @ResponseStatus(HttpStatus.CREATED)
    Created submit(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @Valid @RequestBody Submission body) {
        return new Created(requests.submit(account.id(), workspaceId, body.key(), body.requestType(),
                body.release(), body.data()));
    }

    @PostMapping("/form-requests/{requestId}/resubmit")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void resubmit(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable UUID requestId, @Valid @RequestBody Resubmission body) {
        requests.resubmit(account.id(), workspaceId, requestId, body.version(), body.data());
    }

    @GetMapping("/form-drafts")
    List<FormRequests.Draft> drafts(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId) {
        return requests.drafts(account.id(), workspaceId);
    }

    @PutMapping("/form-drafts/{draftId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void saveDraft(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable UUID draftId, @Valid @RequestBody DraftBody body) {
        requests.saveDraft(account.id(), workspaceId, draftId, body.requestType(), body.data());
    }

    @DeleteMapping("/form-drafts/{draftId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteDraft(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable UUID draftId) {
        requests.deleteDraft(account.id(), workspaceId, draftId);
    }
}
