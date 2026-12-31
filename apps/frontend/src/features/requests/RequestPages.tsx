import { useEffect, useRef, useState, type ReactNode } from "react";
import {
    Link,
    Navigate,
    Outlet,
    useLocation,
    useNavigate,
    useOutletContext,
    useParams,
    useSearchParams,
} from "react-router";
import {
    Breadcrumb,
    PageHeader,
    Section,
    TabLinks,
} from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import {
    Card,
    DetailList,
    Pagination,
    StatusBadge,
    Table,
} from "@/components/ui/display";
import {
    Alert,
    EmptyState,
    ErrorState,
    LoadingState,
    Toast,
} from "@/components/ui/feedback";
import { Field, Select } from "@/components/ui/form";
import { ConfirmationDialog } from "@/components/ui/overlay";
import { ReasonDialog } from "@/components/ui/reason-dialog";
import { Timeline } from "@/components/ui/timeline";
import { isOk, pageCount, type ApiResult, type PageResult } from "@/lib/api";
import { formatDateTime } from "@/lib/date";
import { cn } from "@/lib/utils";
import { useRequestTypes } from "../organization/requestTypes";
import { apiMessage } from "../session/copy";
import {
    can,
    requestsPath,
    useResource,
    useSession,
    type Workspace,
} from "../session/session";
import { copy, statuses, type Status } from "./copy";
import {
    DraftList,
    draftsApi,
    formDraftsApi,
    type Draft,
    type FormDraft,
} from "./Drafts";
import { formCopy, typeCopy } from "./formCopy";
import { FormCard, FormRequest } from "./FormRequest";
import { summarize, type FormDefinition, type StepMode } from "./forms";
import {
    describeLeave,
    formatDays,
    formatPeriod,
    type LeaveOptions,
    type Period,
    type RouteLevel,
} from "./leave";
import { leaveCopy } from "./leaveCopy";
import { LeaveForm } from "./LeaveForm";
import { notificationsChanged } from "./Notifications";
import { ReassignDialog, type Place } from "./ReassignDialog";
import { RequestAnswers } from "./RequestAnswers";
import { TypeMenu } from "./TypeMenu";
import {
    dueText,
    passedLevels,
    timeline,
    type RequestDetail,
    type RequestItem,
} from "./requests";

type Notice = { notice?: string } | null;

export const useWorkspace = () => useOutletContext<Workspace>();
const api = (workspace: Workspace) =>
    `/api/workspaces/${workspace.id}` as const;

/** Thông báo từ trang trước chỉ hiện một lần, không hiện lại khi tải lại trang. */
function useNotice() {
    const navigate = useNavigate();
    const { state, pathname } = useLocation();
    const [notice, setNotice] = useState((state as Notice)?.notice);
    useEffect(() => {
        if (state) void navigate(pathname, { replace: true, state: null });
    }, [state, pathname, navigate]);
    return [notice, setNotice] as const;
}

/** Khung chung. Đổi Workspace thì bỏ toàn bộ trạng thái cũ. */
export function RequestsLayout({ missing }: { missing: ReactNode }) {
    const { workspaceId } = useParams();
    const { session } = useSession();
    const workspace = session?.workspaces.find(({ id }) => id === workspaceId);
    return workspace ? (
        <Outlet key={workspace.id} context={workspace} />
    ) : (
        missing
    );
}

export function SectionLinks({ workspace }: { workspace: Workspace }) {
    const base = requestsPath(workspace.id);
    const links = [
        { to: base, label: copy.inboxTab },
        { to: `${base}/mine`, label: copy.mine },
        { to: `${base}/informed`, label: copy.informed },
        ...(can(workspace, "REQUEST_SUMMARY_READ")
            ? [{ to: `${base}/overview`, label: copy.overview }]
            : []),
        ...(can(workspace, "REQUEST_UNBLOCK")
            ? [{ to: `${base}/admin`, label: copy.admin }]
            : []),
        ...(can(workspace, "REQUEST_TYPE_MANAGE")
            ? [{ to: `${base}/types`, label: typeCopy.title }]
            : []),
        ...(can(workspace, "LEAVE_BALANCE_READ")
            ? [
                  {
                      to: `${base}/leave`,
                      label: can(workspace, "LEAVE_POLICY_MANAGE")
                          ? leaveCopy.title
                          : leaveCopy.balances,
                  },
              ]
            : []),
    ];
    return <TabLinks label={copy.sections} links={links} className="mb-5" />;
}

