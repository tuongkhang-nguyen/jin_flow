import {
    cleanup,
    configure,
    fireEvent,
    render,
    screen,
    within,
} from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { appRoutes } from "@/app/routes";
import { permissionsOf } from "../session/fixtures";
import type { Role } from "../session/session";
import { builderCopy } from "./builderCopy";
import { copy } from "./copy";
import { formCopy, typeCopy } from "./formCopy";
import {
    asked,
    stops,
    changes,
    decidingFields,
    describeCondition,
    draftAnswers,
    endKey,
    formatAnswer,
    measured,
    parseField,
    typedAnswers,
    type FormDefinition,
    type FormField,
    type FormStep,
} from "./forms";
import {
    flowProblems,
    isFork,
    newCheck,
    newDeadline,
    newInform,
    newStep,
    numberNodes,
    type BranchDraft,
    type CheckDraft,
    type NodeDraft,
} from "./flowDraft";
import { template, templates } from "./templates";
import { fromDefinition, problems, toDefinition } from "./typeDraft";

configure({ asyncUtilTimeout: 2_000 });

const api = "/api/workspaces/w1";
const code = "11111111-1111-4111-8111-111111111111";
type Reply = { status?: number; body?: unknown };
const known = { positions: ["p1"], departments: ["d1"] };

const field = (change: Partial<FormField>): FormField => ({
    id: "f",
    label: "Số giờ",
    kind: "NUMBER",
    required: true,
    unit: "giờ",
    ...change,
});
const definition: FormDefinition = {
    fields: [
        field({ id: "hours" }),
        field({ id: "note", label: "Nội dung", kind: "LONG_TEXT", unit: null }),
    ],
    steps: [
        { kind: "MANAGER", level: 1 },
        {
            kind: "MANAGER",
            level: 2,
            mode: "ANY",
            others: [{ kind: "POSITION", positionId: "p2" }],
            condition: { fieldId: "hours", atLeast: 4 },
        },
    ],
};

/** Tên, số lượng, đơn giá và thành tiền tự tính, có cộng tổng. */
const items: FormField = {
    id: "items",
    label: "Mặt hàng",
    kind: "TABLE",
    required: true,
    totalOf: "sum",
    columns: [
        { id: "what", label: "Tên", kind: "TEXT", required: true },
        { id: "count", label: "Số lượng", kind: "NUMBER", required: true },
        { id: "price", label: "Đơn giá", kind: "MONEY", required: true },
        {
            id: "sum",
            label: "Thành tiền",
            kind: "MONEY",
            required: false,
            factors: ["count", "price"],
        },
    ],
};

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
        [`GET ${api}/request-types`]: {
            body: [{ code, name: "Làm thêm giờ", available: true }],
        },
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
    const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
    render(<RouterProvider router={router} />);
}

const button = (name: string | RegExp) => screen.findByRole("button", { name });
/** Chuyển sang một tab của trang soạn loại đơn. */
const tab = (name: keyof typeof builderCopy.tab) =>
    fireEvent.click(
        screen.getByRole("link", {
            name: new RegExp(`^${builderCopy.tab[name]}`),
        }),
    );
const startFrom = async (name: string) => {
    fireEvent.click(await button(builderCopy.newType));
    fireEvent.click(await screen.findByRole("link", { name }));
};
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

it("reads numbers, amounts and periods the Vietnamese way", () => {
    const number = (text: string) => parseField(field({}), { f: text }).value;
    expect([number("4,5"), number("4.5"), number("0")]).toEqual([
        "4.5",
        "4.5",
        "0",
    ]);
    // Có thể là một nghìn hoặc một, nên phải hỏi lại.
    expect(number("1.000")).toBeUndefined();
    expect(number("-1")).toBeUndefined();
    const money = (text: string) =>
        parseField(field({ kind: "MONEY" }), { f: text }).value;
    expect([money("1.500.000"), money("1500000")]).toEqual([
        "1500000",
        "1500000",
    ]);
    expect(money("1,5")).toBeUndefined();
    const period = (from: string, to: string) =>
        parseField(field({ kind: "PERIOD" }), { f: from, [endKey("f")]: to });
    expect(period("31/12/2026", "01/01/2027").value).toBe(
        "2026-12-31/2027-01-01",
    );
    expect(period("02/01/2027", "01/01/2027").error).toBe(formCopy.orderError);
    expect(period("01/01/2027", "02/01/2028").error).toBe(formCopy.lengthError);
    expect(
        parseField(field({ kind: "CHOICE", options: [] }), { f: "gone" }).error,
    ).toBeTruthy();
});

it("restores a draft exactly as it was typed", () => {
    const fields = [
        field({ id: "n" }),
        field({ id: "m", kind: "MONEY" }),
        field({ id: "d", kind: "DATE" }),
        field({ id: "p", kind: "PERIOD" }),
        field({ id: "bad" }),
    ];
    const typed = {
        n: "4,5",
        m: "1.500.000",
        d: "12/01/2027",
        p: "",
        [endKey("p")]: "13/01/2027",
        bad: "chưa rõ",
    };
    expect(typedAnswers(fields, draftAnswers(fields, typed))).toEqual(typed);
});

