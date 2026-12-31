import { useState, type HTMLAttributes, type ReactNode } from "react";
import {
    ArrowDown,
    ArrowLeft,
    ArrowRight,
    ArrowUp,
    ClipboardPaste,
    Copy,
    Plus,
    Trash2,
    Undo2,
    X,
} from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { Segments } from "@/components/ui/display";
import {
    Checkbox,
    Field,
    Input,
    Select,
    Switch,
    Textarea,
} from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { insertAt, moveTo, replaceAt } from "@/lib/list";
import { cn } from "@/lib/utils";
import { columnKinds } from "../requests/formCopy";
import type { FieldKind } from "../requests/forms";
import { newField, newOption } from "../requests/typeDraft";
import {
    colors,
    groupColor,
    groups,
    KindTile,
    paint,
    Tile,
    typeIcons,
    type Color,
} from "../sketch/palette";
import {
    isAsk,
    ofKind,
    type SheetField,
    type SheetKind,
} from "../sketch/sheet";
import { signings, type Signing } from "../sketch/signing";
import { Choice } from "./layout";
import { Limits } from "./Limits";
import { PastedPreview } from "./StartStep";
import {
    fieldFrom,
    guessKind,
    kindLabel,
    kinds,
    mainKinds,
    pastedLines,
    type Draft,
} from "./trial";
import type { Source } from "./useDrag";

const common = ["Lý do", "Ngày cần có", "Số tiền", "Mức độ gấp", "Ghi chú"];
const maxOptions = 20;
type Set = (change: Partial<SheetField>, tag?: string) => void;

export function AddTab({
    where,
    full,
    removed,
    onUndo,
    handle,
    wasDrag,
    onAdd,
}: {
    where: string;
    full: boolean;
    /** Tên ô vừa xóa. */
    removed?: string;
    onUndo: () => void;
    handle: (source: Source) => HTMLAttributes<HTMLElement>;
    wasDrag: () => boolean;
    onAdd: (fields: SheetField[]) => void;
}) {
    const list = (some: typeof kinds) => (
        <ul className="grid grid-cols-2 gap-2">
            {some.map(({ kind, label, example }) => (
                <li key={kind}>
                    <button
                        type="button"
                        disabled={full}
                        title={`${example}. Bấm để thêm, hoặc kéo sang tờ đơn.`}
                        {...handle({ kind, label })}
                        onClick={() => {
                            if (!wasDrag())
                                onAdd([ofKind(newField(), kind)]);
                        }}
                        className="flex min-h-11 w-full cursor-grab items-center gap-2 rounded-control border border-border p-1.5 text-start leading-tight font-semibold select-none hover:border-primary disabled:cursor-not-allowed disabled:text-disabled-ink"
                    >
                        <KindTile kind={kind} />
                        {label}
                    </button>
                </li>
            ))}
        </ul>
    );
    return (
        <div className="grid gap-3 p-3 text-sm">
            {removed !== undefined && (
                <p
                    role="status"
                    className="flex items-center justify-between gap-2 rounded-control bg-surface-muted px-3 py-1"
                >
                    <span className="min-w-0 break-words">
                        Đã xóa {removed ? `“${removed}”` : "một ô"}.
                    </span>
                    <Button variant="outline" size="small" onClick={onUndo}>
                        <Undo2 aria-hidden />
                        Lấy lại
                    </Button>
                </p>
            )}
            <p role="status" className="text-ink-secondary">
                {full ? "Đơn đã có tối đa 30 ô." : where}
            </p>
            {list(kinds.slice(0, mainKinds))}
            <div>
                <h3 className="mb-1.5 font-semibold">Ô hay dùng</h3>
                <div className="flex flex-wrap gap-1.5">
                    {common.map((label) => (
                        <Button
                            key={label}
                            variant="outline"
                            size="small"
                            className="px-2"
                            disabled={full}
                            onClick={() => onAdd([fieldFrom(label)])}
                        >
                            <KindTile kind={guessKind(label)} size="tiny" />
                            {label}
                        </Button>
                    ))}
                </div>
            </div>
            <PasteDialog disabled={full} onAdd={onAdd} />
            <div>
                <h3 className="mb-1.5 font-semibold">Kiểu khác</h3>
                {list(kinds.slice(mainKinds))}
            </div>
        </div>
    );
}

