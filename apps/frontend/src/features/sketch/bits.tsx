import { useEffect, useState, type ReactNode } from "react";
import {
    ArrowLeft,
    ChevronDown,
    Maximize2,
    Printer,
    TriangleAlert,
    Users,
    type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, StatusBadge, type Tone } from "@/components/ui/display";
import { cn } from "@/lib/utils";
import {
    codeOf,
    formOf,
    isWork,
    money,
    person,
    relatedOf,
    sheetOf,
    signingOf,
    typeOf,
    type Request,
    type Step,
} from "./data";
import {
    ActTile,
    colors,
    paint,
    TypeTile,
    type Color,
} from "./palette";
import { ChangeView } from "./change";
import { noNeed } from "./flow";
import { EditList, editsOf } from "./edits";
import { Paper } from "./Paper";
import { PaperDialog, PrintDialog } from "./PaperDialog";
import type { Printable } from "./PrintSheet";
import { oversOf, type Balance, type Other } from "./sheet";
import { SignedCopy, SignedNotes } from "./signed";
import { periodText } from "./workdays";
import {
    confirmWords,
    doneBy,
    hasApproval,
    isOwner,
    isStopped,
    sheetFor,
    turnsOf,
    unreached,
} from "./status";
import {
    lacksLeave,
    useAway,
    useBalances,
    useOthers,
    useRequests,
} from "./store";
import { Talk } from "./talk";

import { useSketch } from "./context";

export { root, SketchContext, useSketch, type Amount } from "./context";

/** Tên trang nhỏ, một hàng, để dành chỗ cho nội dung đơn. */
export function PageTitle({
    title,
    className,
    children,
}: {
    title: string;
    className?: string;
    children?: ReactNode;
}) {
    useEffect(() => {
        document.title = `${title} · JinFlow`;
    }, [title]);
    return (
        <div
            className={cn(
                "mb-2 flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1 shell:-mt-3",
                className,
            )}
        >
            <h1 className="text-section font-semibold">{title}</h1>
            {children}
        </div>
    );
}

/** Những điều nên để ý: chỗ vượt mức JinFlow tự thấy, rồi lời lưu ý của đơn. */
export function warningsOf(
    request: Request,
    others: Other[],
    balance: Balance,
) {
    const { fields, typed } = sheetOf(request);
    return [
        ...oversOf(fields, typed, request.by, others).map(
            (text) => `${text}.`,
        ),
        ...(balance.open && lacksLeave(request, balance)
            ? ["Không đủ phép."]
            : []),
        ...(request.warn ? [request.warn] : []),
    ].join(" ");
}

/** Trang chưa có dữ liệu: biểu tượng lớn trên nền màu nhạt. */
export function Blank({
    icon: Icon,
    color,
    title,
    description,
    action,
}: {
    icon: LucideIcon;
    color: Color;
    title: string;
    description: string;
    action?: ReactNode;
}) {
    return (
        <div className="grid justify-items-center gap-2 px-4 py-14 text-center">
            <span
                aria-hidden
                style={paint(color)}
                className="mb-2 grid size-24 place-items-center rounded-full"
            >
                <Icon className="size-11" strokeWidth={1.5} />
            </span>
            <p className="text-section font-semibold">{title}</p>
            <p className="max-w-md text-sm text-ink-secondary">{description}</p>
            {action && <div className="mt-2">{action}</div>}
        </div>
    );
}

/** Màu cố định theo từng người. */
const personColor = (id: string) => {
    const keys = Object.keys(colors) as Color[];
    const sum = [...id].reduce((all, one) => all * 7 + one.charCodeAt(0), 0);
    return keys[sum % keys.length] ?? "slate";
};

export function Avatar({ id, strong }: { id: string; strong?: boolean }) {
    const words = person(id).name.split(" ");
    return (
        <span
            aria-hidden
            style={paint(personColor(id))}
            className={cn(
                "grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold",
                strong && "ring-2 ring-primary ring-offset-2",
            )}
        >
            {id === "?" ? "?" : `${words[0]?.[0] ?? ""}${words.at(-1)?.[0] ?? ""}`}
        </span>
    );
}


const dueTones: Record<Request["due"]["level"], Tone> = {
    late: "error",
    soon: "warning",
    ok: "neutral",
    none: "neutral",
};
export const Due = ({ due }: Pick<Request, "due">) => (
    <StatusBadge tone={dueTones[due.level]}>{due.text}</StatusBadge>
);

