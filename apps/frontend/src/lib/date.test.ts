import { expect, it } from "vitest";
import { todayIso, formatDateTime, formatDate, parseDate } from "./date";

it.each([
    ["03/04/2027", "2027-04-03"],
    ["3/4/2027", "2027-04-03"],
    ["3-4-2027", "2027-04-03"],
    [" 03.04.2027 ", "2027-04-03"],
    ["03042027", "2027-04-03"],
    ["29/02/2028", "2028-02-29"],
])("reads %s as day, month, year", (text, iso) => {
    expect(parseDate(text)).toBe(iso);
});

it.each([
    "",
    "12/31/2026",
    "31/04/2027",
    "29/02/2027",
    "00/01/2027",
    "01/00/2027",
    "01/01/27",
    "01/01/0027",
    "2027-04-03",
    "mai",
])("rejects %s", (text) => {
    expect(parseDate(text)).toBeUndefined();
});

it("formats an ISO date for display", () => {
    expect(formatDate("2027-04-03")).toBe("03/04/2027");
});

it("shows moments with a four-digit year", () => {
    expect(formatDateTime(new Date(2026, 11, 24, 9, 5).toISOString())).toMatch(
        /09:05.*24\/12\/2026/,
    );
});

it("uses the business day, not the UTC day", () => {
    expect(todayIso(new Date("2026-12-24T16:59:00Z"))).toBe("2026-12-24");
    expect(todayIso(new Date("2026-12-24T17:00:00Z"))).toBe("2026-12-25");
});
