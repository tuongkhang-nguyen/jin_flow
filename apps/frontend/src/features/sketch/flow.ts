// Sơ đồ duyệt của bản phác thảo và cách tính đường đi với một người gửi cụ thể.
import { newField } from "../requests/typeDraft";
import type { Typed } from "../requests/forms";
import {
    chief,
    headOf,
    holdersOf,
    isAccountant,
    person,
    titleOf,
    under,
} from "./people";
import { hasBudget, type SheetField } from "./sheet";

export type WhoKind =
    | "manager"
    | "head"
    | "headOf"
    | "position"
    | "person"
    | "group"
    | "pick"
    /** Chính người gửi, để xác nhận việc đã xong. Chỉ dùng ở bước xử lý. */
    | "sender";
export type Who = {
    kind: WhoKind;
    /** Quản lý trực tiếp cấp 1 đến 3. */
    level: number;
    dept: string;
    title: string;
    id: string;
    /** Danh sách để người gửi tự chọn. */
    ids: string[];
};
export type NodeAct = "approve" | "work" | "tell" | "fork";
export type FlowNode = {
    id: string;
    act: NodeAct;
    name: string;
    /** Người duyệt cần kiểm tra gì, hoặc cần làm gì. */
    check: string;
    who: Who;
    others: Who[];
    mode: "all" | "any";
    /** Số ngày làm việc. Trống là không đặt hạn. */
    days: string;
    remind: string;
    escalate: boolean;
    canReturn: boolean;
    canReject: boolean;
    mustComment: boolean;
    /**
     * Bước duyệt không bao giờ bị bỏ qua, luôn cần một người chưa tham gia đơn.
     * Ở bước xử lý: người gửi không tự làm, đơn chi tiền thì người đã duyệt cũng không.
     */
    always: boolean;
    /**
     * Bước xử lý chi tiền của công ty. Phải có kế toán kiểm tra trước,
     * và người làm không được là người gửi hay người đã duyệt.
     */
    pays: boolean;
    /** Tên bước có vẻ chi tiền nhưng người soạn xác nhận là không, kèm lý do. */
    notPays?: string;
    /** Người gửi xác nhận đã nhận đủ hàng, không phải chỉ xác nhận việc đã xong. */
    goods?: boolean;
    /** Bước xử lý: ai làm khi người chính không được làm. Trống là báo quản trị. */
    backup: string;
    /** Mã những ô người duyệt điền thêm. */
    fills: string[];
    missing: "admin" | "up";
    /** Khi nào cần bước này. Trống là mọi đơn. */
    when?: Rule;
    /** Người soạn đã tự sửa tên, nên đổi người thì tên giữ nguyên. */
    named?: boolean;
    branches: Branch[];
};
/** Một điều kiện, dùng cho cả bước và nhánh. */
export type Rule = {
    /** rest là nhánh Còn lại, luôn đứng cuối. */
    by: "money" | "option" | "dept" | "rest";
    from: string;
    to: string;
    field: string;
    options: string[];
    depts: string[];
    /** Đi cùng số tiền: đơn vượt ngân sách thì cũng cần, dù chưa tới mức tiền. */
    over?: boolean;
};
export type Branch = Rule & { id: string; name: string; steps: FlowNode[] };

const newId = () => newField().id;
export const newWho = (kind: WhoKind, change: Partial<Who> = {}): Who => ({
    kind,
    level: 1,
    dept: "",
    title: "",
    id: "",
    ids: [],
    ...change,
});
export const actNames: Record<NodeAct, string> = {
    approve: "Duyệt",
    work: "Xử lý",
    tell: "Báo tin",
    fork: "Rẽ nhánh",
};
export const newRule = (change: Partial<Rule> = {}): Rule => ({
    by: "money",
    from: "",
    to: "",
    field: "",
    options: [],
    depts: [],
    ...change,
});
export const newBranch = (change: Partial<Branch> = {}): Branch => ({
    ...newRule(),
    id: newId(),
    name: "",
    steps: [],
    ...change,
});
export const newNode = (
    act: NodeAct,
    change: Partial<FlowNode> = {},
): FlowNode => ({
    id: newId(),
    act,
    name: "",
    check: "",
    // Để trống cho tới khi chọn, không tự điền ai.
    who: newWho("person"),
    others: [],
    mode: "all",
    days: act === "tell" ? "" : "2",
    remind: "",
    escalate: false,
    canReturn: true,
    canReject: true,
    mustComment: false,
    always: false,
    pays: false,
    backup: "",
    fills: [],
    missing: "admin",
    branches:
        act === "fork"
            ? [
                  newBranch({ name: "Nhánh 1" }),
                  newBranch({ name: "Còn lại", by: "rest" }),
              ]
            : [],
    ...change,
});

const fresh = (node: FlowNode): FlowNode => ({
    ...node,
    id: newId(),
    branches: node.branches.map((branch) => ({
        ...branch,
        id: newId(),
        steps: branch.steps.map(fresh),
    })),
});
export const copyFlow = (flow: FlowNode[]) => flow.map(fresh);
export const copyNode = (node: FlowNode) => ({
    ...fresh(node),
    name: node.name && `${node.name} (bản sao)`,
});

/* ---------- Sửa sơ đồ. Danh sách ngoài cùng có khóa trống, trong nhánh là mã nhánh. ---------- */

export const listOf = (flow: FlowNode[], key: string): FlowNode[] =>
    key
        ? (flow
              .flatMap(({ branches }) => branches)
              .find(({ id }) => id === key)?.steps ?? [])
        : flow;