function PasteDialog({
    disabled,
    onAdd,
}: {
    disabled: boolean;
    onAdd: (fields: SheetField[]) => void;
}) {
    const [open, setOpen] = useState(false);
    const [text, setText] = useState("");
    const lines = pastedLines(text);
    return (
        <>
            <Button
                variant="outline"
                size="small"
                disabled={disabled}
                onClick={() => setOpen(true)}
            >
                <ClipboardPaste aria-hidden />
                Dán nhiều mục
            </Button>
            <Dialog
                shown={open}
                onDismiss={() => setOpen(false)}
                title="Dán nhiều mục"
                description="Gõ hoặc dán tên các mục, mỗi dòng một mục."
                actions={(close) => (
                    <>
                        <Button variant="outline" onClick={close}>
                            Hủy
                        </Button>
                        <Button
                            disabled={!lines.length}
                            onClick={() => {
                                setText("");
                                setOpen(false);
                                onAdd(lines.map(fieldFrom));
                            }}
                        >
                            {lines.length
                                ? `Thêm ${lines.length} ô`
                                : "Thêm vào đơn"}
                        </Button>
                    </>
                )}
            >
                <div className="grid gap-4">
                    <Field label="Các mục">
                        {(attributes) => (
                            <Textarea
                                {...attributes}
                                rows={6}
                                value={text}
                                onChange={(event) =>
                                    setText(event.target.value)
                                }
                            />
                        )}
                    </Field>
                    <PastedPreview lines={lines} />
                </div>
            </Dialog>
        </>
    );
}

/** Khung chung của thẻ Thông tin ô: phần giữa cuộn, hàng nút dưới đứng yên. */
function Info({
    children,
    actions,
}: {
    children: ReactNode;
    actions?: ReactNode;
}) {
    return (
        <>
            <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto p-3">
                {children}
            </div>
            {actions && (
                <div className="flex items-center border-t border-border p-1">
                    {actions}
                </div>
            )}
        </>
    );
}

