import { useRef, useState, type ReactNode } from "react";
import {
    Button,
    type ButtonSize,
    type ButtonVariant,
} from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Input, Label } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import type { ApiResult } from "@/lib/api";
import { ApiForm, type FormField } from "./ApiForm";

const text = {
    link: "Liên kết dùng một lần",
    warningTitle: "Chỉ hiển thị một lần",
    warning:
        "Sao chép và gửi riêng cho đúng người nhận. Ai có liên kết này đều dùng được.",
    copy: "Sao chép",
    copied: "Đã sao chép",
    again: "Tạo liên kết khác",
};

/** Hộp thoại tạo liên kết dùng một lần: lời mời hoặc đặt lại mật khẩu. */
export function LinkDialog({
    trigger,
    triggerLabel,
    triggerVariant,
    triggerSize,
    title,
    description,
    fields,
    children,
    submitLabel,
    submit,
    link,
    onIssued,
}: {
    trigger: string;
    triggerLabel?: string;
    triggerVariant?: ButtonVariant;
    triggerSize?: ButtonSize;
    title: string;
    description: string;
    fields: readonly FormField[];
    children?: ReactNode;
    submitLabel: string;
    submit: (values: FormData) => Promise<ApiResult>;
    link: (body: unknown) => string;
    onIssued?: () => void;
}) {
    const [issued, setIssued] = useState<string>();
    const [copied, setCopied] = useState(false);
    const input = useRef<HTMLInputElement>(null);

    async function copyLink() {
        input.current?.select();
        try {
            await navigator.clipboard.writeText(issued ?? "");
            setCopied(true);
        } catch {
            // Trình duyệt chặn clipboard: liên kết vẫn đang được chọn để chép tay.
        }
    }

    return (
        <Dialog
            trigger={trigger}
            triggerLabel={triggerLabel}
            triggerVariant={triggerVariant}
            triggerSize={triggerSize}
            title={title}
            description={description}
        >
            {issued ? (
                <div className="grid gap-4">
                    <div role="status">
                        <Alert tone="warning" title={text.warningTitle}>
                            {text.warning}
                        </Alert>
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="one-time-link">{text.link}</Label>
                        <Input
                            id="one-time-link"
                            ref={input}
                            readOnly
                            value={issued}
                            onFocus={(event) => event.target.select()}
                        />
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button onClick={() => void copyLink()}>
                            {copied ? text.copied : text.copy}
                        </Button>
                        <Button
                            variant="outline"
                            onClick={() => {
                                setIssued(undefined);
                                setCopied(false);
                            }}
                        >
                            {text.again}
                        </Button>
                    </div>
                </div>
            ) : (
                <ApiForm
                    fields={fields}
                    submitLabel={submitLabel}
                    submit={submit}
                    onSuccess={(body) => {
                        setIssued(window.location.origin + link(body));
                        onIssued?.();
                    }}
                >
                    {children}
                </ApiForm>
            )}
        </Dialog>
    );
}
