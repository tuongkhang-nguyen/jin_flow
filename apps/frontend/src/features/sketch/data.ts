// Dữ liệu giả của bản phác thảo. Mọi màn hình lấy từ đây để tên người và số đơn khớp nhau.
// "Hôm nay" là thứ hai, 28/12/2026. Người đang dùng là Trần Minh Phong, trưởng phòng và cũng là quản trị.
import { fold } from "@/lib/text";
import type { Typed } from "../requests/forms";

import { newField } from "../requests/typeDraft";
import type { Draft } from "../type-trial/trial";
import { documents, fieldsOf, kinds, samples, withCatalog } from "./documents";
import {
    flowOf,
    incidentKinds,
    incidentLabel,
    newNode,
    newWho,
    quick,
    type FlowNode,
} from "./flow";
import type { Color } from "./palette";
import { behalfOf, me, type Behalf } from "./people";
import { formalOf, type Formal, type Signing } from "./signing";
import {
    accountLabel,
    accounts,
    advanceIn,
    amountOf,
    answer,
    askedOf,
    noOrder,
    orderIn,
    orderText,
    printed,
    whyLabel,
    type Answer,
    type SheetField,
} from "./sheet";
import type { Unsent } from "./context";
import { calKey, type Leave } from "./workdays";

export { company, departments, me, people, person, type Person } from "./people";
export { money } from "./sheet";

/* ---------- Loại đơn ---------- */

export type RequestType = {
    id: string;
    name: string;
    category: string;
    description: string;
    fields: SheetField[];
    flow: FlowNode[];
    formal: Formal;
    behalf: Behalf;
    /** Ai duyệt khi người gửi không có cấp trên. Trống là không cần duyệt bước đó. */
    top: string;
    /** Mã trong typeIcons. */
    icon: string;
    color?: Color;
    /** Phòng ban được gửi đơn này. Trống là mọi người. */
    audience?: string[];
    /** Câu trả lời ví dụ để xem trước tờ đơn. */
    sample?: Typed;
    state: "live" | "draft" | "stopped";
    /** Phần đang sửa, chưa phát hành. Nhân viên vẫn dùng bản đang phát hành. */
    draft?: Draft;
    /** Các bản đã phát hành, bản mới nhất đứng đầu. */
    versions: Version[];
    /** Tên cũ, để đơn gửi trước khi đổi tên vẫn tìm ra loại đơn. */
    aliases?: string[];
    /** Chữ đứng đầu số đơn, mỗi loại một mã. */
    code?: string;
    /** Bản đang chờ Kế toán trưởng hoặc Giám đốc xác nhận. Bản đang dùng chưa đổi. */
    asked?: Asked;
    /** Lần gần nhất không được đồng ý: ai, vì sao, lúc nào. */
    refused?: { by: string; why: string; when: string };
};
/** Đường duyệt của đơn chi tiền, phải có người thứ hai xác nhận mới áp dụng. */
export type Asked = { by: string; when: string; notes: string[]; draft: Draft };
/** Một bản đã phát hành và những gì khác với bản trước. */
export type Version = {
    no: number;
    when: string;
    by: string;
    /** Người thứ hai đã xác nhận đường duyệt của đơn chi tiền. */
    second?: string;
    notes: string[];
    draft: Draft;
};
/** Loại đơn viết thành thứ sửa được trong trang soạn. */
export const draftOf = ({
    name,
    category,
    description,
    icon,
    color,
    fields,
    formal,
    flow,
    audience,
    behalf,
    top,
    sample,
}: RequestType): Draft => ({
    name,
    category,
    description,
    icon,
    color,
    fields,
    formal,
    flow,
    audience,
    behalf,
    top,
    sample,
});
const born = (type: RequestType, when: string, by: string): RequestType => ({
    ...type,
    versions: [
        { no: 1, when, by, notes: ["Bản đầu tiên"], draft: draftOf(type) },
    ],
});
/** Mọi loại đơn, gồm cả bản nháp và loại đã ngừng. Trang Loại đơn thay từng phần tử ở đây. */
export const types: RequestType[] = [
    {
        id: "leave",
        name: "Đơn nghỉ phép",
        category: "Nhân sự",
        description: "Nghỉ phép năm, nghỉ ốm hoặc việc riêng.",
    },
    ...kinds,
].map(({ id, name, category, description }, at) => {
    const fields = fieldsOf(id);
    const known = documents[id];
    return born(
        {
            id,
            name,
            category,
            description,
            fields,
            flow: flowOf(id, fields),
            formal: formalOf(id),
            behalf: behalfOf(id),
            top: "",
            icon: id,
            sample: known && answer(fields, known.sample),
            state: "live",
            versions: [],
        },
        `${String(3 + (at % 20)).padStart(2, "0")}/08/2026`,
        at % 3 ? me : "duy",
    );
});
/** Bản mà các đơn giả có sẵn được gửi theo. Phát hành bản mới không làm đơn cũ đổi theo. */
const firstForms = new Map(types.map((type) => [type.id, type]));
export const iconOf = (id: string) => id.split("-")[0]!;
/** Thêm loại đơn cho lúc nhiều dữ liệu. */
export const moreTypes: RequestType[] = [
    "Xưởng 1",
    "Xưởng 2",
    "Kho vận",
].flatMap((dept) =>
    types.map((type) =>
        born(
            {
                ...type,
                id: `${type.id}-${dept}`,
                name: `${type.name}, riêng cho ${dept}`,
            },
            "05/10/2026",
            "duy",
        ),
    ),
);
export const typesFor = (amount: "normal" | "empty" | "many") =>
    amount === "empty"
        ? []
        : amount === "many"
          ? [...types, ...moreTypes]
          : types;
/** Loại đơn nhân viên gửi được lúc này. */
export const liveTypes = () => types.filter(({ state }) => state === "live");
export const findType = (id: string) =>
    [...types, ...moreTypes].find((type) => type.id === id);
/** Thay một loại đơn bằng bản đã đổi. Bản cũ còn nguyên cho các đơn đang dùng nó. */
export function replaceType(id: string, change: Partial<RequestType>) {
    for (const list of [types, moreTypes]) {
        const at = list.findIndex((type) => type.id === id);
        if (at >= 0) list[at] = { ...list[at]!, ...change };
    }
}
/** Bỏ dấu của bản lịch cũ, để đơn đang sửa tính theo lịch hiện tại. */
export const editable = ({ [calKey]: _, ...typed }: Typed): Typed => typed;
/** Loại của một đơn, tìm theo tên hiện tại rồi tới tên cũ. */
export const typeOf = (name: string) =>
    types.find((type) => type.name === name) ??
    types.find(({ aliases }) => aliases?.includes(name)) ??
    types[0]!;
/** Đúng bản loại đơn mà đơn này được gửi theo. */
export function formOf({ type, form }: Pick<Request, "type" | "form">) {
    const now = typeOf(type);
    return form ?? firstForms.get(now.id) ?? now;
}
/** Danh mục xe, phòng, ngân sách đổi thì lựa chọn trên các loại đơn đổi theo. */
export function syncCatalog() {
    for (const { id, fields, draft } of [...types, ...moreTypes])
        replaceType(id, {
            fields: withCatalog(fields),
            draft: draft && { ...draft, fields: withCatalog(draft.fields) },
        });
}

