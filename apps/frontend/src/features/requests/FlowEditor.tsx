import { useEffect, useRef, useState, type ReactNode } from "react";
import {
    ArrowDown,
    ArrowLeft,
    ArrowRight,
    ArrowUp,
    Bell,
    GitBranch,
    Plus,
    Trash2,
    TriangleAlert,
} from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { Card } from "@/components/ui/display";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { DropdownMenu } from "@/components/ui/overlay";
import { insertAt, moveTo, replaceAt } from "@/lib/list";
import { cn } from "@/lib/utils";
import { ColleaguePicker } from "../organization/ColleaguePicker";
import {
    bounds,
    countNodes,
    findNode,
    fromValue,
    insertNode,
    isFork,
    isGroup,
    isInform,
    limits,
    moveNode,
    newBranch,
    newCheck,
    newDeadline,
    newFork,
    newInform,
    newOther,
    newStep,
    numberNodes,
    operatorsFor,
    replaceNode,
    type BranchDraft,
    type CheckDraft,
    type DeadlineDraft,
    type ForkDraft,
    type InformDraft,
    type NodeDraft,
    type PersonDraft,
    type Problem,
    type StepDraft,
} from "./flowDraft";
import { formCopy, typeCopy as copy } from "./formCopy";
import {
    decides,
    type FormField,
    type Match,
    type Operator,
    type StepMode,
    type TimeUnit,
} from "./forms";
import {
    branchCondition,
    branchName,
    fieldName,
    informPeople,
    nameOf,
    stepCondition,
    stepDeadline,
    stepPeople,
    type Directory,
    type Unit,
} from "./flowText";
import { approverOptions, leastUnit } from "./typeDraft";

type Change = (steps: NodeDraft[], tag?: string) => void;

/** Sơ đồ tuyến duyệt và bảng sửa thẻ đang chọn. */
export function FlowEditor({
    workspaceId,
    steps,
    fields,
    directory,
    problems,
    start,
    onPerson,
    onChange,
}: {
    workspaceId: string;
    steps: NodeDraft[];
    fields: FormField[];
    directory: Directory;
    /** Chỉ có sau khi thử phát hành. */
    problems: Problem[];
    /** Thẻ được mở sẵn, khi tới đây từ danh sách việc cần sửa. */
    start?: string;
    onPerson: (id: string, name: string) => void;
    onChange: Change;
}) {
    const [selected, setSelected] = useState(start);
    const panel = useRef<HTMLDivElement>(null);
    const diagram = useRef<HTMLDivElement>(null);
    const found = selected ? findNode(steps, selected) : undefined;
    useEffect(() => {
        if (selected) panel.current?.focus();
    }, [selected]);

    // Khung hẹp mà giữ mép trái thì điểm bắt đầu ở giữa sơ đồ nằm ngoài khung.
    useEffect(() => {
        const box = diagram.current;
        const start = box?.querySelector<HTMLElement>("[data-start]");
        if (!box || !start) return;
        const middle =
            start.getBoundingClientRect().left -
            box.getBoundingClientRect().left +
            start.offsetWidth / 2;
        if (middle + start.offsetWidth / 2 > box.clientWidth)
            box.scrollLeft = middle - box.clientWidth / 2;
    }, []);

    function close() {
        const key = selected;
        setSelected(undefined);
        diagram.current
            ?.querySelector<HTMLElement>(`[data-key="${key}"]`)
            ?.focus();
    }

    function add(owner: string | null, index: number, node: NodeDraft) {
        onChange(insertNode(steps, owner, index, node));
        setSelected(node.key);
    }

    function remove(key: string) {
        onChange(replaceNode(steps, key));
        setSelected(undefined);
        diagram.current?.focus();
    }

    const view: View = {
        numbers: numberNodes(steps),
        fields,
        directory,
        problems: new Set(problems.map(({ key }) => key)),
        full: countNodes(steps) >= limits.nodes,
        selected,
        select: setSelected,
        add,
    };
    const number = (key: string) => view.numbers.get(key) ?? 0;
    const title =
        found &&
        (found.kind === "step"
            ? copy.step(number(found.step.key))
            : found.kind === "inform"
              ? copy.inform(number(found.inform.key))
              : found.kind === "fork"
                ? copy.fork(number(found.fork.key))
                : copy.branch(branchName(found.branch, found.index)));
    const replace = (next: NodeDraft, tag?: string) =>
        onChange(replaceNode(steps, next.key, next), tag);
    const place = { workspaceId, directory, onPerson };

    return (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_23rem]">
            <Card>
                <div
                    ref={diagram}
                    role="region"
                    aria-label={copy.diagram}
                    tabIndex={0}
                    className="overflow-x-auto p-4"
                >
                    <div className="mx-auto grid w-max min-w-full justify-items-center">
                        <End start>{copy.flowStart}</End>
                        <List
                            nodes={steps}
                            owner={null}
                            depth={0}
                            view={view}
                        />
                        <End>{copy.flowEnd}</End>
                    </div>
                </div>
            </Card>
            <Card className="p-4 lg:sticky lg:top-(--below-page-bar) lg:max-h-[calc(100dvh-var(--below-page-bar)-1rem)] lg:overflow-y-auto">
                <div ref={panel} tabIndex={-1} className="outline-none">
                    {found ? (
                        <fieldset className="grid min-w-0 gap-4">
                            <legend className="sr-only">{title}</legend>
                            {found.kind === "branch" ? (
                                <BranchPanel
                                    {...found}
                                    fields={fields}
                                    directory={directory}
                                    problems={problems}
                                    onChange={(branches, tag) =>
                                        onChange(
                                            replaceNode(steps, found.fork.key, {
                                                ...found.fork,
                                                branches,
                                            }),
                                            tag,
                                        )
                                    }
                                    onRemoved={() => {
                                        setSelected(found.fork.key);
                                    }}
                                />
                            ) : (
                                <>
                                    <PanelHeader
                                        title={title ?? ""}
                                        first={found.index === 0}
                                        last={found.index === found.count - 1}
                                        onMove={(by) =>
                                            onChange(
                                                moveNode(
                                                    steps,
                                                    selected ?? "",
                                                    by,
                                                ),
                                            )
                                        }
                                        onRemove={() => remove(selected ?? "")}
                                    />
                                    {found.kind === "step" ? (
                                        <StepPanel
                                            place={place}
                                            step={found.step}
                                            fields={fields}
                                            problems={problems}
                                            onChange={replace}
                                        />
                                    ) : found.kind === "inform" ? (
                                        <InformPanel
                                            place={place}
                                            inform={found.inform}
                                            problems={problems}
                                            onChange={replace}
                                        />
                                    ) : (
                                        <ForkPanel
                                            fork={found.fork}
                                            select={setSelected}
                                            onChange={replace}
                                        />
                                    )}
                                </>
                            )}
                            <Button
                                variant="outline"
                                size="small"
                                className="justify-self-end"
                                onClick={close}
                            >
                                {copy.closePanel}
                            </Button>
                        </fieldset>
                    ) : (
                        <p className="text-sm text-ink-secondary">
                            {copy.selectHint}
                        </p>
                    )}
                </div>
            </Card>
        </div>
    );
}

