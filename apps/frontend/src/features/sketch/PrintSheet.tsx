// Tờ đơn khi in, viết thành từng khối để chia trang. Màn hình dùng Paper.tsx.
import { Fragment, type ReactNode } from "react";
import { Building2 } from "lucide-react";
import { cn } from "@/lib/utils";
import {
    parseRow,
    rowsOf,
    type FormField,
    type Typed,
} from "../requests/forms";
import { useSketch } from "./context";
import type { Step } from "./data";
import { isStopped, unreached, type Turn } from "./status";
import type { Block } from "./pages";
import type { Look } from "./Paper";
import { company, person, today } from "./people";
import { paperStyle } from "./printing";
import {
    amountOf,
    autoOf,
    inWords,
    isAsk,
    isHalf,
    isNumber,
    labelOf,
    leaveIn,
    linesOf,
    money,
    nameOf,
    printed,
    sumsOf,
    textOf,
    whyKey,
    lateKey,
    lateLabel,
    whyLabelOf,
    type Other,
    type SheetField,
} from "./sheet";
import {
    greeting,
    longDate,
    SignatureImage,
    stampOf,
    standText,
    type Signing,
} from "./signing";
import {
    hoursText,
    hoursOf,
    spanText,
} from "./workdays";

/** Mọi thứ cần để in một đơn. */
export type Printable = {
    look: Look;
    fields: SheetField[];
    typed: Typed;
    by: string;
    code: string;
    sent: string;
    /** Hàng ô ký, gồm cả người gửi. */
    signs: Step[];
    /** Các đơn thanh toán khác, để ra cùng con số với màn hình. */
    others?: Other[];
};

/* ---------- Đầu giấy ---------- */

function PrintHead({
    look,
    by,
    code = "tự cấp khi gửi",
    sent,
    to,
}: Pick<Printable, "look" | "by" | "sent"> & { code?: string; to: string }) {
    const { motto, greet } = look.formal;
    const { name, title, dept } = person(by);
    return (
        <div className="grid gap-1.5">
            <div className="grid grid-cols-[2fr_3fr] gap-4">
                <div className="flex items-start gap-2">
                    <span
                        aria-hidden
                        className="grid size-9 shrink-0 place-items-center border"
                    >
                        <Building2 className="size-4.5" />
                    </span>
                    <div className="min-w-0">
                        <p className="font-bold uppercase">{company}</p>
                        <p>Số: {code}</p>
                    </div>
                </div>
                <div className={motto ? "text-center" : "text-end"}>
                    {motto && (
                        <>
                            <p className="font-bold">
                                CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
                            </p>
                            <p className="font-bold underline underline-offset-4">
                                Độc lập - Tự do - Hạnh phúc
                            </p>
                        </>
                    )}
                    <p className={cn("italic", motto && "mt-1")}>
                        {longDate(sent)}
                    </p>
                </div>
            </div>
            <h2 className="mt-1 text-center text-[15pt] leading-7 font-bold break-words uppercase">
                {look.name.trim() || "Chưa đặt tên loại đơn"}
            </h2>
            {greet && (
                <p className="text-center">
                    <b>Kính gửi:</b>{" "}
                    {look.formal.to.trim() || to || "người duyệt đơn"}
                </p>
            )}
            <div className="grid gap-0.5">
                <Line label="Họ tên người đề nghị" text={name} strong />
                <div className="grid grid-cols-2 gap-6">
                    <Line label="Chức danh" text={title} />
                    <Line label="Phòng ban" text={dept ?? ""} />
                </div>
            </div>
        </div>
    );
}

/** Đầu giấy thu nhỏ để xem trong lúc soạn. */
export function HeadPreview({
    look,
    by,
    signs,
}: {
    look: Look;
    by: string;
    signs: Step[];
}) {
    return (
        <div className="overflow-hidden rounded-control border border-border">
            <style>{paperStyle}</style>
            <div data-print className="w-[182mm] p-4" style={{ zoom: 0.44 }}>
                <PrintHead look={look} by={by} sent={today} to={greeting(signs)} />
            </div>
        </div>
    );
}

/* ---------- Từng ô ---------- */

