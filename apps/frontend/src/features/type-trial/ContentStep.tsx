import { useEffect, useRef, useState, type ReactNode } from "react";
import { GripVertical, Plus, Undo2, X } from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { Segments } from "@/components/ui/display";
import { useNextFocus } from "@/lib/focus";
import { insertAt, moveTo, replaceAt } from "@/lib/list";
import { cn } from "@/lib/utils";
import type { FormField, Typed } from "../requests/forms";
import { newField, showWhenText } from "../requests/typeDraft";
import { signsOf, submitted } from "../sketch/bits";
import { stepsOf } from "../sketch/steps";
import { run } from "../sketch/flow";
import { Paper } from "../sketch/Paper";
import { HeadPreview } from "../sketch/PrintSheet";
import {
    amountOf,
    askedOf,
    exampleOf,
    overBudget,
    isAsk,
    isHalf,
    typing,
    type SheetField,
    approverSees,
    veiled,
} from "../sketch/sheet";
import { Footer } from "./layout";
import { AddTab, ColumnTab, FieldTab, HeadTab, SignTab } from "./Panel";
import {
    duplicate,
    exampleCode,
    fieldFrom,
    guessKind,
    maxFields,
    ofKind,
    senders,
    shown,
    tidy,
    type Draft,
} from "./trial";
import { useDrag } from "./useDrag";

type View = "edit" | "fill" | "approver" | "phone";
const views: { value: View; label: string }[] = [
    { value: "edit", label: "Soạn" },
    { value: "fill", label: "Điền thử" },
    { value: "approver", label: "Người duyệt thấy" },
    { value: "phone", label: "Điện thoại" },
];
const isWide = () => window.matchMedia("(min-width: 73.75rem)").matches;

