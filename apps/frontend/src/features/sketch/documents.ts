// Năm mẫu đơn có cấu trúc đầy đủ như doanh nghiệp dùng. Mẫu thật trong templates.ts giữ nguyên.
import { templates } from "../requests/templates";
import { newField, newOption } from "../requests/typeDraft";
import { placesOf, type PlaceKind } from "./booking";
import { incidentKinds, incidentLabel } from "./flow";
import { accountLabel, accounts, budgets, linkText, orderText } from "./sheet";
import type { Answer, SheetField, SheetKind } from "./sheet";
import { kindOf, leaveKinds } from "./workdays";

type Change = Partial<SheetField>;
const field = (
    label: string,
    kind: SheetKind = "TEXT",
    change: Change = {},
): SheetField => ({ ...newField(), label, kind, ...change });
const half = { half: true };
const optional = { required: false };
const part = (label: string, folded = false) =>
    field(label, "HEADING", { folded, required: false });
const words = () => field("Bằng chữ", "WORDS", optional);
const choice = (label: string, options: string[], change: Change = {}) =>
    field(label, "CHOICE", {
        options: options.map((text) => ({ ...newOption(), label: text })),
        ...change,
    });
const when = (decider: SheetField, at: number[], one: SheetField) => ({
    ...one,
    showWhen: {
        fieldId: decider.id,
        optionIds: at.flatMap((index) => decider.options?.[index]?.id ?? []),
    },
});
/** Bảng có số lượng nhân đơn giá và cộng tổng. */
function priced(
    label: string,
    first: string,
    {
        unit = false,
        ...change
    }: { unit?: boolean; tax?: number; positive?: boolean } = {},
) {
    const count = field("Số lượng", "NUMBER", { size: 1, low: "1" });
    const price = field("Đơn giá", "MONEY");
    const sum = field("Thành tiền", "MONEY", {
        required: false,
        factors: [count.id, price.id],
    });
    return field(label, "TABLE", {
        columns: [
            field(first, "TEXT", { size: 3 }),
            count,
            ...(unit ? [field("Đơn vị", "TEXT")] : []),
            price,
            sum,
        ],
        totalOf: sum.id,
        ...change,
    });
}

const purchase = () => [
    part("Nhu cầu"),
    field("Lý do mua", "LONG_TEXT"),
    field("Ngày cần có", "DATE", { ...half, days: "future" }),
    field("Nơi giao", "TEXT", {
        ...half,
        preset: "Văn phòng tầng 3, Tòa nhà Ví Dụ",
    }),
    part("Hàng hóa, dịch vụ"),
    priced("Hàng hóa, dịch vụ cần mua", "Tên hàng", {
        tax: 10,
        positive: true,
    }),
    words(),
    part("Ngân sách"),
    choice("Ngân sách", Object.keys(budgets), half),
    field("Tình hình ngân sách", "AUTO", { ...optional, source: "budget" }),
    part("So sánh báo giá", true),
    field("Các báo giá", "TABLE", {
        ...optional,
        columns: [
            field("Nhà cung cấp", "TEXT", { size: 3 }),
            field("Giá đã gồm thuế", "MONEY"),
            field("Thời gian giao", "TEXT"),
            choice("Kết quả", ["Chọn", "Không chọn"], { size: 3 }),
        ],
    }),
    field("Lý do chọn", "LONG_TEXT", optional),
    field("Tệp báo giá", "FILES", optional),
];

function payment() {
    const how = choice("Cách trả", ["Chuyển khoản", "Tiền mặt"], half);
    how.preset = how.options?.[0]?.id;
    return [
        part("Người nhận tiền"),
        field("Người nhận tiền", "TEXT", {
            hint: "Chọn nơi đã lưu thì số tài khoản tự điền.",
            suggest: Object.keys(accounts),
        }),
        how,
        field("Hạn thanh toán", "DATE", half),
        when(how, [0], field(accountLabel)),
        part("Đối chiếu đơn mua"),
        field("Đơn mua hàng đã duyệt", "LINK"),
        field("Tình hình thanh toán", "AUTO", { ...optional, source: "order" }),
        part("Số tiền"),
        priced("Các khoản cần trả", "Nội dung", { positive: true }),
        words(),
        part("Hóa đơn, chứng từ"),
        field("Số hóa đơn", "TEXT", half),
        field("Ngày hóa đơn", "DATE", { ...half, days: "past" }),
        field("Chứng từ kèm theo", "FILES"),
        part("Thông tin thêm", true),
        field("Ghi chú", "LONG_TEXT", optional),
    ];
}

