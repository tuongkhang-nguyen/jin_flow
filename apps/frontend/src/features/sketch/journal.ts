// Nhật ký: ai đã đổi gì, lúc nào. Chỉ thêm vào, không sửa, không xóa.
// Không ghi nội dung đơn: số tiền, câu trả lời, lý do hay ý kiến của người gửi và người duyệt.
import { actionLabels } from "../workspace/copy";
import { codeOf, isWork, typeOf, types, type Request } from "./data";
import { me, person } from "./people";
import { clockIn } from "./status";

/** Lý do ghi khi bấm Tìm lại người duyệt. */
export const refound = "Tìm lại theo phòng ban và quản lý hiện tại";
export type Entry = {
    id: string;
    /** 08:30 28/12 */
    when: string;
    by: string;
    action: string;
    /** Với ai hoặc với gì. */
    target: string;
    /** Trước và sau. from trống là vừa thêm. */
    changes?: { label: string; from: string; to: string }[];
    /** Lý do quản trị đã ghi. */
    why?: string;
    /** Xem con số ở Phép năm và lịch làm việc, vì nhật ký không ghi. */
    policy?: string;
};
/** Tên việc của JinFlow, thêm những việc mới trong bản phác thảo. */
export const actions: Record<string, string> = {
    ...actionLabels,
    MEMBER_ADDED: "Thêm thành viên",
    WORKSPACE_CREATED: "Mở JinFlow cho công ty",
    WORKSPACE_SUSPENDED: "Tạm ngừng JinFlow của công ty",
    WORKSPACE_ACTIVATED: "Dùng lại JinFlow của công ty",
    INVITATION_ACCEPTED: "Tham gia công ty",
    MEMBER_REVOKED: "Nghỉ việc và bàn giao",
    MEMBER_LOCKED: "Tạm khóa tài khoản",
    MEMBER_UNLOCKED: "Mở khóa tài khoản",
    DELEGATION_CREATED: "Nhờ duyệt thay",
    DELEGATION_REVOKED: "Thôi nhờ duyệt thay",
    REQUEST_TYPE_ASKED: "Gửi xác nhận đường duyệt",
    REQUEST_TYPE_CONFIRMED: "Xác nhận đường duyệt",
    REQUEST_TYPE_REFUSED: "Chưa đồng ý đường duyệt",
    LEAVE_POLICY_CHANGED: "Đổi lịch hoặc loại nghỉ",
    STAND_IN_CHANGED: "Đổi quyền duyệt thay",
    LIST_EXPORTED: "Xuất danh sách",
    REQUEST_REMINDED: "Nhắc người đang giữ đơn",
    CATALOG_CREATED: "Thêm vào danh mục",
    CATALOG_CHANGED: "Sửa danh mục",
    CATALOG_ARCHIVED: "Ngừng dùng mục trong danh mục",
    CATALOG_RESTORED: "Dùng lại mục trong danh mục",
    DEPARTMENT_RESTORED: "Dùng lại phòng ban",
    POSITION_RESTORED: "Dùng lại chức vụ",
    LEAVE_ENTITLEMENT_CHANGED: "Đổi số phép",
};
const groups: [string, RegExp][] = [
    ["Thành viên", /^(MEMBER|INVITATION|PASSWORD|ASSIGNMENT|STAND_IN)/],
    ["Phòng ban, chức vụ", /^(DEPARTMENT|POSITION)/],
    ["Loại đơn, danh mục", /^(REQUEST_TYPE|CATALOG|APPROVAL)/],
    ["Nhờ duyệt thay", /^DELEGATION/],
    ["Phép năm và lịch làm việc", /^LEAVE/],
    ["Đơn", /^(REQUEST|LIST)/],
];
export const groupNames = groups.map(([name]) => name);
/** Xét theo thứ tự ở trên nên Loại đơn đứng trước Đơn. */
export const groupOf = (action: string) =>
    groups.find(([, test]) => test.test(action))?.[0] ?? "Khác";

let count = 0;
const entry = (
    when: string,
    by: string,
    action: string,
    target: string,
    more: Partial<Entry> = {},
): Entry => ({ id: `g${++count}`, when, by, action, target, ...more });
const change = (label: string, from: string, to: string) => ({ label, from, to });

