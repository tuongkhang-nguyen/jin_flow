// Trọn luồng một đơn: người gửi điền, từng người duyệt, người xử lý, rồi kết quả về người gửi.
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Bell, Check, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Segments, StatusBadge } from "@/components/ui/display";
import { Alert } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import type { Typed } from "../requests/forms";
import { advance as moveOn, reopen, resend, stop as stopAt } from "./act";
import {
    Avatar,
    PageTitle,
    RequestView,
    root,
    SketchContext,
    useSketch,
} from "./bits";
import {
    codeOf,
    person,
    editable,
    sheetOf,
    findType,
    liveTypes,
    signingOf,
    type Request,
    type RequestType,
    type Step,
} from "./data";
import { advanceLabel, documents } from "./documents";
import { Filling, requestFrom } from "./filling";
import { shortMoney } from "./flow";
import { Ask, LackNotice, type Choice } from "./Inbox";
import { lacksLeave, trial, useBalances } from "./store";
import {
    answer,
    exampleOf,
    linkText,
    noOrder,
    presets,
    type Answer,
} from "./sheet";
import { signings } from "./signing";
import { nobody, today } from "./people";
import {
    confirmWords,
    hasApproval,
    heldSlot,
    isOwed,
    paperOf,
    statusOf,
    toConfirm,
} from "./status";
import { AskDialog } from "./talk";
import { ConfirmDone, DoneNotice, WorkActions, withNow } from "./work";

/** Chữ ký số chưa nối, nên ở đây đơn đó được thử bằng cách in ra ký tay. */
const isDigital = ({ formal }: RequestType) => formal.signing === "digital";
const choicesNow = () =>
    liveTypes().map((type) =>
        isDigital(type)
            ? { ...type, formal: { ...type.formal, signing: "paper" as const } }
            : type,
    );
const senders = [
    "an",
    "phuc",
    "quan",
    "son",
    "nhan",
    "phong",
    "khanh",
    "oanh",
    "thanh",
];
const cases = [
    {
        to: "van-hanh?mo=136",
        title: "Một đơn không tìm được người duyệt",
        about: "Đơn của Đặng Minh Quân kẹt vì chưa có phòng ban.",
    },
    {
        to: "thanh-vien?mo=tuan",
        title: "Một người nghỉ việc",
        about: "Phan Anh Tuấn đang giữ nhiều đơn và là trưởng phòng CNTT. Bấm Nghỉ việc và bàn giao.",
    },
    {
        to: "thanh-vien?mo=nv35",
        title: "Nhân viên mới chưa có quản lý",
        about: `${person("nv35").name} chưa có phòng ban và quản lý nên đơn làm thêm giờ đang kẹt.`,
    },
    {
        to: "loai-don/sua/purchase?buoc=duyet",
        title: "Đổi một bước duyệt",
        about: "Đề nghị mua hàng là đơn chi tiền, nên Kế toán trưởng hoặc Giám đốc phải xác nhận.",
    },
];
/** Ai đang nhờ ai duyệt thay trong lúc thử. */
const stands: Record<
    string,
    { from: string; to: string; limit?: number } | undefined
> = {
    none: undefined,
    khanh: { from: "phong", to: "khanh" },
    oanh: { from: "khanh", to: "oanh" },
    "giang-khanh": { from: "giang", to: "khanh" },
    "giang-oanh": { from: "giang", to: "oanh" },
    "giang-mai": { from: "giang", to: "mai" },
    "giang-mai-100": { from: "giang", to: "mai", limit: 100_000_000 },
};
/** Ví dụ thanh toán dùng hóa đơn riêng, để không trùng đơn #126 trong Việc cần xử lý. */
const sampleOf = (id: string): Record<string, Answer> | undefined =>
    documents[id] && {
        ...documents[id].sample,
        // Ngân sách Thiết bị văn phòng đang có đơn #128 chờ duyệt.
        ...(id === "purchase" && { "Ngân sách": "Công nghệ thông tin" }),
        ...(trial.advance &&
            id === "settle" && { [advanceLabel]: trial.advance.text }),
        ...(id === "payment" && {
            "Số hóa đơn": "HD-VIDU-0002027",
            "Đơn mua hàng đã duyệt": noOrder,
            "Chứng từ kèm theo": [
                "hoa-don-vi-du-0002027.pdf",
                "bien-ban-giao-nhan-lich.pdf",
            ],
        }),
    };
const no = 190;

