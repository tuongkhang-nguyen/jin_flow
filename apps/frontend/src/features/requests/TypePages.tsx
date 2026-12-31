import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { Ellipsis } from "lucide-react";
import { Breadcrumb, PageHeader, Toolbar } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { StatusBadge, Table, type Tone } from "@/components/ui/display";
import {
    Alert,
    EmptyState,
    ErrorState,
    LoadingState,
    Toast,
} from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { ConfirmationDialog, DropdownMenu } from "@/components/ui/overlay";
import { isOk } from "@/lib/api";
import { formatDateTime } from "@/lib/date";
import { fold } from "@/lib/text";
import { apiMessage } from "../session/copy";
import {
    can,
    requestsPath,
    useResource,
    useSession,
    type Workspace,
} from "../session/session";
import { builderCopy } from "./builderCopy";
import { typeCopy as copy } from "./formCopy";
import { leaveCopy } from "./leaveCopy";
import { SectionLinks } from "./RequestPages";
import { templates } from "./templates";
import { TypeMenu } from "./TypeMenu";
import { newTypeCode, typePath, typesPath, useEditor } from "./types";
import { typesApi } from "./useTypeSaving";

type Managed = {
    code: string;
    name: string;
    category?: string | null;
    release: number | null;
    changed: boolean;
    archived: boolean;
    /** Đơn chưa xong, gồm cả đơn đang chờ người gửi sửa. */
    running?: number;
    publishedAt?: string | null;
    publishedBy?: string | null;
};

const states = {
    active: { label: copy.active, tone: "success" },
    changed: { label: copy.changed, tone: "warning" },
    draft: { label: copy.draft, tone: "info" },
    archived: { label: copy.archived, tone: "neutral" },
} satisfies Record<string, { label: string; tone: Tone }>;

const stateOf = ({ archived, release, changed }: Managed) =>
    archived ? "archived" : !release ? "draft" : changed ? "changed" : "active";

export function TypeListPage() {
    return useEditor((workspace) => <TypeList workspace={workspace} />);
}

