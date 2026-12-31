import { useState } from "react";
import { PageHeader } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Pagination, StatusBadge, Table, Tabs } from "@/components/ui/display";
import {
    Alert,
    EmptyState,
    ErrorState,
    LoadingState,
    Toast,
} from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { ConfirmationDialog, Dialog } from "@/components/ui/overlay";
import { ui } from "@/i18n/ui";
import { isOk, pageCount, type PageResult } from "@/lib/api";
import { formatDate, parseDate, todayIso } from "@/lib/date";
import { apiMessage } from "../session/copy";
import { useResource, useSession, type Workspace } from "../session/session";
import { ColleaguePicker, type Person } from "./ColleaguePicker";
import { copy } from "./copy";
import { SaveForm } from "./SaveForm";

type Unit = {
    id: string;
    name: string;
    parentId?: string | null;
    headId?: string | null;
    head?: string | null;
    headActive?: boolean;
};
type Current = {
    membershipId: string;
    displayName: string;
    department: string | null;
    position: string | null;
    manager: string | null;
    managerActive: boolean;
    nextChange: string | null;
};
type Period = {
    validFrom: string;
    departmentId: string | null;
    department: string | null;
    positionId: string | null;
    position: string | null;
    managerId: string | null;
    manager: string | null;
};
type Kind = "departments" | "positions";

export function OrganizationPage({ workspace }: { workspace: Workspace }) {
    const base = `/api/workspaces/${workspace.id}` as const;
    const [page, setPage] = useState(1);
    const people = useResource<PageResult<Current>>(
        `${base}/assignments?page=${page}`,
    );
    const departments = useResource<Unit[]>(`${base}/departments`);
    const positions = useResource<Unit[]>(`${base}/positions`);
    const [notice, setNotice] = useState<string>();

    function saved() {
        setNotice(copy.saved);
        people.reload();
        departments.reload();
        positions.reload();
    }

    const error = people.error ?? departments.error ?? positions.error;
    return (
        <>
            <PageHeader title={copy.title} description={copy.description} />
            {error ? (
                <ErrorState
                    description={error}
                    onRetry={() => {
                        people.reload();
                        departments.reload();
                        positions.reload();
                    }}
                />
            ) : !departments.data || !positions.data ? (
                <LoadingState skeleton />
            ) : (
                <Tabs
                    label={copy.title}
                    items={[
                        {
                            id: "people",
                            label: copy.people,
                            content: people.data ? (
                                <People
                                    workspace={workspace}
                                    people={people.data}
                                    departments={departments.data}
                                    positions={positions.data}
                                    onPage={setPage}
                                    onSaved={saved}
                                />
                            ) : (
                                <LoadingState skeleton />
                            ),
                        },
                        {
                            id: "departments",
                            label: copy.departments,
                            content: (
                                <Units
                                    kind="departments"
                                    workspaceId={workspace.id}
                                    units={departments.data}
                                    onSaved={saved}
                                />
                            ),
                        },
                        {
                            id: "positions",
                            label: copy.positions,
                            content: (
                                <Units
                                    kind="positions"
                                    workspaceId={workspace.id}
                                    units={positions.data}
                                    onSaved={saved}
                                />
                            ),
                        },
                    ]}
                />
            )}
            <Toast message={notice} dismiss={() => setNotice(undefined)} />
        </>
    );
}

