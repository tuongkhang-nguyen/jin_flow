import { useMemo } from "react";
import { parseDate } from "@/lib/date";
import { root, useSketch, type Amount } from "./context";
import {
    booked,
    bought,
    codeOf,
    formOf,
    handled,
    inbox,
    isWork,
    many,
    me,
    mine,
    person,
    sheetOf,
    typeOf,
    type Request,
} from "./data";
import type { Typed } from "../requests/forms";
import {
    advances,
    bookingOf,
    budgetIn,
    isShort,
    leaveIn,
    linkText,
    orderIn,
    orders,
    shownIn,
    payeeOf,
    gapOf,
    type Advance,
    type Balance,
    type Other,
    type SheetField,
} from "./sheet";
import { rowsOf } from "../requests/forms";
import { elsewhere, manyElsewhere } from "./elsewhere";
import { deptsUnder, isAccountant, isOverseer, leadsOf } from "./people";
import { spends } from "./flow";
import {
    clockIn,
    doneBy,
    isEarlier,
    isOwner,
    nowOf,
    statusOf,
    timeOf,
    toConfirm,
} from "./status";
import { leftOf, nextYear } from "./leavePolicy";
import { hoursOf, isAnnual, yearOf } from "./workdays";

const bulkInbox = many(inbox);
const bulkMine = many(mine, true);
/** Đơn đã duyệt từ đầu, nên đã trừ trong số phép còn lại. */
const settled = new Set(
    [...bulkInbox, ...bulkMine, ...handled, ...bought]
        .filter(({ status }) => status === "working" || status === "approved")
        .map(({ no }) => no),
);
/** Số đơn kế tiếp, sau đơn giả lớn nhất. */
export const firstNew = 160;

/** Đơn tạm ứng thử cho người gửi đang chọn ở Trọn luồng. */
export const trial: { advance?: Advance } = {};
const sentence = (text: string) =>
    (text[0]?.toUpperCase() ?? "") + text.slice(1, 60);
/** Đơn mua và đơn tạm ứng chọn được trong ô Đơn liên quan, theo đúng tình trạng hiện tại. */
function syncLinks(all: Request[]) {
    const live = all.filter((one) => !isCopy(one));
    const kind = (id: string) =>
        live.filter(({ type }) => typeOf(type).id === id);
    for (const one of kind("purchase")) {
        if (one.status !== "working" && one.status !== "approved") continue;
        const code = codeOf(one);
        const step = one.steps.find(({ confirms }) => confirms === "goods");
        const goods = !step
            ? undefined
            : step.state === "done"
              ? { who: step.who, when: clockIn(step.when) }
              : ("wait" as const);
        const known = orders.find((order) => order.code === code);
        if (known) {
            known.goods = goods;
            continue;
        }
        const { fields, typed } = sheetOf(one);
        const name = sentence(firstItem(fields, typed) || one.brief);
        const approved = one.amount ?? 0;
        orders.push({
            code,
            name,
            approved,
            text: linkText(code, name, approved),
            goods,
        });
    }
    const settles = kind("settle")
        .filter(({ status }) => status !== "taken" && status !== "rejected")
        .map((one) => {
            const { fields, typed } = sheetOf(one);
            const link = fields.find((field) => field.link === "advance");
            return { one, text: typed[link?.id ?? ""] };
        });
    advances.splice(
        0,
        advances.length,
        ...kind("advance")
            .filter(({ status }) => status === "approved")
            .map((one): Advance => {
                const { fields, typed } = sheetOf(one);
                const code = codeOf(one);
                const amount = one.amount ?? 0;
                const text = linkText(code, sentence(one.brief), amount);
                const own = settles.filter((settle) => settle.text === text);
                const last =
                    own.find((settle) => settle.one.status !== "returned") ??
                    own[0];
                const status = last?.one.status;
                return {
                    no: one.no,
                    code,
                    by: one.by,
                    amount,
                    text,
                    due: shownIn(fields, typed, "Hạn hoàn ứng"),
                    stage: !status
                        ? "open"
                        : status === "approved"
                          ? "settled"
                          : status === "returned"
                            ? "fixing"
                            : "settling",
                    settleNo: last?.one.no,
                    settled: status === "returned" ? undefined : last?.one.no,
                };
            }),
        ...(trial.advance ? [trial.advance] : []),
    );
}
/** Tên hàng đầu tiên trong bảng của đơn mua. */
function firstItem(fields: SheetField[], typed: Typed) {
    const table = fields.find(({ kind, totalOf }) => kind === "TABLE" && totalOf);
    return rowsOf(typed[table?.id ?? ""])[0]?.[table?.columns?.[0]?.id ?? ""];
}

