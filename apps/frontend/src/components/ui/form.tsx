import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ui } from "@/i18n/ui";

const control =
    "min-h-11 w-full rounded-control border border-control bg-surface px-3 py-2 text-base text-ink shell:text-sm aria-invalid:border-error disabled:bg-disabled disabled:text-disabled-ink read-only:bg-surface-muted";
const option =
    "flex min-h-11 items-center gap-3 text-sm text-ink has-disabled:text-disabled-ink";

export function Label(props: ComponentProps<"label">) {
    return (
        <label
            {...props}
            className={cn("text-sm font-semibold", props.className)}
        />
    );
}

type FieldAttributes = {
    id: string;
    required?: boolean;
    "aria-describedby"?: string;
    "aria-invalid"?: true;
};

export function Field({
    label,
    hint,
    error,
    required,
    optional,
    children,
}: {
    label: string;
    hint?: string;
    error?: string;
    required?: boolean;
    optional?: boolean;
    children: (attributes: FieldAttributes) => ReactNode;
}) {
    const id = useId();
    const describedBy = [hint && `${id}-hint`, error && `${id}-error`]
        .filter(Boolean)
        .join(" ");
    return (
        <div className="grid min-w-0 gap-2">
            <Label htmlFor={id}>
                {label}{" "}
                {required || optional ? (
                    <span className="font-normal text-ink-muted">
                        ({required ? ui.required : ui.optional})
                    </span>
                ) : null}
            </Label>
            {children({
                id,
                required,
                "aria-describedby": describedBy || undefined,
                "aria-invalid": error ? true : undefined,
            })}
            {hint && (
                <p id={`${id}-hint`} className="text-sm text-ink-secondary">
                    {hint}
                </p>
            )}
            {error && (
                <p
                    id={`${id}-error`}
                    role="alert"
                    className="text-sm text-error"
                >
                    {error}
                </p>
            )}
        </div>
    );
}

export function Input(props: ComponentProps<"input">) {
    return <input {...props} className={cn(control, props.className)} />;
}

export function Textarea(props: ComponentProps<"textarea">) {
    return (
        <textarea
            {...props}
            className={cn(control, "min-h-20 resize-y", props.className)}
        />
    );
}

export function Select(props: ComponentProps<"select">) {
    return (
        <select
            {...props}
            className={cn(control, "read-only:bg-surface", props.className)}
        />
    );
}

type CheckProps = Omit<ComponentProps<"input">, "type"> & { label: string };

export function Checkbox({ label, ...props }: CheckProps) {
    return (
        <label className={option}>
            <input
                {...props}
                type="checkbox"
                className={cn(
                    "size-5 shrink-0 accent-primary",
                    props.className,
                )}
            />
            {label}
        </label>
    );
}

export function RadioGroup({
    legend,
    name,
    options,
    defaultValue,
    disabled,
}: {
    legend: string;
    name: string;
    options: readonly { value: string; label: string }[];
    defaultValue?: string;
    disabled?: boolean;
}) {
    return (
        <fieldset disabled={disabled}>
            <legend className="text-sm font-semibold">{legend}</legend>
            {options.map(({ value, label }) => (
                <label className={option} key={value}>
                    <input
                        className="size-5 accent-primary"
                        type="radio"
                        name={name}
                        value={value}
                        defaultChecked={value === defaultValue}
                    />
                    {label}
                </label>
            ))}
        </fieldset>
    );
}

export function Switch({ label, ...props }: CheckProps) {
    return (
        <label className={option}>
            <input
                {...props}
                type="checkbox"
                role="switch"
                className={cn("peer sr-only", props.className)}
            />
            <span
                aria-hidden
                className="relative h-6 w-11 shrink-0 rounded-full bg-control after:absolute after:inset-s-1 after:top-1 after:size-4 after:rounded-full after:bg-surface after:transition-transform peer-checked:bg-primary peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-disabled:bg-disabled"
            />
            {label}
        </label>
    );
}
