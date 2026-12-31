// Đổi ngày hoặc hủy một đơn nghỉ đã duyệt.
import { useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { parseDate } from "@/lib/date";
import { cn } from "@/lib/utils";
import { root, useSketch } from "./context";
import { sheetOf, task, typeOf, type Change, type Request } from "./data";
import { me, today } from "./people";
import { PeriodInput } from "./period";
import { gapText, leaveIn, seesLeft, type Balance } from "./sheet";
import { firstNew, lacksLeave, useBalances, useRequests } from "./store";
import {
    calendarNow,
    durationText,
    hoursOf,
    isAnnual,
    leaveIssue,
    orderOf,
    workOf,
    workText,
    yearOf,
    type Leave,
    type Taken,
} from "./workdays";

/** Khoảng nghỉ của một đơn nghỉ phép. */
export function leaveOf(request: Request): Leave | undefined {
    if (request.type !== "Đơn nghỉ phép" || request.change) return;
    const { fields, typed } = sheetOf(request);
    return leaveIn(fields, typed)?.leave;
}
/** Những khoảng nghỉ đang chờ hoặc đã duyệt của một người, trừ vài đơn không cần so. */
export const takenBy = (
    list: Request[],
    who: string,
    except: (number | undefined)[] = [],
): Taken[] =>
    list
        .filter(
            ({ no, by, status }) =>
                by === who &&
                !except.includes(no) &&
                ["waiting", "working", "approved"].includes(status),
        )
        .flatMap((one) => {
            const leave = one.change ? one.change.after : leaveOf(one);
            return leave ? [{ no: one.no, leave }] : [];
        });
export const started = ({ from }: Leave) =>
    (parseDate(from) ?? "") <= parseDate(today)!;

/** Yêu cầu này trả lại hay trừ thêm bao nhiêu phép năm. */
function difference({ before, after, kind }: Omit<Change, "of" | "reason">) {
    if (!isAnnual(kind)) return "Không trừ phép năm";
    const gap = hoursOf(after) - hoursOf(before);
    if (!gap) return "Số phép năm không đổi";
    return gap < 0
        ? `Được trả lại ${durationText(-gap)} phép năm`
        : `Trừ thêm ${durationText(gap)} phép năm`;
}
/** Cho người không được thấy số phép: chỉ so thời gian nghỉ của hai đơn. */
function lengthText({ before, after }: Pick<Change, "before" | "after">) {
    const gap = hoursOf(after) - hoursOf(before);
    return gap
        ? `Nghỉ ${gap < 0 ? "ít" : "nhiều"} hơn ${durationText(Math.abs(gap))} so với đơn cũ`
        : "Thời gian nghỉ dài bằng đơn cũ";
}
const rows = ["Nghỉ từ", "Đến", "Tổng"];
const sides = (leave?: Leave) => {
    if (!leave) return ["Không nghỉ", "–", "0 giờ"];
    const { from, to, start, end } = leave;
    const work = workOf(leave);
    const at = (time: string | undefined, date: string) =>
        time ? `${time} ngày ${date}` : date;
    return [
        at(start, from),
        at(end, to),
        work ? workText(work, leave.cal) : "–",
    ];
};

/** Hai cột Đang duyệt và Xin đổi thành. */
export function ChangeView({
    request,
    change,
    balance,
}: {
    request: Request;
    change: Change;
    balance: Balance;
}) {
    const { of, reason, before, after, kind } = change;
    const short = lacksLeave(request, balance);
    const open = seesLeft(typeOf(request.type).fields, balance);
    const [old, next] = [sides(before), sides(after)];
    return (
        <div className="grid gap-3 rounded-panel border border-border p-3 text-sm">
            <h3 className="text-section font-semibold">
                {after ? "Xin đổi ngày nghỉ" : "Xin hủy nghỉ"} của đơn #{of}
            </h3>
            <table className="w-full table-fixed border-collapse">
                <thead>
                    <tr className="border-b border-border text-start">
                        <th className="w-24 py-1.5">
                            <span className="sr-only">Mục</span>
                        </th>
                        <th scope="col" className="p-1.5 text-start">
                            Đang duyệt
                        </th>
                        <th scope="col" className="p-1.5 text-start">
                            Xin đổi thành
                        </th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-border">
                    {rows.map((label, at) => {
                        const differs = old[at] !== next[at];
                        return (
                            <tr key={label} className="align-top">
                                <th
                                    scope="row"
                                    className="py-1.5 text-start font-normal text-ink-secondary"
                                >
                                    {label}
                                </th>
                                <td className="p-1.5 break-words">{old[at]}</td>
                                <td
                                    className={cn(
                                        "p-1.5 break-words",
                                        differs &&
                                            "bg-warning-soft font-semibold",
                                    )}
                                >
                                    {next[at]}
                                    {differs && (
                                        <span className="sr-only">, có đổi</span>
                                    )}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
            <p>
                <b>{open ? difference(change) : lengthText(change)}.</b>{" "}
                {open &&
                    after &&
                    isAnnual(kind) &&
                    balance.stage !== "off" && (
                        <b className={short ? "text-error" : undefined}>
                            {short ? "Không đủ phép" : "Đủ phép"}.
                        </b>
                    )}
            </p>
            <p className="break-words">
                <span className="text-ink-secondary">Lý do:</span> {reason}
            </p>
            <p className="rounded-control bg-info-soft p-3 text-info">
                Trong lúc chờ duyệt, đơn #{of} vẫn có hiệu lực với ngày nghỉ cũ.
            </p>
        </div>
    );
}

export function ChangeDialog({
    request,
    cancel,
    onClose,
}: {
    request: Request;
    /** Hủy nghỉ, không phải đổi ngày. */
    cancel: boolean;
    onClose: () => void;
}) {
    const { sent, submit, patch } = useSketch();
    const { mine } = useRequests();
    const navigate = useNavigate();
    const before = leaveOf(request)!;
    const { fields, typed } = sheetOf(request);
    // Ngày mới tính theo lịch làm việc hiện tại, đơn cũ vẫn theo lịch lúc gửi.
    const [after, setAfter] = useState<Leave>({ ...before, cal: undefined });
    const [reason, setReason] = useState("");
    const [tried, setTried] = useState(false);
    const work = workOf(after);
    const same = JSON.stringify(sides(after)) === JSON.stringify(sides(before));
    const kind = leaveIn(fields, typed)?.kind;
    const known = useBalances()(request.by, undefined, yearOf(after));
    // Đơn gốc đã trừ phép, nên cộng lại trước khi so với khoảng nghỉ mới.
    const back = yearOf(after) === yearOf(before) ? hoursOf(before) : 0;
    const balance = { ...known, left: known.left + back };
    const wrong = cancel
        ? undefined
        : (orderOf(after) ??
          (!work
              ? "Chọn đủ ngày bắt đầu và ngày kết thúc."
              : started(after)
                ? "Ngày bắt đầu mới phải sau hôm nay."
                : same
                  ? "Ngày mới đang giống ngày cũ."
                  : (leaveIssue(
                        after,
                        kind,
                        takenBy(mine, request.by, [request.no]),
                    ) ??
                    (isAnnual(kind)
                        ? gapText(balance, work.hours)
                        : undefined))));
    const change = { before, after: cancel ? undefined : after, kind };
    return (
        <Dialog
            shown
            onDismiss={onClose}
            title={cancel ? "Hủy nghỉ" : "Đổi ngày nghỉ"}
            description={`Yêu cầu đi qua đúng những người đã duyệt đơn #${request.no}. Trong lúc chờ, đơn cũ vẫn có hiệu lực.`}
            actions={(close) => (
                <>
                    <Button variant="outline" onClick={close}>
                        Quay lại
                    </Button>
                    <Button
                        onClick={() => {
                            if (wrong || !reason.trim()) return setTried(true);
                            const no = firstNew + sent.length;
                            const approvers = request.steps.filter(
                                ({ state, act }, at) =>
                                    at && state === "done" && !act,
                            );
                            submit({
                                no,
                                type: request.type,
                                by: me,
                                sent: "08:30 28/12",
                                brief: `${cancel ? "Xin hủy nghỉ" : "Xin đổi ngày nghỉ"} của đơn #${request.no}`,
                                status: "waiting",
                                due: { text: "Còn 2 ngày", level: "ok" },
                                answers: {},
                                typed: {},
                                change: {
                                    of: request.no,
                                    reason: reason.trim(),
                                    ...change,
                                    after: change.after && {
                                        ...change.after,
                                        cal: calendarNow(),
                                    },
                                },
                                steps: [
                                    {
                                        who: me,
                                        what: "Gửi đơn",
                                        state: "done",
                                        when: "08:30 28/12",
                                    },
                                    ...approvers.map(({ who, instead }, at) => ({
                                        who: instead ?? who,
                                        what: "Người đã duyệt đơn gốc",
                                        state: at
                                            ? ("next" as const)
                                            : ("now" as const),
                                        when: at
                                            ? "sau bước trước"
                                            : "hạn 17:30 30/12",
                                    })),
                                    task("ha", "Sửa bảng công"),
                                ],
                            });
                            patch(
                                request.no,
                                { pending: no },
                                `Đã gửi yêu cầu #${no}`,
                            );
                            onClose();
                            void navigate(`${root}/don-cua-toi/${no}`);
                        }}
                    >
                        Gửi yêu cầu
                    </Button>
                </>
            )}
        >
            <div className="grid gap-4">
                {!cancel && (
                    <div className="@container grid gap-1.5">
                        <PeriodInput
                            name="Nghỉ mới"
                            need={
                                <span className="font-normal">(Bắt buộc)</span>
                            }
                            unit={
                                fields.find((one) => one.kind === "PERIOD")
                                    ?.measure
                            }
                            value={after}
                            error={
                                wrong && (tried || (work && !same)) ? (
                                    <p
                                        role="alert"
                                        className="text-sm text-error"
                                    >
                                        {wrong}
                                    </p>
                                ) : undefined
                            }
                            note={<b>{difference(change)}.</b>}
                            onChange={setAfter}
                        />
                    </div>
                )}
                {cancel && (
                    <p role="status" className="text-sm font-semibold">
                        {difference(change)}.
                    </p>
                )}
                <Field
                    label="Lý do"
                    required
                    error={
                        tried && !reason.trim()
                            ? "Viết lý do để người duyệt biết."
                            : undefined
                    }
                >
                    {(attributes) => (
                        <Textarea
                            {...attributes}
                            maxLength={500}
                            value={reason}
                            onChange={(event) => setReason(event.target.value)}
                        />
                    )}
                </Field>
            </div>
        </Dialog>
    );
}
