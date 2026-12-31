import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ChevronDown, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { ui } from "@/i18n/ui";
import {
    Button,
    IconButton,
    type ButtonSize,
    type ButtonVariant,
} from "./button";

export function Dialog({
    trigger,
    triggerLabel,
    triggerSize,
    triggerVariant = "outline",
    title,
    description,
    children,
    actions,
    sheet = false,
    shown,
    onDismiss,
}: {
    /** Bỏ trống khi hộp thoại mở theo shown, không có nút riêng. */
    trigger?: string;
    triggerLabel?: string;
    triggerSize?: ButtonSize;
    title: string;
    description?: string;
    sheet?: boolean;
    triggerVariant?: ButtonVariant;
    /** Dạng hàm nhận thao tác đóng và chỉ dựng nội dung khi hộp thoại mở. */
    children?: ReactNode | ((close: () => void) => ReactNode);
    actions?: (close: () => void) => ReactNode;
    /** Trang quyết định lúc mở và đóng. */
    shown?: boolean;
    /** Người dùng tự đóng, gồm cả phím Escape. */
    onDismiss?: () => void;
}) {
    const id = useId();
    const dialog = useRef<HTMLDialogElement>(null);
    const [opened, setOpen] = useState(false);
    const open = shown ?? opened;
    const close = () => dialog.current?.close();
    useEffect(() => {
        const box = dialog.current;
        if (shown === undefined || !box || box.open === shown) return;
        if (shown) box.showModal();
        else box.close();
    }, [shown]);
    return (
        <>
            {trigger && (
                <Button
                    variant={triggerVariant}
                    size={triggerSize}
                    aria-label={triggerLabel}
                    aria-haspopup="dialog"
                    onClick={() => {
                        setOpen(true);
                        dialog.current?.showModal();
                    }}
                >
                    {trigger}
                </Button>
            )}
            <dialog
                ref={dialog}
                onClose={(event) => {
                    if (event.target !== dialog.current) return;
                    setOpen(false);
                    if (shown) onDismiss?.();
                }}
                aria-labelledby={id}
                aria-describedby={description ? `${id}-description` : undefined}
                className={cn(
                    "max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-overlay border border-border bg-surface p-5 text-start text-ink shadow-layer backdrop:bg-overlay",
                    sheet
                        ? "inset-x-0 top-auto bottom-0 m-0 max-h-[85dvh] w-full max-w-none rounded-b-none pb-[calc(var(--safe-bottom)+1.25rem)] shell:inset-y-0 shell:inset-s-auto shell:h-dvh shell:max-h-none shell:w-112 shell:rounded-e-none"
                        : "m-auto w-[calc(100%-2rem)] max-w-lg",
                )}
            >
                <div className="flex items-start justify-between gap-4">
                    <h2 id={id} className="pt-2 text-section font-semibold">
                        {title}
                    </h2>
                    <IconButton label={ui.close} onClick={close} autoFocus>
                        <X aria-hidden />
                    </IconButton>
                </div>
                {description && (
                    <p
                        id={`${id}-description`}
                        className="text-sm text-ink-secondary"
                    >
                        {description}
                    </p>
                )}
                {children && (
                    <div className="mt-4">
                        {typeof children === "function"
                            ? open && children(close)
                            : children}
                    </div>
                )}
                {actions && (
                    <div className="mt-5 flex flex-wrap justify-end gap-2">
                        {actions(close)}
                    </div>
                )}
            </dialog>
        </>
    );
}

