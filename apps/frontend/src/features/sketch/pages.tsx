// Chia nội dung thành từng tờ A4: đo chiều cao từng khối rồi xếp lần lượt vào các tờ.
import {
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
    type ReactNode,
} from "react";
import { createPortal } from "react-dom";

/** Bề rộng nội dung của một tờ, và khoảng cách từ mép giấy. Chỗ dưới dành cho chân trang. */
const width = "182mm";
const edge = { top: "12mm", left: "14mm" };
/** 297 mm trừ lề trên 12 và chân trang 17, chừa vài điểm ảnh cho sai số khi in. */
const room = (268 / 25.4) * 96 - 6;
/** Chiều cao một dòng chữ, khớp với paperStyle. */
const line = 20;

export type Block = {
    key: string;
    node: ReactNode;
    /** Phải đứng cùng trang với khối ngay sau. */
    keep?: boolean;
    /** Đoạn chữ dài, cắt được giữa các dòng. Phần chữ mang data-lines. */
    lines?: boolean;
    /** Dòng của bảng: khóa của hàng tiêu đề, để lặp lại khi sang trang. */
    head?: string;
};
type Size = { height: number; top: number; lines: number };
/** Một khối, hoặc một lát của khối khi có from và to. */
type Piece = {
    at: number;
    height: number;
    from?: number;
    to?: number;
    keep?: boolean;
};

/** Đoạn dài thành từng dòng, hai dòng đầu và hai dòng cuối không đứng lẻ. */
function piecesOf({ lines, keep }: Block, at: number, size: Size): Piece[] {
    const { height, top, lines: count } = size;
    if (!lines || count < 5) return [{ at, height, keep }];
    const cuts = [
        0,
        ...Array.from({ length: count - 3 }, (_, i) => top + (i + 2) * line),
        height,
    ];
    return cuts.slice(1).map((to, i) => ({
        at,
        from: cuts[i]!,
        to,
        height: to - cuts[i]!,
        keep: keep && to === height,
    }));
}

function paginate(blocks: Block[], sizes: Size[]) {
    const pages: Piece[][] = [];
    let used = room;
    let unit: Piece[] = [];
    const place = () => {
        const height = unit.reduce((sum, one) => sum + one.height, 0);
        if (!pages.length || used + height > room) {
            const { head } = blocks[unit[0]!.at]!;
            const at = blocks.findIndex(({ key }) => key === head);
            const again = at < 0 ? [] : [{ at, height: sizes[at]!.height }];
            pages.push([...again]);
            used = again[0]?.height ?? 0;
        }
        pages.at(-1)!.push(...unit);
        used += height;
        unit = [];
    };
    blocks.forEach((block, at) => {
        for (const piece of piecesOf(block, at, sizes[at]!)) {
            unit.push(piece);
            if (!piece.keep) place();
        }
    });
    if (unit.length) place();
    // Các lát liền nhau của một đoạn chữ ghép lại thành một.
    return pages.map((page) =>
        page.reduce<Piece[]>((all, piece) => {
            const before = all.at(-1);
            if (before?.to !== undefined && before.at === piece.at)
                before.to = piece.to;
            else all.push({ ...piece });
            return all;
        }, []),
    );
}

/** Nội dung từng trang, và khung ẩn để đo. Khung ẩn phải được đặt trong trang. */
export function usePages(blocks: Block[]): {
    pages: ReactNode[];
    measure: ReactNode;
} {
    const box = useRef<HTMLDivElement>(null);
    const [pages, setPages] = useState<Piece[][]>([]);
    const [, redraw] = useState(0);
    useEffect(() => {
        let live = true;
        void document.fonts.ready.then(
            () => live && redraw((last) => last + 1),
        );
        return () => {
            live = false;
        };
    }, []);
    // Đo lại sau mỗi lần vẽ, chỉ đổi khi cách chia trang thật sự khác.
    useLayoutEffect(() => {
        const sizes = [...(box.current?.children ?? [])].map((one): Size => {
            const all = one.getBoundingClientRect();
            const text = one
                .querySelector("[data-lines]")
                ?.getBoundingClientRect();
            return {
                height: all.height,
                top: text ? text.top - all.top : 0,
                lines: text ? Math.round(text.height / line) : 0,
            };
        });
        if (sizes.length !== blocks.length) return;
        const next = paginate(blocks, sizes);
        setPages((last) =>
            JSON.stringify(last) === JSON.stringify(next) ? last : next,
        );
    });
    return {
        pages: pages.map((page) =>
            page.map(({ at, from, to }, index) => {
                const node = blocks[at]?.node;
                return from === undefined || to === undefined ? (
                    <div key={index} className="flow-root">
                        {node}
                    </div>
                ) : (
                    <div
                        key={index}
                        className="overflow-hidden"
                        style={{ height: to - from }}
                    >
                        <div className="flow-root" style={{ marginTop: -from }}>
                            {node}
                        </div>
                    </div>
                );
            }),
        ),
        measure: createPortal(
            <div
                ref={box}
                aria-hidden
                inert
                data-print
                className="invisible fixed top-0"
                style={{ width, left: "-300mm" }}
            >
                {blocks.map(({ key, node }) => (
                    <div key={key} className="flow-root">
                        {node}
                    </div>
                ))}
            </div>,
            document.body,
        ),
    };
}

/** Một tờ A4 kèm chân trang. */
export function Sheet({
    children,
    foot,
    mark,
    count,
}: {
    children: ReactNode;
    /** Mã đơn và tên đơn. */
    foot: string;
    /** Tình trạng khi đơn chưa duyệt xong. */
    mark?: string;
    /** Trang thứ mấy trên tổng số. */
    count: string;
}) {
    return (
        <section
            data-sheet
            aria-label={`Trang ${count}`}
            className="relative overflow-hidden bg-white text-black"
            style={{ width: "210mm", height: "297mm" }}
        >
            <div className="absolute" style={{ ...edge, width }}>
                {children}
            </div>
            <footer
                data-print
                className="absolute bottom-[7mm] grid grid-cols-[1fr_auto_1fr] items-baseline gap-3 border-t pt-1"
                style={{ left: edge.left, width, fontSize: "9pt", lineHeight: "14px" }}
            >
                <span className="truncate">{foot}</span>
                <b>{mark}</b>
                <span className="text-end">Trang {count}</span>
            </footer>
        </section>
    );
}

/** Thu nhỏ một khung có kích thước cố định cho vừa bề ngang, không phóng to. */
export function Fit({
    width: w,
    height: h,
    children,
}: {
    width: number;
    height: number;
    children: ReactNode;
}) {
    const box = useRef<HTMLDivElement>(null);
    const [scale, setScale] = useState(1);
    useLayoutEffect(() => {
        const one = box.current;
        if (!one) return;
        const fit = () =>
            one.clientWidth && setScale(Math.min(1, one.clientWidth / w));
        fit();
        const watch = new ResizeObserver(fit);
        watch.observe(one);
        return () => watch.disconnect();
    }, [w]);
    return (
        <div ref={box} className="w-full min-w-0">
            <div
                className="mx-auto overflow-hidden shadow-layer"
                style={{ width: w * scale, height: h * scale }}
            >
                <div
                    style={{
                        width: w,
                        height: h,
                        transform: `scale(${scale})`,
                        transformOrigin: "0 0",
                    }}
                >
                    {children}
                </div>
            </div>
        </div>
    );
}
