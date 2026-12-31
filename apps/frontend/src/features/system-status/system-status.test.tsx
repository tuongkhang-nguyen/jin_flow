import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getJson } from "@/lib/api";
import { technicalPaths } from "./endpoints";
import { classifyReadiness } from "./system-status";
import { SystemStatusPage } from "./SystemStatusPage";

const up = () => Response.json({ status: "UP" });

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

describe("system status", () => {
    it("renders readiness 200 UP and sends only technical paths", async () => {
        const fetcher = vi.fn(async () => up());
        vi.stubGlobal("fetch", fetcher);
        render(<SystemStatusPage />);
        expect(
            await screen.findByRole("heading", { name: "Hệ thống sẵn sàng" }),
        ).toBeTruthy();
        expect(fetcher.mock.calls.map((call) => call.at(0))).toEqual(
            Object.values(technicalPaths),
        );
    });

    it("renders readiness 503 DOWN even when status and liveness are UP", async () => {
        vi.stubGlobal("fetch", async (path: string) =>
            path === technicalPaths.readiness
                ? Response.json(
                      { status: "DOWN" },
                      {
                          status: 503,
                          headers: {
                              "Content-Type":
                                  "application/vnd.spring-boot.actuator.v3+json",
                          },
                      },
                  )
                : up(),
        );
        render(<SystemStatusPage />);
        expect(
            await screen.findByRole("heading", {
                name: "Hệ thống chưa sẵn sàng",
            }),
        ).toBeTruthy();
        expect(screen.getByText("Đã kết nối")).toBeTruthy();
    });

    it.each([500, 502, 503, 504])(
        "treats a proxy HTTP %s without readiness as disconnected",
        async (status) => {
            vi.stubGlobal("fetch", async () => new Response(null, { status }));
            render(<SystemStatusPage />);
            expect(
                await screen.findByRole("heading", {
                    name: "Không kết nối được hệ thống",
                }),
            ).toBeTruthy();
        },
    );

    it("renders a network failure without displaying its raw message", async () => {
        vi.stubGlobal("fetch", async () => {
            throw new TypeError("internal network detail");
        });
        render(<SystemStatusPage />);
        expect(
            await screen.findByRole("heading", {
                name: "Không kết nối được hệ thống",
            }),
        ).toBeTruthy();
        expect(screen.queryByText("internal network detail")).toBeNull();
    });

    it("times out and classifies the timeout as disconnected", async () => {
        vi.stubGlobal(
            "fetch",
            (_path: string, init: RequestInit) =>
                new Promise<Response>((_resolve, reject) =>
                    init.signal?.addEventListener("abort", () =>
                        reject(new DOMException("Aborted", "AbortError")),
                    ),
                ),
        );
        const result = await getJson(
            technicalPaths.readiness,
            new AbortController().signal,
            5,
        );
        expect(result).toEqual({ kind: "timeout" });
        expect(classifyReadiness(result)).toBe("disconnected");
    });

    it.each(["not-json", '{"status":"OTHER"}'])(
        "rejects invalid readiness payload %s",
        async (payload) => {
            vi.stubGlobal(
                "fetch",
                async () =>
                    new Response(payload, {
                        headers: { "Content-Type": "application/json" },
                    }),
            );
            render(<SystemStatusPage />);
            expect(
                await screen.findByRole("heading", {
                    name: "Chưa xác định được trạng thái",
                }),
            ).toBeTruthy();
        },
    );

    it("shows loading and cancels in-flight calls on unmount", () => {
        const signals: AbortSignal[] = [];
        vi.stubGlobal("fetch", (_path: string, init: RequestInit) => {
            if (init.signal) signals.push(init.signal);
            return new Promise<Response>(() => {});
        });
        const page = render(<SystemStatusPage />);
        expect(
            screen.getByRole("heading", { name: "Đang kiểm tra" }),
        ).toBeTruthy();
        expect(screen.getByRole("button").getAttribute("aria-disabled")).toBe(
            "true",
        );
        page.unmount();
        expect(signals).toHaveLength(3);
        expect(signals.every((signal) => signal.aborted)).toBe(true);
    });

    it("retries after an error and shows readiness UP", async () => {
        let available = false;
        vi.stubGlobal("fetch", async () =>
            available ? up() : new Response(null, { status: 502 }),
        );
        render(<SystemStatusPage />);
        await screen.findByRole("heading", {
            name: "Không kết nối được hệ thống",
        });
        available = true;
        fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
        expect(
            await screen.findByRole("heading", { name: "Hệ thống sẵn sàng" }),
        ).toBeTruthy();
    });

    it("keeps only the safe fields from a backend problem", async () => {
        const id = "02b90787-384b-459d-b7c5-d9e02bf526df";
        vi.stubGlobal("fetch", async () =>
            Response.json(
                { code: "FORBIDDEN" },
                {
                    status: 403,
                    headers: {
                        "Content-Type": "application/problem+json",
                        "X-Correlation-ID": id,
                    },
                },
            ),
        );
        const result = await getJson(
            technicalPaths.readiness,
            new AbortController().signal,
        );
        expect(result).toMatchObject({
            status: 403,
            problemCode: "FORBIDDEN",
            correlationId: id,
        });
    });
});
