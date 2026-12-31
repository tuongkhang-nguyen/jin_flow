package vn.jinflow.backend.requests;

import java.time.LocalDate;
import java.util.List;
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
import vn.jinflow.backend.forms.FormRequests;
import vn.jinflow.backend.identity.Account;
import vn.jinflow.backend.jinzai.LeaveRequests;
import vn.jinflow.backend.shared.PageResult;
import vn.jinflow.backend.workflow.Approvals;

/** Requests of every type. The approval core checks access before any content is read. */
@RestController
@RequestMapping("/api/workspaces/{workspaceId}/requests")
class RequestController {
    /** {@code leave} is present for leave only. */
    record Item(Approvals.Summary request, LeaveRequests.Listed leave) {}

    /** Leave only: when, and whether it was or asks to be cancelled. The kind of leave is left out on purpose. */
    record LeaveDates(LocalDate startsOn, LocalDate endsOn, Integer cancels, boolean cancelled) {}

    record OverviewItem(Approvals.Overview request, LeaveDates leave) {}

    /**
     * Leave has {@code leave} and {@code periods}, one per round and oldest first. Configured types have {@code form}
     * instead.
     */
    record Detail(Approvals.Detail request, List<LeaveRequests.Period> periods, LeaveRequests.Links leave,
            FormRequests.Filled form) {}

    record DecisionBody(@NotNull @Min(1) Integer version, @NotNull Approvals.Decision decision,
            @Size(max = 500) String reason, @Min(1) Integer toLevel) {}

    record Version(@NotNull @Min(1) Integer version) {}

    private final Approvals approvals;
    private final LeaveRequests leaves;
    private final FormRequests forms;

    RequestController(Approvals approvals, LeaveRequests leaves, FormRequests forms) {
        this.approvals = approvals;
        this.leaves = leaves;
        this.forms = forms;
    }

    @GetMapping("/inbox")
    PageResult<Item> inbox(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @RequestParam(defaultValue = "1") @Min(1) @Max(100_000) int page) {
        return items(workspaceId, approvals.inbox(account.id(), workspaceId, page));
    }

    @GetMapping("/mine")
    PageResult<Item> mine(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @RequestParam(defaultValue = "1") @Min(1) @Max(100_000) int page) {
        return items(workspaceId, approvals.mine(account.id(), workspaceId, page));
    }

    @GetMapping("/informed")
    PageResult<Item> informed(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @RequestParam(defaultValue = "1") @Min(1) @Max(100_000) int page) {
        return items(workspaceId, approvals.informed(account.id(), workspaceId, page));
    }

    @GetMapping("/overview")
    PageResult<OverviewItem> overview(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @RequestParam(defaultValue = "1") @Min(1) @Max(100_000) int page) {
        var found = approvals.overview(account.id(), workspaceId, page);
        var leave = leaves.latest(workspaceId, found.items().stream().map(Approvals.Overview::id).toList());
        return new PageResult<>(found.items().stream()
                .map(request -> new OverviewItem(request, dates(leave.get(request.id())))).toList(),
                found.page(), found.pageSize(), found.total());
    }

    private static LeaveDates dates(LeaveRequests.Listed leave) {
        return leave == null ? null : new LeaveDates(leave.period().startsOn(), leave.period().endsOn(),
                leave.cancels(), leave.cancelled());
    }

    @GetMapping("/{requestId}")
    Detail detail(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable UUID requestId) {
        var request = approvals.detail(account.id(), workspaceId, requestId);
        return new Detail(request, leaves.periods(workspaceId, requestId),
                leaves.links(account.id(), workspaceId, requestId),
                forms.filled(workspaceId, requestId).orElse(null));
    }

    @PostMapping("/{requestId}/decision")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void decide(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable UUID requestId, @Valid @RequestBody DecisionBody body) {
        approvals.decide(account.id(), workspaceId, requestId, body.version(), body.decision(), body.reason(),
                body.toLevel());
    }

    @PostMapping("/{requestId}/withdraw")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void withdraw(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable UUID requestId, @Valid @RequestBody Version body) {
        approvals.withdraw(account.id(), workspaceId, requestId, body.version());
    }

    private PageResult<Item> items(UUID tenant, PageResult<Approvals.Summary> page) {
        var leave = leaves.latest(tenant, page.items().stream().map(Approvals.Summary::id).toList());
        return new PageResult<>(page.items().stream()
                .map(request -> new Item(request, leave.get(request.id()))).toList(),
                page.page(), page.pageSize(), page.total());
    }
}
