import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
    type ReactNode,
} from "react";
import { callApi, isOk, type ApiResult, type Method } from "@/lib/api";
import { apiMessage } from "./copy";

export type Role = "TENANT_ADMIN" | "HR" | "DEPARTMENT_HEAD";
/** Khớp với Permission ở backend. */
export type Permission =
    | "MEMBER_READ"
    | "MEMBER_MANAGE"
    | "ROLE_ASSIGN"
    | "ORGANIZATION_READ"
    | "STRUCTURE_MANAGE"
    | "ASSIGNMENT_MANAGE"
    | "REQUEST_UNBLOCK"
    | "REQUEST_SUMMARY_READ"
    | "REQUEST_TYPE_MANAGE"
    | "LEAVE_BALANCE_READ"
    | "LEAVE_BALANCE_MANAGE"
    | "LEAVE_POLICY_MANAGE"
    | "AUDIT_READ";
export type Workspace = {
    id: string;
    name: string;
    roles: Role[];
    permissions: Permission[];
};
export type Session = {
    account: {
        id: string;
        email: string;
        displayName: string;
        platformAdmin: boolean;
    } | null;
    workspaces: Workspace[];
};

type Call = (
    method: Method,
    path: `/${string}`,
    options?: { body?: unknown; signal?: AbortSignal },
) => Promise<ApiResult>;

type SessionState = {
    /** Chưa có giá trị khi đang tải hoặc khi không tải được. */
    session?: Session;
    error?: string;
    reload: () => void;
    setSession: (session: Session) => void;
    call: Call;
};

export const anonymous: Session = { account: null, workspaces: [] };
const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
    const [state, setState] = useState<{ session?: Session; error?: string }>(
        {},
    );
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        const request = new AbortController();
        void callApi("GET", "/api/session", { signal: request.signal }).then(
            (result) => {
                if (request.signal.aborted) return;
                setState(
                    isOk(result)
                        ? { session: result.body as Session }
                        : { error: apiMessage(result) },
                );
            },
        );
        return () => request.abort();
    }, [attempt]);

    // Các tab dùng chung cookie, nên tab khác có thể đã đổi tài khoản hoặc đăng xuất.
    const refresh = useCallback(async () => {
        const result = await callApi("GET", "/api/session");
        if (!isOk(result)) return;
        const next = result.body as Session;
        setState((current) =>
            JSON.stringify(current.session) === JSON.stringify(next)
                ? current
                : { session: next },
        );
    }, []);

    useEffect(() => {
        const onVisible = () => {
            if (document.visibilityState === "visible") void refresh();
        };
        window.addEventListener("focus", onVisible);
        document.addEventListener("visibilitychange", onVisible);
        return () => {
            window.removeEventListener("focus", onVisible);
            document.removeEventListener("visibilitychange", onVisible);
        };
    }, [refresh]);

    const call = useCallback<Call>(
        async (method, path, options) => {
            const result = await callApi(method, path, options);
            // Phiên hết hạn hoặc bị thu hồi: đưa về đăng nhập ở mọi màn hình.
            if (
                result.kind === "response" &&
                result.problemCode === "UNAUTHORIZED"
            )
                setState({ session: anonymous });
            // Quyền trên màn hình có thể đã cũ.
            if (
                result.kind === "response" &&
                result.problemCode === "FORBIDDEN"
            )
                void refresh();
            return result;
        },
        [refresh],
    );
    const reload = useCallback(() => setAttempt((value) => value + 1), []);
    const setSession = useCallback(
        (session: Session) => setState({ session }),
        [],
    );
    const value = useMemo(
        () => ({ ...state, reload, setSession, call }),
        [state, reload, setSession, call],
    );
    return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession() {
    const value = useContext(SessionContext);
    if (!value) throw new Error("Missing SessionProvider.");
    return value;
}

/** Tải dữ liệu theo đường dẫn. Dữ liệu của đường dẫn cũ không hiện ở đường dẫn mới. */
export function useResource<T>(path: `/${string}` | null) {
    const { call } = useSession();
    const [attempt, setAttempt] = useState(0);
    const [state, setState] = useState<{
        path: string;
        data?: T;
        error?: string;
    }>();
    useEffect(() => {
        if (!path) return;
        const request = new AbortController();
        void call("GET", path, { signal: request.signal }).then((result) => {
            if (request.signal.aborted) return;
            setState(
                isOk(result)
                    ? { path, data: result.body as T }
                    : { path, error: apiMessage(result) },
            );
        });
        return () => request.abort();
    }, [path, attempt, call]);
    const current = state?.path === path ? state : undefined;
    return {
        data: current?.data,
        error: current?.error,
        reload: useCallback(() => setAttempt((value) => value + 1), []),
    };
}

/** Chỉ để ẩn lối vào. Backend kiểm lại quyền ở mọi yêu cầu. */
export function can(workspace: Workspace, permission: Permission) {
    return workspace.permissions.includes(permission);
}

export function requestsPath(workspaceId: string) {
    return `/w/${workspaceId}/requests`;
}

export function notificationsPath(workspaceId: string) {
    return `/w/${workspaceId}/notifications`;
}

export function membersPath(workspaceId: string) {
    return `/w/${workspaceId}/members`;
}

export function delegationsPath(workspaceId: string) {
    return `/w/${workspaceId}/delegations`;
}

/** Trang đầu tiên phù hợp với quyền. Backend vẫn kiểm tra lại mọi yêu cầu. */
export function homePath(session: Session) {
    const workspace = session.workspaces[0];
    if (workspace) return requestsPath(workspace.id);
    return session.account?.platformAdmin ? "/platform/workspaces" : "/account";
}
