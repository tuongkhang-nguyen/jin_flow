import { useRef, useState, type ReactNode } from "react";
import { ui } from "@/i18n/ui";
import { Button, type ButtonVariant } from "./button";
import { Field, Textarea } from "./form";
import { Dialog } from "./overlay";

/** Xác nhận kèm lý do bắt buộc. */
export function ReasonDialog({
    trigger,
    triggerVariant,
    title,
    description,
    label,
    error,
    maxLength,
    confirmVariant,
    onConfirm,
    children,
}: {
    trigger: string;
    triggerVariant: ButtonVariant;
    title: string;
    description: string;
    label: string;
    /** Hiện khi người dùng để trống lý do. */
    error: string;
    maxLength?: number;
    confirmVariant: ButtonVariant;
    onConfirm: (reason: string) => void;
    /** Lựa chọn đứng trước ô lý do. */
    children?: ReactNode;
}) {
    const [reason, setReason] = useState("");
    const [invalid, setInvalid] = useState(false);
    const field = useRef<HTMLTextAreaElement>(null);
    return (
        <Dialog
            trigger={trigger}
            triggerVariant={triggerVariant}
            title={title}
            description={description}
            actions={(close) => (
                <>
                    <Button variant="outline" onClick={close}>
                        {ui.cancel}
                    </Button>
                    <Button
                        variant={confirmVariant}
                        onClick={() => {
                            if (!reason.trim()) {
                                setInvalid(true);
                                field.current?.focus();
                                return;
                            }
                            close();
                            onConfirm(reason.trim());
                        }}
                    >
                        {trigger}
                    </Button>
                </>
            )}
        >
            <div className="grid gap-4">
                {children}
                <Field
                    label={label}
                    required
                    error={invalid ? error : undefined}
                >
                    {(props) => (
                        <Textarea
                            {...props}
                            ref={field}
                            maxLength={maxLength}
                            value={reason}
                            onChange={(event) => {
                                setReason(event.target.value);
                                setInvalid(false);
                            }}
                        />
                    )}
                </Field>
            </div>
        </Dialog>
    );
}
