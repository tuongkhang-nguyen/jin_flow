import type { ComponentProps } from "react";
import { DateInput } from "@/components/ui/date-input";
import { Input, Select, Textarea } from "@/components/ui/form";
import { formCopy as copy } from "./formCopy";
import type { FormField } from "./forms";

/** Chỗ nhập của một ô đơn lẻ: mọi kiểu trừ khoảng ngày và bảng. */
export function FieldControl({
    field: { kind, options },
    label,
    onChange,
    ...attributes
}: {
    field: FormField;
    label: string;
    value: string;
    onChange: (value: string) => void;
} & Pick<
    ComponentProps<"input">,
    | "id"
    | "name"
    | "required"
    | "aria-label"
    | "aria-describedby"
    | "aria-invalid"
>) {
    const typed = (event: { target: { value: string } }) =>
        onChange(event.target.value);
    switch (kind) {
        case "DATE":
            return (
                <DateInput {...attributes} label={label} onChange={onChange} />
            );
        case "CHOICE":
            return (
                <Select {...attributes} onChange={typed}>
                    <option value="">{copy.choose}</option>
                    {options?.map((option) => (
                        <option key={option.id} value={option.id}>
                            {option.label}
                        </option>
                    ))}
                </Select>
            );
        case "LONG_TEXT":
            return (
                <Textarea {...attributes} maxLength={2000} onChange={typed} />
            );
        default:
            return (
                <Input
                    {...attributes}
                    maxLength={kind === "TEXT" ? 200 : 20}
                    inputMode={
                        kind === "NUMBER"
                            ? "decimal"
                            : kind === "MONEY"
                              ? "numeric"
                              : undefined
                    }
                    onChange={typed}
                />
            );
    }
}