/** Nhãn và nội dung trên một dòng, nội dung nằm trên dòng kẻ chấm. */
const Line = ({
    label,
    text,
    strong,
}: {
    /** Trống khi nhãn trùng tên phần. */
    label?: string;
    text: string;
    strong?: boolean;
}) => (
    <p className="flex gap-1.5">
        {label && <span className="max-w-[60%] shrink-0">{label}:</span>}
        <span
            className={cn(
                "min-w-0 flex-1 border-b border-dotted break-words",
                strong && "font-bold",
            )}
        >
            {text || <>&nbsp;</>}
        </span>
    </p>
);

function valueOf(field: SheetField, typed: Typed) {
    const { id, kind } = field;
    const text = textOf(field, typed);
    if (kind === "MONEY") return text && `${text} đồng`;
    if (kind === "NUMBER")
        return [text, text && field.unit].filter(Boolean).join(" ");
    if (kind === "FILES") {
        const names = linesOf(typed[id]);
        return names.length
            ? `Kèm theo ${names.length} tệp: ${names.join(", ")}`
            : "";
    }
    return kind === "PERIOD" ? spanText(field, typed) : text;
}
/** Bản in chỉ ghi số giờ của đơn này, không ghi số phép còn lại. */
function leaveLine(fields: SheetField[], typed: Typed) {
    const leave = leaveIn(fields, typed)?.leave;
    return hoursText(hoursOf(leave), leave?.cal);
}

const Options = ({ field, typed }: { field: SheetField; typed: Typed }) => {
    const chosen = linesOf(typed[field.id]);
    return (field.options ?? [])
        .filter(({ label }) => label.trim())
        .map(({ id, label }) => (
            <p key={id} className="flex gap-2">
                <span
                    aria-label={chosen.includes(id) ? "có chọn" : "không chọn"}
                    className="mt-1 grid size-3.5 shrink-0 place-items-center border text-[11pt] leading-none font-bold"
                >
                    {chosen.includes(id) && "x"}
                </span>
                {label}
            </p>
        ));
};

/** Một hàng của bảng. Độ rộng cột cố định nên các hàng rời vẫn thẳng cột. */
const Row = ({
    columns,
    cells,
    head,
}: {
    columns: SheetField[];
    cells: string[];
    head?: boolean;
}) => {
    const all = columns.reduce((sum, { size }) => sum + (size ?? 2), 0) || 1;
    return (
        <table className="-mt-px w-full table-fixed border-collapse">
            <tbody>
                <tr>
                    {columns.map((column, at) => {
                        const Cell = head ? "th" : "td";
                        return (
                            <Cell
                                key={column.id}
                                className={cn(
                                    "border px-1.5 py-0.5 align-top break-words",
                                    isNumber(column) ? "text-end" : "text-start",
                                )}
                                style={{
                                    width: `${((column.size ?? 2) / all) * 100}%`,
                                }}
                            >
                                {cells[at]}
                            </Cell>
                        );
                    })}
                </tr>
            </tbody>
        </table>
    );
};

function tableBlocks(field: SheetField, typed: Typed, label?: string): Block[] {
    const { id } = field;
    const columns = field.columns ?? [];
    const rows = rowsOf(typed[id]);
    const sums = sumsOf(field, typed);
    const totals: [string, string][] = !sums
        ? []
        : sums.tax === undefined
          ? [["Tổng cộng", sums.isMoney ? money(sums.total) : sums.text]]
          : [
                ["Cộng tiền hàng", money(sums.goods)],
                [`Thuế GTGT ${field.tax}%`, money(sums.tax)],
                ["Tổng cộng", money(sums.total)],
            ];
    return [
        ...(label
            ? [{ key: `${id}-label`, keep: true, node: <p className="pt-1">{label}:</p> }]
            : []),
        {
            key: `${id}-head`,
            keep: true,
            node: (
                <div className="pt-1">
                    <Row head columns={columns} cells={columns.map(labelOf)} />
                </div>
            ),
        },
        ...rows.map((row, at) => {
            const { cells } = parseRow(field as FormField, row);
            return {
                key: `${id}-${at}`,
                head: `${id}-head`,
                // Dòng cuối đi cùng dòng tổng cộng.
                keep: at === rows.length - 1 && totals.length > 0,
                node: (
                    <Row
                        columns={columns}
                        cells={columns.map((column) =>
                            column.factors
                                ? Number(cells[column.id] ?? 0).toLocaleString(
                                      "vi-VN",
                                  )
                                : textOf(column, row),
                        )}
                    />
                ),
            };
        }),
        ...(totals.length
            ? [
                  {
                      key: `${id}-total`,
                      node: (
                          <dl className="grid grid-cols-[1fr_auto] gap-x-6 pt-0.5 text-end">
                              {totals.map(([name, value], at) => (
                                  <Fragment key={name}>
                                      <dt>{name}</dt>
                                      <dd
                                          className={cn(
                                              "min-w-32",
                                              at === totals.length - 1 &&
                                                  "font-bold",
                                          )}
                                      >
                                          {value}
                                      </dd>
                                  </Fragment>
                              ))}
                          </dl>
                      ),
                  },
              ]
            : []),
    ];
}

