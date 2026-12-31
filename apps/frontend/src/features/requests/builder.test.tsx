import {
    act,
    cleanup,
    configure,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { appRoutes } from "@/app/routes";
import { ui } from "@/i18n/ui";
import { permissionsOf } from "../session/fixtures";
import { builderCopy } from "./builderCopy";
import { copy } from "./copy";
import { typeCopy } from "./formCopy";
import { leaveCopy } from "./leaveCopy";
import type { FormField } from "./forms";
import { template, templates } from "./templates";
import { toDefinition } from "./typeDraft";

configure({ asyncUtilTimeout: 2_000 });

const api = "/api/workspaces/w1";
const types = `${api}/form-types`;
const list = "/w/w1/requests/types";
const code = "11111111-1111-4111-8111-111111111111";
type Reply = { status?: number; body?: unknown };

/** Một loại đơn đã lưu, soạn từ mẫu làm thêm giờ. */
const saved = {
    code,
    name: "Đăng ký làm thêm giờ",
    category: "Nhân sự",
    definition: toDefinition(template("overtime")),
    revision: 4,
    release: null,
    changed: true,
    archived: false,
    people: {},
};

function serve(replies: Record<string, Reply | Reply[]> = {}) {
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
                        roles: ["TENANT_ADMIN"],
                        permissions: permissionsOf(["TENANT_ADMIN"]),
                    },
                ],
            },
        },
        [`GET ${api}/request-types`]: { body: [] },
        [`GET ${api}/positions`]: { body: [] },
        [`GET ${api}/departments`]: { body: [] },
        [`GET ${types}`]: { body: [] },
        [`GET ${types}/${code}`]: { body: saved },
        [`POST ${types}`]: { status: 201, body: { code } },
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

function open(...entries: string[]) {
    const router = createMemoryRouter(appRoutes, { initialEntries: entries });
    render(<RouterProvider router={router} />);
    return router;
}

const button = (name: string | RegExp) => screen.findByRole("button", { name });
const tab = (name: keyof typeof builderCopy.tab) =>
    fireEvent.click(
        screen.getByRole("link", {
            name: new RegExp(`^${builderCopy.tab[name]}`),
        }),
    );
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
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

const ways: [string, (go: (by: number) => void) => void][] = [
    [
        "nút Về danh sách",
        () => {
            tab("publish");
            fireEvent.click(
                screen.getByRole("button", { name: typeCopy.back }),
            );
        },
    ],
    [
        "breadcrumb",
        () =>
            fireEvent.click(
                within(
                    screen.getByRole("navigation", { name: ui.breadcrumb }),
                ).getByRole("link"),
            ),
    ],
    [
        "menu",
        () =>
            fireEvent.click(
                within(
                    screen.getByRole("navigation", { name: ui.navigation }),
                ).getByRole("link", { name: ui.members }),
            ),
    ],
    ["nút Back của trình duyệt", (go) => go(-1)],
];

it.each(ways)(
    "H3: hỏi trước khi rời trang bằng %s lúc chưa lưu",
    async (_, leave) => {
        serve();
        const router = open(list, `${list}/${code}`);
        await screen.findByLabelText(/^Tên loại đơn/);
        type("Tên loại đơn", "Làm thêm giờ mới");
        leave((by) => void router.navigate(by));
        const dialog = await screen.findByRole("dialog", {
            name: "Có thay đổi chưa lưu",
        });
        fireEvent.click(within(dialog).getByRole("button", { name: "Ở lại" }));
        expect(router.state.location.pathname).toContain(code);
        screen.getByRole("heading", { name: "Làm thêm giờ mới", level: 1 });
    },
);