const advance = () => {
    const need = field("Ngày cần tiền", "DATE", { ...half, days: "future" });
    return [
    part("Mục đích"),
    field("Dùng vào việc gì", "LONG_TEXT"),
    part("Lịch trình công tác", true),
    field("Lịch trình", "TABLE", {
        ...optional,
        columns: [
            field("Ngày", "DATE", { days: "future" }),
            field("Nơi đến", "TEXT"),
            field("Công việc", "TEXT", { size: 3 }),
        ],
    }),
    part("Dự toán"),
    priced("Các khoản dự kiến chi", "Khoản chi", {
        unit: true,
        positive: true,
    }),
    words(),
    part("Nhận tiền và hoàn ứng"),
    need,
    field("Hạn hoàn ứng", "DATE", { ...half, after: need.id }),
    field(accountLabel, "TEXT", {
        hint: "Tài khoản nhận lương đã lưu của bạn.",
        preset: "Ngân hàng Ví Dụ · 000 123 456 789",
    }),
    field("Cam kết", "MULTI", {
        options: [
            {
                ...newOption(),
                label: "Tôi hoàn ứng đúng hạn và nộp đủ chứng từ",
            },
        ],
    }),
    ];
};

export const advanceLabel = "Đơn tạm ứng";
export const spentLabel = "Các khoản đã chi";
const settle = () => {
    const cost = field("Số tiền", "MONEY");
    return [
        part(advanceLabel),
        field(advanceLabel, "LINK", {
            link: "advance",
            hint: "Chỉ có đơn bạn đã nhận tiền và chưa quyết toán.",
        }),
        part(spentLabel),
        field(spentLabel, "TABLE", {
            columns: [
                field("Ngày", "DATE", { days: "past" }),
                field("Khoản chi", "TEXT", { size: 3 }),
                field("Số hóa đơn", "TEXT", optional),
                cost,
            ],
            totalOf: cost.id,
        }),
        words(),
        part("Đối chiếu"),
        field("Đối chiếu với số đã tạm ứng", "AUTO", {
            ...optional,
            source: "advance",
        }),
        part("Hóa đơn, chứng từ"),
        field("Hóa đơn, chứng từ", "FILES"),
        field("Giải trình khoản không có hóa đơn", "LONG_TEXT", optional),
        field(accountLabel, "TEXT", {
            ...optional,
            hint: "Chỉ cần khi công ty phải trả thêm.",
        }),
    ];
};

function contract() {
    const kind = choice(
        "Loại hợp đồng",
        ["Ký mới", "Gia hạn", "Sửa đổi, bổ sung"],
        half,
    );
    const due = field("Số tiền", "MONEY");
    return [
        part("Hợp đồng"),
        field("Tên hợp đồng"),
        kind,
        when(kind, [1, 2], field("Số hợp đồng gốc", "TEXT", half)),
        field("Thời hạn hợp đồng", "PERIOD"),
        when(kind, [2], field("Nội dung thay đổi", "LONG_TEXT")),
        part("Hai bên ký"),
        field("Hai bên", "TABLE", {
            columns: [
                field("Bên", "TEXT"),
                field("Tên đơn vị", "TEXT", { size: 3 }),
                field("Mã số thuế", "TEXT"),
                field("Người ký", "TEXT", { size: 3 }),
            ],
        }),
        part("Giá trị và thanh toán"),
        priced("Giá trị hợp đồng", "Nội dung", { unit: true }),
        words(),
        field("Các đợt thanh toán", "TABLE", {
            ...optional,
            columns: [
                field("Đợt", "TEXT"),
                field("Hạn trả", "DATE"),
                due,
            ],
            totalOf: due.id,
        }),
        part("Điều khoản và ý kiến"),
        field("Bản dự thảo", "FILES"),
        field("Điều khoản cần lưu ý", "LONG_TEXT", optional),
        field("Ý kiến pháp chế", "LONG_TEXT", optional),
    ];
}

