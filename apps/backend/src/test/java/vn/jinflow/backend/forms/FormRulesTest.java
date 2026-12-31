package vn.jinflow.backend.forms;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.IntStream;

import org.junit.jupiter.api.Test;
import vn.jinflow.backend.forms.FormDefinition.Branch;
import vn.jinflow.backend.forms.FormDefinition.Check;
import vn.jinflow.backend.forms.FormDefinition.Condition;
import vn.jinflow.backend.forms.FormDefinition.Field;
import vn.jinflow.backend.forms.FormDefinition.Kind;
import vn.jinflow.backend.forms.FormDefinition.Match;
import vn.jinflow.backend.forms.FormDefinition.Operator;
import vn.jinflow.backend.forms.FormDefinition.Option;
import vn.jinflow.backend.forms.FormDefinition.Rule;
import vn.jinflow.backend.forms.FormDefinition.Shown;
import vn.jinflow.backend.forms.FormDefinition.Step;
import vn.jinflow.backend.forms.FormDefinition.Subject;
import vn.jinflow.backend.organization.Responsibles;
import vn.jinflow.backend.workflow.Deadline;
import vn.jinflow.backend.workflow.Route;
import vn.jinflow.backend.workflow.RouteStep;
import vn.jinflow.backend.workflow.WorkingTime;

class FormRulesTest {
    private static final Step ALWAYS = new Step(RouteStep.Kind.MANAGER, 1, null, null, null, null, null, null, null,
            null, null, null);

    @Test
    void thresholdsIncludeTheirOwnValue() {
        assertApplies(Kind.NUMBER, "4", "3.99", false);
        assertApplies(Kind.NUMBER, "4", "4", true);
        assertApplies(Kind.NUMBER, "4", "4.00", true);
        assertApplies(Kind.NUMBER, "4", "10", true);
        assertApplies(Kind.MONEY, "10000000", "9999999", false);
        assertApplies(Kind.MONEY, "10000000", "10000000", true);
        // Both ends count, so this is four and five days.
        assertApplies(Kind.PERIOD, "5", "2026-12-28/2026-12-31", false);
        assertApplies(Kind.PERIOD, "5", "2026-12-28/2027-01-01", true);
    }

    @Test
    void missingOrInvalidAnswersLeaveAConditionOpen() {
        var definition = with(field(Kind.NUMBER));
        var condition = new Condition("f", BigDecimal.ONE, null);
        for (var data : List.of(Map.<String, String>of(), Map.of("f", " "), Map.of("f", "abc"))) {
            assertThat(FormRules.applies(definition, condition, data)).isEmpty();
        }
    }

    @Test
    void choicesMatchByOption() {
        var definition = with(field(Kind.CHOICE));
        var condition = new Condition("f", null, List.of("b"));
        assertThat(FormRules.applies(definition, condition, Map.of("f", "a"))).contains(false);
        assertThat(FormRules.applies(definition, condition, Map.of("f", "b"))).contains(true);
        assertThat(FormRules.applies(definition, condition, Map.of("f", "c"))).isEmpty();
    }

    @Test
    void answersAreCheckedAndSpelledOneWay() {
        assertThat(FormRules.answers(with(field(Kind.NUMBER)), Map.of("f", " 4.50 "))).containsEntry("f", "4.5");
        assertThat(FormRules.answers(with(field(Kind.NUMBER)), Map.of("f", "100"))).containsEntry("f", "100");
        assertThat(FormRules.answers(with(field(Kind.DATE)), Map.of("f", "2028-02-29"))).hasSize(1);
        rejects(Kind.NUMBER, "", "-1", "1e9", "4.555", "4,5", "1000000.01");
        rejects(Kind.MONEY, "1.5", "1000000000001");
        rejects(Kind.DATE, "2027-02-29", "0026-01-01", "01/02/2026");
        rejects(Kind.PERIOD, "2026-01-02/2026-01-01", "2026-01-01", "2026-01-01/2027-01-02");
        rejects(Kind.CHOICE, "A", "c");
        rejects(Kind.TEXT, "x".repeat(201), "a\nb", "a\0b");
        rejects(Kind.LONG_TEXT, "x".repeat(2001));
        assertThatThrownBy(() -> FormRules.answers(with(field(Kind.TEXT)), Map.of("f", "x", "other", "y")))
                .hasMessage("FORM_DATA_INVALID");
    }

