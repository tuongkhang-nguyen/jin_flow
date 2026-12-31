package vn.jinflow.backend.forms;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.http.HttpStatus;
import tools.jackson.core.JacksonException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;
import vn.jinflow.backend.forms.FormDefinition.Branch;
import vn.jinflow.backend.forms.FormDefinition.Check;
import vn.jinflow.backend.forms.FormDefinition.Condition;
import vn.jinflow.backend.forms.FormDefinition.Field;
import vn.jinflow.backend.forms.FormDefinition.Kind;
import vn.jinflow.backend.forms.FormDefinition.Operator;
import vn.jinflow.backend.forms.FormDefinition.Rule;
import vn.jinflow.backend.forms.FormDefinition.Step;
import vn.jinflow.backend.forms.FormDefinition.Subject;
import vn.jinflow.backend.organization.Responsibles;
import vn.jinflow.backend.shared.DomainException;
import vn.jinflow.backend.workflow.Route;
import vn.jinflow.backend.workflow.RouteStep;

/**
 * Checks definitions and answers. Answers are text by field ID: ISO dates, periods as {@code from/to}, numbers with a
 * decimal point, amounts in whole dong, and option IDs. A table is a JSON list of rows, each with text by column ID.
 */
final class FormRules {
    static final int MAX_TEXT = 200;
    static final int MAX_LONG_TEXT = 2000;
    static final int MAX_DAYS = 366;
    /** Steps one request can pass through. */
    static final int MAX_STEPS = 10;
    static final int MAX_DEPTH = 2;
    static final int MAX_NODES = 60;
    static final int MAX_TABLES = 3;
    static final int MAX_ROWS = 50;
    /** Characters of one answer. Only a table comes close. */
    static final int MAX_ANSWER = 100_000;
    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final String UUID_PATTERN = "[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}";
    private static final BigDecimal MAX_NUMBER = new BigDecimal("1000000");
    private static final BigDecimal MAX_MONEY = new BigDecimal("1000000000000");
    private static final LocalDate FIRST_DATE = LocalDate.of(1900, 1, 1);
    private static final LocalDate LAST_DATE = LocalDate.of(2199, 12, 31);

    private FormRules() {}

    static void requirePublishable(FormDefinition definition) {
        if (definition.fields().isEmpty()) {
            throw invalid("FORM_FIELDS_REQUIRED");
        }
        var ids = new HashSet<String>();
        var labels = new HashSet<String>();
        for (var field : definition.fields()) {
            if (!ids.add(field.id()) || field.label().isBlank() || !labels.add(key(field.label()))) {
                throw invalid("FORM_FIELD_INVALID");
            }
            if (field.kind() == Kind.CHOICE) {
                requireOptions(field);
            }
            if (field.kind() == Kind.TABLE) {
                requireTable(field);
            }
        }
        definition.fields().forEach(field -> requireShown(definition, field));
        if (definition.fields().stream().filter(field -> field.kind() == Kind.TABLE).count() > MAX_TABLES) {
            throw invalid("FORM_TABLE_INVALID");
        }
        requireStorable(definition);
        // Without it, some answers would leave a request with nobody to approve it.
        if (!approved(definition.steps())) {
            throw invalid("FORM_STEPS_REQUIRED");
        }
        if (longest(definition.steps()) > MAX_STEPS) {
            throw invalid("FORM_TOO_COMPLEX");
        }
        requireSteps(definition, definition.steps());
    }

    /** Also holds for drafts, which may otherwise be unfinished. */
    static void requireStorable(FormDefinition definition) {
        if (depth(definition.steps()) > MAX_DEPTH || nodes(definition.steps()) > MAX_NODES) {
            throw invalid("FORM_TOO_COMPLEX");
        }
        if (definition.fields().stream().map(Field::columns).filter(Objects::nonNull).flatMap(List::stream)
                .anyMatch(column -> column.columns() != null)) {
            throw invalid("FORM_TABLE_INVALID");
        }
    }