/** Một đơn trong danh sách, ba dòng. Dùng cho Việc cần xử lý và Đơn của tôi. */
export function RequestRow({
    request: { type, no, brief, amount },
    line,
    tags = [],
    badge,
    open,
    onOpen,
    fresh,
}: {
    request: Request;
    /** Chưa xem thì chữ đậm, xem rồi thì chữ thường. Trống là không phân biệt. */
    fresh?: boolean;
    /** Nhãn ngắn ở dòng thứ hai: duyệt thay, chờ trả lời, nộp hộ. */
    tags?: (string | undefined | false)[];
    /** Dòng thứ hai: người gửi, hoặc đơn đang ở đâu. */
    line: string;
    badge: ReactNode;
    open: boolean;
    onOpen: () => void;
}) {
    const { icon, color, category } = typeOf(type);
    return (
        <button
            type="button"
            aria-current={open || undefined}
            onClick={onOpen}
            className="flex w-full gap-3 border-b border-border px-3 py-2 text-start text-sm hover:bg-surface-muted aria-current:shell:bg-selected"
        >
            <TypeTile icon={icon} color={color} category={category} />
            <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] leading-5">
                <span className="flex min-w-0 items-center gap-1.5">
                    <span
                        className={cn(
                            "min-w-0 truncate",
                            fresh ? "font-bold" : fresh ?? "font-semibold",
                        )}
                        title={type}
                    >
                        {fresh && <span className="sr-only">Chưa xem: </span>}
                        {type}
                    </span>
                    <span
                        className={cn(
                            "shrink-0",
                            fresh ? "font-bold" : fresh ?? "font-semibold",
                        )}
                    >
                        #{no}
                    </span>
                    <span className="ms-auto -my-1 shrink-0 whitespace-nowrap">
                        {badge}
                    </span>
                </span>
                <span
                    className={cn(
                        "truncate",
                        fresh ? "font-semibold" : "text-ink-secondary",
                    )}
                >
                    {line}
                </span>
                {tags.some(Boolean) && (
                    <span className="flex flex-wrap gap-x-2 text-xs font-semibold text-info">
                        {tags.filter(Boolean).map((tag) => (
                            <span key={String(tag)}>{tag}</span>
                        ))}
                    </span>
                )}
                <span className={cn("truncate", fresh && "font-semibold")}>
                    {amount && <b>{money(amount)} · </b>}
                    {brief}
                </span>
            </span>
        </button>
    );
}

/** Danh sách bên trái, một đơn bên phải. Điện thoại chỉ hiện một trong hai. */
export function Split({
    list,
    detail,
    opened,
}: {
    list: ReactNode;
    detail: ReactNode;
    /** Người dùng đã bấm vào một đơn, nên điện thoại hiện đơn đó. */
    opened: boolean;
}) {
    const box =
        "shell:h-[calc(100dvh-var(--header-height)-6.25rem)] shell:min-h-96";
    return (
        <div className="grid items-start gap-4 shell:grid-cols-[17rem_minmax(0,1fr)] split:grid-cols-[22.5rem_minmax(0,1fr)]">
            <Card
                className={cn(
                    "flex-col",
                    box,
                    opened ? "hidden shell:flex" : "flex",
                )}
            >
                {list}
            </Card>
            <Card
                className={cn(
                    "flex-col",
                    box,
                    opened ? "flex" : "hidden shell:flex",
                )}
            >
                {detail}
            </Card>
        </div>
    );
}

/** Người gửi và các bước duyệt, thành hàng ô ký cuối tờ đơn. */
export const signsOf = (steps: Step[]) =>
    steps.filter((step) => !isWork(step) && step.what !== "Rút đơn");
/** Cũng hàng ô đó khi đơn vừa được gửi. */
export const submitted = (signs: Step[]): Step[] =>
    signs.map((step, index) =>
        index ? step : { ...step, state: "done", when: "08:30 28/12" },
    );


/** Đầu giấy, câu cam kết và cách ký của một đơn. */
function lookOf(request: Request) {
    const type = formOf(request);
    const formal = { ...type.formal, signing: signingOf(request) };
    return { ...type, formal };
}
/** Một đơn, viết thành thứ in được. */
function printableOf(request: Request, others?: Other[]): Printable {
    return {
        others,
        ...sheetOf(request),
        look: lookOf(request),
        by: request.by,
        code: codeOf(request),
        sent: request.sent,
        signs: signsOf(request.steps),
    };
}
/** Tình trạng ghi ở chân trang in. Đơn đã duyệt thì không ghi. */
const marks: Partial<Record<Request["status"], string>> = {
    waiting: "Chưa duyệt xong",
    returned: "Chưa duyệt xong",
    rejected: "Bị từ chối",
    taken: "Đã rút",
};