const longBlock = (key: string, text: string, label?: string): Block => ({
    key,
    lines: true,
    node: (
        <div className="pt-1">
            {label && <p>{label}:</p>}
            <p data-lines className="break-words whitespace-pre-line">
                {text}
            </p>
        </div>
    ),
});

/* ---------- Ô ký ---------- */

/** Tối đa năm ô một hàng, từ sáu ô thì chia hai hàng đều nhau. */
function inRows(steps: Step[]) {
    const most = steps.length > 10 ? 5 : Math.ceil(steps.length / 2);
    const size = steps.length > 5 ? most : steps.length;
    return Array.from(
        { length: Math.ceil(steps.length / (size || 1)) },
        (_, at) => steps.slice(at * size, (at + 1) * size),
    );
}
function PrintSigns({ steps, signing }: { steps: Step[]; signing: Signing }) {
    const { signatures } = useSketch();
    return (
        <div className="grid gap-2 pt-2">
            {inRows(steps).map((row, line) => (
                <div
                    key={line}
                    className="grid gap-x-1"
                    style={{
                        gridTemplateColumns: `repeat(${row.length}, minmax(0, 1fr))`,
                    }}
                >
                    {row.map((step, at) => {
                        const { who, state, when, note, instead, filedBy } = step;
                        const first = !line && !at;
                        const stamp = stampOf(step, first, signing);
                        const image =
                            state === "done" && signing === "image" && !filedBy
                                ? signatures[who]
                                : undefined;
                        return (
                            <div
                                key={at}
                                className="flex min-w-0 flex-col items-center text-center"
                            >
                                <span className="text-[9.5pt] leading-4 whitespace-nowrap italic">
                                    {first ? (
                                        <>&nbsp;</>
                                    ) : state === "done" || stamp ? (
                                        longDate(when)
                                    ) : (
                                        "Ngày … tháng … năm …"
                                    )}
                                </span>
                                <span className="font-bold break-words uppercase">
                                    {first
                                        ? "Người đề nghị"
                                        : person(who).title}
                                </span>
                                {signing === "paper" && (
                                    <span className="text-[9.5pt] leading-4 italic">
                                        (Ký, ghi rõ họ tên)
                                    </span>
                                )}
                                <span className="grid min-h-14 w-full flex-1 place-items-center">
                                    {image ? (
                                        <SignatureImage
                                            value={image}
                                            name={person(who).name}
                                            className="h-12 w-28"
                                        />
                                    ) : stamp ? (
                                        <span className="border-2 px-2 text-[9.5pt] leading-5 font-bold uppercase">
                                            {stamp[0]}
                                        </span>
                                    ) : (
                                        signing === "digital" && (
                                            <span className="text-[9.5pt] italic">
                                                Chờ ký số
                                            </span>
                                        )
                                    )}
                                </span>
                                <span className="font-bold break-words">
                                    {person(who).name}
                                </span>
                                {(instead || filedBy) && (
                                    <span className="text-[9.5pt] leading-4">
                                        {instead
                                            ? standText(instead)
                                            : `${person(filedBy!).name} nộp hộ`}
                                    </span>
                                )}
                                {note && (
                                    <span className="text-[9.5pt] leading-4 break-words italic">
                                        “{note}”
                                    </span>
                                )}
                            </div>
                        );
                    })}
                </div>
            ))}
        </div>
    );
}

/* ---------- Cả tờ đơn ---------- */