it("reads a table row by row and works out products and the total", () => {
    const parse = (rows: unknown, table = items) =>
        parseField(table, { items: JSON.stringify(rows) });
    const chair = { what: "Ghế", count: "1,5", price: "33.333" };
    // Dòng trống bị bỏ qua, nửa đồng được làm tròn lên, số tự gõ vào ô tự tính không được dùng.
    const { value } = parse([chair, { what: " " }, { ...chair, sum: "1" }]);
    const sent = { what: "Ghế", count: "1.5", price: "33333", sum: "50000" };
    expect(JSON.parse(value ?? "")).toEqual([sent, sent]);
    expect(formatAnswer(items, value)).toBe("2 dòng, tổng 100.000 đồng");
    expect(parse([{}, { ...chair, count: "" }])).toEqual({
        error: "Dòng 2: nhập số lượng.",
        at: "items:1:count",
    });
    expect(parse([])).toEqual({ error: formCopy.noRows, at: "items:0:what" });
    expect(parse([{}], { ...items, required: false })).toEqual({});
    expect(parseField(items, { items: "hỏng" }).error).toBe(formCopy.noRows);
    const large = { what: "Nhà", count: "1", price: "600.000.000.000" };
    expect(parse([large]).value).toBeTruthy();
    expect(parse([large, large]).error).toBe(formCopy.tooMuch);
    expect(parse([{ ...large, count: "2" }]).error).toContain("Dòng 1: ");

    // Bản nháp giữ cả dòng chưa xong, và mở lại đúng như đã gõ.
    const typed = JSON.stringify([{ count: "hai", price: "1.500.000" }, {}]);
    const draft = draftAnswers([items], { items: typed });
    expect(draft.items).toBe('[{"count":"hai","price":"1500000"}]');
    expect(typedAnswers([items], draft).items).toBe(
        '[{"count":"hai","price":"1.500.000"}]',
    );
    expect(draftAnswers([items], { items: "[{}]" })).toEqual({});

    const definition = { fields: [items], steps: [] };
    expect(
        describeCondition(definition, { fieldId: "items", atLeast: 5_000_000 }),
    ).toBe("Khi tổng thành tiền của mặt hàng từ 5.000.000 đồng trở lên");
    const rows = (...prices: string[]) => ({
        items: JSON.stringify(prices.map((sum) => ({ sum }))),
    });
    expect(changes(definition, rows("5"), rows("5", "7"))).toBe(
        "Mặt hàng: 1 dòng, tổng 5 đồng → 2 dòng, tổng 12 đồng",
    );
    expect(changes(definition, rows("5", "7"), rows("6", "6"))).toBe(
        "Mặt hàng",
    );
});

it("names what is wrong with a table before publishing", () => {
    const start = template("purchase");
    const [table, ...others] = start.fields;
    const texts = typeCopy.problems;
    const columns = table?.columns ?? [];
    const [name, count, price, sum] = columns;
    if (!table || !name || !count || !price || !sum)
        throw new Error("template");
    const check = (change: Partial<FormField>) =>
        problems(
            { ...start, fields: [{ ...table, ...change }, ...others] },
            known,
        );
    const only = (...left: FormField[]) => {
        const found = check({ columns: left });
        return found.filter((text) => text.startsWith("Ô"));
    };
    expect(only()).toEqual([texts.columns(1)]);
    expect(only(name, { ...count, label: name.label })).toEqual([
        texts.columns(1),
    ]);
    expect(only(name, price, sum)).toEqual([texts.product(1)]);
    expect(only(sum)).toEqual([texts.columns(1), texts.product(1)]);
    expect(only({ ...name, kind: "CHOICE" })).toEqual([texts.options(1)]);
    // Không còn tổng thì các nhánh theo số tiền mất căn cứ.
    expect(check({ totalOf: null })).toHaveLength(2);
    expect(check({ required: false })).toHaveLength(2);
    expect(
        problems(
            {
                ...start,
                fields: [
                    ...start.fields,
                    ...["A", "B", "C"].map((label) => ({
                        ...table,
                        id: label,
                        label,
                    })),
                ],
            },
            known,
        ),
    ).toEqual([texts.tables(3)]);

    // Phần thừa của kiểu cũ không được lưu.
    const saved = toDefinition({
        ...start,
        fields: [
            { ...table, columns: [name, price, sum], totalOf: "gone" },
            { ...table, id: "b", kind: "TEXT" },
        ],
    }).fields;
    expect(saved[0]).not.toHaveProperty("totalOf");
    expect(saved[0]?.columns?.[2]?.factors).toEqual([price.id]);
    expect(saved[1]).not.toHaveProperty("columns");
});

it("asks for a field only after its option, and keeps it out of the route", () => {
    const start = template("payment");
    const { fields } = start;
    const texts = typeCopy.problems;
    const how = fields.find(({ kind }) => kind === "CHOICE");
    const account = fields.find(({ showWhen }) => showWhen);
    const [bank, cash] = how?.options ?? [];
    if (!how || !account || !bank || !cash) throw new Error("template");
    expect(asked(fields, { [how.id]: bank.id })).toContain(account);
    expect(asked(fields, { [how.id]: cash.id })).not.toContain(account);
    expect(asked(fields, {})).not.toContain(account);

    const check = (change: (field: FormField) => Partial<FormField>) =>
        problems(
            {
                ...start,
                fields: fields.map((item) => ({ ...item, ...change(item) })),
            },
            known,
        );
    const index = fields.indexOf(account) + 1;
    const broken = [texts.showWhen(index)];
    const showWhen = { fieldId: how.id, optionIds: [] };
    expect(check((item) => (item === account ? { showWhen } : {}))).toEqual(
        broken,
    );
    // Ô quyết định đổi kiểu, hoặc chính nó cũng bị ẩn.
    expect(check((item) => (item === how ? { kind: "TEXT" } : {}))).toEqual(
        broken,
    );
    // Một ô có thể bị ẩn thì không quyết định được tuyến duyệt.
    const table = fields.find(({ kind }) => kind === "TABLE");
    const hidden = { fieldId: how.id, optionIds: [bank.id] };
    expect(
        check((item) => (item === table ? { showWhen: hidden } : {})),
    ).toHaveLength(2);
});

it("groups request types by line of work and finds them without accents", async () => {
    const listed = [
        ["Đề nghị thanh toán", "Tài chính"],
        ["Mua hàng", "Mua sắm"],
        ["Cấp thẻ xe", null],
    ].map(([name, category], index) => ({
        code: `c${index}`,
        name,
        category,
        description: index ? null : "Trả tiền cho đối tác",
        available: true,
    }));
    const more = Array.from({ length: 6 }, (_, index) => ({
        code: `m${index}`,
        name: `Loại ${index}`,
        category: "Tài chính",
        available: true,
    }));
    serve({ [`GET ${api}/request-types`]: { body: [...listed, ...more] } });
    open("/w/w1/requests/new");
    const names = async () =>
        within(await screen.findByRole("region", { name: typeCopy.title }))
            .getAllByRole("heading")
            .map(({ textContent }) => textContent);
    // Loại chưa xếp nhóm nằm cuối.
    expect(await names()).toEqual([
        "Mua sắm",
        "Nhân sự",
        "Tài chính",
        formCopy.otherCategory,
    ]);
    type(formCopy.findType, "doi tac");
    expect(await names()).toEqual(["Tài chính"]);
    expect(
        screen
            .getByRole("link", { name: "Đề nghị thanh toán" })
            .getAttribute("href"),
    ).toBe("/w/w1/requests/new?type=c0");
    type(formCopy.findType, "không có");
    expect(screen.getByText(formCopy.noType)).toBeTruthy();
});