/** Mỗi việc cách nhau 45 phút, bắt đầu 08:30 28/12. */
const clockAt = (count: number) => {
    const minutes = 8 * 60 + 30 + count * 45;
    const two = (value: number) => String(value).padStart(2, "0");
    return `${two(Math.floor(minutes / 60) % 24)}:${two(minutes % 60)} ${28 + Math.floor(minutes / 1440)}/12`;
};

export function Journey() {
    const [round, setRound] = useState(0);
    return <Trip key={round} onRestart={() => setRound(round + 1)} />;
}

function Trip({ onRestart }: { onRestart: () => void }) {
    const outer = useSketch();
    const [typeId, setTypeId] = useState("purchase");
    const [sender, setSender] = useState("an");
    const [stand, setStand] = useState("none");
    const [filled, setFilled] = useState(true);
    const [after, setAfter] = useState(false);
    /** Trống là còn đang chọn đơn để thử. */
    const [typed, setTyped] = useState<Typed>();
    const [request, setRequest] = useState<Request>();
    /** Đang sửa đơn bị trả lại. */
    const [fixing, setFixing] = useState(false);
    const [events, setEvents] = useState(0);
    const [side, setSide] = useState<"holder" | "sender">("holder");
    const [asking, setAsking] = useState<Choice | "more">();
    const [comment, setComment] = useState("");
    const choices = choicesNow();
    const type = choices.find(({ id }) => id === typeId) ?? choices[0]!;
    const digital = isDigital(findType(type.id)!);
    const clock = clockAt(events);
    const balance = useBalances()(sender, request);
    const lacking = Boolean(request) && lacksLeave(request!, balance);

    const step = request?.steps.find(({ state }) => state === "now");
    const question = request?.chat?.find((one) => !one.answer);
    /** Đang chờ người gửi gắn bản đã ký. */
    const owed = Boolean(request && isOwed(request));
    /** Người đang phải làm việc tiếp theo. */
    const holder = question?.to ?? (owed ? sender : step?.who) ?? sender;
    /** Vai còn lại để xem thử: người gửi, hoặc người xử lý đang chờ bản đã ký. */
    const other = owed ? (step?.who ?? sender) : sender;
    const viewer =
        !request || fixing || holder === nobody.id
            ? sender
            : side === "sender"
              ? other
              : holder;
    const nameOf = (id: string) => person(id).name;
    const tick = () => {
        setEvents((last) => last + 1);
        setSide("holder");
        setAsking(undefined);
        setComment("");
        window.scrollTo(0, 0);
    };

    // Đơn tạm ứng thử chỉ có trong trang này.
    useEffect(
        () => () => {
            trial.advance = undefined;
        },
        [],
    );
    function begin() {
        if (typeId === "settle") {
            const code = "TU-2026-0189";
            const amount = 6_000_000;
            trial.advance = {
                no: 189,
                code,
                by: sender,
                amount,
                text: linkText(code, "In tài liệu tập huấn", amount),
                due: "30/12/2026",
                stage: "open",
            };
        }
        const example = sampleOf(typeId);
        setTyped(
            filled
                ? exampleOf(
                      type.fields,
                      {},
                      example && answer(type.fields, example),
                  )
                : presets(type.fields),
        );
        window.scrollTo(0, 0);
    }

    /** Bước hiện tại xong thì tới bước kế, báo tin thì tự xong. */
    function advance(note: string, files: string[] = []) {
        if (!request) return;
        const next = { ...request, ...moveOn(request, clock, note, files) };
        const now = next.steps.find(({ state }) => state === "now");
        setRequest(next);
        outer.unsaved(
            isOwed(next)
                ? `Đã báo ${nameOf(sender)} gắn bản đã ký`
                : now
                  ? `Đã báo cho ${nameOf(now.who)}`
                  : `Đơn xong, đã báo cho ${nameOf(sender)}`,
        );
        tick();
    }
    function stop(choice: "return" | "reject", note: string) {
        if (!request) return;
        setRequest({ ...request, ...stopAt(request, choice, clock, note) });
        outer.unsaved(`Đã báo cho ${nameOf(sender)}`);
        tick();
    }

    const title = (
        <PageTitle title="Trọn luồng một đơn" className="mb-3">
            {typed && (
                <Button
                    variant="outline"
                    size="small"
                    className="ms-auto"
                    onClick={onRestart}
                >
                    <RotateCcw aria-hidden />
                    Làm lại từ đầu
                </Button>
            )}
        </PageTitle>
    );

    if (!typed)
        return (
            <>
                {title}
                <section className="mb-4">
                    <h2 className="mb-2 font-semibold">
                        Bốn tình huống của quản trị
                    </h2>
                    <ul className="grid gap-2 shell:grid-cols-2 split:grid-cols-4">
                        {cases.map(({ to, title: name, about }) => (
                            <li key={to}>
                                <Link
                                    to={`${root}/${to}`}
                                    className="grid h-full content-start gap-1 rounded-panel border border-border bg-surface p-3 text-sm hover:bg-surface-muted"
                                >
                                    <b className="text-info">{name}</b>
                                    <span className="text-ink-secondary">
                                        {about}
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>
                <h2 className="mb-2 font-semibold">Một đơn từ đầu tới cuối</h2>
                <Card className="grid max-w-2xl gap-4 p-4">
                    <p className="text-sm text-ink-secondary">
                        Bạn lần lượt đóng vai người gửi, từng người duyệt và
                        người xử lý, để thấy một đơn đi từ lúc tạo tới lúc xong.
                    </p>
                    <Field label="Loại đơn">
                        {(attributes) => (
                            <Select
                                {...attributes}
                                value={typeId}
                                onChange={(event) =>
                                    setTypeId(event.target.value)
                                }
                            >
                                {choices.map(({ id, name }) => (
                                    <option key={id} value={id}>
                                        {name}
                                    </option>
                                ))}
                            </Select>
                        )}
                    </Field>
                    <Field label="Người gửi">
                        {(attributes) => (
                            <Select
                                {...attributes}
                                value={sender}
                                onChange={(event) =>
                                    setSender(event.target.value)
                                }
                            >
                                {senders.filter((id) => !person(id).off).map((id) => (
                                    <option key={id} value={id}>
                                        {nameOf(id)}, {person(id).title}
                                    </option>
                                ))}
                            </Select>
                        )}
                    </Field>
                    <Field label="Duyệt thay">
                        {(attributes) => (
                            <Select
                                {...attributes}
                                value={stand}
                                onChange={(event) =>
                                    setStand(event.target.value)
                                }
                            >
                                {Object.entries(stands).map(([key, one]) => (
                                    <option key={key} value={key}>
                                        {one
                                            ? `${nameOf(one.to)} đang duyệt thay ${nameOf(one.from)}${one.limit ? `, tối đa ${shortMoney(one.limit)} mỗi đơn` : ""}`
                                            : "Không ai vắng mặt"}
                                    </option>
                                ))}
                            </Select>
                        )}
                    </Field>
                    {digital && (
                        <Alert title="Chữ ký số chưa nối">
                            Loại đơn này cần ký số. Ở đây bạn đi thử bằng cách
                            in ra ký tay.
                        </Alert>
                    )}
                    {type.formal.signing === "paper" && (
                        <Field label="Bản đã ký cần có">
                            {(attributes) => (
                                <Select
                                    {...attributes}
                                    value={after ? "after" : "before"}
                                    onChange={(event) =>
                                        setAfter(event.target.value === "after")
                                    }
                                >
                                    <option value="before">
                                        Trước khi xử lý
                                    </option>
                                    <option value="after">
                                        Sau khi xử lý, có nhắc
                                    </option>
                                </Select>
                            )}
                        </Field>
                    )}
                    <Segments
                        label="Nội dung đơn"
                        className="justify-self-start"
                        value={filled ? "sample" : "blank"}
                        options={[
                            { value: "sample", label: "Điền sẵn ví dụ" },
                            { value: "blank", label: "Tự điền từ đầu" },
                        ]}
                        onChange={(value) => setFilled(value === "sample")}
                    />
                    <Button className="justify-self-end" onClick={begin}>
                        Bắt đầu
                    </Button>
                </Card>
            </>
        );

    const pair = stands[stand];
    const filling = !request || fixing;
    const back = request?.steps.find(({ state }) => state === "returned");
    const over = request && !step && !owed;
    const signing = request ? signingOf(request) : "stamp";
    const unsigned = signing === "image" && !outer.signatures[holder];
    const verb = signings[unsigned ? "stamp" : signing].verb;
    /** Bước đang chờ quản trị chọn người: chưa ai bấm được gì. */
    const vacant = holder === nobody.id;
    const deciding =
        side === "holder" &&
        request?.status === "waiting" &&
        !question &&
        !vacant;
    return (
        <SketchContext
            value={{
                ...outer,
                viewer,
                clock,
                trip: true,
                delegations: pair
                    ? [
                          ...outer.delegations,
                          {
                              ...pair,
                              id: 0,
                              start: today,
                              end: today,
                              types: [],
                              reason: "",
                          },
                      ]
                    : outer.delegations,
                patch: (_, change, what) => {
                    setRequest((last) => last && { ...last, ...change });
                    outer.unsaved(what);
                    tick();
                },
            }}
        >
            {title}
            <Card className="mb-3 grid gap-3 p-3">
                <ol className="flex gap-4 overflow-x-auto pb-1 text-sm">
                    {(
                        request?.steps ?? [
                            {
                                who: sender,
                                what: "Điền và gửi đơn",
                                state: "now",
                                when: "",
                            } satisfies Step,
                        ]
                    ).map((one, at) => (
                        <li
                            key={at}
                            aria-current={
                                one.state === "now" ? "step" : undefined
                            }
                            className={cn(
                                "flex shrink-0 items-center gap-2",
                                one.state === "next" && "opacity-55",
                            )}
                        >
                            <Avatar id={one.who} strong={one.state === "now"} />
                            <span className="leading-tight">
                                <b className="block">{nameOf(one.who)}</b>
                                <span className="text-xs text-ink-secondary">
                                    {one.what}
                                    {one.instead &&
                                        `, thay ${nameOf(one.instead)}`}
                                    {one.state === "done" && " · xong"}
                                    {one.state === "now" && " · đang làm"}
                                    {one.state === "returned" && " · trả lại"}
                                    {one.state === "rejected" && " · từ chối"}
                                </span>
                            </span>
                        </li>
                    ))}
                </ol>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-2 text-sm">
                    <p role="status">
                        Bạn đang là <b>{nameOf(viewer)}</b>,{" "}
                        {person(viewer).title}
                    </p>
                    {request &&
                        !fixing &&
                        holder !== other &&
                        !vacant &&
                        other !== nobody.id && (
                        <Segments
                            label="Xem với vai ai"
                            value={side}
                            onChange={setSide}
                            options={[
                                {
                                    value: "holder",
                                    label: question
                                        ? "Người được hỏi"
                                        : owed
                                          ? "Người gửi"
                                          : request.status === "working"
                                            ? "Người xử lý"
                                            : "Người duyệt",
                                },
                                {
                                    value: "sender",
                                    label: owed ? "Người xử lý" : "Người gửi",
                                },
                            ]}
                        />
                    )}
                    {request && !fixing && (
                        <p className="flex items-center gap-1.5 text-ink-secondary">
                            <Bell aria-hidden className="size-4 shrink-0" />
                            {vacant ? "Quản trị" : nameOf(holder)} nhận thông
                            báo:{" "}
                            {vacant
                                ? `đơn #${no} cần chọn người cho bước ${step?.what}`
                                : question
                                ? `${nameOf(question.from)} hỏi về đơn #${no}`
                                : owed
                                  ? `đơn #${no} đã duyệt, cần gắn ${paperOf(request) === "redo" ? "lại " : ""}bản đã ký`
                                : back
                                  ? `đơn #${no} cần sửa`
                                  : over
                                    ? `đơn #${no} ${request.status === "rejected" ? "bị từ chối" : heldSlot(request) ? "đã giữ chỗ" : "đã xong"}`
                                    : toConfirm(request)
                                      ? `đơn #${no} đã làm xong, cần ${confirmWords(request).act}`
                                    : request.status === "working"
                                      ? `đơn #${no} ${hasApproval(request) ? "đã duyệt, " : ""}cần xử lý`
                                      : `đơn #${no} cần duyệt`}
                        </p>
                    )}
                </div>
            </Card>
            {filling ? (
                <div className="grid gap-3">
                    {back && (
                        <Alert
                            tone="warning"
                            title={`${nameOf(back.who)} cần bạn sửa`}
                        >
                            {back.note}
                        </Alert>
                    )}
                    <Filling
                        key={String(fixing)}
                        type={type}
                        by={sender}
                        typed={typed}
                        onTyped={(change) =>
                            setTyped((last) => ({ ...last, ...change }))
                        }
                        old={request}
                        code={request && codeOf(request)}
                        sendLabel={fixing ? "Gửi lại" : "Gửi đơn"}
                        onSave={() => outer.unsaved("Đã lưu nháp")}
                        onSend={(steps) => {
                            const next = requestFrom({
                                no,
                                type,
                                by: sender,
                                typed,
                                steps,
                                when: clock,
                            });
                            setRequest({
                                ...(request ? resend(request, next) : next),
                                signing: digital ? "paper" : undefined,
                                paper: after ? { after } : undefined,
                            });
                            setFixing(false);
                            outer.unsaved(`Đã gửi đơn #${no}`);
                            tick();
                        }}
                    />
                </div>
            ) : (
                <Card className="flex flex-col">
                    <RequestView
                        key={`${events}-${side}`}
                        request={request}
                        badge={
                            <StatusBadge tone={statusOf(request, viewer).tone}>
                                {statusOf(request, viewer).text}
                            </StatusBadge>
                        }
                        notice={
                            question && question.to === viewer ? (
                                <Alert
                                    tone="warning"
                                    title={`${nameOf(question.from)} đang chờ bạn trả lời`}
                                >
                                    Trả lời ở phần Trao đổi, ngay dưới tờ đơn.
                                </Alert>
                            ) : back ? (
                                <Alert
                                    tone="warning"
                                    title={`${nameOf(back.who)} trả lại đơn`}
                                >
                                    {back.note}
                                </Alert>
                            ) : toConfirm(request) && viewer === sender ? (
                                <DoneNotice request={request} />
                            ) : step?.stuck ? (
                                <Alert
                                    tone="warning"
                                    title={`${nameOf(step.who)} chưa làm được: ${step.what}`}
                                >
                                    {step.stuck.why} Dự kiến xong ngày{" "}
                                    {step.stuck.until}.
                                </Alert>
                            ) : step?.moved ? (
                                <Alert title="Bước này chuyển sang người khác">
                                    {step.moved}.
                                </Alert>
                            ) : lacking && deciding ? (
                                <LackNotice />
                            ) : undefined
                        }
                        actions={
                            deciding ? (
                                <>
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
                                        aria-label="Ý kiến kèm theo"
                                        placeholder="Ý kiến kèm theo, nếu có"
                                        maxLength={500}
                                        className="order-first min-w-0 basis-full shell:order-none shell:flex-1 shell:basis-0"
                                        value={comment}
                                        onChange={(event) =>
                                            setComment(event.target.value)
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
                            ) : toConfirm(request) && step?.who === viewer ? (
                                <ConfirmDone
                                    request={request}
                                    onYes={() => advance("")}
                                    onNo={(why) => {
                                        const next = {
                                            ...request,
                                            ...reopen(request, clock, why),
                                        };
                                        setRequest(next);
                                        outer.unsaved(
                                            "Đã báo người xử lý làm tiếp",
                                        );
                                        tick();
                                    }}
                                />
                            ) : request.status === "working" &&
                              step?.who === viewer ? (
                                <WorkActions
                                    request={request}
                                    onDone={advance}
                                    onStuck={(why, until) => {
                                        setRequest({
                                            ...request,
                                            steps: withNow(request, {
                                                stuck: {
                                                    why,
                                                    until,
                                                    when: clock,
                                                },
                                            }),
                                        });
                                        outer.unsaved(
                                            `Đã báo cho ${nameOf(sender)}`,
                                        );
                                        tick();
                                    }}
                                />
                            ) : back ? (
                                <Button
                                    className="ms-auto"
                                    onClick={() => {
                                        setTyped(editable(sheetOf(request).typed));
                                        setFixing(true);
                                    }}
                                >
                                    Sửa và gửi lại
                                </Button>
                            ) : over ? (
                                <Button className="ms-auto" onClick={onRestart}>
                                    <RotateCcw aria-hidden />
                                    Thử đơn khác
                                </Button>
                            ) : (
                                <p className="px-1 text-sm text-ink-secondary">
                                    {question
                                        ? `Chờ ${nameOf(question.to)} trả lời. Hạn duyệt vẫn tính.`
                                        : vacant
                                          ? `Đang chờ quản trị chọn người cho bước ${step?.what}.`
                                        : owed && viewer === sender
                                          ? "Gắn bản đã ký ở khung phía trên."
                                          : `Đang chờ ${nameOf(holder)}.`}
                                </p>
                            )
                        }
                        onBack={() => setSide("holder")}
                    />
                </Card>
            )}
            {request && asking === "more" && (
                <AskDialog
                    request={request}
                    onClose={() => setAsking(undefined)}
                />
            )}
            {request && asking && asking !== "more" && (
                <Ask
                    key={asking}
                    choice={asking}
                    verb={
                        asking === "approve"
                            ? verb
                            : asking === "return"
                              ? "Trả lại"
                              : "Từ chối"
                    }
                    digital={false}
                    unsigned={asking === "approve" && unsigned}
                    signature={
                        asking === "approve" && signing === "image"
                            ? outer.signatures[holder]
                            : undefined
                    }
                    request={request}
                    comment={comment}
                    onClose={() => setAsking(undefined)}
                    onConfirm={(note) =>
                        asking === "approve"
                            ? advance(note)
                            : stop(asking, note)
                    }
                />
            )}
        </SketchContext>
    );
}
