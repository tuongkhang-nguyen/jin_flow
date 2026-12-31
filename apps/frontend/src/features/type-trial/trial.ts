// Bản thử luồng tạo loại đơn mới. Chỉ dùng trong development, xóa được cả thư mục này.
import { fold } from "@/lib/text";
import { decides, type FormField, type Typed } from "../requests/forms";

import { copyField, newField, newOption } from "../requests/typeDraft";
import { places } from "../sketch/booking";
import { draftOf, liveTypes } from "../sketch/data";
import { documents, fieldsOf, kinds as readyTypes, withCatalog } from "../sketch/documents";
import {
    accounting,
    maybePays,
    paySteps,
    branchText,
    unapproved,
    unchecked,
    copyFlow,
    everyNode,
    flowOf,
    nodeName,
    priceOf,
    quick,
    whoText,
    type FlowNode,
    type Rule,
    type Way,
} from "../sketch/flow";
import type { Color } from "../sketch/palette";
import { behalfOf, person, staff, type Behalf } from "../sketch/people";
import { formalOf, type Formal } from "../sketch/signing";
import {
    answer,
    hasAmount,
    isAsk,
    ofKind,
    rangeOf,
    type SheetField,
    type SheetKind,
} from "../sketch/sheet";

export { ofKind } from "../sketch/sheet";
export type Draft = {
    name: string;
    category: string;
    description: string;
    /** Mã trong typeIcons. */
    icon: string;
    /** Trống thì theo nhóm nghiệp vụ. */
    color?: Color;
    fields: SheetField[];
    /** Quốc hiệu, Kính gửi, câu cam kết và cách ký. */
    formal: Formal;
    flow: FlowNode[];
    /** Cách vừa điền nhanh, và sơ đồ đã sửa tay sau đó chưa. */
    way?: Way;
    touched?: boolean;
    /** Phòng ban được gửi đơn này. Trống là mọi người. */
    audience?: string[];
    /** Ai được nộp hộ. */
    behalf: Behalf;
    /** Ai duyệt khi người gửi không có cấp trên. Trống là không cần duyệt bước đó. */
    top: string;
    /** Câu trả lời ví dụ của mẫu. */
    sample?: Typed;
};

export const maxFields = 30;
/** Mã đơn trong các bản xem trước. */
export const exampleCode = "VD-2026-0001";

export const kinds: { kind: SheetKind; label: string; example: string }[] = [
    {
        kind: "TEXT",
        label: "Chữ ngắn",
        example: "Tên, địa điểm, số điện thoại",
    },
    {
        kind: "LONG_TEXT",
        label: "Đoạn văn dài",
        example: "Lý do, mô tả, ghi chú",
    },
    { kind: "DATE", label: "Ngày", example: "Một ngày cụ thể" },
    { kind: "PERIOD", label: "Khoảng ngày", example: "Từ ngày, đến ngày" },
    { kind: "CHOICE", label: "Danh sách chọn", example: "Chọn một mục có sẵn" },
    { kind: "MONEY", label: "Số tiền", example: "Tính bằng đồng" },
    { kind: "NUMBER", label: "Số", example: "Số lượng, số giờ" },
    {
        kind: "TABLE",
        label: "Bảng nhiều dòng",
        example: "Danh sách hàng, khoản chi",
    },
    { kind: "FILES", label: "Tệp đính kèm", example: "Báo giá, hóa đơn" },
    { kind: "MULTI", label: "Chọn nhiều mục", example: "Đánh dấu vài mục" },
    { kind: "PERSON", label: "Chọn người", example: "Người làm thay" },
    { kind: "DEPARTMENT", label: "Chọn phòng ban", example: "Nơi nhận" },
    { kind: "LINK", label: "Đơn liên quan", example: "Đơn mua hàng đã duyệt" },
    { kind: "HEADING", label: "Tiêu đề phần", example: "Chia đơn thành phần" },
    { kind: "NOTE", label: "Đoạn chữ", example: "Lưu ý, quy định" },
    { kind: "WORDS", label: "Tiền bằng chữ", example: "Tự viết từ tổng tiền" },
    {
        kind: "AUTO",
        label: "Số tự lấy",
        example: "Ngân sách, số phép, đơn mua",
    },
];
/** Tám kiểu hay dùng đứng trước. */
export const mainKinds = 8;
export const kindLabel = (kind: SheetKind) =>
    kinds.find((item) => item.kind === kind)?.label ?? "";

