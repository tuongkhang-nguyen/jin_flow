import { builderCopy } from "./builderCopy";
import {
    isFork,
    isInform,
    numberNodes,
    toSteps,
    type BranchDraft,
    type ForkDraft,
    type NodeDraft,
    type StepDraft,
} from "./flowDraft";
import {
    branchCondition,
    branchName,
    informPeople,
    stepCondition,
    stepDeadline,
    stepPeople,
    type Directory,
} from "./flowText";
import { formCopy, kindLabels, typeCopy } from "./formCopy";
import { measured, type FormField } from "./forms";
import { showWhenText, toDefinition, type TypeDraft } from "./typeDraft";

const { change: say, unnamed } = builderCopy;
const labelOf = ({ label }: { label: string }) => label.trim() || unnamed;

/** Khác nhau giữa bản đang dùng và bản đang soạn, bằng lời. Trống khi giống nhau. */
export function describeChanges(
    before: TypeDraft,
    after: TypeDraft,
    directory: Directory,
): string[] {
    const old = toDefinition(before);
    const next = toDefinition(after);
    const found: string[] = [];
    if (before.name.trim() !== after.name.trim())
        found.push(say.name(before.name.trim(), after.name.trim() || unnamed));
    if ((old.category ?? "") !== (next.category ?? ""))
        found.push(say.category(next.category ?? ""));
    if ((old.description ?? "") !== (next.description ?? ""))
        found.push(say.description);
    found.push(...fieldChanges(old.fields, next.fields));
    found.push(
        ...new RouteChanges(before, after, directory).between(
            before.steps,
            after.steps,
        ),
    );
    return found.length || same(old, next)
        ? [...new Set(found)]
        : [builderCopy.otherChange];
}

/** So sánh theo nội dung. Khóa trống và khóa không có là như nhau. */
const same = (a: unknown, b: unknown) => canonical(a) === canonical(b);
const canonical = (value: unknown) =>
    JSON.stringify(value, (_, item: unknown) =>
        item && typeof item === "object" && !Array.isArray(item)
            ? Object.fromEntries(
                  Object.entries(item)
                      .filter(([, inner]) => inner != null)
                      .sort(([a], [b]) => (a < b ? -1 : 1)),
              )
            : item,
    );

/** Các mục chung có còn đứng theo thứ tự cũ không. */
function reordered(before: { id: string }[], after: { id: string }[]) {
    const common = (from: { id: string }[], among: { id: string }[]) =>
        from
            .map(({ id }) => id)
            .filter((id) => among.some((other) => other.id === id))
            .join();
    return common(before, after) !== common(after, before);
}

/** Các ô của form, hoặc các cột của một bảng khi có table. */
function fieldChanges(
    before: FormField[],
    after: FormField[],
    table?: string,
): string[] {
    const found: string[] = [];
    const titled = (field: FormField) =>
        table ? say.column(labelOf(field), table) : say.field(labelOf(field));
    for (const field of before)
        if (!after.some(({ id }) => id === field.id))
            found.push(say.removed(titled(field)));
    for (const field of after) {
        const old = before.find(({ id }) => id === field.id);
        const what = titled(field);
        if (!old) {
            found.push(say.added(what));
            continue;
        }
        if (labelOf(old) !== labelOf(field))
            found.push(say.renamed(titled(old), labelOf(field)));
        if (old.kind !== field.kind || !old.factors !== !field.factors) {
            const kind = ({ kind, factors }: FormField) =>
                factors ? typeCopy.product : kindLabels[kind];
            found.push(say.turned(what, kind(old), kind(field)));
        } else if (!same(old.factors, field.factors))
            found.push(say.factors(what));
        if (old.required !== field.required && !field.factors)
            found.push(
                field.required ? say.required(what) : say.optional(what),
            );
        if ((old.hint ?? "") !== (field.hint ?? "")) found.push(say.hint(what));
        if ((old.unit ?? "") !== (field.unit ?? ""))
            found.push(say.unit(what, field.unit ?? ""));
        if (old.kind === "CHOICE" && field.kind === "CHOICE")
            found.push(...optionChanges(what, old, field));
        if (!same(old.showWhen, field.showWhen))
            found.push(say.when(what, showWhenText(field, after)));
        if (old.kind === "TABLE" && field.kind === "TABLE") {
            found.push(
                ...fieldChanges(
                    old.columns ?? [],
                    field.columns ?? [],
                    labelOf(field),
                ),
            );
            if (old.totalOf !== field.totalOf)
                found.push(
                    say.total(
                        what,
                        field.columns?.find(({ id }) => id === field.totalOf)
                            ?.label,
                    ),
                );
        }
    }
    if (reordered(before, after))
        found.push(table ? say.columnOrder(table) : say.order);
    return found;
}

