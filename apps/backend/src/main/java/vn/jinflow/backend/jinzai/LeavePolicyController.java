package vn.jinflow.backend.jinzai;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.jinflow.backend.identity.Account;
import vn.jinflow.backend.shared.PageResult;

/** Options are for every member. HR may read balances, everything else is for administrators. */
@RestController
@RequestMapping("/api/workspaces/{workspaceId}")
class LeavePolicyController {
    record Catalog(@NotNull @Min(0) Integer revision, @NotNull @Valid LeaveCatalog catalog) {}

    record Rules(@NotNull @Min(0) Integer revision, @NotNull @Valid LeaveRules rules) {}

    record Employment(LocalDate startedOn, LocalDate endedOn) {}

    record Saved(int revision) {}

    record Entitlement(@NotNull @Min(2000) @Max(2200) Integer year,
            @DecimalMin("0") @DecimalMax("366") @Digits(integer = 3, fraction = 2) BigDecimal days) {}

    private final LeavePolicies policies;

    LeavePolicyController(LeavePolicies policies) {
        this.policies = policies;
    }

    @GetMapping("/leave-options")
    LeavePolicies.Options options(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId) {
        return policies.options(account.id(), workspaceId);
    }

    @GetMapping("/leave-policy")
    LeavePolicies.Managed policy(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId) {
        return policies.managed(account.id(), workspaceId);
    }

    @PutMapping("/leave-policy")
    Saved save(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @Valid @RequestBody Catalog body) {
        return new Saved(policies.save(account.id(), workspaceId, body.revision(), body.catalog()));
    }

    @PutMapping("/leave-policy/rules/{validFrom}")
    Saved saveRules(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable LocalDate validFrom, @Valid @RequestBody Rules body) {
        return new Saved(policies.saveRules(account.id(), workspaceId, body.revision(), validFrom, body.rules()));
    }

    @DeleteMapping("/leave-policy/rules/{validFrom}")
    Saved cancelRules(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable LocalDate validFrom, @RequestParam @Min(0) int revision) {
        return new Saved(policies.cancelRules(account.id(), workspaceId, revision, validFrom));
    }

    @GetMapping("/leave-balances")
    PageResult<LeavePolicies.MemberBalance> balances(@AuthenticationPrincipal Account account,
            @PathVariable UUID workspaceId, @RequestParam @Min(2000) @Max(2200) int year,
            @RequestParam(defaultValue = "false") boolean former,
            @RequestParam(defaultValue = "1") @Min(1) @Max(100_000) int page) {
        return policies.balances(account.id(), workspaceId, year, former, page);
    }

    @GetMapping("/leave-balances/{membershipId}/closing")
    LeavePolicies.Balance closing(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable UUID membershipId) {
        return policies.closing(account.id(), workspaceId, membershipId);
    }

    @PutMapping("/leave-balances/{membershipId}/employment")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void employ(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable UUID membershipId, @Valid @RequestBody Employment body) {
        policies.employ(account.id(), workspaceId, membershipId, body.startedOn(), body.endedOn());
    }

    @PutMapping("/leave-balances/{membershipId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void entitle(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable UUID membershipId, @Valid @RequestBody Entitlement body) {
        policies.entitle(account.id(), workspaceId, membershipId, body.year(), body.days());
    }
}
