// Loại đơn: đang dùng gì, bản nào đã phát hành, loại nào cần xem lại, và danh mục dùng chung.
import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { Ellipsis, FilePlus2, SquarePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Segments, StatusBadge, type Tone } from "@/components/ui/display";
import { ConfirmationDialog, Dialog, DropdownMenu } from "@/components/ui/overlay";
import { cn } from "@/lib/utils";
import { FlowWords } from "../type-trial/FlowWords";
import { exampleCode, fresh, type Draft } from "../type-trial/trial";
import { Blank, PageTitle, signsOf } from "./bits";
import { Catalog } from "./Catalog";
import { root, useSketch } from "./context";
import { draftOf, person, prefixOf, replaceType, typeOf, types, typesFor, type RequestType, type Version } from "./data";
import { run } from "./flow";
import { record } from "./journal";
import { TypeTile } from "./palette";
import { Paper } from "./Paper";
import { amountOf, askedOf, exampleOf } from "./sheet";
import { signings } from "./signing";
import { stepsOf } from "./steps";
import { useOps } from "./stuck";
import { AdminList, Filter, matches, useQuery, type Column } from "./table";
import { addType, confirmersFor, reviewOf, takeBack, typeStatus, type TypeStatus } from "./typebook";

const states: Record<TypeStatus, { text: string; tone: Tone }> = {
    live: { text: "Đang dùng", tone: "success" },
    changed: { text: "Có thay đổi chưa phát hành", tone: "info" },
    asked: { text: "Chờ xác nhận", tone: "warning" },
    draft: { text: "Bản nháp", tone: "warning" },
    stopped: { text: "Đã ngừng", tone: "neutral" },
};
const State = ({ type }: { type: RequestType }) => {
    const { text, tone } = states[typeStatus(type)];
    return <StatusBadge tone={tone}>{text}</StatusBadge>;
};
const Review = ({ type }: { type: RequestType }) =>
    reviewOf(type).length > 0 && <StatusBadge tone="error">Cần xem lại</StatusBadge>;
/** 14/12/2026 thành số để xếp. */
const dayNumber = (day = "") => Number(day.split("/").reverse().join("")) || 0;
const editLabel = ({ state, draft, asked }: RequestType) =>
    asked ? "Lấy lại để sửa" : state === "draft" || draft ? "Sửa tiếp" : "Sửa";
type Ask = { what: "stop" | "delete" | "drop"; type: RequestType };

