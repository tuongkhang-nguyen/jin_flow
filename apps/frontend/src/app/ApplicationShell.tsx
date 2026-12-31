import { useEffect, useRef, useState } from "react";
import {
    Link,
    NavLink,
    Outlet,
    matchPath,
    useLocation,
    useNavigate,
    useNavigationType,
} from "react-router";
import { CircleUserRound, GitFork, LogOut } from "lucide-react";
import { IconButton } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import {
    anonymous,
    homePath,
    useSession,
    type Workspace,
} from "@/features/session/session";
import { NotificationBell } from "@/features/requests/Notifications";
import { ui } from "@/i18n/ui";
import { cn } from "@/lib/utils";
import { navigationFor, type NavItem, type NavGroup } from "./navigation";

export function ApplicationShell() {
    const { pathname, state } = useLocation();
    // Trang tự lo vị trí cuộn và focus, ví dụ khi địa chỉ đổi mà nội dung vẫn vậy.
    const stay = Boolean((state as { stay?: boolean } | null)?.stay);
    const navigationType = useNavigationType();
    const previousPath = useRef(pathname);
    const main = useRef<HTMLElement>(null);
    const { session } = useSession();
    const [lastWorkspace, setLastWorkspace] = useState<string>();
    const workspaces = session?.workspaces ?? [];
    const routeWorkspace = matchPath("/w/:workspaceId/*", pathname)?.params
        .workspaceId;
    const workspace =
        workspaces.find(({ id }) => id === (routeWorkspace ?? lastWorkspace)) ??
        workspaces[0];
    const navigation = navigationFor(session, workspace);

    useEffect(() => {
        if (pathname !== previousPath.current) {
            previousPath.current = pathname;
            if (stay) return;
            main.current?.focus({ preventScroll: true });
            if (navigationType !== "POP") window.scrollTo(0, 0);
        }
    }, [pathname, navigationType, stay]);

    return (
        <div className="shell-grid">
            <a
                href="#main"
                className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-2 focus:z-30 focus:rounded-control focus:bg-surface focus:px-4 focus:py-3"
            >
                {ui.skip}
            </a>
            <Header workspace={workspace} onWorkspace={setLastWorkspace} />
            <Sidebar navigation={navigation} />
            <main
                id="main"
                ref={main}
                tabIndex={-1}
                className="shell-main px-(--page-pad) pt-7 focus:outline-none shell:pt-8"
            >
                <div className="mx-auto max-w-(--page-width) has-data-wide:max-w-(--wide-page-width)">
                    <Outlet />
                </div>
            </main>
            <BottomNavigation navigation={navigation} />
        </div>
    );
}