    private static void requireSteps(FormDefinition definition, List<Step> steps) {
        for (var step : steps) {
            if (step.forks()) {
                requireBranches(definition, step.branches());
                continue;
            }
            var approvers = step.people();
            if (step.informing()) {
                if (!distinct(approvers)) {
                    throw invalid("FORM_STEP_INVALID");
                }
                continue;
            }
            boolean grouped = approvers.stream().anyMatch(approver -> approver.kind() == RouteStep.Kind.GROUP);
            // Naming the same approver twice would look like two consents.
            if (!distinct(approvers) || grouped && approvers.size() > 1
                    || (approvers.size() > 1) != (step.mode() != null)) {
                throw invalid("FORM_STEP_INVALID");
            }
            // The members of a group have different managers, so there is no one to take over.
            if (step.deadline() != null && (!step.deadline().complete() || grouped && step.deadline().escalate())) {
                throw invalid("FORM_DEADLINE_INVALID");
            }
            if (step.condition() != null) {
                requireCondition(definition, step.condition());
            }
        }
    }

    private static boolean distinct(List<RouteStep.Approver> people) {
        return people.stream().allMatch(RouteStep.Approver::complete)
                && new HashSet<>(people).size() == people.size();
    }

    private static void requireBranches(FormDefinition definition, List<Branch> branches) {
        var names = new HashSet<String>();
        for (var branch : branches) {
            boolean last = branch == branches.getLast();
            if (branches.size() < 2 || last != (branch.when() == null) || branch.name().isBlank()
                    || !names.add(key(branch.name()))) {
                throw invalid("FORM_BRANCH_INVALID");
            }
            if (!last) {
                branch.when().checks().forEach(check -> requireCheck(definition, check));
            }
            requireSteps(definition, branch.steps());
        }
    }

    /** Whether somebody approves whatever the answers are. */
    private static boolean approved(List<Step> steps) {
        return steps.stream().anyMatch(step -> step.forks()
                ? step.branches().stream().allMatch(branch -> approved(branch.steps()))
                : !step.informing() && step.condition() == null);
    }

    private static int longest(List<Step> steps) {
        return steps.stream().mapToInt(step -> step.forks()
                ? step.branches().stream().mapToInt(branch -> longest(branch.steps())).max().orElse(0)
                : step.informing() ? 0 : 1).sum();
    }

    private static int depth(List<Step> steps) {
        return steps.stream().filter(Step::forks).flatMap(step -> step.branches().stream())
                .mapToInt(branch -> 1 + depth(branch.steps())).max().orElse(0);
    }

    private static int nodes(List<Step> steps) {
        return steps.stream().mapToInt(step -> 1 + (step.forks()
                ? step.branches().stream().mapToInt(branch -> 1 + nodes(branch.steps())).sum() : 0)).sum();
    }

    /** Returns the answers in one spelling, without empty ones and without those to fields that are not asked for. */
    static Map<String, String> answers(FormDefinition definition, Map<String, String> data) {
        if (data.keySet().stream().anyMatch(id -> definition.field(id) == null)) {
            throw invalid("FORM_DATA_INVALID");
        }
        var answers = new TreeMap<String, String>();
        for (var field : definition.fields()) {
            String value = data.get(field.id());
            if (!shown(field, data)) {
                continue;
            }
            if (value == null || value.isBlank()) {
                if (field.required()) {
                    throw invalid("FORM_DATA_INVALID");
                }
                continue;
            }
            answers.put(field.id(), normalize(field, value).orElseThrow(() -> invalid("FORM_DATA_INVALID")));
        }
        return answers;
    }

    /** The field it depends on is always asked for itself, so one look is enough. */
    private static boolean shown(Field field, Map<String, String> data) {
        var when = field.showWhen();
        return when == null || !blank(data.get(when.fieldId()))
                && when.optionIds().contains(data.get(when.fieldId()).strip());
    }

    /** Empty while the answer it depends on is missing or not valid yet. */
    static Optional<Boolean> applies(FormDefinition definition, Condition condition, Map<String, String> data) {
        if (condition == null) {
            return Optional.of(true);
        }
        var field = definition.field(condition.fieldId());
        String value = data.get(condition.fieldId());
        if (field == null || value == null || value.isBlank()) {
            return Optional.empty();
        }
        return normalize(field, value).map(answer -> field.kind() == Kind.CHOICE
                ? condition.optionIds().contains(answer) : size(field, answer).compareTo(condition.atLeast()) >= 0);
    }

    /** Where a complete set of answers leads to. */
    static Route route(FormDefinition definition, Responsibles.Place requester, Map<String, String> answers) {
        var steps = new ArrayList<RouteStep>();
        var informs = new ArrayList<Route.Inform>();
        for (var planned : plan(definition, requester, answers)) {
            if (!planned.applies().orElseThrow()) {
                continue;
            }
            if (planned.step().informing()) {
                informs.add(new Route.Inform(steps.size(), planned.step().people()));
            } else {
                steps.add(planned.step().route());
            }
        }
        return new Route(steps, informs);
    }