    @Test
    void incompleteDefinitionsCannotBePublished() {
        var number = field(Kind.NUMBER);
        FormRules.requirePublishable(with(number));
        unpublishable("FORM_FIELDS_REQUIRED", List.of(), List.of(ALWAYS));
        unpublishable("FORM_FIELD_INVALID", List.of(number, number), List.of(ALWAYS));
        unpublishable("FORM_FIELD_INVALID", List.of(new Field("f", " ", Kind.TEXT, true, null, null,
                null, null, null, null, null)),
                List.of(ALWAYS));
        unpublishable("FORM_OPTIONS_INVALID", List.of(new Field("f", "Ô", Kind.CHOICE, true, null, null,
                List.of(new Option("a", "Một")), null, null, null, null)), List.of(ALWAYS));
        unpublishable("FORM_OPTIONS_INVALID", List.of(new Field("f", "Ô", Kind.CHOICE, true, null, null,
                List.of(new Option("a", "Một"), new Option("b", "một ")), null, null, null, null)), List.of(ALWAYS));
        unpublishable("FORM_STEPS_REQUIRED", List.of(number), List.of());
        // Small answers would have nobody to approve them.
        unpublishable("FORM_STEPS_REQUIRED", List.of(number),
                List.of(conditional(new Condition("f", BigDecimal.ONE, null))));
        unpublishable("FORM_STEP_INVALID", List.of(number),
                List.of(step(RouteStep.Kind.POSITION, null, null, null)));
        for (var condition : List.of(new Condition("gone", BigDecimal.ONE, null), new Condition("f", null, null),
                new Condition("f", BigDecimal.ZERO, null))) {
            unpublishable("FORM_CONDITION_INVALID", List.of(number), List.of(ALWAYS, conditional(condition)));
        }
        // An optional answer could be left out to avoid the extra approver.
        unpublishable("FORM_CONDITION_INVALID", List.of(new Field("f", "Ô", Kind.NUMBER, false, null,
                null, null, null, null,
                null, null)), List.of(ALWAYS, conditional(new Condition("f", BigDecimal.ONE, null))));
        unpublishable("FORM_CONDITION_INVALID", List.of(field(Kind.CHOICE)),
                List.of(ALWAYS, conditional(new Condition("f", null, List.of("c")))));
        unpublishable("FORM_CONDITION_INVALID", List.of(field(Kind.TEXT)),
                List.of(ALWAYS, conditional(new Condition("f", BigDecimal.ONE, null))));
    }

    @Test
    void parallelApproversMustBeCompleteDistinctAndHaveAMode() {
        var second = new RouteStep.Approver(RouteStep.Kind.MANAGER, 2, null, null, null);
        // A level does not belong to a department head, so these two are the same approver.
        var head = new RouteStep.Approver(RouteStep.Kind.DEPARTMENT_HEAD, null, null, null, null);
        var sameHead = new RouteStep.Approver(RouteStep.Kind.DEPARTMENT_HEAD, 3, null, null, null);
        var fields = List.of(field(Kind.NUMBER));
        FormRules.requirePublishable(new FormDefinition(fields, List.of(parallel(RouteStep.Mode.ALL, second, head)), null, null));
        for (var step : List.of(parallel(null, second), parallel(RouteStep.Mode.ANY),
                parallel(RouteStep.Mode.ALL, new RouteStep.Approver(RouteStep.Kind.MANAGER, 1, null, null, null)),
                parallel(RouteStep.Mode.ALL, head, sameHead),
                parallel(RouteStep.Mode.ALL, new RouteStep.Approver(RouteStep.Kind.POSITION, null, null, null, null)))) {
            unpublishable("FORM_STEP_INVALID", fields, List.of(step));
        }
    }

    @Test
    void theFirstBranchThatHoldsIsTakenAndTheLastTakesTheRest() {
        var definition = new FormDefinition(List.of(field(Kind.MONEY)), List.of(fork(
                branch("Lớn", any(least("50")), manager(3)),
                branch("Vừa", any(least("10")), manager(2), manager(1)),
                branch("Còn lại", null))), null, null);
        assertThat(levels(definition, "50")).containsExactly(3);
        assertThat(levels(definition, "49")).containsExactly(2, 1);
        assertThat(levels(definition, "9")).isEmpty();
        // Nothing is known about any branch until the amount is.
        assertThat(FormRules.plan(definition, NOWHERE, Map.of())).extracting(FormRules.Planned::applies)
                .containsOnly(Optional.empty());
        assertThat(FormRules.plan(definition, NOWHERE, Map.of("f", "10"))).extracting(FormRules.Planned::applies)
                .containsExactly(Optional.of(false), Optional.of(true), Optional.of(true));
    }