const withList = (flow: FlowNode[], key: string, next: FlowNode[]) =>
    key
        ? flow.map((node) => ({
              ...node,
              branches: node.branches.map((branch) =>
                  branch.id === key ? { ...branch, steps: next } : branch,
              ),
          }))
        : next;

/** Xử lý chỉ đứng sau bước duyệt cuối, nên được dời xuống khi đặt sớm hơn. */
export function order(flow: FlowNode[]) {
    const end = approvalEnd(flow);
    const before = flow.slice(0, end);
    return [
        ...before.filter(({ act }) => act !== "work"),
        ...before.filter(({ act }) => act === "work"),
        ...flow.slice(end),
    ];
}
/** Vị trí ngay sau người duyệt cuối, hoặc sau chỗ rẽ cuối. */
export const approvalEnd = (flow: FlowNode[]) =>
    1 +
    Math.max(
        -1,
        ...flow.map(({ act }, at) =>
            act === "approve" || act === "fork" ? at : -1,
        ),
    );
export function locate(flow: FlowNode[], id: string) {
    const keys = [
        "",
        ...flow.flatMap(({ branches }) => branches.map((one) => one.id)),
    ];
    for (const key of keys) {
        const index = listOf(flow, key).findIndex((node) => node.id === id);
        if (index >= 0) return { key, index, node: listOf(flow, key)[index]! };
    }
}
export function branchOf(flow: FlowNode[], id: string) {
    for (const fork of flow) {
        const branch = fork.branches.find((one) => one.id === id);
        if (branch) return { fork, branch };
    }
}
/** Rẽ nhánh và Xử lý chỉ nằm ở đường chính. */
export const mainOnly = (act: NodeAct) => act === "fork" || act === "work";
export function insert(
    flow: FlowNode[],
    node: FlowNode,
    key: string,
    index: number,
) {
    const inside = key && !mainOnly(node.act);
    const list = listOf(flow, inside ? key : "");
    const at = key && !inside ? list.length : index;
    return order(
        withList(flow, inside ? key : "", [
            ...list.slice(0, at),
            node,
            ...list.slice(at),
        ]),
    );
}
export function remove(flow: FlowNode[], id: string) {
    const at = locate(flow, id);
    return at
        ? withList(
              flow,
              at.key,
              listOf(flow, at.key).filter((node) => node.id !== id),
          )
        : flow;
}
export function move(
    flow: FlowNode[],
    id: string,
    key: string,
    index: number,
) {
    const at = locate(flow, id);
    if (!at) return flow;
    const to = at.key === key && index > at.index ? index - 1 : index;
    return insert(remove(flow, id), at.node, key, to);
}
export const change = (
    flow: FlowNode[],
    id: string,
    next: Partial<FlowNode>,
): FlowNode[] =>
    flow.map((node) =>
        node.id === id
            ? { ...node, ...next }
            : {
                  ...node,
                  branches: node.branches.map((branch) => ({
                      ...branch,
                      steps: change(branch.steps, id, next),
                  })),
              },
    );
export const changeBranch = (
    flow: FlowNode[],
    id: string,
    next: Partial<Branch>,
) =>
    flow.map((node) => ({
        ...node,
        branches: node.branches.map((branch) =>
            branch.id === id ? { ...branch, ...next } : branch,
        ),
    }));

/** Mọi bước theo thứ tự đọc, kể cả trong nhánh. */
export const everyNode = (flow: FlowNode[]): FlowNode[] =>
    flow.flatMap((node) => [
        node,
        ...node.branches.flatMap(({ steps }) => everyNode(steps)),
    ]);

/* ---------- Bằng lời ---------- */

export function whoText({ kind, level, dept, title, id, ids }: Who) {
    switch (kind) {
        case "manager":
            return level > 1
                ? `Quản lý trực tiếp cấp ${level}`
                : "Quản lý trực tiếp";
        case "head":
            return "Trưởng phòng của người gửi";
        case "headOf":
            return dept && `Trưởng phòng ${dept}`;
        case "position":
            return title;
        case "person":
            return id && person(id).name;
        case "group":
            return dept && `Bất kỳ ai trong ${dept}`;
        case "sender":
            return "Người gửi đơn";
        case "pick":
            return ids.length > 0
                ? `Người gửi chọn trong ${ids.length} người`
                : "";
    }
}
export const nodeWho = ({ who, others, mode }: FlowNode) =>
    [who, ...others]
        .map((one) => whoText(one) || "Chưa chọn người")
        .join(mode === "any" ? " hoặc " : ", ");
/** Tên tự đặt theo người được chọn. */
export function autoName({ act, who, others, goods }: FlowNode) {
    const first =
        who.kind === "pick" && who.ids.length ? "Người được chọn" : whoText(who);
    if (act === "fork" || !first) return actNames[act];
    const text = others.length
        ? `${first} và ${others.length} người khác`
        : first;
    if (act === "tell") return `Báo cho ${text}`;
    if (who.kind === "sender")
        return `Người gửi xác nhận ${goods ? "đã nhận hàng" : "đã xong"}`;
    return `${text} ${act === "work" ? "xử lý" : "duyệt"}`;
}
export const nodeName = (node: FlowNode) => node.name.trim() || autoName(node);
export const priceOf = (text: string) =>
    Number(text.replace(/\D/g, "")) || undefined;
/** Số tiền tròn viết ngắn: 20 triệu, 1,5 tỷ. */
export function shortMoney(value: number) {
    const text = (part: number) => part.toLocaleString("vi-VN");
    if (value >= 1e9 && value % 1e7 === 0) return `${text(value / 1e9)} tỷ`;
    if (value >= 1e6 && value % 1e5 === 0) return `${text(value / 1e6)} triệu`;
    return `${text(value)} đồng`;
}