    /** A step and whether the request reaches it. Empty while an answer that decides it is missing. */
    record Planned(Step step, Optional<Boolean> applies) {}

    /** One entry for each of {@link FormDefinition#stops}, in the same order. */
    static List<Planned> plan(FormDefinition definition, Responsibles.Place requester, Map<String, String> data) {
        var planned = new ArrayList<Planned>();
        plan(definition, requester, data, definition.steps(), Optional.of(true), planned);
        return planned;
    }

    private static void plan(FormDefinition definition, Responsibles.Place requester, Map<String, String> data,
            List<Step> steps, Optional<Boolean> reached, List<Planned> planned) {
        for (var step : steps) {
            if (!step.forks()) {
                planned.add(new Planned(step, both(reached, applies(definition, step.condition(), data))));
                continue;
            }
            var left = reached;
            for (var branch : step.branches()) {
                var holds = branch.when() == null ? Optional.of(true)
                        : holds(definition, branch.when(), requester, data);
                plan(definition, requester, data, branch.steps(), both(left, holds), planned);
                left = both(left, holds.map(value -> !value));
            }
        }
    }

    private static Optional<Boolean> holds(FormDefinition definition, Rule rule, Responsibles.Place requester,
            Map<String, String> data) {
        var results = rule.checks().stream().map(check -> holds(definition, check, requester, data)).toList();
        // One answer can settle it while others are still missing.
        boolean settles = rule.match() == FormDefinition.Match.ANY;
        if (results.contains(Optional.of(settles))) {
            return Optional.of(settles);
        }
        return results.contains(Optional.<Boolean>empty()) ? Optional.empty() : Optional.of(!settles);
    }

    private static Optional<Boolean> holds(FormDefinition definition, Check check, Responsibles.Place requester,
            Map<String, String> data) {
        boolean in = check.operator() == Operator.IN;
        if (check.subject() == Subject.DEPARTMENT) {
            return Optional.of(in == requester.departments().stream().map(UUID::toString)
                    .anyMatch(check.values()::contains));
        }
        if (check.subject() == Subject.POSITION) {
            return Optional.of(in == (requester.position() != null
                    && check.values().contains(requester.position().toString())));
        }
        var field = definition.field(check.fieldId());
        String value = data.get(check.fieldId());
        if (field == null || value == null || value.isBlank()) {
            return Optional.empty();
        }
        return normalize(field, value).map(answer -> switch (check.operator()) {
            case IN, NOT_IN -> in == check.values().contains(answer);
            case AT_LEAST -> size(field, answer).compareTo(check.from()) >= 0;
            case BELOW -> size(field, answer).compareTo(check.to()) < 0;
            case BETWEEN -> size(field, answer).compareTo(check.from()) >= 0
                    && size(field, answer).compareTo(check.to()) <= 0;
        });
    }

    private static Optional<Boolean> both(Optional<Boolean> first, Optional<Boolean> second) {
        if (first.equals(Optional.of(false)) || second.equals(Optional.of(false))) {
            return Optional.of(false);
        }
        return first.isEmpty() || second.isEmpty() ? Optional.empty() : Optional.of(true);
    }

    private static Optional<String> normalize(Field field, String raw) {
        String value = raw.strip();
        // PostgreSQL cannot store it.
        if (value.indexOf(0) >= 0) {
            return Optional.empty();
        }
        try {
            return switch (field.kind()) {
                case TEXT -> value.length() <= MAX_TEXT && value.lines().count() == 1
                        ? Optional.of(value) : Optional.empty();
                case LONG_TEXT -> value.length() <= MAX_LONG_TEXT ? Optional.of(value) : Optional.empty();
                case DATE -> date(value).map(LocalDate::toString);
                case PERIOD -> period(value);
                case NUMBER -> number(value, 2, MAX_NUMBER);
                case MONEY -> number(value, 0, MAX_MONEY);
                case CHOICE -> field.options().stream().map(FormDefinition.Option::id).filter(value::equals)
                        .findFirst();
                case TABLE -> table(field, value);
            };
        } catch (DateTimeParseException exception) {
            return Optional.empty();
        }
    }