type View = {
    numbers: Map<string, number>;
    fields: FormField[];
    directory: Directory;
    problems: Set<string>;
    full: boolean;
    selected?: string;
    select: (key: string) => void;
    add: (owner: string | null, index: number, node: NodeDraft) => void;
};

function End({ start, children }: { start?: boolean; children: ReactNode }) {
    return (
        <span
            data-start={start}
            className="rounded-full bg-surface-muted px-4 py-2 text-sm font-semibold text-ink-secondary"
        >
            {children}
        </span>
    );
}

const Line = () => (
    <span aria-hidden className="h-3 border-s-2 border-border" />
);

/** Một dãy thẻ từ trên xuống, có dấu + trước, giữa và sau. */
function List({
    nodes,
    owner,
    depth,
    view,
}: {
    nodes: NodeDraft[];
    owner: string | null;
    depth: number;
    view: View;
}) {
    const insert = (index: number) => {
        if (nodes.length >= limits.list || view.full) return <Line />;
        return (
            <span className="grid justify-items-center">
                <Line />
                <DropdownMenu
                    label={copy.insert}
                    icon={<Plus aria-hidden />}
                    actions={[
                        {
                            label: copy.insertStep,
                            run: () => view.add(owner, index, newStep()),
                        },
                        ...(depth < limits.depth
                            ? [
                                  {
                                      label: copy.insertFork,
                                      run: () =>
                                          view.add(owner, index, newFork()),
                                  },
                              ]
                            : []),
                        {
                            label: copy.insertInform,
                            run: () => view.add(owner, index, newInform()),
                        },
                    ]}
                />
                <Line />
            </span>
        );
    };
    return (
        <>
            {insert(0)}
            <ol className="contents">
                {nodes.map((node, index) => (
                    <li key={node.key} className="grid justify-items-center">
                        {isFork(node) ? (
                            <Fork fork={node} depth={depth} view={view} />
                        ) : isInform(node) ? (
                            <InformCard inform={node} view={view} />
                        ) : (
                            <StepCard step={node} view={view} />
                        )}
                        {insert(index + 1)}
                    </li>
                ))}
            </ol>
        </>
    );
}

