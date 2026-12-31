// Tuyến duyệt dạng danh sách: mỗi bước một dòng, sửa điều kiện và thời hạn ngay tại chỗ.
import {
    useEffect,
    useRef,
    useState,
    type HTMLAttributes,
    type ReactNode,
} from "react";
import {
    ArrowDown,
    ArrowUp,
    ChevronRight,
    GitFork,
    GripVertical,
    Plus,
    TriangleAlert,
} from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import {
    approvalEnd,
    canMove,
    everyNode,
    nodeName,
    nodeWho,
    whenText,
    type FlowNode,
    type NodeAct,
    type Run,
    type Stop,
    type Who,
} from "../sketch/flow";
import { ActTile } from "../sketch/palette";
import { person } from "../sketch/people";
import type { SheetField } from "../sketch/sheet";
import type { Piece } from "./useGapDrag";
import { WhenEditor } from "./WhenEditor";
import { WhoSearch } from "./WhoSearch";

/** Người thật của một bước. Đông quá thì ghi vài người đầu. */
export function namesOf({ people, node }: Stop) {
    const names = people.map((id) => person(id).name);
    return names.length > 3
        ? `${names.slice(0, 2).join(", ")} và ${names.length - 2} người khác`
        : names.join(node.mode === "any" ? " hoặc " : ", ");
}
export const dayText = ({ days }: FlowNode) =>
    Number(days) ? `${Number(days)} ngày` : "Không hạn";
const asks = {
    approve: "Ai duyệt?",
    work: "Giao việc cho ai?",
    tell: "Báo cho ai?",
    fork: "",
};