/** Đơn giả kèm mọi thay đổi trong lúc thử. Tải lại trang là về ban đầu. */
export function requestsOf({
    amount,
    sent,
    patches,
}: {
    amount: Amount;
    sent: Request[];
    patches: Record<number, Partial<Request>>;
}) {
    const put = (list: Request[]) =>
        list.map((one) => ({ ...one, ...patches[one.no] }));
    const pick = (some: Request[], bulk: Request[]) =>
        amount === "empty" ? [] : amount === "many" ? bulk : some;
    const all = put([
        ...sent,
        ...[
            ...pick(mine, bulkMine),
            ...pick(inbox, bulkInbox),
            ...pick(handled, handled),
            ...pick(booked, booked),
            ...pick(bought, bought),
            ...pick(elsewhere, amount === "many" ? manyElsewhere() : elsewhere),
        ].filter(({ no }) => !sent.some((one) => one.no === no)),
    ]);
    syncLinks(all);
    const todo = all.filter(
        (one) =>
            ["waiting", "working"].includes(one.status) &&
            nowOf(one)?.who === me &&
            // Xác nhận đơn của chính mình thì làm ở Đơn của tôi.
            !toConfirm(one),
    );
    const lastAt = (one: Request) => timeOf(doneBy(one)?.when ?? "");
    return {
        /** Đơn đang chờ tôi duyệt hoặc chờ tôi làm. */
        inbox: todo,
        /** Đơn tôi đã duyệt, trả lại, từ chối hoặc làm xong. Đơn quay lại chờ tôi thì nằm ở inbox. */
        handled: all
            .filter(
                (one) =>
                    doneBy(one) &&
                    !(one.rounds?.length && todo.includes(one)),
            )
            .sort((a, b) => lastAt(b) - lastAt(a)),
        /** Đơn tôi gửi, nhờ người khác nộp, hoặc nộp hộ người khác. */
        mine: all.filter((one) => isOwner(one, me)),
        /** Đơn đã báo tin cho tôi, mới nhất trước. */
        told: all
            .filter((one) => tellOf(one))
            .sort(
                (a, b) =>
                    timeOf(tellOf(b)!.when) - timeOf(tellOf(a)!.when) ||
                    b.no - a.no,
            ),
        all,
    };
}
/** Bước báo tin cho tôi mà đơn đã đi qua. */
export const tellOf = ({ steps }: Request) =>
    steps.find(
        ({ act, who, state }) => act === "tell" && who === me && state === "done",
    );
/** Khóa ghi lại đơn được báo tin đã xem. */
export const tellKey = ({ no }: Request) => `tin-${no}`;
/** Tôi theo dõi đơn của người này: trưởng phòng của họ, hoặc người xem toàn công ty. */
const watches = (by: string) =>
    isOverseer(me) ||
    leadsOf(me).flatMap(deptsUnder).includes(person(by).dept ?? "");
/** Đơn chi tiền: trưởng phòng và lãnh đạo mở được, vì chịu trách nhiệm về chi phí. */
export const isSpend = (request: Request) =>
    !request.change && spends(formOf(request).flow);
/** Mở được Tra cứu đơn chi tiền: người làm kế toán và người xem toàn công ty. */
export const seesSpend = (id: string) => isAccountant(id) || isOverseer(id);
/**
 * Tôi mở được nội dung đơn: người gửi, người đã, đang hoặc sẽ duyệt, người làm,
 * người được báo tin. Đơn chi tiền thì thêm kế toán và người theo dõi.
 */
