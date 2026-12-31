import {
    cleanup,
    fireEvent,
    render,
    screen,
    within,
} from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { ui } from "@/i18n/ui";
import { decide, sample, sampleRequests } from "./sample-data";
import { SampleScreens } from "./SampleScreens";

// jsdom chưa hỗ trợ showModal/close trong mọi phiên bản.
beforeAll(() => {
    HTMLDialogElement.prototype.showModal = function () {
        this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
        this.open = false;
    };
});
afterEach(cleanup);

function request(id: string) {
    const found = sampleRequests.find((item) => item.id === id);
    if (!found) throw new Error(id);
    return found;
}

describe("sample decisions", () => {
    it("finishes a one-level request and advances a multi-level one", () => {
        expect(decide(request("018"), "approve").status.label).toBe("Đã duyệt");
        const purchase = decide(request("021"), "approve");
        expect(purchase.status.label).toBe("Chờ cấp tiếp theo");
        expect(purchase.steps.map((step) => step.state)).toEqual([
            "done",
            "done",
            "current",
        ]);
    });

    it("drops later steps on reject and keeps earlier history on return", () => {
        expect(
            decide(request("021"), "reject", "Lý do").steps.map(
                (step) => step.state,
            ),
        ).toEqual(["done", "rejected"]);
        expect(
            decide(request("016"), "return", "Lý do").steps.map(
                (step) => step.state,
            ),
        ).toEqual(["done", "returned", "done", "returned", "current"]);
    });
});

describe("sample screens", () => {
    it("approves in two actions and moves focus to the result", () => {
        render(<SampleScreens />);
        fireEvent.click(screen.getByRole("button", { name: sample.approve }));
        fireEvent.click(
            within(screen.getByRole("dialog")).getByRole("button", {
                name: ui.confirm,
            }),
        );
        expect(screen.getByText("Bạn đã duyệt đơn")).toBeTruthy();
        expect(screen.getByText(sample.pending(2))).toBeTruthy();
        expect(document.activeElement?.textContent).toBe("Đơn nghỉ phép #018");
        expect(
            screen.queryByRole("button", { name: sample.approve }),
        ).toBeNull();
    });

    it("requires a reason before rejecting", () => {
        render(<SampleScreens />);
        fireEvent.click(screen.getByRole("button", { name: sample.reject }));
        const dialog = within(screen.getByRole("dialog"));
        fireEvent.click(dialog.getByRole("button", { name: sample.reject }));
        expect(dialog.getByRole("alert").textContent).toBe(sample.reasonError);
        expect(screen.queryByText("Bạn đã từ chối đơn")).toBeNull();
        fireEvent.change(dialog.getByRole("textbox"), {
            target: { value: "Trùng lịch nhóm" },
        });
        fireEvent.click(dialog.getByRole("button", { name: sample.reject }));
        expect(screen.getByText("Bạn đã từ chối đơn")).toBeTruthy();
        expect(screen.getByText("Trùng lịch nhóm")).toBeTruthy();
    });

    it("checks the leave dates and focuses the wrong field", () => {
        render(<SampleScreens />);
        const from = screen.getByRole("textbox", { name: /Từ ngày/ });
        const to = screen.getByRole("textbox", { name: /Đến ngày/ });
        const submit = screen.getByRole("button", { name: sample.submit });
        fireEvent.click(submit);
        expect(document.activeElement).toBe(from);
        fireEvent.change(from, { target: { value: "01/13/2027" } });
        fireEvent.click(submit);
        expect(screen.getByText(ui.dateError)).toBeTruthy();
        fireEvent.change(from, { target: { value: "13012027" } });
        fireEvent.blur(from);
        expect(from).toHaveProperty("value", "13/01/2027");
        fireEvent.change(to, { target: { value: "12/01/2027" } });
        fireEvent.click(submit);
        expect(screen.getByText(sample.orderError)).toBeTruthy();
        expect(document.activeElement).toBe(to);
        fireEvent.change(to, { target: { value: "2/2/2027" } });
        fireEvent.click(submit);
        expect(screen.getByText(sample.sent)).toBeTruthy();
        expect(
            screen.getByText(sample.sentBody("13/01/2027", "02/02/2027")),
        ).toBeTruthy();
    });
});
