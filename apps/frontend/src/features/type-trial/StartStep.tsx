import { useState } from "react";
import { ClipboardPaste, Copy, FilePlus2, LayoutTemplate } from "lucide-react";
import { Card } from "@/components/ui/display";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { Button } from "@/components/ui/button";
import { fold } from "@/lib/text";
import { cn } from "@/lib/utils";
import { builderCopy } from "../requests/builderCopy";
import { KindTile, Tile, TypeTile } from "../sketch/palette";
import { isAsk } from "../sketch/sheet";
import { Choice, Footer } from "./layout";
import { FlowWords } from "./FlowWords";
import {
    fresh,
    fromPaper,
    guessKind,
    inUse,
    kindLabel,
    maxFields,
    pastedLines,
    templateSources,
    type Draft,
    type Source,
} from "./trial";

export type Start = {
    how: "template" | "blank" | "copy" | "paste";
    template: string;
    copy: string;
    name: string;
    lines: string;
};
export const firstStart: Start = {
    how: "template",
    template: templateSources[0]?.key ?? "",
    copy: "u:purchase",
    name: "",
    lines: "",
};

export function StartStep({
    start,
    onStart,
    made,
    draftName,
    edited,
    onMake,
    onContinue,
}: {
    start: Start;
    onStart: (change: Partial<Start>) => void;
    /** Điểm bắt đầu của đơn đang soạn. Trống khi chưa soạn đơn nào. */
    made?: string;
    draftName: string;
    /** Đơn đang soạn đã được sửa, nên không thay mà không hỏi. */
    edited: boolean;
    onMake: (draft: Draft, key: string) => void;
    onContinue: () => void;
}) {
    const [search, setSearch] = useState("");
    /** Đã bấm đi tiếp khi còn thiếu, nên hiện chỗ cần điền. */
    const [missing, setMissing] = useState(false);
    const [asking, setAsking] = useState(false);
    const { how } = start;
    const sources = how === "copy" ? inUse() : templateSources;
    const selected = sources.find(
        ({ key }) => key === (how === "copy" ? start.copy : start.template),
    );
    const lines = pastedLines(start.lines);
    const own = how === "blank" || how === "paste";
    const mustPaste = how === "paste" && !lines.length;
    const key = own
        ? `${how}:${start.name.trim()}\n${how === "paste" ? lines.join("\n") : ""}`
        : (selected?.key ?? "");
    const same = made === key;

    function make() {
        setAsking(false);
        if (own)
            onMake(
                fromPaper(start.name.trim(), how === "paste" ? lines : []),
                key,
            );
        else if (selected)
            onMake(
                {
                    ...fresh(selected),
                    name:
                        how === "copy"
                            ? builderCopy.copyOf(selected.name)
                            : selected.name,
                },
                key,
            );
    }

    function next() {
        if (same) return onContinue();
        if (own && (!start.name.trim() || mustPaste)) {
            setMissing(true);
            document
                .getElementsByName(
                    start.name.trim() ? "trial-lines" : "trial-name",
                )[0]
                ?.focus();
            return;
        }
        if (made && edited) setAsking(true);
        else make();
    }

    const found = sources.filter(({ name, category }) =>
        fold(`${name} ${category}`).includes(fold(search.trim())),
    );
    return (
        <>
            <div className="mb-5 grid gap-3 sm:grid-cols-2 split:grid-cols-4">
                <Choice
                    icon={<Tile icon={LayoutTemplate} color="indigo" />}
                    title="Mẫu có sẵn"
                    about={`${templateSources.length} mẫu theo nghiệp vụ, chọn rồi sửa.`}
                    chosen={how === "template"}
                    onChoose={() => onStart({ how: "template" })}
                />
                <Choice
                    icon={<Tile icon={FilePlus2} color="sky" />}
                    title="Đơn trống"
                    about="Bắt đầu từ tờ trắng, thêm từng ô."
                    chosen={how === "blank"}
                    onChoose={() => onStart({ how: "blank" })}
                />
                <Choice
                    icon={<Tile icon={Copy} color="teal" />}
                    title="Loại đơn đang dùng"
                    about="Chép một loại đơn của công ty rồi sửa."
                    chosen={how === "copy"}
                    onChoose={() => onStart({ how: "copy" })}
                />
                <Choice
                    icon={<Tile icon={ClipboardPaste} color="orange" />}
                    title="Dán danh sách mục"
                    about="Có tên các mục rồi, JinFlow tạo ô cho bạn."
                    chosen={how === "paste"}
                    onChoose={() => onStart({ how: "paste" })}
                />
            </div>
            {own ? (
                <Card className="mb-5 grid max-w-3xl gap-4 p-4">
                    {how === "paste" && (
                        <p className="text-sm text-ink-secondary">
                            Đã có đơn giấy hoặc file Word? Gõ hoặc dán tên các
                            mục, mỗi dòng một mục. JinFlow tạo ô cho bạn.
                        </p>
                    )}
                    <Field
                        label="Tên loại đơn"
                        required
                        error={
                            missing && !start.name.trim()
                                ? "Đặt tên cho loại đơn trước."
                                : undefined
                        }
                    >
                        {(attributes) => (
                            <Input
                                {...attributes}
                                key={how}
                                name="trial-name"
                                autoFocus
                                maxLength={100}
                                placeholder="Ví dụ: Đăng ký gửi xe"
                                value={start.name}
                                onChange={(event) =>
                                    onStart({ name: event.target.value })
                                }
                            />
                        )}
                    </Field>
                    {how === "paste" && (
                        <>
                            <Field
                                label="Các mục"
                                required
                                error={
                                    missing && mustPaste
                                        ? "Gõ ít nhất một mục."
                                        : undefined
                                }
                            >
                                {(attributes) => (
                                    <Textarea
                                        {...attributes}
                                        name="trial-lines"
                                        rows={6}
                                        className="min-h-36"
                                        placeholder={
                                            "Biển số xe\nLoại xe\nNgày bắt đầu gửi\nGhi chú"
                                        }
                                        value={start.lines}
                                        onChange={(event) =>
                                            onStart({
                                                lines: event.target.value,
                                            })
                                        }
                                    />
                                )}
                            </Field>
                            <PastedPreview lines={lines} />
                        </>
                    )}
                </Card>
            ) : (
                <div className="mb-5 grid items-start gap-5 split:grid-cols-[minmax(0,1fr)_23rem]">
                    <div className="grid min-w-0 gap-3">
                        <Input
                            type="search"
                            aria-label="Tìm"
                            placeholder="Tìm, ví dụ: mua hàng, cong tac"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                        />
                        <div className="grid gap-2 split:grid-cols-2">
                            {found.map((source) => {
                                const chosen = source === selected;
                                return (
                                    <div key={source.key} className="contents">
                                        <Choice
                                            icon={<TypeTile icon={source.icon} category={source.category} color={source.color} />}
                                            title={source.name}
                                            about={source.note}
                                            chosen={chosen}
                                            onChoose={() =>
                                                onStart(
                                                    how === "copy"
                                                        ? { copy: source.key }
                                                        : {
                                                              template:
                                                                  source.key,
                                                          },
                                                )
                                            }
                                        />
                                        {chosen && (
                                            <SourceDetail
                                                source={source}
                                                className="split:hidden"
                                            />
                                        )}
                                    </div>
                                );
                            })}
                            {!found.length && (
                                <p className="text-sm text-ink-secondary">
                                    Không có mẫu nào khớp. Thử từ khác, hoặc bắt
                                    đầu từ Đơn trống.
                                </p>
                            )}
                        </div>
                    </div>
                    {selected && (
                        <SourceDetail
                            source={selected}
                            className="sticky top-[calc(var(--header-height)+1rem)] hidden max-h-[calc(100dvh-var(--header-height)-8rem)] overflow-y-auto split:block"
                        />
                    )}
                </div>
            )}
            <Footer
                next={
                    same
                        ? "Tiếp: Nội dung đơn"
                        : how === "paste"
                          ? "Tạo ô và sang Nội dung đơn"
                          : how === "blank"
                            ? "Mở tờ đơn trống"
                            : how === "copy"
                            ? "Chép loại đơn này"
                            : "Dùng mẫu này"
                }
                note={
                    own || !selected
                        ? undefined
                        : `Đang chọn: ${selected.name}`
                }
                onNext={next}
            />
            <Dialog
                shown={asking}
                onDismiss={() => setAsking(false)}
                title="Thay đơn đang soạn?"
                description={`Bạn đang soạn dở “${draftName || "Chưa đặt tên"}”. Bắt đầu lại từ chỗ vừa chọn thì những gì đã sửa sẽ mất.`}
                actions={() => (
                    <>
                        <Button variant="outline" onClick={make}>
                            Bỏ đơn đang soạn, bắt đầu lại
                        </Button>
                        <Button
                            onClick={() => {
                                setAsking(false);
                                onContinue();
                            }}
                        >
                            Soạn tiếp đơn cũ
                        </Button>
                    </>
                )}
            />
        </>
    );
}

