import { insertAt, moveTo } from "@/lib/list";
import { typeCopy as copy } from "./formCopy";
import {
    decides,
    formatNumber,
    parseNumber,
    type Approver,
    type Check,
    type Deadline,
    type FormBranch,
    type FormField,
    type FormStep,
    type Match,
    type Operator,
    type StepMode,
    type TimeUnit,
} from "./forms";

export type PersonDraft = { key: string; approver: string };
/** Số đang gõ, chưa chắc hợp lệ. */
export type DeadlineDraft = {
    amount: string;
    unit: TimeUnit;
    remind: string;
    escalate: boolean;
};
/** Một bước đang được soạn. Mức là chữ đang gõ, người duyệt là một giá trị của danh sách chọn. */
export type StepDraft = {
    key: string;
    name: string;
    approver: string;
    /** Những người duyệt cùng lúc với người đầu tiên. */
    others: PersonDraft[];
    mode: StepMode;
    fieldId: string;
    atLeast: string;
    optionIds: string[];
    deadline: DeadlineDraft | null;
};
/** Những người được báo khi đơn tới chỗ này. Đơn đi tiếp ngay. */
export type InformDraft = { key: string; informs: PersonDraft[] };
export type CheckDraft = {
    key: string;
    /** Mã ô, DEPARTMENT, POSITION, hoặc trống khi chưa chọn. */
    subject: string;
    operator: Operator;
    from: string;
    to: string;
    values: string[];
};
/** Nhánh cuối không có điều kiện và nhận mọi đơn còn lại. */
export type BranchDraft = {
    key: string;
    name: string;
    match: Match;
    checks: CheckDraft[] | null;
    steps: NodeDraft[];
};
export type ForkDraft = { key: string; branches: BranchDraft[] };
export type NodeDraft = StepDraft | ForkDraft | InformDraft;

/** Khớp giới hạn ở máy chủ. */
export const limits = {
    list: 10,
    path: 10,
    nodes: 60,
    depth: 2,
    branches: 6,
    checks: 5,
    others: 4,
    informs: 5,
    hours: 200,
    days: 60,
};

const id = () => crypto.randomUUID();
export const isFork = (node: NodeDraft): node is ForkDraft =>
    "branches" in node;
export const isInform = (node: NodeDraft): node is InformDraft =>
    "informs" in node;
export const isGroup = (approver: string) => approver.startsWith("GROUP");

export function newStep(change: Partial<StepDraft> = {}): StepDraft {
    return {
        key: id(),
        name: "",
        approver: "MANAGER:1",
        others: [],
        mode: "ALL",
        fieldId: "",
        atLeast: "",
        optionIds: [],
        deadline: null,
        ...change,
    };
}

export function newOther(): PersonDraft {
    return { key: id(), approver: "DEPARTMENT_HEAD" };
}

export function newInform(): InformDraft {
    return { key: id(), informs: [newOther()] };
}

export function newDeadline(): DeadlineDraft {
    return { amount: "2", unit: "DAYS", remind: "1", escalate: false };
}

export function newCheck(change: Partial<CheckDraft> = {}): CheckDraft {
    return {
        key: id(),
        subject: "",
        operator: "AT_LEAST",
        from: "",
        to: "",
        values: [],
        ...change,
    };
}

export function newBranch(change: Partial<BranchDraft> = {}): BranchDraft {
    return {
        key: id(),
        name: "",
        match: "ALL",
        checks: [newCheck()],
        steps: [newStep()],
        ...change,
    };
}

export function newFork(...branches: BranchDraft[]): ForkDraft {
    return {
        key: id(),
        branches: branches.length
            ? branches
            : [
                  newBranch({ name: copy.branchName(1) }),
                  newBranch({ name: copy.otherwise, checks: null }),
              ],
    };
}

