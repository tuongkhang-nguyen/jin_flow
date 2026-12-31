import { useEffect, useId, useRef } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { Table } from "@/components/ui/display";
import { ui } from "@/i18n/ui";
import { replaceAt } from "@/lib/list";
import { cn } from "@/lib/utils";
import { FieldControl } from "./FieldControl";
import { formCopy as copy } from "./formCopy";
import {
    cellName,
    formatAnswer,
    parseRow,
    rowsOf,
    tableLimits,
    tableTotal,
    type Answers,
    type FormField,
} from "./forms";

const alignEnd = ({ kind }: FormField) => kind === "NUMBER" || kind === "MONEY";
const heading = ({ label, unit }: FormField) =>
    unit ? `${label} (${unit})` : label;

/** Nhập một bảng. Chỗ hẹp thì mỗi dòng thành một khối, chỗ rộng thì thành bảng. */
export function TableInput({
    table,
    text,
    errors,
    onChange,
}: {
    table: FormField;
    text?: string;
    errors: Record<string, string | undefined>;
    onChange: (text: string) => void;
}) {
    const id = useId();
    const body = useRef<HTMLTableSectionElement>(null);
    const add = useRef<HTMLDivElement>(null);
    const added = useRef(false);
    const columns = table.columns ?? [];
    const typed = rowsOf(text);
    const rows = typed.length ? typed : [{}];
    const parsed = rows.map((row) => parseRow(table, row).cells);
    const total = tableTotal(table, parsed);
    const error = errors[table.id];
    const change = (next: Record<string, string>[]) =>
        onChange(JSON.stringify(next));

    useEffect(() => {
        if (!added.current) return;
        added.current = false;
        body.current?.lastElementChild
            ?.querySelector<HTMLElement>("input:not([aria-hidden]), select")
            ?.focus();
    }, [rows.length]);

    return (
        <fieldset
            className="@container grid min-w-0 gap-3"
            aria-describedby={
                [table.hint && `${id}-hint`, error && `${id}-error`]
                    .filter(Boolean)
                    .join(" ") || undefined
            }
        >
            <legend className="mb-2 text-sm font-semibold">
                {table.label}{" "}
                <span className="font-normal text-ink-muted">
                    ({table.required ? ui.required : ui.optional})
                </span>
            </legend>
            {table.hint && (
                <p id={`${id}-hint`} className="text-sm text-ink-secondary">
                    {table.hint}
                </p>
            )}
            <div className="min-w-0 @lg:overflow-x-auto @lg:rounded-panel @lg:border @lg:border-border">
                <table className="block w-full border-collapse text-sm @lg:table">
                    <thead className="hidden bg-surface-muted text-ink-secondary @lg:table-header-group">
                        <tr>
                            {columns.map((column) => (
                                <th
                                    key={column.id}
                                    scope="col"
                                    className={cn(
                                        "min-w-28 px-2 py-2 align-bottom",
                                        alignEnd(column)
                                            ? "text-end"
                                            : "text-start",
                                    )}
                                >
                                    {heading(column)}
                                </th>
                            ))}
                            <th className="w-11" />
                        </tr>
                    </thead>
                    <tbody
                        ref={body}
                        className="grid gap-4 @lg:table-row-group @lg:divide-y @lg:divide-border"
                    >
                        {rows.map((row, index) => (
                            <tr
                                key={index}
                                className="relative grid gap-3 rounded-panel border border-border p-3 @lg:table-row @lg:border-0"
                            >
                                {columns.map((column, at) => {
                                    const name = cellName(
                                        table.id,
                                        index,
                                        column.id,
                                    );
                                    return (
                                        <td
                                            key={column.id}
                                            className={cn(
                                                "grid gap-1 @lg:table-cell @lg:px-1 @lg:py-2 @lg:align-middle",
                                                alignEnd(column) &&
                                                    "@lg:[&_input]:text-end",
                                                // Chừa chỗ cho nút xóa.
                                                !at && "pe-12 @lg:pe-1",
                                            )}
                                        >
                                            <span
                                                aria-hidden
                                                className="font-semibold @lg:hidden"
                                            >
                                                {heading(column)}
                                            </span>
                                            {column.factors ? (
                                                <output
                                                    aria-label={copy.cell(
                                                        column.label,
                                                        index + 1,
                                                    )}
                                                    aria-live="off"
                                                    className="block py-2 @lg:px-1 @lg:text-end @lg:whitespace-nowrap"
                                                >
                                                    {parsed[index]?.[column.id]
                                                        ? formatAnswer(
                                                              column,
                                                              parsed[index][
                                                                  column.id
                                                              ],
                                                          )
                                                        : "–"}
                                                </output>
                                            ) : (
                                                <FieldControl
                                                    field={column}
                                                    name={name}
                                                    label={copy.cell(
                                                        column.label,
                                                        index + 1,
                                                    )}
                                                    aria-label={copy.cell(
                                                        column.label,
                                                        index + 1,
                                                    )}
                                                    aria-invalid={
                                                        errors[name]
                                                            ? true
                                                            : undefined
                                                    }
                                                    aria-describedby={
                                                        errors[name] &&
                                                        `${id}-error`
                                                    }
                                                    value={row[column.id] ?? ""}
                                                    onChange={(value) =>
                                                        change(
                                                            replaceAt(
                                                                rows,
                                                                index,
                                                                {
                                                                    ...row,
                                                                    [column.id]:
                                                                        value,
                                                                },
                                                            ),
                                                        )
                                                    }
                                                />
                                            )}
                                        </td>
                                    );
                                })}
                                <td className="absolute inset-e-1 top-1 @lg:static @lg:align-middle">
                                    <IconButton
                                        label={copy.removeRow(index + 1)}
                                        disabled={!typed.length}
                                        onClick={() => {
                                            change(replaceAt(rows, index));
                                            add.current
                                                ?.querySelector("button")
                                                ?.focus();
                                        }}
                                    >
                                        <Trash2 aria-hidden />
                                    </IconButton>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {error && (
                <p
                    id={`${id}-error`}
                    role="alert"
                    className="text-sm text-error"
                >
                    {error}
                </p>
            )}
            <div
                ref={add}
                className="flex flex-wrap items-center justify-between gap-3"
            >
                <Button
                    variant="outline"
                    size="small"
                    disabled={rows.length >= tableLimits.rows}
                    onClick={() => {
                        added.current = true;
                        change([...rows, {}]);
                    }}
                >
                    <Plus aria-hidden />
                    {copy.addRow}
                </Button>
                {total && (
                    <p className="text-sm">
                        {copy.total(total.label)}: <strong>{total.text}</strong>
                    </p>
                )}
            </div>
        </fieldset>
    );
}

/** Một bảng đã gửi, chỉ đọc. */
export function AnswerTable({
    field,
    value,
}: {
    field: FormField;
    value?: string;
}) {
    const cells = rowsOf(value);
    const total = tableTotal(field, cells);
    return (
        <div className="grid min-w-0 gap-2 text-sm">
            <h3 className="text-ink-secondary">{field.label}</h3>
            <Table<{ key: number; cells: Answers }>
                caption={field.label}
                columns={(field.columns ?? []).map((column) => ({
                    id: column.id,
                    label: column.label,
                    align: alignEnd(column) ? "end" : undefined,
                    cell: (row) => formatAnswer(column, row.cells[column.id]),
                }))}
                rows={cells.map((row, index) => ({ key: index, cells: row }))}
                rowKey={({ key }) => String(key)}
                fallback={copy.empty}
            />
            {total && (
                <p className="text-end">
                    {copy.total(total.label)}: <strong>{total.text}</strong>
                </p>
            )}
        </div>
    );
}