/** Xét từ trên xuống. "Số ngày" là một con số, nên phải đứng trước "ngày". */
const clues: [RegExp, SheetKind][] = [
    [/\bso (luong|gio|nguoi|ngay|ban)\b/, "NUMBER"],
    [/\b(tu ngay|thoi gian|khoang)\b/, "PERIOD"],
    [/\bngay\b/, "DATE"],
    [/\b(danh sach|bang ke|cac khoan)\b/, "TABLE"],
    [/\b(tep|file|dinh kem|chung tu kem)\b/, "FILES"],
    [/\bnguoi (lam thay|nhan ban giao|phu trach)\b/, "PERSON"],
    [/\bphong ban\b/, "DEPARTMENT"],
    [/\b(tien|gia|chi phi|kinh phi)\b/, "MONEY"],
    [/\b(ly do|ghi chu|mo ta|noi dung|muc dich)\b/, "LONG_TEXT"],
    [/\b(muc do|loai|hinh thuc|cach)\b/, "CHOICE"],
];
export const guessKind = (label: string): SheetKind =>
    clues.find(([clue]) => clue.test(fold(label)))?.[1] ?? "TEXT";

/** Mỗi dòng dán vào là một ô. Bỏ số thứ tự, gạch đầu dòng và dấu chấm để điền tay. */
export const pastedLines = (text: string) =>
    text
        .replace(/\t/g, " ")
        .split(/\r?\n/)
        .map((line) =>
            line
                .replace(/^\s*(?:\d+\s*[.)]|[-+*•☐□])\s*/, "")
                .replace(/\s*[:：]?\s*[.…_]*\s*$/, "")
                .trim()
                .slice(0, 100),
        )
        .filter(Boolean);

export function fieldFrom(label: string): SheetField {
    const field = ofKind(
        { ...newField(), label, required: !fold(label).includes("ghi chu") },
        guessKind(label),
    );
    return fold(label) === "muc do gap"
        ? {
              ...field,
              options: ["Bình thường", "Gấp"].map((text) => ({
                  ...newOption(),
                  label: text,
              })),
          }
        : field;
}

export const duplicate = (field: SheetField) =>
    copyField(
        field as FormField,
        field.label && `${field.label.slice(0, 90)} (bản sao)`,
    ) as SheetField;

/** Bỏ điều kiện hiện ô khi ô hoặc lựa chọn mà nó dựa vào không còn. */
export const tidy = (all: SheetField[]) => {
    const fields = all.map(({ after, ...field }) =>
        after && isDate(all, after) ? { ...field, after } : field,
    );
    return fields.map((field) => {
        const decider = fields.find(({ id }) => id === field.showWhen?.fieldId);
        const kept =
            decider?.kind === "CHOICE" &&
            decider.options?.some(({ id }) =>
                field.showWhen?.optionIds.includes(id),
            );
        return !field.showWhen || kept ? field : { ...field, showWhen: null };
    });
};
const isDate = (fields: SheetField[], id: string) =>
    fields.some((one) => one.id === id && one.kind === "DATE");

/** Bản để hiện trên đơn: ô chưa có tên vẫn nhận ra được, lựa chọn trống không hiện. */
export const shown = (field: SheetField): SheetField => ({
    ...field,
    label: field.label.trim() || "Chưa đặt tên",
    options: field.options?.filter(({ label }) => label.trim()),
});

/* ---------- Ai duyệt ---------- */

/** Người gửi thử: quản lý khác nhau, có người chưa được xếp phòng ban. */
export const senders = [
    "an",
    "nhan",
    "oanh",
    "khanh",
    "thanh",
    "quan",
    "phuc",
    "nv5",
    "nv35",
];

