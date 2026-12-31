import {
    Activity,
    Building2,
    FileCheck,
    Handshake,
    History,
    Network,
    PanelsTopLeft,
    Users,
    type LucideIcon,
} from "lucide-react";
import { ui } from "@/i18n/ui";
import {
    can,
    delegationsPath,
    membersPath,
    requestsPath,
    type Session,
    type Workspace,
} from "@/features/session/session";

export const showcasePath = "/dev/ui";
export const platformPath = "/platform/workspaces";
export type NavItem = {
    to: string;
    label: string;
    icon: LucideIcon;
    /** Bỏ khỏi thanh dưới trên điện thoại để đủ chỗ cho chức năng chính. */
    desktopOnly?: boolean;
    /** Vẫn đánh dấu đang mở ở các trang con. */
    section?: boolean;
};
export type NavGroup = { label: string; items: readonly NavItem[] };

/** Chỉ gồm trang người dùng mở được. Backend vẫn là nơi quyết định quyền. */
export function navigationFor(
    session?: Session,
    workspace?: Workspace,
): readonly NavGroup[] {
    const workspaceItems: NavItem[] = [];
    if (workspace)
        workspaceItems.push({
            to: requestsPath(workspace.id),
            label: ui.requests,
            icon: FileCheck,
            section: true,
        });
    if (workspace && can(workspace, "MEMBER_READ"))
        workspaceItems.push({
            to: membersPath(workspace.id),
            label: ui.members,
            icon: Users,
        });
    if (workspace && can(workspace, "ORGANIZATION_READ"))
        workspaceItems.push({
            to: `/w/${workspace.id}/organization`,
            label: ui.organization,
            icon: Network,
        });
    if (workspace)
        workspaceItems.push({
            to: delegationsPath(workspace.id),
            label: ui.delegations,
            icon: Handshake,
        });
    if (workspace && can(workspace, "AUDIT_READ"))
        workspaceItems.push({
            to: `/w/${workspace.id}/audit`,
            label: ui.audit,
            icon: History,
        });
    const systemItems: NavItem[] = [];
    if (session?.account?.platformAdmin)
        systemItems.push({
            to: platformPath,
            label: ui.workspaces,
            icon: Building2,
        });
    systemItems.push({
        to: "/",
        label: ui.status,
        icon: Activity,
        // Logo vẫn dẫn tới trang này.
        desktopOnly: Boolean(session?.account),
    });
    return [
        ...(workspaceItems.length
            ? [{ label: ui.workspace, items: workspaceItems }]
            : []),
        { label: ui.general, items: systemItems },
        ...(import.meta.env.DEV
            ? [
                  {
                      label: "Phát triển",
                      items: [
                          {
                              to: showcasePath,
                              label: "Thư viện giao diện",
                              icon: PanelsTopLeft,
                          },
                      ],
                  },
              ]
            : []),
    ];
}
