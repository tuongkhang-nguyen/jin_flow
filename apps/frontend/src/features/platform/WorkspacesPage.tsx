import { useState } from "react";
import { PageHeader } from "@/components/layout/page";
import { Pagination, StatusBadge, Table } from "@/components/ui/display";
import {
    Alert,
    EmptyState,
    ErrorState,
    LoadingState,
    Toast,
} from "@/components/ui/feedback";
import { ConfirmationDialog } from "@/components/ui/overlay";
import { isOk, pageCount, type PageResult } from "@/lib/api";
import { formatDateTime } from "@/lib/date";
import { apiMessage, copy as common } from "../session/copy";
import { LinkDialog } from "../session/LinkDialog";
import { useResource, useSession } from "../session/session";

type Workspace = {
    id: string;
    name: string;
    status: "ACTIVE" | "SUSPENDED";
    createdAt: string;
};

const copy = {
    title: "Quản lý Workspace",
    description:
        "Tạo và tạm ngừng Workspace. Quyền nền tảng không cho xem dữ liệu bên trong Workspace.",
    create: "Tạo Workspace",
    createDetail:
        "Người quản trị đầu tiên nhận liên kết mời có hiệu lực 7 ngày.",
    name: "Tên Workspace",
    adminEmail: "Email quản trị đầu tiên",
    reset: "Đặt lại mật khẩu",
    resetDetail:
        "Xác minh đúng người yêu cầu trước khi gửi. Liên kết có hiệu lực 24 giờ. Quản trị các Workspace của người này thấy thao tác và lý do trong nhật ký.",
    reason: "Lý do",
    createLink: "Tạo liên kết",
    status: "Trạng thái",
    createdAt: "Ngày tạo",
    actions: "Thao tác",
    active: "Đang hoạt động",
    suspended: "Tạm ngừng",
    inviteAdmin: "Mời quản trị",
    inviteAdminDetail:
        "Chỉ dùng khi Workspace chưa có quản trị. Liên kết mới thay liên kết cũ của cùng email.",
    suspend: "Tạm ngừng",
    suspendTitle: (name: string) => `Tạm ngừng ${name}?`,
    suspendDetail:
        "Mọi thành viên mất quyền truy cập ngay cho đến khi kích hoạt lại. Dữ liệu được giữ nguyên.",
    activate: "Kích hoạt",
    activateTitle: (name: string) => `Kích hoạt lại ${name}?`,
    activateDetail: "Thành viên đang có quyền sẽ truy cập lại được.",
    saved: (name: string) => `Đã cập nhật ${name}.`,
    failed: "Chưa thực hiện được",
    empty: "Tạo Workspace đầu tiên để bắt đầu.",
};

const inviteLink = (token: string) => `/invite#${token}`;