export const ways: { way: Way; title: string; about: string }[] = [
    {
        way: "manager",
        title: "Quản lý trực tiếp",
        about: "Đơn thường ngày: nghỉ, làm thêm, văn phòng phẩm.",
    },
    {
        way: "head",
        title: "Quản lý, rồi trưởng phòng",
        about: "Việc ảnh hưởng tới cả phòng.",
    },
    {
        way: "money",
        title: "Theo số tiền",
        about: "Tiền càng lớn, càng nhiều người duyệt.",
    },
    {
        way: "person",
        title: "Một người cụ thể",
        about: "Ví dụ kế toán trưởng duyệt mọi đơn.",
    },
    {
        way: "like",
        title: "Giống loại đơn khác",
        about: "Dùng lại cách duyệt đã có.",
    },
];

/** Những ô dùng để rẽ nhánh theo lựa chọn: đơn nào cũng có câu trả lời. */
export const optionFields = (fields: SheetField[]) =>
    fields.filter(
        (field) => field.kind === "CHOICE" && decides(field as FormField),
    );

/* ---------- Điểm bắt đầu ---------- */

export type Source = Draft & { key: string; note: string };

const fromTemplate = (id: string): Draft => {
    const found = readyTypes.find((item) => item.id === id);
    const known = documents[id];
    const fields = fieldsOf(id);
    return {
        name: found?.name ?? "Đơn nghỉ phép",
        category: found?.category ?? "Nhân sự",
        description:
            found?.description ?? "Nghỉ phép năm, nghỉ ốm hoặc việc riêng.",
        icon: id,
        fields,
        formal: formalOf(id),
        behalf: behalfOf(id),
        top: "",
        flow: flowOf(id, fields),
        sample: known && answer(fields, known.sample),
    };
};
const countOf = ({ fields }: Draft) => `${fields.filter(isAsk).length} ô`;
/** Năm mẫu có cấu trúc đầy đủ đứng đầu. */
export const templateSources: Source[] = [
    ...Object.keys(documents),
    ...readyTypes.map(({ id }) => id).filter((id) => !documents[id]),
].map((id) => {
    const draft = fromTemplate(id);
    return {
        ...draft,
        key: `t:${id}`,
        note: `${draft.category} · ${countOf(draft)}`,
    };
});
/** Loại đơn đang dùng, lấy từ trang Loại đơn. */
export const inUse = (): Source[] =>
    liveTypes().map((type) => {
        const draft = draftOf(type);
        return {
            ...draft,
            key: `u:${type.id}`,
            note: `${draft.category} · ${countOf(draft)}`,
        };
    });
/** Danh sách xe, phòng, ngân sách trên mẫu theo danh mục hiện tại. */
export const fresh = (draft: Draft): Draft => ({
    ...draft,
    fields: withCatalog(draft.fields),
});
/** Cách duyệt chép từ một loại đơn đang dùng. */
export const flowLike = (key: string) =>
    copyFlow(inUse().find((source) => source.key === key)?.flow ?? []);

export function fromPaper(name: string, lines: string[]): Draft {
    return {
        name,
        category: "",
        description: "",
        icon: "other",
        fields: lines.slice(0, maxFields).map(fieldFrom),
        formal: formalOf("other"),
        behalf: behalfOf("other"),
        top: "",
        flow: quick("manager"),
        way: "manager",
    };
}

/* ---------- Xem lại ---------- */

export type Problem = {
    text: string;
    /** Phải sửa mới phát hành được. Trống là nên xem lại. */
    must?: boolean;
    /** Hỏi bước này có chi tiền không, chọn ngay ở phần Xem lại. */
    pay?: boolean;
    /** Nơi sửa: tên loại đơn, chỗ thêm ô, một ô, sơ đồ, một bước hoặc nhánh, hoặc phần Ai được gửi. */
    at:
        | "name"
        | "add"
        | "approval"
        | "audience"
        | { field: string }
        | { step: string };
};

/** Tên một bước kèm số thứ tự duyệt, để tìm ra trên sơ đồ. */
export function stepName(flow: FlowNode[], node: FlowNode) {
    const at = everyNode(flow)
        .filter(({ act }) => act === "approve")
        .findIndex(({ id }) => id === node.id);
    return at < 0
        ? `“${nodeName(node)}”`
        : `Bước ${at + 1}${whoText(node.who) && ` “${nodeName(node)}”`}`;
}