export function FlowList({
    flow,
    fields,
    result,
    selected,
    dragged,
    target,
    handle,
    wasDrag,
    onSelect,
    onOpenChart,
    onAdd,
    onFork,
    onChange,
    onMove,
    onAddAmount,
}: {
    flow: FlowNode[];
    fields: SheetField[];
    result: Run;
    selected?: string;
    /** Mã bước đang kéo, và khe sẽ thả vào. */
    dragged?: string;
    target?: string;
    handle: (piece: Piece) => HTMLAttributes<HTMLElement>;
    wasDrag: () => boolean;
    onSelect: (id?: string) => void;
    /** Mở chỗ rẽ nhánh trong sơ đồ. */
    onOpenChart: (id: string) => void;
    onAdd: (
        act: NodeAct,
        index: number,
        who: Who,
        mode?: FlowNode["mode"],
    ) => void;
    onFork: () => void;
    onChange: (id: string, next: Partial<FlowNode>, tag?: string) => void;
    onMove: (id: string, by: number) => void;
    onAddAmount: () => void;
}) {
    const [adding, setAdding] = useState<{ act: NodeAct; index: number }>();
    const [editing, setEditing] = useState<{
        id: string;
        what: "when" | "days";
    }>();
    const split = approvalEnd(flow);
    const order = everyNode(flow).filter(({ act }) => act === "approve");

    const search = adding && (
        <div className="rounded-control border border-primary p-3">
            <WhoSearch
                key={`${adding.act}${adding.index}`}
                focus
                label={asks[adding.act]}
                askMode={adding.act === "approve"}
                sender={adding.act === "work"}
                onPick={(who, mode) => {
                    setAdding(undefined);
                    onAdd(adding.act, adding.index, who, mode);
                }}
                onCancel={() => setAdding(undefined)}
            />
        </div>
    );
    const start = (act: NodeAct, index: number) => {
        setEditing(undefined);
        setAdding({ act, index });
    };
    /** Khe giữa hai dòng: nút chèn và chỗ thả khi kéo. */
    const gap = (index: number, insert: boolean) => {
        const name = `|${index}`;
        if (adding?.act === "approve" && adding.index === index && insert)
            return <div className="py-1.5">{search}</div>;
        return (
            <div
                data-gap={name}
                className="relative h-1.5 pointer-coarse:h-6"
            >
                {target === name && (
                    <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-primary" />
                )}
                {insert && !dragged && (
                    <button
                        type="button"
                        aria-label={
                            index
                                ? `Chèn người duyệt sau ${nodeName(flow[index - 1]!)}`
                                : "Chèn người duyệt ở đầu"
                        }
                        title="Chèn người duyệt vào đây"
                        onClick={() => start("approve", index)}
                        className="absolute -start-2.5 top-1/2 z-1 grid size-5 -translate-y-1/2 place-items-center rounded-full border border-control bg-surface text-ink-secondary opacity-0 group-hover/list:opacity-100 hover:border-primary hover:bg-primary hover:text-primary-foreground focus-visible:opacity-100 pointer-coarse:start-1/2 pointer-coarse:size-6 pointer-coarse:-translate-x-1/2 pointer-coarse:opacity-100"
                    >
                        <Plus aria-hidden className="size-3.5" />
                    </button>
                )}
            </div>
        );
    };
    const row = (node: FlowNode, index: number) =>
        node.act === "fork" ? (
            <button
                type="button"
                data-step={node.id}
                onClick={() => onOpenChart(node.id)}
                className="flex min-h-12 w-full items-center gap-3 rounded-control border border-border bg-surface px-3 py-1.5 text-start text-sm hover:border-primary"
            >
                <GitFork
                    aria-hidden
                    className="size-4 shrink-0 text-ink-secondary"
                />
                <span className="min-w-0 flex-1 break-words">
                    <b>{nodeName(node)}</b>
                    <span className="block text-ink-secondary">
                        Rẽ {node.branches.length} nhánh:{" "}
                        {node.branches
                            .map(({ name }) => name.trim() || "chưa đặt tên")
                            .join(", ")}
                    </span>
                </span>
                <span className="shrink-0 font-semibold text-primary">
                    Mở sơ đồ
                </span>
                <ChevronRight aria-hidden className="size-4 text-ink-muted" />
            </button>
        ) : (
            <Row
                node={node}
                fields={fields}
                number={order.indexOf(node) + 1 || undefined}
                stop={result.stops.find((one) => one.node.id === node.id)}
                chosen={node.id === selected}
                faded={dragged === node.id}
                can={canMove(flow, index)}
                handle={handle({
                    id: node.id,
                    act: node.act,
                    label: nodeName(node),
                })}
                editing={editing?.id === node.id ? editing.what : undefined}
                onOpen={() => {
                    if (wasDrag()) return;
                    setEditing(undefined);
                    onSelect(node.id);
                }}
                onEdit={(what) => {
                    setAdding(undefined);
                    setEditing(what && { id: node.id, what });
                }}
                onChange={(next, tag) => onChange(node.id, next, tag)}
                onMove={(by) => onMove(node.id, by)}
                onAddAmount={onAddAmount}
            />
        );
    const add = (act: NodeAct, label: string, index: number) => (
        <Button
            variant="secondary"
            size="small"
            onClick={() => start(act, index)}
        >
            <Plus aria-hidden />
            {label}
        </Button>
    );
    return (
        <div className="group/list grid gap-2 text-sm">
            <section aria-label="Người duyệt">
                <h2 className="font-semibold">Người duyệt</h2>
                <ol>
                    {flow.slice(0, split).map((node, index) => (
                        <li key={node.id}>
                            {gap(index, true)}
                            {row(node, index)}
                        </li>
                    ))}
                </ol>
                {gap(split, false)}
                {adding?.act === "approve" && adding.index === split
                    ? search
                    : add("approve", "Thêm người duyệt", split)}
            </section>
            <section aria-label="Sau khi duyệt xong">
                <h2 className="font-semibold">Sau khi duyệt xong</h2>
                <ol>
                    {flow.slice(split).map((node, at) => (
                        <li key={node.id}>
                            {gap(split + at, false)}
                            {row(node, split + at)}
                        </li>
                    ))}
                </ol>
                {gap(flow.length, false)}
                {adding && adding.act !== "approve" ? (
                    search
                ) : (
                    <div className="flex flex-wrap gap-2">
                        {add("work", "Giao việc", flow.length)}
                        {add("tell", "Báo tin", flow.length)}
                    </div>
                )}
            </section>
            <Advanced>
                <Button variant="outline" size="small" onClick={onFork}>
                    <GitFork aria-hidden />
                    Thêm chỗ rẽ nhánh
                </Button>
            </Advanced>
        </div>
    );
}

