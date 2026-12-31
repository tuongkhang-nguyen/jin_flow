import { formatDate, parseDate } from "@/lib/date";
import { formCopy as copy } from "./formCopy";

export type FieldKind =
    | "TEXT"
    | "LONG_TEXT"
    | "DATE"
    | "PERIOD"
    | "NUMBER"
    | "MONEY"
    | "CHOICE"
    | "TABLE";
export type FormField = {
    id: string;
    label: string;
    kind: FieldKind;
    required: boolean;
    hint?: string | null;
    unit?: string | null;
    options?: { id: string; label: string }[] | null;
    /** Các cột của một bảng. */
    columns?: FormField[] | null;
    /** Mã cột được cộng tổng. */
    totalOf?: string | null;
    /** Cột tự tính: tích của một cột số và một cột số tiền trên cùng dòng. */
    factors?: string[] | null;
    /** Chỉ hỏi ô này khi một ô danh sách đang chọn một trong các giá trị. */
    showWhen?: { fieldId: string; optionIds: string[] } | null;
};
export type Condition = {
    fieldId: string;
    atLeast?: number | null;
    optionIds?: string[] | null;
};
/** HEAD_OF là trưởng của một phòng ban cụ thể. GROUP là mọi người trong phòng ban, chức vụ, hoặc cả hai. */
export type ApproverKind =
    "MANAGER" | "DEPARTMENT_HEAD" | "POSITION" | "PERSON" | "HEAD_OF" | "GROUP";
export type StepMode = "ALL" | "ANY";
export type Approver = {
    kind: ApproverKind;
    level?: number | null;
    positionId?: string | null;
    departmentId?: string | null;
    memberId?: string | null;
};
export type Operator = "AT_LEAST" | "BELOW" | "BETWEEN" | "IN" | "NOT_IN";
export type Match = "ALL" | "ANY";
export type Check = {
    /** Một ô của form, hoặc nơi người gửi đang làm việc. */
    subject: "FIELD" | "DEPARTMENT" | "POSITION";
    fieldId?: string | null;
    operator: Operator;
    from?: number | null;
    to?: number | null;
    values?: string[] | null;
};
/** Đơn đi vào nhánh đầu tiên đúng điều kiện. Nhánh cuối không có điều kiện. */
export type FormBranch = {
    name: string;
    when?: { match: Match; checks: Check[] } | null;
    steps: FormStep[];
};
/** Tính theo giờ làm việc của Workspace. Trống amount khi còn đang soạn. */
export type Deadline = {
    amount: number | null;
    unit: TimeUnit;
    remindBefore: number | null;
    /** Quá hạn thì quản lý của người duyệt nhận thay. */
    escalate: boolean;
};
export type TimeUnit = "HOURS" | "DAYS";
/** Một bước duyệt, một chỗ rẽ nhánh khi có branches, hoặc một chỗ báo tin khi có informs. */
export type FormStep = Omit<Approver, "kind"> & {
    kind?: ApproverKind | null;
    /** Tên bước theo cách gọi của Workspace. */
    name?: string | null;
    deadline?: Deadline | null;
    /** Những người được báo để biết, không duyệt. */
    informs?: Approver[] | null;
    mode?: StepMode | null;
    others?: Approver[] | null;
    condition?: Condition | null;
    branches?: FormBranch[] | null;
};
export type FormDefinition = {
    fields: FormField[];
    steps: FormStep[];
    /** Nhóm nghiệp vụ và câu mô tả, để người gửi tìm đúng loại đơn. */
    category?: string | null;
    description?: string | null;
};

export function describeDeadline(deadline: Deadline) {
    return deadline.amount
        ? copy.deadline(
              `${deadline.amount} ${copy.units[deadline.unit]}`,
              deadline,
          )
        : undefined;
}

/** Kiểu ô dùng được làm điều kiện. */
const checkKinds: FieldKind[] = ["NUMBER", "MONEY", "PERIOD", "CHOICE"];

/** Đơn nào cũng có câu trả lời cho ô này, nên tuyến duyệt được phép dựa vào nó. */
export function decides({ required, showWhen, kind }: FormField) {
    return required && !showWhen && checkKinds.includes(kind);
}

/** Những ô đang được hỏi, theo các lựa chọn hiện tại. */
export function asked(fields: FormField[], answers: Typed | Answers) {
    return fields.filter(
        ({ showWhen }) =>
            !showWhen ||
            showWhen.optionIds.includes(answers[showWhen.fieldId] ?? ""),
    );
}

const isAmount = ({ kind }: FormField) => kind === "NUMBER" || kind === "MONEY";

