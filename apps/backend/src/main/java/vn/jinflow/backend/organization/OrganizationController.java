package vn.jinflow.backend.organization;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.format.annotation.DateTimeFormat;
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
import vn.jinflow.backend.identity.Account;
import vn.jinflow.backend.shared.PageResult;

/** Each use case resolves the caller's membership and role itself. */
@RestController
@RequestMapping("/api/workspaces/{workspaceId}")
class OrganizationController {
    record DepartmentBody(@NotBlank @Size(max = 100) String name, UUID parentId, UUID headId) {}

    record PositionBody(@NotBlank @Size(max = 100) String name) {}

    record AssignmentBody(UUID departmentId, UUID positionId, UUID managerId) {}

    record DelegationBody(@NotNull UUID delegateId, @NotNull RequestType requestType, @NotNull LocalDate startsOn,
            @NotNull LocalDate endsOn) {}

    record Created(UUID id) {}

    record MyOrganization(Assignments.Current assignment, List<Delegations.Delegation> given,
            List<Delegations.Delegation> received) {}

    private final Structure structure;
    private final Assignments assignments;
    private final Delegations delegations;
    private final RequestTypes requestTypes;

    OrganizationController(Structure structure, Assignments assignments, Delegations delegations,
            RequestTypes requestTypes) {
        this.structure = structure;
        this.assignments = assignments;
        this.delegations = delegations;
        this.requestTypes = requestTypes;
    }

    @GetMapping("/request-types")
    List<RequestTypes.Listed> requestTypes(@AuthenticationPrincipal Account account,
            @PathVariable UUID workspaceId) {
        return requestTypes.published(account.id(), workspaceId);
    }

    @GetMapping("/departments")
    List<Structure.Department> departments(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId) {
        return structure.departments(account.id(), workspaceId);
    }

    @PostMapping("/departments")
    @ResponseStatus(HttpStatus.CREATED)
    Created createDepartment(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @Valid @RequestBody DepartmentBody body) {
        return new Created(structure.createDepartment(account.id(), workspaceId, body.name(), body.parentId(),
                body.headId()));
    }

    @PutMapping("/departments/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void updateDepartment(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable UUID id, @Valid @RequestBody DepartmentBody body) {
        structure.updateDepartment(account.id(), workspaceId, id, body.name(), body.parentId(), body.headId());
    }

    @DeleteMapping("/departments/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void archiveDepartment(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable UUID id) {
        structure.archiveDepartment(account.id(), workspaceId, id);
    }

    @GetMapping("/positions")
    List<Structure.Position> positions(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId) {
        return structure.positions(account.id(), workspaceId);
    }

    @PostMapping("/positions")
    @ResponseStatus(HttpStatus.CREATED)
    Created createPosition(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @Valid @RequestBody PositionBody body) {
        return new Created(structure.createPosition(account.id(), workspaceId, body.name()));
    }

    @PutMapping("/positions/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void renamePosition(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable UUID id, @Valid @RequestBody PositionBody body) {
        structure.renamePosition(account.id(), workspaceId, id, body.name());
    }

    @DeleteMapping("/positions/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void archivePosition(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable UUID id) {
        structure.archivePosition(account.id(), workspaceId, id);
    }

    @GetMapping("/assignments")
    PageResult<Assignments.Current> assignments(@AuthenticationPrincipal Account account,
            @PathVariable UUID workspaceId, @RequestParam(defaultValue = "1") @Min(1) @Max(100_000) int page) {
        return assignments.page(account.id(), workspaceId, page);
    }

    @GetMapping("/assignments/{membershipId}")
    List<Assignments.Period> history(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable UUID membershipId) {
        return assignments.history(account.id(), workspaceId, membershipId);
    }

    @PutMapping("/assignments/{membershipId}/{validFrom}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void assign(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable UUID membershipId,
            @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate validFrom,
            @Valid @RequestBody AssignmentBody body) {
        assignments.assign(account.id(), workspaceId, membershipId, validFrom, body.departmentId(),
                body.positionId(), body.managerId());
    }

    @DeleteMapping("/assignments/{membershipId}/{validFrom}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void cancelScheduled(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable UUID membershipId,
            @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate validFrom) {
        assignments.cancelScheduled(account.id(), workspaceId, membershipId, validFrom);
    }

    @GetMapping("/colleagues")
    List<Assignments.Colleague> colleagues(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @RequestParam @NotBlank @Size(min = 2, max = 100) String query) {
        return assignments.search(account.id(), workspaceId, query);
    }

    @GetMapping("/my-organization")
    MyOrganization mine(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId) {
        return new MyOrganization(assignments.mine(account.id(), workspaceId),
                delegations.given(account.id(), workspaceId), delegations.received(account.id(), workspaceId));
    }

    @GetMapping("/delegations")
    List<Delegations.Delegation> delegations(@AuthenticationPrincipal Account account,
            @PathVariable UUID workspaceId) {
        return delegations.all(account.id(), workspaceId);
    }

    @PostMapping("/delegations")
    @ResponseStatus(HttpStatus.CREATED)
    Created delegate(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @Valid @RequestBody DelegationBody body) {
        return new Created(delegations.create(account.id(), workspaceId, body.delegateId(), body.requestType(),
                body.startsOn(), body.endsOn()));
    }

    @DeleteMapping("/delegations/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void revokeDelegation(@AuthenticationPrincipal Account account, @PathVariable UUID workspaceId,
            @PathVariable UUID id) {
        delegations.revoke(account.id(), workspaceId, id);
    }
}
