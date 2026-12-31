import {
    cleanup,
    configure,
    fireEvent,
    render,
    screen,
    within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "@/app/App";
import { ui } from "@/i18n/ui";
import { copy } from "./copy";
import { permissionsOf } from "./fixtures";
import { SessionProvider, type Role, type Session } from "./session";

// Lần render đầu có thể chậm khi máy đang chạy nhiều việc.
configure({ asyncUtilTimeout: 5_000 });

const anonymous: Session = { account: null, workspaces: [] };

function session(roles: Role[][], platformAdmin = false): Session {
    return {
        account: {
            id: "a",
            email: "a@example.test",
            displayName: "Người A",
            platformAdmin,
        },
        workspaces: roles.map((granted, index) => ({
            id: `w${index + 1}`,
            name: `Workspace ${index + 1}`,
            roles: granted,
            permissions: permissionsOf(granted),
        })),
    };
}

const emptyPage = { items: [], page: 1, pageSize: 50, total: 0 };
type Reply = { status?: number; body?: unknown };

/** Trả lời theo "METHOD /path". Đường dẫn không khai báo trả 404 như backend. */
function serve(replies: Record<string, Reply | Reply[]>) {
    const fetcher = vi.fn(async (path: string, init: RequestInit = {}) => {
        const key = `${init.method ?? "GET"} ${path}`;
        const reply = replies[key];
        const next = Array.isArray(reply)
            ? reply.length > 1
                ? reply.shift()
                : reply[0]
            : reply;
        const { status = 200, body = null } = next ?? {
            status: 404,
            body: { code: "NOT_FOUND" },
        };
        return status === 204
            ? new Response(null, { status })
            : Response.json(body, { status });
    });
    vi.stubGlobal("fetch", fetcher);
    return fetcher;
}

function open(path: string) {
    render(
        <MemoryRouter initialEntries={[path]}>
            <SessionProvider>
                <App />
            </SessionProvider>
        </MemoryRouter>,
    );
}

const field = (label: string) => screen.getByLabelText(new RegExp(`^${label}`));
const type = (label: string, value: string) =>
    fireEvent.change(field(label), { target: { value } });
const desktopLinks = () =>
    within(screen.getByRole("navigation", { name: ui.navigation }))
        .getAllByRole("link")
        .map((link) => link.textContent);

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    document.cookie = "XSRF-TOKEN=; Max-Age=0";
});

