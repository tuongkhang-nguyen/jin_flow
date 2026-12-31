// Giờ làm việc, ngày lễ, loại nghỉ và khoảng nghỉ. Ngày lễ là ví dụ, tự nhập ở Phép năm và lịch làm việc.
import { parseDate } from "@/lib/date";
import { endKey, type Typed } from "../requests/forms";
import { today } from "./people";

export type Holiday = { date: string; name: string };
/** Lịch làm việc của công ty: buổi sáng, buổi chiều, ngày làm trong tuần và ngày lễ. */
export type Calendar = {
    hours: [string, string][];
    /** 0 là chủ nhật, 6 là thứ bảy. */
    days: number[];
    /** Ngày viết yyyy-mm-dd. */
    holidays: Holiday[];
};
/** Mỗi lần sửa lịch thêm một bản. Đơn đã gửi tính theo bản lúc gửi, các đơn giả theo bản đầu. */
export const calendars: Calendar[] = [
    {
        hours: [
            ["08:30", "12:00"],
            ["13:00", "17:30"],
        ],
        days: [1, 2, 3, 4, 5],
        holidays: [{ date: "2027-01-01", name: "Tết Dương lịch" }],
    },
];
/** Bản lịch đang dùng cho đơn mới. */
export const calendarNow = () => calendars.length - 1;
/** Khóa ghi bản lịch của đơn đã gửi, đi cùng câu trả lời. */
export const calKey = ":cal";

/** Loại nghỉ. Sửa ở Phép năm và lịch làm việc. */
export type LeaveKind = {
    name: string;
    /** Trừ vào phép năm. */
    annual: boolean;
    /** Hỏi giấy tờ kèm theo. */
    paper: boolean;
    /** Gửi đơn sau khi đã nghỉ được, trong vài ngày gần nhất. */
    late: boolean;
    off?: boolean;
};
export const leaveKinds: LeaveKind[] = [
    { name: "Phép năm", annual: true, paper: false, late: false },
    { name: "Nghỉ ốm", annual: false, paper: true, late: true },
    { name: "Việc riêng không lương", annual: false, paper: false, late: false },
];
export const kindOf = (name = "") =>
    leaveKinds.find((one) => one.name === name);
/** Loại nghỉ này trừ vào phép năm. Đơn không ghi loại thì luôn trừ. */
export const isAnnual = (name?: string) =>
    !name || Boolean(kindOf(name)?.annual);

const minutesOf = (time: string) => {
    const [hour = 0, minute = 0] = time.split(":").map(Number);
    return hour * 60 + minute;
};
const timeText = (minutes: number) =>
    [Math.floor(minutes / 60), minutes % 60]
        .map((one) => String(one).padStart(2, "0"))
        .join(":");
type Span = [number, number];
const step = 30;
/** Những gì suy ra từ một lịch làm việc. */
export function factsOf({ hours, days, holidays }: Calendar) {
    /** Buổi sáng và buổi chiều, tính bằng phút trong ngày. */
    const blocks = hours.map(
        ([start, end]): Span => [minutesOf(start), minutesOf(end)],
    );
    const times = (shift: number) =>
        blocks.flatMap(([start, end]) =>
            Array.from({ length: (end - start) / step }, (_, at) =>
                timeText(start + at * step + shift),
            ),
        );
    /** Giờ chọn được, cách nhau 30 phút, chỉ trong giờ làm việc. */
    const [starts, ends] = [times(0), times(step)];
    /** Mỗi buổi mấy giờ. */
    const halves = blocks.map(([start, end]) => (end - start) / 60);
    return {
        hours,
        days,
        blocks,
        starts,
        ends,
        halves,
        first: starts[0]!,
        last: ends.at(-1)!,
        /** Một ngày làm việc là mấy giờ. */
        dayHours: halves.reduce((sum, one) => sum + one, 0),
        holidays: new Map(holidays.map(({ date, name }) => [date, name])),
    };
}
const known = new Map<Calendar, ReturnType<typeof factsOf>>();
/** Theo bản lịch của đơn. Không ghi bản nào thì theo lịch hiện tại. */
export function calOf(version?: number) {
    const calendar = calendars[version ?? calendarNow()] ?? calendars.at(-1)!;
    const facts = known.get(calendar) ?? factsOf(calendar);
    known.set(calendar, facts);
    return facts;
}
/** Giờ kết thúc chọn được. Nghỉ trong một ngày thì chỉ những giờ sau giờ bắt đầu. */
export const endsAfter = (start?: string) =>
    calOf().ends.filter((one) => !start || one > start);
