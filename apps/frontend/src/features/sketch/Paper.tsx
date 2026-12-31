import {
    Fragment,
    useId,
    useLayoutEffect,
    useRef,
    useState,
    type ComponentProps,
    type CSSProperties,
    type ReactNode,
} from "react";
import {
    Building2,
    ChevronDown,
    FileText,
    Paperclip,
    Plus,
    Send,
    Trash2,
    X,
} from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { Link } from "react-router";
import { DateInput } from "@/components/ui/date-input";
import {
    Checkbox,
    Field,
    Input,
    Select,
    Textarea,
} from "@/components/ui/form";
import { replaceAt } from "@/lib/list";
import { cn } from "@/lib/utils";
import {
    parseRow,
    rowsOf,
    type FormField,
    type Typed,
} from "../requests/forms";
import { FileViewer } from "./attachments";
import { root, useSketch } from "./context";
import type { Step } from "./data";
import type { Color } from "./palette";
import {
    company,
    openDepts,
    me,
    staff,
    person,
    today,
} from "./people";
import {
    dayOf,
    Signatures,
    type Formal,
} from "./signing";
import { Locked } from "./locked";
import { PeriodInput } from "./period";
import { SlotInput } from "./slot";
import { orderOf, periodOf, typedPeriod, type Leave } from "./workdays";
import {
    againKey,
    againLabel,
    amountOf,
    autoOf,
    dotted,
    dupsOf,
    inWords,
    isAsk,
    isHalf,
    isNumber,
    labelOf,
    lacks,
    linesOf,
    linksFor,
    longest,
    longestWhy,
    money,
    nameOf,

    seesLeft,
    sumsOf,
    overtimeDay,
    textOf,
    tooLong,
    veilText,
    whyKey,
    bookingOf,
    crowdOf,
    isLate,
    lateKey,
    lateLabel,
    whyLabelOf,
    type Balance,
    type Other,
    type SheetField,
} from "./sheet";

export type { SheetField } from "./sheet";
export type Look = {
    name: string;
    description: string;
    category: string;
    icon: string;
    color?: Color;
    formal: Formal;
};
type TableEdit = { column?: string; onColumn: (id: string) => void };


const noCode = "tự cấp khi gửi";
const nameless = "Chưa đặt tên loại đơn";
type Head = {
    look: Look;
    by: string;
    code?: string;
    sent: string;
};

/** Đầu giấy trên màn hình: ba dòng, để thấy ngay nội dung đơn. */
function ScreenHead({ look, by, code, sent }: Head) {
    const { name, title, dept } = person(by);
    return (
        <div className="grid gap-0.5 border-b border-border pb-2 text-sm">
            <div className="flex items-center gap-2">
                <span
                    aria-hidden
                    className="hidden size-6 shrink-0 place-items-center rounded-control bg-ink text-surface @lg:grid"
                >
                    <Building2 className="size-3.5" />
                </span>
                <p className="min-w-0 flex-1 truncate font-semibold">
                    {company}
                </p>
                <p className="shrink-0 text-xs text-ink-secondary @lg:text-sm">
                    {code ?? `Số ${noCode}`} · Ngày tạo {dayOf(sent)[0]}/2026
                </p>
            </div>
            {/* Dấu của chữ hoa như Ề cao hơn dòng, nên cách dòng công ty một khoảng. */}
            <h2 className="mt-2 text-lg leading-7 font-bold break-words uppercase">
                {look.name.trim() || nameless}
            </h2>
            <p className="break-words">
                <span className="text-ink-secondary">Người đề nghị:</span>{" "}
                <b className="font-semibold">{name}</b>
                {[title, dept].filter(Boolean).map((one) => ` · ${one}`)}
            </p>
        </div>
    );
}

/**
 * Một tờ đơn cho mọi nơi: soạn (có wrap), điền, và xem hoặc in (có read).
 * Người duyệt thấy đúng những ô người gửi đã điền, chỉ khác là ô đã khóa.
 * Soạn thì không gõ được vào ô, trang soạn tự thêm viền chọn và tay nắm quanh từng ô.
 */