function People({
    workspace,
    people,
    departments,
    positions,
    onPage,
    onSaved,
}: {
    workspace: Workspace;
    people: PageResult<Current>;
    departments: Unit[];
    positions: Unit[];
    onPage: (page: number) => void;
    onSaved: () => void;
}) {
    return (
        <div className="grid gap-4">
            <Table
                caption={copy.people}
                rows={people.items}
                rowKey={(person) => person.membershipId}
                columns={[
                    {
                        id: "name",
                        label: copy.name,
                        cell: ({ displayName }) => (
                            <span className="font-semibold">{displayName}</span>
                        ),
                    },
                    {
                        id: "department",
                        label: copy.department,
                        cell: ({ department }) => department ?? "–",
                    },
                    {
                        id: "position",
                        label: copy.position,
                        cell: ({ position }) => position ?? "–",
                    },
                    {
                        id: "manager",
                        label: copy.manager,
                        cell: ({ manager, managerActive }) =>
                            manager ? (
                                <>
                                    {manager}{" "}
                                    {!managerActive && (
                                        <StatusBadge tone="warning">
                                            {copy.managerRevoked}
                                        </StatusBadge>
                                    )}
                                </>
                            ) : (
                                "–"
                            ),
                    },
                    {
                        id: "next",
                        label: copy.nextChange,
                        cell: ({ nextChange }) =>
                            nextChange ? formatDate(nextChange) : "–",
                    },
                    {
                        id: "actions",
                        label: copy.actions,
                        align: "end",
                        cell: (person) => (
                            <div className="text-start">
                                <Dialog
                                    trigger={copy.assign}
                                    triggerLabel={copy.assignTitle(
                                        person.displayName,
                                    )}
                                    triggerSize="small"
                                    title={copy.assignTitle(person.displayName)}
                                    description={copy.assignDetail}
                                    sheet
                                >
                                    {(close) => (
                                        <AssignmentEditor
                                            workspaceId={workspace.id}
                                            person={person}
                                            departments={departments}
                                            positions={positions}
                                            onSaved={() => {
                                                close();
                                                onSaved();
                                            }}
                                        />
                                    )}
                                </Dialog>
                            </div>
                        ),
                    },
                ]}
                fallback={<EmptyState description={copy.noPeople} />}
            />
            {pageCount(people) > 1 && (
                <Pagination
                    page={people.page}
                    total={pageCount(people)}
                    onChange={onPage}
                />
            )}
        </div>
    );
}

function AssignmentEditor({
    workspaceId,
    person,
    departments,
    positions,
    onSaved,
}: {
    workspaceId: string;
    person: Current;
    departments: Unit[];
    positions: Unit[];
    onSaved: () => void;
}) {
    const path =
        `/api/workspaces/${workspaceId}/assignments/${person.membershipId}` as const;
    const history = useResource<Period[]>(path);
    const { call } = useSession();
    const [failure, setFailure] = useState<string>();
    if (history.error)
        return (
            <ErrorState description={history.error} onRetry={history.reload} />
        );
    if (!history.data) return <LoadingState />;
    const today = todayIso();
    const periods = history.data;
    const inForce = periods.find(({ validFrom }) => validFrom <= today);

    async function cancel(validFrom: string) {
        const result = await call("DELETE", `${path}/${validFrom}`);
        if (isOk(result)) onSaved();
        else setFailure(apiMessage(result));
    }

    return (
        <div className="grid gap-8">
            <AssignmentForm
                workspaceId={workspaceId}
                path={path}
                person={person}
                start={inForce}
                departments={departments}
                positions={positions}
                onSaved={onSaved}
            />
            <section className="grid gap-3">
                <h3 className="text-sm font-semibold">{copy.history}</h3>
                {failure && (
                    <div role="alert">
                        <Alert tone="error" title={copy.failed}>
                            {failure}
                        </Alert>
                    </div>
                )}
                {periods.length === 0 && (
                    <p className="text-sm text-ink-secondary">
                        {copy.noHistory}
                    </p>
                )}
                <ol className="grid gap-3">
                    {periods.map((period) => (
                        <li
                            key={period.validFrom}
                            className="grid gap-2 rounded-panel border border-border p-3 text-sm"
                        >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-semibold">
                                    {formatDate(period.validFrom)}
                                </span>
                                {period.validFrom > today ? (
                                    <StatusBadge tone="info">
                                        {copy.upcoming}
                                    </StatusBadge>
                                ) : period === inForce ? (
                                    <StatusBadge tone="success">
                                        {copy.inForce}
                                    </StatusBadge>
                                ) : (
                                    <StatusBadge tone="neutral">
                                        {copy.past}
                                    </StatusBadge>
                                )}
                            </div>
                            <p>
                                {copy.department}:{" "}
                                {period.department ?? copy.none}
                                <br />
                                {copy.position}: {period.position ?? copy.none}
                                <br />
                                {copy.manager}: {period.manager ?? copy.none}
                            </p>
                            {period.validFrom > today && (
                                <Button
                                    variant="outline"
                                    size="small"
                                    className="justify-self-start"
                                    onClick={() =>
                                        void cancel(period.validFrom)
                                    }
                                >
                                    {copy.cancelScheduled}
                                </Button>
                            )}
                        </li>
                    ))}
                </ol>
            </section>
        </div>
    );
}

