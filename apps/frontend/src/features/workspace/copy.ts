import { formatDate } from "@/lib/date";
import { describeRoles } from "../session/copy";
import type { Role } from "../session/session";

export const copy = {
    members: "Thành viên",
    name: "Người dùng",
    roles: "Vai trò",
    status: "Trạng thái",
    actions: "Thao tác",
    active: "Đang hoạt động",
    revoked: "Đã thu hồi",
    invite: "Mời thành viên",
    inviteDetail:
        "Tạo liên kết có hiệu lực 7 ngày. Liên kết mới thay liên kết cũ của cùng email.",
    createLink: "Tạo liên kết",
    extraRoles: "Vai trò bổ sung",
    rolesHint:
        "Để trống nếu là thành viên thường. Quản trị Workspace quản lý thành viên và mọi cài đặt. Nhân sự chỉ xem số ngày phép của từng người. Trưởng phòng xem danh sách đơn của phòng ban đang thuộc và các phòng ban con, không xem nội dung. Vai trò này không đổi người duyệt đơn.",
    changeRoles: "Đổi vai trò",
    changeRolesTitle: (name: string) => `Vai trò của ${name}`,
    save: "Lưu",
    rolesSaved: (name: string) => `Đã đổi vai trò của ${name}.`,
    revoke: "Thu hồi",
    revokeTitle: (name: string) => `Thu hồi quyền của ${name}?`,
    revokeDetail:
        "Người này mất quyền vào Workspace ngay lập tức. Lịch sử vẫn được giữ. Bạn có thể mời lại sau.",
    revokeDone: (name: string) => `Đã thu hồi quyền của ${name}.`,
    failed: "Chưa thực hiện được",
    noMembers: "Workspace chưa có thành viên.",
    invitations: "Lời mời đang chờ",
    noInvitations: "Lời mời mới sẽ hiện ở đây cho đến khi được chấp nhận.",
    expires: "Hết hạn",
    expired: "Đã hết hạn",
    cancelInvite: "Hủy lời mời",
    inviteCancelled: "Đã hủy lời mời.",
    audit: "Nhật ký",
    auditDetail:
        "Các thay đổi về thành viên, quyền, tổ chức, ủy quyền và các bước xử lý đơn trong Workspace.",
    noAudit: "Chưa có thay đổi nào được ghi.",
    time: "Thời điểm",
    actor: "Người thực hiện",
    system: "Hệ thống",
    action: "Hành động",
    target: "Đối tượng",
    detail: "Chi tiết",
    unavailable: {
        title: "Không mở được Workspace",
        detail: "Workspace không tồn tại, đang tạm ngừng hoặc bạn không còn là thành viên.",
    },
};

