import {
    createContext,
    useContext,
    useEffect,
    useRef,
    useState,
    type FormEvent,
    type MouseEvent,
    type PointerEvent,
} from "react";
import { ConfirmationDialog } from "@/components/ui/overlay";

const clock = (from: number, to: number) => {
    const seconds = Math.max(0, Math.floor((to - from) / 1000));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

/**
 * Đếm thao tác của người thử, chỉ trong bộ nhớ. Một lần nhấn chuột hoặc chạm là một lần bấm,
 * bấm nút bằng bàn phím và chọn một mục trong danh sách xổ xuống cũng vậy. Gõ chữ không tính.
 */
export function useMeter() {
    const [count, setCount] = useState(0);
    const [started, setStarted] = useState<number>();
    const [ended, setEnded] = useState<number>();
    const pointed = useRef(0);

    const begin = () => setStarted((at) => at ?? Date.now());
    const add = (target: EventTarget) => {
        if (ended || (target as Element).closest("[data-meter]")) return;
        begin();
        setCount((last) => last + 1);
    };
    return {
        count,
        started,
        ended,
        finish: () => setEnded((at) => at ?? Date.now()),
        handlers: {
            onKeyDownCapture: begin,
            onPointerUpCapture: (event: PointerEvent) => {
                pointed.current = event.timeStamp;
                if (event.button === 0) add(event.target);
            },
            onClickCapture: (event: MouseEvent) => {
                // Bấm bằng bàn phím không có pointerup ngay trước đó.
                if (
                    event.detail === 0 &&
                    event.timeStamp - pointed.current > 400
                )
                    add(event.target);
            },
            onChangeCapture: (event: FormEvent) => {
                if (event.target instanceof HTMLSelectElement)
                    add(event.target);
            },
        },
    };
}
export type Meter = Omit<ReturnType<typeof useMeter>, "handlers" | "finish"> & {
    hidden: boolean;
    hide: () => void;
    restart: () => void;
};

export const MeterContext = createContext<Meter | null>(null);

export function useClock({ started, ended }: Pick<Meter, "started" | "ended">) {
    const [now, setNow] = useState(0);
    const running = Boolean(started) && !ended;
    useEffect(() => {
        if (!running) return;
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [running]);
    return started ? clock(started, ended ?? now) : "0:00";
}

export function MeterBar() {
    const meter = useContext(MeterContext);
    return meter && !meter.hidden ? <Bar {...meter} /> : null;
}

function Bar({ count, started, ended, hide, restart }: Meter) {
    const time = useClock({ started, ended });
    const [asking, setAsking] = useState(false);
    const link =
        "min-h-6 font-semibold underline underline-offset-4 hover:text-ink";
    return (
        <div
            data-meter
            className="flex flex-wrap items-center gap-x-4 text-xs text-ink-muted"
        >
            <span>
                {ended ? "Đã phát hành sau " : "Đang thử: "}
                <b className="tabular-nums">{count}</b> lần bấm,{" "}
                <b className="tabular-nums">{time}</b>
            </span>
            <button
                type="button"
                className={link}
                onClick={() => setAsking(true)}
            >
                Làm lại từ đầu
            </button>
            <button
                type="button"
                className={link}
                title="Số đo vẫn được đếm và hiện lại khi phát hành"
                onClick={hide}
            >
                Ẩn dòng này
            </button>
            <ConfirmationDialog
                shown={asking}
                onDismiss={() => setAsking(false)}
                title="Làm lại từ đầu?"
                description="Mọi thứ đã nhập trong bản thử sẽ mất, số đo về 0."
                confirmLabel="Làm lại từ đầu"
                onConfirm={restart}
            />
        </div>
    );
}