export function ConfirmationDialog({
    trigger,
    triggerLabel,
    triggerSize,
    triggerVariant,
    title,
    description,
    confirmLabel = ui.confirm,
    confirmVariant = "destructive",
    onConfirm,
    shown,
    onDismiss,
    children,
}: {
    /** Bỏ trống khi hộp thoại mở theo shown, ví dụ từ một mục trong menu. */
    trigger?: string;
    shown?: boolean;
    onDismiss?: () => void;
    title: string;
    description: string;
    /** Chỉ dựng khi hộp thoại mở. */
    children?: () => ReactNode;
    confirmLabel?: string;
    confirmVariant?: ButtonVariant;
    onConfirm: () => void;
    triggerLabel?: string;
    triggerSize?: ButtonSize;
    triggerVariant?: ButtonVariant;
}) {
    return (
        <Dialog
            trigger={trigger}
            triggerLabel={triggerLabel}
            triggerSize={triggerSize}
            triggerVariant={triggerVariant}
            shown={shown}
            onDismiss={onDismiss}
            title={title}
            description={description}
            actions={(close) => (
                <>
                    <Button variant="outline" onClick={close}>
                        {ui.cancel}
                    </Button>
                    <Button
                        variant={confirmVariant}
                        onClick={() => {
                            close();
                            onConfirm();
                        }}
                    >
                        {confirmLabel}
                    </Button>
                </>
            )}
        >
            {children}
        </Dialog>
    );
}

export function Popover({
    label,
    children,
}: {
    label: string;
    children: ReactNode;
}) {
    const id = useId();
    return (
        <>
            <Button variant="outline" popoverTarget={id}>
                {label}
                <ChevronDown aria-hidden />
            </Button>
            <div
                id={id}
                popover="auto"
                className="anchored-popover w-64 max-w-[calc(100vw-2rem)] rounded-overlay border border-border bg-surface p-3 text-sm text-ink shadow-layer"
            >
                {children}
            </div>
        </>
    );
}

// Disclosure-style list of actions. Native buttons use Tab, Enter and Space.
export function DropdownMenu({
    label,
    icon,
    actions,
}: {
    label: string;
    /** Nút chỉ có biểu tượng. label thành tên đọc được của nút. */
    icon?: ReactNode;
    actions: readonly { label: string; run: () => void }[];
}) {
    const id = useId();
    const trigger = useRef<HTMLButtonElement>(null);
    return (
        <>
            {icon ? (
                <Button
                    ref={trigger}
                    variant="ghost"
                    iconOnly
                    aria-label={label}
                    popoverTarget={id}
                >
                    {icon}
                </Button>
            ) : (
                <Button ref={trigger} variant="outline" popoverTarget={id}>
                    {label}
                    <ChevronDown aria-hidden />
                </Button>
            )}
            <div
                id={id}
                popover="auto"
                className="anchored-popover max-w-[calc(100vw-2rem)] rounded-overlay border border-border bg-surface p-1 text-ink shadow-layer"
            >
                <ul>
                    {actions.map((action) => (
                        <li key={action.label}>
                            <Button
                                className="w-full justify-start"
                                variant="ghost"
                                popoverTarget={id}
                                popoverTargetAction="hide"
                                onClick={() => {
                                    // Hộp thoại trả focus về đây, vì mục vừa bấm sẽ ẩn.
                                    trigger.current?.focus();
                                    action.run();
                                }}
                            >
                                {action.label}
                            </Button>
                        </li>
                    ))}
                </ul>
            </div>
        </>
    );
}

export function Tooltip({
    text,
    children,
}: {
    text: string;
    children: (descriptionId: string) => ReactNode;
}) {
    const id = useId();
    const [dismissed, setDismissed] = useState(false);
    return (
        <span
            className="group relative inline-flex"
            onMouseEnter={() => setDismissed(false)}
            onFocus={() => setDismissed(false)}
            onKeyDown={(event) => {
                if (event.key === "Escape") setDismissed(true);
            }}
        >
            {children(id)}
            <span
                id={id}
                role="tooltip"
                className={cn(
                    "pointer-events-none absolute bottom-full end-0 z-10 w-max max-w-48 pb-1 opacity-0",
                    !dismissed &&
                        "group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100",
                )}
            >
                <span className="block rounded-control bg-ink px-2 py-1 text-xs text-surface">
                    {text}
                </span>
            </span>
        </span>
    );
}
