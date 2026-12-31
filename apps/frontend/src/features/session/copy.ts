import type { ApiResult } from "@/lib/api";
import type { Role } from "./session";

export const copy = {
    login: {
        title: "Đăng nhập",
        description: "Dùng email và mật khẩu JinFlow của bạn.",
        submit: "Đăng nhập",
        help: "Quên mật khẩu? Liên hệ quản trị nền tảng để nhận liên kết đặt lại.",
    },
    logout: "Đăng xuất",
    email: "Email",
    password: "Mật khẩu",
    currentPassword: "Mật khẩu hiện tại",
    newPassword: "Mật khẩu mới",
    passwordHint: "Ít nhất 12 ký tự. Một cụm vài từ dễ nhớ là đủ mạnh.",
    displayName: "Họ và tên",
    invitation: {
        title: "Tham gia Workspace",
        description: (workspace: string) =>
            `Bạn được mời tham gia ${workspace}.`,
        existing:
            "Email này đã có tài khoản JinFlow. Nhập mật khẩu hiện có để tham gia.",
        submit: "Tham gia",
        switchTitle: "Trình duyệt này sẽ đổi tài khoản",
        switchDetail: (email: string) =>
            `Bạn đang đăng nhập bằng ${email}. Khi tham gia, mọi tab sẽ chuyển sang tài khoản được mời. Để giữ cả hai, mở liên kết trong cửa sổ ẩn danh.`,
    },
    reset: {
        title: "Đặt lại mật khẩu",
        description:
            "Các phiên đang đăng nhập của bạn sẽ kết thúc sau khi đổi.",
        submit: "Đặt mật khẩu mới",
        done: "Đã đặt mật khẩu mới. Đăng nhập để tiếp tục.",
    },
    account: {
        title: "Tài khoản",
        description: "Thông tin đăng nhập và các Workspace của bạn.",
        workspaces: "Workspace",
        noWorkspaces:
            "Bạn chưa thuộc Workspace nào đang hoạt động. Liên hệ quản trị Workspace để được mời.",
        changePassword: "Đổi mật khẩu",
        changeHint: "Các thiết bị khác sẽ phải đăng nhập lại.",
        changed: "Đã đổi mật khẩu.",
    },
    invalidLink: {
        title: "Liên kết không dùng được",
        detail: "Liên kết đã hết hạn, đã được dùng hoặc đã bị thay thế. Hãy xin liên kết mới.",
    },
    fillIn: (label: string) => `Nhập ${label.toLowerCase()}.`,
    invalidEmail: "Nhập email theo dạng ten@congty.vn.",
};

export const roleLabels: Record<Role, string> = {
    TENANT_ADMIN: "Quản trị Workspace",
    HR: "Nhân sự",
    DEPARTMENT_HEAD: "Trưởng phòng",
};

export function describeRoles(roles: readonly Role[]) {
    return roles.length
        ? roles.map((role) => roleLabels[role]).join(", ")
        : "Thành viên";
}