/** Sửa mọi danh sách bước trong cây, từ ngoài vào trong. */
function mapLists(
    nodes: NodeDraft[],
    owner: string | null,
    edit: (list: NodeDraft[], owner: string | null) => NodeDraft[],
): NodeDraft[] {
    return edit(nodes, owner).map((node) =>
        isFork(node)
            ? {
                  ...node,
                  branches: node.branches.map((branch) => ({
                      ...branch,
                      steps: mapLists(branch.steps, branch.key, edit),
                  })),
              }
            : node,
    );
}

/** owner là mã nhánh chứa danh sách, hoặc null cho tuyến chính. */
export function insertNode(
    nodes: NodeDraft[],
    owner: string | null,
    index: number,
    node: NodeDraft,
) {
    return mapLists(nodes, null, (list, at) =>
        at === owner ? insertAt(list, index, node) : list,
    );
}

/** Thay hoặc xóa một bước hay một rẽ nhánh. */
export function replaceNode(
    nodes: NodeDraft[],
    key: string,
    next?: NodeDraft,
): NodeDraft[] {
    return mapLists(nodes, null, (list) =>
        list.flatMap((node) =>
            node.key !== key ? [node] : next ? [next] : [],
        ),
    );
}

export function moveNode(nodes: NodeDraft[], key: string, by: number) {
    return mapLists(nodes, null, (list) => {
        const from = list.findIndex((node) => node.key === key);
        return from < 0 ? list : moveTo(list, from, from + by);
    });
}

export type Found =
    | { kind: "step"; step: StepDraft; index: number; count: number }
    | { kind: "inform"; inform: InformDraft; index: number; count: number }
    | { kind: "fork"; fork: ForkDraft; index: number; count: number }
    | { kind: "branch"; branch: BranchDraft; fork: ForkDraft; index: number };

export function findNode(nodes: NodeDraft[], key: string): Found | undefined {
    for (const [index, node] of nodes.entries()) {
        if (node.key === key) {
            const place = { index, count: nodes.length };
            return isFork(node)
                ? { kind: "fork", fork: node, ...place }
                : isInform(node)
                  ? { kind: "inform", inform: node, ...place }
                  : { kind: "step", step: node, ...place };
        }
        if (!isFork(node)) continue;
        for (const [at, branch] of node.branches.entries()) {
            if (branch.key === key)
                return { kind: "branch", branch, fork: node, index: at };
            const inside = findNode(branch.steps, key);
            if (inside) return inside;
        }
    }
}

/** Số thứ tự của bước, của rẽ nhánh và của chỗ báo tin, theo thứ tự đọc. */
export function numberNodes(nodes: NodeDraft[]) {
    const numbers = new Map<string, number>();
    let steps = 0;
    let forks = 0;
    let informs = 0;
    const visit = (list: NodeDraft[]) => {
        for (const node of list) {
            numbers.set(
                node.key,
                isFork(node) ? ++forks : isInform(node) ? ++informs : ++steps,
            );
            if (isFork(node))
                node.branches.forEach((branch) => visit(branch.steps));
        }
    };
    visit(nodes);
    return numbers;
}

export function countNodes(nodes: NodeDraft[]): number {
    return nodes.reduce(
        (sum, node) =>
            sum +
            1 +
            (isFork(node)
                ? node.branches.reduce(
                      (inner, { steps }) => inner + 1 + countNodes(steps),
                      0,
                  )
                : 0),
        0,
    );
}

function longest(nodes: NodeDraft[]): number {
    return nodes.reduce(
        (sum, node) =>
            sum +
            (isFork(node)
                ? Math.max(...node.branches.map(({ steps }) => longest(steps)))
                : isInform(node)
                  ? 0
                  : 1),
        0,
    );
}

/** Câu trả lời nào cũng có ít nhất một người duyệt. */
function approved(nodes: NodeDraft[]): boolean {
    return nodes.some((node) =>
        isFork(node)
            ? node.branches.every(({ steps }) => approved(steps))
            : !isInform(node) && !node.fieldId,
    );
}