/* Vài loại đơn có lịch sử, để trang Loại đơn có đủ tình trạng. */
{
    const past = (
        id: string,
        list: { when: string; by: string; notes: string[] }[],
        back: ((draft: Draft) => Draft)[],
    ) => {
        const type = findType(id)!;
        let draft = draftOf(type);
        const versions = list.map(({ when, by, notes }, at): Version => {
            if (at) draft = back[at - 1]!(draft);
            return { no: list.length - at, when, by, notes, draft };
        });
        replaceType(id, { versions });
    };
    const drop = (label: string) => (draft: Draft) => ({
        ...draft,
        fields: draft.fields.filter((field) => field.label !== label),
    });
    past(
        "purchase",
        [
            {
                when: "14/12/2026",
                by: me,
                notes: ["Bước 4 đổi từ Trưởng phòng của người gửi sang Giám đốc"],
            },
            { when: "02/11/2026", by: "duy", notes: ["Thêm ô Các báo giá"] },
            { when: "03/08/2026", by: me, notes: ["Bản đầu tiên"] },
        ],
        [
            (draft) => ({
                ...draft,
                flow: draft.flow.map((node) =>
                    node.name === "Giám đốc phê duyệt"
                        ? {
                              ...node,
                              name: "Trưởng phòng phê duyệt",
                              who: newWho("head"),
                          }
                        : node,
                ),
            }),
            drop("Các báo giá"),
        ],
    );
    past(
        "leave",
        [
            { when: "01/12/2026", by: "duy", notes: ["Thêm ô Giấy tờ kèm theo"] },
            { when: "03/08/2026", by: "duy", notes: ["Bản đầu tiên"] },
        ],
        [drop("Giấy tờ kèm theo")],
    );
    const supplies = findType("supplies")!;
    replaceType("supplies", {
        draft: {
            ...draftOf(supplies),
            fields: [
                ...supplies.fields,
                {
                    ...newField(),
                    label: "Mức độ gấp",
                    kind: "CHOICE",
                    options: ["Bình thường", "Gấp"].map((label) => ({
                        id: `gap-${label}`,
                        label,
                    })),
                },
            ],
        },
    });
    const extra = (
        id: string,
        icon: string,
        name: string,
        description: string,
        labels: string[],
    ): RequestType => ({
        id,
        name,
        category: "Hành chính",
        description,
        fields: labels.map((label) => ({ ...newField(), label })),
        flow: [
            ...quick("manager"),
            newNode("work", {
                name: "Cấp thẻ gửi xe",
                who: newWho("person", { id: "phuc" }),
            }),
        ],
        formal: formalOf("other"),
        behalf: behalfOf("other"),
        top: "",
        icon,
        code: { rieng1: "GX", rieng2: "VX" }[id],
        state: "draft",
        versions: [],
    });
    types.push(
        extra(
            "rieng1",
            "vehicle",
            "Đăng ký gửi xe tháng",
            "Gửi xe máy, ô tô ở hầm theo tháng.",
            ["Biển số xe", "Loại xe", "Gửi từ tháng"],
        ),
        {
            ...born(
                extra(
                    "rieng2",
                    "vehicle",
                    "Đăng ký vé gửi xe (mẫu cũ)",
                    "Thay bằng Đăng ký gửi xe tháng.",
                    ["Biển số xe"],
                ),
                "10/08/2026",
                "duy",
            ),
            state: "stopped",
        },
    );
}
/** Tôi hay gửi nhất. */
export const often = ["leave", "purchase", "payment"];

/* ---------- Đơn ---------- */

export type Step = {
    who: string;
    /** Tên bước, ví dụ Xác nhận nhu cầu. */
    what: string;
    state: "done" | "now" | "next" | "returned" | "rejected";
    /** Khi nào, hoặc vì sao bước này có mặt. */
    when: string;
    note?: string;
    /** Việc làm sau khi duyệt, hoặc chỉ được báo. Trống là bước duyệt. */
    act?: "work" | "tell";
    /** Mã người được duyệt thay, khi who bấm thay cho họ. */
    instead?: string;
    /** Ở bước gửi: người nộp hộ. */
    filedBy?: string;
    /** Người duyệt bước này cần kiểm tra gì, hoặc người xử lý cần làm gì. */
    check?: string;
    /** Vì sao bước này chuyển sang người khác. */
    moved?: string;
    /** Mã bước trong sơ đồ duyệt. Đơn giả viết tay thì không có. */
    node?: string;
    /** Quản trị đã đổi người ở bước này. */
    switched?: Switch[];
    /** Tệp người xử lý gửi kèm khi làm xong. */
    files?: string[];
    /** Người xử lý chưa làm được: vì sao, dự kiến ngày nào, ghi lúc nào. */
    stuck?: { why: string; until: string; when: string };
    /** Người gửi xác nhận việc đã xong. goods là xác nhận đã nhận đủ hàng. */
    confirms?: true | "goods";
    /** Người gửi báo là chưa xong, nên việc quay lại bước này. */
    again?: { why: string; when: string }[];
};
export type Switch = {
    from: string;
    to: string;
    why: string;
    when: string;
    /** Quản trị nào đổi. */
    by?: string;
};
/** Một câu hỏi trên đơn và câu trả lời. */
export type Question = {
    from: string;
    to: string;
    text: string;
    when: string;
    answer?: string;
    answered?: string;
};
/** Xin đổi hoặc hủy một đơn nghỉ đã duyệt. */
export type Change = {
    /** Số đơn gốc. */
    of: number;
    reason: string;
    before: Leave;
    /** Trống là hủy nghỉ. */
    after?: Leave;
    /** Loại nghỉ của đơn gốc. Trống là phép năm. */
    kind?: string;
};
export type Request = {
    no: number;
    type: string;
    /** Bản loại đơn lúc gửi. Trống là đơn giả có sẵn. */
    form?: RequestType;
    /** Bản lịch làm việc lúc gửi. Trống là bản đầu. */
    cal?: number;
    by: string;
    sent: string;
    /** Một dòng để nhận ra đơn trong danh sách. */
    brief: string;
    amount?: number;
    status:
        "waiting" | "working" | "returned" | "approved" | "rejected" | "taken";
    /** Hạn của bước đang chờ. */
    due: { text: string; level: "late" | "soon" | "ok" | "none" };
    /** Câu trả lời theo tên ô của loại đơn. */
    answers: Record<string, Answer>;
    /** Mốc ngày quan trọng nhất của đơn. */
    need?: { label: string; value: string };
    /** Điều nên để ý trước khi quyết định. */
    warn?: string;
    /** Người duyệt cần kiểm tra gì. */
    check?: string;
    steps: Step[];
    /** Câu trả lời đang ở dạng đã gõ, có ở đơn vừa gửi trong lúc thử. */
    typed?: Typed;
    /** Người nộp hộ. */
    filedBy?: string;
    chat?: Question[];
    /** Tôi đã xem câu trả lời mới nhất. */
    seen?: boolean;
    change?: Change;
    /** Số của yêu cầu đổi hoặc hủy đang chờ duyệt. */
    pending?: number;
    /** Lúc gửi lại gần nhất. Ngày tạo ban đầu vẫn ở sent. */
    resent?: string;
    /** Các lượt trước, đã bị trả lại. */
    rounds?: Round[];
    /** Phần đang sửa mà chưa gửi lại. */
    editing?: Typed;
    /** Bản giấy đã ký tay. */
    paper?: SignedPaper;
    /** Cách ký của riêng đơn này, khác với loại đơn. */
    signing?: Signing;
    /** Vừa có người duyệt xong nên quản trị không đổi kịp. */
    raced?: string;
    /** Thứ tự gửi trong lúc thử, vì đồng hồ giả đứng yên. */
    seq?: number;
};
/** Một lượt gửi đã bị trả lại. */
export type Round = { sent: string; steps: Step[]; typed: Typed };
export type SignedPaper = {
    /** Gắn sau khi xử lý cũng được. Trống thì theo loại đơn. */
    after?: boolean;
    file?: string;
    when?: string;
    /** Bản đã gắn chưa dùng được. */
    redo?: boolean;
    /** Những lần phải gắn lại, ai yêu cầu và vì sao. */
    notes?: { who: string; why: string; when: string }[];
};
const codes: Record<string, string> = {
    leave: "NP",
    payment: "TT",
    advance: "TU",
    settle: "QT",
    purchase: "MH",
    contract: "HD",
    budget: "NS",
    access: "TB",
    vehicle: "XE",
    supplier: "CC",
    discount: "GG",
    supplies: "VP",
    stamp: "DD",
    change: "HT",
    overtime: "LT",
    trip: "CT",
    hiring: "TD",
    incident: "SC",
    process: "CTI",
};
/** Mã của một loại đơn: SC là Báo cáo sự cố. */
export const prefixOf = ({ id, code }: Pick<RequestType, "id" | "code">) =>
    code ?? codes[id.split("-")[0]!] ?? "DT";
/** Mã cho loại đơn mới: chữ đầu của tên, trùng thì thêm số. */
export function newCode(name: string) {
    const used = new Set([...types, ...moreTypes].map(prefixOf));
    const base =
        fold(name)
            .split(/[^a-z0-9]+/)
            .filter((word) => word && !["don", "de", "nghi", "xin"].includes(word))
            .map((word) => word[0])
            .join("")
            .slice(0, 3)
            .toUpperCase() || "DT";
    let code = base;
    for (let at = 2; used.has(code); at++) code = `${base}${at}`;
    return code;
}
export const signingOf = (request: Request) =>
    request.signing ?? formOf(request).formal.signing;
