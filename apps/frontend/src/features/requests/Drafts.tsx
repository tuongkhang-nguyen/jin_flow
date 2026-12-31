import { useState } from "react";
import { Link } from "react-router";
import { Section } from "@/components/layout/page";
import { Card } from "@/components/ui/display";
import { Alert, ErrorState } from "@/components/ui/feedback";
import { ConfirmationDialog } from "@/components/ui/overlay";
import { isOk } from "@/lib/api";
import { formatDate, formatDateTime } from "@/lib/date";
import { useRequestTypes } from "../organization/requestTypes";
import { apiMessage } from "../session/copy";
import {
    requestsPath,
    useResource,
    useSession,
    type Workspace,
} from "../session/session";
import { copy } from "./copy";
import type { Answers } from "./forms";
import { formatPeriod, type LeaveDraft } from "./leave";

export type Draft = LeaveDraft & { id: string; updatedAt: string };
export type FormDraft = {
    id: string;
    requestType: string;
    data: Answers;
    updatedAt: string;
};

export const draftsApi = (workspace: Workspace) =>
    `/api/workspaces/${workspace.id}/leave-drafts` as const;
export const formDraftsApi = (workspace: Workspace) =>
    `/api/workspaces/${workspace.id}/form-drafts` as const;

function describe({ startsOn, endsOn, startTime, endTime }: LeaveDraft) {
    if (startsOn && endsOn)
        return formatPeriod({ startsOn, endsOn, startTime, endTime });
    if (!startsOn && !endsOn) return copy.draftUnnamed;
    return startsOn
        ? `${copy.from} ${formatDate(startsOn)}`
        : `${copy.to} ${formatDate(endsOn ?? "")}`;
}

/** Không hiện gì khi chưa có bản nháp. */
export function DraftList({ workspace }: { workspace: Workspace }) {
    const { call } = useSession();
    const types = useRequestTypes(workspace.id);
    const leave = useResource<Draft[]>(draftsApi(workspace));
    const forms = useResource<FormDraft[]>(formDraftsApi(workspace));
    const [failure, setFailure] = useState<string>();

    const reload = () => {
        leave.reload();
        forms.reload();
    };
    const base = requestsPath(workspace.id);
    const drafts = [
        ...(leave.data ?? []).map((draft) => ({
            id: draft.id,
            updatedAt: draft.updatedAt,
            title: `${types.name("LEAVE") ?? ""}: ${describe(draft)}`,
            api: draftsApi(workspace),
            to: `${base}/new?draft=${draft.id}`,
        })),
        ...(forms.data ?? []).map(({ id, requestType, updatedAt }) => ({
            id,
            updatedAt,
            title: types.name(requestType) ?? copy.draftUnnamed,
            api: formDraftsApi(workspace),
            to: `${base}/new?type=${requestType}&draft=${id}`,
        })),
    ].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    async function remove(path: `/${string}`) {
        const result = await call("DELETE", path);
        setFailure(isOk(result) ? undefined : apiMessage(result));
        reload();
    }

    const error = leave.error ?? forms.error;
    if (error) return <ErrorState description={error} onRetry={reload} />;
    if (!drafts.length && !failure) return null;
    return (
        <Section title={copy.drafts}>
            {failure && (
                <div role="alert">
                    <Alert tone="error" title={copy.failed}>
                        {failure}
                    </Alert>
                </div>
            )}
            <Card className="overflow-hidden">
                <ul aria-label={copy.drafts} className="divide-y divide-border">
                    {drafts.map((draft) => (
                        <li
                            key={draft.id}
                            className="flex items-center gap-2 pe-4"
                        >
                            <Link
                                to={draft.to}
                                className="grid min-w-0 grow gap-1 px-4 py-3 text-sm -outline-offset-2 hover:bg-surface-muted"
                            >
                                <span className="font-semibold">
                                    {draft.title}
                                </span>
                                <span className="text-ink-secondary">
                                    {copy.updated(
                                        formatDateTime(draft.updatedAt),
                                    )}
                                </span>
                            </Link>
                            <ConfirmationDialog
                                trigger={copy.deleteDraft}
                                triggerLabel={`${copy.deleteDraft}: ${draft.title}`}
                                triggerSize="small"
                                triggerVariant="ghost"
                                title={copy.deleteDraftTitle}
                                description={copy.deleteDraftHelp}
                                confirmLabel={copy.deleteDraft}
                                onConfirm={() =>
                                    void remove(`${draft.api}/${draft.id}`)
                                }
                            />
                        </li>
                    ))}
                </ul>
            </Card>
        </Section>
    );
}
