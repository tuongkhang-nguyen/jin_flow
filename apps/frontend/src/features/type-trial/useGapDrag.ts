import { useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import { mainOnly, type NodeAct } from "../sketch/flow";

/** Đang kéo một bước có sẵn (có id), hoặc một loại bước từ bảng bên phải. */
export type Piece = { id?: string; act: NodeAct; label: string };
type Drag = { piece: Piece; x: number; y: number; to?: string };

/** Kéo thả vào khe gần nhất của sơ đồ. Mỗi khe ghi data-gap="mã nhánh|vị trí". */
export function useGapDrag(
    box: RefObject<HTMLElement | null>,
    onDrop: (piece: Piece, key: string, index: number) => void,
) {
    const [drag, setDrag] = useState<Drag>();
    const live = useRef<Drag & { startX: number; startY: number }>(undefined);
    const moved = useRef(false);

    function measure() {
        const now = live.current;
        if (!now || !moved.current) return;
        let best = now.piece.id ? Infinity : 140;
        now.to = undefined;
        for (const gap of box.current?.querySelectorAll<HTMLElement>(
            "[data-gap]",
        ) ?? []) {
            const name = gap.dataset.gap ?? "";
            if (mainOnly(now.piece.act) && !name.startsWith("|")) continue;
            const { left, right, top, bottom } = gap.getBoundingClientRect();
            const away = Math.hypot(
                Math.max(left - now.x, 0, now.x - right),
                now.y - (top + bottom) / 2,
            );
            if (away < best) {
                best = away;
                now.to = name;
            }
        }
        setDrag({ piece: now.piece, x: now.x, y: now.y, to: now.to });
    }
    const active = Boolean(drag);
    useEffect(() => {
        if (!active) return;
        const timer = setInterval(() => {
            const y = live.current?.y ?? 300;
            if (y < 150) window.scrollBy(0, -10);
            else if (y > window.innerHeight - 150) window.scrollBy(0, 10);
        }, 16);
        const cancel = (event: KeyboardEvent) => {
            if (event.key !== "Escape") return;
            live.current = undefined;
            setDrag(undefined);
        };
        window.addEventListener("keydown", cancel);
        return () => {
            clearInterval(timer);
            window.removeEventListener("keydown", cancel);
        };
    }, [active]);

    const handle = (piece: Piece) => ({
        onPointerDown: (event: PointerEvent<HTMLElement>) => {
            moved.current = false;
            // Ngón tay kéo là để cuộn. Trên điện thoại đổi chỗ bằng nút Lên, Xuống.
            if (event.button || event.pointerType === "touch") return;
            event.currentTarget.setPointerCapture(event.pointerId);
            const { clientX: x, clientY: y } = event;
            live.current = { piece, x, y, startX: x, startY: y };
        },
        onPointerMove: (event: PointerEvent<HTMLElement>) => {
            const now = live.current;
            if (!now) return;
            now.x = event.clientX;
            now.y = event.clientY;
            if (Math.hypot(now.x - now.startX, now.y - now.startY) > 5)
                moved.current = true;
            measure();
        },
        onPointerUp: () => {
            const now = live.current;
            live.current = undefined;
            setDrag(undefined);
            if (!now || !moved.current || now.to === undefined) return;
            const [key = "", index = "0"] = now.to.split("|");
            onDrop(now.piece, key, Number(index));
        },
        onPointerCancel: () => {
            live.current = undefined;
            setDrag(undefined);
        },
    });
    /** Trình duyệt vẫn báo một lần bấm sau khi kéo xong, lần đó không tính. */
    const wasDrag = () => {
        const was = moved.current;
        moved.current = false;
        return was;
    };
    return { drag, handle, wasDrag };
}