export const codeOf = ({ type, no }: Pick<Request, "type" | "no">) =>
    `${prefixOf(typeOf(type))}-2026-${String(no).padStart(4, "0")}`;

/** Đơn kèm ô của loại đơn và câu trả lời, để đưa lên tờ đơn. */
export function sheetOf(request: Request) {
    const { answers, typed: known } = request;
    const all = formOf(request).fields;
    const typed: Typed = {
        ...(known ?? answer(all, answers)),
        [calKey]: String(request.cal ?? 0),
    };
    const fields = askedOf(all, typed);
    return {
        fields,
        typed,
        // Ô chỉ một số người xem được thì không góp vào con số hiện trong danh sách.
        amount: amountOf(printed(fields), typed),
    };
}
/** Số tiền trong danh sách lấy từ chính tờ đơn, nên không thể lệch. */
const priced = (list: Request[]) =>
    list.map((one) => ({ ...one, amount: sheetOf(one).amount || undefined }));
const noDue = { text: "Không đặt hạn", level: "none" } as const;
const send = (who: string, when: string): Step => ({
    who,
    what: "Gửi đơn",
    state: "done",
    when,
});

/** Việc làm sau khi duyệt xong, giao cho một người. */
export const task = (
    who: string,
    what: string,
    change: Partial<Step> = {},
): Step => ({
    who,
    what,
    act: "work",
    state: "next",
    when: "sau khi duyệt xong",
    ...change,
});
/** Bước cuối của đơn mua: người gửi xác nhận đã nhận đủ hàng. */
const receive = (who: string, change: Partial<Step> = {}) =>
    task(who, "Xác nhận đã nhận hàng", {
        when: "sau khi đặt hàng",
        confirms: "goods",
        ...change,
    });
/** Việc làm sau khi duyệt xong, không phải một bước duyệt. */
export const isWork = ({ what, act }: Step) =>
    Boolean(act) || what === "Đặt hàng" || what === "Chuyển tiền";

const oldAdvance: Record<string, Answer> = {
    "Dùng vào việc gì": "Bảo dưỡng xe 29A-123.45 trước Tết.",
    "Các khoản dự kiến chi": [
        ["Bảo dưỡng định kỳ", "1", "lần", "9.500.000"],
    ],
    "Ngày cần tiền": "30/12/2026",
    "Hạn hoàn ứng": "29/01/2027",
    [accountLabel]: "Ngân hàng Ví Dụ · 000 987 654 321",
    "Cam kết": ["Tôi hoàn ứng đúng hạn và nộp đủ chứng từ"],
};
/** Quản trị chọn tôi chuyển tiền thay, vì cả người chính và người dự phòng đều nghỉ. */
const payByMe = {
    who: me,
    what: "Chuyển tiền",
    state: "now",
    moved: "Đỗ Thị Oanh và Trịnh Khánh Linh cùng nghỉ nên quản trị chọn Trần Minh Phong",
} as const;