    /** Empty rows are left out. Products are worked out here, whatever the client sent for them. */
    private static Optional<String> table(Field field, String value) {
        List<Map<String, String>> given;
        try {
            given = rows(value);
        } catch (JacksonException exception) {
            return Optional.empty();
        }
        if (given == null || given.size() > MAX_ROWS) {
            return Optional.empty();
        }
        var rows = new ArrayList<Map<String, String>>();
        for (var row : given) {
            if (row == null || row.keySet().stream().anyMatch(id -> field.column(id) == null)) {
                return Optional.empty();
            }
            var filled = field.columns().stream().filter(column -> !column.computed()).toList();
            if (filled.stream().allMatch(column -> blank(row.get(column.id())))) {
                continue;
            }
            var cells = new TreeMap<String, String>();
            for (var column : filled) {
                String cell = row.get(column.id());
                if (blank(cell)) {
                    if (column.required()) {
                        return Optional.empty();
                    }
                    continue;
                }
                var answer = normalize(column, cell);
                if (answer.isEmpty()) {
                    return Optional.empty();
                }
                cells.put(column.id(), answer.get());
            }
            for (var column : field.columns()) {
                if (!column.computed() || !cells.keySet().containsAll(column.factors())) {
                    continue;
                }
                var product = column.factors().stream().map(cells::get).map(BigDecimal::new)
                        .reduce(BigDecimal.ONE, BigDecimal::multiply).setScale(0, RoundingMode.HALF_UP);
                if (product.compareTo(MAX_MONEY) > 0) {
                    return Optional.empty();
                }
                cells.put(column.id(), product.toPlainString());
            }
            rows.add(cells);
        }
        String answer = JSON.writeValueAsString(rows);
        boolean valid = !rows.isEmpty()
                && (field.totalOf() == null || size(field, answer).compareTo(MAX_MONEY) <= 0);
        return valid ? Optional.of(answer) : Optional.empty();
    }

    private static List<Map<String, String>> rows(String value) {
        return JSON.readValue(value, new TypeReference<>() {});
    }

    private static boolean blank(String value) {
        return value == null || value.isBlank();
    }

    private static Optional<LocalDate> date(String value) {
        var date = LocalDate.parse(value);
        return date.isBefore(FIRST_DATE) || date.isAfter(LAST_DATE) ? Optional.empty() : Optional.of(date);
    }

    private static Optional<String> period(String value) {
        String[] ends = value.split("/", -1);
        if (ends.length != 2) {
            return Optional.empty();
        }
        var from = date(ends[0]);
        var to = date(ends[1]);
        if (from.isEmpty() || to.isEmpty() || to.get().isBefore(from.get())
                || ChronoUnit.DAYS.between(from.get(), to.get()) >= MAX_DAYS) {
            return Optional.empty();
        }
        return Optional.of(from.get() + "/" + to.get());
    }

    private static Optional<String> number(String value, int decimals, BigDecimal max) {
        // The pattern also keeps exponents out, which could expand to enormous numbers.
        if (!value.matches("\\d{1,13}(\\.\\d{1,2})?")) {
            return Optional.empty();
        }
        var number = new BigDecimal(value).stripTrailingZeros();
        return number.scale() > decimals || number.compareTo(max) > 0
                ? Optional.empty() : Optional.of(number.toPlainString());
    }

    /** The number itself, the days of a period with both ends counted, or the total of a table. */
    private static BigDecimal size(Field field, String answer) {
        if (field.kind() == Kind.TABLE) {
            return rows(answer).stream().map(row -> row.get(field.totalOf())).filter(Objects::nonNull)
                    .map(BigDecimal::new).reduce(BigDecimal.ZERO, BigDecimal::add);
        }
        if (field.kind() != Kind.PERIOD) {
            return new BigDecimal(answer);
        }
        String[] ends = answer.split("/");
        return BigDecimal.valueOf(ChronoUnit.DAYS.between(LocalDate.parse(ends[0]), LocalDate.parse(ends[1])) + 1);
    }

    private static void requireOptions(Field field) {
        var ids = new HashSet<String>();
        var labels = new HashSet<String>();
        if (field.options() == null || field.options().size() < 2 || !field.options().stream().allMatch(option ->
                !option.label().isBlank() && ids.add(option.id()) && labels.add(key(option.label())))) {
            throw invalid("FORM_OPTIONS_INVALID");
        }
    }