export function WorkspacesPage() {
    const { call, reload: reloadSession } = useSession();
    const [page, setPage] = useState(1);
    const list = useResource<PageResult<Workspace>>(
        `/api/platform/workspaces?page=${page}`,
    );
    const [notice, setNotice] = useState<string>();
    const [failure, setFailure] = useState<string>();

    async function setStatus(workspace: Workspace) {
        setFailure(undefined);
        setNotice(undefined);
        const result = await call(
            "PUT",
            `/api/platform/workspaces/${workspace.id}/status`,
            {
                body: {
                    status:
                        workspace.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE",
                },
            },
        );
        if (isOk(result)) setNotice(copy.saved(workspace.name));
        else setFailure(apiMessage(result));
        list.reload();
        reloadSession();
    }

    const pages = list.data ? pageCount(list.data) : 1;
    return (
        <>
            <PageHeader
                title={copy.title}
                description={copy.description}
                secondary={
                    <LinkDialog
                        trigger={copy.reset}
                        title={copy.reset}
                        description={copy.resetDetail}
                        fields={[
                            {
                                name: "email",
                                label: common.email,
                                type: "email",
                                maxLength: 254,
                            },
                            {
                                name: "reason",
                                label: copy.reason,
                                maxLength: 200,
                            },
                        ]}
                        submitLabel={copy.createLink}
                        submit={(values) =>
                            call("POST", "/api/platform/password-resets", {
                                body: Object.fromEntries(values),
                            })
                        }
                        link={(body) =>
                            `/reset#${(body as { token: string }).token}`
                        }
                    />
                }
                primary={
                    <LinkDialog
                        trigger={copy.create}
                        triggerVariant="primary"
                        title={copy.create}
                        description={copy.createDetail}
                        fields={[
                            { name: "name", label: copy.name, maxLength: 120 },
                            {
                                name: "adminEmail",
                                label: copy.adminEmail,
                                type: "email",
                                maxLength: 254,
                            },
                        ]}
                        submitLabel={copy.create}
                        submit={(values) =>
                            call("POST", "/api/platform/workspaces", {
                                body: Object.fromEntries(values),
                            })
                        }
                        link={(body) =>
                            inviteLink(
                                (body as { invitation: { token: string } })
                                    .invitation.token,
                            )
                        }
                        onIssued={list.reload}
                    />
                }
            />
            <div className="grid gap-4">
                {failure && (
                    <div role="alert">
                        <Alert tone="error" title={copy.failed}>
                            {failure}
                        </Alert>
                    </div>
                )}
                {list.error ? (
                    <ErrorState
                        description={list.error}
                        onRetry={list.reload}
                    />
                ) : !list.data ? (
                    <LoadingState skeleton />
                ) : (
                    <>
                        <Table
                            caption={copy.title}
                            rows={list.data.items}
                            rowKey={(workspace) => workspace.id}
                            columns={[
                                {
                                    id: "name",
                                    label: copy.name,
                                    cell: ({ name }) => (
                                        <span className="font-semibold">
                                            {name}
                                        </span>
                                    ),
                                },
                                {
                                    id: "status",
                                    label: copy.status,
                                    cell: ({ status }) =>
                                        status === "ACTIVE" ? (
                                            <StatusBadge tone="success">
                                                {copy.active}
                                            </StatusBadge>
                                        ) : (
                                            <StatusBadge tone="warning">
                                                {copy.suspended}
                                            </StatusBadge>
                                        ),
                                },
                                {
                                    id: "created",
                                    label: copy.createdAt,
                                    cell: ({ createdAt }) =>
                                        formatDateTime(createdAt),
                                },
                                {
                                    id: "actions",
                                    label: copy.actions,
                                    align: "end",
                                    cell: (workspace) => {
                                        const active =
                                            workspace.status === "ACTIVE";
                                        const label = active
                                            ? copy.suspend
                                            : copy.activate;
                                        return (
                                            <div className="flex justify-end gap-2 text-start">
                                                {active && (
                                                    <LinkDialog
                                                        trigger={
                                                            copy.inviteAdmin
                                                        }
                                                        triggerLabel={`${copy.inviteAdmin} ${workspace.name}`}
                                                        triggerSize="small"
                                                        title={copy.inviteAdmin}
                                                        description={
                                                            copy.inviteAdminDetail
                                                        }
                                                        fields={[
                                                            {
                                                                name: "email",
                                                                label: common.email,
                                                                type: "email",
                                                                maxLength: 254,
                                                            },
                                                        ]}
                                                        submitLabel={
                                                            copy.createLink
                                                        }
                                                        submit={(values) =>
                                                            call(
                                                                "POST",
                                                                `/api/platform/workspaces/${workspace.id}/admin-invitations`,
                                                                {
                                                                    body: Object.fromEntries(
                                                                        values,
                                                                    ),
                                                                },
                                                            )
                                                        }
                                                        link={(body) =>
                                                            inviteLink(
                                                                (
                                                                    body as {
                                                                        token: string;
                                                                    }
                                                                ).token,
                                                            )
                                                        }
                                                    />
                                                )}
                                                <ConfirmationDialog
                                                    trigger={label}
                                                    triggerLabel={`${label} ${workspace.name}`}
                                                    triggerSize="small"
                                                    title={
                                                        active
                                                            ? copy.suspendTitle(
                                                                  workspace.name,
                                                              )
                                                            : copy.activateTitle(
                                                                  workspace.name,
                                                              )
                                                    }
                                                    description={
                                                        active
                                                            ? copy.suspendDetail
                                                            : copy.activateDetail
                                                    }
                                                    confirmLabel={label}
                                                    confirmVariant={
                                                        active
                                                            ? "destructive"
                                                            : "primary"
                                                    }
                                                    onConfirm={() =>
                                                        void setStatus(
                                                            workspace,
                                                        )
                                                    }
                                                />
                                            </div>
                                        );
                                    },
                                },
                            ]}
                            fallback={<EmptyState description={copy.empty} />}
                        />
                        {pages > 1 && (
                            <Pagination
                                page={page}
                                total={pages}
                                onChange={setPage}
                            />
                        )}
                    </>
                )}
            </div>
            <Toast message={notice} dismiss={() => setNotice(undefined)} />
        </>
    );
}