    @Test
    void branchesNestAndStepsInsideKeepTheirOwnCondition() {
        var inner = fork(branch("Rất lớn", any(least("90")), manager(3)), branch("Còn lại", null, manager(2)));
        var definition = new FormDefinition(List.of(field(Kind.MONEY)), List.of(fork(
                branch("Lớn", any(least("50")), inner, conditional(new Condition("f", new BigDecimal("70"), null))),
                branch("Còn lại", null, manager(1)))), null, null);
        FormRules.requirePublishable(definition);
        assertThat(levels(definition, "90")).containsExactly(3, 2);
        assertThat(levels(definition, "70")).containsExactly(2, 2);
        assertThat(levels(definition, "50")).containsExactly(2);
        assertThat(levels(definition, "49")).containsExactly(1);
    }

    @Test
    void checksCombineAndKnowWhereTheRequesterWorks() {
        var department = UUID.randomUUID();
        var position = UUID.randomUUID();
        var here = new Responsibles.Place(Set.of(UUID.randomUUID(), department), position);
        var inDepartment = new Check(Subject.DEPARTMENT, null, Operator.IN, null, null, List.of(department.toString()));
        var notInPosition = new Check(Subject.POSITION, null, Operator.NOT_IN, null, null,
                List.of(position.toString()));
        assertThat(taken(any(inDepartment), here, "1")).contains(true);
        assertThat(taken(any(inDepartment), NOWHERE, "1")).contains(false);
        assertThat(taken(any(notInPosition), here, "1")).contains(false);
        assertThat(taken(any(notInPosition), NOWHERE, "1")).contains(true);

        assertThat(taken(all(least("5"), inDepartment), here, "4")).contains(false);
        assertThat(taken(all(least("5"), inDepartment), here, "5")).contains(true);
        assertThat(taken(any(least("5"), inDepartment), here, "4")).contains(true);
        // One check can settle the rule before everything is filled in.
        assertThat(taken(any(least("5"), inDepartment), here, "")).contains(true);
        assertThat(taken(all(least("5"), inDepartment), here, "")).isEmpty();
        assertThat(taken(all(least("5"), inDepartment), NOWHERE, "")).contains(false);

        var below = new Check(Subject.FIELD, "f", Operator.BELOW, null, new BigDecimal("5"), null);
        var between = new Check(Subject.FIELD, "f", Operator.BETWEEN, new BigDecimal("5"), new BigDecimal("7"), null);
        assertThat(List.of(taken(any(below), here, "4"), taken(any(below), here, "5")))
                .containsExactly(Optional.of(true), Optional.of(false));
        assertThat(List.of("4", "5", "7", "8").stream().map(value -> taken(any(between), here, value).orElseThrow()))
                .containsExactly(false, true, true, false);
    }

    @Test
    void branchesThatCouldLoseARequestCannotBePublished() {
        var money = List.of(field(Kind.MONEY));
        var rest = branch("Còn lại", null, manager(1));
        // Large amounts would have nobody.
        unpublishable("FORM_STEPS_REQUIRED", money, List.of(fork(branch("Lớn", any(least("5"))), rest)));
        FormRules.requirePublishable(new FormDefinition(money,
                List.of(manager(1), fork(branch("Lớn", any(least("5")), manager(2)), branch("Còn lại", null))), null, null));
        for (var fork : List.of(fork(rest), fork(branch("Lớn", any(least("5")), manager(1))),
                fork(branch("A", any(least("5")), manager(1)), branch("B", any(least("4")), manager(1))),
                fork(branch("A", null, manager(1)), rest),
                fork(branch(" ", any(least("5")), manager(1)), rest),
                fork(branch("còn lại ", any(least("5")), manager(1)), rest))) {
            unpublishable("FORM_BRANCH_INVALID", money, List.of(fork));
        }
        for (var check : List.of(least("0"), new Check(Subject.FIELD, "gone", Operator.AT_LEAST, BigDecimal.ONE, null,
                        null), new Check(Subject.FIELD, "f", Operator.BELOW, BigDecimal.ONE, null, null),
                new Check(Subject.FIELD, "f", Operator.BETWEEN, BigDecimal.TEN, BigDecimal.ONE, null),
                new Check(Subject.FIELD, "f", Operator.BETWEEN, null, BigDecimal.ONE, null),
                new Check(Subject.FIELD, "f", Operator.IN, null, null, List.of("a")),
                new Check(Subject.DEPARTMENT, null, Operator.IN, null, null, List.of()),
                new Check(Subject.POSITION, null, Operator.IN, null, null, List.of("a")),
                new Check(Subject.POSITION, null, Operator.AT_LEAST, BigDecimal.ONE, null, null))) {
            unpublishable("FORM_CONDITION_INVALID", money,
                    List.of(fork(branch("Lớn", any(check), manager(2)), rest)));
        }
        var deep = fork(branch("1", any(least("5")), fork(branch("2", any(least("6")),
                fork(branch("3", any(least("7")), manager(1)), rest)), rest)), rest);
        unpublishable("FORM_TOO_COMPLEX", money, List.of(deep));
        // Eleven steps in a row, although no list has more than ten.
        var ten = IntStream.range(0, 10).mapToObj(n -> manager(1)).toArray(Step[]::new);
        unpublishable("FORM_TOO_COMPLEX", money,
                List.of(manager(1), fork(branch("Lớn", any(least("5")), ten), rest)));
    }

