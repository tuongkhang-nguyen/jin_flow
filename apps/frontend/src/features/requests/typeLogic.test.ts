import { expect, it } from "vitest";
import { isFork, newCheck, newInform, newStep } from "./flowDraft";
import type { FormField } from "./forms";
import {
    linesOf,
    matchLines,
    optionLimits,
    usedLines,
    type Line,
} from "./optionLines";
import { template, templates } from "./templates";
import { describeChanges } from "./typeChanges";
import {
    copyField,
    fromDefinition,
    newField,
    toDefinition,
    type TypeDraft,
} from "./typeDraft";

const start: Line[] = ["Tiền mặt", "Chuyển khoản", "Séc"].map((label, at) => ({
    id: `o${at + 1}`,
    label,
}));
/** Mã của từng dòng sau khi sửa. Dòng mới có mã mới, ghi là "mới". */
const ids = (text: string, before = start, known = start) =>
    matchLines(before, linesOf(text), known).map(({ id }) =>
        known.some((line) => line.id === id) ? id : "mới",
    );

it("giữ mã của lựa chọn khi sửa cả danh sách bằng nhiều dòng", () => {
    expect(ids("Tiền mặt\nChuyển khoản\nSéc")).toEqual(["o1", "o2", "o3"]);
    // Đổi chữ một dòng.
    expect(ids("Tiền mặt\nChuyển khoản ngân hàng\nSéc")).toEqual([
        "o1",
        "o2",
        "o3",
    ]);
    // Thêm ở đầu, ở giữa và ở cuối.
    expect(ids("Thẻ\nTiền mặt\nChuyển khoản\nSéc")).toEqual([
        "mới",
        "o1",
        "o2",
        "o3",
    ]);
    expect(ids("Tiền mặt\nThẻ\nChuyển khoản\nSéc\nVí")).toEqual([
        "o1",
        "mới",
        "o2",
        "o3",
        "mới",
    ]);
    // Bỏ một dòng, đổi thứ tự.
    expect(ids("Tiền mặt\nSéc")).toEqual(["o1", "o3"]);
    expect(ids("Séc\nTiền mặt\nChuyển khoản")).toEqual(["o3", "o1", "o2"]);
    // Dán lại từ Excel: thừa khoảng trắng và dòng trống ở cuối.
    expect(
        usedLines(
            matchLines(start, linesOf("Séc \r\nTiền mặt\r\n"), start),
        ).map(({ id }) => id),
    ).toEqual(["o3", "o1"]);
});

it("vừa thêm vừa đổi chữ trong một lần dán thì mã không nhảy sang dòng khác", () => {
    expect(ids("Thẻ\nTiền mặt\nChuyển khoản ngân hàng\nSéc\n")).toEqual([
        "mới",
        "o1",
        "o2",
        "o3",
        "mới",
    ]);
    expect(ids("Tiền mặt tại quỹ\nThẻ\nChuyển khoản ngân hàng")).toEqual([
        "o1",
        "mới",
        "o2",
    ]);
    // Hai dòng cùng đổi hẳn: không đoán.
    expect(ids("Tiền mặt\nĐỏ\nXanh")).toEqual(["o1", "mới", "mới"]);
});

it("không gán mã cũ cho một danh sách khác hẳn", () => {
    // Đoán bừa thì câu trả lời cũ đổi nghĩa.
    expect(ids("Đỏ\nXanh\nVàng")).toEqual(["mới", "mới", "mới"]);
});

it("nhận ra một dòng bị cắt rồi dán lại, và một dòng gõ lại từ đầu", () => {
    const cut = matchLines(start, linesOf("Tiền mặt\nSéc"), start);
    expect(ids("Tiền mặt\nSéc\nChuyển khoản", cut)).toEqual(["o1", "o3", "o2"]);
    const blank = matchLines(start, linesOf("Tiền mặt\n\nSéc"), start);
    expect(blank.map(({ id }) => id)).toEqual(["o1", "o2", "o3"]);
    expect(usedLines(blank).map(({ id }) => id)).toEqual(["o1", "o3"]);
    expect(ids("Tiền mặt\nThẻ\nSéc", blank)).toEqual(["o1", "o2", "o3"]);
});

it("cắt phần vượt giới hạn của máy chủ, không trùng mã", () => {
    const many = Array.from({ length: 25 }, (_, at) => `Dòng ${at}`);
    const lines = matchLines(start, many, start);
    expect(new Set(lines.map(({ id }) => id)).size).toBe(25);
    expect(usedLines(lines)).toHaveLength(optionLimits.count);
    const [long] = usedLines([{ id: "o1", label: "x".repeat(150) }]);
    expect(long?.label).toHaveLength(optionLimits.length);
});

it("nhân bản một bảng thì mọi mã đều mới mà vẫn tính đúng", () => {
    const table = template("purchase").fields.find(
        ({ kind }) => kind === "TABLE",
    ) as FormField;
    const copied = copyField(table, "Bản sao");
    const all = (field: FormField) => [
        field.id,
        ...(field.columns ?? []).map(({ id }) => id),
    ];
    for (const id of all(copied)) expect(all(table)).not.toContain(id);
    expect(all(copied)).toContain(copied.totalOf);
    const sum = copied.columns?.find(({ factors }) => factors);
    expect(sum?.factors).toHaveLength(2);
    for (const id of sum?.factors ?? []) expect(all(copied)).toContain(id);
});