export function flowProblems({ flow, fields }: Draft): Problem[] {
    const found: Problem[] = [];
    const must = (text: string, at: Problem["at"]) =>
        found.push({ text, at, must: true });
    /** Điều kiện của một bước hoặc một nhánh đã đủ và hợp lý chưa. */
    const checkRule = (rule: Rule, label: string, here: Problem["at"]) => {
        if (!branchText(rule, fields))
            return must(`${label} chưa có điều kiện`, here);
        if (rule.by !== "money") return;
        // Chỉ xét vượt ngân sách, không đặt mức tiền.
        if (!priceOf(rule.from) && !priceOf(rule.to)) return;
        if (!hasAmount(fields))
            must(
                `${label} xét tổng tiền, nhưng đơn chưa có ô Số tiền bắt buộc điền`,
                here,
            );
        if ((priceOf(rule.from) ?? 0) >= (priceOf(rule.to) ?? Infinity))
            must(`${label}: mức sau phải lớn hơn mức trước`, here);
    };
    const alone = unapproved(flow, fields);
    if (!everyNode(flow).some(({ act }) => act === "approve")) {
        // Báo sự cố thì gửi xong là giao việc ngay, không cần ai duyệt.
        if (everyNode(flow).some(({ act }) => act === "work"))
            found.push({
                text: "đơn này không có ai duyệt, gửi xong là giao việc ngay",
                at: "approval",
            });
        else must("Chưa có bước duyệt nào", "approval");
    }
    else if (alone)
        found.push({ text: `${alone} không có ai duyệt`, at: "approval" });
    for (const node of everyNode(flow)) {
        const at = { step: node.id };
        const name = stepName(flow, node);
        if (node.act === "fork") {
            node.branches.forEach((branch, index) => {
                const here = { step: branch.id };
                const label = `Nhánh “${branch.name.trim() || index + 1}”`;
                checkRule(branch, label, here);
                if (branch.by !== "rest" && !branch.steps.length)
                    found.push({
                        text: `${label} có điều kiện nhưng chưa có bước nào`,
                        at: here,
                    });
                if (branch.by === "money" && branchText(branch, fields)) {
                    const [low = 0, high = Infinity] = [
                        priceOf(branch.from),
                        priceOf(branch.to),
                    ];
                    if (
                        node.branches.slice(0, index).some((one) => {
                            const [from = 0, to = Infinity] = [
                                priceOf(one.from),
                                priceOf(one.to),
                            ];
                            return (
                                one.by === "money" && from <= low && to >= high
                            );
                        })
                    )
                        found.push({
                            text: `${label} không có đơn nào đi vào, vì nhánh trước đã nhận hết`,
                            at: here,
                        });
                }
            });
            continue;
        }
        if (node.when) checkRule(node.when, name, at);
        if ([node.who, ...node.others].some((who) => !whoText(who)))
            must(
                `${name} chưa chọn ${node.act === "approve" ? "người duyệt" : "người"}`,
                at,
            );
        if (node.act === "approve" && !Number(node.days))
            found.push({ text: `${name} chưa đặt thời hạn`, at });
        if (node.act === "approve" && !node.canReturn && !node.canReject)
            found.push({
                text: `${name}: người duyệt chỉ có thể đồng ý`,
                at,
            });
    }
    return found;
}

