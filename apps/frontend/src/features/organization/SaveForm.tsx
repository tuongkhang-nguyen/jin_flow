import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { isOk, type ApiResult } from "@/lib/api";
import { apiMessage } from "../session/copy";
import { copy } from "./copy";

/** Form trong hộp thoại với trường do nơi gọi quản lý. submit trả undefined khi dữ liệu chưa hợp lệ. */
export function SaveForm({
    children,
    submitLabel = copy.save,
    submit,
    onSaved,
}: {
    children: ReactNode;
    submitLabel?: string;
    submit: () => Promise<ApiResult> | undefined;
    onSaved: () => void;
}) {
    const [sending, setSending] = useState(false);
    const [failure, setFailure] = useState<string>();
    return (
        <form
            noValidate
            className="grid gap-5"
            onSubmit={(event) => {
                event.preventDefault();
                if (sending) return;
                setFailure(undefined);
                const request = submit();
                if (!request) return;
                setSending(true);
                void request.then((result) => {
                    setSending(false);
                    if (isOk(result)) onSaved();
                    else setFailure(apiMessage(result));
                });
            }}
        >
            {children}
            {failure && (
                <div role="alert">
                    <Alert tone="error" title={copy.failed}>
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
