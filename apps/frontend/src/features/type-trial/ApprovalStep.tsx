import { useEffect, useRef, useState, type ReactNode } from "react";
import {
    Building2,
    Check,
    ChevronDown,
    Clock,
    Coins,
    Copy,
    GripVertical,
    Plus,
    TriangleAlert,
    Undo2,
    UserCheck,
    UserRoundCheck,
    X,
    type LucideIcon,
} from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { Card, Segments } from "@/components/ui/display";
import { Checkbox, Input, Select } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { cn } from "@/lib/utils";
import {
    approvalEnd,
    branchOf,
    branchText,
    byAmount,
    canMove,
    change,
    changeBranch,
    copyNode,
    insert,
    listOf,
    locate,
    move,
    newNode,
    nodeName,
    nodeWho,
    priceOf,
    quick,
    remove,
    rulesOf,
    run,
    runText,
    whenText,
    withWho,
    type FlowNode,
    type NodeAct,
    type Way,
    type Who,
} from "../sketch/flow";
import { ActTile, Tile, TypeTile, type Color } from "../sketch/palette";
import { person } from "../sketch/people";
import { amountOf, hasAmount, hasBudget, nameOf } from "../sketch/sheet";
import {
    AddStepTab,
    BranchTab,
    dotted,
    ForkTab,
    personHint,
    StepTab,
} from "./FlowPanel";
import { FlowList, namesOf } from "./FlowList";
import { Footer } from "./layout";
import {
    fieldFrom,
    flowLike,
    inUse,
    senders,
    ways,
    type Draft,
} from "./trial";
import { useGapDrag } from "./useGapDrag";

const looks: Record<Way, { icon: LucideIcon; color: Color }> = {
    manager: { icon: UserCheck, color: "indigo" },
    head: { icon: Building2, color: "sky" },
    money: { icon: Coins, color: "teal" },
    person: { icon: UserRoundCheck, color: "violet" },
    like: { icon: Copy, color: "pink" },
};
const isWide = () => window.matchMedia("(min-width: 73.75rem)").matches;