export const actionLabels: Record<string, string> = {
    WORKSPACE_CREATED: "Tạo Workspace",
    WORKSPACE_SUSPENDED: "Tạm ngừng Workspace",
    WORKSPACE_ACTIVATED: "Kích hoạt Workspace",
    INVITATION_CREATED: "Tạo lời mời",
    INVITATION_CANCELLED: "Hủy lời mời",
    INVITATION_ACCEPTED: "Tham gia Workspace",
    MEMBER_ROLES_CHANGED: "Đổi vai trò",
    MEMBER_REVOKED: "Thu hồi quyền",
    PASSWORD_RESET_ISSUED: "Cấp liên kết đặt lại mật khẩu",
    DEPARTMENT_CREATED: "Thêm phòng ban",
    DEPARTMENT_CHANGED: "Sửa phòng ban",
    DEPARTMENT_ARCHIVED: "Ngừng dùng phòng ban",
    POSITION_CREATED: "Thêm chức vụ",
    POSITION_CHANGED: "Sửa chức vụ",
    POSITION_ARCHIVED: "Ngừng dùng chức vụ",
    ASSIGNMENT_CHANGED: "Phân công",
    ASSIGNMENT_CANCELLED: "Hủy thay đổi phân công",
    DELEGATION_CREATED: "Ủy quyền cho",
    DELEGATION_REVOKED: "Kết thúc ủy quyền cho",
    REQUEST_SUBMITTED: "Gửi đơn",
    REQUEST_RESUBMITTED: "Gửi lại đơn",
    REQUEST_APPROVED: "Duyệt đơn",
    REQUEST_RETURNED: "Trả đơn chỉnh sửa",
    REQUEST_SENT_BACK: "Trả đơn về cấp đã duyệt",
    REQUEST_REJECTED: "Từ chối đơn",
    REQUEST_WITHDRAWN: "Rút đơn",
    REQUEST_REROUTED: "Tìm lại người duyệt",
    REQUEST_REASSIGNED: "Đổi người duyệt",
    REQUEST_ESCALATED: "Quá hạn, chuyển lên cấp trên",
    APPROVAL_LEVELS_CHANGED: "Đổi số cấp duyệt",
    REQUEST_TYPE_CREATED: "Tạo loại đơn",
    REQUEST_TYPE_PUBLISHED: "Phát hành loại đơn",
    REQUEST_TYPE_ARCHIVED: "Ngừng dùng loại đơn",
    REQUEST_TYPE_RESTORED: "Dùng lại loại đơn",
    LEAVE_POLICY_CHANGED: "Đổi chính sách nghỉ",
    LEAVE_RULES_CHANGED: "Đổi quy định nghỉ",
    LEAVE_RULES_CANCELLED: "Hủy quy định nghỉ sắp áp dụng",
    LEAVE_ENTITLEMENT_CHANGED: "Đổi số ngày phép",
    LEAVE_EMPLOYMENT_CHANGED: "Đổi ngày làm việc",
};

const roleActions = [
    "INVITATION_CREATED",
    "INVITATION_ACCEPTED",
    "MEMBER_ROLES_CHANGED",
];

export function describeDetail(
    {
        action,
        detail,
        relatedName,
    }: {
        action: string;
        detail: string | null;
        relatedName?: string | null;
    },
    typeName: (code: string) => string | undefined,
) {
    if (detail && action.startsWith("REQUEST_TYPE_"))
        return action === "REQUEST_TYPE_PUBLISHED"
            ? detail.replace(/,(\d+)$/, ", bản $1")
            : detail;
    if (
        detail &&
        (action.startsWith("ASSIGNMENT_") || action.startsWith("LEAVE_RULES_"))
    )
        return `Từ ${formatDate(detail)}`;
    if (detail && action.startsWith("DELEGATION_")) {
        const [type = "", from = "", to = ""] = detail.split(",");
        return `${typeName(type) ?? type}, ${formatDate(from)} – ${formatDate(to)}`;
    }
    if (detail && action.startsWith("REQUEST_")) {
        const [type = "", number = "", step, target] = detail.split(",");
        const related = relatedName
            ? `, ${["REQUEST_REASSIGNED", "REQUEST_ESCALATED"].includes(action) ? "sang" : "thay"} ${relatedName}`
            : "";
        return `${typeName(type) ?? type} #${number}${step ? `, cấp ${step}` : ""}${target ? `, về cấp ${target}` : ""}${related}`;
    }
    if (detail && action === "APPROVAL_LEVELS_CHANGED") {
        const [type = "", levels = ""] = detail.split(",");
        return `${typeName(type) ?? type}, ${levels} cấp`;
    }
    if (detail && action === "LEAVE_ENTITLEMENT_CHANGED") {
        const [year = "", days = ""] = detail.split(",");
        return `Năm ${year}: ${days ? `${days.replace(".", ",")} ngày` : "theo mức chung"}`;
    }
    if (detail && action === "LEAVE_EMPLOYMENT_CHANGED") {
        const [start = "", end = ""] = detail.split(",");
        return `Vào làm: ${start ? formatDate(start) : "–"}, nghỉ việc: ${end ? formatDate(end) : "–"}`;
    }
    return roleActions.includes(action)
        ? describeRoles((detail ? detail.split(",") : []) as Role[])
        : (detail ?? "–");
}
