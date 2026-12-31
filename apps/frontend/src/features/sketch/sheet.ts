// Ô của tờ đơn trong bản phác thảo: mọi kiểu JinFlow đang có, kèm những kiểu mới chưa lưu được.
import { formatDate, parseDate } from "@/lib/date";
import {
    endKey,
    parseNumber,
    parseRow,
    rowsOf,
    tableTotal,
    type FieldKind,
    type FormField,
    type Typed,
} from "../requests/forms";
import { withKind, newOption } from "../requests/typeDraft";
import {
    places,
    seatsIssue,
    slotIssue,
    type Booking,
} from "./booking";
import { me, person, today } from "./people";
import { leftOf, nextYear } from "./leavePolicy";
import {
    calKey,
    dayKind,
    durationText,
    isAnnual,
    leaveIssue,
    leaveKinds,
    leaveText,
    orderOf,
    periodOf,
    typedPeriod,
    workOf,
    type Leave,
    type Taken,
    type Unit,
} from "./workdays";

export type SheetKind =
    | FieldKind
    /** Tiêu đề phần, đoạn chữ cố định. */
    | "HEADING"
    | "NOTE"
    | "FILES"
    | "PERSON"
    | "DEPARTMENT"
    | "MULTI"
    /** Liên kết đơn khác. */
    | "LINK"
    /** Tổng tiền viết bằng chữ, tự tính. */
    | "WORDS"
    /** Số liệu JinFlow tự lấy: ngân sách, ngày phép hoặc đơn mua. */
    | "AUTO";

export type SheetField = Omit<FormField, "columns" | "kind"> & {
    kind: SheetKind;
    columns?: SheetField[] | null;
    /** Chiếm nửa dòng khi đủ chỗ. */
    half?: boolean;
    placeholder?: string;
    /** Độ rộng của một cột trong bảng: hẹp, vừa, rộng. */
    size?: 1 | 2 | 3;
    /** Phần ít dùng: thu gọn khi điền, mở ra khi cần. */
    folded?: boolean;
    /** Bảng có dòng thuế, tính theo phần trăm tiền hàng. */
    tax?: number;
    source?: "budget" | "leave" | "order" | "advance";
    /** Ô Đơn liên quan chọn trong đơn tạm ứng của người gửi. Trống là đơn mua hàng đã duyệt. */
    link?: "advance";
    /** Ô ngày, khoảng ngày: chỉ nhận từ hôm nay, hoặc chỉ tới hôm nay. Trống là bất kỳ. */
    days?: "future" | "past";
    /** Từ hôm nay, nhưng vẫn nhận ngày đã qua trong mấy ngày gần nhất, kèm lý do. */
    late?: number;
    /** Mã ô ngày khác mà ô này không được sớm hơn. */
    after?: string;
    /** Ô số: nhỏ nhất và lớn nhất, viết như người soạn gõ. */
    low?: string;
    high?: string;
    /** Con số, số tiền hoặc tổng tiền của bảng phải lớn hơn 0. */
    positive?: boolean;
    /** Khoảng ngày tính theo ngày, theo giờ làm việc, hoặc đặt chỗ. Trống là theo ngày. */
    measure?: Unit;
    /** Số ngày phép: người duyệt thấy cả số còn lại. */
    shared?: boolean;
    /** Chỉ người gửi và người xử lý xem được. Không in ra giấy. */
    only?: boolean;
    /** Người đang xem không được đọc ô này: true là đã điền, false là để trống. */
    veil?: boolean;
    /** Điền sẵn khi mở đơn mới. */
    preset?: string;
    /** Đoạn văn: số ký tự tối đa. Trống là mức chung. */
    max?: number;
    /** Danh sách gợi ý khi gõ. */
    suggest?: string[];
};

/** Người gửi có phải trả lời ô này không. Phần còn lại là chữ và số tự hiện. */
export const isAsk = ({ kind }: SheetField) =>
    !["HEADING", "NOTE", "WORDS", "AUTO"].includes(kind);
export const isHalf = ({ half, kind }: SheetField) =>
    Boolean(half) && !["TABLE", "HEADING", "NOTE", "AUTO"].includes(kind);
export const isNumber = ({ kind }: SheetField) =>
    kind === "NUMBER" || kind === "MONEY";
export const nameOf = ({ label }: SheetField) =>
    label.trim() || "Chưa đặt tên";
/** Tên ô kèm đơn vị, để trong ô chỉ còn con số. */
export const labelOf = (field: SheetField) =>
    [
        nameOf(field),
        field.kind === "MONEY"
            ? "(đồng)"
            : field.kind === "NUMBER" && field.unit
              ? `(${field.unit})`
              : "",
    ]
        .filter(Boolean)
        .join(" ");

export function ofKind(field: SheetField, kind: SheetKind): SheetField {
    const next = withKind(field as FormField, kind as FieldKind) as SheetField;
    return {
        ...next,
        ...((kind === "CHOICE" || kind === "MULTI") &&
            !next.options?.length && { options: [newOption(), newOption()] }),
        ...(kind === "AUTO" && !next.source && { source: "budget" }),
        ...(!isAsk(next) && { required: false }),
    };
}

export const askedOf = (fields: SheetField[], typed: Typed) =>
    fields.filter(
        ({ showWhen }) =>
            !showWhen ||
            showWhen.optionIds.includes(typed[showWhen.fieldId] ?? ""),
    );

/** Bỏ nội dung những ô mà người xem không được đọc, chỉ giữ là có điền hay không. */
export function veiled(fields: SheetField[], typed: Typed) {
    const hidden = fields.filter(({ only }) => only).map(({ id }) => id);
    return {
        fields: fields.map((field) =>
            field.only
                ? { ...field, veil: Boolean(typed[field.id]?.trim()) }
                : field,
        ),
        typed: Object.fromEntries(
            Object.entries(typed).filter(
                ([key]) => !hidden.includes(key.split(":")[0]!),
            ),
        ),
    };
}
export const veilText = (filled: boolean) =>
    filled ? "Đã điền, chỉ người xử lý xem được" : "Không điền";
