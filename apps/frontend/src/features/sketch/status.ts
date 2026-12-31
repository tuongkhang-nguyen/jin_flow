// Đơn đang ở đâu, tôi đã làm gì với đơn, và bản ký tay đã có chưa.
import type { Tone } from "@/components/ui/display";
import {
    isWork,
    me,
    person,
    sheetOf,
    signingOf,
    formOf,
    type Request,
    type Step,
} from "./data";
import { hasBegun } from "./booking";
import { parseDate } from "@/lib/date";
import { advances, bookingOf, veiled } from "./sheet";
import { today } from "./people";

const statuses: Record<Request["status"], { text: string; tone: Tone }> = {
    waiting: { text: "Đang chờ duyệt", tone: "warning" },
    working: { text: "Đã duyệt, đang xử lý", tone: "info" },
    returned: { text: "Cần bạn sửa", tone: "error" },
    approved: { text: "Đã xong", tone: "success" },
    rejected: { text: "Bị từ chối", tone: "error" },
    taken: { text: "Đã rút", tone: "neutral" },
};
export const nowOf = ({ steps }: Pick<Request, "steps">) =>
    steps.find(({ state }) => state === "now");
/** Người gửi, kể cả người nộp hộ. */
export const isOwner = ({ by, filedBy }: Request, id: string) =>
    by === id || filedBy === id;

/* ---------- Ai xem được gì ---------- */

/** Đọc được ô "Chỉ người gửi và người xử lý". */
export const seesAll = (request: Request, viewer: string) =>
    isOwner(request, viewer) ||
    request.steps.some(
        (step) => step.who === viewer && step.act !== "tell" && isWork(step),
    );
/** Tờ đơn như một người được thấy. */
export function sheetFor(request: Request, viewer: string) {
    const sheet = sheetOf(request);
    return seesAll(request, viewer)
        ? sheet
        : { ...sheet, ...veiled(sheet.fields, sheet.typed) };
}

/* ---------- Bản ký tay ---------- */

/**
 * wait: chờ gắn trước khi xử lý. redo: bản đã gắn chưa dùng được. later: gắn sau cũng được.
 * missing: mọi việc xong, chỉ còn thiếu bản ký. ready: đã có bản dùng được.
 */
export type PaperStage = "wait" | "redo" | "later" | "missing" | "ready";
const isFirst = (request: Request) =>
    !(request.paper?.after ?? formOf(request).formal.signed === "after");
export function paperOf(request: Request): PaperStage | undefined {
    const { status, change, paper } = request;
    if (
        change ||
        signingOf(request) !== "paper" ||
        (status !== "working" && status !== "approved")
    )
        return;
    if (paper?.redo) return "redo";
    if (paper?.file) return "ready";
    if (status === "approved") return "missing";
    return isFirst(request) ? "wait" : "later";
}
/** Chưa có bản ký dùng được nên chưa được xử lý. */
export const isHeld = (request: Request) =>
    request.status === "working" &&
    isFirst(request) &&
    ["wait", "redo"].includes(paperOf(request) ?? "");
/** Người gửi đang phải gắn bản ký thì đơn mới đi tiếp hoặc mới xong. */
export const isOwed = (request: Request) =>
    ["wait", "redo", "missing"].includes(paperOf(request) ?? "");
/** Việc đã làm xong, chờ người gửi xác nhận. */
export const toConfirm = (request: Request) =>
    request.status === "working" && Boolean(nowOf(request)?.confirms);
/** Chữ của bước người gửi xác nhận: việc đã xong, hoặc đã nhận đủ hàng. */
export const confirmWords = ({ steps }: Pick<Request, "steps">) =>
    steps.some(({ confirms }) => confirms === "goods")
        ? {
              wait: "Chờ xác nhận nhận hàng",
              act: "xác nhận đã nhận hàng",
              ask: "Đã nhận đủ hàng chưa?",
              yes: "Đã nhận đủ",
              no: "Chưa nhận đủ",
              title: "Thiếu hoặc sai gì?",
              label: "Còn thiếu hoặc sai gì",
              error: "Viết phần thiếu hoặc sai để người đặt hàng biết.",
              again: "báo chưa nhận đủ",
              hint: "Nhận đủ và đúng thì bấm Đã nhận đủ. Thiếu hoặc sai thì bấm Chưa nhận đủ.",
          }
        : {
              wait: "Chờ xác nhận đã xong",
              act: "xác nhận đã xong",
              ask: "Đã xong chưa?",
              yes: "Đã xong",
              no: "Chưa xong",
              title: "Chưa xong ở đâu?",
              label: "Còn vướng gì",
              error: "Viết chỗ còn vướng để người xử lý biết.",
              again: "thấy chưa xong",
              hint: "Bạn xem lại rồi bấm Đã xong. Còn vướng thì bấm Chưa xong.",
          };