/** Điều kiện của một nhánh viết thành câu. Trống khi còn thiếu. */
export function branchText(branch: Rule, fields: SheetField[]) {
    const { by, from, to, field, options, depts } = branch;
    if (by === "rest") return "Còn lại: mọi đơn không vào các nhánh trên";
    if (by === "dept")
        return depts.length
            ? `Khi người gửi thuộc ${depts.join(" hoặc ")}`
            : "";
    if (by === "option") {
        const asked = fields.find(({ id }) => id === field);
        const labels = (asked?.options ?? [])
            .filter(({ id }) => options.includes(id))
            .map(({ label }) => label);
        return asked && labels.length
            ? `Khi ${asked.label} là ${labels.join(" hoặc ")}`
            : "";
    }
    const [low, high] = [priceOf(from), priceOf(to)].map((value) =>
        value?.toLocaleString("vi-VN"),
    );
    const parts = [
        (low || high) &&
            `tổng tiền ${[low && `từ ${low}`, high && `dưới ${high}`].filter(Boolean).join(" đến ")}\u00a0đồng`,
        asksOver(branch, fields) && "vượt ngân sách",
    ].filter(Boolean);
    return parts.length ? `Khi ${parts.join(" hoặc ")}` : "";
}
/** Điều kiện có xét vượt ngân sách. Đơn không còn khung ngân sách thì không xét được. */
const asksOver = ({ by, over }: Rule, fields: SheetField[]) =>
    by === "money" && Boolean(over) && hasBudget(fields);
const rangeText = (low?: number, high?: number) =>
    [low && `từ ${shortMoney(low)}`, high && `dưới ${shortMoney(high)}`]
        .filter(Boolean)
        .join(" đến ");
/** Khi nào cần bước này, viết ngắn để đặt trên dòng của bước. */
export function whenText(rule: Rule | undefined, fields: SheetField[]) {
    if (!rule) return "Mọi đơn";
    if (!branchText(rule, fields)) return "Chưa đặt điều kiện";
    if (rule.by !== "money") return branchText(rule, fields);
    const text = [
        rangeText(priceOf(rule.from), priceOf(rule.to)),
        asksOver(rule, fields) && "vượt ngân sách",
    ]
        .filter(Boolean)
        .join(" hoặc ");
    return `${text.startsWith("vượt") ? "Khi v" : text[0]!.toUpperCase()}${text.slice(1)}`;
}
/** Mọi điều kiện đang dùng, của bước và của nhánh. */
export const rulesOf = (flow: FlowNode[]): Rule[] =>
    everyNode(flow)
        .flatMap<Rule>(({ when, branches }) => [
            ...branches,
            ...(when ? [when] : []),
        ])
        .filter(({ by }) => by !== "rest");
/** Các mức tiền đang dùng trong điều kiện, từ nhỏ tới lớn. */
export const levelsOf = (flow: FlowNode[]) =>
    [
        ...new Set(
            rulesOf(flow)
                .filter(({ by }) => by === "money")
                .flatMap(({ from, to }) => [priceOf(from), priceOf(to)])
                .filter((one) => one !== undefined),
        ),
    ].sort((a, b) => a - b);

/* ---------- Chạy thử ---------- */

export type Case = {
    sender: string;
    amount: number;
    choices: Typed;
    /** Người nộp hộ, không được tự duyệt đơn này. */
    filedBy?: string;
    /** Đơn xin quá số còn lại của ngân sách. */
    over?: boolean;
    /** Ai đang nhờ ai duyệt thay. */
    stand?: Record<string, Stand>;
    /** Ai duyệt khi người gửi không có cấp trên. Trống là không cần duyệt bước đó. */
    top?: string;
};
/** Người duyệt thay, và số tiền tối đa của mỗi đơn được nhờ. */
export type Stand = { to: string; limit?: number };
export type Stop = {
    node: FlowNode;
    people: string[];
    /** Không tìm được người, hoặc còn thiếu thông tin. */
    problem?: string;
    skipped?: string;
    /** Đơn không đúng điều kiện của bước, nên không cần bước này. */
    off?: string;
    /** Vì sao bước này có mặt. */
    why: string;
    /** Theo mã người duyệt: duyệt thay ai, và vì sao đơn chuyển sang người này. */
    instead: Record<string, string>;
    moved: Record<string, string>;
};
export type Run = {
    stops: Stop[];
    /** Mã các nhánh mà đơn đi vào. */
    branches: string[];
    approvers: number;
    days: number;
    /** Số bước duyệt chưa đặt thời hạn. */
    open: number;
};


/** Một lựa chọn mà ra nhiều người, nên phải hỏi cần một hay tất cả. */
export const isMany = ({ kind, title }: Who) =>
    kind === "position" && holdersOf(title).length > 1;
function find(
    { kind, level, dept, title, id, ids }: Who,
    sender: string,
): string[] {
    let found: (string | null | undefined)[] = [];
    if (kind === "manager") {
        let at: string | null = sender;
        for (let step = 0; step < level && at; step++) at = person(at).manager;
        found = [at];
    } else if (kind === "sender") found = [sender];
    else if (kind === "head") found = [headOf(person(sender).dept)];
    else if (kind === "headOf") found = [headOf(dept || null)];
    else if (kind === "position")
        found = holdersOf(title).map((one) => one.id);
    else if (kind === "person") found = [id];
    else if (kind === "group") found = [headOf(dept || null)];
    else found = [ids[0]];
    // Người đã nghỉ việc thì coi như không còn ai.
    return found.filter(
        (one): one is string => Boolean(one) && !person(one!).off,
    );
}