/** Những ô được in ra giấy. */
export const printed = (fields: SheetField[]) =>
    fields.filter(({ only }) => !only);

export const linesOf = (text?: string) => (text ? text.split("\n") : []);
/** Dấu cách không ngắt, để số và chữ đồng luôn cùng dòng. */
export const money = (value: number) =>
    `${value.toLocaleString("vi-VN")}\u00a0đồng`;

/* ---------- Tính tiền ---------- */

/** Tiền hàng, thuế, tổng cộng của một bảng có cộng tiền. */
export function sumsOf(field: SheetField, typed: Typed) {
    if (field.kind !== "TABLE") return;
    const table = field as FormField;
    const total = tableTotal(
        table,
        rowsOf(typed[field.id]).map((row) => parseRow(table, row).cells),
    );
    if (!total) return;
    const column = field.columns?.find(({ id }) => id === field.totalOf);
    const isMoney = column?.kind === "MONEY";
    const tax =
        isMoney && field.tax
            ? Math.round((total.value * field.tax) / 100)
            : undefined;
    return { goods: total.value, tax, total: total.value + (tax ?? 0), isMoney, text: total.text };
}

/** Tổng tiền của đơn. Ô ngân sách chỉ để đối chiếu nên không tính. */
export const amountOf = (fields: SheetField[], typed: Typed) =>
    Math.max(
        0,
        ...askedOf(fields, typed).map((field) => {
            if (field.kind === "MONEY" && !field.label.startsWith("Ngân sách"))
                return parseNumber("MONEY", typed[field.id] ?? "") ?? 0;
            const sums = sumsOf(field, typed);
            return sums?.isMoney ? sums.total : 0;
        }),
    );

/** Đơn nào cũng có con số này, nên được dùng để rẽ nhánh theo tiền. */
export const hasAmount = (fields: SheetField[]) =>
    fields.some(
        (field) =>
            field.required &&
            !field.showWhen &&
            (field.kind === "MONEY" ||
                field.columns?.some(
                    ({ id, kind }) => id === field.totalOf && kind === "MONEY",
                )),
    );

const digits = "không một hai ba bốn năm sáu bảy tám chín".split(" ");
function group(value: number, full: boolean) {
    const [h, t, u] = [
        Math.floor(value / 100),
        Math.floor((value % 100) / 10),
        value % 10,
    ] as [number, number, number];
    const out: string[] = [];
    if (h || full) out.push(`${digits[h]} trăm`);
    if (t > 1) out.push(`${digits[t]} mươi`);
    else if (t === 1) out.push("mười");
    else if (u && out.length) out.push("lẻ");
    if (u)
        out.push(
            t > 1 && u === 1 ? "mốt" : t && u === 5 ? "lăm" : digits[u]!,
        );
    return out.join(" ");
}
export function inWords(value: number) {
    if (!value) return "Không đồng";
    const scales = ["", " nghìn", " triệu", " tỷ", " nghìn tỷ"];
    const parts: string[] = [];
    let rest = value;
    for (let at = 0; rest > 0; at++) {
        const now = rest % 1000;
        rest = Math.floor(rest / 1000);
        if (now) parts.unshift(`${group(now, rest > 0)}${scales[at] ?? ""}`);
    }
    const text = parts.join(" ");
    return `${text[0]!.toUpperCase()}${text.slice(1)} đồng`;
}

/* ---------- Số liệu tự lấy ---------- */

/** Ngân sách năm 2026. Đã dùng gồm các đơn được duyệt từ đầu. */
export const budgets: Record<
    string,
    { approved: number; used: number; off?: boolean }
> = {
    "Thiết bị văn phòng": { approved: 250_000_000, used: 142_000_000 },
    "Nội thất, sửa chữa": { approved: 80_000_000, used: 46_500_000 },
    "Văn phòng phẩm": { approved: 36_000_000, used: 27_200_000 },
    "Công nghệ thông tin": { approved: 300_000_000, used: 95_000_000 },
    "Đào tạo": { approved: 40_000_000, used: 37_000_000 },
};
/** Số phép của người đứng tên đơn, và người đang xem được thấy tới đâu. */
export type Balance = {
    /** Phép của năm nào. */
    year: number;
    /** Còn lại, và phần các đơn khác đang chờ duyệt giữ. Tính bằng giờ. */
    left: number;
    waiting: number;
    /** ask: đang xin. taken: đã duyệt nên đã trừ. off: bị trả lại, từ chối hoặc đã rút. */
    stage: "ask" | "taken" | "off";
    /** Thấy được con số: người đứng tên đơn hoặc phòng Nhân sự. */
    open: boolean;
    /** Đang xem với vai người duyệt. */
    approver: boolean;
    /** Gọi người đứng tên đơn thế nào. */
    who: string;
};
/** Số phép ví dụ khi xem trước một loại đơn với vai người duyệt. */
export const approverSees = (by: string): Balance => ({
    year: nextYear,
    left: leftOf(by),
    waiting: 0,
    stage: "ask",
    open: false,
    approver: true,
    who: person(by).name,
});
/** Người đang xem được thấy số phép của đơn. Không thì cả khung số phép không hiện. */
export const seesLeft = (
    fields: SheetField[],
    { open, approver }: Balance,
) =>
    open ||
    (approver &&
        fields.some(({ source, shared }) => source === "leave" && shared));
/** Xin nhiều hơn số dùng được mấy giờ. */
export const gapOf = ({ left, waiting }: Balance, hours: number) =>
    Math.max(0, hours - (left - waiting));

export function gapText(balance: Balance, hours: number) {
    const gap = gapOf(balance, hours);
    if (!gap) return;
    const other = leaveKinds.find(
        ({ annual, paper, off }) => !annual && !paper && !off,
    );
    return balance.open
        ? `${balance.who} dùng được ${durationText(balance.left - balance.waiting)}, đơn này xin ${durationText(hours)}. Hãy bớt ${durationText(gap)}${other ? `, hoặc gửi đơn khác cho phần còn lại với loại ${other.name}` : ""}.`
        : "Không đủ phép năm cho khoảng nghỉ này.";
}