function optionChanges(what: string, before: FormField, after: FormField) {
    const old = before.options ?? [];
    const next = after.options ?? [];
    const found: string[] = [];
    const missing = (from: typeof old, among: typeof old) =>
        from.filter(({ id }) => !among.some((other) => other.id === id));
    const names = (options: typeof old) => options.map(labelOf).join(", ");
    const added = missing(next, old);
    const removed = missing(old, next);
    if (added.length) found.push(say.optionsAdded(what, names(added)));
    if (removed.length) found.push(say.optionsRemoved(what, names(removed)));
    for (const option of next) {
        const was = old.find(({ id }) => id === option.id);
        if (was && labelOf(was) !== labelOf(option))
            found.push(say.optionRenamed(what, labelOf(was), labelOf(option)));
    }
    if (reordered(old, next)) found.push(say.optionOrder(what));
    return found;
}

/** Ghép hai dãy: phần giống nhau đứng yên, phần giữa hai chỗ giống nhau được ghép theo loại và thứ tự. */
function pairUp<T>(
    before: T[],
    after: T[],
    equal: (a: T, b: T) => boolean,
    alike: (a: T, b: T) => boolean,
): [T | undefined, T | undefined][] {
    // Độ dài dãy chung dài nhất tính từ mỗi cặp vị trí tới cuối.
    const common = Array.from({ length: before.length + 1 }, () =>
        new Array<number>(after.length + 1).fill(0),
    );
    const at = (i: number, j: number) => common[i]?.[j] ?? 0;
    for (let i = before.length - 1; i >= 0; i--)
        for (let j = after.length - 1; j >= 0; j--)
            (common[i] as number[])[j] = equal(before[i] as T, after[j] as T)
                ? at(i + 1, j + 1) + 1
                : Math.max(at(i + 1, j), at(i, j + 1));

    const pairs: [T | undefined, T | undefined][] = [];
    let gone: T[] = [];
    let fresh: T[] = [];
    const settle = () => {
        for (const item of fresh) {
            const index = gone.findIndex((old) => alike(old, item));
            pairs.push([index < 0 ? undefined : gone[index], item]);
            if (index >= 0) gone = gone.filter((_, other) => other !== index);
        }
        pairs.push(...gone.map((old): [T, undefined] => [old, undefined]));
        gone = [];
        fresh = [];
    };
    let i = 0;
    let j = 0;
    while (i < before.length || j < after.length) {
        const old = before[i];
        const next = after[j];
        if (
            i < before.length &&
            j < after.length &&
            equal(old as T, next as T)
        ) {
            settle();
            i++;
            j++;
        } else if (
            j >= after.length ||
            (i < before.length && at(i + 1, j) >= at(i, j + 1))
        ) {
            gone.push(old as T);
            i++;
        } else {
            fresh.push(next as T);
            j++;
        }
    }
    settle();
    return pairs;
}

const typeOf = (node: NodeDraft) =>
    isFork(node) ? "fork" : isInform(node) ? "inform" : "step";

class RouteChanges {
    private readonly old: FormField[];
    private readonly next: FormField[];
    private readonly numbers: Map<string, number>;

    constructor(
        before: TypeDraft,
        after: TypeDraft,
        private readonly directory: Directory,
    ) {
        this.old = measured(before.fields);
        this.next = measured(after.fields);
        this.numbers = numberNodes(after.steps);
    }

