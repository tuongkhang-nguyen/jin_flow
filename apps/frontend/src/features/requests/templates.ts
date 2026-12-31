import {
    newBranch,
    newCheck,
    newFork,
    newInform,
    newStep,
    type NodeDraft,
} from "./flowDraft";
import type { FormField } from "./forms";
import { newField, newOption, newTable, type TypeDraft } from "./typeDraft";

/** Nhóm nghiệp vụ gợi ý. Workspace gõ được tên nhóm khác. */
export const lines = {
    finance: "Tài chính, kế toán",
    purchasing: "Mua hàng",
    sales: "Kinh doanh",
    office: "Hành chính",
    it: "Công nghệ thông tin",
    people: "Nhân sự",
    operations: "Sản xuất, vận hành",
};

type Template = {
    id: string;
    name: string;
    category: string;
    description: string;
    build: () => { fields: FormField[]; steps: NodeDraft[] };
};

const field = (label: string, change: Partial<FormField> = {}): FormField => ({
    ...newField(),
    label,
    ...change,
});
const long = (label: string, change: Partial<FormField> = {}) =>
    field(label, { kind: "LONG_TEXT", ...change });
const money = (label: string, change: Partial<FormField> = {}) =>
    field(label, { kind: "MONEY", ...change });
const date = (label: string) => field(label, { kind: "DATE" });
const count = (label: string, unit?: string) =>
    field(label, { kind: "NUMBER", unit });
const choice = (label: string, ...options: string[]) =>
    field(label, {
        kind: "CHOICE",
        options: options.map((option) => ({ ...newOption(), label: option })),
    });
const table = (label: string, columns: FormField[], totalOf?: FormField) =>
    field(label, { kind: "TABLE", columns, totalOf: totalOf?.id });

const optional = { required: false };
const idsOf = ({ options }: FormField, ...at: number[]) =>
    at.flatMap((index) => options?.[index]?.id ?? []);
/** Chỉ hỏi ô này khi đã chọn một trong các giá trị ở vị trí at. */
const when = (decider: FormField, at: number[], asked: FormField) => ({
    ...asked,
    showWhen: { fieldId: decider.id, optionIds: idsOf(decider, ...at) },
});

const manager = (name = "") => newStep({ name });
const upper = (name = "") => newStep({ name, approver: "MANAGER:2" });
const head = (name = "") => newStep({ name, approver: "DEPARTMENT_HEAD" });
/** Thêm một bước khi ô đạt mức này. */
const from = (on: FormField, atLeast: string, name = "") =>
    newStep({ name, approver: "MANAGER:2", fieldId: on.id, atLeast });
const branch = (
    name: string,
    on: FormField | null,
    limit: string | number[],
    ...steps: NodeDraft[]
) =>
    newBranch({
        name,
        checks: on && [
            typeof limit === "string"
                ? newCheck({ subject: on.id, from: limit })
                : newCheck({
                      subject: on.id,
                      operator: "IN",
                      values: idsOf(on, ...limit),
                  }),
        ],
        steps,
    });
const otherwise = (...steps: NodeDraft[]) =>
    branch("Còn lại", null, "", ...steps);

/**
 * Điểm bắt đầu cho các nghiệp vụ hay gặp. Mẫu chỉ dùng người duyệt theo sơ đồ tổ chức, nên chạy được ở mọi công ty.
 * Mức tiền là ví dụ để sửa.
 */
