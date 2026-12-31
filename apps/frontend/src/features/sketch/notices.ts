// Thông báo của người đang xem, suy ra từ đơn, việc nhờ duyệt thay và việc bàn giao hiện có.
// Không ghi số tiền, lý do hay loại nghỉ trong dòng thông báo.
import { notificationTexts } from "../requests/copy";
import { root, useSketch } from "./context";
import { codeOf, me, person, typeOf, types, type Request } from "./data";
import { askText, phaseOf } from "./delegations";
import { handovers } from "./handovers";
import { isAdmin, today } from "./people";
import {
    clockIn,
    confirmWords,
    daysLeft,
    debtOf,
    hasApproval,
    isDue,
    isOwed,
    isOwner,
    nowOf,
    paperOf,
    timeOf,
    toConfirm,
} from "./status";
import { canConfirm } from "./typebook";
import { pathTo, tellKey, tellOf, useRequests } from "./store";
import { useOps } from "./stuck";

export type Notice = {
    key: string;
    /** Cần làm, hoặc đã xảy ra. */
    group: "todo" | "news";
    text: string;
    when: string;
    to: string;
};
/** Bật tắt được ở Tài khoản của tôi. Việc cần làm thì luôn nhận. */
export const infoKind = "INFORMED";

/** Lúc đơn tới tay người đang giữ. */
const reached = ({ steps, resent, sent }: Request) =>
    steps
        .filter(({ state }) => state !== "now" && state !== "next")
        .map(({ when }) => clockIn(when))
        .reduce((a, b) => (timeOf(b) > timeOf(a) ? b : a), resent ?? sent);