function CreateButton({ workspace }: { workspace: Workspace }) {
    const navigate = useNavigate();
    return (
        <Button
            onClick={() => void navigate(`${requestsPath(workspace.id)}/new`)}
        >
            {formCopy.createRequest}
        </Button>
    );
}

type ListName = "inbox" | "mine" | "informed";
const listTexts: Record<ListName, { detail: string; none: string }> = {
    inbox: { detail: copy.inboxDetail, none: copy.noInbox },
    mine: { detail: copy.mineDetail, none: copy.noMine },
    informed: { detail: copy.informedDetail, none: copy.noInformed },
};

export function RequestListPage({ list }: { list: ListName }) {
    const workspace = useWorkspace();
    const [page, setPage] = useState(1);
    const [notice, setNotice] = useNotice();
    const types = useRequestTypes(workspace.id);
    const requests = useResource<PageResult<RequestItem>>(
        `${api(workspace)}/requests/${list}?page=${page}`,
    );
    const { detail, none } = listTexts[list];
    const total = requests.data ? pageCount(requests.data) : 1;
    // Duyệt hết trang cuối thì lùi về trang còn đơn.
    if (page > total) setPage(total);
    return (
        <>
            <PageHeader
                title={copy[list]}
                description={detail}
                primary={<CreateButton workspace={workspace} />}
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
                    {list === "mine" && (
                        <>
                            <LeaveBalances workspace={workspace} />
                            <DraftList workspace={workspace} />
                        </>
                    )}
                    <Card className="overflow-hidden">
                        {requests.data.items.length ? (
                            <ul
                                aria-label={copy[list]}
                                className="divide-y divide-border"
                            >
                                {requests.data.items.map((item) => (
                                    <li key={item.request.id}>
                                        <RequestRow
                                            workspace={workspace}
                                            item={item}
                                            name={types.title(
                                                item.request.requestType,
                                                item.request.number,
                                            )}
                                            list={list}
                                        />
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <EmptyState description={none} />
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
            <Toast message={notice} dismiss={() => setNotice(undefined)} />
        </>
    );
}

/** Năm nay luôn hiện. Năm sau chỉ hiện khi đã có đơn trừ vào. */
function LeaveBalances({ workspace }: { workspace: Workspace }) {
    const options = useResource<LeaveOptions>(
        `${api(workspace)}/leave-options`,
    );
    if (options.error)
        return (
            <ErrorState description={options.error} onRetry={options.reload} />
        );
    if (!options.data) return null;
    return (
        <Card className="p-4">
            <h2 className="mb-2 text-sm font-semibold">{leaveCopy.balance}</h2>
            <DetailList
                items={options.data.balances
                    .filter(
                        ({ used, pending }, index) =>
                            index === 0 || used + pending > 0,
                    )
                    .map(({ year, entitled, pending, remaining }) => ({
                        label: leaveCopy.balanceRow(year),
                        value: [
                            leaveCopy.balanceValue(
                                formatDays(remaining),
                                formatDays(entitled),
                            ),
                            pending > 0 &&
                                leaveCopy.balancePending(formatDays(pending)),
                        ]
                            .filter(Boolean)
                            .join(", "),
                    }))}
            />
        </Card>
    );
}

/** Đơn đã duyệt rồi được hủy thì trạng thái "Đã duyệt" gây hiểu nhầm. */
export function badge(status: Status, cancelled: boolean) {
    return cancelled
        ? { label: leaveCopy.cancelled, tone: "neutral" as const }
        : statuses[status];
}

function RequestRow({
    workspace,
    item: { request, leave },
    name,
    list,
}: {
    workspace: Workspace;
    item: RequestItem;
    name: string;
    list: ListName;
}) {
    const mine = list === "mine";
    const inbox = list === "inbox";
    const status = badge(request.status, leave?.cancelled ?? false);
    const about = [
        !mine && name,
        leave?.cancels && leaveCopy.cancels(leave.cancels),
        leave && describeLeave(leave.period),
    ]
        .filter(Boolean)
        .join(" · ");
    return (
        <Link
            to={`${requestsPath(workspace.id)}/${request.id}`}
            className="grid gap-1 px-4 py-3 text-sm -outline-offset-2 hover:bg-surface-muted"
        >
            <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 font-semibold break-words">
                    {mine ? name : request.requester}
                </span>
                <span className="flex flex-wrap gap-2">
                    {request.overdue && (
                        <StatusBadge tone="error">{copy.overdue}</StatusBadge>
                    )}
                    <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                </span>
            </span>
            {about && <span>{about}</span>}
            <span className="text-ink-secondary">
                {inbox &&
                    request.onBehalfOf &&
                    `${copy.onBehalfOf(request.onBehalfOf)} · `}
                {!inbox &&
                    request.status === "PENDING" &&
                    `${request.approver ? `${copy.waitingFor} ${request.approver}` : copy.waitingAdmin} · `}
                {[
                    dueText(request),
                    copy.updated(formatDateTime(request.updatedAt)),
                ]
                    .filter(Boolean)
                    .join(" · ")}
            </span>
        </Link>
    );
}

export function NewRequestPage() {
    const [parameters] = useSearchParams();
    const workspace = useWorkspace();
    const types = useRequestTypes(workspace.id);
    const draftId = parameters.get("draft");
    const type = parameters.get("type");
    if (type && type !== "LEAVE")
        return (
            <NewFormRequest
                key={draftId ?? type}
                type={type}
                draftId={draftId}
            />
        );
    if (draftId) return <DraftRequest key={draftId} id={draftId} />;
    if (type) return <NewRequest />;
    if (types.error)
        return (
            <NewRequestFrame title={formCopy.chooseType}>
                <ErrorState description={types.error} onRetry={types.reload} />
            </NewRequestFrame>
        );
    if (!types.available) return <LoadingState skeleton />;
    // Chỉ có nghỉ phép thì không cần hỏi.
    if (!types.available.length) return <NewRequest />;
    return (
        <NewRequestFrame
            title={formCopy.chooseType}
            description={formCopy.chooseTypeDetail}
        >
            <TypeMenu
                label={typeCopy.title}
                items={[
                    {
                        code: "LEAVE",
                        name: types.name("LEAVE") ?? "",
                        category: formCopy.leaveCategory,
                        description: formCopy.leaveDescription,
                    },
                    ...types.available,
                ].map(({ code, ...item }) => ({
                    ...item,
                    to: `${requestsPath(workspace.id)}/new?type=${code}`,
                }))}
            />
        </NewRequestFrame>
    );
}

function NewRequestFrame({
    title,
    description,
    children,
}: {
    title: string;
    description?: string;
    children: ReactNode;
}) {
    const workspace = useWorkspace();
    return (
        <>
            <Breadcrumb
                parent={{
                    to: `${requestsPath(workspace.id)}/mine`,
                    label: copy.mine,
                }}
                current={title}
            />
            <PageHeader title={title} description={description} />
            {children}
        </>
    );
}

type Form = {
    code: string;
    name: string;
    release: number;
    definition: FormDefinition;
};

function NewFormRequest({
    type,
    draftId,
}: {
    type: string;
    draftId: string | null;
}) {
    const workspace = useWorkspace();
    const { call } = useSession();
    const navigate = useNavigate();
    const typePath =
        `${api(workspace)}/request-types/${encodeURIComponent(type)}` as const;
    const form = useResource<Form>(`${typePath}/form`);
    const drafts = useResource<FormDraft[]>(
        draftId ? formDraftsApi(workspace) : null,
    );
    const [key] = useState(() => draftId ?? crypto.randomUUID());
    const draft = drafts.data?.find(({ id }) => id === draftId);
    const missing = draftId && drafts.data && !draft;
    const error =
        form.error ?? drafts.error ?? (missing ? copy.draftMissing : undefined);
    if (error)
        return (
            <NewRequestFrame title={formCopy.chooseType}>
                <ErrorState
                    description={error}
                    onRetry={() => {
                        form.reload();
                        drafts.reload();
                    }}
                />
            </NewRequestFrame>
        );
    if (!form.data || (draftId && !draft)) return <LoadingState skeleton />;
    const { name, release, definition } = form.data;
    const base = requestsPath(workspace.id);
    return (
        <NewRequestFrame title={name}>
            <FormRequest
                typePath={typePath}
                release={release}
                definition={definition}
                initial={draft?.data}
                submitLabel={copy.submit}
                submit={(data) =>
                    call("POST", `${api(workspace)}/form-requests`, {
                        body: { key, requestType: type, release, data },
                    })
                }
                onChanged={form.reload}
                onSaved={(body) =>
                    void navigate(`${base}/${(body as { id: string }).id}`, {
                        replace: true,
                        state: { notice: copy.sent } satisfies Notice,
                    })
                }
                saveDraft={(data) =>
                    call("PUT", `${formDraftsApi(workspace)}/${key}`, {
                        body: { requestType: type, data },
                    })
                }
                onDraftSaved={() =>
                    void navigate(`${base}/mine`, {
                        state: { notice: copy.draftSaved } satisfies Notice,
                    })
                }
            />
        </NewRequestFrame>
    );
}

function DraftRequest({ id }: { id: string }) {
    const workspace = useWorkspace();
    const drafts = useResource<Draft[]>(draftsApi(workspace));
    const draft = drafts.data?.find((item) => item.id === id);
    if (draft) return <NewRequest draft={draft} />;
    if (!drafts.data && !drafts.error) return <LoadingState skeleton />;
    return (
        <NewRequestFrame title={copy.create}>
            <ErrorState
                description={drafts.error ?? copy.draftMissing}
                onRetry={drafts.reload}
            />
        </NewRequestFrame>
    );
}

function NewRequest({ draft }: { draft?: Draft }) {
    const workspace = useWorkspace();
    const { call } = useSession();
    const navigate = useNavigate();
    // Một mã cho mỗi đơn, nên bấm gửi lại sau khi mất mạng không tạo đơn thứ hai.
    // Bản nháp dùng luôn mã này, nên gửi xong thì bản nháp mất theo.
    const [key] = useState(() => draft?.id ?? crypto.randomUUID());
    const route = useResource<RouteLevel[]>(
        `${api(workspace)}/leave-requests/route`,
    );
    // Đơn dài có thể cần thêm cấp duyệt, nên theo số ngày đang nhập khi đã có.
    const [quoted, setQuoted] = useState<RouteLevel[]>();
    const levels = quoted ?? route.data;
    const missing = levels?.some(({ approver }) => !approver);
    return (
        <NewRequestFrame title={copy.create} description={copy.createDetail}>
            <FormCard
                route={
                    route.error && !levels ? (
                        <ErrorState
                            description={route.error}
                            onRetry={route.reload}
                        />
                    ) : !levels ? (
                        <LoadingState />
                    ) : (
                        <>
                            <Timeline
                                label={copy.route}
                                items={[
                                    {
                                        id: "you",
                                        title: copy.routeYou,
                                        state: "current",
                                    },
                                    ...levels.map(({ level, approver }) => ({
                                        id: String(level),
                                        title: approver ?? copy.noApprover,
                                        meta: copy.level(level, levels.length),
                                        state: "upcoming" as const,
                                    })),
                                ]}
                            />
                            {missing && (
                                <Alert
                                    tone="warning"
                                    title={copy.routeMissingTitle}
                                >
                                    {copy.routeMissing}
                                </Alert>
                            )}
                        </>
                    )
                }
            >
                <LeaveForm
                    workspace={workspace}
                    onQuote={({ route }) => setQuoted(route)}
                    initial={draft}
                    saveDraft={(entry) =>
                        call("PUT", `${draftsApi(workspace)}/${key}`, {
                            body: entry,
                        })
                    }
                    onDraftSaved={() =>
                        void navigate(`${requestsPath(workspace.id)}/mine`, {
                            state: {
                                notice: copy.draftSaved,
                            } satisfies Notice,
                        })
                    }
                    submitLabel={copy.submit}
                    submit={(leave) =>
                        call("POST", `${api(workspace)}/leave-requests`, {
                            body: { key, leave },
                        })
                    }
                    onSaved={(body) =>
                        void navigate(
                            `${requestsPath(workspace.id)}/${(body as { id: string }).id}`,
                            {
                                replace: true,
                                state: {
                                    notice: copy.sent,
                                } satisfies Notice,
                            },
                        )
                    }
                />
            </FormCard>
        </NewRequestFrame>
    );
}

export function RequestDetailPage() {
    const { requestId } = useParams();
    return <RequestDetailView key={requestId} id={requestId ?? ""} />;
}

function RequestDetailView({ id }: { id: string }) {
    const workspace = useWorkspace();
    const { call } = useSession();
    const navigate = useNavigate();
    // Bấm lại sau khi mất mạng không tạo yêu cầu hủy thứ hai.
    const [cancelKey] = useState(() => crypto.randomUUID());
    const path =
        `${api(workspace)}/requests/${encodeURIComponent(id)}` as const;
    const detail = useResource<RequestDetail>(path);
    const types = useRequestTypes(workspace.id);
    const [notice, setNotice] = useNotice();
    const [failure, setFailure] = useState<string>();
    const [working, setWorking] = useState(false);
    const outcome = useRef<HTMLDivElement>(null);

    // Mở đơn là đã đọc thông báo về đơn đó, kể cả khi vào từ danh sách.
    const version = detail.data?.request.version;
    useEffect(() => {
        if (version)
            void call(
                "POST",
                `${api(workspace)}/notifications/${encodeURIComponent(id)}/read`,
            ).then(notificationsChanged);
    }, [version, call, workspace, id]);

    // Nút vừa bấm biến mất, nên đưa focus tới kết quả.
    useEffect(() => {
        if (notice || failure) outcome.current?.focus();
    }, [notice, failure]);

    async function act(request: Promise<ApiResult>, done: string) {
        setNotice(undefined);
        setFailure(undefined);
        setWorking(true);
        const result = await request;
        setWorking(false);
        if (isOk(result)) setNotice(done);
        else setFailure(apiMessage(result));
        // Cả khi thất bại, đơn có thể vừa được người khác xử lý.
        detail.reload();
    }

    if (!detail.data)
        return detail.error ? (
            <>
                <Breadcrumb
                    parent={{
                        to: requestsPath(workspace.id),
                        label: copy.inbox,
                    }}
                    current={copy.information}
                />
                <PageHeader title={copy.information} />
                {failure ? (
                    <div role="alert">
                        <Alert tone="warning" title={copy.goneTitle}>
                            {copy.gone}
                        </Alert>
                    </div>
                ) : (
                    <ErrorState
                        description={detail.error}
                        onRetry={detail.reload}
                    />
                )}
            </>
        ) : (
            <LoadingState skeleton />
        );

    const { request, periods, leave, form } = detail.data;
    const name = types.title(request.requestType, request.number);
    const cancellation = leave?.cancellation;
    const cancelled = cancellation?.status === "APPROVED";
    const status = badge(request.status, cancelled);
    const period = periods.at(-1);
    const leaveApi =
        `${api(workspace)}/leave-requests/${encodeURIComponent(id)}` as const;
    const answers = form?.rounds.at(-1) ?? {};
    const mine = request.canWithdraw || request.canResubmit || leave?.canCancel;
    const base = requestsPath(workspace.id);
    function resent() {
        setFailure(undefined);
        setNotice(copy.resent);
        detail.reload();
    }
    async function cancel() {
        setNotice(undefined);
        setFailure(undefined);
        setWorking(true);
        const result = await call("POST", `${leaveApi}/cancellation`, {
            body: { key: cancelKey },
        });
        setWorking(false);
        if (isOk(result))
            void navigate(`${base}/${(result.body as { id: string }).id}`, {
                state: { notice: leaveCopy.cancelSent } satisfies Notice,
            });
        else {
            setFailure(apiMessage(result));
            detail.reload();
        }
    }
    const decide = (
        decision: string,
        done: string,
        reason?: string,
        toLevel?: number,
    ) =>
        void act(
            call("POST", `${path}/decision`, {
                body: { version, decision, reason, toLevel },
            }),
            done,
        );

    return (
        <>
            <Breadcrumb
                parent={
                    mine
                        ? { to: `${base}/mine`, label: copy.mine }
                        : { to: base, label: copy.inbox }
                }
                current={name}
            />
            <PageHeader
                title={name}
                secondary={
                    <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                }
            />
            <div className="grid max-w-3xl gap-6">
                <div
                    ref={outcome}
                    tabIndex={-1}
                    className={cn(!notice && !failure && "hidden")}
                >
                    {notice && (
                        <div role="status">
                            <Alert tone="success" title={notice}>
                                {request.status === "PENDING"
                                    ? request.approver
                                        ? `${copy.waitingFor} ${request.approver}.`
                                        : `${copy.waitingAdmin}.`
                                    : `${status.label}.`}
                            </Alert>
                        </div>
                    )}
                    {failure && (
                        <div role="alert">
                            <Alert tone="error" title={copy.failed}>
                                {failure}
                            </Alert>
                        </div>
                    )}
                </div>
                {request.canDecide && request.onBehalfOf && (
                    <Alert
                        tone="info"
                        title={copy.onBehalfOf(request.onBehalfOf)}
                    >
                        {copy.onBehalfDetail}
                    </Alert>
                )}
                {leave?.cancels && (
                    <Alert tone="info" title={leaveCopy.cancels(leave.cancels)}>
                        {leaveCopy.cancelsDetail}
                    </Alert>
                )}
                {cancellation && (
                    <Alert
                        tone="info"
                        title={
                            cancelled
                                ? leaveCopy.cancelledBy(cancellation.number)
                                : leaveCopy.cancelPending(cancellation.number)
                        }
                    >
                        {!cancelled && leaveCopy.cancelPendingDetail}
                    </Alert>
                )}
                <Card className="grid gap-6 p-4 sm:p-6">
                    <section
                        aria-label={copy.information}
                        className="grid min-w-0 gap-6"
                    >
                        <RequestAnswers
                            requester={request.requester}
                            details={period && leaveItems(period)}
                            fields={form?.definition.fields}
                            answers={answers}
                            viewers={request.viewers}
                        />
                    </section>
                    <section className="grid gap-3">
                        <h2 className="text-sm font-semibold">
                            {copy.progress}
                        </h2>
                        <Timeline
                            label={copy.progress}
                            items={timeline(detail.data)}
                        />
                    </section>
                    {working ? (
                        <LoadingState text={copy.working} />
                    ) : (
                        (request.canDecide ||
                            request.canWithdraw ||
                            leave?.canCancel) && (
                            <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
                                {request.canDecide && (
                                    <>
                                        <ReasonDialog
                                            trigger={copy.reject}
                                            triggerVariant="ghost"
                                            title={copy.rejectTitle(name)}
                                            description={copy.rejectHelp}
                                            label={copy.reason}
                                            error={copy.reasonError}
                                            maxLength={500}
                                            confirmVariant="destructive"
                                            onConfirm={(reason) =>
                                                decide(
                                                    "REJECT",
                                                    copy.rejected,
                                                    reason,
                                                )
                                            }
                                        />
                                        <ReturnDialog
                                            request={request}
                                            name={name}
                                            onConfirm={(reason, toLevel) =>
                                                decide(
                                                    "RETURN",
                                                    toLevel
                                                        ? copy.sentBack(toLevel)
                                                        : copy.returned,
                                                    reason,
                                                    toLevel,
                                                )
                                            }
                                        />
                                        <ConfirmationDialog
                                            trigger={copy.approve}
                                            triggerVariant="primary"
                                            title={copy.approveTitle(name)}
                                            description={[
                                                request.requester,
                                                leave?.cancels &&
                                                    leaveCopy.cancels(
                                                        leave.cancels,
                                                    ),
                                                period && describeLeave(period),
                                                form &&
                                                    summarize(
                                                        form.definition,
                                                        answers,
                                                    ),
                                            ]
                                                .filter(Boolean)
                                                .join(" · ")}
                                            confirmVariant="primary"
                                            onConfirm={() =>
                                                decide("APPROVE", copy.approved)
                                            }
                                        />
                                    </>
                                )}
                                {leave?.canCancel && (
                                    <ConfirmationDialog
                                        trigger={leaveCopy.cancel}
                                        title={leaveCopy.cancelTitle(name)}
                                        description={leaveCopy.cancelHelp}
                                        confirmLabel={leaveCopy.cancel}
                                        onConfirm={() => void cancel()}
                                    />
                                )}
                                {request.canWithdraw && (
                                    <ConfirmationDialog
                                        trigger={copy.withdraw}
                                        title={copy.withdrawTitle(name)}
                                        description={copy.withdrawHelp}
                                        confirmLabel={copy.withdraw}
                                        onConfirm={() =>
                                            void act(
                                                call(
                                                    "POST",
                                                    `${path}/withdraw`,
                                                    { body: { version } },
                                                ),
                                                copy.withdrawn,
                                            )
                                        }
                                    />
                                )}
                            </div>
                        )
                    )}
                </Card>
                {request.canResubmit && !working && form && (
                    <Section title={copy.reviseTitle}>
                        <p className="text-sm text-ink-secondary">
                            {copy.reviseDetail}
                        </p>
                        <FormRequest
                            key={version}
                            typePath={`${api(workspace)}/request-types/${request.requestType}`}
                            release={form.release}
                            definition={form.definition}
                            initial={answers}
                            submitLabel={copy.resubmit}
                            submit={(data) =>
                                call(
                                    "POST",
                                    `${api(workspace)}/form-requests/${encodeURIComponent(id)}/resubmit`,
                                    { body: { version, data } },
                                )
                            }
                            onSaved={resent}
                        />
                    </Section>
                )}
                {request.canResubmit && !working && leave?.cancels && (
                    <Button
                        className="justify-self-end"
                        onClick={() =>
                            void act(
                                call(
                                    "POST",
                                    `${leaveApi}/resubmit-cancellation`,
                                    { body: { version } },
                                ),
                                copy.resent,
                            )
                        }
                    >
                        {leaveCopy.resubmitCancel}
                    </Button>
                )}
                {request.canResubmit &&
                    !working &&
                    !form &&
                    !leave?.cancels && (
                        <Section title={copy.reviseTitle}>
                            <Card className="grid gap-4 p-4 sm:p-6">
                                <p className="text-sm text-ink-secondary">
                                    {copy.reviseDetail}
                                </p>
                                <LeaveForm
                                    key={version}
                                    workspace={workspace}
                                    initial={period}
                                    submitLabel={copy.resubmit}
                                    submit={(next) =>
                                        call("POST", `${leaveApi}/resubmit`, {
                                            body: { version, leave: next },
                                        })
                                    }
                                    onSaved={resent}
                                />
                            </Card>
                        </Section>
                    )}
            </div>
        </>
    );
}

/** Đơn cũ không có loại nghỉ và số ngày. */
function leaveItems(period: Period) {
    return [
        ...(period.typeName
            ? [{ label: leaveCopy.type, value: period.typeName }]
            : []),
        { label: leaveCopy.period, value: formatPeriod(period) },
        ...(period.days === null
            ? []
            : [
                  {
                      label: leaveCopy.count,
                      value: leaveCopy.days(formatDays(period.days)),
                  },
              ]),
    ];
}

/** Ở cấp đầu chỉ trả được cho người gửi. Từ cấp 2 thì chọn thêm được một cấp đã duyệt. */
function ReturnDialog({
    request,
    name,
    onConfirm,
}: {
    request: RequestDetail["request"];
    name: string;
    onConfirm: (reason: string, toLevel?: number) => void;
}) {
    const [target, setTarget] = useState("");
    const passed = passedLevels(request);
    return (
        <ReasonDialog
            trigger={passed.length ? copy.sendBack : copy.return}
            triggerVariant="outline"
            title={
                passed.length
                    ? copy.sendBackTitle(name)
                    : copy.returnTitle(name)
            }
            description={passed.length ? copy.sendBackHelp : copy.returnHelp}
            label={copy.reason}
            error={copy.reasonError}
            maxLength={500}
            confirmVariant="primary"
            onConfirm={(reason) =>
                onConfirm(reason, target ? Number(target) : undefined)
            }
        >
            {passed.length > 0 && (
                <Field label={copy.sendBackTo}>
                    {(props) => (
                        <Select
                            {...props}
                            value={target}
                            onChange={(event) => setTarget(event.target.value)}
                        >
                            <option value="">
                                {copy.toRequester(request.requester)}
                            </option>
                            {passed.map(({ level, approvers }) => (
                                <option key={level} value={level}>
                                    {copy.toLevel(level, approvers)}
                                </option>
                            ))}
                        </Select>
                    )}
                </Field>
            )}
        </ReasonDialog>
    );
}

type Pending = {
    id: string;
    requestType: string;
    number: number;
    version: number;
    requester: string;
    level: number;
    levels: number;
    mode: StepMode | null;
    approvers: Place[];
    blocked: boolean;
    own: boolean;
    dueAt: string | null;
    overdue: boolean;
    updatedAt: string;
};

function placeNames(places: Place[]) {
    return places
        .flatMap(({ approver, active, decided }) =>
            !approver
                ? []
                : decided
                  ? copy.decidedBy(approver)
                  : active
                    ? approver
                    : copy.revoked(approver),
        )
        .join(", ");
}

export function RequestAdminPage() {
    const workspace = useWorkspace();
    return can(workspace, "REQUEST_UNBLOCK") ? (
        <RequestAdmin workspace={workspace} />
    ) : (
        <Navigate to={requestsPath(workspace.id)} replace />
    );
}

function RequestAdmin({ workspace }: { workspace: Workspace }) {
    const { call } = useSession();
    const types = useRequestTypes(workspace.id);
    const base = api(workspace);
    const [page, setPage] = useState(1);
    const pending = useResource<PageResult<Pending>>(
        `${base}/pending-requests?page=${page}`,
    );
    const total = pending.data ? pageCount(pending.data) : 1;
    if (page > total) setPage(total);
    const [notice, setNotice] = useState<string>();
    const [failure, setFailure] = useState<string>();

    async function reroute({ id, version }: Pending) {
        setFailure(undefined);
        const result = await call(
            "POST",
            `${base}/pending-requests/${id}/reroute`,
            { body: { version } },
        );
        if (isOk(result)) setNotice(copy.rerouted);
        else setFailure(apiMessage(result));
        refresh();
    }

    function refresh() {
        pending.reload();
        notificationsChanged();
    }

    return (
        <>
            <PageHeader title={copy.admin} description={copy.adminDetail} />
            <SectionLinks workspace={workspace} />
            <div className="grid gap-8">
                {failure && (
                    <div role="alert">
                        <Alert tone="error" title={copy.failed}>
                            {failure}
                        </Alert>
                    </div>
                )}
                <Section title={copy.pending}>
                    <p className="text-sm text-ink-secondary">
                        {copy.pendingHelp}
                    </p>
                    {pending.error ? (
                        <ErrorState
                            description={pending.error}
                            onRetry={pending.reload}
                        />
                    ) : !pending.data ? (
                        <LoadingState skeleton />
                    ) : (
                        <Table
                            caption={copy.pending}
                            rows={pending.data.items}
                            rowKey={({ id }) => id}
                            columns={[
                                {
                                    id: "request",
                                    label: copy.request,
                                    cell: ({ requestType, number }) => (
                                        <span className="font-semibold">
                                            {types.title(requestType, number)}
                                        </span>
                                    ),
                                },
                                {
                                    id: "requester",
                                    label: copy.requester,
                                    cell: ({ requester }) => requester,
                                },
                                {
                                    id: "step",
                                    label: copy.step,
                                    cell: ({ level, levels: all }) =>
                                        `${level}/${all}`,
                                },
                                {
                                    id: "approver",
                                    label: copy.approver,
                                    cell: ({ approvers, blocked, mode }) => (
                                        <span className="flex flex-wrap items-center gap-2">
                                            {blocked && (
                                                <StatusBadge tone="error">
                                                    {copy.blocked}
                                                </StatusBadge>
                                            )}
                                            <span>
                                                {placeNames(approvers)}
                                                {mode && (
                                                    <span className="block text-ink-secondary">
                                                        {formCopy.modes[mode]}
                                                    </span>
                                                )}
                                            </span>
                                        </span>
                                    ),
                                },
                                {
                                    id: "since",
                                    label: copy.since,
                                    cell: ({ updatedAt }) =>
                                        formatDateTime(updatedAt),
                                },
                                {
                                    id: "due",
                                    label: copy.dueAt,
                                    cell: ({ dueAt, overdue }) => (
                                        <span className="flex flex-wrap items-center gap-2">
                                            {overdue && (
                                                <StatusBadge tone="error">
                                                    {copy.overdue}
                                                </StatusBadge>
                                            )}
                                            {dueAt
                                                ? formatDateTime(dueAt)
                                                : copy.noDue}
                                        </span>
                                    ),
                                },
                                {
                                    id: "actions",
                                    label: copy.actions,
                                    align: "end",
                                    cell: (row) => (
                                        <span className="flex flex-wrap justify-end gap-2">
                                            {row.blocked && (
                                                <Button
                                                    size="small"
                                                    variant="outline"
                                                    aria-label={`${copy.reroute}: ${types.title(row.requestType, row.number)}`}
                                                    onClick={() =>
                                                        void reroute(row)
                                                    }
                                                >
                                                    {copy.reroute}
                                                </Button>
                                            )}
                                            {!row.own && (
                                                <ReassignDialog
                                                    workspaceId={workspace.id}
                                                    places={row.approvers}
                                                    name={types.title(
                                                        row.requestType,
                                                        row.number,
                                                    )}
                                                    submit={(body) =>
                                                        call(
                                                            "POST",
                                                            `${base}/pending-requests/${row.id}/approver`,
                                                            {
                                                                body: {
                                                                    version:
                                                                        row.version,
                                                                    ...body,
                                                                },
                                                            },
                                                        )
                                                    }
                                                    onSaved={() => {
                                                        setFailure(undefined);
                                                        setNotice(
                                                            copy.reassigned,
                                                        );
                                                        refresh();
                                                    }}
                                                />
                                            )}
                                        </span>
                                    ),
                                },
                            ]}
                            fallback={
                                <EmptyState description={copy.noPending} />
                            }
                        />
                    )}
                    {total > 1 && (
                        <Pagination
                            page={page}
                            total={total}
                            onChange={setPage}
                        />
                    )}
                </Section>
            </div>
            <Toast message={notice} dismiss={() => setNotice(undefined)} />
        </>
    );
}
