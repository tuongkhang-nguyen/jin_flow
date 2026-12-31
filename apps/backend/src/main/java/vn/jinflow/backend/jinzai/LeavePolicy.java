package vn.jinflow.backend.jinzai;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.Period;
import java.time.YearMonth;
import java.util.Map;
import java.util.NavigableMap;
import java.util.TreeMap;
import java.util.stream.Collectors;

/** Everything a workspace has decided about leave. {@code rules} are ordered by the day they start to apply. */
record LeavePolicy(LeaveCatalog catalog, NavigableMap<LocalDate, LeaveRules> rules) {
    /** Far beyond any deadline, even with every holiday a catalog can hold. */
    private static final int SEARCHED_DAYS = 1000;

    LeaveRules at(LocalDate day) {
        var entry = rules.floorEntry(day);
        return entry == null ? LeaveRules.DEFAULT : entry.getValue();
    }

    /** Working days per calendar year. Times are null for whole days. Empty when nothing would be worked anyway. */
    Map<Integer, BigDecimal> days(LocalDate from, LocalDate to, LocalTime start, LocalTime end) {
        var closed = catalog.holidays().stream().map(LeaveCatalog.Holiday::date).collect(Collectors.toSet());
        var days = new TreeMap<Integer, BigDecimal>();
        from.datesUntil(to.plusDays(1)).filter(day -> !closed.contains(day)).forEach(day -> {
            var rules = at(day);
            var share = rules.share(start, end);
            if (rules.workdays().contains(day.getDayOfWeek()) && share.signum() > 0) {
                days.merge(day.getYear(), share, BigDecimal::add);
            }
        });
        return days;
    }

    /** The same time of day {@code amount} working days later. What comes in after hours starts the next morning. */
    LocalDateTime afterDays(LocalDateTime from, int amount) {
        var start = works(from.toLocalDate()) && from.toLocalTime().isBefore(at(from.toLocalDate()).workEnd()) ? from
                : opening(from.toLocalDate().plusDays(1));
        boolean morning = !start.toLocalTime().isAfter(at(start.toLocalDate()).workStart());
        // A full day that starts in the morning ends in the evening, not on the next morning.
        var day = start.toLocalDate();
        for (int left = morning ? amount - 1 : amount; left > 0; left--) {
            day = opening(day.plusDays(1)).toLocalDate();
        }
        var end = at(day).workEnd();
        return day.atTime(morning || start.toLocalTime().isAfter(end) ? end : start.toLocalTime());
    }

    /** Counts only time that is worked, without the break. */
    LocalDateTime afterHours(LocalDateTime from, int amount) {
        var left = Duration.ofHours(amount);
        var now = from;
        for (int searched = 0; searched < SEARCHED_DAYS; searched++) {
            var day = now.toLocalDate();
            if (works(day)) {
                for (var part : at(day).parts()) {
                    var start = now.toLocalTime().isAfter(part.from()) ? now.toLocalTime() : part.from();
                    var open = Duration.between(start, part.to());
                    if (open.compareTo(left) >= 0) {
                        return day.atTime(start).plus(left);
                    }
                    left = open.isNegative() ? left : left.minus(open);
                }
            }
            now = day.plusDays(1).atStartOfDay();
        }
        return now;
    }

    private LocalDateTime opening(LocalDate earliest) {
        var day = earliest;
        for (int searched = 0; !works(day) && searched < SEARCHED_DAYS; searched++) {
            day = day.plusDays(1);
        }
        return day.atTime(at(day).workStart());
    }

    private boolean works(LocalDate day) {
        return at(day).workdays().contains(day.getDayOfWeek())
                && catalog.holidays().stream().noneMatch(holiday -> holiday.date().equals(day));
    }

    /**
     * Annual leave of one person: the days of the policy plus seniority, divided by 12 for every month worked. A month
     * counts when at least half of its working days lie in the employment (Labour Code art. 113 and 114, Decree
     * 145/2020 art. 66). Unknown dates are null and count as employed all year.
     */
    BigDecimal entitled(int year, LocalDate startedOn, LocalDate endedOn, LocalDate today) {
        var first = LocalDate.of(year, 1, 1);
        var last = LocalDate.of(year, 12, 31);
        // This year follows the rules of today, other years the ones closest to today within that year.
        var rules = at(today.isBefore(first) ? first : today.isAfter(last) ? last : today);
        var from = startedOn != null && startedOn.isAfter(first) ? startedOn : first;
        var to = endedOn != null && endedOn.isBefore(last) ? endedOn : last;
        if (from.isAfter(to)) {
            return BigDecimal.ZERO;
        }
        int seniority = startedOn == null ? 0
                : Period.between(startedOn, to.plusDays(1)).getYears() / rules.seniorityYears();
        long months = 0;
        for (int month = 1; month <= 12; month++) {
            var days = YearMonth.of(year, month);
            var working = days.atDay(1).datesUntil(days.atEndOfMonth().plusDays(1))
                    .filter(day -> rules.workdays().contains(day.getDayOfWeek())).toList();
            long employed = working.stream().filter(day -> !day.isBefore(from) && !day.isAfter(to)).count();
            if (employed * 2 >= working.size()) {
                months++;
            }
        }
        return rules.annualDays().add(BigDecimal.valueOf(seniority)).multiply(BigDecimal.valueOf(months))
                .divide(BigDecimal.valueOf(12), 2, RoundingMode.HALF_UP);
    }
}
