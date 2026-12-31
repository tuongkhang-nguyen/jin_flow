import type { TimelineItem, TimelineState } from "@/components/ui/timeline";
import { formatDateTime } from "@/lib/date";
import { copy, type Status } from "./copy";
import { formCopy } from "./formCopy";
import {
    changes,
    type Answers,
    type FormDefinition,
    type StepMode,
} from "./forms";
import { describeLeave, type Period } from "./leave";

export type RequestItem = {
    request: {
        id: string;
        requestType: string;
        number: number;
        status: Status;
        requester: string;
        level: number;
        levels: number;
        approver: string | null;
        /** Người mà tôi đang duyệt thay, nếu có. */
        onBehalfOf: string | null;
        /** Hạn sớm nhất của cấp hiện tại, nếu có đặt. */
        dueAt: string | null;
        overdue: boolean;
        createdAt: string;
        updatedAt: string;
    };
    /** Chỉ đơn nghỉ phép có. */
    leave: {
        period: Period;
        /** Số của đơn mà đơn này xin hủy. */
        cancels: number | null;
        cancelled: boolean;
    } | null;
};
type Kind =
    | "SUBMITTED"
    | "APPROVED"
    | "RETURNED"
    | "SENT_BACK"
    | "REJECTED"
    | "WITHDRAWN"
    | "REROUTED"
    | "REASSIGNED"
    | "ESCALATED";
export type RequestDetail = {
    request: Omit<RequestItem["request"], "createdAt"> & {
        version: number;
        round: number;
        /** Có khi nhiều người duyệt cùng lúc ở cấp hiện tại. */
        mode: StepMode | null;
        /** Còn thiếu người duyệt nên cấp này chưa xong được. */
        blocked: boolean;
        /** Tên những người được báo, xem được nhưng không duyệt. */
        viewers: string[];
        /** Tên từng cấp ở lượt này, trống khi Workspace không đặt tên. */
        stepNames: (string | null)[];
        canDecide: boolean;
        canWithdraw: boolean;
        canResubmit: boolean;
        events: {
            kind: Kind;
            round: number;
            level: number;
            targetLevel: number | null;
            actor: string;
            related: string | null;
            reason: string | null;
            occurredAt: string;
        }[];
    };
    /** Đơn nghỉ phép: một phần tử cho mỗi lượt gửi, cũ trước. */
    periods: Period[];
    /** Chỉ đơn nghỉ phép có. */
    leave: {
        cancels: number | null;
        /** Yêu cầu hủy đơn này, đang mở hoặc đã được duyệt. */
        cancellation: { id: string; number: number; status: Status } | null;
        canCancel: boolean;
    } | null;
    /** Loại đơn tự cấu hình: form lúc gửi và câu trả lời của từng lượt. */
    form: {
        release: number;
        definition: FormDefinition;
        rounds: Answers[];
    } | null;
};

const eventStates: Record<Kind, TimelineState> = {
    SUBMITTED: "done",
    APPROVED: "done",
    RETURNED: "returned",
    SENT_BACK: "returned",
    REJECTED: "rejected",
    WITHDRAWN: "done",
    REROUTED: "done",
    REASSIGNED: "done",
    ESCALATED: "done",
};

export function dueText({
    dueAt,
    overdue,
}: Pick<RequestItem["request"], "dueAt" | "overdue">) {
    return dueAt && (overdue ? copy.pastDue : copy.due)(formatDateTime(dueAt));
}

/** Các cấp đã duyệt xong trước cấp hiện tại, kèm người duyệt gần nhất. */
export function passedLevels({
    level,
    round,
    events,
}: RequestDetail["request"]) {
    const approvers = new Map<number, string[]>();
    for (const event of events) {
        if (event.round !== round) continue;
        // Từ cấp bị trả về trở đi phải duyệt lại, nên tên cũ không còn đúng.
        if (event.kind === "SENT_BACK")
            for (const passed of [...approvers.keys()])
                if (passed >= (event.targetLevel ?? 1))
                    approvers.delete(passed);
        if (event.kind === "APPROVED")
            approvers.set(event.level, [
                ...(approvers.get(event.level) ?? []),
                event.related ?? event.actor,
            ]);
    }
    return Array.from({ length: level - 1 }, (_, index) => ({
        level: index + 1,
        approvers: (approvers.get(index + 1) ?? []).join(", "),
    }));
}

/** Lịch sử, người đang giữ đơn và các cấp chưa tới. */
export function timeline({
    request,
    periods,
    form,
}: RequestDetail): TimelineItem[] {
    const revised = (round: number) => {
        const before = form?.rounds[round - 2];
        const after = form?.rounds[round - 1];
        const what =
            form && before && after && changes(form.definition, before, after);
        return what ? formCopy.changed(what) : undefined;
    };
    // Tuyến của các lượt trước có thể đã khác, nên chỉ lượt này có tên bước.
    const place = (level: number, round = request.round) =>
        [
            round === request.round && request.stepNames[level - 1],
            request.levels > 1 && copy.level(level, request.levels),
        ]
            .filter(Boolean)
            .join(" · ");
    const items: TimelineItem[] = request.events.map((event, index) => {
        const by = event.related
            ? `${event.actor} (thay ${event.related})`
            : event.actor;
        const titles: Record<Kind, string> = {
            SUBMITTED: `${event.actor} ${event.round > 1 ? "gửi lại đơn" : "gửi đơn"}`,
            APPROVED: `${by} duyệt`,
            RETURNED: `${by} trả đơn`,
            SENT_BACK: `${by} trả về cấp ${event.targetLevel}`,
            REJECTED: `${by} từ chối`,
            WITHDRAWN: `${event.actor} rút đơn`,
            REROUTED: `${event.actor} tìm lại người duyệt`,
            REASSIGNED: `${event.actor} chuyển đơn sang ${event.related}`,
            ESCALATED: `${event.actor} quá hạn, đơn chuyển sang ${event.related}`,
        };
        const period = periods[event.round - 1];
        const decided = [
            "APPROVED",
            "RETURNED",
            "SENT_BACK",
            "REJECTED",
        ].includes(event.kind);
        return {
            id: String(index),
            title: titles[event.kind],
            state: eventStates[event.kind],
            meta: [
                decided && place(event.level, event.round),
                formatDateTime(event.occurredAt),
            ]
                .filter(Boolean)
                .join(" · "),
            note:
                event.reason ??
                (event.kind !== "SUBMITTED"
                    ? undefined
                    : periods.length > 1 && period
                      ? describeLeave(period)
                      : revised(event.round)),
        };
    });
    if (request.status === "RETURNED")
        items.push({
            id: "revise",
            title: `${request.requester} chỉnh sửa`,
            state: "current",
        });
    if (request.status === "PENDING")
        for (let level = request.level; level <= request.levels; level++)
            items.push({
                id: `level-${level}`,
                title:
                    level > request.level
                        ? place(level)
                        : (request.approver ?? copy.waitingAdmin),
                meta:
                    level === request.level
                        ? [
                              place(level),
                              request.mode && formCopy.modes[request.mode],
                              dueText(request),
                          ]
                              .filter(Boolean)
                              .join(" · ")
                        : undefined,
                note:
                    level === request.level &&
                    request.blocked &&
                    request.approver
                        ? copy.stillMissing
                        : undefined,
                state: level === request.level ? "current" : "upcoming",
            });
    return items;
}
