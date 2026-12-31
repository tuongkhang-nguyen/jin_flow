import {
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
    type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
    ChevronDown,
    FileText,
    History,
    Printer,
    ShoppingCart,
    X,
    type LucideIcon,
} from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { attached, AttachedPage, FileViewer } from "./attachments";
import { Fit, Sheet, usePages } from "./pages";
import { paperStyle, printStyle } from "./printing";
import { historyBlocks, sheetBlocks, type Printable } from "./PrintSheet";
import { linesOf, printed } from "./sheet";
import type { Turn } from "./status";

function FullScreen({
    title,
    bar,
    onClose,
    children,
}: {
    title: string;
    bar?: ReactNode;
    onClose: () => void;
    children: ReactNode;
}) {
    const box = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        const dialog = box.current;
        dialog?.showModal();
        return () => dialog?.close();
    }, []);
    return createPortal(
        <dialog
            ref={box}
            aria-label={title}
            onCancel={(event) => {
                // Hộp thoại xem tệp nằm trong này cũng báo đóng lên đây.
                if (event.target !== box.current) return;
                event.preventDefault();
                onClose();
            }}
            className="m-0 h-dvh max-h-none w-dvw max-w-none flex-col overflow-hidden bg-surface-muted text-start text-ink open:flex"
        >
            <div className="flex shrink-0 items-center gap-2 border-b border-border bg-surface px-4 py-2">
                <p className="min-w-0 flex-1 truncate font-semibold">{title}</p>
                {bar}
                <IconButton label="Đóng" onClick={onClose}>
                    <X aria-hidden />
                </IconButton>
            </div>
            {children}
        </dialog>,
        document.body,
    );
}

/** Cả tờ đơn trên toàn màn hình, phóng to để đọc. */
export const PaperDialog = ({
    title,
    onClose,
    children,
}: {
    title: string;
    onClose: () => void;
    children: ReactNode;
}) => (
    <FullScreen title={title} onClose={onClose}>
        <div className="min-h-0 flex-1 overflow-auto p-3 shell:p-6">
            <div className="mx-auto max-w-5xl [&_article]:max-w-none">
                {children}
            </div>
        </div>
    </FullScreen>
);

const sheetSize = { width: 794, height: 1123 };

/** Xem tờ đơn khi in ngay trong trang, đã chia tờ A4. */
export function PrintPreview({ doc, mark }: { doc: Printable; mark?: string }) {
    const { pages, measure } = usePages(sheetBlocks(doc));
    return (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 rounded-panel border border-border bg-surface-muted p-3">
            <style>{paperStyle}</style>
            {measure}
            {pages.map((page, at) => (
                <Fit key={at} {...sheetSize}>
                    <Sheet
                        foot={`${doc.code} · ${doc.look.name.trim()}`}
                        mark={mark}
                        count={`${at + 1}/${pages.length}`}
                    >
                        <div data-print>{page}</div>
                    </Sheet>
                </Fit>
            ))}
        </div>
    );
}

type Part = {
    key: string;
    icon: LucideIcon;
    name: string;
    pages: ReactNode[];
    /** Tờ đơn luôn được in. */
    always?: boolean;
    /** Word, Excel không in chung được. */
    office?: boolean;
    file?: boolean;
};

