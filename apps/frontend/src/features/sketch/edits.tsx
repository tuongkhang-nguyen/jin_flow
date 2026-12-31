// Những ô đã sửa giữa lượt bị trả lại và lượt gửi lại.
import { rowsOf, type Typed } from "../requests/forms";
import { formOf, sheetOf, type Request } from "./data";
import {
    againKey,
    againLabel,
    askedOf,
    isAsk,
    linesOf,
    nameOf,
    textOf,
    lateKey,
    lateLabel,
    whyKey,
    whyLabelOf,
    type SheetField,
} from "./sheet";
import { leaveText, periodOf, spanText, workOf } from "./workdays";

import { seesAll } from "./status";

export type Edit = {
    id: string;
    label: string;
    old: string;
    now: string;
    /** Bảng: từng dòng thêm, bỏ, đổi. */
    rows?: string[];
};

function textIn(field: SheetField, typed: Typed) {
    const { id, kind } = field;
    if (kind === "PERIOD") {
        const leave = periodOf(field, typed);
        const work = field.measure === "hour" && workOf(leave);
        return [spanText(field, typed), work && `nghỉ ${leaveText(leave)}`]
            .filter(Boolean)
            .join(", ");
    }
    return kind === "FILES"
        ? linesOf(typed[id]).join(", ")
        : textOf(field, typed);
}

type Row = Record<string, string>;
/** Dòng giống hệt thì bỏ qua. Dòng còn lại ghép theo cột đầu, rồi theo thứ tự. */
function rowEdits({ columns = [] }: SheetField, before: Row[], after: Row[]) {
    const asked = (columns ?? []).filter(({ factors }) => !factors);
    const cells = (row: Row) => asked.map((column) => textOf(column, row));
    const text = (row: Row) => cells(row).filter(Boolean).join(" · ");
    const left = before.map(cells);
    const free = left.map(() => true);
    const take = (test: (row: string[], at: number) => boolean) => {
        const at = left.findIndex((row, index) => free[index] && test(row, index));
        if (at >= 0) free[at] = false;
        return at;
    };
    const news = after.map((row, at) => ({ row, at, now: cells(row) }));
    const changed = news.filter(
        ({ now }) => take((row) => row.join("\n") === now.join("\n")) < 0,
    );
    const pairs = changed.map((one) => ({
        ...one,
        from: take((row) => row[0] === one.now[0]),
    }));
    const out = pairs.map(({ row, at, now, from }) => {
        const old = from >= 0 ? from : take((_, index) => index === at);
        if (old < 0) return `Thêm dòng ${at + 1}: ${text(row)}`;
        const parts = asked.flatMap((column, index) =>
            left[old]![index] === now[index]
                ? []
                : `${nameOf(column)} từ “${left[old]![index] || "trống"}” thành “${now[index] || "trống"}”`,
        );
        return `Đổi dòng ${at + 1}: ${parts.join(", ")}`;
    });
    return [
        ...out,
        ...before.flatMap((row, at) =>
            free[at] ? `Bỏ dòng ${at + 1}: ${text(row)}` : [],
        ),
    ];
}

export function editsOf(request: Request, viewer: string): Edit[] {
    const last = request.rounds?.at(-1);
    if (!last) return [];
    const { typed } = sheetOf(request);
    const all = formOf(request).fields;
    const [before, after] = [askedOf(all, last.typed), askedOf(all, typed)];
    return all.flatMap((field): Edit[] => {
        const { id, kind } = field;
        const found: Edit[] = [];
        const add = (label: string, old: string, now: string) => {
            if (old !== now) found.push({ id, label, old, now });
        };
        const [had, has] = [before.includes(field), after.includes(field)];
        if (field.only && !seesAll(request, viewer)) {
            if ((had && last.typed[id]) !== (has && typed[id]))
                found.push({
                    id,
                    label: nameOf(field),
                    old: "",
                    now: "",
                    rows: ["Đã sửa, chỉ người xử lý xem được."],
                });
            return found;
        }
        if (kind === "TABLE") {
            const rows = rowEdits(
                field,
                had ? rowsOf(last.typed[id]) : [],
                has ? rowsOf(typed[id]) : [],
            );
            if (rows.length)
                found.push({ id, label: nameOf(field), old: "", now: "", rows });
        } else if (isAsk(field))
            add(
                nameOf(field),
                had ? textIn(field, last.typed) : "",
                has ? textIn(field, typed) : "",
            );
        for (const [key, label] of [
            [whyKey(id), whyLabelOf(field)],
            [lateKey(id), lateLabel],
            [againKey(id), againLabel],
        ] as const)
            add(label, last.typed[key]?.trim() ?? "", typed[key]?.trim() ?? "");
        return found;
    });
}

/** Từng ô: cũ và mới. */
export function EditList({ edits }: { edits: Edit[] }) {
    return (
        <section
            aria-label="Đã sửa sau khi trả lại"
            className="@container rounded-panel border border-border bg-warning-soft px-3 py-2 text-sm"
        >
            <h3 className="font-semibold">Đã sửa sau khi trả lại</h3>
            {!edits.length && <p>Người gửi không đổi ô nào.</p>}
            <dl className="divide-y divide-border">
                {edits.map(({ id, label, old, now, rows }) => (
                    <div
                        key={id + label}
                        className="grid gap-x-3 py-1.5 @md:grid-cols-[11rem_minmax(0,1fr)]"
                    >
                        <dt className="font-semibold break-words">{label}</dt>
                        <dd className="grid gap-0.5 break-words whitespace-pre-line">
                            {rows ? (
                                rows.map((row) => <span key={row}>{row}</span>)
                            ) : (
                                <>
                                    <span>
                                        <span className="text-ink-secondary">
                                            Cũ:
                                        </span>{" "}
                                        {old || "để trống"}
                                    </span>
                                    <span>
                                        <span className="text-ink-secondary">
                                            Mới:
                                        </span>{" "}
                                        <b>{now || "để trống"}</b>
                                    </span>
                                </>
                            )}
                        </dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}
