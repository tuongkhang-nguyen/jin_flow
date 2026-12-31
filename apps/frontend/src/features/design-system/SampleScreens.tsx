import {
    useEffect,
    useRef,
    useState,
    type FormEvent,
    type RefObject,
} from "react";
import { ArrowLeft } from "lucide-react";
import { Section } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { Card, DetailList, StatusBadge } from "@/components/ui/display";
import { Alert } from "@/components/ui/feedback";
import { DateInput } from "@/components/ui/date-input";
import { Field, Textarea } from "@/components/ui/form";
import { ConfirmationDialog } from "@/components/ui/overlay";
import { ReasonDialog } from "@/components/ui/reason-dialog";
import { Timeline } from "@/components/ui/timeline";
import { ui } from "@/i18n/ui";
import { formatDate, parseDate } from "@/lib/date";
import { cn } from "@/lib/utils";
import {
    decide,
    routePreview,
    sample,
    sampleRequests,
    type Decision,
    type SampleRequest,
} from "./sample-data";

export function SampleScreens() {
    return (
        <div className="grid gap-10">
            <Alert title={sample.notice}>{sample.noticeBody}</Alert>
            <Inbox />
            <LeaveForm />
        </div>
    );
}

function Inbox() {
    const [requests, setRequests] = useState(sampleRequests);
    const [selectedId, setSelectedId] = useState(sampleRequests[0]?.id);
    // Trên mobile chỉ hiện danh sách hoặc chi tiết.
    const [detailOpen, setDetailOpen] = useState(false);
    const list = useRef<HTMLUListElement>(null);
    const heading = useRef<HTMLHeadingElement>(null);
    const focusTarget = useRef<"heading" | "list" | undefined>(undefined);
    const selected = requests.find((request) => request.id === selectedId);
    const waiting = requests.filter((request) => !request.result);
    const next = waiting.find((request) => request.id !== selectedId);

    useEffect(() => {
        if (focusTarget.current === "heading") heading.current?.focus();
        if (focusTarget.current === "list")
            list.current
                ?.querySelector<HTMLElement>("[aria-current=true]")
                ?.focus();
        focusTarget.current = undefined;
    });

    function open(id: string) {
        focusTarget.current = "heading";
        setSelectedId(id);
        setDetailOpen(true);
    }

    function handle(decision: Decision, reason?: string) {
        focusTarget.current = "heading";
        setRequests((items) =>
            items.map((item) =>
                item.id === selectedId ? decide(item, decision, reason) : item,
            ),
        );
    }

    return (
        <Section title={sample.inbox}>
            <p role="status" className="text-sm text-ink-secondary">
                {sample.pending(waiting.length)}
            </p>
            <Card className="overflow-hidden lg:grid lg:grid-cols-[19rem_minmax(0,1fr)]">
                <ul
                    ref={list}
                    aria-label={sample.list}
                    className={cn(
                        "divide-y divide-border border-border lg:block lg:border-e",
                        detailOpen && "hidden",
                    )}
                >
                    {requests.map((request) => (
                        <li key={request.id}>
                            <button
                                type="button"
                                aria-current={
                                    request.id === selectedId || undefined
                                }
                                onClick={() => open(request.id)}
                                className="grid w-full gap-1 px-4 py-3 text-start text-sm -outline-offset-2 hover:bg-surface-muted lg:aria-[current=true]:bg-selected"
                            >
                                <span className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-semibold">
                                        {request.person}
                                    </span>
                                    <StatusBadge tone={request.status.tone}>
                                        {request.status.label}
                                    </StatusBadge>
                                </span>
                                <span>
                                    {request.type} {request.code}
                                </span>
                                <span className="text-ink-secondary">
                                    {request.summary}
                                </span>
                                <span className="text-ink-secondary">
                                    {request.received}
                                </span>
                            </button>
                        </li>
                    ))}
                </ul>
                {selected && (
                    <div
                        className={cn(
                            "min-w-0 p-4 sm:p-6 lg:block",
                            !detailOpen && "hidden",
                        )}
                    >
                        <Button
                            variant="ghost"
                            className="-ms-3 mb-2 lg:hidden"
                            onClick={() => {
                                focusTarget.current = "list";
                                setDetailOpen(false);
                            }}
                        >
                            <ArrowLeft aria-hidden />
                            {sample.back}
                        </Button>
                        <RequestDetail
                            key={selected.id}
                            request={selected}
                            headingRef={heading}
                            onDecide={handle}
                            onNext={next && (() => open(next.id))}
                        />
                    </div>
                )}
            </Card>
        </Section>
    );
}

