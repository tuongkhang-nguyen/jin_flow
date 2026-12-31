import { Trash2 } from "lucide-react";
import { useState } from "react";
import { Navigate } from "react-router";
import { PageHeader, Section } from "@/components/layout/page";
import { Button, IconButton } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import {
    Card,
    Pagination,
    StatusBadge,
    Table,
    type TableColumn,
} from "@/components/ui/display";
import {
    Alert,
    EmptyState,
    ErrorState,
    LoadingState,
    Toast,
} from "@/components/ui/feedback";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { ConfirmationDialog, Dialog } from "@/components/ui/overlay";
import { ui } from "@/i18n/ui";
import { isOk, pageCount, type ApiResult, type PageResult } from "@/lib/api";
import { formatDate, parseDate, todayIso } from "@/lib/date";
import { SaveForm } from "../organization/SaveForm";
import { apiMessage } from "../session/copy";
import {
    can,
    requestsPath,
    useResource,
    useSession,
    type Workspace,
} from "../session/session";
import {
    catalogDraft,
    formatDays,
    parseCatalog,
    parseDays,
    parseRules,
    rulesDraft,
    timeOptions,
    type Balance,
    type CatalogDraft,
    type DatedRules,
    type LeaveCatalog,
    type LeaveRules,
    type RulesDraft,
    type Weekday,
} from "./leave";
import { leaveCopy as copy } from "./leaveCopy";
import { TimeSelect } from "./LeaveForm";
import { SectionLinks, useWorkspace } from "./RequestPages";

type MemberBalance = Omit<Balance, "year"> & {
    membershipId: string;
    displayName: string;
    individual: boolean;
    startedOn: string | null;
    endedOn: string | null;
};
type Managed = { revision: number; catalog: LeaveCatalog; rules: DatedRules[] };

export function LeavePolicyPage() {
    const workspace = useWorkspace();
    return can(workspace, "LEAVE_BALANCE_READ") ? (
        <LeavePolicyView workspace={workspace} />
    ) : (
        <Navigate to={requestsPath(workspace.id)} replace />
    );
}

function LeavePolicyView({ workspace }: { workspace: Workspace }) {
    const admin = can(workspace, "LEAVE_POLICY_MANAGE");
    const path = `/api/workspaces/${workspace.id}/leave-policy` as const;
    const stored = useResource<Managed>(admin ? path : null);
    const [notice, setNotice] = useState<string>();
    // Số ngày phép phụ thuộc quy định, nên tải lại sau mỗi lần lưu.
    const [saves, setSaves] = useState(0);
    function saved(message: string) {
        setNotice(message);
        setSaves((count) => count + 1);
        stored.reload();
    }
    return (
        <>
            <PageHeader
                title={admin ? copy.title : copy.balances}
                description={admin ? copy.titleDetail : copy.balancesDetail}
            />
            <SectionLinks workspace={workspace} />
            <div className="grid gap-8">
                <Balances
                    key={saves}
                    workspace={workspace}
                    onSaved={() => setNotice(copy.entitledSaved)}
                />
                {admin &&
                    (stored.error ? (
                        <ErrorState
                            description={stored.error}
                            onRetry={stored.reload}
                        />
                    ) : !stored.data ? (
                        <LoadingState />
                    ) : (
                        <>
                            <Section title={copy.rules}>
                                <Rules
                                    key={JSON.stringify(stored.data.rules)}
                                    path={path}
                                    stored={stored.data}
                                    onSaved={saved}
                                />
                            </Section>
                            <Section title={copy.catalog}>
                                <CatalogForm
                                    key={JSON.stringify(stored.data.catalog)}
                                    path={path}
                                    stored={stored.data}
                                    onSaved={() => saved(copy.saved)}
                                />
                            </Section>
                        </>
                    ))}
            </div>
            <Toast message={notice} dismiss={() => setNotice(undefined)} />
        </>
    );
}

