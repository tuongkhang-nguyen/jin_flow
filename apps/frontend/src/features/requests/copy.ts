import type { Tone } from "@/components/ui/display";

export const copy = {
    sections: "Các mục đơn từ",
    inbox: "Việc cần xử lý",
    inboxDetail: "Các đơn đang chờ bạn duyệt. Đơn gần hết hạn nằm trên cùng.",
    inboxTab: "Cần tôi duyệt",
    noInbox: "Bạn đã xử lý hết các đơn.",
    mine: "Đơn của tôi",
    mineDetail: "Các đơn bạn đã gửi và tiến trình của từng đơn.",
    noMine: "Bạn chưa gửi đơn nào.",
    informed: "Để biết",
    informedDetail:
        "Các đơn được báo cho bạn. Bạn xem được nội dung nhưng không duyệt.",
    noInformed: "Chưa có đơn nào được báo cho bạn.",
    viewers: "Được báo để biết",
    due: (time: string) => `Hạn duyệt ${time}`,
    pastDue: (time: string) => `Quá hạn từ ${time}`,
    overdue: "Quá hạn",
    dueAt: "Hạn duyệt",
    noDue: "Không đặt",
    overview: "Đơn của phòng tôi",
    overviewDetail:
        "Người gửi, loại đơn, ngày và trạng thái. Chỉ người liên quan mới xem được nội dung đơn.",
    noOverview:
        "Chưa có đơn nào từ những người bạn được theo dõi. Danh sách tính theo phòng ban bạn đang thuộc hôm nay.",
    sentAt: (time: string) => `Gửi ${time}`,
    create: "Tạo đơn nghỉ phép",
    createDetail: "Đơn được chuyển tới quản lý của bạn theo cơ cấu tổ chức.",
    requester: "Người gửi",
    waitingFor: "Đang chờ",
    waitingAdmin: "Chưa có người duyệt, chờ quản trị xử lý",
    stillMissing: "Còn thiếu người duyệt, chờ quản trị xử lý.",
    updated: (time: string) => `Cập nhật ${time}`,
    level: (level: number, levels: number) =>
        levels > 1 ? `Cấp ${level}/${levels}` : "Quản lý duyệt",
    information: "Thông tin đơn",
    progress: "Tiến trình duyệt",
    from: "Từ ngày",
    to: "Đến ngày",
    fromError: "Nhập ngày bắt đầu nghỉ.",
    toError: "Nhập ngày kết thúc nghỉ.",
    orderError: "Ngày kết thúc phải từ ngày bắt đầu trở đi.",
    submit: "Gửi đơn",
    resubmit: "Gửi lại đơn",
    reviseTitle: "Chỉnh sửa và gửi lại",
    reviseDetail: "Đơn sẽ được duyệt lại từ cấp đầu tiên.",
    route: "Đơn sẽ đi qua",
    routeYou: "Bạn gửi đơn",
    routeMissingTitle: "Chưa đủ người duyệt",
    routeMissing:
        "Cơ cấu tổ chức chưa có đủ quản lý cho đơn của bạn. Liên hệ quản trị Workspace để được phân công quản lý.",
    noApprover: "Chưa có người duyệt",
    sent: "Đã gửi đơn.",
    resent: "Đã gửi lại đơn.",
    approve: "Duyệt",
    approveTitle: (name: string) => `Duyệt ${name}?`,
    approved: "Bạn đã duyệt đơn.",
    return: "Trả chỉnh sửa",
    returnTitle: (name: string) => `Trả ${name} để chỉnh sửa`,
    returnHelp:
        "Người gửi sẽ thấy lý do này và có thể gửi lại đơn. Không ghi thông tin sức khỏe hoặc riêng tư.",
    returned: "Bạn đã trả đơn để chỉnh sửa.",
    sendBack: "Trả lại",
    sendBackTitle: (name: string) => `Trả lại ${name}`,
    sendBackHelp:
        "Trả cho người gửi để sửa nội dung, hoặc trả về một cấp đã duyệt để xem lại. Các cấp từ đó trở đi phải duyệt lại. Không ghi thông tin sức khỏe hoặc riêng tư.",
    sendBackTo: "Trả về",
    toRequester: (name: string) => `Người gửi: ${name}`,
    toLevel: (level: number, names: string) => `Cấp ${level}: ${names}`,
    sentBack: (level: number) => `Bạn đã trả đơn về cấp ${level}.`,
    reject: "Từ chối",
    rejectTitle: (name: string) => `Từ chối ${name}`,
    rejectHelp:
        "Đơn sẽ kết thúc. Người gửi sẽ thấy lý do này. Không ghi thông tin sức khỏe hoặc riêng tư.",
    rejected: "Bạn đã từ chối đơn.",
    reason: "Lý do",
    reasonError: "Nhập lý do để người gửi biết cần làm gì.",
    withdraw: "Rút đơn",
    withdrawTitle: (name: string) => `Rút ${name}?`,
    withdrawHelp: "Đơn sẽ kết thúc và không ai duyệt được nữa.",
    withdrawn: "Đã rút đơn.",
    goneTitle: "Đơn không còn chờ bạn xử lý",
    gone: "Người gửi có thể vừa rút đơn, hoặc đơn đã chuyển cho người khác. Thao tác của bạn chưa được ghi nhận.",
    working: "Đang xử lý",
    failed: "Chưa thực hiện được",
    admin: "Quản trị đơn",
    adminDetail:
        "Đổi người duyệt khi đơn bị kẹt. Bạn không xem được nội dung đơn tại đây.",
    pending: "Đơn đang chờ duyệt",
    pendingHelp:
        "Đơn thiếu người duyệt nằm trên cùng, sau đó là đơn quá hạn. Bạn có thể sửa phân công ở trang Tổ chức rồi tìm lại, hoặc chọn người duyệt khác.",
    noPending: "Không có đơn nào đang chờ duyệt.",
    blocked: "Thiếu người duyệt",
    since: "Chờ từ",
    request: "Đơn",
    step: "Cấp duyệt",
    approver: "Người duyệt",
    decidedBy: (name: string) => `${name} (đã duyệt)`,
    place: "Thay cho",
    vacant: "Chỗ còn trống",
    revoked: (name: string) => `${name} (đã thu hồi quyền)`,
    none: "Chưa có",
    actions: "Thao tác",
    reroute: "Tìm lại người duyệt",
    rerouted: "Đã chuyển đơn tới người duyệt mới.",
    reassign: "Đổi người duyệt",
    reassignTitle: (name: string) => `Đổi người duyệt: ${name}`,
    reassignHelp:
        "Người được thay mất quyền duyệt ở bước này. Người mới nhận đơn ngay.",
    newApprover: "Người duyệt mới",
    newApproverError: "Chọn một người trong kết quả tìm.",
    reassignReasonHint:
        "Người gửi và người duyệt sẽ thấy lý do này. Không ghi thông tin sức khỏe hoặc riêng tư.",
    reassignReasonError: "Nhập lý do đổi người duyệt.",
    reassigned: "Đã đổi người duyệt.",
    onBehalfOf: (name: string) => `Duyệt thay ${name}`,
    onBehalfDetail: "Quyết định của bạn được ghi cùng tên người ủy quyền.",
    drafts: "Bản nháp",
    draftUnnamed: "Đơn chưa gửi",
    saveDraft: "Lưu nháp",
    draftSaved: "Đã lưu nháp.",
    draftMissing:
        "Không tìm thấy bản nháp. Có thể bản nháp đã được gửi hoặc đã xóa.",
    deleteDraft: "Xóa",
    deleteDraftTitle: "Xóa bản nháp này?",
    deleteDraftHelp: "Bản nháp sẽ mất và không khôi phục được.",
    notifications: "Thông báo",
    notificationsDetail:
        "Việc mới cho bạn và kết quả đơn bạn đã gửi. Thông báo tự mất khi đơn chuyển sang bước khác.",
    noNotifications: "Bạn không có thông báo nào.",
    readAll: "Đánh dấu đã đọc tất cả",
    unread: "Chưa đọc:",
    bell: (count: number) =>
        count ? `Thông báo, ${count} chưa đọc` : "Thông báo",
    save: "Lưu",
};