function TypeList({ workspace }: { workspace: Workspace }) {
    const { call } = useSession();
    const navigate = useNavigate();
    const types = useResource<Managed[]>(typesApi(workspace));
    const [query, setQuery] = useState("");
    const [category, setCategory] = useState<string>();
    const [status, setStatus] = useState("");
    const [stopping, setStopping] = useState<Managed>();
    const [asking, setAsking] = useState(false);
    const [notice, setNotice] = useState<string>();
    const [failure, setFailure] = useState<string>();

    const all = types.data ?? [];
    const words = fold(query).split(/\s+/).filter(Boolean);
    const rows = all.filter(
        (type) =>
            words.every((word) => fold(type.name).includes(word)) &&
            (category === undefined || (type.category ?? "") === category) &&
            (!status || stateOf(type) === status),
    );
    const categories = [
        ...new Set(all.map((type) => type.category ?? "")),
    ].sort((a, b) => Number(!a) - Number(!b) || a.localeCompare(b, "vi"));

    async function archive({ code }: Managed, archived: boolean) {
        setFailure(undefined);
        const result = await call(
            "PUT",
            `${typesApi(workspace)}/${code}/archived`,
            { body: { archived } },
        );
        if (isOk(result))
            setNotice(archived ? copy.archivedDone : copy.restored);
        else setFailure(apiMessage(result));
        types.reload();
    }

    return (
        <>
            <PageHeader
                title={copy.title}
                description={
                    <>
                        {copy.description}
                        {can(workspace, "LEAVE_POLICY_MANAGE") ? (
                            <Link
                                to={`${requestsPath(workspace.id)}/leave`}
                                className="text-info underline underline-offset-4"
                            >
                                {leaveCopy.title}
                            </Link>
                        ) : (
                            leaveCopy.title
                        )}
                        .
                    </>
                }
                primary={
                    <Button
                        onClick={() =>
                            void navigate(`${typesPath(workspace)}/templates`)
                        }
                    >
                        {builderCopy.newType}
                    </Button>
                }
            />
            <SectionLinks workspace={workspace} />
            <div className="grid gap-4">
                {failure && (
                    <div role="alert">
                        <Alert tone="error" title={copy.failed}>
                            {failure}
                        </Alert>
                    </div>
                )}
                {types.error ? (
                    <ErrorState
                        description={types.error}
                        onRetry={types.reload}
                    />
                ) : !types.data ? (
                    <LoadingState skeleton />
                ) : (
                    <>
                        {all.length > 0 && (
                            <Toolbar
                                actions={
                                    <span
                                        role="status"
                                        className="text-sm text-ink-secondary"
                                    >
                                        {builderCopy.count(
                                            rows.length,
                                            all.length,
                                        )}
                                    </span>
                                }
                            >
                                <Field label={builderCopy.find}>
                                    {(attributes) => (
                                        <Input
                                            {...attributes}
                                            type="search"
                                            value={query}
                                            onChange={(event) =>
                                                setQuery(event.target.value)
                                            }
                                        />
                                    )}
                                </Field>
                                <Field label={copy.category}>
                                    {(attributes) => (
                                        <Select
                                            {...attributes}
                                            // Nhóm trống cũng là một lựa chọn, nên giá trị có tiền tố.
                                            value={
                                                category === undefined
                                                    ? ""
                                                    : `=${category}`
                                            }
                                            onChange={({ target }) =>
                                                setCategory(
                                                    target.value
                                                        ? target.value.slice(1)
                                                        : undefined,
                                                )
                                            }
                                        >
                                            <option value="">
                                                {builderCopy.allCategories}
                                            </option>
                                            {categories.map((name) => (
                                                <option
                                                    key={name}
                                                    value={`=${name}`}
                                                >
                                                    {name ||
                                                        builderCopy.noCategory}
                                                </option>
                                            ))}
                                        </Select>
                                    )}
                                </Field>
                                <Field label={copy.status}>
                                    {(attributes) => (
                                        <Select
                                            {...attributes}
                                            value={status}
                                            onChange={(event) =>
                                                setStatus(event.target.value)
                                            }
                                        >
                                            <option value="">
                                                {builderCopy.allStates}
                                            </option>
                                            {Object.entries(states).map(
                                                ([value, { label }]) => (
                                                    <option
                                                        key={value}
                                                        value={value}
                                                    >
                                                        {label}
                                                    </option>
                                                ),
                                            )}
                                        </Select>
                                    )}
                                </Field>
                            </Toolbar>
                        )}
                        <Table
                            caption={copy.list}
                            rows={rows}
                            rowKey={({ code }) => code}
                            columns={[
                                {
                                    id: "name",
                                    label: copy.name,
                                    cell: ({ code, name }) => (
                                        <Link
                                            to={typePath(
                                                workspace,
                                                code,
                                                "form",
                                            )}
                                            className="font-semibold text-info underline-offset-4 hover:underline"
                                        >
                                            {name}
                                        </Link>
                                    ),
                                },
                                {
                                    id: "category",
                                    label: copy.category,
                                    cell: (type) => type.category ?? "–",
                                },
                                {
                                    id: "status",
                                    label: copy.status,
                                    cell: (type) => {
                                        const { label, tone } =
                                            states[stateOf(type)];
                                        return (
                                            <StatusBadge tone={tone}>
                                                {label}
                                            </StatusBadge>
                                        );
                                    },
                                },
                                {
                                    id: "running",
                                    label: builderCopy.running,
                                    align: "end",
                                    cell: ({ running }) => running ?? "–",
                                },
                                {
                                    id: "published",
                                    label: builderCopy.lastRelease,
                                    cell: (type) => <LastRelease type={type} />,
                                },
                                {
                                    id: "actions",
                                    label: copy.actions,
                                    align: "end",
                                    cell: (type) => (
                                        <DropdownMenu
                                            label={builderCopy.more(type.name)}
                                            icon={<Ellipsis aria-hidden />}
                                            actions={[
                                                {
                                                    label: builderCopy.copyType,
                                                    run: () =>
                                                        void navigate(
                                                            `${typePath(workspace, newTypeCode, "form")}?copy=${type.code}`,
                                                        ),
                                                },
                                                type.archived
                                                    ? {
                                                          label: copy.restore,
                                                          run: () =>
                                                              void archive(
                                                                  type,
                                                                  false,
                                                              ),
                                                      }
                                                    : {
                                                          label: copy.archive,
                                                          run: () => {
                                                              setStopping(type);
                                                              setAsking(true);
                                                          },
                                                      },
                                            ]}
                                        />
                                    ),
                                },
                            ]}
                            fallback={
                                <EmptyState
                                    description={
                                        all.length
                                            ? builderCopy.noMatch
                                            : copy.none
                                    }
                                />
                            }
                        />
                    </>
                )}
            </div>
            <ConfirmationDialog
                shown={asking}
                onDismiss={() => setAsking(false)}
                title={copy.archiveTitle(stopping?.name ?? "")}
                description={copy.archiveHelp}
                confirmLabel={copy.archive}
                onConfirm={() => {
                    if (stopping) void archive(stopping, true);
                }}
            />
            <Toast message={notice} dismiss={() => setNotice(undefined)} />
        </>
    );
}

function LastRelease({
    type: { release, publishedAt, publishedBy },
}: {
    type: Managed;
}) {
    if (!release) return "–";
    const detail = [publishedAt && formatDateTime(publishedAt), publishedBy]
        .filter(Boolean)
        .join(", ");
    return (
        <>
            {builderCopy.releaseNumber(release)}
            {detail && (
                <span className="block text-ink-secondary">{detail}</span>
            )}
        </>
    );
}

/** Chọn điểm bắt đầu cho một loại đơn mới. */
export function TypeTemplatesPage() {
    const navigate = useNavigate();
    return useEditor((workspace) => (
        <>
            <Breadcrumb
                parent={{ to: typesPath(workspace), label: copy.title }}
                current={copy.start}
            />
            <PageHeader
                title={copy.start}
                description={copy.startHelp}
                secondary={
                    <Button
                        variant="outline"
                        onClick={() =>
                            void navigate(typePath(workspace, newTypeCode))
                        }
                    >
                        {copy.blank}
                    </Button>
                }
            />
            <TypeMenu
                label={copy.templates}
                find={copy.findTemplate}
                none={copy.noTemplate}
                items={templates.map(({ id, name, category, description }) => ({
                    name,
                    category,
                    description,
                    to: `${typePath(workspace, newTypeCode, "form")}?template=${id}`,
                }))}
            />
        </>
    ));
}
