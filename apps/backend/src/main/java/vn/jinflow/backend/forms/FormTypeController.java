package vn.jinflow.backend.forms;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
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

/** For administrators and HR. */
@RestController
@RequestMapping("/api/workspaces/{workspaceId}/form-types")
class FormTypeController {
    record NewType(@NotBlank @Size(max = 100) String name, @NotNull @Valid FormDefinition definition) {}

    record Revision(@NotNull @Min(1) Integer revision, @NotBlank @Size(max = 100) String name,
            @NotNull @Valid FormDefinition definition) {}

    record Publication(@NotNull @Min(1) Integer revision) {}

    record Archival(@NotNull Boolean archived) {}

    record Simulation(@NotNull UUID memberId, @NotNull @Valid FormDefinition definition,
            @NotNull @Size(max = 30) Map<@Pattern(regexp = FormDefinition.ID) String,
                    @Size(max = FormRules.MAX_ANSWER) String> data) {}

    record Created(RequestType code) {}

    record Saved(int revision) {}

    private final FormTypes types;
    private final FormRequests requests;

    FormTypeController(FormTypes types, FormRequests requests) {
        this.types = types;
        this.requests = requests;
    }

    @GetMapping
    List<FormTypes.Managed> managed(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId) {
        return types.managed(account.id(), workspaceId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    Created create(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @Valid @RequestBody NewType body) {
        return new Created(types.create(account.id(), workspaceId, body.name(), body.definition()));
    }

    /** Reads only, like the route preview. */
    @PostMapping("/simulation")
    List<FormRequests.PreviewStep> simulate(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @Valid @RequestBody Simulation body) {
        return requests.simulate(account.id(), workspaceId, body.memberId(), body.definition(), body.data());
    }

    @GetMapping("/{type}")
    FormTypes.Draft draft(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable RequestType type) {
        return types.draft(account.id(), workspaceId, type);
    }

    @PutMapping("/{type}")
    Saved save(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable RequestType type, @Valid @RequestBody Revision body) {
        return new Saved(types.save(account.id(), workspaceId, type, body.revision(), body.name(),
                body.definition()));
    }

    @PostMapping("/{type}/publish")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void publish(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable RequestType type, @Valid @RequestBody Publication body) {
        types.publish(account.id(), workspaceId, type, body.revision());
    }

    @PutMapping("/{type}/archived")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void archive(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable RequestType type, @Valid @RequestBody Archival body) {
        types.archive(account.id(), workspaceId, type, body.archived());
    }
}