    @Test
    void newApproversMustBeNamedAndAGroupStandsAlone() {
        var fields = List.of(field(Kind.NUMBER));
        var id = UUID.randomUUID();
        for (var kind : List.of(RouteStep.Kind.PERSON, RouteStep.Kind.HEAD_OF, RouteStep.Kind.GROUP)) {
            unpublishable("FORM_STEP_INVALID", fields, List.of(step(kind, null, null, null)));
        }
        for (var step : List.of(step(RouteStep.Kind.PERSON, null, null, id), step(RouteStep.Kind.HEAD_OF, null, id, null),
                step(RouteStep.Kind.GROUP, id, null, null), step(RouteStep.Kind.GROUP, null, id, null),
                step(RouteStep.Kind.GROUP, id, id, null))) {
            FormRules.requirePublishable(new FormDefinition(fields, List.of(step), null, null));
        }
        assertThat(step(RouteStep.Kind.GROUP, null, id, null).route().mode()).isEqualTo(RouteStep.Mode.ANY);
        unpublishable("FORM_STEP_INVALID", fields, List.of(parallel(RouteStep.Mode.ANY,
                new RouteStep.Approver(RouteStep.Kind.GROUP, null, id, null, null))));
    }

    private static final Responsibles.Place NOWHERE = new Responsibles.Place(Set.of(), null);

    private static List<Integer> levels(FormDefinition definition, String answer) {
        return FormRules.route(definition, NOWHERE, Map.of("f", answer)).steps().stream().map(RouteStep::level).toList();
    }

    private static Optional<Boolean> taken(Rule rule, Responsibles.Place place, String answer) {
        var definition = new FormDefinition(List.of(field(Kind.NUMBER)),
                List.of(fork(branch("Có", rule, manager(1)), branch("Còn lại", null, manager(2)))), null, null);
        return FormRules.plan(definition, place, Map.of("f", answer)).getFirst().applies();
    }

    @Test
    void peopleAreInformedWhereTheRoutePassesThem() {
        var boss = new RouteStep.Approver(RouteStep.Kind.MANAGER, 1, null, null, null);
        var other = new RouteStep.Approver(RouteStep.Kind.PERSON, null, null, null, UUID.randomUUID());
        var definition = new FormDefinition(List.of(field(Kind.MONEY)), List.of(inform(boss), manager(1),
                fork(branch("Lớn", any(least("50")), inform(other), manager(2)), branch("Còn lại", null)),
                inform(boss, other)), null, null);
        FormRules.requirePublishable(definition);
        var large = FormRules.route(definition, NOWHERE, Map.of("f", "50"));
        assertThat(large.steps()).hasSize(2);
        assertThat(large.informs()).containsExactly(new Route.Inform(0, List.of(boss)),
                new Route.Inform(1, List.of(other)), new Route.Inform(2, List.of(boss, other)));
        assertThat(FormRules.route(definition, NOWHERE, Map.of("f", "9")).informs()).extracting(Route.Inform::after)
                .containsExactly(0, 1);
        // Telling somebody is not an approval, and does not make the way longer.
        var fields = List.of(field(Kind.MONEY));
        unpublishable("FORM_STEPS_REQUIRED", fields, List.of(inform(boss)));
        unpublishable("FORM_STEP_INVALID", fields, List.of(ALWAYS, inform(boss, boss)));
        unpublishable("FORM_STEP_INVALID", fields,
                List.of(ALWAYS, inform(new RouteStep.Approver(RouteStep.Kind.PERSON, null, null, null, null))));
        FormRules.requirePublishable(new FormDefinition(fields, List.of(fork(
                branch("A", any(least("1")), manager(1), manager(1), manager(1), manager(1), manager(1)),
                branch("Còn lại", null, manager(1))), manager(1), manager(1), manager(1), manager(1), manager(1),
                inform(boss)), null, null));
    }