export function sheetBlocks(doc: Printable): Block[] {
    const { look, typed, by, code, sent, signs } = doc;
    // Số giờ nghỉ in ngay dưới thời gian nghỉ.
    const all = printed(doc.fields);
    const hours = all.filter(({ source }) => source === "leave");
    const asked = all.flatMap((field) =>
        hours.includes(field)
            ? []
            : field.kind === "PERIOD"
              ? [field, ...hours]
              : [field],
    );
    const filled = ({ id }: SheetField) => Boolean(typed[id]?.trim());
    const blocks: Block[] = [
        {
            key: "head",
            node: (
                <PrintHead
                    look={look}
                    by={by}
                    code={code}
                    sent={sent}
                    to={greeting(signs)}
                />
            ),
        },
    ];
    // Mỗi phần gồm tiêu đề và các ô của nó. Phần không điền ô nào thì không in.
    const parts: { title?: SheetField; list: SheetField[] }[] = [{ list: [] }];
    for (const field of asked)
        if (field.kind === "HEADING") parts.push({ title: field, list: [] });
        else parts.at(-1)!.list.push(field);
    const shown = parts.filter(({ title, list }) => {
        const asks = list.filter(isAsk);
        return list.length > 0 && (!title || !asks.length || asks.some(filled));
    });
    shown.forEach(({ title, list }, index) => {
        const name = title ? nameOf(title) : "Nội dung đề nghị";
        blocks.push({
            key: `part-${index}`,
            keep: list.length > 0,
            node: (
                <h3 className="mt-2 border-b font-bold">
                    {index + 1}. {name}
                </h3>
            ),
        });
        const labelFor = (field: SheetField) =>
            nameOf(field) === name && field === list[0]
                ? undefined
                : nameOf(field);
        /** Ô nửa dòng đang chờ ô thứ hai. */
        let left: SheetField | undefined;
        const row = (...some: SheetField[]) =>
            blocks.push({
                key: some[0]!.id,
                node: (
                    <div
                        className={cn(
                            "pt-1",
                            some.length > 1 && "grid grid-cols-2 gap-6",
                        )}
                    >
                        {some.map((one) => (
                            <Line
                                key={one.id}
                                label={labelFor(one)}
                                text={valueOf(one, typed)}
                            />
                        ))}
                    </div>
                ),
            });
        const flush = () => {
            if (left) row(left);
            left = undefined;
        };
        for (const field of list) {
            const { id, kind } = field;
            // Ô không bắt buộc mà để trống thì không in.
            if (isAsk(field) && !field.required && !filled(field)) continue;
            const late = typed[lateKey(id)]?.trim();
            if (late) {
                flush();
                row(field);
                blocks.push(longBlock(lateKey(id), late, lateLabel));
                continue;
            }
            if (isHalf(field) && kind !== "LONG_TEXT" && kind !== "MULTI") {
                if (left) {
                    row(left, field);
                    left = undefined;
                } else left = field;
                continue;
            }
            flush();
            const add = (node: ReactNode) =>
                blocks.push({ key: id, node: <div className="pt-1">{node}</div> });
            if (kind === "NOTE") blocks.push(longBlock(id, nameOf(field)));
            else if (kind === "LONG_TEXT")
                blocks.push(
                    longBlock(id, textOf(field, typed) || " ", labelFor(field)),
                );
            else if (kind === "TABLE")
                blocks.push(...tableBlocks(field, typed, labelFor(field)));
            else if (kind === "WORDS")
                add(
                    <p>
                        {nameOf(field)}:{" "}
                        <i>{inWords(amountOf(asked, typed))}</i>
                    </p>,
                );
            else if (field.source === "leave")
                add(<Line label="Số giờ nghỉ" text={leaveLine(asked, typed)} />);
            else if (kind === "AUTO") {
                const { lines, note, over } = autoOf(
                    field,
                    asked,
                    typed,
                    by,
                    doc.others,
                );
                const why = over && typed[whyKey(id)]?.trim();
                add(
                    <>
                        <p>
                            {labelFor(field) && `${nameOf(field)}: `}
                            {lines.map(({ label, value }, at) => (
                                <Fragment key={label}>
                                    {at > 0 && "; "}
                                    {label.toLowerCase()} <b>{value}</b>
                                </Fragment>
                            ))}
                            {note && `${lines.length ? " (" : ""}${note}${lines.length ? ")" : ""}`}
                        </p>
                        {over && <p className="font-bold">{over}.</p>}
                        {why && (
                            <p>
                                {whyLabelOf(field)}: {why}
                            </p>
                        )}
                    </>,
                );
            } else if (kind === "MULTI")
                add(
                    <>
                        {labelFor(field) && <p>{nameOf(field)}:</p>}
                        <Options field={field} typed={typed} />
                    </>,
                );
            else if (kind === "FILES") add(<p>{valueOf(field, typed)}</p>);
            else row(field);
        }
        flush();
    });
    // Khối nội dung cuối đi cùng câu cam kết và ô ký.
    if (shown.length) blocks.at(-1)!.keep = true;
    const { pledge, pledgeText, signing } = look.formal;
    if (pledge && pledgeText.trim())
        blocks.push({
            key: "pledge",
            keep: true,
            node: <p className="pt-2 break-words italic">{pledgeText}</p>,
        });
    blocks.push({
        key: "signs",
        node: <PrintSigns steps={signs} signing={signing} />,
    });
    return blocks;
}