/** Đơn đang chờ tôi duyệt hoặc chờ tôi làm. */
export const inbox: Request[] = priced([
    {
        no: 117,
        type: "Yêu cầu thiết bị, phần mềm, quyền truy cập",
        by: "nhan",
        sent: "09:10 22/12",
        brief: "Quyền xem báo cáo chi phí của phòng",
        status: "waiting",
        due: { text: "Quá hạn 2 ngày", level: "late" },
        need: { label: "Dùng đến ngày", value: "31/12/2027" },
        check: "Người này có cần xem số liệu chi phí để làm việc không.",
        answers: {
            "Cần gì": "Quyền truy cập",
            "Hệ thống cần vào": "Báo cáo chi phí của phòng Hành chính",
            "Mức quyền": "Chỉ xem",
            "Dùng đến ngày": "31/12/2027",
            "Lý do": "Theo dõi ngân sách văn phòng phẩm hằng tháng.",
        },
        steps: [
            send("nhan", "09:10 22/12"),
            {
                who: me,
                what: "Trưởng phòng đồng ý",
                state: "now",
                when: "hạn 17:30 24/12",
            },
            task("tuan", "Cấp thiết bị hoặc quyền"),
        ],
    },
    {
        no: 121,
        type: "Đề nghị tạm ứng",
        by: "phuc",
        sent: "14:05 24/12",
        resent: "16:10 24/12",
        rounds: [
            {
                sent: "14:05 24/12",
                typed: answer(typeOf("Đề nghị tạm ứng").fields, oldAdvance),
                steps: [
                    send("phuc", "14:05 24/12"),
                    {
                        who: me,
                        what: "Trưởng phòng đồng ý",
                        state: "returned",
                        when: "trả lại 15:20 24/12",
                        note: "Tính thêm tiền thay lốp, và hoàn ứng trước ngày 15/01.",
                    },
                    {
                        who: "khanh",
                        what: "Kế toán trưởng kiểm tra",
                        state: "next",
                        when: "mọi đơn chi tiền",
                    },
                    {
                        who: "oanh",
                        what: "Chuyển tiền",
                        state: "next",
                        when: "sau khi duyệt xong",
                    },
                ],
            },
        ],
        brief: "bảo dưỡng xe 29A-123.45",
        status: "waiting",
        due: { text: "Quá hạn 5 giờ", level: "late" },
        need: { label: "Ngày cần tiền", value: "30/12/2026" },
        warn: "Cần tiền trong 2 ngày nữa, sau bạn còn 1 người duyệt và 1 người chuyển tiền.",
        answers: {
            "Dùng vào việc gì": "Bảo dưỡng xe 29A-123.45 trước Tết.",
            "Các khoản dự kiến chi": [
                ["Bảo dưỡng định kỳ, thay lốp", "1", "lần", "12.000.000"],
            ],
            "Ngày cần tiền": "30/12/2026",
            "Hạn hoàn ứng": "08/01/2027",
            [accountLabel]: "Ngân hàng Ví Dụ · 000 987 654 321",
            "Cam kết": ["Tôi hoàn ứng đúng hạn và nộp đủ chứng từ"],
        },
        steps: [
            { ...send("phuc", "16:10 24/12"), what: "Gửi lại" },
            {
                who: me,
                what: "Trưởng phòng đồng ý",
                state: "now",
                when: "hạn 08:30 28/12",
            },
            {
                who: "khanh",
                what: "Kế toán trưởng kiểm tra",
                state: "next",
                when: "mọi đơn chi tiền",
            },
            {
                who: "oanh",
                what: "Chuyển tiền",
                state: "next",
                when: "sau khi duyệt xong",
            },
        ],
    },
    {
        no: 128,
        type: "Đề nghị mua hàng",
        by: "an",
        sent: "08:32 27/12",
        brief: "cần ngày 11/01",
        status: "waiting",
        due: { text: "Còn 20 giờ", level: "soon" },
        need: { label: "Ngày cần có", value: "11/01/2027" },
        warn: "Đơn này dùng 80% số còn lại của ngân sách Thiết bị văn phòng.",
        check: "Số lượng khớp số nhân viên mới, giá đã so ít nhất ba nơi.",
        answers: samples.purchase,
        steps: [
            send("an", "08:32 27/12"),
            {
                who: "nhan",
                what: "Xác nhận nhu cầu",
                state: "done",
                when: "duyệt 16:40 27/12",
                note: "Đã kiểm tra kho, không còn máy dự phòng.",
            },
            {
                who: me,
                what: "Trưởng phòng đồng ý",
                state: "now",
                when: "hạn 10:32 29/12",
            },
            {
                who: "khanh",
                what: "Kế toán trưởng kiểm tra ngân sách",
                state: "next",
                when: "mọi đơn mua hàng",
            },
            {
                who: "giang",
                what: "Giám đốc phê duyệt",
                state: "next",
                when: "vì đơn từ 50 triệu",
            },
            {
                who: "mai",
                what: "Đặt hàng",
                state: "next",
                when: "sau khi duyệt xong",
            },
            receive("an"),
        ],
    },
    {
        no: 124,
        type: "Đơn nghỉ phép",
        by: "quan",
        sent: "10:20 26/12",
        brief: "Phép năm · từ 05/01 đến 07/01 · 3 ngày",
        status: "waiting",
        due: { text: "Còn 2 ngày", level: "ok" },
        need: { label: "Nghỉ từ ngày", value: "05/01/2027" },
        check: "Ngày nghỉ có trùng việc gấp của phòng không.",
        answers: samples.leave,
        steps: [
            send("quan", "10:20 26/12"),
            {
                who: me,
                what: "Quản lý đồng ý",
                state: "now",
                when: "hạn 17:30 30/12",
            },
            task("ha", "Ghi vào bảng công"),
        ],
    },
    {
        no: 125,
        type: "Trình ký hợp đồng",
        by: "son",
        sent: "11:15 26/12",
        brief: "Hợp đồng thuê kho Bắc Ninh năm 2027",
        status: "waiting",
        due: { text: "Còn 3 ngày", level: "ok" },
        need: { label: "Bắt đầu thuê", value: "01/01/2027" },
        warn: "Hợp đồng tự gia hạn 12 tháng nếu không báo trước 60 ngày.",
        check: "Điều khoản thuê có lợi cho công ty không.",
        answers: samples.contract,
        chat: [
            {
                from: me,
                to: "son",
                text: "Tiền đặt cọc có được trả lại khi hết hợp đồng không?",
                when: "09:15 27/12",
                answer: "Có, bên cho thuê trả lại trong 15 ngày sau khi bàn giao kho.",
                answered: "14:20 27/12",
            },
        ],
        steps: [
            send("son", "11:15 26/12"),
            {
                who: me,
                what: "Trưởng phòng đồng ý",
                state: "now",
                when: "hạn 17:30 31/12",
            },
            {
                who: "khanh",
                what: "Kế toán trưởng duyệt",
                state: "next",
                when: "mọi hợp đồng",
            },
            {
                who: "giang",
                what: "Ký hợp đồng",
                state: "next",
                when: "mọi hợp đồng",
            },
        ],
    },
    {
        no: 126,
        type: "Đề nghị thanh toán",
        by: "anh",
        sent: "15:48 26/12",
        brief: "in 200 bộ lịch để bàn",
        status: "waiting",
        due: noDue,
        need: { label: "Hạn thanh toán", value: "05/01/2027" },
        check: "Số tiền khớp hóa đơn và đơn mua hàng đã duyệt.",
        answers: samples.payment,
        steps: [
            send("anh", "15:48 26/12"),
            {
                who: me,
                what: "Trưởng phòng đồng ý",
                state: "now",
                when: "không đặt hạn",
            },
            {
                who: "khanh",
                what: "Kế toán trưởng kiểm tra",
                state: "next",
                when: "mọi đơn chi tiền",
            },
            {
                who: "oanh",
                what: "Chuyển tiền",
                state: "next",
                when: "sau khi duyệt xong",
            },
        ],
    },
    {
        no: 123,
        type: "Đề nghị thanh toán",
        by: "nhan",
        sent: "15:10 25/12",
        brief: "màn chiếu phòng họp",
        status: "waiting",
        due: { text: "Còn 1 ngày", level: "ok" },
        need: { label: "Hạn thanh toán", value: "08/01/2027" },
        check: "Khoản phát sinh so với đơn mua có hợp lý không.",
        answers: {
            "Người nhận tiền": "Công ty TNHH Máy tính Ví Dụ",
            "Cách trả": "Chuyển khoản",
            [accountLabel]: accounts["Công ty TNHH Máy tính Ví Dụ"]!,
            "Hạn thanh toán": "08/01/2027",
            "Đơn mua hàng đã duyệt": orderText("MH-2026-0105"),
            [whyLabel]:
                "Phải khoan thêm khung treo vì trần thạch cao không chịu được tải.",
            "Các khoản cần trả": [
                ["Màn chiếu điện 120 inch", "2", "9.000.000"],
                ["Khung treo và công lắp", "1", "1.500.000"],
            ],
            "Số hóa đơn": "HD-VIDU-0007788",
            "Ngày hóa đơn": "24/12/2026",
            "Chứng từ kèm theo": [
                "hoa-don-vi-du-0007788.pdf",
                "anh-khung-treo-man-chieu.jpg",
            ],
        },
        steps: [
            send("nhan", "15:10 25/12"),
            {
                who: me,
                what: "Trưởng phòng đồng ý",
                state: "now",
                when: "hạn 17:30 29/12",
            },
            {
                who: "khanh",
                what: "Kế toán trưởng kiểm tra",
                state: "next",
                when: "mọi đơn chi tiền",
            },
            {
                who: "oanh",
                what: "Chuyển tiền",
                state: "next",
                when: "sau khi duyệt xong",
            },
        ],
    },
    {
        no: 129,
        type: "Đơn nghỉ phép",
        by: "mai",
        sent: "16:30 27/12",
        brief: "Phép năm · từ 08:30 ngày 07/01 đến 12:00 ngày 08/01 · 1 ngày 3,5 giờ",
        status: "waiting",
        due: { text: "Còn 2 ngày", level: "ok" },
        need: { label: "Nghỉ từ ngày", value: "07/01/2027" },
        answers: {
            "Loại nghỉ": "Phép năm",
            "Thời gian nghỉ": [
                "07/01/2027",
                "08/01/2027",
                "08:30",
                "12:00",
            ],
            "Lý do nghỉ": "Đưa con đi thi học sinh giỏi.",
        },
        steps: [
            send("mai", "16:30 27/12"),
            {
                who: me,
                instead: "giang",
                what: "Quản lý đồng ý",
                state: "now",
                when: "hạn 17:30 30/12",
            },
            task("ha", "Ghi vào bảng công"),
        ],
    },
    // Nhân sự vừa điều chỉnh số phép sau khi đơn được gửi, nên không còn đủ.
    {
        no: 103,
        type: "Đơn nghỉ phép",
        by: "anh",
        sent: "14:10 23/12",
        brief: "Phép năm · từ 20/01 đến 22/01 · 3 ngày",
        status: "waiting",
        due: { text: "Còn 1 ngày", level: "ok" },
        need: { label: "Nghỉ từ ngày", value: "20/01/2027" },
        answers: {
            "Loại nghỉ": "Phép năm",
            "Thời gian nghỉ": ["20/01/2027", "22/01/2027"],
            "Người làm thay": "an",
        },
        steps: [
            send("anh", "14:10 23/12"),
            {
                who: me,
                what: "Quản lý đồng ý",
                state: "now",
                when: "hạn 17:30 29/12",
            },
            task("ha", "Ghi vào bảng công"),
        ],
    },
    {
        no: 131,
        type: "Đơn nghỉ phép",
        by: "son",
        sent: "08:20 28/12",
        brief: "Xin đổi ngày nghỉ của đơn #99",
        status: "waiting",
        due: { text: "Còn 2 ngày", level: "ok" },
        answers: {},
        change: {
            of: 99,
            reason: "Phiên làm việc với bên cho thuê kho dời sang sáng 06/01.",
            before: {
                from: "06/01/2027",
                to: "08/01/2027",
                start: "08:30",
                end: "17:30",
                cal: 0,
            },
            after: {
                from: "08/01/2027",
                to: "11/01/2027",
                start: "08:30",
                end: "17:30",
                cal: 0,
            },
        },
        steps: [
            send("son", "08:20 28/12"),
            {
                who: me,
                what: "Người đã duyệt đơn gốc",
                state: "now",
                when: "hạn 17:30 30/12",
            },
            task("ha", "Sửa bảng công"),
        ],
    },
    {
        no: 116,
        type: "Đề nghị thanh toán",
        by: "mai",
        sent: "09:40 25/12",
        brief: "bìa hồ sơ, giấy in quý 1",
        status: "working",
        due: { text: "Còn 2 ngày", level: "ok" },
        need: { label: "Hạn thanh toán", value: "06/01/2027" },
        answers: {
            "Người nhận tiền": "Đại lý Văn phòng phẩm Ví Dụ",
            "Cách trả": "Chuyển khoản",
            [accountLabel]: "Ngân hàng Ví Dụ · 000 777 888 999",
            "Hạn thanh toán": "06/01/2027",
            "Đơn mua hàng đã duyệt": noOrder,
            "Các khoản cần trả": [
                ["Giấy in A4, tính theo thùng", "10", "420.000"],
            ],
            "Số hóa đơn": "HD-VIDU-0006001",
            "Ngày hóa đơn": "24/12/2026",
            "Chứng từ kèm theo": ["hoa-don-vi-du-0006001.pdf"],
        },
        steps: [
            send("mai", "09:40 25/12"),
            {
                who: "giang",
                what: "Giám đốc duyệt",
                state: "done",
                when: "duyệt 14:10 25/12",
            },
            {
                who: "khanh",
                what: "Kế toán trưởng kiểm tra",
                state: "done",
                when: "duyệt 09:30 26/12",
            },
            { ...payByMe, when: "hạn 17:30 30/12" },
        ],
    },
    {
        no: 108,
        type: "Đề nghị thanh toán",
        by: "ha",
        sent: "10:15 23/12",
        brief: "khóa học an toàn lao động",
        status: "working",
        due: { text: "Còn 1 ngày", level: "ok" },
        need: { label: "Hạn thanh toán", value: "31/12/2026" },
        answers: {
            "Người nhận tiền": "Trung tâm Đào tạo Ví Dụ",
            "Cách trả": "Chuyển khoản",
            [accountLabel]: "Ngân hàng Ví Dụ · 000 555 666 777",
            "Hạn thanh toán": "31/12/2026",
            "Đơn mua hàng đã duyệt": noOrder,
            "Các khoản cần trả": [
                ["Khóa an toàn lao động, tính theo người", "12", "350.000"],
            ],
            "Số hóa đơn": "HD-VIDU-0006102",
            "Ngày hóa đơn": "22/12/2026",
            "Chứng từ kèm theo": ["hoa-don-vi-du-0006102.pdf"],
        },
        paper: {
            file: "ban-da-ky-TT-2026-0108.pdf",
            when: "15:30 26/12",
        },
        steps: [
            send("ha", "10:15 23/12"),
            {
                who: "giang",
                what: "Giám đốc duyệt",
                state: "done",
                when: "duyệt 16:00 23/12",
            },
            {
                who: "khanh",
                what: "Kế toán trưởng kiểm tra",
                state: "done",
                when: "duyệt 10:20 24/12",
            },
            { ...payByMe, when: "hạn 17:30 29/12" },
        ],
    },
    {
        no: 114,
        type: "Xin đóng dấu, phát hành văn bản",
        by: "anh",
        sent: "09:20 25/12",
        brief: "Giấy giới thiệu làm việc với tòa nhà",
        status: "working",
        due: { text: "Còn 5 giờ", level: "soon" },
        answers: {
            "Tên văn bản": "Giấy giới thiệu làm việc với ban quản lý tòa nhà",
            "Văn bản cần đóng dấu": ["giay-gioi-thieu-toa-nha.pdf"],
            "Cần làm gì": "Đóng dấu bản giấy",
            "Số bản": "2",
            "Mục đích sử dụng":
                "Làm thủ tục sửa cửa ra vào tầng 3 với ban quản lý tòa nhà.",
        },
        steps: [
            send("anh", "09:20 25/12"),
            {
                who: me,
                what: "Quản lý đồng ý",
                state: "done",
                when: "duyệt 10:05 26/12",
            },
            task(me, "Đóng dấu, trả bản gốc", {
                instead: "nhan",
                state: "now",
                when: "hạn 14:00 28/12",
            }),
        ],
    },
    {
        no: 119,
        type: "Đăng ký xe hoặc phòng họp",
        by: "anh",
        sent: "14:10 26/12",
        brief: "Xe · 30/12 · chở đồ tiệc cuối năm",
        status: "working",
        due: { text: "Còn 1 ngày", level: "ok" },
        need: { label: "Ngày dùng", value: "30/12/2026" },
        answers: {
            "Cần dùng": "Xe",
            "Chọn xe": "Xe 7 chỗ 29A-123.45",
            "Thời gian dùng": ["30/12/2026", "30/12/2026", "13:00", "16:00"],
            "Điểm đi và điểm đến": "Công ty đến nhà hàng và về lại",
            "Số người": "2",
            "Mục đích": "Chở đồ trang trí tiệc cuối năm",
        },
        steps: [
            send("anh", "14:10 26/12"),
            {
                who: me,
                what: "Quản lý đồng ý",
                state: "done",
                when: "duyệt 16:00 26/12",
            },
            task(me, "Sắp xếp xe", {
                instead: "phuc",
                state: "now",
                when: "hạn 17:30 29/12",
            }),
        ],
    },
]);