/** Xem đúng những tờ giấy sẽ in ra, chọn in kèm những gì, rồi in hoặc lưu PDF. */
export function PrintDialog({
    doc,
    related,
    turns,
    mark,
    onClose,
}: {
    doc: Printable;
    /** Đơn mua mà đơn này liên kết tới. */
    related?: Printable;
    /** Lịch sử theo từng lượt gửi. */
    turns: Turn[];
    /** Tình trạng ghi ở chân trang khi đơn chưa duyệt xong. */
    mark?: string;
    onClose: () => void;
}) {
    const names = [
        ...new Set(
            // Ô chỉ một số người xem được thì tệp cũng không in.
            printed(doc.fields)
                .filter(({ kind }) => kind === "FILES")
                .flatMap(({ id }) => linesOf(doc.typed[id])),
        ),
    ];
    const printable = names.filter((name) => !attached(name).office);
    const [chosen, setChosen] = useState<string[]>(printable);
    /** Điện thoại: đang mở cột chọn. */
    const [open, setOpen] = useState(false);
    const [viewing, setViewing] = useState<string>();
    /** Mục vừa bấm, chờ chia trang xong thì cuộn tới. */
    const [target, setTarget] = useState<string>();
    const view = useRef<HTMLDivElement>(null);

    const title = doc.look.name.trim() || "Đơn chưa đặt tên";
    const main = usePages(sheetBlocks(doc));
    const other = usePages(related ? sheetBlocks(related) : []);
    const past = usePages(historyBlocks(`${title}, số ${doc.code}`, turns));
    const print = (pages: ReactNode[]) =>
        pages.map((page, at) => (
            <div key={at} data-print>
                {page}
            </div>
        ));
    const parts: Part[] = [
        {
            key: "form",
            icon: FileText,
            name: "Tờ đơn",
            always: true,
            pages: print(main.pages),
        },
        ...names.map((name): Part => {
            const { icon, office, pages } = attached(name);
            return {
                key: name,
                icon,
                name,
                office,
                file: true,
                pages: pages.map((page, at) => (
                    <AttachedPage
                        key={at}
                        page={page}
                        label={`Đính kèm ${printable.indexOf(name) + 1}/${printable.length} · ${name} · trang ${at + 1}/${pages.length}`}
                    />
                )),
            };
        }),
        ...(related
            ? [
                  {
                      key: "related",
                      icon: ShoppingCart,
                      name: `${related.code.startsWith("TU") ? "Đơn tạm ứng" : "Đơn mua"} liên quan ${related.code}`,
                      pages: print(other.pages),
                  },
              ]
            : []),
        {
            key: "history",
            icon: History,
            name: "Lịch sử duyệt",
            pages: print(past.pages),
        },
    ];
    const isOn = ({ key, always }: Part) => always || chosen.includes(key);
    const all = parts
        .filter(isOn)
        .flatMap(({ key, pages }) => pages.map((page) => ({ key, page })));
    const total = `${all.length} trang`;
    const sheet = (at: number) => (
        <Sheet
            key={at}
            foot={`${doc.code} · ${title}`}
            mark={mark}
            count={`${at + 1}/${all.length}`}
        >
            {all[at]!.page}
        </Sheet>
    );

    useLayoutEffect(() => {
        if (!target) return;
        const page = view.current?.querySelector(
            `[data-of="${CSS.escape(target)}"]`,
        );
        if (!page) return;
        page.scrollIntoView({ block: "start" });
        setTarget(undefined);
    }, [target, all.length]);

    // Tên tệp PDF được gợi ý theo tên trang, nên đổi tạm trong lúc in.
    const fileName = `${doc.code} ${title}`;
    useEffect(() => {
        let before: string | undefined;
        const start = () => {
            before ??= document.title;
            document.title = fileName;
        };
        const end = () => {
            if (before !== undefined) document.title = before;
            before = undefined;
        };
        window.addEventListener("beforeprint", start);
        window.addEventListener("afterprint", end);
        return () => {
            end();
            window.removeEventListener("beforeprint", start);
            window.removeEventListener("afterprint", end);
        };
    }, [fileName]);

    const toggle = (key: string) =>
        setChosen((last) =>
            last.includes(key)
                ? last.filter((one) => one !== key)
                : [...last, key],
        );
    const show = (part: Part) => {
        if (!isOn(part)) toggle(part.key);
        setTarget(part.key);
        setOpen(false);
    };
    const files = parts.filter(({ file }) => file);
    const row = (part: Part) => {
        const { key, icon: Icon, name, always, office, pages } = part;
        return (
            <li key={key} className="flex items-center gap-2 py-1">
                <input
                    type="checkbox"
                    aria-label={`In ${name}`}
                    className="size-5 shrink-0 accent-primary"
                    checked={isOn(part)}
                    disabled={always || office}
                    onChange={() => toggle(key)}
                />
                <Icon aria-hidden className="size-4 shrink-0 text-ink-muted" />
                {office ? (
                    <>
                        <span className="min-w-0 flex-1 break-words">
                            {name}
                            <span className="block text-xs text-ink-secondary">
                                Mở tệp để in riêng
                            </span>
                        </span>
                        <Button
                            variant="outline"
                            size="small"
                            aria-label={`Xem ${name}`}
                            onClick={() => setViewing(name)}
                        >
                            Xem
                        </Button>
                    </>
                ) : (
                    <button
                        type="button"
                        title="Bấm để xem trang này"
                        className="flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-control px-1 text-start hover:bg-surface-muted"
                        onClick={() => show(part)}
                    >
                        <span className="min-w-0 flex-1 break-words">
                            {name}
                        </span>
                        <span className="shrink-0 text-xs text-ink-secondary">
                            {pages.length} trang
                        </span>
                    </button>
                )}
            </li>
        );
    };
    return (
        <FullScreen title={`Bản in: ${title} · ${doc.code}`} onClose={onClose}>
            <style>
                {paperStyle}
                {printStyle}
            </style>
            {main.measure}
            {other.measure}
            {past.measure}
            <div className="flex min-h-0 flex-1 flex-col split:flex-row-reverse">
                <aside
                    aria-label="In những gì"
                    className="flex max-h-[70%] shrink-0 flex-col border-b border-border bg-surface text-sm split:max-h-none split:w-80 split:border-s split:border-b-0"
                >
                    <button
                        type="button"
                        aria-expanded={open}
                        className="flex min-h-11 items-center gap-2 px-4 font-semibold split:hidden"
                        onClick={() => setOpen(!open)}
                    >
                        In những gì
                        <span className="font-normal text-ink-secondary">
                            {total}
                        </span>
                        <ChevronDown
                            aria-hidden
                            className={cn("ms-auto size-4", open && "rotate-180")}
                        />
                    </button>
                    <div
                        className={cn(
                            "min-h-0 flex-1 overflow-y-auto px-4 pb-3 split:block split:pt-4",
                            !open && "hidden",
                        )}
                    >
                        <h2 className="mb-2 hidden text-section font-semibold split:block">
                            In những gì
                        </h2>
                        <ul>{row(parts[0]!)}</ul>
                        {files.length > 0 && (
                            <section className="mt-3 border-t border-border pt-3">
                                <h3 className="font-semibold">Tệp đính kèm</h3>
                                {printable.length > 1 && (
                                    <div className="flex gap-1">
                                        <Button
                                            variant="ghost"
                                            size="small"
                                            className="-ms-2 px-2"
                                            onClick={() =>
                                                setChosen((last) => [
                                                    ...new Set([
                                                        ...last,
                                                        ...printable,
                                                    ]),
                                                ])
                                            }
                                        >
                                            Chọn tất cả
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="small"
                                            className="px-2"
                                            onClick={() =>
                                                setChosen((last) =>
                                                    last.filter(
                                                        (one) =>
                                                            !printable.includes(
                                                                one,
                                                            ),
                                                    ),
                                                )
                                            }
                                        >
                                            Bỏ tất cả
                                        </Button>
                                    </div>
                                )}
                                <ul>{files.map(row)}</ul>
                            </section>
                        )}
                        <section className="mt-3 border-t border-border pt-3">
                            <h3 className="font-semibold">In thêm</h3>
                            <ul>
                                {parts
                                    .filter(({ file, always }) => !file && !always)
                                    .map(row)}
                            </ul>
                        </section>
                    </div>
                    <div
                        className={cn(
                            "grid gap-2 border-t border-border p-4 split:grid",
                            !open && "hidden",
                        )}
                    >
                        <p role="status" className="font-semibold">
                            Tổng {total}
                        </p>
                        <Button onClick={() => window.print()}>
                            <Printer aria-hidden />
                            In hoặc lưu PDF
                        </Button>
                    </div>
                </aside>
                <div
                    ref={view}
                    className="grid min-h-0 min-w-0 flex-1 auto-rows-max grid-cols-[minmax(0,1fr)] gap-5 overflow-y-auto p-3 shell:p-6"
                >
                    {all.map(({ key }, at) => (
                        <div key={at} data-of={key} className="scroll-mt-3">
                            <Fit {...sheetSize}>{sheet(at)}</Fit>
                        </div>
                    ))}
                </div>
            </div>
            <FileViewer name={viewing} onClose={() => setViewing(undefined)} />
            {/* Đúng những tờ trên, chỉ hiện khi in. */}
            {createPortal(
                <div data-printout aria-hidden>
                    {all.map((_, at) => sheet(at))}
                </div>,
                document.body,
            )}
        </FullScreen>
    );
}
