import { useState, type FormEvent } from "react";
import { Info } from "lucide-react";
import { Link } from "react-router";
import {
    Breadcrumb,
    PageHeader,
    Section,
    Toolbar,
} from "@/components/layout/page";
import { Button, IconButton } from "@/components/ui/button";
import {
    Badge,
    Card,
    Pagination,
    Segments,
    Separator,
    StatusBadge,
    Table,
    Tabs,
    type Density,
    type Tone,
} from "@/components/ui/display";
import {
    Alert,
    EmptyState,
    ErrorState,
    LoadingState,
    Toast,
} from "@/components/ui/feedback";
import {
    Checkbox,
    Field,
    Input,
    RadioGroup,
    Select,
    Switch,
    Textarea,
} from "@/components/ui/form";
import {
    ConfirmationDialog,
    Dialog,
    DropdownMenu,
    Popover,
    Tooltip,
} from "@/components/ui/overlay";
import { ui } from "@/i18n/ui";
import { cn } from "@/lib/utils";
import { copy, labels, swatches } from "./showcase-copy";
import { SampleScreens } from "./SampleScreens";

const examples = [
    { id: "UI-01", label: labels.draft, tone: "neutral", count: 4 },
    { id: "UI-02", label: labels.pending, tone: "warning", count: 18 },
    { id: "UI-03", label: labels.accepted, tone: "success", count: 7 },
    { id: "UI-04", label: labels.rejected, tone: "error", count: 2 },
    { id: "UI-05", label: labels.revise, tone: "info", count: 5 },
    { id: "UI-06", label: labels.cancelled, tone: "neutral", count: 1 },
] satisfies readonly { id: string; label: string; tone: Tone; count: number }[];
type Example = (typeof examples)[number];

export default function Showcase() {
    const [toast, setToast] = useState<string>();
    return (
        <div className="pb-4">
            <Breadcrumb
                parent={{ to: "/", label: ui.status }}
                current={copy.title}
            />
            <PageHeader title={copy.title} description={copy.description} />
            <p className="mb-5 flex flex-wrap gap-x-6 gap-y-2 text-sm">
                <Link
                    to="/dev/ui/phac-thao/viec"
                    className="font-semibold text-info underline underline-offset-4"
                >
                    Bản phác thảo toàn ứng dụng
                </Link>
                <Link
                    to="/dev/ui/tao-loai-don"
                    className="font-semibold text-info underline underline-offset-4"
                >
                    Bản thử: tạo loại đơn mới
                </Link>
            </p>
            <Tabs
                label={copy.tabs.label}
                items={[
                    {
                        id: "foundation",
                        label: copy.tabs.foundation,
                        content: <Foundation />,
                    },
                    {
                        id: "form",
                        label: copy.tabs.form,
                        content: <FormExample />,
                    },
                    {
                        id: "data",
                        label: copy.tabs.table,
                        content: <DataExample />,
                    },
                    {
                        id: "feedback",
                        label: copy.tabs.feedback,
                        content: <Feedback notify={setToast} />,
                    },
                    {
                        id: "samples",
                        label: copy.tabs.samples,
                        content: <SampleScreens />,
                    },
                ]}
            />
            <Toast message={toast} dismiss={() => setToast(undefined)} />
        </div>
    );
}

