import { useEffect, useState } from "react";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router";
import { PageHeader, Section } from "@/components/layout/page";
import { Card, DetailList } from "@/components/ui/display";
import { Alert, ErrorState, LoadingState } from "@/components/ui/feedback";
import { Input, Label } from "@/components/ui/form";
import { callApi, isOk } from "@/lib/api";
import { ApiForm, type FormField } from "./ApiForm";
import { apiMessage, copy, describeRoles } from "./copy";
import { anonymous, homePath, useSession, type Session } from "./session";

const newPassword: FormField = {
    name: "password",
    label: copy.newPassword,
    type: "password",
    autoComplete: "new-password",
    hint: copy.passwordHint,
};

/** Chặn trang cần đăng nhập. Quyền chi tiết do backend quyết định. */
export function RequireSession() {
    const { session, error, reload } = useSession();
    const location = useLocation();
    if (error) return <ErrorState description={error} onRetry={reload} />;
    if (!session) return <LoadingState />;
    if (!session.account)
        return (
            <Navigate to="/login" replace state={{ from: location.pathname }} />
        );
    return <Outlet />;
}

/** Đưa về trang phù hợp khi tài khoản hiện tại không mở được trang này. */
export function RequirePlatformAdmin() {
    const { session } = useSession();
    if (!session) return null;
    return session.account?.platformAdmin ? (
        <Outlet />
    ) : (
        <Navigate to={homePath(session)} replace />
    );
}

export function LoginPage() {
    const { session, error, reload, setSession } = useSession();
    const { state } = useLocation() as {
        state: { from?: string; notice?: string } | null;
    };
    if (session?.account)
        return <Navigate to={state?.from ?? homePath(session)} replace />;
    return (
        <>
            <PageHeader
                title={copy.login.title}
                description={copy.login.description}
            />
            {error ? (
                <ErrorState description={error} onRetry={reload} />
            ) : (
                <div className="grid gap-5">
                    {state?.notice && (
                        <div className="max-w-(--form-width)">
                            <Alert tone="success" title={state.notice}>
                                {copy.login.description}
                            </Alert>
                        </div>
                    )}
                    <ApiForm
                        fields={[
                            {
                                name: "email",
                                label: copy.email,
                                type: "email",
                                autoComplete: "username",
                            },
                            {
                                name: "password",
                                label: copy.password,
                                type: "password",
                                autoComplete: "current-password",
                            },
                        ]}
                        submitLabel={copy.login.submit}
                        submit={(values) =>
                            callApi("POST", "/api/session/login", {
                                body: Object.fromEntries(values),
                            })
                        }
                        onSuccess={(body) => setSession(body as Session)}
                    />
                    <p className="text-sm text-ink-secondary">
                        {copy.login.help}
                    </p>
                </div>
            )}
        </>
    );
}

/** Mã nằm sau dấu # nên trình duyệt không gửi nó trong URL tới máy chủ. */
function useLinkToken() {
    return useLocation().hash.slice(1);
}

function InvalidLink() {
    return (
        <ErrorState
            title={copy.invalidLink.title}
            description={copy.invalidLink.detail}
        />
    );
}

type Preview = {
    workspaceName: string;
    email: string;
    accountExists: boolean;
};

