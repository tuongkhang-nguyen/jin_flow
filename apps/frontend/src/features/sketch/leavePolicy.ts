// Phép năm và lịch làm việc: quy định theo ngày áp dụng, ngày vào làm, số phép đặt riêng và số phép từng người.
// Cách tính theo đúng máy chủ đang chạy: quy định, thâm niên, rồi theo số tháng làm việc trong năm.
import { parseDate } from "@/lib/date";
import { me, person, today } from "./people";
import { calOf } from "./workdays";

/** Năm của "hôm nay" và năm sau. Đơn chưa chọn ngày thì tính theo năm sau, vì năm nay chỉ còn vài ngày. */
export const thisYear = 2026;
export const nextYear = 2027;
export const years = [thisYear - 1, thisYear, nextYear];
const todayIso = parseDate(today)!;

/* ---------- Quy định ---------- */

export type Rule = {
    /** yyyy-mm-dd */
    from: string;
    /** Số ngày phép mỗi năm. */
    days: number;
    /** Cứ đủ mấy năm thì thêm một ngày. */
    senior: number;
};
export const rules: Rule[] = [{ from: "2024-01-01", days: 12, senior: 5 }];
/** Quy định có hiệu lực ở một ngày. */
export const ruleAt = (iso: string, list = rules) =>
    [...list]
        .sort((a, b) => a.from.localeCompare(b.from))
        .filter(({ from }) => from <= iso)
        .at(-1) ?? list[0]!;
export const coming = () =>
    rules
        .filter(({ from }) => from > todayIso)
        .sort((a, b) => a.from.localeCompare(b.from));
/** Quy định dùng cho cả một năm: năm nay theo hôm nay, năm khác theo ngày gần hôm nay nhất. */
export const ruleOf = (year: number, list = rules) =>
    ruleAt(
        year === thisYear
            ? todayIso
            : year > thisYear
              ? `${year}-01-01`
              : `${year}-12-31`,
        list,
    );

/* ---------- Ngày làm việc của từng người ---------- */

export type Work = { start?: string; end?: string };
const works: Record<string, Work> = {
    phong: { start: "2023-03-01" },
    giang: { start: "2019-05-06" },
    khanh: { start: "2019-08-01" },
    an: { start: "2025-06-02" },
    quan: { start: "2026-12-21" },
    anh: { start: "2024-04-01" },
};
const at = (id: string) =>
    [...id].reduce((sum, char) => sum * 31 + char.charCodeAt(0), 7) % 997;
export function workFor(id: string): Work {
    const { off, added } = person(id);
    const first = works[id] ?? {
        start: added
            ? todayIso
            : `${2023 + (at(id) % 3)}-${String(1 + (at(id) % 12)).padStart(2, "0")}-01`,
    };
    return {
        ...first,
        // Đã nghỉ việc mà chưa nhập ngày cuối thì lấy ngày bàn giao.
        end: first.end ?? (off ? parseDate(off) : undefined),
    };
}
export const setWork = (id: string, work: Work) => {
    works[id] = work;
};

/* ---------- Số phép ---------- */

const day = 86_400_000;
const isoOf = (time: number) => new Date(time).toISOString().slice(0, 10);
/** Số tháng được tính: tháng nào làm ít nhất nửa số ngày làm việc thì tính cả tháng. */
function months(year: number, { start = "", end = "9999" }: Work) {
    const { days, holidays } = calOf();
    return Array.from({ length: 12 }, (_, month) => {
        let [all, worked] = [0, 0];
        for (
            let time = Date.UTC(year, month, 1);
            new Date(time).getUTCMonth() === month;
            time += day
        ) {
            const iso = isoOf(time);
            if (!days.includes(new Date(time).getUTCDay())) continue;
            if (holidays.has(iso)) continue;
            all++;
            if (iso >= start && iso <= end) worked++;
        }
        return worked * 2 >= all;
    }).filter(Boolean).length;
}
/** Số ngày đặt riêng, theo người và năm. */
const own: Record<string, number> = { "mai:2027": 15 };
const key = (id: string, year: number) => `${id}:${year}`;
export const ownOf = (id: string, year: number) => own[key(id, year)];
export function setOwn(id: string, year: number, days?: number) {
    if (days === undefined) delete own[key(id, year)];
    else own[key(id, year)] = days;
}
const full = new Map<string, number>();
/** Số ngày được hưởng cả năm theo quy định, chưa xét số đặt riêng. */
export function ruledDays(
    id: string,
    year: number,
    rule = ruleOf(year),
    work = workFor(id),
) {
    const { start, end } = work;
    if (start && start > `${year}-12-31`) return 0;
    if (end && end < `${year}-01-01`) return 0;
    const close = end && end < `${year}-12-31` ? end : `${year}-12-31`;
    const served = start
        ? Number(close.slice(0, 4)) -
          Number(start.slice(0, 4)) -
          (close.slice(5) < start.slice(5) ? 1 : 0)
        : 0;
    const days = rule.days + Math.floor(Math.max(0, served) / rule.senior);
    const whole =
        (!start || start <= `${year}-01-01`) &&
        (!end || end >= `${year}-12-31`);
    if (whole) return days;
    // Đếm từng ngày của năm hơi lâu nên nhớ lại kết quả.
    const known = `${year}|${start}|${end}|${calOf().days.join()}|${[...calOf().holidays.keys()].join()}`;
    if (!full.has(known)) full.set(known, months(year, { start, end }));
    return Math.round((days * full.get(known)! * 100) / 12) / 100;
}
export const entitledDays = (id: string, year: number) =>
    ownOf(id, year) ?? ruledDays(id, year);
/** Làm tròn tới nửa giờ, vì đơn nghỉ chọn theo bước 30 phút. */
export const toHours = (days: number) =>
    Math.round(days * calOf().dayHours * 2) / 2;
export const entitled = (id: string, year: number) =>
    toHours(entitledDays(id, year));

/** Số giờ đã duyệt từ trước, không có đơn trong dữ liệu giả. */
const spent: Record<string, number> = {
    "phong:2027": 28,
    "anh:2027": 80,
    "phong:2026": 80,
};
export const spentOf = (id: string, year: number) =>
    spent[key(id, year)] ??
    (year === nextYear
        ? 0
        : Math.min(entitled(id, year), (4 + (at(id) % 7)) * 8));
/** Còn lại theo giờ, đã trừ các đơn được duyệt từ đầu. */
export const leftOf = (id: string, year = nextYear) =>
    entitled(id, year) - spentOf(id, year);

/* ---------- Những lần sửa số phép, chỉ người mở được trang này xem ---------- */

export type PolicyNote = {
    who: string;
    what: string;
    why: string;
    by: string;
    when: string;
};
export const policyNotes: PolicyNote[] = [
    {
        who: "mai",
        what: "Số ngày đặt riêng năm 2027: tự tính sang 15 ngày",
        why: "Theo thỏa thuận khi nhận việc.",
        by: me,
        when: "15:30 10/12",
    },
];