const chosen = (fields: SheetField[], typed: Typed, label: string) => {
    // Tiêu đề phần có thể trùng tên với ô chọn.
    const field = fields.find(
        (one) => one.kind === "CHOICE" && one.label === label,
    );
    return field?.options?.find(({ id }) => id === typed[field.id])?.label;
};

/** Một đơn viết trên một dòng để chọn trong ô Đơn liên quan. */
export const linkText = (code: string, name: string, amount: number) =>
    `${code} · ${name} · ${money(amount)}`;
/** Đơn mua đã duyệt xong và số được duyệt. Số đã trả tính từ các đơn thanh toán. */
export type Order = {
    code: string;
    name: string;
    approved: number;
    text: string;
    /** Ai xác nhận đã nhận đủ hàng, lúc nào. wait là chưa xác nhận. Trống là đơn không hỏi. */
    goods?: { who: string; when: string } | "wait";
};
/** Đơn mua duyệt xong trong lúc thử được thêm vào đây, xem syncLinks trong store. */
export const orders: Order[] = [
    { code: "MH-2026-0111", name: "In lịch để bàn 2027", approved: 4_350_000 },
    { code: "MH-2026-0080", name: "Nước uống quý 4", approved: 7_260_000 },
    { code: "MH-2026-0105", name: "Màn chiếu phòng họp", approved: 18_000_000 },
    { code: "MH-2026-0118", name: "Ghế họp", approved: 10_120_000 },
].map((one) => ({ ...one, text: linkText(one.code, one.name, one.approved) }));
/** Đơn tạm ứng đã nhận tiền. */
export type Advance = {
    no: number;
    code: string;
    by: string;
    amount: number;
    text: string;
    /** Hạn hoàn ứng. */
    due: string;
    /** Chưa quyết toán, đang sửa đơn quyết toán, đang chờ duyệt, hoặc đã xong. */
    stage: "open" | "fixing" | "settling" | "settled";
    /** Số của đơn quyết toán. */
    settleNo?: number;
    /** Số của đơn quyết toán đang chờ hoặc đã xong, nên không quyết toán thêm lần nữa. */
    settled?: number;
};
export const advances: Advance[] = [];

const linkOf = (fields: SheetField[], want?: "advance") =>
    fields.find(({ kind, link }) => kind === "LINK" && link === want);
/** Mã đơn mua trong ô liên kết. */
export const orderIn = (fields: SheetField[], typed: Typed) => {
    const link = linkOf(fields);
    return orders.find(({ text }) => link && text === typed[link.id])?.code;
};
/** Đơn tạm ứng mà đơn quyết toán này chọn. */
export const advanceIn = (fields: SheetField[], typed: Typed) => {
    const link = linkOf(fields, "advance");
    return advances.find(({ text }) => link && text === typed[link.id]);
};
/** Những đơn chọn được trong ô Đơn liên quan. Tạm ứng thì chỉ của người gửi và chưa quyết toán. */
export const linksFor = ({ link }: SheetField, by: string, value = "") =>
    link === "advance"
        ? advances
              .filter(
                  (one) =>
                      one.text === value || (one.by === by && !one.settled),
              )
              .map(({ text }) => text)
        : [...orders.map(({ text }) => text), noOrder];
export const orderText = (code: string) =>
    orders.find((one) => one.code === code)!.text;
export const noOrder = "Không có đơn mua";
/** Lý do vượt đơn mua hoặc ngân sách, gõ ngay trong khung tự lấy. */
export const whyKey = (id: string) => `${id}:why`;
export const whyLabel = "Lý do vượt";
export const whyBudget = "Vì sao vượt ngân sách";
export const whyLabelOf = ({ source }: SheetField) =>
    source === "budget" ? whyBudget : whyLabel;

/** Một đơn khác dùng chung tiền hoặc chỗ: thanh toán, mua hàng, đặt xe và phòng. */
export type Other = {
    no: number;
    code: string;
    amount: number;
    status: string;
    /** Thanh toán đã trả tiền, hoặc mua hàng đã duyệt xong. */
    paid: boolean;
    /** Đơn mua hàng dùng ngân sách nào. */
    budget?: string;
    /** Đang giữ xe, phòng hoặc thiết bị nào. */
    booking?: Booking;
    payee: string;
    invoice: string;
    /** Mã đơn mua mà đơn này liên kết. */
    order?: string;
    /** Trang mở đơn. Trống khi người xem không được mở. */
    path?: string;
};
/** Lý do trả tiếp một hóa đơn đã có đơn khác. */
export const againKey = (id: string) => `${id}:again`;
export const againLabel = "Vì sao thanh toán tiếp hóa đơn này";
/** Nội dung một ô theo tên ô. */
export function shownIn(fields: SheetField[], typed: Typed, label: string) {
    const found = fields.find(
        (field) => field.label === label && isAsk(field),
    );
    return found ? textOf(found, typed) : "";
}
/** Các dòng của một bảng theo tên bảng, mỗi dòng là chữ của từng cột. */
export function rowsIn(fields: SheetField[], typed: Typed, label: string) {
    const table = fields.find(
        (field) => field.kind === "TABLE" && field.label === label,
    );
    return rowsOf(typed[table?.id ?? ""]).map((row) =>
        (table?.columns ?? []).map(({ id, options }) => {
            const text = row[id] ?? "";
            return options?.find((one) => one.id === text)?.label ?? text;
        }),
    );
}
/** Người nhận tiền và số hóa đơn trên đơn. */
export function payeeOf(fields: SheetField[], typed: Typed) {
    const at = (label: string) =>
        fields.find((field) => field.kind === "TEXT" && field.label === label);
    const invoice = at("Số hóa đơn");
    return {
        id: invoice?.id,
        payee: typed[at("Người nhận tiền")?.id ?? ""] ?? "",
        invoice: typed[invoice?.id ?? ""] ?? "",
    };
}
const bare = (text: string) =>
    text.normalize("NFC").toLocaleLowerCase("vi").replace(/\s+/g, "");
