import { useEffect, useRef, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { ui } from "@/i18n/ui";

export function PageHeader({
    title,
    description,
    status,
    primary,
    secondary,
}: {
    title: string;
    description?: ReactNode;
    /** Có thì đầu trang gọn trên một dòng, để đặt trong thanh luôn hiện (page-bar). */
    status?: ReactNode;
    primary?: ReactNode;
    secondary?: ReactNode;
}) {
    const compact = status !== undefined;
    useEffect(() => {
        document.title = `${title} · ${ui.brand}`;
    }, [title]);

    return (
        <div
            className={cn(
                "flex flex-wrap justify-between",
                compact
                    ? "items-center gap-x-4 gap-y-2"
                    : "mb-6 items-start gap-4",
            )}
        >
            <div className={cn("min-w-0", compact && "flex-1 basis-64")}>
                <h1
                    className={cn(
                        "text-page font-semibold tracking-tight",
                        compact && "truncate",
                    )}
                    title={compact ? title : undefined}
                >
                    {title}
                </h1>
                {status && (
                    <div className="flex min-h-6 flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-secondary">
                        {status}
                    </div>
                )}
                {description && (
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-secondary">
                        {description}
                    </p>
                )}
            </div>
            {(primary || secondary) && (
                <div className="flex flex-wrap items-center gap-2">
                    {secondary}
                    {primary}
                </div>
            )}
        </div>
    );
}

export function Section({
    title,
    children,
    className,
}: {
    title: string;
    children: ReactNode;
    className?: string;
}) {
    return (
        <section className={cn("min-w-0 space-y-4", className)}>
            <h2 className="text-section font-semibold">{title}</h2>
            {children}
        </section>
    );
}

export function Toolbar({
    children,
    actions,
}: {
    children: ReactNode;
    actions?: ReactNode;
}) {
    return (
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-3">
            <div className="flex min-w-0 flex-wrap items-end gap-2">
                {children}
            </div>
            {actions}
        </div>
    );
}

/** Hàng tab, mỗi tab là một địa chỉ riêng. */
export function TabLinks({
    label,
    links,
    stay = false,
    className,
}: {
    label: string;
    links: readonly {
        to: string;
        label: string;
        /** Phần thêm sau tên, ví dụ số việc cần sửa. */
        extra?: ReactNode;
    }[];
    /** Các tab thuộc cùng một trang: giữ focus ở tab vừa bấm. */
    stay?: boolean;
    className?: string;
}) {
    const { pathname } = useLocation();
    const bar = useRef<HTMLElement>(null);
    useEffect(() => {
        // Màn hình hẹp chỉ thấy một phần hàng tab, nên đưa tab đang mở vào giữa.
        const open = bar.current?.querySelector('[aria-current="page"]');
        if (!bar.current || !open) return;
        const frame = bar.current.getBoundingClientRect();
        const item = open.getBoundingClientRect();
        bar.current.scrollLeft +=
            item.left - frame.left - (frame.width - item.width) / 2;
    }, [pathname]);
    return (
        <nav
            ref={bar}
            aria-label={label}
            className={cn(
                "flex flex-wrap gap-x-4 border-b border-border",
                className,
            )}
        >
            {links.map(({ to, label: text, extra }) => (
                <NavLink
                    key={to}
                    to={to}
                    end
                    state={stay ? { stay } : undefined}
                    className="inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 border-transparent px-2 text-sm font-semibold text-ink-secondary aria-[current=page]:border-primary aria-[current=page]:text-primary"
                >
                    {text}
                    {extra}
                </NavLink>
            ))}
        </nav>
    );
}

export function Breadcrumb({
    parent,
    current,
}: {
    parent: { to: string; label: string };
    current: string;
}) {
    return (
        <nav
            aria-label={ui.breadcrumb}
            className="mb-4 text-sm text-ink-secondary"
        >
            <ol className="flex flex-wrap items-center gap-2">
                <li>
                    <Link
                        className="inline-flex min-h-8 items-center text-info underline-offset-4 hover:underline"
                        to={parent.to}
                    >
                        {parent.label}
                    </Link>
                </li>
                <li aria-hidden>
                    <ChevronRight className="size-4" />
                </li>
                <li aria-current="page">{current}</li>
            </ol>
        </nav>
    );
}