export function useNotices() {
    const { seen, muted, delegations, amount } = useSketch();
    const found = useRequests();
    const { pending } = useOps();
    const list: Notice[] = [];
    if (amount === "empty") return { list, fresh: list, isNew: () => false };
    const nameOf = (one: Request) => `${typeOf(one.type).name} ${codeOf(one)}`;
    const add = (
        kind: string,
        one: Request,
        group: Notice["group"],
        text: string,
        when: string,
        to = pathTo(found, one),
    ) =>
        to &&
        list.push({
            // Mở ở Đơn được báo tin hay ở Thông báo thì cả hai nơi đều thành đã xem.
            key: kind === infoKind ? tellKey(one) : `${kind}-${one.no}-${when}`,
            group,
            text,
            when: clockIn(when) || when,
            to,
        });

    /* Đơn chờ tôi. */
    for (const one of found.inbox) {
        const { level } = one.due;
        const name = nameOf(one);
        const stand = nowOf(one)?.instead;
        if (one.status === "working") {
            if (!isOwed(one))
                add(
                    "WORK_NEEDED",
                    one,
                    "todo",
                    hasApproval(one)
                        ? `${name} đã duyệt xong, đang chờ bạn làm.`
                        : `${name} vừa được giao cho bạn.`,
                    reached(one),
                );
        } else if (level === "late") add("OVERDUE", one, "todo", notificationTexts.OVERDUE(name), reached(one));
        else if (level === "soon") add("DUE_SOON", one, "todo", notificationTexts.DUE_SOON(name), reached(one));
        else
            add(
                "APPROVAL_NEEDED",
                one,
                "todo",
                stand
                    ? `${name} đang chờ bạn duyệt thay ${person(stand).name}.`
                    : notificationTexts.APPROVAL_NEEDED(name),
                reached(one),
            );
    }
    /* Hỏi đáp. */
    for (const one of found.all)
        for (const { from, to, answer, when, answered } of one.chat ?? []) {
            if (to === me && !answer)
                add("QUESTION", one, "todo", `${person(from).name} hỏi bạn ở ${nameOf(one)}.`, when);
            if (from === me && answer)
                add("ANSWERED", one, "news", `${person(to).name} đã trả lời câu hỏi của bạn ở ${nameOf(one)}.`, answered ?? when);
        }
    /* Đơn của tôi. */
    for (const one of found.mine) {
        const name = nameOf(one);
        const last = reached(one);
        if (one.status === "returned") add("RETURNED", one, "todo", notificationTexts.RETURNED(name), last);
        else if (one.status === "rejected") add("REJECTED", one, "news", notificationTexts.REJECTED(name), last);
        else if (isOwed(one))
            add(
                "SIGNED_COPY",
                one,
                "todo",
                `${name} cần bạn gắn ${paperOf(one) === "redo" ? "lại " : ""}bản đã ký.`,
                one.paper?.notes?.at(-1)?.when ?? last,
            );
        else if (toConfirm(one))
            add("CONFIRM", one, "todo", `${name} đã được xử lý, cần bạn ${confirmWords(one).act}.`, last);
        else if (isDue(one)) {
            const { due } = debtOf(one)!;
            const late = daysLeft(due) < 0;
            add(
                "SETTLE",
                one,
                "todo",
                late
                    ? `${name} đã quá hạn hoàn ứng ${due}. Bạn cần gửi quyết toán.`
                    : `${name} sắp tới hạn hoàn ứng ${due}. Bạn cần gửi quyết toán.`,
                late ? "08:00 26/12" : "08:00 28/12",
            );
        }
        else if ((one.status === "approved" || one.status === "working") && hasApproval(one))
            add("APPROVED", one, "news", notificationTexts.APPROVED(name), last);
        const stuck = nowOf(one)?.stuck;
        if (stuck)
            add("NOT_DONE", one, "news", `${person(nowOf(one)!.who).name} chưa làm được ${name}, dự kiến xong ${stuck.until}.`, stuck.when);
    }
    /* Đơn kẹt, chỉ báo quản trị. */
    if (isAdmin(me))
        for (const { kind, request } of pending)
            if (kind === "stuck" && !isOwner(request, me))
                add("BLOCKED", request, "todo", notificationTexts.BLOCKED(nameOf(request)), reached(request), `${root}/van-hanh?mo=${request.no}`);
    /* Loại đơn chi tiền chờ người thứ hai xác nhận, và kết quả của lần gửi. */
    for (const { id, name, asked, refused } of types) {
        if (asked && canConfirm(asked))
            list.push({
                key: `CONFIRM_TYPE-${id}-${asked.when}`,
                group: "todo",
                text: `${person(asked.by).name} đổi đường duyệt của ${name}, đang chờ bạn xác nhận.`,
                when: asked.when,
                to: `${root}/viec`,
            });
        if (refused && isAdmin(me) && refused.by !== me)
            list.push({
                key: `TYPE_REFUSED-${id}-${refused.when}`,
                group: "news",
                text: `${person(refused.by).name} chưa đồng ý với đường duyệt mới của ${name}.`,
                when: refused.when,
                to: `${root}/loai-don?mo=${id}`,
            });
    }
    /* Đơn được báo tin, nhờ duyệt thay, bàn giao. */
    if (!muted.includes(infoKind))
        for (const one of found.told)
            add(infoKind, one, "news", notificationTexts.INFORMED(nameOf(one)), tellOf(one)!.when, `${root}/de-biet/${one.no}`);
    for (const one of delegations)
        if (one.to === me && phaseOf(one) !== "over")
            list.push({
                key: `DELEGATED-${one.id}-${one.to}`,
                group: "news",
                text: `${person(one.from).name} nhờ bạn duyệt thay từ ${one.start} đến ${one.end}. ${askText(one)}.`,
                when: one.start === today ? "08:00 28/12" : "17:30 27/12",
                to: `${root}/uy-quyen`,
            });
    for (const one of handovers)
        if (one.to === me)
            list.push({
                key: `HANDED_OVER-${one.id}`,
                group: "news",
                text: `Bạn nhận bàn giao từ ${person(one.from).name}: ${one.what.join(", ")}.`,
                when: one.when,
                to: `${root}/viec`,
            });
    const sorted = [...new Map(list.map((one) => [one.key, one])).values()].sort(
        (a, b) => timeOf(b.when) - timeOf(a.when),
    );
    /** Tin từ trước 26/12 coi như đã đọc từ trước. */
    const isNew = ({ key, when }: Notice) =>
        !seen.includes(key) &&
        (key.startsWith("tin-") || timeOf(when) >= timeOf("00:00 26/12"));
    return { list: sorted, fresh: sorted.filter(isNew), isNew };
}
