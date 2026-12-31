// Đơn đổi thế nào sau một lần bấm. Việc cần xử lý, Đơn của tôi và Trọn luồng cùng dùng.
import { isWork, sheetOf, type Request, type Step } from "./data";

/** Bước hiện tại xong thì tới bước kế, báo tin thì tự xong. */
export function advance(
    { steps }: Request,
    clock: string,
    note = "",
    files: string[] = [],
): Pick<Request, "steps" | "status" | "due"> {
    let waiting = true;
    const next = steps.map((one): Step => {
        if (one.state === "now")
            return {
                ...one,
                state: "done",
                when: `${isWork(one) ? "xong" : "duyệt"} ${clock}`,
                note: note || undefined,
                files,
            };
        if (one.state !== "next" || !waiting) return one;
        if (one.act === "tell")
            return { ...one, state: "done", when: `đã báo ${clock}` };
        waiting = false;
        return { ...one, state: "now", when: "hạn 17:30 30/12" };
    });
    const now = next.find(({ state }) => state === "now");
    return {
        steps: next,
        status: now ? (isWork(now) ? "working" : "waiting") : "approved",
        // Bước mới có hạn mới.
        due: now
            ? { text: "Còn 2 ngày", level: "ok" }
            : { text: "Không đặt hạn", level: "none" },
    };
}
/** Người gửi thấy chưa xong hoặc chưa nhận đủ hàng: việc quay lại người đã làm, kèm lý do. */
export function reopen(
    { steps }: Request,
    clock: string,
    why: string,
): Pick<Request, "steps" | "status" | "due"> {
    const at = steps.findIndex(({ state }) => state === "now");
    const back = steps
        .slice(0, at)
        .map(({ act }) => act)
        .lastIndexOf("work");
    return {
        status: "working",
        due: { text: "Còn 1 ngày", level: "ok" },
        steps: steps.map((one, index): Step =>
            index === at
                ? { ...one, state: "next", when: "Sau khi làm xong" }
                : index === back
                  ? {
                        ...one,
                        state: "now",
                        when: "hạn 17:30 29/12",
                        again: [...(one.again ?? []), { why, when: clock }],
                    }
                  : one,
        ),
    };
}
export function stop(
    { steps }: Request,
    choice: "return" | "reject",
    clock: string,
    note: string,
): Pick<Request, "steps" | "status" | "due"> {
    const back = choice === "return";
    const state = back ? "returned" : "rejected";
    return {
        status: state,
        due: { text: "Không đặt hạn", level: "none" },
        steps: steps.map((one) =>
            one.state === "now"
                ? {
                      ...one,
                      state,
                      when: `${back ? "trả lại" : "từ chối"} ${clock}`,
                      note,
                  }
                : one,
        ),
    };
}
/** Gửi lại sau khi sửa: giữ ngày tạo, trao đổi và mọi lượt trước, tuyến duyệt đi lại từ đầu. */
export const resend = (old: Request, next: Request): Request => ({
    ...next,
    sent: old.sent,
    resent: next.sent,
    chat: old.chat,
    seen: old.seen,
    rounds: [
        ...(old.rounds ?? []),
        {
            sent: old.resent ?? old.sent,
            steps: old.steps,
            typed: sheetOf(old).typed,
        },
    ],
    steps: next.steps.map((step, at) =>
        at ? step : { ...step, what: "Gửi lại" },
    ),
});
