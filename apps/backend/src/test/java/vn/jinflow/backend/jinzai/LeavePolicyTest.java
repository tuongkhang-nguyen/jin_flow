package vn.jinflow.backend.jinzai;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

import org.junit.jupiter.api.Test;

/** Monday to Friday, 08:00 to 17:00 with an hour's break, which makes a day of 8 hours. */
class LeavePolicyTest {
    private static final LeaveRules RULES = LeaveRules.DEFAULT;
    private static final LeavePolicy POLICY = policy(List.of(), Map.of());
    private static final LocalDate FRIDAY = LocalDate.of(2027, 4, 23);
    private static final LocalDate TODAY = LocalDate.of(2027, 6, 15);

    @Test
    void weekendsAndHolidaysAreNotCounted() {
        assertThat(days(POLICY, FRIDAY, FRIDAY.plusDays(3))).isEqualByComparingTo("2");
        assertThat(POLICY.days(FRIDAY.plusDays(1), FRIDAY.plusDays(2), null, null)).isEmpty();
        // Friday 30 April is closed, so a whole week costs four days.
        var policy = policy(List.of(new LeaveCatalog.Holiday(LocalDate.of(2027, 4, 30), "Nghỉ lễ")), Map.of());
        assertThat(days(policy, LocalDate.of(2027, 4, 26), LocalDate.of(2027, 5, 2))).isEqualByComparingTo("4");
        assertThat(policy.days(LocalDate.of(2027, 4, 30), LocalDate.of(2027, 4, 30), null, null)).isEmpty();
    }

    @Test
    void hoursAreAShareOfTheWorkingDayWithoutTheBreak() {
        assertThat(hours("14:00", "16:00")).isEqualByComparingTo("0.25");
        assertThat(hours("11:00", "14:00")).isEqualByComparingTo("0.25");
        assertThat(hours("08:00", "12:00")).isEqualByComparingTo("0.5");
        assertThat(hours("06:00", "20:00")).isEqualByComparingTo("1");
        assertThat(hours("12:00", "13:00")).isNull();
        assertThat(hours("18:00", "19:00")).isNull();
    }

    @Test
    void aPeriodOverNewYearIsSplit() {
        assertThat(POLICY.days(LocalDate.of(2026, 12, 30), LocalDate.of(2027, 1, 4), null, null))
                .isEqualTo(Map.of(2026, new BigDecimal(2), 2027, new BigDecimal(2)));
    }

    @Test
    void everyDayFollowsTheRulesOfThatDay() {
        var sixDays = rules(Set.of(DayOfWeek.values()), "20", 5);
        var policy = policy(List.of(), Map.of(FRIDAY.plusDays(2), sixDays));
        // Friday, then Sunday and Monday. The Saturday before the change stays free.
        assertThat(days(policy, FRIDAY, FRIDAY.plusDays(3))).isEqualByComparingTo("3");
        assertThat(policy.at(FRIDAY.plusDays(1))).isEqualTo(RULES);
        // This year follows the rules of today, a future year the ones on its first day.
        assertThat(policy.entitled(2027, null, null, FRIDAY)).isEqualByComparingTo("12");
        assertThat(policy.entitled(2027, null, null, FRIDAY.plusDays(2))).isEqualByComparingTo("20");
        assertThat(policy.entitled(2028, null, null, FRIDAY)).isEqualByComparingTo("20");
        assertThat(policy.entitled(2026, null, null, TODAY)).isEqualByComparingTo("12");
    }