export function Paper({
    look,
    fields: all,
    typed,
    errors = {},
    others = [],
    balance,
    edited = [],
    note,
    saved,
    onAttach,
    by = me,
    code,
    sent = today,
    signs = [],
    read,
    onType = () => undefined,
    wrap,
    wrapHead,
    wrapSigns,
    table,
    end,
    empty,
    onBlank,
    onSave,
    onSend,
    sendLabel = "Gửi đơn",
    sticky,
    className,
}: {
    look: Look;
    fields: SheetField[];
    typed: Typed;
    /** Lời nhắc theo mã ô. */
    errors?: Record<string, string>;
    /** Các đơn thanh toán khác, để đối chiếu đơn mua và tìm hóa đơn trùng. */
    others?: Other[];
    /** Số phép của người đứng tên đơn. Trống thì dùng số ví dụ. */
    balance?: Balance;
    /** Mã những ô đã sửa sau khi bị trả lại. Chỉ đánh dấu trên màn hình. */
    edited?: string[];
    /** Câu cạnh nút gửi, ví dụ còn mấy ô cần điền. */
    note?: string;
    /** Câu cạnh nút Lưu nháp sau khi đã lưu. */
    saved?: ReactNode;
    /** Người gửi gắn thêm tệp vào ô giấy tờ riêng khi đơn đã gửi. */
    onAttach?: (id: string, names: string[]) => void;
    /** Người đề nghị. */
    by?: string;
    /** Trống khi chưa gửi. */
    code?: string;
    sent?: string;
    /** Hàng ô ký cuối đơn, gồm cả người gửi. */
    signs?: Step[];
    /** Chỉ đọc: đơn đã gửi hoặc bản in. */
    read?: boolean;
    onType?: (key: string, value: string) => void;
    wrap?: (field: SheetField, index: number, body: ReactNode) => ReactNode;
    wrapHead?: (head: ReactNode) => ReactNode;
    wrapSigns?: (signs: ReactNode) => ReactNode;
    /** Bảng đang chọn, để bấm được vào tiêu đề cột. */
    table?: TableEdit & { id: string };
    /** Phần đứng sau ô cuối cùng, không chiếm chỗ. */
    end?: ReactNode;
    empty?: ReactNode;
    onBlank?: () => void;
    onSave?: () => void;
    onSend?: () => void;
    sendLabel?: string;
    /** Giữ hàng nút luôn thấy khi đơn dài. */
    sticky?: boolean;
    className?: string;
}) {
    const editing = Boolean(wrap);
    // Người không được thấy số phép thì không có cả khung, kể cả tiêu đề.
    const fields =
        balance && !editing && !seesLeft(all, balance)
            ? all.filter(({ source }) => source !== "leave")
            : all;
    const [opened, setOpened] = useState<string[]>([]);
    const { formal } = look;
    const head = (
        <ScreenHead look={look} by={by} code={code} sent={sent} />
    );
    const foot = (
        <div className="grid gap-3">
            {formal.pledge && formal.pledgeText.trim() && (
                <p className="text-sm break-words italic">
                    {formal.pledgeText}
                </p>
            )}
            <Signatures steps={signs} signing={formal.signing} />
        </div>
    );
    const filled = (field: SheetField) =>
        isAsk(field) && (field.veil ?? Boolean(typed[field.id]?.trim()));

    // Mỗi ô thuộc về tiêu đề phần gần nhất phía trên.
    const partsOf = (list: SheetField[]) => {
        let part: SheetField | undefined;
        return list.map((field) => {
            if (field.kind === "HEADING") part = field;
            return part;
        });
    };
    const parts = partsOf(fields);
    const inside = (heading: SheetField) =>
        fields.filter(
            (field, at) => parts[at] === heading && field !== heading,
        );
    /** Phần có ô bắt buộc thì luôn mở khi điền, để không giấu ô phải điền. */
    const needed = (heading: SheetField) =>
        !read && inside(heading).some((field) => isAsk(field) && field.required);
    const shut = (heading?: SheetField) =>
        Boolean(heading?.folded) &&
        !needed(heading!) &&
        !opened.includes(heading!.id) &&
        !inside(heading!).some(filled);
    // Đơn không chia phần thì cả thân đơn là phần 1.
    const plain = fields.length > 0 && fields[0]?.kind !== "HEADING";
    const headings = fields.filter(({ kind }) => kind === "HEADING");
    const numberOf = (field: SheetField) =>
        headings.indexOf(field) + (plain ? 2 : 1);

    const rows =
        "relative grid grid-cols-1 items-start gap-x-6 gap-y-4 @lg:grid-cols-2";

    const dups = dupsOf(fields, typed, others);
    /** Ô thời gian nghỉ có nhãn trùng tiêu đề phần, đứng ngay sau một ô ngắn: hai ô chung một hàng. */
    const leads = (index: number) => {
        const [one, next] = [fields[index], fields[index + 1]];
        return Boolean(
            !editing &&
            one &&
            isHalf(one) &&
            next?.kind === "PERIOD" &&
            next.measure === "hour" &&
            parts[index + 1]?.label.trim() === next.label.trim(),
        );
    };
    const slot = bookingOf(fields, typed);
    const crowd = crowdOf(fields, typed);
    const itemOf = (field: SheetField, index: number): ReactNode => {
        const twice = dups.id === field.id && dups.list.length > 0;
        /** Ngày đã qua nhưng vẫn nhận, nên hỏi lý do. Đơn đã gửi thì chỉ hiện lý do đã viết. */
        const late = read
            ? Boolean(typed[lateKey(field.id)]?.trim())
            : isLate(field, typed);
        if (!editing && field.kind !== "HEADING" && shut(parts[index]))
            return null;
        const body =
            field.kind === "HEADING" ? (
                <PartTitle
                    field={field}
                    number={numberOf(field)}
                    read={read}
                    shut={!editing && shut(field)}
                    canShut={
                        !read &&
                        !editing &&
                        !needed(field) &&
                        !inside(field).some(filled)
                    }
                    editing={editing}
                    onToggle={() =>
                        setOpened((last) =>
                            last.includes(field.id)
                                ? last.filter((id) => id !== field.id)
                                : [...last, field.id],
                        )
                    }
                />
            ) : field.kind === "NOTE" ? (
                <p className="border-s-2 border-control ps-3 text-sm break-words whitespace-pre-line text-ink-secondary">
                    {nameOf(field)}
                </p>
            ) : field.kind === "WORDS" ? (
                <p className="text-sm">
                    <span className="text-ink-secondary">
                        {nameOf(field)}:{" "}
                    </span>
                    <i className="font-semibold">
                        {amountOf(fields, typed)
                            ? inWords(amountOf(fields, typed))
                            : "…"}
                    </i>
                </p>
            ) : field.kind === "AUTO" ? (
                <AutoBox
                    field={field}
                    fields={fields}
                    typed={typed}
                    by={by}
                    read={read}
                    error={errors[field.id]}
                    others={others}
                    balance={balance}
                    onType={onType}
                />
            ) : field.veil !== undefined ? (
                <div className="grid min-w-0 gap-1">
                    <p className="text-sm font-semibold">{nameOf(field)}</p>
                    <Locked text={veilText(field.veil)} />
                </div>
            ) : read && onAttach && field.only && field.kind === "FILES" ? (
                <fieldset className="grid min-w-0 gap-1.5">
                    <legend className="mb-1 text-sm font-semibold">
                        {nameOf(field)}
                    </legend>
                    <Files
                        read
                        names={linesOf(typed[field.id])}
                        onChange={(names) => onAttach(field.id, names)}
                        more
                    />
                    <Hint text={field.hint} />
                </fieldset>
            ) : (
                <SheetControl
                    by={by}
                    field={field}
                    typed={typed}
                    onType={onType}
                    editing={editing}
                    read={read}
                    error={twice || late ? undefined : errors[field.id]}
                    booking={slot?.id === field.id ? slot : undefined}
                    others={others}
                    titled={parts[index]?.label.trim() === field.label.trim()}
                    lead={
                        leads(index - 1)
                            ? itemOf(fields[index - 1]!, index - 1)
                            : undefined
                    }
                    table={table?.id === field.id ? table : undefined}
                />
            );
        const changed = edited.includes(field.id);
        return (
            <div
                key={field.id}
                data-item={field.id}
                className={cn(
                    "group/item relative min-w-0 scroll-mt-24 scroll-mb-44 shell:scroll-mt-36",
                    (!isHalf(field) || twice) && "@lg:col-span-2",
                    changed &&
                        "rounded-control outline-2 outline-offset-4 outline-warning",
                )}
            >
                {changed && (
                    <span className="absolute -top-3 end-2 z-1 rounded-control bg-warning-soft px-1.5 text-xs font-semibold text-warning">
                        Đã sửa
                    </span>
                )}
                {wrap ? wrap(field, index, body) : body}
                {crowd?.id === field.id && !read && (
                    <p role="status" className="mt-1 text-sm text-warning">
                        {crowd.text}. Bạn vẫn gửi được.
                    </p>
                )}
                {late && (
                    <div className="mt-2 text-sm">
                        <Reason
                            label={lateLabel}
                            text={typed[lateKey(field.id)] ?? ""}
                            read={read}
                            error={errors[field.id]}
                            onType={(text) => onType(lateKey(field.id), text)}
                        />
                    </div>
                )}
                {twice && (
                    <TwiceBox
                        list={dups.list}
                        why={typed[againKey(field.id)] ?? ""}
                        read={read}
                        error={errors[field.id]}
                        onType={(text) => onType(againKey(field.id), text)}
                    />
                )}
            </div>
        );
    };
    const items = fields.map((field, index) =>
        leads(index) ? null : itemOf(field, index),
    );

    return (
        <article
            onClick={onBlank}
            className={cn(
                "@container mx-auto w-full max-w-3xl rounded-panel border border-border bg-surface",
                className,
            )}
        >
            <div
                className="grid gap-4 p-3 @lg:px-6 @lg:py-4"
            >
                {wrapHead ? wrapHead(head) : head}
                {plain && (
                    <h3 className="border-b border-border pb-1.5 text-section font-semibold">
                        1. Nội dung đề nghị
                    </h3>
                )}
                <div className={rows}>
                    {items}
                    {end}
                </div>
                {!fields.length && empty}
                {wrapSigns ? wrapSigns(foot) : foot}
            </div>
            {onSend && (
                <div
                    inert={editing}
                    className={cn(
                        "flex flex-wrap items-center justify-end gap-2 rounded-b-panel border-t border-border bg-surface px-3 py-3 @lg:px-6",
                        sticky &&
                            "sticky bottom-[calc(var(--bottom-height)+var(--safe-bottom))] z-5 shell:bottom-0",
                    )}
                >
                    <div className="me-auto text-sm">
                        {note && (
                            <p role="alert" className="font-semibold text-error">
                                {note}
                            </p>
                        )}
                        {saved && <p role="status">{saved}</p>}
                    </div>
                    <Button variant="outline" onClick={onSave}>
                        Lưu nháp
                    </Button>
                    <Button onClick={onSend}>
                        <Send aria-hidden />
                        {sendLabel}
                    </Button>
                </div>
            )}
        </article>
    );
}

