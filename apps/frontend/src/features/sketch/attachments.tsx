// Trang giả của tệp đính kèm. Mọi trang ghi rõ chữ MẪU, dùng công ty và số ví dụ.
import type { ReactNode } from "react";
import {
    FileSpreadsheet,
    FileText,
    Image,
    type LucideIcon,
} from "lucide-react";
import { Dialog } from "@/components/ui/overlay";
import { Fit } from "./pages";
import { company, companyTax } from "./people";

/** Khổ trang tính bằng điểm ảnh: A4 đứng, hoặc nằm ngang. */
const tall = { width: 794, height: 1123 };
const wide = { width: 1123, height: 794 };
type FilePage = { width: number; height: number; node: ReactNode };
export type Attached = {
    icon: LucideIcon;
    /** Word và Excel không in chung được. */
    office?: boolean;
    pages: FilePage[];
};

const Mark = () => (
    <span
        aria-hidden
        className="absolute inset-0 grid place-items-center text-[200px] font-bold tracking-widest text-[#b91c1c]/10"
    >
        <span className="-rotate-30">MẪU</span>
    </span>
);
const Stamp = ({ text }: { text: string }) => (
    <span className="grid size-36 -rotate-12 place-items-center rounded-full border-4 border-[#b91c1c] p-2 text-center text-sm font-bold text-[#b91c1c]">
        <span>
            {text}
            <span className="block text-xl">MẪU</span>
        </span>
    </span>
);
function Page({ title, children }: { title: string; children: ReactNode }) {
    return (
        <div className="relative size-full bg-white p-16 text-base leading-7 text-[#1f2937]">
            <Mark />
            <p className="text-end font-bold text-[#b91c1c]">
                MẪU, không có giá trị
            </p>
            <h3 className="my-6 text-center text-2xl font-bold uppercase">
                {title}
            </h3>
            {children}
        </div>
    );
}
function Rows({ head, rows }: { head: string[]; rows: string[][] }) {
    return (
        <table className="my-5 w-full border-collapse">
            <thead>
                <tr>
                    {head.map((one) => (
                        <th
                            key={one}
                            className="border border-[#6b7280] bg-[#e0e7ff] px-3 py-1.5 text-start"
                        >
                            {one}
                        </th>
                    ))}
                </tr>
            </thead>
            <tbody>
                {rows.map((row, at) => (
                    <tr key={at}>
                        {row.map((one, index) => (
                            <td
                                key={index}
                                className="border border-[#6b7280] px-3 py-1.5"
                            >
                                {one}
                            </td>
                        ))}
                    </tr>
                ))}
            </tbody>
        </table>
    );
}

