import { useEffect, useRef, useState } from "react";
import { Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Segments } from "@/components/ui/display";
import { cn } from "@/lib/utils";
import { builderCopy as copy } from "./builderCopy";
import { copy as requestCopy } from "./copy";
import { exampleAnswers } from "./examples";
import { typeCopy } from "./formCopy";
import { FormFields } from "./FormFields";
import { asked, type FormField, type Typed } from "./forms";
import { RequestAnswers } from "./RequestAnswers";
import { showWhenText, toDefinition, type TypeDraft } from "./typeDraft";

type View = keyof typeof copy.view;
const views = Object.entries(copy.view).map(([value, label]) => ({
    value: value as View,
    label,
}));

const named = (field: FormField): FormField => ({
    ...field,
    label: field.label || copy.unnamed,
    options: field.options?.filter(({ label }) => label),
    columns: field.columns?.map(named),
});

/** Đơn mà nhân viên và người duyệt sẽ thấy, dựng bằng chính các thành phần của họ. */
export function FormPreview({
    draft,
    selected,
    onSelect,
    trial,
    onTrial,
    className,
}: {
    draft: TypeDraft;
    selected?: string;
    onSelect: (id: string) => void;
    /** Những gì đang điền thử. */
    trial: Typed;
    onTrial: (change: Typed) => void;
    className?: string;
}) {
    const [view, setView] = useState<View>("requester");
    const scroller = useRef<HTMLDivElement>(null);
    const definition = toDefinition(draft);
    const fields = definition.fields.map(named);
    const shown = asked(fields, trial);
    const name = draft.name.trim() || typeCopy.newTitle;

    // Chỉ cuộn khung xem trước, không động tới trang.
    useEffect(() => {
        const box = scroller.current;
        const target = box?.querySelector(`[data-preview="${selected}"]`);
        if (!box) return;
        if (!target) {
            // Ô đang ẩn: dòng nói vì sao nằm ở đầu khung.
            box.scrollTop = 0;
            return;
        }
        const [frame, item] = [box, target].map((element) =>
            element.getBoundingClientRect(),
        ) as [DOMRect, DOMRect];
        const margin = 16;
        if (item.top < frame.top + margin || item.height > frame.height)
            box.scrollTop += item.top - frame.top - margin;
        else if (item.bottom > frame.bottom - margin)
            box.scrollTop += item.bottom - frame.bottom + margin;
    }, [selected, view, shown.length]);

    const hidden = fields.find(
        (field) => field.id === selected && !shown.includes(field),
    );
    const form = (
        <div className="grid gap-5">
            <Heading name={name} about={definition.description} />
            {shown.map((field) => (
                // Bấm hay đưa focus vào một ô thì mở đúng ô đó ở danh sách bên trái.
                <div
                    key={field.id}
                    data-preview={field.id}
                    className={cn(
                        "min-w-0 rounded-[1px]",
                        field.id === selected &&
                            "outline-2 outline-offset-8 outline-primary",
                    )}
                    onClick={() => onSelect(field.id)}
                    onFocus={() => onSelect(field.id)}
                >
                    <FormFields
                        fields={[field]}
                        typed={trial}
                        errors={{}}
                        onChange={(key, value) => onTrial({ [key]: value })}
                    />
                </div>
            ))}
            {!fields.length && (
                <p className="text-sm text-ink-secondary">{copy.noFields}</p>
            )}
            <div inert aria-hidden className="flex flex-wrap justify-end gap-2">
                <Button variant="outline">{requestCopy.saveDraft}</Button>
                <Button>{requestCopy.submit}</Button>
            </div>
        </div>
    );

    return (
        <section aria-label={copy.previewTitle} className={className}>
            <Card className="side-pane overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border px-4 py-2">
                    <h2 className="text-sm font-semibold">
                        {copy.previewTitle}
                    </h2>
                    <Segments
                        label={copy.views}
                        value={view}
                        options={views}
                        onChange={setView}
                    />
                </div>
                <div
                    ref={scroller}
                    role="region"
                    aria-label={copy.view[view]}
                    tabIndex={0}
                    className="grid content-start gap-4 overflow-y-auto p-4 -outline-offset-2"
                >
                    <p className="text-sm text-ink-secondary">
                        {view === "approver"
                            ? copy.approverHelp
                            : copy.requesterHelp}
                    </p>
                    {hidden && view !== "approver" && (
                        <div
                            role="status"
                            className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-surface-muted px-3 py-2 text-sm"
                        >
                            <span className="min-w-0 flex-1 basis-48">
                                {copy.hidden(
                                    hidden.label,
                                    showWhenText(hidden, fields) ?? "",
                                )}
                            </span>
                            {hidden.showWhen?.optionIds[0] && (
                                <Button
                                    size="small"
                                    variant="outline"
                                    onClick={() => {
                                        const { fieldId, optionIds } =
                                            hidden.showWhen ?? {};
                                        if (fieldId && optionIds?.[0])
                                            onTrial({
                                                [fieldId]: optionIds[0],
                                            });
                                    }}
                                >
                                    <Eye aria-hidden />
                                    {copy.reveal}
                                </Button>
                            )}
                        </div>
                    )}
                    {view === "requester" ? (
                        form
                    ) : view === "phone" ? (
                        <div className="mx-auto w-90 max-w-full rounded-panel border border-border bg-background p-4">
                            <Card className="p-4">{form}</Card>
                        </div>
                    ) : (
                        <div className="grid min-w-0 gap-6">
                            <Heading name={name} />
                            <RequestAnswers
                                requester={copy.exampleRequester}
                                fields={fields}
                                answers={exampleAnswers(fields, trial)}
                            />
                        </div>
                    )}
                </div>
            </Card>
        </section>
    );
}

function Heading({ name, about }: { name: string; about?: string | null }) {
    return (
        <div className="grid gap-1">
            <h3 className="text-section font-semibold break-words">{name}</h3>
            {about && <p className="text-sm text-ink-secondary">{about}</p>}
        </div>
    );
}
