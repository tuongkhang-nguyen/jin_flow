// Đơn của người khác, không chờ tôi. Chỉ hiện ở Gỡ đơn kẹt, nơi quản trị không thấy nội dung.
// Các bước được tính bằng đúng sơ đồ duyệt của loại đơn nên người giữ và chỗ kẹt là thật.
import { isWork, sheetOf, types, type Request, type Step } from "./data";
import { incidentKinds, incidentLabel, run } from "./flow";
import { crowd, me, people } from "./people";
import {
    accountLabel,
    amountOf,
    answer,
    exampleOf,
    linkText,
    noOrder,
    type Answer,
} from "./sheet";
import { stepsOf } from "./steps";

type Due = Request["due"];
const none: Due = { text: "Không đặt hạn", level: "none" };
const late = (text: string): Due => ({ text: `Quá hạn ${text}`, level: "late" });
const soon = (text: string): Due => ({ text: `Còn ${text}`, level: "soon" });
const ok = (text: string): Due => ({ text: `Còn ${text}`, level: "ok" });

function make(
    no: number,
    typeId: string,
    by: string,
    sent: string,
    /** Các bước đã xong, theo thứ tự. */
    done: string[],
    due: Due,
    answers: Record<string, Answer> = {},
    more: Partial<Request> = {},
): Request {
    const type = types.find(({ id }) => id === typeId)!;
    const { fields, flow } = type;
    const typed = exampleOf(fields, answer(fields, answers), type.sample);
    const result = run(
        flow,
        { sender: by, amount: amountOf(fields, typed), choices: typed },
        fields,
    );
    const left = [...done];
    let last = sent;
    let waiting = false;
    const steps = stepsOf(result, by).map((step, at): Step => {
        if (!at) return { ...step, state: "done", when: sent };
        if (waiting) return step;
        // Tới bước báo tin thì đơn tự báo rồi đi tiếp.
        if (step.act === "tell")
            return { ...step, state: "done", when: `đã báo ${last}` };
        const time = left.shift();
        if (time) {
            last = time;
            return {
                ...step,
                state: "done",
                when: `${isWork(step) ? "xong" : "duyệt"} ${time}`,
            };
        }
        waiting = true;
        return {
            ...step,
            state: "now",
            when: step.who === "?" ? step.when : "hạn 17:30 30/12",
        };
    });
    const holder = steps.find(({ state }) => state === "now");
    const request: Request = {
        no,
        type: type.name,
        by,
        sent,
        brief: "",
        status: holder ? (isWork(holder) ? "working" : "waiting") : "approved",
        due: holder?.who === "?" ? none : due,
        answers: {},
        typed,
        steps,
        ...more,
    };
    return { ...request, amount: sheetOf(request).amount || undefined };
}

/** Đơn thanh toán tháng trước, đã trả tiền. */
const paid = (
    no: number,
    by: string,
    day: string,
    payee: string,
    item: string,
    cost: string,
    invoice: string,
) =>
    make(
        no,
        "payment",
        by,
        `09:20 ${day}/11`,
        ["10:30", "14:00", "15:10", "16:00", "16:40"].map((at) => `${at} ${day}/11`),
        none,
        {
            "Người nhận tiền": payee,
            [accountLabel]: "Ngân hàng Ví Dụ · 000 246 135 790",
            "Hạn thanh toán": "30/11/2026",
            "Đơn mua hàng đã duyệt": noOrder,
            "Các khoản cần trả": [[item, "1", cost]],
            "Số hóa đơn": `HD-VIDU-${invoice}`,
            "Ngày hóa đơn": `${day}/11/2026`,
            "Chứng từ kèm theo": [`hoa-don-vi-du-${invoice}.pdf`],
        },
        {
            brief: item.toLowerCase(),
            paper: { file: `ban-da-ky-TT-2026-00${no}.pdf`, when: `15:30 ${day}/11` },
        },
    );
/** Đơn tạm ứng đã nhận tiền. */
const lent = (
    no: number,
    by: string,
    day: string,
    brief: string,
    why: string,
    items: string[][],
    due: string,
) =>
    make(
        no,
        "advance",
        by,
        `08:50 ${day}`,
        ["10:10", "14:15", "15:00", "15:40", "16:20"].map((at) => `${at} ${day}`),
        none,
        {
            "Dùng vào việc gì": why,
            "Lịch trình": [],
            "Các khoản dự kiến chi": items,
            "Ngày cần tiền": `${day}/2026`,
            "Hạn hoàn ứng": due,
            [accountLabel]: "Ngân hàng Ví Dụ · 000 123 456 789",
        },
        {
            brief,
            paper: { file: `ban-da-ky-TU-2026-00${no}.pdf`, when: `15:20 ${day}` },
        },
    );