/** Đơn có người duyệt. Báo sự cố thì không, gửi xong là giao việc. */
export const hasApproval = ({ steps }: Pick<Request, "steps">) =>
    steps.slice(1).some((step) => !isWork(step) && step.what !== "Rút đơn");

/* ---------- Đặt xe, phòng ---------- */

/** Đang giữ chỗ và chưa tới giờ dùng, nên người đặt còn hủy được. */
export function heldSlot(request: Request) {
    const { fields, typed } = sheetOf(request);
    const booking = bookingOf(fields, typed);
    return booking?.place &&
        ["working", "approved"].includes(request.status) &&
        !hasBegun(booking.leave)
        ? booking
        : undefined;
}

/* ---------- Quyết toán tạm ứng ---------- */

/** Khoản tạm ứng đã nhận tiền của đơn này. Trống là không phải đơn tạm ứng hoặc chưa nhận tiền. */
export const debtOf = ({ no, status }: Request) =>
    status === "approved" ? advances.find((one) => one.no === no) : undefined;
/** Còn mấy ngày tới hạn hoàn ứng. Số âm là đã quá hạn. */
export const daysLeft = (due: string) =>
    Math.round(
        (Date.parse(parseDate(due) ?? "2027-12-31") -
            Date.parse(parseDate(today)!)) /
            86_400_000,
    );
/** Chưa quyết toán mà đã quá hạn hoặc còn một tuần. */
export function isDue(request: Request) {
    const debt = debtOf(request);
    return debt?.stage === "open" && daysLeft(debt.due) <= 7;
}
function debtStatus(request: Request): { text: string; tone: Tone } | undefined {
    const debt = debtOf(request);
    if (!debt) return;
    if (debt.stage === "settled")
        return { text: "Đã quyết toán", tone: "success" };
    if (debt.stage !== "open")
        return { text: "Đang quyết toán", tone: "info" };
    const left = daysLeft(debt.due);
    return left < 0
        ? { text: "Quá hạn quyết toán", tone: "error" }
        : left <= 7
          ? { text: "Sắp tới hạn quyết toán", tone: "warning" }
          : { text: "Chưa quyết toán", tone: "info" };
}

/* ---------- Tình trạng ---------- */

export function statusOf(
    request: Request,
    viewer = me,
): { text: string; tone: Tone } {
    const stage = paperOf(request);
    if (stage === "wait") return { text: "Chờ bản đã ký", tone: "warning" };
    if (stage === "redo")
        return { text: "Cần gắn lại bản đã ký", tone: "error" };
    if (stage === "missing")
        return { text: "Còn thiếu bản đã ký", tone: "warning" };
    if (request.status === "returned" && !isOwner(request, viewer))
        return { text: "Đã trả lại", tone: "warning" };
    if (request.status === "approved" && heldSlot(request))
        return { text: "Đã giữ chỗ", tone: "success" };
    const debt = debtStatus(request);
    if (debt) return debt;
    if (toConfirm(request))
        return { text: confirmWords(request).wait, tone: "warning" };
    if (request.status === "working" && !hasApproval(request))
        return { text: "Đang xử lý", tone: "info" };
    return statuses[request.status];
}
/** Một câu cho biết đơn đang ở đâu. */
export function whereIs(request: Request, viewer = me) {
    const { status, steps, by } = request;
    const idOf = (state: string) =>
        steps.find((step) => step.state === state)?.who ?? by;
    const who = (state: string) => person(idOf(state)).name;
    const owner = isOwner(request, viewer) ? "bạn" : person(by).name;
    if (isOwed(request))
        return `Đang chờ ${owner} gắn ${paperOf(request) === "redo" ? "lại " : ""}bản đã ký`;
    if (status === "waiting")
        return `Đang chờ ${idOf("now") === viewer ? "bạn duyệt" : who("now")}`;
    if (toConfirm(request))
        return `Đang chờ ${owner} ${confirmWords(request).act}`;
    if (status === "working" && idOf("now") === viewer)
        return "Đang chờ bạn làm";
    if (status === "working")
        return `${who("now")} ${nowOf(request)?.stuck ? "chưa làm được" : "đang xử lý"}`;
    if (status === "returned")
        return isOwner(request, viewer)
            ? `${who("returned")} trả lại`
            : `Đang chờ ${owner} sửa`;
    if (status === "rejected")
        return idOf("rejected") === viewer
            ? "Đơn đã dừng"
            : `${who("rejected")} từ chối`;
    const debt = debtOf(request);
    if (debt?.stage === "open") return `Hạn hoàn ứng ${debt.due}`;
    if (debt) return `Quyết toán ở đơn #${debt.settleNo}`;
    return statusOf(request, viewer).text;
}