    @Test
    void deadlinesMustBeCompleteAndHaveSomeoneToTakeOver() {
        var group = UUID.randomUUID();
        var fields = List.of(field(Kind.MONEY));
        for (var step : List.of(timed(RouteStep.Kind.MANAGER, null, 2, WorkingTime.Unit.DAYS, 1, true),
                timed(RouteStep.Kind.MANAGER, null, 200, WorkingTime.Unit.HOURS, null, false),
                timed(RouteStep.Kind.GROUP, group, 4, WorkingTime.Unit.HOURS, 1, false))) {
            FormRules.requirePublishable(new FormDefinition(fields, List.of(step), null, null));
        }
        for (var step : List.of(timed(RouteStep.Kind.MANAGER, null, null, WorkingTime.Unit.DAYS, null, false),
                timed(RouteStep.Kind.MANAGER, null, 61, WorkingTime.Unit.DAYS, null, false),
                timed(RouteStep.Kind.MANAGER, null, 2, WorkingTime.Unit.DAYS, 2, false),
                timed(RouteStep.Kind.GROUP, group, 4, WorkingTime.Unit.HOURS, null, true))) {
            unpublishable("FORM_DEADLINE_INVALID", fields, List.of(step));
        }
    }

    @Test
    void aTableIsAddedUpHereWhateverTheClientSays() {
        var definition = with(items("sum"));
        FormRules.requirePublishable(definition);
        // Half a dong is rounded up. The empty row is left out and the claimed product is ignored.
        assertThat(FormRules.answers(definition, Map.of("t", """
                [{"what":" Giấy ","count":"1.50","price":"33333","sum":"1"},{"what":"","count":" "},
                 {"sum":"9"},{"price":"5","count":"2","what":"Bút"}]"""))).containsEntry("t",
                "[{\"count\":\"1.5\",\"price\":\"33333\",\"sum\":\"50000\",\"what\":\"Giấy\"},"
                        + "{\"count\":\"2\",\"price\":\"5\",\"sum\":\"10\",\"what\":\"Bút\"}]");
        String row = "{\"what\":\"Bút\",\"count\":\"2\",\"price\":\"5\"}";
        assertThat(FormRules.answers(definition, Map.of("t", rows(row, FormRules.MAX_ROWS)))).hasSize(1);
        for (String wrong : List.of("[]", "[{}]", "{}", "null", "[null]", "x", "[[]]", rows(row, FormRules.MAX_ROWS + 1),
                "[{\"what\":\"Bút\",\"count\":\"2\"}]", "[{\"what\":\"Bút\",\"count\":\"-2\",\"price\":\"5\"}]",
                "[{\"what\":\"a\\u0000b\",\"count\":\"2\",\"price\":\"5\"}]",
                "[{\"what\":\"Bút\",\"count\":\"2\",\"price\":\"5\",\"other\":\"1\"}]",
                // One product, and then the total, beyond what an amount can be.
                "[{\"what\":\"Bút\",\"count\":\"2\",\"price\":\"1000000000000\"}]",
                rows("{\"what\":\"Bút\",\"count\":\"1\",\"price\":\"600000000000\"}", 2))) {
            assertThatThrownBy(() -> FormRules.answers(definition, Map.of("t", wrong))).as(wrong)
                    .hasMessage("FORM_DATA_INVALID");
        }
    }

