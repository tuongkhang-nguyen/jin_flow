import {
    bounds,
    fromValue,
    toSteps,
    validDeadline,
    type BranchDraft,
    type CheckDraft,
    type PersonDraft,
    type StepDraft,
} from "./flowDraft";
import { formCopy, typeCopy as copy } from "./formCopy";
import {
    describeApprover,
    describeCondition,
    describeDeadline,
    formatAmount,
    parseNumber,
    type FormField,
} from "./forms";

export type Unit = { id: string; name: string };
export type Directory = {
    positions: Unit[];
    departments: Unit[];
    /** Tên của những người được chỉ định trong tuyến duyệt. */
    people: Record<string, string>;
};

export const nameOf = (units: Unit[], id?: string | null) =>
    units.find((unit) => unit.id === id)?.name;

export const fieldName = (fields: FormField[], id: string) => {
    const index = fields.findIndex((field) => field.id === id);
    return index < 0
        ? copy.deletedField
        : fields[index]?.label.trim() || copy.field(index + 1);
};

export const branchName = (branch: BranchDraft, index: number) =>
    branch.name.trim() || copy.branchName(index + 1);

export function approverText(
    value: string,
    { positions, departments, people }: Directory,
) {
    const approver = fromValue(value);
    if (approver.kind === "PERSON")
        return approver.memberId
            ? (people[approver.memberId] ?? formCopy.person)
            : copy.specificPerson;
    if (approver.kind === "HEAD_OF" && !approver.departmentId)
        return copy.headOf;
    if (
        approver.kind === "GROUP" &&
        !approver.departmentId &&
        !approver.positionId
    )
        return copy.group;
    return describeApprover(
        approver,
        nameOf(positions, approver.positionId),
        nameOf(departments, approver.departmentId),
    );
}

/** Mọi người duyệt của một bước. */
export function stepPeople(step: StepDraft, directory: Directory) {
    return [step, ...step.others]
        .map(({ approver }) => approverText(approver, directory))
        .join(formCopy.joiners[step.others.length ? step.mode : "ALL"]);
}

export const informPeople = (informs: PersonDraft[], directory: Directory) =>
    informs.map(({ approver }) => approverText(approver, directory)).join(", ");

const hasValue = (step: StepDraft, field: FormField) =>
    field.kind === "CHOICE" ? step.optionIds.length > 0 : !!step.atLeast.trim();

/** Khi nào cần bước này. Trống khi luôn cần. */
export function stepCondition(step: StepDraft, fields: FormField[]) {
    if (!step.fieldId) return;
    const field = fields.find(({ id }) => id === step.fieldId);
    const [saved] = toSteps([step], fields);
    return field && saved?.condition && hasValue(step, field)
        ? describeCondition({ fields, steps: [] }, saved.condition)
        : copy.unfinished;
}

export function stepDeadline(step: StepDraft, fields: FormField[]) {
    if (!step.deadline) return;
    const [saved] = toSteps([step], fields);
    return saved?.deadline && validDeadline(step.deadline)
        ? describeDeadline(saved.deadline)
        : copy.deadlineUnfinished;
}

/** Điều kiện của một nhánh. */
export function branchCondition(
    { checks, match }: BranchDraft,
    fields: FormField[],
    directory: Directory,
) {
    return checks
        ? checks
              .map((check) => checkText(check, fields, directory))
              .join(copy.matchJoiners[match])
        : copy.otherwiseHelp;
}

function checkText(
    check: CheckDraft,
    fields: FormField[],
    { positions, departments }: Directory,
) {
    const say = copy.describe[check.operator];
    const units =
        check.subject === "DEPARTMENT"
            ? departments
            : check.subject === "POSITION"
              ? positions
              : undefined;
    const field = fields.find(({ id }) => id === check.subject);
    if (units || field?.kind === "CHOICE") {
        const options = units
            ? units
            : (field?.options ?? []).map(({ id, label }) => ({
                  id,
                  name: label,
              }));
        const label = units
            ? check.subject === "DEPARTMENT"
                ? copy.requesterDepartment
                : copy.requesterPosition
            : fieldName(fields, check.subject);
        const names = check.values.flatMap((id) => nameOf(options, id) ?? []);
        return names.length
            ? say(label, names.join(" hoặc "), "")
            : copy.unfinished;
    }
    if (!field) return copy.unfinished;
    const amount = (text: string) => {
        const value = parseNumber(
            field.kind === "NUMBER" ? "NUMBER" : "MONEY",
            text,
        );
        return value === undefined ? undefined : formatAmount(field, value);
    };
    const needs = bounds(check.operator);
    const from = amount(check.from);
    const to = amount(check.to);
    return (needs.from && !from) || (needs.to && !to)
        ? copy.unfinished
        : say(fieldName(fields, field.id), from ?? "", to ?? "");
}