export const templates: Template[] = [
    {
        id: "payment",
        name: "Đề nghị thanh toán",
        category: lines.finance,
        description: "Trả tiền cho nhà cung cấp hoặc hoàn tiền cho nhân viên.",
        build: () => {
            const amount = money("Số tiền");
            const items = table(
                "Các khoản cần trả",
                [field("Nội dung"), field("Số chứng từ", optional), amount],
                amount,
            );
            const how = choice("Cách trả", "Chuyển khoản", "Tiền mặt");
            return {
                fields: [
                    field("Người nhận tiền"),
                    items,
                    how,
                    when(how, [0], field("Ngân hàng và số tài khoản")),
                    date("Hạn thanh toán"),
                    long("Ghi chú", optional),
                ],
                steps: [
                    manager("Xác nhận nhu cầu"),
                    newFork(
                        branch(
                            "Từ 50 triệu",
                            items,
                            "50.000.000",
                            head("Trưởng phòng đồng ý"),
                            upper("Quản lý cấp trên phê duyệt"),
                        ),
                        branch(
                            "Từ 5 triệu đến dưới 50 triệu",
                            items,
                            "5.000.000",
                            head("Trưởng phòng đồng ý"),
                        ),
                        otherwise(),
                    ),
                ],
            };
        },
    },
    {
        id: "advance",
        name: "Đề nghị tạm ứng",
        category: lines.finance,
        description: "Nhận tiền trước để làm việc, quyết toán sau.",
        build: () => {
            const amount = money("Số tiền tạm ứng");
            return {
                fields: [
                    amount,
                    long("Dùng vào việc gì"),
                    date("Ngày cần tiền"),
                    date("Ngày quyết toán dự kiến"),
                ],
                steps: [manager(), from(amount, "10.000.000")],
            };
        },
    },
    {
        id: "budget",
        name: "Đề nghị chi ngoài ngân sách",
        category: lines.finance,
        description: "Xin thêm tiền cho khoản chưa có trong kế hoạch.",
        build: () => ({
            fields: [
                field("Khoản chi"),
                money("Ngân sách đã duyệt", {
                    hint: "Nhập 0 nếu chưa có trong kế hoạch.",
                }),
                money("Số tiền xin thêm"),
                long("Vì sao cần và nếu không chi thì sao"),
            ],
            steps: [manager(), head(), upper("Phê duyệt ngân sách")],
        }),
    },
    {
        id: "purchase",
        name: "Đề nghị mua hàng",
        category: lines.purchasing,
        description: "Mua hàng hóa, dịch vụ. Tổng tiền quyết định cấp duyệt.",
        build: () => {
            const items = field("Hàng hóa, dịch vụ cần mua", {
                kind: "TABLE",
                ...newTable(),
            });
            return {
                fields: [items, date("Ngày cần có"), long("Lý do mua")],
                steps: [
                    manager(),
                    newFork(
                        branch(
                            "Từ 50 triệu",
                            items,
                            "50.000.000",
                            head(),
                            upper(),
                        ),
                        branch(
                            "Từ 5 triệu đến dưới 50 triệu",
                            items,
                            "5.000.000",
                            head(),
                        ),
                        otherwise(),
                    ),
                ],
            };
        },
    },
    {
        id: "supplier",
        name: "Chọn nhà cung cấp",
        category: lines.purchasing,
        description: "So sánh báo giá và đề xuất nơi mua.",
        build: () => ({
            fields: [
                field("Hàng hóa, dịch vụ cần mua"),
                table("Các báo giá", [
                    field("Nhà cung cấp"),
                    money("Giá chào"),
                    field("Thời gian giao", optional),
                    field("Điểm mạnh, điểm yếu", optional),
                ]),
                field("Nhà cung cấp đề xuất"),
                long("Vì sao chọn nơi này"),
            ],
            steps: [manager(), head("Duyệt nhà cung cấp")],
        }),
    },
    {
        id: "discount",
        name: "Duyệt giá đặc biệt",
        category: lines.sales,
        description: "Giảm giá hoặc ưu đãi vượt mức nhân viên được tự quyết.",
        build: () => {
            const discount = count("Mức giảm", "%");
            return {
                fields: [
                    field("Khách hàng"),
                    money("Giá trị đơn hàng"),
                    discount,
                    long("Lý do và điều kiện kèm theo"),
                    date("Trả lời khách trước ngày"),
                ],
                steps: [
                    newFork(
                        branch(
                            "Giảm từ 20%",
                            discount,
                            "20",
                            manager(),
                            head(),
                            upper(),
                        ),
                        branch(
                            "Giảm từ 10% đến dưới 20%",
                            discount,
                            "10",
                            manager(),
                            head(),
                        ),
                        otherwise(manager()),
                    ),
                ],
            };
        },
    },
    {
        id: "contract",
        name: "Trình ký hợp đồng",
        category: lines.sales,
        description: "Xem xét điều khoản trước khi công ty ký.",
        build: () => {
            const kind = choice(
                "Loại hợp đồng",
                "Ký mới",
                "Gia hạn",
                "Sửa đổi, bổ sung",
            );
            const value = money("Giá trị hợp đồng", {
                hint: "Nhập 0 nếu hợp đồng không ghi giá trị.",
            });
            return {
                fields: [
                    kind,
                    field("Đối tác"),
                    when(kind, [1, 2], field("Số hợp đồng gốc")),
                    value,
                    field("Thời hạn hợp đồng", { kind: "PERIOD" }),
                    when(kind, [2], long("Nội dung thay đổi")),
                    long("Điều khoản cần lưu ý", optional),
                ],
                steps: [
                    manager(),
                    head("Xem xét điều khoản"),
                    from(value, "100.000.000", "Đồng ý ký"),
                ],
            };
        },
    },
    {
        id: "supplies",
        name: "Cấp văn phòng phẩm",
        category: lines.office,
        description: "Xin vật dụng dùng hằng ngày cho phòng ban.",
        build: () => ({
            fields: [
                table("Vật dụng cần cấp", [
                    field("Tên"),
                    count("Số lượng"),
                    field("Ghi chú", optional),
                ]),
                date("Ngày cần có"),
            ],
            steps: [manager()],
        }),
    },
    {
        id: "stamp",
        name: "Xin đóng dấu, phát hành văn bản",
        category: lines.office,
        description: "Đóng dấu, ký số hoặc gửi văn bản ra ngoài công ty.",
        build: () => {
            const how = choice(
                "Cần làm gì",
                "Đóng dấu bản giấy",
                "Ký số",
                "Gửi ra ngoài",
            );
            return {
                fields: [
                    field("Tên văn bản"),
                    how,
                    when(how, [0], count("Số bản", "bản")),
                    when(how, [2], field("Nơi nhận")),
                    long("Mục đích sử dụng"),
                ],
                steps: [manager(), head("Kiểm tra nội dung")],
            };
        },
    },
    {
        id: "vehicle",
        name: "Đăng ký xe hoặc phòng họp",
        category: lines.office,
        description: "Dùng xe công ty, phòng họp hoặc thiết bị chung.",
        build: () => {
            const what = choice(
                "Cần dùng",
                "Xe",
                "Phòng họp",
                "Thiết bị chung",
            );
            return {
                fields: [
                    what,
                    field("Thời gian dùng", { kind: "PERIOD" }),
                    field("Giờ dùng", {
                        ...optional,
                        hint: "Ví dụ: 8:00 đến 11:30.",
                    }),
                    when(what, [0], field("Điểm đi và điểm đến")),
                    when(what, [2], field("Tên thiết bị")),
                    count("Số người", "người"),
                    field("Mục đích"),
                ],
                steps: [manager()],
            };
        },
    },
    {
        id: "access",
        name: "Yêu cầu thiết bị, phần mềm, quyền truy cập",
        category: lines.it,
        description: "Xin máy móc, tài khoản hoặc quyền vào một hệ thống.",
        build: () => {
            const what = choice(
                "Cần gì",
                "Thiết bị",
                "Phần mềm",
                "Quyền truy cập",
            );
            return {
                fields: [
                    what,
                    when(what, [0, 1], field("Tên thiết bị hoặc phần mềm")),
                    when(what, [2], field("Hệ thống cần vào")),
                    when(
                        what,
                        [2],
                        choice("Mức quyền", "Chỉ xem", "Được sửa", "Quản trị"),
                    ),
                    when(what, [2], date("Dùng đến ngày")),
                    long("Lý do", { hint: "Không ghi mật khẩu vào đây." }),
                ],
                steps: [
                    manager("Xác nhận nhu cầu"),
                    newFork(
                        branch(
                            "Quyền truy cập",
                            what,
                            [2],
                            head("Đồng ý cấp quyền"),
                        ),
                        otherwise(),
                    ),
                ],
            };
        },
    },
    {
        id: "change",
        name: "Yêu cầu thay đổi hệ thống",
        category: lines.it,
        description: "Đánh giá rủi ro trước khi đổi một hệ thống đang chạy.",
        build: () => {
            const risk = choice("Mức ảnh hưởng", "Thấp", "Vừa", "Cao");
            return {
                fields: [
                    field("Hệ thống"),
                    long("Thay đổi gì"),
                    risk,
                    when(risk, [1, 2], long("Cách quay lại nếu hỏng")),
                    date("Ngày thực hiện"),
                ],
                steps: [
                    manager("Xem xét kỹ thuật"),
                    newFork(
                        branch(
                            "Ảnh hưởng cao",
                            risk,
                            [2],
                            head(),
                            upper("Đồng ý thực hiện"),
                        ),
                        branch("Ảnh hưởng vừa", risk, [1], head()),
                        otherwise(),
                    ),
                ],
            };
        },
    },
    {
        id: "overtime",
        name: "Đăng ký làm thêm giờ",
        category: lines.people,
        description: "Đăng ký trước khi làm ngoài giờ.",
        build: () => {
            const hours = count("Số giờ", "giờ");
            return {
                fields: [
                    date("Ngày làm thêm"),
                    hours,
                    choice("Hình thức bù", "Trả lương làm thêm", "Nghỉ bù"),
                    long("Nội dung công việc"),
                ],
                steps: [manager(), from(hours, "4")],
            };
        },
    },
    {
        id: "trip",
        name: "Đề nghị đi công tác",
        category: lines.people,
        description: "Nơi đến, thời gian và chi phí dự kiến.",
        build: () => {
            const cost = money("Chi phí dự kiến", {
                hint: "Nhập 0 nếu không phát sinh chi phí.",
            });
            return {
                fields: [
                    field("Nơi đến"),
                    field("Thời gian công tác", { kind: "PERIOD" }),
                    long("Mục đích"),
                    cost,
                ],
                steps: [manager(), from(cost, "10000000")],
            };
        },
    },
    {
        id: "hiring",
        name: "Đề xuất tuyển dụng",
        category: lines.people,
        description: "Xin tuyển thêm hoặc thay người cho một vị trí.",
        build: () => {
            const why = choice(
                "Lý do tuyển",
                "Thay người nghỉ",
                "Tăng thêm người",
            );
            return {
                fields: [
                    field("Vị trí"),
                    count("Số người", "người"),
                    why,
                    when(why, [1], long("Khối lượng việc tăng thế nào")),
                    date("Ngày cần có người"),
                    long("Yêu cầu công việc"),
                ],
                steps: [
                    manager(),
                    head(),
                    newFork(
                        branch(
                            "Tăng thêm người",
                            why,
                            [1],
                            upper("Đồng ý tăng nhân sự"),
                        ),
                        otherwise(),
                    ),
                ],
            };
        },
    },
    {
        id: "incident",
        name: "Báo cáo sự cố",
        category: lines.operations,
        description: "Ghi nhận sự cố, cách xử lý và cách tránh lặp lại.",
        build: () => {
            const level = choice(
                "Mức độ",
                "Nhẹ",
                "Có ảnh hưởng công việc",
                "Nghiêm trọng",
            );
            return {
                fields: [
                    date("Ngày xảy ra"),
                    field("Nơi xảy ra"),
                    level,
                    long("Chuyện gì đã xảy ra"),
                    long("Đã xử lý thế nào"),
                    when(level, [1, 2], long("Cách tránh lặp lại")),
                ],
                steps: [
                    newInform(),
                    manager("Xác nhận sự cố"),
                    newFork(
                        branch(
                            "Nghiêm trọng",
                            level,
                            [2],
                            head(),
                            upper("Đồng ý cách khắc phục"),
                        ),
                        otherwise(),
                    ),
                ],
            };
        },
    },
    {
        id: "process",
        name: "Đề xuất cải tiến",
        category: lines.operations,
        description: "Đổi cách làm hoặc quy trình để tốt hơn.",
        build: () => ({
            fields: [
                field("Việc muốn cải tiến"),
                long("Hiện nay đang làm thế nào"),
                long("Đề xuất làm thế nào"),
                long("Lợi ích mong đợi"),
                money("Chi phí cần có", {
                    hint: "Nhập 0 nếu không cần chi phí.",
                }),
            ],
            steps: [manager("Góp ý"), head("Quyết định áp dụng")],
        }),
    },
];

/** Bản soạn từ một mẫu, hoặc form trống khi không có mẫu đó. */
export function template(id: string | null): TypeDraft {
    const found = templates.find((item) => item.id === id);
    return found
        ? {
              name: found.name,
              category: found.category,
              description: found.description,
              ...found.build(),
          }
        : {
              name: "",
              category: "",
              description: "",
              fields: [newField()],
              steps: [newStep()],
          };
}
