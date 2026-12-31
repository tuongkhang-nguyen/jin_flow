import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
    Check,
    CircleCheckBig,
    ListChecks,
    MessageSquarePlus,
    PenLine,
    X,
} from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { DetailList, Segments, StatusBadge } from "@/components/ui/display";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { parseDate } from "@/lib/date";
import { fold } from "@/lib/text";
import { cn } from "@/lib/utils";
import { advance, stop } from "./act";
import {
    Blank,
    doneText,
    Due,
    PageTitle,
    RequestRow,
    RequestView,
    root,
    Split,
    useSketch,
    warningsOf,
} from "./bits";
import {
    isWork,
    me,
    money,
    person,
    signingOf,
    type Request,
} from "./data";
import { staff } from "./people";
import { dayOf, SignatureImage, signings, standText } from "./signing";
import { doneBy, isHeld, nowOf, paperOf, statusOf, whereIs } from "./status";
import { lacksLeave, useBalances, useOthers, useRequests } from "./store";
import { TypeAsks } from "./confirm";
import { AskDialog, chatTag } from "./talk";
import { WorkActions, withNow } from "./work";

/** Cần duyệt, đã duyệt xong và đang chờ tôi làm, hoặc tôi đã xử lý. */
type Job = "approve" | "work" | "done";

type Level = "late" | "soon" | "all";
export type Choice = "approve" | "return" | "reject";
const levels: { value: Level; label: string }[] = [
    { value: "late", label: "Quá hạn" },
    { value: "soon", label: "Sắp hết hạn" },
    { value: "all", label: "Tất cả" },
];

/** Câu tôi hỏi trên đơn này mà chưa được trả lời. */
const openQuestions = ({ chat = [] }: Request, who: string) =>
    chat.filter(({ from, answer }) => from === who && !answer);
