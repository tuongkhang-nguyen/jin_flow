import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useOutletContext } from "react-router";
import { Bell } from "lucide-react";
import { PageHeader } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { Card, Pagination } from "@/components/ui/display";
import {
    Alert,
    EmptyState,
    ErrorState,
    LoadingState,
} from "@/components/ui/feedback";
import { isOk, pageCount, type PageResult } from "@/lib/api";
import { formatDateTime } from "@/lib/date";
import { cn } from "@/lib/utils";
import { useRequestTypes } from "../organization/requestTypes";
import { apiMessage } from "../session/copy";
import {
    notificationsPath,
    requestsPath,
    useResource,
    useSession,
    type Workspace,
} from "../session/session";
import { copy, notificationTexts, type NotificationKind } from "./copy";

type Item = {
    requestId: string;
    requestType: string;
    kind: NotificationKind;
    number: number;
    createdAt: string;
    read: boolean;
};

/** Việc của quản trị, xử lý ở trang Quản trị đơn. */
const forAdmin: NotificationKind[] = ["BLOCKED", "UNATTENDED"];
const changed = "jinflow:notifications";

/** Báo cho chuông đếm lại sau khi đọc hoặc xử lý đơn. */
export function notificationsChanged() {
    window.dispatchEvent(new Event(changed));
}

/**
 * Đếm lại khi chuyển trang, quay lại cửa sổ hoặc xử lý đơn. Không hỏi máy chủ theo chu kỳ,
 * vì như vậy phiên đăng nhập bỏ quên sẽ không bao giờ hết hạn.
 */
export function NotificationBell({ workspace }: { workspace: Workspace }) {
    const { pathname } = useLocation();
    const { data, reload } = useResource<{ count: number }>(
        `/api/workspaces/${workspace.id}/notifications/unread`,
    );
    const previous = useRef(pathname);
    useEffect(() => {
        if (previous.current === pathname) return;
        previous.current = pathname;
        reload();
    }, [pathname, reload]);
    useEffect(() => {
        window.addEventListener(changed, reload);
        window.addEventListener("focus", reload);
        return () => {
            window.removeEventListener(changed, reload);
            window.removeEventListener("focus", reload);
        };
    }, [reload]);
    const count = data?.count ?? 0;
    return (
        <Link
            to={notificationsPath(workspace.id)}
            aria-label={copy.bell(count)}
            className="relative inline-flex size-11 items-center justify-center rounded-control text-ink-secondary hover:bg-surface-muted"
        >
            <Bell aria-hidden className="size-5" />
            {count > 0 && (
                <span
                    aria-hidden
                    className="absolute end-0.5 top-0.5 min-w-5 rounded-full bg-error px-1 text-center text-xs leading-5 font-semibold text-primary-foreground"
                >
                    {count > 99 ? "99+" : count}
                </span>
            )}
        </Link>
    );
}

export function NotificationsPage() {
    const workspace = useOutletContext<Workspace>();
    const { call } = useSession();
    const types = useRequestTypes(workspace.id);
    const [page, setPage] = useState(1);
    const [failure, setFailure] = useState<string>();
    const base = `/api/workspaces/${workspace.id}/notifications` as const;
    const list = useResource<PageResult<Item>>(`${base}?page=${page}`);
    const total = list.data ? pageCount(list.data) : 1;
    if (page > total) setPage(total);

    async function read(path: `/${string}`) {
        const result = await call("POST", path);
        setFailure(isOk(result) ? undefined : apiMessage(result));
        list.reload();
        notificationsChanged();
    }

    return (
        <>
            <PageHeader
                title={copy.notifications}
                description={copy.notificationsDetail}
                secondary={
                    list.data?.items.some((item) => !item.read) && (
                        <Button
                            variant="outline"
                            onClick={() => void read(`${base}/read`)}
                        >
                            {copy.readAll}
                        </Button>
                    )
                }
            />
            {failure && (
                <div role="alert" className="mb-4">
                    <Alert tone="error" title={copy.failed}>
                        {failure}
                    </Alert>
                </div>
            )}
            {list.error ? (
                <ErrorState description={list.error} onRetry={list.reload} />
            ) : !list.data ? (
                <LoadingState skeleton />
            ) : (
                <div className="grid gap-4">
                    <Card className="overflow-hidden">
                        {list.data.items.length ? (
                            <ul
                                aria-label={copy.notifications}
                                className="divide-y divide-border"
                            >
                                {list.data.items.map((item) => (
                                    <li key={item.requestId}>
                                        <Link
                                            to={`${requestsPath(workspace.id)}/${forAdmin.includes(item.kind) ? "admin" : item.requestId}`}
                                            onClick={() => {
                                                // Trang đơn tự đánh dấu đã đọc, trang quản trị thì không.
                                                if (
                                                    forAdmin.includes(item.kind)
                                                )
                                                    void read(
                                                        `${base}/${item.requestId}/read`,
                                                    );
                                            }}
                                            className="grid gap-1 px-4 py-3 text-sm -outline-offset-2 hover:bg-surface-muted"
                                        >
                                            <span className="flex items-start gap-2">
                                                <span
                                                    aria-hidden
                                                    className={cn(
                                                        "mt-1.5 size-2 shrink-0 rounded-full",
                                                        !item.read &&
                                                            "bg-primary",
                                                    )}
                                                />
                                                <span
                                                    className={cn(
                                                        !item.read &&
                                                            "font-semibold",
                                                    )}
                                                >
                                                    {!item.read && (
                                                        <span className="sr-only">
                                                            {copy.unread}{" "}
                                                        </span>
                                                    )}
                                                    {notificationTexts[
                                                        item.kind
                                                    ](
                                                        types.title(
                                                            item.requestType,
                                                            item.number,
                                                        ),
                                                    )}
                                                </span>
                                            </span>
                                            <span className="ps-4 text-ink-secondary">
                                                {formatDateTime(item.createdAt)}
                                            </span>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <EmptyState description={copy.noNotifications} />
                        )}
                    </Card>
                    {total > 1 && (
                        <Pagination
                            page={page}
                            total={total}
                            onChange={setPage}
                        />
                    )}
                </div>
            )}
        </>
    );
}
