// Đặt điều kiện cho một bước hoặc một nhánh.
import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { branchText, newRule, type Rule } from "../sketch/flow";
import { openDepts } from "../sketch/people";
import {
    dotted,
    hasAmount,
    hasBudget,
    nameOf,
    type SheetField,
} from "../sketch/sheet";
import { optionFields } from "./trial";

type Change = (next: Partial<Rule>, tag?: string) => void;
const toggle = (list: string[], one: string) =>
    list.includes(one) ? list.filter((other) => other !== one) : [...list, one];

/** Phần chi tiết của điều kiện, theo cách xét đã chọn. */
export function RuleFields({
    rule,
    fields,
    focus,
    onChange,
    onAddAmount,
}: {
    rule: Rule;
    fields: SheetField[];
    /** Vừa chọn cách xét, nên đưa con trỏ vào ô đầu tiên. */
    focus?: boolean;
    onChange: Change;
    onAddAmount: () => void;
}) {
    const options = optionFields(fields);
    const asked = options.find(({ id }) => id === rule.field);
    if (rule.by === "money")
        return (
            <>
                {!hasAmount(fields) && (
                    <Alert
                        tone="warning"
                        title="Đơn chưa có ô Số tiền bắt buộc điền"
                    >
                        <Button
                            variant="outline"
                            size="small"
                            className="mt-2"
                            onClick={onAddAmount}
                        >
                            <Plus aria-hidden />
                            Thêm ô Số tiền vào đơn
                        </Button>
                    </Alert>
                )}
                <div className="grid max-w-md grid-cols-2 gap-3">
                    {(
                        [
                            ["from", "Từ (đồng)", "Ví dụ: 20.000.000"],
                            ["to", "Đến dưới (đồng)", "Để trống được"],
                        ] as const
                    ).map(([key, label, example]) => (
                        <Field key={key} label={label}>
                            {(attributes) => (
                                <Input
                                    {...attributes}
                                    autoFocus={focus && key === "from"}
                                    inputMode="numeric"
                                    maxLength={17}
                                    placeholder={example}
                                    value={rule[key]}
                                    onChange={(event) =>
                                        onChange(
                                            { [key]: dotted(event.target.value) },
                                            key,
                                        )
                                    }
                                />
                            )}
                        </Field>
                    ))}
                </div>
            </>
        );
    if (rule.by === "option")
        return (
            <div className="grid gap-1">
                <Select
                    aria-label="Ô trên đơn"
                    className="max-w-md"
                    value={rule.field}
                    onChange={(event) =>
                        onChange({ field: event.target.value, options: [] })
                    }
                >
                    {options.map((field) => (
                        <option key={field.id} value={field.id}>
                            {nameOf(field)}
                        </option>
                    ))}
                </Select>
                {asked?.options
                    ?.filter(({ label }) => label.trim())
                    .map(({ id, label }) => (
                        <Checkbox
                            key={id}
                            label={label}
                            checked={rule.options.includes(id)}
                            onChange={() =>
                                onChange({ options: toggle(rule.options, id) })
                            }
                        />
                    ))}
            </div>
        );
    if (rule.by === "dept")
        return (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-x-3">
                {openDepts().map((dept) => (
                    <Checkbox
                        key={dept}
                        label={dept}
                        checked={rule.depts.includes(dept)}
                        onChange={() =>
                            onChange({ depts: toggle(rule.depts, dept) })
                        }
                    />
                ))}
            </div>
        );
    return null;
}

const kinds = [
    ["all", "Mọi đơn"],
    ["money", "Theo tổng tiền"],
    ["option", "Theo lựa chọn trên đơn"],
    ["dept", "Theo phòng ban người gửi"],
] as const;

/** Khi nào cần bước này. Dùng ngay trên dòng của bước và trong bảng bên phải. */
export function WhenEditor({
    when,
    fields,
    onChange,
    onAddAmount,
}: {
    when?: Rule;
    fields: SheetField[];
    onChange: (next: Rule | undefined, tag?: string) => void;
    onAddAmount: () => void;
}) {
    const [fresh, setFresh] = useState(false);
    const options = optionFields(fields);
    const text = when && branchText(when, fields);
    return (
        <fieldset className="grid min-w-0 gap-3 text-sm">
            <legend className="mb-2 font-semibold">Khi nào cần bước này</legend>
            <div className="flex flex-wrap gap-1.5">
                {kinds.map(([by, label]) => (
                    <button
                        key={by}
                        type="button"
                        aria-pressed={(when?.by ?? "all") === by}
                        disabled={by === "option" && !options.length}
                        title={
                            by === "option" && !options.length
                                ? "Đơn chưa có danh sách chọn bắt buộc điền"
                                : undefined
                        }
                        onClick={() => {
                            setFresh(true);
                            if ((when?.by ?? "all") !== by)
                                onChange(
                                    by === "all"
                                        ? undefined
                                        : newRule({
                                              by,
                                              field:
                                                  by === "option"
                                                      ? options[0]?.id
                                                      : "",
                                          }),
                                );
                        }}
                        className="min-h-11 rounded-control border border-control bg-surface px-3 font-semibold hover:border-primary disabled:cursor-not-allowed disabled:border-transparent disabled:bg-disabled disabled:text-disabled-ink aria-pressed:border-primary aria-pressed:bg-selected aria-pressed:text-selected-ink shell:pointer-fine:min-h-8"
                    >
                        {label}
                    </button>
                ))}
            </div>
            {when && (
                <>
                    <RuleFields
                        key={when.by}
                        rule={when}
                        fields={fields}
                        focus={fresh}
                        onChange={(next, tag) =>
                            onChange({ ...when, ...next }, tag)
                        }
                        onAddAmount={onAddAmount}
                    />
                    {when.by === "money" && hasBudget(fields) && (
                        <Checkbox
                            label="Hoặc khi vượt ngân sách"
                            checked={Boolean(when.over)}
                            onChange={(event) =>
                                onChange({
                                    ...when,
                                    over: event.target.checked || undefined,
                                })
                            }
                        />
                    )}
                    <p role="status" className="text-ink-secondary">
                        {text
                            ? `Cần bước này ${text[0]!.toLowerCase()}${text.slice(1)}. Đơn khác thì bỏ qua.`
                            : "Chưa đặt điều kiện, nên tạm thời mọi đơn vẫn qua bước này."}
                    </p>
                </>
            )}
        </fieldset>
    );
}