function PartTitle({
    field,
    number,
    read,
    shut,
    canShut,
    editing,
    onToggle,
}: {
    field: SheetField;
    number: number;
    read?: boolean;
    shut: boolean;
    canShut: boolean;
    editing: boolean;
    onToggle: () => void;
}) {
    const title = (
        <>
            <span className="min-w-0 break-words">
                {number}. {nameOf(field)}
                {read && shut && (
                    <span className="font-normal"> · Không điền</span>
                )}
            </span>
            {field.folded && editing && (
                <span className="text-xs font-normal text-ink-secondary">
                    Thu gọn khi điền
                </span>
            )}
        </>
    );
    return (
        <h3 className="border-b border-border text-section font-semibold">
            {field.folded && canShut ? (
                <button
                    type="button"
                    aria-expanded={!shut}
                    onClick={onToggle}
                    className="flex min-h-11 w-full items-center gap-2 text-start"
                >
                    {title}
                    <span className="text-xs font-normal text-ink-secondary">
                        Không bắt buộc
                    </span>
                    <ChevronDown
                        aria-hidden
                        className={cn(
                            "ms-auto size-4 text-ink-muted",
                            !shut && "rotate-180",
                        )}
                    />
                </button>
            ) : (
                <span className="flex items-baseline justify-between gap-2 pb-1">
                    {title}
                </span>
            )}
        </h3>
    );
}