const problems: Record<string, string> = {
    INVALID_CREDENTIALS:
        "Email hoặc mật khẩu chưa đúng, hoặc tài khoản đang tạm khóa do nhập sai nhiều lần. Thử lại sau 15 phút nếu bạn chắc chắn mật khẩu đúng.",
    TOO_MANY_ATTEMPTS:
        "Mạng bạn đang dùng có quá nhiều lần đăng nhập sai. Thử lại sau 15 phút.",
    PASSWORD_REJECTED:
        "Mật khẩu cần ít nhất 12 ký tự và không quá 72 byte (chữ có dấu chiếm nhiều byte hơn).",
    DISPLAY_NAME_REQUIRED: "Nhập họ và tên.",
    LINK_INVALID: copy.invalidLink.detail,
    LAST_ADMIN:
        "Workspace cần ít nhất một quản trị. Hãy cấp quyền quản trị cho người khác trước.",
    ALREADY_MEMBER: "Người này đã là thành viên của Workspace.",
    ADMIN_EXISTS:
        "Workspace đã có quản trị. Quản trị đó có thể mời thêm người.",
    WORKSPACE_SUSPENDED: "Workspace đang tạm ngừng. Hãy kích hoạt lại trước.",
    DATE_IN_PAST: "Chỉ thay đổi được từ hôm nay trở đi.",
    PERIOD_INVALID:
        "Ngày kết thúc phải từ ngày bắt đầu trở đi và không quá 366 ngày.",
    SELF_DELEGATION: "Bạn không thể ủy quyền cho chính mình.",
    DELEGATION_OVERLAP:
        "Bạn đã có ủy quyền cho loại đơn này trong khoảng thời gian đó. Kết thúc ủy quyền cũ trước.",
    MANAGER_CYCLE:
        "Thay đổi này tạo vòng lặp quản lý, tức một người gián tiếp quản lý chính mình. Kiểm tra cả các thay đổi sắp áp dụng.",
    DEPARTMENT_CYCLE:
        "Phòng ban không thể nằm trong chính nó hoặc trong phòng ban con của nó.",
    IN_USE: "Mục này còn người được phân công, có thay đổi sắp áp dụng hoặc còn phòng ban con. Chuyển hết đi trước.",
    NO_APPROVER:
        "Cơ cấu tổ chức chưa có đủ người duyệt cho đơn này. Nhờ quản trị Workspace kiểm tra phân công ở trang Tổ chức.",
    STALE: "Đơn vừa được xử lý hoặc thay đổi. Kiểm tra trạng thái mới trước khi thao tác tiếp.",
    NOT_WITHDRAWABLE: "Đơn đã có người duyệt nên không rút được nữa.",
    NOT_BLOCKED: "Đơn này đang có người duyệt, không cần xử lý.",
    KEY_REUSED:
        "Đơn này đã được gửi trước đó với nội dung khác. Kiểm tra trong Đơn của tôi.",
    OWN_REQUEST:
        "Bạn không thể chọn người duyệt cho đơn của chính mình. Nhờ một quản trị khác.",
    SELF_ASSIGN:
        "Bạn không thể chuyển đơn cho chính mình. Chọn một người khác.",
    REQUESTER_ASSIGN: "Người gửi không thể duyệt đơn của chính họ.",
    SAME_APPROVER: "Người này đã là người duyệt ở bước hiện tại.",
    RETURN_TARGET_INVALID: "Chỉ trả được về cấp đã duyệt xong.",
    DRAFT_EMPTY: "Nhập ít nhất một ô để lưu nháp.",
    DRAFT_SENT: "Bản nháp này đã được gửi. Kiểm tra trong Đơn của tôi.",
    DRAFT_LIMIT: "Bạn đã có 20 bản nháp. Xóa bớt trước khi lưu thêm.",
    REASON_REQUIRED: "Nhập lý do.",
    FORM_CHANGED:
        "Loại đơn vừa được cập nhật. Form đã chuyển sang bản mới và giữ nội dung bạn đã nhập. Kiểm tra lại rồi gửi.",
    FORM_ARCHIVED: "Loại đơn này đã ngừng dùng.",
    FORM_DATA_INVALID: "Có ô chưa hợp lệ. Kiểm tra lại các ô đã nhập.",
    FORM_LIMIT: "Workspace đã có 50 loại đơn, là mức tối đa.",
    FORM_FIELDS_REQUIRED: "Thêm ít nhất một ô.",
    FORM_FIELD_INVALID: "Mỗi ô cần có tên và không trùng nhau.",
    FORM_SHOWN_INVALID:
        "Ô hiện theo điều kiện cần dựa vào một danh sách chọn luôn được hỏi.",
    FORM_TABLE_INVALID:
        "Mỗi bảng cần các cột có tên, không trùng nhau. Cột tự tính cần một cột số và một cột số tiền.",
    FORM_OPTIONS_INVALID:
        "Danh sách chọn cần ít nhất hai lựa chọn không trùng nhau.",
    FORM_STEPS_REQUIRED: "Đơn nào cũng phải qua ít nhất một bước duyệt.",
    FORM_BRANCH_INVALID:
        "Mỗi chỗ rẽ cần ít nhất hai nhánh có tên khác nhau, và nhánh cuối nhận mọi đơn còn lại.",
    FORM_TOO_COMPLEX:
        "Tuyến duyệt quá dài hoặc có quá nhiều nhánh lồng nhau. Một đơn đi qua tối đa 10 bước, nhánh lồng tối đa hai tầng.",
    FORM_DEPARTMENT_INVALID: "Tuyến duyệt dùng một phòng ban đã ngừng dùng.",
    FORM_PERSON_INVALID:
        "Tuyến duyệt chỉ định một người không còn là thành viên. Chọn người khác.",
    FORM_STEP_INVALID:
        "Có bước duyệt chưa chọn đủ người duyệt hoặc chọn trùng.",
    FORM_DEADLINE_INVALID:
        "Có thời hạn chưa hợp lệ. Thời gian nhắc phải ngắn hơn thời hạn, và nhóm người duyệt không chuyển lên cấp trên được.",
    FORM_CONDITION_INVALID:
        "Điều kiện của bước duyệt phải dựa vào một ô bắt buộc nhập và có mức hợp lệ.",
    FORM_POSITION_INVALID: "Tuyến duyệt dùng một chức vụ đã ngừng dùng.",
    LEAVE_BALANCE_EXCEEDED:
        "Bạn không còn đủ ngày phép cho đơn này. Giảm số ngày hoặc chọn loại nghỉ không trừ phép.",
    LEAVE_TYPE_UNAVAILABLE: "Loại nghỉ này đã ngừng dùng. Chọn loại khác.",
    NO_WORKING_TIME:
        "Thời gian này không có giờ làm việc nào, nên không cần gửi đơn nghỉ.",
    TIME_INVALID:
        "Nghỉ theo giờ chỉ áp dụng trong một ngày và giờ kết thúc phải sau giờ bắt đầu.",
    NOT_CANCELLABLE:
        "Chỉ hủy được đơn nghỉ đã duyệt và chưa có yêu cầu hủy nào.",
    LEAVE_POLICY_INVALID: "Chính sách có mục chưa hợp lệ. Kiểm tra lại các ô.",
    DATE_OUT_OF_RANGE:
        "Ngày bắt đầu cách hôm nay quá 366 ngày. Kiểm tra lại năm.",
    CONFLICT:
        "Dữ liệu bị trùng hoặc vừa được người khác thay đổi. Kiểm tra tên, tải lại rồi thử lại.",
    NOT_FOUND: "Không tìm thấy nội dung, hoặc bạn không còn quyền truy cập.",
    FORBIDDEN: "Bạn không có quyền thực hiện thao tác này.",
    UNAUTHORIZED: "Phiên đăng nhập đã kết thúc. Hãy đăng nhập lại.",
    BAD_REQUEST: "Thông tin chưa hợp lệ. Kiểm tra lại các trường đã nhập.",
};

export function apiMessage(result: ApiResult) {
    // 502–504 đến từ proxy khi backend không chạy.
    if (
        result.kind !== "response" ||
        (!result.problemCode && [502, 503, 504].includes(result.status))
    )
        return "Không kết nối được máy chủ JinFlow. Vui lòng thử lại sau ít phút.";
    const known = result.problemCode && problems[result.problemCode];
    if (known) return known;
    const reference = result.correlationId
        ? ` Mã tham chiếu: ${result.correlationId}`
        : "";
    return `JinFlow chưa xử lý được yêu cầu. Vui lòng thử lại sau.${reference}`;
}
