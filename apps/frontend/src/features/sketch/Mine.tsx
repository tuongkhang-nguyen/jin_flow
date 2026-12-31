import { useState } from "react";
import {
    Link,
    useNavigate,
    useParams,
    useSearchParams,
} from "react-router";
import { Plus, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Segments, StatusBadge } from "@/components/ui/display";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Input } from "@/components/ui/form";
import { ConfirmationDialog } from "@/components/ui/overlay";
import { fold } from "@/lib/text";
import { cn } from "@/lib/utils";
import type { Unsent } from "./context";
import {
    Blank,
    PageTitle,
    RequestRow,
    RequestView,
    root,
    Split,
    useSketch,
} from "./bits";
import { advance, reopen } from "./act";
import { ChangeDialog, leaveOf, started } from "./change";
import {
    findType,
    typeOf,
    me,
    person,
    types,
    type Request,
} from "./data";
import { approves } from "./typebook";
import { ConfirmDone, DoneNotice } from "./work";
import { TypeTile } from "./palette";
import { useRequests } from "./store";
import { noNeed } from "./flow";
import { chatTag } from "./talk";
import {
    daysLeft,
    debtOf,
    hasApproval,
    heldSlot,
    isDue,
    isOwed,
    nowOf,
    statusOf,
    toConfirm,
    whereIs,
} from "./status";
import { leaveText, periodText, slotText } from "./workdays";

/** returned là đơn chờ tôi: cần sửa, gắn bản đã ký, xác nhận đã xong, hoặc tới hạn quyết toán. */
type Tab = "draft" | "waiting" | "returned" | "done";
const tabOf = (request: Request): Tab =>
    request.status === "returned" ||
    isOwed(request) ||
    toConfirm(request) ||
    isDue(request)
        ? "returned"
        : request.status === "waiting" || request.status === "working"
          ? "waiting"
          : "done";