/** Hóa đơn này đã có đơn khác trả: đơn nào, bao nhiêu, và vì sao trả tiếp. */
function TwiceBox({
    list,
    why,
    read,
    error,
    onType,
}: {
    list: Other[];
    why: string;
    read?: boolean;
    error?: string;
    onType: (text: string) => void;
}) {
    return (
        <div className="mt-2 grid gap-1.5 rounded-control bg-warning-soft px-3 py-2 text-sm">
            <div role="status">
                <p className="font-semibold text-warning">
                    Hóa đơn này đã có đơn khác xin thanh toán.
                </p>
                <ul>
                    {list.map(({ no, code, amount, status, path }) => (
                        <li key={no} className="break-words">
                            Đơn #{no} ({code}), {money(amount)}, {status.toLowerCase()}
                            {path && (
                                <>
                                    .{" "}
                                    <Link
                                        to={path}
                                        className="font-semibold underline"
                                    >
                                        Mở đơn #{no}
                                    </Link>
                                </>
                            )}
                        </li>
                    ))}
                </ul>
            </div>
            <Reason
                label={againLabel}
                text={why}
                read={read}
                error={error}
                onType={onType}
            />
        </div>
    );
}

/** Ô lý do bắt buộc trong các khung cảnh báo. */
const Reason = ({
    label,
    text,
    read,
    error,
    onType,
}: {
    label: string;
    text: string;
    read?: boolean;
    error?: string;
    onType: (text: string) => void;
}) =>
    read ? (
        <div className="grid gap-1">
            <p className="font-semibold">{label}</p>
            <Locked text={text} />
        </div>
    ) : (
        <Field label={label} required error={error}>
            {(attributes) => (
                <LongInput
                    {...attributes}
                    limit={longestWhy}
                    value={text}
                    onChange={onType}
                />
            )}
        </Field>
    );

/** Đoạn văn: báo khi sắp hết chỗ. Dán quá dài thì giữ nguyên chữ để người viết tự bớt. */
function LongInput({
    limit = longest,
    value,
    onChange,
    ...attributes
}: Omit<ComponentProps<"textarea">, "value" | "onChange"> & {
    limit?: number;
    value: string;
    onChange: (value: string) => void;
}) {
    const left = limit - value.length;
    const over = tooLong(value, limit);
    const told = attributes["aria-invalid"];
    return (
        <div className="grid gap-1">
            <Textarea
                {...attributes}
                aria-invalid={told || Boolean(over) || undefined}
                className="field-sizing-content"
                value={value}
                onChange={(event) => onChange(event.target.value)}
            />
            {over
                ? !told && (
                      <p role="alert" className="text-sm text-error">
                          {over}
                      </p>
                  )
                : left < 200 && (
                      <p role="status" className="text-sm text-ink-secondary">
                          Còn {left} ký tự
                      </p>
                  )}
        </div>
    );
}

function AutoBox({
    field,
    fields,
    typed,
    by,
    read,
    error,
    others,
    balance,
    onType,
}: {
    others: Other[];
    balance?: Balance;
    field: SheetField;
    fields: SheetField[];
    typed: Typed;
    by: string;
    read?: boolean;
    error?: string;
    onType: (key: string, value: string) => void;
}) {
    const { lines, note, over, warn } = autoOf(
        field,
        fields,
        typed,
        by,
        others,
        balance,
    );
    const why = typed[whyKey(field.id)] ?? "";
    return (
        <div
            className={cn(
                "grid gap-1.5 rounded-control px-3 py-2 text-sm",
                over ? "bg-warning-soft" : "bg-surface-muted",
            )}
        >
            <p className="font-semibold">{nameOf(field)}</p>
            {lines.length > 0 && (
                <dl
                    className={cn(
                        "grid grid-cols-2 gap-x-4 gap-y-1.5",
                        lines.length > 4
                            ? "@lg:grid-cols-3 @2xl:grid-cols-5"
                            : "@lg:grid-cols-4",
                    )}
                >
                    {lines.map(({ label, value, bad }) => (
                        <div key={label}>
                            <dt className="text-ink-secondary">{label}</dt>
                            <dd
                                className={cn(
                                    "font-semibold tabular-nums",
                                    bad && "text-error",
                                )}
                            >
                                {value}
                            </dd>
                        </div>
                    ))}
                </dl>
            )}
            {note && (
                <p className="text-ink-secondary first-letter:uppercase">
                    {note}
                </p>
            )}
            {warn && <p className="text-warning">{warn}.</p>}
            {over && (
                <p role="status" className="font-semibold text-warning">
                    {over}.
                </p>
            )}
            {over && (!read || why) && (
                <Reason
                    label={whyLabelOf(field)}
                    text={why}
                    read={read}
                    error={error}
                    onType={(text) => onType(whyKey(field.id), text)}
                />
            )}
        </div>
    );
}