function NodeButton({
    id,
    title,
    view,
    className,
    children,
}: {
    id: string;
    title: ReactNode;
    view: View;
    className?: string;
    children: ReactNode;
}) {
    const wrong = view.problems.has(id);
    return (
        <button
            type="button"
            data-key={id}
            aria-pressed={view.selected === id}
            onClick={() => view.select(id)}
            className={cn(
                "grid w-60 gap-1 rounded-panel border border-control bg-surface px-3 py-2 text-start text-sm break-words hover:bg-surface-muted aria-pressed:border-primary aria-pressed:bg-selected",
                wrong && "border-error",
                className,
            )}
        >
            <span className="flex items-center gap-2 font-semibold">
                {wrong && (
                    <TriangleAlert
                        aria-label={copy.needsFix}
                        className="size-4 shrink-0 text-error"
                    />
                )}
                {title}
            </span>
            {children}
        </button>
    );
}

function StepCard({ step, view }: { step: StepDraft; view: View }) {
    const { directory, fields } = view;
    return (
        <NodeButton
            id={step.key}
            title={[
                copy.step(view.numbers.get(step.key) ?? 0),
                step.name.trim(),
            ]
                .filter(Boolean)
                .join(" · ")}
            view={view}
        >
            <span>{stepPeople(step, directory)}</span>
            {step.others.length > 0 && (
                <span className="text-ink-secondary">
                    {formCopy.modes[step.mode]}
                </span>
            )}
            {step.fieldId && (
                <span className="text-ink-secondary">
                    {stepCondition(step, fields)}
                </span>
            )}
            {step.deadline && (
                <span className="text-ink-secondary">
                    {stepDeadline(step, fields)}
                </span>
            )}
        </NodeButton>
    );
}

function InformCard({ inform, view }: { inform: InformDraft; view: View }) {
    return (
        <NodeButton
            id={inform.key}
            title={
                <>
                    <Bell aria-hidden className="size-4 shrink-0" />
                    {copy.inform(view.numbers.get(inform.key) ?? 0)}
                </>
            }
            view={view}
            className="border-border bg-background"
        >
            <span>{informPeople(inform.informs, view.directory)}</span>
            <span className="text-ink-secondary">{formCopy.viewOnly}</span>
        </NodeButton>
    );
}

function Fork({
    fork,
    depth,
    view,
}: {
    fork: ForkDraft;
    depth: number;
    view: View;
}) {
    const title = copy.fork(view.numbers.get(fork.key) ?? 0);
    return (
        <div className="grid justify-items-center">
            <button
                type="button"
                data-key={fork.key}
                aria-pressed={view.selected === fork.key}
                onClick={() => view.select(fork.key)}
                className="flex min-h-11 items-center gap-2 rounded-full border border-control bg-surface px-4 text-sm font-semibold hover:bg-surface-muted aria-pressed:border-primary aria-pressed:bg-selected"
            >
                <GitBranch aria-hidden className="size-4" />
                {title}
            </button>
            <Line />
            <ul
                aria-label={title}
                className="flex items-stretch gap-3 rounded-overlay border border-border bg-background p-3"
            >
                {fork.branches.map((branch, index) => (
                    <li
                        key={branch.key}
                        className="grid content-start justify-items-center"
                    >
                        <NodeButton
                            id={branch.key}
                            title={branchName(branch, index)}
                            view={view}
                            className="border-dashed"
                        >
                            <span className="text-ink-secondary">
                                {branchCondition(
                                    branch,
                                    view.fields,
                                    view.directory,
                                )}
                            </span>
                        </NodeButton>
                        <List
                            nodes={branch.steps}
                            owner={branch.key}
                            depth={depth + 1}
                            view={view}
                        />
                        {!branch.steps.length && (
                            <span className="max-w-60 text-center text-sm text-ink-secondary">
                                {copy.emptyBranch}
                            </span>
                        )}
                    </li>
                ))}
            </ul>
        </div>
    );
}