export function FieldTab({
    field,
    fields,
    first,
    last,
    onChange,
    onSplit,
    onColumn,
    onMove,
    onCopy,
    onRemove,
    onFocusNext,
}: {
    field: SheetField;
    fields: SheetField[];
    first: boolean;
    last: boolean;
    onChange: (next: SheetField, tag?: string) => void;
    onSplit: (labels: string[]) => void;
    onColumn: (id: string) => void;
    onMove: (by: number) => void;
    onCopy: () => void;
    onRemove: () => void;
    onFocusNext: (selector: string) => void;
}) {
    const { id, kind, label, showWhen } = field;
    const set: Set = (change, tag) =>
        onChange({ ...field, ...change }, tag && `${id}:${tag}`);
    const deciders = fields.filter(
        (one) =>
            one.kind === "CHOICE" &&
            one.id !== id &&
            one.options?.some((option) => option.label.trim()),
    );
    const decider = deciders.find((one) => one.id === showWhen?.fieldId);
    const ask = isAsk(field);
    const sum = field.columns?.find((column) => column.id === field.totalOf);
    return (
        <Info
            actions={
                <>
                    <IconButton
                        label="Lên"
                        title="Chuyển lên"
                        size="small"
                        disabled={first}
                        onClick={() => onMove(-1)}
                    >
                        <ArrowUp aria-hidden />
                    </IconButton>
                    <IconButton
                        label="Xuống"
                        title="Chuyển xuống"
                        size="small"
                        disabled={last}
                        onClick={() => onMove(1)}
                    >
                        <ArrowDown aria-hidden />
                    </IconButton>
                    <Button
                        variant="ghost"
                        size="small"
                        className="ms-auto"
                        onClick={onCopy}
                    >
                        <Copy aria-hidden />
                        Nhân bản
                    </Button>
                    <Button variant="ghost" size="small" onClick={onRemove}>
                        <Trash2 aria-hidden />
                        Xóa
                    </Button>
                </>
            }
        >
            <Field
                label={
                    kind === "HEADING"
                        ? "Tiêu đề phần"
                        : kind === "NOTE"
                          ? "Đoạn chữ"
                          : "Tên ô"
                }
                hint={
                    kind === "WORDS"
                        ? "Tự viết tổng tiền của đơn bằng chữ."
                        : undefined
                }
            >
                {(attributes) => (
                    <Input
                        {...attributes}
                        data-name
                        maxLength={kind === "NOTE" ? 300 : 100}
                        placeholder={
                            kind === "HEADING"
                                ? "Ví dụ: Hóa đơn, chứng từ"
                                : kind === "NOTE"
                                  ? "Ví dụ: Gửi trước 3 ngày làm việc"
                                  : "Bạn muốn hỏi gì?"
                        }
                        value={label}
                        onChange={(event) =>
                            set({ label: event.target.value }, "label")
                        }
                        onKeyDown={(event) => {
                            // Enter đưa thẳng tới lựa chọn còn trống đầu tiên.
                            if (
                                event.key !== "Enter" ||
                                event.nativeEvent.isComposing
                            )
                                return;
                            const blank = field.options?.find(
                                (option) => !option.label.trim(),
                            );
                            if (kind === "CHOICE" && blank)
                                document
                                    .querySelector<HTMLElement>(
                                        `[data-option="${blank.id}"]`,
                                    )
                                    ?.focus();
                        }}
                        onPaste={(event) => {
                            const lines = pastedLines(
                                event.clipboardData.getData("text"),
                            );
                            if (lines.length < 2) return;
                            event.preventDefault();
                            onSplit(lines);
                        }}
                    />
                )}
            </Field>
            <Field label="Kiểu trả lời">
                {(attributes) => (
                    <Select
                        {...attributes}
                        value={kind}
                        onChange={(event) =>
                            onChange(
                                ofKind(field, event.target.value as SheetKind),
                            )
                        }
                    >
                        {kinds.map((item) => (
                            <option key={item.kind} value={item.kind}>
                                {item.label}
                            </option>
                        ))}
                    </Select>
                )}
            </Field>
            {(kind === "CHOICE" || kind === "MULTI") && (
                <Options field={field} set={set} onFocusNext={onFocusNext} />
            )}
            {kind === "TABLE" && (
                <Columns field={field} onChange={onChange} onColumn={onColumn} />
            )}
            {kind === "TABLE" && sum?.kind === "MONEY" && (
                <Field
                    label="Thuế GTGT"
                    hint="Thêm dòng Cộng tiền hàng, Thuế và Tổng cộng dưới bảng."
                >
                    {(attributes) => (
                        <Select
                            {...attributes}
                            value={field.tax ?? ""}
                            onChange={(event) =>
                                set({
                                    tax: Number(event.target.value) || undefined,
                                })
                            }
                        >
                            <option value="">Không tính thuế</option>
                            {[5, 8, 10].map((tax) => (
                                <option key={tax} value={tax}>
                                    {tax}%
                                </option>
                            ))}
                        </Select>
                    )}
                </Field>
            )}
            {kind === "HEADING" && (
                <Checkbox
                    label="Phần ít dùng, thu gọn khi điền"
                    checked={Boolean(field.folded)}
                    onChange={(event) => set({ folded: event.target.checked })}
                />
            )}
            {kind === "AUTO" && (
                <Field
                    label="Lấy số nào"
                    hint={
                        {
                            leave: "Tính theo ô Khoảng ngày của đơn và giờ làm việc của công ty.",
                            order: "Cần một ô Đơn liên quan và một ô có tổng tiền. Vượt thì JinFlow hỏi lý do.",
                            advance:
                                "Cần một ô Đơn liên quan chọn trong đơn tạm ứng, và một bảng có tổng tiền đã chi.",
                            budget: "Cần một ô Danh sách chọn tên là Ngân sách.",
                        }[field.source ?? "budget"]
                    }
                >
                    {(attributes) => (
                        <Select
                            {...attributes}
                            value={field.source}
                            onChange={(event) =>
                                set({
                                    source: event.target
                                        .value as SheetField["source"],
                                })
                            }
                        >
                            <option value="budget">Ngân sách còn lại</option>
                            <option value="leave">Số phép còn lại</option>
                            <option value="order">
                                Số còn lại của đơn mua
                            </option>
                            <option value="advance">
                                Chênh lệch với số đã tạm ứng
                            </option>
                        </Select>
                    )}
                </Field>
            )}
            {kind === "LINK" && (
                <Field label="Chọn trong những đơn nào">
                    {(attributes) => (
                        <Select
                            {...attributes}
                            value={field.link ?? ""}
                            onChange={(event) =>
                                set({
                                    link:
                                        event.target.value === "advance"
                                            ? "advance"
                                            : undefined,
                                })
                            }
                        >
                            <option value="">Đơn mua hàng đã duyệt</option>
                            <option value="advance">
                                Đơn tạm ứng chưa quyết toán của người gửi
                            </option>
                        </Select>
                    )}
                </Field>
            )}
            {field.source === "leave" && (
                <div className="grid gap-1 text-sm">
                    <Switch
                        label="Người duyệt thấy số phép còn lại"
                        checked={Boolean(field.shared)}
                        onChange={(event) =>
                            set({ shared: event.target.checked })
                        }
                    />
                    <span className="text-ink-secondary">
                        Tắt thì người duyệt chỉ thấy thời gian nghỉ.
                    </span>
                </div>
            )}
            {kind === "PERIOD" && (
                <Field
                    label="Đơn vị"
                    hint={
                        field.measure === "hour"
                            ? "Người gửi chọn ngày và giờ bắt đầu, kết thúc."
                            : undefined
                    }
                >
                    {(attributes) => (
                        <Select
                            {...attributes}
                            value={field.measure ?? "day"}
                            onChange={(event) =>
                                set({
                                    measure: event.target
                                        .value as SheetField["measure"],
                                })
                            }
                        >
                            <option value="day">Theo ngày</option>
                            <option value="hour">Theo giờ làm việc</option>
                            <option value="slot">Đặt chỗ theo giờ</option>
                        </Select>
                    )}
                </Field>
            )}
            {field.measure !== "hour" && (
                <Limits field={field} fields={fields} set={set} />
            )}
            {ask && (
                <Field
                    label="Ai xem được ô này"
                    hint={
                        !field.only
                            ? undefined
                            : kind === "FILES"
                              ? "Người khác chỉ biết ô đã điền hay chưa. Không in ra giấy. Người gửi gắn thêm được tệp sau khi gửi."
                              : "Người khác chỉ biết ô đã điền hay chưa. Không in ra giấy."
                    }
                >
                    {(attributes) => (
                        <Select
                            {...attributes}
                            value={field.only ? "only" : "all"}
                            onChange={(event) =>
                                set({ only: event.target.value === "only" })
                            }
                        >
                            <option value="all">Mọi người xem được đơn</option>
                            <option value="only">
                                Chỉ người gửi và người xử lý
                            </option>
                        </Select>
                    )}
                </Field>
            )}
            {ask && (
                <Checkbox
                    label="Bắt buộc điền"
                    checked={field.required}
                    onChange={(event) =>
                        set({ required: event.target.checked })
                    }
                />
            )}
            {!["TABLE", "HEADING", "NOTE", "AUTO"].includes(kind) && (
                <div className="grid justify-items-start gap-2 text-sm">
                    <span className="font-semibold">Độ rộng</span>
                    <Segments
                        label="Độ rộng"
                        value={field.half ? "half" : "full"}
                        options={[
                            { value: "full", label: "Cả dòng" },
                            { value: "half", label: "Nửa dòng" },
                        ]}
                        onChange={(value) => set({ half: value === "half" })}
                    />
                </div>
            )}
            {ask && (
                <Field label="Câu hướng dẫn" hint="Hiện dưới ô.">
                    {(attributes) => (
                        <Input
                            {...attributes}
                            maxLength={200}
                            value={field.hint ?? ""}
                            onChange={(event) =>
                                set({ hint: event.target.value }, "hint")
                            }
                        />
                    )}
                </Field>
            )}
            {["TEXT", "LONG_TEXT", "NUMBER", "MONEY", "CHOICE"].includes(
                kind,
            ) && (
                <Field
                    label="Chữ gợi ý trong ô"
                    hint="Chữ mờ, mất đi khi người gửi bắt đầu điền."
                >
                    {(attributes) => (
                        <Input
                            {...attributes}
                            maxLength={100}
                            value={field.placeholder ?? ""}
                            onChange={(event) =>
                                set(
                                    { placeholder: event.target.value },
                                    "placeholder",
                                )
                            }
                        />
                    )}
                </Field>
            )}
            <div className="grid gap-1">
                <Field
                    label="Khi nào hỏi ô này"
                    hint={
                        deciders.length
                            ? undefined
                            : "Muốn hỏi theo điều kiện, đơn cần thêm một ô Danh sách chọn."
                    }
                >
                    {(attributes) => (
                        <Select
                            {...attributes}
                            disabled={!deciders.length}
                            value={decider?.id ?? ""}
                            onChange={(event) => {
                                const next = deciders.find(
                                    (one) => one.id === event.target.value,
                                );
                                const option = next?.options?.find((one) =>
                                    one.label.trim(),
                                );
                                set({
                                    showWhen:
                                        next && option
                                            ? {
                                                  fieldId: next.id,
                                                  optionIds: [option.id],
                                              }
                                            : null,
                                });
                            }}
                        >
                            <option value="">Luôn hỏi</option>
                            {deciders.map((one) => (
                                <option key={one.id} value={one.id}>
                                    Tùy câu trả lời ở {one.label || "ô khác"}
                                </option>
                            ))}
                        </Select>
                    )}
                </Field>
                {decider?.options
                    ?.filter((option) => option.label.trim())
                    .map((option) => {
                        const chosen = showWhen?.optionIds ?? [];
                        const on = chosen.includes(option.id);
                        return (
                            <Checkbox
                                key={option.id}
                                label={`Hỏi khi chọn ${option.label}`}
                                checked={on}
                                // Bỏ hết thì ô thành luôn hỏi, nên giữ lại ít nhất một.
                                disabled={on && chosen.length === 1}
                                onChange={() =>
                                    set({
                                        showWhen: {
                                            fieldId: decider.id,
                                            optionIds: on
                                                ? chosen.filter(
                                                      (one) =>
                                                          one !== option.id,
                                                  )
                                                : [...chosen, option.id],
                                        },
                                    })
                                }
                            />
                        );
                    })}
            </div>
        </Info>
    );
}