function Balances({
    workspace,
    onSaved,
}: {
    workspace: Workspace;
    onSaved: () => void;
}) {
    const base = `/api/workspaces/${workspace.id}/leave-balances` as const;
    const thisYear = Number(todayIso().slice(0, 4));
    const [year, setYear] = useState(thisYear);
    const [former, setFormer] = useState(false);
    const [page, setPage] = useState(1);
    const balances = useResource<PageResult<MemberBalance>>(
        `${base}?year=${year}&former=${former}&page=${page}`,
    );
    const total = balances.data ? pageCount(balances.data) : 1;
    if (page > total) setPage(total);
    const date = (value: string | null) => (value ? formatDate(value) : "–");
    const columns: TableColumn<MemberBalance>[] = [
        {
            id: "member",
            label: copy.member,
            cell: ({ displayName }) => (
                <span className="font-semibold">{displayName}</span>
            ),
        },
        {
            id: "started",
            label: copy.startedOn,
            cell: ({ startedOn }) => date(startedOn),
        },
        ...(former
            ? [
                  {
                      id: "ended",
                      label: copy.endedOn,
                      cell: ({ endedOn }: MemberBalance) => date(endedOn),
                  },
              ]
            : []),
        {
            id: "entitled",
            label: copy.entitled,
            cell: ({ entitled, individual }) => (
                <span className="flex flex-wrap items-center gap-2">
                    {formatDays(entitled)}
                    {individual && (
                        <StatusBadge tone="info">{copy.individual}</StatusBadge>
                    )}
                </span>
            ),
        },
        {
            id: "used",
            label: copy.used,
            cell: ({ used }) => formatDays(used),
        },
        {
            id: "pending",
            label: copy.pending,
            cell: ({ pending }) => formatDays(pending),
        },
        {
            id: "left",
            label: copy.left,
            cell: ({ remaining }) => formatDays(remaining),
        },
        ...(can(workspace, "LEAVE_BALANCE_MANAGE")
            ? [
                  {
                      id: "actions",
                      label: copy.actions,
                      align: "end" as const,
                      cell: (row: MemberBalance) => (
                          <Dialog
                              trigger={copy.edit}
                              triggerLabel={`${copy.edit}: ${row.displayName}`}
                              triggerSize="small"
                              title={copy.editTitle(row.displayName, year)}
                              description={copy.editHelp}
                          >
                              {(close) => (
                                  <MemberForm
                                      path={`${base}/${row.membershipId}`}
                                      year={year}
                                      row={row}
                                      onSaved={() => {
                                          close();
                                          onSaved();
                                          balances.reload();
                                      }}
                                  />
                              )}
                          </Dialog>
                      ),
                  },
              ]
            : []),
    ];
    return (
        <Section title={copy.balances}>
            <div className="flex flex-wrap gap-4">
                <div className="w-32">
                    <Field label={copy.year}>
                        {(props) => (
                            <Select
                                {...props}
                                value={year}
                                onChange={(event) =>
                                    setYear(Number(event.target.value))
                                }
                            >
                                {[thisYear - 1, thisYear, thisYear + 1].map(
                                    (value) => (
                                        <option key={value}>{value}</option>
                                    ),
                                )}
                            </Select>
                        )}
                    </Field>
                </div>
                <div className="w-48">
                    <Field label={copy.group}>
                        {(props) => (
                            <Select
                                {...props}
                                value={String(former)}
                                onChange={(event) => {
                                    setFormer(event.target.value === "true");
                                    setPage(1);
                                }}
                            >
                                <option value="false">{copy.current}</option>
                                <option value="true">{copy.former}</option>
                            </Select>
                        )}
                    </Field>
                </div>
            </div>
            {former && (
                <p className="text-sm text-ink-secondary">{copy.formerHelp}</p>
            )}
            {balances.error ? (
                <ErrorState
                    description={balances.error}
                    onRetry={balances.reload}
                />
            ) : !balances.data ? (
                <LoadingState skeleton />
            ) : (
                <Table
                    caption={copy.balances}
                    fallback={<EmptyState description={copy.noFormer} />}
                    rows={balances.data.items}
                    rowKey={({ membershipId }) => membershipId}
                    columns={columns}
                />
            )}
            {total > 1 && (
                <Pagination page={page} total={total} onChange={setPage} />
            )}
        </Section>
    );
}

type MemberErrors = { startedOn?: string; endedOn?: string; days?: string };