it("H4: lưu lần đầu xong thì địa chỉ trang là của bản vừa lưu", async () => {
    serve();
    const router = open(`${list}/new?template=overtime`);
    await screen.findByLabelText(/^Tên loại đơn/);
    type("Tên loại đơn", "Làm thêm giờ mới");
    const save = await button(typeCopy.save);
    save.focus();
    fireEvent.click(save);
    await waitFor(() =>
        expect(router.state.location.pathname).toContain(`${list}/${code}`),
    );
    // Nút vừa bấm đã biến mất, focus đứng ở dòng trạng thái ngay cạnh.
    await waitFor(() =>
        expect(document.activeElement?.textContent).toMatch(/^Đã lưu lúc/),
    );
    expect(router.state.location.search).toBe("");
    // Không tải lại: chữ đã gõ còn đó và vẫn hoàn tác được.
    expect(screen.getByLabelText<HTMLInputElement>(/^Tên loại đơn/).value).toBe(
        "Làm thêm giờ mới",
    );
    expect((await button(typeCopy.undo)).hasAttribute("disabled")).toBe(false);
});

it("H18: chỉ đúng nơi đổi số cấp duyệt nghỉ phép", async () => {
    serve();
    open(list);
    await screen.findByRole("heading", { name: typeCopy.title, level: 1 });
    expect(document.body.textContent).not.toContain(
        `số cấp duyệt trong ${copy.admin}`,
    );
    const links = screen.getAllByRole("link", { name: leaveCopy.title });
    // Một ở thanh mục, một ngay trong câu hướng dẫn.
    expect(links).toHaveLength(2);
    for (const link of links)
        expect(link.getAttribute("href")).toBe("/w/w1/requests/leave");
});

/* ---------- Phần A ---------- */

const putPath = `${types}/${code}`;
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

/** Mở loại đơn đã lưu với đồng hồ giả, để không phải chờ 2 giây thật. */
async function openSaved(
    replies: Record<string, Reply | Reply[]> = {},
    path = `${list}/${code}`,
) {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const server = serve({
        [`PUT ${putPath}`]: [
            { body: { revision: 5 } },
            { body: { revision: 6 } },
        ],
        ...replies,
    });
    const router = open(path);
    await screen.findByRole("navigation", { name: builderCopy.tabs });
    return { server, router, puts: () => server.sent("PUT", putPath) };
}

it("tự lưu khi ngừng gõ 2 giây, lần sau dùng số lần sửa mới", async () => {
    const { puts } = await openSaved();
    screen.getByText(builderCopy.upToDate);
    type("Tên loại đơn", "Tên A");
    await wait(1_500);
    type("Tên loại đơn", "Tên B");
    await wait(1_500);
    expect(puts()).toEqual([]);
    screen.getByText(builderCopy.pending, { selector: "h1 + div > span" });
    await wait(600);
    expect(puts()).toMatchObject([{ revision: 4, name: "Tên B" }]);
    await screen.findByText(/^Đã lưu lúc \d\d:\d\d$/);
    type("Tên loại đơn", "Tên C");
    await wait(2_100);
    expect(puts()[1]).toMatchObject({ revision: 5, name: "Tên C" });
    // Không đổi gì thì không lưu nữa.
    await wait(10_000);
    expect(puts()).toHaveLength(2);
});

it("chưa tự lưu loại đơn mới, hoặc loại đơn đang bỏ trống tên", async () => {
    const { server } = await openSaved({}, `${list}/new?template=overtime`);
    type("Tên loại đơn", "Tên A");
    await wait(5_000);
    expect(server.sent("POST", types)).toEqual([]);
    screen.getByText(builderCopy.pending, { selector: "h1 + div > span" });
    cleanup();

    const { puts } = await openSaved();
    type("Tên loại đơn", " ");
    await wait(5_000);
    expect(puts()).toEqual([]);
    screen.getByText(builderCopy.nameFirst);
});