    @Test
    void theTotalOfATableDecidesTheRoute() {
        var step = conditional(new Condition("t", new BigDecimal("100"), null));
        var definition = new FormDefinition(List.of(items("sum")), List.of(ALWAYS, step, fork(
                branch("Lớn", any(new Check(Subject.FIELD, "t", Operator.AT_LEAST, new BigDecimal("50"), null, null)),
                        manager(3)), branch("Còn lại", null))), null, null);
        FormRules.requirePublishable(definition);
        for (var expected : Map.of(9, List.of(1), 10, List.of(1, 3), 20, List.of(1, 2, 3)).entrySet()) {
            String answer = rows("{\"what\":\"Bút\",\"count\":\"1\",\"price\":\"5\"}", expected.getKey());
            assertThat(FormRules.route(definition, NOWHERE, Map.of("t", answer)).steps()).extracting(RouteStep::level)
                    .containsExactlyElementsOf(expected.getValue());
        }
        assertThat(FormRules.applies(definition, step.condition(), Map.of("t", "[{\"what\":\"Bút\"}]"))).isEmpty();
        // Without a total there is nothing to compare, and an amount has no decimals.
        unpublishable("FORM_CONDITION_INVALID", List.of(items(null)), List.of(ALWAYS, step));
        unpublishable("FORM_CONDITION_INVALID", List.of(items("sum")),
                List.of(ALWAYS, conditional(new Condition("t", new BigDecimal("1.5"), null))));
        FormRules.requirePublishable(new FormDefinition(List.of(items("count")),
                List.of(ALWAYS, conditional(new Condition("t", new BigDecimal("1.5"), null))), null, null));
    }

    @Test
    void tablesMustMakeSenseToBePublished() {
        var name = column("what", Kind.TEXT);
        var count = column("count", Kind.NUMBER);
        var price = column("price", Kind.MONEY);
        FormRules.requirePublishable(with(table("t", null, name)));
        for (var table : List.of(table("t", null), table("t", null, name, name), table("t", null, column("a", Kind.PERIOD)),
                table("t", null, column("a", Kind.LONG_TEXT)), table("t", null, table("a", null, name)),
                table("t", "what", name, count), table("t", "gone", name, count),
                table("t", null, product("sum", "count", "price")),
                table("t", null, count, price, product("sum", "count", "gone")),
                table("t", null, count, price, product("sum", "count", "count")),
                table("t", null, count, price, product("sum", "count", "price"), product("again", "count", "sum")))) {
            unpublishable("FORM_TABLE_INVALID", List.of(table), List.of(ALWAYS));
        }
        unpublishable("FORM_OPTIONS_INVALID", List.of(table("t", null, column("a", Kind.CHOICE))), List.of(ALWAYS));
        unpublishable("FORM_TABLE_INVALID", IntStream.rangeClosed(0, FormRules.MAX_TABLES)
                .mapToObj(n -> table("t" + n, null, name)).toList(), List.of(ALWAYS));
        // Not even as a draft.
        assertThatThrownBy(() -> FormRules.requireStorable(with(table("t", null, table("a", null, name)))))
                .hasMessage("FORM_TABLE_INVALID");
    }

    @Test
    void aFieldIsOnlyAskedForAfterItsOption() {
        var kind = choice("kind", null);
        var account = text("account", new Shown("kind", List.of("a")));
        var definition = new FormDefinition(List.of(account, kind), List.of(ALWAYS), "Tài chính", "Trả tiền");
        FormRules.requirePublishable(definition);
        assertThat(FormRules.answers(definition, Map.of("kind", " a ", "account", "123")))
                .containsOnly(Map.entry("kind", "a"), Map.entry("account", "123"));
        // Whatever was typed before the choice changed is not kept.
        assertThat(FormRules.answers(definition, Map.of("kind", "b", "account", "123")))
                .containsOnly(Map.entry("kind", "b"));
        for (var wrong : List.of(Map.of("kind", "a"), Map.of("account", "123"), Map.of("kind", "c"))) {
            assertThatThrownBy(() -> FormRules.answers(definition, wrong)).hasMessage("FORM_DATA_INVALID");
        }

        var hidden = choice("other", new Shown("kind", List.of("a")));
        for (var when : List.of(new Shown("gone", List.of("a")), new Shown("kind", List.of()),
                new Shown("kind", List.of("c")), new Shown("account", List.of("a")),
                new Shown("other", List.of("a")))) {
            unpublishable("FORM_SHOWN_INVALID", List.of(kind, hidden, text("account", when)), List.of(ALWAYS));
        }
        // Requests without an answer to it would have no route.
        unpublishable("FORM_CONDITION_INVALID", List.of(kind, hidden),
                List.of(ALWAYS, conditional(new Condition("other", null, List.of("a")))));
        unpublishable("FORM_TABLE_INVALID", List.of(kind, table("t", null, account)), List.of(ALWAYS));
    }