export function ContentStep({
    draft,
    onChange,
    selected,
    onSelect,
    typed,
    onTyped,
    canUndo,
    onUndo,
    onBack,
    onNext,
}: {
    draft: Draft;
    onChange: (change: Partial<Draft>, tag?: string) => void;
    /** Mã ô đang chọn, "head" là phần đầu tờ đơn, "signs" là hàng ô ký. */
    selected?: string;
    onSelect: (id?: string) => void;
    /** Những gì điền thử. */
    typed: Typed;
    onTyped: (change: Typed) => void;
    canUndo: boolean;
    onUndo: () => void;
    onBack: () => void;
    onNext: () => void;
}) {
    const { fields } = draft;
    const [view, setView] = useState<View>("edit");
    const [tab, setTab] = useState<"add" | "info">(selected ? "info" : "add");
    const [column, setColumn] = useState<string>();
    /** Khe đang chờ ô mới. */
    const [place, setPlace] = useState<number>();
    /** Khung trượt trên màn hình hẹp đang mở. */
    const [open, setOpen] = useState(Boolean(selected));
    const [removed, setRemoved] = useState<string>();
    const [tried, setTried] = useState(false);
    const sheet = useRef<HTMLDivElement>(null);
    const panel = useRef<HTMLElement>(null);
    const focusNext = useNextFocus(panel);
    /** Ô vừa thêm, vừa chuyển chỗ hoặc mở từ bước Xem lại thì đưa vào tầm nhìn. */
    const reveal = useRef(true);
    const current = fields.findIndex(({ id }) => id === selected);
    const field = fields[current];
    const columnAt = field?.columns?.findIndex(({ id }) => id === column) ?? -1;
    const full = fields.length >= maxFields;

    const change = (next: SheetField[], tag?: string) => {
        setRemoved(undefined);
        onChange({ fields: tidy(next) }, tag);
    };
    const { drag, handle, wasDrag } = useDrag(sheet, ({ id, kind }, to) => {
        if (kind) return add([ofKind(newField(), kind)], to);
        const from = fields.findIndex((one) => one.id === id);
        if (from >= 0 && to !== from && to !== from + 1)
            change(moveTo(fields, from, to > from ? to - 1 : to));
    });

    useEffect(() => {
        if (!selected) return;
        const wide = isWide();
        const item = sheet.current?.querySelector(`[data-item="${selected}"]`);
        if (reveal.current || !wide)
            item?.scrollIntoView({ block: wide ? "nearest" : "start" });
        reveal.current = false;
        const name =
            panel.current?.querySelector<HTMLInputElement>("[data-name]");
        // Trên điện thoại, chỉ bật bàn phím khi ô chưa có tên.
        if (name && (wide || !name.value)) name.focus({ preventScroll: true });
    }, [selected, column]);

    useEffect(() => {
        // Bảng bên phải luôn vừa khoảng trống phía trên thanh dưới.
        const fit = () => {
            const box = panel.current;
            if (!box) return;
            const top = box.getBoundingClientRect().top;
            box.style.setProperty(
                "--room",
                `${Math.max(280, window.innerHeight - top - 102)}px`,
            );
        };
        fit();
        window.addEventListener("scroll", fit, { passive: true });
        window.addEventListener("resize", fit);
        return () => {
            window.removeEventListener("scroll", fit);
            window.removeEventListener("resize", fit);
        };
    }, [view]);

    function select(id?: string) {
        onSelect(id);
        setColumn(undefined);
        setPlace(undefined);
        setRemoved(undefined);
        setTab(id ? "info" : "add");
        setOpen(Boolean(id));
    }

    const at = Math.min(
        place ?? (field ? current + 1 : fields.length),
        fields.length,
    );
    const previous = fields[at - 1];
    const where = !fields.length
        ? "Bấm một kiểu để thêm ô đầu tiên, hoặc kéo sang tờ đơn."
        : !at
          ? "Ô mới sẽ nằm ở đầu đơn."
          : at === fields.length && !field
            ? "Ô mới sẽ nằm ở cuối đơn."
            : `Ô mới sẽ nằm sau “${previous?.label.trim() || "ô chưa đặt tên"}”.`;

    function add(added: SheetField[], to = at) {
        const room = added.slice(0, maxFields - fields.length);
        if (!room.length) return;
        change([...fields.slice(0, to), ...room, ...fields.slice(to)]);
        reveal.current = true;
        select(room.length === 1 ? room[0]?.id : undefined);
    }

    function openPlace(index: number) {
        select(undefined);
        setPlace(index);
        setOpen(true);
    }

    /** Vạch xanh ở chỗ sẽ thêm hoặc thả, hoặc dấu + khi rê tới. Không chiếm chỗ. */
    const mark = (index: number, half = false, last = false) => {
        const line = drag ? drag.to === index : place === index;
        const position = last ? "-bottom-4" : "-top-4";
        if (line)
            return (
                <span
                    aria-hidden
                    className={cn(
                        "pointer-events-none absolute inset-x-0 z-2 grid h-4 items-center",
                        position,
                        half &&
                            drag &&
                            "@lg:inset-y-0 @lg:end-auto @lg:-start-3.5 @lg:h-auto @lg:items-stretch",
                    )}
                >
                    <span
                        className={cn(
                            "grid h-1 place-items-center rounded-full bg-primary",
                            half && drag && "@lg:h-full @lg:w-1",
                        )}
                    >
                        {!drag && (
                            <span className="rounded-full bg-primary px-2 text-xs leading-5 font-semibold text-primary-foreground">
                                Ô mới vào đây
                            </span>
                        )}
                    </span>
                </span>
            );
        if (drag || full) return null;
        return (
            <button
                type="button"
                aria-label={
                    index
                        ? `Thêm ô sau ${fields[index - 1]?.label.trim() || `ô thứ ${index}`}`
                        : "Thêm ô ở đầu đơn"
                }
                onClick={(event) => {
                    event.stopPropagation();
                    openPlace(index);
                }}
                className={cn(
                    "absolute inset-x-0 z-2 flex h-4 cursor-pointer items-center opacity-0 hover:opacity-100 focus-visible:opacity-100",
                    position,
                )}
            >
                <span className="h-0.5 flex-1 rounded-full bg-primary" />
                <span className="grid size-6 place-items-center rounded-full bg-primary text-primary-foreground">
                    <Plus aria-hidden className="size-4" />
                </span>
                <span className="h-0.5 flex-1 rounded-full bg-primary" />
            </button>
        );
    };

    /** Viền quanh một phần của tờ đơn. Lề âm nên tờ đơn không giãn ra. */
    const frame = (
        id: string,
        label: string,
        body: ReactNode,
        nested = false,
    ) => (
        <div
            // Bảng đang chọn có nút tiêu đề cột bên trong, nên không còn là một nút.
            role={nested ? undefined : "button"}
            tabIndex={nested ? undefined : 0}
            aria-label={nested ? undefined : label}
            onClick={(event) => {
                event.stopPropagation();
                select(id);
                // Bấm lại đúng ô đang chọn vẫn đưa con trỏ về tên ô.
                if (id === selected && isWide())
                    requestAnimationFrame(() =>
                        panel.current
                            ?.querySelector<HTMLElement>("[data-name]")
                            ?.focus({ preventScroll: true }),
                    );
            }}
            onKeyDown={(event) => {
                if (
                    event.target !== event.currentTarget ||
                    (event.key !== "Enter" && event.key !== " ")
                )
                    return;
                event.preventDefault();
                select(id);
            }}
            className={cn(
                "-m-2 cursor-pointer rounded-panel p-2 ring-1 ring-transparent",
                id === selected ? "ring-2 ring-primary" : "hover:ring-control",
            )}
        >
            {body}
        </div>
    );

    const look = draft;
    const named = fields.map(shown);
    /** Người gửi điền thử và người duyệt cùng thấy một người gửi, một bộ câu trả lời. */
    const by = senders[0]!;
    const answers = { ...exampleOf(named, {}, draft.sample), ...typed };
    /** Hàng ô ký cuối đơn, theo sơ đồ duyệt hiện tại. */
    const signs = signsOf(
        stepsOf(
            run(
                draft.flow,
                {
                    sender: by,
                    amount: amountOf(fields, answers),
                    choices: answers,
                    over: overBudget(fields, answers),
                    top: draft.top,
                },
                fields,
            ),
            by,
        ),
    );
    return (
        <div
            onKeyDown={(event) => {
                if (event.key === "Escape" && !drag) select(undefined);
            }}
            className="flex flex-1 flex-col"
        >
            <div className="sticky top-0 z-4 -mx-(--page-pad) mb-2 flex flex-wrap items-center gap-2 bg-background px-(--page-pad) py-2 shell:top-(--header-height)">
                <Segments
                    label="Cách xem đơn"
                    value={view}
                    options={views}
                    onChange={(next) => {
                        setView(next);
                        setTried(false);
                        setPlace(undefined);
                        setOpen(false);
                    }}
                    className="[&_button]:px-1.5 [&_button]:text-xs shell:[&_button]:px-3 shell:[&_button]:text-sm"
                />
                <p
                    role="status"
                    className="hidden min-w-0 text-sm text-ink-secondary split:block"
                >
                    {view === "edit"
                        ? "Bấm vào ô nào thì sửa ô đó."
                        : view === "approver"
                          ? "Đúng tờ đơn ở Điền thử, chỉ không sửa được."
                          : "Có sẵn dữ liệu ví dụ, sửa được. Không gửi, không lưu."}
                </p>
                <Button
                    variant="outline"
                    className="ms-auto shell:pointer-fine:min-h-9"
                    aria-label="Hoàn tác"
                    title="Bỏ thao tác vừa làm"
                    disabled={!canUndo}
                    onClick={() => {
                        setRemoved(undefined);
                        onUndo();
                    }}
                >
                    <Undo2 aria-hidden />
                    <span className="hidden shell:inline">Hoàn tác</span>
                </Button>
            </div>
            <div
                className={cn(
                    "mb-5 grid items-start gap-5",
                    view === "edit" &&
                        "split:grid-cols-[minmax(0,1fr)_21.25rem]",
                )}
            >
                {view === "edit" ? (
                    <div
                        ref={sheet}
                        className={cn(
                            "min-w-0",
                            drag && "select-none",
                            // Chừa chỗ để ô đang sửa cuộn lên trên khung trượt.
                            open && "pb-[60dvh] split:pb-0",
                        )}
                    >
                        <Paper
                            look={look}
                            fields={fields}
                            typed={{}}
                            by={by}
                            signs={signs}
                            onSave={() => undefined}
                            onSend={() => undefined}
                            onBlank={() => select(undefined)}
                            wrapHead={(head) =>
                                frame("head", "Sửa phần đầu tờ đơn", head)
                            }
                            wrapSigns={(foot) =>
                                frame("signs", "Chọn cách ký", foot)
                            }
                            table={
                                field?.kind === "TABLE"
                                    ? {
                                          id: field.id,
                                          column,
                                          onColumn: (id) => {
                                              setColumn(id);
                                              setTab("info");
                                              setOpen(true);
                                          },
                                      }
                                    : undefined
                            }
                            wrap={(one, index, body) => {
                                const when = showWhenText(
                                    one as FormField,
                                    fields as FormField[],
                                );
                                return (
                                    <div
                                        className={cn(
                                            drag?.source.id === one.id &&
                                                "opacity-40",
                                        )}
                                    >
                                        {mark(
                                            index,
                                            isHalf(one),
                                        )}
                                        {frame(
                                            one.id,
                                            `Sửa ô ${one.label.trim() || `thứ ${index + 1}`}`,
                                            body,
                                            one.id === selected &&
                                                one.kind === "TABLE",
                                        )}
                                        {when && (
                                            <span className="pointer-events-none absolute end-0 -top-2 z-1 hidden max-w-[70%] truncate rounded-control bg-ink px-2 py-0.5 text-xs text-surface group-hover/item:block">
                                                {when}
                                            </span>
                                        )}
                                        <span
                                            {...handle({
                                                id: one.id,
                                                label: one.label,
                                            })}
                                            onClick={(event) =>
                                                event.stopPropagation()
                                            }
                                            title="Giữ và kéo để đổi chỗ"
                                            className={cn(
                                                "absolute top-0 -start-6 z-1 hidden h-8 w-4 cursor-grab touch-none place-items-center text-ink-muted group-hover/item:opacity-100 active:cursor-grabbing @lg:grid",
                                                one.id !== selected &&
                                                    "opacity-0",
                                            )}
                                        >
                                            <GripVertical
                                                aria-hidden
                                                className="size-4"
                                            />
                                        </span>
                                    </div>
                                );
                            }}
                            end={
                                fields.length > 0 && (
                                    <div className="absolute inset-x-0 bottom-0">
                                        {mark(fields.length, false, true)}
                                    </div>
                                )
                            }
                            empty={
                                <div
                                    className={cn(
                                        "grid min-h-40 place-items-center rounded-panel border-2 border-dashed border-control p-4 text-center text-sm text-ink-secondary",
                                        drag?.to === 0 &&
                                            "border-primary bg-selected",
                                    )}
                                >
                                    <span className="hidden split:block">
                                        Chọn một kiểu ở bên phải để thêm ô đầu
                                        tiên.
                                    </span>
                                    <span className="split:hidden">
                                        Bấm Thêm ô ở dưới để thêm ô đầu tiên.
                                    </span>
                                </div>
                            }
                        />
                    </div>
                ) : view === "approver" ? (
                    <Paper
                        read
                        look={look}
                        {...veiled(askedOf(named, answers), answers)}
                        balance={approverSees(by)}
                        by={by}
                        code={exampleCode}
                        signs={submitted(signs)}
                    />
                ) : (
                    <div className="grid min-w-0 gap-3">
                        {tried && (
                            <p
                                role="status"
                                className="mx-auto w-full max-w-3xl rounded-control bg-info-soft p-3 text-sm text-info"
                            >
                                Đây là điền thử, đơn không gửi đi đâu.
                            </p>
                        )}
                        <Paper
                            look={look}
                            className={view === "phone" ? "max-w-90" : undefined}
                            fields={askedOf(named, answers)}
                            typed={answers}
                            by={by}
                            signs={signs}
                            onType={(key, value) =>
                                onTyped(typing(fields, key, value, answers))
                            }
                            onSave={() => setTried(true)}
                            onSend={() => {
                                setTried(true);
                                window.scrollTo(0, 0);
                            }}
                        />
                    </div>
                )}
                {view === "edit" && (
                    <aside
                        ref={panel}
                        aria-label="Bảng soạn ô"
                        className={cn(
                            "fixed inset-x-0 bottom-0 z-(--layer-toast) max-h-[60dvh] flex-col rounded-t-overlay border border-border bg-surface pb-(--safe-bottom) shadow-layer transition-transform starting:translate-y-full",
                            "split:sticky split:inset-x-auto split:top-[calc(var(--header-height)+3.75rem)] split:bottom-auto split:z-1 split:flex split:h-(--room) split:max-h-none split:rounded-panel split:pb-0 split:shadow-none split:starting:translate-y-0",
                            open ? "flex" : "hidden",
                            place !== undefined && "border-primary",
                        )}
                    >
                        <div className="flex border-b border-border px-1">
                            <div role="tablist" className="flex flex-1">
                                {(
                                    [
                                        ["add", "Thêm ô"],
                                        ["info", "Thông tin ô"],
                                    ] as const
                                ).map(([value, label]) => (
                                    <button
                                        key={value}
                                        type="button"
                                        role="tab"
                                        aria-selected={tab === value}
                                        onClick={() => setTab(value)}
                                        className="min-h-11 flex-1 border-b-2 border-transparent text-sm font-semibold text-ink-secondary aria-selected:border-primary aria-selected:text-primary"
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>
                            <IconButton
                                label="Đóng bảng"
                                className="split:hidden"
                                onClick={() => setOpen(false)}
                            >
                                <X aria-hidden />
                            </IconButton>
                        </div>
                        {tab === "add" ? (
                            <div className="min-h-0 flex-1 overflow-y-auto">
                                <AddTab
                                    where={where}
                                    full={full}
                                    removed={removed}
                                    onUndo={() => {
                                        setRemoved(undefined);
                                        onUndo();
                                    }}
                                    handle={handle}
                                    wasDrag={wasDrag}
                                    onAdd={(added) => add(added)}
                                />
                            </div>
                        ) : selected === "head" ? (
                            <HeadTab
                                draft={draft}
                                onChange={onChange}
                                preview={
                                    <HeadPreview
                                        look={look}
                                        by={by}
                                        signs={signs}
                                    />
                                }
                            />
                        ) : selected === "signs" ? (
                            <SignTab draft={draft} onChange={onChange} />
                        ) : field && columnAt >= 0 ? (
                            <ColumnTab
                                key={column}
                                table={field}
                                index={columnAt}
                                onColumn={setColumn}
                                onFocusNext={focusNext}
                                onChange={(next, tag) =>
                                    change(replaceAt(fields, current, next), tag)
                                }
                            />
                        ) : field ? (
                            <FieldTab
                                key={field.id}
                                field={field}
                                fields={fields}
                                first={!current}
                                last={current === fields.length - 1}
                                onFocusNext={focusNext}
                                onColumn={setColumn}
                                onChange={(next, tag) =>
                                    change(replaceAt(fields, current, next), tag)
                                }
                                onSplit={([first = "", ...rest]) => {
                                    const own = field.label.trim()
                                        ? field
                                        : ofKind(field, guessKind(first));
                                    change(
                                        [
                                            ...fields.slice(0, current),
                                            { ...own, label: first },
                                            ...rest.map(fieldFrom),
                                            ...fields.slice(current + 1),
                                        ].slice(0, maxFields),
                                    );
                                }}
                                onMove={(by) => {
                                    change(
                                        moveTo(fields, current, current + by),
                                    );
                                    requestAnimationFrame(() =>
                                        sheet.current
                                            ?.querySelector(
                                                `[data-item="${field.id}"]`,
                                            )
                                            ?.scrollIntoView({
                                                block: "nearest",
                                            }),
                                    );
                                }}
                                onCopy={() => {
                                    if (full) return;
                                    const copy = duplicate(field);
                                    change(insertAt(fields, current + 1, copy));
                                    reveal.current = true;
                                    select(copy.id);
                                }}
                                onRemove={() => {
                                    change(replaceAt(fields, current));
                                    select(undefined);
                                    setRemoved(field.label.trim());
                                    // Trên màn hình hẹp vẫn thấy câu Đã xóa và nút Lấy lại.
                                    setOpen(true);
                                }}
                            />
                        ) : (
                            <p className="p-4 text-sm text-ink-secondary">
                                Bấm một ô trên tờ đơn để sửa ô đó. Bấm phần đầu
                                để sửa tên, Quốc hiệu, Kính gửi. Bấm hàng ô ký để
                                chọn cách ký.
                            </p>
                        )}
                    </aside>
                )}
            </div>
            {drag && (
                <div
                    aria-hidden
                    className="pointer-events-none fixed z-(--layer-toast) max-w-64 truncate rounded-control border border-primary bg-surface px-3 py-2 text-sm font-semibold shadow-layer"
                    style={{ top: drag.y + 12, left: drag.x + 12 }}
                >
                    {drag.source.label.trim() || "Chưa đặt tên"}
                </div>
            )}
            <Footer
                onBack={onBack}
                next="Tiếp: Ai duyệt"
                nextShort="Tiếp"
                onNext={onNext}
                note={`${fields.filter(isAsk).length} ô`}
            >
                {view === "edit" && (
                    <Button
                        variant="secondary"
                        className="px-3 split:hidden"
                        onClick={() => {
                            setTab("add");
                            setOpen(true);
                        }}
                    >
                        <Plus aria-hidden />
                        Thêm ô
                    </Button>
                )}
            </Footer>
        </div>
    );
}