/** Người duyệt dưới dạng một giá trị của danh sách chọn, và ngược lại. */
export function toValue({
    kind,
    level,
    positionId,
    departmentId,
    memberId,
}: Approver) {
    switch (kind) {
        case "MANAGER":
            return `MANAGER:${level ?? 1}`;
        case "POSITION":
            return `POSITION:${positionId ?? ""}`;
        case "PERSON":
            return `PERSON:${memberId ?? ""}`;
        case "HEAD_OF":
            return `HEAD_OF:${departmentId ?? ""}`;
        case "GROUP":
            return `GROUP:${departmentId ?? ""}:${positionId ?? ""}`;
        default:
            return kind;
    }
}

export function fromValue(approver: string): Approver {
    const [name, first, second] = approver.split(":");
    const kind = name as Approver["kind"];
    const base = { kind, level: null, positionId: null };
    switch (kind) {
        case "MANAGER":
            return { ...base, level: Number(first) };
        case "POSITION":
            return { ...base, positionId: first || null };
        case "PERSON":
            return { ...base, memberId: first || null };
        case "HEAD_OF":
            return { ...base, departmentId: first || null };
        case "GROUP":
            return {
                ...base,
                departmentId: first || null,
                positionId: second || null,
            };
        default:
            return base;
    }
}

/** Ô số không có dấu ngăn nghìn, vì "1.000" bị từ chối khi đọc lại. */
function text(fields: FormField[], id?: string | null, value?: number | null) {
    if (value == null) return "";
    return fields.find((field) => field.id === id)?.kind === "NUMBER"
        ? String(value).replace(".", ",")
        : formatNumber(value);
}

const fromPeople = (people?: Approver[] | null): PersonDraft[] =>
    (people ?? []).map((person) => ({ key: id(), approver: toValue(person) }));

export function fromSteps(steps: FormStep[], fields: FormField[]): NodeDraft[] {
    return steps.map((step): NodeDraft => {
        if (step.branches)
            return {
                key: id(),
                branches: step.branches.map((branch) =>
                    fromBranch(branch, fields),
                ),
            };
        if (step.informs)
            return { key: id(), informs: fromPeople(step.informs) };
        const { condition, deadline } = step;
        return {
            key: id(),
            name: step.name ?? "",
            approver: toValue(step as Approver),
            others: fromPeople(step.others),
            mode: step.mode ?? "ALL",
            fieldId: condition?.fieldId ?? "",
            atLeast: text(fields, condition?.fieldId, condition?.atLeast),
            optionIds: condition?.optionIds ?? [],
            deadline: deadline
                ? {
                      amount: String(deadline.amount ?? ""),
                      unit: deadline.unit,
                      remind: String(deadline.remindBefore ?? ""),
                      escalate: deadline.escalate,
                  }
                : null,
        };
    });
}

function fromBranch(
    { name, when, steps }: FormBranch,
    fields: FormField[],
): BranchDraft {
    return {
        key: id(),
        name,
        match: when?.match ?? "ALL",
        checks:
            when?.checks.map((check) => ({
                key: id(),
                subject:
                    check.subject === "FIELD"
                        ? (check.fieldId ?? "")
                        : check.subject,
                operator: check.operator,
                from: text(fields, check.fieldId, check.from),
                to: text(fields, check.fieldId, check.to),
                values: check.values ?? [],
            })) ?? null,
        steps: fromSteps(steps, fields),
    };
}

/** Bỏ những phần không còn thuộc về kiểu ô hoặc điều kiện đang chọn. */
export function toSteps(nodes: NodeDraft[], fields: FormField[]): FormStep[] {
    return nodes.map((node): FormStep => {
        if (isFork(node))
            return {
                branches: node.branches.map((branch) => ({
                    name: branch.name.trim(),
                    when: branch.checks && {
                        match: branch.match,
                        checks: branch.checks.map((check) =>
                            toCheck(check, fields),
                        ),
                    },
                    steps: toSteps(branch.steps, fields),
                })),
            };
        if (isInform(node))
            return {
                informs: node.informs.map(({ approver }) =>
                    fromValue(approver),
                ),
            };
        const field = fields.find(({ id }) => id === node.fieldId);
        const choice = field?.kind === "CHOICE";
        return {
            ...fromValue(node.approver),
            mode: node.others.length ? node.mode : null,
            others: node.others.length
                ? node.others.map(({ approver }) => fromValue(approver))
                : null,
            condition: node.fieldId
                ? {
                      fieldId: node.fieldId,
                      atLeast:
                          field && !choice
                              ? (parseLeast(field, node.atLeast) ?? null)
                              : null,
                      optionIds: choice
                          ? existing(field, node.optionIds)
                          : null,
                  }
                : null,
            ...(node.deadline && { deadline: toDeadline(node) }),
            ...(node.name.trim() && { name: node.name.trim() }),
        };
    });
}