export const canRead = (request: Request) =>
    isOwner(request, me) ||
    (isSpend(request) && (isAccountant(me) || watches(request.by))) ||
    [...(request.rounds ?? []), request].some(({ steps }) =>
        steps.some(({ who, instead }) => who === me || instead === me),
    );
/** Trang mở đúng đơn này với người đang xem. Trống là không được mở. */
export function pathTo(found: ReturnType<typeof requestsOf>, request: Request) {
    const has = (list: Request[]) => list.some(({ no }) => no === request.no);
    const page = has(found.mine)
        ? "don-cua-toi"
        : has(found.inbox) || has(found.handled)
          ? "viec"
          : has(found.told)
            ? "de-biet"
            : !canRead(request)
              ? undefined
              : isOverseer(me)
                ? "don-toan-cong-ty"
                : watches(request.by)
                  ? "don-cua-phong"
                  : seesSpend(me)
                    ? "tra-cuu"
                    : undefined;
    return page && `${root}/${page}/${request.no}`;
}
export const useRequests = () => requestsOf(useSketch());

/* ---------- Ai cùng nghỉ ---------- */

/**
 * Người cùng phòng nghỉ trùng ngày với đơn nghỉ này, chỉ có tên và ngày.
 * Người gửi chưa có phòng thì tính những người cùng quản lý. Không phải đơn nghỉ thì trống.
 */
export function useAway() {
    const { all } = useRequests();
    return (request: Request) => {
        const mine = spanOf(request);
        if (!mine) return;
        const { dept, manager, id } = person(request.by);
        const near = (by: string) => {
            const other = person(by);
            return (
                by !== id &&
                (dept ? other.dept === dept : other.manager === manager)
            );
        };
        const [from, to] = [parseDate(mine.from), parseDate(mine.to)];
        if (!from || !to) return [];
        return all.flatMap((one) => {
            if (
                !near(one.by) ||
                one.pending !== undefined ||
                (one.change && !one.change.after) ||
                !["waiting", "working", "approved"].includes(one.status)
            )
                return [];
            const span = spanOf(one);
            const start = parseDate(span?.from ?? "");
            const end = parseDate(span?.to ?? "");
            return span && start && end && start <= to && end >= from
                ? [{ who: one.by, leave: span, asking: one.status === "waiting" }]
                : [];
        });
    };
}

/* ---------- Số phép ---------- */