/** Ngày này là ngày làm việc, ngày nghỉ hằng tuần hay ngày lễ. */
export function dayKind(text: string, version?: number) {
    const iso = parseDate(text);
    if (!iso) return;
    const { days, holidays } = calOf(version);
    const holiday = holidays.get(iso);
    return holiday
        ? `Ngày lễ: ${holiday}`
        : days.includes(new Date(iso).getUTCDay())
          ? "Ngày làm việc"
          : "Ngày nghỉ hằng tuần";
}

/* ---------- Khoảng nghỉ ---------- */

/** Một khoảng nghỉ. Ngày viết dd/mm/yyyy. Ô tính theo ngày thì không có giờ. */
export type Leave = {
    from: string;
    to: string;
    start?: string;
    end?: string;
    /** Bản lịch làm việc lúc gửi đơn. Trống là đang điền, theo lịch hiện tại. */
    cal?: number;
};
/** slot là đặt chỗ theo giờ: giờ nào trong ngày cũng được, không liên quan giờ làm việc. */
export type Unit = "day" | "hour" | "slot";
/** "Bây giờ" của dữ liệu giả. */
export const nowTime = "08:30";

/** Cách chọn nhanh. Không lưu lại, chỉ suy ra từ ngày giờ bắt đầu và kết thúc. */
export type LeaveChoice = "normal" | "first" | "second" | "hours";
export const leaveChoices: Record<LeaveChoice, string> = {
    normal: "Bình thường",
    first: "Nửa ngày đầu",
    second: "Nửa ngày sau",
    hours: "Từ giờ đến giờ",
};
export function choiceTimes(
    choice: Exclude<LeaveChoice, "hours">,
    version?: number,
) {
    const { hours } = calOf(version);
    const [morning, afternoon] = [hours[0]!, hours.at(-1)!];
    const [start, end] = {
        normal: [morning[0], afternoon[1]],
        first: morning,
        second: afternoon,
    }[choice];
    return { start: start!, end: end! };
}
export const choiceOf = ({ from, to, start, end, cal }: Leave): LeaveChoice =>
    (["normal", "first", "second"] as const).find((one) => {
        const times = choiceTimes(one, cal);
        return (
            (start ?? times.start) === times.start &&
            (end ?? times.end) === times.end &&
            (one === "normal" || from === to)
        );
    }) ?? "hours";

const keysOf = (id: string) => ({ start: `${id}:start`, end: `${id}:finish` });
export function periodOf(
    { id, measure }: { id: string; measure?: Unit },
    typed: Typed,
): Leave {
    const keys = keysOf(id);
    const cal = typed[calKey] ? Number(typed[calKey]) : undefined;
    const { first, last, starts, ends } = calOf(cal);
    // Giờ đã gõ mà nay ngoài giờ làm việc thì về đầu giờ hoặc cuối giờ.
    const within = (list: string[], text = "", other: string) =>
        list.includes(text) ? text : other;
    return {
        from: typed[id] ?? "",
        to: typed[endKey(id)] ?? "",
        ...(cal !== undefined && { cal }),
        ...(measure === "hour" && {
            start: within(starts, typed[keys.start], first),
            end: within(ends, typed[keys.end], last),
        }),
        ...(measure === "slot" && {
            start: typed[keys.start] || undefined,
            end: typed[keys.end] || undefined,
        }),
    };
}
/** Khoảng nghỉ viết lại thành những gì đang gõ trên đơn. */
export const typedPeriod = (id: string, leave: Leave): Typed => ({
    [id]: leave.from,
    [endKey(id)]: leave.to,
    [keysOf(id).start]: leave.start ?? "",
    [keysOf(id).end]: leave.end ?? "",
});