/** Người đã biết trước, không tùy người gửi. */
export const fixedOf = (who: Who) =>
    ["headOf", "position", "person"].includes(who.kind)
        ? find(who, "")[0]
        : undefined;
const whosOf = (flow: FlowNode[], act: NodeAct) =>
    everyNode(flow)
        .filter((node) => node.act === act)
        .flatMap(({ who, others }) => [who, ...others]);
/** Ai là kế toán ở các bước duyệt, và ai trong số đó cũng là người chi tiền. */
export function accounting(flow: FlowNode[]) {
    const checks = whosOf(flow, "approve").filter(
        (who) =>
            checksMoney(who) ||
            (who.kind === "pick" && who.ids.some(isAccountant)),
    );
    const known = checks.map(fixedOf);
    return {
        checked: checks.length > 0,
        both: whosOf(paySteps(flow), "work")
            .map(fixedOf)
            .find((id) => id && known.includes(id)),
    };
}

const checksMoney = (who: Who) =>
    isAccountant(fixedOf(who)) ||
    // Chức vụ kế toán đang trống thì vẫn là bước kế toán, chỉ là chưa có ai giữ.
    (who.kind === "position" && Boolean(titleOf(who.title)?.accounting)) ||
    (who.kind === "group" && isAccountant(headOf(who.dept)));
/** Chỉ cần một người là đủ thì mọi người trong bước phải là kế toán. */
export const isCheck = ({ act, who, others, mode }: FlowNode) =>
    act === "approve" &&
    (mode === "any"
        ? [who, ...others].every(checksMoney)
        : [who, ...others].some(checksMoney));
/** Chọn người cho một bước: tên tự đổi theo, bước kế toán luôn cần một người khác kiểm tra. */
export function withWho(
    node: FlowNode,
    who: Who,
    mode?: FlowNode["mode"],
): Partial<FlowNode> {
    const approve = node.act === "approve";
    return {
        who,
        mode: mode ?? (node.act === "work" && isMany(who) ? "any" : node.mode),
        name: node.act === "work" || node.named ? node.name : "",
        always: approve
            ? checksMoney(who) || (node.always && !checksMoney(node.who))
            : node.always,
    };
}
/** Đơn nào cũng qua bước kế toán, dù đi vào nhánh nào. */
export const alwaysChecked = (flow: FlowNode[]): boolean =>
    flow.some(
        (node) =>
            (isCheck(node) && !node.when) ||
            (node.act === "fork" &&
                node.branches.length > 0 &&
                node.branches.every(({ steps }) => alwaysChecked(steps))),
    );
/** Các bước chi tiền, theo ô người soạn đã bật chứ không theo tên bước. */
export function paySteps(flow: FlowNode[]) {
    return everyNode(flow).filter(({ act, pays }) => act === "work" && pays);
}
/** Bước xử lý có tên giống chi tiền mà chưa bật ô đó. Phải bật, hoặc ghi lý do không chi tiền. */
export const maybePays = (flow: FlowNode[]) =>
    everyNode(flow).filter(
        ({ act, pays, name }) =>
            act === "work" &&
            !pays &&
            /tiền|thanh toán|chuyển khoản/i.test(name.normalize("NFC")),
    );

/** Đơn chi tiền: có bước chi tiền, hoặc có kế toán kiểm tra. */
export const spends = (flow: FlowNode[]) =>
    paySteps(flow).length > 0 || everyNode(flow).some(isCheck);

/** Người này giữ việc gì về tiền trong sơ đồ: kiểm tra, chuyển tiền, hoặc không. */
export const moneyRole = (flow: FlowNode[], id: string) =>
    isAccountant(id)
        ? everyNode(flow).find(
              ({ act, always, pays, who, others }) =>
                  (act === "approve" ? always : pays) &&
                  [who, ...others].some((one) => fixedOf(one) === id),
          )?.act
        : undefined;

/** Những gì của đơn được dùng để xét điều kiện. */
type Facts = {
    amount: number;
    choices: Typed;
    dept: string | null;
    over?: boolean;
};
function takes(rule: Rule, { amount, choices, dept, over }: Facts) {
    const { by, from, to, field, options, depts } = rule;
    if (by === "rest") return true;
    if (by === "dept") return depts.includes(dept ?? "");
    if (by === "option") return options.includes(choices[field] ?? "");
    const [low, high] = [priceOf(from), priceOf(to)];
    return (
        Boolean(rule.over && over) ||
        (Boolean(low || high) &&
            amount >= (low ?? 0) &&
            amount < (high ?? Infinity))
    );
}

/** Điều kiện còn thiếu thì coi như mọi đơn đều cần, để không ai bị sót. */
const needs = ({ when }: FlowNode, facts: Facts, fields: SheetField[]) =>
    !when || !branchText(when, fields) || takes(when, facts);
/** Vì sao đơn này không cần bước đó. */
function offText(rule: Rule, facts: Facts, fields: SheetField[]) {
    const { by, from, to, field } = rule;
    if (by === "dept")
        return facts.dept
            ? `người gửi thuộc ${facts.dept}`
            : "người gửi chưa có phòng ban";
    if (by === "option") {
        const asked = fields.find(({ id }) => id === field);
        const label = asked?.options?.find(
            ({ id }) => id === facts.choices[field],
        )?.label;
        return label
            ? `${asked!.label} là ${label}`
            : `chưa chọn ${asked?.label ?? ""}`;
    }
    const [low, high] = [priceOf(from), priceOf(to)];
    const within = asksOver(rule, fields) && "không vượt ngân sách";
    if (!low && !high) return `đơn ${within}`;
    return [
        low && facts.amount < low
            ? `đơn dưới ${shortMoney(low)}`
            : `đơn từ ${shortMoney(high ?? 0)}`,
        within,
    ]
        .filter(Boolean)
        .join(" và ");
}
/** Những bước mà một đơn đi qua, chưa xét tới từng người. */
const reached = (
    flow: FlowNode[],
    facts: Facts,
    fields: SheetField[],
): FlowNode[] =>
    flow.flatMap((node) =>
        node.act === "fork"
            ? reached(
                  node.branches.find((one) => takes(one, facts))?.steps ?? [],
                  facts,
                  fields,
              )
            : needs(node, facts, fields)
              ? [node]
              : [],
    );
