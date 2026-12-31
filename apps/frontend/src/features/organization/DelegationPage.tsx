import { useState } from "react";
import { PageHeader, Section } from "@/components/layout/page";
import { DateInput } from "@/components/ui/date-input";
import { Card, DetailList, Table } from "@/components/ui/display";
import {
    Alert,
    EmptyState,
    ErrorState,
    LoadingState,
    Toast,
} from "@/components/ui/feedback";
import { Field, Select } from "@/components/ui/form";
import { ConfirmationDialog, Dialog } from "@/components/ui/overlay";
import { ui } from "@/i18n/ui";
import { isOk } from "@/lib/api";
import { formatDate, parseDate, todayIso } from "@/lib/date";
import { apiMessage } from "../session/copy";
import {
    can,
    useResource,
    useSession,
    type Workspace,
} from "../session/session";
import { ColleaguePicker, type Person } from "./ColleaguePicker";
import { copy as organization, delegationCopy as copy } from "./copy";
import { useRequestTypes } from "./requestTypes";
import { SaveForm } from "./SaveForm";

type Delegation = {
    id: string;
    delegator: string;
    delegate: string;
    requestType: string;
    startsOn: string;
    endsOn: string;
};
type Mine = {
    assignment: {
        membershipId: string;
        department: string | null;
        position: string | null;
        manager: string | null;
        managerActive: boolean;
    };
    given: Delegation[];
    received: Delegation[];
};

export function DelegationPage({ workspace }: { workspace: Workspace }) {
    const base = `/api/workspaces/${workspace.id}` as const;
    const { call } = useSession();
    const mine = useResource<Mine>(`${base}/my-organization`);
    const all = useResource<Delegation[]>(
        can(workspace, "ORGANIZATION_READ") ? `${base}/delegations` : null,
    );
    const types = useRequestTypes(workspace.id);
    const [created, setCreated] = useState(0);
    const [notice, setNotice] = useState<string>();
    const [failure, setFailure] = useState<string>();

    function reload() {
        mine.reload();
        all.reload();
    }

    async function revoke(id: string) {
        setFailure(undefined);
        const result = await call("DELETE", `${base}/delegations/${id}`);
        if (isOk(result)) setNotice(copy.revoked);
        else setFailure(apiMessage(result));
        reload();
    }

    const table = (
        caption: string,
        rows: Delegation[],
        empty: string,
        people: ("delegator" | "delegate")[],
        canRevoke: boolean,
    ) => (
        <Table
            caption={caption}
            rows={rows}
            rowKey={({ id }) => id}
            columns={[
                ...people.map((role) => ({
                    id: role,
                    label: copy[role],
                    cell: (row: Delegation) => (
                        <span className="font-semibold">{row[role]}</span>
                    ),
                })),
                {
                    id: "type",
                    label: copy.requestType,
                    cell: ({ requestType }) => types.name(requestType) ?? "–",
                },
                {
                    id: "period",
                    label: copy.period,
                    cell: ({ startsOn, endsOn }) =>
                        `${formatDate(startsOn)} – ${formatDate(endsOn)}`,
                },
                ...(canRevoke
                    ? [
                          {
                              id: "actions",
                              label: organization.actions,
                              align: "end" as const,
                              cell: (row: Delegation) => (
                                  <div className="text-start">
                                      <ConfirmationDialog
                                          trigger={copy.revoke}
                                          triggerLabel={`${copy.revoke}: ${row.delegator} – ${row.delegate}`}
                                          triggerSize="small"
                                          title={copy.revokeTitle}
                                          description={copy.revokeDetail}
                                          confirmLabel={copy.revoke}
                                          onConfirm={() => void revoke(row.id)}
                                      />
                                  </div>
                              ),
                          },
                      ]
                    : []),
            ]}
            fallback={<EmptyState description={empty} />}
        />
    );

    const assignment = mine.data?.assignment;
    return (
        <>
            <PageHeader
                title={copy.title}
                description={copy.description}
                primary={
                    assignment && (
                        <Dialog
                            key={created}
                            trigger={copy.create}
                            triggerVariant="primary"
                            title={copy.create}
                            description={copy.createDetail}
                            sheet
                        >
                            {(close) => (
                                <DelegationForm
                                    workspaceId={workspace.id}
                                    self={assignment.membershipId}
                                    onSaved={() => {
                                        close();
                                        setCreated((value) => value + 1);
                                        setNotice(copy.created);
                                        reload();
                                    }}
                                />
                            )}
                        </Dialog>
                    )
                }
            />
            {mine.error ? (
                <ErrorState description={mine.error} onRetry={reload} />
            ) : !mine.data || !assignment ? (
                <LoadingState skeleton />
            ) : (
                <div className="grid gap-8">
                    {failure && (
                        <div role="alert">
                            <Alert tone="error" title={organization.failed}>
                                {failure}
                            </Alert>
                        </div>
                    )}
                    <Section title={copy.mine}>
                        <Card className="p-5">
                            <DetailList
                                items={[
                                    {
                                        label: organization.department,
                                        value:
                                            assignment.department ??
                                            organization.none,
                                    },
                                    {
                                        label: organization.position,
                                        value:
                                            assignment.position ??
                                            organization.none,
                                    },
                                    {
                                        label: organization.manager,
                                        value: assignment.manager
                                            ? assignment.managerActive
                                                ? assignment.manager
                                                : `${assignment.manager} (${organization.managerRevoked.toLowerCase()})`
                                            : organization.none,
                                    },
                                ]}
                            />
                        </Card>
                    </Section>
                    <Section title={copy.given}>
                        {table(
                            copy.given,
                            mine.data.given,
                            copy.noGiven,
                            ["delegate"],
                            true,
                        )}
                    </Section>
                    <Section title={copy.received}>
                        {table(
                            copy.received,
                            mine.data.received,
                            copy.noReceived,
                            ["delegator"],
                            false,
                        )}
                    </Section>
                    {can(workspace, "ORGANIZATION_READ") && (
                        <Section title={copy.all}>
                            {all.error ? (
                                <ErrorState
                                    description={all.error}
                                    onRetry={all.reload}
                                />
                            ) : !all.data ? (
                                <LoadingState />
                            ) : (
                                table(
                                    copy.all,
                                    all.data,
                                    copy.noAll,
                                    ["delegator", "delegate"],
                                    true,
                                )
                            )}
                        </Section>
                    )}
                </div>
            )}
            <Toast message={notice} dismiss={() => setNotice(undefined)} />
        </>
    );
}

