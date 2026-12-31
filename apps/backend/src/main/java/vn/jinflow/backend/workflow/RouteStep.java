package vn.jinflow.backend.workflow;

import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;
import java.util.stream.Stream;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/**
 * How the approvers of one step are found. The people are looked up when the step begins (OPEN-09). {@code others}
 * decide at the same time as the first one, and {@code mode} says whose consent is needed (AP-09). Without a
 * {@code deadline} the step waits for as long as it takes. {@code name} is what the workspace calls it, if anything.
 */
public record RouteStep(Kind kind, Integer level, UUID positionId, Mode mode, List<Approver> others,
        @JsonInclude(JsonInclude.Include.NON_NULL) UUID departmentId,
        @JsonInclude(JsonInclude.Include.NON_NULL) UUID memberId,
        @JsonInclude(JsonInclude.Include.NON_NULL) Deadline deadline,
        @JsonInclude(JsonInclude.Include.NON_NULL) String name) {
    public static final int MAX_OTHERS = 4;

    /**
     * {@code DEPARTMENT_HEAD} is found from the requester, {@code HEAD_OF} is the head of the named department.
     * {@code GROUP} is everyone in a department, a position or both. It stands alone in its step, and any one of them
     * decides.
     */
    public enum Kind { MANAGER, DEPARTMENT_HEAD, POSITION, PERSON, HEAD_OF, GROUP }

    public enum Mode { ALL, ANY }

    public record Approver(@NotNull Kind kind, @Min(1) @Max(3) Integer level, UUID positionId,
            @JsonInclude(JsonInclude.Include.NON_NULL) UUID departmentId,
            @JsonInclude(JsonInclude.Include.NON_NULL) UUID memberId) {
        /** Whether it names everything its kind needs. */
        @JsonIgnore
        public boolean complete() {
            return switch (kind) {
                case MANAGER -> level != null;
                case DEPARTMENT_HEAD -> true;
                case POSITION -> positionId != null;
                case PERSON -> memberId != null;
                case HEAD_OF -> departmentId != null;
                case GROUP -> departmentId != null || positionId != null;
            };
        }
    }

    /** The line of managers above the requester, one per level. */
    public static List<RouteStep> managers(int levels) {
        return IntStream.rangeClosed(1, levels)
                .mapToObj(level -> new RouteStep(Kind.MANAGER, level, null, null, null, null, null, null, null))
                .toList();
    }

    /** The position in this list is the slot of the approver, except in a group, where every member has a slot. */
    @JsonIgnore
    public List<Approver> approvers() {
        return Stream.concat(Stream.of(new Approver(kind, level, positionId, departmentId, memberId)),
                others == null ? Stream.empty() : others.stream()).toList();
    }

    @JsonIgnore
    boolean any() {
        return mode == Mode.ANY;
    }

    @JsonIgnore
    boolean group() {
        return kind == Kind.GROUP;
    }
}