    private static void requireShown(FormDefinition definition, Field field) {
        var when = field.showWhen();
        if (when == null) {
            return;
        }
        var decider = definition.field(when.fieldId());
        if (decider == null || decider.kind() != Kind.CHOICE || decider.showWhen() != null
                || !offers(decider, when.optionIds())) {
            throw invalid("FORM_SHOWN_INVALID");
        }
    }

    private static void requireTable(Field table) {
        var ids = new HashSet<String>();
        var labels = new HashSet<String>();
        var columns = table.columns();
        if (columns == null || columns.stream().allMatch(Field::computed)
                || !columns.stream().allMatch(column -> ids.add(column.id()) && !column.label().isBlank()
                        && column.showWhen() == null
                        && labels.add(key(column.label())) && fits(table, column))
                || table.totalOf() != null && (table.column(table.totalOf()) == null
                        || !numeric(table.column(table.totalOf()).kind()))) {
            throw invalid("FORM_TABLE_INVALID");
        }
        columns.stream().filter(column -> column.kind() == Kind.CHOICE).forEach(FormRules::requireOptions);
    }

    private static boolean fits(Field table, Field column) {
        if (!column.computed()) {
            return switch (column.kind()) {
                case TEXT, DATE, NUMBER, MONEY, CHOICE -> true;
                case LONG_TEXT, PERIOD, TABLE -> false;
            };
        }
        // One of each, so the result is an amount.
        return column.kind() == Kind.MONEY && column.factors().size() == 2 && column.factors().stream()
                .map(table::column).filter(factor -> factor != null && !factor.computed()).map(Field::kind)
                .collect(Collectors.toSet()).equals(Set.of(Kind.NUMBER, Kind.MONEY));
    }

    private static boolean numeric(Kind kind) {
        return kind == Kind.NUMBER || kind == Kind.MONEY;
    }

    private static void requireCondition(FormDefinition definition, Condition condition) {
        var field = definition.field(condition.fieldId());
        boolean valid = field != null && field.decisive() && switch (field.measured()) {
            case NUMBER, MONEY, PERIOD -> threshold(field, condition.atLeast());
            case CHOICE -> offers(field, condition.optionIds());
            case TEXT, LONG_TEXT, DATE, TABLE -> false;
        };
        if (!valid) {
            throw invalid("FORM_CONDITION_INVALID");
        }
    }

    private static void requireCheck(FormDefinition definition, Check check) {
        boolean listed = check.operator() == Operator.IN || check.operator() == Operator.NOT_IN;
        boolean valid;
        if (check.subject() == Subject.FIELD) {
            var field = check.fieldId() == null ? null : definition.field(check.fieldId());
            valid = field != null && field.decisive() && switch (field.measured()) {
                case NUMBER, MONEY, PERIOD -> switch (check.operator()) {
                    case AT_LEAST -> threshold(field, check.from());
                    case BELOW -> threshold(field, check.to());
                    case BETWEEN -> (threshold(field, check.from()) || isZero(check.from()))
                            && threshold(field, check.to()) && check.from().compareTo(check.to()) <= 0;
                    case IN, NOT_IN -> false;
                };
                case CHOICE -> listed && offers(field, check.values());
                case TEXT, LONG_TEXT, DATE, TABLE -> false;
            };
        } else {
            valid = listed && check.values() != null && !check.values().isEmpty()
                    && check.values().stream().allMatch(value -> value.matches(UUID_PATTERN));
        }
        if (!valid) {
            throw invalid("FORM_CONDITION_INVALID");
        }
    }

    private static boolean isZero(BigDecimal value) {
        return value != null && value.signum() == 0;
    }

    private static boolean threshold(Field field, BigDecimal value) {
        return value != null && value.signum() > 0 && value.compareTo(MAX_MONEY) <= 0
                && value.stripTrailingZeros().scale() <= (field.measured() == Kind.NUMBER ? 2 : 0);
    }

    private static boolean offers(Field field, List<String> optionIds) {
        return optionIds != null && !optionIds.isEmpty()
                && field.options().stream().map(FormDefinition.Option::id).toList().containsAll(optionIds);
    }

    private static String key(String label) {
        return label.strip().toLowerCase(Locale.ROOT);
    }

    static DomainException invalid(String code) {
        return new DomainException(HttpStatus.BAD_REQUEST, code);
    }
}