function totalColumn(table: FormField) {
    return table.columns?.find(
        (column) => column.id === table.totalOf && isAmount(column),
    );
}

/** Các ô như điều kiện nhìn thấy: một bảng có cộng tổng được xét như một con số. */
export function measured(fields: FormField[]): FormField[] {
    return fields.map((field) => {
        const total = field.kind === "TABLE" ? totalColumn(field) : undefined;
        return total
            ? {
                  ...field,
                  kind: total.kind,
                  unit: total.unit,
                  label:
                      field.label.trim() &&
                      copy.totalOf(total.label, field.label),
              }
            : field;
    });
}

/** Mọi bước duyệt và chỗ báo tin theo thứ tự đọc, giống thứ tự máy chủ trả về, kèm tên các nhánh chứa nó. */
export function stops(
    steps: FormStep[],
    branches: string[] = [],
): { step: FormStep; branches: string[] }[] {
    return steps.flatMap((step) =>
        step.branches
            ? step.branches.flatMap((branch) =>
                  stops(branch.steps, [...branches, branch.name]),
              )
            : [{ step, branches }],
    );
}

/** Mã những ô quyết định tuyến duyệt. */
export function decidingFields(steps: FormStep[]): string[] {
    return steps.flatMap((step) => [
        ...(step.condition ? [step.condition.fieldId] : []),
        ...(step.branches ?? []).flatMap((branch) => [
            ...(branch.when?.checks ?? []).flatMap(({ fieldId }) =>
                fieldId ? [fieldId] : [],
            ),
            ...decidingFields(branch.steps),
        ]),
    ]);
}

/** Câu trả lời theo mã ô, đúng dạng máy chủ lưu: ngày ISO, kỳ "từ/đến", số có dấu chấm thập phân, bảng là JSON các dòng. */
export type Answers = Record<string, string>;
/** Nội dung đang gõ. Ngày kết thúc của một kỳ nằm ở khóa riêng. Bảng là JSON các dòng đang gõ. */
export type Typed = Record<string, string>;
export const endKey = (id: string) => `${id}:to`;
/** Tên của một ô trong bảng, để đưa focus tới. */
export const cellName = (table: string, row: number, column: string) =>
    `${table}:${row}:${column}`;

/** Khớp giới hạn ở máy chủ. */
export const tableLimits = { tables: 3, columns: 8, rows: 50 };
const maxMoney = 1_000_000_000_000;
const maxDays = 366;
const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });

