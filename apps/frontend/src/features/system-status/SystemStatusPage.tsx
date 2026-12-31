import { useEffect, useState } from "react";
import {
    CircleCheck,
    CircleHelp,
    Database,
    LoaderCircle,
    RefreshCw,
    Server,
    TriangleAlert,
    Unplug,
} from "lucide-react";
import { PageHeader } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import {
    Card,
    StatusBadge,
    toneStyles,
    type Tone,
} from "@/components/ui/display";
import { messages as vi } from "@/i18n/messages";
import { cn } from "@/lib/utils";
import {
    getSystemStatus,
    type Status,
    type SystemStatus,
} from "./system-status";

const initialStatus: SystemStatus = { status: "checking", backend: "checking" };
const appearance = {
    checking: { icon: LoaderCircle, tone: "info" },
    ready: { icon: CircleCheck, tone: "success" },
    unready: { icon: TriangleAlert, tone: "warning" },
    disconnected: { icon: Unplug, tone: "error" },
    unknown: { icon: CircleHelp, tone: "neutral" },
} satisfies Record<Status, { icon: typeof Server; tone: Tone }>;
const backendLabels = {
    checking: vi.checking,
    connected: vi.connected,
    unavailable: vi.unavailable,
    uncertain: vi.uncertain,
};
const readinessLabels = {
    ready: vi.ready,
    unready: vi.unready,
    checking: vi.checking,
    disconnected: vi.uncertain,
    unknown: vi.uncertain,
};

const timeFormat = new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZoneName: "short",
});

export function SystemStatusPage() {
    const [attempt, setAttempt] = useState(0);
    const [state, setState] = useState(initialStatus);
    const [checkedAt, setCheckedAt] = useState<Date>();

    useEffect(() => {
        const request = new AbortController();
        void getSystemStatus(request.signal).then((result) => {
            if (request.signal.aborted) return;
            setState(result);
            setCheckedAt(new Date());
        });
        return () => request.abort();
    }, [attempt]);

    const checking = state.status === "checking";
    const statusText = vi.status[state.status];
    const { icon: Icon, tone } = appearance[state.status];

    function recheck() {
        if (checking) return;
        setState(initialStatus);
        setAttempt((value) => value + 1);
    }

    return (
        <div className="max-w-3xl">
            <PageHeader
                title={vi.title}
                description={vi.summary}
                primary={
                    <Button onClick={recheck} aria-disabled={checking}>
                        <RefreshCw aria-hidden />
                        {checking || state.status === "ready"
                            ? vi.recheck
                            : vi.retry}
                    </Button>
                }
            />
            <Card>
                <div
                    role="status"
                    className="flex items-start gap-4 p-5 sm:p-6"
                >
                    <span
                        className={cn(
                            "grid size-11 shrink-0 place-items-center rounded-panel",
                            toneStyles[tone],
                        )}
                    >
                        <Icon
                            aria-hidden
                            className={cn("size-6", checking && "animate-spin")}
                        />
                    </span>
                    <div>
                        <h2 className="text-section font-semibold">
                            {statusText.label}
                        </h2>
                        <p className="mt-1 text-sm leading-6 text-ink-secondary">
                            {statusText.detail}
                        </p>
                    </div>
                </div>
                <dl className="divide-y divide-border border-y border-border px-5 sm:px-6">
                    <StatusRow
                        icon={Server}
                        title={vi.backend}
                        description={vi.backendHelp}
                        value={backendLabels[state.backend]}
                        tone={
                            state.backend === "connected"
                                ? "success"
                                : "neutral"
                        }
                    />
                    <StatusRow
                        icon={Database}
                        title={vi.readiness}
                        description={vi.readinessHelp}
                        value={readinessLabels[state.status]}
                        tone={
                            state.status === "unready"
                                ? "warning"
                                : state.status === "ready"
                                  ? "success"
                                  : "neutral"
                        }
                    />
                </dl>
                <div className="grid gap-1 px-5 py-4 text-sm text-ink-secondary sm:px-6">
                    <p>
                        {checkedAt
                            ? `${vi.lastChecked}: ${timeFormat.format(checkedAt)}`
                            : vi.notChecked}
                    </p>
                    {state.status !== "ready" && state.correlationId && (
                        <p className="break-all">
                            {vi.correlation} · {state.correlationId}
                        </p>
                    )}
                </div>
            </Card>
        </div>
    );
}

function StatusRow({
    icon: Icon,
    title,
    description,
    value,
    tone,
}: {
    icon: typeof Server;
    title: string;
    description: string;
    value: string;
    tone: Tone;
}) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4">
            <dt className="flex items-center gap-3">
                <Icon
                    aria-hidden
                    className="size-[18px] shrink-0 text-ink-muted"
                />
                <span>
                    <span className="block text-sm font-semibold">{title}</span>
                    <span className="block text-xs leading-5 text-ink-secondary">
                        {description}
                    </span>
                </span>
            </dt>
            <dd className="ml-7">
                <StatusBadge tone={tone}>{value}</StatusBadge>
            </dd>
        </div>
    );
}