export function InvitationPage() {
    const token = useLinkToken();
    const navigate = useNavigate();
    const { session, setSession } = useSession();
    const [state, setState] = useState<{
        token: string;
        preview?: Preview;
        error?: string;
    }>();
    // Chờ phiên tải xong để trình duyệt có mã CSRF trước yêu cầu POST đầu tiên.
    const ready = Boolean(session);

    useEffect(() => {
        if (!token || !ready) return;
        const request = new AbortController();
        void callApi("POST", "/api/invitations/preview", {
            body: { token },
            signal: request.signal,
        }).then((result) => {
            if (request.signal.aborted) return;
            setState(
                isOk(result)
                    ? { token, preview: result.body as Preview }
                    : { token, error: apiMessage(result) },
            );
        });
        return () => request.abort();
    }, [token, ready]);

    const current = state?.token === token ? state : undefined;
    const preview = current?.preview;
    return (
        <>
            <PageHeader
                title={copy.invitation.title}
                description={
                    preview &&
                    copy.invitation.description(preview.workspaceName)
                }
            />
            {!token ? (
                <InvalidLink />
            ) : current?.error ? (
                <ErrorState
                    title={copy.invalidLink.title}
                    description={current.error}
                />
            ) : !preview ? (
                <SessionGate />
            ) : (
                <div className="grid max-w-(--form-width) gap-5">
                    <div className="grid gap-2">
                        <Label htmlFor="invited-email">{copy.email}</Label>
                        <Input
                            id="invited-email"
                            readOnly
                            autoComplete="username"
                            value={preview.email}
                        />
                    </div>
                    {session?.account &&
                        session.account.email !== preview.email && (
                            <Alert
                                tone="warning"
                                title={copy.invitation.switchTitle}
                            >
                                {copy.invitation.switchDetail(
                                    session.account.email,
                                )}
                            </Alert>
                        )}
                    {preview.accountExists && (
                        <p className="text-sm text-ink-secondary">
                            {copy.invitation.existing}
                        </p>
                    )}
                    <ApiForm
                        fields={
                            preview.accountExists
                                ? [
                                      {
                                          name: "password",
                                          label: copy.password,
                                          type: "password",
                                          autoComplete: "current-password",
                                      },
                                  ]
                                : [
                                      {
                                          name: "displayName",
                                          label: copy.displayName,
                                          autoComplete: "name",
                                          maxLength: 100,
                                      },
                                      newPassword,
                                  ]
                        }
                        submitLabel={copy.invitation.submit}
                        submit={(values) =>
                            callApi("POST", "/api/invitations/accept", {
                                body: { ...Object.fromEntries(values), token },
                            })
                        }
                        onSuccess={(body) => {
                            const next = body as Session;
                            setSession(next);
                            void navigate(homePath(next), { replace: true });
                        }}
                    />
                </div>
            )}
        </>
    );
}

export function ResetPasswordPage() {
    const token = useLinkToken();
    const navigate = useNavigate();
    const { session, setSession } = useSession();
    return (
        <>
            <PageHeader
                title={copy.reset.title}
                description={copy.reset.description}
            />
            {!token ? (
                <InvalidLink />
            ) : !session ? (
                <SessionGate />
            ) : (
                <ApiForm
                    fields={[newPassword]}
                    submitLabel={copy.reset.submit}
                    submit={(values) =>
                        callApi("POST", "/api/password-resets/complete", {
                            body: { ...Object.fromEntries(values), token },
                        })
                    }
                    onSuccess={() => {
                        setSession(anonymous);
                        void navigate("/login", {
                            replace: true,
                            state: { notice: copy.reset.done },
                        });
                    }}
                />
            )}
        </>
    );
}

function SessionGate() {
    const { error, reload } = useSession();
    return error ? (
        <ErrorState description={error} onRetry={reload} />
    ) : (
        <LoadingState />
    );
}

export function AccountPage() {
    const { session, setSession, call } = useSession();
    const [changed, setChanged] = useState(0);
    if (!session?.account) return null;
    const { account, workspaces } = session;
    return (
        <>
            <PageHeader
                title={copy.account.title}
                description={copy.account.description}
            />
            <div className="grid gap-8">
                <Card className="p-5">
                    <DetailList
                        items={[
                            {
                                label: copy.displayName,
                                value: account.displayName,
                            },
                            { label: copy.email, value: account.email },
                        ]}
                    />
                </Card>
                <Section title={copy.account.workspaces}>
                    {workspaces.length ? (
                        <Card className="p-5">
                            <DetailList
                                items={workspaces.map((workspace) => ({
                                    label: describeRoles(workspace.roles),
                                    value: workspace.name,
                                }))}
                            />
                        </Card>
                    ) : (
                        <p className="text-sm text-ink-secondary">
                            {copy.account.noWorkspaces}
                        </p>
                    )}
                </Section>
                <Section title={copy.account.changePassword}>
                    <p className="text-sm text-ink-secondary">
                        {copy.account.changeHint}
                    </p>
                    <div role="status" className="max-w-(--form-width)">
                        {changed > 0 && (
                            <Alert tone="success" title={copy.account.changed}>
                                {copy.account.changeHint}
                            </Alert>
                        )}
                    </div>
                    <ApiForm
                        key={changed}
                        fields={[
                            {
                                name: "currentPassword",
                                label: copy.currentPassword,
                                type: "password",
                                autoComplete: "current-password",
                            },
                            { ...newPassword, name: "newPassword" },
                        ]}
                        submitLabel={copy.account.changePassword}
                        submit={(values) =>
                            call("POST", "/api/account/password", {
                                body: Object.fromEntries(values),
                            })
                        }
                        onSuccess={(body) => {
                            setSession(body as Session);
                            setChanged((value) => value + 1);
                        }}
                    />
                </Section>
            </div>
        </>
    );
}
