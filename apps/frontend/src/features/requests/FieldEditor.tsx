import { useRef, useState } from "react";
import {
    ArrowDown,
    ArrowUp,
    ChevronDown,
    Copy,
    Ellipsis,
    Trash2,
    TriangleAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { DropdownMenu } from "@/components/ui/overlay";
import { useNextFocus } from "@/lib/focus";
import { moveTo, replaceAt } from "@/lib/list";
import { cn } from "@/lib/utils";
import { builderCopy } from "./builderCopy";
import { columnKinds, kindLabels, typeCopy as copy } from "./formCopy";
import { tableLimits, type FieldKind, type FormField } from "./forms";
import { kindIcons } from "./kinds";
import {
    linesOf,
    matchLines,
    optionLimits,
    usedLines,
    type Line,
} from "./optionLines";
import {
    deciders,
    factorsOf,
    newField,
    showWhenText,
    withKind,
} from "./typeDraft";

type Change = (next: FormField, tag?: string) => void;
/** Giá trị của danh sách chọn kiểu cho một cột tự tính. */
const product = "PRODUCT";

/** Một ô trong danh sách: dòng gọn, và phần sửa ngay bên dưới khi đang chọn. */
export function FieldItem({
    field,
    fields,
    index,
    open,
    problems,
    onToggle,
    onChange,
    onMove,
    onCopy,
    onRemove,
}: {
    field: FormField;
    fields: FormField[];
    index: number;
    open: boolean;
    /** Chỉ có sau khi đã xem tab Kiểm tra và phát hành. */
    problems: string[];
    onToggle: () => void;
    onChange: Change;
    onMove: (to: number) => void;
    onCopy: () => void;
    onRemove: () => void;
}) {
    const Icon = kindIcons[field.kind];
    const title = copy.field(index + 1);
    const when = showWhenText(field, fields);
    const action = { size: "small", variant: "outline" } as const;
    return (
        <li
            data-field={field.id}
            className={cn("min-w-0", open && "bg-selected/40")}
        >
            <button
                type="button"
                data-row
                aria-expanded={open}
                className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-start text-sm -outline-offset-2 hover:bg-surface-muted"
                onClick={onToggle}
            >
                <Icon aria-hidden className="size-5 shrink-0 text-ink-muted" />
                <span className="min-w-0 flex-1">
                    <span className="block font-semibold break-words">
                        {field.label.trim() || builderCopy.unnamed}
                    </span>
                    <span className="block text-ink-secondary">
                        {[
                            kindLabels[field.kind],
                            field.required && builderCopy.required,
                        ]
                            .filter(Boolean)
                            .join(" · ")}
                    </span>
                    {when && (
                        <span className="block break-words text-ink-secondary">
                            {when}
                        </span>
                    )}
                </span>
                {problems.length > 0 && (
                    <TriangleAlert
                        role="img"
                        aria-label={copy.needsFix}
                        className="size-4 shrink-0 text-error"
                    />
                )}
                <ChevronDown
                    aria-hidden
                    className={cn(
                        "size-4 shrink-0 text-ink-muted transition-transform",
                        open && "rotate-180",
                    )}
                />
            </button>
            {open && (
                <fieldset className="grid min-w-0 gap-4 px-4 pt-2 pb-4">
                    <legend className="sr-only">{title}</legend>
                    {problems.length > 0 && (
                        <ul className="grid gap-1 text-sm text-error">
                            {problems.map((text) => (
                                <li key={text}>{text}</li>
                            ))}
                        </ul>
                    )}
                    <FieldBody
                        field={field}
                        fields={fields}
                        title={title}
                        onChange={onChange}
                    />
                    <div className="flex flex-wrap gap-2">
                        <Button
                            {...action}
                            data-act="up"
                            aria-label={`${builderCopy.up}: ${title}`}
                            disabled={index === 0}
                            onClick={() => onMove(index - 1)}
                        >
                            <ArrowUp aria-hidden />
                            {builderCopy.up}
                        </Button>
                        <Button
                            {...action}
                            data-act="down"
                            aria-label={`${builderCopy.down}: ${title}`}
                            disabled={index === fields.length - 1}
                            onClick={() => onMove(index + 1)}
                        >
                            <ArrowDown aria-hidden />
                            {builderCopy.down}
                        </Button>
                        <Button
                            {...action}
                            aria-label={`${builderCopy.duplicate}: ${title}`}
                            disabled={fields.length >= fieldLimit}
                            onClick={onCopy}
                        >
                            <Copy aria-hidden />
                            {builderCopy.duplicate}
                        </Button>
                        <Button
                            {...action}
                            className="ms-auto"
                            aria-label={`${copy.remove}: ${title}`}
                            onClick={onRemove}
                        >
                            <Trash2 aria-hidden />
                            {copy.remove}
                        </Button>
                    </div>
                </fieldset>
            )}
        </li>
    );
}

/** Khớp giới hạn ở máy chủ. */
export const fieldLimit = 30;

function FieldBody({
    field,
    fields,
    title,
    onChange,
}: {
    field: FormField;
    fields: FormField[];
    title: string;
    onChange: Change;
}) {
    return (
        <>
            <Field label={copy.fieldLabel} required>
                {(attributes) => (
                    <Input
                        {...attributes}
                        data-name
                        maxLength={100}
                        value={field.label}
                        onChange={(event) =>
                            onChange(
                                { ...field, label: event.target.value },
                                `${field.id}:label`,
                            )
                        }
                    />
                )}
            </Field>
            <Field label={copy.fieldKind}>
                {(attributes) => (
                    <Select
                        {...attributes}
                        value={field.kind}
                        onChange={(event) =>
                            onChange(
                                withKind(
                                    field,
                                    event.target.value as FieldKind,
                                ),
                            )
                        }
                    >
                        {Object.entries(kindLabels).map(([kind, label]) => (
                            <option key={kind} value={kind}>
                                {label}
                            </option>
                        ))}
                    </Select>
                )}
            </Field>
            {field.kind === "CHOICE" && (
                <OptionLines
                    label={copy.options}
                    field={field}
                    onChange={onChange}
                />
            )}
            {field.kind === "TABLE" && (
                <Columns table={field} name={title} onChange={onChange} />
            )}
            {field.kind === "NUMBER" && (
                <UnitField field={field} onChange={onChange} />
            )}
            <Field label={copy.hint} optional>
                {(attributes) => (
                    <Input
                        {...attributes}
                        maxLength={200}
                        value={field.hint ?? ""}
                        onChange={(event) =>
                            onChange(
                                { ...field, hint: event.target.value },
                                `${field.id}:hint`,
                            )
                        }
                    />
                )}
            </Field>
            <Checkbox
                label={copy.required}
                checked={field.required}
                onChange={(event) =>
                    onChange({ ...field, required: event.target.checked })
                }
            />
            <ShowWhen field={field} fields={fields} onChange={onChange} />
        </>
    );
}

function UnitField({
    field,
    onChange,
}: {
    field: FormField;
    onChange: Change;
}) {
    return (
        <Field label={copy.unit} optional>
            {(attributes) => (
                <Input
                    {...attributes}
                    maxLength={20}
                    value={field.unit ?? ""}
                    onChange={(event) =>
                        onChange(
                            { ...field, unit: event.target.value },
                            `${field.id}:unit`,
                        )
                    }
                />
            )}
        </Field>
    );
}

const sameLines = (a: Line[], b: Line[]) =>
    a.length === b.length &&
    a.every(({ id, label }, at) => id === b[at]?.id && label === b[at]?.label);

/** Các lựa chọn, mỗi dòng một lựa chọn. */
function OptionLines({
    label,
    field,
    onChange,
}: {
    label: string;
    field: FormField;
    onChange: Change;
}) {
    const options = field.options ?? [];
    const [known] = useState(options);
    const [typed, setTyped] = useState<Line[]>(options);
    // Hoàn tác đổi lựa chọn từ bên ngoài, khi đó bỏ các dòng đang gõ.
    const lines = sameLines(usedLines(typed), options) ? typed : options;
    const filled = lines.filter((line) => line.label.trim());
    const over = filled.length - optionLimits.count;
    const error =
        over > 0
            ? builderCopy.tooManyOptions(optionLimits.count, over)
            : filled.some((line) => line.label.length > optionLimits.length)
              ? builderCopy.longOption(optionLimits.length)
              : undefined;
    return (
        <Field label={label} hint={builderCopy.optionsHint} error={error}>
            {(attributes) => (
                <Textarea
                    {...attributes}
                    rows={Math.min(Math.max(lines.length + 1, 3), 10)}
                    value={lines.map((line) => line.label).join("\n")}
                    onChange={(event) => {
                        const next = matchLines(
                            lines,
                            linesOf(event.target.value),
                            known,
                        );
                        setTyped(next);
                        onChange(
                            { ...field, options: usedLines(next) },
                            `${field.id}:options`,
                        );
                    }}
                />
            )}
        </Field>
    );
}

/** Chỉ có mặt khi form có một danh sách chọn để dựa vào. */
function ShowWhen({
    field,
    fields,
    onChange,
}: {
    field: FormField;
    fields: FormField[];
    onChange: Change;
}) {
    const { showWhen } = field;
    const among = deciders(field, fields);
    if (!among.length && !showWhen) return null;
    const decider = among.find(({ id }) => id === showWhen?.fieldId);
    const nameOf = (item: FormField) =>
        item.label.trim() || copy.field(fields.indexOf(item) + 1);
    return (
        <div className="grid gap-3">
            <Field
                label={copy.showWhen}
                hint={showWhen ? copy.showWhenHint : undefined}
            >
                {(attributes) => (
                    <Select
                        {...attributes}
                        value={showWhen?.fieldId ?? ""}
                        onChange={(event) =>
                            onChange({
                                ...field,
                                showWhen: event.target.value
                                    ? {
                                          fieldId: event.target.value,
                                          optionIds: [],
                                      }
                                    : null,
                            })
                        }
                    >
                        <option value="">{copy.showAlways}</option>
                        {showWhen && !decider && (
                            <option value={showWhen.fieldId}>
                                {copy.deletedField}
                            </option>
                        )}
                        {among.map((item) => (
                            <option key={item.id} value={item.id}>
                                {copy.whenField(nameOf(item))}
                            </option>
                        ))}
                    </Select>
                )}
            </Field>
            {showWhen && decider && (
                <fieldset>
                    <legend className="text-sm font-semibold">
                        {copy.showOptions}
                    </legend>
                    {decider.options?.map(({ id, label }, at) => (
                        <Checkbox
                            key={id}
                            label={label.trim() || copy.option(at + 1)}
                            checked={showWhen.optionIds.includes(id)}
                            onChange={({ target }) =>
                                onChange({
                                    ...field,
                                    showWhen: {
                                        ...showWhen,
                                        optionIds: target.checked
                                            ? [...showWhen.optionIds, id]
                                            : showWhen.optionIds.filter(
                                                  (other) => other !== id,
                                              ),
                                    },
                                })
                            }
                        />
                    ))}
                </fieldset>
            )}
        </div>
    );
}

/** Bốn phần của một dòng cột: tên, kiểu, bắt buộc, thao tác. Chỗ hẹp thì tên nằm riêng một hàng. */
const columnGrid =
    "grid grid-cols-[minmax(0,1fr)_auto_2.75rem] items-center gap-2 @sm:grid-cols-[minmax(0,1fr)_8.75rem_3.75rem_2.75rem]";

function Columns({
    table,
    name,
    onChange,
}: {
    table: FormField;
    name: string;
    onChange: Change;
}) {
    const box = useRef<HTMLDivElement>(null);
    const focusNext = useNextFocus(box);
    const columns = table.columns ?? [];
    const change = (next: FormField[], tag?: string) =>
        onChange({ ...table, columns: next }, tag);
    const amounts = columns.filter(
        ({ kind }) => kind === "NUMBER" || kind === "MONEY",
    );
    return (
        <div ref={box} className="@container grid min-w-0 gap-3">
            <h3 className="text-sm font-semibold">{copy.columns}</h3>
            <div>
                <div
                    aria-hidden
                    className={cn(
                        columnGrid,
                        "hidden pb-1 text-xs font-semibold text-ink-secondary @sm:grid",
                    )}
                >
                    <span>{copy.columnLabel}</span>
                    <span>{copy.columnKind}</span>
                    <span>{builderCopy.columnRequired}</span>
                </div>
                <ol className="divide-y divide-border border-y border-border">
                    {columns.map((column, index) => (
                        <ColumnRow
                            key={column.id}
                            column={column}
                            columns={columns}
                            index={index}
                            tableName={name}
                            onChange={(next, tag) =>
                                change(replaceAt(columns, index, next), tag)
                            }
                            onMove={(to) => {
                                focusNext(
                                    `[data-column="${column.id}"] [popovertarget]`,
                                );
                                change(moveTo(columns, index, to));
                            }}
                            onRemove={() => {
                                focusNext("[data-add]");
                                change(replaceAt(columns, index));
                            }}
                        />
                    ))}
                </ol>
            </div>
            <Button
                data-add
                variant="outline"
                size="small"
                className="justify-self-start"
                disabled={columns.length >= tableLimits.columns}
                onClick={() => {
                    const added = newField();
                    focusNext(`[data-column="${added.id}"] input`);
                    change([...columns, added]);
                }}
            >
                {copy.addColumn}
            </Button>
            <Field label={copy.totalOf} hint={copy.totalOfHint}>
                {(attributes) => (
                    <Select
                        {...attributes}
                        value={
                            amounts.find(({ id }) => id === table.totalOf)
                                ?.id ?? ""
                        }
                        onChange={(event) =>
                            onChange({
                                ...table,
                                totalOf: event.target.value || null,
                            })
                        }
                    >
                        <option value="">{copy.noTotal}</option>
                        <ColumnOptions among={amounts} columns={columns} />
                    </Select>
                )}
            </Field>
        </div>
    );
}

function ColumnOptions({
    among,
    columns,
}: {
    among: FormField[];
    columns: FormField[];
}) {
    return among.map((column) => (
        <option key={column.id} value={column.id}>
            {column.label.trim() || copy.column(columns.indexOf(column) + 1)}
        </option>
    ));
}

function ColumnRow({
    column,
    columns,
    index,
    tableName,
    onChange,
    onMove,
    onRemove,
}: {
    column: FormField;
    columns: FormField[];
    index: number;
    tableName: string;
    onChange: Change;
    onMove: (to: number) => void;
    onRemove: () => void;
}) {
    const name = copy.columnOf(tableName, copy.column(index + 1));
    const chosen = factorsOf(column, columns);
    const factors = [
        { key: "quantity", kind: "NUMBER", label: copy.quantity },
        { key: "price", kind: "MONEY", label: copy.price },
    ] as const;

    function choose(kind: string) {
        if (kind !== product) {
            onChange({ ...withKind(column, kind as FieldKind), factors: null });
            return;
        }
        const first = (wanted: FieldKind) =>
            columns.find(
                (other) =>
                    other !== column && !other.factors && other.kind === wanted,
            )?.id ?? [];
        onChange({
            ...column,
            kind: "MONEY",
            factors: [first("NUMBER"), first("MONEY")].flat(),
        });
    }

    return (
        <li data-column={column.id} className="grid min-w-0 gap-3 py-2">
            <fieldset className="grid min-w-0 gap-3">
                <legend className="sr-only">{name}</legend>
                <div className={columnGrid}>
                    <Input
                        aria-label={copy.columnLabel}
                        className="col-span-full @sm:col-span-1"
                        maxLength={100}
                        required
                        value={column.label}
                        onChange={(event) =>
                            onChange(
                                { ...column, label: event.target.value },
                                `${column.id}:label`,
                            )
                        }
                    />
                    <Select
                        aria-label={copy.columnKind}
                        value={column.factors ? product : column.kind}
                        onChange={(event) => choose(event.target.value)}
                    >
                        {columnKinds.map((kind) => (
                            <option key={kind} value={kind}>
                                {kindLabels[kind]}
                            </option>
                        ))}
                        <option value={product}>{copy.product}</option>
                    </Select>
                    {column.factors ? (
                        <span />
                    ) : (
                        <label className="flex min-h-11 items-center gap-2 text-sm @sm:justify-center">
                            <input
                                type="checkbox"
                                aria-label={copy.required}
                                className="size-5 shrink-0 accent-primary"
                                checked={column.required}
                                onChange={(event) =>
                                    onChange({
                                        ...column,
                                        required: event.target.checked,
                                    })
                                }
                            />
                            <span aria-hidden className="@sm:hidden">
                                {builderCopy.columnRequired}
                            </span>
                        </label>
                    )}
                    <DropdownMenu
                        label={builderCopy.columnActions(name)}
                        icon={<Ellipsis aria-hidden />}
                        actions={[
                            ...(index
                                ? [
                                      {
                                          label: copy.up,
                                          run: () => onMove(index - 1),
                                      },
                                  ]
                                : []),
                            ...(index < columns.length - 1
                                ? [
                                      {
                                          label: copy.down,
                                          run: () => onMove(index + 1),
                                      },
                                  ]
                                : []),
                            { label: copy.remove, run: onRemove },
                        ]}
                    />
                </div>
                {column.factors && (
                    <div className="grid gap-3 ps-4 @sm:grid-cols-2">
                        {factors.map(({ key, kind, label }) => (
                            <Field key={key} label={label} required>
                                {(attributes) => (
                                    <Select
                                        {...attributes}
                                        value={chosen[key] ?? ""}
                                        onChange={(event) => {
                                            const next = {
                                                ...chosen,
                                                [key]: event.target.value,
                                            };
                                            onChange({
                                                ...column,
                                                factors: [
                                                    next.quantity ?? [],
                                                    next.price ?? [],
                                                ].flat(),
                                            });
                                        }}
                                    >
                                        <option value="" disabled>
                                            {copy.chooseColumn}
                                        </option>
                                        <ColumnOptions
                                            among={columns.filter(
                                                (other) =>
                                                    other.kind === kind &&
                                                    !other.factors,
                                            )}
                                            columns={columns}
                                        />
                                    </Select>
                                )}
                            </Field>
                        ))}
                    </div>
                )}
                {!column.factors && column.kind === "NUMBER" && (
                    <label className="flex items-center gap-3 ps-4 text-sm">
                        {copy.unit}
                        <Input
                            className="max-w-40"
                            maxLength={20}
                            value={column.unit ?? ""}
                            onChange={(event) =>
                                onChange(
                                    { ...column, unit: event.target.value },
                                    `${column.id}:unit`,
                                )
                            }
                        />
                    </label>
                )}
                {column.kind === "CHOICE" && (
                    <div className="ps-4">
                        <OptionLines
                            label={copy.options}
                            field={column}
                            onChange={onChange}
                        />
                    </div>
                )}
            </fieldset>
        </li>
    );
}
