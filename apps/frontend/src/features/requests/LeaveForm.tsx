import {
    useEffect,
    useEffectEvent,
    useRef,
    useState,
    type FormEvent,
} from "react";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Alert, ErrorState, LoadingState } from "@/components/ui/feedback";
import { Checkbox, Field, Select } from "@/components/ui/form";
import { ui } from "@/i18n/ui";
import { isOk, type ApiResult } from "@/lib/api";
import { formatDate, parseDate, todayIso } from "@/lib/date";
import { apiMessage } from "../session/copy";
import { useResource, useSession, type Workspace } from "../session/session";
import { copy } from "./copy";
import {
    formatDays,
    timeOptions,
    type LeaveDraft,
    type LeaveEntry,
    type LeaveOptions,
    rulesOn,
    type Quote,
} from "./leave";
import { leaveCopy } from "./leaveCopy";

type Errors = { type?: string; from?: string; to?: string; endTime?: string };
type Props = {
    initial?: LeaveDraft;
    submitLabel: string;
    submit: (entry: LeaveEntry) => Promise<ApiResult>;
    onSaved: (body: unknown) => void;
    /** Có thì form cho lưu khi mới nhập một phần. */
    saveDraft?: (draft: LeaveDraft) => Promise<ApiResult>;
    onDraftSaved?: () => void;
    /** Kết quả tính cho nội dung đang nhập. */
    onQuote?: (quote: Quote) => void;
};

const leaveApi = (workspace: Workspace) =>
    `/api/workspaces/${workspace.id}` as const;

/** Đơn nghỉ mới, bản nháp và đơn gửi lại. */
export function LeaveForm({
    workspace,
    ...props
}: Props & { workspace: Workspace }) {
    const options = useResource<LeaveOptions>(
        `${leaveApi(workspace)}/leave-options`,
    );
    if (options.error)
        return (
            <ErrorState description={options.error} onRetry={options.reload} />
        );
    if (!options.data) return <LoadingState />;
    return <Fields {...props} workspace={workspace} options={options.data} />;
}

function dateError(text: string, missing: string) {
    if (!text.trim()) return missing;
    return parseDate(text) ? undefined : ui.dateError;
}