const day = 86_400_000;
const isoOf = (time: number) => new Date(time).toISOString().slice(0, 10);
/** Phút tính từ một mốc chung, để so được giữa các ngày. */
export const boundsOf = ({
    from,
    to,
    cal,
    start = calOf(cal).first,
    end = calOf(cal).last,
}: Leave): Span | undefined => {
    const [first, last] = [parseDate(from), parseDate(to)];
    if (!first || !last) return;
    return [
        Date.parse(first) / 60_000 + minutesOf(start),
        Date.parse(last) / 60_000 + minutesOf(end),
    ];
};

/**
 * Số giờ nghỉ là phần trùng với giờ làm việc, nên không tính nghỉ trưa, cuối tuần và ngày lễ.
 * Trống khi chưa chọn đủ hoặc chọn ngược.
 */
export function workOf(leave: Leave) {
    const bounds = boundsOf(leave);
    if (!bounds || bounds[1] <= bounds[0]) return;
    const { blocks, days, holidays } = calOf(leave.cal);
    const off: string[] = [];
    const spans: Span[] = [];
    const first = Date.parse(parseDate(leave.from)!);
    // Gõ nhầm năm thì dừng ở một năm.
    const last = Math.min(Date.parse(parseDate(leave.to)!), first + 366 * day);
    for (let at = first; at <= last; at += day) {
        const iso = isoOf(at);
        if (!days.includes(new Date(at).getUTCDay()) || holidays.has(iso)) {
            off.push(iso);
            continue;
        }
        for (const [start, end] of blocks) {
            const span: Span = [
                Math.max(at / 60_000 + start, bounds[0]),
                Math.min(at / 60_000 + end, bounds[1]),
            ];
            if (span[1] > span[0]) spans.push(span);
        }
    }
    const minutes = spans.reduce((sum, [start, end]) => sum + end - start, 0);
    return { hours: minutes / 60, off, spans };
}
export const hoursOf = (leave?: Leave) =>
    (leave && workOf(leave)?.hours) ?? 0;
/** Thời gian nghỉ viết theo ngày làm việc của chính bản lịch đó. */
export const leaveText = (leave: Leave) =>
    durationText(hoursOf(leave), leave.cal);
/** Khoảng nghỉ tính vào phép của năm nào: năm của ngày bắt đầu. */
export const yearOf = (leave?: Leave) =>
    Number(parseDate(leave?.from ?? "")?.slice(0, 4)) || undefined;

/** Đã chọn đủ mà ngược thứ tự. */
export function orderOf(leave: Leave) {
    const bounds = boundsOf(leave);
    if (!bounds || bounds[1] > bounds[0]) return;
    return parseDate(leave.from) === parseDate(leave.to)
        ? "Giờ kết thúc phải sau giờ bắt đầu."
        : "Ngày kết thúc phải từ ngày bắt đầu trở đi.";
}

/* ---------- Kiểm tra ---------- */

/** Đơn nghỉ khác của cùng người, đang chờ hoặc đã duyệt. */
export type Taken = { no: number; leave: Leave };
const lateDays = 7;
/** Vì sao không gửi được khoảng nghỉ này. */
export function leaveIssue(leave: Leave, kind = "", taken: Taken[] = []) {
    const lates = leaveKinds
        .filter(({ late, off }) => late && !off)
        .map(({ name }) => name[0]!.toLowerCase() + name.slice(1));
    const work = workOf(leave);
    if (!work) return;
    if (!work.hours) return "Những ngày này không phải ngày làm việc.";
    const past =
        (Date.parse(parseDate(today)!) - Date.parse(parseDate(leave.from)!)) /
        day;
    if (past > 0 && !kindOf(kind)?.late)
        return lates.length
            ? `Ngày nghỉ đã qua. Chỉ ${lates.join(", ")} mới gửi sau được, trong ${lateDays} ngày gần nhất.`
            : "Ngày nghỉ đã qua.";
    if (past > lateDays)
        return `${kind} chỉ gửi sau được trong ${lateDays} ngày gần nhất.`;
    const clash = taken.find((one) =>
        workOf(one.leave)?.spans.some(([start, end]) =>
            work.spans.some(([from, to]) => start < to && from < end),
        ),
    );
    return clash && `Trùng thời gian với đơn #${clash.no}.`;
}