const overtime = (day: string, hours: string, back: string, what: string) => ({
    "Ngày làm thêm": day,
    "Số giờ": hours,
    "Hình thức bù": back,
    "Nội dung công việc": what,
});
const pay = "Trả lương làm thêm";

export const elsewhere: Request[] = [
    // Đơn chi tiền đã xong, để tra cứu theo tháng.
    paid(70, "anh", "04", "Công ty In ấn và Quà tặng Ví Dụ", "Tờ rơi giới thiệu công ty", "7.150.000", "0003110"),
    paid(71, "nv1", "12", "Đơn vị Vận chuyển Ví Dụ", "Vận chuyển tháng 10", "8.400.000", "0003255"),
    paid(72, "mai", "20", "Đại lý Văn phòng phẩm Ví Dụ", "Giấy in và mực quý 4", "12.600.000", "0003390"),
    // Tạm ứng: chưa quyết toán, đang quyết toán, đã quyết toán.
    lent(75, "an", "20/11", "đồ trang trí khu tiếp khách", "Mua đồ trang trí khu tiếp khách dịp cuối năm.", [["Đồ trang trí", "1", "lần", "3.200.000"]], "30/12/2026"),
    lent(76, "phuc", "24/11", "đăng kiểm và phí cầu đường", "Đăng kiểm hai xe và nạp phí cầu đường tháng 12.", [["Đăng kiểm", "2", "xe", "1.250.000"], ["Phí cầu đường", "1", "tháng", "2.000.000"]], "18/12/2026"),
    lent(78, "nhan", "03/12", "sửa bàn ghế khu tiếp khách", "Sửa bàn ghế khu tiếp khách.", [["Sửa bàn ghế", "1", "lần", "3.000.000"]], "04/01/2027"),
    lent(79, me, "04/12", "in tài liệu tập huấn", "In tài liệu cho buổi tập huấn nội quy tháng 12.", [["In tài liệu", "120", "bộ", "42.000"], ["Đóng gáy, bìa màu", "120", "bộ", "8.000"]], "25/12/2026"),
    make(77, "settle", "phuc", "10:40 16/12", ["14:10 16/12", "09:25 17/12", "15:45 17/12"], none, {
        "Đơn tạm ứng": linkText("TU-2026-0076", "Đăng kiểm và phí cầu đường", 4_500_000),
        "Các khoản đã chi": [
            ["26/11/2026", "Đăng kiểm hai xe", "HD-VIDU-0007710", "2.480.000"],
            ["01/12/2026", "Phí cầu đường", "HD-VIDU-0007745", "1.700.000"],
        ],
        "Hóa đơn, chứng từ": ["hoa-don-vi-du-0007710.pdf", "hoa-don-vi-du-0007745.pdf"],
    }, { brief: "đăng kiểm và phí cầu đường" }),
    make(149, "settle", "nhan", "08:05 28/12", [], ok("2 ngày"), {
        "Đơn tạm ứng": linkText("TU-2026-0078", "Sửa bàn ghế khu tiếp khách", 3_000_000),
        "Các khoản đã chi": [
            ["08/12/2026", "Thay mặt bàn, bọc lại ghế", "HD-VIDU-0009020", "3.050.000"],
            ["08/12/2026", "Công chở bàn ghế", "", "300.000"],
        ],
        "Lý do vượt": "Hai ghế gãy chân, phải thay thêm khung.",
        "Hóa đơn, chứng từ": ["hoa-don-vi-du-0009020.pdf"],
        "Giải trình khoản không có hóa đơn": "Thuê xe ba gác chở đi và về, không xuất hóa đơn.",
        [accountLabel]: "Ngân hàng Ví Dụ · 000 321 654 987",
    }, { brief: "sửa bàn ghế khu tiếp khách" }),
    // Nghỉ và làm thêm trong tháng 12, để Nhân sự ghi bảng công.
    make(150, "leave", "nv12", "08:10 23/12", ["09:30 23/12", "14:00 23/12"], none, {
        "Loại nghỉ": "Nghỉ ốm",
        "Thời gian nghỉ": ["21/12/2026", "22/12/2026"],
    }, { brief: "Nghỉ ốm · từ 21/12 đến 22/12 · 2 ngày" }),
    make(151, "leave", "nv17", "15:20 22/12", ["08:40 23/12"], late("1 ngày"), {
        "Loại nghỉ": "Việc riêng không lương",
        "Thời gian nghỉ": ["24/12/2026", "24/12/2026"],
    }, { brief: "Việc riêng không lương · 24/12, cả ngày · 1 ngày" }),
    make(152, "leave", "nv7", "10:15 22/12", ["11:00 22/12"], late("1 ngày"), {
        "Loại nghỉ": "Phép năm",
        "Thời gian nghỉ": ["25/12/2026", "25/12/2026", "13:00", "17:30"],
    }, { brief: "Phép năm · chiều 25/12 · 4,5 giờ" }),
    make(153, "overtime", "nv10", "16:00 18/12", ["17:05 18/12"], late("3 ngày"), overtime("19/12/2026", "4", pay, "Giao hàng gấp cho khách miền Trung.")),
    make(154, "overtime", "nv22", "15:10 21/12", ["16:30 21/12", "09:10 23/12"], none, overtime("22/12/2026", "3", pay, "Đóng gói đơn hàng cuối năm.")),
    make(155, "overtime", "nv10", "14:30 22/12", ["16:20 22/12"], late("1 ngày"), overtime("23/12/2026", "2", pay, "Kiểm hàng trước khi xuất kho.")),
    make(156, "overtime", "nv8", "11:10 26/12", [], ok("1 ngày"), overtime("27/12/2026", "5", "Nghỉ bù", "Kiểm kê kho cuối năm.")),
    // Kẹt vì người gửi chưa có phòng ban hoặc quản lý.
    make(136, "access", "quan", "09:20 21/12", ["10:40 22/12"], none, {}, { brief: "Máy tính cho người mới" }),
    make(137, "process", "quan", "14:10 22/12", ["08:50 23/12"], none, {}, { brief: "Sắp lại tủ hồ sơ" }),
    make(138, "stamp", "quan", "10:05 24/12", ["15:30 24/12"], none, {}, { brief: "Giấy xác nhận" }),
    make(139, "overtime", "nv35", "16:20 23/12", [], none),
    // Đang nằm ở Phan Anh Tuấn, phòng CNTT.
    make(134, "access", "nv5", "08:40 21/12", ["11:15 21/12"], late("3 ngày")),
    make(135, "access", "ha", "09:10 24/12", ["16:05 24/12"], soon("5 giờ")),
    make(96, "change", "duy", "13:30 23/12", [], late("1 ngày")),
    make(97, "overtime", "duy", "08:25 26/12", [], ok("1 ngày"), {
        "Ngày làm thêm": "05/01/2027",
        "Số giờ": "3",
    }),
    make(99, "leave", "duy", "15:45 26/12", [], ok("2 ngày"), {
        "Loại nghỉ": "Phép năm",
        "Thời gian nghỉ": ["12/01/2027", "12/01/2027"],
    }),
    // Còn lại rải ở các phòng.
    make(93, "budget", "nv1", "10:00 16/12", ["09:30 17/12"], late("6 ngày")),
    make(94, "hiring", "nv12", "08:50 18/12", ["14:00 18/12"], late("4 ngày"), {
        "Vị trí": "Nhân viên giao nhận",
        "Số người": "1",
        "Lý do tuyển": "Thay người nghỉ",
        "Ngày cần có người": "11/01/2027",
        "Yêu cầu công việc": "Có bằng lái, quen đường nội thành.",
    }, { brief: "Tuyển 1 nhân viên giao nhận" }),
    make(95, "supplies", "nv8", "11:20 24/12", ["16:45 24/12"], soon("3 giờ")),
    make(140, "leave", "nv5", "07:55 26/12", [], soon("8 giờ"), {
        "Loại nghỉ": "Phép năm",
        "Thời gian nghỉ": ["06/01/2027", "06/01/2027"],
    }),
    make(141, "payment", "nv1", "13:40 25/12", ["09:15 26/12"], ok("1 ngày"), {
        "Người nhận tiền": "Đơn vị Vận chuyển Ví Dụ",
        "Đơn mua hàng đã duyệt": noOrder,
        "Số hóa đơn": "HD-VIDU-0007001",
        "Các khoản cần trả": [["Vận chuyển tháng 12", "1", "8.000.000"]],
    }),
    // Vừa được duyệt trong lúc quản trị đang mở danh sách.
    make(142, "trip", "nv0", "09:05 25/12", [], late("1 giờ"), {}, {
        raced: "08:29 28/12",
    }),
    make(143, "incident", "nv22", "17:10 26/12", [], ok("1 ngày")),
    make(144, "overtime", "nv17", "18:00 26/12", [], ok("2 ngày")),
    // Duyệt xong thì báo cho trưởng phòng Hành chính biết.
    make(81, "incident", "nv22", "16:20 26/12", ["17:05 26/12"], none, {
        [incidentLabel]: incidentKinds[0],
        "Ngày xảy ra": "26/12/2026",
        "Nơi xảy ra": "Khu đóng gói, kho số 2",
        "Mức độ": "Có ảnh hưởng công việc",
        "Chuyện gì đã xảy ra": "Ba bóng đèn khu đóng gói bị cháy, chỗ làm thiếu sáng.",
        "Đã xử lý tạm thế nào": "Tạm chuyển bàn đóng gói sang khu có đèn.",
    }, { brief: "Bóng đèn khu đóng gói bị cháy" }),
    make(82, "hiring", "nv7", "14:20 23/12", ["16:30 23/12"], ok("1 ngày"), {
        "Vị trí": "Nhân viên kho",
        "Số người": "2",
        "Lý do tuyển": "Thay người nghỉ",
        "Ngày cần có người": "18/01/2027",
        "Yêu cầu công việc": "Biết sắp xếp hàng và ghi sổ kho.",
    }, { brief: "Tuyển 2 nhân viên kho" }),
    make(83, "trip", "nv5", "09:35 22/12", ["10:50 22/12", "14:15 22/12"], none, {
        "Nơi đến": "Hải Phòng",
        "Thời gian công tác": ["11/01/2027", "12/01/2027"],
        "Mục đích": "Gặp hai khách hàng cũ để bàn đơn hàng quý 1.",
        "Chi phí dự kiến": "4.200.000",
    }, { brief: "Hải Phòng, gặp khách hàng cũ" }),
    make(84, "incident", "anh", "15:05 18/12", ["16:00 18/12", "16:20 18/12"], none, {
        [incidentLabel]: incidentKinds[2],
        "Ngày xảy ra": "18/12/2026",
        "Nơi xảy ra": "Sảnh tầng 1, cửa phía sân",
        "Mức độ": "Nhẹ",
        "Chuyện gì đã xảy ra": "Mưa lớn, nước hắt vào lối đi.",
        "Đã xử lý tạm thế nào": "Đã lau khô và đặt biển báo trơn.",
    }, { brief: "Nước mưa hắt vào lối đi" }),
    // Người cùng phòng nghỉ trùng ngày với đơn đang chờ trưởng phòng Hành chính.
    make(86, "leave", "nhan", "09:20 17/12", ["10:15 17/12", "14:05 17/12"], none, {
        "Loại nghỉ": "Phép năm",
        "Thời gian nghỉ": ["06/01/2027", "06/01/2027"],
    }, { brief: "Phép năm · 06/01, cả ngày · 1 ngày" }),
    make(87, "leave", "phuc", "08:40 21/12", ["09:30 21/12", "15:10 21/12"], none, {
        "Loại nghỉ": "Phép năm",
        "Thời gian nghỉ": ["07/01/2027", "08/01/2027"],
    }, { brief: "Phép năm · từ 07/01 đến 08/01 · 2 ngày" }),
    make(85, "trip", "nv10", "10:15 15/12", ["11:30 15/12", "09:20 16/12"], none, {
        "Nơi đến": "Đà Nẵng",
        "Thời gian công tác": ["21/12/2026", "22/12/2026"],
        "Mục đích": "Dự buổi tập huấn bán hàng.",
        "Chi phí dự kiến": "5.600.000",
    }, { brief: "Đà Nẵng, tập huấn bán hàng" }),
    // Đã kết thúc.
    make(88, "supplies", "nv6", "08:15 09/12", ["10:20 09/12", "15:10 10/12"], none),
    make(89, "overtime", "nv10", "10:30 11/12", ["11:10 11/12", "09:40 14/12"], none, overtime("12/12/2026", "6", pay, "Xếp lại kho trước đợt hàng cuối năm.")),
];

/** Đơn chép thêm cho lúc nhiều dữ liệu, để có khoảng 300 đơn đang chờ. Chỉ tính một lần. */
let copies: Request[] | undefined;
export const manyElsewhere = () =>
    (copies ??= [
        ...elsewhere,
        ...Array.from({ length: 150 }, (_, i) => {
            const kinds = ["leave", "overtime", "supplies", "process", "incident", "access"];
            const from = [...people.slice(16 + 5, 90), ...crowd];
            const by = from[(i * 11) % from.length]!.id;
            const day = 14 + (i % 13);
            const dues = [late(`${1 + (i % 5)} ngày`), soon(`${2 + (i % 9)} giờ`), ok("1 ngày"), ok("2 ngày"), ok("2 ngày")];
            return make(
                400 + i,
                kinds[i % kinds.length]!,
                by,
                `${String(8 + (i % 9)).padStart(2, "0")}:${String((i * 7) % 60).padStart(2, "0")} ${day}/12`,
                [],
                dues[(i * 3) % dues.length]!,
            );
        }),
    ]);