/** Các đơn khác trả cho cùng người nhận, cùng số hóa đơn. */
export function dupsOf(fields: SheetField[], typed: Typed, others: Other[]) {
    const { id, payee, invoice } = payeeOf(fields, typed);
    if (!id || !bare(payee) || !bare(invoice)) return { id, list: [] };
    return {
        id,
        list: others.filter(
            (one) =>
                bare(one.payee) === bare(payee) &&
                bare(one.invoice) === bare(invoice),
        ),
    };
}
const sumOf = (list: Other[]) =>
    list.reduce((sum, { amount }) => sum + amount, 0);

export type AutoLine = { label: string; value: string; bad?: boolean };
export type Auto = {
    /** Dòng cuối là con số quan trọng nhất: còn lại sau đơn này. Trống khi chưa đủ thông tin. */
    lines: AutoLine[];
    /** Câu dưới các con số, hoặc cần chọn gì để có số. */
    note?: string;
    /** Vượt mức bao nhiêu. */
    over?: string;
    /** Điều cần để ý, không bắt ghi lý do. */
    warn?: string;
};
/** Mấy khoản đã chi chưa ghi số hóa đơn. */
function unbilled(fields: SheetField[], typed: Typed) {
    for (const { id, columns } of fields) {
        const bill = columns?.find(({ label }) => label === "Số hóa đơn");
        if (bill)
            return rowsOf(typed[id]).filter(
                (row) =>
                    Object.values(row).some((one) => one.trim()) &&
                    !row[bill.id]?.trim(),
            ).length;
    }
    return 0;
}
function advanceAuto(fields: SheetField[], typed: Typed): Auto {
    const one = advanceIn(fields, typed);
    const link = linkOf(fields, "advance");
    if (!one)
        return {
            lines: [],
            note: `Chọn ở ô ${link ? nameOf(link) : "Đơn liên quan"} để đối chiếu.`,
        };
    const spent = amountOf(fields, typed);
    const left = one.amount - spent;
    const bare = unbilled(fields, typed);
    return {
        lines: [
            { label: "Đã tạm ứng", value: money(one.amount) },
            { label: "Đã chi", value: money(spent) },
            {
                label:
                    left > 0
                        ? "Nộp lại công ty"
                        : left < 0
                          ? "Công ty trả thêm"
                          : "Chênh lệch",
                value: money(Math.abs(left)),
                bad: left < 0,
            },
        ],
        note: `Hạn hoàn ứng ${one.due}.`,
        over:
            left < 0
                ? `Chi quá ${money(-left)} so với số đã tạm ứng`
                : undefined,
        warn: bare ? `${bare} khoản chưa có số hóa đơn` : undefined,
    };
}
/** Khung số phép, chỉ hiện với người được thấy (seesLeft). Lỗi vượt phép ghi ở ô thời gian nghỉ. */
function leaveAuto(
    fields: SheetField[],
    typed: Typed,
    { left, waiting, stage, year }: Balance,
): Auto {
    const found = leaveIn(fields, typed);
    const work = found && workOf(found.leave);
    const hours = work?.hours ?? 0;
    const free = Boolean(found?.kind) && !found?.annual;
    const mine = work ? leaveText(found.leave) : "–";
    const note = free ? "Không trừ phép năm" : `Phép năm ${year}`;
    const rest = { label: "Còn lại", value: durationText(left) };
    const own = { label: "Đơn này", value: mine };
    if (free || stage !== "ask")
        return {
            lines: [
                own,
                stage === "taken" && !free
                    ? { ...rest, label: "Còn lại, đã trừ đơn này" }
                    : { ...rest, label: "Phép năm còn lại" },
            ],
            note,
        };
    const after = left - waiting - hours;
    return {
        lines: [
            rest,
            { label: "Đang chờ duyệt", value: durationText(waiting) },
            own,
            {
                label: "Còn sau đơn này",
                value: durationText(after),
                bad: after < 0,
            },
        ],
        note,
    };
}

export function autoOf(
    field: SheetField,
    fields: SheetField[],
    typed: Typed,
    by: string,
    others: Other[] = [],
    balance: Balance = {
        year: nextYear,
        left: leftOf(by),
        waiting: 0,
        stage: "ask",
        open: true,
        approver: false,
        who: "Bạn",
    },
): Auto {
    const { source } = field;
    if (source === "leave") return leaveAuto(fields, typed, balance);
    if (source === "advance") return advanceAuto(fields, typed);
    if (source === "order") {
        const link = linkOf(fields);
        const picked = typed[link?.id ?? ""];
        const order = orders.find(({ text }) => text === picked);
        if (!order)
            return {
                lines: [],
                note:
                    picked === noOrder
                        ? "Không có đơn mua để đối chiếu."
                        : `Chọn ở ô ${link ? nameOf(link) : "Đơn liên quan"} để đối chiếu.`,
            };
        const now = amountOf(fields, typed);
        const same = others.filter((one) => one.order === order.code);
        const paid = sumOf(same.filter((one) => one.paid));
        const waiting = sumOf(same.filter((one) => !one.paid));
        const left = order.approved - paid - waiting - now;
        const { goods } = order;
        return {
            note:
                goods && goods !== "wait"
                    ? `Đã nhận đủ hàng, ${person(goods.who).name} xác nhận lúc ${goods.when}.`
                    : undefined,
            warn:
                goods === "wait"
                    ? `Đơn mua ${order.code} chưa xác nhận đã nhận hàng`
                    : undefined,
            lines: [
                { label: "Đã duyệt mua", value: money(order.approved) },
                { label: "Đã thanh toán trước", value: money(paid) },
                { label: "Đang chờ duyệt", value: money(waiting) },
                { label: "Lần này", value: money(now) },
                { label: "Còn lại", value: money(left), bad: left < 0 },
            ],
            over:
                left < 0
                    ? `Vượt ${money(-left)} so với đơn mua ${order.code}`
                    : undefined,
        };
    }
    const name = budgetIn(fields, typed) ?? "";
    const budget = budgets[name];
    if (!budget)
        return {
            lines: [],
            note: "Chọn ở ô Ngân sách để xem số còn lại.",
        };
    const now = amountOf(fields, typed);
    const same = others.filter((one) => one.budget === name);
    const used = budget.used + sumOf(same.filter((one) => one.paid));
    const waiting = sumOf(same.filter((one) => !one.paid));
    const left = budget.approved - used - waiting;
    const after = left - now;
    return {
        lines: [
            { label: "Được duyệt", value: money(budget.approved) },
            { label: "Đã dùng", value: money(used) },
            { label: "Đang chờ duyệt", value: money(waiting) },
            { label: "Còn lại", value: money(left) },
            { label: "Còn sau đơn này", value: money(after), bad: after < 0 },
        ],
        over:
            now > 0 && after < 0
                ? `Vượt ${money(-after)} so với ngân sách ${name}`
                : undefined,
    };
}
/** Ngân sách đang chọn trên đơn. */
export const budgetIn = (fields: SheetField[], typed: Typed) =>
    chosen(fields, typed, "Ngân sách");