/* ---------- Chữ ---------- */

/** Số giờ viết cho dễ đọc: 3,5 giờ, 1 ngày, 1 ngày 3,5 giờ. */
export function durationText(hours: number, version?: number) {
    const { dayHours } = calOf(version);
    const all = Math.abs(hours);
    const days = Math.floor(all / dayHours);
    const rest = all - days * dayHours;
    const text = (value: number, unit: string) =>
        value ? `${value.toLocaleString("vi-VN")} ${unit}` : "";
    return `${hours < 0 ? "−" : ""}${
        [text(days, "ngày"), text(rest, "giờ")].filter(Boolean).join(" ") ||
        "0 giờ"
    }`;
}
/** Tổng số giờ, kèm số ngày khi từ một ngày trở lên: 24 giờ (3 ngày). */
export function hoursText(hours: number, version?: number) {
    const text = `${hours.toLocaleString("vi-VN")} giờ`;
    return hours < calOf(version).dayHours
        ? text
        : `${text} (${durationText(hours, version)})`;
}
/** Những ngày trong khoảng nghỉ mà không tính: 09/01 và 10/01. */
export function offText(off: string[]) {
    const names = off.map((iso) => iso.slice(5).split("-").reverse().join("/"));
    return off.length > 6
        ? `${off.length} ngày cuối tuần và ngày lễ`
        : names.length > 1
          ? `${names.slice(0, -1).join(", ")} và ${names.at(-1)}`
          : (names[0] ?? "");
}
/** 2 ngày, không tính 09/01 và 10/01. */
export const workText = (
    { hours, off }: Pick<NonNullable<ReturnType<typeof workOf>>, "hours" | "off">,
    version?: number,
) =>
    durationText(hours, version) +
    (off.length ? `, không tính ${offText(off)}` : "");

/** Giờ đặt chỗ trên một dòng: 09:00 đến 10:30 ngày 29/12/2026. */
export function slotText({ from, to, start, end }: Leave, short = false) {
    const [first, last] = [from, to].map((one) =>
        short ? one.slice(0, 5) : one,
    );
    if (!from || !start || !end) return from;
    return from === to
        ? `${start} đến ${end} ngày ${first}`
        : `từ ${start} ngày ${first} đến ${end} ngày ${last}`;
}
/** Nội dung một ô Khoảng ngày trên một dòng, theo đơn vị của ô. */
export const spanText = (
    field: { id: string; measure?: Unit },
    typed: Typed,
    short = false,
) =>
    (field.measure === "slot" ? slotText : periodText)(
        periodOf(field, typed),
        short,
    );
/** Một khoảng nghỉ trên một dòng. short thì bỏ năm, dùng trong danh sách. */
export function periodText(leave: Leave, short = false) {
    const { start, end, cal } = leave;
    const { first, last, hours } = calOf(cal);
    const cut = (text: string) => (short ? text.slice(0, 5) : text);
    const [from, to] = [cut(leave.from), cut(leave.to)];
    if (!from) return "";
    const oneDay = leave.from === leave.to;
    if (!start || !end) return oneDay ? from : `từ ${from} đến ${to}`;
    const whole = start === first && end === last;
    if (!oneDay)
        return whole
            ? `từ ${from} đến ${to}`
            : `từ ${start} ngày ${from} đến ${end} ngày ${to}`;
    if (whole) return `${from}, cả ngày`;
    const half = hours.findIndex(
        ([one, two]) => one === start && two === end,
    );
    return half < 0
        ? `${start} đến ${end} ngày ${from}`
        : `${half ? "chiều" : "sáng"} ${from}`;
}
