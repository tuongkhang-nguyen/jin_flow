import {
    useEffect,
    useRef,
    useState,
    type FormEvent,
    type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/display";
import { Alert, ErrorState, LoadingState } from "@/components/ui/feedback";
import { isOk, type ApiResult } from "@/lib/api";
import { apiMessage } from "../session/copy";
import { useSession } from "../session/session";
import { copy } from "./copy";
import { formCopy } from "./formCopy";
import { FormFields } from "./FormFields";
import {
    asked,
    decidingFields,
    draftAnswers,
    parseField,
    typedAnswers,
    type Answers,
    type FormDefinition,
} from "./forms";
import { RouteTimeline, type PlannedStep } from "./RouteTimeline";

/** Form bên trái, tuyến duyệt bên phải hoặc bên dưới trên màn hình hẹp. */
export function FormCard({
    children,
    route,
}: {
    children: ReactNode;
    route: ReactNode;
}) {
    return (
        <Card className="max-w-[calc(var(--form-width)+19rem)] lg:grid lg:grid-cols-[minmax(0,1fr)_19rem]">
            <div className="p-4 sm:p-6">{children}</div>
            <section className="grid content-start gap-3 border-t border-border p-4 sm:p-6 lg:border-s lg:border-t-0">
                <h2 className="text-sm font-semibold">{copy.route}</h2>
                {route}
            </section>
        </Card>
    );
}

/** Nhập một loại đơn tự cấu hình: đơn mới, bản nháp và đơn gửi lại. */
export function FormRequest({
    typePath,
    release,
    definition,
    initial,
    submitLabel,
    submit,
    onSaved,
    onChanged,
    saveDraft,
    onDraftSaved,
}: {
    typePath: `/${string}`;
    release: number;
    definition: FormDefinition;
    initial?: Answers;
    submitLabel: string;
    submit: (answers: Answers) => Promise<ApiResult>;
    onSaved: (body: unknown) => void;
    /** Form vừa có bản mới. Nội dung đã nhập được giữ lại. */
    onChanged?: () => void;
    saveDraft?: (answers: Answers) => Promise<ApiResult>;
    onDraftSaved?: () => void;
}) {
    const [typed, setTyped] = useState(() =>
        typedAnswers(definition.fields, initial ?? {}),
    );
    // Ô đang ẩn không bị kiểm và không được gửi đi.
    const fields = asked(definition.fields, typed);
    const [errors, setErrors] = useState<Record<string, string | undefined>>(
        {},
    );
    const [failure, setFailure] = useState<string>();
    const [sending, setSending] = useState<"submit" | "draft">();
    const form = useRef<HTMLFormElement>(null);

    async function handle(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (sending) return;
        setFailure(undefined);
        const answers: Answers = {};
        const found: typeof errors = {};
        let first: string | undefined;
        for (const field of fields) {
            const { value, error, at } = parseField(field, typed);
            if (value) answers[field.id] = value;
            if (!error) continue;
            found[field.id] = error;
            if (at) found[at] = error;
            first ??= at ?? field.id;
        }
        setErrors(found);
        if (first) {
            const control = form.current?.elements.namedItem(first);
            if (control instanceof HTMLElement) control.focus();
            return;
        }
        setSending("submit");
        const result = await submit(answers);
        setSending(undefined);
        const changed =
            result.kind === "response" && result.problemCode === "FORM_CHANGED";
        if (isOk(result)) onSaved(result.body);
        else {
            setFailure(apiMessage(result));
            if (changed) onChanged?.();
        }
    }

    async function draft() {
        if (sending || !saveDraft) return;
        const answers = draftAnswers(fields, typed);
        setErrors({});
        if (!Object.keys(answers).length) {
            setFailure(formCopy.draftError);
            return;
        }
        setFailure(undefined);
        setSending("draft");
        const result = await saveDraft(answers);
        setSending(undefined);
        if (isOk(result)) onDraftSaved?.();
        else setFailure(apiMessage(result));
    }

    // Chỉ gửi những ô quyết định tuyến duyệt.
    const deciding: Answers = {};
    for (const key of new Set(decidingFields(definition.steps))) {
        const field = fields.find(({ id }) => id === key);
        const value = field && parseField(field, typed).value;
        if (value) deciding[field.id] = value;
    }

    return (
        <FormCard
            route={
                <FormRoute
                    path={`${typePath}/route`}
                    release={release}
                    definition={definition}
                    answers={JSON.stringify(deciding)}
                />
            }
        >
            <form
                ref={form}
                noValidate
                className="grid max-w-(--form-width) gap-5"
                onSubmit={(event) => void handle(event)}
            >
                {definition.description && (
                    <p className="text-sm text-ink-secondary">
                        {definition.description}
                    </p>
                )}
                <FormFields
                    fields={fields}
                    typed={typed}
                    errors={errors}
                    onChange={(key, value) => {
                        setTyped((current) => ({ ...current, [key]: value }));
                        setErrors({});
                    }}
                />
                {failure && (
                    <div role="alert">
                        <Alert tone="error" title={copy.failed}>
                            {failure}
                        </Alert>
                    </div>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                    {saveDraft && (
                        <Button
                            variant="outline"
                            loading={sending === "draft"}
                            disabled={sending === "submit"}
                            onClick={() => void draft()}
                        >
                            {copy.saveDraft}
                        </Button>
                    )}
                    <Button
                        type="submit"
                        loading={sending === "submit"}
                        disabled={sending === "draft"}
                    >
                        {submitLabel}
                    </Button>
                </div>
            </form>
        </FormCard>
    );
}

function FormRoute({
    path,
    release,
    definition,
    answers,
}: {
    path: `/${string}`;
    release: number;
    definition: FormDefinition;
    answers: string;
}) {
    const { call } = useSession();
    const [attempt, setAttempt] = useState(0);
    const [state, setState] = useState<{
        definition: FormDefinition;
        steps?: PlannedStep[];
        error?: string;
    }>();
    useEffect(() => {
        const request = new AbortController();
        const timer = setTimeout(() => {
            void call("POST", path, {
                body: { release, data: JSON.parse(answers) as Answers },
                signal: request.signal,
            }).then((result) => {
                if (request.signal.aborted) return;
                setState(
                    isOk(result)
                        ? { definition, steps: result.body as PlannedStep[] }
                        : { definition, error: apiMessage(result) },
                );
            });
        }, 250);
        return () => {
            clearTimeout(timer);
            request.abort();
        };
    }, [call, path, release, definition, answers, attempt]);

    if (state?.error)
        return (
            <ErrorState
                description={state.error}
                onRetry={() => setAttempt((value) => value + 1)}
            />
        );
    if (!state?.steps || state.definition !== definition)
        return <LoadingState />;
    return (
        <>
            <RouteTimeline
                definition={definition}
                steps={state.steps}
                start={copy.routeYou}
            />
            {state.steps.some(
                ({ applies, ready }) => applies !== false && !ready,
            ) && (
                <Alert tone="warning" title={copy.routeMissingTitle}>
                    {formCopy.routeMissing}
                </Alert>
            )}
        </>
    );
}