function Header({
    workspace,
    onWorkspace,
}: {
    workspace?: Workspace;
    onWorkspace: (id: string) => void;
}) {
    const { session, setSession, call } = useSession();
    const navigate = useNavigate();
    const account = session?.account;

    async function logout() {
        await call("POST", "/api/session/logout");
        setSession(anonymous);
        void navigate("/login");
    }

    return (
        <header className="shell-header col-span-full flex h-(--header-height) items-center gap-3 border-b border-border bg-surface px-(--page-pad)">
            <Link
                to="/"
                className="inline-flex min-h-11 items-center gap-3 rounded-control text-lg font-bold tracking-tight"
            >
                <span className="grid size-9 place-items-center rounded-panel bg-brand text-primary-foreground">
                    <GitFork
                        aria-hidden
                        className="size-[19px]"
                        strokeWidth={2.35}
                    />
                </span>
                <span className={cn(account && "sr-only shell:not-sr-only")}>
                    {ui.brand}
                </span>
            </Link>
            {session && workspace && session.workspaces.length > 1 ? (
                <Select
                    aria-label={ui.chooseWorkspace}
                    className="max-w-64 min-w-0 truncate"
                    value={workspace.id}
                    onChange={(event) => {
                        const next = session.workspaces.find(
                            ({ id }) => id === event.target.value,
                        );
                        if (!next) return;
                        onWorkspace(next.id);
                        void navigate(
                            homePath({
                                // Giữ người dùng ở phạm vi Workspace vừa chọn.
                                account: null,
                                workspaces: [next],
                            }),
                        );
                    }}
                >
                    {session.workspaces.map(({ id, name }) => (
                        <option key={id} value={id}>
                            {name}
                        </option>
                    ))}
                </Select>
            ) : (
                workspace && (
                    <span className="min-w-0 truncate text-sm text-ink-secondary">
                        {workspace.name}
                    </span>
                )
            )}
            <div className="ms-auto flex shrink-0 items-center gap-1">
                {account ? (
                    <>
                        {workspace && (
                            <NotificationBell
                                key={workspace.id}
                                workspace={workspace}
                            />
                        )}
                        <Link
                            to="/account"
                            aria-label={`${ui.account}: ${account.displayName}`}
                            className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-control px-2 text-sm font-semibold text-ink-secondary hover:bg-surface-muted"
                        >
                            <CircleUserRound aria-hidden className="size-5" />
                            <span className="hidden max-w-40 truncate shell:inline">
                                {account.displayName}
                            </span>
                        </Link>
                        <IconButton
                            label={ui.logout}
                            onClick={() => void logout()}
                        >
                            <LogOut aria-hidden />
                        </IconButton>
                    </>
                ) : (
                    session && (
                        <Link
                            to="/login"
                            className="inline-flex min-h-11 items-center rounded-control px-3 text-sm font-semibold text-info hover:bg-surface-muted"
                        >
                            {ui.login}
                        </Link>
                    )
                )}
            </div>
        </header>
    );
}

function Sidebar({ navigation }: { navigation: readonly NavGroup[] }) {
    return (
        <aside className="hidden border-e border-border bg-surface shell:block">
            <nav
                aria-label={ui.navigation}
                className="shell-rail space-y-6 px-3 py-6"
            >
                {navigation.map((group) => (
                    <NavigationGroup key={group.label} group={group} />
                ))}
            </nav>
        </aside>
    );
}

function NavigationGroup({ group }: { group: NavGroup }) {
    return (
        <div>
            <p className="mb-2 px-3 text-xs font-semibold text-ink-muted">
                {group.label}
            </p>
            <ul className="grid gap-1">
                {group.items.map((item) => (
                    <li key={item.to}>
                        <NavigationItem item={item} />
                    </li>
                ))}
            </ul>
        </div>
    );
}

function BottomNavigation({ navigation }: { navigation: readonly NavGroup[] }) {
    return (
        <nav
            aria-label={ui.mobileNavigation}
            className="mobile-nav fixed inset-x-0 bottom-0 border-t border-border bg-surface shell:hidden"
        >
            <ul className="flex">
                {navigation
                    .flatMap((group) => group.items)
                    .filter((item) => !item.desktopOnly)
                    .map((item) => (
                        <li className="min-w-0 flex-1" key={item.to}>
                            <NavigationItem item={item} mobile />
                        </li>
                    ))}
            </ul>
        </nav>
    );
}

function NavigationItem({ item, mobile }: { item: NavItem; mobile?: boolean }) {
    const Icon = item.icon;
    return (
        <NavLink
            to={item.to}
            end={!item.section}
            className={({ isActive }) =>
                cn(
                    "flex min-h-11 items-center rounded-control text-sm font-semibold",
                    mobile
                        ? "mx-1 my-1 min-h-13 flex-col justify-center gap-1 px-2 py-1 text-center text-xs"
                        : "gap-2.5 px-3 py-2",
                    isActive
                        ? "bg-selected text-selected-ink"
                        : "text-ink-secondary hover:bg-surface-muted",
                )
            }
        >
            <Icon aria-hidden className="size-5 shrink-0" />
            <span>{item.label}</span>
        </NavLink>
    );
}
