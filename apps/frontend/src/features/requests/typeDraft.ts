import { builderCopy as builder } from "./builderCopy";
import { formCopy, typeCopy as copy } from "./formCopy";
import {
    measured,
    tableLimits,
    type FieldKind,
    type FormDefinition,
    type FormField,
} from "./forms";
import {
    flowProblems,
    fromSteps,
    toSteps,
    type Known,
    type NodeDraft,
} from "./flowDraft";

export type TypeDraft = {
    name: string;
    category: string;
    description: string;
    fields: FormField[];
    steps: NodeDraft[];
};

const id = () => crypto.randomUUID();

export function newField(): FormField {
    return { id: id(), label: "", kind: "TEXT", required: true };
}

export function newOption() {
    return { id: id(), label: "" };
}

/** Bảng mặt hàng hay gặp nhất: tên, số lượng, đơn giá, thành tiền tự tính và cộng tổng. */
export function newTable(): Pick<FormField, "columns" | "totalOf"> {
    const column = (label: string, change: Partial<FormField> = {}) => ({
        ...newField(),
        label,
        ...change,
    });
    const { name, quantity, price, sum } = copy.defaultColumns;
    const count = column(quantity, { kind: "NUMBER" });
    const cost = column(price, { kind: "MONEY" });
    const product = column(sum, {
        kind: "MONEY",
        required: false,
        factors: [count.id, cost.id],
    });
    return {
        columns: [column(name), count, cost, product],
        totalOf: product.id,
    };
}

/** Đổi kiểu, kèm những phần mà kiểu mới cần có ngay. Phần của kiểu cũ còn đó nếu đổi lại. */
export function withKind(field: FormField, kind: FieldKind): FormField {
    return {
        ...field,
        kind,
        ...(kind === "CHOICE" && !field.options && { options: [] }),
        ...(kind === "TABLE" && !field.columns?.length && newTable()),
    };
}

/** Bản sao có mã riêng cho ô, lựa chọn và cột, nên hai ô không dính nhau. */
export function copyField(field: FormField, label: string): FormField {
    const fresh = new Map<string, string>();
    const renew = (old: string) => {
        const next = fresh.get(old) ?? id();
        fresh.set(old, next);
        return next;
    };
    const renewed = (item: FormField): FormField => ({
        ...item,
        id: renew(item.id),
        options: item.options?.map((option) => ({ ...option, id: id() })),
        factors: item.factors?.map(renew),
        columns: item.columns?.map(renewed),
        totalOf: item.totalOf && renew(item.totalOf),
    });
    return { ...renewed(field), label };
}

export function fromDefinition(
    name: string,
    { fields, steps, category, description }: FormDefinition,
): TypeDraft {
    return {
        name,
        category: category ?? "",
        description: description ?? "",
        fields,
        steps: fromSteps(steps, measured(fields)),
    };
}

/** Bỏ những phần không còn thuộc về kiểu ô hoặc điều kiện đang chọn. */
export function toDefinition(draft: TypeDraft): FormDefinition {
    const category = draft.category.trim();
    const description = draft.description.trim();
    return {
        fields: draft.fields.map((field) => ({
            ...(field.kind === "TABLE" ? cleanTable(field) : clean(field)),
            ...(field.showWhen && {
                showWhen: {
                    fieldId: field.showWhen.fieldId,
                    optionIds: chosenOptions(field, draft.fields),
                },
            }),
        })),
        steps: toSteps(draft.steps, measured(draft.fields)),
        ...(category && { category }),
        ...(description && { description }),
    };
}

function clean(field: FormField): FormField {
    return {
        id: field.id,
        label: field.label.trim(),
        kind: field.kind,
        required: field.required,
        hint: field.hint?.trim() || null,
        unit: (field.kind === "NUMBER" && field.unit?.trim()) || null,
        options:
            field.kind === "CHOICE"
                ? (field.options ?? []).map((option) => ({
                      id: option.id,
                      label: option.label.trim(),
                  }))
                : null,
    };
}

function cleanTable(field: FormField): FormField {
    const columns = field.columns ?? [];
    const totals = columns.some(
        ({ id, kind }) =>
            id === field.totalOf && (kind === "NUMBER" || kind === "MONEY"),
    );
    return {
        ...clean(field),
        columns: columns.map((column) =>
            column.factors
                ? {
                      ...clean(column),
                      required: false,
                      factors: Object.values(factorsOf(column, columns)).filter(
                          (id) => id !== undefined,
                      ),
                  }
                : clean(column),
        ),
        ...(totals && { totalOf: field.totalOf }),
    };
}

/** Những ô có thể quyết định khi nào hỏi một ô khác. */
export function deciders(field: FormField, fields: FormField[]) {
    return fields.filter(
        ({ id, kind, showWhen }) =>
            id !== field.id && kind === "CHOICE" && !showWhen,
    );
}