export function TypesPage() {
    const { amount, touch } = useSketch();
    const navigate = useNavigate();
    const query = useQuery();
    const { pending } = useOps();
    const [ask, setAsk] = useState<Ask>();
    const { get } = query;
    const catalog = get("muc") === "danh-muc";
    const list = typesFor(amount);
    const running = new Map<string, number>();
    for (const { request } of pending) {
        const { id } = typeOf(request.type);
        running.set(id, (running.get(id) ?? 0) + 1);
    }
    const countOf = ({ id }: RequestType) => running.get(id) ?? 0;
    const rows = list.filter(
        (type) =>
            matches(`${type.name} ${type.description}`, get("tim")) &&
            (!get("nhom") || type.category === get("nhom")) &&
            (!get("tt") ||
                (get("tt") === "xem-lai"
                    ? reviewOf(type).length > 0
                    : typeStatus(type) === get("tt"))),
    );
    const opened = list.find(({ id }) => id === get("mo"));
    /** Bản đang chờ xác nhận thì lấy lại rồi mới sửa. */
    const edit = ({ id, asked: waiting }: RequestType) => {
        if (waiting) {
            takeBack(id);
            touch("Đã lấy lại bản đang chờ xác nhận");
        }
        void navigate(`${root}/loai-don/sua/${id}`);
    };
    function copy(type: RequestType) {
        const base = type.draft ?? draftOf(type);
        const id = addType({ ...fresh(base), name: `${base.name} (bản sao)` });
        touch(`Đã tạo bản nháp ${base.name} (bản sao)`);
        query.set({ mo: id, tim: "", nhom: "", tt: "", trang: "" }, true);
    }
    const again = (type: RequestType) => {
        replaceType(type.id, { state: "live" });
        record("REQUEST_TYPE_RESTORED", type.name);
        touch(`Đã dùng lại ${type.name}`);
    };
    const actionsOf = (type: RequestType) => {
        const status = typeStatus(type);
        return [
            { label: "Nhân bản", run: () => copy(type) },
            ...(status === "changed"
                ? [{ label: "Bỏ thay đổi chưa phát hành", run: () => setAsk({ what: "drop", type }) }]
                : []),
            ...(status === "draft"
                ? [{ label: "Xóa bản nháp", run: () => setAsk({ what: "delete", type }) }]
                : status === "stopped"
                  ? [{ label: "Dùng lại", run: () => again(type) }]
                  : type.state === "live"
                    ? [{ label: "Ngừng dùng", run: () => setAsk({ what: "stop", type }) }]
                    : []),
        ];
    };
    const last = ({ versions: [one] }: RequestType) =>
        one ? (
            <>
                {one.when}
                <span className="block text-xs text-ink-secondary">{person(one.by).name}</span>
            </>
        ) : (
            <span className="text-ink-secondary">Chưa phát hành</span>
        );
    const columns: Column<RequestType>[] = [
        {
            id: "ten",
            label: "Loại đơn",
            keep: true,
            by: ({ name }) => name,
            cell: (type) => (
                <span className="flex items-center gap-2">
                    <TypeTile icon={type.icon} category={type.category} color={type.color} size="small" />
                    <span className="min-w-0 font-semibold break-words">{type.name}</span>
                </span>
            ),
        },
        { id: "nhom", label: "Nhóm", by: ({ category }) => category, cell: ({ category }) => category },
        {
            id: "tt",
            label: "Trạng thái",
            keep: true,
            by: (type) => states[typeStatus(type)].text,
            cell: (type) => (
                <span className="flex flex-wrap gap-1">
                    <State type={type} />
                    <Review type={type} />
                </span>
            ),
        },
        {
            id: "chay",
            label: "Đơn đang chạy",
            className: "tabular-nums",
            by: countOf,
            cell: countOf,
        },
        {
            id: "phat-hanh",
            label: "Phát hành gần nhất",
            by: ({ versions }) => dayNumber(versions[0]?.when),
            cell: last,
        },
    ];
    const asked = ask?.type;
    const texts = asked && {
        stop: {
            title: `Ngừng dùng ${asked.name}?`,
            description: `${countOf(asked) ? `${countOf(asked)} đơn đang chạy vẫn đi hết đường duyệt.` : "Không có đơn nào đang chạy."} Nhân viên không tạo đơn mới được nữa. Bạn dùng lại được bất cứ lúc nào.`,
            label: "Ngừng dùng",
        },
        delete: {
            title: `Xóa bản nháp ${asked.name}?`,
            description: "Bản nháp này chưa phát hành nên chưa có đơn nào. Xóa rồi không lấy lại được.",
            label: "Xóa bản nháp",
        },
        drop: {
            title: "Bỏ thay đổi chưa phát hành?",
            description: `Bản ${asked.name} đang dùng giữ nguyên. Phần đang sửa sẽ mất.`,
            label: "Bỏ thay đổi",
        },
    }[ask.what];

    return (
        <>
            <PageTitle title="Loại đơn">
                {!catalog && (
                    <Button
                        size="small"
                        className="ms-auto"
                        onClick={() => navigate(`${root}/loai-don/tao`)}
                    >
                        <SquarePlus aria-hidden />
                        Tạo loại đơn
                    </Button>
                )}
            </PageTitle>
            <div className={cn("grid gap-3", opened && "max-split:[&>*:not(:last-child)]:hidden")}>
                <Segments
                    label="Mục"
                    className="w-fit"
                    value={catalog ? "danh-muc" : "loai"}
                    options={[
                        { value: "loai", label: "Loại đơn" },
                        { value: "danh-muc", label: "Danh mục dùng chung" },
                    ]}
                    onChange={(value) =>
                        query.set(
                            { muc: value === "loai" ? "" : value, mo: "", tim: "", nhom: "", tt: "", trang: "", xep: "" },
                            true,
                        )
                    }
                />
                {catalog ? (
                    <Catalog />
                ) : !list.length ? (
                    <Blank
                        icon={FilePlus2}
                        color="indigo"
                        title="Chưa có loại đơn nào"
                        description="Tạo loại đơn đầu tiên từ mẫu có sẵn hoặc từ mẫu giấy đang dùng."
                    />
                ) : (
                    <AdminList
                        label="Danh sách loại đơn"
                        query={query}
                        rows={rows}
                        keyOf={({ id }) => id}
                        nameOf={({ name }) => name}
                        columns={columns}
                        first="ten"
                        searchLabel="Tìm tên loại đơn"
                        unit="loại đơn"
                        filters={
                            <>
                                <Filter
                                    label="Mọi nhóm"
                                    name="nhom"
                                    query={query}
                                    options={[...new Set(list.map(({ category }) => category))].map(
                                        (one) => [one, one],
                                    )}
                                />
                                <Filter
                                    label="Mọi trạng thái"
                                    name="tt"
                                    query={query}
                                    options={[
                                        ...Object.entries(states).map(
                                            ([key, { text }]) => [key, text] as const,
                                        ),
                                        ["xem-lai", "Cần xem lại"],
                                    ]}
                                />
                            </>
                        }
                        card={(type) => (
                            <span className="grid gap-1">
                                <span className="flex items-center gap-2">
                                    <TypeTile icon={type.icon} category={type.category} color={type.color} size="small" />
                                    <b className="min-w-0 break-words">{type.name}</b>
                                </span>
                                <span className="flex flex-wrap gap-1">
                                    <State type={type} />
                                    <Review type={type} />
                                </span>
                                <span className="text-ink-secondary">
                                    {type.category}, {countOf(type)} đơn đang chạy
                                </span>
                                <span className="text-ink-secondary">
                                    {type.versions[0]
                                        ? `Phát hành ${type.versions[0].when}, ${person(type.versions[0].by).name}`
                                        : "Chưa phát hành"}
                                </span>
                            </span>
                        )}
                        action={(type) => (
                            <>
                                {!opened && type.state !== "stopped" && (
                                    <Button variant="outline" size="small" onClick={() => edit(type)}>
                                        {editLabel(type)}
                                    </Button>
                                )}
                                <DropdownMenu
                                    label={`Thao tác khác với ${type.name}`}
                                    icon={<Ellipsis aria-hidden />}
                                    actions={actionsOf(type)}
                                />
                            </>
                        )}
                        panel={
                            opened && (
                                <Detail
                                    key={opened.id}
                                    type={opened}
                                    count={countOf(opened)}
                                    onEdit={() => edit(opened)}
                                    more={
                                        <DropdownMenu
                                            label={`Thao tác khác với ${opened.name}, trong khung`}
                                            icon={<Ellipsis aria-hidden />}
                                            actions={actionsOf(opened)}
                                        />
                                    }
                                />
                            )
                        }
                    />
                )}
            </div>
            <ConfirmationDialog
                shown={Boolean(ask)}
                onDismiss={() => setAsk(undefined)}
                title={texts?.title ?? ""}
                description={texts?.description ?? ""}
                confirmLabel={texts?.label}
                onConfirm={() => {
                    if (!ask) return;
                    const { what, type } = ask;
                    if (what === "stop") {
                        replaceType(type.id, { state: "stopped", asked: undefined });
                        record("REQUEST_TYPE_ARCHIVED", type.name);
                    }
                    if (what === "drop") replaceType(type.id, { draft: undefined });
                    if (what === "delete") {
                        types.splice(types.findIndex(({ id }) => id === type.id), 1);
                        if (opened?.id === type.id) query.close();
                    }
                    setAsk(undefined);
                    touch(
                        what === "stop"
                            ? `Đã ngừng dùng ${type.name}`
                            : what === "drop"
                              ? "Đã bỏ thay đổi"
                              : `Đã xóa bản nháp ${type.name}`,
                    );
                }}
            />
        </>
    );
}

