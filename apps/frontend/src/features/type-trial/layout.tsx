import { useEffect, type ReactNode } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { MeterBar } from "./meter";

export const steps = [
    "Chọn điểm bắt đầu",
    "Nội dung đơn",
    "Ai duyệt",
    "Xem lại",
] as const;

export function Stepper({
    current,
    ready,
    onGo,
}: {
    current: number;
    /** Chưa chọn điểm bắt đầu thì chưa đi tiếp được. */
    ready: boolean;
    onGo: (step: number) => void;
}) {
    return (
        <nav aria-label="Các bước" className="mb-3 border-b border-border">
            <ol className="flex gap-1 shell:gap-2">
                {steps.map((label, index) => {
                    const here = index === current;
                    const done = ready && index < current;
                    return (
                        <li key={label}>
                            <button
                                type="button"
                                aria-current={here ? "step" : undefined}
                                disabled={index > 0 && !ready}
                                title={
                                    index > 0 && !ready
                                        ? "Chọn điểm bắt đầu trước"
                                        : undefined
                                }
                                onClick={() => onGo(index)}
                                className="group inline-flex min-h-11 items-center gap-2 border-b-2 border-transparent px-2 text-sm font-semibold text-ink-secondary disabled:cursor-not-allowed aria-[current=step]:border-primary aria-[current=step]:text-primary"
                            >
                                <span
                                    className={cn(
                                        "grid size-6 shrink-0 place-items-center rounded-full bg-surface-muted text-xs",
                                        done && "bg-success-soft text-success",
                                        here &&
                                            "bg-primary text-primary-foreground",
                                    )}
                                >
                                    {done ? (
                                        <Check
                                            aria-hidden
                                            className="size-3.5"
                                        />
                                    ) : (
                                        index + 1
                                    )}
                                </span>
                                <span
                                    className={cn(
                                        !here && "sr-only shell:not-sr-only",
                                    )}
                                >
                                    {label}
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ol>
        </nav>
    );
}

/** Thanh dưới luôn hiện: lùi, tới, và dòng số đo của người thử. */
export function Footer({
    onBack,
    next,
    nextShort,
    onNext,
    disabled,
    note,
    children,
}: {
    onBack?: () => void;
    next: string;
    /** Tên ngắn trên điện thoại. */
    nextShort?: string;
    onNext: () => void;
    disabled?: boolean;
    note?: string;
    /** Nút thêm ô khi màn hình không đủ chỗ cho bảng bên phải. */
    children?: ReactNode;
}) {
    useEffect(() => {
        // Tab tới một ô thì ô đó không nằm sau thanh này.
        const page = document.documentElement;
        page.style.scrollPaddingBottom = "10rem";
        return () => {
            page.style.scrollPaddingBottom = "";
        };
    }, []);
    return (
        <div className="sticky bottom-[calc(var(--bottom-height)+var(--safe-bottom))] z-5 -mx-(--page-pad) mt-auto -mb-6 border-t border-border bg-background px-(--page-pad) py-2 shell:bottom-0 shell:-mb-8">
            <div className="flex items-center gap-2">
                {onBack && (
                    <Button
                        variant="outline"
                        className="px-3 shell:px-4"
                        onClick={onBack}
                    >
                        Quay lại
                    </Button>
                )}
                {children}
                <div className="hidden min-w-0 shell:block">
                    {note && (
                        <p className="text-sm text-ink-secondary">{note}</p>
                    )}
                    <MeterBar />
                </div>
                <Button
                    data-next
                    className="ms-auto px-3 shell:px-4"
                    disabled={disabled}
                    onClick={onNext}
                >
                    <span className={cn(nextShort && "hidden shell:inline")}>
                        {next}
                    </span>
                    {nextShort && (
                        <span className="shell:hidden">{nextShort}</span>
                    )}
                </Button>
            </div>
            <div className="mt-1 shell:hidden">
                <MeterBar />
            </div>
        </div>
    );
}

/** Thẻ lớn để chọn một trong vài cách. */
export function Choice({
    title,
    about,
    chosen,
    onChoose,
    icon,
    children,
}: {
    icon?: ReactNode;
    title: string;
    about: string;
    chosen: boolean;
    onChoose: () => void;
    children?: ReactNode;
}) {
    return (
        <button
            type="button"
            aria-pressed={chosen}
            onClick={onChoose}
            className="flex items-start gap-3 rounded-panel border border-border bg-surface p-3 text-start text-sm hover:border-control aria-pressed:border-primary aria-pressed:ring-1 aria-pressed:ring-primary"
        >
            {icon}
            <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="font-semibold">{title}</span>
                <span className="text-ink-secondary">{about}</span>
            </span>
            {children}
        </button>
    );
}
