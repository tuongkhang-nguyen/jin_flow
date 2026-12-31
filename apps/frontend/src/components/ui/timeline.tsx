import type { ReactNode } from "react";
import {
    Check,
    Circle,
    CircleDot,
    CornerUpLeft,
    X,
    type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ui } from "@/i18n/ui";
import { toneStyles, type Tone } from "./display";

export type TimelineState =
    "done" | "current" | "upcoming" | "returned" | "rejected";
export type TimelineItem = {
    id: string;
    title: string;
    state: TimelineState;
    meta?: string;
    note?: ReactNode;
};

const appearance = {
    done: { icon: Check, tone: "success" },
    current: { icon: CircleDot, tone: "warning" },
    upcoming: { icon: Circle, tone: "neutral" },
    returned: { icon: CornerUpLeft, tone: "info" },
    rejected: { icon: X, tone: "error" },
} satisfies Record<TimelineState, { icon: LucideIcon; tone: Tone }>;

export function Timeline({
    label,
    items,
}: {
    label: string;
    items: readonly TimelineItem[];
}) {
    return (
        <ol aria-label={label}>
            {items.map((item) => {
                const { icon: Icon, tone } = appearance[item.state];
                return (
                    <li
                        key={item.id}
                        aria-current={
                            item.state === "current" ? "step" : undefined
                        }
                        className="group relative flex gap-3 pb-5 last:pb-0"
                    >
                        <span
                            aria-hidden
                            className="absolute inset-s-3.5 top-8 bottom-1 border-s border-border group-last:hidden"
                        />
                        <span
                            className={cn(
                                "grid size-7 shrink-0 place-items-center rounded-full",
                                toneStyles[tone],
                            )}
                        >
                            <Icon aria-hidden className="size-4" />
                        </span>
                        <div className="min-w-0 grow pt-1 text-sm">
                            <p
                                className={cn(
                                    "font-semibold",
                                    item.state === "upcoming" &&
                                        "text-ink-secondary",
                                )}
                            >
                                {item.title}
                            </p>
                            <p className="text-ink-secondary">
                                {ui.step[item.state]}
                                {item.meta && ` · ${item.meta}`}
                            </p>
                            {item.note && (
                                <div className="mt-2 rounded-control bg-surface-muted px-3 py-2 break-words">
                                    {item.note}
                                </div>
                            )}
                        </div>
                    </li>
                );
            })}
        </ol>
    );
}