/** Các dòng cộng dưới bảng: tiền hàng, thuế, tổng cộng. */
function Sums({ field, typed }: { field: SheetField; typed: Typed }) {
    const sums = sumsOf(field, typed);
    if (!sums) return null;
    const { goods, tax, total, isMoney, text } = sums;
    const lines: [string, string][] =
        tax === undefined
            ? [["Tổng cộng", isMoney ? money(total) : text]]
            : [
                  ["Cộng tiền hàng", money(goods)],
                  [`Thuế GTGT ${field.tax}%`, money(tax)],
                  ["Tổng cộng", money(total)],
              ];
    return (
        <dl className="ms-auto grid grid-cols-[auto_auto] gap-x-6 gap-y-1 text-end text-sm tabular-nums">
            {lines.map(([label, value]) => (
                <Fragment key={label}>
                    <dt
                        className={
                            label === "Tổng cộng"
                                ? "font-semibold"
                                : "text-ink-secondary"
                        }
                    >
                        {label}
                    </dt>
                    <dd
                        className={
                            label === "Tổng cộng" ? "font-bold" : undefined
                        }
                    >
                        {value}
                    </dd>
                </Fragment>
            ))}
        </dl>
    );
}

/* ---------- Các ô ---------- */

const Hint = ({ text }: { text?: string | null }) =>
    text?.trim() ? (
        <p className="text-sm text-ink-secondary">
            {text}
        </p>
    ) : null;

/** Lời nhắc dưới ô. Nhắc tới một đơn khác thì kèm liên kết mở đơn đó. */
function Wrong({ text }: { text?: string }) {
    const { trip } = useSketch();
    const no = /#(\d+)/.exec(text ?? "")?.[1];
    if (!text) return null;
    return (
        <p role="alert" className="text-sm text-error">
            {text}{" "}
            {no && !trip && (
                <Link
                    to={`${root}/don-cua-toi/${no}`}
                    className="font-semibold underline"
                >
                    Mở đơn #{no}
                </Link>
            )}
        </p>
    );
}

const Need = ({ required }: { required: boolean }) => (
    <span className="font-normal text-ink-muted">
        ({required ? "Bắt buộc" : "Tùy chọn"})
    </span>
);

function SheetControl({
    field,
    typed,
    onType,
    editing,
    read,
    error,
    titled,
    lead,
    table,
    booking,
    others = [],
    by,
}: {
    /** Người đứng tên đơn. */
    by: string;
    /** Xe, phòng hoặc thiết bị mà ô thời gian này đang đặt. */
    booking?: ReturnType<typeof bookingOf>;
    others?: Other[];
    /** Ô ngắn đứng cùng hàng với ô nhỏ đầu tiên của thời gian nghỉ. */
    lead?: ReactNode;
    field: SheetField;
    typed: Typed;
    onType: (key: string, value: string) => void;
    editing: boolean;
    read?: boolean;
    error?: string;
    /** Trùng tên với tiêu đề phần ngay phía trên. */
    titled?: boolean;
    table?: TableEdit;
}) {
    const { id, kind, required, hint } = field;
    const period = periodOf(field, typed);
    const order =
        kind === "PERIOD" && !read ? orderOf(period) : undefined;
    /** Ô thời gian nghỉ có nhiều ô nhỏ, mỗi ô một nhãn riêng. */
    const timed = kind === "PERIOD" && field.measure === "hour";
    const need = !read && <Need required={required} />;
    const put = (next: Leave) => {
        for (const [key, text] of Object.entries(typedPeriod(id, next)))
            if (text !== (typed[key] ?? "")) onType(key, text);
    };
    if (kind === "TABLE")
        return (
            <SheetTable
                field={field}
                typed={typed}
                onType={(text) => onType(id, text)}
                editing={editing}
                read={read}
                error={error}
                table={table}
            />
        );
    if (kind === "PERIOD" || kind === "MULTI" || kind === "FILES")
        return (
            <fieldset
                inert={editing}
                className={cn(
                    "@container grid min-w-0 gap-1.5",
                    error &&
                        kind !== "PERIOD" &&
                        "rounded-control outline-2 outline-offset-4 outline-error",
                )}
            >
                <legend
                    className={
                        timed && titled
                            ? "sr-only"
                            : "mb-1 text-sm font-semibold"
                    }
                >
                    {nameOf(field)} {!timed && need}
                </legend>
                {read && kind !== "PERIOD" && !typed[id] ? (
                    <Locked text="" />
                ) : field.measure === "slot" ? (
                    <SlotInput
                        name={nameOf(field)}
                        place={booking?.place}
                        car={booking?.car}
                        value={period}
                        read={read}
                        error={
                            (error ?? order) ? (
                                <Wrong text={error ?? order} />
                            ) : undefined
                        }
                        list={others.flatMap((one) => one.booking ?? [])}
                        onChange={put}
                    />
                ) : kind === "PERIOD" ? (
                    <PeriodInput
                        name={nameOf(field)}
                        unit={field.measure}
                        value={period}
                        read={read}
                        need={need}
                        lead={lead}
                        error={
                            (error ?? order) ? (
                                <Wrong text={error ?? order} />
                            ) : undefined
                        }
                        onChange={put}
                    />
                ) : kind === "MULTI" ? (
                    <div className={read ? "pointer-events-none" : undefined}>
                        {field.options
                            ?.filter(({ label }) => label.trim())
                            .map((option) => {
                                const chosen = linesOf(typed[id]);
                                const on = chosen.includes(option.id);
                                return (
                                    <Checkbox
                                        key={option.id}
                                        label={option.label}
                                        checked={on}
                                        tabIndex={read ? -1 : undefined}
                                        aria-readonly={read}
                                        onChange={() =>
                                            read ||
                                            onType(
                                                id,
                                                (on
                                                    ? chosen.filter(
                                                          (one) =>
                                                              one !== option.id,
                                                      )
                                                    : [...chosen, option.id]
                                                ).join("\n"),
                                            )
                                        }
                                    />
                                );
                            })}
                    </div>
                ) : (
                    <Files
                        read={read}
                        names={linesOf(typed[id])}
                        onChange={(names) => onType(id, names.join("\n"))}
                    />
                )}
                {!read && <Hint text={hint} />}
                {kind !== "PERIOD" && <Wrong text={error} />}
            </fieldset>
        );
    if (read)
        return (
            <div className="grid min-w-0 gap-1">
                <p className="text-sm font-semibold">{labelOf(field)}</p>
                <Locked
                    text={textOf(field, typed)}
                    number={kind === "MONEY"}
                />
                <Hint text={overtimeDay(field, typed)} />
            </div>
        );
    return (
        <div inert={editing}>
            <Field
                label={labelOf(field)}
                required={required}
                optional={!required}
                hint={overtimeDay(field, typed) ?? (hint?.trim() || undefined)}
                error={error}
            >
                {(attributes) => (
                    <Control
                        {...attributes}
                        field={field}
                        by={by}
                        value={typed[id] ?? ""}
                        onChange={(value) => onType(id, value)}
                    />
                )}
            </Field>
        </div>
    );
}