/** Ngày tôi xử lý đơn, dạng yyyy-mm-dd để so với khoảng ngày. */
const doneDay = (one: Request) => {
    const [, day = "", month = ""] = dayOf(doneBy(one)?.when ?? "");
    return `2026-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
};
/** Bước đang chờ là của người khác, tôi duyệt thay họ. */
const standFor = ({ steps }: Request) =>
    steps.find(({ state }) => state === "now")?.instead;
const totalOf = (list: Request[]) =>
    list.reduce((sum, { amount }) => sum + (amount ?? 0), 0);

export function Inbox() {
    const { patch, signatures, clock } = useSketch();
    const { inbox: both, handled } = useRequests();
    const others = useOthers();
    const balances = useBalances();
    /** Có điều cần lưu ý, chưa duyệt được, có câu hỏi chưa trả lời hoặc cần ký số thì phải mở ra xem. */
    const mustOpen = (one: Request) =>
        Boolean(warningsOf(one, others(one, true), balances(one.by, one))) ||
        lacksLeave(one, balances(one.by, one)) ||
        openQuestions(one, me).length > 0 ||
        signingOf(one) === "digital";
    const { no } = useParams();
    const jobs: Record<Job, Request[]> = {
        approve: both.filter(({ status }) => status === "waiting"),
        work: both.filter(({ status }) => status === "working"),
        done: handled,
    };
    const [picking, setJob] = useState<Job>("approve");
    const holds = (one: Job) =>
        jobs[one].some((request) => String(request.no) === no);
    /** Mở thẳng một đơn thì theo mục đang chứa đơn đó. */
    const job =
        !no || holds(picking)
            ? picking
            : ((["approve", "work", "done"] as const).find(holds) ?? picking);
    const working = job === "work";
    const past = job === "done";
    const all = jobs[job];
    const navigate = useNavigate();
    /** Khoảng ngày xử lý, chỉ ở mục Đã xử lý. */
    const [range, setRange] = useState({ from: "", to: "" });
    const [from, to] = [parseDate(range.from), parseDate(range.to)];
    const inRange = (one: Request) =>
        !past ||
        ((!from || doneDay(one) >= from) && (!to || doneDay(one) <= to));
    const [search, setSearch] = useState("");
    const [level, setLevel] = useState<Level>("all");
    const [kind, setKind] = useState("");
    const [limit, setLimit] = useState(25);
    /** Ý kiến đang gõ, giữ riêng theo số đơn. */
    const [comments, setComments] = useState<Record<number, string>>({});
    const [writing, setWriting] = useState(false);
    const [asking, setAsking] = useState<Choice | "more">();
    /** Số các đơn đang chọn. Trống là chưa bật Chọn nhiều. */
    const [picked, setPicked] = useState<number[]>();
    const [bulk, setBulk] = useState(false);
    const inLevel = (one: Request, value: Level) =>
        value === "all" || one.due.level === value;
    // Mỗi bộ lọc đếm trong phạm vi của bộ lọc kia.
    const ofKind = all.filter(({ type }) => !kind || type === kind);
    const ofLevel = all.filter((one) => inLevel(one, level));
    const kinds = [...new Set(all.map(({ type }) => type))].sort((a, b) =>
        a.localeCompare(b, "vi"),
    );
    const found = ofKind.filter(
        (one) =>
            inLevel(one, level) &&
            inRange(one) &&
            fold(
                `#${one.no} ${one.type} ${person(one.by).name} ${one.brief}`,
            ).includes(fold(search.trim())),
    );
    const opened = found.find((one) => String(one.no) === no);
    const current = opened ?? found[0];
    const comment = (current && comments[current.no]) ?? "";
    const signing = current ? signingOf(current) : "stamp";
    /** Dùng hình chữ ký nhưng tôi chưa có, nên lần này hiện dấu Đã duyệt. */
    const unsigned = signing === "image" && !signatures[me];
    const verb = signings[unsigned ? "stamp" : signing].verb;
    const lacking =
        !past &&
        Boolean(current) &&
        lacksLeave(current!, balances(current!.by, current));
    const chosen = all.filter((one) => picked?.includes(one.no));
    const toggle = (one: number) =>
        setPicked((last = []) =>
            last.includes(one)
                ? last.filter((other) => other !== one)
                : [...last, one],
        );
    const open = (next?: number) => {
        setWriting(false);
        setJob(job);
        void navigate(`${root}/viec${next ? `/${next}` : ""}`);
    };

    function finish(change: Partial<Request>, done: string) {
        if (!current) return;
        const at = found.indexOf(current);
        const next = found[at + 1] ?? found[at - 1];
        setAsking(undefined);
        setPicked((last) => last?.filter((one) => one !== current.no));
        patch(current.no, change, done);
        // Điện thoại đang mở một đơn thì mở luôn đơn kế tiếp.
        open(next?.no);
    }

    return (
        <>
            <PageTitle
                title="Việc cần xử lý"
                className={opened && "hidden shell:flex"}
            />
            <TypeAsks className={opened && "hidden shell:block"} />
            {!both.length && !handled.length ? (
                <Blank
                    icon={CircleCheckBig}
                    color="teal"
                    title="Không còn đơn nào chờ bạn"
                    description="Khi có đơn cần bạn duyệt hoặc cần bạn làm, đơn hiện ở đây và bạn nhận thông báo."
                />
            ) : (
                <Split
                    opened={Boolean(opened)}
                    list={
                        <>
                            <div className="grid gap-2 border-b border-border p-2">
                                <Segments
                                    label="Loại việc"
                                    className="w-full [&_button]:flex-1 [&_button]:px-1 [&_button]:text-xs [&_button]:whitespace-nowrap split:[&_button]:text-sm"
                                    value={job}
                                    onChange={(next) => {
                                        setKind("");
                                        setLevel("all");
                                        setPicked(undefined);
                                        open();
                                        setJob(next);
                                    }}
                                    options={[
                                        {
                                            value: "approve",
                                            label: `Cần duyệt ${jobs.approve.length}`,
                                        },
                                        {
                                            value: "work",
                                            label: `Cần thực hiện ${jobs.work.length}`,
                                        },
                                        {
                                            value: "done",
                                            label: `Đã xử lý ${jobs.done.length}`,
                                        },
                                    ]}
                                />
                                {past ? (
                                    <div className="grid grid-cols-2 gap-2 text-xs">
                                        {(["from", "to"] as const).map((key) => {
                                            const label =
                                                key === "from"
                                                    ? "Xử lý từ ngày"
                                                    : "Đến ngày";
                                            return (
                                                <div
                                                    key={key}
                                                    className="grid min-w-0 gap-1"
                                                >
                                                    <span
                                                        aria-hidden
                                                        className="text-ink-secondary"
                                                    >
                                                        {label}
                                                    </span>
                                                    <DateInput
                                                        label={label}
                                                        aria-label={label}
                                                        value={range[key]}
                                                        onChange={(value) =>
                                                            setRange((last) => ({
                                                                ...last,
                                                                [key]: value,
                                                            }))
                                                        }
                                                    />
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                <Segments
                                    label="Lọc theo hạn"
                                    className="w-full [&_button]:flex-1 [&_button]:px-1 [&_button]:text-xs [&_button]:whitespace-nowrap"
                                    value={level}
                                    onChange={setLevel}
                                    options={levels.map(({ value, label }) => ({
                                        value,
                                        label: `${label} ${ofKind.filter((one) => inLevel(one, value)).length}`,
                                    }))}
                                />
                                )}
                                <Input
                                    type="search"
                                    aria-label="Tìm đơn"
                                    placeholder="Tìm số đơn, người gửi"
                                    className="shell:min-h-9 shell:py-1"
                                    value={search}
                                    onChange={(event) =>
                                        setSearch(event.target.value)
                                    }
                                />
                                <div className="flex gap-2">
                                    <Select
                                        aria-label="Lọc theo loại đơn"
                                        className="min-w-0 flex-1 shell:min-h-9 shell:py-1"
                                        value={kind}
                                        onChange={(event) =>
                                            setKind(event.target.value)
                                        }
                                    >
                                        <option value="">
                                            Mọi loại đơn ({ofLevel.length})
                                        </option>
                                        {kinds.map((type) => (
                                            <option key={type} value={type}>
                                                {type} (
                                                {
                                                    ofLevel.filter(
                                                        (one) =>
                                                            one.type === type,
                                                    ).length
                                                }
                                                )
                                            </option>
                                        ))}
                                    </Select>
                                    <Button
                                        variant={
                                            picked ? "secondary" : "outline"
                                        }
                                        size="small"
                                        className={cn(
                                            "shrink-0 px-2",
                                            job !== "approve" && "hidden",
                                        )}
                                        aria-pressed={Boolean(picked)}
                                        onClick={() =>
                                            setPicked(picked ? undefined : [])
                                        }
                                    >
                                        <ListChecks aria-hidden />
                                        {picked ? "Thôi chọn" : "Chọn nhiều"}
                                    </Button>
                                </div>
                            </div>
                            <div className="min-h-0 flex-1 overflow-y-auto">
                                {found.slice(0, limit).map((one) => {
                                    const stand = standFor(one);
                                    const locked =
                                        Boolean(picked) && mustOpen(one);
                                    const row = past ? (
                                        <RequestRow
                                            request={one}
                                            line={person(one.by).name}
                                            tags={[
                                                doneText(one),
                                                whereIs(one),
                                            ]}
                                            badge={
                                                <StatusBadge
                                                    tone={statusOf(one).tone}
                                                >
                                                    {statusOf(one).text}
                                                </StatusBadge>
                                            }
                                            open={one === current}
                                            onOpen={() => open(one.no)}
                                        />
                                    ) : (
                                        <RequestRow
                                            request={one}
                                            line={person(one.by).name}
                                            tags={[
                                                stand &&
                                                    `${working ? "Làm" : "Duyệt"} thay ${person(stand).name}`,
                                                nowOf(one)?.stuck &&
                                                    `Chưa làm được, dự kiến ${nowOf(one)?.stuck?.until}`,
                                                isHeld(one) &&
                                                    (paperOf(one) === "redo"
                                                        ? "Chờ gắn lại bản đã ký"
                                                        : "Chờ bản đã ký"),
                                                chatTag(one),
                                                picked &&
                                                    locked &&
                                                    "Cần mở xem",
                                            ]}
                                            badge={<Due due={one.due} />}
                                            open={one === current}
                                            onOpen={() => {
                                                if (
                                                    chatTag(one) ===
                                                    "Có trả lời mới"
                                                )
                                                    patch(one.no, {
                                                        seen: true,
                                                    });
                                                open(one.no);
                                            }}
                                        />
                                    );
                                    return picked ? (
                                        <div key={one.no} className="flex">
                                            <label className="grid w-11 shrink-0 cursor-pointer place-items-center border-b border-border has-disabled:cursor-not-allowed">
                                                <input
                                                    type="checkbox"
                                                    className="size-5 accent-primary"
                                                    aria-label={
                                                        locked
                                                            ? `Đơn #${one.no} cần mở xem`
                                                            : `Chọn đơn #${one.no}`
                                                    }
                                                    disabled={locked}
                                                    checked={picked.includes(
                                                        one.no,
                                                    )}
                                                    onChange={() =>
                                                        toggle(one.no)
                                                    }
                                                />
                                            </label>
                                            <div className="min-w-0 flex-1">
                                                {row}
                                            </div>
                                        </div>
                                    ) : (
                                        <div key={one.no}>{row}</div>
                                    );
                                })}
                                {!found.length && (
                                    <EmptyState
                                        title={
                                            all.length
                                                ? "Không có đơn nào khớp"
                                                : past
                                                  ? "Bạn chưa xử lý đơn nào"
                                                  : working
                                                    ? "Không có việc nào cần thực hiện"
                                                    : "Không có đơn nào cần duyệt"
                                        }
                                        description={
                                            all.length
                                                ? past
                                                    ? "Bỏ bớt ngày, chọn Mọi loại đơn, hoặc thử từ khác."
                                                    : "Bấm Tất cả, chọn Mọi loại đơn, hoặc thử từ khác."
                                                : "Xem mục còn lại ở trên."
                                        }
                                    />
                                )}
                                {found.length > limit && (
                                    <div className="grid p-3">
                                        <Button
                                            variant="outline"
                                            onClick={() => setLimit(limit + 25)}
                                        >
                                            Xem thêm, còn {found.length - limit}{" "}
                                            đơn
                                        </Button>
                                    </div>
                                )}
                            </div>
                            {chosen.length > 0 && (
                                <div className="sticky bottom-[calc(var(--bottom-height)+var(--safe-bottom))] z-5 grid gap-2 rounded-b-panel border-t border-border bg-selected p-2 text-sm shell:static">
                                    <p role="status">
                                        Đã chọn <b>{chosen.length} đơn</b>
                                        {totalOf(chosen) > 0 &&
                                            ` · tổng ${money(totalOf(chosen))}`}
                                    </p>
                                    <Button onClick={() => setBulk(true)}>
                                        <Check aria-hidden />
                                        Duyệt {chosen.length} đơn
                                    </Button>
                                </div>
                            )}
                        </>
                    }
                    detail={
                        current ? (
                            <RequestView
                                key={`${job}-${current.no}`}
                                request={current}
                                locked={past}
                                badge={
                                    past ? (
                                        <StatusBadge
                                            tone={statusOf(current).tone}
                                        >
                                            {statusOf(current).text}
                                        </StatusBadge>
                                    ) : (
                                        <Due due={current.due} />
                                    )
                                }
                                onBack={() => open()}
                                notice={lacking && <LackNotice />}
                                actions={
                                    past ? (
                                        <p className="px-1 text-sm">
                                            <b>{doneText(current)}.</b>{" "}
                                            <span className="text-ink-secondary">
                                                {whereIs(current)}.
                                            </span>
                                        </p>
                                    ) : working ? (
                                        <WorkActions
                                            request={current}
                                            onDone={(note, files) =>
                                                finish(
                                                    advance(
                                                        current,
                                                        clock,
                                                        note,
                                                        files,
                                                    ),
                                                    `Đã làm xong đơn #${current.no}, đã báo ${person(current.by).name}`,
                                                )
                                            }
                                            onStuck={(why, until) =>
                                                patch(
                                                    current.no,
                                                    {
                                                        steps: withNow(
                                                            current,
                                                            {
                                                                stuck: {
                                                                    why,
                                                                    until,
                                                                    when: clock,
                                                                },
                                                            },
                                                        ),
                                                    },
                                                    `Đã báo ${person(current.by).name}`,
                                                )
                                            }
                                        />
                                    ) : (
                                    <>
                                        {!writing && !comment && (
                                            <Button
                                                variant="ghost"
                                                className="basis-full shell:hidden"
                                                onClick={() => setWriting(true)}
                                            >
                                                <MessageSquarePlus
                                                    aria-hidden
                                                />
                                                Thêm ý kiến
                                            </Button>
                                        )}
                                        <Button
                                            variant="ghost"
                                            className="px-2.5"
                                            onClick={() => setAsking("reject")}
                                        >
                                            Từ chối
                                        </Button>
                                        <Button
                                            variant="outline"
                                            className="px-2.5"
                                            onClick={() => setAsking("return")}
                                        >
                                            Trả lại
                                        </Button>
                                        <Button
                                            variant="outline"
                                            className="px-2.5"
                                            onClick={() => setAsking("more")}
                                        >
                                            Hỏi thêm
                                        </Button>
                                        <Input
                                            key={String(writing)}
                                            autoFocus={writing}
                                            aria-label="Ý kiến kèm theo"
                                            placeholder="Ý kiến kèm theo, nếu có"
                                            maxLength={500}
                                            className={cn(
                                                "order-first min-w-0 basis-full shell:order-none shell:block shell:flex-1 shell:basis-0",
                                                !writing &&
                                                    !comment &&
                                                    "hidden",
                                            )}
                                            value={comment}
                                            onChange={(event) =>
                                                setComments((last) => ({
                                                    ...last,
                                                    [current.no]:
                                                        event.target.value,
                                                }))
                                            }
                                        />
                                        <Button
                                            className="min-w-24 max-shell:grow"
                                            disabled={lacking}
                                            onClick={() => setAsking("approve")}
                                        >
                                            <Check aria-hidden />
                                            {verb}
                                        </Button>
                                    </>
                                    )
                                }
                            />
                        ) : (
                            <EmptyState
                                title="Chưa chọn đơn"
                                description="Chọn một đơn ở danh sách bên trái."
                            />
                        )
                    }
                />
            )}
            {current && asking === "more" && (
                <AskDialog
                    request={current}
                    onClose={() => setAsking(undefined)}
                />
            )}
            {current && asking && asking !== "more" && (
                <Ask
                    key={`${current.no}-${asking}`}
                    choice={asking}
                    verb={asking === "approve" ? verb : words[asking].verb}
                    digital={asking === "approve" && signing === "digital"}
                    unsigned={asking === "approve" && unsigned}
                    signature={
                        asking === "approve" && signing === "image"
                            ? signatures[me]
                            : undefined
                    }
                    request={current}
                    comment={comment}
                    onClose={() => setAsking(undefined)}
                    onConfirm={(note) =>
                        finish(
                            asking === "approve"
                                ? advance(current, clock, comment.trim())
                                : stop(current, asking, clock, note),
                            `${{ approve: "Đã duyệt", return: "Đã trả lại", reject: "Đã từ chối" }[asking]} đơn #${current.no}`,
                        )
                    }
                />
            )}
            {bulk && (
                <BulkDialog
                    list={chosen}
                    signature={signatures[me]}
                    onDrop={(one) => {
                        toggle(one);
                        if (chosen.length === 1) setBulk(false);
                    }}
                    onClose={() => setBulk(false)}
                    onConfirm={() => {
                        setBulk(false);
                        setPicked(undefined);
                        for (const one of chosen)
                            patch(
                                one.no,
                                advance(one, clock),
                                `Đã duyệt ${chosen.length} đơn`,
                            );
                        open();
                    }}
                />
            )}
        </>
    );
}

/** Số phép là thông tin riêng, nên chỉ báo là Nhân sự cần xem lại. */
export const LackNotice = () => (
    <Alert
        tone="warning"
        title="Nhân sự cần kiểm tra lại đơn này nên chưa duyệt được."
    >
        Đã báo {staff().find(({ dept }) => dept === "Nhân sự")?.name}.
    </Alert>
);

/** Nhắc thêm chữ ký, chỉ hiện lúc sắp duyệt. */
function NoSignature() {
    const { trip } = useSketch();
    return (
        <p className="flex flex-wrap items-center gap-x-2 rounded-control bg-surface-muted px-3 py-1 text-sm">
            Bạn chưa có chữ ký, ô ký sẽ hiện dấu “Đã duyệt”.
            {!trip && (
                <Link
                    to={`${root}/tai-khoan`}
                    className="inline-flex min-h-9 items-center gap-1 font-semibold text-info underline"
                >
                    <PenLine aria-hidden className="size-4" />
                    Thêm chữ ký
                </Link>
            )}
        </p>
    );
}

function BulkDialog({
    list,
    signature,
    onDrop,
    onClose,
    onConfirm,
}: {
    list: Request[];
    signature?: string;
    onDrop: (no: number) => void;
    onClose: () => void;
    onConfirm: () => void;
}) {
    const signed = list.filter((one) => signingOf(one) === "image");
    return (
        <Dialog
            shown
            onDismiss={onClose}
            title={`Duyệt ${list.length} đơn?`}
            description="Bỏ khỏi danh sách những đơn bạn muốn xem lại."
            actions={(close) => (
                <>
                    <Button variant="outline" onClick={close}>
                        Quay lại
                    </Button>
                    <Button onClick={onConfirm}>
                        <Check aria-hidden />
                        Duyệt {list.length} đơn
                    </Button>
                </>
            )}
        >
            <div className="grid gap-3 text-sm">
                <ul className="divide-y divide-border rounded-panel border border-border">
                    {list.map((one) => (
                        <li
                            key={one.no}
                            className="flex items-center gap-2 py-1 ps-3"
                        >
                            <div className="min-w-0 flex-1">
                                <p className="font-semibold break-words">
                                    {one.type} #{one.no}
                                </p>
                                <p className="break-words text-ink-secondary">
                                    {person(one.by).name}
                                    {" · "}
                                    {one.amount
                                        ? money(one.amount)
                                        : one.brief}
                                </p>
                            </div>
                            <IconButton
                                label={`Bỏ đơn #${one.no}`}
                                onClick={() => onDrop(one.no)}
                            >
                                <X aria-hidden />
                            </IconButton>
                        </li>
                    ))}
                </ul>
                {totalOf(list) > 0 && (
                    <p>
                        Tổng <b>{money(totalOf(list))}</b>
                    </p>
                )}
                {signed.length > 0 &&
                    (signature ? (
                        <div className="flex items-center gap-3 rounded-control border border-border px-3 py-1">
                            <SignatureImage
                                value={signature}
                                name={person(me).name}
                                className="h-12 w-28 shrink-0"
                            />
                            <span>
                                Chữ ký này sẽ hiện trên đơn{" "}
                                {signed.map((one) => `#${one.no}`).join(", ")}.
                            </span>
                        </div>
                    ) : (
                        <NoSignature />
                    ))}
            </div>
        </Dialog>
    );
}

/** Sau khi bấm thì đơn tới ai. */
function nextText(request: Request, choice: Choice) {
    const { steps, by } = request;
    const who = (id: string) => `${person(id).name}, ${person(id).title}`;
    if (choice === "return") return `${who(by)}, để sửa`;
    if (choice === "reject") return `Đơn dừng, báo cho ${person(by).name}`;
    const next = steps.find(({ state }) => state === "next");
    if (!next) return `Duyệt xong, báo cho ${person(by).name}`;
    if (isWork(next) && isHeld({ ...request, status: "working" }))
        return `${who(by)}, in ra ký tay rồi gắn bản đã ký. Sau đó ${who(next.who)} (${next.what})`;
    return isWork(next) ? `${who(next.who)} (${next.what})` : who(next.who);
}

const words = {
    approve: { verb: "Duyệt", help: "Kiểm tra lại trước khi duyệt." },
    return: { verb: "Trả lại", help: "Người gửi sửa rồi gửi lại cho bạn." },
    reject: {
        verb: "Từ chối",
        help: "Đơn dừng lại tại đây. Người gửi đọc được lý do.",
    },
};

export function Ask({
    choice,
    verb,
    digital,
    unsigned,
    signature,
    request,
    comment,
    onClose,
    onConfirm,
}: {
    choice: Choice;
    verb: string;
    /** Chưa ký số được, nên chỉ báo cho biết. */
    digital: boolean;
    /** Tôi chưa có chữ ký mà đơn dùng hình chữ ký. */
    unsigned: boolean;
    /** Hình chữ ký sẽ hiện trên đơn sau lần bấm này. */
    signature?: string;
    request: Request;
    comment: string;
    onClose: () => void;
    /** Ý kiến khi duyệt, hoặc lý do khi trả lại và từ chối. */
    onConfirm: (note: string) => void;
}) {
    const { viewer } = useSketch();
    // Chữ đã gõ ở ô ý kiến được mang sang làm lý do.
    const [reason, setReason] = useState(comment);
    const [invalid, setInvalid] = useState(false);
    const { help } = words[choice];
    const { type, no, by, amount } = request;
    const stand = standFor(request);
    const questions =
        choice === "approve" ? openQuestions(request, viewer) : [];
    if (digital)
        return (
            <Dialog
                shown
                onDismiss={onClose}
                title="Chưa nối nhà cung cấp chữ ký số"
                description="Loại đơn này cần chữ ký số. Khi quản trị nối nhà cung cấp, bạn sẽ ký ngay tại đây. Đơn chưa được duyệt."
                actions={(close) => <Button onClick={close}>Đã hiểu</Button>}
            />
        );
    return (
        <Dialog
            shown
            onDismiss={onClose}
            title={`${verb} đơn này?`}
            description={help}
            actions={(close) => (
                <>
                    <Button variant="outline" onClick={close}>
                        Quay lại
                    </Button>
                    <Button
                        variant={
                            choice === "reject" ? "destructive" : "primary"
                        }
                        onClick={() => {
                            if (choice !== "approve" && !reason.trim())
                                return setInvalid(true);
                            onConfirm(reason.trim());
                        }}
                    >
                        {verb}
                    </Button>
                </>
            )}
        >
            <div className="grid gap-4">
                <DetailList
                    items={[
                        { label: "Loại đơn", value: `${type} #${no}` },
                        { label: "Người gửi", value: person(by).name },
                        ...(amount
                            ? [{ label: "Số tiền", value: money(amount) }]
                            : []),
                        ...(choice === "approve"
                            ? [
                                  {
                                      label: "Ý kiến",
                                      value: comment.trim() || "Không có",
                                  },
                              ]
                            : []),
                    ]}
                />
                <p className="rounded-control bg-info-soft p-3 text-sm text-info">
                    <b>Tiếp theo:</b> {nextText(request, choice)}
                </p>
                {questions.map(({ to, text }, at) => (
                    <Alert
                        key={at}
                        tone="warning"
                        title={`Bạn đã hỏi ${person(to).name}, chưa có trả lời`}
                    >
                        “{text}”
                    </Alert>
                ))}
                {stand && choice === "approve" && (
                    <p className="text-sm">
                        Ô ký ghi tên và chức danh của bạn, kèm dòng “
                        {standText(stand)}”.
                    </p>
                )}
                {unsigned && <NoSignature />}
                {signature && (
                    <div className="flex items-center gap-3 rounded-control border border-border px-3 py-1 text-sm">
                        <SignatureImage
                            value={signature}
                            name={person(viewer).name}
                            className="h-14 w-32"
                        />
                        Chữ ký này sẽ hiện trên đơn.
                    </div>
                )}
                {choice !== "approve" && (
                    <Field
                        label={choice === "return" ? "Cần sửa gì" : "Lý do"}
                        required
                        error={
                            invalid && !reason.trim()
                                ? "Viết vài chữ để người gửi biết."
                                : undefined
                        }
                    >
                        {(attributes) => (
                            <Textarea
                                {...attributes}
                                maxLength={500}
                                value={reason}
                                onChange={(event) =>
                                    setReason(event.target.value)
                                }
                            />
                        )}
                    </Field>
                )}
            </div>
        </Dialog>
    );
}
