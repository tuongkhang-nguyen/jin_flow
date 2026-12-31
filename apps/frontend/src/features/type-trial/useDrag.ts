import {
    useEffect,
    useRef,
    useState,
    type PointerEvent,
    type RefObject,
} from "react";
import type { SheetKind } from "../sketch/sheet";

/** Đang kéo một ô có sẵn, hoặc một kiểu trả lời từ bảng bên phải. */
export type Source = { id?: string; kind?: SheetKind; label: string };
type Drag = { source: Source; x: number; y: number; to?: number };
const edge = { top: 150, bottom: 170, speed: 7 };

/** Kéo thả bằng Pointer Events. to là vị trí sẽ thả, đếm trên danh sách còn nguyên. */
export function useDrag(
    box: RefObject<HTMLElement | null>,
    onDrop: (source: Source, to: number) => void,
) {
    const [drag, setDrag] = useState<Drag>();
    const live = useRef<Drag & { startX: number; startY: number }>(undefined);
    const moved = useRef(false);

    function measure() {
        const now = live.current;
        if (!now || !moved.current) return;
        const sheet = box.current?.getBoundingClientRect();
        const items = [
            ...(box.current?.querySelectorAll<HTMLElement>("[data-item]") ??
                []),
        ];
        // Kiểu mới chỉ thả được trên tờ đơn.
        const inside =
            sheet &&
            now.x > sheet.left &&
            now.x < sheet.right &&
            now.y > sheet.top - 40;
        const before = items.findIndex((item) => {
            const { top, bottom, left, width, height } =
                item.getBoundingClientRect();
            const beside = sheet && width < sheet.width * 0.6;
            return beside
                ? now.y < top || (now.y < bottom && now.x < left + width / 2)
                : now.y < top + height / 2;
        });
        now.to =
            now.source.kind && !inside
                ? undefined
                : before < 0
                  ? items.length
                  : before;
        setDrag({ source: now.source, x: now.x, y: now.y, to: now.to });
    }
    const latest = useRef(measure);
    useEffect(() => {
        latest.current = measure;
    });

    const active = Boolean(drag);
    useEffect(() => {
        if (!active) return;
        let frame = requestAnimationFrame(function step() {
            const y = live.current?.y ?? window.innerHeight / 2;
            const by =
                y < edge.top
                    ? -edge.speed
                    : y > window.innerHeight - edge.bottom
                      ? edge.speed
                      : 0;
            if (by) {
                window.scrollBy(0, by);
                latest.current();
            }
            frame = requestAnimationFrame(step);
        });
        const cancel = (event: KeyboardEvent) => {
            if (event.key !== "Escape") return;
            live.current = undefined;
            setDrag(undefined);
        };
        window.addEventListener("keydown", cancel);
        return () => {
            cancelAnimationFrame(frame);
            window.removeEventListener("keydown", cancel);
        };
    }, [active]);

    const handle = (source: Source) => ({
        onPointerDown: (event: PointerEvent<HTMLElement>) => {
            moved.current = false;
            // Ngón tay kéo trên bảng là để cuộn bảng.
            if (event.button || (source.kind && event.pointerType === "touch"))
                return;
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            const { clientX: x, clientY: y } = event;
            live.current = { source, x, y, startX: x, startY: y };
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
            if (now && moved.current && now.to !== undefined)
                onDrop(now.source, now.to);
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
