import { Field, Textarea } from "@/components/ui/form";
import { nodeName, type FlowNode } from "../sketch/flow";

/** Hỏi khi tên bước có vẻ chi tiền mà ô kiểm tra chi tiền đang tắt. */
export function PayChoice({
    node,
    onChange,
}: {
    node: FlowNode;
    onChange: (change: Partial<FlowNode>) => void;
}) {
    const { notPays } = node;
    return (
        <div className="grid gap-2 text-sm">
            <fieldset>
                <legend className="font-semibold break-words">
                    Bước “{nodeName(node)}” có chi tiền của công ty không?
                </legend>
                {[
                    {
                        label: "Bật kiểm tra chi tiền",
                        on: false,
                        next: { pays: true, notPays: undefined },
                    },
                    {
                        label: "Bước này không chi tiền",
                        on: notPays !== undefined,
                        next: { notPays: notPays ?? "" },
                    },
                ].map(({ label, on, next }) => (
                    <label
                        key={label}
                        className="flex min-h-11 items-center gap-3"
                    >
                        <input
                            type="radio"
                            name={`pay-${node.id}`}
                            className="size-5 accent-primary"
                            checked={on}
                            onChange={() => onChange(next)}
                        />
                        {label}
                    </label>
                ))}
            </fieldset>
            {notPays !== undefined && (
                <Field
                    label="Vì sao bước này không chi tiền"
                    required
                    error={
                        notPays.trim() ? undefined : "Viết lý do để phát hành."
                    }
                >
                    {(attributes) => (
                        <Textarea
                            {...attributes}
                            rows={2}
                            maxLength={200}
                            value={notPays}
                            onChange={(event) =>
                                onChange({ notPays: event.target.value })
                            }
                        />
                    )}
                </Field>
            )}
        </div>
    );
}
