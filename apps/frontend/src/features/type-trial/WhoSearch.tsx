// Một ô gõ tìm để chọn người: theo quan hệ, chức vụ, phòng ban hoặc đích danh.
import { useEffect, useId, useRef, useState } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { fold } from "@/lib/text";
import {
    isMany,
    newWho,
    whoText,
    type FlowNode,
    type Who,
} from "../sketch/flow";
import {
    headOf,
    holdersOf,
    openDepts,
    person,
    staff,
    titles,
} from "../sketch/people";

type Item = { key: string; label: string; about: string; who: Who };
type Group = { name: string; items: Item[] };

const position = (title: string): Item => {
    const holders = holdersOf(title);
    return {
        key: `position:${title}`,
        label: title,
        about:
            holders.length > 1
                ? `${holders.length} người giữ`
                : (holders[0]?.name ?? "chưa có ai"),
        who: newWho("position", { title }),
    };
};
const often = ["Kế toán trưởng", "Giám đốc"];
/** Tính lại mỗi lần tìm, vì người và phòng ban có thể vừa đổi ở trang Thành viên. */
const groupsNow = (sender?: boolean): Group[] => [
    {
        name: "Hay dùng",
        items: [
            {
                key: "manager:1",
                label: "Quản lý trực tiếp của người gửi",
                about: "tùy người gửi",
                who: newWho("manager"),
            },
            {
                key: "head",
                label: "Trưởng phòng của người gửi",
                about: "tùy người gửi",
                who: newWho("head"),
            },
            ...(sender
                ? [
                      {
                          key: "sender",
                          label: "Người gửi đơn",
                          about: "xác nhận việc đã xong",
                          who: newWho("sender"),
                      },
                  ]
                : []),
            ...often
                .filter((name) => titles.some((one) => one.name === name && !one.off))
                .map(position),
        ],
    },
    {
        name: "Chức vụ",
        items: titles
            .filter(({ name, off }) => !off && !often.includes(name))
            .map(({ name }) => position(name)),
    },
    {
        name: "Phòng ban",
        items: openDepts().flatMap((dept) => [
            {
                key: `headOf:${dept}`,
                label: `Trưởng phòng ${dept}`,
                about: person(headOf(dept) ?? "")?.name ?? "chưa có ai",
                who: newWho("headOf", { dept }),
            },
            {
                key: `group:${dept}`,
                label: `Bất kỳ ai trong ${dept}`,
                about: `${staff().filter((one) => one.dept === dept).length} người`,
                who: newWho("group", { dept }),
            },
        ]),
    },
    {
        name: "Người cụ thể",
        items: staff().map(({ id, name, title, dept }) => ({
            key: `person:${id}`,
            label: name,
            about: `${title}${dept ? `, ${dept}` : ""}`,
            who: newWho("person", { id }),
        })),
    },
    {
        name: "Khác",
        items: [
            {
                key: "manager:2",
                label: "Quản lý cấp 2",
                about: "quản lý của quản lý trực tiếp",
                who: newWho("manager", { level: 2 }),
            },
            {
                key: "manager:3",
                label: "Quản lý cấp 3",
                about: "trên quản lý cấp 2 một bậc",
                who: newWho("manager", { level: 3 }),
            },
            {
                key: "pick",
                label: "Người gửi tự chọn trong danh sách",
                about: "bạn chọn sẵn danh sách",
                who: newWho("pick"),
            },
        ],
    },
];
/** Chưa gõ thì mỗi nhóm chỉ hiện vài dòng đầu. */
const few = 5;
const many = 8;

function search(text: string, sender?: boolean) {
    const words = fold(text).trim().split(/\s+/).filter(Boolean);
    const whole = words.join(" ");
    return groupsNow(sender).flatMap(({ name, items }) => {
        const found = items
            .filter(({ label, about }) => {
                const all = fold(`${label} ${about}`);
                return words.every((word) => all.includes(word));
            })
            // Đúng từ đầu tên thì đứng trước.
            .sort(
                (a, b) =>
                    Number(fold(b.label).startsWith(whole)) -
                    Number(fold(a.label).startsWith(whole)),
            );
        const shown = found.slice(0, words.length ? many : few);
        return shown.length
            ? [{ name, items: shown, more: found.length - shown.length }]
            : [];
    });
}

