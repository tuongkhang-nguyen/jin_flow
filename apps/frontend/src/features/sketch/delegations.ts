// Nhờ duyệt thay khi vắng mặt, dữ liệu giả.
import { parseDate } from "@/lib/date";
import { shortMoney, type Stand } from "./flow";
import { me, today } from "./people";

export type Delegation = {
    id: number;
    /** Người vắng mặt và người duyệt thay. */
    from: string;
    to: string;
    start: string;
    end: string;
    /** Tên loại đơn. Trống là mọi loại. */
    types: string[];
    reason: string;
    /** Tối đa mỗi đơn, tính bằng đồng. Trống là không giới hạn. */
    limit?: number;
    /** Đã dừng sớm. */
    stopped?: boolean;
};
export const firstDelegations: Delegation[] = [
    {
        id: 1,
        from: me,
        to: "nhan",
        start: "26/12/2026",
        end: "31/12/2026",
        types: ["Cấp văn phòng phẩm"],
        reason: "Việc nhỏ, để trưởng nhóm duyệt cho nhanh.",
    },
    {
        id: 2,
        from: me,
        to: "khanh",
        start: "14/01/2027",
        end: "15/01/2027",
        types: [],
        limit: 50_000_000,
        reason: "Nghỉ phép.",
    },
    {
        id: 3,
        from: me,
        to: "nhan",
        start: "09/11/2026",
        end: "11/11/2026",
        types: [],
        reason: "Đi công tác Đà Nẵng.",
    },
    {
        id: 4,
        from: "giang",
        to: me,
        start: "28/12/2026",
        end: "30/12/2026",
        types: ["Đơn nghỉ phép"],
        reason: "",
    },
    {
        id: 5,
        from: "phuc",
        to: me,
        start: "28/12/2026",
        end: "29/12/2026",
        types: ["Đăng ký xe hoặc phòng họp"],
        reason: "Đi bảo dưỡng xe.",
    },
    {
        id: 6,
        from: "nhan",
        to: me,
        start: "28/12/2026",
        end: "28/12/2026",
        types: ["Xin đóng dấu, phát hành văn bản"],
        reason: "Đi làm việc với tòa nhà cả ngày.",
    },
];

/** Phần được nhờ, viết trong danh sách và trong thông báo: Mọi loại đơn, tối đa 100 triệu mỗi đơn. */
export const askText = ({ types, limit }: Delegation) =>
    [
        types.length ? types.join(", ") : "Mọi loại đơn",
        limit && `tối đa ${shortMoney(limit)} mỗi đơn`,
    ]
        .filter(Boolean)
        .join(", ");

export type Phase = "now" | "soon" | "over";
export function phaseOf({ start, end, stopped }: Delegation): Phase {
    const now = parseDate(today)!;
    if (stopped || parseDate(end)! < now) return "over";
    return parseDate(start)! > now ? "soon" : "now";
}
/** Hôm nay, với loại đơn này, ai đang nhờ ai duyệt thay. */
export const standing = (
    list: Delegation[],
    type: string,
): Record<string, Stand> =>
    Object.fromEntries(
        list
            .filter(
                (one) =>
                    phaseOf(one) === "now" &&
                    (!one.types.length || one.types.includes(type)),
            )
            .map(({ from, to, limit }) => [from, { to, limit }]),
    );
