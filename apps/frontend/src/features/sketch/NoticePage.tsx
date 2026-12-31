// Thông báo: danh sách ngắn mở từ chuông, và trang đầy đủ.
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Bell, CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Segments } from "@/components/ui/display";
import { EmptyState } from "@/components/ui/feedback";
import { cn } from "@/lib/utils";
import { Blank, PageTitle } from "./bits";
import { root, useSketch } from "./context";
import { useNotices, type Notice } from "./notices";

function Row({
    notice,
    fresh,
    onOpen,
}: {
    notice: Notice;
    fresh: boolean;
    onOpen: () => void;
}) {
    return (
        <button
            type="button"
            onClick={onOpen}
            className="flex min-h-11 w-full items-start gap-2 px-3 py-2 text-start text-sm hover:bg-surface-muted"
        >
            <span
                aria-hidden
                className={cn("mt-1.5 size-2 shrink-0 rounded-full", fresh && "bg-primary")}
            />
            <span className="min-w-0 flex-1 break-words">
                {fresh && <span className="sr-only">Chưa đọc: </span>}
                <span className={cn(fresh && "font-semibold")}>{notice.text}</span>
                <span className="block text-xs text-ink-secondary">{notice.when}</span>
            </span>
        </button>
    );
}
const groups = [
    ["todo", "Cần làm"],
    ["news", "Đã xảy ra"],
] as const;

export function Notices() {
    const { see } = useSketch();
    const { list, fresh, isNew } = useNotices();
    const navigate = useNavigate();
    const [only, setOnly] = useState<"all" | "new">("all");
    const shown = only === "new" ? fresh : list;
    return (
        <>
            <PageTitle title="Thông báo">
                <Button
                    variant="outline"
                    size="small"
                    className="ms-auto"
                    disabled={!fresh.length}
                    onClick={() => see(fresh.map(({ key }) => key))}
                >
                    <CheckCheck aria-hidden />
                    Đánh dấu tất cả đã đọc
                </Button>
            </PageTitle>
            {!list.length ? (
                <Blank
                    icon={Bell}
                    color="slate"
                    title="Chưa có thông báo nào"
                    description="Khi có việc cần bạn làm hoặc đơn của bạn có kết quả, thông báo hiện ở đây."
                />
            ) : (
                <div className="grid max-w-3xl gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                        <Segments
                            label="Lọc thông báo"
                            className="w-fit"
                            value={only}
                            options={[
                                { value: "all", label: `Tất cả (${list.length})` },
                                { value: "new", label: `Chưa đọc (${fresh.length})` },
                            ]}
                            onChange={setOnly}
                        />
                        <Link
                            to={`${root}/tai-khoan#nhan-thong-bao`}
                            className="text-sm text-info underline-offset-4 hover:underline"
                        >
                            Chọn thông báo muốn nhận
                        </Link>
                    </div>
                    {!shown.length && (
                        <Card>
                            <EmptyState
                                title="Bạn đã đọc hết"
                                description="Bấm Tất cả để xem lại các thông báo cũ."
                            />
                        </Card>
                    )}
                    {groups.map(([key, title]) => {
                        const part = shown.filter(({ group }) => group === key);
                        return (
                            part.length > 0 && (
                                <section key={key} aria-label={title}>
                                    <h2 className="mb-1 font-semibold">
                                        {title} ({part.length})
                                    </h2>
                                    <Card className="divide-y divide-border">
                                        {part.map((one) => (
                                            <Row
                                                key={one.key}
                                                notice={one}
                                                fresh={isNew(one)}
                                                onOpen={() => {
                                                    see([one.key]);
                                                    void navigate(one.to);
                                                }}
                                            />
                                        ))}
                                    </Card>
                                </section>
                            )
                        );
                    })}
                </div>
            )}
        </>
    );
}

/** Chuông ở đầu trang: mở danh sách ngắn. */
export function NoticeBell() {
    const { see } = useSketch();
    const { list, fresh, isNew } = useNotices();
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const [open, setOpen] = useState(false);
    const box = useRef<HTMLDivElement>(null);
    useEffect(() => setOpen(false), [pathname]);
    useEffect(() => {
        if (!open) return;
        const away = (event: PointerEvent) =>
            !box.current?.contains(event.target as Element) && setOpen(false);
        const escape = (event: KeyboardEvent) => {
            if (event.key !== "Escape") return;
            setOpen(false);
            box.current?.querySelector("button")?.focus();
        };
        document.addEventListener("pointerdown", away);
        document.addEventListener("keydown", escape);
        return () => {
            document.removeEventListener("pointerdown", away);
            document.removeEventListener("keydown", escape);
        };
    }, [open]);
    return (
        <div ref={box} className="relative shell:ms-auto">
            <button
                type="button"
                aria-expanded={open}
                aria-label={fresh.length ? `Thông báo, ${fresh.length} chưa đọc` : "Thông báo"}
                onClick={() => setOpen(!open)}
                className="relative grid size-11 place-items-center rounded-control text-ink-secondary hover:bg-surface-muted"
            >
                <Bell aria-hidden className="size-5" />
                {fresh.length > 0 && (
                    <span className="absolute end-0.5 top-0.5 rounded-full bg-primary px-1.5 text-xs leading-5 font-semibold text-primary-foreground">
                        {fresh.length}
                    </span>
                )}
            </button>
            {open && (
                <section
                    aria-label="Thông báo mới"
                    className="fixed inset-x-2 top-15 z-(--layer-toast) rounded-panel border border-border bg-surface shadow-layer shell:absolute shell:inset-x-auto shell:end-0 shell:top-12 shell:w-96"
                >
                    <div className="max-h-[60dvh] overflow-y-auto">
                        {groups.map(([key, title]) => {
                            const part = list.filter(({ group }) => group === key).slice(0, 4);
                            return (
                                part.length > 0 && (
                                    <div key={key} className="border-b border-border">
                                        <h2 className="px-3 pt-2 text-xs font-semibold text-ink-muted">
                                            {title}
                                        </h2>
                                        {part.map((one) => (
                                            <Row
                                                key={one.key}
                                                notice={one}
                                                fresh={isNew(one)}
                                                onOpen={() => {
                                                    see([one.key]);
                                                    setOpen(false);
                                                    void navigate(one.to);
                                                }}
                                            />
                                        ))}
                                    </div>
                                )
                            );
                        })}
                        {!list.length && (
                            <p className="p-4 text-sm text-ink-secondary">Chưa có thông báo nào.</p>
                        )}
                    </div>
                    <Link
                        to={`${root}/thong-bao`}
                        className="grid min-h-11 place-items-center text-sm font-semibold text-info hover:bg-surface-muted"
                    >
                        Xem tất cả
                    </Link>
                </section>
            )}
        </div>
    );
}