/** Đơn có khung ngân sách, nên xét được là có vượt hay không. */
export const hasBudget = (fields: SheetField[]) =>
    fields.some(({ source }) => source === "budget");
/** Đơn này xin quá số còn lại của ngân sách. */
export const overBudget = (
    fields: SheetField[],
    typed: Typed,
    others: Other[] = [],
) =>
    askedOf(fields, typed).some(
        (field) =>
            field.source === "budget" &&
            Boolean(autoOf(field, fields, typed, me, others).over),
    );
/** Những chỗ vượt mức của đơn, để người duyệt thấy cùng một câu với người gửi. */
export function oversOf(
    fields: SheetField[],
    typed: Typed,
    by: string,
    others: Other[] = [],
) {
    const { id = "", list } = dupsOf(fields, typed, others);
    const why = typed[againKey(id)]?.trim();
    const told = (text = "") => text.trim().replace(/\.$/, "");
    return [
        ...fields.flatMap((field) => {
            // Số phép là thông tin riêng, không đưa vào lưu ý.
            if (field.kind !== "AUTO" || field.source === "leave") return [];
            const { over, warn } = autoOf(field, fields, typed, by, others);
            const reason = told(typed[whyKey(field.id)]);
            return [
                ...(over ? [reason ? `${over}. Lý do: ${reason}` : over] : []),
                ...(warn ? [warn] : []),
            ];
        }),
        ...(crowdOf(fields, typed)?.text ?? []),
        ...(list.length
            ? [
                  `Hóa đơn này đã có ở ${list.map((one) => `đơn #${one.no} (${money(one.amount)}, ${one.status.toLowerCase()})`).join(", ")}${why ? `. Lý do trả tiếp: ${why.replace(/\.$/, "")}` : ""}`,
              ]
            : []),
    ];
}

/** Tài khoản đã lưu của nơi nhận tiền, để không phải gõ lại. */
export const accounts: Record<string, string> = {
    "Công ty In ấn và Quà tặng Ví Dụ":
        "Ngân hàng Ví Dụ · 000 111 222 333",
    "Công ty TNHH Máy tính Ví Dụ":
        "Ngân hàng Ví Dụ · 000 444 555 666",
};
export const accountLabel = "Ngân hàng và số tài khoản";
/** Những gì đổi khi gõ một ô, kèm số tài khoản đã lưu của người nhận. */
export function typing(
    fields: SheetField[],
    key: string,
    value: string,
    typed: Typed = {},
): Typed {
    // Chỉ xe đặt được nhiều ngày, nên đổi sang phòng thì về một ngày.
    const next = { ...typed, [key]: value };
    const changed = fields.find(({ id }) => id === key);
    const booking =
        changed?.kind === "CHOICE" ? bookingOf(fields, next) : undefined;
    if (booking && !booking.car && booking.leave.to !== booking.leave.from)
        return { [key]: value, [endKey(booking.id)]: booking.leave.from };
    // Đổi sang ngày không trễ nữa thì bỏ lý do cũ.
    if (changed?.late && !isLate(changed, next))
        return { [key]: value, [lateKey(key)]: "" };
    const payee = fields.find(({ id }) => id === key)?.label;
    const account = fields.find(({ label }) => label === accountLabel);
    const saved = accounts[value];
    return payee === "Người nhận tiền" && account && saved
        ? { [key]: value, [account.id]: saved }
        : { [key]: value };
}
export const presets = (fields: SheetField[]): Typed =>
    Object.fromEntries(
        fields.flatMap(({ id, preset }) => (preset ? [[id, preset]] : [])),
    );

/* ---------- Ô còn thiếu ---------- */

export const periodOrder = (from = "", to = "") => {
    const [start, end] = [parseDate(from), parseDate(to)];
    return start && end && end < start
        ? "Ngày kết thúc phải từ ngày bắt đầu trở đi."
        : undefined;
};
/** Đơn đang đặt xe, phòng hoặc thiết bị nào, lúc nào. */
export function bookingOf(fields: SheetField[], typed: Typed) {
    const asked = askedOf(fields, typed);
    const period = asked.find(
        ({ kind, measure }) => kind === "PERIOD" && measure === "slot",
    );
    if (!period) return;
    const place = asked
        .filter(({ kind }) => kind === "CHOICE")
        .map((field) => textOf(field, typed))
        .find((name) => name in places);
    return {
        id: period.id,
        place,
        car: Boolean(place && places[place]?.kind === "car"),
        leave: periodOf(period, typed),
    };
}
const bookingsIn = (others: Other[]) =>
    others.flatMap(({ booking }) => booking ?? []);
