// Danh sách dùng chung cho Gỡ đơn kẹt, Thành viên và Loại đơn. Bộ lọc, sắp xếp và trang nằm trên địa chỉ.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import {
    ArrowDown,
    ArrowLeft,
    ArrowUp,
    ListFilter,
    SearchX,
    X,
} from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { Card } from "@/components/ui/display";
import { Input, Select } from "@/components/ui/form";
import { fold } from "@/lib/text";
import { cn } from "@/lib/utils";
import { Blank } from "./bits";

/** Những gì không phải bộ lọc, nên Xóa bộ lọc không đụng tới. */
const kept = ["muc", "mo", "xep", "co"];
export function useQuery() {
    const [query, setQuery] = useSearchParams();
    const get = (key: string) => query.get(key) ?? "";
    const set = (change: Record<string, string>, push = false) =>
        setQuery(
            (last) => {
                const next = new URLSearchParams(last);
                for (const [key, value] of Object.entries(change))
                    if (value) next.set(key, value);
                    else next.delete(key);
                return next;
            },
            { replace: !push },
        );
    return {
        get,
        /** Mở một dòng thì thêm một bước cho nút Back, để điện thoại quay lại danh sách. */
        open: (id: string) => set({ mo: id }, true),
        close: () => set({ mo: "" }),
        set,
        /** Đổi bộ lọc thì về trang đầu. */
        filter: (change: Record<string, string>) => set({ ...change, trang: "" }),
        filtered: [...query.keys()].some(
            (key) => !kept.includes(key) && key !== "trang",
        ),
        clear: () =>
            setQuery(
                (last) =>
                    new URLSearchParams(
                        [...last].filter(([key]) => kept.includes(key)),
                    ),
                { replace: true },
            ),
    };
}
export type Query = ReturnType<typeof useQuery>;
/** Tìm không cần dấu, mọi từ đều phải có. */
export function matches(text: string, search: string) {
    const all = fold(text);
    return fold(search)
        .split(/\s+/)
        .every((word) => all.includes(word));
}

export type Column<Row> = {
    id: string;
    label: string;
    cell: (row: Row) => ReactNode;
    /** Giá trị để sắp xếp. Trống là cột không sắp xếp được. */
    by?: (row: Row) => string | number;
    /** Vẫn hiện khi khung bên phải đang mở. */
    keep?: boolean;
    className?: string;
};