const leave = () => {
    const kind = choice(
        "Loại nghỉ",
        leaveKinds.map(({ name }) => name),
        half,
    );
    return [
    part("Thời gian nghỉ"),
    kind,
    field("Thời gian nghỉ", "PERIOD", { measure: "hour" }),
    field("Lý do nghỉ", "LONG_TEXT", {
        ...optional,
        max: 500,
        placeholder:
            "Ví dụ: việc gia đình. Không cần ghi thông tin sức khỏe.",
    }),
    field("Số ngày phép", "AUTO", { ...optional, source: "leave" }),
    when(
        kind,
        leaveKinds.flatMap(({ paper }, at) => (paper ? [at] : [])),
        field("Giấy tờ kèm theo", "FILES", {
            ...optional,
            only: true,
            hint: "Có thể bổ sung sau, chỉ nhân sự xem được.",
        }),
    ),
    part("Bàn giao (nếu cần)", true),
    field("Người làm thay", "PERSON", { ...half, ...optional }),
    field("Liên lạc khi gấp", "TEXT", {
        ...half,
        ...optional,
        placeholder: "Số điện thoại hoặc cách nhắn",
    }),
    field("Việc bàn giao", "TABLE", {
        ...optional,
        columns: [
            field("Việc", "TEXT", { size: 3 }),
            field("Người nhận", "TEXT"),
            field("Hạn", "DATE"),
        ],
    }),
    ];
};

/** Câu trả lời của năm đơn mẫu, cũng là dữ liệu ví dụ khi xem trước loại đơn. */
export const samples = {
    purchase: {
        "Lý do mua":
            "Trang bị cho 3 nhân viên mới vào ngày 11/01/2027. Máy cũ đã hết bảo hành, trong kho không còn máy dự phòng.",
        "Ngày cần có": "11/01/2027",
        "Nơi giao": "Văn phòng tầng 3, Tòa nhà Ví Dụ",
        "Hàng hóa, dịch vụ cần mua": [
            ["Máy tính xách tay", "3", "20.000.000"],
            ["Màn hình 27 inch", "3", "6.200.000"],
        ],
        "Ngân sách": "Thiết bị văn phòng",
        "Các báo giá": [
            ["Công ty TNHH Máy tính Ví Dụ", "86.460.000", "5 ngày", "Chọn"],
            ["Công ty Thiết bị Mẫu A", "89.100.000", "7 ngày", "Không chọn"],
            ["Cửa hàng Tin học Mẫu B", "91.250.000", "3 ngày", "Không chọn"],
        ],
        "Lý do chọn":
            "Giá thấp nhất trong ba nơi, giao kịp trước ngày 11/01, bảo hành 36 tháng tại văn phòng.",
        "Tệp báo giá": [
            "bao-gia-may-tinh-vi-du.pdf",
            "bao-gia-thiet-bi-mau-a.pdf",
            "bao-gia-tin-hoc-mau-b.pdf",
        ],
    },
    payment: {
        "Người nhận tiền": "Công ty In ấn và Quà tặng Ví Dụ",
        "Cách trả": "Chuyển khoản",
        [accountLabel]: accounts["Công ty In ấn và Quà tặng Ví Dụ"]!,
        "Hạn thanh toán": "05/01/2027",
        "Các khoản cần trả": [
            ["In lịch để bàn 2027, tính theo bộ", "200", "20.000"],
            ["Giao hàng", "1", "350.000"],
        ],
        "Số hóa đơn": "HD-VIDU-0001234",
        "Ngày hóa đơn": "25/12/2026",
        "Chứng từ kèm theo": [
            "hoa-don-vi-du-0001234.pdf",
            "bien-ban-giao-nhan-lich.pdf",
        ],
        "Đơn mua hàng đã duyệt": orderText("MH-2026-0111"),
        "Ghi chú": "In 200 bộ lịch để bàn tặng khách hàng.",
    },
    advance: {
        "Dùng vào việc gì":
            "Khảo sát ba mặt bằng làm văn phòng mới tại Đà Nẵng và gặp hai đối tác.",
        "Lịch trình": [
            ["05/01/2027", "Đà Nẵng", "Bay sáng, xem mặt bằng thứ nhất"],
            ["06/01/2027", "Đà Nẵng", "Xem mặt bằng thứ hai và thứ ba"],
            ["07/01/2027", "Đà Nẵng", "Gặp hai đối tác, bàn điều kiện thuê"],
            ["08/01/2027", "Đà Nẵng", "Chốt biên bản khảo sát, chiều bay về"],
        ],
        "Các khoản dự kiến chi": [
            ["Vé máy bay khứ hồi", "1", "vé", "4.200.000"],
            ["Khách sạn", "3", "đêm", "1.200.000"],
            ["Phụ cấp công tác", "4", "ngày", "300.000"],
            ["Đi lại và tiếp khách", "1", "lần", "6.000.000"],
        ],
        "Ngày cần tiền": "04/01/2027",
        "Hạn hoàn ứng": "15/01/2027",
        [accountLabel]: "Ngân hàng Ví Dụ · 000 123 456 789",
        "Cam kết": ["Tôi hoàn ứng đúng hạn và nộp đủ chứng từ"],
    },
    settle: {
        [advanceLabel]: linkText(
            "TU-2026-0079",
            "In tài liệu tập huấn",
            6_000_000,
        ),
        [spentLabel]: [
            ["10/12/2026", "In 120 bộ tài liệu", "HD-VIDU-0008101", "4.800.000"],
            ["14/12/2026", "Đóng gáy, bìa màu", "HD-VIDU-0008102", "720.000"],
        ],
        "Hóa đơn, chứng từ": ["hoa-don-vi-du-0008101.pdf", "hoa-don-vi-du-0008102.pdf"],
    },
    contract: {
        "Tên hợp đồng": "Hợp đồng thuê kho Bắc Ninh năm 2027",
        "Loại hợp đồng": "Ký mới",
        "Thời hạn hợp đồng": ["01/01/2027", "31/12/2027"],
        "Hai bên": [
            [
                "Bên thuê",
                "Công ty Cổ phần Mẫu",
                "0000000000",
                "Vũ Hương Giang, Giám đốc",
            ],
            [
                "Bên cho thuê",
                "Công ty TNHH Kho bãi Ví Dụ",
                "0000000001",
                "Nguyễn Văn Mẫu, Giám đốc",
            ],
        ],
        "Giá trị hợp đồng": [["Thuê kho 500 m²", "12", "tháng", "45.000.000"]],
        "Các đợt thanh toán": [
            ["Đợt 1", "05/01/2027", "135.000.000"],
            ["Đợt 2", "05/04/2027", "135.000.000"],
            ["Đợt 3", "05/07/2027", "135.000.000"],
            ["Đợt 4", "05/10/2027", "135.000.000"],
        ],
        "Bản dự thảo": ["hop-dong-thue-kho-du-thao-lan-3.docx"],
        "Điều khoản cần lưu ý":
            "Hợp đồng tự gia hạn 12 tháng nếu không báo trước 60 ngày. Trả kho trước hạn phải đền 2 tháng tiền thuê.",
        "Ý kiến pháp chế":
            "Đã rà bản dự thảo lần 3. Bên cho thuê đồng ý giảm mức đền từ 3 xuống 2 tháng. Có thể ký.",
    },
    leave: {
        "Loại nghỉ": "Phép năm",
        "Thời gian nghỉ": ["05/01/2027", "07/01/2027"],
        "Lý do nghỉ": "Về quê lo việc gia đình.",
        "Người làm thay": "an",
        "Liên lạc khi gấp": "Gọi 0900 000 000",
        "Việc bàn giao": [
            ["Đặt văn phòng phẩm tháng 1", "Nguyễn Hoài An", "05/01/2027"],
            ["Đón khách ngày 06/01", "Phạm Thanh Nhàn", "06/01/2027"],
        ],
    },
} satisfies Record<string, Record<string, Answer>>;