/** Trùng giờ với người khác, hoặc giờ bắt đầu đã qua. */
export function slotError(
    fields: SheetField[],
    typed: Typed,
    others: Other[],
): Record<string, string> | undefined {
    const booking = bookingOf(fields, typed);
    const text =
        booking && slotIssue({ ...booking, by: "" }, bookingsIn(others));
    return text ? { [booking.id]: text } : undefined;
}
/** Số người nhiều hơn sức chứa. Chỉ nhắc, vẫn gửi được. */
export function crowdOf(fields: SheetField[], typed: Typed) {
    const { place } = bookingOf(fields, typed) ?? {};
    const field = askedOf(fields, typed).find(
        ({ kind, label }) => kind === "NUMBER" && label === "Số người",
    );
    const text =
        field &&
        seatsIssue(place, parseNumber("NUMBER", typed[field.id] ?? ""));
    return text ? { id: field.id, text } : undefined;
}
/** Khoảng nghỉ trên đơn nghỉ phép. Đơn khác có khoảng ngày thì không tính. */
export function leaveIn(fields: SheetField[], typed: Typed) {
    const period = fields.find(({ kind }) => kind === "PERIOD");
    if (!period || !fields.some(({ source }) => source === "leave")) return;
    const kind = chosen(fields, typed, "Loại nghỉ");
    return {
        id: period.id,
        kind,
        /** Trừ vào phép năm. Đơn không hỏi loại nghỉ thì luôn trừ. */
        annual: kind
            ? isAnnual(kind)
            : !fields.some(
                  ({ label, kind: one }) =>
                      one === "CHOICE" && label === "Loại nghỉ",
              ),
        leave: periodOf(period, typed),
    };
}
/** Xin phép năm nhiều hơn số dùng được. */
export function isShort(
    fields: SheetField[],
    typed: Typed,
    balance?: Balance,
) {
    const found = leaveIn(fields, typed);
    return (
        balance?.stage === "ask" &&
        Boolean(found?.annual) &&
        gapOf(balance, workOf(found!.leave)?.hours ?? 0) > 0
    );
}
export const leaveError = (
    fields: SheetField[],
    typed: Typed,
    taken: Taken[],
    balance?: Balance,
) => {
    const found = leaveIn(fields, typed);
    if (!found) return;
    const text =
        leaveIssue(found.leave, found.kind, taken) ??
        (balance && found.annual
            ? gapText(balance, workOf(found.leave)?.hours ?? 0)
            : undefined);
    return text ? { [found.id]: text } : undefined;
};
/** Chấm ngăn hàng nghìn ngay khi gõ. */
export const dotted = (text: string) => {
    const value = text.replace(/\D/g, "").slice(0, 13);
    return value ? Number(value).toLocaleString("vi-VN") : "";
};
/** Cột phải điền của một dòng trong bảng. */
export const lacks = (column: SheetField, row: Record<string, string>) =>
    column.required && !column.factors && !row[column.id]?.trim();

/** Số ký tự tối đa của đoạn văn và của ô lý do. */
export const longest = 2000;
export const longestWhy = 500;
export const tooLong = (text: string, limit: number) =>
    text.length > limit
        ? `Dài quá ${(text.length - limit).toLocaleString("vi-VN")} ký tự`
        : undefined;

/* ---------- Giới hạn của ô ---------- */

/** Lý do gửi trễ, hỏi khi ngày đã qua mà vẫn còn được nhận. */
export const lateKey = (id: string) => `${id}:late`;
export const lateLabel = "Vì sao đăng ký trễ";
/** Ngày này đã qua mấy ngày. Chưa qua hoặc chưa đủ ngày thì là 0. */
const daysPast = (text: string) => {
    const day = parseDate(text);
    return day
        ? Math.max(
              0,
              (Date.parse(parseDate(today)!) - Date.parse(day)) / 86_400_000,
          )
        : 0;
};
/** Ngày đã qua nhưng ô vẫn nhận, nên phải hỏi lý do. */
export const isLate = ({ id, kind, days, late = 0 }: SheetField, typed: Typed) => {
    const past = daysPast(typed[id] ?? "");
    return kind === "DATE" && days === "future" && past > 0 && past <= late;
};
/** Ngày làm thêm rơi vào ngày thường, ngày nghỉ hay ngày lễ, theo Phép năm và lịch làm việc. */
export const overtimeDay = ({ kind, label, id }: SheetField, typed: Typed) =>
    kind === "DATE" && label === "Ngày làm thêm"
        ? dayKind(
              typed[id] ?? "",
              typed[calKey] ? Number(typed[calKey]) : undefined,
          )
        : undefined;
/** Giới hạn của ô số viết thành lời: trên 0 và không quá 12 giờ. */
export function rangeOf({ low, high, positive, unit }: SheetField) {
    const [least, most] = [low, high].map((one) =>
        parseNumber("NUMBER", one ?? ""),
    );
    const parts = [
        positive && !least && "trên 0",
        least && `từ ${least.toLocaleString("vi-VN")}`,
        most !== undefined && `không quá ${most.toLocaleString("vi-VN")}`,
    ].filter(Boolean);
    return {
        least,
        most,
        text: `${parts.join(" và ")}${unit ? ` ${unit}` : ""}${least && most === undefined ? " trở lên" : ""}`,
    };
}
/** Ngày, con số hoặc số tiền điền đúng dạng nhưng vô lý. Câu trả về nói cách sửa. */
function limitIssue(field: SheetField, fields: SheetField[], typed: Typed) {
    const { id, kind, days, late = 0, after, positive } = field;
    const text = (typed[id] ?? "").trim();
    if (kind === "DATE" || kind === "PERIOD") {
        const last = kind === "DATE" ? text : (typed[endKey(id)] ?? "");
        const [from, to] = [parseDate(text), parseDate(last)];
        const what = kind === "DATE" ? "Ngày này" : "Ngày bắt đầu";
        if (days === "past" && to && to > parseDate(today)!)
            return `Ngày này chưa tới. Đổi thành hôm nay, ${today}, hoặc sớm hơn.`;
        const past = days === "future" ? daysPast(text) : 0;
        if (past > late)
            return late
                ? `Ngày này đã qua ${past} ngày. Chỉ đăng ký trễ được trong ${late} ngày gần nhất.`
                : `${what} đã qua. Đổi thành hôm nay, ${today}, hoặc muộn hơn.`;
        const first = fields.find((one) => after && one.id === after);
        const start = first && parseDate(typed[first.id] ?? "");
        return from && start && from < start
            ? `Phải từ ${nameOf(first)}, ${formatDate(start)}, trở đi.`
            : undefined;
    }
    if (kind === "TABLE")
        return positive && sumsOf(field, typed)?.total === 0
            ? "Tổng tiền đang là 0 đồng. Sửa số lượng hoặc đơn giá để lớn hơn 0."
            : undefined;
    const value = parseNumber(kind as FieldKind, text);
    if (!isNumber(field) || value === undefined) return;
    if (kind === "MONEY")
        return positive && !value ? "Số tiền phải lớn hơn 0 đồng." : undefined;
    const { least = 0, most = Infinity, text: range } = rangeOf(field);
    return value < least || value > most || (positive && value <= 0)
        ? `${nameOf(field)} phải ${range}.`
        : undefined;
}