/** Một đơn: một hàng tiêu đề, một dòng tóm tắt, rồi tới ngay tờ đơn. Lịch sử nằm dưới tờ đơn. */
export function RequestView({
    request,
    badge,
    notice,
    actions,
    locked,
    onBack,
}: {
    request: Request;
    badge: ReactNode;
    notice?: ReactNode;
    actions: ReactNode;
    /** Chỉ để xem lại, không làm gì thêm. */
    locked?: boolean;
    onBack: () => void;
}) {
    const [shown, setShown] = useState<"large" | "print">();
    const [whole, setWhole] = useState(false);
    const others = useOthers()(request, true);
    const balance = useBalances()(request.by, request);
    const { viewer, patch } = useSketch();
    const { type, by, sent, amount, need, steps, change } = request;
    const mine = steps.find(({ state }) => state === "now");
    const check = locked
        ? undefined
        : (request.check ?? (mine?.who === viewer ? mine.check : undefined));
    const warn = warningsOf(request, others, balance);
    const edits = editsOf(request, viewer);
    /** Người đang duyệt đơn nghỉ cần biết phòng còn đủ người không. */
    const findAway = useAway();
    const away =
        !locked && request.status === "waiting" && mine?.who === viewer
            ? findAway(request)
            : undefined;
    const look = lookOf(request);
    const { fields, typed } = sheetFor(request, viewer);
    const canAttach =
        !locked &&
        isOwner(request, viewer) &&
        ["waiting", "working", "approved"].includes(request.status);
    const signs = signsOf(steps);
    const now = signs.findIndex(({ state }) => state === "now");
    const code = codeOf(request);
    const related = relatedOf(request, useRequests().all);
    const paper = (
        <Paper
            read
            look={look}
            fields={fields}
            typed={typed}
            by={by}
            code={code}
            sent={sent}
            signs={signs}
            others={others}
            balance={balance}
            edited={edits.map(({ id }) => id)}
            onAttach={
                canAttach
                    ? (id, names) =>
                          patch(
                              request.no,
                              {
                                  typed: {
                                      ...sheetOf(request).typed,
                                      [id]: names.join("\n"),
                                  },
                              },
                              "Đã gắn thêm tệp vào đơn",
                          )
                    : undefined
            }
        />
    );
    const facts: [string, string][] = [
        ...(request.resent
            ? [["Gửi lại", request.resent] as [string, string]]
            : []),
        ...(amount
            ? [["Tổng tiền", money(amount)] as [string, string]]
            : []),
        ...(need ? [[need.label, need.value] as [string, string]] : []),
        ...(now > 0
            ? [
                  ["Bước duyệt", `${now}/${signs.length - 1}`] as [
                      string,
                      string,
                  ],
              ]
            : []),
    ];
    return (
        <>
            <div className="grid min-h-0 flex-1 auto-rows-max grid-cols-[minmax(0,1fr)] content-start gap-1.5 overflow-y-auto px-3 pt-2 pb-3">
                <Button
                    variant="ghost"
                    size="small"
                    className="-ms-2 justify-self-start shell:hidden"
                    onClick={onBack}
                >
                    <ArrowLeft aria-hidden />
                    Danh sách
                </Button>
                <div className="flex flex-wrap items-center gap-2 split:flex-nowrap">
                    <TypeTile
                        icon={look.id}
                        category={look.category}
                        size="small"
                    />
                    <h2
                        title={`${type} #${request.no}`}
                        className="flex min-w-40 flex-1 gap-1.5 text-section font-semibold"
                    >
                        <span className="truncate">{type}</span>
                        <span>#{request.no}</span>
                    </h2>
                    <span className="shrink-0 whitespace-nowrap">{badge}</span>
                    {!change && (
                        <>
                            <Button
                                variant="outline"
                                size="small"
                                className="shrink-0 px-2"
                                onClick={() => setShown("large")}
                            >
                                <Maximize2 aria-hidden />
                                Phóng to
                            </Button>
                            <Button
                                variant="outline"
                                size="small"
                                className="shrink-0 px-2"
                                onClick={() => setShown("print")}
                            >
                                <Printer aria-hidden />
                                Bản in
                            </Button>
                        </>
                    )}
                </div>
                {facts.length > 0 && (
                    <p
                        aria-label="Tóm tắt"
                        className="flex flex-wrap gap-x-5 text-sm"
                    >
                        {facts.map(([label, value]) => (
                            <span key={label} className="whitespace-nowrap">
                                <span className="text-ink-secondary">
                                    {label}
                                </span>{" "}
                                <b className="tabular-nums">{value}</b>
                            </span>
                        ))}
                    </p>
                )}
                {(warn || check) && (
                    <button
                        type="button"
                        aria-expanded={whole}
                        title={whole ? undefined : "Bấm để xem hết"}
                        onClick={() => setWhole(!whole)}
                        className="flex min-h-11 w-full items-start gap-2 rounded-control text-start text-sm hover:bg-surface-muted max-shell:py-3 shell:min-h-auto"
                    >
                        <TriangleAlert
                            aria-hidden
                            className="mt-0.5 size-4 shrink-0 text-warning"
                        />
                        <span
                            className={cn("min-w-0 flex-1", !whole && "truncate")}
                        >
                            {warn && (
                                <>
                                    <b>Lưu ý:</b> {warn}{" "}
                                </>
                            )}
                            {check && (
                                <>
                                    <b>Cần kiểm tra:</b> {check}
                                </>
                            )}
                        </span>
                        <ChevronDown
                            aria-hidden
                            className={cn(
                                "mt-0.5 size-4 shrink-0 text-ink-muted",
                                whole && "rotate-180",
                            )}
                        />
                    </button>
                )}
                {away && <Away list={away} />}
                {notice}
                <SignedCopy
                    request={request}
                    locked={locked}
                    onPrint={() => setShown("print")}
                />
                {request.rounds && <EditList edits={edits} />}
                {/* Thẳng mép với tiêu đề và cảnh báo ở trên. */}
                {change ? (
                    <ChangeView
                        request={request}
                        change={change}
                        balance={balance}
                    />
                ) : (
                    <div className="[&>article]:max-w-none">{paper}</div>
                )}
                <Talk request={request} />
                <section className="mt-3 border-t border-border pt-4">
                    <h3 className="mb-3 text-section font-semibold">Lịch sử</h3>
                    <History request={request} />
                    <SignedNotes request={request} />
                </section>
            </div>
            <div className="sticky bottom-[calc(var(--bottom-height)+var(--safe-bottom))] z-5 flex flex-wrap items-center gap-2 rounded-b-panel border-t border-border bg-surface p-2 shell:static">
                {actions}
            </div>
            {shown === "large" && (
                <PaperDialog title={type} onClose={() => setShown(undefined)}>
                    {paper}
                </PaperDialog>
            )}
            {shown === "print" && (
                <PrintDialog
                    doc={printableOf(request, others)}
                    related={related && printableOf(related)}
                    turns={turnsOf(request)}
                    mark={marks[request.status]}
                    onClose={() => setShown(undefined)}
                />
            )}
        </>
    );
}