/** Các giá trị làm ô này hiện ra và vẫn còn trong ô quyết định. */
function chosenOptions(field: FormField, fields: FormField[]) {
    const decider = deciders(field, fields).find(
        ({ id }) => id === field.showWhen?.fieldId,
    );
    return (decider?.options ?? [])
        .map(({ id }) => id)
        .filter((id) => field.showWhen?.optionIds.includes(id));
}

/** Hai cột mà một cột tự tính nhân với nhau. Trống khi cột đã bị xóa hoặc đổi kiểu. */
export function factorsOf({ factors }: FormField, columns: FormField[]) {
    const chosen = (kind: "NUMBER" | "MONEY") =>
        columns.find(
            (column) =>
                column.kind === kind &&
                !column.factors &&
                factors?.includes(column.id),
        )?.id;
    return { quantity: chosen("NUMBER"), price: chosen("MONEY") };
}

function duplicated(labels: string[], index: number) {
    const own = labels[index]?.trim().toLowerCase();
    return (
        labels.findIndex((label) => label.trim().toLowerCase() === own) < index
    );
}

const badNames = (labels: string[]) =>
    labels.some((label, at) => !label.trim() || duplicated(labels, at));

/** Chỗ phải sửa. key là mã ô hoặc mã thẻ trong sơ đồ, trống khi lỗi thuộc cả phần đó. */
export type DraftProblem = {
    text: string;
    place: "general" | "form" | "route";
    key?: string;
};

/** Những gì phải sửa trước khi phát hành, chỉ còn chữ. */
export const problems = (draft: TypeDraft, known: Known) =>
    findProblems(draft, known).map(({ text }) => text);

/** Những gì phải sửa trước khi phát hành. Máy chủ kiểm tra lại các quy tắc này. */
export function findProblems(draft: TypeDraft, known: Known): DraftProblem[] {
    const { problems: texts } = copy;
    const all: DraftProblem[] = [];
    if (!draft.name.trim()) all.push({ text: texts.name, place: "general" });
    if (!draft.fields.length) all.push({ text: texts.noFields, place: "form" });
    const labels = draft.fields.map(({ label }) => label);
    const badOptions = ({ kind, options }: FormField) => {
        const names = (options ?? []).map(({ label }) => label);
        return kind === "CHOICE" && (names.length < 2 || badNames(names));
    };
    draft.fields.forEach((field, index) => {
        const found = {
            push: (text: string) =>
                all.push({ text, place: "form", key: field.id }),
        };
        if (!field.label.trim()) found.push(texts.fieldLabel(index + 1));
        else if (duplicated(labels, index))
            found.push(texts.fieldDuplicate(index + 1));
        if (field.showWhen && !chosenOptions(field, draft.fields).length)
            found.push(texts.showWhen(index + 1));
        const columns = (field.kind === "TABLE" && field.columns) || [];
        if (
            field.kind === "TABLE" &&
            (columns.every(({ factors }) => factors) ||
                badNames(columns.map(({ label }) => label)))
        )
            found.push(texts.columns(index + 1));
        if (
            columns.some((column) => {
                const { quantity, price } = factorsOf(column, columns);
                return column.factors && !(quantity && price);
            })
        )
            found.push(texts.product(index + 1));
        if ([field, ...columns].some(badOptions))
            found.push(texts.options(index + 1));
    });
    if (
        draft.fields.filter(({ kind }) => kind === "TABLE").length >
        tableLimits.tables
    )
        all.push({ text: texts.tables(tableLimits.tables), place: "form" });
    for (const { key, text } of flowProblems(
        draft.steps,
        measured(draft.fields),
        known,
    ))
        all.push({ text, place: "route", key: key || undefined });
    return all.filter(
        ({ text }, index) =>
            all.findIndex((other) => other.text === text) === index,
    );
}

/** Khi nào hỏi một ô, bằng lời. Trống khi luôn hỏi. */
export function showWhenText(field: FormField, fields: FormField[]) {
    if (!field.showWhen) return;
    const decider = fields.find(({ id }) => id === field.showWhen?.fieldId);
    const chosen = (decider?.options ?? []).filter(({ id }) =>
        field.showWhen?.optionIds.includes(id),
    );
    return decider && chosen.length
        ? builder.shownWhen(
              decider.label.trim() || builder.unnamed,
              chosen.map(({ label }) => label.trim()).join(" hoặc "),
          )
        : builder.shownUnfinished;
}

export function leastUnit(field: FormField) {
    return field.kind === "PERIOD"
        ? "ngày"
        : field.kind === "MONEY"
          ? "đồng"
          : field.unit?.trim() || "số";
}

export function approverOptions(positions: { id: string; name: string }[]) {
    return [
        ...[1, 2, 3].map((level) => ({
            value: `MANAGER:${level}`,
            label: formCopy.manager(level),
        })),
        { value: "DEPARTMENT_HEAD", label: formCopy.departmentHead },
        { value: "HEAD_OF", label: copy.headOf },
        { value: "PERSON", label: copy.specificPerson },
        { value: "GROUP", label: copy.group },
        ...positions.map(({ id, name }) => ({
            value: `POSITION:${id}`,
            label: copy.position(name),
        })),
    ];
}
