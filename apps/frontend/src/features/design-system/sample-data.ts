// Dữ liệu tổng hợp cho wireframe trong Showcase. Không dùng ở route sản phẩm.
import type { Tone } from "@/components/ui/display";
import type { TimelineItem } from "@/components/ui/timeline";

export const sample = {
    notice: "Bản phác để góp ý",
    noticeBody:
        "Hai màn hình dưới đây dùng dữ liệu tổng hợp. Thao tác không được gửi đi hoặc lưu lại. Nhãn và vị trí nút còn chờ kiểm chứng với người dùng.",
    inbox: "Việc cần xử lý",
    pending: (count: number) =>
        count ? `${count} đơn đang chờ bạn duyệt` : "Bạn đã xử lý hết các đơn",
    list: "Danh sách đơn",
    back: "Về danh sách",
    next: "Xem đơn tiếp theo",
    information: "Thông tin đơn",
    progress: "Tiến trình duyệt",
    approve: "Duyệt",
    approveTitle: (code: string) => `Duyệt đơn ${code}?`,
    return: "Trả chỉnh sửa",
    returnTitle: (code: string) => `Trả đơn ${code} để chỉnh sửa`,
    returnHelp: "Người gửi sẽ thấy lý do này và có thể gửi lại đơn.",
    reject: "Từ chối",
    rejectTitle: (code: string) => `Từ chối đơn ${code}`,
    rejectHelp: "Đơn sẽ kết thúc. Người gửi sẽ thấy lý do này.",
    reason: "Lý do",
    reasonError: "Nhập lý do để người gửi biết cần làm gì.",
    you: "Bạn",
    now: "Vừa xong",
    form: "Tạo đơn nghỉ phép",
    from: "Từ ngày",
    to: "Đến ngày",
    note: "Ghi chú",
    fromError: "Chọn ngày bắt đầu nghỉ.",
    toError: "Chọn ngày kết thúc nghỉ.",
    orderError: "Ngày kết thúc phải từ ngày bắt đầu trở đi.",
    submit: "Gửi đơn",
    reset: "Nhập lại",
    route: "Đơn sẽ đi qua",
    sent: "Đơn mẫu hợp lệ",
    sentBody: (from: string, to: string) =>
        `Nghỉ từ ${from} đến ${to}. Trên màn hình thật, đơn sẽ chuyển đến quản lý trực tiếp.`,
} as const;

export type Decision = "approve" | "return" | "reject";
export type SampleRequest = {
    id: string;
    code: string;
    type: string;
    person: string;
    summary: string;
    received: string;
    status: { label: string; tone: Tone };
    result?: { title: string; body: string; tone: Tone };
    facts: readonly { label: string; value: string }[];
    steps: readonly TimelineItem[];
};

const pending = { label: "Chờ duyệt", tone: "warning" } as const;