export const documents: Record<
    string,
    { build: () => SheetField[]; sample: Record<string, Answer> }
> = {
    purchase: { build: purchase, sample: samples.purchase },
    payment: { build: payment, sample: samples.payment },
    advance: { build: advance, sample: samples.advance },
    contract: { build: contract, sample: samples.contract },
    leave: { build: leave, sample: samples.leave },
    settle: { build: settle, sample: samples.settle },
};
/** Tên và mô tả của mọi loại đơn có sẵn. Quyết toán chỉ có trong bản phác thảo nên đứng cuối. */
export const kinds: {
    id: string;
    name: string;
    category: string;
    description: string;
}[] = [
    ...templates,
    {
        id: "settle",
        name: "Quyết toán tạm ứng",
        category: templates.find(({ id }) => id === "advance")!.category,
        description: "Báo đã chi gì từ tiền tạm ứng, nộp lại hoặc nhận thêm.",
    },
];

/* ---------- Các mẫu còn lại: lấy mẫu gốc rồi thêm giới hạn của ô ---------- */

/** Những ô lấy lựa chọn từ danh mục dùng chung, theo tên ô. */
const listed: Record<string, PlaceKind | "budget"> = {
    "Chọn xe": "car",
    "Chọn phòng": "room",
    "Chọn thiết bị": "device",
    "Ngân sách": "budget",
};
/** Cập nhật lựa chọn theo danh mục hiện tại. Lựa chọn còn dùng thì giữ mã cũ. */
/** Loại nghỉ lấy từ Phép năm và lịch làm việc. Ô giấy tờ hiện theo những loại cần giấy tờ. */
function withLeaveKinds(fields: SheetField[]) {
    const kind = fields.find(
        ({ kind, label }) => kind === "CHOICE" && label === "Loại nghỉ",
    );
    if (!kind || !fields.some(({ source }) => source === "leave"))
        return fields;
    const options = leaveKinds
        .filter(({ off }) => !off)
        .map(
            ({ name }) =>
                kind.options?.find(({ label }) => label === name) ?? {
                    ...newOption(),
                    label: name,
                },
        );
    const optionIds = options
        .filter(({ label }) => kindOf(label)?.paper)
        .map(({ id }) => id);
    return fields.map((one) =>
        one.id === kind.id
            ? { ...one, options }
            : one.kind === "FILES" && one.showWhen?.fieldId === kind.id
              ? { ...one, showWhen: { fieldId: kind.id, optionIds } }
              : one,
    );
}
export const withCatalog = (all: SheetField[]) =>
    withLeaveKinds(all).map((one) => {
        const from = one.kind === "CHOICE" && listed[one.label];
        if (!from) return one;
        const names =
            from === "budget"
                ? Object.keys(budgets).filter((name) => !budgets[name]!.off)
                : placesOf(from);
        return {
            ...one,
            options: names.map(
                (label) =>
                    one.options?.find((option) => option.label === label) ?? {
                        ...newOption(),
                        label,
                    },
            ),
        };
    });