/** Bỏ phép tính và cột tổng khi cột mà nó dựa vào không còn hoặc đã đổi kiểu. */
function tidyTable(table: SheetField): SheetField {
    const columns = table.columns ?? [];
    const has = (id: string | undefined, kind: SheetKind) =>
        columns.some((column) => column.id === id && column.kind === kind);
    return {
        ...table,
        columns: columns.map((column) =>
            column.factors &&
            !(
                column.kind === "MONEY" &&
                has(column.factors[0], "NUMBER") &&
                has(column.factors[1], "MONEY")
            )
                ? { ...column, factors: null }
                : column,
        ),
        totalOf: columns.some(
            ({ id, kind }) =>
                id === table.totalOf && (kind === "NUMBER" || kind === "MONEY"),
        )
            ? table.totalOf
            : null,
    };
}

function Columns({
    field,
    onChange,
    onColumn,
}: {
    field: SheetField;
    onChange: (next: SheetField) => void;
    onColumn: (id: string) => void;
}) {
    const columns = field.columns ?? [];
    return (
        <div className="grid gap-1.5 text-sm">
            <span className="font-semibold">Các cột</span>
            <span className="text-ink-secondary">
                Bấm một cột ở đây, hoặc bấm tiêu đề cột trên đơn.
            </span>
            {columns.map((column) => (
                <button
                    key={column.id}
                    type="button"
                    onClick={() => onColumn(column.id)}
                    className="flex min-h-10 items-center gap-2 rounded-control border border-border px-2 text-start hover:border-primary"
                >
                    <KindTile kind={column.kind} size="tiny" />
                    <span className="min-w-0 flex-1 truncate font-semibold">
                        {column.label.trim() || "Chưa đặt tên"}
                    </span>
                    {column.factors && (
                        <span className="text-xs text-ink-secondary">
                            Tự tính
                        </span>
                    )}
                    {field.totalOf === column.id && (
                        <span className="text-xs text-ink-secondary">
                            Cộng tổng
                        </span>
                    )}
                    <ArrowRight aria-hidden className="size-4 text-ink-muted" />
                </button>
            ))}
            <AddColumn field={field} onChange={onChange} onColumn={onColumn} />
        </div>
    );
}

