import { useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { ui } from "@/i18n/ui";

export type Tone = "neutral" | "info" | "warning" | "success" | "error";
export const toneStyles = {
    neutral: "bg-surface-muted text-ink-secondary",
    info: "bg-info-soft text-info",
    warning: "bg-warning-soft text-warning",
    success: "bg-success-soft text-success",
    error: "bg-error-soft text-error",
} satisfies Record<Tone, string>;

export function Badge({ children }: { children: ReactNode }) {
    return (
        <span className="inline-flex rounded-control bg-surface-muted px-2 py-1 text-xs font-semibold text-ink-secondary">
            {children}
        </span>
    );
}

export function StatusBadge({
    children,
    tone,
}: {
    children: ReactNode;
    tone: Tone;
}) {
    return (
        <span
            className={cn(
                "inline-flex items-center gap-2 rounded-control px-2 py-1 text-xs font-semibold",
                toneStyles[tone],
            )}
        >
            <span
                aria-hidden
                className="size-1.5 shrink-0 rounded-full bg-current"
            />
            {children}
        </span>
    );
}

export function Card({
    children,
    className,
}: {
    children: ReactNode;
    className?: string;
}) {
    return (
        <div
            className={cn(
                "min-w-0 rounded-panel border border-border bg-surface",
                className,
            )}
        >
            {children}
        </div>
    );
}

export function DetailList({
    items,
}: {
    items: readonly { label: string; value: ReactNode }[];
}) {
    return (
        <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
            {items.map((item) => (
                <div key={item.label} className="min-w-0">
                    <dt className="text-ink-secondary">{item.label}</dt>
                    <dd className="mt-0.5 font-semibold break-words">
                        {item.value}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

export function Separator() {
    return <hr className="border-border" />;
}

export function Tabs({
    label,
    items,
}: {
    label: string;
    items: readonly { id: string; label: string; content: ReactNode }[];
}) {
    const id = useId();
    const [selected, setSelected] = useState(items[0]?.id);
    return (
        <>
            <div
                role="tablist"
                aria-label={label}
                className="flex flex-wrap gap-x-4 border-b border-border"
            >
                {items.map((item, index) => (
                    <button
                        key={item.id}
                        type="button"
                        id={`${id}-tab-${item.id}`}
                        role="tab"
                        aria-controls={`${id}-panel-${item.id}`}
                        aria-selected={selected === item.id}
                        tabIndex={selected === item.id ? 0 : -1}
                        className="min-h-11 border-b-2 border-transparent px-2 text-sm font-semibold text-ink-secondary aria-selected:border-primary aria-selected:text-primary"
                        onClick={() => setSelected(item.id)}
                        onKeyDown={(event) => {
                            const next =
                                event.key === "ArrowRight"
                                    ? (index + 1) % items.length
                                    : event.key === "ArrowLeft"
                                      ? (index + items.length - 1) %
                                        items.length
                                      : event.key === "Home"
                                        ? 0
                                        : event.key === "End"
                                          ? items.length - 1
                                          : undefined;
                            const destination =
                                next === undefined ? undefined : items[next];
                            if (!destination) return;
                            event.preventDefault();
                            setSelected(destination.id);
                            document
                                .getElementById(`${id}-tab-${destination.id}`)
                                ?.focus();
                        }}
                    >
                        {item.label}
                    </button>
                ))}
            </div>
            {items.map((item) => (
                <div
                    key={item.id}
                    id={`${id}-panel-${item.id}`}
                    role="tabpanel"
                    aria-labelledby={`${id}-tab-${item.id}`}
                    hidden={selected !== item.id}
                    tabIndex={0}
                    className="pt-5"
                >
                    {selected === item.id && item.content}
                </div>
            ))}
        </>
    );
}

/** Chọn một trong vài cách xem của cùng một nội dung. */
export function Segments<Value extends string>({
    label,
    value,
    options,
    onChange,
    className,
}: {
    label: string;
    value: Value;
    options: readonly { value: Value; label: string }[];
    onChange: (value: Value) => void;
    className?: string;
}) {
    return (
        <div
            role="group"
            aria-label={label}
            className={cn(
                "inline-flex max-w-full rounded-control border border-control bg-surface p-0.5",
                className,
            )}
        >
            {options.map((option) => (
                <button
                    key={option.value}
                    type="button"
                    aria-pressed={option.value === value}
                    className="min-h-10 flex-auto rounded-[4px] px-3 text-sm font-semibold whitespace-nowrap text-ink-secondary hover:bg-surface-muted aria-pressed:bg-selected aria-pressed:text-selected-ink shell:pointer-fine:min-h-8"
                    onClick={() => onChange(option.value)}
                >
                    {option.label}
                </button>
            ))}
        </div>
    );
}

export type Density = "comfortable" | "compact";
export type TableColumn<Row> = {
    id: string;
    label: string;
    align?: "end";
    cell: (row: Row) => ReactNode;
};

export function Table<Row>({
    caption,
    columns,
    rows,
    rowKey,
    density = "comfortable",
    fallback,
}: {
    caption: string;
    columns: readonly TableColumn<Row>[];
    rows: readonly Row[];
    rowKey: (row: Row) => string;
    density?: Density;
    fallback: ReactNode;
}) {
    const captionId = useId();
    const cellPadding =
        density === "compact" ? "h-9 px-3 py-0.5" : "h-12 px-4 py-2.5";
    return (
        <div
            className="overflow-x-auto rounded-panel border border-border"
            role="region"
            aria-labelledby={captionId}
            tabIndex={0}
        >
            <table
                className="w-full min-w-112 border-collapse text-sm"
                data-density={density}
            >
                <caption id={captionId} className="sr-only">
                    {caption}
                </caption>
                <thead className="bg-surface-muted text-ink-secondary">
                    <tr>
                        {columns.map((column) => (
                            <th
                                scope="col"
                                key={column.id}
                                className={cn(
                                    cellPadding,
                                    column.align ? "text-end" : "text-start",
                                )}
                            >
                                {column.label}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-border bg-surface">
                    {rows.map((row) => (
                        <tr key={rowKey(row)} className="hover:bg-background">
                            {columns.map((column) => (
                                <td
                                    key={column.id}
                                    className={cn(
                                        cellPadding,
                                        "break-words",
                                        column.align && "text-end",
                                    )}
                                >
                                    {column.cell(row)}
                                </td>
                            ))}
                        </tr>
                    ))}
                    {rows.length === 0 && (
                        <tr>
                            <td colSpan={columns.length} className="p-4">
                                {fallback}
                            </td>
                        </tr>
                    )}
                </tbody>
            </table>
        </div>
    );
}

export function Pagination({
    page,
    total,
    onChange,
}: {
    page: number;
    total: number;
    onChange: (page: number) => void;
}) {
    return (
        <nav
            aria-label={ui.pagination}
            className="flex flex-wrap items-center justify-end gap-2"
        >
            <span
                className="mr-2 text-sm text-ink-secondary"
                aria-live="polite"
            >
                {ui.page(page, total)}
            </span>
            <Button
                variant="outline"
                disabled={page <= 1}
                onClick={() => onChange(page - 1)}
            >
                {ui.previous}
            </Button>
            <Button
                variant="outline"
                disabled={page >= total}
                onClick={() => onChange(page + 1)}
            >
                {ui.next}
            </Button>
        </nav>
    );
}