function DelegationForm({
    workspaceId,
    self,
    onSaved,
}: {
    workspaceId: string;
    self: string;
    onSaved: () => void;
}) {
    const { call } = useSession();
    const types = useRequestTypes(workspaceId);
    const [delegate, setDelegate] = useState<Person>();
    const [requestType, setRequestType] = useState("LEAVE");
    const [starts, setStarts] = useState(formatDate(todayIso()));
    const [ends, setEnds] = useState("");
    const [errors, setErrors] = useState<{
        delegate?: string;
        starts?: string;
        ends?: string;
    }>({});
    const clear = (field: keyof typeof errors) =>
        setErrors((current) => ({ ...current, [field]: undefined }));
    return (
        <SaveForm
            submitLabel={copy.create}
            onSaved={onSaved}
            submit={() => {
                const startsOn = parseDate(starts);
                const endsOn = parseDate(ends);
                const found = {
                    delegate: delegate ? undefined : copy.pick,
                    starts:
                        startsOn && startsOn >= todayIso()
                            ? undefined
                            : organization.dateError,
                    ends: !endsOn
                        ? ui.dateError
                        : startsOn && endsOn < startsOn
                          ? copy.endError
                          : undefined,
                };
                setErrors(found);
                if (Object.values(found).some(Boolean)) return;
                return call(
                    "POST",
                    `/api/workspaces/${workspaceId}/delegations`,
                    {
                        body: {
                            delegateId: delegate?.id,
                            requestType,
                            startsOn,
                            endsOn,
                        },
                    },
                );
            }}
        >
            <ColleaguePicker
                workspaceId={workspaceId}
                label={copy.delegate}
                value={delegate}
                onChange={(person) => {
                    setDelegate(person);
                    clear("delegate");
                }}
                error={errors.delegate}
                exclude={self}
                required
            />
            <Field label={copy.requestType} required>
                {(attributes) => (
                    <Select
                        {...attributes}
                        value={requestType}
                        onChange={(event) => setRequestType(event.target.value)}
                    >
                        {[
                            { code: "LEAVE", name: types.name("LEAVE") },
                            ...(types.available ?? []),
                        ].map(({ code, name }) => (
                            <option key={code} value={code}>
                                {name}
                            </option>
                        ))}
                    </Select>
                )}
            </Field>
            <Field
                label={copy.starts}
                hint={ui.dateHint}
                error={errors.starts}
                required
            >
                {(attributes) => (
                    <DateInput
                        {...attributes}
                        label={copy.starts}
                        value={starts}
                        onChange={(value) => {
                            setStarts(value);
                            clear("starts");
                        }}
                        min={todayIso()}
                    />
                )}
            </Field>
            <Field label={copy.ends} error={errors.ends} required>
                {(attributes) => (
                    <DateInput
                        {...attributes}
                        label={copy.ends}
                        value={ends}
                        onChange={(value) => {
                            setEnds(value);
                            clear("ends");
                        }}
                        min={parseDate(starts) ?? todayIso()}
                    />
                )}
            </Field>
        </SaveForm>
    );
}
