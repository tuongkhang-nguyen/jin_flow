import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/form";
import { isOk, type ApiResult } from "@/lib/api";
import { apiMessage, copy } from "./copy";

export type FormField = {
    name: string;
    label: string;
    type?: "email" | "password" | "text";
    autoComplete?: string;
    hint?: string;
    maxLength?: number;
};

/** Form ngắn gửi một yêu cầu API, có lỗi theo trường và lỗi chung. */
export function ApiForm({
    fields,
    submitLabel,
    submit,
    onSuccess,
    children,
}: {
    fields: readonly FormField[];
    submitLabel: string;
    submit: (values: FormData) => Promise<ApiResult>;
    onSuccess: (body: unknown) => void;
    children?: ReactNode;
}) {
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [failure, setFailure] = useState<string>();
    const [sending, setSending] = useState(false);

    async function handle(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (sending) return;
        const form = event.currentTarget;
        const values = new FormData(form);
        const found: Record<string, string> = {};
        for (const { name, label, type } of fields) {
            const value = String(values.get(name) ?? "").trim();
            if (!value) found[name] = copy.fillIn(label);
            else if (type === "email" && !/^[^\s@]+@[^\s@]+$/.test(value))
                found[name] = copy.invalidEmail;
            // Mật khẩu giữ nguyên khoảng trắng người dùng nhập.
            if (type !== "password") values.set(name, value);
        }
        setErrors(found);
        setFailure(undefined);
        const first = fields.find(({ name }) => found[name]);
        if (first) {
            const control = form.elements.namedItem(first.name);
            if (control instanceof HTMLElement) control.focus();
            return;
        }
        setSending(true);
        const result = await submit(values);
        setSending(false);
        if (isOk(result)) onSuccess(result.body);
        else setFailure(apiMessage(result));
    }

    return (
        <form
            noValidate
            className="grid max-w-(--form-width) gap-5"
            onSubmit={(event) => void handle(event)}
        >
            {fields.map(({ name, label, hint, type = "text", ...input }) => (
                <Field
                    key={name}
                    label={label}
                    hint={hint}
                    error={errors[name]}
                    required
                >
                    {(attributes) => (
                        <Input
                            {...attributes}
                            {...input}
                            name={name}
                            type={type}
                        />
                    )}
                </Field>
            ))}
            {children}
            {failure && (
                <div role="alert">
                    <Alert tone="error" title="Chưa thực hiện được">
                        {failure}
                    </Alert>
                </div>
            )}
            <Button
                type="submit"
                loading={sending}
                className="justify-self-start"
            >
                {submitLabel}
            </Button>
        </form>
    );
}
