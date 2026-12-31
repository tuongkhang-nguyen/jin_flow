import { useEffect, useRef, useState } from "react";
import {
    useLocation,
    useNavigate,
    useParams,
    useSearchParams,
} from "react-router";
import { CircleCheck, Redo2, TriangleAlert, Undo2 } from "lucide-react";
import { Breadcrumb, PageHeader, TabLinks } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { Alert, ErrorState, LoadingState } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/form";
import { isOk } from "@/lib/api";
import { formatTime } from "@/lib/date";
import { useRequestTypes } from "../organization/requestTypes";
import { apiMessage } from "../session/copy";
import { useResource, useSession, type Workspace } from "../session/session";
import { builderCopy } from "./builderCopy";
import { flowProblems } from "./flowDraft";
import { FlowEditor } from "./FlowEditor";
import type { Unit } from "./flowText";
import { typeCopy as copy } from "./formCopy";
import { measured, type FormDefinition, type Typed } from "./forms";
import { FormTab } from "./FormTab";
import { LeaveDialog, useLeaveGuard } from "./LeaveDialog";
import { PublishTab, type PublishOutcome } from "./PublishTab";
import { Simulation, type SimulationState } from "./Simulation";
import { lines, template } from "./templates";
import { describeChanges } from "./typeChanges";
import {
    findProblems,
    fromDefinition,
    type DraftProblem,
    type TypeDraft,
} from "./typeDraft";
import { newTypeCode, typePath, typesPath, useEditor, type Tab } from "./types";
import { isStale, typesApi, useTypeSaving } from "./useTypeSaving";

type Saved = {
    code: string;
    name: string;
    definition: FormDefinition;
    revision: number;
    release: number | null;
    archived: boolean;
    /** Tên của những người được chỉ định trong tuyến duyệt. */
    people?: Record<string, string>;
};
type Released = { name: string; release: number; definition: FormDefinition };
type History = {
    past: TypeDraft[];
    present: TypeDraft;
    future: TypeDraft[];
    /** Gõ liên tiếp trong cùng một ô chỉ tính là một lần sửa. */
    tag?: string;
};
const maxHistory = 50;
const tabs = Object.keys(builderCopy.tab) as Tab[];

export function TypeBuilderPage() {
    const { code = newTypeCode } = useParams();
    const [parameters] = useSearchParams();
    const start = parameters.get("template");
    const source = parameters.get("copy");
    // Loại đơn vừa tạo ở đây có địa chỉ mới, nhưng vẫn là bản đang soạn này.
    const [created, setCreated] = useState<string>();
    return useEditor((workspace) =>
        code === newTypeCode || code === created ? (
            <NewType
                key={newTypeCode}
                workspace={workspace}
                start={start}
                source={source}
                onCreated={setCreated}
            />
        ) : (
            <SavedType key={code} workspace={workspace} code={code}>
                {(saved) => (
                    <Builder
                        workspace={workspace}
                        saved={saved}
                        people={saved.people}
                        start={fromDefinition(saved.name, saved.definition)}
                    />
                )}
            </SavedType>
        ),
    );
}

function NewType({
    workspace,
    start,
    source: from,
    onCreated,
}: {
    workspace: Workspace;
    start: string | null;
    /** Mã loại đơn được nhân bản. */
    source: string | null;
    onCreated: (code: string) => void;
}) {
    // Sau lần lưu đầu, địa chỉ không còn nói bắt đầu từ đâu.
    const [source] = useState(from);
    const [draft] = useState(() => template(start));
    if (!source)
        return (
            <Builder
                workspace={workspace}
                start={draft}
                onCreated={onCreated}
            />
        );
    return (
        <SavedType workspace={workspace} code={source}>
            {({ name, definition, people }) => (
                <Builder
                    workspace={workspace}
                    people={people}
                    start={fromDefinition(builderCopy.copyOf(name), definition)}
                    onCreated={onCreated}
                />
            )}
        </SavedType>
    );
}

