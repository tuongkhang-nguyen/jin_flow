// Adapted from the MIT-licensed shadcn/ui New York button.
import type { ComponentProps } from "react";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { ui } from "@/i18n/ui";

const variants = {
    primary:
        "border-transparent bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-active",
    secondary:
        "border-transparent bg-selected text-selected-ink hover:bg-info-soft",
    outline: "border-control bg-surface text-ink hover:bg-surface-muted",
    ghost: "border-transparent text-ink-secondary hover:bg-surface-muted hover:text-ink",
    destructive:
        "border-transparent bg-error text-primary-foreground hover:bg-error-hover",
} as const;

const sizes = {
    default: "min-h-11 px-4 py-2",
    // Gọn cho bảng trên desktop dùng chuột, vẫn 44 px khi chạm.
    small: "min-h-11 px-3 py-1 shell:pointer-fine:min-h-8",
} as const;

export type ButtonSize = keyof typeof sizes;
export type ButtonVariant = keyof typeof variants;
type ButtonProps = ComponentProps<"button"> & {
    variant?: ButtonVariant;
    size?: ButtonSize;
    loading?: boolean;
    iconOnly?: boolean;
};

export function Button({
    className,
    type = "button",
    variant = "primary",
    size = "default",
    loading = false,
    iconOnly = false,
    disabled,
    children,
    ...props
}: ButtonProps) {
    return (
        <button
            data-slot="button"
            type={type}
            className={cn(
                "inline-flex items-center justify-center gap-2 rounded-control border text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:border-transparent disabled:bg-disabled disabled:text-disabled-ink aria-disabled:cursor-wait [&_svg]:size-4 [&_svg]:shrink-0",
                variants[variant],
                sizes[size],
                iconOnly && "w-11 px-0",
                className,
            )}
            {...props}
            disabled={disabled || loading}
            aria-busy={loading || undefined}
        >
            {loading && <LoaderCircle aria-hidden className="animate-spin" />}
            {loading && iconOnly ? (
                <span className="sr-only">{ui.loading}</span>
            ) : (
                children
            )}
        </button>
    );
}

export function IconButton({
    label,
    ...props
}: Omit<ButtonProps, "iconOnly" | "aria-label"> & { label: string }) {
    return <Button variant="ghost" {...props} iconOnly aria-label={label} />;
}
