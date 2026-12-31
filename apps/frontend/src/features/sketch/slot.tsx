// Ô chọn ngày và giờ khi đặt xe, phòng họp hoặc thiết bị dùng chung.
import type { ReactNode } from "react";
import { DateInput } from "@/components/ui/date-input";
import { Select } from "@/components/ui/form";
import { parseDate } from "@/lib/date";
import { slotTimes, takenOn, type Booking } from "./booking";
import { Locked } from "./locked";
import { Box } from "./period";
import type { Leave } from "./workdays";

export function SlotInput({
    name,
    place,
    car,
    value,
    read,
    error,
    list,
    onChange,
}: {
    name: string;
    place?: string;
    /** Chỉ xe đặt được nhiều ngày. */
    car?: boolean;
    value: Leave;
    read?: boolean;
    error?: ReactNode;
    /** Mọi chỗ đang có người giữ. */
    list: Booking[];
    onChange: (value: Leave) => void;
}) {
    const { from, to, start = "" } = value;
    const invalid = Boolean(error) || undefined;
    const many = car || (read && from !== to);
    const [first, last] = [parseDate(from), parseDate(to)];
    const sameDay = first === last;
    function put(change: Partial<Leave>) {
        const next = { ...value, ...change };
        const [a, b] = [parseDate(next.from), parseDate(next.to)];
        if (!car || (change.from !== undefined && a && (!b || b < a)))
            next.to = next.from;
        if (next.from === next.to && next.start && next.end)
            if (next.end <= next.start) next.end = "";
        onChange(next);
    }
    const day = (key: "from" | "to", label: string) => (
        <Box label={label}>
            {read ? (
                <Locked text={value[key]} />
            ) : (
                <DateInput
                    label={`${name}: ${label}`}
                    aria-label={`${name}: ${label}`}
                    aria-invalid={invalid}
                    value={value[key]}
                    onChange={(text) => put({ [key]: text })}
                />
            )}
        </Box>
    );
    const time = (key: "start" | "end", label: string, times: string[]) => (
        <Box label={label}>
            {read ? (
                <Locked text={value[key] ?? ""} />
            ) : (
                <Select
                    aria-label={`${name}: ${label}`}
                    aria-invalid={invalid}
                    className="tabular-nums"
                    value={value[key] ?? ""}
                    onChange={(event) => put({ [key]: event.target.value })}
                >
                    <option value="">Chọn giờ</option>
                    {times.map((one) => (
                        <option key={one}>{one}</option>
                    ))}
                </Select>
            )}
        </Box>
    );
    const taken =
        !read && place && first ? takenOn({ place, leave: value, by: "" }, list) : undefined;
    return (
        <>
            <div className="grid grid-cols-2 items-start gap-3">
                {many ? (
                    <>
                        {day("from", "Từ ngày")}
                        {day("to", "Đến ngày")}
                    </>
                ) : (
                    <div className="col-span-2 min-w-0">{day("from", "Ngày")}</div>
                )}
                {time("start", "Từ giờ", slotTimes.slice(0, -1))}
                {time(
                    "end",
                    "Đến giờ",
                    slotTimes.filter((one) =>
                        sameDay && start ? one > start : one > slotTimes[0]!,
                    ),
                )}
            </div>
            {error}
            {taken && (
                <div role="status" className="text-sm">
                    {taken.length ? (
                        <>
                            <p className="font-semibold">Giờ đã có người đặt</p>
                            <ul className="tabular-nums">
                                {taken.map((one) => (
                                    <li key={one}>{one}</li>
                                ))}
                            </ul>
                        </>
                    ) : (
                        <p className="text-ink-secondary">
                            Chưa có ai đặt{" "}
                            {to && from !== to
                                ? "trong những ngày này"
                                : "ngày này"}
                            .
                        </p>
                    )}
                </div>
            )}
        </>
    );
}
