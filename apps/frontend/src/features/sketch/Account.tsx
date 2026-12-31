import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useLocation } from "react-router";
import { Check, Eraser, ImageUp } from "lucide-react";
import { PageHeader } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/display";
import { Switch } from "@/components/ui/form";
import { ConfirmationDialog } from "@/components/ui/overlay";
import { me } from "./data";
import { useSketch } from "./context";
import { infoKind } from "./notices";
import { SignCell } from "./signing";

const size = { width: 600, height: 240 };

const todos = [
    ["Đơn cần duyệt hoặc cần làm", "Đơn mới tới, sắp hết hạn, quá hạn, cần gắn bản đã ký."],
    ["Đơn bị trả lại và câu hỏi", "Đơn cần sửa, có người hỏi hoặc trả lời bạn."],
    ["Kết quả đơn của bạn", "Đơn được duyệt hoặc bị từ chối."],
    ["Nhờ duyệt thay và bàn giao", "Có người nhờ duyệt thay hoặc giao việc cho bạn."],
];
/** Chọn thông báo muốn nhận. Việc cần làm thì không tắt được. */
function NoticeChoice() {
    const { muted, mute, unsaved } = useSketch();
    const { hash } = useLocation();
    const box = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (hash !== "#nhan-thong-bao") return;
        const timer = setTimeout(() => box.current?.scrollIntoView({ block: "center" }));
        return () => clearTimeout(timer);
    }, [hash]);
    const row = "flex flex-wrap items-center justify-between gap-x-4 py-2";
    return (
        <div ref={box} id="nhan-thong-bao">
            <Card className="mt-4 grid max-w-4xl gap-2 p-4 text-sm shell:p-5">
                <h2 className="text-section font-semibold">Nhận thông báo</h2>
                <ul className="divide-y divide-border">
                    <li className={row}>
                        <span className="min-w-0 flex-1 basis-56">
                            <b className="block">Đơn được báo tin</b>
                            <span className="text-ink-secondary">
                                Đơn báo cho bạn, không cần bạn duyệt. Tắt thì vẫn
                                xem được ở mục Đơn được báo tin.
                            </span>
                        </span>
                        <Switch
                            label={muted.includes(infoKind) ? "Đang tắt" : "Đang bật"}
                            aria-label="Nhận thông báo Đơn được báo tin"
                            checked={!muted.includes(infoKind)}
                            onChange={(event) => {
                                mute(infoKind, !event.target.checked);
                                unsaved(
                                    event.target.checked
                                        ? "Đã bật thông báo đơn được báo tin"
                                        : "Đã tắt thông báo đơn được báo tin",
                                );
                            }}
                        />
                    </li>
                    {todos.map(([name, about]) => (
                        <li key={name} className={row}>
                            <span className="min-w-0 flex-1 basis-56">
                                <b className="block">{name}</b>
                                <span className="text-ink-secondary">{about}</span>
                            </span>
                            <span className="text-ink-secondary">Luôn nhận</span>
                        </li>
                    ))}
                </ul>
            </Card>
        </div>
    );
}