function MemberForm({
    path,
    year,
    row,
    onSaved,
}: {
    path: `/${string}`;
    year: number;
    row: MemberBalance;
    onSaved: () => void;
}) {
    const { call } = useSession();
    const text = (date: string | null) => (date ? formatDate(date) : "");
    const [start, setStart] = useState(text(row.startedOn));
    const [end, setEnd] = useState(text(row.endedOn));
    const [own, setOwn] = useState(
        row.individual ? String(row.entitled).replace(".", ",") : "",
    );
    const [errors, setErrors] = useState<MemberErrors>({});

    function submit() {
        const startedOn = start.trim() ? parseDate(start) : null;
        const endedOn = end.trim() ? parseDate(end) : null;
        const days = own.trim() ? parseDays(own) : null;
        const found: MemberErrors = {
            startedOn: startedOn === undefined ? ui.dateError : undefined,
            endedOn:
                endedOn === undefined
                    ? ui.dateError
                    : startedOn && endedOn && endedOn < startedOn
                      ? copy.employmentOrder
                      : undefined,
            days: days === undefined ? copy.entitledError : undefined,
        };
        setErrors(found);
        if (found.startedOn || found.endedOn || found.days) return;
        return save(startedOn ?? null, endedOn ?? null, days ?? null);
    }

    /** Chỉ gửi phần đã đổi, để nhật ký không ghi thay đổi giả. */
    async function save(
        startedOn: string | null,
        endedOn: string | null,
        days: number | null,
    ) {
        let result: ApiResult = { kind: "response", status: 204, body: null };
        if (startedOn !== row.startedOn || endedOn !== row.endedOn)
            result = await call("PUT", `${path}/employment`, {
                body: { startedOn, endedOn },
            });
        if (isOk(result) && days !== (row.individual ? row.entitled : null))
            result = await call("PUT", path, { body: { year, days } });
        return result;
    }

    return (
        <SaveForm submit={submit} onSaved={onSaved}>
            <Field
                label={copy.startedOn}
                hint={copy.startedHint}
                error={errors.startedOn}
            >
                {(props) => (
                    <DateInput
                        {...props}
                        label={copy.startedOn}
                        value={start}
                        onChange={setStart}
                    />
                )}
            </Field>
            <Field
                label={copy.endedOn}
                hint={copy.endedHint}
                error={errors.endedOn}
            >
                {(props) => (
                    <DateInput
                        {...props}
                        label={copy.endedOn}
                        value={end}
                        onChange={setEnd}
                    />
                )}
            </Field>
            <Field
                label={copy.entitledField}
                hint={copy.entitledHint}
                error={errors.days}
            >
                {(props) => (
                    <Input
                        {...props}
                        inputMode="decimal"
                        value={own}
                        onChange={(event) => setOwn(event.target.value)}
                    />
                )}
            </Field>
        </SaveForm>
    );
}

function Rules({
    path,
    stored,
    onSaved,
}: {
    path: `/${string}`;
    stored: Managed;
    onSaved: (message: string) => void;
}) {
    const { call } = useSession();
    const [current, ...scheduled] = stored.rules;
    const [editing, setEditing] = useState<DatedRules>();
    const [failure, setFailure] = useState<string>();
    if (!current) return null;

    async function cancel(validFrom: string) {
        setFailure(undefined);
        const result = await call(
            "DELETE",
            `${path}/rules/${validFrom}?revision=${stored.revision}`,
        );
        if (isOk(result)) onSaved(copy.scheduleCancelled);
        else setFailure(apiMessage(result));
    }

    return (
        <div className="grid gap-5">
            <p className="text-sm text-ink-secondary">{copy.rulesHelp}</p>
            {failure && (
                <div role="alert">
                    <Alert tone="error" title={copy.notSaved}>
                        {failure}
                    </Alert>
                </div>
            )}
            {scheduled.length > 0 && (
                <Group title={copy.scheduled}>
                    <ul className="grid max-w-3xl gap-2">
                        {scheduled.map((item) => {
                            const date = formatDate(item.validFrom);
                            const { annualDays, levels, longLevels } =
                                item.rules;
                            return (
                                <li
                                    key={item.validFrom}
                                    className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border bg-surface p-3 text-sm"
                                >
                                    <span>
                                        <strong className="block">
                                            {copy.scheduledFrom(date)}
                                        </strong>
                                        {copy.scheduledDetail(
                                            formatDays(annualDays),
                                            longLevels
                                                ? `${levels}–${longLevels}`
                                                : String(levels),
                                        )}
                                    </span>
                                    <span className="flex gap-2">
                                        <Button
                                            size="small"
                                            variant="outline"
                                            aria-label={`${copy.editScheduled}: ${copy.scheduledFrom(date)}`}
                                            onClick={() => setEditing(item)}
                                        >
                                            {copy.editScheduled}
                                        </Button>
                                        <ConfirmationDialog
                                            trigger={copy.cancelScheduled}
                                            triggerLabel={`${copy.cancelScheduled}: ${copy.scheduledFrom(date)}`}
                                            triggerSize="small"
                                            title={copy.cancelScheduledTitle(
                                                date,
                                            )}
                                            description={
                                                copy.cancelScheduledHelp
                                            }
                                            onConfirm={() =>
                                                void cancel(item.validFrom)
                                            }
                                        />
                                    </span>
                                </li>
                            );
                        })}
                    </ul>
                </Group>
            )}
            {editing && (
                <Alert
                    tone="info"
                    title={copy.editing(formatDate(editing.validFrom))}
                >
                    <Button
                        size="small"
                        variant="outline"
                        onClick={() => setEditing(undefined)}
                    >
                        {copy.stopEditing}
                    </Button>
                </Alert>
            )}
            <RulesForm
                key={editing?.validFrom ?? "current"}
                path={path}
                revision={stored.revision}
                initial={(editing ?? current).rules}
                fixedDate={editing?.validFrom}
                onSaved={() => onSaved(copy.rulesSaved)}
            />
        </div>
    );
}