/** Ai trong phòng nghỉ cùng ngày. Chỉ có tên và ngày, không có loại nghỉ. */
function Away({ list }: { list: NonNullable<ReturnType<ReturnType<typeof useAway>>> }) {
    const count = new Set(list.map(({ who }) => who)).size;
    return (
        <p className="flex items-start gap-2 py-1 text-sm">
            <Users aria-hidden className="mt-0.5 size-4 shrink-0 text-info" />
            <span className="min-w-0 break-words">
                {count ? (
                    <>
                        <b>Cùng ngày có {count} người trong phòng nghỉ:</b>{" "}
                        {list
                            .map(
                                ({ who, leave, asking }) =>
                                    `${person(who).name} (${periodText(leave)}${asking ? ", đang xin" : ""})`,
                            )
                            .join(", ")}
                        .
                    </>
                ) : (
                    "Cùng ngày không có ai khác trong phòng nghỉ."
                )}
            </span>
        </p>
    );
}

/** Lịch sử theo từng lượt gửi, lượt cũ thu gọn sẵn. */
function History({ request }: { request: Request }) {
    const turns = turnsOf(request);
    const now = turns.at(-1)!;
    return (
        <div className="grid gap-3">
            {turns.slice(0, -1).map(({ title, steps }) => (
                <details
                    key={title}
                    className="rounded-control border border-border [&[open]>summary]:border-b"
                >
                    <summary className="min-h-11 cursor-pointer border-border px-3 py-2.5 text-sm font-semibold">
                        {title}
                    </summary>
                    <div className="p-3">
                        <StepList steps={steps} />
                    </div>
                </details>
            ))}
            {now.title && (
                <h4 className="text-sm font-semibold text-info">{now.title}</h4>
            )}
            <StepList steps={now.steps} />
        </div>
    );
}
/** Tôi đã làm gì với đơn, lúc nào. */
export const doneText = (request: Request) => {
    const done = doneBy(request);
    return done ? `${done.text} lúc ${done.when}` : "";
};