function Foundation() {
    return (
        <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
            <Card className="p-5">
                <Section title={copy.palette}>
                    <ul className="grid grid-cols-2 gap-3 xl:grid-cols-3">
                        {swatches.map((swatch) => (
                            <li
                                key={swatch.label}
                                className="overflow-hidden rounded-control border border-border"
                            >
                                <div
                                    aria-hidden
                                    className={cn(
                                        "h-10 border-b border-border",
                                        swatch.color,
                                    )}
                                />
                                <div className="p-2">
                                    <p className="text-sm font-semibold">
                                        {swatch.label}
                                    </p>
                                    <code className="text-xs text-ink-muted">
                                        {swatch.value}
                                    </code>
                                </div>
                            </li>
                        ))}
                    </ul>
                </Section>
            </Card>
            <div className="grid gap-5">
                <Card className="p-5">
                    <Section title={copy.type}>
                        <div className="grid gap-3">
                            <p className="text-page font-semibold">
                                {copy.pageTitle}
                            </p>
                            <p className="text-section font-semibold">
                                {copy.sectionTitle}
                            </p>
                            <p className="text-sm">{copy.body}</p>
                            <p className="text-xs text-ink-muted">
                                {copy.caption}
                            </p>
                        </div>
                        <Separator />
                        <dl className="flex flex-wrap gap-2">
                            <dt className="text-sm font-semibold">
                                {copy.space}
                            </dt>
                            <dd className="flex flex-wrap gap-2">
                                {[4, 8, 12, 16, 24, 32].map((space) => (
                                    <Badge key={space}>{space} px</Badge>
                                ))}
                            </dd>
                        </dl>
                    </Section>
                </Card>
            </div>
            <Card className="p-5 lg:col-span-2">
                <Section title={copy.actions}>
                    <div className="flex flex-wrap gap-2">
                        <Dialog
                            trigger={copy.primary}
                            triggerVariant="primary"
                            title={copy.dialogTitle}
                            description={copy.confirmationBody}
                        />
                        <Button
                            variant="secondary"
                            popoverTarget="button-example-info"
                        >
                            {copy.secondary}
                        </Button>
                        <Button
                            variant="outline"
                            popoverTarget="button-example-info"
                        >
                            {copy.outline}
                        </Button>
                        <Button
                            variant="ghost"
                            popoverTarget="button-example-info"
                        >
                            {copy.ghost}
                        </Button>
                        <ConfirmationDialog
                            trigger={copy.destructive}
                            triggerVariant="destructive"
                            title={copy.confirmationTitle}
                            description={copy.confirmationBody}
                            onConfirm={() =>
                                document
                                    .getElementById("button-example-info")
                                    ?.showPopover()
                            }
                        />
                        <Button disabled>{copy.disabled}</Button>
                        <Button variant="secondary" loading>
                            {copy.processing}
                        </Button>
                        <Tooltip text={copy.alert}>
                            {(id) => (
                                <IconButton
                                    label={copy.popover}
                                    aria-describedby={id}
                                    popoverTarget="button-example-info"
                                >
                                    <Info aria-hidden />
                                </IconButton>
                            )}
                        </Tooltip>
                        <div
                            popover="auto"
                            id="button-example-info"
                            className="m-auto max-w-[calc(100vw-2rem)] rounded-overlay border border-border bg-surface p-4 text-sm text-ink shadow-layer"
                        >
                            {copy.alertBody}
                        </div>
                    </div>
                </Section>
            </Card>
        </div>
    );
}

function FormExample() {
    const [validity, setValidity] = useState<"idle" | "invalid" | "valid">(
        "idle",
    );
    function validate(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const field = event.currentTarget.elements.namedItem("exampleTitle");
        if (!(field instanceof HTMLInputElement)) return;
        const valid = field.value.trim().length >= 3;
        setValidity(valid ? "valid" : "invalid");
        if (!valid) field.focus();
    }
    return (
        <Card className="max-w-(--form-width) p-5">
            <Section title={copy.formTitle}>
                <form noValidate onSubmit={validate} className="grid gap-4">
                    <Field
                        label={copy.titleField}
                        required
                        hint={copy.titleHint}
                        error={validity === "invalid" ? copy.error : undefined}
                    >
                        {(props) => (
                            <Input
                                {...props}
                                name="exampleTitle"
                                placeholder={copy.titleExample}
                                onChange={() => setValidity("idle")}
                            />
                        )}
                    </Field>
                    <Field label={copy.category}>
                        {(props) => (
                            <Select {...props}>
                                <option>{copy.basic}</option>
                                <option>{copy.extended}</option>
                            </Select>
                        )}
                    </Field>
                    <Field label={copy.note} optional>
                        {(props) => <Textarea {...props} name="note" />}
                    </Field>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label={copy.readonly}>
                            {(props) => (
                                <Input {...props} value={copy.fixed} readOnly />
                            )}
                        </Field>
                        <Field label={copy.unavailable}>
                            {(props) => (
                                <Input
                                    {...props}
                                    value={copy.locked}
                                    disabled
                                />
                            )}
                        </Field>
                    </div>
                    <RadioGroup
                        legend={copy.options}
                        name="exampleView"
                        defaultValue="basic"
                        options={[
                            { value: "basic", label: copy.basic },
                            { value: "extended", label: copy.extended },
                        ]}
                    />
                    <Checkbox label={copy.checked} />
                    <Switch label={copy.enable} />
                    {validity === "valid" && (
                        <p role="status">
                            <StatusBadge tone="success">
                                {copy.valid}
                            </StatusBadge>
                        </p>
                    )}
                    <Button type="submit" className="justify-self-start">
                        {copy.validate}
                    </Button>
                </form>
            </Section>
        </Card>
    );
}