/** Thử mọi trường hợp mà điều kiện chia ra, rồi kể những đơn nào bị sót. Trống là không sót. */
function missed(
    flow: FlowNode[],
    fields: SheetField[],
    wrong: (steps: FlowNode[]) => boolean,
) {
    const rules = rulesOf(flow).filter((rule) => branchText(rule, fields));
    const levels = levelsOf(flow);
    /** Mỗi chiều có vài giá trị, mỗi giá trị là một nhóm đơn đi giống nhau. */
    const sides: { values: string[]; text: (on: string[]) => string }[] = [];
    if (levels.length) {
        const starts = [0, ...levels];
        sides.push({
            values: starts.map(String),
            text: (on) => {
                const spans: [number, number | undefined][] = [];
                starts.forEach((start, at) => {
                    if (!on.includes(String(start))) return;
                    const end = levels[at];
                    const last = spans.at(-1);
                    if (last && last[1] === start) last[1] = end;
                    else spans.push([start, end]);
                });
                return spans.map((span) => rangeText(...span)).join(" hoặc ");
            },
        });
    }
    const asked = fields.filter(({ id }) =>
        rules.some(({ by, field }) => by === "option" && field === id),
    );
    for (const { label, options: all } of asked) {
        const options = all ?? [];
        sides.push({
            values: options.map(({ id }) => id),
            text: (on) =>
                `có ${label} là ${options
                    .filter(({ id }) => on.includes(id))
                    .map((one) => one.label)
                    .join(" hoặc ")}`,
        });
    }
    const overs = rules.some((rule) => asksOver(rule, fields));
    if (overs)
        sides.push({
            values: ["yes", ""],
            text: ([on]) => (on ? "vượt ngân sách" : "không vượt ngân sách"),
        });
    const depts = [
        ...new Set(
            rules.flatMap((rule) => (rule.by === "dept" ? rule.depts : [])),
        ),
    ];
    if (depts.length)
        sides.push({
            values: [...depts, ""],
            text: (on) =>
                `của người thuộc ${on.map((one) => one || "phòng ban khác").join(" hoặc ")}`,
        });
    let cases: string[][] = [[]];
    for (const { values } of sides)
        cases = cases
            .flatMap((one) => values.map((value) => [...one, value]))
            .slice(0, 5000);
    const first = levels.length ? 1 : 0;
    const bad = cases.filter((one) =>
        wrong(
            reached(
                flow,
                {
                    amount: levels.length ? Number(one[0]) : 0,
                    choices: Object.fromEntries(
                        asked.map(({ id }, at) => [id, one[first + at]!]),
                    ),
                    over: overs && one[first + asked.length] === "yes",
                    dept: (depts.length && one.at(-1)) || null,
                },
                fields,
            ),
        ),
    );
    if (!bad.length) return;
    if (bad.length === cases.length) return "mọi đơn";
    const tell = (list: string[][]) =>
        sides
            .flatMap(({ values, text }, at) => {
                const on = values.filter((value) =>
                    list.some((one) => one[at] === value),
                );
                return on.length < values.length ? [text(on)] : [];
            })
            .join(", ");
    return `đơn ${tell(bad) || tell(bad.slice(0, 1))}`;
}
/** Đơn nào chi tiền mà không qua kế toán kiểm tra. */
export const unchecked = (flow: FlowNode[], fields: SheetField[]) =>
    missed(
        flow,
        fields,
        (steps) =>
            steps.some(({ act, pays }) => act === "work" && pays) &&
            !steps.some(isCheck),
    );
/** Đơn nào không có ai duyệt. */
export const unapproved = (flow: FlowNode[], fields: SheetField[]) =>
    missed(
        flow,
        fields,
        (steps) => !steps.some(({ act }) => act === "approve"),
    );

type Block = (id: string) => string | undefined;
type Seat = {
    at?: string;
    instead?: string;
    moved?: string;
    /** Đúng người này đã duyệt rồi, nên không hỏi lại. */
    skip?: boolean;
};
const nameOf = (id: string) => person(id).name;
const asleep: Block = (id) =>
    person(id).locked ? `${nameOf(id)} đang tạm khóa tài khoản` : undefined;