    between(before: NodeDraft[], after: NodeDraft[]): string[] {
        return pairUp(
            before,
            after,
            (a, b) => same(toSteps([a], this.old), toSteps([b], this.next)),
            (a, b) => typeOf(a) === typeOf(b),
        ).flatMap(([old, next]) =>
            !next
                ? old
                    ? this.removed(old)
                    : []
                : !old
                  ? this.added(next)
                  : isFork(old) && isFork(next)
                    ? this.fork(old, next)
                    : isInform(old) && isInform(next)
                      ? say.turned(
                            this.title(next),
                            informPeople(old.informs, this.directory),
                            informPeople(next.informs, this.directory),
                        )
                      : this.step(old as StepDraft, next as StepDraft),
        );
    }

    private title(node: NodeDraft) {
        const number = this.numbers.get(node.key) ?? 0;
        return isFork(node)
            ? typeCopy.fork(number)
            : isInform(node)
              ? typeCopy.inform(number)
              : typeCopy.step(number);
    }

    private readonly names = ({ branches }: ForkDraft) =>
        branches.map(branchName).join(", ");

    private removed(node: NodeDraft) {
        return isFork(node)
            ? say.removedFork(this.names(node))
            : isInform(node)
              ? say.removedInform(informPeople(node.informs, this.directory))
              : say.removedStep(stepPeople(node, this.directory));
    }

    private added(node: NodeDraft) {
        return isFork(node)
            ? say.addedFork(this.title(node), this.names(node))
            : isInform(node)
              ? say.addedInform(informPeople(node.informs, this.directory))
              : say.addedStep(
                    this.title(node),
                    stepPeople(node, this.directory),
                );
    }

    private step(old: StepDraft, next: StepDraft) {
        const what = this.title(next);
        const found: string[] = [];
        const [from, to] = [old, next].map((step) =>
            stepPeople(step, this.directory),
        ) as [string, string];
        if (from !== to) found.push(say.turned(what, from, to));
        if (old.name.trim() !== next.name.trim())
            found.push(say.stepName(what, next.name.trim()));
        if (next.others.length && old.others.length && old.mode !== next.mode)
            found.push(say.mode(what, formCopy.modes[next.mode]));
        const when = stepCondition(next, this.next);
        if (stepCondition(old, this.old) !== when)
            found.push(say.condition(what, when));
        const deadline = stepDeadline(next, this.next);
        if (stepDeadline(old, this.old) !== deadline)
            found.push(say.deadline(what, deadline));
        else if (old.deadline?.remind.trim() !== next.deadline?.remind.trim())
            found.push(say.reminder(what));
        return found;
    }

    private fork(old: ForkDraft, next: ForkDraft) {
        const what = this.title(next);
        const found: string[] = [];
        // Nhánh không có mã, nên tên là dấu hiệu nhận ra. Phần còn lại ghép theo thứ tự.
        const key = (branch: BranchDraft) => branch.name.trim().toLowerCase();
        const rest = old.branches.filter(
            (branch) =>
                !next.branches.some((item) => key(item) === key(branch)),
        );
        const matched = next.branches.map((branch) => {
            const named = old.branches.find(
                (item) => key(item) === key(branch),
            );
            // Nhánh cuối nhận phần còn lại, chỉ ghép với nhánh cuối.
            const index = rest.findIndex(
                ({ checks }) => !checks === !branch.checks,
            );
            return named ?? (index < 0 ? undefined : rest.splice(index, 1)[0]);
        });
        next.branches.forEach((branch, index) => {
            const was = matched[index];
            const name = branchName(branch, index);
            if (!was) {
                found.push(say.addedBranch(what, name));
                return;
            }
            const before = branchName(was, old.branches.indexOf(was));
            if (before !== name) found.push(say.renamedBranch(before, name));
            const from = branchCondition(was, this.old, this.directory);
            const to = branchCondition(branch, this.next, this.directory);
            if (from !== to) found.push(say.branchCondition(name, from, to));
            found.push(...this.between(was.steps, branch.steps));
        });
        for (const branch of rest)
            found.push(
                say.removedBranch(
                    what,
                    branchName(branch, old.branches.indexOf(branch)),
                ),
            );
        const order = matched.flatMap((branch) =>
            branch ? old.branches.indexOf(branch) : [],
        );
        if (
            order.some(
                (place, index) => index && place < (order[index - 1] ?? 0),
            )
        )
            found.push(say.branchOrder(what));
        return found;
    }
}