/** Những việc có từ trước, cộng các lần phát hành loại đơn. */
const written: Entry[] = [
    entry("08:05 28/12", "duy", "REQUEST_REMINDED", "TB-2026-0134"),
    entry("16:40 25/12", "duy", "ASSIGNMENT_CHANGED", person("quan").name, {
        changes: [change("Quản lý", "", person("phong").name)],
        why: "Nhân viên mới, chưa xếp phòng.",
    }),
    entry("16:35 25/12", "duy", "MEMBER_ADDED", person("quan").name),
    entry("10:20 23/12", "phong", "CATALOG_CHANGED", "Ngân sách Đào tạo", {
        changes: [change("Đang dùng", "Không", "Có")],
    }),
    entry("09:15 22/12", "phong", "DELEGATION_CREATED", person("nhan").name, {
        changes: [change("Thời gian", "", "26/12/2026 đến 31/12/2026")],
    }),
    entry("14:10 18/12", "duy", "MEMBER_ROLES_CHANGED", person("ha").name, {
        changes: [change("Vai trò", "Thành viên", "Nhân sự")],
    }),
    entry("11:05 16/12", "phong", "DEPARTMENT_CHANGED", "Kho vận", {
        changes: [change("Thuộc phòng ban", "", "Khối Sản xuất")],
    }),
    entry("15:30 10/12", "phong", "LEAVE_ENTITLEMENT_CHANGED", person("mai").name, {
        policy: "mai",
    }),
    entry("08:50 08/12", "duy", "POSITION_CREATED", "Kế toán viên"),
    entry("17:05 01/12", "duy", "LEAVE_POLICY_CHANGED", "Ngày lễ", {
        changes: [change("Ngày lễ", "", "01/01/2027")],
    }),
];
{
    let at = 0;
    for (const { name, versions } of types)
        for (const { when, by, notes, no } of versions)
            written.push(
                entry(
                    `${String(9 + (at++ % 8)).padStart(2, "0")}:15 ${when.slice(0, 5)}`,
                    by,
                    no === 1 ? "REQUEST_TYPE_CREATED" : "REQUEST_TYPE_PUBLISHED",
                    name,
                    no === 1 ? {} : { changes: notes.map((note) => change(note, "", "")) },
                ),
            );
}
/** Ghi một việc vừa làm. Trang đang mở vẽ lại ngay sau đó. */
export const record = (
    action: string,
    target: string,
    more: Partial<Entry> = {},
) => void written.unshift(entry("08:30 28/12", me, action, target, more));
/** Những mục thật sự khác, viết thành trước và sau. */
export const changed = (
    list: [label: string, from: string, to: string][],
) =>
    list
        .filter(([, from, to]) => from !== to)
        .map(([label, from, to]) => change(label, from, to));

const stepActions = {
    done: "REQUEST_APPROVED",
    returned: "REQUEST_RETURNED",
    rejected: "REQUEST_REJECTED",
} as const;
/** Các bước xử lý của mọi đơn. Chỉ có số đơn, loại đơn và người làm. */
export function requestEntries(all: Request[]): Entry[] {
    return all.flatMap((request) => {
        const { no, type, rounds = [], filedBy, by } = request;
        const target = `${codeOf(request)}, ${typeOf(type).name}`;
        const turns = [...rounds.map(({ steps }) => steps), request.steps];
        return turns.flatMap((steps, turn) =>
            steps.flatMap((step, at): Entry[] => {
                const { who, state, when, what, instead, act, switched = [] } = step;
                const base = { target, id: `${no}-${turn}-${at}` };
                const moves = switched.map((one, index): Entry => ({
                    ...base,
                    id: `${base.id}-${index}`,
                    when: one.when,
                    by: one.by ?? "duy",
                    action:
                        one.why === refound ? "REQUEST_REROUTED" : "REQUEST_REASSIGNED",
                    changes: [
                        change(
                            what,
                            one.from === "?" ? "Chưa có người" : person(one.from).name,
                            person(one.to).name,
                        ),
                    ],
                    why: one.why,
                }));
                const clock = clockIn(when);
                if (!clock || state === "now" || state === "next" || act === "tell")
                    return moves;
                const action = !at
                    ? turn
                        ? "REQUEST_RESUBMITTED"
                        : "REQUEST_SUBMITTED"
                    : what === "Rút đơn"
                      ? "REQUEST_WITHDRAWN"
                      : isWork(step)
                        ? undefined
                        : stepActions[state];
                return action
                    ? [
                          ...moves,
                          {
                              ...base,
                              when: clock,
                              by: at ? who : (filedBy ?? by),
                              action,
                              changes: instead
                                  ? [change("Duyệt thay", "", person(instead).name)]
                                  : !at && filedBy
                                    ? [change("Nộp hộ", "", person(by).name)]
                                    : undefined,
                          },
                      ]
                    : moves;
            }),
        );
    });
}
export const entriesOf = (all: Request[]) => [
    ...written,
    ...requestEntries(all),
];