export const sampleRequests: readonly SampleRequest[] = [
    {
        id: "018",
        code: "#018",
        type: "Đơn nghỉ phép",
        person: "Nhân viên A",
        summary: "12–13/01/2027",
        received: "Nhận lúc 08:30, 24/12/2026",
        status: pending,
        facts: [
            { label: "Người gửi", value: "Nhân viên A" },
            { label: "Phòng ban", value: "Bộ phận mẫu 1" },
            { label: "Thời gian nghỉ", value: "12–13/01/2027" },
            { label: "Ghi chú", value: "Đã bàn giao công việc" },
        ],
        steps: [
            {
                id: "send",
                title: "Nhân viên A gửi đơn",
                meta: "08:30, 24/12/2026",
                state: "done",
            },
            { id: "manager", title: "Quản lý trực tiếp", state: "current" },
        ],
    },
    {
        id: "021",
        code: "#021",
        type: "Đề nghị mua hàng",
        person: "Nhân viên B",
        summary: "Màn hình làm việc · 7.800.000 ₫",
        received: "Nhận lúc 09:15, 24/12/2026",
        status: pending,
        facts: [
            { label: "Người gửi", value: "Nhân viên B" },
            { label: "Phòng ban", value: "Bộ phận mẫu 2" },
            { label: "Nội dung", value: "2 màn hình làm việc" },
            { label: "Số tiền", value: "7.800.000 ₫" },
        ],
        steps: [
            {
                id: "send",
                title: "Nhân viên B gửi đơn",
                meta: "09:15, 24/12/2026",
                state: "done",
            },
            { id: "manager", title: "Quản lý trực tiếp", state: "current" },
            { id: "head", title: "Trưởng bộ phận", state: "upcoming" },
        ],
    },
    {
        id: "016",
        code: "#016",
        type: "Đơn nghỉ phép",
        person: "Nhân viên C",
        summary: "04/01/2027",
        received: "Nhận lúc 10:05, 24/12/2026",
        status: pending,
        facts: [
            { label: "Người gửi", value: "Nhân viên C" },
            { label: "Phòng ban", value: "Bộ phận mẫu 1" },
            { label: "Thời gian nghỉ", value: "04/01/2027" },
            { label: "Ghi chú", value: "Không có" },
        ],
        steps: [
            {
                id: "send",
                title: "Nhân viên C gửi đơn",
                meta: "16:20, 23/12/2026",
                state: "done",
            },
            {
                id: "returned",
                title: "Quản lý trực tiếp",
                meta: "17:00, 23/12/2026",
                state: "returned",
                note: "Cập nhật lại ngày nghỉ theo lịch của nhóm.",
            },
            {
                id: "resend",
                title: "Nhân viên C gửi lại",
                meta: "10:05, 24/12/2026",
                state: "done",
            },
            { id: "manager", title: "Quản lý trực tiếp", state: "current" },
        ],
    },
];

export const routePreview: readonly TimelineItem[] = [
    { id: "you", title: "Bạn gửi đơn", state: "current" },
    { id: "manager", title: "Quản lý trực tiếp duyệt", state: "upcoming" },
];

export function decide(
    request: SampleRequest,
    decision: Decision,
    reason?: string,
): SampleRequest {
    const index = request.steps.findIndex((step) => step.state === "current");
    const current = request.steps[index];
    if (!current) return request;
    const before = request.steps.slice(0, index);
    const after = request.steps.slice(index + 1);
    const handled = {
        ...current,
        title: `${current.title} (${sample.you})`,
        meta: sample.now,
        note: reason,
    };

    if (decision === "approve") {
        const [next, ...rest] = after;
        return {
            ...request,
            status: next
                ? { label: "Chờ cấp tiếp theo", tone: "info" }
                : { label: "Đã duyệt", tone: "success" },
            result: {
                title: "Bạn đã duyệt đơn",
                body: next
                    ? `Đơn đang chờ ${next.title.toLocaleLowerCase("vi")} duyệt.`
                    : "Đơn đã hoàn tất các bước duyệt.",
                tone: "success",
            },
            steps: [
                ...before,
                { ...handled, state: "done" },
                ...(next ? [{ ...next, state: "current" as const }] : []),
                ...rest,
            ],
        };
    }
    if (decision === "return") {
        return {
            ...request,
            status: { label: "Cần chỉnh sửa", tone: "info" },
            result: {
                title: "Bạn đã trả đơn để chỉnh sửa",
                body: `Đơn đang chờ ${request.person} cập nhật và gửi lại.`,
                tone: "info",
            },
            steps: [
                ...before,
                { ...handled, state: "returned" },
                {
                    id: "revise",
                    title: `${request.person} chỉnh sửa`,
                    state: "current",
                },
            ],
        };
    }
    return {
        ...request,
        status: { label: "Đã từ chối", tone: "error" },
        result: {
            title: "Bạn đã từ chối đơn",
            body: "Đơn đã kết thúc và không chuyển sang bước tiếp theo.",
            tone: "error",
        },
        steps: [...before, { ...handled, state: "rejected" }],
    };
}