/** Bản phác thảo chỉ giữ tên tệp giả, không đọc tệp trên máy. */
export function Files({
    names,
    read,
    more,
    onChange,
}: {
    names: string[];
    read?: boolean;
    /** Chỉ đọc nhưng vẫn gắn thêm được. */
    more?: boolean;
    onChange: (names: string[]) => void;
}) {
    const [shown, setShown] = useState<string>();
    return (
        <div className="grid gap-1.5 text-sm">
            {names.map((name, at) => (
                <div
                    key={name}
                    className={cn(
                        "flex items-center gap-2 rounded-control border border-control ps-3",
                        read ? "min-h-8 bg-surface-muted" : "min-h-11",
                    )}
                >
                    <FileText
                        aria-hidden
                        className="size-4 shrink-0 text-ink-muted"
                    />
                    <span className="min-w-0 flex-1 break-all">{name}</span>
                    <Button
                        variant="ghost"
                        size="small"
                        className={read ? "shell:min-h-8" : undefined}
                        aria-label={`Xem ${name}`}
                        onClick={() => setShown(name)}
                    >
                        Xem
                    </Button>
                    {!read && (
                        <IconButton
                            label={`Bỏ ${name}`}
                            onClick={() => onChange(replaceAt(names, at))}
                        >
                            <X aria-hidden />
                        </IconButton>
                    )}
                </div>
            ))}
            <FileViewer name={shown} onClose={() => setShown(undefined)} />
            {(!read || more) && (
            <Button
                variant="outline"
                size="small"
                className="justify-self-start"
                onClick={() => {
                    let next = names.length + 1;
                    while (names.includes(`tai-lieu-${next}.pdf`)) next++;
                    onChange([...names, `tai-lieu-${next}.pdf`]);
                }}
            >
                <Paperclip aria-hidden />
                {more ? "Gắn thêm tệp" : "Thêm tệp"}
            </Button>
            )}
        </div>
    );
}

function Control({
    field,
    cell,
    by = "",
    onChange,
    ...attributes
}: {
    field: SheetField;
    /** Người đứng tên đơn, để chỉ hiện đơn tạm ứng của người đó. */
    by?: string;
    /** Nằm trong bảng: lề hẹp hơn, chữ dài thì xuống dòng. */
    cell?: boolean;
    id?: string;
    required?: boolean;
    "aria-label"?: string;
    "aria-describedby"?: string;
    "aria-invalid"?: true;
    value: string;
    onChange: (value: string) => void;
}) {
    const list = useId();
    const { kind, options, placeholder, suggest } = field;
    const typed = (event: { target: { value: string } }) =>
        onChange(event.target.value);
    const choices: [string, string][] | undefined =
        kind === "CHOICE"
            ? (options ?? [])
                  .filter(({ label }) => label.trim())
                  .map(({ id, label }) => [id, label])
            : kind === "PERSON"
              ? staff().map(({ id, name, title }) => [id, `${name}, ${title}`])
              : kind === "DEPARTMENT"
                ? openDepts().map((name) => [name, name])
                : kind === "LINK"
                  ? linksFor(field, by, attributes.value).map((name) => [
                        name,
                        name,
                    ])
                  : undefined;
    if (choices)
        return (
            <Select
                {...attributes}
                className={cell ? "px-2" : undefined}
                onChange={typed}
            >
                <option value="">
                    {placeholder ||
                        (kind === "PERSON"
                            ? "Chọn một người"
                            : kind === "LINK"
                              ? field.link === "advance"
                                  ? "Chọn đơn tạm ứng"
                                  : "Chọn một đơn đã duyệt"
                              : "Chọn")}
                </option>
                {choices.map(([value, label]) => (
                    <option key={value} value={value}>
                        {label}
                    </option>
                ))}
            </Select>
        );
    if (kind === "DATE")
        return (
            <DateInput
                {...attributes}
                label={nameOf(field)}
                onChange={onChange}
            />
        );
    if (kind === "LONG_TEXT")
        return (
            <LongInput
                {...attributes}
                limit={field.max}
                placeholder={
                    placeholder || "Không ghi thông tin sức khỏe hoặc riêng tư."
                }
                onChange={onChange}
            />
        );
    if (kind === "TEXT" && cell)
        return (
            <Textarea
                {...attributes}
                rows={1}
                className="field-sizing-content min-h-11 resize-none px-2 py-2.5"
                placeholder={placeholder}
                maxLength={200}
                onChange={(event) =>
                    onChange(event.target.value.replace(/\n/g, " "))
                }
            />
        );
    if (kind === "MONEY")
        return (
            <MoneyInput
                {...attributes}
                className={cell ? "px-2" : undefined}
                placeholder={placeholder}
                onChange={onChange}
            />
        );
    return (
        <>
            <Input
                {...attributes}
                className={cell ? "px-2" : undefined}
                list={suggest && list}
                placeholder={placeholder}
                maxLength={kind === "TEXT" ? 200 : 20}
                inputMode={kind === "NUMBER" ? "decimal" : undefined}
                onChange={typed}
            />
            {suggest && (
                <datalist id={list}>
                    {suggest.map((one) => (
                        <option key={one} value={one} />
                    ))}
                </datalist>
            )}
        </>
    );
}