/** Vì sao người được nhờ không nhận đơn này: quá mức được nhờ, hoặc đã giữ việc khác. */
const refused = (
    from: string,
    { to, limit = Infinity }: Stand,
    amount: number,
    block: Block,
    act: string,
) => {
    const asked = `${nameOf(from)} nhờ ${nameOf(to)} ${act} thay`;
    if (amount > limit)
        return `${asked} đơn tối đa ${shortMoney(limit)}, đơn này ${shortMoney(amount)}`;
    const why = block(to);
    return why && `${asked}, mà ${why}`;
};
/** Người duyệt bước này, sau khi xét ai đang nhờ ai. Ai không được duyệt thì đi dần lên cấp trên. */
function settle(
    id: string,
    stand: Record<string, Stand>,
    amount: number,
    block: Block,
): Seat {
    let why: string | undefined;
    for (let at: string | null = id; at; at = person(at).manager) {
        const one: Stand | undefined = stand[at];
        const to: string | undefined = one?.to;
        const not = one && refused(at, one, amount, block, "duyệt");
        const reason: string | undefined = block(at) ?? (not && `${not},`);
        if (!reason)
            return {
                at: to ?? at,
                instead: to && at,
                moved: why && `${why} nên chuyển lên ${nameOf(at)}`,
            };
        why ??= reason;
    }
    return { moved: why && `${why} mà không còn cấp trên phù hợp` };
}
/** Người làm bước xử lý. Không đi lên cấp trên: chỉ có người chính, rồi người dự phòng. */
function hand(
    id: string,
    backup: string,
    stand: Record<string, Stand>,
    amount: number,
    block: Block,
): Seat {
    const ask = (one: string) => {
        const next: Stand | undefined = stand[one];
        const why = next
            ? refused(one, next, amount, block, "làm")
            : block(one);
        return why ? { why } : { at: next?.to ?? one, instead: next && one };
    };
    const first = ask(id);
    if (first.at) return first;
    const next = backup && backup !== id ? ask(backup) : undefined;
    if (next?.at)
        return {
            ...next,
            moved: `${first.why} nên giao cho người dự phòng là ${nameOf(backup)}`,
        };
    return {
        moved: next
            ? `${first.why}, người dự phòng ${next.why}`
            : `${first.why} mà chưa có người dự phòng`,
    };
}

/** Đã lên tới người đứng đầu công ty nên không còn cấp trên. Người chưa được xếp quản lý thì không tính. */
const topless = ({ kind }: Who, sender: string) =>
    kind === "manager"
        ? sender === chief.id || under(sender, chief.id)
        : kind === "head" && sender === chief.id;

export function run(flow: FlowNode[], test: Case, fields: SheetField[]): Run {
    const { sender, amount, filedBy, stand = {}, top } = test;
    const facts: Facts = { ...test, dept: person(sender).dept };
    const branches: string[] = [];
    const stops: Stop[] = [];
    const done = new Set([sender]);
    /** Người đã tự mình duyệt, không tính lúc duyệt thay. */
    const self = new Set([sender]);
    /** Đơn chi tiền: không ai giữ hai việc, kể cả khi làm thay. */
    const strict = everyNode(flow).some(
        ({ act, always }) => act === "approve" && always,
    );
    const own: Block = (id) =>
        id === sender
            ? `${nameOf(id)} là người gửi`
            : id === filedBy
              ? `${nameOf(id)} nộp hộ đơn này`
              : asleep(id);
    const joined: Block = (id) =>
        own(id) ??
        (done.has(id) ? `${nameOf(id)} đã duyệt bước khác` : undefined);

    const seatOf = (
        { act, always, pays, backup, who }: FlowNode,
        id: string,
    ): Seat => {
        if (act === "tell" || who.kind === "sender") return { at: id };
        if (act === "work") {
            const block: Block = pays || strict ? joined : own;
            const kept = always || pays;
            return hand(id, backup, stand, amount, kept ? block : asleep);
        }
        if (id === sender && !always) return { at: id, skip: true };
        if (!strict) {
            const seat = settle(id, stand, amount, own);
            return { ...seat, skip: Boolean(seat.at && done.has(seat.at)) };
        }
        if (self.has(id) && !always) return { at: id, skip: true };
        const seat = settle(id, stand, amount, joined);
        if (seat.at) {
            done.add(seat.at);
            if (!seat.instead) self.add(seat.at);
        }
        return seat;
    };
    const walk = (list: FlowNode[], because = "") => {
        for (const node of list) {
            if (node.act === "fork") {
                const taken = node.branches.find((one) => takes(one, facts));
                if (!taken) continue;
                branches.push(taken.id);
                walk(
                    taken.steps,
                    taken.by === "rest"
                        ? ""
                        : branchText(taken, fields).replace(/^Khi /, "Vì "),
                );
                continue;
            }
            if (!needs(node, facts, fields)) {
                const off = offText(node.when!, facts, fields);
                stops.push({
                    node,
                    people: [],
                    off,
                    skipped: `Không cần: ${off}`,
                    why: "",
                    instead: {},
                    moved: {},
                });
                continue;
            }
            const asked = [node.who, ...node.others].flatMap((who) => {
                const found = find(who, sender);
                const free =
                    topless(who, sender) &&
                    (who.kind === "head" || !found.length);
                // Người chính đã nghỉ việc thì người dự phòng của bước làm luôn.
                const spare =
                    node.act === "work" &&
                    who.kind === "person" &&
                    who.id &&
                    node.backup &&
                    !person(node.backup).off;
                const ids = free
                    ? top
                        ? [top]
                        : []
                    : found.length || !spare
                      ? found
                      : [node.backup];
                return ids.length
                    ? ids.map((id) => ({ who, free: false, id }))
                    : [
                          {
                              who,
                              free,
                              id:
                                  node.missing === "admin"
                                      ? undefined
                                      : (person(sender).manager ?? undefined),
                          },
                      ];
            });
            const seats = asked.flatMap(({ id }) =>
                id ? [seatOf(node, id)] : [],
            );
            const settled = seats.flatMap((seat) =>
                seat.at ? [{ ...seat, at: seat.at }] : [],
            );
            const known = [...new Set(settled.map(({ at }) => at))];
            const pairs = (key: "instead" | "moved") =>
                Object.fromEntries(
                    settled.flatMap((seat) =>
                        seat[key] ? [[seat.at, seat[key]]] : [],
                    ),
                );
            const stop: Stop = {
                node,
                people: known,
                instead: pairs("instead"),
                moved: pairs("moved"),
                why:
                    node.act === "work"
                        ? node.who.kind === "sender"
                            ? "Sau khi làm xong"
                            : "Sau khi duyệt xong"
                        : node.act === "tell"
                          ? node.check || "Được báo tin"
                          : because ||
                            (node.when &&
                                (test.over &&
                                !takes(node.when, { ...facts, over: false })
                                    ? "Vì đơn vượt ngân sách"
                                    : branchText(
                                          { ...node.when, over: false },
                                          fields,
                                      ).replace(/^Khi /, "Vì "))) ||
                            (node.who.kind === "person"
                                ? "Người duyệt cố định"
                                : nodeWho(node)),
            };
            const lost = asked.find(({ id, free }) => !id && !free);
            const stuck = seats.find(({ at }) => !at);
            if (lost)
                stop.problem = whoText(lost.who)
                    ? "Không tìm được người, sẽ báo quản trị"
                    : "Chưa chọn người";
            else if (stuck)
                stop.problem = `${stuck.moved}. Quản trị sẽ chọn người`;
            // Người đã gửi hoặc đã duyệt đơn thì không cần báo nữa.
            if (
                node.act === "tell" &&
                known.length &&
                known.every((one) => done.has(one))
            )
                stop.skipped = "Bỏ qua: đã duyệt hoặc đã gửi đơn này";
            if (node.act === "approve") {
                if (asked.every(({ free }) => free))
                    stop.skipped =
                        "Không cần duyệt: người gửi không có cấp trên";
                else if (known.length) {
                    const left = known.filter((one) =>
                        settled.some(({ at, skip }) => at === one && !skip),
                    );
                    if (left.length) stop.people = left;
                    else
                        stop.skipped =
                            known[0] === sender
                                ? "Bỏ qua: là chính người gửi"
                                : "Bỏ qua: đã duyệt ở bước trước";
                }
                known.forEach((one) => done.add(one));
            }
            stops.push(stop);
        }
    };
    walk(flow);
    const active = stops.filter(
        ({ node, skipped }) => node.act === "approve" && !skipped,
    );
    return {
        stops,
        branches,
        approvers: active.reduce(
            (sum, { node, people: names }) =>
                sum + (node.mode === "any" ? 1 : Math.max(1, names.length)),
            0,
        ),
        days: active.reduce((sum, { node }) => sum + Number(node.days || 0), 0),
        open: active.filter(({ node }) => !Number(node.days)).length,
    };
}