export function dayCount(from: string, to: string) {
    return (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
}

/** Số dương kiểu Việt Nam: "4,5" cho số thường, "10.000.000" cho số tiền. */
export function parseNumber(kind: FieldKind, text: string) {
    const value = text.trim();
    if (kind === "NUMBER") {
        if (!/^\d{1,7}([.,]\d{1,2})?$/.test(value)) return;
        const parsed = Number(value.replace(",", "."));
        return parsed <= 1_000_000 ? parsed : undefined;
    }
    if (!/^\d{1,3}([.,\s]\d{3})*$|^\d{1,13}$/.test(value)) return;
    const parsed = Number(value.replace(/[.,\s]/g, ""));
    return parsed <= maxMoney ? parsed : undefined;
}

/** Các dòng của một bảng, theo mã cột. Bản nháp cũ có thể chứa bất cứ gì. */
export function rowsOf(text: string | undefined): Record<string, string>[] {
    let rows: unknown;
    try {
        rows = JSON.parse(text || "[]");
    } catch {
        return [];
    }
    return Array.isArray(rows)
        ? rows.map((row: unknown) =>
              Object.fromEntries(
                  Object.entries(row ?? {}).filter(
                      (cell): cell is [string, string] =>
                          typeof cell[1] === "string",
                  ),
              ),
          )
        : [];
}

const filledColumns = (table: FormField) =>
    (table.columns ?? []).filter(({ factors }) => !factors);

const blankRow = (table: FormField, row: Typed) =>
    filledColumns(table).every(({ id }) => !row[id]?.trim());

/** Làm tròn tới đồng, giống máy chủ. */
function product(table: FormField, { factors }: FormField, cells: Answers) {
    let hundredths = 1;
    if (factors?.length !== 2) return;
    for (const id of factors) {
        const kind = table.columns?.find((column) => column.id === id)?.kind;
        const value = cells[id];
        if (!value) return;
        hundredths *=
            kind === "NUMBER" ? Math.round(Number(value) * 100) : Number(value);
    }
    return Math.floor((hundredths + 50) / 100);
}

/** Đọc một dòng đang gõ. Ô tự tính có mặt ngay khi đủ hai ô nó cần. */
export function parseRow(table: FormField, row: Typed) {
    const cells: Answers = {};
    let problem: { error: string; column: string } | undefined;
    for (const column of filledColumns(table)) {
        const { value, error } = parseField(column, row);
        if (value) cells[column.id] = value;
        if (error) problem ??= { error, column: column.id };
    }
    for (const column of table.columns ?? []) {
        const value = column.factors && product(table, column, cells);
        if (value == null) continue;
        if (value <= maxMoney) cells[column.id] = String(value);
        else
            problem ??= {
                error: copy.tooMuch,
                column: column.factors?.[0] ?? "",
            };
    }
    return { cells, problem };
}

/** Tổng của cột được cộng, kèm đơn vị. Trống khi bảng không cộng tổng. */
export function tableTotal(table: FormField, rows: Answers[]) {
    const column = totalColumn(table);
    if (!column) return;
    const sum = rows.reduce(
        (total, cells) => total + Number(cells[column.id] ?? 0),
        0,
    );
    const value = Math.round(sum * 100) / 100;
    return { label: column.label, value, text: formatAmount(column, value) };
}

function parseTable(table: FormField, text: string | undefined): Parsed {
    const rows: Answers[] = [];
    const typed = rowsOf(text);
    for (const [index, row] of typed.entries()) {
        if (blankRow(table, row)) continue;
        const { cells, problem } = parseRow(table, row);
        if (problem)
            return {
                error: copy.rowError(index + 1, problem.error),
                at: cellName(table.id, index, problem.column),
            };
        rows.push(cells);
    }
    const at = cellName(table.id, 0, filledColumns(table)[0]?.id ?? "");
    if (!rows.length) return table.required ? { error: copy.noRows, at } : {};
    return (tableTotal(table, rows)?.value ?? 0) > maxMoney
        ? { error: copy.tooMuch, at }
        : { value: JSON.stringify(rows) };
}

export function formatNumber(value: number) {
    return number.format(value);
}

/** at là tên của ô cần sửa khi lỗi nằm trong một bảng. */
type Parsed = { value?: string; error?: string; at?: string };

/** Trả về giá trị để lưu, hoặc lỗi. Ô trống không bắt buộc thì không có cả hai. */
export function parseField(field: FormField, typed: Typed): Parsed {
    if (field.kind === "TABLE") return parseTable(field, typed[field.id]);
    const text = (typed[field.id] ?? "").trim();
    if (field.kind === "PERIOD") {
        const end = (typed[endKey(field.id)] ?? "").trim();
        if (!text && !end)
            return field.required ? { error: copy.periodError } : {};
        const from = parseDate(text);
        const to = parseDate(end);
        if (!from || !to) return { error: copy.periodError };
        if (to < from) return { error: copy.orderError };
        return dayCount(from, to) > maxDays
            ? { error: copy.lengthError }
            : { value: `${from}/${to}` };
    }
    // Lựa chọn có thể vừa bị bỏ khỏi form.
    const empty =
        !text ||
        (field.kind === "CHOICE" &&
            !field.options?.some(({ id }) => id === text));
    if (empty)
        return field.required
            ? { error: copy.requiredError(field.label, field.kind) }
            : {};
    switch (field.kind) {
        case "DATE": {
            const value = parseDate(text);
            return value ? { value } : { error: copy.dateError };
        }
        case "NUMBER":
        case "MONEY": {
            const value = parseNumber(field.kind, text);
            return value === undefined
                ? {
                      error:
                          field.kind === "MONEY"
                              ? copy.moneyError
                              : copy.numberError,
                  }
                : { value: String(value) };
        }
        default:
            return { value: text };
    }
}

/** Chưa gõ gì vào ô này. */
export function untouched(field: FormField, typed: Typed) {
    return field.kind === "TABLE"
        ? rowsOf(typed[field.id]).every((row) => blankRow(field, row))
        : !typed[field.id]?.trim() && !typed[endKey(field.id)]?.trim();
}

/** Giá trị cho bản nháp: ô chưa hợp lệ được giữ nguyên như đang gõ. */
export function draftAnswers(fields: FormField[], typed: Typed): Answers {
    const answers: Answers = {};
    for (const field of fields) {
        const { value } = parseField(field, typed);
        const text = typed[field.id] ?? "";
        if (value) answers[field.id] = value;
        else if (field.kind === "PERIOD") {
            const from = parseDate(text) ?? "";
            const to = parseDate(typed[endKey(field.id)] ?? "") ?? "";
            if (from || to) answers[field.id] = `${from}/${to}`;
        } else if (field.kind === "TABLE") {
            const rows = rowsOf(text)
                .filter((row) => !blankRow(field, row))
                .map((row) => draftAnswers(filledColumns(field), row));
            if (rows.length) answers[field.id] = JSON.stringify(rows);
        } else if (text.trim()) answers[field.id] = text;
    }
    return answers;
}

/** Ngược lại với parseField và draftAnswers. */
export function typedAnswers(fields: FormField[], answers: Answers): Typed {
    const typed: Typed = {};
    for (const field of fields) {
        const value = answers[field.id];
        if (!value) continue;
        if (field.kind === "PERIOD") {
            const [from = "", to = ""] = value.split("/");
            typed[field.id] = formatDate(from);
            typed[endKey(field.id)] = formatDate(to);
        } else if (field.kind === "TABLE")
            typed[field.id] = JSON.stringify(
                rowsOf(value).map((row) =>
                    typedAnswers(filledColumns(field), row),
                ),
            );
        else if (field.kind === "DATE") typed[field.id] = formatDate(value);
        else if (field.kind === "NUMBER" || field.kind === "MONEY")
            typed[field.id] = /^\d+(\.\d+)?$/.test(value)
                ? field.kind === "MONEY"
                    ? formatNumber(Number(value))
                    : value.replace(".", ",")
                : value;
        else typed[field.id] = value;
    }
    return typed;
}

export function formatAnswer(field: FormField, value: string | undefined) {
    if (!value) return copy.empty;
    switch (field.kind) {
        case "DATE":
            return formatDate(value);
        case "PERIOD": {
            const [from = "", to = ""] = value.split("/");
            return from === to
                ? formatDate(from)
                : `${formatDate(from)} – ${formatDate(to)}`;
        }
        case "NUMBER":
            return withUnit(Number(value), field.unit);
        case "MONEY":
            return `${formatNumber(Number(value))} đồng`;
        case "CHOICE":
            return (
                field.options?.find(({ id }) => id === value)?.label ?? value
            );
        case "TABLE": {
            const rows = rowsOf(value);
            return copy.rows(rows.length, tableTotal(field, rows)?.text);
        }
        default:
            return value;
    }
}

function withUnit(value: number, unit?: string | null) {
    return [formatNumber(value), unit].filter(Boolean).join(" ");
}

/** Vài câu trả lời ngắn để nhận ra đơn, ví dụ trong hộp thoại xác nhận. */
export function summarize(definition: FormDefinition, answers: Answers) {
    return definition.fields
        .filter(({ id, kind }) => kind !== "LONG_TEXT" && answers[id])
        .slice(0, 3)
        .map(
            (field) =>
                `${field.label}: ${formatAnswer(field, answers[field.id])}`,
        )
        .join(" · ");
}

/** Những ô khác với lượt gửi trước. */
export function changes(
    definition: FormDefinition,
    before: Answers,
    after: Answers,
) {
    return definition.fields
        .filter(({ id }) => before[id] !== after[id])
        .map((field) => {
            const old = formatAnswer(field, before[field.id]);
            const now = formatAnswer(field, after[field.id]);
            // Bảng có thể đổi vài ô mà số dòng và tổng vẫn như cũ.
            return field.kind === "LONG_TEXT" || old === now
                ? field.label
                : `${field.label}: ${old} → ${now}`;
        })
        .join("; ");
}

export function describeCondition(
    { fields }: FormDefinition,
    condition: Condition,
) {
    const field = measured(fields).find(({ id }) => id === condition.fieldId);
    if (!field) return "";
    if (field.kind === "CHOICE")
        return copy.whenChoice(
            field.label,
            (condition.optionIds ?? [])
                .map((id) => formatAnswer(field, id))
                .join(" hoặc "),
        );
    return copy.whenAtLeast(
        field.label,
        formatAmount(field, condition.atLeast ?? 0),
    );
}

export function describeApprover(
    step: Approver,
    position?: string | null,
    department?: string | null,
) {
    switch (step.kind) {
        case "DEPARTMENT_HEAD":
            return copy.departmentHead;
        case "POSITION":
            return position ?? copy.positionGone;
        case "PERSON":
            return copy.person;
        case "HEAD_OF":
            return copy.headOf(department ?? copy.departmentGone);
        case "GROUP":
            return copy.group(
                step.departmentId ? (department ?? copy.departmentGone) : null,
                step.positionId ? (position ?? copy.positionGone) : null,
            );
        default:
            return copy.manager(step.level ?? 1);
    }
}

/** Một mức kèm đơn vị của ô. */
export function formatAmount(field: FormField, value: number) {
    return field.kind === "PERIOD"
        ? `${formatNumber(value)} ngày`
        : field.kind === "MONEY"
          ? `${formatNumber(value)} đồng`
          : withUnit(value, field.unit);
}
