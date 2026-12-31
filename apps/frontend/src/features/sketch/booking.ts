// Xe, phòng họp và thiết bị dùng chung trong bản phác thảo: danh sách, giờ đã đặt và trùng chỗ.
import { parseDate } from "@/lib/date";
import { person, today } from "./people";
import { boundsOf, nowTime, slotText, type Leave } from "./workdays";

export type PlaceKind = "car" | "room" | "device";
export type Place = {
    kind: PlaceKind;
    seats?: number;
    /** Đã ngừng dùng: không chọn được trên đơn mới, lịch đã đặt vẫn giữ. */
    off?: boolean;
};
/** Tên đúng như lựa chọn trên đơn. Sửa ở Loại đơn, mục Danh mục dùng chung. */
export const places: Record<string, Place> = {
    "Xe 7 chỗ 29A-123.45": { kind: "car", seats: 7 },
    "Xe 16 chỗ 29B-678.90": { kind: "car", seats: 16 },
    "Phòng họp tầng 2 (6 người)": { kind: "room", seats: 6 },
    "Phòng họp tầng 3 (10 người)": { kind: "room", seats: 10 },
    "Phòng họp tầng 5 (20 người)": { kind: "room", seats: 20 },
    "Máy chiếu": { kind: "device" },
};
export const placesOf = (kind: PlaceKind) =>
    Object.keys(places).filter(
        (name) => places[name]!.kind === kind && !places[name]!.off,
    );

/** Một đơn đang giữ chỗ: đang chờ duyệt, đang xử lý hoặc đã xong. */
export type Booking = { place?: string; leave: Leave; by: string };

/** Chọn được từ 06:00 đến 22:00, cách nhau 30 phút. */
export const slotTimes = Array.from({ length: 33 }, (_, at) => {
    const minutes = 360 + at * 30;
    return [Math.floor(minutes / 60), minutes % 60]
        .map((one) => String(one).padStart(2, "0"))
        .join(":");
});

const isWhole = ({ start, end }: Leave) => Boolean(start && end);
const now = () =>
    boundsOf({ from: today, to: today, start: nowTime, end: nowTime })![0];
/** Đã tới giờ dùng. */
export const hasBegun = (leave: Leave) =>
    (boundsOf(leave)?.[0] ?? Infinity) <= now();

const same = (list: Booking[], place?: string) =>
    list
        .filter((one) => place && one.place === place)
        .map((one) => ({ ...one, span: boundsOf(one.leave)! }))
        .filter(({ span }) => span)
        .sort((a, b) => a.span[0] - b.span[0]);
/** Những giờ đã có người đặt trong các ngày đang chọn. Không kèm mục đích của họ. */
export function takenOn({ place, leave }: Booking, list: Booking[]) {
    if (!parseDate(leave.from)) return [];
    const to = parseDate(leave.to) ? leave.to : leave.from;
    const day = boundsOf({ from: leave.from, to, start: "00:00", end: "24:00" })!;
    return same(list, place)
        .filter(({ span }) => span[0] < day[1] && day[0] < span[1])
        .map(({ leave: one, by }) => {
            const text =
                one.from === one.to && leave.from === to
                    ? `${one.start} đến ${one.end}`
                    : slotText(one, true);
            return `${text}, ${person(by).name}`;
        });
}
/** Vì sao chưa đặt được. Kết thúc đúng lúc người khác bắt đầu thì không trùng. */
export function slotIssue({ place, leave }: Booking, list: Booking[]) {
    const span = isWhole(leave) ? boundsOf(leave) : undefined;
    if (!span || span[1] <= span[0]) return;
    if (span[0] < now() && parseDate(leave.from) === parseDate(today))
        return `Giờ bắt đầu đã qua. Đổi sang giờ sau ${nowTime}.`;
    const clash = same(list, place).find(
        (one) => span[0] < one.span[1] && one.span[0] < span[1],
    );
    return (
        clash &&
        `Trùng với ${person(clash.by).name}, ${slotText(clash.leave)}. Đổi giờ, hoặc đặt chỗ khác.`
    );
}
export function seatsIssue(place = "", count = 0) {
    const { seats, kind } = places[place] ?? {};
    const car = kind === "car";
    return seats && count > seats
        ? `${place.replace(/ \(.*\)/, "")} chỉ ${car ? "có" : "đủ cho"} ${seats} ${car ? "chỗ" : "người"}, đơn này ghi ${count} người`
        : undefined;
}