function toDeadline({ deadline, approver }: StepDraft): Deadline | undefined {
    return deadline
        ? {
              amount: whole(deadline.amount) ?? null,
              unit: deadline.unit,
              remindBefore: whole(deadline.remind) ?? null,
              // Cả nhóm thì không có một quản lý chung để chuyển tới.
              escalate: deadline.escalate && !isGroup(approver),
          }
        : undefined;
}

/** Số giờ hoặc số ngày, từ 1 tới mức máy chủ nhận. */
function whole(value: string) {
    const number = /^\d{1,3}$/.test(value.trim()) ? Number(value) : 0;
    return number > 0 && number <= limits.hours ? number : undefined;
}

/** Thời hạn đã đủ và hợp lệ. */
export function validDeadline({ amount, unit, remind }: DeadlineDraft) {
    const time = whole(amount);
    const before = whole(remind);
    return (
        !!time &&
        time <= (unit === "DAYS" ? limits.days : limits.hours) &&
        (!remind.trim() || (!!before && before < time))
    );
}

function toCheck(check: CheckDraft, fields: FormField[]): Check {
    if (check.subject === "DEPARTMENT" || check.subject === "POSITION")
        return {
            subject: check.subject,
            operator: check.operator,
            values: check.values,
        };
    const field = fields.find(({ id }) => id === check.subject);
    const { from, to } = bounds(check.operator);
    const least = (used: boolean, value: string) =>
        field && used ? (parseLeast(field, value) ?? null) : null;
    return {
        subject: "FIELD",
        fieldId: check.subject || null,
        operator: check.operator,
        from: least(from, check.from),
        to: least(to, check.to),
        values: field?.kind === "CHOICE" ? existing(field, check.values) : null,
    };
}

const existing = (field: FormField, optionIds: string[]) =>
    optionIds.filter((option) =>
        field.options?.some(({ id }) => id === option),
    );

/** Phép so sánh cần nhập mức nào. */
export const bounds = (operator: Operator) => ({
    from: operator === "AT_LEAST" || operator === "BETWEEN",
    to: operator === "BELOW" || operator === "BETWEEN",
});

/** Các phép so sánh hợp với thứ đang được xét. */
export function operatorsFor(subject: string, fields: FormField[]): Operator[] {
    const field = fields.find(({ id }) => id === subject);
    return field && field.kind !== "CHOICE"
        ? ["AT_LEAST", "BELOW", "BETWEEN"]
        : ["IN", "NOT_IN"];
}

/** Kỳ được so theo số ngày nguyên, giống cách nhập số tiền. */
function parseLeast(field: FormField, value: string) {
    return parseNumber(field.kind === "NUMBER" ? "NUMBER" : "MONEY", value);
}

export type Known = { positions: string[]; departments: string[] };
export type Problem = { key: string; text: string };