/** Đơn của người khác mà tôi đã xử lý, đủ các kết quả. */
export const handled: Request[] = priced([
    {
        no: 120,
        type: "Đơn nghỉ phép",
        by: "khanh",
        sent: "15:30 23/12",
        brief: "Phép năm · 11/01, cả ngày · 1 ngày",
        status: "working",
        due: noDue,
        need: { label: "Nghỉ ngày", value: "11/01/2027" },
        answers: {
            "Loại nghỉ": "Phép năm",
            "Thời gian nghỉ": ["11/01/2027", "11/01/2027"],
        },
        steps: [
            send("khanh", "15:30 23/12"),
            {
                who: me,
                instead: "giang",
                what: "Quản lý đồng ý",
                state: "done",
                when: "duyệt 08:05 28/12",
            },
            task("ha", "Ghi vào bảng công", {
                state: "now",
                when: "hạn 17:30 30/12",
            }),
        ],
    },
    {
        no: 101,
        type: "Đăng ký xe hoặc phòng họp",
        by: "son",
        sent: "16:20 27/12",
        brief: "Xe 16 chỗ · 30/12 · xem kho Bắc Ninh",
        status: "approved",
        due: noDue,
        need: { label: "Ngày dùng", value: "30/12/2026" },
        answers: {
            "Cần dùng": "Xe",
            "Chọn xe": "Xe 16 chỗ 29B-678.90",
            "Thời gian dùng": ["30/12/2026", "30/12/2026", "07:30", "11:30"],
            "Điểm đi và điểm đến": "Công ty đến kho Bắc Ninh và về lại",
            "Số người": "9",
            "Mục đích": "Xem kho cùng bên cho thuê",
        },
        steps: [
            send("son", "16:20 27/12"),
            {
                who: me,
                what: "Quản lý đồng ý",
                state: "done",
                when: "duyệt 07:50 28/12",
            },
            task(me, "Sắp xếp xe", {
                instead: "phuc",
                state: "done",
                when: "xong 08:10 28/12",
                note: "Xe đón ở cổng chính lúc 07:30.",
            }),
        ],
    },
    {
        no: 106,
        type: "Đề nghị thanh toán",
        by: "anh",
        sent: "11:00 23/12",
        brief: "băng rôn hội nghị khách hàng",
        status: "returned",
        due: noDue,
        need: { label: "Hạn thanh toán", value: "05/01/2027" },
        answers: {
            "Người nhận tiền": "Công ty In ấn và Quà tặng Ví Dụ",
            "Cách trả": "Chuyển khoản",
            [accountLabel]: accounts["Công ty In ấn và Quà tặng Ví Dụ"]!,
            "Hạn thanh toán": "05/01/2027",
            "Đơn mua hàng đã duyệt": noOrder,
            "Các khoản cần trả": [["Băng rôn 4 m", "3", "450.000"]],
            "Số hóa đơn": "HD-VIDU-0006203",
            "Ngày hóa đơn": "22/12/2026",
            "Chứng từ kèm theo": ["hoa-don-vi-du-0006203.pdf"],
        },
        steps: [
            send("anh", "11:00 23/12"),
            {
                who: me,
                what: "Trưởng phòng đồng ý",
                state: "returned",
                when: "trả lại 08:45 24/12",
                note: "Thiếu biên bản giao nhận băng rôn.",
            },
            {
                who: "khanh",
                what: "Kế toán trưởng kiểm tra",
                state: "next",
                when: "mọi đơn chi tiền",
            },
            {
                who: "oanh",
                what: "Chuyển tiền",
                state: "next",
                when: "sau khi duyệt xong",
            },
        ],
    },
    {
        no: 107,
        type: "Cấp văn phòng phẩm",
        by: "phuc",
        sent: "08:30 23/12",
        brief: "sổ ghi lịch xe",
        status: "approved",
        due: noDue,
        answers: {
            "Vật dụng cần cấp": [
                ["Sổ bìa cứng", "2", "Ghi lịch xe"],
                ["Bút bi xanh", "10", ""],
            ],
            "Ngày cần có": "28/12/2026",
        },
        steps: [
            send("phuc", "08:30 23/12"),
            {
                who: me,
                what: "Quản lý đồng ý",
                state: "done",
                when: "duyệt 09:00 23/12",
            },
            task("an", "Phát đồ", { state: "done", when: "xong 14:00 23/12" }),
        ],
    },
    {
        no: 104,
        type: "Đề nghị mua hàng",
        by: "son",
        sent: "10:25 18/12",
        brief: "tủ hồ sơ riêng",
        status: "rejected",
        due: noDue,
        need: { label: "Ngày cần có", value: "15/01/2027" },
        answers: {
            "Lý do mua": "Cần tủ riêng để giữ hồ sơ hợp đồng.",
            "Ngày cần có": "15/01/2027",
            "Nơi giao": "Văn phòng tầng 3, Tòa nhà Ví Dụ",
            "Hàng hóa, dịch vụ cần mua": [["Tủ hồ sơ có khóa", "1", "3.800.000"]],
            "Ngân sách": "Nội thất, sửa chữa",
        },
        steps: [
            send("son", "10:25 18/12"),
            {
                who: me,
                what: "Xác nhận nhu cầu",
                state: "rejected",
                when: "từ chối 13:30 18/12",
                note: "Phòng còn hai tủ có khóa chưa dùng, chuyển sang dùng được ngay.",
            },
            {
                who: "khanh",
                what: "Kế toán trưởng kiểm tra ngân sách",
                state: "next",
                when: "mọi đơn mua hàng",
            },
            {
                who: "mai",
                what: "Đặt hàng",
                state: "next",
                when: "sau khi duyệt xong",
            },
            receive("son"),
        ],
    },
]);