const columns = [
    {
        id: "label",
        label: copy.rowLabel,
        cell: (row: Example) => `${copy.record} ${row.id}`,
    },
    {
        id: "status",
        label: copy.status,
        cell: (row: Example) => (
            <StatusBadge tone={row.tone}>{row.label}</StatusBadge>
        ),
    },
    {
        id: "count",
        label: copy.count,
        align: "end" as const,
        cell: (row: Example) => row.count,
    },
    {
        id: "actions",
        label: copy.details,
        align: "end" as const,
        cell: (row: Example) => (
            <Dialog
                trigger={copy.inspect}
                triggerLabel={`${copy.inspect} ${copy.record} ${row.id}`}
                triggerSize="small"
                triggerVariant="secondary"
                title={`${copy.record} ${row.id}`}
                description={row.label}
            />
        ),
    },
];

function DataExample() {
    const [density, setDensity] = useState<Density>("comfortable");
    const [display, setDisplay] = useState("data");
    const [page, setPage] = useState(1);
    return (
        <Card className="p-5">
            <Section title={copy.table}>
                <p className="text-sm text-ink-secondary">{copy.tableHelp}</p>
                <Toolbar>
                    <Segments
                        label={copy.density}
                        value={density}
                        options={[
                            { value: "comfortable", label: ui.comfortable },
                            { value: "compact", label: ui.compact },
                        ]}
                        onChange={setDensity}
                    />
                    <Field label={copy.display}>
                        {(props) => (
                            <Select
                                {...props}
                                value={display}
                                onChange={(event) =>
                                    setDisplay(event.target.value)
                                }
                            >
                                <option value="data">{copy.data}</option>
                                <option value="empty">{copy.empty}</option>
                                <option value="loading">{copy.loading}</option>
                                <option value="error">{copy.failed}</option>
                            </Select>
                        )}
                    </Field>
                </Toolbar>
                <Table
                    caption={copy.table}
                    columns={columns}
                    rows={
                        display === "data"
                            ? examples.slice((page - 1) * 3, page * 3)
                            : []
                    }
                    rowKey={(row) => row.id}
                    density={density}
                    fallback={
                        display === "loading" ? (
                            <LoadingState skeleton />
                        ) : display === "error" ? (
                            <ErrorState
                                description={copy.failedHelp}
                                onRetry={() => setDisplay("data")}
                            />
                        ) : (
                            <EmptyState description={copy.emptyHelp} />
                        )
                    }
                />
                {display === "data" && (
                    <Pagination page={page} total={2} onChange={setPage} />
                )}
            </Section>
        </Card>
    );
}

function Feedback({ notify }: { notify: (message: string) => void }) {
    return (
        <div className="grid gap-5 lg:grid-cols-2">
            <Card className="p-5">
                <Section title={copy.overlays}>
                    <div className="flex flex-wrap gap-2">
                        <Dialog
                            trigger={copy.dialog}
                            title={copy.dialogTitle}
                            description={copy.dialogBody}
                        />
                        <Dialog
                            sheet
                            trigger={copy.sheet}
                            title={copy.sheet}
                            description={copy.dialogBody}
                        />
                        <ConfirmationDialog
                            trigger={copy.confirmation}
                            title={copy.confirmationTitle}
                            description={copy.confirmationBody}
                            onConfirm={() => notify(copy.confirmed)}
                        />
                        <Popover label={copy.popover}>
                            <p>{copy.alertBody}</p>
                        </Popover>
                        <DropdownMenu
                            label={copy.menu}
                            actions={[
                                {
                                    label: copy.toast,
                                    run: () => notify(copy.toastBody),
                                },
                            ]}
                        />
                    </div>
                    <Alert title={copy.alert}>{copy.alertBody}</Alert>
                    <Button
                        variant="outline"
                        onClick={() => notify(copy.toastBody)}
                    >
                        {copy.toast}
                    </Button>
                </Section>
            </Card>
            <Card className="p-5">
                <Section title={copy.states}>
                    <LoadingState skeleton />
                    <Separator />
                    <EmptyState description={copy.emptyHelp} />
                    <Separator />
                    <ErrorState
                        description={copy.failedHelp}
                        onRetry={() => notify(copy.toastBody)}
                    />
                </Section>
            </Card>
        </div>
    );
}