/** Nơi bán và các dòng tiền, theo số ở cuối tên tệp. */
const invoices: Record<string, [string, string[][], string]> = {
    "0001234": [
        "Công ty In ấn và Quà tặng Ví Dụ",
        [
            ["In lịch để bàn 2027", "200", "20.000", "4.000.000"],
            ["Giao hàng", "1", "350.000", "350.000"],
        ],
        "4.350.000",
    ],
    "0007788": [
        "Công ty TNHH Máy tính Ví Dụ",
        [
            ["Màn chiếu điện 120 inch", "2", "9.000.000", "18.000.000"],
            ["Khung treo và công lắp", "1", "1.500.000", "1.500.000"],
        ],
        "19.500.000",
    ],
    "0005678": [
        "Nhà hàng Ví Dụ",
        [["Tiệc cuối năm, tính theo người", "17", "400.000", "6.800.000"]],
        "6.800.000",
    ],
    "0002027": [
        "Công ty In ấn và Quà tặng Ví Dụ",
        [
            ["In lịch để bàn 2027", "200", "20.000", "4.000.000"],
            ["Giao hàng", "1", "350.000", "350.000"],
        ],
        "4.350.000",
    ],
    "0004455": [
        "Đại lý Nước uống Ví Dụ",
        [["Nước bình 20 lít", "45", "60.000", "2.700.000"]],
        "2.700.000",
    ],
    "0006001": [
        "Đại lý Văn phòng phẩm Ví Dụ",
        [["Giấy in A4, tính theo thùng", "10", "420.000", "4.200.000"]],
        "4.200.000",
    ],
    "0006102": [
        "Trung tâm Đào tạo Ví Dụ",
        [["Khóa an toàn lao động", "12", "350.000", "4.200.000"]],
        "4.200.000",
    ],
    "0006203": [
        "Công ty In ấn và Quà tặng Ví Dụ",
        [["Băng rôn 4 m", "3", "450.000", "1.350.000"]],
        "1.350.000",
    ],
    "0004321": [
        "Đại lý Nước uống Ví Dụ",
        [["Nước bình 20 lít", "40", "60.000", "2.400.000"]],
        "2.400.000",
    ],
};
function invoice(no: string): FilePage[] {
    const [seller, rows, total] = invoices[no] ?? [
        "Công ty Ví Dụ",
        [["Hàng ví dụ", "1", "1.000.000", "1.000.000"]],
        "1.000.000",
    ];
    return [
        {
            ...tall,
            node: (
                <Page title="Hóa đơn mẫu">
                    <p>Số: HD-VIDU-{no}</p>
                    <p>Bên bán: {seller}</p>
                    <p>
                        Bên mua: {company}, mã số thuế {companyTax}
                    </p>
                    <Rows
                        head={["Nội dung", "Số lượng", "Đơn giá", "Thành tiền"]}
                        rows={rows}
                    />
                    <p className="text-end text-lg font-bold">
                        Tổng cộng: {total} đồng
                    </p>
                    <div className="mt-10 flex justify-end pe-10">
                        <Stamp text="Bên bán" />
                    </div>
                </Page>
            ),
        },
    ];
}
const handover: FilePage[] = [
    {
        ...tall,
        node: (
            <Page title="Biên bản giao nhận">
                <p>Bên giao: Công ty In ấn và Quà tặng Ví Dụ</p>
                <p>Bên nhận: {company}</p>
                <p>Nơi giao: Văn phòng tầng 3, Tòa nhà Ví Dụ</p>
                <Rows
                    head={["Hàng", "Số lượng", "Tình trạng"]}
                    rows={[["Lịch để bàn 2027", "200 bộ", "Đủ, không hỏng"]]}
                />
                <p>
                    Hai bên đã đếm và kiểm tra hàng tại nơi giao. Danh sách từng
                    thùng ở trang 2.
                </p>
                <div className="mt-12 flex justify-around">
                    <Stamp text="Bên giao" />
                    <Stamp text="Bên nhận" />
                </div>
            </Page>
        ),
    },
    {
        ...tall,
        node: (
            <Page title="Danh sách thùng hàng">
                <Rows
                    head={["Thùng", "Số bộ", "Ghi chú"]}
                    rows={Array.from({ length: 10 }, (_, at) => [
                        `Thùng ${at + 1}`,
                        "20",
                        at ? "Còn nguyên" : "Mở kiểm tra",
                    ])}
                />
            </Page>
        ),
    },
];
const quotes: Record<string, [string, string, string]> = {
    "may-tinh-vi-du": ["Công ty TNHH Máy tính Ví Dụ", "86.460.000", "5 ngày"],
    "thiet-bi-mau-a": ["Công ty Thiết bị Mẫu A", "89.100.000", "7 ngày"],
    "tin-hoc-mau-b": ["Cửa hàng Tin học Mẫu B", "91.250.000", "3 ngày"],
};
function quote(name: string): FilePage[] {
    const [seller, total, days] = quotes[name] ?? ["Công ty Ví Dụ", "–", "–"];
    return [
        {
            ...tall,
            node: (
                <Page title="Báo giá mẫu">
                    <p>Bên báo giá: {seller}</p>
                    <p>Gửi: {company}</p>
                    <Rows
                        head={["Hàng", "Số lượng"]}
                        rows={[
                            ["Máy tính xách tay", "3"],
                            ["Màn hình 27 inch", "3"],
                        ]}
                    />
                    <p className="text-lg font-bold">
                        Giá đã gồm thuế: {total} đồng
                    </p>
                    <p>Thời gian giao: {days}</p>
                    <div className="mt-10 flex justify-end pe-10">
                        <Stamp text="Bên bán" />
                    </div>
                </Page>
            ),
        },
    ];
}
const photo: FilePage[] = [
    {
        ...wide,
        node: (
            <div className="relative size-full bg-[#dbeafe]">
                <svg viewBox="0 0 1123 794" className="absolute inset-0" aria-hidden>
                    <rect y="560" width="1123" height="234" fill="#a8a29e" />
                    <rect x="260" y="110" width="600" height="26" fill="#475569" />
                    <rect x="290" y="136" width="540" height="330" fill="#fff" stroke="#334155" strokeWidth="6" />
                    <path d="M320 110V40M800 110V40" stroke="#dc2626" strokeWidth="14" />
                    <rect x="180" y="600" width="760" height="60" rx="8" fill="#92400e" />
                </svg>
                <Mark />
                <p className="absolute bottom-6 left-8 rounded bg-white px-4 py-1 text-2xl font-bold text-[#b91c1c]">
                    ẢNH MẪU: khung treo màn chiếu
                </p>
            </div>
        ),
    },
];
/** Bản đơn đã in, ký tay rồi chụp lại. Tên có chữ mo là bản bị mờ. */
const signedCopy = (name: string): FilePage[] => {
    const blurred = /-mo\.pdf$/.test(name);
    return [
        {
            ...tall,
            node: (
                <div className={blurred ? "size-full blur-[5px]" : "size-full"}>
                    <Page title="Bản đơn đã ký tay">
                        <p>Số đơn: {/[A-Z]{2}-\d{4}-\d{4}/.exec(name)?.[0]}</p>
                        <p>{company}</p>
                        <div className="mt-24 grid grid-cols-3 gap-6 text-center">
                            {[
                                ["Người đề nghị", "M14 62C28 40 36 18 42 16S48 44 54 60M22 46C40 42 56 42 70 40 82 38 84 52 94 48S108 36 116 46 136 44 176 32"],
                                ["Quản lý", "M50 26C34 14 14 30 18 48S50 58 50 42C50 70 36 78 26 70M58 44C70 28 76 34 72 46S88 50 94 38 104 48 114 40 132 46 184 34"],
                                ["Kế toán trưởng", "M20 14C22 34 20 52 16 68M54 16C40 32 28 40 22 42 36 46 48 58 62 62M66 48C76 34 84 38 80 50S98 48 104 40 118 52 130 42 150 50 186 40"],
                            ].map(([who, path]) => (
                                <div key={who}>
                                    <p className="font-bold uppercase">{who}</p>
                                    <svg
                                        viewBox="0 0 200 80"
                                        fill="none"
                                        stroke="#1d4ed8"
                                        strokeWidth={3}
                                        strokeLinecap="round"
                                        className="mx-auto my-4 h-20 w-44"
                                        aria-hidden
                                    >
                                        <path d={path} />
                                    </svg>
                                </div>
                            ))}
                        </div>
                    </Page>
                </div>
            ),
        },
    ];
};
const plain = (name: string): FilePage[] => [
    {
        ...tall,
        node: (
            <Page title="Tài liệu mẫu">
                <p className="break-all">Tên tệp: {name}</p>
                <p>Nội dung của tệp hiện ở đây.</p>
            </Page>
        ),
    },
];