    private static Field choice(String id, Shown when) {
        return new Field(id, "Chọn " + id, Kind.CHOICE, true, null, null,
                List.of(new Option("a", "Một"), new Option("b", "Hai")), null, null, null, when);
    }

    private static Field text(String id, Shown when) {
        return new Field(id, "Chữ " + id, Kind.TEXT, true, null, null, null, null, null, null, when);
    }

    /** What, how many, at what price, and the product. */
    private static Field items(String totalOf) {
        return table("t", totalOf, column("what", Kind.TEXT), column("count", Kind.NUMBER),
                column("price", Kind.MONEY), product("sum", "count", "price"));
    }

    private static Field table(String id, String totalOf, Field... columns) {
        return new Field(id, "Bảng " + id, Kind.TABLE, true, null, null, null, List.of(columns), totalOf, null, null);
    }

    private static Field column(String id, Kind kind) {
        return new Field(id, "Cột " + id, kind, true, null, null, null, null, null, null, null);
    }

    private static Field product(String id, String... factors) {
        return new Field(id, "Cột " + id, Kind.MONEY, false, null, null, null, null, null, List.of(factors),
                null);
    }

    private static String rows(String row, int count) {
        return "[" + String.join(",", Collections.nCopies(count, row)) + "]";
    }

    private static Step inform(RouteStep.Approver... people) {
        return new Step(null, null, null, null, null, null, null, null, null, null, List.of(people), null);
    }

    private static Step timed(RouteStep.Kind kind, UUID department, Integer amount, WorkingTime.Unit unit,
            Integer remindBefore, boolean escalate) {
        return new Step(kind, 1, null, null, null, null, department, null, null,
                new Deadline(amount, unit, remindBefore, escalate), null, null);
    }

    private static Check least(String from) {
        return new Check(Subject.FIELD, "f", Operator.AT_LEAST, new BigDecimal(from), null, null);
    }

    private static Rule any(Check... checks) {
        return new Rule(Match.ANY, List.of(checks));
    }

    private static Rule all(Check... checks) {
        return new Rule(Match.ALL, List.of(checks));
    }

    private static Branch branch(String name, Rule when, Step... steps) {
        return new Branch(name, when, List.of(steps));
    }

    private static Step fork(Branch... branches) {
        return new Step(null, null, null, null, null, null, null, null, List.of(branches), null, null, null);
    }

    private static Step manager(int level) {
        return new Step(RouteStep.Kind.MANAGER, level, null, null, null, null, null, null, null, null, null, null);
    }

    private static Step step(RouteStep.Kind kind, UUID position, UUID department, UUID member) {
        return new Step(kind, null, position, null, null, null, department, member, null, null, null, null);
    }

    private static Step parallel(RouteStep.Mode mode, RouteStep.Approver... others) {
        return new Step(RouteStep.Kind.MANAGER, 1, null, null, mode, List.of(others), null, null, null, null, null,
                null);
    }

    private static void assertApplies(Kind kind, String atLeast, String answer, boolean expected) {
        assertThat(FormRules.applies(with(field(kind)), new Condition("f", new BigDecimal(atLeast), null),
                Map.of("f", answer))).as("%s %s", kind, answer).isEqualTo(Optional.of(expected));
    }

    private static void rejects(Kind kind, String... answers) {
        for (String answer : answers) {
            assertThatThrownBy(() -> FormRules.answers(with(field(kind)), Map.of("f", answer))).as("%s %s", kind,
                    answer).hasMessage("FORM_DATA_INVALID");
        }
    }

    private static void unpublishable(String code, List<Field> fields, List<Step> steps) {
        assertThatThrownBy(() -> FormRules.requirePublishable(new FormDefinition(fields, steps, null, null))).hasMessage(code);
    }

    private static Step conditional(Condition condition) {
        return new Step(RouteStep.Kind.MANAGER, 2, null, condition, null, null, null, null, null, null, null, null);
    }

    private static FormDefinition with(Field field) {
        return new FormDefinition(List.of(field), List.of(ALWAYS), null, null);
    }

    private static Field field(Kind kind) {
        return new Field("f", "Ô", kind, true, null, null,
                kind == Kind.CHOICE ? List.of(new Option("a", "Một"), new Option("b", "Hai")) : null, null,
                null, null, null);
    }
}