/** Tờ đơn đã khóa, điền bằng ví dụ. */
function Sheet({ draft }: { draft: Draft }) {
    const { fields, flow, sample } = draft;
    const by = "an";
    const typed = exampleOf(fields, {}, sample);
    const result = run(
        flow,
        { sender: by, amount: amountOf(fields, typed), choices: typed, top: draft.top },
        fields,
    );
    return (
        <Paper
            read
            look={draft}
            fields={askedOf(fields, typed)}
            typed={typed}
            by={by}
            code={exampleCode}
            signs={signsOf(stepsOf(result, by))}
        />
    );
}

function Detail({
    type,
    count,
    onEdit,
    more,
}: {
    type: RequestType;
    count: number;
    onEdit: () => void;
    more: ReactNode;
}) {
    const { touch } = useSketch();
    const [tab, setTab] = useState<"now" | "past">("now");
    const [paper, setPaper] = useState<{ title: string; draft: Draft; flow?: boolean }>();
    const [back, setBack] = useState<Version>();
    const reasons = reviewOf(type);
    const status = typeStatus(type);
    const reuse = ({ no, draft }: Version) => {
        replaceType(type.id, { draft });
        touch(`Đã tạo bản nháp từ bản ${no}`);
        setBack(undefined);
        setTab("now");
    };
    const line = (label: string, value: ReactNode) => (
        <div className="flex gap-2">
            <dt className="w-24 shrink-0 text-ink-secondary">{label}</dt>
            <dd className="min-w-0 break-words">{value}</dd>
        </div>
    );
    return (
        <div className="grid gap-4 p-4 text-sm">
            <div className="flex items-start gap-3 pe-10">
                <TypeTile icon={type.icon} category={type.category} color={type.color} />
                <div className="min-w-0">
                    <h2 className="text-section font-semibold break-words">{type.name}</h2>
                    <p className="break-words text-ink-secondary">{type.description}</p>
                </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
                {type.state !== "stopped" && (
                    <Button size="small" onClick={onEdit}>
                        {editLabel(type)}
                    </Button>
                )}
                <Button
                    variant="outline"
                    size="small"
                    onClick={() => setPaper({ title: type.name, draft: draftOf(type) })}
                >
                    Xem tờ đơn
                </Button>
                {more}
            </div>
            {reasons.length > 0 && (
                <div className="rounded-control bg-error-soft px-3 py-2">
                    <b className="text-error">Cần xem lại</b>
                    <ul className="list-disc ps-5">
                        {reasons.map((one) => (
                            <li key={one}>{one}.</li>
                        ))}
                    </ul>
                </div>
            )}
            {type.asked && (
                <div className="rounded-control bg-warning-soft px-3 py-2">
                    <b>
                        Chờ{" "}
                        {confirmersFor(type.asked.by)
                            .map(({ name }) => name)
                            .join(" hoặc ") || "Kế toán trưởng hoặc Giám đốc"}{" "}
                        xác nhận
                    </b>
                    <p className="text-ink-secondary">
                        {person(type.asked.by).name} gửi lúc {type.asked.when}.{" "}
                        {type.state === "live"
                            ? "Trong lúc chờ, mọi đơn vẫn đi theo bản đang dùng."
                            : "Đồng ý thì nhân viên mới dùng được."}
                    </p>
                    <ul className="list-disc ps-5">
                        {type.asked.notes.map((note) => (
                            <li key={note} className="break-words">
                                {note}
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            {type.refused && (
                <div className="rounded-control bg-error-soft px-3 py-2">
                    <b className="text-error">
                        {person(type.refused.by).name} chưa đồng ý
                    </b>
                    <p className="break-words">{type.refused.why}</p>
                    <p className="text-ink-secondary">
                        Lúc {type.refused.when}. Sửa rồi gửi xác nhận lại.
                    </p>
                </div>
            )}
            {status === "changed" && (
                <p className="rounded-control bg-info-soft px-3 py-2 text-info">
                    Có phần đang sửa. Bản đang dùng không đổi cho tới khi phát hành.
                </p>
            )}
            {status === "stopped" && (
                <p className="rounded-control bg-surface-muted px-3 py-2">
                    Nhân viên không tạo đơn mới được.{" "}
                    {count > 0 && `${count} đơn đang chạy vẫn đi hết đường duyệt.`}
                </p>
            )}
            <Segments
                label="Phần xem"
                className="w-fit"
                value={tab}
                options={[
                    { value: "now", label: "Thông tin" },
                    { value: "past", label: `Các bản đã phát hành (${type.versions.length})` },
                ]}
                onChange={setTab}
            />
            {tab === "now" ? (
                <>
                    <dl className="grid gap-1.5">
                        {line("Trạng thái", states[status].text)}
                        {line("Nhóm", type.category)}
                        {line("Số đơn", `${prefixOf(type)}-2026-0001`)}
                        {line("Ai gửi được", type.audience?.join(", ") ?? "Mọi người")}
                        {line("Cách ký", signings[type.formal.signing].label)}
                        {line("Đang chạy", `${count} đơn`)}
                    </dl>
                    <div className="border-t border-border pt-3">
                        <h3 className="mb-2 font-semibold">Đơn đi qua ai</h3>
                        {type.flow.length ? (
                            <FlowWords flow={type.flow} fields={type.fields} />
                        ) : (
                            <p className="text-ink-secondary">Chưa có bước nào.</p>
                        )}
                    </div>
                </>
            ) : type.versions.length ? (
                <ol className="grid divide-y divide-border">
                    {type.versions.map((version, at) => (
                        <li key={version.no} className="grid gap-1 py-3 first:pt-0">
                            <p>
                                <b>Bản {version.no}</b>
                                {!at && type.state === "live" && ", đang dùng"} · {version.when} ·{" "}
                                {person(version.by).name}
                                {version.second && `, ${person(version.second).name} xác nhận`}
                            </p>
                            <ul className="list-disc ps-5">
                                {version.notes.map((note) => (
                                    <li key={note} className="break-words">
                                        {note}
                                    </li>
                                ))}
                            </ul>
                            <div className="flex flex-wrap gap-2">
                                <Button
                                    variant="outline"
                                    size="small"
                                    aria-label={`Xem bản ${version.no}`}
                                    onClick={() =>
                                        setPaper({
                                            title: `${version.draft.name}, bản ${version.no}`,
                                            draft: version.draft,
                                            flow: true,
                                        })
                                    }
                                >
                                    Xem
                                </Button>
                                {at > 0 && (
                                    <Button
                                        variant="outline"
                                        size="small"
                                        aria-label={`Dùng lại bản ${version.no}`}
                                        onClick={() => (type.draft ? setBack(version) : reuse(version))}
                                    >
                                        Dùng lại bản này
                                    </Button>
                                )}
                            </div>
                        </li>
                    ))}
                </ol>
            ) : (
                <p className="text-ink-secondary">Chưa phát hành bản nào.</p>
            )}
            <Dialog
                shown={Boolean(paper)}
                onDismiss={() => setPaper(undefined)}
                title={paper?.title ?? ""}
                description="Chỉ để xem, điền bằng ví dụ."
            >
                {paper && (
                    <div className="grid gap-4">
                        {paper.flow && (
                            <div className="text-sm">
                                <h3 className="mb-2 font-semibold">Đơn đi qua ai</h3>
                                <FlowWords flow={paper.draft.flow} fields={paper.draft.fields} />
                            </div>
                        )}
                        <Sheet draft={paper.draft} />
                    </div>
                )}
            </Dialog>
            <ConfirmationDialog
                shown={Boolean(back)}
                onDismiss={() => setBack(undefined)}
                title={`Dùng lại bản ${back?.no ?? ""}?`}
                description="Loại đơn này đang có phần sửa chưa phát hành. Phần đó sẽ được thay bằng bản cũ này."
                confirmLabel="Thay bằng bản này"
                onConfirm={() => back && reuse(back)}
            />
        </div>
    );
}