function AddColumn({
    field,
    after,
    onChange,
    onColumn,
}: {
    field: SheetField;
    /** Cột đang sửa, cột mới đứng ngay sau. */
    after?: number;
    onChange: (next: SheetField) => void;
    onColumn: (id: string) => void;
}) {
    const columns = field.columns ?? [];
    return (
        <Button
            variant="outline"
            size="small"
            className="justify-self-start"
            disabled={columns.length >= 8}
            onClick={() => {
                const column = newField();
                onChange({
                    ...field,
                    columns: insertAt(
                        columns,
                        after === undefined ? columns.length : after + 1,
                        column,
                    ),
                });
                onColumn(column.id);
            }}
        >
            <Plus aria-hidden />
            Thêm cột
        </Button>
    );
}

export function ColumnTab({
    table,
    index,
    onChange,
    onColumn,
    onFocusNext,
}: {
    table: SheetField;
    index: number;
    onChange: (next: SheetField, tag?: string) => void;
    /** Trống thì về lại bảng. */
    onColumn: (id?: string) => void;
    onFocusNext: (selector: string) => void;
}) {
    const columns = table.columns ?? [];
    const column = columns[index];
    if (!column) return null;
    const put = (next: SheetField, tag?: string) =>
        onChange(
            tidyTable({ ...table, columns: replaceAt(columns, index, next) }),
            tag,
        );
    const set: Set = (change, tag) =>
        put({ ...column, ...change }, tag && `${column.id}:${tag}`);
    const move = (by: number) =>
        onChange({ ...table, columns: moveTo(columns, index, index + by) });
    const count = columns.find(({ kind }) => kind === "NUMBER");
    const cost = columns.find(
        ({ id, kind, factors }) =>
            kind === "MONEY" && !factors && id !== column.id,
    );
    const counted = column.kind === "NUMBER" || column.kind === "MONEY";
    return (
        <Info
            actions={
                <>
                    <IconButton
                        label="Sang trái"
                        title="Chuyển sang trái"
                        size="small"
                        disabled={!index}
                        onClick={() => move(-1)}
                    >
                        <ArrowLeft aria-hidden />
                    </IconButton>
                    <IconButton
                        label="Sang phải"
                        title="Chuyển sang phải"
                        size="small"
                        disabled={index === columns.length - 1}
                        onClick={() => move(1)}
                    >
                        <ArrowRight aria-hidden />
                    </IconButton>
                    <Button
                        variant="ghost"
                        size="small"
                        className="ms-auto"
                        disabled={columns.length < 2}
                        onClick={() => {
                            onChange(
                                tidyTable({
                                    ...table,
                                    columns: replaceAt(columns, index),
                                }),
                            );
                            onColumn(undefined);
                        }}
                    >
                        <Trash2 aria-hidden />
                        Xóa cột
                    </Button>
                </>
            }
        >
            <Button
                variant="ghost"
                size="small"
                className="-ms-1 max-w-full justify-self-start"
                onClick={() => onColumn(undefined)}
            >
                <ArrowLeft aria-hidden />
                <span className="truncate">
                    Về bảng {table.label.trim() || "chưa đặt tên"}
                </span>
            </Button>
            <Field label="Tên cột">
                {(attributes) => (
                    <Input
                        {...attributes}
                        data-name
                        maxLength={100}
                        value={column.label}
                        onChange={(event) =>
                            set({ label: event.target.value }, "label")
                        }
                    />
                )}
            </Field>
            <Field label="Kiểu trả lời">
                {(attributes) => (
                    <Select
                        {...attributes}
                        value={column.kind}
                        onChange={(event) =>
                            put(ofKind(column, event.target.value as FieldKind))
                        }
                    >
                        {columnKinds.map((kind) => (
                            <option key={kind} value={kind}>
                                {kindLabel(kind)}
                            </option>
                        ))}
                    </Select>
                )}
            </Field>
            {column.kind === "CHOICE" && (
                <Options field={column} set={set} onFocusNext={onFocusNext} />
            )}
            {!column.factors && (
                <Limits field={column} fields={columns} set={set} />
            )}
            <div>
                {!column.factors && (
                    <Checkbox
                        label="Bắt buộc điền"
                        checked={column.required}
                        onChange={(event) =>
                            set({ required: event.target.checked })
                        }
                    />
                )}
                {column.kind === "MONEY" && (
                    <Checkbox
                        label={
                            count && cost
                                ? `Tự tính: ${count.label || "Số"} × ${cost.label || "Số tiền"}`
                                : "Tự tính (cần một cột Số và một cột Số tiền khác)"
                        }
                        checked={Boolean(column.factors)}
                        disabled={!column.factors && !(count && cost)}
                        onChange={(event) =>
                            set(
                                event.target.checked && count && cost
                                    ? {
                                          factors: [count.id, cost.id],
                                          required: false,
                                      }
                                    : { factors: null, required: true },
                            )
                        }
                    />
                )}
                {counted && (
                    <Checkbox
                        label="Cộng tổng cột này dưới bảng"
                        checked={table.totalOf === column.id}
                        onChange={(event) =>
                            onChange({
                                ...table,
                                totalOf: event.target.checked
                                    ? column.id
                                    : null,
                            })
                        }
                    />
                )}
            </div>
            <div className="grid justify-items-start gap-2 text-sm">
                <span className="font-semibold">Độ rộng</span>
                <Segments
                    label="Độ rộng"
                    value={String(column.size ?? 2)}
                    options={[
                        { value: "1", label: "Hẹp" },
                        { value: "2", label: "Vừa" },
                        { value: "3", label: "Rộng" },
                    ]}
                    onChange={(value) =>
                        set({ size: Number(value) as SheetField["size"] })
                    }
                />
            </div>
            <AddColumn
                field={table}
                after={index}
                onChange={onChange}
                onColumn={onColumn}
            />
        </Info>
    );
}