/** Rẽ nhánh ít khi cần, nên nằm riêng kèm câu giải thích. */
export const Advanced = ({ children }: { children: ReactNode }) => (
    <details className="rounded-control border border-border text-sm">
        <summary className="min-h-11 cursor-pointer px-3 py-2.5 font-semibold shell:pointer-fine:min-h-8 shell:pointer-fine:py-1.5">
            Nâng cao
        </summary>
        <div className="grid justify-items-start gap-2 px-3 pb-3">
            <p className="text-ink-secondary">
                Chỉ cần khi đơn đi hai đường khác hẳn nhau. Muốn thêm người theo
                số tiền thì đặt ở “Khi nào cần bước này”.
            </p>
            {children}
        </div>
    </details>
);

function Row({
    node,
    fields,
    number,
    stop,
    chosen,
    faded,
    can,
    handle,
    editing,
    onOpen,
    onEdit,
    onChange,
    onMove,
    onAddAmount,
}: {
    node: FlowNode;
    fields: SheetField[];
    /** Thứ tự duyệt. Trống với việc làm sau khi duyệt. */
    number?: number;
    stop?: Stop;
    chosen: boolean;
    faded: boolean;
    can: { up: boolean; down: boolean };
    handle: HTMLAttributes<HTMLElement>;
    editing?: "when" | "days";
    onOpen: () => void;
    onEdit: (what?: "when" | "days") => void;
    onChange: (next: Partial<FlowNode>, tag?: string) => void;
    onMove: (by: number) => void;
    onAddAmount: () => void;
}) {
    const { act, when, who } = node;
    const work = act === "work";
    const title = work ? nodeName(node) : nodeWho(node);
    const real = stop ? namesOf(stop) : "";
    const blank = who.kind === "person" && !who.id;
    const under = [
        act === "tell" && "Báo tin",
        // Chọn đích danh thì tên đã ở dòng trên, dưới ghi chức danh.
        real === title && who.kind === "person" ? person(who.id).title : real,
        !work && node.name.trim(),
    ].filter(Boolean);
    const pill =
        "min-h-11 shrink-0 rounded-control border border-border px-2.5 font-semibold hover:border-primary aria-expanded:border-primary aria-expanded:bg-selected shell:pointer-fine:min-h-8";
    const arrow =
        "disabled:bg-transparent disabled:opacity-35 shell:pointer-fine:w-8";
    const missing = when && whenText(when, fields) === "Chưa đặt điều kiện";
    return (
        <div
            className={cn(
                "rounded-control border border-border bg-surface",
                chosen && "border-primary ring-1 ring-primary",
                faded && "opacity-40",
            )}
        >
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 px-1 py-px max-split:py-1 max-split:ps-3">
                <button
                    type="button"
                    data-step={node.id}
                    aria-pressed={chosen}
                    {...handle}
                    onClick={onOpen}
                    className="flex min-h-10 min-w-0 flex-[1_1_15rem] cursor-pointer items-center gap-2 rounded-control text-start select-none"
                >
                    <GripVertical
                        aria-hidden
                        className="hidden size-4 shrink-0 text-ink-muted split:block"
                    />
                    {number ? (
                        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface-muted text-xs font-semibold">
                            {number}
                        </span>
                    ) : (
                        <ActTile act={act} />
                    )}
                    <span className="min-w-0 flex-1 leading-5">
                        <span
                            className={cn(
                                "block font-semibold break-words",
                                blank && "text-error",
                            )}
                        >
                            {title}
                        </span>
                        {stop?.problem ? (
                            <span className="flex items-start gap-1 text-error">
                                <TriangleAlert
                                    aria-hidden
                                    className="mt-0.5 size-3.5 shrink-0"
                                />
                                {stop.problem}
                            </span>
                        ) : (
                            <span className="block break-words text-ink-secondary">
                                {stop?.off
                                    ? `Không cần với đơn này: ${stop.off}`
                                    : (stop?.skipped ?? under.join(" · "))}
                            </span>
                        )}
                        {stop &&
                            !stop.skipped &&
                            Object.values(stop.moved).map((why) => (
                                <span
                                    key={why}
                                    className="block break-words text-ink-secondary"
                                >
                                    {why}
                                </span>
                            ))}
                    </span>
                </button>
                <button
                    type="button"
                    aria-label={`Khi nào cần bước ${title}: ${whenText(when, fields)}`}
                    aria-expanded={editing === "when"}
                    title="Bấm để đổi khi nào cần bước này"
                    onClick={() =>
                        onEdit(editing === "when" ? undefined : "when")
                    }
                    className={cn(
                        pill,
                        "max-w-60 min-w-28 truncate",
                        missing && "border-error text-error",
                        !when && "text-ink-secondary",
                    )}
                >
                    {whenText(when, fields)}
                </button>
                {act !== "tell" && (
                    <button
                        type="button"
                        aria-label={`Thời hạn của ${title}: ${dayText(node)}`}
                        aria-expanded={editing === "days"}
                        title="Bấm để đổi thời hạn"
                        onClick={() =>
                            onEdit(editing === "days" ? undefined : "days")
                        }
                        className={cn(pill, "min-w-20 text-ink-secondary")}
                    >
                        {dayText(node)}
                    </button>
                )}
                <span className="ms-auto flex shrink-0">
                    <IconButton
                        label={`Chuyển ${title} lên`}
                        size="small"
                        className={arrow}
                        disabled={!can.up}
                        onClick={() => onMove(-1)}
                    >
                        <ArrowUp aria-hidden />
                    </IconButton>
                    <IconButton
                        label={`Chuyển ${title} xuống`}
                        size="small"
                        className={arrow}
                        disabled={!can.down}
                        onClick={() => onMove(1)}
                    >
                        <ArrowDown aria-hidden />
                    </IconButton>
                </span>
            </div>
            {editing && (
                <div
                    className="flex flex-wrap items-end gap-3 border-t border-border p-3"
                    onKeyDown={(event) => {
                        const typing =
                            (event.target as Element).tagName === "INPUT";
                        if (
                            event.key === "Escape" ||
                            (event.key === "Enter" && typing)
                        ) {
                            event.preventDefault();
                            event.stopPropagation();
                            onEdit(undefined);
                        }
                    }}
                >
                    <div className="min-w-0 flex-1">
                        {editing === "when" ? (
                            <WhenEditor
                                when={when}
                                fields={fields}
                                onChange={(next, tag) =>
                                    onChange({ when: next }, tag)
                                }
                                onAddAmount={onAddAmount}
                            />
                        ) : (
                            <Days node={node} onChange={onChange} />
                        )}
                    </div>
                    <Button
                        variant="outline"
                        size="small"
                        onClick={() => onEdit(undefined)}
                    >
                        Xong
                    </Button>
                </div>
            )}
        </div>
    );
}

function Days({
    node,
    onChange,
}: {
    node: FlowNode;
    onChange: (next: Partial<FlowNode>, tag?: string) => void;
}) {
    const box = useRef<HTMLDivElement>(null);
    useEffect(() => {
        box.current?.querySelector("input")?.select();
    }, []);
    return (
        <div ref={box} className="max-w-56">
            <Field
                label="Thời hạn (ngày làm việc)"
                hint="Để trống là không đặt hạn."
            >
                {(attributes) => (
                    <Input
                        {...attributes}
                        inputMode="numeric"
                        maxLength={2}
                        value={node.days}
                        onChange={(event) =>
                            onChange(
                                { days: event.target.value.replace(/\D/g, "") },
                                "days",
                            )
                        }
                    />
                )}
            </Field>
        </div>
    );
}