it("lưu hỏng thì nói rõ, chờ bấm thử lại chứ không gửi dồn", async () => {
    const { puts } = await openSaved({
        [`PUT ${putPath}`]: [
            { status: 500, body: null },
            { body: { revision: 5 } },
        ],
    });
    type("Tên loại đơn", "Tên A");
    await wait(2_100);
    await screen.findByText(new RegExp(`^${builderCopy.saveFailed}`));
    await wait(10_000);
    expect(puts()).toHaveLength(1);
    fireEvent.click(await button(builderCopy.retry));
    await screen.findByText(/^Đã lưu lúc/);
    expect(puts()[1]).toMatchObject({ revision: 4, name: "Tên A" });
});

it("người khác vừa sửa: báo, dừng tự lưu, giữ chữ đã gõ và không ghi đè", async () => {
    const { puts, router } = await openSaved({
        [`PUT ${putPath}`]: { status: 409, body: { code: "STALE" } },
    });
    type("Tên loại đơn", "Tên của tôi");
    await wait(2_100);
    await screen.findByText(builderCopy.staleTitle);
    expect(
        screen
            .getByRole("link", { name: builderCopy.openLatest })
            .getAttribute("target"),
    ).toBe("_blank");
    type("Tên loại đơn", "Tên của tôi, sửa tiếp");
    await wait(10_000);
    expect(puts()).toHaveLength(1);
    expect(screen.getByLabelText<HTMLInputElement>(/^Tên loại đơn/).value).toBe(
        "Tên của tôi, sửa tiếp",
    );
    // Rời trang vẫn được hỏi, và "Lưu rồi rời đi" không ghi đè bản của người khác.
    void router.navigate("/w/w1/requests");
    const dialog = await screen.findByRole("dialog", {
        name: typeCopy.leaveTitle,
    });
    fireEvent.click(
        within(dialog).getByRole("button", { name: typeCopy.saveAndLeave }),
    );
    await waitFor(() => expect(router.state.blockers.size).toBe(1));
    expect(router.state.location.pathname).toContain(code);
    expect(puts()).toHaveLength(1);
});

const preview = () =>
    within(screen.getByRole("region", { name: builderCopy.previewTitle }));
const fields = () =>
    within(screen.getByRole("list", { name: builderCopy.fieldList }));

it("sửa bên trái thì đơn bên phải đổi theo, bấm bên phải thì mở đúng ô bên trái", async () => {
    await openSaved({}, `${list}/${code}/form`);
    const [first, second] = saved.definition.fields;
    if (!first || !second) throw new Error("template");
    const row = (name: string) =>
        fields().getByRole("button", { name: new RegExp(`^${name}`) });
    expect(row(first.label).getAttribute("aria-expanded")).toBe("true");
    fireEvent.change(fields().getByLabelText(/^Tên ô/), {
        target: { value: "Ngày tăng ca" },
    });
    preview().getByLabelText(/^Ngày tăng ca/);

    fireEvent.focus(preview().getByLabelText(new RegExp(`^${second.label}`)));
    expect(row(second.label).getAttribute("aria-expanded")).toBe("true");
    expect(row("Ngày tăng ca").getAttribute("aria-expanded")).toBe("false");
    expect(
        document.querySelector(`[data-preview="${second.id}"]`)?.className,
    ).toContain("outline-primary");
});

it("thêm, nhân bản, chuyển chỗ và xóa ô bằng nút, focus đi theo", async () => {
    await openSaved({}, `${list}/${code}/form`);
    const names = () =>
        fields()
            .getAllByRole("button")
            .filter((item) => "row" in item.dataset)
            .map((item) => item.querySelector("span span")?.textContent);
    const before = names();
    fireEvent.click(await button(builderCopy.addKind("Số tiền")));
    expect(names()).toEqual([...before, builderCopy.unnamed]);
    expect(document.activeElement?.hasAttribute("data-name")).toBe(true);
    fireEvent.change(document.activeElement as HTMLElement, {
        target: { value: "Chi phí" },
    });
    const at = before.length + 1;
    fireEvent.click(await button(`${builderCopy.up}: ${typeCopy.field(at)}`));
    expect(names().at(-2)).toBe("Chi phí");
    // Vẫn đứng ở nút Lên của chính ô đó.
    expect(document.activeElement?.getAttribute("aria-label")).toBe(
        `${builderCopy.up}: ${typeCopy.field(at - 1)}`,
    );
    fireEvent.click(
        await button(`${builderCopy.duplicate}: ${typeCopy.field(at - 1)}`),
    );
    expect(names().slice(-3, -1)).toEqual(["Chi phí", "Chi phí (bản sao)"]);
    fireEvent.click(await button(`${typeCopy.remove}: ${typeCopy.field(at)}`));
    expect(names()).toHaveLength(at);
    expect(document.activeElement?.hasAttribute("data-row")).toBe(true);
});