function Fields({
    workspace,
    options,
    initial,
    submitLabel,
    submit,
    onSaved,
    saveDraft,
    onDraftSaved,
    onQuote,
}: Props & { workspace: Workspace; options: LeaveOptions }) {
    const types = options.types.filter(({ archived }) => !archived);
    const [type, setType] = useState(
        types.find(({ code }) => code === initial?.type)?.code ?? "",
    );
    const [hourly, setHourly] = useState(Boolean(initial?.startTime));
    const [from, setFrom] = useState(
        initial?.startsOn ? formatDate(initial.startsOn) : "",
    );
    const [to, setTo] = useState(
        initial?.endsOn ? formatDate(initial.endsOn) : "",
    );
    const [chosenStart, setStartTime] = useState(initial?.startTime);
    const [chosenEnd, setEndTime] = useState(initial?.endTime);
    const [errors, setErrors] = useState<Errors>({});
    const [failure, setFailure] = useState<string>();
    const [sending, setSending] = useState<"submit" | "draft">();
    const form = useRef<HTMLFormElement>(null);
    const startsOn = parseDate(from);
    // Giờ làm việc theo quy định của ngày nghỉ, và có thể đã đổi từ lúc lưu nháp.
    const rules = rulesOn(options.rules, startsOn ?? todayIso());
    const times = timeOptions(rules?.workStart, rules?.workEnd);
    const known = (time: string | null | undefined, other = "") =>
        time && times.includes(time) ? time : other;
    const startTime = known(chosenStart, times[0]);
    const endTime = known(chosenEnd, times.at(-1));
    const endsOn = hourly ? startsOn : parseDate(to);
    const draft: LeaveDraft = {
        type: type || null,
        startsOn: startsOn ?? null,
        endsOn: endsOn ?? null,
        startTime: hourly ? startTime : null,
        endTime: hourly ? endTime : null,
    };
    const entry: LeaveEntry | undefined =
        type &&
        startsOn &&
        endsOn &&
        endsOn >= startsOn &&
        (!hourly || startTime < endTime)
            ? { ...draft, type, startsOn, endsOn }
            : undefined;

    /** Trả về true khi có lỗi và đã đưa focus tới ô đầu tiên bị lỗi. */
    function invalid(found: Errors) {
        setErrors(found);
        setFailure(undefined);
        const first = (["type", "from", "to", "endTime"] as const).find(
            (name) => found[name],
        );
        if (!first) return false;
        const field = form.current?.elements.namedItem(first);
        if (field instanceof HTMLElement) field.focus();
        return true;
    }

    async function save() {
        if (sending || !saveDraft) return;
        const found = {
            type:
                type || from.trim() || (!hourly && to.trim())
                    ? undefined
                    : leaveCopy.draftError,
            from: from.trim() ? dateError(from, "") : undefined,
            to: !hourly && to.trim() ? dateError(to, "") : undefined,
        };
        if (invalid(found)) return;
        setSending("draft");
        const result = await saveDraft(draft);
        setSending(undefined);
        if (isOk(result)) onDraftSaved?.();
        else setFailure(apiMessage(result));
    }

    async function handle(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (sending) return;
        const found = {
            type: type ? undefined : leaveCopy.typeError,
            from: dateError(
                from,
                hourly ? leaveCopy.dateError : copy.fromError,
            ),
            to: hourly
                ? undefined
                : (dateError(to, copy.toError) ??
                  (startsOn && endsOn && endsOn < startsOn
                      ? copy.orderError
                      : undefined)),
            endTime:
                hourly && startTime >= endTime
                    ? leaveCopy.timeError
                    : undefined,
        };
        if (invalid(found) || !entry) return;
        setSending("submit");
        const result = await submit(entry);
        setSending(undefined);
        if (isOk(result)) onSaved(result.body);
        else setFailure(apiMessage(result));
    }

    return (
        <form
            ref={form}
            noValidate
            className="grid max-w-(--form-width) gap-5"
            onSubmit={(event) => void handle(event)}
            onChange={() => setErrors({})}
        >
            <Field label={leaveCopy.type} required error={errors.type}>
                {(props) => (
                    <Select
                        {...props}
                        name="type"
                        value={type}
                        onChange={(event) => setType(event.target.value)}
                    >
                        <option value="">{leaveCopy.chooseType}</option>
                        {types.map(({ code, name }) => (
                            <option key={code} value={code}>
                                {name}
                            </option>
                        ))}
                    </Select>
                )}
            </Field>
            <Checkbox
                label={leaveCopy.hourly}
                checked={hourly}
                onChange={(event) => setHourly(event.target.checked)}
            />
            <div className="grid items-start gap-5 sm:grid-cols-2">
                <Field
                    label={hourly ? leaveCopy.date : copy.from}
                    required
                    hint={ui.dateHint}
                    error={errors.from}
                >
                    {(props) => (
                        <DateInput
                            {...props}
                            name="from"
                            label={hourly ? leaveCopy.date : copy.from}
                            value={from}
                            onChange={setFrom}
                        />
                    )}
                </Field>
                {!hourly && (
                    <Field
                        label={copy.to}
                        required
                        hint={ui.dateHint}
                        error={errors.to}
                    >
                        {(props) => (
                            <DateInput
                                {...props}
                                name="to"
                                label={copy.to}
                                value={to}
                                onChange={setTo}
                                min={startsOn}
                            />
                        )}
                    </Field>
                )}
            </div>
            {hourly && (
                <div className="grid grid-cols-2 items-start gap-5">
                    <TimeSelect
                        label={leaveCopy.startTime}
                        name="startTime"
                        times={times.slice(0, -1)}
                        value={startTime}
                        onChange={setStartTime}
                    />
                    <TimeSelect
                        label={leaveCopy.endTime}
                        name="endTime"
                        times={times.slice(1)}
                        value={endTime}
                        onChange={setEndTime}
                        error={errors.endTime}
                    />
                </div>
            )}
            {entry && (
                <LeaveQuote
                    workspace={workspace}
                    entry={entry}
                    onQuote={onQuote}
                />
            )}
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
                        onClick={() => void save()}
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
    );
}

