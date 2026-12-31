// Điền và gửi một đơn: tờ đơn, kiểm ô thiếu, và tuyến duyệt dự kiến bên cạnh.
import { useState, type ReactNode } from "react";
import { Card } from "@/components/ui/display";
import { signsOf, StepList, useSketch } from "./bits";
import { stepsOf } from "./steps";
import {
    findType,
    iconOf,
    money,
    sheetOf,
    type Request,
    type RequestType,
    type Step,
} from "./data";
import { standing } from "./delegations";
import { takenBy } from "./change";
import { byAmount, run, runText } from "./flow";
import { Paper } from "./Paper";
import type { Typed } from "../requests/forms";
import {
    advanceIn,
    amountOf,
    askedOf,
    errorsOf,
    errorsText,
    bookingOf,
    leaveIn,
    liveErrors,
    overBudget,
    printed,
    textOf,
    typing,
} from "./sheet";
import { nextYear } from "./leavePolicy";
import { useBalances, useOthers, useRequests } from "./store";
import {
    calendarNow,
    leaveText,
    periodOf,
    periodText,
    slotText,
    yearOf,
} from "./workdays";

export function Filling({
    type,
    by,
    filedBy,
    typed,
    onTyped,
    old,
    code,
    sendLabel,
    saved,
    onSave,
    onSend,
}: {
    /** Câu cạnh nút Lưu nháp sau khi đã lưu. */
    saved?: ReactNode;
    type: RequestType;
    by: string;
    /** Người nộp hộ. */
    filedBy?: string;
    typed: Typed;
    onTyped: (change: Typed) => void;
    /** Đơn bị trả lại đang sửa. */
    old?: Request;
    code?: string;
    sendLabel?: string;
    onSave: () => void;
    onSend: (steps: Step[]) => void;
}) {
    const { delegations } = useSketch();
    const taken = takenBy(useRequests().mine, by, [old?.no]);
    const others = useOthers()(old);
    const balance = useBalances()(
        by,
        old,
        yearOf(leaveIn(type.fields, typed)?.leave) ?? nextYear,
    );
    /** Đã bấm gửi khi còn thiếu, nên từ đây các ô thiếu được tô. */
    const [tried, setTried] = useState(false);
    const errors = errorsOf(type.fields, typed, by, taken, others, balance);
    const left = Object.keys(errors);
    const amount = amountOf(type.fields, typed);
    const result = run(
        type.flow,
        {
            sender: by,
            amount,
            choices: typed,
            over: overBudget(type.fields, typed, others),
            filedBy,
            stand: standing(delegations, type.name),
            top: type.top,
        },
        type.fields,
    );
    const steps = stepsOf(result, by, filedBy);

    function send() {
        if (!left.length) return onSend(steps);
        setTried(true);
        const item = document.querySelector<HTMLElement>(
            `[data-item="${left[0]}"]`,
        );
        item?.scrollIntoView({ block: "center" });
        (
            item?.querySelector<HTMLElement>("[aria-invalid=true]") ??
            item?.querySelector<HTMLElement>(
                "input:not([type=date]), select, textarea, button",
            )
        )?.focus({ preventScroll: true });
    }

    return (
        <div className="grid items-start gap-5 split:grid-cols-[minmax(0,1fr)_20rem]">
            <Paper
                look={type}
                fields={askedOf(type.fields, typed)}
                by={by}
                code={code}
                sent={old?.sent}
                others={others}
                balance={balance}
                signs={signsOf(steps)}
                typed={typed}
                // Ngày nghỉ không hợp lệ, quá số phép hoặc trùng chỗ đã đặt thì báo ngay, không chờ bấm gửi.
                errors={
                    tried
                        ? errors
                        : liveErrors(
                              type.fields,
                              typed,
                              taken,
                              others,
                              balance,
                          )
                }
                note={tried ? errorsText(errors) : undefined}
                saved={saved}
                onType={(key, value) =>
                    onTyped(typing(type.fields, key, value, typed))
                }
                onSave={onSave}
                onSend={send}
                sendLabel={sendLabel}
                sticky
            />
            <Card className="p-4 split:sticky split:top-[calc(var(--header-height)+1rem)]">
                <h2 className="text-section font-semibold">Đơn sẽ đi qua ai</h2>
                <p className="mb-4 text-sm text-ink-secondary" role="status">
                    {runText(result)}
                    {amount > 0 && `. Tính theo ${money(amount)}`}
                    {!amount && byAmount(type.flow) && (
                        <span className="block">
                            Có thể thêm người duyệt tùy số tiền.
                        </span>
                    )}
                </p>
                <StepList plan steps={steps} />
            </Card>
        </div>
    );
}

/** Một dòng để nhận ra đơn trong danh sách. */
function briefOf({ fields: all }: RequestType, typed: Typed) {
    const fields = printed(all);
    const leave = leaveIn(all, typed);
    if (leave)
        return [
            leave.kind,
            periodText(leave.leave, true),
            leaveText(leave.leave),
        ]
            .filter(Boolean)
            .join(" · ");
    const advance = advanceIn(all, typed);
    if (advance) return `cho đơn tạm ứng ${advance.code}`;
    const booking = bookingOf(all, typed);
    if (booking?.place)
        return [
            booking.place.replace(/ (\(.*\)|\d+\w-.*)$/, ""),
            slotText(booking.leave, true),
        ].join(" · ");
    const text = ["TEXT", "LONG_TEXT", "PERIOD", "DATE"].flatMap((kind) =>
        fields
            .filter((field) => field.kind === kind)
            .map((field) => textOf(field, typed)),
    );
    const period = fields.find(({ kind }) => kind === "PERIOD");
    return (
        (period && periodText(periodOf(period, typed), true)) ||
        text.find(Boolean)?.slice(0, 80) ||
        ""
    );
}

/** Đơn vừa gửi, đang chờ người đầu tiên. Không cần ai duyệt thì sang thẳng bước xử lý. */
export function requestFrom({
    no,
    type,
    by,
    filedBy,
    typed,
    steps,
    when,
}: {
    no: number;
    type: RequestType;
    by: string;
    filedBy?: string;
    typed: Typed;
    steps: Step[];
    when: string;
}): Request {
    const first = steps.findIndex(({ act }, at) => at > 0 && act !== "tell");
    const request: Request = {
        no,
        type: findType(iconOf(type.id))?.name ?? type.name,
        form: type,
        cal: calendarNow(),
        by,
        filedBy,
        sent: when,
        seq: Date.now(),
        brief: briefOf(type, typed),
        status:
            first < 0 ? "approved" : steps[first]!.act ? "working" : "waiting",
        due: { text: "Còn 2 ngày", level: "ok" },
        answers: {},
        typed,
        steps: steps.map((step, at) =>
            !at
                ? { ...step, state: "done", when }
                : at === first
                  ? { ...step, state: "now", when: "hạn 17:30 30/12" }
                  : step.act === "tell" && (first < 0 || at < first)
                    ? { ...step, state: "done", when: `đã báo ${when}` }
                    : step,
        ),
    };
    return { ...request, amount: sheetOf(request).amount || undefined };
}
