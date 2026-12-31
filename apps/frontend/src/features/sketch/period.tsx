// Ô chọn khoảng ngày, hoặc thời gian nghỉ theo giờ làm việc. Tờ đơn và Đổi ngày nghỉ cùng dùng.
import { useState, type ReactNode } from "react";
import { DateInput } from "@/components/ui/date-input";
import { Input, Select } from "@/components/ui/form";
import { parseDate } from "@/lib/date";
import { cn } from "@/lib/utils";
import { Locked } from "./locked";
import {
    calOf,
    choiceOf,
    choiceTimes,
    endsAfter,
    hoursText,
    leaveChoices,
    offText,
    workOf,
    type Leave,
    type LeaveChoice,
    type Unit,
} from "./workdays";

/** Một ô nhỏ có nhãn ở trên. Nhãn đọc bằng máy nằm ở chính ô đó. */
export const Box = ({
    label,
    className,
    children,
}: {
    label: ReactNode;
    className?: string;
    children: ReactNode;
}) => (
    <div className={cn("grid min-w-0 gap-1 text-sm", className)}>
        <span className="text-ink-secondary">{label}</span>
        {children}
    </div>
);
/** Đủ chỗ thì hàng ngày có hai ô, hàng giờ có ba ô. Hẹp thì mỗi hàng tối đa hai ô. */
const half = "@md:col-span-3";
const third = "@md:col-span-2";

export function PeriodInput({
    name,
    unit,
    value,
    read,
    need,
    error,
    note,
    lead,
    onChange = () => undefined,
}: {
    /** Ô đứng cùng hàng, trước Khoảng thời gian: ô Loại nghỉ. */
    lead?: ReactNode;
    /** Tên ô, đọc trước nhãn của từng ô nhỏ. */
    name: string;
    unit?: Unit;
    value: Leave;
    read?: boolean;
    /** Chữ Bắt buộc cạnh nhãn đầu tiên. */
    need?: ReactNode;
    /** Lỗi và ghi chú, cùng một chỗ dưới ô Số giờ. */
    error?: ReactNode;
    note?: ReactNode;
    onChange?: (value: Leave) => void;
}) {
    // Chọn Từ giờ đến giờ rồi thì giữ nguyên, kể cả khi giờ trùng với một lựa chọn khác.
    const [free, setFree] = useState(() => choiceOf(value) === "hours");
    const choice: LeaveChoice = free && !read ? "hours" : choiceOf(value);
    const oneDay = choice === "first" || choice === "second";
    const { from, to, start = "", end = "" } = value;
    const invalid = Boolean(error) || undefined;

    function put(change: Partial<Leave>, by = choice) {
        const next = { ...value, ...change };
        if (by !== "hours") Object.assign(next, choiceTimes(by));
        const [first, last] = [parseDate(next.from), parseDate(next.to)];
        if (by === "first" || by === "second") next.to = next.from;
        // Chọn ngày bắt đầu thì ngày kết thúc theo cùng, nếu đang trống hoặc sớm hơn.
        else if (
            change.from !== undefined &&
            first &&
            (!next.to.trim() || (last && last < first))
        )
            next.to = next.from;
        if (
            by === "hours" &&
            first &&
            first === parseDate(next.to) &&
            !endsAfter(next.start).includes(next.end ?? "")
        )
            next.end = calOf().last;
        onChange(next);
    }
    const date = (key: "from" | "to", label: string, locked = false) =>
        read ? (
            <Locked text={value[key]} />
        ) : (
            <DateInput
                label={`${name}: ${label}`}
                aria-label={`${name}: ${label}`}
                aria-invalid={(!locked && invalid) || undefined}
                readOnly={locked}
                value={value[key]}
                onChange={(text) =>
                    unit === "hour"
                        ? put({ [key]: text })
                        : onChange({ ...value, [key]: text })
                }
            />
        );
    if (unit !== "hour")
        return (
            <>
                <div className="grid items-start gap-3 @xs:grid-cols-2">
                    <Box label="Từ ngày">{date("from", "Từ ngày")}</Box>
                    <Box label="Đến ngày">{date("to", "Đến ngày")}</Box>
                </div>
                {error}
            </>
        );

    const time = (
        key: "start" | "end",
        label: string,
        chosen: string,
        list: string[],
    ) =>
        read ? (
            <Locked text={from && chosen} />
        ) : choice === "hours" ? (
            <Select
                aria-label={`${name}: ${label}`}
                aria-invalid={invalid}
                className="tabular-nums"
                value={chosen}
                onChange={(event) => put({ [key]: event.target.value })}
            >
                {list.map((one) => (
                    <option key={one}>{one}</option>
                ))}
            </Select>
        ) : (
            <Input
                aria-label={`${name}: ${label}`}
                className="tabular-nums"
                readOnly
                value={chosen}
            />
        );
    const work = workOf(value);
    const total = work ? hoursText(work.hours, value.cal) : "–";
    const sameDay =
        Boolean(parseDate(from)) && parseDate(from) === parseDate(to);
    return (
        <>
            <div className="grid grid-cols-2 items-start gap-3 @md:grid-cols-6">
                {lead && (
                    <div className={cn("col-span-2 min-w-0", half)}>{lead}</div>
                )}
                <Box
                    // Không có ô đi cùng thì đứng riêng một hàng, để các hàng sau không lệch.
                    className={cn(
                        "col-span-2",
                        lead ? half : "@md:col-span-6",
                        lead && !read && "gap-2",
                    )}
                    label={
                        lead ? (
                            <>
                                <b className="font-semibold text-ink">
                                    Khoảng thời gian
                                </b>{" "}
                                {need}
                            </>
                        ) : (
                            <>Khoảng thời gian {need}</>
                        )
                    }
                >
                    {read ? (
                        <Locked text={from && leaveChoices[choice]} />
                    ) : (
                        <Select
                            aria-label={`${name}: Khoảng thời gian`}
                            value={choice}
                            onChange={(event) => {
                                const next = event.target.value as LeaveChoice;
                                setFree(next === "hours");
                                put({}, next);
                            }}
                        >
                            {Object.entries(leaveChoices).map(([id, text]) => (
                                <option key={id} value={id}>
                                    {text}
                                </option>
                            ))}
                        </Select>
                    )}
                </Box>
                <Box className={half} label="Từ ngày">
                    {date("from", "Từ ngày")}
                </Box>
                <Box className={half} label="Đến ngày">
                    {date("to", "Đến ngày", oneDay)}
                </Box>
                <Box className={third} label="Từ giờ">
                    {time("start", "Từ giờ", start, calOf().starts)}
                </Box>
                <Box className={third} label="Đến giờ">
                    {time(
                        "end",
                        "Đến giờ",
                        end,
                        endsAfter(sameDay ? start : undefined),
                    )}
                </Box>
                <Box className={third} label="Số giờ">
                    {read ? (
                        <Locked text={from && total} />
                    ) : (
                        <Input
                            aria-label={`${name}: Số giờ`}
                            readOnly
                            value={total}
                        />
                    )}
                </Box>
            </div>
            {error ??
                ((work?.off.length || note) && (
                    <p role="status" className="text-sm">
                        {work && work.off.length > 0 && (
                            <>Không tính {offText(work.off)}. </>
                        )}
                        {note}
                    </p>
                ))}
        </>
    );
}
