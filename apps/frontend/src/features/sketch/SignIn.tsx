// Đăng nhập, tham gia công ty, đặt lại mật khẩu và liên kết hỏng. Dùng đúng chữ và các bước đang có.
import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { ArrowLeft, GitFork, Link2Off } from "lucide-react";
import { Card } from "@/components/ui/display";
import { Alert } from "@/components/ui/feedback";
import { Input, Label, Select } from "@/components/ui/form";
import type { ApiResult } from "@/lib/api";
import { ApiForm, type FormField } from "../session/ApiForm";
import { copy } from "../session/copy";
import { root } from "./context";
import { company, person } from "./people";

const cases = {
    login: "Đăng nhập",
    wrong: "Đăng nhập, sai mật khẩu",
    busy: "Đăng nhập, sai quá nhiều lần",
    done: "Đăng nhập, vừa đặt lại mật khẩu",
    locked: "Đăng nhập, tài khoản tạm khóa",
    fresh: "Tham gia công ty, người mới",
    known: "Tham gia công ty, đã có tài khoản",
    other: "Tham gia công ty, đang dùng tài khoản khác",
    reset: "Đặt lại mật khẩu",
    broken: "Liên kết không dùng được",
};
type Case = keyof typeof cases;

const ok: ApiResult = { kind: "response", status: 200, body: {} };
const fail = (status: number, code: string): ApiResult => ({
    kind: "response",
    status,
    body: null,
    problemCode: code,
});
const newPassword: FormField = {
    name: "password",
    label: copy.newPassword,
    type: "password",
    autoComplete: "off",
    hint: copy.passwordHint,
};
const password: FormField = {
    name: "password",
    label: copy.password,
    type: "password",
    autoComplete: "off",
};
/** Mật khẩu mới ngắn hơn 12 ký tự thì bị từ chối. */
const strong = (values: FormData) =>
    Promise.resolve(
        String(values.get("password")).length < 12
            ? fail(422, "PASSWORD_REJECTED")
            : ok,
    );

export function SignIn() {
    const navigate = useNavigate();
    const [now, setNow] = useState<Case>("login");
    const enter = () => void navigate(`${root}/viec`);
    const joining = now === "fresh" || now === "known" || now === "other";
    const title =
        now === "broken"
            ? copy.invalidLink.title
            : joining
              ? "Tham gia công ty"
              : now === "reset"
                ? copy.reset.title
                : copy.login.title;
    useEffect(() => {
        document.title = `${title} · JinFlow`;
    }, [title]);
    const invited = person(now === "fresh" ? "quan" : "an").email;
    let about = copy.login.description;
    let body: ReactNode = (
        <>
            {now === "done" && (
                <Alert tone="success" title={copy.reset.done}>
                    {copy.login.description}
                </Alert>
            )}
            {now === "locked" && (
                <Alert tone="warning" title="Tài khoản đang tạm khóa">
                    Liên hệ quản trị hệ thống của công ty để mở lại.
                </Alert>
            )}
            <ApiForm
                fields={[
                    { name: "email", label: copy.email, type: "email", autoComplete: "off" },
                    password,
                ]}
                submitLabel={copy.login.submit}
                submit={() =>
                    Promise.resolve(
                        now === "wrong"
                            ? fail(401, "INVALID_CREDENTIALS")
                            : now === "busy"
                              ? fail(429, "TOO_MANY_ATTEMPTS")
                              : ok,
                    )
                }
                onSuccess={enter}
            />
            <p className="border-t border-border pt-4 text-sm text-ink-secondary">{copy.login.help}</p>
        </>
    );
    if (joining) {
        about = copy.invitation.description(company);
        body = (
            <>
                <div className="grid gap-2">
                    <Label htmlFor="invited-email">{copy.email}</Label>
                    <Input id="invited-email" readOnly value={invited} />
                </div>
                {now === "other" && (
                    <Alert tone="warning" title={copy.invitation.switchTitle}>
                        {copy.invitation.switchDetail(person("phong").email)}
                    </Alert>
                )}
                {now !== "fresh" && (
                    <p className="text-sm text-ink-secondary">{copy.invitation.existing}</p>
                )}
                <ApiForm
                    fields={
                        now === "fresh"
                            ? [
                                  { name: "displayName", label: copy.displayName, autoComplete: "off", maxLength: 100 },
                                  newPassword,
                              ]
                            : [password]
                    }
                    submitLabel={copy.invitation.submit}
                    submit={now === "fresh" ? strong : () => Promise.resolve(ok)}
                    onSuccess={enter}
                />
            </>
        );
    } else if (now === "reset") {
        about = copy.reset.description;
        body = (
            <ApiForm
                fields={[newPassword]}
                submitLabel={copy.reset.submit}
                submit={strong}
                onSuccess={() => setNow("done")}
            />
        );
    } else if (now === "broken") {
        about = copy.invalidLink.detail;
        body = null;
    }
    return (
        <div className="grid min-h-dvh grid-rows-[auto_1fr] bg-canvas">
            <div className="flex flex-wrap items-center gap-2 p-2">
                <Link
                    to={`${root}/viec`}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-control px-2 text-sm text-ink-secondary hover:bg-surface-muted"
                >
                    <ArrowLeft aria-hidden className="size-4" />
                    Bản phác thảo
                </Link>
                <Select
                    aria-label="Tình huống"
                    className="ms-auto w-56 text-xs shell:min-h-9 shell:py-1"
                    value={now}
                    onChange={(event) => setNow(event.target.value as Case)}
                >
                    {Object.entries(cases).map(([key, label]) => (
                        <option key={key} value={key}>
                            {label}
                        </option>
                    ))}
                </Select>
            </div>
            <main className="grid content-start justify-items-center gap-5 px-4 pt-4 pb-16 shell:content-center shell:pt-0">
                <div className="flex items-center gap-3 text-xl font-bold tracking-tight">
                    <span className="grid size-10 place-items-center rounded-panel bg-brand text-primary-foreground">
                        <GitFork aria-hidden className="size-5" strokeWidth={2.35} />
                    </span>
                    JinFlow
                </div>
                <Card className="w-full max-w-md">
                    <div key={now} className="grid gap-5 p-5 shell:p-7 [&_button[type=submit]]:w-full">
                        <div>
                            {now === "broken" && (
                                <Link2Off aria-hidden className="mb-3 size-10 text-ink-muted" strokeWidth={1.5} />
                            )}
                            <h1 className="text-xl font-semibold">{title}</h1>
                            <p className="mt-1 text-sm text-ink-secondary">{about}</p>
                        </div>
                        {body}
                    </div>
                </Card>
            </main>
        </div>
    );
}
