import {
    cleanup,
    fireEvent,
    render,
    screen,
    within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router";
import { ApplicationShell } from "@/app/ApplicationShell";
import { SessionProvider } from "@/features/session/session";
import { ui } from "@/i18n/ui";
import { Button, IconButton } from "./button";
import { Field, Input } from "./form";
import { StatusBadge, Table, Tabs } from "./display";
import { EmptyState, Toast } from "./feedback";
import { DropdownMenu } from "./overlay";

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

describe("shared UI", () => {
    it("disables activation during loading and keeps an accessible label", () => {
        const click = vi.fn();
        render(
            <>
                <Button loading onClick={click}>
                    Lưu mẫu
                </Button>
                <IconButton label="Trợ giúp" />
            </>,
        );
        const saving = screen.getByRole("button", { name: "Lưu mẫu" });
        expect(saving.hasAttribute("disabled")).toBe(true);
        expect(saving.getAttribute("aria-busy")).toBe("true");
        fireEvent.click(saving);
        expect(click).not.toHaveBeenCalled();
        expect(screen.getByRole("button", { name: "Trợ giúp" })).toBeTruthy();
    });

    it("returns focus to the menu button before running an action", () => {
        // Hộp thoại mở từ menu trả focus về nơi đang đứng, mà mục của menu thì đã ẩn.
        const at: (Element | null)[] = [];
        const run = () => at.push(document.activeElement);
        render(
            <DropdownMenu
                label="Thao tác"
                actions={[{ label: "Ngừng", run }]}
            />,
        );
        const item = screen.getByText("Ngừng");
        item.focus();
        fireEvent.click(item);
        expect(at).toEqual([screen.getByText("Thao tác")]);
    });

    it("connects a label, helper and validation message to the field", () => {
        render(
            <Field
                label="Tên mẫu"
                hint="Tối thiểu 3 ký tự"
                required
                error="Nhập tên mẫu"
            >
                {(props) => <Input {...props} />}
            </Field>,
        );
        const input = screen.getByRole("textbox", { name: /Tên mẫu/ });
        const ids = input.getAttribute("aria-describedby")?.split(" ");
        expect(
            ids?.map((id) => document.getElementById(id)?.textContent),
        ).toEqual(["Tối thiểu 3 ký tự", "Nhập tên mẫu"]);
        expect(input.getAttribute("aria-invalid")).toBe("true");
        expect(input.hasAttribute("required")).toBe(true);
    });

    it("keeps visible status text and an accessible empty table", () => {
        render(
            <>
                <StatusBadge tone="warning">Đang chờ</StatusBadge>
                <Table
                    caption="Bảng mẫu"
                    density="compact"
                    columns={[
                        { id: "id", label: "Mã", cell: (row: string) => row },
                    ]}
                    rows={[]}
                    rowKey={(row) => row}
                    fallback={<EmptyState description="Chưa có mục mẫu." />}
                />
            </>,
        );
        expect(screen.getByText("Đang chờ")).toBeTruthy();
        const table = screen.getByRole("table", { name: "Bảng mẫu" });
        expect(table.getAttribute("data-density")).toBe("compact");
        expect(
            within(table).getByRole("columnheader", { name: "Mã" }),
        ).toBeTruthy();
        expect(within(table).getByText("Chưa có mục mẫu.")).toBeTruthy();
    });

    it("uses arrow keys and roving focus between tabs", () => {
        render(
            <Tabs
                label="Ví dụ"
                items={[
                    { id: "a", label: "Nền tảng", content: "Màu" },
                    { id: "b", label: "Biểu mẫu", content: "Trường nhập" },
                ]}
            />,
        );
        const first = screen.getByRole("tab", { name: "Nền tảng" });
        const second = screen.getByRole("tab", { name: "Biểu mẫu" });
        first.focus();
        fireEvent.keyDown(first, { key: "ArrowRight" });
        expect(document.activeElement).toBe(second);
        expect(second.getAttribute("aria-selected")).toBe("true");
        expect(first.tabIndex).toBe(-1);
        expect(
            screen.getByRole("tabpanel", { name: "Biểu mẫu" }).textContent,
        ).toBe("Trường nhập");
    });

    it("announces and dismisses feedback", () => {
        const dismiss = vi.fn();
        render(<Toast message="Đã lưu mẫu" dismiss={dismiss} />);
        expect(screen.getByRole("status").textContent).toBe("Đã lưu mẫu");
        fireEvent.click(screen.getByRole("button", { name: ui.close }));
        expect(dismiss).toHaveBeenCalledOnce();
    });
});

it("shares active navigation and provides an addressable main landmark", () => {
    vi.stubGlobal("fetch", () => new Promise<Response>(() => {}));
    render(
        <MemoryRouter>
            <SessionProvider>
                <Routes>
                    <Route element={<ApplicationShell />}>
                        <Route path="/" element={<h1>Trạng thái thử</h1>} />
                    </Route>
                </Routes>
            </SessionProvider>
        </MemoryRouter>,
    );
    const desktop = screen.getByRole("navigation", { name: ui.navigation });
    const mobile = screen.getByRole("navigation", {
        name: ui.mobileNavigation,
    });
    for (const nav of [desktop, mobile]) {
        expect(
            within(nav)
                .getByRole("link", { name: ui.status })
                .getAttribute("aria-current"),
        ).toBe("page");
    }
    expect(
        screen.getByRole("link", { name: ui.skip }).getAttribute("href"),
    ).toBe("#main");
    expect(
        within(screen.getByRole("main")).getByRole("heading", {
            name: "Trạng thái thử",
        }),
    ).toBeTruthy();
});