export function WhoSearch({
    label,
    askMode = true,
    sender,
    focus,
    onPick,
    onCancel,
}: {
    /** Câu hỏi, ví dụ Ai duyệt? */
    label: string;
    /** Chức vụ có nhiều người thì hỏi cần một hay tất cả. */
    askMode?: boolean;
    /** Chọn được chính người gửi đơn, để họ xác nhận việc đã xong. */
    sender?: boolean;
    /** Vừa mở ra để gõ ngay. */
    focus?: boolean;
    onPick: (who: Who, mode?: FlowNode["mode"]) => void;
    onCancel?: () => void;
}) {
    const id = useId();
    const [text, setText] = useState("");
    const [at, setAt] = useState(0);
    /** Chức vụ nhiều người giữ, đang chờ trả lời. */
    const [asking, setAsking] = useState<Item>();
    const box = useRef<HTMLDivElement>(null);
    const found = search(text, sender);
    const list = found.flatMap(({ items }) => items);
    const active = list[Math.min(at, list.length - 1)];

    useEffect(() => {
        if (focus)
            box.current
                ?.querySelector("input")
                ?.focus({ preventScroll: true });
        box.current?.scrollIntoView({ block: "nearest" });
    }, [focus]);
    useEffect(() => {
        if (asking) box.current?.querySelector("button")?.focus();
    }, [asking]);

    function choose(item: Item) {
        if (askMode && isMany(item.who)) setAsking(item);
        else onPick(item.who);
    }
    if (asking)
        return (
            <div
                ref={box}
                role="group"
                aria-label={`${whoText(asking.who)}: cần mấy người`}
                className="grid gap-2 text-sm"
            >
                <p>
                    <b>{holdersOf(asking.who.title).length} người</b> đang giữ
                    chức vụ {asking.label}. Cần mấy người đồng ý?
                </p>
                <div className="flex flex-wrap gap-2">
                    <Button
                        variant="outline"
                        size="small"
                        onClick={() => onPick(asking.who, "any")}
                    >
                        Một người là đủ
                    </Button>
                    <Button
                        variant="outline"
                        size="small"
                        onClick={() => onPick(asking.who, "all")}
                    >
                        Cần tất cả
                    </Button>
                    <Button
                        variant="ghost"
                        size="small"
                        onClick={() => setAsking(undefined)}
                    >
                        Chọn lại
                    </Button>
                </div>
            </div>
        );
    return (
        <div
            ref={box}
            className="grid gap-1.5 text-sm"
            onKeyDown={(event) => {
                if (event.key !== "Escape" || !onCancel) return;
                event.stopPropagation();
                onCancel();
            }}
        >
            <label htmlFor={id} className="font-semibold">
                {label}
            </label>
            <div className="flex gap-2">
                <div className="relative min-w-0 flex-1">
                    <Search
                        aria-hidden
                        className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
                    />
                    <Input
                        id={id}
                        role="combobox"
                        aria-expanded
                        aria-controls={`${id}-list`}
                        aria-activedescendant={
                            active && `${id}-${active.key}`
                        }
                        autoComplete="off"
                        placeholder="Gõ chức vụ, phòng ban hoặc tên người"
                        className="ps-9"
                        value={text}
                        onChange={(event) => {
                            setText(event.target.value);
                            setAt(0);
                        }}
                        onKeyDown={(event) => {
                            const by =
                                event.key === "ArrowDown"
                                    ? 1
                                    : event.key === "ArrowUp"
                                      ? -1
                                      : 0;
                            if (by && list.length) {
                                event.preventDefault();
                                const next =
                                    (Math.min(at, list.length - 1) +
                                        by +
                                        list.length) %
                                    list.length;
                                setAt(next);
                                document
                                    .getElementById(`${id}-${list[next]!.key}`)
                                    ?.scrollIntoView({ block: "nearest" });
                            }
                            if (event.key === "Enter" && active) {
                                event.preventDefault();
                                choose(active);
                            }
                        }}
                    />
                </div>
                {onCancel && (
                    <Button variant="ghost" onClick={onCancel}>
                        Thôi
                    </Button>
                )}
            </div>
            <div
                id={`${id}-list`}
                role="listbox"
                aria-label={label}
                className="max-h-64 overflow-y-auto rounded-control border border-border"
            >
                {found.map(({ name, items, more }) => (
                    <div key={name} role="group" aria-label={name}>
                        <p className="sticky top-0 bg-surface-muted px-3 py-1 text-xs font-semibold text-ink-secondary">
                            {name}
                            {more > 0 && (
                                <span className="font-normal">
                                    {" "}
                                    · còn {more}, gõ để tìm
                                </span>
                            )}
                        </p>
                        {items.map((item) => (
                            <button
                                key={item.key}
                                id={`${id}-${item.key}`}
                                type="button"
                                role="option"
                                aria-selected={item === active}
                                tabIndex={-1}
                                onClick={() => choose(item)}
                                className="flex min-h-11 w-full flex-wrap items-center justify-between gap-x-3 px-3 py-1 text-start hover:bg-surface-muted aria-selected:bg-selected shell:pointer-fine:min-h-8"
                            >
                                <span className="min-w-0 font-semibold break-words">
                                    {item.label}
                                </span>
                                <span className="min-w-0 break-words text-ink-secondary">
                                    {item.about}
                                </span>
                            </button>
                        ))}
                    </div>
                ))}
                {!list.length && (
                    <p role="status" className="p-3 text-ink-secondary">
                        Không có ai khớp. Thử gõ chức vụ hoặc phòng ban.
                    </p>
                )}
            </div>
        </div>
    );
}