export function problemsOf(draft: Draft): Problem[] {
    const found: Problem[] = [];
    const must = (text: string, at: Problem["at"]) =>
        found.push({ text, at, must: true });
    if (!draft.name.trim()) must("Loại đơn chưa có tên", "name");
    if (!draft.fields.some(isAsk)) must("Đơn chưa có ô nào để điền", "add");
    draft.fields.forEach((field, index) => {
        const label = field.label.trim();
        const at = { field: field.id };
        const name = label ? `Ô “${label}”` : `Mục thứ ${index + 1}`;
        if (!label) must(`${name} chưa có tên`, at);
        const filled = field.options?.filter((option) => option.label.trim());
        // Danh sách xe, phòng, thiết bị có khi chỉ có một.
        const single = filled?.some((option) => option.label in places);
        const least = field.kind === "CHOICE" && !single ? 2 : 1;
        if (
            (field.kind === "CHOICE" || field.kind === "MULTI") &&
            (filled?.length ?? 0) < least
        )
            must(
                `${name} cần ít nhất ${least === 2 ? "hai" : "một"} lựa chọn`,
                at,
            );
        if (
            field.kind === "TABLE" &&
            field.columns?.some((column) => !column.label.trim())
        )
            must(`${name} có cột chưa có tên`, at);
        for (const one of [field, ...(field.columns ?? [])]) {
            const { least = 0, most = Infinity } = rangeOf(one);
            if (one.kind === "NUMBER" && least > most)
                must(
                    `${name}${one === field ? "" : `, cột “${one.label.trim()}”`}: số nhỏ nhất đang lớn hơn số lớn nhất`,
                    at,
                );
        }
    });
    found.push(...flowProblems(draft));
    if (draft.audience && !draft.audience.length)
        must("Chưa chọn phòng ban nào được gửi đơn", "audience");
    if (draft.behalf.mode === "chosen" && !draft.behalf.ids.length)
        must("Chưa chọn ai được nộp hộ", "audience");

    const required = draft.fields.filter(
        (field) => field.required && isAsk(field) && !field.showWhen,
    );
    if (required.length > 8)
        found.push({
            text: `${required.length} ô bắt buộc, người gửi dễ ngại. Nên còn khoảng 8`,
            at: { field: required[8]!.id },
        });
    const { checked, both } = accounting(draft.flow);
    const pays = paySteps(draft.flow);
    const gap = unchecked(draft.flow, draft.fields);
    if (pays[0] && !checked)
        must(
            `bước “${nodeName(pays[0])}” chi tiền của công ty mà chưa có kế toán kiểm tra. Thêm một bước Duyệt giao cho Kế toán trưởng, đặt trước bước này`,
            "approval",
        );
    else if (gap)
        must(
            `${gap} chi tiền mà không qua kế toán kiểm tra. Đặt bước kế toán ở “Mọi đơn”`,
            "approval",
        );
    else if (!pays.length && !checked && hasAmount(draft.fields))
        found.push({
            text: "đơn chi tiền chưa có kế toán kiểm tra",
            at: "approval",
        });
    for (const step of pays.filter(({ backup }) => !backup))
        found.push({
            text: `bước “${nodeName(step)}” chưa có người dự phòng, đơn sẽ kẹt khi người chính không được làm`,
            at: { step: step.id },
        });
    if (both)
        found.push({
            text: `${person(both).name} vừa kiểm tra vừa chi tiền, nên là hai người khác nhau`,
            at: "approval",
        });
    for (const step of maybePays(draft.flow))
        if (!step.notPays?.trim())
            found.push({
                text: `chọn bước “${nodeName(step)}” có chi tiền của công ty không`,
                must: true,
                pay: true,
                at: { step: step.id },
            });
    // Ai được gửi mà đường đi không tìm ra người duyệt.
    const all = everyNode(draft.flow);
    const uses = (kind: string) =>
        all.find(
            ({ who, others }) =>
                who.kind === kind || others.some((one) => one.kind === kind),
        );
    const allowed = staff().filter(
        ({ id, dept }) =>
            id !== "thanh" &&
            (!draft.audience || (dept && draft.audience.includes(dept))),
    );
    const noManager = allowed.filter(({ manager }) => !manager).length;
    const noDept = allowed.filter(({ dept }) => !dept).length;
    const manager = uses("manager");
    const head = uses("head");
    if (manager && noManager)
        found.push({
            text: `${noManager} người chưa có quản lý nên chưa gửi được`,
            at: { step: manager.id },
        });
    if (head && noDept)
        found.push({
            text: `${noDept} người chưa có phòng ban nên chưa biết trưởng phòng là ai`,
            at: { step: head.id },
        });
    return found.sort((a, b) => Number(b.must ?? 0) - Number(a.must ?? 0));
}