/** Khoảng nghỉ của đơn. Đổi ngày thì lấy khoảng mới, hủy thì lấy khoảng cũ. */
function spanOf(request: Request) {
    const { change } = request;
    if (change) return change.after ?? change.before;
    const { fields, typed } = sheetOf(request);
    return leaveIn(fields, typed)?.leave;
}
/** Đơn này trừ bao nhiêu giờ phép của năm đó. Yêu cầu đổi ngày thì chỉ tính phần chênh. */
function annualOf(request: Request, year: number) {
    const { change } = request;
    const count = (leave?: Parameters<typeof hoursOf>[0]) =>
        yearOf(leave) === year ? hoursOf(leave) : 0;
    if (change)
        return isAnnual(change.kind)
            ? count(change.after) - count(change.before)
            : 0;
    const { fields, typed } = sheetOf(request);
    const found = leaveIn(fields, typed);
    return found?.annual ? count(found.leave) : 0;
}
/** Số phép của một người theo các đơn trong dữ liệu, gồm cả đơn vừa gửi khi thử. */
export function useBalances() {
    const { viewer } = useSketch();
    const { all } = useRequests();
    /** Gom theo người, để trang có 1.000 người không dò lại mọi đơn cho từng người. */
    const byWho = new Map<string, Request[]>();
    for (const one of all)
        if (one.change || typeOf(one.type).fields.some(({ source }) => source === "leave"))
            byWho.set(one.by, [...(byWho.get(one.by) ?? []), one]);
    return (
        who: string,
        own?: Request,
        /** Trống là năm của đơn đang xem. */
        year = yearOf(own && spanOf(own)) ?? nextYear,
    ): Balance => {
        const asking = own?.status === "waiting";
        let left = leftOf(who, year);
        let waiting = 0;
        for (const one of byWho.get(who) ?? []) {
            if (one.no === own?.no) continue;
            const hours = annualOf(one, year);
            if (one.status === "waiting") {
                // Đơn đang xem chỉ nhường cho đơn gửi trước nó.
                if (!asking || isEarlier(one, own))
                    waiting += Math.max(0, hours);
            } else if (
                (one.status === "working" || one.status === "approved") &&
                !settled.has(one.no)
            )
                left -= hours;
        }
        const taken = own?.status === "working" || own?.status === "approved";
        if (own && taken && !settled.has(own.no)) left -= annualOf(own, year);
        return {
            year,
            left,
            waiting,
            stage: taken
                ? "taken"
                : own && ["rejected", "taken"].includes(own.status)
                  ? "off"
                  : "ask",
            open: viewer === who || person(viewer).dept === "Nhân sự",
            approver: Boolean(
                own?.steps.some(
                    (step, at) =>
                        at > 0 && step.who === viewer && !isWork(step),
                ),
            ),
            who: viewer === who ? "Bạn" : person(who).name,
        };
    };
}
/** Đơn đang chờ duyệt mà số phép năm không còn đủ. */
export function lacksLeave(request: Request, balance: Balance) {
    if (request.status !== "waiting") return false;
    if (request.change)
        return gapOf(balance, annualOf(request, balance.year)) > 0;
    const { fields, typed } = sheetOf(request);
    return isShort(fields, typed, balance);
}

/** Các đơn thanh toán, mua hàng và đặt chỗ khác, để đối chiếu tiền và tìm chỗ trùng. */
const sharing = ["payment", "purchase", "vehicle"];
/** Đơn chép thêm lúc xem nhiều dữ liệu thì không tính. */
const isCopy = ({ no }: Request) => no >= 200;
export function useOthers() {
    const { amount, sent, patches, trip } = useSketch();
    const list = useMemo(() => {
        const found = requestsOf({ amount, sent, patches });
        return found.all
            .filter((request) => {
                const { type, status, no } = request;
                const { id } = typeOf(type);
                return (
                    sharing.includes(id) &&
                    !isCopy(request) &&
                    ["waiting", "working", "approved"].includes(status) &&
                    // Đơn mua duyệt từ đầu đã nằm trong số đã dùng.
                    !(id === "purchase" && settled.has(no))
                );
            })
            .map((request) => {
                const { fields, typed } = sheetOf(request);
                const at = found.mine.includes(request)
                    ? "don-cua-toi"
                    : [...found.inbox, ...found.handled].includes(request)
                      ? "viec"
                      : undefined;
                const { payee, invoice } = payeeOf(fields, typed);
                const booking = bookingOf(fields, typed);
                const buys = typeOf(request.type).id === "purchase";
                const other: Other = {
                    no: request.no,
                    code: codeOf(request),
                    amount: request.amount ?? 0,
                    status: statusOf(request).text,
                    paid:
                        request.status === "approved" ||
                        (buys && request.status === "working"),
                    budget: buys ? budgetIn(fields, typed) : undefined,
                    booking: booking && { ...booking, by: request.by },
                    payee,
                    invoice,
                    order: orderIn(fields, typed),
                    path: at && !trip ? `${root}/${at}/${request.no}` : undefined,
                };
                return { request, other };
            });
    }, [amount, sent, patches, trip]);
    /** Đang điền thì so với mọi đơn khác. Đang xem thì chỉ so với đơn gửi trước. */
    return (own?: Request, before = false) =>
        list
            .filter(
                ({ request }) =>
                    request.no !== own?.no &&
                    (!before || !own || isEarlier(request, own)),
            )
            .map(({ other }) => other);
}