export function ApprovalStep({
    draft,
    onChange,
    selected,
    onSelect,
    canUndo,
    onUndo,
    onBack,
    onNext,
}: {
    draft: Draft;
    onChange: (change: Partial<Draft>, tag?: string) => void;
    /** Mã bước hoặc mã nhánh đang chọn. */
    selected?: string;
    onSelect: (id?: string) => void;
    canUndo: boolean;
    onUndo: () => void;
    onBack: () => void;
    onNext: () => void;
}) {
    const { flow, fields } = draft;
    const [sender, setSender] = useState(senders[0]!);
    const [amount, setAmount] = useState(() =>
        dotted(String(amountOf(fields, draft.sample ?? {}) || 6_000_000)),
    );
    const [choices, setChoices] = useState<Record<string, string>>({});
    const [over, setOver] = useState(false);
    const [tab, setTab] = useState<"add" | "info">(selected ? "info" : "add");
    /** Nhánh và bước trong nhánh chỉ có trên sơ đồ. */
    const onlyChart = (id?: string) => {
        const spot = id ? locate(flow, id) : undefined;
        return Boolean(
            id && (!spot || spot.key || spot.node.act === "fork"),
        );
    };
    const [mode, setMode] = useState<"list" | "chart">(
        onlyChart(selected) ? "chart" : "list",
    );
    const listed = mode === "list";
    const [ready, setReady] = useState(false);
    const [open, setOpen] = useState(Boolean(selected));
    /** Khe đang chờ bước mới: mã nhánh và vị trí. */
    const [place, setPlace] = useState<{ key: string; index: number }>();
    /** Vừa xóa một bước, hoặc lời nhắc sau khi chọn đích danh một người. */
    const [notice, setNotice] = useState<{ text: string; undo?: boolean }>();
    /** Cách điền nhanh đang chờ xác nhận. */
    const [asking, setAsking] = useState<Way>();
    const chart = useRef<HTMLDivElement>(null);
    const panel = useRef<HTMLElement>(null);

    const at = selected ? locate(flow, selected) : undefined;
    const branched = selected ? branchOf(flow, selected) : undefined;
    const rules = rulesOf(flow);
    const used = fields.filter((field) =>
        rules.some((rule) => rule.by === "option" && rule.field === field.id),
    );
    const withMoney = hasAmount(fields) || byAmount(flow);
    /** Có bước xét vượt ngân sách thì mới cho thử trường hợp đó. */
    const byOver = hasBudget(fields) && rulesOf(flow).some((one) => one.over);
    const test = {
        over: byOver && over,
        sender,
        top: draft.top,
        amount: withMoney ? (priceOf(amount) ?? 0) : 0,
        choices: Object.fromEntries(
            used.map(({ id, options }) => [
                id,
                choices[id] ?? options?.[0]?.id ?? "",
            ]),
        ),
    };
    const result = run(flow, test, fields);

    function put(next: FlowNode[], tag?: string) {
        setNotice(undefined);
        onChange({ flow: next, touched: true }, tag);
    }
    function select(id?: string) {
        onSelect(id);
        setPlace(undefined);
        setNotice(undefined);
        setTab(id ? "info" : "add");
        setOpen(Boolean(id));
    }
    const { drag, handle, wasDrag } = useGapDrag(chart, (piece, key, index) => {
        if (piece.id) return put(move(flow, piece.id, key, index));
        add(piece.act, key, index);
    });
    function add(act: NodeAct, key: string, index: number) {
        const node = newNode(act);
        put(insert(flow, node, key, index));
        select(node.id);
    }
    /** Thêm từ danh sách: chọn người xong là có bước. */
    function addWho(
        act: NodeAct,
        index: number,
        who: Who,
        need?: FlowNode["mode"],
    ) {
        const blank = newNode(act);
        const node = { ...blank, ...withWho(blank, who, need) };
        put(insert(flow, node, "", index));
        select(node.id);
        // Màn hình hẹp: chỉ mở bảng khi còn phải điền thêm.
        setOpen(act === "work" || who.kind === "pick");
        if (who.kind === "person") setNotice({ text: personHint });
    }
    const addAmount = () =>
        onChange({ fields: [...fields, fieldFrom("Số tiền")] });
    function view(next: "list" | "chart") {
        setMode(next);
        if (next === "list" && onlyChart(selected)) select(undefined);
        setPlace(undefined);
    }
    function undo() {
        setNotice(undefined);
        onUndo();
    }
    function fill(way: Way, like = "") {
        const next = way === "like" ? flowLike(like) : quick(way);
        setAsking(undefined);
        setReady(false);
        setMode("list");
        onChange({ flow: next, way, touched: false });
        // Một người cụ thể thì việc còn lại là chọn người đó.
        select(way === "person" ? next[0]?.id : undefined);
    }

    useEffect(() => {
        if (!selected) return;
        const card = chart.current?.querySelector(`[data-step="${selected}"]`);
        card?.scrollIntoView({
            block: isWide() ? "nearest" : "start",
            inline: "nearest",
        });
    }, [selected, mode]);
    useEffect(() => {
        // Bảng bên phải luôn vừa khoảng trống phía trên thanh dưới.
        const fit = () => {
            const box = panel.current;
            box?.style.setProperty(
                "--room",
                `${Math.max(280, window.innerHeight - box.getBoundingClientRect().top - 84)}px`,
            );
        };
        fit();
        window.addEventListener("scroll", fit, { passive: true });
        window.addEventListener("resize", fit);
        return () => {
            window.removeEventListener("scroll", fit);
            window.removeEventListener("resize", fit);
        };
    }, []);

    const spot =
        place ??
        (branched
            ? {
                  key: branched.branch.id,
                  index: branched.branch.steps.length,
              }
            : at
              ? { key: at.key, index: at.index + 1 }
              : { key: "", index: flow.length });
    const before = listOf(flow, spot.key)[spot.index - 1];
    const inBranch = spot.key ? branchOf(flow, spot.key)?.branch : undefined;
    const inside = inBranch
        ? `trong nhánh “${inBranch.name || "chưa đặt tên"}”`
        : "";
    const where = before
        ? `Bước mới sẽ nằm ${inside && `${inside}, `}sau “${nodeName(before)}”.`
        : inBranch
          ? `Bước mới sẽ nằm ${inside}.`
          : "Bước mới sẽ nằm ngay sau khi gửi đơn.";

    /** Khe giữa hai bước: đường nối, dấu + và chỗ thả. */
    const gap = (key: string, index: number, lit: boolean) => {
        const name = `${key}|${index}`;
        const chosen =
            drag?.to === name ||
            (!drag && place?.key === key && place.index === index);
        const list = listOf(flow, key);
        return (
            <div data-gap={name} className="relative flex h-10 justify-center">
                <span
                    aria-hidden
                    className={cn(
                        "absolute inset-y-0 w-0.5",
                        lit ? "bg-primary" : "bg-control",
                    )}
                />
                {chosen ? (
                    <span className="z-1 self-center rounded-full bg-primary px-3 text-xs leading-6 font-semibold text-primary-foreground">
                        {drag ? "Thả vào đây" : "Bước mới vào đây"}
                    </span>
                ) : (
                    !drag && (
                        <button
                            type="button"
                            aria-label={
                                index
                                    ? `Thêm bước sau ${nodeName(list[index - 1]!)}`
                                    : "Thêm bước ở đầu"
                            }
                            title="Thêm bước ở đây"
                            onClick={() => {
                                select(undefined);
                                setPlace({ key, index });
                                setOpen(true);
                            }}
                            className="z-1 grid size-6 cursor-pointer place-items-center self-center rounded-full border border-control bg-surface text-ink-secondary hover:border-primary hover:bg-primary hover:text-primary-foreground focus-visible:border-primary"
                        >
                            <Plus aria-hidden className="size-4" />
                        </button>
                    )
                )}
            </div>
        );
    };

    const card = (node: FlowNode, lit: boolean, fork = false) => {
        const stop = result.stops.find((one) => one.node.id === node.id);
        const real = stop ? namesOf(stop) : "";
        // Chọn đích danh một người thì tên đã có sẵn, không ghi lại lần nữa.
        const same = real === nodeWho(node);
        const passed = lit && !stop?.skipped;
        return (
            <button
                type="button"
                data-step={node.id}
                aria-pressed={node.id === selected}
                {...handle({
                    id: node.id,
                    act: node.act,
                    label: nodeName(node),
                })}
                onClick={() => {
                    if (!wasDrag()) select(node.id);
                }}
                className={cn(
                    "group mx-auto flex w-full max-w-80 cursor-pointer items-start gap-2.5 rounded-panel border bg-surface p-2.5 text-start text-sm select-none hover:border-primary aria-pressed:ring-2 aria-pressed:ring-primary",
                    passed ? "border-primary" : "border-border",
                    !lit && "opacity-55",
                    drag?.piece.id === node.id && "opacity-40",
                )}
            >
                <ActTile act={node.act} size="small" />
                <span className="grid min-w-0 flex-1 gap-0.5">
                    <span className="font-semibold break-words">
                        {nodeName(node)}
                    </span>
                    {node.when && (
                        <span
                            className={cn(
                                "font-semibold break-words",
                                whenText(node.when, fields) ===
                                    "Chưa đặt điều kiện"
                                    ? "text-error"
                                    : "text-warning",
                            )}
                        >
                            {whenText(node.when, fields)}
                        </span>
                    )}
                    {!fork && (
                        <>
                            {!(passed && same) && (
                                <span className="break-words text-ink-secondary">
                                    {nodeWho(node)}
                                </span>
                            )}
                            {passed && real && (
                                <span className="font-semibold break-words text-primary">
                                    {real}
                                </span>
                            )}
                            {stop &&
                                Object.values(stop.moved).map((why) => (
                                    <span
                                        key={why}
                                        className="break-words text-ink-secondary"
                                    >
                                        {why}
                                    </span>
                                ))}
                            {stop?.skipped && (
                                <span className="text-ink-secondary">
                                    {stop.skipped}
                                </span>
                            )}
                            {stop?.problem && (
                                <span className="flex items-start gap-1 text-error">
                                    <TriangleAlert
                                        aria-hidden
                                        className="mt-0.5 size-3.5 shrink-0"
                                    />
                                    {stop.problem}
                                </span>
                            )}
                            {node.act !== "tell" && (
                                <span className="flex items-center gap-1 text-xs text-ink-secondary">
                                    <Clock aria-hidden className="size-3.5" />
                                    {Number(node.days)
                                        ? `${node.days} ngày làm việc`
                                        : "Chưa đặt thời hạn"}
                                </span>
                            )}
                        </>
                    )}
                </span>
                <GripVertical
                    aria-hidden
                    className="hidden size-4 shrink-0 text-ink-muted opacity-0 group-hover:opacity-100 split:block"
                />
            </button>
        );
    };

    const steps = (key: string, lit: boolean): ReactNode => {
        const list = listOf(flow, key);
        return (
            <>
                {gap(key, 0, lit)}
                {list.map((node, index) => (
                    <div key={node.id}>
                        {card(node, lit, node.act === "fork")}
                        {node.act === "fork" && branches(node)}
                        {gap(key, index + 1, lit)}
                    </div>
                ))}
            </>
        );
    };
    const branches = (node: FlowNode) => (
        <div className="overflow-x-auto px-0.5 pb-1">
            <span aria-hidden className="mx-auto block h-3 w-0.5 bg-control" />
            <div
                className="grid border-y-2 border-control"
                style={{
                    gridTemplateColumns: `repeat(${node.branches.length}, minmax(11rem, 1fr))`,
                }}
            >
                {node.branches.map((branch) => {
                    const lit = result.branches.includes(branch.id);
                    return (
                        <div
                            key={branch.id}
                            className="flex min-w-0 flex-col px-1.5"
                        >
                            <span
                                aria-hidden
                                className={cn(
                                    "mx-auto h-3 w-0.5",
                                    lit ? "bg-primary" : "bg-control",
                                )}
                            />
                            <button
                                type="button"
                                data-step={branch.id}
                                aria-pressed={branch.id === selected}
                                onClick={() => select(branch.id)}
                                className={cn(
                                    "cursor-pointer rounded-control border bg-surface-muted px-2.5 py-1.5 text-center text-sm hover:border-primary aria-pressed:ring-2 aria-pressed:ring-primary",
                                    lit
                                        ? "border-primary"
                                        : "border-border opacity-70",
                                )}
                            >
                                <span className="block font-semibold break-words">
                                    {branch.name.trim() || "Chưa đặt tên"}
                                    {lit && (
                                        <Check
                                            aria-label="đơn đi nhánh này"
                                            className="ms-1 inline size-4 text-primary"
                                        />
                                    )}
                                </span>
                                <span className="text-xs break-words text-ink-secondary">
                                    {branch.by === "rest"
                                        ? "Mọi đơn khác"
                                        : branchText(branch, fields) ||
                                          "Chưa có điều kiện"}
                                </span>
                            </button>
                            {steps(branch.id, lit)}
                            <span
                                aria-hidden
                                className={cn(
                                    "mx-auto w-0.5 flex-1",
                                    lit ? "bg-primary" : "bg-control",
                                )}
                            />
                        </div>
                    );
                })}
            </div>
            <span className="mx-auto block w-fit text-xs text-ink-secondary">
                Nhập lại một đường
            </span>
        </div>
    );
    const end = (text: string, act?: "send") => (
        <p className="mx-auto flex w-fit max-w-full items-center gap-2 rounded-full border border-border bg-surface-muted px-3 py-1.5 text-sm font-semibold">
            {act ? (
                <ActTile act={act} />
            ) : (
                <Tile icon={Check} color="slate" size="tiny" />
            )}
            <span className="min-w-0 break-words">{text}</span>
        </p>
    );

    const wide = "w-auto shell:min-h-8 shell:py-0.5";
    const showWays = ready || !flow.length;
    return (
        <div
            className="flex flex-1 flex-col"
            onKeyDown={(event) => {
                if (event.key === "Escape" && !drag && !asking)
                    select(undefined);
            }}
        >
            <Card className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-1 text-sm">
                <span className="font-semibold">Thử đường đi</span>
                <label className="flex items-center gap-2 text-ink-secondary">
                    Người gửi
                    <Select
                        className={cn(wide, byOver ? "max-w-32" : "max-w-44")}
                        value={sender}
                        onChange={(event) => setSender(event.target.value)}
                    >
                        {senders.map((id) => (
                            <option key={id} value={id}>
                                {person(id).name}
                                {`, ${person(id).dept ?? "chưa có phòng ban"}`}
                            </option>
                        ))}
                    </Select>
                </label>
                {withMoney && (
                    <label className="flex items-center gap-2 text-ink-secondary">
                        Số tiền
                        <Input
                            className={cn(wide, "max-w-32 text-end")}
                            inputMode="numeric"
                            value={amount}
                            onChange={(event) =>
                                setAmount(dotted(event.target.value))
                            }
                        />
                    </label>
                )}
                {byOver && (
                    <Checkbox
                        label="Vượt ngân sách"
                        checked={over}
                        onChange={(event) => setOver(event.target.checked)}
                    />
                )}
                {used.map((field) => (
                    <label
                        key={field.id}
                        className="flex items-center gap-2 text-ink-secondary"
                    >
                        {nameOf(field)}
                        <Select
                            className={wide}
                            value={test.choices[field.id]}
                            onChange={(event) =>
                                setChoices((last) => ({
                                    ...last,
                                    [field.id]: event.target.value,
                                }))
                            }
                        >
                            {field.options?.map(({ id, label }) => (
                                <option key={id} value={id}>
                                    {label}
                                </option>
                            ))}
                        </Select>
                    </label>
                ))}
                <b role="status" className="text-primary">
                    {runText(result)}
                </b>
                <Button
                    variant="outline"
                    size="small"
                    className="ms-auto"
                    title="Bỏ thao tác vừa làm"
                    disabled={!canUndo}
                    onClick={undo}
                >
                    <Undo2 aria-hidden />
                    Hoàn tác
                </Button>
            </Card>
            <div className="mb-5 grid items-start gap-5 split:grid-cols-[minmax(0,1fr)_21.25rem]">
                <div
                    ref={chart}
                    onClick={(event) => {
                        if (
                            !listed &&
                            !(event.target as Element).closest("button")
                        )
                            select(undefined);
                    }}
                    className={cn(
                        "min-w-0 rounded-panel border border-border bg-surface p-3",
                        drag && "select-none",
                        open && "pb-[60dvh] split:pb-3",
                    )}
                >
                    <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                        <Segments
                            label="Xem tuyến duyệt dạng"
                            value={mode}
                            options={[
                                { value: "list", label: "Danh sách" },
                                { value: "chart", label: "Sơ đồ" },
                            ]}
                            onChange={view}
                        />
                        <Button
                            variant="outline"
                            size="small"
                            aria-expanded={showWays}
                            disabled={!flow.length}
                            onClick={() => setReady(!ready)}
                        >
                            Dùng tuyến có sẵn
                            <ChevronDown
                                aria-hidden
                                className={cn(showWays && "rotate-180")}
                            />
                        </Button>
                    </div>
                    {notice?.undo && (
                        <Removed text={notice.text} onUndo={undo} />
                    )}
                    {showWays && (
                        <div
                            role="group"
                            aria-label="Dùng tuyến có sẵn"
                            className="mb-3 grid gap-2 rounded-control bg-surface-muted p-2 sm:grid-cols-2"
                        >
                            {ways.map(({ way, title, about }) => (
                                <button
                                    key={way}
                                    type="button"
                                    aria-pressed={
                                        draft.way === way && !draft.touched
                                    }
                                    onClick={() =>
                                        way === "like" ||
                                        (draft.touched && flow.length > 0)
                                            ? setAsking(way)
                                            : fill(way)
                                    }
                                    className="flex min-h-11 items-center gap-2 rounded-control border border-control bg-surface px-2.5 py-1.5 text-start text-sm hover:border-primary aria-pressed:border-primary aria-pressed:bg-selected"
                                >
                                    <Tile {...looks[way]} size="tiny" />
                                    <span className="min-w-0">
                                        <b className="block">{title}</b>
                                        <span className="text-ink-secondary">
                                            {about}
                                        </span>
                                    </span>
                                </button>
                            ))}
                        </div>
                    )}
                    {listed ? (
                        <FlowList
                            flow={flow}
                            fields={fields}
                            result={result}
                            selected={selected}
                            dragged={drag?.piece.id}
                            target={drag?.to}
                            handle={handle}
                            wasDrag={wasDrag}
                            onSelect={select}
                            onOpenChart={(id) => {
                                setMode("chart");
                                select(id);
                            }}
                            onAdd={addWho}
                            onFork={() => {
                                setMode("chart");
                                add("fork", "", approvalEnd(flow));
                            }}
                            onChange={(id, next, tag) =>
                                put(change(flow, id, next), tag && `${id}:${tag}`)
                            }
                            onMove={(id, by) => put(step(flow, id, by))}
                            onAddAmount={addAmount}
                        />
                    ) : (
                        <>
                            {end(`${person(sender).name} gửi đơn`, "send")}
                            {steps("", true)}
                            {end("Hoàn thành")}
                        </>
                    )}
                    {notice && !notice.undo && (
                        <p
                            role="status"
                            // Bảng bên phải đã ghi câu này.
                            className="mt-3 rounded-control bg-surface-muted px-3 py-2 text-sm split:hidden"
                        >
                            {notice.text}
                        </p>
                    )}
                </div>
                <aside
                    ref={panel}
                    aria-label="Bảng sửa bước"
                    className={cn(
                        "fixed inset-x-0 bottom-0 z-(--layer-toast) max-h-[60dvh] transition-transform duration-200 starting:max-split:translate-y-full motion-reduce:transition-none flex-col rounded-t-overlay border border-border bg-surface pb-(--safe-bottom) shadow-layer",
                        "split:sticky split:inset-x-auto split:top-[calc(var(--header-height)+1rem)] split:bottom-auto split:z-1 split:flex split:h-(--room) split:max-h-none split:rounded-panel split:pb-0 split:shadow-none",
                        open ? "flex" : "hidden",
                        place && "border-primary",
                    )}
                >
                    <div className="flex items-center border-b border-border px-1">
                        {listed ? (
                            <h2 className="min-h-11 flex-1 px-2 py-3 text-sm font-semibold">
                                Thông tin bước
                            </h2>
                        ) : (
                        <div role="tablist" className="flex flex-1">
                            {(
                                [
                                    ["add", "Thêm bước"],
                                    ["info", "Thông tin bước"],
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
                        )}
                        <IconButton
                            label="Đóng bảng"
                            className="split:hidden"
                            onClick={() => setOpen(false)}
                        >
                            <X aria-hidden />
                        </IconButton>
                    </div>
                    {tab === "add" && !listed ? (
                        <AddStepTab
                            where={where}
                            inBranch={Boolean(spot.key)}
                            handle={handle}
                            wasDrag={wasDrag}
                            onAdd={(act) => add(act, spot.key, spot.index)}
                        />
                    ) : branched ? (
                        <BranchTab
                            key={selected}
                            {...branched}
                            fields={fields}
                            onChange={(next, tag) =>
                                put(
                                    changeBranch(
                                        flow,
                                        branched.branch.id,
                                        next,
                                    ),
                                    tag && `${selected}:${tag}`,
                                )
                            }
                            onFork={(next) =>
                                put(
                                    change(flow, branched.fork.id, {
                                        branches: next,
                                    }),
                                )
                            }
                            onBack={() => select(branched.fork.id)}
                            onAddAmount={addAmount}
                            onAddStep={() =>
                                add("approve", spot.key, spot.index)
                            }
                        />
                    ) : at ? (
                        <NodeTab
                            key={selected}
                            at={at}
                            draft={draft}
                            put={put}
                            onSelect={select}
                            onAddAmount={addAmount}
                            onRemoved={(name) => {
                                select(undefined);
                                setNotice({
                                    text: `Đã xóa “${name}”.`,
                                    undo: true,
                                });
                            }}
                        />
                    ) : (
                        <p className="p-4 text-sm text-ink-secondary">
                            {listed
                                ? "Bấm một bước trong danh sách để xem và sửa đủ thông tin."
                                : "Bấm một bước hoặc một nhánh trên sơ đồ để sửa."}
                        </p>
                    )}
                </aside>
            </div>
            {drag && (
                <div
                    aria-hidden
                    className="pointer-events-none fixed z-(--layer-toast) max-w-64 truncate rounded-control border border-primary bg-surface px-3 py-2 text-sm font-semibold shadow-layer"
                    style={{ top: drag.y + 12, left: drag.x + 12 }}
                >
                    {drag.piece.label}
                </div>
            )}
            <Dialog
                shown={asking !== undefined}
                onDismiss={() => setAsking(undefined)}
                title={
                    asking === "like"
                        ? "Duyệt giống loại đơn nào?"
                        : "Thay tuyến đã sửa?"
                }
                description={
                    draft.touched
                        ? "Tuyến duyệt bạn đã sửa sẽ được thay. Bấm Hoàn tác nếu muốn lấy lại."
                        : "Tuyến hiện tại sẽ được thay bằng cách duyệt của loại đơn bạn chọn."
                }
                actions={(close) => (
                    <>
                        <Button variant="outline" onClick={close}>
                            Giữ tuyến hiện tại
                        </Button>
                        {asking !== "like" && (
                            <Button onClick={() => asking && fill(asking)}>
                                Thay tuyến
                            </Button>
                        )}
                    </>
                )}
            >
                {asking === "like" && (
                    <ul className="grid gap-2">
                        {inUse().map((source) => (
                            <li key={source.key}>
                                <button
                                    type="button"
                                    onClick={() => fill("like", source.key)}
                                    className="flex min-h-12 w-full items-center gap-3 rounded-control border border-border p-2 text-start text-sm font-semibold hover:border-primary"
                                >
                                    <TypeTile icon={source.icon} category={source.category} color={source.color} size="small" />
                                    {source.name}
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </Dialog>
            <Footer
                onBack={onBack}
                next="Tiếp: Xem lại"
                nextShort="Tiếp"
                onNext={onNext}
            >
                {!listed && (
                    <Button
                        variant="secondary"
                        className="px-3 split:hidden"
                        onClick={() => {
                            setTab("add");
                            setOpen(true);
                        }}
                    >
                        <Plus aria-hidden />
                        Thêm bước
                    </Button>
                )}
            </Footer>
        </div>
    );
}

/** Vừa xóa một bước. Đứng trên danh sách, không che nút nào. */
function Removed({ text, onUndo }: { text: string; onUndo: () => void }) {
    const box = useRef<HTMLParagraphElement>(null);
    useEffect(() => {
        box.current?.scrollIntoView({ block: "nearest" });
    }, []);
    return (
        <p
            ref={box}
            role="status"
            className="my-2 flex scroll-mt-36 flex-wrap items-center justify-between gap-2 rounded-control bg-surface-muted px-3 py-1 text-sm"
        >
            <span className="min-w-0 flex-1 break-words">{text}</span>
            <Button variant="outline" size="small" onClick={onUndo}>
                <Undo2 aria-hidden />
                Lấy lại
            </Button>
        </p>
    );
}

function NodeTab({
    at: { key, index, node },
    draft: { flow, fields },
    put,
    onSelect,
    onRemoved,
    onAddAmount,
}: {
    onAddAmount: () => void;
    at: { key: string; index: number; node: FlowNode };
    draft: Draft;
    put: (next: FlowNode[], tag?: string) => void;
    onSelect: (id: string) => void;
    onRemoved: (name: string) => void;
}) {
    const list = listOf(flow, key);
    const shared = {
        node,
        fields,
        onChange: (next: Partial<FlowNode>, tag?: string) =>
            put(change(flow, node.id, next), tag && `${node.id}:${tag}`),
        onCopy: () => {
            const copy = copyNode(node);
            put(insert(flow, copy, key, index + 1));
            onSelect(copy.id);
        },
        onRemove: () => {
            put(remove(flow, node.id));
            onRemoved(nodeName(node));
        },
    };
    if (node.act === "fork") return <ForkTab {...shared} onOpen={onSelect} />;
    const can = canMove(list, index);
    return (
        <StepTab
            {...shared}
            onAddAmount={onAddAmount}
            first={!can.up}
            last={!can.down}
            onMove={(by) => put(step(flow, node.id, by))}
        />
    );
}
/** Chuyển một bước lên hoặc xuống một chỗ. */
function step(flow: FlowNode[], id: string, by: number) {
    const at = locate(flow, id);
    return at
        ? move(flow, id, at.key, by > 0 ? at.index + 2 : at.index - 1)
        : flow;
}