function SavedType({
    workspace,
    code,
    children,
}: {
    workspace: Workspace;
    code: string;
    children: (saved: Saved) => React.ReactNode;
}) {
    const type = useResource<Saved>(
        `${typesApi(workspace)}/${encodeURIComponent(code)}`,
    );
    if (type.error)
        return (
            <>
                <PageHeader title={copy.title} />
                <ErrorState description={type.error} onRetry={type.reload} />
            </>
        );
    return type.data ? children(type.data) : <LoadingState skeleton />;
}

/** Soạn một loại đơn. Bản đang soạn nằm ở đây, chung cho cả bốn tab. */
function Builder({
    workspace,
    saved,
    start,
    people: names,
    onCreated,
}: {
    workspace: Workspace;
    saved?: Saved;
    start: TypeDraft;
    people?: Record<string, string>;
    onCreated?: (code: string) => void;
}) {
    const { call } = useSession();
    const navigate = useNavigate();
    const { state, search } = useLocation();
    const { code: opened = newTypeCode, tab: wanted } = useParams();
    const tab = tabs.find((item) => item === wanted) ?? "general";
    const at = (state as { at?: string } | null)?.at;

    const positions = useResource<Unit[]>(
        `/api/workspaces/${workspace.id}/positions`,
    );
    const departments = useResource<Unit[]>(
        `/api/workspaces/${workspace.id}/departments`,
    );
    const types = useRequestTypes(workspace.id);
    const [people, setPeople] = useState(names ?? {});
    const [history, setHistory] = useState<History>({
        past: [],
        present: start,
        future: [],
    });
    const draft = history.present;
    const [field, setField] = useState(draft.fields[0]?.id);
    const [trial, setTrial] = useState<Typed>({});
    const [simulation, setSimulation] = useState<SimulationState>({
        typed: {},
    });
    // Lỗi chỉ hiện ngay tại chỗ sau khi đã xem tab Kiểm tra và phát hành.
    const [checked, setChecked] = useState(tab === "publish");
    if (tab === "publish" && !checked) setChecked(true);
    const [unnamed, setUnnamed] = useState(false);
    const [release, setRelease] = useState(saved?.release ?? null);
    const [publishing, setPublishing] = useState(false);
    const [outcome, setOutcome] = useState<PublishOutcome>();

    const status = useRef<HTMLSpanElement>(null);
    const [leaving, setLeaving] = useState(false);
    const saving = useTypeSaving({
        workspace,
        saved,
        draft,
        paused: publishing || leaving,
        onCreated: (code) => onCreated?.(code),
    });
    const { code, dirty, stale } = saving;
    const own = [opened, code ?? opened].map((item) =>
        typePath(workspace, item),
    );
    const blocker = useLeaveGuard(dirty, (path) =>
        own.some((base) => path === base || path.startsWith(`${base}/`)),
    );
    if (leaving !== (blocker.state === "blocked"))
        setLeaving(blocker.state === "blocked");
    const settled = blocker.state === "unblocked";
    useEffect(() => {
        if (code && opened !== code && settled)
            void navigate(typePath(workspace, code, tab), {
                replace: true,
                state: { stay: true },
            });
    }, [code, opened, settled, navigate, workspace, tab]);

    const released = useResource<Released>(
        release && code && !saved?.archived
            ? `/api/workspaces/${workspace.id}/request-types/${code}/form`
            : null,
    );
    const { reload } = released;
    useEffect(() => {
        // Tab mới bắt đầu từ trên cùng, trừ khi được đưa tới đúng một chỗ.
        if (!at) window.scrollTo(0, 0);
    }, [tab, at]);
    useEffect(() => {
        // Người khác có thể vừa phát hành.
        if (tab === "publish") reload();
    }, [tab, reload]);

    function edit(next: (current: History) => History) {
        setHistory(next);
        setOutcome(undefined);
    }

    function change(next: Partial<TypeDraft>, tag?: string) {
        edit(({ past, present, tag: last }) => ({
            past:
                tag && tag === last
                    ? past
                    : [...past, present].slice(-maxHistory),
            present: { ...present, ...next },
            future: [],
            tag,
        }));
    }

    const undo = () =>
        edit(({ past, present, future }) => ({
            past: past.slice(0, -1),
            present: past.at(-1) ?? present,
            future: past.length ? [present, ...future] : future,
        }));
    const redo = () =>
        edit(({ past, present, future: [next, ...future] }) => ({
            past: next ? [...past, present] : past,
            present: next ?? present,
            future,
        }));

    const known = {
        positions: (positions.data ?? []).map(({ id }) => id),
        departments: (departments.data ?? []).map(({ id }) => id),
    };
    const started = opened === newTypeCode ? search : "";
    const linkTo = (to: Tab) => `${typePath(workspace, opened, to)}${started}`;

    async function save() {
        if (!draft.name.trim()) {
            setUnnamed(true);
            return false;
        }
        return Boolean(await saving.store());
    }

    /** Chưa có tên thì chưa lưu được, nên đưa tới ô tên. */
    function askName() {
        if (!draft.name.trim())
            void navigate(linkTo("general"), {
                state: { stay: true, at: "name" },
            });
    }

    async function publish() {
        if (publishing) return;
        setOutcome(undefined);
        setPublishing(true);
        const current = await saving.store();
        if (current) {
            const result = await call(
                "POST",
                `${typesApi(workspace)}/${current.code}/publish`,
                { body: { revision: current.revision } },
            );
            if (isOk(result)) {
                setOutcome({ notice: copy.published });
                setRelease((last) => last ?? 1);
                reload();
            } else if (isStale(result)) saving.stop();
            else setOutcome({ failure: apiMessage(result) });
        } else setOutcome({ failure: builderCopy.saveFailed });
        setPublishing(false);
    }

    const title =
        draft.name.trim() || (code ? builderCopy.unnamedType : copy.newTitle);
    const missing = positions.error ? positions : departments;
    if (missing.error)
        return (
            <>
                <PageHeader title={title} />
                <ErrorState
                    description={missing.error}
                    onRetry={missing.reload}
                />
            </>
        );
    if (!positions.data || !departments.data) return <LoadingState skeleton />;

    const directory = {
        positions: positions.data,
        departments: departments.data,
        people,
    };
    const problems = findProblems(draft, known);
    const inUse = released.data?.release ?? release;

    return (
        <div data-wide>
            <LeaveDialog blocker={blocker} save={save} onFailed={askName} />
            <Breadcrumb
                parent={{ to: typesPath(workspace), label: copy.title }}
                current={title}
            />
            <div className="page-bar mb-5">
                <PageHeader
                    title={title}
                    status={
                        <>
                            <span
                                ref={status}
                                tabIndex={-1}
                                className="flex flex-wrap items-center gap-x-3 outline-none"
                            >
                                <SaveStatus
                                    saving={saving}
                                    nameless={!draft.name.trim()}
                                />
                            </span>
                            {inUse !== null && (
                                <span>{builderCopy.current(inUse)}</span>
                            )}
                        </>
                    }
                    secondary={
                        <>
                            <Button
                                variant="outline"
                                aria-label={copy.undo}
                                disabled={!history.past.length || publishing}
                                onClick={undo}
                            >
                                <Undo2 aria-hidden />
                                <span className="hidden lg:inline">
                                    {copy.undo}
                                </span>
                            </Button>
                            <Button
                                variant="outline"
                                aria-label={copy.redo}
                                disabled={!history.future.length || publishing}
                                onClick={redo}
                            >
                                <Redo2 aria-hidden />
                                <span className="hidden lg:inline">
                                    {copy.redo}
                                </span>
                            </Button>
                            {!code && (
                                <Button
                                    variant="outline"
                                    loading={saving.working}
                                    onClick={() => {
                                        // Lưu xong thì nút này biến mất.
                                        status.current?.focus();
                                        void save().then((done) => {
                                            if (!done) askName();
                                        });
                                    }}
                                >
                                    {copy.save}
                                </Button>
                            )}
                        </>
                    }
                    primary={
                        <Button
                            variant={tab === "publish" ? "outline" : "primary"}
                            onClick={() =>
                                void navigate(linkTo("publish"), {
                                    state: { stay: true },
                                })
                            }
                        >
                            {builderCopy.review}
                        </Button>
                    }
                />
                <TabLinks
                    label={builderCopy.tabs}
                    stay
                    className="mt-1 flex-nowrap overflow-x-auto overflow-y-hidden"
                    links={tabs.map((item) => ({
                        to: linkTo(item),
                        label: builderCopy.tab[item],
                        extra: item === "publish" && problems.length > 0 && (
                            <span
                                role="img"
                                aria-label={builderCopy.toFix(problems.length)}
                                className="rounded-control bg-warning-soft px-1.5 text-xs text-warning"
                            >
                                {problems.length}
                            </span>
                        ),
                    }))}
                />
            </div>
            <div className="grid min-w-0 gap-5">
                {stale && (
                    <div role="alert" className="max-w-3xl">
                        <Alert tone="warning" title={builderCopy.staleTitle}>
                            <p>{builderCopy.staleHelp}</p>
                            <a
                                href={typePath(workspace, code ?? opened, tab)}
                                target="_blank"
                                rel="noreferrer"
                                className="mt-2 inline-flex min-h-8 items-center font-semibold text-info underline underline-offset-4"
                            >
                                {builderCopy.openLatest}
                            </a>
                        </Alert>
                    </div>
                )}
                {saved?.archived && (
                    <div className="max-w-3xl">
                        <Alert tone="warning" title={copy.archived}>
                            {copy.archivedNotice}
                        </Alert>
                    </div>
                )}
                {tab === "general" ? (
                    <General
                        draft={draft}
                        focusName={at === "name"}
                        nameError={
                            (unnamed || checked) && !draft.name.trim()
                                ? copy.problems.name
                                : undefined
                        }
                        // Gồm cả nhóm Workspace tự đặt ở các loại đơn khác.
                        categories={[
                            ...new Set([
                                ...(types.available ?? []).flatMap(
                                    ({ category }) => category ?? [],
                                ),
                                ...Object.values(lines),
                            ]),
                        ]}
                        onChange={change}
                    />
                ) : tab === "form" ? (
                    <FormTab
                        draft={draft}
                        selected={field}
                        onSelect={setField}
                        start={at}
                        problems={checked ? problems : []}
                        trial={trial}
                        onTrial={(next) =>
                            setTrial((current) => ({ ...current, ...next }))
                        }
                        onChange={(fields, tag) => change({ fields }, tag)}
                    />
                ) : tab === "route" ? (
                    <>
                        <p className="max-w-3xl text-sm text-ink-secondary">
                            {copy.stepsHelp}
                        </p>
                        <FlowEditor
                            workspaceId={workspace.id}
                            steps={draft.steps}
                            fields={measured(draft.fields)}
                            directory={directory}
                            start={at}
                            problems={
                                checked
                                    ? flowProblems(
                                          draft.steps,
                                          measured(draft.fields),
                                          known,
                                      )
                                    : []
                            }
                            onPerson={(id, name) =>
                                setPeople((current) => ({
                                    ...current,
                                    [id]: name,
                                }))
                            }
                            onChange={(steps, tag) => change({ steps }, tag)}
                        />
                        <div className="mt-3 max-w-5xl">
                            <Simulation
                                workspace={workspace}
                                draft={draft}
                                known={known}
                                state={simulation}
                                onState={(next) =>
                                    setSimulation((current) => ({
                                        ...current,
                                        ...next(current),
                                    }))
                                }
                            />
                        </div>
                    </>
                ) : (
                    <PublishTab
                        name={title}
                        problems={problems}
                        linkTo={({ place, key }: DraftProblem) => ({
                            to: linkTo(place),
                            state: {
                                stay: true,
                                at: place === "general" ? "name" : key,
                            },
                            onClick: () => {
                                if (place === "form" && key) setField(key);
                            },
                        })}
                        changes={
                            release === null
                                ? undefined
                                : {
                                      texts:
                                          released.data &&
                                          describeChanges(
                                              fromDefinition(
                                                  released.data.name,
                                                  released.data.definition,
                                              ),
                                              draft,
                                              directory,
                                          ),
                                      error: released.error,
                                      onRetry: reload,
                                  }
                        }
                        outcome={outcome}
                        archived={Boolean(saved?.archived)}
                        blocked={stale}
                        working={publishing}
                        onPublish={() => void publish()}
                        onBack={() => void navigate(typesPath(workspace))}
                    />
                )}
            </div>
        </div>
    );
}