/* ---------- Lịch sử duyệt ---------- */

const historyColumns = (
    [
        ["Ai", 3],
        ["Bước", 2],
        ["Kết quả", 2],
        ["Ngày giờ", 2],
        ["Ý kiến", 4],
    ] as const
).map(
    ([label, size]) =>
        ({ id: label, label, kind: "TEXT", size }) as unknown as SheetField,
);
const results: Record<Step["state"], string> = {
    done: "Đã duyệt",
    now: "Đang chờ",
    next: "Chưa tới",
    returned: "Trả lại",
    rejected: "Từ chối",
};
export function historyBlocks(name: string, turns: Turn[]): Block[] {
    return [
        {
            key: "title",
            keep: true,
            node: (
                <h2 className="pb-2 text-center text-[15pt] leading-7 font-bold uppercase">
                    Lịch sử duyệt
                    <span className="block text-[11pt] leading-5 font-normal normal-case">
                        {name}
                    </span>
                </h2>
            ),
        },
        {
            key: "head",
            keep: true,
            node: (
                <div className="pt-1">
                    <Row
                        head
                        columns={historyColumns}
                        cells={historyColumns.map(nameOf)}
                    />
                </div>
            ),
        },
        ...turns.flatMap(({ title: turn, steps }, round) => [
            ...(turn
                ? [
                      {
                          key: `turn-${round}`,
                          keep: true,
                          head: "head",
                          node: (
                              <p className="border-x border-b px-1.5 py-1 font-bold">
                                  {turn}
                              </p>
                          ),
                      },
                  ]
                : []),
            ...steps.map((step, at) => {
            const { who, instead, filedBy, what, act, state, when } = step;
            const { note, stuck, files } = step;
            const never = state === "next" && isStopped(steps);
            const moved = never ? undefined : step.moved;
            const { name: full, title } = person(who);
            const passed = !["now", "next"].includes(state);
            const work = act || /^(Đặt hàng|Chuyển tiền)$/.test(what);
            return {
                key: `${round}-${at}`,
                head: "head",
                node: (
                    <Row
                        columns={historyColumns}
                        cells={[
                            [
                                `${full}, ${title}`,
                                instead &&
                                    `${work ? "làm" : "duyệt"} thay ${person(instead).name}, ${person(instead).title}`,
                                filedBy && `${person(filedBy).name} nộp hộ`,
                            ]
                                .filter(Boolean)
                                .join("; "),
                            what,
                            never
                                ? unreached
                                : state !== "done"
                                ? results[state]
                                : !at
                                  ? what === "Gửi lại"
                                      ? "Đã gửi lại"
                                      : "Đã gửi"
                                  : what === "Rút đơn"
                                    ? "Đã rút"
                                    : work
                                      ? "Đã làm xong"
                                      : results.done,
                            passed || state === "now"
                                ? when.replace(
                                      /^(duyệt|xong|trả lại|từ chối) /,
                                      "",
                                  )
                                : "",
                            [
                                note,
                                moved && `${moved}.`,
                                stuck &&
                                    `Chưa làm được: ${stuck.why} Dự kiến ${stuck.until}.`,
                                files?.length &&
                                    `Tệp: ${files.join(", ")}.`,
                            ]
                                .filter(Boolean)
                                .join(" "),
                        ]}
                    />
                ),
            };
            }),
        ]),
    ];
}