it("hides a field until it is needed and never sends what it held", async () => {
    const formPath = `${api}/request-types/${code}`;
    const server = serve({
        [`GET ${formPath}/form`]: {
            body: {
                code,
                name: "Thanh toán",
                release: 1,
                definition: {
                    description: "Trả tiền cho đối tác",
                    fields: [
                        {
                            id: "how",
                            label: "Cách trả",
                            kind: "CHOICE",
                            required: true,
                            options: [
                                { id: "bank", label: "Chuyển khoản" },
                                { id: "cash", label: "Tiền mặt" },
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
                    steps: [
                        { kind: "MANAGER", level: 1, name: "Xem chứng từ" },
                    ],
                },
            },
        },
        [`POST ${formPath}/route`]: {
            body: [
                {
                    applies: true,
                    ready: true,
                    approvers: [{ approver: "Quản lý B" }],
                },
            ],
        },
        [`POST ${api}/form-requests`]: { status: 201, body: { id: "r1" } },
    });
    open(`/w/w1/requests/new?type=${code}`);
    await screen.findByText(/Xem chứng từ · Quản lý trực tiếp/);
    expect(screen.getByText("Trả tiền cho đối tác")).toBeTruthy();
    expect(screen.queryByLabelText(/^Số tài khoản/)).toBeNull();
    type("Cách trả", "bank");
    fireEvent.click(await button(copy.submit));
    expect(await screen.findByText("Nhập số tài khoản.")).toBeTruthy();
    type("Số tài khoản", "0123456789");
    type("Cách trả", "cash");
    expect(screen.queryByLabelText(/^Số tài khoản/)).toBeNull();
    fireEvent.click(await button(copy.submit));
    await vi.waitFor(() =>
        expect(server.sent("POST", `${api}/form-requests`)[0]?.data).toEqual({
            how: "cash",
        }),
    );
});

it("files a type, names a step and makes a field conditional", async () => {
    const types = `${api}/form-types`;
    const server = serve(
        {
            [`GET ${types}`]: { body: [] },
            [`GET ${api}/positions`]: { body: [] },
            [`GET ${api}/departments`]: { body: [] },
            [`POST ${types}`]: { status: 201, body: { code } },
        },
        ["TENANT_ADMIN"],
    );
    open("/w/w1/requests/types");
    await startFrom("Trình ký hợp đồng");
    await button(typeCopy.save);
    fireEvent.click(await button(/^Đối tác/));
    const partner = within(
        screen.getByRole("group", { name: typeCopy.field(2) }),
    );
    const kind = partner.getByLabelText<HTMLSelectElement>(
        new RegExp(`^${typeCopy.showWhen}`),
    );
    fireEvent.change(kind, {
        target: {
            value: within(kind).getByRole<HTMLOptionElement>("option", {
                name: "Tùy theo loại hợp đồng",
            }).value,
        },
    });
    fireEvent.click(partner.getByLabelText("Gia hạn"));
    // Danh sách bên trái nói bằng lời khi nào ô được hỏi.
    screen.getByText("Chỉ hỏi khi Loại hợp đồng là Gia hạn");
    tab("general");
    type(typeCopy.category, "Pháp chế");
    type(typeCopy.about, "Trước khi ký");
    tab("route");
    fireEvent.click(screen.getByRole("button", { name: /^Bước 1/ }));
    type(typeCopy.stepName, "Pháp chế xem");
    expect(
        screen.getByRole("button", { name: /^Bước 1 · Pháp chế xem/ }),
    ).toBeTruthy();
    fireEvent.click(await button(typeCopy.save));
    await screen.findByText(/^Đã lưu lúc/);
    const { definition } = server.sent("POST", types)[0] as {
        definition: FormDefinition;
    };
    const [contract, second] = definition.fields;
    expect(definition).toMatchObject({
        category: "Pháp chế",
        description: "Trước khi ký",
    });
    expect(definition.steps[0]?.name).toBe("Pháp chế xem");
    expect(second?.showWhen).toEqual({
        fieldId: contract?.id,
        optionIds: [contract?.options?.[1]?.id],
    });
});

it("describes conditions and what a revision changed", () => {
    const condition = definition.steps[1]?.condition;
    expect(condition && describeCondition(definition, condition)).toBe(
        "Khi số giờ từ 4 giờ trở lên",
    );
    expect(
        changes(
            definition,
            { hours: "8", note: "a" },
            { hours: "2.5", note: "b" },
        ),
    ).toBe("Số giờ: 8 giờ → 2,5 giờ; Nội dung");
});

it("saves every template in the shape the backend reads", async () => {
    // Backend đọc chính tệp này trong TemplatesTest. Đổi mẫu thì chạy lại với -u.
    const ids = new Map<string, string>();
    const saved = JSON.stringify(
        templates.map(({ id }) => ({
            id,
            definition: toDefinition(template(id)),
        })),
        null,
        2,
    ).replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, (id) => {
        const known =
            ids.get(id) ??
            `00000000-0000-4000-8000-${String(ids.size + 1).padStart(12, "0")}`;
        ids.set(id, known);
        return known;
    });
    await expect(`${saved}\n`).toMatchFileSnapshot(
        "../../../../backend/src/test/resources/templates.json",
    );
});

it("names what is missing before a type can be published", () => {
    const start = template("overtime");
    expect(problems(start, known)).toEqual([]);
    // Mẫu nào cũng phát hành được ngay, và lưu rồi mở lại không mất gì.
    expect(new Set(templates.map(({ id }) => id)).size).toBe(templates.length);
    for (const { id, name } of templates) {
        const draft = template(id);
        expect([name, problems(draft, known)]).toEqual([name, []]);
        const saved = toDefinition(draft);
        expect(toDefinition(fromDefinition(name, saved))).toEqual(saved);
    }
    expect(toDefinition(start).steps[1]?.condition?.atLeast).toBe(4);
    const [first, second] = start.steps;
    if (!first || !second || isFork(first) || isFork(second))
        throw new Error("template");
    const texts = typeCopy.problems;
    const check = (change: Partial<typeof start>) =>
        problems({ ...start, ...change }, known);
    expect(check({ name: " " })).toEqual([texts.name]);
    expect(check({ steps: [second] })).toEqual([texts.noSteps]);
    expect(check({ steps: [first, { ...second, atLeast: "0" }] })).toEqual([
        texts.conditionValue(2),
    ]);
    expect(check({ steps: [{ ...first, approver: "POSITION:gone" }] })).toEqual(
        [texts.position(1)],
    );
    const together = (approver: string) =>
        check({ steps: [{ ...first, others: [{ key: "k", approver }] }] });
    expect(together("MANAGER:1")).toEqual([texts.duplicate(1)]);
    expect(together("POSITION:gone")).toEqual([texts.position(1)]);
    expect(together("POSITION:p1")).toEqual([]);
    expect(
        check({
            fields: start.fields.map((item) => ({ ...item, required: false })),
        }),
    ).toEqual([texts.conditionField(2)]);
    expect(check({ fields: [], steps: [first] })).toEqual([texts.noFields]);
    const by = (approver: string) => check({ steps: [{ ...first, approver }] });
    for (const unnamed of ["PERSON:", "HEAD_OF:", "GROUP::"])
        expect(by(unnamed)).toEqual([texts.approver(1)]);
    expect(by("HEAD_OF:gone")).toEqual([texts.department(1)]);
    expect(by("GROUP:d1:gone")).toEqual([texts.position(1)]);
    for (const named of ["PERSON:m1", "HEAD_OF:d1", "GROUP:d1:", "GROUP::p1"])
        expect(by(named)).toEqual([]);
});

it("names what is wrong with a branch, and counts steps across branches", () => {
    const start = template("purchase");
    const [first, fork] = start.steps;
    if (!first || !fork || !isFork(fork)) throw new Error("template");
    const [large, medium, rest] = fork.branches;
    if (!large || !medium || !rest) throw new Error("template");
    const texts = typeCopy.problems;
    const check = (...steps: NodeDraft[]) =>
        flowProblems(steps, measured(start.fields), known).map(
            ({ text }) => text,
        );
    const branch = (change: Partial<BranchDraft>) =>
        check(first, { ...fork, branches: [{ ...large, ...change }, rest] });
    const having = (change: Partial<CheckDraft>) =>
        branch({ name: "A", checks: [newCheck(change)] });

    // Bước đầu luôn cần, nên nhánh còn lại được phép trống. Bỏ bước đầu thì không.
    expect(check(fork)).toEqual([texts.noSteps]);
    expect(
        check({
            ...fork,
            branches: [large, medium, { ...rest, steps: [newStep()] }],
        }),
    ).toEqual([]);
    expect(branch({ name: " " })).toEqual([
        texts.branchName(typeCopy.branchName(1)),
    ]);
    expect(
        check(first, {
            ...fork,
            branches: [large, { ...medium, name: large.name }, rest],
        }),
    ).toEqual([texts.branchDuplicate(large.name)]);
    const cost = start.fields[0]?.id ?? "";
    expect(having({})).toEqual([texts.checkField("A")]);
    expect(having({ subject: start.fields[1]?.id })).toEqual([
        texts.checkField("A"),
    ]);
    expect(having({ subject: cost, from: "0" })).toEqual([
        texts.checkValue("A"),
    ]);
    const between = { subject: cost, operator: "BETWEEN" as const };
    expect(having({ ...between, from: "5", to: "4" })).toEqual([
        texts.checkValue("A"),
    ]);
    expect(having({ ...between, from: "0", to: "4" })).toEqual([]);
    const at = { subject: "DEPARTMENT", operator: "IN" as const };
    expect(having({ ...at, values: [] })).toEqual([texts.checkValue("A")]);
    expect(having({ ...at, values: ["gone"] })).toEqual([texts.checkGone("A")]);
    expect(having({ ...at, values: ["d1"] })).toEqual([]);
    // Bước trong nhánh được đánh số tiếp theo bước ở ngoài.
    expect(branch({ steps: [newStep({ approver: "POSITION:gone" })] })).toEqual(
        [texts.position(2)],
    );
    expect(check(...Array.from({ length: 9 }, () => newStep()), fork)).toEqual([
        texts.tooLong(10),
    ]);
});

it("keeps every part of a branching route when it is saved and opened again", () => {
    const { fields, steps } = toDefinition(template("purchase"));
    const cost = fields[0]?.id;
    const built: FormStep[] = [
        ...steps,
        { kind: "PERSON", memberId: "m1" },
        {
            kind: "GROUP",
            departmentId: "d1",
            positionId: null,
            deadline: {
                amount: 2,
                unit: "DAYS",
                remindBefore: null,
                escalate: false,
            },
        },
        {
            informs: [
                { kind: "PERSON", memberId: "m2" },
                { kind: "GROUP", departmentId: null, positionId: "p1" },
            ],
        },
        {
            branches: [
                {
                    name: "Kho",
                    when: {
                        match: "ANY",
                        checks: [
                            {
                                subject: "DEPARTMENT",
                                operator: "NOT_IN",
                                values: ["d1"],
                            },
                            {
                                subject: "FIELD",
                                fieldId: cost,
                                operator: "BETWEEN",
                                from: 0,
                                to: 5,
                                values: null,
                            },
                        ],
                    },
                    steps: [{ kind: "HEAD_OF", departmentId: "d1" }],
                },
                { name: "Còn lại", when: null, steps: [] },
            ],
        },
    ];
    const again = toDefinition(fromDefinition("Mua", { fields, steps: built }));
    expect(again.steps).toMatchObject(built);
    expect(
        stops(again.steps).map(({ step, branches }) => [
            step.kind ?? step.informs?.length,
            branches.length,
        ]),
    ).toEqual([
        ["MANAGER", 0],
        ["DEPARTMENT_HEAD", 1],
        ["MANAGER", 1],
        ["DEPARTMENT_HEAD", 1],
        ["PERSON", 0],
        ["GROUP", 0],
        [2, 0],
        ["HEAD_OF", 1],
    ]);
    expect(new Set(decidingFields(again.steps))).toEqual(new Set([cost]));
});

it("reopens a threshold above a thousand in a form it can read back", () => {
    const fields = [field({ id: "n" }), field({ id: "m", kind: "MONEY" })];
    const steps: FormStep[] = [
        { kind: "MANAGER", level: 1 },
        ...["n", "m"].map((fieldId): FormStep => ({
            kind: "MANAGER",
            level: 1,
            condition: { fieldId, atLeast: 1500 },
        })),
    ];
    const again = fromDefinition("Mua", { fields, steps });
    expect(toDefinition(again).steps).toMatchObject(steps);
    expect(
        flowProblems(again.steps, fields, { positions: [], departments: [] }),
    ).toEqual([]);
});

it("sends a configured request with the release that was shown", async () => {
    const formPath = `${api}/request-types/${code}`;
    const server = serve({
        [`GET ${formPath}/form`]: [
            { body: { code, name: "Làm thêm giờ", release: 1, definition } },
            { body: { code, name: "Làm thêm giờ", release: 2, definition } },
        ],
        [`POST ${formPath}/route`]: {
            body: [
                {
                    applies: true,
                    ready: true,
                    approvers: [{ approver: "Quản lý B", position: null }],
                },
                {
                    applies: null,
                    ready: true,
                    approvers: [
                        { approver: "Giám đốc C", position: null },
                        { approver: null, position: "Kế toán trưởng" },
                    ],
                },
            ],
        },
        [`POST ${api}/form-requests`]: [
            { status: 409, body: { code: "FORM_CHANGED" } },
            { status: 201, body: { id: "r1" } },
        ],
    });
    open("/w/w1/requests/new");
    fireEvent.click(await screen.findByRole("link", { name: "Làm thêm giờ" }));
    await screen.findByText("Giám đốc C hoặc Chưa có người duyệt");
    expect(
        screen.getByText(
            /Quản lý cấp 2, Kế toán trưởng · Một người đồng ý là đủ/,
        ),
    ).toBeTruthy();
    // Một người là đủ, nên thiếu người kia không chặn việc gửi.
    expect(screen.queryByText(copy.routeMissingTitle)).toBeNull();
    expect(screen.getByText(/Khi số giờ từ 4 giờ trở lên/)).toBeTruthy();
    fireEvent.click(await button(copy.submit));
    expect(await screen.findByText("Nhập số giờ.")).toBeTruthy();
    expect(server.sent("POST", `${api}/form-requests`)).toEqual([]);
    type("Số giờ", "4,5");
    type("Nội dung", "Chốt sổ");
    fireEvent.click(await button(copy.submit));
    await screen.findByText(/Form đã chuyển sang bản mới/);
    // Nội dung đã nhập còn nguyên và được gửi theo bản mới.
    await vi.waitFor(async () => {
        fireEvent.click(await button(copy.submit));
        expect(
            server.sent("POST", `${api}/form-requests`).at(-1)?.release,
        ).toBe(2);
    });
    const [first, last] = [
        server.sent("POST", `${api}/form-requests`)[0],
        server.sent("POST", `${api}/form-requests`).at(-1),
    ];
    expect(first).toMatchObject({
        requestType: code,
        release: 1,
        data: { hours: "4.5", note: "Chốt sổ" },
    });
    expect(last).toMatchObject({ key: first?.key, data: first?.data });
});

it("fills in a table row by row and sends its total for the route", async () => {
    const formPath = `${api}/request-types/${code}`;
    const definition = {
        fields: [items],
        steps: [
            { kind: "MANAGER", level: 1 },
            {
                kind: "MANAGER",
                level: 2,
                condition: { fieldId: "items", atLeast: 1000 },
            },
        ],
    };
    const server = serve({
        [`GET ${formPath}/form`]: {
            body: { code, name: "Mua hàng", release: 1, definition },
        },
        [`POST ${formPath}/route`]: {
            body: [true, null].map((applies) => ({
                applies,
                ready: true,
                approvers: [{ approver: "Quản lý B", position: null }],
            })),
        },
        [`POST ${api}/form-requests`]: { status: 201, body: { id: "r1" } },
    });
    open(`/w/w1/requests/new?type=${code}`);
    const cell = (column: string, row: number) =>
        screen.getByLabelText<HTMLInputElement>(formCopy.cell(column, row));
    const fill = (row: number, values: Record<string, string>) => {
        for (const [column, value] of Object.entries(values))
            fireEvent.change(cell(column, row), { target: { value } });
    };
    const send = async () => fireEvent.click(await button(copy.submit));
    await send();
    expect(await screen.findByText(formCopy.noRows)).toBeTruthy();
    expect(document.activeElement).toBe(cell("Tên", 1));

    fill(1, { Tên: "Ghế", "Số lượng": "2", "Đơn giá": "1.500" });
    expect(cell("Thành tiền", 1).textContent).toBe("3.000 đồng");
    fireEvent.click(await button(formCopy.addRow));
    expect(document.activeElement).toBe(cell("Tên", 2));
    fill(2, { Tên: "Bàn", "Đơn giá": "4.000" });
    await send();
    expect(await screen.findByText("Dòng 2: nhập số lượng.")).toBeTruthy();
    expect(document.activeElement).toBe(cell("Số lượng", 2));
    expect(cell("Số lượng", 2).getAttribute("aria-invalid")).toBe("true");
    expect(cell("Số lượng", 1).hasAttribute("aria-invalid")).toBe(false);

    fill(2, { "Số lượng": "0,5" });
    expect(screen.getByText("5.000 đồng")).toBeTruthy();
    fireEvent.click(await button(formCopy.removeRow(1)));
    expect(cell("Tên", 1).value).toBe("Bàn");
    await send();
    await vi.waitFor(() =>
        expect(server.sent("POST", `${api}/form-requests`)).toHaveLength(1),
    );
    const { data } = server.sent("POST", `${api}/form-requests`)[0] as {
        data: Record<string, string>;
    };
    const sent = [{ what: "Bàn", count: "0.5", price: "4000", sum: "2000" }];
    expect(JSON.parse(data.items ?? "")).toEqual(sent);
});

it("lets an administrator put a table in a form", async () => {
    const types = `${api}/form-types`;
    const server = serve(
        {
            [`GET ${types}`]: { body: [] },
            [`GET ${api}/positions`]: { body: [] },
            [`GET ${api}/departments`]: { body: [] },
            [`POST ${types}`]: { status: 201, body: { code } },
        },
        ["TENANT_ADMIN"],
    );
    open("/w/w1/requests/types");
    fireEvent.click(await button(builderCopy.newType));
    fireEvent.click(await button(typeCopy.blank));
    await button(typeCopy.save);
    type(typeCopy.name, "Mua hàng");
    tab("form");
    type(typeCopy.fieldLabel, "Mặt hàng");
    type(typeCopy.fieldKind, "TABLE");
    const column = (index: number) =>
        within(
            screen.getByRole("group", {
                name: typeCopy.columnOf(
                    typeCopy.field(1),
                    typeCopy.column(index),
                ),
            }),
        );
    // Bảng mới có sẵn các cột hay dùng, thêm được cột tự tính khác.
    expect(column(4).getByLabelText(/^Với cột số tiền/)).toBeTruthy();
    fireEvent.click(await button(typeCopy.addColumn));
    fireEvent.change(column(5).getByLabelText(/^Tên cột/), {
        target: { value: "Thuế" },
    });
    fireEvent.change(column(5).getByLabelText(/^Kiểu cột/), {
        target: { value: "PRODUCT" },
    });
    fireEvent.click(column(1).getByText(typeCopy.remove));
    tab("route");
    // Tổng của bảng dùng được làm điều kiện.
    fireEvent.click(screen.getByRole("button", { name: /^Bước 1/ }));
    fireEvent.change(screen.getByLabelText(/^Khi nào cần bước này/), {
        target: {
            value: within(
                screen.getByLabelText(/^Khi nào cần bước này/),
            ).getByRole<HTMLOptionElement>("option", {
                name: "Tùy theo tổng thành tiền của mặt hàng",
            }).value,
        },
    });
    fireEvent.click(await button(typeCopy.save));
    await screen.findByText(/^Đã lưu lúc/);
    const { definition } = server.sent("POST", types)[0] as {
        definition: FormDefinition;
    };
    const [table] = definition.fields;
    const [count, price, sum, tax] = table?.columns ?? [];
    expect(table?.columns).toHaveLength(4);
    expect([count?.kind, price?.kind]).toEqual(["NUMBER", "MONEY"]);
    expect(table?.totalOf).toBe(sum?.id);
    expect(tax).toMatchObject({
        label: "Thuế",
        kind: "MONEY",
        required: false,
        factors: [count?.id, price?.id],
    });
    expect(definition.steps[0]?.condition?.fieldId).toBe(table?.id);
});

it("shows the answers and what changed since the last round", async () => {
    const event = {
        kind: "SUBMITTED",
        level: 1,
        actor: "Nhân viên A",
        related: null,
        reason: null,
        occurredAt: "2026-12-25T01:30:00Z",
    };
    serve({
        [`GET ${api}/requests/r1`]: {
            body: {
                request: {
                    id: "r1",
                    requestType: code,
                    number: 3,
                    status: "PENDING",
                    version: 3,
                    requester: "Nhân viên A",
                    round: 2,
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
                    canDecide: true,
                    canWithdraw: false,
                    canResubmit: false,
                    events: [
                        { ...event, round: 1 },
                        { ...event, round: 2 },
                    ],
                },
                periods: [],
                leave: null,
                form: {
                    release: 1,
                    definition: {
                        ...definition,
                        fields: [...definition.fields, items],
                    },
                    rounds: [
                        { hours: "8", note: "Chốt sổ" },
                        {
                            hours: "2",
                            note: "Chốt sổ",
                            items: '[{"what":"Ghế","count":"2","price":"1500","sum":"3000"}]',
                        },
                    ],
                },
            },
        },
    });
    open("/w/w1/requests/r1");
    await screen.findByRole("heading", { name: "Làm thêm giờ #3" });
    expect(screen.getByText("2 giờ")).toBeTruthy();
    expect(screen.getByText(/Số giờ: 8 giờ → 2 giờ/)).toBeTruthy();
    const table = within(screen.getByRole("table", { name: "Mặt hàng" }));
    expect(
        table.getAllByRole("cell").map(({ textContent }) => textContent),
    ).toEqual(["Ghế", "2", "1.500 đồng", "3.000 đồng"]);
    fireEvent.click(await button(copy.approve));
    expect(
        within(await screen.findByRole("dialog")).getByText(
            "Nhân viên A · Số giờ: 2 giờ · Mặt hàng: 1 dòng, tổng 3.000 đồng",
        ),
    ).toBeTruthy();
});

it("lets an administrator build a type from the template, and members not at all", async () => {
    const types = `${api}/form-types`;
    const server = serve(
        {
            [`GET ${types}`]: { body: [] },
            [`GET ${api}/positions`]: {
                body: [{ id: "p1", name: "Giám đốc" }],
            },
            [`GET ${api}/departments`]: { body: [] },
            [`POST ${types}`]: { status: 201, body: { code } },
            [`PUT ${types}/${code}`]: { body: { revision: 2 } },
            [`POST ${types}/${code}/publish`]: [
                { status: 409, body: { code: "FORM_STEPS_REQUIRED" } },
                { status: 204 },
            ],
        },
        ["TENANT_ADMIN"],
    );
    open("/w/w1/requests/types");
    expect(screen.queryByRole("link", { name: copy.admin })).toBeNull();
    await startFrom("Đăng ký làm thêm giờ");
    fireEvent.click(await button(typeCopy.save));
    await screen.findByText(/^Đã lưu lúc/);
    expect(server.sent("POST", types)[0]?.name).toBe("Đăng ký làm thêm giờ");

    tab("route");
    fireEvent.click(screen.getByRole("button", { name: /^Bước 2/ }));
    const second = screen.getByRole("group", { name: typeCopy.step(2) });
    fireEvent.change(within(second).getByLabelText(/^Người duyệt(?! cùng)/), {
        target: { value: "POSITION:p1" },
    });
    fireEvent.change(within(second).getByLabelText(/^Từ mức/), {
        target: { value: "" },
    });
    fireEvent.click(
        within(second).getByRole("button", { name: typeCopy.addOther }),
    );
    fireEvent.change(
        within(second).getByLabelText(new RegExp(`^${typeCopy.mode}`)),
        {
            target: { value: "ANY" },
        },
    );
    const publish = async () => {
        fireEvent.click(await button(typeCopy.publish));
        const dialog = await screen.findByRole("dialog");
        fireEvent.click(
            within(dialog).getByRole("button", { name: typeCopy.publish }),
        );
    };
    fireEvent.click(await button(builderCopy.review));
    expect((await button(typeCopy.publish)).hasAttribute("disabled")).toBe(
        true,
    );
    // Việc cần sửa dẫn tới đúng thẻ, và thẻ nói rõ lỗi.
    fireEvent.click(
        screen.getByRole("link", { name: typeCopy.problems.conditionValue(2) }),
    );
    const again = await screen.findByRole("group", { name: typeCopy.step(2) });
    within(again).getByText(typeCopy.problems.conditionValue(2));
    expect(screen.getByLabelText(typeCopy.needsFix)).toBeTruthy();
    fireEvent.change(within(again).getByLabelText(/^Từ mức/), {
        target: { value: "4,5" },
    });
    tab("publish");
    await publish();
    await screen.findByText(/^Đơn nào cũng phải qua/);
    await publish();
    await screen.findByText(typeCopy.published);
    // Đã lưu rồi thì lần phát hành thứ hai không lưu lại.
    expect(server.sent("PUT", `${types}/${code}`)).toHaveLength(1);
    expect(server.sent("PUT", `${types}/${code}`)[0]).toMatchObject({
        revision: 1,
        definition: {
            steps: [
                { kind: "MANAGER", level: 1 },
                {
                    kind: "POSITION",
                    positionId: "p1",
                    mode: "ANY",
                    others: [{ kind: "DEPARTMENT_HEAD" }],
                    condition: { atLeast: 4.5 },
                },
            ],
        },
    });
    expect(server.sent("POST", `${types}/${code}/publish`)).toEqual([
        { revision: 2 },
        { revision: 2 },
    ]);

    cleanup();
    serve({
        [`GET ${api}/requests/inbox?page=1`]: {
            body: { items: [], page: 1, pageSize: 50, total: 0 },
        },
    });
    open("/w/w1/requests/types");
    await screen.findByRole("heading", { name: copy.inbox });
    expect(screen.queryByRole("link", { name: typeCopy.title })).toBeNull();
});

it("builds a branch on the diagram, tries it out and undoes it", async () => {
    const types = `${api}/form-types`;
    const server = serve(
        {
            [`GET ${api}/positions`]: { body: [] },
            [`GET ${api}/departments`]: {
                body: [{ id: "d1", name: "Kế toán" }],
            },
            [`GET ${api}/colleagues?query=Nh%C3%A2n`]: {
                body: [
                    {
                        membershipId: "m1",
                        displayName: "Nhân viên A",
                        department: null,
                    },
                ],
            },
            [`POST ${types}/simulation`]: {
                body: [
                    {
                        applies: true,
                        ready: true,
                        approvers: [{ approver: "Quản lý B" }],
                    },
                    {
                        applies: true,
                        ready: true,
                        approvers: ["C", "D", "E", "F", "G"].map(
                            (approver) => ({ approver, department: "Kế toán" }),
                        ),
                    },
                    {
                        applies: false,
                        ready: true,
                        approvers: [{ approver: "Không qua" }],
                    },
                ],
            },
        },
        ["TENANT_ADMIN"],
    );
    open("/w/w1/requests/types/new/route?template=overtime");
    const diagram = await screen.findByRole("region", {
        name: typeCopy.diagram,
    });
    const card = (name: RegExp) =>
        within(diagram).getByRole("button", { name });
    fireEvent.click(card(/^Bước 2/));
    fireEvent.click(
        screen.getByRole("button", {
            name: `${typeCopy.remove}: ${typeCopy.step(2)}`,
        }),
    );
    // jsdom không mở popover, nhưng các nút trong đó vẫn nằm trong trang.
    const forks = within(diagram).getAllByText(typeCopy.insertFork);
    fireEvent.click(forks.at(-1) as HTMLElement);
    expect(screen.getByRole("group", { name: typeCopy.fork(1) })).toBeTruthy();

    fireEvent.click(card(/^Nhánh 1/));
    type("Tên nhánh", "Nhiều giờ");
    const branch = screen.getByRole("group", { name: "Nhánh Nhiều giờ" });
    const inBranch = (label: RegExp, value: string) =>
        fireEvent.change(within(branch).getByLabelText(label), {
            target: { value },
        });
    const hours = within(branch)
        .getAllByRole("option")
        .find(({ textContent }) => textContent === "Số giờ") as
        HTMLOptionElement | undefined;
    inBranch(/^Xét theo/, hours?.value ?? "");
    inBranch(/^Từ/, "4");
    expect(card(/^Nhiều giờ/).textContent).toContain("Số giờ từ 4 giờ");

    fireEvent.click(card(/^Bước 2/));
    const step = screen.getByRole("group", { name: typeCopy.step(2) });
    fireEvent.change(within(step).getByLabelText(/^Người duyệt/), {
        target: { value: "GROUP" },
    });
    fireEvent.change(within(step).getByLabelText(/^Phòng ban/), {
        target: { value: "d1" },
    });
    expect(card(/^Bước 2/).textContent).toContain("Bất kỳ ai ở Kế toán");
    // Nhóm đứng một mình trong bước.
    expect(
        within(step).queryByRole("button", { name: typeCopy.addOther }),
    ).toBeNull();

    const simulate = typeCopy.simulateRun;
    fireEvent.click(await button(simulate));
    await screen.findByText(typeCopy.simulateNoPerson);
    type(typeCopy.simulateFor, "Nhân");
    fireEvent.click(await button("Nhân viên A"));
    type("Số giờ", "5");
    fireEvent.click(await button(simulate));
    await screen.findByText("C hoặc D hoặc E hoặc F và 1 người khác");
    expect(screen.getByText(/Nhánh Nhiều giờ/, { selector: "p" })).toBeTruthy();
    expect(screen.queryByText("Không qua")).toBeNull();
    expect(screen.getByText(typeCopy.simulateReady(2))).toBeTruthy();
    const [sent] = server.sent("POST", `${types}/simulation`);
    expect(sent).toMatchObject({
        memberId: "m1",
        data: { [hours?.value ?? ""]: "5" },
        definition: {
            steps: [
                { kind: "MANAGER" },
                {
                    branches: [
                        {
                            name: "Nhiều giờ",
                            when: {
                                checks: [{ operator: "AT_LEAST", from: 4 }],
                            },
                            steps: [{ kind: "GROUP", departmentId: "d1" }],
                        },
                        { name: typeCopy.otherwise, when: null },
                    ],
                },
            ],
        },
    });
    // Chạy thử không lưu gì.
    expect(server.sent("POST", types)).toEqual([]);

    // Hoàn tác từng lần sửa, và kết quả cũ không còn đứng cạnh sơ đồ mới.
    const undo = await button(typeCopy.undo);
    fireEvent.click(undo);
    await screen.findByText(typeCopy.simulateStale);
    while (!undo.hasAttribute("disabled")) fireEvent.click(undo);
    expect(card(/^Bước 2/).textContent).toContain("Quản lý cấp 2");
    expect(within(diagram).queryByText(typeCopy.fork(1))).toBeNull();
    fireEvent.click(await button(typeCopy.redo));
    expect(within(diagram).queryByText("Bước 2")).toBeNull();
});

it("checks deadlines and informed people before publishing", () => {
    const { problems: texts } = typeCopy;
    const check = (...steps: NodeDraft[]) =>
        flowProblems(steps, [], known).map(({ text }) => text);
    const timed = (change: Partial<ReturnType<typeof newDeadline>>) =>
        check(newStep({ deadline: { ...newDeadline(), ...change } }));
    expect(timed({})).toEqual([]);
    expect(timed({ remind: "" })).toEqual([]);
    expect(timed({ amount: "200", unit: "HOURS" })).toEqual([]);
    for (const wrong of [
        { amount: "" },
        { amount: "0" },
        { amount: "1,5" },
        { amount: "61" },
        { amount: "201", unit: "HOURS" as const },
        { remind: "2" },
        { remind: "x" },
    ])
        expect(timed(wrong)).toEqual([texts.deadline(1)]);

    const inform = (...approvers: string[]) => ({
        ...newInform(),
        informs: approvers.map((approver) => ({ key: approver, approver })),
    });
    const first = newStep();
    // Báo tin không thay cho duyệt, không đánh số như bước và không làm tuyến dài thêm.
    expect(check(inform("MANAGER:1"))).toEqual([texts.noSteps]);
    const last = newStep();
    const told = inform("DEPARTMENT_HEAD");
    expect(numberNodes([first, told, last]).get(last.key)).toBe(2);
    expect(check(...Array.from({ length: 10 }, () => newStep()), told)).toEqual(
        [],
    );
    expect(check(first, inform("PERSON:"))).toEqual([texts.informPeople(1)]);
    expect(check(first, inform("MANAGER:1", "MANAGER:1"))).toEqual([
        texts.informPeople(1),
    ]);
    expect(check(first, inform("GROUP:gone:"))).toEqual([texts.informGone(1)]);
});

it("sets a deadline, tells a department and shows both when tried out", async () => {
    const types = `${api}/form-types`;
    const server = serve(
        {
            [`GET ${api}/positions`]: { body: [] },
            [`GET ${api}/departments`]: {
                body: [{ id: "d1", name: "Kế toán" }],
            },
            [`GET ${api}/colleagues?query=Nh%C3%A2n`]: {
                body: [
                    {
                        membershipId: "m1",
                        displayName: "Nhân viên A",
                        department: null,
                    },
                ],
            },
            [`POST ${types}/simulation`]: {
                body: [
                    {
                        applies: true,
                        ready: true,
                        approvers: [{ approver: "Quản lý B" }],
                    },
                    {
                        applies: true,
                        ready: true,
                        approvers: [
                            { approver: "C, D", department: "Kế toán" },
                        ],
                    },
                ],
            },
        },
        ["TENANT_ADMIN"],
    );
    open("/w/w1/requests/types/new?template=blank");
    await screen.findByLabelText(/^Tên loại đơn/);
    type("Tên loại đơn", "Mua sách");
    tab("form");
    type("Tên ô", "Nội dung");
    tab("route");
    const diagram = await screen.findByRole("region", {
        name: typeCopy.diagram,
    });
    fireEvent.click(within(diagram).getByRole("button", { name: /^Bước 1/ }));
    const step = screen.getByRole("group", { name: typeCopy.step(1) });
    fireEvent.click(within(step).getByLabelText(typeCopy.deadline));
    fireEvent.click(within(step).getByLabelText(typeCopy.escalate));
    const shown = "Hạn 2 ngày làm việc, quá hạn thì chuyển lên cấp trên";
    within(diagram).getByText(shown);
    // Cả nhóm thì không có một quản lý chung để chuyển tới.
    const approver = within(step).getByLabelText(/^Người duyệt(?! cùng)/);
    fireEvent.change(approver, { target: { value: "GROUP" } });
    expect(within(step).queryByLabelText(typeCopy.escalate)).toBeNull();
    within(diagram).getByText("Hạn 2 ngày làm việc");
    fireEvent.change(approver, { target: { value: "MANAGER:1" } });

    const adds = within(diagram).getAllByText(typeCopy.insertInform);
    fireEvent.click(adds.at(-1) as HTMLElement);
    const told = screen.getByRole("group", { name: typeCopy.inform(1) });
    fireEvent.change(within(told).getByLabelText(/^Người được báo/), {
        target: { value: "GROUP" },
    });
    fireEvent.change(within(told).getByLabelText(/^Phòng ban/), {
        target: { value: "d1" },
    });

    type(typeCopy.simulateFor, "Nhân");
    fireEvent.click(await button("Nhân viên A"));
    fireEvent.click(await button(typeCopy.simulateRun));
    await screen.findByText("Báo cho C, D");
    expect(screen.getAllByText(new RegExp(shown))).toHaveLength(2);
    // Báo tin không phải là một bước duyệt.
    screen.getByText(typeCopy.simulateReady(1));
    expect(
        server.sent("POST", `${types}/simulation`)[0]?.definition,
    ).toMatchObject({
        steps: [
            {
                kind: "MANAGER",
                deadline: {
                    amount: 2,
                    unit: "DAYS",
                    remindBefore: 1,
                    escalate: true,
                },
            },
            { informs: [{ kind: "GROUP", departmentId: "d1" }] },
        ],
    });
});