const directory = {
    positions: [{ id: "p1", name: "Giám đốc" }],
    departments: [{ id: "d1", name: "Kế toán" }],
    people: {},
};
const compare = (before: TypeDraft, after: TypeDraft) =>
    describeChanges(before, after, directory);

it("mẫu lưu rồi mở lại thì không có thay đổi nào", () => {
    for (const { id } of templates) {
        const draft = template(id);
        const saved = JSON.parse(
            JSON.stringify(toDefinition(draft)),
        ) as ReturnType<typeof toDefinition>;
        expect([id, compare(draft, fromDefinition(draft.name, saved))]).toEqual(
            [id, []],
        );
    }
});

it("nói bằng lời những gì đổi trên form", () => {
    const before: TypeDraft = {
        name: "Thanh toán",
        category: "",
        description: "",
        fields: [
            {
                ...newField(),
                id: "how",
                label: "Cách trả",
                kind: "CHOICE",
                options: start,
            },
            { ...newField(), id: "note", label: "Ghi chú" },
            { ...newField(), id: "old", label: "Bỏ đi" },
        ],
        steps: [newStep()],
    };
    const [how, note] = before.fields as [FormField, FormField];
    const urgent = { ...newField(), id: "u", label: "Mức độ gấp" };
    expect(
        compare(before, {
            ...before,
            name: "Đề nghị thanh toán",
            category: "Tài chính",
            fields: [
                {
                    ...how,
                    options: [
                        { id: "o2", label: "Chuyển khoản ngân hàng" },
                        { id: "o3", label: "Séc" },
                        { id: "o4", label: "Thẻ" },
                    ],
                },
                {
                    ...note,
                    label: "Lý do",
                    kind: "LONG_TEXT",
                    required: false,
                    showWhen: { fieldId: "how", optionIds: ["o3"] },
                },
                urgent,
            ],
        }),
    ).toEqual([
        "Đổi tên loại đơn Thanh toán thành Đề nghị thanh toán",
        "Xếp vào nhóm Tài chính",
        "Bỏ ô Bỏ đi",
        "Ô Cách trả: thêm lựa chọn Thẻ",
        "Ô Cách trả: bỏ lựa chọn Tiền mặt",
        "Ô Cách trả: đổi lựa chọn Chuyển khoản thành Chuyển khoản ngân hàng",
        "Đổi tên ô Ghi chú thành Lý do",
        "Ô Lý do đổi từ Chữ ngắn sang Đoạn văn dài",
        "Ô Lý do không còn bắt buộc nhập",
        "Ô Lý do: chỉ hỏi khi Cách trả là Séc",
        "Thêm ô Mức độ gấp",
    ]);
    expect(compare(before, { ...before, fields: [note, how] })).toEqual([
        "Bỏ ô Bỏ đi",
        "Đổi thứ tự các ô",
    ]);
});

it("nói bằng lời những gì đổi trên tuyến duyệt", () => {
    const before = template("purchase");
    const [first, fork] = before.steps;
    if (!first || !fork || isFork(first) || !isFork(fork))
        throw new Error("template");
    const with_ = (...steps: TypeDraft["steps"]) =>
        compare(before, { ...before, steps });
    const director = newStep({ approver: "POSITION:p1" });
    // Thêm một bước ở đầu không làm các bước sau bị coi là đã đổi.
    expect(with_(director, first, fork)).toEqual(["Thêm bước 1: Giám đốc"]);
    expect(with_(director, fork)[0]).toMatch(
        /^Bước 1 đổi từ .+ sang Giám đốc$/,
    );
    expect(
        with_(
            first,
            {
                ...newInform(),
                informs: [{ key: "k", approver: "GROUP:d1:" }],
            },
            fork,
        ),
    ).toEqual(["Thêm báo tin cho Bất kỳ ai ở Kế toán"]);
    const [large, ...others] = fork.branches;
    if (!large) throw new Error("template");
    expect(
        with_(first, {
            ...fork,
            branches: [
                {
                    ...large,
                    name: "Rất lớn",
                    checks: [
                        newCheck({
                            ...large.checks?.[0],
                            from: "90.000.000",
                        }),
                    ],
                },
                ...others,
            ],
        }),
    ).toEqual([
        expect.stringMatching(/^Đổi tên nhánh .+ thành Rất lớn$/),
        expect.stringMatching(
            /^Nhánh Rất lớn đổi điều kiện từ .+ sang .+90\.000\.000 đồng$/,
        ),
    ]);
    expect(with_(first)[0]).toMatch(/^Bỏ rẽ nhánh có các nhánh /);
    // Thời hạn và bước đổi chỗ vẫn được nói ra, không bao giờ im lặng.
    expect(with_(fork, first).length).toBeGreaterThan(0);
});