export type Status =
    "PENDING" | "RETURNED" | "APPROVED" | "REJECTED" | "WITHDRAWN";

export type NotificationKind =
    | "APPROVAL_NEEDED"
    | "DUE_SOON"
    | "OVERDUE"
    | "BLOCKED"
    | "UNATTENDED"
    | "INFORMED"
    | "RETURNED"
    | "APPROVED"
    | "REJECTED";

export const notificationTexts: Record<
    NotificationKind,
    (name: string) => string
> = {
    APPROVAL_NEEDED: (name) => `${name} đang chờ bạn duyệt.`,
    DUE_SOON: (name) => `${name} sắp hết hạn duyệt.`,
    OVERDUE: (name) => `${name} đã quá hạn duyệt và vẫn đang chờ bạn.`,
    BLOCKED: (name) => `${name} thiếu người duyệt, cần bạn xử lý.`,
    UNATTENDED: (name) =>
        `${name} đã quá hạn và phía trên không còn ai để chuyển, cần bạn xử lý.`,
    INFORMED: (name) => `${name} được báo để bạn biết.`,
    RETURNED: (name) => `${name} được trả lại để bạn chỉnh sửa.`,
    APPROVED: (name) => `${name} đã được duyệt.`,
    REJECTED: (name) => `${name} đã bị từ chối.`,
};

export const statuses: Record<Status, { label: string; tone: Tone }> = {
    PENDING: { label: "Chờ duyệt", tone: "warning" },
    RETURNED: { label: "Cần chỉnh sửa", tone: "info" },
    APPROVED: { label: "Đã duyệt", tone: "success" },
    REJECTED: { label: "Đã từ chối", tone: "error" },
    WITHDRAWN: { label: "Đã rút", tone: "neutral" },
};