function wrong(
    field: SheetField,
    fields: SheetField[],
    typed: Typed,
    by: string,
    others: Other[],
) {
    const { id, kind, required } = field;
    const text = (typed[id] ?? "").trim();
    const reason = (key: string, ask: string) =>
        typed[key]?.trim() ? tooLong(typed[key], longestWhy) : ask;
    if (kind === "AUTO")
        return field.source !== "leave" &&
            autoOf(field, fields, typed, by, others).over
            ? reason(
                  whyKey(id),
                  field.source === "advance"
                      ? "Viết lý do chi quá số đã tạm ứng."
                      : `Viết lý do vượt ${field.source === "budget" ? "ngân sách" : "đơn mua"}.`,
              )
            : undefined;
    if (!isAsk(field)) return;
    const dups = dupsOf(fields, typed, others);
    if (dups.id === id && dups.list.length)
        return reason(againKey(id), "Viết lý do trả tiếp hóa đơn này.");
    if (kind === "LONG_TEXT") {
        const over = tooLong(typed[id] ?? "", field.max ?? longest);
        if (over) return over;
    }
    if (kind === "PERIOD") {
        const leave = periodOf(field, typed);
        const { from, to } = leave;
        if (!from.trim() && !to.trim() && !required) return;
        const slot = field.measure === "slot";
        if (slot && !(leave.start && leave.end && from.trim() && to.trim()))
            return "Chọn đủ ngày, giờ bắt đầu và giờ kết thúc.";
        if (parseDate(from) && parseDate(to))
            return orderOf(leave) ?? limitIssue(field, fields, typed);
        return "Chọn đủ ngày bắt đầu và ngày kết thúc.";
    }
    if (kind === "TABLE") {
        const rows = rowsOf(text)
            .map((row, at) => ({ row, at }))
            .filter(({ row }) => Object.values(row).some((one) => one.trim()));
        if (!rows.length) return required ? "Điền ít nhất một dòng." : undefined;
        for (const { row, at } of rows) {
            const miss = field.columns?.find((column) => lacks(column, row));
            if (miss) return `Dòng ${at + 1} còn thiếu ${nameOf(miss)}.`;
            const odd = field.columns?.find(
                (column) =>
                    isNumber(column) &&
                    !column.factors &&
                    row[column.id]?.trim() &&
                    parseNumber(column.kind as FieldKind, row[column.id]!) ===
                        undefined,
            );
            if (odd) return `Dòng ${at + 1}: ${nameOf(odd)} phải là số.`;
            for (const column of field.columns ?? []) {
                const issue =
                    !column.factors &&
                    limitIssue(column, field.columns ?? [], row);
                if (issue) return `Dòng ${at + 1}, ${nameOf(column)}: ${issue}`;
            }
        }
        return limitIssue(field, fields, typed);
    }
    if (!text)
        return !required
            ? undefined
            : kind === "FILES"
              ? "Thêm ít nhất một tệp."
              : ["CHOICE", "MULTI", "PERSON", "DEPARTMENT", "LINK"].includes(kind)
                ? "Chọn ở ô này."
                : "Điền ô này.";
    const settled =
        kind === "LINK" ? advanceIn(fields, typed)?.settled : undefined;
    if (settled)
        return `Đơn tạm ứng này đã có đơn quyết toán #${settled}.`;
    if (kind === "DATE" && !parseDate(text))
        return "Ngày chưa đúng, ví dụ 05/01/2027.";
    if (isNumber(field) && parseNumber(kind as FieldKind, text) === undefined)
        return kind === "MONEY"
            ? "Chỉ điền số, ví dụ 1.500.000."
            : "Chỉ điền số, ví dụ 2 hoặc 2,5.";
    return (
        limitIssue(field, fields, typed) ??
        (isLate(field, typed)
            ? reason(lateKey(id), "Viết lý do đăng ký trễ.")
            : undefined)
    );
}
/** Những lỗi báo ngay khi chọn, không chờ bấm gửi: ngày nghỉ, số phép, trùng giờ đặt chỗ. */
export const liveErrors = (
    fields: SheetField[],
    typed: Typed,
    taken: Taken[],
    others: Other[],
    balance?: Balance,
): Record<string, string> => ({
    ...leaveError(fields, typed, taken, balance),
    ...slotError(fields, typed, others),
});
/** Lời nhắc theo mã ô, theo thứ tự trên đơn. */
export const errorsOf = (
    fields: SheetField[],
    typed: Typed,
    by: string,
    taken: Taken[] = [],
    others: Other[] = [],
    balance?: Balance,
): Record<string, string> => {
    const live = liveErrors(fields, typed, taken, others, balance);
    return Object.fromEntries(
        askedOf(fields, typed).flatMap((field) => {
            const text =
                wrong(field, fields, typed, by, others) ?? live[field.id];
            return text ? [[field.id, text]] : [];
        }),
    );
};
/** Còn mấy ô để trống và mấy ô điền sai. Lời nhắc của ô trống luôn bắt đầu bằng việc cần làm. */
export function errorsText(errors: Record<string, string>) {
    const all = Object.values(errors);
    const blank = all.filter((text) =>
        /^(Điền|Chọn|Viết|Thêm) |còn thiếu/.test(text),
    ).length;
    const parts = [
        blank && `${blank} ô cần điền`,
        all.length - blank && `${all.length - blank} ô cần sửa`,
    ].filter(Boolean);
    return parts.length ? `Còn ${parts.join(", ")}` : undefined;
}