const digitsIn = (text: string) => text.replace(/\D/g, "");
/** Ô số tiền: tự chấm hàng nghìn khi gõ, con trỏ giữ đúng chỗ đang sửa. */
function MoneyInput({
    value,
    onChange,
    ...props
}: Omit<ComponentProps<"input">, "value" | "onChange"> & {
    value: string;
    onChange: (value: string) => void;
}) {
    const box = useRef<HTMLInputElement>(null);
    /** Có mấy chữ số đứng trước con trỏ. */
    const before = useRef<number>(undefined);
    const [, redraw] = useState(0);
    useLayoutEffect(() => {
        if (before.current === undefined || !box.current) return;
        const text = box.current.value;
        let at = 0;
        for (let left = before.current; left && at < text.length; at++)
            if (/\d/.test(text[at]!)) left--;
        box.current.setSelectionRange(at, at);
        before.current = undefined;
    });
    return (
        <Input
            {...props}
            ref={box}
            inputMode="numeric"
            maxLength={20}
            value={value}
            onChange={({ target, nativeEvent }) => {
                let digits = digitsIn(target.value);
                let left = digitsIn(
                    target.value.slice(0, target.selectionStart ?? undefined),
                ).length;
                // Xóa trúng dấu chấm thì xóa luôn chữ số đứng trước nó.
                if (
                    digits === digitsIn(value) &&
                    (nativeEvent as InputEvent).inputType ===
                        "deleteContentBackward" &&
                    left
                ) {
                    digits = digits.slice(0, left - 1) + digits.slice(left);
                    left--;
                }
                before.current = left;
                redraw((last) => last + 1);
                onChange(dotted(digits));
            }}
        />
    );
}

/** Một dòng của bảng khi xem ở chỗ hẹp: tối đa ba dòng chữ, bấm thì hiện hết. */
function RowText({
    columns,
    row,
    cells,
}: {
    columns: SheetField[];
    row: Typed;
    cells: Typed;
}) {
    const [whole, setWhole] = useState(false);
    const [first, ...rest] = columns.map((column) => {
        const text = column.factors
            ? Number(cells[column.id] ?? 0).toLocaleString("vi-VN")
            : textOf(column, row);
        return text && isNumber(column) ? `${nameOf(column)}: ${text}` : text;
    });
    return (
        <li>
            <button
                type="button"
                aria-expanded={whole}
                onClick={() => setWhole(!whole)}
                className="block w-full px-3 py-2 text-start text-sm leading-5 break-words"
            >
                <span className={cn("font-semibold", whole ? "block" : "line-clamp-1")}>
                    {first || "Không điền"}
                </span>
                <span className={whole ? "block" : "line-clamp-2"}>
                    {rest.filter(Boolean).join(" · ")}
                </span>
            </button>
        </li>
    );
}