function RulesForm({
    path,
    revision,
    initial,
    fixedDate,
    onSaved,
}: {
    path: `/${string}`;
    revision: number;
    initial: LeaveRules;
    /** Có khi đang sửa một quy định sắp áp dụng. */
    fixedDate?: string;
    onSaved: () => void;
}) {
    const { call } = useSession();
    const [draft, setDraft] = useState(() => rulesDraft(initial));
    const [from, setFrom] = useState(formatDate(fixedDate ?? todayIso()));
    const [error, setError] = useState<string>();
    function change(part: Partial<RulesDraft>) {
        setDraft((current) => ({ ...current, ...part }));
        setError(undefined);
    }
    const times = timeOptions();
    return (
        <SaveForm
            submitLabel={copy.saveRules}
            submit={() => {
                const parsed = parseRules(draft);
                const validFrom = fixedDate ?? parseDate(from);
                const problem =
                    "error" in parsed
                        ? parsed.error
                        : !validFrom || validFrom < todayIso()
                          ? copy.validFromError
                          : undefined;
                setError(problem);
                if (problem || "error" in parsed) return;
                return call("PUT", `${path}/rules/${validFrom}`, {
                    body: { revision, rules: parsed.rules },
                });
            }}
            onSaved={onSaved}
        >
            <Card className="grid max-w-3xl gap-8 p-4 sm:p-6">
                {!fixedDate && (
                    <div className="max-w-60">
                        <Field
                            label={copy.validFrom}
                            hint={ui.dateHint}
                            required
                        >
                            {(props) => (
                                <DateInput
                                    {...props}
                                    label={copy.validFrom}
                                    value={from}
                                    min={todayIso()}
                                    onChange={(value) => {
                                        setFrom(value);
                                        setError(undefined);
                                    }}
                                />
                            )}
                        </Field>
                    </div>
                )}
                <Group title={copy.annual}>
                    <div className="grid items-start gap-4 sm:grid-cols-2">
                        <Field
                            label={copy.annualDays}
                            hint={copy.annualDaysHint}
                            required
                        >
                            {(props) => (
                                <Input
                                    {...props}
                                    inputMode="decimal"
                                    value={draft.annualDays}
                                    onChange={(event) =>
                                        change({
                                            annualDays: event.target.value,
                                        })
                                    }
                                />
                            )}
                        </Field>
                        <Field
                            label={copy.seniorityYears}
                            hint={copy.seniorityHint}
                        >
                            {(props) => (
                                <Select
                                    {...props}
                                    value={draft.seniorityYears}
                                    onChange={(event) =>
                                        change({
                                            seniorityYears: Number(
                                                event.target.value,
                                            ),
                                        })
                                    }
                                >
                                    {[5, 4, 3, 2, 1].map((years) => (
                                        <option key={years} value={years}>
                                            {copy.seniorityOption(years)}
                                        </option>
                                    ))}
                                </Select>
                            )}
                        </Field>
                    </div>
                </Group>
                <Group title={copy.approval} help={copy.approvalHelp}>
                    <div className="max-w-60">
                        <LevelSelect
                            label={copy.levels}
                            value={draft.levels}
                            onChange={(levels) => change({ levels })}
                        />
                    </div>
                    <Checkbox
                        label={copy.hasLong}
                        checked={draft.longLevels !== null}
                        onChange={(event) =>
                            change(
                                event.target.checked
                                    ? {
                                          longFrom: "3",
                                          longLevels: Math.min(
                                              3,
                                              draft.levels + 1,
                                          ),
                                      }
                                    : { longFrom: "", longLevels: null },
                            )
                        }
                    />
                    {draft.longLevels !== null && (
                        <div className="grid max-w-md grid-cols-2 items-end gap-4">
                            <Field label={copy.longFrom}>
                                {(props) => (
                                    <Input
                                        {...props}
                                        inputMode="decimal"
                                        value={draft.longFrom}
                                        onChange={(event) =>
                                            change({
                                                longFrom: event.target.value,
                                            })
                                        }
                                    />
                                )}
                            </Field>
                            <LevelSelect
                                label={copy.longLevels}
                                value={draft.longLevels}
                                onChange={(longLevels) =>
                                    change({ longLevels })
                                }
                            />
                        </div>
                    )}
                </Group>
                <Group title={copy.schedule}>
                    <fieldset>
                        <legend className="text-sm font-semibold">
                            {copy.workdays}
                        </legend>
                        <div className="flex flex-wrap gap-x-6">
                            {(Object.keys(copy.weekdays) as Weekday[]).map(
                                (day) => (
                                    <Checkbox
                                        key={day}
                                        label={copy.weekdays[day]}
                                        checked={draft.workdays.includes(day)}
                                        onChange={(event) =>
                                            change({
                                                workdays: event.target.checked
                                                    ? [...draft.workdays, day]
                                                    : draft.workdays.filter(
                                                          (item) =>
                                                              item !== day,
                                                      ),
                                            })
                                        }
                                    />
                                ),
                            )}
                        </div>
                    </fieldset>
                    <div className="grid max-w-sm grid-cols-2 items-end gap-4">
                        <TimeSelect
                            label={copy.workStart}
                            times={times}
                            value={draft.workStart}
                            onChange={(workStart) => change({ workStart })}
                        />
                        <TimeSelect
                            label={copy.workEnd}
                            times={times}
                            value={draft.workEnd}
                            onChange={(workEnd) => change({ workEnd })}
                        />
                    </div>
                    <Checkbox
                        label={copy.hasBreak}
                        checked={draft.breakStart !== null}
                        onChange={(event) =>
                            change(
                                event.target.checked
                                    ? { breakStart: "12:00", breakEnd: "13:00" }
                                    : { breakStart: null, breakEnd: null },
                            )
                        }
                    />
                    {draft.breakStart !== null && draft.breakEnd !== null && (
                        <div className="grid max-w-sm grid-cols-2 items-end gap-4">
                            <TimeSelect
                                label={copy.breakStart}
                                times={times}
                                value={draft.breakStart}
                                onChange={(breakStart) =>
                                    change({ breakStart })
                                }
                            />
                            <TimeSelect
                                label={copy.breakEnd}
                                times={times}
                                value={draft.breakEnd}
                                onChange={(breakEnd) => change({ breakEnd })}
                            />
                        </div>
                    )}
                </Group>
                {error && <Problem text={error} />}
            </Card>
        </SaveForm>
    );
}

