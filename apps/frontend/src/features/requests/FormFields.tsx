import { DateInput } from "@/components/ui/date-input";
import { Field } from "@/components/ui/form";
import { FieldControl } from "./FieldControl";
import { formCopy as copy } from "./formCopy";
import { endKey, type FormField, type Typed } from "./forms";
import { TableInput } from "./TableField";

function hint(field: FormField) {
    return (
        [
            field.hint,
            field.kind === "NUMBER" && field.unit && copy.unit(field.unit),
            field.kind === "MONEY" && copy.money,
            field.kind === "LONG_TEXT" && copy.privacy,
        ]
            .filter(Boolean)
            .join(" ") || undefined
    );
}

/** Các ô của một loại đơn. name của ô là mã ô, dùng để đưa focus tới ô lỗi. */
export function FormFields({
    fields,
    typed,
    errors,
    onChange,
}: {
    fields: FormField[];
    typed: Typed;
    errors: Record<string, string | undefined>;
    onChange: (key: string, value: string) => void;
}) {
    return fields.map((field) => {
        const { id, kind, label, required } = field;
        if (kind === "TABLE")
            return (
                <TableInput
                    key={id}
                    table={field}
                    text={typed[id]}
                    errors={errors}
                    onChange={(value) => onChange(id, value)}
                />
            );
        if (kind === "PERIOD")
            return (
                <fieldset key={id} className="@container grid min-w-0 gap-2">
                    <legend className="mb-2 text-sm font-semibold">
                        {label}
                    </legend>
                    <div className="grid items-start gap-5 @md:grid-cols-2">
                        {[id, endKey(id)].map((key, index) => (
                            <Field
                                key={key}
                                label={index ? copy.to : copy.from}
                                required={required}
                                optional={!required}
                                hint={index ? undefined : hint(field)}
                                error={index ? undefined : errors[id]}
                            >
                                {(attributes) => (
                                    <DateInput
                                        {...attributes}
                                        name={key}
                                        label={`${label}: ${index ? copy.to : copy.from}`}
                                        value={typed[key] ?? ""}
                                        onChange={(value) =>
                                            onChange(key, value)
                                        }
                                    />
                                )}
                            </Field>
                        ))}
                    </div>
                </fieldset>
            );
        return (
            <Field
                key={id}
                label={label}
                required={required}
                optional={!required}
                hint={hint(field)}
                error={errors[id]}
            >
                {(attributes) => (
                    <FieldControl
                        {...attributes}
                        field={field}
                        name={id}
                        label={label}
                        value={typed[id] ?? ""}
                        onChange={(value) => onChange(id, value)}
                    />
                )}
            </Field>
        );
    });
}