/** Đơn do tôi gửi. */
export const mine: Request[] = priced([
    {
        no: 133,
        type: "Đăng ký xe hoặc phòng họp",
        by: me,
        sent: "10:15 26/12",
        brief: "Phòng họp tầng 5 · 06/01 · kế hoạch năm",
        status: "approved",
        due: noDue,
        need: { label: "Ngày dùng", value: "06/01/2027" },
        answers: {
            "Cần dùng": "Phòng họp",
            "Chọn phòng": "Phòng họp tầng 5 (20 người)",
            "Thời gian dùng": ["06/01/2027", "06/01/2027", "14:00", "16:00"],
            "Số người": "12",
            "Mục đích": "Họp kế hoạch năm 2027 của phòng Hành chính",
        },
        steps: [send(me, "10:15 26/12")],
    },
    {
        no: 145,
        type: "Báo cáo sự cố",
        by: me,
        sent: "14:30 26/12",
        brief: "Đèn hành lang tầng 3 chập chờn",
        status: "working",
        due: noDue,
        answers: {
            [incidentLabel]: incidentKinds[0],
            "Ngày xảy ra": "26/12/2026",
            "Nơi xảy ra": "Hành lang tầng 3, trước phòng họp",
            "Mức độ": "Nhẹ",
            "Chuyện gì đã xảy ra": "Hai bóng đèn nhấp nháy liên tục từ sáng.",
        },
        steps: [
            send(me, "14:30 26/12"),
            task("phuc", "Khắc phục sự cố", {
                state: "done",
                when: "xong 16:45 27/12",
                note: "Đã thay hai bóng và chấn lưu. Tháng sau kiểm tra lại cả tầng.",
            }),
            task(me, "Xác nhận đã khắc phục", {
                state: "now",
                when: "sau khi làm xong",
                confirms: true,
            }),
        ],
    },
    {
        no: 112,
        type: "Đề nghị thanh toán",
        by: me,
        sent: "10:30 24/12",
        brief: "nước uống tháng 12",
        status: "working",
        due: { text: "Còn 2 ngày", level: "ok" },
        need: { label: "Hạn thanh toán", value: "05/01/2027" },
        answers: {
            "Người nhận tiền": "Đại lý Nước uống Ví Dụ",
            "Cách trả": "Chuyển khoản",
            [accountLabel]: "Ngân hàng Ví Dụ · 000 222 333 444",
            "Hạn thanh toán": "05/01/2027",
            "Đơn mua hàng đã duyệt": orderText("MH-2026-0080"),
            "Các khoản cần trả": [
                ["Nước bình 20 lít, tính theo bình", "45", "60.000"],
            ],
            "Số hóa đơn": "HD-VIDU-0004455",
            "Ngày hóa đơn": "23/12/2026",
            "Chứng từ kèm theo": ["hoa-don-vi-du-0004455.pdf"],
        },
        steps: [
            send(me, "10:30 24/12"),
            {
                who: "giang",
                what: "Giám đốc duyệt",
                state: "done",
                when: "duyệt 08:50 25/12",
            },
            {
                who: "khanh",
                what: "Kế toán trưởng kiểm tra",
                state: "done",
                when: "duyệt 16:30 25/12",
            },
            {
                who: "oanh",
                what: "Chuyển tiền",
                state: "now",
                when: "hạn 17:30 30/12",
            },
        ],
    },
    {
        no: 100,
        type: "Đề nghị tạm ứng",
        by: me,
        sent: "09:15 21/12",
        brief: "quà Tết cho bảo vệ và tạp vụ",
        status: "working",
        due: { text: "Còn 1 ngày", level: "ok" },
        need: { label: "Ngày cần tiền", value: "31/12/2026" },
        answers: {
            "Dùng vào việc gì": "Mua quà Tết cho đội bảo vệ và tạp vụ.",
            "Các khoản dự kiến chi": [
                ["Giỏ quà Tết", "9", "giỏ", "500.000"],
            ],
            "Ngày cần tiền": "31/12/2026",
            "Hạn hoàn ứng": "15/01/2027",
            [accountLabel]: "Ngân hàng Ví Dụ · 000 123 456 789",
            "Cam kết": ["Tôi hoàn ứng đúng hạn và nộp đủ chứng từ"],
        },
        paper: {
            file: "ban-da-ky-TU-2026-0100-mo.pdf",
            when: "14:00 24/12",
            redo: true,
            notes: [
                {
                    who: "oanh",
                    why: "Bản chụp bị mờ, không đọc được chữ ký của kế toán trưởng.",
                    when: "15:40 25/12",
                },
            ],
        },
        steps: [
            send(me, "09:15 21/12"),
            {
                who: "giang",
                what: "Giám đốc duyệt",
                state: "done",
                when: "duyệt 13:20 21/12",
            },
            {
                who: "khanh",
                what: "Kế toán trưởng kiểm tra",
                state: "done",
                when: "duyệt 10:40 22/12",
            },
            {
                who: "oanh",
                what: "Chuyển tiền",
                state: "now",
                when: "hạn 17:30 29/12",
            },
        ],
    },
    {
        no: 122,
        type: "Đề nghị thanh toán",
        by: me,
        sent: "16:20 24/12",
        brief: "tiệc cuối năm của phòng",
        status: "returned",
        due: noDue,
        need: { label: "Hạn thanh toán", value: "31/12/2026" },
        answers: {
            "Người nhận tiền": "Nhà hàng Ví Dụ",
            "Cách trả": "Chuyển khoản",
            "Hạn thanh toán": "31/12/2026",
            "Đơn mua hàng đã duyệt": noOrder,
            "Các khoản cần trả": [
                ["Tiệc cuối năm, tính theo người", "17", "400.000"],
            ],
            "Số hóa đơn": "HD-VIDU-0005678",
            "Ngày hóa đơn": "23/12/2026",
            "Chứng từ kèm theo": ["hoa-don-vi-du-0005678.pdf"],
            "Ghi chú": "Tiệc cuối năm của phòng Hành chính.",
        },
        steps: [
            send(me, "16:20 24/12"),
            {
                who: "giang",
                what: "Giám đốc duyệt",
                state: "done",
                when: "duyệt 09:05 25/12",
            },
            {
                who: "khanh",
                what: "Kế toán trưởng kiểm tra",
                state: "returned",
                when: "trả lại 14:30 25/12",
                note: "Thiếu số tài khoản của nhà hàng. Bổ sung rồi gửi lại nhé.",
            },
            {
                who: "oanh",
                what: "Chuyển tiền",
                state: "next",
                when: "sau khi duyệt xong",
            },
        ],
    },
    {
        no: 130,
        type: "Đề nghị tạm ứng",
        by: me,
        sent: "08:15 28/12",
        brief: "công tác Đà Nẵng",
        status: "waiting",
        due: { text: "Còn 2 ngày", level: "ok" },
        need: { label: "Ngày cần tiền", value: "04/01/2027" },
        answers: samples.advance,
        chat: [
            {
                from: "giang",
                to: me,
                text: "Khách sạn 1.200.000 đồng một đêm là cho một người hay hai người?",
                when: "08:25 28/12",
            },
        ],
        steps: [
            send(me, "08:15 28/12"),
            {
                who: "giang",
                what: "Giám đốc duyệt",
                state: "now",
                when: "hạn 17:30 30/12",
            },
            {
                who: "khanh",
                what: "Kế toán trưởng kiểm tra",
                state: "next",
                when: "mọi đơn chi tiền",
            },
            {
                who: "oanh",
                what: "Chuyển tiền",
                state: "next",
                when: "sau khi duyệt xong",
            },
        ],
    },
    {
        no: 127,
        type: "Đơn nghỉ phép",
        by: me,
        sent: "17:02 26/12",
        brief: "Phép năm · 18/01, cả ngày · 1 ngày",
        status: "waiting",
        due: { text: "Còn 1 ngày", level: "ok" },

        need: { label: "Nghỉ ngày", value: "18/01/2027" },
        answers: {
            "Loại nghỉ": "Phép năm",
            "Thời gian nghỉ": ["18/01/2027", "18/01/2027"],
            "Người làm thay": "nhan",
        },
        steps: [
            send(me, "17:02 26/12"),
            {
                who: "thanh",
                what: "Quản lý đồng ý",
                state: "now",
                when: "hạn 17:30 29/12",
                moved: "Vũ Hương Giang nhờ Trần Minh Phong làm thay, mà Trần Minh Phong là người gửi, nên chuyển lên Đinh Công Thành",
            },
            task("ha", "Ghi vào bảng công"),
        ],
    },
    {
        no: 132,
        type: "Đăng ký xe hoặc phòng họp",
        by: me,
        filedBy: "giang",
        sent: "08:10 28/12",
        brief: "Xe 16 chỗ · 08/01 · khảo sát nơi tổ chức hội nghị",
        status: "waiting",
        due: { text: "Quá hạn 1 giờ", level: "late" },

        need: { label: "Ngày dùng", value: "08/01/2027" },
        answers: {
            "Cần dùng": "Xe",
            "Chọn xe": "Xe 16 chỗ 29B-678.90",
            "Thời gian dùng": ["08/01/2027", "08/01/2027", "13:00", "17:00"],
            "Điểm đi và điểm đến": "Công ty đến trung tâm hội nghị và về lại",
            "Số người": "12",
            "Mục đích": "Khảo sát nơi tổ chức hội nghị khách hàng",
        },
        steps: [
            { ...send(me, "08:10 28/12"), filedBy: "giang" },
            {
                who: "thanh",
                what: "Quản lý đồng ý",
                state: "now",
                when: "hạn 11:00 28/12",
                moved: "Vũ Hương Giang nộp hộ đơn này nên chuyển lên Đinh Công Thành",
            },
            task("phuc", "Sắp xếp xe"),
        ],
    },
    {
        no: 110,
        type: "Đơn nghỉ phép",
        by: me,
        sent: "08:40 14/12",
        brief: "Phép năm · từ 14/01 đến 15/01 · 2 ngày",
        status: "approved",
        due: noDue,
        need: { label: "Nghỉ từ ngày", value: "14/01/2027" },
        answers: {
            "Loại nghỉ": "Phép năm",
            "Thời gian nghỉ": ["14/01/2027", "15/01/2027"],
            "Người làm thay": "nhan",
        },
        steps: [
            send(me, "08:40 14/12"),
            {
                who: "giang",
                what: "Quản lý đồng ý",
                state: "done",
                when: "duyệt 10:05 14/12",
            },
            task("ha", "Ghi vào bảng công", {
                state: "done",
                when: "xong 14:20 14/12",
            }),
        ],
    },
    {
        no: 98,
        type: "Đơn nghỉ phép",
        by: me,
        sent: "13:15 30/11",
        brief: "Phép năm · từ 03/12 đến 04/12 · 2 ngày",
        status: "approved",
        due: noDue,
        need: { label: "Nghỉ từ ngày", value: "03/12/2026" },
        answers: {
            "Loại nghỉ": "Phép năm",
            "Thời gian nghỉ": ["03/12/2026", "04/12/2026"],
            "Người làm thay": "nhan",
        },
        steps: [
            send(me, "13:15 30/11"),
            {
                who: "giang",
                what: "Quản lý đồng ý",
                state: "done",
                when: "duyệt 15:30 30/11",
            },
            task("ha", "Ghi vào bảng công", {
                state: "done",
                when: "xong 09:10 01/12",
            }),
        ],
    },
    {
        no: 118,
        type: "Đề nghị mua hàng",
        by: me,
        sent: "10:00 22/12",
        brief: "ghế họp",
        status: "working",
        due: { text: "Còn 4 ngày", level: "ok" },
        need: { label: "Ngày cần có", value: "08/01/2027" },
        answers: {
            "Lý do mua": "Thay ghế hỏng ở phòng họp tầng 3.",
            "Ngày cần có": "08/01/2027",
            "Nơi giao": "Văn phòng tầng 3, Tòa nhà Ví Dụ",
            "Hàng hóa, dịch vụ cần mua": [
                ["Ghế họp chân quỳ", "8", "1.150.000"],
            ],
            "Ngân sách": "Nội thất, sửa chữa",
        },
        steps: [
            send(me, "10:00 22/12"),
            {
                who: "thanh",
                instead: "giang",
                what: "Xác nhận nhu cầu",
                state: "done",
                when: "duyệt 11:20 22/12",
            },
            {
                who: "khanh",
                what: "Kế toán trưởng kiểm tra ngân sách",
                state: "done",
                when: "duyệt 15:05 22/12",
                note: "Dùng ngân sách năm nay, đặt trước 31/12.",
            },
            {
                who: "mai",
                what: "Đặt hàng",
                state: "now",
                when: "hạn 17:30 31/12",
                stuck: {
                    why: "Nhà cung cấp hết ghế màu đen, đầu tháng 1 mới có hàng.",
                    until: "06/01/2027",
                    when: "16:40 27/12",
                },
            },
            receive(me),
        ],
    },
    {
        no: 74,
        type: "Đề nghị mua hàng",
        by: me,
        sent: "09:10 04/12",
        brief: "máy pha cà phê",
        status: "working",
        due: noDue,
        need: { label: "Ngày cần có", value: "28/12/2026" },
        answers: {
            "Lý do mua": "Máy ở khu tiếp khách hỏng, sửa không đáng tiền.",
            "Ngày cần có": "28/12/2026",
            "Nơi giao": "Văn phòng tầng 3, Tòa nhà Ví Dụ",
            "Hàng hóa, dịch vụ cần mua": [
                ["Máy pha cà phê", "1", "4.200.000"],
                ["Bộ lọc nước", "2", "300.000"],
            ],
            "Ngân sách": "Nội thất, sửa chữa",
        },
        steps: [
            send(me, "09:10 04/12"),
            {
                who: "giang",
                what: "Xác nhận nhu cầu",
                state: "done",
                when: "duyệt 14:20 04/12",
            },
            {
                who: "khanh",
                what: "Kế toán trưởng kiểm tra ngân sách",
                state: "done",
                when: "duyệt 09:35 07/12",
            },
            {
                who: "mai",
                what: "Đặt hàng",
                state: "done",
                when: "xong 16:10 26/12",
                note: "Nhà cung cấp giao sáng 28/12, gọi lễ tân trước 15 phút.",
            },
            receive(me, { state: "now", when: "sau khi đặt hàng" }),
        ],
    },
    {
        no: 115,
        type: "Đăng ký xe hoặc phòng họp",
        by: me,
        sent: "09:30 21/12",
        brief: "Xe 7 chỗ · 23/12 · đón đoàn khách",
        status: "approved",
        due: noDue,
        need: { label: "Ngày dùng", value: "23/12/2026" },
        answers: {
            "Cần dùng": "Xe",
            "Chọn xe": "Xe 7 chỗ 29A-123.45",
            "Thời gian dùng": ["23/12/2026", "23/12/2026", "08:00", "11:30"],
            "Điểm đi và điểm đến": "Công ty đến sân bay và về lại",
            "Số người": "6",
            "Mục đích": "Đón đoàn khách tại sân bay",
        },
        steps: [
            send(me, "09:30 21/12"),
            {
                who: "giang",
                what: "Giám đốc duyệt",
                state: "done",
                when: "duyệt 09:50 21/12",
            },
            task("phuc", "Sắp xếp xe", {
                state: "done",
                when: "xong 10:30 21/12",
                note: "Xe 7 chỗ 29A-123.45, đón ở cổng chính lúc 8:00.",
            }),
        ],
    },
    {
        no: 113,
        type: "Đề nghị thanh toán",
        by: me,
        sent: "10:10 18/12",
        paper: {
            file: "ban-da-ky-TT-2026-0113.pdf",
            when: "08:40 21/12",
        },
        brief: "nước uống tháng 11",
        status: "approved",
        due: noDue,
        need: { label: "Hạn thanh toán", value: "25/12/2026" },
        answers: {
            "Người nhận tiền": "Đại lý Nước uống Ví Dụ",
            "Cách trả": "Chuyển khoản",
            [accountLabel]: "Ngân hàng Ví Dụ · 000 222 333 444",
            "Hạn thanh toán": "25/12/2026",
            "Đơn mua hàng đã duyệt": orderText("MH-2026-0080"),
            "Các khoản cần trả": [
                ["Nước bình 20 lít, tính theo bình", "40", "60.000"],
            ],
            "Số hóa đơn": "HD-VIDU-0004321",
            "Ngày hóa đơn": "15/12/2026",
            "Chứng từ kèm theo": ["hoa-don-vi-du-0004321.pdf"],
        },
        steps: [
            send(me, "10:10 18/12"),
            {
                who: "giang",
                what: "Giám đốc duyệt",
                state: "done",
                when: "duyệt 14:25 18/12",
            },
            {
                who: "khanh",
                what: "Kế toán trưởng kiểm tra",
                state: "done",
                when: "duyệt 16:10 18/12",
            },
            {
                who: "oanh",
                what: "Chuyển tiền",
                state: "done",
                when: "xong 09:00 21/12",
                note: "Chứng từ chuyển tiền số CT-VIDU-0912.",
                files: ["uy-nhiem-chi-vi-du-0912.pdf"],
            },
        ],
    },
    {
        no: 109,
        type: "Đề nghị chi ngoài ngân sách",
        by: me,
        sent: "15:00 15/12",
        brief: "thay thảm văn phòng",
        status: "rejected",
        due: noDue,
        answers: {
            "Khoản chi": "Thay thảm văn phòng tầng 2",
            "Ngân sách đã duyệt": "0",
            "Số tiền xin thêm": "35.000.000",
            "Vì sao cần và nếu không chi thì sao":
                "Phát sinh sau đợt ngập tháng 11. Thảm cũ ẩm mốc, có mùi.",
        },
        steps: [
            send(me, "15:00 15/12"),
            {
                who: "giang",
                what: "Giám đốc duyệt",
                state: "rejected",
                when: "từ chối 08:10 16/12",
                note: "Để sang ngân sách 2027, làm lại đơn vào tháng 1.",
            },
            {
                who: "khanh",
                what: "Kế toán trưởng kiểm tra",
                state: "next",
                when: "mọi đơn chi tiền",
            },
        ],
    },
    {
        no: 102,
        type: "Đơn nghỉ phép",
        by: me,
        sent: "08:00 08/12",
        brief: "Phép năm · 11/12, cả ngày · 1 ngày",
        status: "taken",
        due: noDue,
        need: { label: "Nghỉ ngày", value: "11/12/2026" },
        answers: {
            "Loại nghỉ": "Phép năm",
            "Thời gian nghỉ": ["11/12/2026", "11/12/2026"],
            "Người làm thay": "nhan",
        },
        steps: [
            send(me, "08:00 08/12"),
            {
                who: "giang",
                what: "Giám đốc duyệt",
                state: "next",
                when: "đơn đã rút trước khi duyệt",
            },
            { who: me, what: "Rút đơn", state: "done", when: "13:40 08/12" },
        ],
    },
]);