/** Văn bản xin đóng dấu, chưa có dấu. */
const letter: FilePage[] = [
    {
        ...tall,
        node: (
            <Page title="Giấy giới thiệu">
                <p>{company}</p>
                <p>Kính gửi: Ban quản lý Tòa nhà Ví Dụ</p>
                <p>
                    Giới thiệu người của phòng Hành chính đến làm việc về việc
                    sửa cửa ra vào tầng 3.
                </p>
                <p>Giấy có giá trị đến hết ngày 15/01/2027.</p>
                <p className="mt-16 text-end font-bold uppercase">Giám đốc</p>
            </Page>
        ),
    },
];

export function attached(name: string): Attached {
    if (/\.(docx?|xlsx?)$/i.test(name))
        return {
            icon: /\.xlsx?$/i.test(name) ? FileSpreadsheet : FileText,
            office: true,
            pages: plain(name),
        };
    if (/\.(jpe?g|png)$/i.test(name)) return { icon: Image, pages: photo };
    if (name.startsWith("ban-da-ky-"))
        return { icon: FileText, pages: signedCopy(name) };
    if (name.startsWith("giay-gioi-thieu"))
        return { icon: FileText, pages: letter };
    const no = /^hoa-don-vi-du-(\d+)/.exec(name)?.[1];
    const seller = /^bao-gia-(.+)\.pdf$/.exec(name)?.[1];
    return {
        icon: FileText,
        pages: no
            ? invoice(no)
            : seller
              ? quote(seller)
              : name.startsWith("bien-ban-giao-nhan")
                ? handover
                : plain(name),
    };
}

/** Khung dành cho nội dung tệp trên tờ A4, dưới dòng ghi tên tệp. */
const frame = { width: 686, height: 980 };
/** Một trang của tệp, giữ tỉ lệ và thu vừa khung. Trang ngang thì xoay cho vừa tờ dọc. */
export function AttachedPage({
    page: { width, height, node },
    label,
}: {
    page: FilePage;
    label: string;
}) {
    const turned = width > height;
    const [w, h] = turned ? [height, width] : [width, height];
    const scale = Math.min(1, frame.width / w, frame.height / h);
    const [wide, high] = [w * scale, h * scale];
    return (
        <>
            <p className="truncate border-b border-[#9ca3af] pb-1 text-[9pt] leading-4">
                {label}
            </p>
            <div className="relative mt-2 overflow-hidden" style={frame}>
                {/* Khung ngoài đúng bằng phần nhìn thấy. Thu bằng zoom, vì trình duyệt cắt trang theo kích thước gốc của transform scale. */}
                <div
                    className="absolute overflow-hidden outline -outline-offset-1 outline-[#d1d5db]"
                    style={{
                        top: (frame.height - high) / 2,
                        left: (frame.width - wide) / 2,
                        width: wide,
                        height: high,
                    }}
                >
                    <div
                        style={{
                            width,
                            height,
                            zoom: scale,
                            ...(turned && {
                                transformOrigin: "0 0",
                                transform: `translateX(${w}px) rotate(90deg)`,
                            }),
                        }}
                    >
                        {node}
                    </div>
                </div>
            </div>
        </>
    );
}

/** Mở một tệp để xem, từ đơn hoặc từ màn hình in. */
export function FileViewer({
    name,
    onClose,
}: {
    /** Trống là đang đóng. */
    name?: string;
    onClose: () => void;
}) {
    const pages = name ? attached(name).pages : [];
    return (
        <Dialog
            shown={name !== undefined}
            onDismiss={onClose}
            title={name ?? ""}
            description={`${pages.length} trang`}
        >
            <div className="grid gap-3">
                {pages.map(({ width, height, node }, at) => (
                    <Fit key={at} width={width} height={height}>
                        {node}
                    </Fit>
                ))}
            </div>
        </Dialog>
    );
}
