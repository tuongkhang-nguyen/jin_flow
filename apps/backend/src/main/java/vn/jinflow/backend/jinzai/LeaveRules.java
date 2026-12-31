package vn.jinflow.backend.jinzai;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.DayOfWeek;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Set;

import com.fasterxml.jackson.annotation.JsonFormat;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

/**
 * Company rules that apply from a certain day on. {@code breakStart} and {@code breakEnd} are both null without a
 * break. A request of {@code longFrom} days or more needs {@code longLevels} managers instead of {@code levels}; both
 * are null when the length makes no difference. One day is added for every {@code seniorityYears} years of work.
 */
public record LeaveRules(@NotEmpty Set<@NotNull DayOfWeek> workdays,
        @NotNull @JsonFormat(pattern = "HH:mm") LocalTime workStart,
        @NotNull @JsonFormat(pattern = "HH:mm") LocalTime workEnd,
        @JsonFormat(pattern = "HH:mm") LocalTime breakStart,
        @JsonFormat(pattern = "HH:mm") LocalTime breakEnd,
        @NotNull @DecimalMin("0") @DecimalMax("366") @Digits(integer = 3, fraction = 2) BigDecimal annualDays,
        @NotNull @Min(1) @Max(5) Integer seniorityYears,
        @NotNull @Min(1) @Max(3) Integer levels,
        @DecimalMin("0.25") @DecimalMax("366") @Digits(integer = 3, fraction = 2) BigDecimal longFrom,
        @Min(1) @Max(3) Integer longLevels) {
    static final LeaveRules DEFAULT = new LeaveRules(
            Set.of(DayOfWeek.MONDAY, DayOfWeek.TUESDAY, DayOfWeek.WEDNESDAY, DayOfWeek.THURSDAY, DayOfWeek.FRIDAY),
            LocalTime.of(8, 0), LocalTime.of(17, 0), LocalTime.of(12, 0), LocalTime.of(13, 0),
            BigDecimal.valueOf(12), 5, 1, null, null);

    /** Rules that annotations cannot express. */
    boolean consistent() {
        boolean breakValid = breakStart == null ? breakEnd == null
                : breakEnd != null && breakStart.isBefore(breakEnd) && !breakStart.isBefore(workStart)
                        && !breakEnd.isAfter(workEnd);
        boolean levelsValid = longFrom == null ? longLevels == null : longLevels != null && longLevels > levels;
        return workStart.isBefore(workEnd) && breakValid && minutes(workStart, workEnd) > 0 && levelsValid;
    }

    int levels(BigDecimal days) {
        return longFrom != null && days != null && days.compareTo(longFrom) >= 0 ? longLevels : levels;
    }

    /** Part of a working day between two times. Times are null for the whole day. */
    BigDecimal share(LocalTime start, LocalTime end) {
        return start == null ? BigDecimal.ONE : BigDecimal.valueOf(minutes(start, end))
                .divide(BigDecimal.valueOf(minutes(workStart, workEnd)), 4, RoundingMode.HALF_UP);
    }

    record Part(LocalTime from, LocalTime to) {}

    /** The stretches of a working day around the break. */
    List<Part> parts() {
        return breakStart == null ? List.of(new Part(workStart, workEnd))
                : List.of(new Part(workStart, breakStart), new Part(breakEnd, workEnd));
    }

    private long minutes(LocalTime start, LocalTime end) {
        long worked = overlap(start, end, workStart, workEnd);
        return breakStart == null ? worked : worked - overlap(start, end, breakStart, breakEnd);
    }

    private static long overlap(LocalTime a, LocalTime b, LocalTime from, LocalTime to) {
        var start = a.isAfter(from) ? a : from;
        var end = b.isBefore(to) ? b : to;
        return Math.max(0, ChronoUnit.MINUTES.between(start, end));
    }
}