type HeadProps = {
    draft: Draft;
    onChange: (change: Partial<Draft>, tag?: string) => void;
};

function Pledge({ draft: { formal }, onChange }: HeadProps) {
    return (
        <div className="grid gap-1">
            <Switch
                label="Câu cam kết"
                checked={formal.pledge}
                onChange={(event) =>
                    onChange({
                        formal: { ...formal, pledge: event.target.checked },
                    })
                }
            />
            {formal.pledge && (
                <Textarea
                    aria-label="Nội dung câu cam kết"
                    maxLength={200}
                    value={formal.pledgeText}
                    onChange={(event) =>
                        onChange(
                            {
                                formal: {
                                    ...formal,
                                    pledgeText: event.target.value,
                                },
                            },
                            "pledge",
                        )
                    }
                />
            )}
        </div>
    );
}

export function SignTab({ draft, onChange }: HeadProps) {
    const { formal } = draft;
    return (
        <Info>
            <h3 className="text-sm font-semibold">Cách ký</h3>
            <div className="-mt-2 grid gap-2">
                {(Object.keys(signings) as Signing[]).map((key) => {
                    const { icon, color, label, about } = signings[key];
                    return (
                        <Choice
                            key={key}
                            icon={<Tile icon={icon} color={color} size="small" />}
                            title={label}
                            about={about}
                            chosen={formal.signing === key}
                            onChoose={() =>
                                onChange({ formal: { ...formal, signing: key } })
                            }
                        />
                    );
                })}
            </div>
            <p role="status" className="text-sm text-ink-secondary">
                Nút của người duyệt sẽ ghi “{signings[formal.signing].verb}”.
                {formal.signing === "image" &&
                    " Ai chưa có chữ ký thì ô ký hiện dấu “Đã duyệt”."}
            </p>
            {formal.signing === "paper" && (
                <div className="grid gap-1.5 text-sm">
                    <span className="font-semibold">Bản đã ký cần có</span>
                    <Segments
                        label="Bản đã ký cần có"
                        value={formal.signed}
                        options={[
                            { value: "before", label: "Trước khi xử lý" },
                            { value: "after", label: "Sau khi xử lý, có nhắc" },
                        ]}
                        className="w-full [&_button]:flex-1 [&_button]:px-1 [&_button]:text-xs"
                        onChange={(signed) =>
                            onChange({ formal: { ...formal, signed } })
                        }
                    />
                    <p className="text-ink-secondary">
                        {formal.signed === "before"
                            ? "Duyệt xong, người gửi in ra ký rồi gắn vào đơn. Có bản đã ký thì người xử lý mới làm được."
                            : "Người xử lý làm ngay. Đơn chỉ xong khi người gửi đã gắn bản đã ký."}
                    </p>
                </div>
            )}
            <Pledge draft={draft} onChange={onChange} />
        </Info>
    );
}