function LevelSelect({
    label,
    value,
    onChange,
}: {
    label: string;
    value: number;
    onChange: (levels: number) => void;
}) {
    return (
        <Field label={label}>
            {(props) => (
                <Select
                    {...props}
                    value={value}
                    onChange={(event) => onChange(Number(event.target.value))}
                >
                    {[1, 2, 3].map((levels) => (
                        <option key={levels} value={levels}>
                            {copy.level(levels)}
                        </option>
                    ))}
                </Select>
            )}
        </Field>
    );
}

function CatalogForm({
    path,
    stored,
    onSaved,
}: {
    path: `/${string}`;
    stored: Managed;
    onSaved: () => void;
}) {
    const { call } = useSession();
    const [draft, setDraft] = useState(() => catalogDraft(stored.catalog));
    const [error, setError] = useState<string>();
    function change(part: Partial<CatalogDraft>) {
        setDraft((current) => ({ ...current, ...part }));
        setError(undefined);
    }
    const known = new Set(stored.catalog.types.map(({ code }) => code));
    return (
        <SaveForm
            submitLabel={copy.save}
            submit={() => {
                const parsed = parseCatalog(draft);
                if ("error" in parsed) {
                    setError(parsed.error);
                    return;
                }
                return call("PUT", path, {
                    body: {
                        revision: stored.revision,
                        catalog: parsed.catalog,
                    },
                });
            }}
            onSaved={onSaved}
        >
            <p className="text-sm text-ink-secondary">{copy.catalogHelp}</p>
            <Card className="grid max-w-3xl gap-8 p-4 sm:p-6">
                <Group title={copy.types} help={copy.typesHelp}>
                    {draft.types.map((type, index) => {
                        const set = (part: Partial<typeof type>) =>
                            change({
                                types: draft.types.map((item) =>
                                    item === type ? { ...item, ...part } : item,
                                ),
                            });
                        return (
                            <div
                                key={type.code}
                                className="flex flex-wrap items-center gap-x-4 gap-y-1"
                            >
                                <Input
                                    aria-label={copy.typeName(index + 1)}
                                    className="min-w-0 max-w-sm flex-1 basis-48"
                                    maxLength={100}
                                    value={type.name}
                                    onChange={(event) =>
                                        set({ name: event.target.value })
                                    }
                                />
                                {type.code === "ANNUAL" ? null : known.has(
                                      type.code,
                                  ) ? (
                                    <Checkbox
                                        label={copy.typeInUse(type.name)}
                                        checked={!type.archived}
                                        onChange={(event) =>
                                            set({
                                                archived: !event.target.checked,
                                            })
                                        }
                                    />
                                ) : (
                                    <RemoveButton
                                        label={copy.typeName(index + 1)}
                                        onClick={() =>
                                            change({
                                                types: draft.types.filter(
                                                    (item) => item !== type,
                                                ),
                                            })
                                        }
                                    />
                                )}
                            </div>
                        );
                    })}
                    {draft.types.length < 20 && (
                        <Button
                            size="small"
                            variant="outline"
                            className="justify-self-start"
                            onClick={() =>
                                change({
                                    types: [
                                        ...draft.types,
                                        {
                                            code: crypto.randomUUID(),
                                            name: "",
                                            archived: false,
                                        },
                                    ],
                                })
                            }
                        >
                            {copy.addType}
                        </Button>
                    )}
                </Group>
                <Group title={copy.holidays} help={copy.holidaysHelp}>
                    {draft.holidays.map((holiday, index) => {
                        const set = (part: Partial<typeof holiday>) =>
                            change({
                                holidays: draft.holidays.map((item) =>
                                    item.id === holiday.id
                                        ? { ...item, ...part }
                                        : item,
                                ),
                            });
                        return (
                            <div
                                key={holiday.id}
                                className="flex flex-wrap items-center gap-2"
                            >
                                <div className="w-44">
                                    <DateInput
                                        aria-label={copy.holidayDate(index + 1)}
                                        label={copy.holidayDate(index + 1)}
                                        value={holiday.date}
                                        onChange={(date) => set({ date })}
                                    />
                                </div>
                                <Input
                                    aria-label={copy.holidayName(index + 1)}
                                    className="min-w-0 max-w-sm flex-1 basis-40"
                                    maxLength={100}
                                    value={holiday.name}
                                    onChange={(event) =>
                                        set({ name: event.target.value })
                                    }
                                />
                                <RemoveButton
                                    label={copy.holidayDate(index + 1)}
                                    onClick={() =>
                                        change({
                                            holidays: draft.holidays.filter(
                                                ({ id }) => id !== holiday.id,
                                            ),
                                        })
                                    }
                                />
                            </div>
                        );
                    })}
                    {draft.holidays.length < 300 && (
                        <Button
                            size="small"
                            variant="outline"
                            className="justify-self-start"
                            onClick={() =>
                                change({
                                    holidays: [
                                        ...draft.holidays,
                                        {
                                            id: crypto.randomUUID(),
                                            date: "",
                                            name: "",
                                        },
                                    ],
                                })
                            }
                        >
                            {copy.addHoliday}
                        </Button>
                    )}
                </Group>
                {error && <Problem text={error} />}
            </Card>
        </SaveForm>
    );
}

function Problem({ text }: { text: string }) {
    return (
        <div role="alert">
            <Alert tone="error" title={copy.notSaved}>
                {text}
            </Alert>
        </div>
    );
}

function Group({
    title,
    help,
    children,
}: {
    title: string;
    help?: string;
    children: React.ReactNode;
}) {
    return (
        <section className="grid min-w-0 gap-3">
            <h3 className="font-semibold">{title}</h3>
            {help && <p className="text-sm text-ink-secondary">{help}</p>}
            {children}
        </section>
    );
}

function RemoveButton({
    label,
    onClick,
}: {
    label: string;
    onClick: () => void;
}) {
    return (
        <IconButton label={`${copy.remove}: ${label}`} onClick={onClick}>
            <Trash2 aria-hidden />
        </IconButton>
    );
}