const words: Record<Step["state"], string> = {
    done: "",
    now: "Đang chờ · ",
    next: "Chưa tới · ",
    returned: "",
    rejected: "",
};
export function StepList({
    steps,
    plan,
}: {
    steps: Step[];
    /** Đơn chưa gửi, nên không nói đang chờ hay chưa tới. */
    plan?: boolean;
}) {
    // Đặt hàng, chuyển tiền không phải bước duyệt nên đứng riêng và không tính vào số bước.
    const route = steps.filter((step) => !isWork(step));
    const after = steps.filter(isWork);
    const stopped = isStopped(steps);
    const now = route.findIndex(({ state }) => state === "now");
    return (
        <div className="grid gap-4">
            <div>
                <h3 className="mb-3 text-sm font-semibold">
                    Tuyến duyệt
                    {!plan && now > 0 && ` · bước ${now}/${route.length - 1}`}
                </h3>
                <Steps steps={route} plan={plan} stopped={stopped} />
                {route.length === 1 && (
                    <p className="mt-2 text-sm text-ink-secondary">
                        {noNeed}.
                    </p>
                )}
            </div>
            {after.length > 0 && (
                <div className="border-t border-border pt-4">
                    <h3 className="mb-3 text-sm font-semibold">
                        {hasApproval({ steps }) ? "Sau khi duyệt" : "Ai xử lý"}
                    </h3>
                    <Steps steps={after} plan={plan} stopped={stopped} />
                </div>
            )}
        </div>
    );
}

function Steps({
    steps,
    plan,
    stopped,
}: {
    steps: Step[];
    plan?: boolean;
    /** Đơn bị trả lại, từ chối hoặc đã rút. */
    stopped: boolean;
}) {
    const { viewer } = useSketch();
    return (
        <ol className="grid text-sm">
            {steps.map(({ who, what, state, when, note, act, instead, filedBy, moved, files, stuck, again }, index) => {
                /** Đơn đã dừng trước khi tới bước này. */
                const never = stopped && state === "next";
                return (
                <li
                    key={index}
                    aria-current={state === "now" ? "step" : undefined}
                    className="group relative flex gap-3 pb-4 last:pb-0"
                >
                    <span
                        aria-hidden
                        className="absolute start-4 top-8 bottom-0 border-s-2 border-border group-last:hidden"
                    />
                    <span
                        className={cn(
                            "h-fit",
                            state === "next" && "opacity-55",
                        )}
                    >
                        <Avatar id={who} strong={state === "now"} />
                    </span>
                    <span className="min-w-0">
                        <span className="block font-semibold break-words">
                            {who === viewer ? "Bạn" : person(who).name}
                        </span>
                        <span className="flex items-start gap-1.5">
                            <ActTile
                                act={
                                    ["Gửi đơn", "Gửi lại", "Rút đơn"].includes(
                                        what,
                                    )
                                        ? "send"
                                        : (act ??
                                          (isWork({ what } as Step)
                                              ? "work"
                                              : "approve"))
                                }
                            />
                            {what}
                        </span>
                        <span
                            className={cn(
                                "block text-ink-secondary",
                                (state === "returned" ||
                                    state === "rejected") &&
                                    "font-semibold text-error",
                            )}
                        >
                            {never ? (
                                unreached
                            ) : (
                                <>
                                    {!plan && words[state]}
                                    {when}
                                </>
                            )}
                            {instead &&
                                `, ${act === "work" ? "làm" : "duyệt"} thay ${person(instead).name}, ${person(instead).title}`}
                            {filedBy &&
                                `, ${filedBy === viewer ? "bạn" : person(filedBy).name} nộp hộ`}
                        </span>
                        {moved && !never && (
                            <span className="block break-words text-ink-secondary">
                                {moved}.
                            </span>
                        )}
                        {again?.map((one) => (
                            <span
                                key={one.when}
                                className="mt-1.5 block rounded-control bg-warning-soft px-3 py-2 break-words"
                            >
                                <b>
                                    {confirmWords({ steps }).no}, {one.when}:
                                </b>{" "}
                                {one.why}
                            </span>
                        ))}
                        {state === "now" && stuck && (
                            <span className="mt-1.5 block rounded-control bg-warning-soft px-3 py-2 break-words">
                                <b>Chưa làm được:</b> {stuck.why} Dự kiến xong{" "}
                                {stuck.until}.
                            </span>
                        )}
                        {note && (
                            <span className="mt-1.5 block rounded-control bg-surface-muted px-3 py-2 break-words">
                                {note}
                            </span>
                        )}
                        {files && files.length > 0 && (
                            <span className="mt-1 block break-all text-ink-secondary">
                                Tệp: {files.join(", ")}
                            </span>
                        )}
                    </span>
                </li>
                );
            })}
        </ol>
    );
}