it("sửa lựa chọn bằng nhiều dòng thì giữ mã cũ, và ô phụ thuộc hiện khi chọn thử", async () => {
    const definition = {
        fields: [
            {
                id: "how",
                label: "Cách trả",
                kind: "CHOICE",
                required: true,
                options: [
                    { id: "cash", label: "Tiền mặt" },
                    { id: "bank", label: "Chuyển khoản" },
                ],
            },
            {
                id: "account",
                label: "Số tài khoản",
                kind: "TEXT",
                required: true,
                showWhen: { fieldId: "how", optionIds: ["bank"] },
            },
        ],
        steps: [{ kind: "MANAGER", level: 1 }],
    };
    const { puts } = await openSaved(
        { [`GET ${putPath}`]: { body: { ...saved, definition } } },
        `${list}/${code}/form`,
    );
    fields().getByText("Chỉ hỏi khi Cách trả là Chuyển khoản");
    expect(preview().queryByLabelText(/^Số tài khoản/)).toBeNull();
    fireEvent.change(preview().getByLabelText(/^Cách trả/), {
        target: { value: "bank" },
    });
    preview().getByLabelText(/^Số tài khoản/);

    // Chọn một ô đang ẩn thì xem trước nói vì sao và hiện được nó.
    fireEvent.change(preview().getByLabelText(/^Cách trả/), {
        target: { value: "" },
    });
    // Khung đang cuộn ở dưới thì về đầu, nơi có dòng nói đó.
    const pane = preview().getByRole("region");
    pane.scrollTop = 300;
    fireEvent.click(fields().getByRole("button", { name: /^Số tài khoản/ }));
    expect(pane.scrollTop).toBe(0);
    fireEvent.click(await button(builderCopy.reveal));
    preview().getByLabelText(/^Số tài khoản/);

    fireEvent.click(fields().getByRole("button", { name: /^Cách trả/ }));
    fireEvent.change(fields().getByLabelText(/^Các lựa chọn/), {
        target: { value: "Thẻ\nTiền mặt\nChuyển khoản ngân hàng\n" },
    });
    await wait(2_100);
    const [how] = (puts()[0]?.definition as { fields: FormField[] }).fields;
    expect(how?.options?.map(({ label }) => label)).toEqual([
        "Thẻ",
        "Tiền mặt",
        "Chuyển khoản ngân hàng",
    ]);
    expect(how?.options?.slice(1).map(({ id }) => id)).toEqual([
        "cash",
        "bank",
    ]);

    // Hoàn tác trả lại cả danh sách đang hiện trong ô nhập.
    fireEvent.click(await button(typeCopy.undo));
    expect(
        fields().getByLabelText<HTMLTextAreaElement>(/^Các lựa chọn/).value,
    ).toBe("Tiền mặt\nChuyển khoản");
});

it("có góc nhìn Người duyệt với dữ liệu ví dụ, và góc nhìn Điện thoại", async () => {
    await openSaved({}, `${list}/${code}/form`);
    const view = (name: string) =>
        fireEvent.click(preview().getByRole("button", { name }));
    view(builderCopy.view.approver);
    preview().getByText(builderCopy.exampleRequester);
    expect(preview().queryAllByRole("textbox")).toEqual([]);
    expect(preview().queryAllByText("Không có")).toEqual([]);
    view(builderCopy.view.phone);
    expect(preview().getAllByRole("textbox").length).toBeGreaterThan(0);
});