    @Test
    void anIncompleteYearCountsByMonth() {
        assertThat(entitled(2027, null, null)).isEqualByComparingTo("12");
        assertThat(entitled(2027, "2020-03-01", null)).isEqualByComparingTo("13");
        assertThat(entitled(2027, "2027-07-01", null)).isEqualByComparingTo("6");
        // July 2027 has 22 working days: 11 of them are half, 10 are not.
        assertThat(entitled(2027, "2027-07-16", null)).isEqualByComparingTo("6");
        assertThat(entitled(2027, "2027-07-19", null)).isEqualByComparingTo("5");
        assertThat(entitled(2027, null, "2027-03-31")).isEqualByComparingTo("3");
        assertThat(entitled(2027, "2027-02-01", "2027-03-31")).isEqualByComparingTo("2");
        assertThat(entitled(2027, "2028-01-01", null)).isZero();
        assertThat(entitled(2027, null, "2026-12-31")).isZero();
        var policy = policy(List.of(), Map.of(LocalDate.of(2000, 1, 1), rules(RULES.workdays(), "14", 5)));
        assertThat(policy.entitled(2027, LocalDate.of(2027, 7, 19), null, TODAY)).isEqualByComparingTo("5.83");
    }

    @Test
    void seniorityAddsADayForEveryFiveYears() {
        assertThat(entitled(2027, "2023-01-01", null)).isEqualByComparingTo("13");
        assertThat(entitled(2027, "2023-01-02", null)).isEqualByComparingTo("12");
        assertThat(entitled(2027, "2017-06-01", null)).isEqualByComparingTo("14");
        // Leaving before the anniversary earns nothing for it: 12 days by 3 months.
        assertThat(entitled(2027, "2022-06-01", "2027-03-31")).isEqualByComparingTo("3");
        assertThat(entitled(2027, "2022-01-01", "2027-06-30")).isEqualByComparingTo("6.5");
    }

    @Test
    void longLeaveNeedsMoreLevels() {
        var rules = longer("3", 2);
        assertThat(rules.levels(new BigDecimal("2.75"))).isEqualTo(1);
        assertThat(rules.levels(new BigDecimal("3.0000"))).isEqualTo(2);
        assertThat(rules.levels(null)).isEqualTo(1);
        assertThat(RULES.levels(new BigDecimal(100))).isEqualTo(1);
    }

    @Test
    void contradictingPoliciesAreRefused() {
        assertThat(RULES.consistent()).isTrue();
        assertThat(LeaveCatalog.DEFAULT.consistent()).isTrue();
        assertThat(time("17:00", "08:00", null, null).consistent()).isFalse();
        assertThat(time("08:00", "17:00", "12:00", null).consistent()).isFalse();
        assertThat(time("08:00", "17:00", "07:00", "09:00").consistent()).isFalse();
        assertThat(time("08:00", "17:00", "08:00", "17:00").consistent()).isFalse();
        assertThat(time("08:00", "12:00", null, null).consistent()).isTrue();
        assertThat(longer("3", 2).consistent()).isTrue();
        assertThat(longer("3", 1).consistent()).isFalse();
        assertThat(longer("3", null).consistent()).isFalse();
        assertThat(longer(null, 2).consistent()).isFalse();
        var annual = LeaveCatalog.DEFAULT.types().getFirst();
        assertThat(types(new LeaveCatalog.Type("ANNUAL", "Phép năm", true)).consistent()).isFalse();
        assertThat(types(new LeaveCatalog.Type("OTHER", "Khác", false)).consistent()).isFalse();
        assertThat(types(annual, new LeaveCatalog.Type("B", "PHÉP NĂM ", false)).consistent()).isFalse();
        assertThat(types(annual, new LeaveCatalog.Type("B", "Phép năm", true)).consistent()).isTrue();
        var day = new LeaveCatalog.Holiday(FRIDAY, "Lễ");
        assertThat(new LeaveCatalog(List.of(annual), List.of(day, day)).consistent()).isFalse();
    }