export function HeadTab({
    draft,
    onChange,
    preview,
}: {
    draft: Draft;
    onChange: (change: Partial<Draft>, tag?: string) => void;
    /** Đầu giấy của bản in, thu nhỏ. */
    preview: ReactNode;
}) {
    const color = draft.color ?? groupColor(draft.category);
    return (
        <Info>
            <div className="grid gap-1.5 text-sm">
                <span className="font-semibold">Đầu giấy khi in</span>
                {preview}
            </div>
            <Field label="Tên loại đơn">
                {(attributes) => (
                    <Input
                        {...attributes}
                        data-name
                        maxLength={100}
                        placeholder="Ví dụ: Đăng ký gửi xe"
                        value={draft.name}
                        onChange={(event) =>
                            onChange({ name: event.target.value }, "name")
                        }
                    />
                )}
            </Field>
            <Field label="Mô tả" hint="Một câu để người gửi biết dùng khi nào.">
                {(attributes) => (
                    <Textarea
                        {...attributes}
                        maxLength={200}
                        value={draft.description}
                        onChange={(event) =>
                            onChange(
                                { description: event.target.value },
                                "description",
                            )
                        }
                    />
                )}
            </Field>
            <div className="grid gap-1">
                <Switch
                    label="Quốc hiệu, tiêu ngữ"
                    checked={draft.formal.motto}
                    onChange={(event) =>
                        onChange({
                            formal: {
                                ...draft.formal,
                                motto: event.target.checked,
                            },
                        })
                    }
                />
                <Switch
                    label="Kính gửi"
                    checked={draft.formal.greet}
                    onChange={(event) =>
                        onChange({
                            formal: {
                                ...draft.formal,
                                greet: event.target.checked,
                            },
                        })
                    }
                />
                {draft.formal.greet && (
                    <Input
                        aria-label="Kính gửi ai"
                        maxLength={150}
                        placeholder="Tự lấy chức danh người duyệt"
                        value={draft.formal.to}
                        onChange={(event) =>
                            onChange(
                                {
                                    formal: {
                                        ...draft.formal,
                                        to: event.target.value,
                                    },
                                },
                                "to",
                            )
                        }
                    />
                )}
                <Pledge draft={draft} onChange={onChange} />
            </div>
            <Field label="Nhóm nghiệp vụ">
                {(attributes) => (
                    <Select
                        {...attributes}
                        value={draft.category || "Khác"}
                        onChange={(event) =>
                            onChange({
                                category: event.target.value,
                                color: undefined,
                            })
                        }
                    >
                        {Object.keys(groups).map((group) => (
                            <option key={group}>{group}</option>
                        ))}
                    </Select>
                )}
            </Field>
            <div className="grid gap-2 text-sm">
                <span className="font-semibold">Biểu tượng</span>
                <div className="grid grid-cols-6 gap-1.5">
                    {Object.entries(typeIcons).map(([key, Icon], index) => (
                        <button
                            key={key}
                            type="button"
                            aria-label={`Biểu tượng ${index + 1}`}
                            aria-pressed={draft.icon === key}
                            onClick={() => onChange({ icon: key })}
                            style={
                                draft.icon === key ? paint(color) : undefined
                            }
                            className="grid h-10 place-items-center rounded-control border border-border text-ink-secondary hover:border-control aria-pressed:border-current"
                        >
                            <Icon aria-hidden className="size-5" />
                        </button>
                    ))}
                </div>
            </div>
            <div className="grid gap-2 text-sm">
                <span className="font-semibold">
                    Màu{" "}
                    <span className="font-normal text-ink-secondary">
                        {colors[color].name}
                        {!draft.color && ", theo nhóm nghiệp vụ"}
                    </span>
                </span>
                <div className="flex flex-wrap gap-2">
                    {(Object.keys(colors) as Color[]).map((key) => (
                        <button
                            key={key}
                            type="button"
                            aria-label={colors[key].name}
                            title={colors[key].name}
                            aria-pressed={color === key}
                            onClick={() => onChange({ color: key })}
                            style={{ backgroundColor: colors[key].strong }}
                            className="size-8 rounded-full border-2 border-surface aria-pressed:ring-2 aria-pressed:ring-primary"
                        />
                    ))}
                </div>
            </div>
        </Info>
    );
}