/* ---------- Câu trả lời ---------- */

/** Bảng: mỗi dòng là các ô theo thứ tự cột, bỏ cột tự tính. Khoảng ngày: từ, đến. */
export type Answer = string | string[] | string[][];

const optionId = ({ options }: SheetField, text: string) =>
    options?.find(({ label }) => label === text)?.id ?? "";

/** Câu trả lời viết theo tên ô, đổi thành dạng đang gõ theo mã ô. */
export function answer(
    fields: SheetField[],
    given: Record<string, Answer>,
): Typed {
    const typed: Typed = {};
    for (const field of fields) {
        const why = given[whyLabelOf(field)];
        if (field.kind === "AUTO" && typeof why === "string")
            typed[whyKey(field.id)] = why;
        const value = given[field.label];
        if (value === undefined || !isAsk(field)) continue;
        if (typeof value === "string")
            typed[field.id] =
                field.kind === "CHOICE" ? optionId(field, value) : value;
        else if (field.kind === "PERIOD") {
            // Từ ngày, đến ngày, rồi giờ bắt đầu và giờ kết thúc nếu khác cả ngày.
            const [from = "", to = "", start, end] = value as string[];
            const leave: Leave = { from, to, start, end };
            Object.assign(typed, typedPeriod(field.id, leave));
        } else if (field.kind === "TABLE") {
            const columns = (field.columns ?? []).filter(
                ({ factors }) => !factors,
            );
            typed[field.id] = JSON.stringify(
                (value as string[][]).map((row) =>
                    Object.fromEntries(
                        columns.map((column, at) => [
                            column.id,
                            column.kind === "CHOICE"
                                ? optionId(column, row[at] ?? "")
                                : (row[at] ?? ""),
                        ]),
                    ),
                ),
            );
        } else
            typed[field.id] = (value as string[])
                .map((one) =>
                    field.kind === "MULTI" ? optionId(field, one) : one,
                )
                .join("\n");
    }
    return typed;
}

function example(field: SheetField, row = 0): string {
    const first = field.options?.find(({ label }) => label.trim())?.id ?? "";
    switch (field.kind) {
        case "DATE":
            return field.days === "past" ? "24/12/2026" : "11/01/2027";
        case "PERIOD":
            return "11/01/2027";
        case "NUMBER":
            return String(row + 2);
        case "MONEY":
            return row ? "500.000" : "1.500.000";
        case "CHOICE":
        case "MULTI":
            return first;
        case "PERSON":
            return "an";
        case "DEPARTMENT":
            return "Hành chính";
        case "FILES":
            return "tai-lieu.pdf";
        case "LINK":
            return (
                (field.link === "advance" ? advances : orders)[0]?.text ?? ""
            );
        case "TABLE":
            return JSON.stringify(
                [0, 1].map((at) =>
                    Object.fromEntries(
                        (field.columns ?? [])
                            .filter(({ factors }) => !factors)
                            .map((column) => [column.id, example(column, at)]),
                    ),
                ),
            );
        case "LONG_TEXT":
        case "TEXT":
            return "Nội dung ví dụ";
        default:
            return "";
    }
}
/** Chép câu trả lời sang đơn mới, để trống những gì chỉ đúng cho đơn cũ. */
export function reuse(fields: SheetField[], old: Typed) {
    const typed: Typed = {};
    const left: string[] = [];
    for (const field of fields) {
        const { id, kind, label } = field;
        const text = old[id]?.trim();
        if (!text) continue;
        if (
            ["DATE", "PERIOD", "FILES", "LINK"].includes(kind) ||
            label === "Số hóa đơn" ||
            (kind === "MULTI" && label.startsWith("Cam kết"))
        ) {
            left.push(label);
            continue;
        }
        const dates = (field.columns ?? []).filter(
            (column) => column.kind === "DATE",
        );
        if (dates.length) left.push(`ngày trong bảng ${label}`);
        typed[id] = dates.length
            ? JSON.stringify(
                  rowsOf(text).map((row) => ({
                      ...row,
                      ...Object.fromEntries(dates.map((one) => [one.id, ""])),
                  })),
              )
            : text;
    }
    return { typed, left };
}

/** Đơn điền đủ để xem trước: ưu tiên phần đã gõ, rồi ví dụ của mẫu, rồi ví dụ chung. */
export function exampleOf(
    fields: SheetField[],
    typed: Typed,
    sample: Typed = {},
): Typed {
    const all: Typed = {};
    for (const field of fields) {
        const from = [typed, sample].find((one) => one[field.id]?.trim());
        const known =
            from &&
            (field.kind !== "CHOICE" ||
                field.options?.some(({ id }) => id === from[field.id]));
        all[field.id] = known ? from[field.id]! : example(field);
        const why = typed[whyKey(field.id)];
        if (why) all[whyKey(field.id)] = why;
        if (field.kind === "PERIOD")
            Object.assign(
                all,
                typedPeriod(
                    field.id,
                    known && from[endKey(field.id)]
                        ? periodOf(field, from)
                        : field.measure === "slot"
                          ? {
                                from: all[field.id]!,
                                to: all[field.id]!,
                                start: "09:00",
                                end: "10:30",
                            }
                          : { from: all[field.id]!, to: "13/01/2027" },
                ),
            );
    }
    return all;
}

/** Câu trả lời để đọc trong ô khóa. Bảng, tệp, khoảng ngày và số tự lấy có cách hiện riêng. */
export function textOf(field: SheetField, typed: Typed) {
    const text = (typed[field.id] ?? "").trim();
    if (!text) return "";
    switch (field.kind) {
        case "MONEY":
            return text;
        case "NUMBER":
            return text;
        case "CHOICE":
        case "MULTI":
            return linesOf(text)
                .flatMap(
                    (id) =>
                        field.options?.find((one) => one.id === id)?.label ??
                        [],
                )
                .join(", ");
        case "PERSON": {
            const one = person(text);
            return one ? `${one.name}, ${one.title}` : text;
        }
        case "DATE":
            return formatDate(parseDate(text) ?? "") || text;
        default:
            return text;
    }
}
