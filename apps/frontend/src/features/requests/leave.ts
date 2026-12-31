import { formatDate, parseDate } from "@/lib/date";
import { parseNumber } from "./forms";
import { leaveCopy } from "./leaveCopy";

export type Weekday = keyof typeof leaveCopy.weekdays;
/** Loại nghỉ và ngày lễ, đổi là áp dụng ngay. */
export type LeaveCatalog = {
    types: { code: string; name: string; archived: boolean }[];
    holidays: { date: string; name: string }[];
};
/** Quy định áp dụng từ một ngày. */
export type LeaveRules = {
    workdays: Weekday[];
    workStart: string;
    workEnd: string;
    breakStart: string | null;
    breakEnd: string | null;
    annualDays: number;
    seniorityYears: number;
    levels: number;
    /** Đơn từ số ngày này trở lên cần longLevels cấp duyệt. */
    longFrom: number | null;
    longLevels: number | null;
};
export type DatedRules = { validFrom: string; rules: LeaveRules };
export type RouteLevel = { level: number; approver: string | null };
export type Balance = {
    year: number;
    entitled: number;
    used: number;
    pending: number;
    remaining: number;
};
/** rules bắt đầu bằng quy định đang áp dụng, sau đó là các quy định sắp áp dụng. */
export type LeaveOptions = {
    types: LeaveCatalog["types"];
    rules: DatedRules[];
    balances: Balance[];
};
/** Nội dung người gửi nhập. Không có giờ thì nghỉ cả ngày. */
export type LeaveEntry = {
    type: string;
    startsOn: string;
    endsOn: string;
    startTime: string | null;
    endTime: string | null;
};
export type LeaveDraft = {
    [Key in keyof LeaveEntry]: LeaveEntry[Key] | null;
};
export type Quote = {
    days: number;
    years: { year: number; days: number; remaining: number | null }[];
    enough: boolean;
    overlaps: number[];
    route: RouteLevel[];
};
/** Đơn gửi trước khi có loại nghỉ thì không có loại và số ngày. */
export type Period = {
    type: string | null;
    typeName: string | null;
    startsOn: string;
    endsOn: string;
    startTime: string | null;
    endTime: string | null;
    days: number | null;
};

const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });

export function formatDays(days: number) {
    return number.format(days);
}

export function formatPeriod({
    startsOn,
    endsOn,
    startTime,
    endTime,
}: Omit<Period, "type" | "typeName" | "days">) {
    if (startTime && endTime)
        return `${startTime}–${endTime}, ${formatDate(startsOn)}`;
    return startsOn === endsOn
        ? formatDate(startsOn)
        : `${formatDate(startsOn)} – ${formatDate(endsOn)}`;
}

/** Ví dụ "Phép năm · 12/01/2027 – 13/01/2027 · 2 ngày". */
export function describeLeave(period: Period) {
    return [
        period.typeName,
        formatPeriod(period),
        period.days !== null && leaveCopy.days(formatDays(period.days)),
    ]
        .filter(Boolean)
        .join(" · ");
}

/** Mỗi nửa giờ, tính cả hai đầu. */
export function timeOptions(from = "00:00", to = "23:30") {
    const minutes = (time: string) =>
        Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
    const options: string[] = [];
    for (let at = minutes(from); at <= minutes(to); at += 30)
        options.push(
            `${String(Math.floor(at / 60)).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}`,
        );
    return options;
}

/** Số ngày phép: 0 đến 366. */
export function parseDays(text: string) {
    const days = parseNumber("NUMBER", text);
    return days !== undefined && days <= 366 ? days : undefined;
}

/** Quy định của một ngày. Ngày trước quy định đầu tiên cũng dùng quy định đó. */
export function rulesOn(rules: DatedRules[], date: string) {
    const past = rules.filter(({ validFrom }) => validFrom <= date);
    return (past.at(-1) ?? rules[0])?.rules;
}

export type RulesDraft = Omit<LeaveRules, "annualDays" | "longFrom"> & {
    annualDays: string;
    longFrom: string;
};

const decimal = (value: number) => String(value).replace(".", ",");

export function rulesDraft(rules: LeaveRules): RulesDraft {
    return {
        ...rules,
        annualDays: decimal(rules.annualDays),
        longFrom: rules.longFrom === null ? "" : decimal(rules.longFrom),
    };
}

/** Kiểm tra giống backend. Trả về quy định để lưu hoặc lỗi đầu tiên. */
export function parseRules(
    draft: RulesDraft,
): { rules: LeaveRules } | { error: string } {
    const { invalid } = leaveCopy;
    const annualDays = parseDays(draft.annualDays);
    if (annualDays === undefined) return { error: invalid.annualDays };
    let longFrom: number | null = null;
    if (draft.longLevels !== null) {
        longFrom = parseDays(draft.longFrom) ?? null;
        if (longFrom === null || longFrom < 0.25)
            return { error: invalid.longFrom };
        if (draft.longLevels <= draft.levels)
            return { error: invalid.longLevels };
    }
    if (!draft.workdays.length) return { error: invalid.workdays };
    const { workStart, workEnd, breakStart, breakEnd } = draft;
    if (
        workStart >= workEnd ||
        (breakStart &&
            breakEnd &&
            (breakStart >= breakEnd ||
                breakStart < workStart ||
                breakEnd > workEnd ||
                (breakStart === workStart && breakEnd === workEnd)))
    )
        return { error: invalid.hours };
    return { rules: { ...draft, annualDays, longFrom } };
}

export type CatalogDraft = {
    types: LeaveCatalog["types"];
    holidays: { id: string; date: string; name: string }[];
};

export function catalogDraft({ types, holidays }: LeaveCatalog): CatalogDraft {
    return {
        types,
        holidays: holidays.map(({ date, name }) => ({
            id: date,
            date: formatDate(date),
            name,
        })),
    };
}

const repeated = (values: unknown[]) => new Set(values).size < values.length;

export function parseCatalog(
    draft: CatalogDraft,
): { catalog: LeaveCatalog } | { error: string } {
    const { invalid } = leaveCopy;
    const types = draft.types.map((type) => ({
        ...type,
        name: type.name.trim(),
    }));
    if (
        types.some(({ name }) => !name) ||
        repeated(
            types
                .filter(({ archived }) => !archived)
                .map(({ name }) => name.toLowerCase()),
        )
    )
        return { error: invalid.types };
    const holidays = draft.holidays.map(({ date, name }) => ({
        date: parseDate(date) ?? "",
        name: name.trim(),
    }));
    if (
        holidays.some(({ date, name }) => !date || !name) ||
        repeated(holidays.map(({ date }) => date))
    )
        return { error: invalid.holidays };
    return {
        catalog: {
            types,
            holidays: holidays.sort((a, b) => a.date.localeCompare(b.date)),
        },
    };
}