/** Phần dựng của các ô, bỏ mã ngẫu nhiên của mỗi lần dựng. */
const markup = (elements: Iterable<Element>) => {
    const ids: string[] = [];
    return [...elements]
        .map((element) => element.outerHTML)
        .join("\n")
        .replace(/_r_\w+_|«\w+»|:r\w+:/g, (id) => {
            if (!ids.includes(id)) ids.push(id);
            return `#${ids.indexOf(id)}`;
        });
};

it.each(templates.map(({ id, name }) => [name, id]))(
    "xem trước ở góc nhìn Người gửi giống hệt màn hình tạo đơn: %s",
    async (name, id) => {
        const definition = toDefinition(template(id));
        const listed = { code, name, available: true, release: 1 };
        serve({
            [`GET ${api}/request-types`]: { body: [listed] },
            [`GET ${api}/request-types/${code}/form`]: {
                body: { code, name, release: 1, definition },
            },
            [`POST ${api}/request-types/${code}/route`]: { body: [] },
            [`GET ${putPath}`]: { body: { ...saved, name, definition } },
        });
        const choices = definition.fields.filter(({ id: field }) =>
            definition.fields.some(
                ({ showWhen }) => showWhen?.fieldId === field,
            ),
        );
        /** Chọn thử lần lượt từng giá trị làm hiện ô khác, ghi lại form sau mỗi lần. */
        const record = (read: () => string, box: () => ParentNode) => {
            const seen = [read()];
            for (const choice of choices)
                for (const option of choice.options ?? []) {
                    const select = box().querySelector(
                        `select[name="${choice.id}"]`,
                    );
                    fireEvent.change(select as Element, {
                        target: { value: option.id },
                    });
                    seen.push(read());
                }
            return seen;
        };

        open(`/w/w1/requests/new?type=${code}`);
        await button(copy.submit);
        const form = document.querySelector("form");
        if (!form) throw new Error("form");
        // Bỏ câu mô tả ở đầu và hàng nút ở cuối.
        const real = record(
            () =>
                markup(
                    [...form.children]
                        .slice(definition.description ? 1 : 0)
                        .slice(0, -1),
                ),
            () => form,
        );
        cleanup();

        open(`${list}/${code}/form`);
        await screen.findByRole("region", { name: builderCopy.previewTitle });
        const box = screen.getByRole("region", {
            name: builderCopy.previewTitle,
        });
        const shown = record(
            () =>
                markup(
                    [...box.querySelectorAll("[data-preview]")].flatMap(
                        (wrapper) => [...wrapper.children],
                    ),
                ),
            () => box,
        );
        expect(real[0]).toContain(definition.fields[0]?.label);
        expect(shown).toEqual(real);
    },
);

const running = {
    code,
    name: "Đăng ký làm thêm giờ",
    release: 3,
    definition: saved.definition,
};
const released = {
    [`GET ${putPath}`]: { body: { ...saved, release: 3 } },
    [`GET ${api}/request-types/${code}/form`]: { body: running },
};

it("tab Kiểm tra và phát hành: tóm tắt thay đổi, và không phát hành bản y hệt", async () => {
    await openSaved(released, `${list}/${code}/publish`);
    await screen.findByText(builderCopy.noChanges);
    screen.getByText(builderCopy.current(3));
    expect((await button(typeCopy.publish)).hasAttribute("disabled")).toBe(
        true,
    );
    tab("form");
    fireEvent.click(await button(builderCopy.addKind("Số tiền")));
    fireEvent.change(document.activeElement as HTMLElement, {
        target: { value: "Mức độ gấp" },
    });
    tab("publish");
    await screen.findByText("Thêm ô Mức độ gấp");
    expect((await button(typeCopy.publish)).hasAttribute("disabled")).toBe(
        false,
    );
});