function RequestDetail({
    request,
    headingRef,
    onDecide,
    onNext,
}: {
    request: SampleRequest;
    headingRef: RefObject<HTMLHeadingElement | null>;
    onDecide: (decision: Decision, reason?: string) => void;
    onNext?: () => void;
}) {
    return (
        <article className="grid gap-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h3
                    ref={headingRef}
                    tabIndex={-1}
                    className="text-section font-semibold"
                >
                    {request.type} {request.code}
                </h3>
                <StatusBadge tone={request.status.tone}>
                    {request.status.label}
                </StatusBadge>
            </div>
            {request.result && (
                <Alert tone={request.result.tone} title={request.result.title}>
                    {request.result.body}
                </Alert>
            )}
            <section aria-label={sample.information}>
                <DetailList items={request.facts} />
            </section>
            <section className="grid gap-3">
                <h4 className="text-sm font-semibold">{sample.progress}</h4>
                <Timeline label={sample.progress} items={request.steps} />
            </section>
            {request.result ? (
                onNext && (
                    <Button className="justify-self-end" onClick={onNext}>
                        {sample.next}
                    </Button>
                )
            ) : (
                <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
                    <ReasonDialog
                        trigger={sample.reject}
                        triggerVariant="ghost"
                        title={sample.rejectTitle(request.code)}
                        description={sample.rejectHelp}
                        label={sample.reason}
                        error={sample.reasonError}
                        confirmVariant="destructive"
                        onConfirm={(reason) => onDecide("reject", reason)}
                    />
                    <ReasonDialog
                        trigger={sample.return}
                        triggerVariant="outline"
                        title={sample.returnTitle(request.code)}
                        description={sample.returnHelp}
                        label={sample.reason}
                        error={sample.reasonError}
                        confirmVariant="primary"
                        onConfirm={(reason) => onDecide("return", reason)}
                    />
                    <ConfirmationDialog
                        trigger={sample.approve}
                        triggerVariant="primary"
                        title={sample.approveTitle(request.code)}
                        description={`${request.type} · ${request.person} · ${request.summary}`}
                        confirmVariant="primary"
                        onConfirm={() => onDecide("approve")}
                    />
                </div>
            )}
        </article>
    );
}

function dateError(text: string, missing: string) {
    if (!text.trim()) return missing;
    return parseDate(text) ? undefined : ui.dateError;
}

function LeaveForm() {
    const [from, setFrom] = useState("");
    const [to, setTo] = useState("");
    const [errors, setErrors] = useState<{ from?: string; to?: string }>({});
    const [sent, setSent] = useState<string>();
    const fromIso = parseDate(from);
    const toIso = parseDate(to);

    function clear() {
        setErrors({});
        setSent(undefined);
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const found = {
            from: dateError(from, sample.fromError),
            to:
                dateError(to, sample.toError) ??
                (fromIso && toIso && toIso < fromIso
                    ? sample.orderError
                    : undefined),
        };
        setErrors(found);
        setSent(
            fromIso && toIso && !found.from && !found.to
                ? sample.sentBody(formatDate(fromIso), formatDate(toIso))
                : undefined,
        );
        const invalid = found.from ? "from" : found.to ? "to" : undefined;
        const field =
            invalid && event.currentTarget.elements.namedItem(invalid);
        if (field instanceof HTMLInputElement) field.focus();
    }

    return (
        <Section title={sample.form}>
            <Card className="max-w-[calc(var(--form-width)+19rem)] lg:grid lg:grid-cols-[minmax(0,1fr)_19rem]">
                <form
                    noValidate
                    onSubmit={submit}
                    onChange={clear}
                    onReset={() => {
                        setFrom("");
                        setTo("");
                        clear();
                    }}
                    className="grid max-w-(--form-width) gap-5 p-4 sm:p-6"
                >
                    <div className="grid items-start gap-5 sm:grid-cols-2">
                        <Field
                            label={sample.from}
                            required
                            hint={ui.dateHint}
                            error={errors.from}
                        >
                            {(props) => (
                                <DateInput
                                    {...props}
                                    name="from"
                                    label={sample.from}
                                    value={from}
                                    onChange={setFrom}
                                />
                            )}
                        </Field>
                        <Field
                            label={sample.to}
                            required
                            hint={ui.dateHint}
                            error={errors.to}
                        >
                            {(props) => (
                                <DateInput
                                    {...props}
                                    name="to"
                                    label={sample.to}
                                    value={to}
                                    onChange={setTo}
                                    min={fromIso}
                                />
                            )}
                        </Field>
                    </div>
                    <Field label={sample.note} optional>
                        {(props) => <Textarea {...props} name="note" />}
                    </Field>
                    <div role="status" className="empty:-mt-5">
                        {sent && (
                            <Alert tone="success" title={sample.sent}>
                                {sent}
                            </Alert>
                        )}
                    </div>
                    <div className="flex flex-wrap justify-end gap-2">
                        <Button type="reset" variant="outline">
                            {sample.reset}
                        </Button>
                        <Button type="submit">{sample.submit}</Button>
                    </div>
                </form>
                <section className="grid content-start gap-3 border-t border-border p-4 sm:p-6 lg:border-s lg:border-t-0">
                    <h3 className="text-sm font-semibold">{sample.route}</h3>
                    <Timeline label={sample.route} items={routePreview} />
                </section>
            </Card>
        </Section>
    );
}