/* ---------- Thời gian và việc đã làm ---------- */

/** Phần giờ và ngày trong một câu như "duyệt 09:05 25/12". */
export const clockIn = (text: string) =>
    /\d{1,2}:\d{2} \d{1,2}\/\d{1,2}/.exec(text)?.[0] ?? "";
/** Số để so trước sau trong năm 2026. */
export function timeOf(text: string) {
    const [hour = 0, minute = 0, day = 0, month = 0] = (
        clockIn(text).match(/\d+/g) ?? []
    ).map(Number);
    return ((month * 32 + day) * 24 + hour) * 60 + minute;
}
/** Đơn này được gửi lần gần nhất trước đơn kia. */
export function isEarlier(one: Request, other: Request) {
    const rank = ({ seq = 0, resent, sent, no }: Request) => [
        seq,
        timeOf(resent ?? sent),
        no,
    ];
    const [a, b] = [rank(one), rank(other)];
    const at = a.findIndex((value, index) => value !== b[index]);
    return at >= 0 && a[at]! < b[at]!;
}

const acted = (steps: Step[]) =>
    steps
        .slice(1)
        .filter(
            ({ who, state, what }) =>
                who === me &&
                ["done", "returned", "rejected"].includes(state) &&
                what !== "Rút đơn",
        );
/** Việc gần nhất tôi đã làm với đơn của người khác. Trống là chưa làm gì. */
export function doneBy(request: Request) {
    const { steps, rounds = [], by } = request;
    if (by === me) return;
    const step = [...rounds.map((one) => one.steps), steps]
        .flatMap(acted)
        .at(-1);
    if (!step) return;
    const { state, instead, when } = step;
    const what =
        state === "returned"
            ? "đã trả lại"
            : state === "rejected"
              ? "đã từ chối"
              : isWork(step)
                ? "đã làm xong"
                : "đã duyệt";
    return {
        text: `Bạn ${what}${instead ? ` thay ${person(instead).name}` : ""}`,
        when: clockIn(when),
    };
}

/* ---------- Các lượt gửi ---------- */

/** Đơn đã dừng ở một bước, nên các bước sau không tới nữa. */
export const isStopped = (steps: Step[]) =>
    steps.some(
        ({ state, what }) =>
            state === "returned" || state === "rejected" || what === "Rút đơn",
    );
export const unreached = "Không tới bước này";

export type Turn = { title?: string; steps: Step[] };
/** Mọi lượt gửi, lượt hiện tại đứng cuối. Mới gửi một lần thì không có tên lượt. */
export function turnsOf({ rounds = [], steps, status }: Request): Turn[] {
    if (!rounds.length) return [{ steps }];
    const now: Record<Request["status"], string> = {
        waiting: "đang chờ",
        working: "đã duyệt",
        returned: "trả lại",
        approved: "đã duyệt",
        rejected: "bị từ chối",
        taken: "đã rút",
    };
    return [
        ...rounds.map((one, at) => ({
            title: `Lượt ${at + 1}, trả lại`,
            steps: one.steps,
        })),
        { title: `Lượt ${rounds.length + 1}, ${now[status]}`, steps },
    ];
}
