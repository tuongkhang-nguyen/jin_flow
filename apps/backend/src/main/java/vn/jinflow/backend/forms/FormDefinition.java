package vn.jinflow.backend.forms;

import java.math.BigDecimal;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Stream;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import vn.jinflow.backend.workflow.Deadline;
import vn.jinflow.backend.workflow.RouteStep;

/**
 * Fields and approval steps of a request type. The annotations bound what a draft may hold; {@link FormRules} decides
 * whether it is complete enough to publish. Releases are never rewritten, so what was added later is left out of the
 * stored form where it is not used.
 */
public record FormDefinition(@NotNull @Size(max = 30) List<@NotNull @Valid Field> fields,
        @NotNull @Size(max = 10) List<@NotNull @Valid Step> steps,
        @JsonInclude(JsonInclude.Include.NON_NULL) @Size(max = 60) String category,
        @JsonInclude(JsonInclude.Include.NON_NULL) @Size(max = 200) String description) {
    static final String ID = "[A-Za-z0-9-]{1,40}";

    public enum Kind { TEXT, LONG_TEXT, DATE, PERIOD, NUMBER, MONEY, CHOICE, TABLE }

    public record Option(@NotNull @Pattern(regexp = ID) String id, @NotNull @Size(max = 100) String label) {}

    /**
     * IDs stay the same when a label changes, so stored answers keep their meaning. A table has {@code columns}, and
     * may name the one that is added up in {@code totalOf}. A column with {@code factors} is not filled in: it is the
     * product of a number and an amount in the same row. A field with {@code showWhen} is only asked for after one of
     * the named options was chosen.
     */
    public record Field(@NotNull @Pattern(regexp = ID) String id, @NotNull @Size(max = 100) String label,
            @NotNull Kind kind, boolean required, @Size(max = 200) String hint, @Size(max = 20) String unit,
            @Size(max = 20) List<@NotNull @Valid Option> options,
            @JsonInclude(JsonInclude.Include.NON_NULL) @Size(max = 8) List<@NotNull @Valid Field> columns,
            @JsonInclude(JsonInclude.Include.NON_NULL) @Pattern(regexp = ID) String totalOf,
            @JsonInclude(JsonInclude.Include.NON_NULL) @Size(max = 2)
            List<@NotNull @Pattern(regexp = ID) String> factors,
            @JsonInclude(JsonInclude.Include.NON_NULL) @Valid Shown showWhen) {
        /** Whether every request has an answer to it, so that the route can depend on it. */
        @JsonIgnore
        boolean decisive() {
            return required && showWhen == null;
        }

        @JsonIgnore
        Field column(String id) {
            return columns.stream().filter(column -> column.id().equals(id)).findFirst().orElse(null);
        }

        @JsonIgnore
        boolean computed() {
            return factors != null;
        }

        /** What a condition compares: the total of a table, otherwise the answer itself. */
        @JsonIgnore
        Kind measured() {
            var total = kind == Kind.TABLE && columns != null && totalOf != null ? column(totalOf) : null;
            return total == null ? kind : total.kind();
        }
    }

    public record Shown(@NotNull @Pattern(regexp = ID) String fieldId,
            @NotNull @Size(max = 20) List<@NotNull @Pattern(regexp = ID) String> optionIds) {}

    /** A number, amount or length in days of at least {@code atLeast}, or one of the given options. */
    public record Condition(@NotNull @Pattern(regexp = ID) String fieldId, BigDecimal atLeast,
            @Size(max = 20) List<@NotNull @Pattern(regexp = ID) String> optionIds) {}

    /** What a check looks at: an answer, or where the requester works on the day of sending. */
    public enum Subject { FIELD, DEPARTMENT, POSITION }

    /** {@code BETWEEN} includes both ends. */
    public enum Operator { AT_LEAST, BELOW, BETWEEN, IN, NOT_IN }

    public enum Match { ALL, ANY }

    /** {@code values} are option, department or position IDs. A department includes the ones below it. */
    public record Check(@NotNull Subject subject, @Pattern(regexp = ID) String fieldId, @NotNull Operator operator,
            BigDecimal from, BigDecimal to, @Size(max = 20) List<@NotNull @Pattern(regexp = ID) String> values) {}

    public record Rule(@NotNull Match match, @NotNull @Size(min = 1, max = 5) List<@NotNull @Valid Check> checks) {}

    /** The first branch whose rule holds is taken. The last one has no rule and takes what is left. */
    public record Branch(@NotNull @Size(max = 60) String name, @Valid Rule when,
            @NotNull @Size(max = 10) List<@NotNull @Valid Step> steps) {}

    /**
     * Approvers, {@code branches} or {@code informs}. {@code others} decide at the same time as the first approver,
     * under {@code mode}. Null for one approver. {@code informs} are people who may read the request from here on.
     * {@code name} is what the workspace calls the step.
     */
    public record Step(RouteStep.Kind kind, @Min(1) @Max(3) Integer level, UUID positionId,
            @Valid Condition condition, RouteStep.Mode mode,
            @Size(max = RouteStep.MAX_OTHERS) List<RouteStep.@NotNull @Valid Approver> others,
            @JsonInclude(JsonInclude.Include.NON_NULL) UUID departmentId,
            @JsonInclude(JsonInclude.Include.NON_NULL) UUID memberId,
            @JsonInclude(JsonInclude.Include.NON_NULL) @Size(min = 1, max = 6) List<@NotNull @Valid Branch> branches,
            @JsonInclude(JsonInclude.Include.NON_NULL) @Valid Deadline deadline,
            @JsonInclude(JsonInclude.Include.NON_NULL) @Size(min = 1, max = 5)
            List<RouteStep.@NotNull @Valid Approver> informs,
            @JsonInclude(JsonInclude.Include.NON_NULL) @Size(max = 60) String name) {
        @JsonIgnore
        @AssertTrue
        public boolean isExactlyOneThing() {
            return Stream.of(kind, branches, informs).filter(Objects::nonNull).count() == 1;
        }

        @JsonIgnore
        boolean forks() {
            return branches != null;
        }

        @JsonIgnore
        boolean informing() {
            return informs != null;
        }

        /** Everyone this step names, to decide or to be told. */
        @JsonIgnore
        List<RouteStep.Approver> people() {
            return informing() ? informs.stream().map(Step::clean).toList() : route().approvers();
        }

        /** Drops values that do not belong to the kind. */
        @JsonIgnore
        RouteStep route() {
            var first = clean(new RouteStep.Approver(kind, level, positionId, departmentId, memberId));
            return new RouteStep(first.kind(), first.level(), first.positionId(),
                    kind == RouteStep.Kind.GROUP ? RouteStep.Mode.ANY : mode,
                    others == null ? null : others.stream().map(Step::clean).toList(), first.departmentId(),
                    first.memberId(), deadline, name == null || name.isBlank() ? null : name.strip());
        }

        private static RouteStep.Approver clean(RouteStep.Approver approver) {
            var kind = approver.kind();
            boolean group = kind == RouteStep.Kind.GROUP;
            return new RouteStep.Approver(kind, kind == RouteStep.Kind.MANAGER ? approver.level() : null,
                    group || kind == RouteStep.Kind.POSITION ? approver.positionId() : null,
                    group || kind == RouteStep.Kind.HEAD_OF ? approver.departmentId() : null,
                    kind == RouteStep.Kind.PERSON ? approver.memberId() : null);
        }

        /** This step, or the steps of every branch, in reading order. */
        @JsonIgnore
        Stream<Step> stops() {
            return forks() ? branches.stream().flatMap(branch -> branch.steps().stream()).flatMap(Step::stops)
                    : Stream.of(this);
        }
    }

    /** Every check of every branch. */
    @JsonIgnore
    List<Check> checks() {
        return checks(steps).toList();
    }

    private static Stream<Check> checks(List<Step> steps) {
        return steps.stream().filter(Step::forks).flatMap(step -> step.branches().stream()).flatMap(branch ->
                Stream.concat(branch.when() == null ? Stream.empty() : branch.when().checks().stream(),
                        checks(branch.steps())));
    }

    Field field(String id) {
        return fields.stream().filter(field -> field.id().equals(id)).findFirst().orElse(null);
    }

    /** Every step that names people, in reading order. Previews list them the same way. */
    @JsonIgnore
    List<Step> stops() {
        return steps.stream().flatMap(Step::stops).toList();
    }
}
