import type { ReactNode } from "react";
import { Navigate } from "react-router";
import { can, requestsPath, type Workspace } from "../session/session";
import type { builderCopy } from "./builderCopy";
import { useWorkspace } from "./RequestPages";

export type Tab = keyof typeof builderCopy.tab;

/** Mã trên địa chỉ của một loại đơn chưa lưu lần nào. */
export const newTypeCode = "new";

export const typesPath = (workspace: Workspace) =>
    `${requestsPath(workspace.id)}/types`;

export const typePath = (
    workspace: Workspace,
    code: string,
    tab: Tab = "general",
) => `${typesPath(workspace)}/${code}${tab === "general" ? "" : `/${tab}`}`;

/** Chỉ dựng trang cho người được quản lý loại đơn. Backend vẫn kiểm lại. */
export function useEditor(children: (workspace: Workspace) => ReactNode) {
    const workspace = useWorkspace();
    return can(workspace, "REQUEST_TYPE_MANAGE") ? (
        children(workspace)
    ) : (
        <Navigate to={requestsPath(workspace.id)} replace />
    );
}
