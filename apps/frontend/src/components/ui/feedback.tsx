import type { ReactNode } from "react";
import {
    CircleAlert,
    CircleCheck,
    Inbox,
    Info,
    LoaderCircle,
    TriangleAlert,
    X,
    type LucideIcon,
} from "lucide-react";
import { Button, IconButton } from "./button";
import { toneStyles, type Tone } from "./display";
import { cn } from "@/lib/utils";
import { ui } from "@/i18n/ui";

export function Spinner() {
    return <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />;
}

export function LoadingState({
    text = ui.loading,
    skeleton = false,
}: {
    text?: string;
    skeleton?: boolean;
}) {
    return (
        <div
            role="status"
            className="grid gap-3 py-3 text-sm text-ink-secondary"
        >
            <span className="flex items-center gap-2">
                <Spinner />
                {text}
            </span>
            {skeleton && <Skeleton />}
        </div>
    );
}

export function Skeleton() {
    return (
        <div aria-hidden className="grid gap-2">
            <div className="h-4 w-3/4 animate-pulse rounded-control bg-surface-muted" />
            <div className="h-4 w-1/2 animate-pulse rounded-control bg-surface-muted" />
        </div>
    );
}

export function EmptyState({
    title = ui.empty,
    description,
    action,
}: {
    title?: string;
    description: string;
    action?: ReactNode;
}) {
    return (
        <div className="grid justify-items-center gap-2 px-4 py-6 text-center">
            <Inbox aria-hidden className="size-5 text-ink-muted" />
            <p className="font-semibold">{title}</p>
            <p className="text-sm text-ink-secondary">{description}</p>
            {action && <div className="mt-2">{action}</div>}
        </div>
    );
}

const alertIcons = {
    neutral: Info,
    info: Info,
    warning: TriangleAlert,
    success: CircleCheck,
    error: CircleAlert,
} satisfies Record<Tone, LucideIcon>;

export function Alert({
    tone = "info",
    title,
    children,
}: {
    tone?: Tone;
    title: string;
    children: ReactNode;
}) {
    const Icon = alertIcons[tone];
    return (
        <div
            className={cn(
                "flex gap-3 rounded-control p-3 text-sm",
                toneStyles[tone],
            )}
        >
            <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
            <div className="min-w-0">
                <p className="font-semibold">{title}</p>
                <div className="mt-1">{children}</div>
            </div>
        </div>
    );
}

export function ErrorState({
    title = ui.error,
    description,
    onRetry,
}: {
    title?: string;
    description: string;
    onRetry?: () => void;
}) {
    return (
        <div className="grid gap-3">
            <Alert tone="error" title={title}>
                {description}
            </Alert>
            {onRetry && (
                <Button
                    variant="outline"
                    className="justify-self-start"
                    onClick={onRetry}
                >
                    {ui.retry}
                </Button>
            )}
        </div>
    );
}

export function Toast({
    message,
    dismiss,
}: {
    message?: string;
    dismiss: () => void;
}) {
    return (
        <div
            className={cn(
                "fixed inset-x-4 bottom-[calc(var(--bottom-height)+var(--safe-bottom)+1rem)] z-(--layer-toast) max-w-sm shell:inset-s-auto shell:bottom-4",
                message &&
                    "rounded-panel border border-border bg-surface p-2 shadow-layer",
            )}
        >
            <div className="flex items-center gap-2">
                <p
                    role="status"
                    aria-atomic="true"
                    className={cn("text-sm", message && "grow ps-2")}
                >
                    {message}
                </p>
                {message && (
                    <IconButton label={ui.close} onClick={dismiss}>
                        <X aria-hidden />
                    </IconButton>
                )}
            </div>
        </div>
    );
}