function Options({
    field: { id, options },
    set,
    onFocusNext,
}: {
    field: SheetField;
    set: Set;
    onFocusNext: (selector: string) => void;
}) {
    const list = options ?? [];
    const full = list.length >= maxOptions;
    function add(at: number) {
        if (full) return;
        const option = newOption();
        set({ options: insertAt(list, at, option) });
        onFocusNext(`[data-option="${option.id}"]`);
    }
    return (
        <fieldset className="grid gap-1.5">
            <legend className="mb-1.5 text-sm font-semibold">
                Các lựa chọn{" "}
                <span className="font-normal text-ink-secondary">
                    Bấm Enter để sang mục tiếp theo.
                </span>
            </legend>
            {list.map((option, index) => (
                <div key={option.id} className="flex items-center gap-1.5">
                    <Input
                        data-option={option.id}
                        aria-label={`Lựa chọn ${index + 1}`}
                        placeholder={`Lựa chọn ${index + 1}`}
                        maxLength={100}
                        className={cn("shell:min-h-9 shell:py-1")}
                        value={option.label}
                        onChange={(event) =>
                            set(
                                {
                                    options: replaceAt(list, index, {
                                        ...option,
                                        label: event.target.value,
                                    }),
                                },
                                option.id,
                            )
                        }
                        onKeyDown={(event) => {
                            // Enter khi đang chọn dấu tiếng Việt thuộc về bộ gõ.
                            if (
                                event.key !== "Enter" ||
                                event.nativeEvent.isComposing
                            )
                                return;
                            event.preventDefault();
                            const following = list[index + 1];
                            if (following && !following.label)
                                document
                                    .querySelector<HTMLElement>(
                                        `[data-option="${following.id}"]`,
                                    )
                                    ?.focus();
                            else if (option.label.trim()) add(index + 1);
                        }}
                        onPaste={(event) => {
                            const lines = pastedLines(
                                event.clipboardData.getData("text"),
                            );
                            if (lines.length < 2) return;
                            event.preventDefault();
                            const [head = "", ...rest] = lines;
                            // Các mục trống ngay sau chỗ dán được thay luôn.
                            const after = list
                                .slice(index + 1)
                                .filter(({ label }) => label.trim());
                            set({
                                options: [
                                    ...list.slice(0, index),
                                    { ...option, label: head },
                                    ...rest.map((label) => ({
                                        ...newOption(),
                                        label,
                                    })),
                                    ...after,
                                ].slice(0, maxOptions),
                            });
                        }}
                    />
                    <IconButton
                        label={`Xóa lựa chọn ${index + 1}`}
                        size="small"
                        className="w-8"
                        disabled={list.length <= 1}
                        onClick={() => {
                            const near = list[index + 1] ?? list[index - 1];
                            set({ options: replaceAt(list, index) });
                            if (near)
                                onFocusNext(`[data-option="${near.id}"]`);
                        }}
                    >
                        <X aria-hidden />
                    </IconButton>
                </div>
            ))}
            <Button
                variant="ghost"
                size="small"
                className="justify-self-start"
                data-add-option={id}
                disabled={full}
                onClick={() => add(list.length)}
            >
                <Plus aria-hidden />
                Thêm lựa chọn
            </Button>
        </fieldset>
    );
}