describe("session", () => {
    it("asks for sign-in, sends the CSRF token and returns to the requested page", async () => {
        document.cookie = "XSRF-TOKEN=token-1";
        const fetcher = serve({
            "GET /api/session": { body: anonymous },
            "POST /api/session/login": { body: session([["TENANT_ADMIN"]]) },
            "GET /api/workspaces/w1/audit?page=1": { body: emptyPage },
        });
        open("/w/w1/audit");
        await screen.findByRole("heading", { name: copy.login.title });
        type(copy.email, "  a@example.test ");
        type(copy.password, " giữ khoảng trắng ");
        fireEvent.click(
            screen.getByRole("button", { name: copy.login.submit }),
        );
        await screen.findByRole("heading", { name: ui.audit });

        const login = fetcher.mock.calls.find(([path]) =>
            path.endsWith("/login"),
        );
        expect(login?.[1]?.credentials).toBe("same-origin");
        expect(login?.[1]?.headers).toMatchObject({
            "X-XSRF-TOKEN": "token-1",
        });
        expect(JSON.parse(String(login?.[1]?.body))).toEqual({
            email: "a@example.test",
            password: " giữ khoảng trắng ",
        });
    });

    it("validates before sending and explains a rejected sign-in", async () => {
        const fetcher = serve({
            "GET /api/session": { body: anonymous },
            "POST /api/session/login": {
                status: 401,
                body: { code: "INVALID_CREDENTIALS" },
            },
        });
        open("/login");
        const submit = await screen.findByRole("button", {
            name: copy.login.submit,
        });
        fireEvent.click(submit);
        expect(await screen.findByText(copy.fillIn(copy.email))).toBeTruthy();
        expect(document.activeElement).toBe(field(copy.email));
        expect(fetcher).toHaveBeenCalledTimes(1);

        type(copy.email, "a@example.test");
        type(copy.password, "sai-mat-khau");
        fireEvent.click(submit);
        expect(
            await screen.findByText(/Email hoặc mật khẩu chưa đúng/),
        ).toBeTruthy();
        expect(screen.queryByText("INVALID_CREDENTIALS")).toBeNull();
    });

    it.each<[string, Role[][], boolean, string[]]>([
        ["member", [[]], false, [ui.requests, ui.delegations]],
        ["HR", [["HR"]], false, [ui.requests, ui.delegations]],
        [
            "administrator",
            [["TENANT_ADMIN"]],
            false,
            [
                ui.requests,
                ui.members,
                ui.organization,
                ui.delegations,
                ui.audit,
            ],
        ],
        ["platform administrator", [], true, [ui.workspaces]],
    ])(
        "shows navigation for a %s",
        async (_name, roles, platform, expected) => {
            serve({ "GET /api/session": { body: session(roles, platform) } });
            open("/account");
            await screen.findByRole("heading", { name: copy.account.title });
            const optional = [
                ui.requests,
                ui.members,
                ui.organization,
                ui.delegations,
                ui.audit,
                ui.workspaces,
            ];
            expect(
                desktopLinks().filter((label) =>
                    optional.includes(label ?? ""),
                ),
            ).toEqual(expected);
        },
    );

    it("follows permissions instead of role names", async () => {
        const signedIn = session([["HR"]]);
        signedIn.workspaces[0]!.permissions = ["AUDIT_READ"];
        serve({ "GET /api/session": { body: signedIn } });
        open("/account");
        await screen.findByRole("heading", { name: copy.account.title });
        expect(desktopLinks()).toContain(ui.audit);
        expect(desktopLinks()).not.toContain(ui.members);
        expect(desktopLinks()).not.toContain(ui.organization);
    });

    it("returns to sign-in when the server ends the session", async () => {
        serve({
            "GET /api/session": { body: session([["TENANT_ADMIN"]]) },
            "GET /api/workspaces/w1/members?page=1": {
                status: 401,
                body: { code: "UNAUTHORIZED" },
            },
            "GET /api/workspaces/w1/invitations": {
                status: 401,
                body: { code: "UNAUTHORIZED" },
            },
        });
        open("/w/w1/members");
        await screen.findByRole("heading", { name: copy.login.title });
        expect(desktopLinks()).not.toContain(ui.members);
    });

    it.each(["focus", "forbidden"])(
        "follows an account changed in another tab (%s)",
        async (trigger) => {
            const forbidden = {
                status: 403,
                body: { code: "FORBIDDEN" },
            };
            serve({
                "GET /api/session": [
                    { body: session([["TENANT_ADMIN"]], true) },
                    { body: session([["HR"]]) },
                ],
                "GET /api/platform/workspaces?page=1":
                    trigger === "forbidden" ? forbidden : { body: emptyPage },
                "GET /api/workspaces/w1/members?page=1": { body: emptyPage },
            });
            open("/platform/workspaces");
            if (trigger === "focus") {
                await screen.findByRole("heading", {
                    name: "Quản lý Workspace",
                });
                fireEvent.focus(window);
            }
            await screen.findByRole("heading", { name: "Việc cần xử lý" });
            expect(desktopLinks()).not.toContain(ui.workspaces);
            expect(desktopLinks()).not.toContain(ui.audit);
        },
    );

    it("warns before an invitation replaces the signed-in account", async () => {
        serve({
            "GET /api/session": { body: session([["TENANT_ADMIN"]]) },
            "POST /api/invitations/preview": {
                body: {
                    workspaceName: "Công ty mẫu",
                    email: "new@example.test",
                    accountExists: false,
                },
            },
        });
        open("/invite#token");
        expect(
            await screen.findByText(copy.invitation.switchTitle),
        ).toBeTruthy();
    });

    it("never shows members of the previous workspace after switching", async () => {
        const member = {
            id: "m1",
            displayName: "Chỉ ở Workspace 1",
            email: "m1@example.test",
            roles: [],
            status: "ACTIVE",
        };
        serve({
            "GET /api/session": {
                body: session([["TENANT_ADMIN"], ["TENANT_ADMIN"]]),
            },
            "GET /api/workspaces/w1/members?page=1": {
                body: { ...emptyPage, items: [member], total: 1 },
            },
            "GET /api/workspaces/w2/members?page=1": { body: emptyPage },
            "GET /api/workspaces/w1/invitations": { body: [] },
            "GET /api/workspaces/w2/invitations": { body: [] },
        });
        open("/w/w1/members");
        await screen.findByText(member.displayName);
        fireEvent.change(screen.getByLabelText(ui.chooseWorkspace), {
            target: { value: "w2" },
        });
        expect(screen.queryByText(member.displayName)).toBeNull();
        await screen.findByRole("heading", { name: "Việc cần xử lý" });
        const [link] = screen.getAllByRole("link", { name: ui.members });
        if (link) fireEvent.click(link);
        await screen.findByText("Workspace chưa có thành viên.");
    });

    it("does not request data for a workspace outside the session", async () => {
        const fetcher = serve({
            "GET /api/session": { body: session([["HR"]]) },
        });
        open("/w/other/members");
        await screen.findByRole("heading", {
            name: "Không mở được Workspace",
        });
        expect(
            fetcher.mock.calls.filter(([path]) =>
                String(path).includes("/workspaces/other"),
            ),
        ).toEqual([]);
    });

    it("accepts an invitation using the token from the fragment", async () => {
        const fetcher = serve({
            "GET /api/session": { body: anonymous },
            "POST /api/invitations/preview": {
                body: {
                    workspaceName: "Công ty mẫu",
                    email: "new@example.test",
                    accountExists: false,
                },
            },
            "POST /api/invitations/accept": { body: session([[]]) },
        });
        open("/invite#secret-token");
        await screen.findByText(copy.invitation.description("Công ty mẫu"));
        type(copy.displayName, "Người A");
        type(copy.newPassword, "synthetic-password");
        fireEvent.click(
            screen.getByRole("button", { name: copy.invitation.submit }),
        );
        await screen.findByRole("heading", { name: "Việc cần xử lý" });
        const accept = fetcher.mock.calls.find(([path]) =>
            path.endsWith("/accept"),
        );
        expect(JSON.parse(String(accept?.[1]?.body))).toEqual({
            token: "secret-token",
            displayName: "Người A",
            password: "synthetic-password",
        });
        expect(
            fetcher.mock.calls.some(([path]) => path.includes("secret")),
        ).toBe(false);
    });

    it("confirms a password reset even when an old session was open", async () => {
        serve({
            "GET /api/session": { body: session([["HR"]]) },
            "POST /api/password-resets/complete": { status: 204 },
        });
        open("/reset#token");
        await screen.findByRole("button", { name: copy.reset.submit });
        type(copy.newPassword, "synthetic-password");
        fireEvent.click(
            screen.getByRole("button", { name: copy.reset.submit }),
        );
        expect(await screen.findByText(copy.reset.done)).toBeTruthy();
    });

    it("explains an unusable invitation link", async () => {
        serve({
            "GET /api/session": { body: anonymous },
            "POST /api/invitations/preview": {
                status: 404,
                body: { code: "LINK_INVALID" },
            },
        });
        open("/invite#old");
        expect(await screen.findByText(copy.invalidLink.title)).toBeTruthy();
    });

    it("offers a retry when the session cannot be loaded", async () => {
        serve({
            "GET /api/session": [{ status: 502 }, { body: session([[]]) }],
        });
        open("/account");
        await screen.findByText(/Không kết nối được máy chủ/);
        fireEvent.click(await screen.findByRole("button", { name: ui.retry }));
        await screen.findByRole("heading", { name: copy.account.title });
    });
});
