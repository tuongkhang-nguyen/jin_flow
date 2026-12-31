// Một ô gõ tìm để chọn đúng một người. Người không chọn được vẫn hiện, mờ đi và ghi lý do.
import { useId, useState } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Avatar } from "./bits";
import { person, type Person } from "./people";
import { matches } from "./table";

const most = 30;
export function PickPerson({
    label,
    value,
    onChange,
    from,
    groups = [],
    blocked = () => undefined,
    clear,
}: {
    label: string;
    value: string;
    onChange: (id: string) => void;
    from: Person[];
    /** Gợi ý khi chưa gõ. */
    groups?: { title: string; ids: string[] }[];
    /** Vì sao không chọn được người này. */
    blocked?: (id: string) => string | undefined;
    /** Chữ của nút bỏ chọn. Trống là không bỏ được. */
    clear?: string;
}) {
    const id = useId();
    const [open, setOpen] = useState(false);
    const [text, setText] = useState("");
    const chosen = value ? person(value) : undefined;
    if (chosen && !open)
        return (
            <div className="grid gap-1 text-sm">
                <span className="font-semibold">{label}</span>
                <div className="flex min-h-11 items-center gap-2 rounded-control border border-control bg-surface px-2 py-1">
                    <Avatar id={value} />
                    <span className="min-w-0 flex-1 break-words">
                        <b className="font-semibold">{chosen.name}</b>
                        <span className="block text-xs text-ink-secondary">
                            {[chosen.title, chosen.dept]
                                .filter(Boolean)
                                .join(", ")}
                        </span>
                    </span>
                    <Button
                        variant="ghost"
                        size="small"
                        aria-label={`Đổi: ${label}`}
                        onClick={() => {
                            setText("");
                            setOpen(true);
                        }}
                    >
                        Đổi
                    </Button>
                </div>
            </div>
        );
    /** Người chọn được đứng trước, giữ thứ tự cũ trong mỗi nửa. Đủ một màn hình thì thôi, không xét cả công ty. */
    function sorted(ids: string[], limit = ids.length) {
        const [free, held]: [string[], string[]] = [[], []];
        for (const one of ids) {
            if (free.length >= limit) break;
            (blocked(one) ? held : free).push(one);
        }
        return { ids: [...free, ...held].slice(0, limit), free: free.length };
    }
    const shown = text.trim()
        ? from.filter(({ name, title, dept, email }) =>
              matches(`${name} ${title} ${dept ?? ""} ${email}`, text),
          )
        : [];
    const parts = text.trim()
        ? [{ title: "", ids: sorted(shown.map((one) => one.id), most).ids }]
        : groups
              .filter(({ ids }) => ids.length)
              .map(({ title, ids }) => ({ title, ...sorted(ids) }))
              .sort((a, b) => Number(!a.free) - Number(!b.free));
    const pick = (next: string) => {
        onChange(next);
        setOpen(false);
        setText("");
    };
    return (
        <div className="grid gap-1 text-sm">
            <label htmlFor={id} className="font-semibold">
                {label}
            </label>
            <div className="flex gap-1">
                <div className="relative min-w-0 flex-1">
                    <Search
                        aria-hidden
                        className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
                    />
                    <Input
                        id={id}
                        type="search"
                        autoComplete="off"
                        className="ps-9"
                        placeholder="Gõ tên, chức vụ hoặc phòng ban"
                        value={text}
                        onChange={(event) => setText(event.target.value)}
                    />
                </div>
                {chosen && clear && (
                    <Button variant="ghost" onClick={() => pick("")}>
                        {clear}
                    </Button>
                )}
                {chosen && (
                    <Button variant="ghost" onClick={() => setOpen(false)}>
                        Thôi
                    </Button>
                )}
            </div>
            {(parts.length > 0 || text.trim()) && (
                <div
                    role="group"
                    aria-label={`Kết quả: ${label}`}
                    className="max-h-60 overflow-y-auto rounded-control border border-border"
                >
                    {parts.map(({ title, ids }) => (
                        <div key={title}>
                            {title && (
                                <p className="bg-surface-muted px-3 py-1 text-xs font-semibold text-ink-secondary">
                                    {title}
                                </p>
                            )}
                            {ids.map((one) => {
                                const why = blocked(one);
                                const { name, title: job, dept } = person(one);
                                return (
                                    <button
                                        key={one}
                                        type="button"
                                        disabled={Boolean(why)}
                                        onClick={() => pick(one)}
                                        className="flex min-h-11 w-full items-center gap-2 px-3 py-1 text-start hover:bg-surface-muted disabled:cursor-not-allowed disabled:bg-surface disabled:text-ink-muted"
                                    >
                                        <span className={why ? "opacity-45" : undefined}>
                                            <Avatar id={one} />
                                        </span>
                                        <span className="min-w-0 break-words">
                                            <span className="font-semibold">
                                                {name}
                                            </span>
                                            <span className="block text-xs">
                                                {why
                                                    ? `Không chọn được: ${why}`
                                                    : [job, dept]
                                                          .filter(Boolean)
                                                          .join(", ")}
                                            </span>
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    ))}
                    {text.trim() && !shown.length && (
                        <p role="status" className="p-3 text-ink-secondary">
                            Không có ai khớp. Thử gõ chức vụ hoặc phòng ban.
                        </p>
                    )}
                    {shown.length > most && (
                        <p className="p-3 text-xs text-ink-secondary">
                            Còn {shown.length - most} người, gõ thêm để tìm.
                        </p>
                    )}
                </div>
            )}
        </div>
    );
}
