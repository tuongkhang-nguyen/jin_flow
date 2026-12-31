import { useId, useState } from "react";
import { Link } from "react-router";
import { Card } from "@/components/ui/display";
import { Field, Input } from "@/components/ui/form";
import { fold } from "@/lib/text";
import { formCopy as copy } from "./formCopy";

export type MenuItem = {
    to: string;
    name: string;
    category?: string | null;
    description?: string | null;
};

/** Ít hơn mức này thì nhìn là thấy, không cần ô tìm. */
const searchFrom = 9;

/** Danh sách loại đơn hoặc mẫu, xếp theo nhóm nghiệp vụ. */
export function TypeMenu({
    label,
    items,
    find = copy.findType,
    none = copy.noType,
}: {
    label: string;
    items: MenuItem[];
    find?: string;
    none?: string;
}) {
    const id = useId();
    const [query, setQuery] = useState("");
    const words = fold(query).split(/\s+/).filter(Boolean);
    const found = items.filter(({ name, category, description }) => {
        const text = fold([name, category, description].join(" "));
        return words.every((word) => text.includes(word));
    });
    const groups = new Map<string, MenuItem[]>();
    for (const item of found) {
        const category = item.category?.trim() || copy.otherCategory;
        groups.set(category, [...(groups.get(category) ?? []), item]);
    }
    const last = (category: string) => Number(category === copy.otherCategory);
    const sorted = [...groups].sort(
        ([a], [b]) => last(a) - last(b) || a.localeCompare(b, "vi"),
    );
    return (
        <section
            aria-label={label}
            className="grid max-w-(--form-width) min-w-0 gap-5"
        >
            {items.length >= searchFrom && (
                <Field label={find}>
                    {(attributes) => (
                        <Input
                            {...attributes}
                            type="search"
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                        />
                    )}
                </Field>
            )}
            <div role="status" className="empty:hidden">
                {!found.length && (
                    <p className="text-sm text-ink-secondary">{none}</p>
                )}
            </div>
            {sorted.map(([category, members], index) => (
                <section
                    key={category}
                    aria-labelledby={`${id}-${index}`}
                    className="grid min-w-0 gap-2"
                >
                    <h3
                        id={`${id}-${index}`}
                        className="text-sm font-semibold text-ink-secondary"
                    >
                        {category}
                    </h3>
                    <Card className="overflow-hidden">
                        <ul className="divide-y divide-border">
                            {members.map((item, at) => (
                                <MenuLink
                                    key={item.to}
                                    id={`${id}-${index}-${at}`}
                                    item={item}
                                />
                            ))}
                        </ul>
                    </Card>
                </section>
            ))}
        </section>
    );
}

function MenuLink({ id, item }: { id: string; item: MenuItem }) {
    return (
        <li>
            <Link
                to={item.to}
                aria-labelledby={id}
                aria-describedby={item.description ? `${id}-about` : undefined}
                className="grid min-h-11 content-center gap-0.5 px-4 py-3 text-sm -outline-offset-2 hover:bg-surface-muted"
            >
                <span id={id} className="font-semibold">
                    {item.name}
                </span>
                {item.description && (
                    <span id={`${id}-about`} className="text-ink-secondary">
                        {item.description}
                    </span>
                )}
            </Link>
        </li>
    );
}