function PanelHeader({
    title,
    first,
    last,
    sideways,
    fixed,
    onMove,
    onRemove,
}: {
    title: string;
    first: boolean;
    last: boolean;
    sideways?: boolean;
    /** Không đổi chỗ và không xóa được. */
    fixed?: boolean;
    onMove: (by: number) => void;
    onRemove?: () => void;
}) {
    const Back = sideways ? ArrowLeft : ArrowUp;
    const Forth = sideways ? ArrowRight : ArrowDown;
    return (
        <div className="flex items-center justify-between gap-2">
            <h3 className="min-w-0 font-semibold break-words">{title}</h3>
            {!fixed && (
                <span className="flex shrink-0">
                    <IconButton
                        label={`${sideways ? copy.left : copy.up}: ${title}`}
                        disabled={first}
                        onClick={() => onMove(-1)}
                    >
                        <Back aria-hidden />
                    </IconButton>
                    <IconButton
                        label={`${sideways ? copy.right : copy.down}: ${title}`}
                        disabled={last}
                        onClick={() => onMove(1)}
                    >
                        <Forth aria-hidden />
                    </IconButton>
                    <IconButton
                        label={`${copy.remove}: ${title}`}
                        disabled={!onRemove}
                        onClick={() => onRemove?.()}
                    >
                        <Trash2 aria-hidden />
                    </IconButton>
                </span>
            )}
        </div>
    );
}

function Problems({ of, all }: { of: string; all: Problem[] }) {
    const own = all.filter(({ key }) => key === of);
    return (
        own.length > 0 && (
            <ul className="grid gap-1 text-sm text-error">
                {[...new Set(own.map(({ text }) => text))].map((text) => (
                    <li key={text}>{text}</li>
                ))}
            </ul>
        )
    );
}

/** Những gì ô chọn người cần, giống nhau ở mọi thẻ. */
type PickerPlace = {
    workspaceId: string;
    directory: Directory;
    onPerson: (id: string, name: string) => void;
};

/** Danh sách người chọn thêm, mỗi người có nút xóa. */
function People({
    place,
    people,
    label,
    fixed,
    informing,
    onChange,
}: {
    place: PickerPlace;
    people: PersonDraft[];
    label: (index: number) => string;
    /** Không xóa được, vì chỉ còn một người. */
    fixed?: boolean;
    informing?: boolean;
    onChange: (people: PersonDraft[]) => void;
}) {
    return people.map((person, at) => (
        <div key={person.key} className="flex items-start gap-2">
            <div className="grid min-w-0 grow gap-4">
                <ApproverSelect
                    {...place}
                    label={label(at + 1)}
                    value={person.approver}
                    groups={informing}
                    informing={informing}
                    onChange={(approver) =>
                        onChange(replaceAt(people, at, { ...person, approver }))
                    }
                />
            </div>
            {!fixed && (
                <span className="pt-7">
                    <IconButton
                        label={`${copy.remove}: ${label(at + 1)}`}
                        onClick={() => onChange(replaceAt(people, at))}
                    >
                        <Trash2 aria-hidden />
                    </IconButton>
                </span>
            )}
        </div>
    ));
}

function InformPanel({
    place,
    inform,
    problems,
    onChange,
}: {
    place: PickerPlace;
    inform: InformDraft;
    problems: Problem[];
    onChange: (next: InformDraft) => void;
}) {
    const { informs } = inform;
    const change = (next: PersonDraft[]) =>
        onChange({ ...inform, informs: next });
    return (
        <>
            <Problems of={inform.key} all={problems} />
            <p className="text-sm text-ink-secondary">{copy.informHelp}</p>
            <People
                place={place}
                people={informs}
                label={copy.informed}
                fixed={informs.length === 1}
                informing
                onChange={change}
            />
            <Button
                variant="outline"
                size="small"
                className="justify-self-start"
                disabled={informs.length >= limits.informs}
                onClick={() => change([...informs, newOther()])}
            >
                {copy.addInformed}
            </Button>
        </>
    );
}