export function Mine() {
    const {
        amount,
        unsaved,
        patch,
        clock,
        drafts: saved,
        dropDraft,
    } = useSketch();
    const { mine: all } = useRequests();
    const drafts = amount === "empty" ? [] : saved;
    const { no } = useParams();
    const navigate = useNavigate();
    const [query] = useSearchParams();
    /** Đang xin đổi ngày hoặc hủy nghỉ. */
    const [changing, setChanging] = useState<"move" | "cancel">();
    const linked = all.find((one) => String(one.no) === no);
    const [chosen, setTab] = useState<Tab>(
        query.has("nhap")
            ? "draft"
            : all.some((one) => tabOf(one) === "returned")
              ? "returned"
              : "waiting",
    );
    /** Đang mở một đơn thì theo đúng nhóm của đơn đó, kể cả khi đơn vừa đổi tình trạng. */
    const tab = linked ? tabOf(linked) : chosen;
    const [search, setSearch] = useState("");
    const [limit, setLimit] = useState(25);
    const count = (one: Tab) => all.filter((r) => tabOf(r) === one).length;
    const found = all.filter(
        (one) =>
            tabOf(one) === tab &&
            fold(`#${one.no} ${one.type} ${one.brief}`).includes(
                fold(search.trim()),
            ),
    );
    const opened = found.find((one) => String(one.no) === no);
    const current = opened ?? found[0];
    const open = (next?: number) =>
        void navigate(`${root}/don-cua-toi${next ? `/${next}` : ""}`);
    const create = (id = "") => void navigate(`${root}/tao-don/${id}`);
    const again = (edit = false) =>
        create(
            `${typeOf(current?.type ?? "").id}?${edit ? "sua" : "tu"}=${current?.no}`,
        );
    const booking = current && heldSlot(current);
    const debt = current && debtOf(current);
    const settle = debt && debt.by === me && (
        <Button
            className="ms-auto"
            onClick={() =>
                debt.stage === "open"
                    ? create(`settle?ung=${debt.no}`)
                    : open(debt.settleNo)
            }
        >
            {debt.stage === "open"
                ? "Làm quyết toán"
                : `Xem đơn quyết toán #${debt.settleNo}`}
        </Button>
    );
    const withdraw = () => {
        if (!current) return;
        patch(
            current.no,
            {
                status: "taken",
                steps: [
                    ...current.steps.map((step) =>
                        step.state === "now"
                            ? {
                                  ...step,
                                  state: "next" as const,
                                  when: booking
                                      ? "đã hủy đặt chỗ"
                                      : "đơn đã rút trước khi duyệt",
                              }
                            : step,
                    ),
                    {
                        who: me,
                        what: "Rút đơn",
                        state: "done",
                        when: "08:30 28/12",
                    },
                ],
            },
            booking
                ? `Đã hủy đặt chỗ ở đơn #${current.no}`
                : `Đã rút đơn #${current.no}`,
        );
        // Rút yêu cầu đổi ngày thì đơn gốc trở lại bình thường.
        if (current.change)
            patch(current.change.of, { pending: undefined });
        setTab(tab);
        open();
    };
    const leave =
        current?.status === "approved" ? leaveOf(current) : undefined;
    const release = booking && (
        <ConfirmationDialog
            trigger="Hủy đặt chỗ"
            triggerVariant="ghost"
            title={`Hủy đặt ${booking.place}?`}
            description={`${slotText(booking.leave)}. Người khác sẽ đặt được giờ này.`}
            confirmLabel="Hủy đặt chỗ"
            onConfirm={withdraw}
        />
    );
    return (
        <>
            <PageTitle
                title="Đơn của tôi"
                className={opened && "hidden shell:flex"}
            >
                <Button
                    size="small"
                    className="ms-auto"
                    variant={tab === "returned" ? "outline" : "primary"}
                    onClick={() => create()}
                >
                    <Plus aria-hidden />
                    Tạo đơn
                </Button>
            </PageTitle>
            {!all.length && !drafts.length ? (
                <Blank
                    icon={Send}
                    color="sky"
                    title="Bạn chưa gửi đơn nào"
                    description="Bấm Tạo đơn, chọn loại đơn rồi điền. Đơn đang ở đâu sẽ hiện tại đây."
                />
            ) : (
                <Split
                    opened={Boolean(opened)}
                    list={
                        <>
                            <div className="grid gap-2 border-b border-border p-2">
                                <Segments
                                    label="Tình trạng đơn"
                                    className="w-full [&_button]:flex-1 [&_button]:px-1 [&_button]:text-xs [&_button]:whitespace-nowrap"
                                    value={tab}
                                    onChange={(next) => {
                                        setTab(next);
                                        open();
                                    }}
                                    options={[
                                        {
                                            value: "draft",
                                            label: `Nháp ${drafts.length}`,
                                        },
                                        {
                                            value: "returned",
                                            label: `Chờ tôi bổ sung ${count("returned")}`,
                                        },
                                        {
                                            value: "waiting",
                                            label: `Đang chờ ${count("waiting")}`,
                                        },
                                        {
                                            value: "done",
                                            label: `Đã xong ${count("done")}`,
                                        },
                                    ]}
                                />
                                <Input
                                    type="search"
                                    aria-label="Tìm đơn của tôi"
                                    placeholder="Tìm số đơn, loại đơn"
                                    className={cn(
                                        "shell:min-h-9 shell:py-1",
                                        tab === "draft" && "hidden",
                                    )}
                                    value={search}
                                    onChange={(event) =>
                                        setSearch(event.target.value)
                                    }
                                />
                            </div>
                            <div className="min-h-0 flex-1 overflow-y-auto">
                                {tab === "draft" && (
                                    <Drafts list={drafts} onDrop={dropDraft} />
                                )}
                                {found.slice(0, limit).map((one) => (
                                    <RequestRow
                                        key={one.no}
                                        request={one}
                                        line={whereIs(one)}
                                        tags={[
                                            one.filedBy &&
                                                (one.by === me
                                                    ? `Do ${person(one.filedBy).name} nộp hộ`
                                                    : `Nộp hộ ${person(one.by).name}`),
                                            chatTag(one),
                                            nowOf(one)?.stuck &&
                                                `Dự kiến xong ${nowOf(one)?.stuck?.until}`,
                                            one.pending !== undefined &&
                                                `Đang xin thay đổi ở đơn #${one.pending}`,
                                        ]}
                                        badge={
                                            tab === "waiting" ? (
                                                one.status === "working" &&
                                                hasApproval(one) ? (
                                                    <StatusBadge tone="info">
                                                        Đã duyệt
                                                    </StatusBadge>
                                                ) : (
                                                    <span className="text-xs text-ink-secondary">
                                                        gửi {one.sent}
                                                    </span>
                                                )
                                            ) : (
                                                <StatusBadge
                                                    tone={statusOf(one).tone}
                                                >
                                                    {statusOf(one).text}
                                                </StatusBadge>
                                            )
                                        }
                                        open={one === current}
                                        onOpen={() => open(one.no)}
                                    />
                                ))}
                                {!found.length && tab !== "draft" && (
                                    <EmptyState
                                        title="Không có đơn nào"
                                        description="Xem các mục khác ở trên, hoặc thử từ khác."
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
                        </>
                    }
                    detail={
                        current ? (
                            <RequestView
                                key={current.no}
                                request={current}
                                badge={
                                    <StatusBadge tone={statusOf(current).tone}>
                                        {statusOf(current).text}
                                    </StatusBadge>
                                }
                                notice={<Notice request={current} />}
                                onBack={() => open()}
                                actions={
                                    toConfirm(current) ? (
                                        <ConfirmDone
                                            request={current}
                                            onYes={() => {
                                                patch(
                                                    current.no,
                                                    advance(current, clock),
                                                    `Đơn #${current.no} đã xong`,
                                                );
                                                open(current.no);
                                            }}
                                            onNo={(why) => {
                                                patch(
                                                    current.no,
                                                    reopen(current, clock, why),
                                                    "Đã báo người xử lý làm tiếp",
                                                );
                                                open(current.no);
                                            }}
                                        />
                                    ) : isOwed(current) ? (
                                        <span className="px-1 text-sm">
                                            {whereIs(current)}.
                                        </span>
                                    ) : isDue(current) ? (
                                        <>
                                            <span className="text-sm text-ink-secondary">
                                                {whereIs(current)}
                                            </span>
                                            {settle}
                                        </>
                                    ) : tab === "waiting" ? (
                                        <>
                                            <span className="text-sm text-ink-secondary">
                                                {whereIs(current)}
                                            </span>
                                            <span className="ms-auto flex gap-2">
                                                {release}
                                                {current.status ===
                                                    "waiting" && (
                                                    <ConfirmationDialog
                                                        trigger="Rút đơn"
                                                        triggerVariant="ghost"
                                                        title={`Rút ${current.type} #${current.no}?`}
                                                        description="Đơn dừng lại, người duyệt không còn thấy đơn trong việc cần xử lý."
                                                        confirmLabel="Rút đơn"
                                                        onConfirm={withdraw}
                                                    />
                                                )}
                                                <Button
                                                    variant="outline"
                                                    onClick={() => unsaved("Đã gửi lời nhắc")}
                                                >
                                                    Nhắc người đang giữ
                                                </Button>
                                            </span>
                                        </>
                                    ) : tab === "returned" ? (
                                        <>
                                            <ConfirmationDialog
                                                trigger="Rút đơn"
                                                triggerVariant="ghost"
                                                title={`Rút ${current.type} #${current.no}?`}
                                                description="Đơn dừng lại và không gửi lại được nữa."
                                                confirmLabel="Rút đơn"
                                                onConfirm={withdraw}
                                            />
                                            <Button
                                                className="ms-auto"
                                                onClick={() => again(true)}
                                            >
                                                Sửa và gửi lại
                                            </Button>
                                        </>
                                    ) : (
                                        <>
                                            {release}
                                            {leave &&
                                                !current.pending &&
                                                (started(leave) ? (
                                                    <span className="text-sm text-ink-secondary">
                                                        Đã tới ngày nghỉ. Liên
                                                        hệ nhân sự để điều
                                                        chỉnh.
                                                    </span>
                                                ) : (
                                                    <>
                                                        <Button
                                                            variant="ghost"
                                                            className="px-2.5"
                                                            onClick={() =>
                                                                setChanging(
                                                                    "cancel",
                                                                )
                                                            }
                                                        >
                                                            Hủy nghỉ
                                                        </Button>
                                                        <Button
                                                            variant="outline"
                                                            className="px-2.5"
                                                            onClick={() =>
                                                                setChanging(
                                                                    "move",
                                                                )
                                                            }
                                                        >
                                                            Đổi ngày nghỉ
                                                        </Button>
                                                    </>
                                                ))}
                                            {!current.change && (
                                                <Button
                                                    variant="outline"
                                                    className={debt ? "" : "ms-auto"}
                                                    onClick={() => again()}
                                                >
                                                    Tạo đơn giống đơn này
                                                </Button>
                                            )}
                                            {settle}
                                        </>
                                    )
                                }
                            />
                        ) : (
                            <EmptyState
                                title={
                                    tab === "draft"
                                        ? "Đơn chưa gửi"
                                        : "Chưa chọn đơn"
                                }
                                description={
                                    tab === "draft"
                                        ? "Bấm một đơn nháp để điền tiếp. Chỉ bạn thấy đơn nháp."
                                        : "Chọn một đơn ở danh sách bên trái."
                                }
                            />
                        )
                    }
                />
            )}
            {current && changing && (
                <ChangeDialog
                    request={current}
                    cancel={changing === "cancel"}
                    onClose={() => setChanging(undefined)}
                />
            )}
        </>
    );
}

function Drafts({
    list,
    onDrop,
}: {
    list: Unsent[];
    onDrop: (id: number) => void;
}) {
    if (!list.length)
        return (
            <EmptyState
                title="Không có đơn nháp"
                description="Khi điền dở, bấm Lưu nháp để điền tiếp sau."
            />
        );
    return list.map(({ id, typeId, by, saved }) => {
        const type = findType(typeId) ?? types[0]!;
        return (
            <div
                key={id}
                className="flex items-center gap-1 border-b border-border pe-1"
            >
                <Link
                    to={`${root}/tao-don/${typeId}?nhap=${id}`}
                    className="flex min-w-0 flex-1 gap-3 px-3 py-2 text-sm hover:bg-surface-muted"
                >
                    <TypeTile
                        icon={type.icon}
                        color={type.color}
                        category={type.category}
                    />
                    <span className="grid min-w-0 leading-5">
                        <span className="truncate font-semibold">
                            {type.name}
                        </span>
                        <span className="text-ink-secondary">
                            Lưu {saved}
                            {by !== me && ` · nộp hộ ${person(by).name}`}
                        </span>
                        <span className="font-semibold text-info">
                            Điền tiếp
                        </span>
                    </span>
                </Link>
                <ConfirmationDialog
                    trigger="Xóa"
                    triggerVariant="ghost"
                    triggerSize="small"
                    triggerLabel={`Xóa đơn nháp ${type.name}`}
                    title={`Xóa đơn nháp ${type.name}?`}
                    description="Những gì đã điền sẽ mất."
                    confirmLabel="Xóa"
                    onConfirm={() => onDrop(id)}
                />
            </div>
        );
    });
}

function Notice({ request }: { request: Request }) {
    const { status, steps, due, pending, seq, by, change } = request;
    const holder = steps.find(({ state }) => state === "now");
    const moved = holder?.moved;
    const leave = leaveOf(request);
    if (toConfirm(request)) return <DoneNotice request={request} />;
    const debt = debtOf(request);
    if (debt?.stage === "open") {
        const left = daysLeft(debt.due);
        return (
            <Alert
                tone={left < 0 ? "error" : left <= 7 ? "warning" : "info"}
                title={
                    left < 0
                        ? `Quá hạn hoàn ứng ${-left} ngày`
                        : `Cần quyết toán trước ngày ${debt.due}`
                }
            >
                Gửi đơn Quyết toán tạm ứng kèm hóa đơn, chứng từ của các khoản
                đã chi.
            </Alert>
        );
    }
    if (holder?.stuck)
        return (
            <Alert
                tone="warning"
                title={`${person(holder.who).name} chưa làm được: ${holder.what}`}
            >
                {holder.stuck.why} Dự kiến xong ngày {holder.stuck.until}.
            </Alert>
        );
    const booking = heldSlot(request);
    if (booking && status === "approved")
        return (
            <Alert tone="success" title="Đã giữ chỗ">
                {booking.place}, {slotText(booking.leave)}. Bạn hủy được trước
                giờ dùng.
            </Alert>
        );
    if (seq && status === "working" && holder)
        return (
            <Alert tone="success" title={`Đã gửi. ${noNeed}`}>
                {person(holder.who).name} đang làm: {holder.what}.
            </Alert>
        );
    if (pending)
        return (
            <Alert title={`Đang xin thay đổi ở đơn #${pending}`}>
                Trong lúc chờ duyệt, đơn này vẫn có hiệu lực với ngày nghỉ cũ.{" "}
                <Link
                    to={`${root}/don-cua-toi/${pending}`}
                    className="font-semibold underline"
                >
                    Xem yêu cầu
                </Link>
            </Alert>
        );
    if (seq && status === "waiting" && holder)
        return (
            <div className="grid gap-2">
                <Alert
                    tone="success"
                    title={`Đã gửi. Đơn đang chờ ${person(holder.who).name}, ${person(holder.who).title}`}
                >
                    {moved ? `${moved}.` : holder.when}
                </Alert>
                {leave &&
                    by === me &&
                    !change &&
                    approves(me) && (
                        <Alert title="Bạn có muốn nhờ người duyệt thay trong thời gian này?">
                            Bạn nghỉ {leaveText(leave)},{" "}
                            {periodText(leave)}. Đơn cần bạn duyệt sẽ không phải
                            chờ tới khi bạn về.{" "}
                            <Link
                                to={`${root}/uy-quyen?tu=${encodeURIComponent(leave.from)}&den=${encodeURIComponent(leave.to)}`}
                                className="font-semibold underline"
                            >
                                Nhờ người duyệt thay
                            </Link>
                        </Alert>
                    )}
            </div>
        );
    if (moved && status === "waiting")
        return <Alert title="Đơn chuyển sang người khác">{moved}.</Alert>;
    const step = steps.find(
        ({ state }) => state === "returned" || state === "rejected",
    );
    if (step)
        return (
            <Alert
                tone={status === "returned" ? "warning" : "error"}
                title={`${person(step.who).name} ${step.when}`}
            >
                {step.note}
            </Alert>
        );
    if (due.level === "late")
        return (
            <Alert
                tone="warning"
                title={`Người duyệt đã ${due.text.toLowerCase()}`}
            >
                Bạn có thể bấm Nhắc người đang giữ.
            </Alert>
        );
    return null;
}
