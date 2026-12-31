import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "react-router";
import { ChevronRight, TriangleAlert } from "lucide-react";
import { Section } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/display";
import { Alert, ErrorState, LoadingState } from "@/components/ui/feedback";
import { ConfirmationDialog } from "@/components/ui/overlay";
import { builderCopy as copy } from "./builderCopy";
import { typeCopy } from "./formCopy";
import type { DraftProblem } from "./typeDraft";

export type PublishOutcome = { notice?: string; failure?: string };

/** Việc còn phải sửa, những gì sẽ đổi so với bản đang dùng, rồi mới phát hành. */
export function PublishTab({
    name,
    problems,
    linkTo,
    changes,
    outcome,
    archived,
    blocked,
    working,
    onPublish,
    onBack,
}: {
    name: string;
    problems: DraftProblem[];
    /** Địa chỉ và trạng thái đưa tới đúng chỗ phải sửa. */
    linkTo: (problem: DraftProblem) => {
        to: string;
        state: unknown;
        onClick: () => void;
    };
    /** Trống khi loại đơn chưa phát hành lần nào. */
    changes?: { texts?: string[]; error?: string; onRetry: () => void };
    outcome?: PublishOutcome;
    archived: boolean;
    /** Bản đang soạn không lưu được nữa. */
    blocked: boolean;
    working: boolean;
    onPublish: () => void;
    onBack: () => void;
}) {
    const result = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (outcome) result.current?.focus();
    }, [outcome]);
    const same = changes?.texts?.length === 0;

    return (
        <div className="grid max-w-3xl gap-8">
            <div
                ref={result}
                tabIndex={-1}
                hidden={!outcome}
                className="outline-none"
            >
                {outcome?.notice && (
                    <div role="status">
                        <Alert tone="success" title={typeCopy.done}>
                            {outcome.notice}
                        </Alert>
                    </div>
                )}
                {outcome?.failure && (
                    <div role="alert">
                        <Alert tone="error" title={typeCopy.invalid}>
                            {outcome.failure}
                        </Alert>
                    </div>
                )}
            </div>
            <Section title={copy.toFixTitle}>
                {problems.length ? (
                    <>
                        <p className="text-sm text-ink-secondary">
                            {copy.toFixHelp}
                        </p>
                        <Card className="overflow-hidden">
                            <ul className="divide-y divide-border">
                                {problems.map((problem) => (
                                    <li key={problem.text}>
                                        <Link
                                            {...linkTo(problem)}
                                            className="flex min-h-11 items-center gap-3 px-4 py-3 text-sm -outline-offset-2 hover:bg-surface-muted"
                                        >
                                            <TriangleAlert
                                                aria-hidden
                                                className="size-4 shrink-0 text-error"
                                            />
                                            <span className="min-w-0 flex-1">
                                                {problem.text}
                                            </span>
                                            <ChevronRight
                                                aria-hidden
                                                className="size-4 shrink-0 text-ink-muted"
                                            />
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </Card>
                    </>
                ) : (
                    <Alert tone="success" title={copy.nothingToFix}>
                        {copy.nothingToFixHelp}
                    </Alert>
                )}
            </Section>
            {!archived && (
                <Section title={copy.changesTitle}>
                    {!changes ? (
                        <Muted>{copy.firstRelease}</Muted>
                    ) : changes.error ? (
                        <ErrorState
                            description={changes.error}
                            onRetry={changes.onRetry}
                        />
                    ) : !changes.texts ? (
                        <LoadingState />
                    ) : same ? (
                        <Muted>{copy.noChanges}</Muted>
                    ) : (
                        <Card className="p-4">
                            <ul className="grid list-disc gap-2 ps-5 text-sm">
                                {changes.texts.map((text) => (
                                    <li key={text} className="break-words">
                                        {text}
                                    </li>
                                ))}
                            </ul>
                        </Card>
                    )}
                </Section>
            )}
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-5">
                <Button variant="ghost" onClick={onBack}>
                    {typeCopy.back}
                </Button>
                {working ? (
                    <Button loading>{typeCopy.publish}</Button>
                ) : archived || blocked || same || problems.length ? (
                    <Button disabled>{typeCopy.publish}</Button>
                ) : (
                    <ConfirmationDialog
                        trigger={typeCopy.publish}
                        triggerVariant="primary"
                        title={typeCopy.publishTitle(name)}
                        description={typeCopy.publishHelp}
                        confirmLabel={typeCopy.publish}
                        confirmVariant="primary"
                        onConfirm={onPublish}
                    />
                )}
            </div>
        </div>
    );
}

function Muted({ children }: { children: ReactNode }) {
    return <p className="text-sm text-ink-secondary">{children}</p>;
}
