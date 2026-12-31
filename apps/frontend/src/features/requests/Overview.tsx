import { useState } from "react";
import { Navigate } from "react-router";
import { PageHeader } from "@/components/layout/page";
import { Card, Pagination, StatusBadge } from "@/components/ui/display";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/feedback";
import { pageCount, type PageResult } from "@/lib/api";
import { formatDate, formatDateTime } from "@/lib/date";
import { useRequestTypes } from "../organization/requestTypes";
import {
    can,
    requestsPath,
    useResource,
    type Workspace,
} from "../session/session";
import { copy, type Status } from "./copy";
import { leaveCopy } from "./leaveCopy";
import { badge, SectionLinks, useWorkspace } from "./RequestPages";

type OverviewItem = {
    request: {
        id: string;
        requestType: string;
        number: number;
        status: Status;
        requester: string;
        department: string | null;
        createdAt: string;
    };
    leave: {
        startsOn: string;
        endsOn: string;
        /** Số của đơn mà đơn này xin hủy. */
        cancels: number | null;
        cancelled: boolean;
    } | null;
};

export function RequestOverviewPage() {
    const workspace = useWorkspace();
    return can(workspace, "REQUEST_SUMMARY_READ") ? (
        <Overview workspace={workspace} />
    ) : (
        <Navigate to={requestsPath(workspace.id)} replace />
    );
}

/** Chỉ theo dõi. Dòng không mở được đơn, vì quyền này không gồm nội dung. */
function Overview({ workspace }: { workspace: Workspace }) {
    const [page, setPage] = useState(1);
    const types = useRequestTypes(workspace.id);
    const requests = useResource<PageResult<OverviewItem>>(
        `/api/workspaces/${workspace.id}/requests/overview?page=${page}`,
    );
    const total = requests.data ? pageCount(requests.data) : 1;
    if (page > total) setPage(total);
    return (
        <>
            <PageHeader
                title={copy.overview}
                description={copy.overviewDetail}
            />
            <SectionLinks workspace={workspace} />
            {requests.error ? (
                <ErrorState
                    description={requests.error}
                    onRetry={requests.reload}
                />
            ) : !requests.data ? (
                <LoadingState skeleton />
            ) : (
                <div className="grid gap-4">
                    <Card className="overflow-hidden">
                        {requests.data.items.length ? (
                            <ul
                                aria-label={copy.overview}
                                className="divide-y divide-border"
                            >
                                {requests.data.items.map((item) => (
                                    <li key={item.request.id}>
                                        <OverviewRow
                                            item={item}
                                            name={types.title(
                                                item.request.requestType,
                                                item.request.number,
                                            )}
                                        />
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <EmptyState description={copy.noOverview} />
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

function OverviewRow({
    item: { request, leave },
    name,
}: {
    item: OverviewItem;
    name: string;
}) {
    const status = badge(request.status, leave?.cancelled ?? false);
    const about = [
        name,
        leave?.cancels && leaveCopy.cancels(leave.cancels),
        leave &&
            (leave.startsOn === leave.endsOn
                ? formatDate(leave.startsOn)
                : `${formatDate(leave.startsOn)} – ${formatDate(leave.endsOn)}`),
    ]
        .filter(Boolean)
        .join(" · ");
    return (
        <div className="grid gap-1 px-4 py-3 text-sm">
            <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 font-semibold break-words">
                    {request.requester}
                </span>
                <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
            </span>
            <span className="min-w-0 break-words">{about}</span>
            <span className="text-ink-secondary">
                {request.department && `${request.department} · `}
                {copy.sentAt(formatDateTime(request.createdAt))}
            </span>
        </div>
    );
}