export function Account() {
    const { signatures, signAs, unsaved } = useSketch();
    const saved = signatures[me];
    const board = useRef<HTMLCanvasElement>(null);
    const picker = useRef<HTMLInputElement>(null);
    const drawing = useRef(false);
    /** Chữ ký đang thử, chưa dùng. */
    const [draft, setDraft] = useState<string>();
    const [problem, setProblem] = useState<string>();

    const point = (event: PointerEvent<HTMLCanvasElement>) => {
        const box = event.currentTarget.getBoundingClientRect();
        return [
            ((event.clientX - box.left) / box.width) * size.width,
            ((event.clientY - box.top) / box.height) * size.height,
        ] as const;
    };
    function clear() {
        board.current
            ?.getContext("2d")
            ?.clearRect(0, 0, size.width, size.height);
        setDraft(undefined);
        setProblem(undefined);
    }
    function finish() {
        if (!drawing.current) return;
        drawing.current = false;
        setDraft(board.current?.toDataURL("image/png"));
    }
    function upload(file?: File) {
        if (!file) return;
        if (!["image/png", "image/jpeg"].includes(file.type))
            return setProblem("Chọn ảnh PNG hoặc JPG.");
        if (file.size > 2_000_000)
            return setProblem("Ảnh lớn hơn 2 MB, hãy chọn ảnh nhỏ hơn.");
        const reader = new FileReader();
        reader.onload = () => {
            clear();
            setDraft(String(reader.result));
        };
        reader.onerror = () => setProblem("Không đọc được ảnh này.");
        reader.readAsDataURL(file);
    }
    const shown = draft ?? saved;

    return (
        <>
            <PageHeader title="Tài khoản của tôi" />
            <Card className="grid max-w-4xl gap-4 p-4 shell:p-5">
                <div>
                    <h2 className="text-section font-semibold">
                        Chữ ký của tôi
                    </h2>
                    <p className="text-sm text-ink-secondary">
                        Dùng cho ô ký khi bạn gửi hoặc duyệt đơn.
                    </p>
                </div>
                <div className="grid items-start gap-5 shell:grid-cols-[minmax(0,1fr)_15rem]">
                    <div className="grid gap-3">
                        <div className="relative">
                            <canvas
                                ref={board}
                                {...size}
                                aria-label="Khung vẽ chữ ký"
                                onPointerDown={(event) => {
                                    const pen =
                                        event.currentTarget.getContext("2d");
                                    if (!pen || event.button) return;
                                    event.currentTarget.setPointerCapture(
                                        event.pointerId,
                                    );
                                    // Đang xem ảnh tải lên thì nét vẽ mới thay ảnh đó.
                                    drawing.current = true;
                                    pen.lineWidth = 4;
                                    pen.lineCap = "round";
                                    pen.lineJoin = "round";
                                    pen.strokeStyle = "#172033";
                                    pen.beginPath();
                                    pen.moveTo(...point(event));
                                    pen.lineTo(...point(event));
                                    pen.stroke();
                                }}
                                onPointerMove={(event) => {
                                    if (!drawing.current) return;
                                    const pen =
                                        event.currentTarget.getContext("2d");
                                    pen?.lineTo(...point(event));
                                    pen?.stroke();
                                }}
                                onPointerUp={finish}
                                onPointerCancel={finish}
                                className="aspect-[5/2] w-full cursor-crosshair touch-none rounded-panel border-2 border-dashed border-control bg-surface"
                            />
                            {!draft && (
                                <p className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-sm text-ink-secondary">
                                    Vẽ chữ ký ở đây bằng chuột hoặc ngón tay
                                </p>
                            )}
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <Button
                                variant="outline"
                                disabled={!draft}
                                onClick={clear}
                            >
                                <Eraser aria-hidden />
                                Vẽ lại
                            </Button>
                            <Button
                                variant="outline"
                                onClick={() => picker.current?.click()}
                            >
                                <ImageUp aria-hidden />
                                Tải ảnh lên
                            </Button>
                            <input
                                ref={picker}
                                type="file"
                                accept="image/png,image/jpeg"
                                hidden
                                onChange={(event) => {
                                    upload(event.target.files?.[0]);
                                    event.target.value = "";
                                }}
                            />
                            <Button
                                className="ms-auto"
                                disabled={!draft}
                                onClick={() => {
                                    signAs(draft);
                                    clear();
                                    unsaved("Đã dùng chữ ký này");
                                }}
                            >
                                <Check aria-hidden />
                                Dùng chữ ký này
                            </Button>
                        </div>
                        {problem && (
                            <p role="alert" className="text-sm text-error">
                                {problem}
                            </p>
                        )}
                    </div>
                    <div className="grid gap-2">
                        <h3 className="text-sm font-semibold">
                            {draft
                                ? "Xem thử trên ô ký"
                                : saved
                                  ? "Chữ ký đang dùng"
                                  : "Chưa có chữ ký"}
                        </h3>
                        <div className="rounded-panel border border-border">
                            <SignCell
                                step={{
                                    who: me,
                                    what: "Duyệt",
                                    state: "done",
                                    when: "08:30 28/12",
                                }}
                                signing="image"
                                signature={shown}
                            />
                        </div>
                        {!shown && (
                            <p className="text-sm text-ink-secondary">
                                Khi chưa có chữ ký, ô ký hiện dấu “Đã duyệt”.
                            </p>
                        )}
                        {saved && !draft && (
                            <ConfirmationDialog
                                trigger="Xóa chữ ký"
                                triggerVariant="ghost"
                                title="Xóa chữ ký của bạn?"
                                description="Đơn duyệt sau này sẽ hiện dấu “Đã duyệt” cho tới khi bạn thêm chữ ký mới."
                                confirmLabel="Xóa chữ ký"
                                onConfirm={() => signAs()}
                            />
                        )}
                    </div>
                </div>
            </Card>
            <NoticeChoice />
        </>
    );
}