function AssignmentForm({
    workspaceId,
    path,
    person,
    start,
    departments,
    positions,
    onSaved,
}: {
    workspaceId: string;
    path: `/${string}`;
    person: Current;
    start?: Period;
    departments: Unit[];
    positions: Unit[];
    onSaved: () => void;
}) {
    const { call } = useSession();
    const [date, setDate] = useState(formatDate(todayIso()));
    const [dateError, setDateError] = useState<string>();
    const [departmentId, setDepartment] = useState(start?.departmentId ?? "");
    const [positionId, setPosition] = useState(start?.positionId ?? "");
    const [manager, setManager] = useState<Person | undefined>(
        start?.managerId
            ? { id: start.managerId, name: start.manager ?? "" }
            : undefined,
    );
    return (
        <SaveForm
            onSaved={onSaved}
            submit={() => {
                const validFrom = parseDate(date);
                if (!validFrom || validFrom < todayIso()) {
                    setDateError(copy.dateError);
                    return;
                }
                setDateError(undefined);
                return call("PUT", `${path}/${validFrom}`, {
                    body: {
                        departmentId: departmentId || null,
                        positionId: positionId || null,
                        managerId: manager?.id ?? null,
                    },
                });
            }}
        >
            <Field
                label={copy.validFrom}
                hint={ui.dateHint}
                error={dateError}
                required
            >
                {(attributes) => (
                    <DateInput
                        {...attributes}
                        label={copy.validFrom}
                        value={date}
                        onChange={(value) => {
                            setDate(value);
                            setDateError(undefined);
                        }}
                        min={todayIso()}
                    />
                )}
            </Field>
            <Field label={copy.department} optional>
                {(attributes) => (
                    <Select
                        {...attributes}
                        value={departmentId}
                        onChange={(event) => setDepartment(event.target.value)}
                    >
                        <option value="">{copy.none}</option>
                        <UnitOptions units={departments} />
                    </Select>
                )}
            </Field>
            <Field label={copy.position} optional>
                {(attributes) => (
                    <Select
                        {...attributes}
                        value={positionId}
                        onChange={(event) => setPosition(event.target.value)}
                    >
                        <option value="">{copy.none}</option>
                        <UnitOptions units={positions} />
                    </Select>
                )}
            </Field>
            <ColleaguePicker
                workspaceId={workspaceId}
                label={copy.manager}
                value={manager}
                onChange={setManager}
                exclude={person.membershipId}
            />
        </SaveForm>
    );
}

/** Xếp phòng ban con ngay sau phòng ban cha, kèm đường dẫn đầy đủ. */
export function arrange(units: readonly Unit[]) {
    const result: { unit: Unit; path: string; depth: number }[] = [];
    const visit = (parentId: string | null, prefix: string, depth: number) => {
        for (const unit of units)
            if ((unit.parentId ?? null) === parentId) {
                const path = prefix ? `${prefix} / ${unit.name}` : unit.name;
                result.push({ unit, path, depth });
                visit(unit.id, path, depth + 1);
            }
    };
    visit(null, "", 0);
    return result;
}

function UnitOptions({ units }: { units: readonly Unit[] }) {
    return arrange(units).map(({ unit, path }) => (
        <option key={unit.id} value={unit.id}>
            {path}
        </option>
    ));
}

