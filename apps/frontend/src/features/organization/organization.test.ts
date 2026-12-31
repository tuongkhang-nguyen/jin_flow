import { expect, it } from "vitest";
import { describeDetail } from "../workspace/copy";
import { arrange } from "./OrganizationPage";

it("lists sub-departments under their parent with the full path", () => {
    const rows = arrange([
        { id: "c", name: "Công nợ", parentId: "k" },
        { id: "k", name: "Kế toán", parentId: null },
        { id: "n", name: "Nhân sự", parentId: null },
    ]);
    expect(rows.map(({ path, depth }) => [path, depth])).toEqual([
        ["Kế toán", 0],
        ["Kế toán / Công nợ", 1],
        ["Nhân sự", 0],
    ]);
});

it("explains organization changes in the audit log", () => {
    expect(
        describeDetail(
            { action: "ASSIGNMENT_CHANGED", detail: "2026-12-25" },
            () => "Nghỉ phép",
        ),
    ).toBe("Từ 25/12/2026");
    expect(
        describeDetail(
            {
                action: "DELEGATION_CREATED",
                detail: "LEAVE,2026-12-25,2026-12-31",
            },
            () => "Nghỉ phép",
        ),
    ).toBe("Nghỉ phép, 25/12/2026 – 31/12/2026");
});