export function TimeSelect({
    label,
    times,
    onChange,
    error,
    ...props
}: {
    label: string;
    name?: string;
    times: string[];
    value: string;
    onChange: (time: string) => void;
    error?: string;
}) {
    return (
        <Field label={label} error={error}>
            {(attributes) => (
                <Select
                    {...attributes}
                    {...props}
                    onChange={(event) => onChange(event.target.value)}
                >
                    {times.map((time) => (
                        <option key={time}>{time}</option>
                    ))}
                </Select>
            )}
        </Field>
    );
}

/** Backend tính số ngày theo chính sách, giống lúc gửi. */
function LeaveQuote({
    workspace,
    entry,
    onQuote,
}: {
    workspace: Workspace;
    entry: LeaveEntry;
    onQuote?: (quote: Quote) => void;
}) {
    const { call } = useSession();
    const path = `${leaveApi(workspace)}/leave-requests/quote` as const;
    const question = JSON.stringify(entry);
    const [answer, setAnswer] = useState<{
        question: string;
        quote?: Quote;
        error?: string;
    }>();
    const report = useEffectEvent((quote: Quote) => onQuote?.(quote));
    useEffect(() => {
        const request = new AbortController();
        // Gõ ngày làm nội dung đổi liên tục, nên chờ một nhịp.
        const timer = setTimeout(() => {
            void call("POST", path, {
                body: JSON.parse(question) as LeaveEntry,
                signal: request.signal,
            }).then((result) => {
                if (request.signal.aborted) return;
                if (isOk(result)) report(result.body as Quote);
                setAnswer(
                    isOk(result)
                        ? { question, quote: result.body as Quote }
                        : { question, error: apiMessage(result) },
                );
            });
        }, 250);
        return () => {
            clearTimeout(timer);
            request.abort();
        };
    }, [question, path, call]);

    const current = answer?.question === question ? answer : undefined;
    const quote = current?.quote;
    return (
        <div aria-live="polite" className="grid gap-3">
            {!current ? (
                <p className="text-sm text-ink-secondary">
                    {leaveCopy.counting}
                </p>
            ) : !quote ? (
                <Alert tone="warning" title={leaveCopy.count}>
                    {current.error}
                </Alert>
            ) : (
                <>
                    <div className="grid gap-1 rounded-control bg-surface-muted p-3 text-sm">
                        <p>
                            {leaveCopy.count}:{" "}
                            <strong>
                                {leaveCopy.days(formatDays(quote.days))}
                            </strong>
                        </p>
                        {quote.years.map(({ year, days, remaining }) => (
                            <p key={year}>
                                {quote.years.length > 1 &&
                                    `${leaveCopy.split(year, formatDays(days))} `}
                                {remaining !== null &&
                                    leaveCopy.remaining(
                                        year,
                                        formatDays(remaining),
                                    )}
                            </p>
                        ))}
                        <p className="text-ink-secondary">
                            {leaveCopy.countHelp}
                        </p>
                    </div>
                    {!quote.enough && (
                        <Alert tone="error" title={leaveCopy.exceededTitle}>
                            {leaveCopy.exceeded}
                        </Alert>
                    )}
                    {quote.overlaps.length > 0 && (
                        <Alert tone="warning" title={leaveCopy.overlapTitle}>
                            {leaveCopy.overlap(
                                quote.overlaps
                                    .map((value) => `#${value}`)
                                    .join(", "),
                            )}
                        </Alert>
                    )}
                </>
            )}
        </div>
    );
}