/** Chỗ người khác đã đặt. Chỉ góp vào danh sách giờ đã có người dùng. */
export const booked: Request[] = (
    [
        [90, "son", "Phòng họp tầng 3 (10 người)", "29/12/2026", "09:00", "10:30", "6", "Họp với bên cho thuê kho Bắc Ninh"],
        [91, "khanh", "Phòng họp tầng 3 (10 người)", "29/12/2026", "14:00", "15:00", "5", "Chốt sổ quý 4"],
        [92, "mai", "Phòng họp tầng 2 (6 người)", "29/12/2026", "10:00", "11:00", "4", "Gặp nhà cung cấp"],
    ] as const
).map(([no, by, room, day, start, end, count, why]) => ({
    no,
    type: "Đăng ký xe hoặc phòng họp",
    by,
    sent: "08:00 24/12",
    brief: room,
    status: "approved",
    due: noDue,
    answers: {
        "Cần dùng": "Phòng họp",
        "Chọn phòng": room,
        "Thời gian dùng": [day, day, start, end],
        "Số người": count,
        "Mục đích": why,
    },
    steps: [send(by, "08:00 24/12")],
}));

/** Đơn mua đã nhận hàng mà các đơn thanh toán liên kết tới. */
export const bought: Request[] = priced((
    [
        ["111", "anh", "In lịch để bàn 2027, trọn gói 200 bộ", "3.954.545", "Tặng khách hàng dịp cuối năm.", "Văn phòng phẩm", "15:20 25/12"],
        ["80", me, "Nước uống quý 4, trọn gói", "6.600.000", "Nước uống cho nhân viên và khách.", "Văn phòng phẩm", "10:05 11/12"],
        ["105", "nhan", "Màn chiếu điện 120 inch, hai bộ kèm lắp đặt", "16.363.636", "Thay màn chiếu hỏng ở phòng họp tầng 5.", "Thiết bị văn phòng", "16:30 23/12"],
    ] as const
).map(([no, by, item, price, why, budget, got]): Request => {
    const boss = by === me ? "giang" : me;
    return {
        no: Number(no),
        type: "Đề nghị mua hàng",
        by,
        sent: "08:20 07/12",
        brief: item,
        status: "approved",
        due: noDue,
        answers: {
            "Lý do mua": why,
            "Ngày cần có": "21/12/2026",
            "Nơi giao": "Văn phòng tầng 3, Tòa nhà Ví Dụ",
            "Hàng hóa, dịch vụ cần mua": [[item, "1", price]],
            "Ngân sách": budget,
        },
        steps: [
            send(by, "08:20 07/12"),
            {
                who: boss,
                what: "Xác nhận nhu cầu",
                state: "done",
                when: "duyệt 10:15 07/12",
            },
            {
                who: "khanh",
                what: "Kế toán trưởng kiểm tra ngân sách",
                state: "done",
                when: "duyệt 14:30 07/12",
            },
            task("mai", "Đặt hàng", { state: "done", when: "xong 09:40 08/12" }),
            receive(by, { state: "done", when: `xong ${got}` }),
        ],
    };
}));
/** Đơn mua hàng hoặc đơn tạm ứng mà một đơn liên kết tới. */
export function relatedOf(request: Request, all: Request[]) {
    const { fields, typed } = sheetOf(request);
    const code = orderIn(fields, typed) ?? advanceIn(fields, typed)?.code;
    return code ? all.find((one) => codeOf(one) === code) : undefined;
}

export const firstDrafts: Unsent[] = [
    {
        id: 1,
        typeId: "purchase",
        by: me,
        saved: "17:40 25/12",
        typed: answer(types.find(({ id }) => id === "purchase")!.fields, {
            "Lý do mua": "Máy in ở quầy lễ tân hay kẹt giấy, sửa hai lần chưa được.",
            "Nơi giao": "Văn phòng tầng 3, Tòa nhà Ví Dụ",
            "Hàng hóa, dịch vụ cần mua": [["Máy in laser", "1", "6.500.000"]],
        }),
    },
];

/** Lúc nhiều dữ liệu: chép lại các đơn trên với số đơn khác, người gửi khác. */
export const many = (list: Request[], keepSender = false) => [
    ...list,
    ...Array.from({ length: 80 }, (_, i) => {
        const one = list[i % list.length]!;
        const by = keepSender ? one.by : `nv${i}`;
        return {
            ...one,
            no: (keepSender ? 300 : 200) + i,
            by,
            steps: one.steps.map((step, index) =>
                index ? step : { ...step, who: by },
            ),
        };
    }),
];