function SaveStatus({
    saving: { code, dirty, working, failure, stale, savedAt, store },
    nameless,
}: {
    saving: ReturnType<typeof useTypeSaving>;
    nameless: boolean;
}) {
    if (stale)
        return (
            <span className="inline-flex items-center gap-1 text-warning">
                <TriangleAlert aria-hidden className="size-4" />
                {builderCopy.stopped}
            </span>
        );
    if (failure && !working)
        return (
            <>
                <span role="alert" className="text-error">
                    {builderCopy.saveFailed}. {failure}
                </span>
                <button
                    type="button"
                    className="min-h-6 font-semibold text-info underline underline-offset-4"
                    onClick={() => void store()}
                >
                    {builderCopy.retry}
                </button>
            </>
        );
    if (working) return builderCopy.saving;
    if (code && nameless) return builderCopy.nameFirst;
    if (dirty) return builderCopy.pending;
    if (!code) return builderCopy.notSaved;
    return (
        <span className="inline-flex items-center gap-1">
            <CircleCheck aria-hidden className="size-4 text-success" />
            {savedAt
                ? builderCopy.savedAt(formatTime(savedAt))
                : builderCopy.upToDate}
        </span>
    );
}

function General({
    draft,
    focusName,
    nameError,
    categories,
    onChange,
}: {
    draft: TypeDraft;
    focusName: boolean;
    nameError?: string;
    categories: string[];
    onChange: (next: Partial<TypeDraft>, tag?: string) => void;
}) {
    return (
        <div className="grid max-w-3xl gap-6">
            <p className="text-sm text-ink-secondary">{copy.editDetail}</p>
            <Field label={copy.name} required error={nameError}>
                {(attributes) => (
                    <Input
                        {...attributes}
                        autoFocus={focusName}
                        maxLength={100}
                        value={draft.name}
                        onChange={(event) =>
                            onChange({ name: event.target.value }, "name")
                        }
                    />
                )}
            </Field>
            <Field label={copy.category} hint={copy.categoryHint} optional>
                {(attributes) => (
                    <>
                        <Input
                            {...attributes}
                            list={`${attributes.id}-lines`}
                            maxLength={60}
                            value={draft.category}
                            onChange={(event) =>
                                onChange(
                                    { category: event.target.value },
                                    "category",
                                )
                            }
                        />
                        <datalist id={`${attributes.id}-lines`}>
                            {categories.map((category) => (
                                <option key={category} value={category} />
                            ))}
                        </datalist>
                    </>
                )}
            </Field>
            <Field label={copy.about} hint={copy.aboutHint} optional>
                {(attributes) => (
                    <Input
                        {...attributes}
                        maxLength={200}
                        value={draft.description}
                        onChange={(event) =>
                            onChange(
                                { description: event.target.value },
                                "description",
                            )
                        }
                    />
                )}
            </Field>
        </div>
    );
}