function Units({
    kind,
    workspaceId,
    units,
    onSaved,
}: {
    kind: Kind;
    workspaceId: string;
    units: Unit[];
    onSaved: () => void;
}) {
    const base = `/api/workspaces/${workspaceId}` as const;
    const { call } = useSession();
    const [failure, setFailure] = useState<string>();
    const tree = kind === "departments";
    const nameLabel = tree ? copy.departmentName : copy.positionName;

    async function archive(unit: Unit) {
        setFailure(undefined);
        const result = await call("DELETE", `${base}/${kind}/${unit.id}`);
        if (isOk(result)) onSaved();
        else setFailure(apiMessage(result));
    }

    const editor = (unit?: Unit) => {
        const title = tree
            ? unit
                ? copy.editDepartment
                : copy.addDepartment
            : unit
              ? copy.editPosition
              : copy.addPosition;
        return (
            <Dialog
                // Dữ liệu đổi thì mở form mới với giá trị mới.
                key={
                    unit
                        ? `${unit.name}/${unit.parentId}/${unit.headId}`
                        : units.length
                }
                trigger={unit ? copy.edit : title}
                triggerLabel={unit && `${copy.edit} ${unit.name}`}
                triggerSize={unit && "small"}
                triggerVariant={unit ? "outline" : "primary"}
                title={title}
            >
                {(close) => (
                    <UnitForm
                        kind={kind}
                        workspaceId={workspaceId}
                        unit={unit}
                        units={units}
                        nameLabel={nameLabel}
                        onSaved={() => {
                            close();
                            onSaved();
                        }}
                    />
                )}
            </Dialog>
        );
    };

    return (
        <div className="grid gap-4">
            <div>{editor()}</div>
            {failure && (
                <div role="alert">
                    <Alert tone="error" title={copy.failed}>
                        {failure}
                    </Alert>
                </div>
            )}
            <Table
                caption={tree ? copy.departments : copy.positions}
                rows={arrange(units)}
                rowKey={({ unit }) => unit.id}
                columns={[
                    {
                        id: "name",
                        label: nameLabel,
                        cell: ({ unit, depth }) => (
                            <span
                                className="font-semibold"
                                style={{ paddingInlineStart: `${depth}rem` }}
                            >
                                {unit.name}
                            </span>
                        ),
                    },
                    ...(tree
                        ? [
                              {
                                  id: "head",
                                  label: copy.head,
                                  cell: ({ unit }: { unit: Unit }) =>
                                      unit.head ? (
                                          <>
                                              {unit.head}{" "}
                                              {!unit.headActive && (
                                                  <StatusBadge tone="warning">
                                                      {copy.managerRevoked}
                                                  </StatusBadge>
                                              )}
                                          </>
                                      ) : (
                                          "–"
                                      ),
                              },
                          ]
                        : []),
                    {
                        id: "actions",
                        label: copy.actions,
                        align: "end",
                        cell: ({ unit }) => (
                            <div className="flex justify-end gap-2 text-start">
                                {editor(unit)}
                                <ConfirmationDialog
                                    trigger={copy.archive}
                                    triggerLabel={`${copy.archive} ${unit.name}`}
                                    triggerSize="small"
                                    title={copy.archiveTitle(unit.name)}
                                    description={copy.archiveDetail}
                                    confirmLabel={copy.archive}
                                    onConfirm={() => void archive(unit)}
                                />
                            </div>
                        ),
                    },
                ]}
                fallback={
                    <EmptyState
                        description={
                            tree ? copy.noDepartments : copy.noPositions
                        }
                    />
                }
            />
        </div>
    );
}

function UnitForm({
    kind,
    workspaceId,
    unit,
    units,
    nameLabel,
    onSaved,
}: {
    kind: Kind;
    workspaceId: string;
    unit?: Unit;
    units: Unit[];
    nameLabel: string;
    onSaved: () => void;
}) {
    const base = `/api/workspaces/${workspaceId}` as const;
    const { call } = useSession();
    const [name, setName] = useState(unit?.name ?? "");
    const [parentId, setParent] = useState(unit?.parentId ?? "");
    // Người đã bị thu hồi quyền không giữ lại được, nên phải chọn người khác.
    const [head, setHead] = useState<Person | undefined>(
        unit?.headId && unit.headActive
            ? { id: unit.headId, name: unit.head ?? "" }
            : undefined,
    );
    const [error, setError] = useState<string>();
    return (
        <SaveForm
            onSaved={onSaved}
            submit={() => {
                if (!name.trim()) {
                    setError(`Nhập ${nameLabel.toLowerCase()}.`);
                    return;
                }
                setError(undefined);
                const body =
                    kind === "departments"
                        ? {
                              name: name.trim(),
                              parentId: parentId || null,
                              headId: head?.id ?? null,
                          }
                        : { name: name.trim() };
                return unit
                    ? call("PUT", `${base}/${kind}/${unit.id}`, { body })
                    : call("POST", `${base}/${kind}`, { body });
            }}
        >
            <Field label={nameLabel} error={error} required>
                {(attributes) => (
                    <Input
                        {...attributes}
                        maxLength={100}
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                    />
                )}
            </Field>
            {kind === "departments" && (
                <Field label={copy.parent} optional>
                    {(attributes) => (
                        <Select
                            {...attributes}
                            value={parentId}
                            onChange={(event) => setParent(event.target.value)}
                        >
                            <option value="">{copy.topLevel}</option>
                            <UnitOptions
                                units={units.filter(
                                    ({ id }) => id !== unit?.id,
                                )}
                            />
                        </Select>
                    )}
                </Field>
            )}
            {kind === "departments" && (
                <ColleaguePicker
                    workspaceId={workspaceId}
                    label={copy.head}
                    value={head}
                    onChange={setHead}
                />
            )}
        </SaveForm>
    );
}