export function AdminList<Row>({
    label,
    query,
    rows,
    keyOf,
    nameOf,
    columns,
    first,
    card,
    action,
    picked,
    onPick,
    bulk,
    filters,
    searchLabel,
    unit,
    panel,
}: {
    label: string;
    query: Query;
    /** Đã lọc, chưa sắp xếp và chưa chia trang. */
    rows: Row[];
    keyOf: (row: Row) => string;
    /** Tên đọc được của một dòng, cho ô chọn. */
    nameOf: (row: Row) => string;
    columns: Column<Row>[];
    /** Sắp xếp ban đầu, dấu trừ là giảm dần. */
    first: string;
    /** Nội dung của thẻ trên điện thoại. */
    card: (row: Row) => ReactNode;
    /** Một nút chính và menu của dòng. */
    action?: (row: Row) => ReactNode;
    picked?: string[];
    onPick?: (keys: string[]) => void;
    /** Các nút khi đang chọn nhiều dòng. */
    bulk?: ReactNode;
    /** Các ô lọc, cạnh ô tìm. */
    filters?: ReactNode;
    searchLabel: string;
    /** Đơn vị đếm: đơn, người, loại đơn. */
    unit: string;
    /** Khung bên phải của dòng đang mở. */
    panel?: ReactNode;
}) {
    const [more, setMore] = useState(false);
    const opened = panel ? query.get("mo") : "";
    const sort = query.get("xep") || first;
    const down = sort.startsWith("-");
    const by = columns.find(({ id }) => id === sort.replace("-", ""))?.by;
    const sorted = by
        ? [...rows].sort((one, two) => {
              const [a, b] = [by(one), by(two)];
              const order =
                  typeof a === "string"
                      ? a.localeCompare(String(b), "vi")
                      : a - Number(b);
              return down ? -order : order;
          })
        : rows;
    const size = Number(query.get("co")) || 25;
    const pages = Math.max(1, Math.ceil(rows.length / size));
    const page = Math.min(pages, Number(query.get("trang")) || 1);
    const start = (page - 1) * size;
    const shown = sorted.slice(start, start + size);
    const seen = columns.filter(({ keep }) => keep || !opened);
    const all = shown.map(keyOf);
    const every = all.length > 0 && all.every((key) => picked?.includes(key));
    const toggle = (key: string) =>
        onPick?.(
            picked?.includes(key)
                ? picked.filter((one) => one !== key)
                : [...(picked ?? []), key],
        );
    const toggleAll = () =>
        onPick?.(
            every
                ? (picked ?? []).filter((key) => !all.includes(key))
                : [...new Set([...(picked ?? []), ...all])],
        );
    const box = "size-5 shrink-0 accent-primary";

    // Điện thoại: mở một dòng là sang trang riêng, quay lại thì về đúng chỗ cũ.
    const place = useRef(0);
    useEffect(() => {
        if (window.matchMedia("(min-width: 73.75rem)").matches) return;
        window.scrollTo(0, opened ? 0 : place.current);
    }, [opened]);
    const open = (key: string) => {
        if (!opened) place.current = window.scrollY;
        if (key !== opened) query.open(key);
    };

    return (
        <div
            className={cn(
                "grid items-start gap-4",
                opened && "split:grid-cols-[minmax(0,1fr)_24rem]",
            )}
        >
            <Card className={cn(opened && "hidden split:block")}>
                <div className="flex flex-wrap items-center gap-2 border-b border-border p-2">
                    <Input
                        type="search"
                        aria-label={searchLabel}
                        placeholder={searchLabel}
                        className="min-w-0 flex-1 basis-56 shell:min-h-9 shell:py-1"
                        value={query.get("tim")}
                        onChange={(event) =>
                            query.filter({ tim: event.target.value })
                        }
                    />
                    <Button
                        variant="outline"
                        className="shell:hidden"
                        aria-expanded={more}
                        onClick={() => setMore(!more)}
                    >
                        <ListFilter aria-hidden />
                        Lọc
                    </Button>
                    <div
                        className={cn(
                            "w-full flex-wrap gap-2 shell:flex shell:w-auto [&_select]:w-full shell:[&_select]:min-h-9 shell:[&_select]:w-40 shell:[&_select]:py-1",
                            more ? "grid grid-cols-2" : "hidden",
                        )}
                    >
                        {filters}
                        <Select
                            aria-label="Sắp xếp"
                            className="shell:hidden"
                            value={sort}
                            onChange={(event) =>
                                query.filter({ xep: event.target.value })
                            }
                        >
                            {columns
                                .filter((column) => column.by)
                                .flatMap(({ id, label: name }) => [
                                    <option key={id} value={id}>
                                        {name}, tăng dần
                                    </option>,
                                    <option key={`-${id}`} value={`-${id}`}>
                                        {name}, giảm dần
                                    </option>,
                                ])}
                        </Select>
                    </div>
                </div>
                {picked && picked.length > 0 && (
                    <div
                        role="region"
                        aria-label="Đang chọn"
                        className="sticky top-(--header-height) z-5 flex flex-wrap items-center gap-2 border-b border-border bg-selected px-3 py-2 text-sm"
                    >
                        <b>
                            Đã chọn {picked.length} {unit}
                        </b>
                        {bulk}
                        <Button
                            variant="ghost"
                            size="small"
                            onClick={() => onPick?.([])}
                        >
                            Bỏ chọn
                        </Button>
                    </div>
                )}
                {!rows.length ? (
                    <Blank
                        icon={SearchX}
                        color="slate"
                        title={`Không tìm thấy ${unit} nào`}
                        description="Thử từ ngắn hơn, không cần gõ dấu, hoặc bỏ bớt bộ lọc."
                        action={
                            query.filtered && (
                                <Button variant="outline" onClick={query.clear}>
                                    Xóa bộ lọc
                                </Button>
                            )
                        }
                    />
                ) : (
                    <>
                        <table className="hidden w-full border-collapse text-sm shell:table">
                            <caption className="sr-only">{label}</caption>
                            <thead className="bg-surface-muted text-start text-xs text-ink-secondary">
                                <tr>
                                    {onPick && (
                                        <th className="w-10 ps-3">
                                            <input
                                                type="checkbox"
                                                className={box}
                                                aria-label="Chọn cả trang này"
                                                checked={every}
                                                onChange={toggleAll}
                                            />
                                        </th>
                                    )}
                                    {seen.map((column) => {
                                        const here =
                                            sort.replace("-", "") === column.id;
                                        const Arrow = down ? ArrowDown : ArrowUp;
                                        return (
                                            <th
                                                key={column.id}
                                                scope="col"
                                                aria-sort={
                                                    here
                                                        ? down
                                                            ? "descending"
                                                            : "ascending"
                                                        : undefined
                                                }
                                                className="px-2 text-start font-semibold"
                                            >
                                                {column.by ? (
                                                    <button
                                                        type="button"
                                                        className="inline-flex min-h-9 items-center gap-1 text-start hover:text-ink"
                                                        onClick={() =>
                                                            query.filter({
                                                                xep:
                                                                    here && !down
                                                                        ? `-${column.id}`
                                                                        : column.id,
                                                            })
                                                        }
                                                    >
                                                        {column.label}
                                                        {here && (
                                                            <Arrow
                                                                aria-hidden
                                                                className="size-3.5 shrink-0"
                                                            />
                                                        )}
                                                    </button>
                                                ) : (
                                                    column.label
                                                )}
                                            </th>
                                        );
                                    })}
                                    {action && (
                                        <th>
                                            <span className="sr-only">
                                                Thao tác
                                            </span>
                                        </th>
                                    )}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {shown.map((row) => {
                                    const key = keyOf(row);
                                    return (
                                        <tr
                                            key={key}
                                            data-row={key}
                                            className={cn(
                                                "cursor-pointer align-middle hover:bg-surface-muted",
                                                key === opened && "bg-selected",
                                            )}
                                            onClick={(event) => {
                                                const hit =
                                                    event.target as Element;
                                                if (
                                                    !hit.closest(
                                                        "input, a, [data-action], dialog",
                                                    )
                                                )
                                                    open(key);
                                            }}
                                        >
                                            {onPick && (
                                                <td className="ps-3">
                                                    <input
                                                        type="checkbox"
                                                        className={cn(
                                                            box,
                                                            "block",
                                                        )}
                                                        aria-label={`Chọn ${nameOf(row)}`}
                                                        checked={
                                                            picked?.includes(
                                                                key,
                                                            ) ?? false
                                                        }
                                                        onChange={() =>
                                                            toggle(key)
                                                        }
                                                    />
                                                </td>
                                            )}
                                            {seen.map((column, at) => (
                                                <td
                                                    key={column.id}
                                                    className={cn(
                                                        "px-2 py-2 break-words",
                                                        column.className,
                                                    )}
                                                >
                                                    {at ? (
                                                        column.cell(row)
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            aria-expanded={
                                                                key === opened
                                                            }
                                                            className="block w-full text-start"
                                                        >
                                                            {column.cell(row)}
                                                        </button>
                                                    )}
                                                </td>
                                            ))}
                                            {action && (
                                                <td
                                                    data-action
                                                    className="w-px py-1 pe-2 whitespace-nowrap"
                                                >
                                                    <div className="flex items-center justify-end gap-1">
                                                        {action(row)}
                                                    </div>
                                                </td>
                                            )}
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                        <ul className="divide-y divide-border shell:hidden">
                            {shown.map((row) => {
                                const key = keyOf(row);
                                return (
                                    <li
                                        key={key}
                                        className="flex items-start gap-2 p-3 text-sm"
                                    >
                                        {onPick && (
                                            <label className="-m-2 grid size-11 shrink-0 place-items-center">
                                                <input
                                                    type="checkbox"
                                                    className={box}
                                                    aria-label={`Chọn ${nameOf(row)}`}
                                                    checked={
                                                        picked?.includes(key) ??
                                                        false
                                                    }
                                                    onChange={() => toggle(key)}
                                                />
                                            </label>
                                        )}
                                        <div className="min-w-0 flex-1">
                                            <button
                                                type="button"
                                                className="block w-full text-start"
                                                onClick={() => open(key)}
                                            >
                                                {card(row)}
                                            </button>
                                            {action && (
                                                <div className="mt-1 flex items-center justify-end gap-1">
                                                    {action(row)}
                                                </div>
                                            )}
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                        <div className="flex flex-wrap items-center gap-2 border-t border-border p-2 text-sm">
                            <span
                                aria-live="polite"
                                className="me-auto px-1 text-ink-secondary"
                            >
                                {start + 1} đến {start + shown.length} trong{" "}
                                {rows.length} {unit}
                            </span>
                            <Select
                                aria-label="Số dòng mỗi trang"
                                className="w-auto shell:min-h-8 shell:py-0"
                                value={size}
                                onChange={(event) =>
                                    query.filter({ co: event.target.value })
                                }
                            >
                                {[25, 50, 100].map((one) => (
                                    <option key={one} value={one}>
                                        {one} dòng
                                    </option>
                                ))}
                            </Select>
                            {(
                                [
                                    ["Trước", page - 1, page > 1],
                                    ["Sau", page + 1, page < pages],
                                ] as const
                            ).map(([text, to, can]) => (
                                <Button
                                    key={text}
                                    variant="outline"
                                    size="small"
                                    disabled={!can}
                                    onClick={() => query.set({ trang: String(to) })}
                                >
                                    {text}
                                </Button>
                            ))}
                        </div>
                    </>
                )}
            </Card>
            {opened && (
                <Card className="split:sticky split:top-[calc(var(--header-height)+1rem)] split:max-h-[calc(100dvh-var(--header-height)-2rem)] split:overflow-y-auto">
                    <aside aria-label="Chi tiết" key={opened}>
                        <div className="flex items-center gap-1 border-b border-border px-1 split:hidden">
                            <Button variant="ghost" onClick={query.close}>
                                <ArrowLeft aria-hidden />
                                Về danh sách
                            </Button>
                        </div>
                        <div className="relative">
                            <span className="absolute end-1 top-1 hidden split:block">
                                <IconButton
                                    label="Đóng khung chi tiết"
                                    onClick={query.close}
                                >
                                    <X aria-hidden />
                                </IconButton>
                            </span>
                            {panel}
                        </div>
                    </aside>
                </Card>
            )}
        </div>
    );
}

/** Ô lọc: chọn một, kèm số đếm nếu có. */
export function Filter({
    label,
    name,
    query,
    options,
}: {
    /** Chữ khi chưa lọc, ví dụ Mọi phòng ban. */
    label: string;
    /** Tên trên địa chỉ. */
    name: string;
    query: Query;
    options: readonly (readonly [string, string])[];
}) {
    const value = query.get(name);
    return (
        <Select
            aria-label={label}
            className={cn(value && "border-primary bg-selected font-semibold")}
            value={value}
            onChange={(event) => query.filter({ [name]: event.target.value })}
        >
            <option value="">{label}</option>
            {options.map(([key, text]) => (
                <option key={key} value={key}>
                    {text}
                </option>
            ))}
        </Select>
    );
}

export type Result = { key: string; title: string; ok: boolean; text: string };
/** Kết quả từng dòng sau một thao tác nhiều dòng. */
export function Results({ list }: { list: Result[] }) {
    return (
        <div className="grid gap-3 text-sm">
            {[false, true].map((done) => {
                const part = list.filter(({ ok }) => ok === done);
                return (
                    part.length > 0 && (
                        <section key={String(done)} className="grid gap-1">
                            <h3
                                className={cn(
                                    "font-semibold",
                                    done ? "text-success" : "text-error",
                                )}
                            >
                                {done ? "Xong" : "Chưa được"} ({part.length})
                            </h3>
                            <ul className="divide-y divide-border rounded-control border border-border">
                                {part.map(({ key, title, text }) => (
                                    <li key={key} className="grid gap-0.5 px-3 py-2 break-words">
                                        <span className="font-semibold">{title}</span>
                                        <span>{text}</span>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )
                );
            })}
        </div>
    );
}

/** Gom các dòng cùng khóa, giữ thứ tự gặp. */
export function grouped<Row>(list: Row[], keyOf: (row: Row) => string) {
    const groups = new Map<string, Row[]>();
    for (const row of list)
        groups.set(keyOf(row), [...(groups.get(keyOf(row)) ?? []), row]);
    return [...groups];
}