/** Chỗ hẹp thì mỗi dòng của bảng thành một khối. */
function SheetTable({
    field,
    typed,
    onType,
    editing,
    read,
    error,
    table,
}: {
    field: SheetField;
    typed: Typed;
    onType: (text: string) => void;
    editing: boolean;
    read?: boolean;
    error?: string;
    table?: TableEdit;
}) {
    const columns = field.columns ?? [];
    const known = rowsOf(typed[field.id]);
    const rows = known.length ? known : [{}];
    const cells = rows.map((row) => parseRow(field as FormField, row).cells);
    const weight = columns.reduce((sum, { size }) => sum + (size ?? 2), 0) || 1;
    const change = (next: Record<string, string>[]) =>
        onType(JSON.stringify(next));
    const isBlank = (row: Record<string, string>) =>
        !Object.values(row).some((one) => one.trim());
    const allBlank = rows.every(isBlank);
    return (
        <fieldset className="@container grid min-w-0 gap-2">
            <legend inert={editing} className="mb-1 text-sm font-semibold">
                {nameOf(field)} {!read && <Need required={field.required} />}
            </legend>
            {!read && <Hint text={field.hint} />}
            {read && known.length > 0 && (
                <ul className="divide-y divide-border rounded-control border border-control bg-surface-muted @lg:hidden">
                    {rows.map((row, index) => (
                        <RowText
                            key={index}
                            columns={columns}
                            row={row}
                            cells={cells[index] ?? {}}
                        />
                    ))}
                </ul>
            )}
            {read && !known.length ? (
                <Locked text="" />
            ) : (
            <div className={cn("min-w-0 @lg:overflow-x-auto @lg:rounded-panel @lg:border @lg:border-border", read && "hidden @lg:block")}>
                <table
                    className="block w-full border-collapse text-sm @lg:table @lg:min-w-(--least) @lg:table-fixed"
                    style={
                        {
                            "--least": `${weight * 3.25 + 2.25}rem`,
                        } as CSSProperties
                    }
                >
                    <thead className="hidden bg-surface-muted text-ink-secondary @lg:table-header-group">
                        <tr>
                            {columns.map((column) => (
                                <th
                                    key={column.id}
                                    scope="col"
                                    style={{
                                        width: `${((column.size ?? 2) / weight) * 100}%`,
                                    }}
                                    className={cn(
                                        "p-1 align-bottom",
                                        isNumber(column)
                                            ? "text-end"
                                            : "text-start",
                                    )}
                                >
                                    {table ? (
                                        <button
                                            type="button"
                                            title="Bấm để sửa cột này"
                                            aria-pressed={
                                                table.column === column.id
                                            }
                                            onClick={(event) => {
                                                event.stopPropagation();
                                                table.onColumn(column.id);
                                            }}
                                            className="w-full cursor-pointer rounded-control px-1.5 py-1 text-[inherit] font-semibold break-words [text-align:inherit] ring-1 ring-control hover:bg-surface aria-pressed:bg-surface aria-pressed:text-primary aria-pressed:ring-2 aria-pressed:ring-primary"
                                        >
                                            {labelOf(column)}
                                        </button>
                                    ) : (
                                        <span className="block px-1.5 py-1 break-words">
                                            {labelOf(column)}
                                        </span>
                                    )}
                                </th>
                            ))}
                            <th className="w-9" />
                        </tr>
                    </thead>
                    <tbody
                        inert={editing}
                        className="grid gap-4 @lg:table-row-group @lg:divide-y @lg:divide-border"
                    >
                        {rows.map((row, index) => (
                            <tr
                                key={index}
                                className="relative grid gap-3 rounded-panel border border-border p-3 @lg:table-row @lg:border-0"
                            >
                                {columns.map((column, at) => (
                                    <td
                                        key={column.id}
                                        className={cn(
                                            "grid gap-1 @lg:table-cell @lg:px-1 @lg:py-1 @lg:align-middle",
                                            isNumber(column) &&
                                                "@lg:[&_input]:text-end",
                                            !at && "pe-12 @lg:pe-1",
                                        )}
                                    >
                                        <span
                                            aria-hidden
                                            className="font-semibold @lg:hidden"
                                        >
                                            {labelOf(column)}
                                        </span>
                                        {column.factors ? (
                                            <output
                                                aria-label={`${nameOf(column)}, dòng ${index + 1}`}
                                                className="block py-1 whitespace-nowrap tabular-nums @lg:px-1 @lg:text-end"
                                            >
                                                {cells[index]?.[column.id]
                                                    ? Number(
                                                          cells[index][
                                                              column.id
                                                          ],
                                                      ).toLocaleString("vi-VN")
                                                    : "–"}
                                            </output>
                                        ) : read ? (
                                            <Locked
                                                cell
                                                text={textOf(column, row)}
                                                number={isNumber(column)}
                                            />
                                        ) : (
                                            <Control
                                                cell
                                                field={column}
                                                aria-label={`${nameOf(column)}, dòng ${index + 1}`}
                                                aria-invalid={
                                                    (error &&
                                                        lacks(column, row) &&
                                                        (allBlank ||
                                                            !isBlank(row))) ||
                                                    undefined
                                                }
                                                value={row[column.id] ?? ""}
                                                onChange={(value) =>
                                                    change(
                                                        replaceAt(rows, index, {
                                                            ...row,
                                                            [column.id]: value,
                                                        }),
                                                    )
                                                }
                                            />
                                        )}
                                    </td>
                                ))}
                                <td
                                    className="absolute inset-e-1 top-1 @lg:static @lg:align-middle"
                                >
                                    {!read && (
                                        <IconButton
                                            label={`Xóa dòng ${index + 1}`}
                                            className="disabled:bg-transparent @lg:w-9"
                                            disabled={rows.length < 2}
                                            onClick={() =>
                                                change(replaceAt(rows, index))
                                            }
                                        >
                                            <Trash2 aria-hidden />
                                        </IconButton>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            )}
            <div
                inert={editing}
                className="flex flex-wrap items-start justify-between gap-3"
            >
                {!read && (
                    <Button
                        variant="outline"
                        size="small"
                        onClick={() => change([...rows, {}])}
                    >
                        <Plus aria-hidden />
                        Thêm dòng
                    </Button>
                )}
                <Sums field={field} typed={typed} />
            </div>
            <Wrong text={error} />
        </fieldset>
    );
}