export const noNeed = "Ghi nhận, không cần duyệt";
export function runText({ stops, approvers, days, open }: Run) {
    if (!approvers)
        return stops.some(({ node }) => node.act === "approve")
            ? noNeed
            : stops.some(({ node, off }) => node.act === "work" && !off)
              ? "Không cần duyệt, gửi xong là giao ngay cho người xử lý"
              : "Chưa có ai duyệt đơn này";
    return [
        `Đi qua ${approvers} người`,
        days ? `tối đa ${days} ngày làm việc` : "",
        open ? `${open} bước chưa đặt thời hạn` : "",
    ]
        .filter(Boolean)
        .join(", ");
}

/* ---------- Điền nhanh ---------- */

/** Ô chọn người khắc phục trên Báo cáo sự cố. */
export const incidentLabel = "Sự cố về";
export const incidentKinds = [
    "Nhà cửa, điện nước, xe",
    "Máy tính, mạng, phần mềm",
    "An toàn, tài sản",
] as const;
export type Way = "manager" | "head" | "money" | "person" | "like";
const manager = (change: Partial<FlowNode> = {}) =>
    newNode("approve", {
        name: "Quản lý đồng ý",
        who: newWho("manager"),
        ...change,
    });
const head = () =>
    newNode("approve", { name: "Trưởng phòng đồng ý", who: newWho("head") });
const holder = (title: string, name: string) =>
    newNode("approve", { name, who: newWho("position", { title }) });
const director = () => holder("Giám đốc", "Giám đốc phê duyệt");
/** Mọi đơn chi tiền đều qua kế toán, không phụ thuộc số tiền. */
const accountant = (name = "Kế toán trưởng kiểm tra") => ({
    ...holder("Kế toán trưởng", name),
    always: true,
    check: "Còn ngân sách không, hóa đơn hợp lệ không, số tài khoản đúng người nhận không.",
});
/** Chỉ cần bước này khi đơn từ một mức tiền trở lên. */
const from = (level: string, node: FlowNode): FlowNode => ({
    ...node,
    when: newRule({ from: level }),
});
/** Chỉ cần bước này khi một ô của đơn chọn đúng lựa chọn này. */
const onlyWhen = (
    fields: SheetField[],
    label: string,
    choice: string,
    node: FlowNode,
): FlowNode => {
    const asked = fields.find((field) => field.label === label);
    const option = asked?.options?.find((one) => one.label === choice);
    return asked && option
        ? {
              ...node,
              when: newRule({
                  by: "option",
                  field: asked.id,
                  options: [option.id],
              }),
          }
        : node;
};
/** Có người dự phòng thì người gửi không tự làm việc của mình. */
const work = (name: string, id: string, backup = "") =>
    newNode("work", {
        name,
        always: Boolean(backup),
        backup,
        days: "3",
        who: newWho("person", { id }),
    });

/** Báo cho trưởng phòng Hành chính, kèm lý do để người nhận hiểu ngay. */
const tell = (check: string) =>
    newNode("tell", {
        name: "Báo phòng Hành chính",
        check,
        who: newWho("headOf", { dept: "Hành chính" }),
    });