    @Test
    void deadlinesCountWorkingDays() {
        // Friday afternoon plus one day skips the weekend. A full day that starts in the morning ends in the evening.
        assertThat(afterDays("2027-04-23T14:00", 1)).isEqualTo("2027-04-26T14:00");
        assertThat(afterDays("2027-04-23T07:00", 1)).isEqualTo("2027-04-23T17:00");
        assertThat(afterDays("2027-04-23T08:00", 2)).isEqualTo("2027-04-26T17:00");
        assertThat(afterDays("2027-04-23T17:00", 1)).isEqualTo("2027-04-26T17:00");
        assertThat(afterDays("2027-04-24T10:00", 2)).isEqualTo("2027-04-27T17:00");
        var closed = policy(List.of(new LeaveCatalog.Holiday(LocalDate.of(2027, 4, 26), "Lễ")), Map.of());
        assertThat(closed.afterDays(LocalDateTime.parse("2027-04-23T14:00"), 1)).isEqualTo("2027-04-27T14:00");
    }

    @Test
    void deadlinesCountWorkingHoursWithoutTheBreak() {
        assertThat(afterHours("2027-04-23T09:00", 2)).isEqualTo("2027-04-23T11:00");
        assertThat(afterHours("2027-04-23T11:00", 2)).isEqualTo("2027-04-23T14:00");
        assertThat(afterHours("2027-04-23T12:30", 1)).isEqualTo("2027-04-23T14:00");
        assertThat(afterHours("2027-04-23T16:00", 2)).isEqualTo("2027-04-26T09:00");
        assertThat(afterHours("2027-04-23T09:00", 7)).isEqualTo("2027-04-23T17:00");
        assertThat(afterHours("2027-04-24T10:00", 8)).isEqualTo("2027-04-26T17:00");
        assertThat(afterHours("2027-04-23T08:00", 40)).isEqualTo("2027-04-29T17:00");
    }

    private static LocalDateTime afterDays(String from, int amount) {
        return POLICY.afterDays(LocalDateTime.parse(from), amount);
    }

    private static LocalDateTime afterHours(String from, int amount) {
        return POLICY.afterHours(LocalDateTime.parse(from), amount);
    }

    private static BigDecimal days(LeavePolicy policy, LocalDate from, LocalDate to) {
        return policy.days(from, to, null, null).get(from.getYear());
    }

    private static BigDecimal hours(String from, String to) {
        return POLICY.days(FRIDAY, FRIDAY, LocalTime.parse(from), LocalTime.parse(to)).get(FRIDAY.getYear());
    }

    private static BigDecimal entitled(int year, String startedOn, String endedOn) {
        return POLICY.entitled(year, startedOn == null ? null : LocalDate.parse(startedOn),
                endedOn == null ? null : LocalDate.parse(endedOn), TODAY);
    }

    private static LocalTime parse(String time) {
        return time == null ? null : LocalTime.parse(time);
    }

    private static LeavePolicy policy(List<LeaveCatalog.Holiday> holidays, Map<LocalDate, LeaveRules> rules) {
        return new LeavePolicy(new LeaveCatalog(LeaveCatalog.DEFAULT.types(), holidays), new TreeMap<>(rules));
    }

    private static LeaveRules rules(Set<DayOfWeek> workdays, String annualDays, int seniorityYears) {
        return new LeaveRules(workdays, RULES.workStart(), RULES.workEnd(), RULES.breakStart(), RULES.breakEnd(),
                new BigDecimal(annualDays), seniorityYears, 1, null, null);
    }

    private static LeaveRules time(String start, String end, String breakStart, String breakEnd) {
        return new LeaveRules(RULES.workdays(), parse(start), parse(end), parse(breakStart), parse(breakEnd),
                RULES.annualDays(), 5, 1, null, null);
    }

    private static LeaveRules longer(String from, Integer levels) {
        return new LeaveRules(RULES.workdays(), RULES.workStart(), RULES.workEnd(), RULES.breakStart(),
                RULES.breakEnd(), RULES.annualDays(), 5, 1, from == null ? null : new BigDecimal(from), levels);
    }

    private static LeaveCatalog types(LeaveCatalog.Type... types) {
        return new LeaveCatalog(List.of(types), List.of());
    }
}