export function PastedPreview({ lines }: { lines: string[] }) {
    if (!lines.length) return null;
    return (
        <div role="status" className="grid gap-2 text-sm">
            <p className="font-semibold">
                Sẽ tạo {Math.min(lines.length, maxFields)} ô
            </p>
            <ul className="flex flex-wrap gap-2">
                {lines.slice(0, maxFields).map((line, index) => {
                    return (
                        <li
                            key={index}
                            className="inline-flex min-w-0 items-center gap-2 rounded-control bg-surface-muted px-2 py-1"
                        >
                            <KindTile kind={guessKind(line)} size="tiny" />
                            <span className="min-w-0 break-words">
                                {line}{" "}
                                <span className="text-ink-secondary">
                                    · {kindLabel(guessKind(line))}
                                </span>
                            </span>
                        </li>
                    );
                })}
            </ul>
            <p className="text-ink-secondary">
                JinFlow đoán kiểu trả lời theo tên. Bạn đổi được ở bước sau.
            </p>
        </div>
    );
}

function SourceDetail({
    source,
    className,
}: {
    source: Source;
    className?: string;
}) {
    const { name, description, fields, flow } = source;
    const titled = fields.some(({ kind }) => kind === "HEADING");
    return (
        <Card className={cn("p-4 text-sm", className)}>
            <div className="flex items-center gap-3">
                <TypeTile icon={source.icon} category={source.category} color={source.color} />
                <h2 className="text-section font-semibold">{name}</h2>
            </div>
            <p className="mt-2 text-ink-secondary">{description}</p>
            <h3 className="mt-4 mb-1 font-semibold">Người gửi điền</h3>
            <ul className="grid gap-1">
                {fields.map((field) => {
                    if (field.kind === "HEADING")
                        return (
                            <li
                                key={field.id}
                                className="mt-1.5 text-ink-secondary first:mt-0"
                            >
                                {field.label}
                                {field.folded && " · thu gọn"}
                            </li>
                        );
                    if (!isAsk(field) && titled) return null;
                    return (
                        <li key={field.id} className="flex gap-2">
                            <KindTile kind={field.kind} size="tiny" />
                            <span>
                                {field.label}{" "}
                                <span className="text-ink-secondary">
                                    · {kindLabel(field.kind)}
                                </span>
                            </span>
                        </li>
                    );
                })}
            </ul>
            <h3 className="mt-4 mb-1 font-semibold">Ai duyệt</h3>
            <FlowWords flow={flow} fields={fields} />
        </Card>
    );
}