function DeadlineFields({
    id,
    deadline,
    group,
    onChange,
}: {
    id: string;
    deadline: DeadlineDraft | null;
    group: boolean;
    onChange: (next: DeadlineDraft | null, tag?: string) => void;
}) {
    return (
        <div className="grid gap-4 border-t border-border pt-2">
            <Checkbox
                label={copy.deadline}
                checked={!!deadline}
                onChange={(event) =>
                    onChange(event.target.checked ? newDeadline() : null)
                }
            />
            {deadline && (
                <>
                    <p className="text-sm text-ink-secondary">
                        {copy.deadlineHelp}
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={copy.deadlineAmount} required>
                            {(attributes) => (
                                <Input
                                    {...attributes}
                                    inputMode="numeric"
                                    maxLength={3}
                                    value={deadline.amount}
                                    onChange={(event) =>
                                        onChange(
                                            {
                                                ...deadline,
                                                amount: event.target.value,
                                            },
                                            `${id}:amount`,
                                        )
                                    }
                                />
                            )}
                        </Field>
                        <Field label={copy.deadlineUnit}>
                            {(attributes) => (
                                <Select
                                    {...attributes}
                                    value={deadline.unit}
                                    onChange={(event) =>
                                        onChange({
                                            ...deadline,
                                            unit: event.target
                                                .value as TimeUnit,
                                        })
                                    }
                                >
                                    {Object.entries(formCopy.units).map(
                                        ([unit, label]) => (
                                            <option key={unit} value={unit}>
                                                {label}
                                            </option>
                                        ),
                                    )}
                                </Select>
                            )}
                        </Field>
                    </div>
                    <Field label={copy.remind} hint={copy.remindHint}>
                        {(attributes) => (
                            <Input
                                {...attributes}
                                inputMode="numeric"
                                maxLength={3}
                                value={deadline.remind}
                                onChange={(event) =>
                                    onChange(
                                        {
                                            ...deadline,
                                            remind: event.target.value,
                                        },
                                        `${id}:remind`,
                                    )
                                }
                            />
                        )}
                    </Field>
                    {!group && (
                        <div>
                            <Checkbox
                                label={copy.escalate}
                                checked={deadline.escalate}
                                onChange={(event) =>
                                    onChange({
                                        ...deadline,
                                        escalate: event.target.checked,
                                    })
                                }
                            />
                            <p className="text-sm text-ink-secondary">
                                {copy.escalateHint}
                            </p>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

function StepPanel({
    place,
    step,
    fields,
    problems,
    onChange,
}: {
    place: PickerPlace;
    step: StepDraft;
    fields: FormField[];
    problems: Problem[];
    onChange: (next: StepDraft, tag?: string) => void;
}) {
    // Giữ điều kiện đang chọn trong danh sách, kể cả khi ô đó vừa đổi kiểu hoặc bị xóa.
    const usable = fields.filter(
        (item) => item.id === step.fieldId || decides(item),
    );
    const field = fields.find(({ id }) => id === step.fieldId);
    const group = isGroup(step.approver);
    return (
        <>
            <Problems of={step.key} all={problems} />
            <Field label={copy.stepName} hint={copy.stepNameHint} optional>
                {(attributes) => (
                    <Input
                        {...attributes}
                        maxLength={60}
                        value={step.name}
                        onChange={(event) =>
                            onChange(
                                { ...step, name: event.target.value },
                                `${step.key}:name`,
                            )
                        }
                    />
                )}
            </Field>
            <ApproverSelect
                {...place}
                label={copy.approver}
                value={step.approver}
                groups
                onChange={(approver) =>
                    onChange({
                        ...step,
                        approver,
                        // Nhóm đứng một mình trong bước.
                        others: isGroup(approver) ? [] : step.others,
                    })
                }
            />
            <People
                place={place}
                people={step.others}
                label={copy.other}
                onChange={(others) => onChange({ ...step, others })}
            />
            {step.others.length > 0 && (
                <Field label={copy.mode} hint={copy.modeHint}>
                    {(attributes) => (
                        <Select
                            {...attributes}
                            value={step.mode}
                            onChange={(event) =>
                                onChange({
                                    ...step,
                                    mode: event.target.value as StepMode,
                                })
                            }
                        >
                            {Object.entries(formCopy.modes).map(
                                ([mode, label]) => (
                                    <option key={mode} value={mode}>
                                        {label}
                                    </option>
                                ),
                            )}
                        </Select>
                    )}
                </Field>
            )}
            {!group && (
                <Button
                    variant="outline"
                    size="small"
                    className="justify-self-start"
                    disabled={step.others.length >= limits.others}
                    onClick={() =>
                        onChange({
                            ...step,
                            others: [...step.others, newOther()],
                        })
                    }
                >
                    {copy.addOther}
                </Button>
            )}
            <Field label={copy.when}>
                {(attributes) => (
                    <Select
                        {...attributes}
                        value={step.fieldId}
                        onChange={(event) =>
                            onChange({
                                ...step,
                                fieldId: event.target.value,
                                atLeast: "",
                                optionIds: [],
                            })
                        }
                    >
                        <option value="">{copy.always}</option>
                        {step.fieldId && !field && (
                            <option value={step.fieldId}>
                                {copy.whenField(copy.deletedField)}
                            </option>
                        )}
                        {usable.map(({ id }) => (
                            <option key={id} value={id}>
                                {copy.whenField(fieldName(fields, id))}
                            </option>
                        ))}
                    </Select>
                )}
            </Field>
            {field && ["NUMBER", "MONEY", "PERIOD"].includes(field.kind) && (
                <Field
                    label={copy.atLeast}
                    hint={copy.atLeastHint(leastUnit(field))}
                    required
                >
                    {(attributes) => (
                        <Input
                            {...attributes}
                            inputMode="decimal"
                            maxLength={20}
                            value={step.atLeast}
                            onChange={(event) =>
                                onChange(
                                    { ...step, atLeast: event.target.value },
                                    step.key,
                                )
                            }
                        />
                    )}
                </Field>
            )}
            {field?.kind === "CHOICE" && (
                <Options
                    legend={copy.anyOption}
                    options={(field.options ?? []).map(({ id, label }, at) => ({
                        id,
                        name: label.trim() || copy.option(at + 1),
                    }))}
                    values={step.optionIds}
                    onChange={(optionIds) => onChange({ ...step, optionIds })}
                />
            )}
            <DeadlineFields
                id={step.key}
                deadline={step.deadline}
                group={group}
                onChange={(deadline, tag) =>
                    onChange({ ...step, deadline }, tag)
                }
            />
        </>
    );
}

function Options({
    legend,
    hint,
    options,
    values,
    onChange,
}: {
    legend: string;
    hint?: string;
    options: Unit[];
    values: string[];
    onChange: (values: string[]) => void;
}) {
    // Mục đã ngừng dùng vẫn hiện để bỏ chọn được.
    const gone = values.filter((id) => !options.some((item) => item.id === id));
    return (
        <fieldset>
            <legend className="text-sm font-semibold">{legend}</legend>
            {hint && <p className="text-sm text-ink-secondary">{hint}</p>}
            <div className="max-h-64 overflow-y-auto">
                {[
                    ...options,
                    ...gone.map((id) => ({ id, name: copy.archived })),
                ].map(({ id, name }) => (
                    <Checkbox
                        key={id}
                        label={name}
                        checked={values.includes(id)}
                        onChange={(event) =>
                            onChange(
                                event.target.checked
                                    ? [...values, id]
                                    : values.filter((value) => value !== id),
                            )
                        }
                    />
                ))}
            </div>
        </fieldset>
    );
}

/** Cách tìm người duyệt, và phần chọn thêm khi cách đó cần. */
function ApproverSelect({
    workspaceId,
    directory,
    label,
    value,
    groups,
    informing,
    onPerson,
    onChange,
}: PickerPlace & {
    label: string;
    value: string;
    /** Cho chọn cả nhóm. */
    groups?: boolean;
    /** Chọn người được báo, không phải người duyệt. */
    informing?: boolean;
    onChange: (value: string) => void;
}) {
    const { positions, departments, people } = directory;
    const options = approverOptions(positions).filter(
        (option) => groups || option.value !== "GROUP",
    );
    const { kind, positionId, departmentId, memberId } = fromValue(value);
    const chosen = ["PERSON", "HEAD_OF", "GROUP"].includes(kind) ? kind : value;
    const department = (
        id: string,
        empty: string,
        change: (id: string) => void,
        required?: boolean,
    ) => (
        <UnitSelect
            label={copy.department}
            hint={required ? undefined : copy.departmentsHint}
            required={required}
            empty={empty}
            units={departments}
            value={id}
            onChange={change}
        />
    );
    return (
        <>
            <Field label={label} required>
                {(attributes) => (
                    <Select
                        {...attributes}
                        value={chosen}
                        onChange={(event) => onChange(event.target.value)}
                    >
                        {!options.some((option) => option.value === chosen) && (
                            <option value={chosen}>{copy.archived}</option>
                        )}
                        {options.map((option) => (
                            <option key={option.value} value={option.value}>
                                {option.label}
                            </option>
                        ))}
                    </Select>
                )}
            </Field>
            {kind === "PERSON" && (
                <ColleaguePicker
                    workspaceId={workspaceId}
                    label={informing ? copy.informedName : copy.personName}
                    required
                    value={
                        memberId
                            ? {
                                  id: memberId,
                                  name: people[memberId] ?? formCopy.person,
                              }
                            : undefined
                    }
                    onChange={(person) => {
                        if (person) onPerson(person.id, person.name);
                        onChange(`PERSON:${person?.id ?? ""}`);
                    }}
                />
            )}
            {kind === "HEAD_OF" &&
                department(
                    departmentId ?? "",
                    copy.chooseDepartment,
                    (id) => onChange(`HEAD_OF:${id}`),
                    true,
                )}
            {kind === "GROUP" && (
                <>
                    {department(departmentId ?? "", copy.anyDepartment, (id) =>
                        onChange(`GROUP:${id}:${positionId ?? ""}`),
                    )}
                    <UnitSelect
                        label={copy.groupPosition}
                        hint={
                            informing ? copy.informedGroupHint : copy.groupHint
                        }
                        empty={copy.anyPosition}
                        units={positions}
                        value={positionId ?? ""}
                        onChange={(id) =>
                            onChange(`GROUP:${departmentId ?? ""}:${id}`)
                        }
                    />
                </>
            )}
        </>
    );
}

function UnitSelect({
    label,
    hint,
    required,
    empty,
    units,
    value,
    onChange,
}: {
    label: string;
    hint?: string;
    required?: boolean;
    empty: string;
    units: Unit[];
    value: string;
    onChange: (id: string) => void;
}) {
    return (
        <Field label={label} hint={hint} required={required}>
            {(attributes) => (
                <Select
                    {...attributes}
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                >
                    <option value="">{empty}</option>
                    {value && !nameOf(units, value) && (
                        <option value={value}>{copy.archived}</option>
                    )}
                    {units.map(({ id, name }) => (
                        <option key={id} value={id}>
                            {name}
                        </option>
                    ))}
                </Select>
            )}
        </Field>
    );
}

function ForkPanel({
    fork,
    select,
    onChange,
}: {
    fork: ForkDraft;
    select: (key: string) => void;
    onChange: (next: ForkDraft) => void;
}) {
    return (
        <>
            <p className="text-sm text-ink-secondary">{copy.forkHelp}</p>
            <Button
                variant="outline"
                size="small"
                className="justify-self-start"
                disabled={fork.branches.length >= limits.branches}
                onClick={() => {
                    // Nhánh mới đứng trước nhánh còn lại.
                    const branch = newBranch({
                        name: freeName(fork.branches),
                    });
                    onChange({
                        ...fork,
                        branches: insertAt(
                            fork.branches,
                            fork.branches.length - 1,
                            branch,
                        ),
                    });
                    select(branch.key);
                }}
            >
                {copy.addBranch}
            </Button>
        </>
    );
}

function freeName(branches: BranchDraft[]) {
    let index = branches.length;
    while (branches.some(({ name }) => name.trim() === copy.branchName(index)))
        index++;
    return copy.branchName(index);
}

function BranchPanel({
    branch,
    fork,
    index,
    fields,
    directory,
    problems,
    onChange,
    onRemoved,
}: {
    branch: BranchDraft;
    fork: ForkDraft;
    index: number;
    fields: FormField[];
    directory: Directory;
    problems: Problem[];
    onChange: (branches: BranchDraft[], tag?: string) => void;
    onRemoved: () => void;
}) {
    const { branches } = fork;
    const { checks } = branch;
    const change = (next: Partial<BranchDraft>, tag?: string) =>
        onChange(replaceAt(branches, index, { ...branch, ...next }), tag);
    return (
        <>
            <PanelHeader
                title={copy.branch(branchName(branch, index))}
                sideways
                fixed={!checks}
                first={index === 0}
                last={index >= branches.length - 2}
                onMove={(by) => onChange(moveTo(branches, index, index + by))}
                onRemove={
                    branches.length > 2
                        ? () => {
                              onChange(replaceAt(branches, index));
                              onRemoved();
                          }
                        : undefined
                }
            />
            <Problems of={branch.key} all={problems} />
            <Field label={copy.branchLabel} hint={copy.branchHint} required>
                {(attributes) => (
                    <Input
                        {...attributes}
                        maxLength={60}
                        value={branch.name}
                        onChange={(event) =>
                            change({ name: event.target.value }, branch.key)
                        }
                    />
                )}
            </Field>
            {!checks ? (
                <p className="text-sm text-ink-secondary">
                    {copy.otherwiseHelp}
                </p>
            ) : (
                <>
                    {checks.length > 1 && (
                        <Field label={copy.match}>
                            {(attributes) => (
                                <Select
                                    {...attributes}
                                    value={branch.match}
                                    onChange={(event) =>
                                        change({
                                            match: event.target.value as Match,
                                        })
                                    }
                                >
                                    {Object.entries(copy.matches).map(
                                        ([match, label]) => (
                                            <option key={match} value={match}>
                                                {label}
                                            </option>
                                        ),
                                    )}
                                </Select>
                            )}
                        </Field>
                    )}
                    {checks.map((check, at) => (
                        <CheckEditor
                            key={check.key}
                            title={copy.check(at + 1)}
                            check={check}
                            fields={fields}
                            directory={directory}
                            onChange={(next, tag) =>
                                change(
                                    { checks: replaceAt(checks, at, next) },
                                    tag,
                                )
                            }
                            onRemove={
                                checks.length > 1
                                    ? () =>
                                          change({
                                              checks: replaceAt(checks, at),
                                          })
                                    : undefined
                            }
                        />
                    ))}
                    <Button
                        variant="outline"
                        size="small"
                        className="justify-self-start"
                        disabled={checks.length >= limits.checks}
                        onClick={() =>
                            change({ checks: [...checks, newCheck()] })
                        }
                    >
                        {copy.addCheck}
                    </Button>
                </>
            )}
        </>
    );
}

function CheckEditor({
    title,
    check,
    fields,
    directory,
    onChange,
    onRemove,
}: {
    title: string;
    check: CheckDraft;
    fields: FormField[];
    directory: Directory;
    onChange: (next: CheckDraft, tag?: string) => void;
    onRemove?: () => void;
}) {
    const field = fields.find(({ id }) => id === check.subject);
    const usable = fields.filter(
        (item) => item.id === check.subject || decides(item),
    );
    const requester = {
        DEPARTMENT: copy.requesterDepartment,
        POSITION: copy.requesterPosition,
    };
    const gone = check.subject && !(check.subject in requester) && !field;
    const needs = bounds(check.operator);
    const units =
        check.subject === "DEPARTMENT"
            ? directory.departments
            : check.subject === "POSITION"
              ? directory.positions
              : (field?.options ?? []).map(({ id, label }, at) => ({
                    id,
                    name: label.trim() || copy.option(at + 1),
                }));
    const listed = operatorsFor(check.subject, fields).includes("IN");
    return (
        <fieldset className="grid min-w-0 gap-4 rounded-control border border-border p-3">
            <legend className="sr-only">{title}</legend>
            <div className="flex items-center justify-between gap-2">
                <span aria-hidden className="text-sm font-semibold">
                    {title}
                </span>
                {onRemove && (
                    <IconButton
                        label={`${copy.remove}: ${title}`}
                        onClick={onRemove}
                    >
                        <Trash2 aria-hidden />
                    </IconButton>
                )}
            </div>
            <Field label={copy.subject} required>
                {(attributes) => (
                    <Select
                        {...attributes}
                        value={check.subject}
                        onChange={(event) => {
                            const subject = event.target.value;
                            const [operator = "IN"] = operatorsFor(
                                subject,
                                fields,
                            );
                            onChange(
                                newCheck({ key: check.key, subject, operator }),
                            );
                        }}
                    >
                        <option value="">{copy.chooseSubject}</option>
                        {gone && (
                            <option value={check.subject}>
                                {copy.deletedField}
                            </option>
                        )}
                        {usable.map(({ id }) => (
                            <option key={id} value={id}>
                                {fieldName(fields, id)}
                            </option>
                        ))}
                        {Object.entries(requester).map(([value, label]) => (
                            <option key={value} value={value}>
                                {label}
                            </option>
                        ))}
                    </Select>
                )}
            </Field>
            {check.subject && !gone && (
                <Field label={copy.operator}>
                    {(attributes) => (
                        <Select
                            {...attributes}
                            value={check.operator}
                            onChange={(event) =>
                                onChange({
                                    ...check,
                                    operator: event.target.value as Operator,
                                })
                            }
                        >
                            {operatorsFor(check.subject, fields).map(
                                (operator) => (
                                    <option key={operator} value={operator}>
                                        {copy.operators[operator]}
                                    </option>
                                ),
                            )}
                        </Select>
                    )}
                </Field>
            )}
            {field && !listed && (
                <div className="grid gap-4">
                    {(["from", "to"] as const).map(
                        (end) =>
                            needs[end] && (
                                <Field
                                    key={end}
                                    label={
                                        end === "to" && !needs.from
                                            ? copy.below
                                            : copy[end]
                                    }
                                    hint={copy.amountHint(leastUnit(field))}
                                    required
                                >
                                    {(attributes) => (
                                        <Input
                                            {...attributes}
                                            inputMode="decimal"
                                            maxLength={20}
                                            value={check[end]}
                                            onChange={(event) =>
                                                onChange(
                                                    {
                                                        ...check,
                                                        [end]: event.target
                                                            .value,
                                                    },
                                                    check.key + end,
                                                )
                                            }
                                        />
                                    )}
                                </Field>
                            ),
                    )}
                </div>
            )}
            {check.subject && !gone && listed && (
                <Options
                    legend={copy.values}
                    hint={
                        check.subject === "DEPARTMENT"
                            ? copy.departmentsHint
                            : undefined
                    }
                    options={units}
                    values={check.values}
                    onChange={(values) => onChange({ ...check, values })}
                />
            )}
        </fieldset>
    );
}
