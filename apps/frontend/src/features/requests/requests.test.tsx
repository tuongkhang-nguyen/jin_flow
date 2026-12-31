import {
    cleanup,
    configure,
    fireEvent,
    render,
    screen,
    within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { App } from "@/app/App";
import { formatDateTime } from "@/lib/date";
import { permissionsOf } from "../session/fixtures";
import { SessionProvider, type Role } from "../session/session";
import { describeDetail } from "../workspace/copy";
import { copy, notificationTexts, statuses } from "./copy";
import {
    formatPeriod,
    catalogDraft,
    parseCatalog,
    parseRules,
    rulesDraft,
    rulesOn,
    timeOptions,
    type LeaveOptions,
    type LeaveCatalog,
    type LeaveRules,
    type Period,
    type Quote,
} from "./leave";
import { typeCopy } from "./formCopy";
import { leaveCopy } from "./leaveCopy";
import { timeline, type RequestDetail } from "./requests";

configure({ asyncUtilTimeout: 5_000 });

const api = "/api/workspaces/w1";
const base = `${api}/requests`;
const leave = `${api}/leave-requests`;
const leave18 = "Đơn nghỉ phép #18";
const catalog: LeaveCatalog = {
    types: [
        { code: "ANNUAL", name: "Phép năm", archived: false },
        { code: "UNPAID", name: "Nghỉ không lương", archived: false },
        { code: "OLD", name: "Loại cũ", archived: true },
    ],
    holidays: [],
};
const rules: LeaveRules = {
    workdays: ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"],
    workStart: "08:00",
    workEnd: "17:00",
    breakStart: "12:00",
    breakEnd: "13:00",
    annualDays: 12,
    seniorityYears: 5,
    levels: 1,
    longFrom: null,
    longLevels: null,
};
const options: LeaveOptions = {
    types: catalog.types,
    rules: [{ validFrom: "2000-01-01", rules }],
    balances: [2026, 2027].map((year, index) => ({
        year,
        entitled: 12,
        used: 2,
        pending: index ? 0 : 0.25,
        remaining: index ? 10 : 9.75,
    })),
};
const quote = (change: Partial<Quote> = {}): Quote => ({
    days: 1,
    years: [{ year: 2027, days: 1, remaining: 9.5 }],
    enough: true,
    overlaps: [],
    route: [{ level: 1, approver: "Quản lý B" }],
    ...change,
});
type Reply = { status?: number; body?: unknown };

function serve(replies: Record<string, Reply | Reply[]>, roles: Role[] = []) {
    const all: Record<string, Reply | Reply[]> = {
        "GET /api/session": {
            body: {
                account: {
                    id: "a",
                    email: "a@example.test",
                    displayName: "Người A",
                    platformAdmin: false,
                },
                workspaces: [
                    {
                        id: "w1",
                        name: "Công ty mẫu",
                        roles,
                        permissions: permissionsOf(roles),
                    },
                ],
            },
        },
        [`GET ${api}/request-types`]: { body: [] },
        [`GET ${api}/form-drafts`]: { body: [] },
        [`GET ${api}/leave-drafts`]: { body: [] },
        [`GET ${api}/leave-options`]: { body: options },
        [`POST ${leave}/quote`]: { body: quote() },
        ...replies,
    };
    const fetcher = vi.fn(async (path: string, init: RequestInit = {}) => {
        const reply = all[`${init.method ?? "GET"} ${path}`];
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
    return {
        sent: (method: string, path: string) =>
            fetcher.mock.calls
                .filter(
                    ([url, init]) => url === path && init?.method === method,
                )
                .map(
                    ([, init]) =>
                        JSON.parse(String(init?.body ?? "{}")) as Record<
                            string,
                            unknown
                        >,
                ),
    };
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

const period: Period = {
    type: "ANNUAL",
    typeName: "Phép năm",
    startsOn: "2027-01-12",
    endsOn: "2027-01-13",
    startTime: null,
    endTime: null,
    days: 2,
};

function detail(change: Partial<RequestDetail["request"]> = {}): RequestDetail {
    return {
        request: {
            id: "r1",
            requestType: "LEAVE",
            number: 18,
            status: "PENDING",
            version: 1,
            requester: "Nhân viên A",
            round: 1,
            level: 1,
            levels: 1,
            approver: "Quản lý B",
            onBehalfOf: null,
            mode: null,
            blocked: false,
            dueAt: null,
            overdue: false,
            viewers: [],
            stepNames: [],
            updatedAt: "2026-12-25T01:30:00Z",
            canDecide: false,
            canWithdraw: false,
            canResubmit: false,
            events: [
                {
                    kind: "SUBMITTED",
                    round: 1,
                    level: 1,
                    targetLevel: null,
                    actor: "Nhân viên A",
                    related: null,
                    reason: null,
                    occurredAt: "2026-12-25T01:30:00Z",
                },
            ],
            ...change,
        },
        periods: [period],
        leave: { cancels: null, cancellation: null, canCancel: false },
        form: null,
    };
}

const place = (slot: number, approver: string | null, decided = false) => ({
    slot,
    approver,
    active: approver !== null,
    decided,
});
const pending = (items: unknown[]) => ({
    body: { items, page: 1, pageSize: 50, total: items.length },
});

const typeName = (code: string) => (code === "LEAVE" ? "Nghỉ phép" : undefined);
const button = (name: string) => screen.findByRole("button", { name });
const type = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(new RegExp(`^${label}`)), {
        target: { value },
    });

beforeAll(() => {
    // jsdom chưa hỗ trợ đầy đủ hộp thoại.
    HTMLDialogElement.prototype.showModal ??= function () {
        this.open = true;
    };
    HTMLDialogElement.prototype.close ??= function () {
        this.open = false;
        this.dispatchEvent(new Event("close"));
    };
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

it("opens the work list after sign-in and leads to the request", async () => {
    serve({
        [`GET ${base}/inbox?page=1`]: {
            body: {
                items: [
                    {
                        request: { ...detail().request, createdAt: "" },
                        leave: {
                            period: detail().periods[0],
                            cancels: null,
                            cancelled: false,
                        },
                    },
                ],
                page: 1,
                pageSize: 50,
                total: 1,
            },
        },
        [`GET ${base}/r1`]: { body: detail({ canDecide: true }) },
    });
    open("/login");
    await screen.findByRole("heading", { name: copy.inbox });
    expect(screen.queryByRole("link", { name: copy.admin })).toBeNull();
    fireEvent.click(await screen.findByRole("link", { name: /Nhân viên A/ }));
    await screen.findByRole("heading", { name: leave18 });
    expect(screen.getByText("12/01/2027 – 13/01/2027")).toBeTruthy();
});

it("approves in two actions with the version that was shown", async () => {
    const server = serve({
        [`GET ${base}/r1`]: [
            { body: detail({ canDecide: true, version: 4 }) },
            {
                body: detail({
                    status: "APPROVED",
                    version: 5,
                    approver: null,
                }),
            },
        ],
        [`POST ${base}/r1/decision`]: { status: 204 },
    });
    open("/w/w1/requests/r1");
    fireEvent.click(await button(copy.approve));
    fireEvent.click(await button("Xác nhận"));
    await screen.findByText(copy.approved);
    expect(server.sent("POST", `${base}/r1/decision`)).toEqual([
        { version: 4, decision: "APPROVE" },
    ]);
    await screen.findByText(statuses.APPROVED.label);
    expect(screen.queryByRole("button", { name: copy.approve })).toBeNull();
});

it("requires a reason and shows the current state after a conflict", async () => {
    const server = serve({
        [`GET ${base}/r1`]: [
            { body: detail({ canDecide: true }) },
            { body: detail({ status: "WITHDRAWN", version: 2 }) },
        ],
        [`POST ${base}/r1/decision`]: {
            status: 409,
            body: { code: "STALE" },
        },
    });
    open("/w/w1/requests/r1");
    fireEvent.click(await button(copy.return));
    const dialog = await screen.findByRole("dialog");
    const confirm = within(dialog).getByRole("button", { name: copy.return });
    fireEvent.click(confirm);
    expect(within(dialog).getByText(copy.reasonError)).toBeTruthy();
    expect(server.sent("POST", `${base}/r1/decision`)).toEqual([]);
    fireEvent.change(within(dialog).getByRole("textbox"), {
        target: { value: "  Đổi ngày " },
    });
    fireEvent.click(confirm);
    await screen.findByText(/vừa được xử lý/);
    await screen.findByText(statuses.WITHDRAWN.label);
    expect(server.sent("POST", `${base}/r1/decision`)).toEqual([
        { version: 1, decision: "RETURN", reason: "Đổi ngày" },
    ]);
});

it("explains that a request was withdrawn while the approver was reading it", async () => {
    serve({
        [`GET ${base}/r1`]: [
            { body: detail({ canDecide: true }) },
            { status: 404, body: { code: "NOT_FOUND" } },
        ],
    });
    open("/w/w1/requests/r1");
    fireEvent.click(await button(copy.approve));
    fireEvent.click(await button("Xác nhận"));
    expect(await screen.findByText(copy.goneTitle)).toBeTruthy();
});

it("sends a new request again under the same key after a lost connection", async () => {
    const server = serve({
        [`GET ${leave}/route`]: { body: [{ level: 1, approver: "Quản lý B" }] },
        [`POST ${leave}`]: [
            { status: 502 },
            { status: 201, body: { id: "r1" } },
        ],
        [`GET ${base}/r1`]: { body: detail({ canWithdraw: true }) },
    });
    open("/w/w1/requests/new");
    await screen.findByText("Quản lý B");
    fireEvent.click(await button(copy.submit));
    expect(await screen.findByText(leaveCopy.typeError)).toBeTruthy();
    expect(screen.getByText(copy.fromError)).toBeTruthy();
    type(leaveCopy.type, "ANNUAL");
    type(copy.from, "13/01/2027");
    type(copy.to, "12/01/2027");
    fireEvent.click(await button(copy.submit));
    expect(await screen.findByText(copy.orderError)).toBeTruthy();
    expect(server.sent("POST", leave)).toEqual([]);

    type(copy.from, "12/01/2027");
    fireEvent.click(await button(copy.submit));
    await screen.findByText(/Không kết nối được máy chủ/);
    fireEvent.click(await button(copy.submit));
    await screen.findByText(copy.sent);
    const [first, second] = server.sent("POST", leave);
    expect(first).toMatchObject({
        leave: {
            type: "ANNUAL",
            startsOn: "2027-01-12",
            endsOn: "2027-01-12",
            startTime: null,
            endTime: null,
        },
    });
    expect(first?.key).toBeTruthy();
    expect(second).toEqual(first);
});

it("lets the requester revise a returned request or withdraw it", async () => {
    const server = serve({
        [`GET ${base}/r1`]: {
            body: detail({
                status: "RETURNED",
                version: 2,
                approver: null,
                canWithdraw: true,
                canResubmit: true,
            }),
        },
        [`POST ${leave}/r1/resubmit`]: { status: 204 },
    });
    open("/w/w1/requests/r1");
    expect(await button(copy.withdraw)).toBeTruthy();
    await screen.findByLabelText(new RegExp(`^${copy.to}`));
    type(copy.to, "15/01/2027");
    fireEvent.click(await button(copy.resubmit));
    await screen.findByText(copy.resent);
    expect(server.sent("POST", `${leave}/r1/resubmit`)).toEqual([
        {
            version: 2,
            leave: {
                type: "ANNUAL",
                startsOn: "2027-01-12",
                endsOn: "2027-01-15",
                startTime: null,
                endTime: null,
            },
        },
    ]);
});

it("lets an administrator unblock requests", async () => {
    const server = serve(
        {
            [`GET ${api}/pending-requests?page=1`]: [
                pending([
                    {
                        id: "r1",
                        requestType: "LEAVE",
                        number: 18,
                        version: 2,
                        requester: "Nhân viên A",
                        level: 2,
                        levels: 2,
                        mode: null,
                        approvers: [place(0, null)],
                        blocked: true,
                        own: true,
                        dueAt: "2026-12-24T03:00:00Z",
                        overdue: true,
                        updatedAt: "2026-12-25T01:30:00Z",
                    },
                ]),
                pending([]),
            ],
            [`POST ${api}/pending-requests/r1/reroute`]: { status: 204 },
        },
        ["TENANT_ADMIN"],
    );
    open("/w/w1/requests/admin");
    const reroute = await button(`${copy.reroute}: ${leave18}`);
    expect(screen.getAllByText(copy.overdue).length).toBeGreaterThan(0);
    fireEvent.click(reroute);
    await screen.findByText(copy.rerouted);
    await screen.findByText(copy.noPending);
    expect(server.sent("POST", `${api}/pending-requests/r1/reroute`)).toEqual([
        { version: 2 },
    ]);
});

it("reassigns a request only with a person and a reason", async () => {
    const row = {
        id: "r1",
        requestType: "LEAVE",
        number: 18,
        version: 3,
        requester: "Nhân viên A",
        level: 1,
        levels: 1,
        mode: null,
        approvers: [place(0, "Quản lý B")],
        blocked: false,
        own: false,
        updatedAt: "2026-12-25T01:30:00Z",
    };
    const server = serve(
        {
            [`GET ${api}/pending-requests?page=1`]: pending([
                row,
                { ...row, id: "r2", number: 19, own: true },
            ]),
            [`GET ${api}/colleagues?query=Tr`]: {
                body: [
                    {
                        membershipId: "m9",
                        displayName: "Trưởng phòng C",
                        department: null,
                    },
                ],
            },
            [`POST ${api}/pending-requests/r1/approver`]: { status: 204 },
        },
        ["TENANT_ADMIN"],
    );
    open("/w/w1/requests/admin");
    const open18 = await button(`${copy.reassign}: ${leave18}`);
    // Không tự đổi người duyệt cho đơn của mình.
    expect(
        screen.queryByRole("button", {
            name: `${copy.reassign}: ${"Đơn nghỉ phép #19"}`,
        }),
    ).toBeNull();
    expect(
        screen.queryByRole("button", { name: new RegExp(copy.reroute) }),
    ).toBeNull();
    fireEvent.click(open18);
    const dialog = await screen.findByRole("dialog");
    const save = within(dialog).getByRole("button", { name: copy.reassign });
    fireEvent.click(save);
    expect(within(dialog).getByText(copy.newApproverError)).toBeTruthy();
    expect(within(dialog).getByText(copy.reassignReasonError)).toBeTruthy();
    type(copy.newApprover, "Tr");
    fireEvent.click(
        await within(dialog).findByRole("button", { name: "Trưởng phòng C" }),
    );
    type(copy.reason, " Quản lý vắng ");
    fireEvent.click(save);
    await screen.findByText(copy.reassigned);
    expect(server.sent("POST", `${api}/pending-requests/r1/approver`)).toEqual([
        { version: 3, slot: 0, approverId: "m9", reason: "Quản lý vắng" },
    ]);
});

it("saves an incomplete draft and sends it under the same key", async () => {
    const drafts = `${api}/leave-drafts`;
    const draft = {
        id: "d1",
        type: null,
        startTime: null,
        endTime: null,
        startsOn: "2027-01-12",
        endsOn: null,
        updatedAt: "2026-12-25T01:30:00Z",
    };
    const server = serve({
        [`GET ${leave}/route`]: { body: [{ level: 1, approver: "Quản lý B" }] },
        [`GET ${base}/mine?page=1`]: pending([]),
        [`GET ${drafts}`]: { body: [draft] },
        [`PUT ${drafts}/d1`]: { status: 204 },
        [`POST ${leave}`]: { status: 201, body: { id: "r1" } },
        [`GET ${base}/r1`]: { body: detail({ canWithdraw: true }) },
    });
    open("/w/w1/requests/mine");
    fireEvent.click(await screen.findByRole("link", { name: /12\/01\/2027/ }));
    await screen.findByText("Quản lý B");
    await screen.findByLabelText(new RegExp(`^${copy.from}`));
    type(copy.from, "");
    fireEvent.click(await button(copy.saveDraft));
    expect(await screen.findByText(leaveCopy.draftError)).toBeTruthy();
    type(copy.to, "13/01/2027");
    fireEvent.click(await button(copy.saveDraft));
    await screen.findByText(copy.draftSaved);
    expect(server.sent("PUT", `${drafts}/d1`)).toEqual([
        {
            type: null,
            startsOn: null,
            endsOn: "2027-01-13",
            startTime: null,
            endTime: null,
        },
    ]);

    fireEvent.click(await screen.findByRole("link", { name: /12\/01\/2027/ }));
    await screen.findByText("Quản lý B");
    await screen.findByLabelText(new RegExp(`^${copy.to}`));
    type(leaveCopy.type, "UNPAID");
    type(copy.to, "12/01/2027");
    fireEvent.click(await button(copy.submit));
    await screen.findByText(copy.sent);
    expect(server.sent("POST", leave)).toEqual([
        {
            key: "d1",
            leave: {
                type: "UNPAID",
                startsOn: "2027-01-12",
                endsOn: "2027-01-12",
                startTime: null,
                endTime: null,
            },
        },
    ]);
});

it("tells a delegate whom they decide for", async () => {
    serve({
        [`GET ${base}/r1`]: {
            body: detail({ canDecide: true, onBehalfOf: "Quản lý B" }),
        },
    });
    open("/w/w1/requests/r1");
    expect(await screen.findByText(copy.onBehalfOf("Quản lý B"))).toBeTruthy();
    expect(await button(copy.approve)).toBeTruthy();
    expect(
        timeline(
            detail({
                status: "APPROVED",
                events: [
                    {
                        kind: "APPROVED",
                        round: 1,
                        level: 1,
                        targetLevel: null,
                        actor: "Người C",
                        related: "Quản lý B",
                        reason: null,
                        occurredAt: "2026-12-25T01:30:00Z",
                    },
                ],
            }),
        )[0]?.title,
    ).toBe("Người C (thay Quản lý B) duyệt");
});

it("counts unread notifications and marks one as read by opening its request", async () => {
    const server = serve({
        [`GET ${api}/notifications/unread`]: [
            { body: { count: 1 } },
            { body: { count: 1 } },
            { body: { count: 0 } },
        ],
        [`GET ${api}/notifications?page=1`]: pending([
            {
                requestId: "r1",
                kind: "APPROVAL_NEEDED",
                requestType: "LEAVE",
                number: 18,
                createdAt: "2026-12-25T01:30:00Z",
                read: false,
            },
        ]),
        [`GET ${base}/r1`]: { body: detail({ canDecide: true }) },
        [`POST ${api}/notifications/r1/read`]: { status: 204 },
    });
    open("/w/w1/notifications");
    await screen.findByRole("link", { name: copy.bell(1) });
    fireEvent.click(
        await screen.findByRole("link", { name: /đang chờ bạn duyệt/ }),
    );
    await screen.findByRole("heading", { name: leave18 });
    await screen.findByRole("link", { name: copy.bell(0) });
    expect(server.sent("POST", `${api}/notifications/r1/read`)).toHaveLength(1);
});

it("tells the requester who holds the request and what comes next", () => {
    const steps = (change: Partial<RequestDetail["request"]>) =>
        timeline(detail(change)).map(({ title, state }) => [title, state]);
    expect(
        steps({
            levels: 3,
            level: 2,
            stepNames: [null, null, "Đồng ý ký"],
        }).at(-1),
    ).toEqual(["Đồng ý ký · Cấp 3/3", "upcoming"]);
    expect(steps({ levels: 3, level: 2 }).slice(1)).toEqual([
        ["Quản lý B", "current"],
        ["Cấp 3/3", "upcoming"],
    ]);
    expect(steps({ approver: null }).at(-1)).toEqual([
        copy.waitingAdmin,
        "current",
    ]);
    expect(steps({ status: "REJECTED" })).toHaveLength(1);
    expect(
        describeDetail(
            { action: "REQUEST_APPROVED", detail: "LEAVE,18,1/2" },
            typeName,
        ),
    ).toBe("Nghỉ phép #18, cấp 1/2");
    expect(
        describeDetail(
            {
                action: "REQUEST_APPROVED",
                detail: "LEAVE,18,1/2",
                relatedName: "Quản lý B",
            },
            typeName,
        ),
    ).toBe("Nghỉ phép #18, cấp 1/2, thay Quản lý B");
    expect(
        describeDetail(
            {
                action: "APPROVAL_LEVELS_CHANGED",
                detail: "LEAVE,2",
            },
            typeName,
        ),
    ).toBe("Nghỉ phép, 2 cấp");
});

it("returns a request to a passed level or to the requester", async () => {
    const event = (
        change: Partial<RequestDetail["request"]["events"][number]>,
    ) => ({
        kind: "APPROVED" as const,
        round: 1,
        level: 1,
        targetLevel: null,
        actor: "Quản lý B",
        related: null,
        reason: null,
        occurredAt: "2026-12-25T01:30:00Z",
        ...change,
    });
    const third = detail({
        canDecide: true,
        version: 9,
        level: 3,
        levels: 3,
        approver: "Giám đốc D",
        events: [
            event({}),
            event({ level: 2, actor: "Người cũ" }),
            event({
                kind: "SENT_BACK",
                level: 3,
                targetLevel: 2,
                actor: "Giám đốc D",
                reason: "Xem lại",
            }),
            event({ level: 2, actor: "Kế toán C" }),
            event({ level: 2, actor: "Người E", related: "Trưởng phòng F" }),
        ],
    });
    const server = serve({
        [`GET ${base}/r1`]: { body: third },
        [`POST ${base}/r1/decision`]: { status: 204 },
    });
    open("/w/w1/requests/r1");
    expect(await screen.findByText("Giám đốc D trả về cấp 2")).toBeTruthy();
    fireEvent.click(await button(copy.sendBack));
    const dialog = await screen.findByRole("dialog");
    const target = within(dialog).getByLabelText(copy.sendBackTo);
    expect(
        within(target)
            .getAllByRole("option")
            .map(({ textContent }) => textContent),
    ).toEqual([
        "Người gửi: Nhân viên A",
        "Cấp 1: Quản lý B",
        "Cấp 2: Kế toán C, Trưởng phòng F",
    ]);
    fireEvent.change(target, { target: { value: "2" } });
    fireEvent.change(within(dialog).getByRole("textbox"), {
        target: { value: "Thiếu báo giá" },
    });
    fireEvent.click(
        within(dialog).getByRole("button", { name: copy.sendBack }),
    );
    await screen.findByText(copy.sentBack(2));
    expect(server.sent("POST", `${base}/r1/decision`)).toEqual([
        {
            version: 9,
            decision: "RETURN",
            reason: "Thiếu báo giá",
            toLevel: 2,
        },
    ]);
});

it("names everyone a parallel level waits for", () => {
    const current = (change: Partial<RequestDetail["request"]>) =>
        timeline(
            detail({ approver: "Quản lý B, Kế toán C", levels: 2, ...change }),
        )[1];
    expect(current({ mode: "ALL", blocked: true })).toMatchObject({
        title: "Quản lý B, Kế toán C",
        meta: "Cấp 1/2 · Cần tất cả đồng ý",
        note: copy.stillMissing,
    });
    expect(current({ mode: "ANY" })).toMatchObject({
        meta: "Cấp 1/2 · Một người đồng ý là đủ",
        note: undefined,
    });
    expect(
        describeDetail(
            { action: "REQUEST_SENT_BACK", detail: "LEAVE,18,3/3,1" },
            typeName,
        ),
    ).toBe("Nghỉ phép #18, cấp 3/3, về cấp 1");
});

it("replaces one of several approvers, the missing one first", async () => {
    const server = serve(
        {
            [`GET ${api}/pending-requests?page=1`]: pending([
                {
                    id: "r1",
                    requestType: "LEAVE",
                    number: 18,
                    version: 3,
                    requester: "Nhân viên A",
                    level: 1,
                    levels: 1,
                    mode: "ALL",
                    approvers: [
                        place(0, "Quản lý B", true),
                        place(1, "Kế toán C"),
                        place(2, null),
                    ],
                    blocked: true,
                    own: false,
                    updatedAt: "2026-12-25T01:30:00Z",
                },
            ]),
            [`GET ${api}/colleagues?query=Tr`]: {
                body: [
                    {
                        membershipId: "m9",
                        displayName: "Trưởng phòng C",
                        department: null,
                    },
                ],
            },
            [`POST ${api}/pending-requests/r1/approver`]: { status: 204 },
        },
        ["TENANT_ADMIN"],
    );
    open("/w/w1/requests/admin");
    await screen.findByText("Quản lý B (đã duyệt), Kế toán C");
    fireEvent.click(await button(`${copy.reassign}: ${leave18}`));
    const dialog = await screen.findByRole("dialog");
    const places = within(dialog).getByLabelText<HTMLSelectElement>(copy.place);
    expect([...places.options].map(({ text }) => text)).toEqual([
        "Kế toán C",
        copy.vacant,
    ]);
    type(copy.newApprover, "Tr");
    fireEvent.click(
        await within(dialog).findByRole("button", { name: "Trưởng phòng C" }),
    );
    type(copy.reason, "Bổ sung");
    fireEvent.click(
        within(dialog).getByRole("button", { name: copy.reassign }),
    );
    await screen.findByText(copy.reassigned);
    expect(server.sent("POST", `${api}/pending-requests/r1/approver`)).toEqual([
        { version: 3, slot: 2, approverId: "m9", reason: "Bổ sung" },
    ]);
});

it("asks for hours within one day and warns before sending", async () => {
    const server = serve({
        [`GET ${leave}/route`]: { body: [{ level: 1, approver: "Quản lý B" }] },
        [`POST ${leave}/quote`]: {
            body: quote({
                days: 0.25,
                years: [{ year: 2027, days: 0.25, remaining: 0 }],
                enough: false,
                overlaps: [7, 9],
            }),
        },
        [`POST ${leave}`]: {
            status: 409,
            body: { code: "LEAVE_BALANCE_EXCEEDED" },
        },
    });
    open("/w/w1/requests/new?type=LEAVE");
    fireEvent.click(await screen.findByLabelText(leaveCopy.hourly));
    expect(screen.queryByRole("option", { name: "Loại cũ" })).toBeNull();
    type(leaveCopy.type, "ANNUAL");
    type(leaveCopy.date, "12/01/2027");
    type(leaveCopy.startTime, "16:00");
    type(leaveCopy.endTime, "14:00");
    fireEvent.click(await button(copy.submit));
    expect(await screen.findByText(leaveCopy.timeError)).toBeTruthy();
    expect(server.sent("POST", leave)).toEqual([]);

    type(leaveCopy.startTime, "14:00");
    type(leaveCopy.endTime, "16:00");
    expect(await screen.findByText("0,25 ngày")).toBeTruthy();
    expect(screen.getByText(leaveCopy.exceededTitle)).toBeTruthy();
    expect(screen.getByText(/#7, #9/)).toBeTruthy();
    fireEvent.click(await button(copy.submit));
    await screen.findByText(/không còn đủ ngày phép/);
    const entry = {
        type: "ANNUAL",
        startsOn: "2027-01-12",
        endsOn: "2027-01-12",
        startTime: "14:00",
        endTime: "16:00",
    };
    expect(server.sent("POST", leave)).toMatchObject([{ leave: entry }]);
    expect(server.sent("POST", `${leave}/quote`).at(-1)).toEqual(entry);
});

it("asks to cancel approved leave and opens the new request", async () => {
    const server = serve({
        [`GET ${base}/r1`]: {
            body: {
                ...detail({ status: "APPROVED", approver: null }),
                leave: { cancels: null, cancellation: null, canCancel: true },
            },
        },
        [`POST ${leave}/r1/cancellation`]: {
            status: 201,
            body: { id: "r2" },
        },
        [`GET ${base}/r2`]: {
            body: {
                ...detail({
                    id: "r2",
                    number: 19,
                    status: "RETURNED",
                    version: 2,
                    canResubmit: true,
                }),
                leave: { cancels: 18, cancellation: null, canCancel: false },
            },
        },
        [`POST ${leave}/r2/resubmit-cancellation`]: { status: 204 },
    });
    open("/w/w1/requests/r1");
    fireEvent.click(await button(leaveCopy.cancel));
    fireEvent.click(
        within(await screen.findByRole("dialog")).getByRole("button", {
            name: leaveCopy.cancel,
        }),
    );
    await screen.findByText(leaveCopy.cancels(18));
    expect(
        server.sent("POST", `${leave}/r1/cancellation`)[0]?.key,
    ).toBeTruthy();
    // Yêu cầu hủy không có ngày để sửa.
    expect(screen.queryByLabelText(new RegExp(`^${copy.from}`))).toBeNull();
    fireEvent.click(await button(leaveCopy.resubmitCancel));
    await screen.findByText(copy.resent);
    expect(server.sent("POST", `${leave}/r2/resubmit-cancellation`)).toEqual([
        { version: 2 },
    ]);
});

it("shows the balance and marks cancelled leave in the own list", async () => {
    serve({
        [`GET ${base}/mine?page=1`]: pending([
            {
                request: {
                    ...detail({ status: "APPROVED" }).request,
                    createdAt: "",
                },
                leave: { period, cancels: null, cancelled: true },
            },
        ]),
    });
    open("/w/w1/requests/mine");
    expect(await screen.findByText(leaveCopy.cancelled)).toBeTruthy();
    expect(screen.queryByText(statuses.APPROVED.label)).toBeNull();
    expect(
        await screen.findByText("Còn 9,75/12 ngày, đang chờ duyệt 0,25 ngày"),
    ).toBeTruthy();
    expect(
        screen.getByText("Phép năm · 12/01/2027 – 13/01/2027 · 2 ngày"),
    ).toBeTruthy();
});

const memberDays = {
    membershipId: "m1",
    displayName: "Nhân viên A",
    entitled: 12,
    individual: false,
    startedOn: null,
    endedOn: null,
    used: 2,
    pending: 0.5,
    remaining: 9.5,
};

it("lets an administrator change the policy and the days of one person", async () => {
    const year = new Date().getFullYear();
    const balances = `${api}/leave-balances`;
    const next = "2099-01-01";
    const stored = {
        revision: 3,
        catalog,
        rules: [
            { validFrom: "2000-01-01", rules },
            { validFrom: next, rules: { ...rules, annualDays: 14 } },
        ],
    };
    const server = serve(
        {
            [`GET ${api}/leave-policy`]: { body: stored },
            [`PUT ${api}/leave-policy`]: { body: { revision: 4 } },
            [`PUT ${api}/leave-policy/rules/${next}`]: {
                body: { revision: 4 },
            },
            [`DELETE ${api}/leave-policy/rules/${next}?revision=3`]: {
                body: { revision: 4 },
            },
            [`GET ${balances}?year=${year}&former=false&page=1`]: pending([
                memberDays,
            ]),
            [`GET ${balances}?year=${year}&former=true&page=1`]: pending([]),
            [`PUT ${balances}/m1`]: { status: 204 },
            [`PUT ${balances}/m1/employment`]: { status: 204 },
        },
        ["TENANT_ADMIN"],
    );
    open("/w/w1/requests/leave");
    fireEvent.click(await button(`${leaveCopy.edit}: Nhân viên A`));
    const dialog = within(await screen.findByRole("dialog"));
    const fill = (label: string, value: string) =>
        fireEvent.change(
            dialog.getByRole("textbox", { name: new RegExp(label) }),
            {
                target: { value },
            },
        );
    fill(leaveCopy.entitledField, "abc");
    fill(leaveCopy.startedOn, "01/07/2027");
    fill(leaveCopy.endedOn, "01/06/2027");
    fireEvent.click(dialog.getByRole("button", { name: "Lưu" }));
    expect(await dialog.findByText(leaveCopy.entitledError)).toBeTruthy();
    expect(dialog.getByText(leaveCopy.employmentOrder)).toBeTruthy();
    fill(leaveCopy.entitledField, "13,5");
    fill(leaveCopy.endedOn, "");
    fireEvent.click(dialog.getByRole("button", { name: "Lưu" }));
    await screen.findByText(leaveCopy.entitledSaved);
    expect(server.sent("PUT", `${balances}/m1/employment`)).toEqual([
        { startedOn: "2027-07-01", endedOn: null },
    ]);
    expect(server.sent("PUT", `${balances}/m1`)).toEqual([
        { year, days: 13.5 },
    ]);

    // Sửa quy định sắp áp dụng thì giữ nguyên ngày của quy định đó.
    fireEvent.click(await button(`${leaveCopy.editScheduled}: Từ 01/01/2099`));
    fireEvent.click(screen.getByLabelText(leaveCopy.hasLong));
    fireEvent.change(screen.getByLabelText(leaveCopy.longLevels), {
        target: { value: "1" },
    });
    fireEvent.click(await button(leaveCopy.saveRules));
    expect(await screen.findByText(leaveCopy.invalid.longLevels)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(leaveCopy.longLevels), {
        target: { value: "2" },
    });
    fireEvent.click(await button(leaveCopy.saveRules));
    await screen.findByText(leaveCopy.rulesSaved);
    expect(server.sent("PUT", `${api}/leave-policy/rules/${next}`)).toEqual([
        {
            revision: 3,
            rules: { ...rules, annualDays: 14, longFrom: 3, longLevels: 2 },
        },
    ]);
    fireEvent.click(
        await button(`${leaveCopy.cancelScheduled}: Từ 01/01/2099`),
    );
    fireEvent.click(await button("Xác nhận"));
    await screen.findByText(leaveCopy.scheduleCancelled);

    fireEvent.click(await button(leaveCopy.addHoliday));
    fireEvent.click(await button(leaveCopy.save));
    expect(await screen.findByText(leaveCopy.invalid.holidays)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(leaveCopy.holidayDate(1)), {
        target: { value: "01/01/2027" },
    });
    fireEvent.change(screen.getByLabelText(leaveCopy.holidayName(1)), {
        target: { value: " Tết Dương lịch " },
    });
    fireEvent.click(await button(leaveCopy.save));
    await screen.findByText(leaveCopy.saved);
    expect(server.sent("PUT", `${api}/leave-policy`)).toEqual([
        {
            revision: 3,
            catalog: {
                ...catalog,
                holidays: [{ date: "2027-01-01", name: "Tết Dương lịch" }],
            },
        },
    ]);
    fireEvent.change(screen.getByLabelText(leaveCopy.group), {
        target: { value: "true" },
    });
    expect(await screen.findByText(leaveCopy.noFormer)).toBeTruthy();
});

it("shows HR the balances and nothing to change", async () => {
    const year = new Date().getFullYear();
    serve(
        {
            [`GET ${api}/leave-balances?year=${year}&former=false&page=1`]:
                pending([memberDays]),
        },
        ["HR"],
    );
    open("/w/w1/requests/leave");
    expect(await screen.findByText("Nhân viên A")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Sửa|Lưu/ })).toBeNull();
    for (const name of [
        "Thành viên",
        "Tổ chức",
        copy.admin,
        typeCopy.title,
        leaveCopy.title,
    ])
        expect(screen.queryByRole("link", { name })).toBeNull();
    expect(screen.getByRole("link", { name: leaveCopy.balances })).toBeTruthy();
});

it("lists requests of the department without opening them", async () => {
    const row = (change: object, leave: object | null) => ({
        request: {
            id: "o1",
            requestType: "LEAVE",
            number: 7,
            status: "APPROVED",
            requester: "Nhân viên A",
            department: "Tổ A1",
            createdAt: "2027-01-05T02:00:00Z",
            ...change,
        },
        leave,
    });
    serve(
        {
            [`GET ${api}/requests/overview?page=1`]: {
                body: {
                    items: [
                        row(
                            {},
                            {
                                startsOn: "2027-01-12",
                                endsOn: "2027-01-13",
                                cancels: null,
                                cancelled: true,
                            },
                        ),
                        row(
                            {
                                id: "o2",
                                requestType: "FORM_1",
                                requester: "Nhân viên B",
                                status: "PENDING",
                                department: null,
                            },
                            null,
                        ),
                    ],
                    page: 1,
                    pageSize: 50,
                    total: 2,
                },
            },
        },
        ["DEPARTMENT_HEAD"],
    );
    open("/w/w1/requests/overview");
    const list = await screen.findByRole("list", { name: copy.overview });
    expect(within(list).queryAllByRole("link")).toEqual([]);
    expect(list.textContent).toContain(
        "Đơn nghỉ phép #7 · 12/01/2027 – 13/01/2027",
    );
    expect(list.textContent).toContain("Tổ A1");
    // Đơn đã duyệt rồi được hủy không hiện là đã duyệt.
    expect(within(list).getByText(leaveCopy.cancelled)).toBeTruthy();
    expect(within(list).getByText("Nhân viên B")).toBeTruthy();
});

it("keeps administrators out of other people's requests", async () => {
    serve({ [`GET ${api}/requests/inbox?page=1`]: pending([]) }, [
        "TENANT_ADMIN",
    ]);
    open("/w/w1/requests/overview");
    await screen.findByRole("heading", { name: copy.inbox });
    expect(screen.queryByRole("link", { name: copy.overview })).toBeNull();
});

it("names the remaining days before a member is revoked", async () => {
    serve(
        {
            [`GET ${api}/members?page=1`]: pending([
                {
                    id: "m1",
                    displayName: "Nhân viên A",
                    email: "nv@example.test",
                    roles: [],
                    status: "ACTIVE",
                },
            ]),
            [`GET ${api}/invitations`]: { body: [] },
            [`GET ${api}/leave-balances/m1/closing`]: {
                body: {
                    year: 2027,
                    entitled: 6,
                    used: 2,
                    pending: 1,
                    remaining: 3,
                },
            },
        },
        ["TENANT_ADMIN"],
    );
    open("/w/w1/members");
    fireEvent.click(await button("Thu hồi Nhân viên A"));
    expect(await screen.findByText(leaveCopy.closing(2027, "3"))).toBeTruthy();
});

it("shows the approvers for the days entered", async () => {
    serve({
        [`GET ${leave}/route`]: { body: [{ level: 1, approver: "Quản lý B" }] },
        [`POST ${leave}/quote`]: {
            body: quote({
                route: [
                    { level: 1, approver: "Quản lý B" },
                    { level: 2, approver: null },
                ],
            }),
        },
    });
    open("/w/w1/requests/new?type=LEAVE");
    await screen.findByText("Quản lý B");
    expect(screen.queryByText(copy.noApprover)).toBeNull();
    type(leaveCopy.type, "ANNUAL");
    type(copy.from, "12/01/2027");
    type(copy.to, "20/01/2027");
    expect(await screen.findByText(copy.noApprover)).toBeTruthy();
    expect(screen.getByText(copy.routeMissingTitle)).toBeTruthy();
});

it("keeps members away from the leave policy", async () => {
    serve({ [`GET ${base}/inbox?page=1`]: pending([]) });
    open("/w/w1/requests/leave");
    await screen.findByRole("heading", { name: copy.inbox });
    expect(screen.queryByRole("link", { name: leaveCopy.title })).toBeNull();
});

it("checks the policy like the server and reads hours", () => {
    const draft = rulesDraft(rules);
    expect(parseRules(draft)).toEqual({ rules });
    const list = catalogDraft(catalog);
    expect(parseCatalog(list)).toEqual({ catalog });
    const { invalid } = leaveCopy;
    const [annual, unpaid] = list.types;
    if (!annual || !unpaid) throw new Error("types");
    for (const [change, error] of [
        [{ annualDays: "400" }, invalid.annualDays],
        [{ longLevels: 2, longFrom: "" }, invalid.longFrom],
        [{ longLevels: 1, longFrom: "3" }, invalid.longLevels],
        [{ workdays: [] }, invalid.workdays],
        [{ workEnd: "08:00" }, invalid.hours],
        [{ breakEnd: "18:00" }, invalid.hours],
    ] as const)
        expect(parseRules({ ...draft, ...change } as typeof draft)).toEqual({
            error,
        });
    expect(
        parseCatalog({
            ...list,
            types: [annual, { ...unpaid, name: "phép NĂM" }],
        }),
    ).toEqual({ error: invalid.types });
    const later = { ...rules, workStart: "09:00" };
    const dated = [
        { validFrom: "2027-01-01", rules },
        { validFrom: "2027-07-01", rules: later },
    ];
    expect(rulesOn(dated, "2026-12-31")).toBe(rules);
    expect(rulesOn(dated, "2027-06-30")).toBe(rules);
    expect(rulesOn(dated, "2027-07-01")).toBe(later);
    expect(timeOptions("08:00", "09:30")).toEqual([
        "08:00",
        "08:30",
        "09:00",
        "09:30",
    ]);
    expect(
        formatPeriod({ ...period, startTime: "14:00", endTime: "16:00" }),
    ).toBe("14:00–16:00, 12/01/2027");
    expect(
        describeDetail(
            { action: "LEAVE_ENTITLEMENT_CHANGED", detail: "2027,13.5" },
            typeName,
        ),
    ).toBe("Năm 2027: 13,5 ngày");
    expect(
        describeDetail(
            { action: "LEAVE_EMPLOYMENT_CHANGED", detail: "2027-07-01," },
            typeName,
        ),
    ).toBe("Vào làm: 01/07/2027, nghỉ việc: –");
    expect(
        describeDetail(
            { action: "LEAVE_RULES_CHANGED", detail: "2027-07-01" },
            typeName,
        ),
    ).toBe("Từ 01/07/2027");
});

it("shows when a request is due, who took over and who may read it", async () => {
    const late = detail({
        dueAt: "2026-12-24T03:00:00Z",
        overdue: true,
        viewers: ["Kế toán C", "Kế toán D"],
        approver: "Giám đốc E",
    });
    late.request.events.push({
        kind: "ESCALATED",
        round: 1,
        level: 1,
        targetLevel: null,
        actor: "Quản lý B",
        related: "Giám đốc E",
        reason: null,
        occurredAt: "2026-12-24T03:00:00Z",
    });
    serve({
        [`GET ${base}/informed?page=1`]: pending([
            { request: { ...late.request, createdAt: "" }, leave: null },
        ]),
        [`GET ${base}/r1`]: { body: late },
    });
    open("/w/w1/requests/informed");
    const row = await screen.findByRole("link", { name: /Nhân viên A/ });
    expect(row.textContent).toContain(copy.overdue);
    expect(row.textContent).toContain(`${copy.waitingFor} Giám đốc E`);
    fireEvent.click(row);
    await screen.findByText("Kế toán C, Kế toán D");
    screen.getByText("Quản lý B quá hạn, đơn chuyển sang Giám đốc E");
    screen.getByText(copy.pastDue(formatDateTime("2026-12-24T03:00:00Z")), {
        exact: false,
    });
    // Người được báo chỉ xem.
    expect(screen.queryByRole("button", { name: copy.approve })).toBeNull();
    expect(
        describeDetail(
            {
                action: "REQUEST_ESCALATED",
                detail: "LEAVE,18,1/1",
                relatedName: "Giám đốc E",
            },
            typeName,
        ),
    ).toBe("Nghỉ phép #18, cấp 1/1, sang Giám đốc E");
});

it("leads each reminder to where it can be dealt with", async () => {
    const item = (requestId: string, kind: string) => ({
        requestId,
        kind,
        requestType: "LEAVE",
        number: 18,
        createdAt: "2026-12-25T01:30:00Z",
        read: true,
    });
    serve(
        {
            [`GET ${api}/notifications/unread`]: { body: { count: 0 } },
            [`GET ${api}/notifications?page=1`]: pending([
                item("r1", "DUE_SOON"),
                item("r2", "OVERDUE"),
                item("r3", "UNATTENDED"),
                item("r4", "INFORMED"),
            ]),
        },
        ["TENANT_ADMIN"],
    );
    open("/w/w1/notifications");
    const list = await screen.findByRole("list", { name: copy.notifications });
    expect(
        within(list)
            .getAllByRole("link")
            .map((link) => link.getAttribute("href")),
    ).toEqual(["r1", "r2", "admin", "r4"].map((id) => `/w/w1/requests/${id}`));
    for (const kind of [
        "DUE_SOON",
        "OVERDUE",
        "UNATTENDED",
        "INFORMED",
    ] as const)
        within(list).getByText(notificationTexts[kind](leave18));
});
