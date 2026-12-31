import { useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Segments } from "@/components/ui/display";
import { useNextFocus } from "@/lib/focus";
import { insertAt, moveTo, replaceAt } from "@/lib/list";
import { cn } from "@/lib/utils";
import { builderCopy as copy } from "./builderCopy";
import { FieldItem, fieldLimit } from "./FieldEditor";
import { kindLabels } from "./formCopy";
import { FormPreview } from "./FormPreview";
import type { FieldKind, FormField, Typed } from "./forms";
import { kindIcons } from "./kinds";
import {
    copyField,
    newField,
    withKind,
    type DraftProblem,
    type TypeDraft,
} from "./typeDraft";

const panes = [
    { value: "edit", label: copy.edit },
    { value: "preview", label: copy.preview },
] as const;

const itemOf = (id: string) => `[data-field="${id}"]`;

/** Bên trái soạn từng ô, bên phải là đơn thật. Màn hình hẹp thì xem lần lượt. */
export function FormTab({
    draft,
    selected,
    onSelect,
    start,
    problems,
    trial,
    onTrial,
    onChange,
}: {
    draft: TypeDraft;
    selected?: string;
    onSelect: (id?: string) => void;
    /** Ô được mở sẵn, khi tới đây từ danh sách việc cần sửa. */
    start?: string;
    problems: DraftProblem[];
    trial: Typed;
    onTrial: (change: Typed) => void;
    onChange: (fields: FormField[], tag?: string) => void;
}) {
    const { fields } = draft;
    const [pane, setPane] = useState<"edit" | "preview">("edit");
    const list = useRef<HTMLDivElement>(null);
    const focusNext = useNextFocus(list);
    const shownFirst = useRef(selected);

    useEffect(() => {
        if (!start) return;
        const item = list.current?.querySelector(itemOf(start));
        item?.scrollIntoView?.({ block: "start" });
        item?.querySelector<HTMLElement>("[data-name]")?.focus({
            preventScroll: true,
        });
    }, [start]);
    useEffect(() => {
        // Lúc vừa mở trang thì giữ nguyên vị trí cuộn.
        if (selected === shownFirst.current) return;
        shownFirst.current = undefined;
        list.current
            ?.querySelector(itemOf(selected ?? ""))
            ?.scrollIntoView?.({ block: "nearest" });
    }, [selected]);

    function insert(index: number, field: FormField) {
        focusNext(`${itemOf(field.id)} [data-name]`);
        onChange(insertAt(fields, index, field));
        onSelect(field.id);
    }

    return (
        <div className="grid gap-4 split:grid-cols-[minmax(0,1fr)_clamp(35.25rem,56%,41rem)] split:gap-6">
            <Segments
                label={copy.panes}
                value={pane}
                options={panes}
                onChange={setPane}
                className="justify-self-start split:hidden"
            />
            <div
                ref={list}
                className={cn(
                    "grid min-w-0 content-start gap-4",
                    pane !== "edit" && "hidden split:grid",
                )}
            >
                <Card className="overflow-hidden">
                    {fields.length ? (
                        <ol
                            aria-label={copy.fieldList}
                            className="divide-y divide-border"
                        >
                            {fields.map((field, index) => (
                                <FieldItem
                                    key={field.id}
                                    field={field}
                                    fields={fields}
                                    index={index}
                                    open={field.id === selected}
                                    problems={problems
                                        .filter(({ key }) => key === field.id)
                                        .map(({ text }) => text)}
                                    onToggle={() =>
                                        onSelect(
                                            field.id === selected
                                                ? undefined
                                                : field.id,
                                        )
                                    }
                                    onChange={(next, tag) => {
                                        // Nội dung điền thử của kiểu cũ không đọc được ở kiểu mới.
                                        if (next.kind !== field.kind)
                                            onTrial({ [field.id]: "" });
                                        onChange(
                                            replaceAt(fields, index, next),
                                            tag,
                                        );
                                    }}
                                    onMove={(to) => {
                                        const acts = ["up", "down"].map(
                                            (act) =>
                                                `${itemOf(field.id)} [data-act="${act}"]:not(:disabled)`,
                                        );
                                        focusNext(
                                            ...(to < index
                                                ? acts
                                                : acts.reverse()),
                                        );
                                        onChange(moveTo(fields, index, to));
                                    }}
                                    onCopy={() =>
                                        insert(
                                            index + 1,
                                            copyField(
                                                field,
                                                field.label.trim() &&
                                                    copy.copyOf(
                                                        field.label.trim(),
                                                    ),
                                            ),
                                        )
                                    }
                                    onRemove={() => {
                                        const next =
                                            fields[index + 1] ??
                                            fields[index - 1];
                                        focusNext(
                                            next
                                                ? `${itemOf(next.id)} [data-row]`
                                                : "[data-kind]",
                                        );
                                        onSelect(undefined);
                                        onChange(replaceAt(fields, index));
                                    }}
                                />
                            ))}
                        </ol>
                    ) : (
                        <p className="p-4 text-sm text-ink-secondary">
                            {copy.noFields}
                        </p>
                    )}
                </Card>
                <div
                    role="group"
                    aria-label={copy.add}
                    className="flex flex-wrap items-center gap-2"
                >
                    <span
                        aria-hidden
                        className="inline-flex items-center gap-1 text-sm text-ink-secondary"
                    >
                        <Plus className="size-4" />
                        {copy.add}:
                    </span>
                    {Object.entries(kindLabels).map(([kind, label]) => {
                        const Icon = kindIcons[kind as FieldKind];
                        return (
                            <Button
                                key={kind}
                                data-kind
                                variant="outline"
                                size="small"
                                aria-label={copy.addKind(label)}
                                disabled={fields.length >= fieldLimit}
                                onClick={() =>
                                    insert(
                                        fields.length,
                                        withKind(newField(), kind as FieldKind),
                                    )
                                }
                            >
                                <Icon aria-hidden />
                                {label}
                            </Button>
                        );
                    })}
                    {fields.length >= fieldLimit && (
                        <p className="w-full text-sm text-ink-secondary">
                            {copy.full(fieldLimit)}
                        </p>
                    )}
                </div>
            </div>
            <FormPreview
                draft={draft}
                selected={selected}
                onSelect={onSelect}
                trial={trial}
                onTrial={onTrial}
                className={cn(
                    "min-w-0",
                    pane !== "preview" && "hidden split:block",
                )}
            />
        </div>
    );
}