/** Xe, phòng họp hoặc thiết bị: chọn đúng một thứ, rồi chọn giờ. */
function vehicle() {
    const what = choice("Cần dùng", ["Xe", "Phòng họp", "Thiết bị chung"]);

    return [
        what,
        when(what, [0], choice("Chọn xe", placesOf("car"))),
        when(what, [1], choice("Chọn phòng", placesOf("room"))),
        when(what, [2], choice("Chọn thiết bị", placesOf("device"))),
        field("Thời gian dùng", "PERIOD", { measure: "slot", days: "future" }),
        when(what, [0], field("Điểm đi và điểm đến")),
        when(
            what,
            [0, 1],
            field("Số người", "NUMBER", { low: "1" }),
        ),
        field("Mục đích"),
    ];
}
/** Phần khác với mẫu gốc, theo tên ô hoặc tên cột. */
const limits: Record<string, Record<string, Change>> = {
    budget: { "Số tiền xin thêm": { positive: true } },
    discount: {
        "Mức giảm": { positive: true, high: "100" },
        "Trả lời khách trước ngày": { days: "future" },
    },
    supplies: { "Ngày cần có": { days: "future" }, "Số lượng": { low: "1" } },
    stamp: { "Số bản": { low: "1" } },
    access: { "Dùng đến ngày": { days: "future" } },
    change: { "Ngày thực hiện": { days: "future" } },
    overtime: {
        "Ngày làm thêm": { days: "future", late: 3 },
        "Số giờ": { positive: true, high: "12" },
    },
    trip: { "Thời gian công tác": { days: "future" } },
    hiring: { "Số người": { low: "1" }, "Ngày cần có người": { days: "future" } },
    incident: {
        "Ngày xảy ra": { days: "past" },
        // Người báo chỉ cần báo nhanh. Cách khắc phục do người xử lý ghi.
        "Đã xử lý thế nào": { label: "Đã xử lý tạm thế nào", required: false },
    },
};
/** Các ô của một loại đơn trong bản phác thảo. */
export function fieldsOf(id: string): SheetField[] {
    if (documents[id]) return documents[id].build();
    if (id === "vehicle") return vehicle();
    const base: SheetField[] =
        templates.find((one) => one.id === id)?.build().fields ?? [];
    const limited = (one: SheetField): SheetField => ({
        ...one,
        ...limits[id]?.[one.label],
        ...(one.columns && { columns: one.columns.map(limited) }),
    });
    const fields = base.map(limited);
    if (id === "incident")
        return [
            choice(incidentLabel, [...incidentKinds], {
                hint: "Để giao đúng người khắc phục.",
            }),
            ...fields.filter(({ label }) => label !== "Cách tránh lặp lại"),
            field("Ảnh chụp", "FILES", optional),
        ];
    return id === "stamp"
        ? [
              ...fields.slice(0, 1),
              field("Văn bản cần đóng dấu", "FILES"),
              ...fields.slice(1),
          ]
        : fields;
}