it("bấm một việc cần sửa thì tới đúng ô, có nói rõ lỗi", async () => {
    await openSaved(released, `${list}/${code}/form`);
    fireEvent.click(await button(builderCopy.addKind("Số tiền")));
    // Chưa xem tab kiểm tra thì chưa báo lỗi trên ô.
    const at = saved.definition.fields.length + 1;
    const text = typeCopy.problems.fieldLabel(at);
    expect(screen.queryByText(text)).toBeNull();
    screen.getByLabelText(builderCopy.toFix(1));
    fireEvent.click(
        fields().getByRole("button", {
            name: new RegExp(`^${saved.definition.fields[0]?.label}`),
        }),
    );
    fireEvent.click(await button(builderCopy.review));
    fireEvent.click(await screen.findByRole("link", { name: text }));
    const opened = await screen.findByRole("group", {
        name: typeCopy.field(at),
    });
    within(opened).getByText(text);
    expect(document.activeElement).toBe(
        within(opened).getByLabelText(/^Tên ô/),
    );
});

it("tìm, lọc và nhân bản ở trang Loại đơn, thư viện mẫu nằm ở trang riêng", async () => {
    const row = (change: object) => ({ ...saved, definition: null, ...change });
    const server = serve({
        [`GET ${types}`]: {
            body: [
                row({
                    name: "Mua hàng",
                    category: "Tài chính",
                    release: 2,
                    changed: false,
                    running: 7,
                    publishedAt: "2026-12-27T02:00:00Z",
                    publishedBy: "Quản trị B",
                }),
                row({ code: "c2", name: "Đi muộn", running: 0 }),
                // Backend cũ chưa trả các cột mới.
                row({ code: "c3", name: "Khác", category: null, release: 1 }),
            ],
        },
        [`PUT ${types}/c2/archived`]: { status: 204 },
    });
    const router = open(list);
    await screen.findByRole("link", { name: "Mua hàng" });
    const names = () =>
        within(screen.getByRole("table"))
            .getAllByRole("link")
            .map(({ textContent }) => textContent);
    screen.getByText("7");
    screen.getByText(/27\/12\/2026.*Quản trị B$/);
    expect(screen.queryByText(typeCopy.templates)).toBeNull();

    type(builderCopy.find, "mua hang");
    expect(names()).toEqual(["Mua hàng"]);
    type(builderCopy.find, "");
    type(typeCopy.status, "draft");
    expect(names()).toEqual(["Đi muộn"]);
    type(typeCopy.status, "");
    type(typeCopy.category, "=");
    expect(names()).toEqual(["Khác"]);
    screen.getByText(builderCopy.count(1, 3));
    type(typeCopy.category, "");

    // jsdom không mở popover, nhưng các nút trong đó vẫn nằm trong trang.
    const menu = (name: string, action: string) =>
        fireEvent.click(
            within(
                screen.getByRole("row", { name: new RegExp(`^${name}`) }),
            ).getByText(action),
        );
    menu("Đi muộn", typeCopy.archive);
    const dialog = await screen.findByRole("dialog", {
        name: typeCopy.archiveTitle("Đi muộn"),
    });
    fireEvent.click(
        within(dialog).getByRole("button", { name: typeCopy.archive }),
    );
    await screen.findByText(typeCopy.archivedDone);
    expect(server.sent("PUT", `${types}/c2/archived`)).toEqual([
        { archived: true },
    ]);

    menu("Mua hàng", builderCopy.copyType);
    await button(typeCopy.save);
    expect(router.state.location.pathname).toBe(`${list}/new/form`);
    screen.getByRole("heading", {
        name: "Đăng ký làm thêm giờ (bản sao)",
        level: 1,
    });
    fireEvent.click(await button(typeCopy.save));
    await waitFor(() =>
        expect(server.sent("POST", types)).toMatchObject([
            {
                name: "Đăng ký làm thêm giờ (bản sao)",
                definition: saved.definition,
            },
        ]),
    );
});