/** Những gì phải sửa trong tuyến duyệt, gắn với thẻ có lỗi. Máy chủ kiểm tra lại các quy tắc này. */
export function flowProblems(
    nodes: NodeDraft[],
    fields: FormField[],
    known: Known,
): Problem[] {
    const { problems: texts } = copy;
    const found: Problem[] = [];
    const numbers = numberNodes(nodes);
    if (!approved(nodes)) found.push({ key: "", text: texts.noSteps });
    if (longest(nodes) > limits.path || countNodes(nodes) > limits.nodes)
        found.push({ key: "", text: texts.tooLong(limits.path) });
    const usable = (id: string) => {
        const field = fields.find((item) => item.id === id);
        return field && decides(field) ? field : undefined;
    };

    const unnamed = ({ kind, positionId, departmentId, memberId }: Approver) =>
        (kind === "PERSON" && !memberId) ||
        (kind === "HEAD_OF" && !departmentId) ||
        (kind === "GROUP" && !departmentId && !positionId);
    const goneIn = {
        position: ({ kind, positionId }: Approver) =>
            (kind === "POSITION" || !!positionId) &&
            !known.positions.includes(positionId ?? ""),
        department: ({ departmentId }: Approver) =>
            !!departmentId && !known.departments.includes(departmentId),
    };

    const visitInform = ({ key, informs }: InformDraft) => {
        const index = numbers.get(key) ?? 0;
        const values = informs.map(({ approver }) => approver);
        const people = values.map(fromValue);
        if (people.some(unnamed) || new Set(values).size < values.length)
            found.push({ key, text: texts.informPeople(index) });
        if (people.some(goneIn.position) || people.some(goneIn.department))
            found.push({ key, text: texts.informGone(index) });
    };

    const visitStep = (step: StepDraft) => {
        const report = (say: (index: number) => string) =>
            found.push({
                key: step.key,
                text: say(numbers.get(step.key) ?? 0),
            });
        const values = [
            step.approver,
            ...step.others.map(({ approver }) => approver),
        ];
        const approvers = values.map(fromValue);
        if (approvers.some(unnamed)) report(texts.approver);
        if (approvers.some(goneIn.position)) report(texts.position);
        if (approvers.some(goneIn.department)) report(texts.department);
        if (new Set(values).size < values.length) report(texts.duplicate);
        if (step.deadline && !validDeadline(step.deadline))
            report(texts.deadline);
        if (!step.fieldId) return;
        const field = usable(step.fieldId);
        if (!field) report(texts.conditionField);
        else if (
            field.kind === "CHOICE"
                ? !existing(field, step.optionIds).length
                : !parseLeast(field, step.atLeast)
        )
            report(texts.conditionValue);
    };

    const visitBranch = (branch: BranchDraft, names: string[], at: number) => {
        const name = branch.name.trim() || copy.branchName(at + 1);
        const report = (say: (name: string) => string) =>
            found.push({ key: branch.key, text: say(name) });
        if (!branch.name.trim()) report(texts.branchName);
        else if (names.indexOf(branch.name.trim().toLowerCase()) < at)
            report(texts.branchDuplicate);
        for (const check of branch.checks ?? []) {
            const list =
                check.subject === "DEPARTMENT"
                    ? known.departments
                    : check.subject === "POSITION"
                      ? known.positions
                      : undefined;
            if (list) {
                if (!check.values.length) report(texts.checkValue);
                else if (check.values.some((value) => !list.includes(value)))
                    report(texts.checkGone);
                continue;
            }
            const field = usable(check.subject);
            if (!field) report(texts.checkField);
            else if (field.kind === "CHOICE") {
                if (!existing(field, check.values).length)
                    report(texts.checkValue);
            } else {
                const from = parseLeast(field, check.from);
                const to = parseLeast(field, check.to);
                const needs = bounds(check.operator);
                const valid = needs.from
                    ? needs.to
                        ? from !== undefined && !!to && from <= to
                        : !!from
                    : !!to;
                if (!valid) report(texts.checkValue);
            }
        }
    };

    const visit = (list: NodeDraft[]) => {
        for (const node of list) {
            if (isInform(node)) {
                visitInform(node);
                continue;
            }
            if (!isFork(node)) {
                visitStep(node);
                continue;
            }
            const names = node.branches.map(({ name }) =>
                name.trim().toLowerCase(),
            );
            node.branches.forEach((branch, at) => {
                visitBranch(branch, names, at);
                visit(branch.steps);
            });
        }
    };
    visit(nodes);
    return found;
}