/** Báo sự cố: gửi xong là giao ngay cho người khắc phục, theo loại sự cố. */
const repair = (
    fields: SheetField[],
    kind: string,
    id: string,
    backup: string,
) =>
    onlyWhen(fields, incidentLabel, kind, {
        ...work("Khắc phục sự cố", id, backup),
        days: "1",
        check: "Xử lý xong thì ghi đã làm gì và cách tránh lặp lại.",
    });

export function quick(way: Exclude<Way, "like">): FlowNode[] {
    if (way === "manager") return [manager()];
    if (way === "head") return [manager(), head()];
    if (way === "person")
        return [newNode("approve", { who: newWho("person") })];
    return [
        manager(),
        from("5.000.000", head()),
        from("50.000.000", director()),
    ];
}

/** Cách duyệt của từng loại đơn trong dữ liệu giả. */
export function flowOf(type: string, fields: SheetField[] = []): FlowNode[] {
    const forCar = (node: FlowNode) => onlyWhen(fields, "Cần dùng", "Xe", node);
    switch (type) {
        case "purchase":
            return [
                manager({
                    name: "Xác nhận nhu cầu",
                    check: "Phòng có thật sự cần không, trong kho còn không.",
                }),
                from("5.000.000", head()),
                accountant("Kế toán trưởng kiểm tra ngân sách"),
                {
                    ...director(),
                    when: newRule({ from: "50.000.000", over: true }),
                },
                work("Đặt hàng", "mai", "an"),
                newNode("work", {
                    name: "Xác nhận đã nhận hàng",
                    who: newWho("sender"),
                    goods: true,
                    check: "Đếm đủ số lượng, đúng loại, không hỏng.",
                }),
            ];
        case "settle":
            return [
                manager({
                    check: "Các khoản đã chi có đúng việc đã xin tạm ứng không.",
                }),
                from("5.000.000", head()),
                {
                    ...accountant("Kế toán trưởng đối chiếu chứng từ"),
                    check: "Mỗi khoản có hóa đơn hoặc chứng từ không, tổng tiền khớp không.",
                },
                from("50.000.000", director()),
                {
                    ...work("Thu lại hoặc trả thêm tiền chênh lệch", "oanh", "linh"),
                    pays: true,
                    check: "Thừa thì thu lại, thiếu thì trả thêm, khớp thì chỉ ghi sổ.",
                },
            ];
        case "payment":
        case "advance":
            return [
                manager(),
                from("5.000.000", head()),
                accountant(),
                from("50.000.000", director()),
                { ...work("Chuyển tiền", "oanh", "linh"), pays: true },
            ];
        case "budget":
            return [manager(), head(), accountant(), director()];
        case "contract":
            return [
                { ...head(), check: "Điều khoản thuê có lợi cho công ty không." },
                {
                    ...holder("Chuyên viên pháp chế", "Pháp chế xem xét"),
                    check: "Điều khoản phạt, chấm dứt, gia hạn và người ký hai bên có đúng không.",
                },
                accountant("Kế toán trưởng duyệt"),
                holder("Giám đốc", "Ký hợp đồng"),
            ];
        case "trip":
            return [
                manager(),
                from("10.000.000", head()),
                from("50.000.000", director()),
                tell("Báo để phòng Hành chính đặt xe, vé và chỗ ở"),
                work("Ghi chi phí dự kiến", "oanh"),
            ];
        case "incident":
            // Không chờ duyệt: báo ngay cho trưởng phòng, giao người khắc phục, người báo xác nhận.
            return [
                newNode("tell", {
                    name: "Báo trưởng phòng",
                    check: "Báo để trưởng phòng biết sự cố trong phòng mình",
                    who: newWho("head"),
                }),
                repair(fields, incidentKinds[0], "phuc", "nhan"),
                repair(fields, incidentKinds[1], "duy", "tuan"),
                repair(fields, incidentKinds[2], "nhan", "phuc"),
                newNode("work", {
                    name: "Xác nhận đã khắc phục",
                    who: newWho("sender"),
                }),
            ];
        case "leave":
        case "overtime":
            return [manager(), work("Ghi vào bảng công", "ha")];
        case "supplies":
            return [manager(), work("Phát đồ", "an")];
        case "vehicle":
            // Phòng họp và thiết bị chung không cần duyệt, gửi xong là giữ chỗ.
            return [forCar(manager()), forCar(work("Sắp xếp xe", "phuc"))];
        case "hiring":
            return [
                manager(),
                head(),
                tell("Báo để phòng Hành chính chuẩn bị chỗ ngồi"),
                work("Đăng tuyển", "ha"),
            ];
        case "access":
            return [
                manager(),
                head(),
                work("Cấp thiết bị hoặc quyền", "tuan", "duy"),
            ];
        case "change":
            return [manager(), head(), work("Thực hiện thay đổi", "tuan")];
        case "stamp":
            return [
                manager(),
                head(),
                work("Đóng dấu, trả bản gốc", "nhan", "an"),
            ];
        default:
            return [manager(), head()];
    }
}
export const byAmount = (flow: FlowNode[]) =>
    rulesOf(flow).some(({ by }) => by === "money");
/** Bước này chuyển lên, xuống được không. Xử lý không lên trên bước duyệt cuối được. */
export function canMove(list: FlowNode[], index: number) {
    const { act } = list[index]!;
    const above = list[index - 1]?.act;
    return {
        up:
            index > 0 &&
            !(act === "work" && (above === "approve" || above === "fork")),
        down:
            index < list.length - 1 &&
            !(
                act === "approve" &&
                list.slice(index + 1).every((one) => one.act === "work")
            ),
    };
}
