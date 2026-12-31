import { useState } from "react";
import { Navigate, useParams } from "react-router";
import { PageHeader, Section } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import {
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
import { Checkbox } from "@/components/ui/form";
import { ConfirmationDialog, Dialog } from "@/components/ui/overlay";
import { ui } from "@/i18n/ui";
import { isOk, pageCount, type ApiResult, type PageResult } from "@/lib/api";
import { formatDateTime } from "@/lib/date";
import {
    apiMessage,
    copy as common,
    describeRoles,
    roleLabels,
} from "../session/copy";
import { DelegationPage } from "../organization/DelegationPage";
import { OrganizationPage } from "../organization/OrganizationPage";
import { LinkDialog } from "../session/LinkDialog";
import { formatDays, type Balance } from "../requests/leave";
import { leaveCopy } from "../requests/leaveCopy";
import {
    can,
    delegationsPath,
    useResource,
    useSession,
    type Role,
    type Workspace,
} from "../session/session";
import { useRequestTypes } from "../organization/requestTypes";
import { actionLabels, copy, describeDetail } from "./copy";

type Member = {
    id: string;
    displayName: string;
    email: string;
    roles: Role[];
    status: "ACTIVE" | "REVOKED";
};
type Invitation = {
    id: string;
    email: string;
    roles: Role[];
    expiresAt: string;
    expired: boolean;
};
type AuditEntry = {
    id: number;
    occurredAt: string;
    actorName: string | null;
    action: string;
    targetLabel: string | null;
    detail: string | null;
    relatedName: string | null;
};

const allRoles = Object.keys(roleLabels) as Role[];

function useWorkspace() {
    const { workspaceId } = useParams();
    const { session } = useSession();
    return session?.workspaces.find(({ id }) => id === workspaceId);
}

export function OrganizationRoute() {
    const workspace = useWorkspace();
    if (!workspace) return <NoWorkspace />;
    return can(workspace, "ORGANIZATION_READ") ? (
        <OrganizationPage key={workspace.id} workspace={workspace} />
    ) : (
        <Navigate to={delegationsPath(workspace.id)} replace />
    );
}

export function DelegationRoute() {
    const workspace = useWorkspace();
    return workspace ? (
        <DelegationPage key={workspace.id} workspace={workspace} />
    ) : (
        <NoWorkspace />
    );
}

export function MembersPage() {
    const workspace = useWorkspace();
    // Đổi Workspace thì bỏ toàn bộ trạng thái cũ, gồm liên kết vừa tạo.
    if (!workspace) return <NoWorkspace />;
    return can(workspace, "MEMBER_READ") ? (
        <Members key={workspace.id} workspace={workspace} />
    ) : (
        <Navigate to="/account" replace />
    );
}

export function AuditPage() {
    const workspace = useWorkspace();
    if (!workspace) return <NoWorkspace />;
    return can(workspace, "AUDIT_READ") ? (
        <Audit key={workspace.id} workspace={workspace} />
    ) : (
        <Navigate to="/account" replace />
    );
}

export function NoWorkspace() {
    return (
        <>
            <PageHeader title={copy.unavailable.title} />
            <ErrorState description={copy.unavailable.detail} />
        </>
    );
}

/** Phép còn lại cần thanh toán khi thôi việc. */
function ClosingBalance({ path }: { path: `/${string}` }) {
    const closing = useResource<Balance>(path);
    if (closing.error)
        return (
            <ErrorState description={closing.error} onRetry={closing.reload} />
        );
    if (!closing.data) return <LoadingState />;
    const { year, remaining, pending } = closing.data;
    return (
        <Alert
            tone="info"
            title={leaveCopy.closing(year, formatDays(remaining))}
        >
            {leaveCopy.closingHelp}
            {pending > 0 && ` ${leaveCopy.closingPending(formatDays(pending))}`}
        </Alert>
    );
}

function Members({ workspace }: { workspace: Workspace }) {
    const { call, reload: reloadSession, session } = useSession();
    const base = `/api/workspaces/${workspace.id}` as const;
    const [page, setPage] = useState(1);
    const members = useResource<PageResult<Member>>(
        `${base}/members?page=${page}`,
    );
    const invitations = useResource<Invitation[]>(`${base}/invitations`);
    const [notice, setNotice] = useState<string>();
    const [failure, setFailure] = useState<string>();

    async function run(request: Promise<ApiResult>, done: string, own = false) {
        setFailure(undefined);
        setNotice(undefined);
        const result = await request;
        if (isOk(result)) setNotice(done);
        else setFailure(apiMessage(result));
        members.reload();
        invitations.reload();
        // Đổi quyền của chính mình thì điều hướng cũng phải đổi theo.
        if (own) reloadSession();
    }

    const memberColumns: TableColumn<Member>[] = [
        {
            id: "name",
            label: copy.name,
            cell: (member) => (
                <>
                    <span className="block font-semibold">
                        {member.displayName}
                    </span>
                    <span className="block text-ink-secondary">
                        {member.email}
                    </span>
                </>
            ),
        },
        {
            id: "roles",
            label: copy.roles,
            cell: (member) =>
                member.status === "ACTIVE" ? describeRoles(member.roles) : "–",
        },
        {
            id: "status",
            label: copy.status,
            cell: (member) =>
                member.status === "ACTIVE" ? (
                    <StatusBadge tone="success">{copy.active}</StatusBadge>
                ) : (
                    <StatusBadge tone="neutral">{copy.revoked}</StatusBadge>
                ),
        },
        {
            id: "actions",
            label: copy.actions,
            align: "end" as const,
            cell: (member: Member) => {
                const own = member.email === session?.account?.email;
                return member.status === "ACTIVE" ? (
                    <div className="flex justify-end gap-2 text-start">
                        <RoleDialog
                            key={member.roles.join()}
                            member={member}
                            save={(roles) =>
                                void run(
                                    call(
                                        "PUT",
                                        `${base}/members/${member.id}/roles`,
                                        { body: { roles } },
                                    ),
                                    copy.rolesSaved(member.displayName),
                                    own,
                                )
                            }
                        />
                        <ConfirmationDialog
                            trigger={copy.revoke}
                            triggerLabel={`${copy.revoke} ${member.displayName}`}
                            triggerSize="small"
                            title={copy.revokeTitle(member.displayName)}
                            description={copy.revokeDetail}
                            confirmLabel={copy.revoke}
                            onConfirm={() =>
                                void run(
                                    call(
                                        "DELETE",
                                        `${base}/members/${member.id}`,
                                    ),
                                    copy.revokeDone(member.displayName),
                                    own,
                                )
                            }
                        >
                            {() => (
                                <ClosingBalance
                                    path={`${base}/leave-balances/${member.id}/closing`}
                                />
                            )}
                        </ConfirmationDialog>
                    </div>
                ) : null;
            },
        },
    ];

    return (
        <>
            <PageHeader
                title={copy.members}
                description={workspace.name}
                primary={
                    <LinkDialog
                        trigger={copy.invite}
                        triggerVariant="primary"
                        title={copy.invite}
                        description={copy.inviteDetail}
                        fields={[
                            {
                                name: "email",
                                label: common.email,
                                type: "email",
                                maxLength: 254,
                            },
                        ]}
                        submitLabel={copy.createLink}
                        submit={(values) =>
                            call("POST", `${base}/invitations`, {
                                body: {
                                    email: values.get("email"),
                                    roles: values.getAll("roles"),
                                },
                            })
                        }
                        link={(body) =>
                            `/invite#${(body as { token: string }).token}`
                        }
                        onIssued={invitations.reload}
                    >
                        <RoleFields />
                    </LinkDialog>
                }
            />
            <div className="grid gap-8">
                <div className="grid gap-4">
                    {failure && (
                        <div role="alert">
                            <Alert tone="error" title={copy.failed}>
                                {failure}
                            </Alert>
                        </div>
                    )}
                    {members.error ? (
                        <ErrorState
                            description={members.error}
                            onRetry={members.reload}
                        />
                    ) : !members.data ? (
                        <LoadingState skeleton />
                    ) : (
                        <>
                            <Table
                                caption={copy.members}
                                columns={memberColumns}
                                rows={members.data.items}
                                rowKey={(member) => member.id}
                                fallback={
                                    <EmptyState description={copy.noMembers} />
                                }
                            />
                            {pageCount(members.data) > 1 && (
                                <Pagination
                                    page={page}
                                    total={pageCount(members.data)}
                                    onChange={setPage}
                                />
                            )}
                        </>
                    )}
                </div>
                <Section title={copy.invitations}>
                    {invitations.error ? (
                        <ErrorState
                            description={invitations.error}
                            onRetry={invitations.reload}
                        />
                    ) : !invitations.data ? (
                        <LoadingState />
                    ) : (
                        <Table
                            caption={copy.invitations}
                            rows={invitations.data}
                            rowKey={(invitation) => invitation.id}
                            columns={[
                                {
                                    id: "email",
                                    label: common.email,
                                    cell: ({ email }) => email,
                                },
                                {
                                    id: "roles",
                                    label: copy.roles,
                                    cell: ({ roles }) => describeRoles(roles),
                                },
                                {
                                    id: "expires",
                                    label: copy.expires,
                                    cell: ({ expired, expiresAt }) =>
                                        expired ? (
                                            <StatusBadge tone="warning">
                                                {copy.expired}
                                            </StatusBadge>
                                        ) : (
                                            formatDateTime(expiresAt)
                                        ),
                                },
                                {
                                    id: "actions",
                                    label: copy.actions,
                                    align: "end",
                                    cell: (invitation) => (
                                        <Button
                                            variant="outline"
                                            size="small"
                                            aria-label={`${copy.cancelInvite} ${invitation.email}`}
                                            onClick={() =>
                                                void run(
                                                    call(
                                                        "DELETE",
                                                        `${base}/invitations/${invitation.id}`,
                                                    ),
                                                    copy.inviteCancelled,
                                                )
                                            }
                                        >
                                            {copy.cancelInvite}
                                        </Button>
                                    ),
                                },
                            ]}
                            fallback={
                                <EmptyState description={copy.noInvitations} />
                            }
                        />
                    )}
                </Section>
            </div>
            <Toast message={notice} dismiss={() => setNotice(undefined)} />
        </>
    );
}

function RoleFields() {
    return (
        <fieldset>
            <legend className="text-sm font-semibold">{copy.extraRoles}</legend>
            <p className="mt-1 text-sm text-ink-secondary">{copy.rolesHint}</p>
            {allRoles.map((role) => (
                <Checkbox
                    key={role}
                    name="roles"
                    value={role}
                    label={roleLabels[role]}
                />
            ))}
        </fieldset>
    );
}

function RoleDialog({
    member,
    save,
}: {
    member: Member;
    save: (roles: Role[]) => void;
}) {
    const [roles, setRoles] = useState(member.roles);
    return (
        <Dialog
            trigger={copy.changeRoles}
            triggerLabel={`${copy.changeRoles} ${member.displayName}`}
            triggerSize="small"
            title={copy.changeRolesTitle(member.displayName)}
            description={copy.rolesHint}
            actions={(close) => (
                <>
                    <Button
                        variant="outline"
                        onClick={() => {
                            setRoles(member.roles);
                            close();
                        }}
                    >
                        {ui.cancel}
                    </Button>
                    <Button
                        onClick={() => {
                            close();
                            save(roles);
                        }}
                    >
                        {copy.save}
                    </Button>
                </>
            )}
        >
            {allRoles.map((role) => (
                <Checkbox
                    key={role}
                    label={roleLabels[role]}
                    checked={roles.includes(role)}
                    onChange={(event) =>
                        setRoles(
                            event.target.checked
                                ? [...roles, role]
                                : roles.filter((item) => item !== role),
                        )
                    }
                />
            ))}
        </Dialog>
    );
}

function Audit({ workspace }: { workspace: Workspace }) {
    const types = useRequestTypes(workspace.id);
    const [page, setPage] = useState(1);
    const audit = useResource<PageResult<AuditEntry>>(
        `/api/workspaces/${workspace.id}/audit?page=${page}`,
    );
    return (
        <>
            <PageHeader title={copy.audit} description={copy.auditDetail} />
            {audit.error ? (
                <ErrorState description={audit.error} onRetry={audit.reload} />
            ) : !audit.data ? (
                <LoadingState skeleton />
            ) : (
                <div className="grid gap-4">
                    <Table
                        caption={copy.audit}
                        rows={audit.data.items}
                        rowKey={(entry) => String(entry.id)}
                        columns={[
                            {
                                id: "time",
                                label: copy.time,
                                cell: ({ occurredAt }) =>
                                    formatDateTime(occurredAt),
                            },
                            {
                                id: "actor",
                                label: copy.actor,
                                cell: ({ action, actorName }) =>
                                    actorName ??
                                    (action === "REQUEST_ESCALATED"
                                        ? copy.system
                                        : "–"),
                            },
                            {
                                id: "action",
                                label: copy.action,
                                cell: ({ action }) =>
                                    actionLabels[action] ?? action,
                            },
                            {
                                id: "target",
                                label: copy.target,
                                cell: ({ targetLabel }) => targetLabel ?? "–",
                            },
                            {
                                id: "detail",
                                label: copy.detail,
                                cell: (entry) =>
                                    describeDetail(entry, types.name),
                            },
                        ]}
                        fallback={<EmptyState description={copy.noAudit} />}
                    />
                    {pageCount(audit.data) > 1 && (
                        <Pagination
                            page={page}
                            total={pageCount(audit.data)}
                            onChange={setPage}
                        />
                    )}
                </div>
            )}
        </>
    );
}
