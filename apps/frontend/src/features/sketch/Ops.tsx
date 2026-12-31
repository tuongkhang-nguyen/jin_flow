// Gỡ đơn kẹt: tìm đơn kẹt và gỡ ngay. Quản trị không thấy nội dung đơn ở đây.
import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { CircleCheck, Download, Ellipsis } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Segments, StatusBadge, type Tone } from "@/components/ui/display";
import { Field, Textarea } from "@/components/ui/form";
import { Dialog, DropdownMenu } from "@/components/ui/overlay";
import { cn } from "@/lib/utils";
import { Avatar, Blank, Due, PageTitle } from "./bits";
import { root, useSketch } from "./context";
import { codeOf, formOf, isWork, me, person, typeOf, type Request } from "./data";
import {
    blockOf,
    cleaned,
    groupsFor,
    mostAtOnce,
    urgency,
    useOps,
    waitText,
    type Op,
} from "./stuck";
import { record } from "./journal";
import { TypeTile } from "./palette";
import { deptsUnder, openDepts, roster } from "./people";
import { PickPerson } from "./picker";
import { clockIn, isStopped, timeOf, unreached } from "./status";
import {
    AdminList,
    Filter,
    grouped,
    matches,
    Results,
    useQuery,
    type Column,
    type Result,
} from "./table";

const tiles = [
    ["thieu", "Thiếu người duyệt", ({ kind }: Op) => kind === "stuck"],
    ["qua", "Quá hạn", ({ kind, request }: Op) => kind !== "stuck" && kind !== "sender" && request.due.level === "late"],
    ["sap", "Sắp hết hạn", ({ kind, request }: Op) => kind !== "stuck" && kind !== "sender" && request.due.level === "soon"],
    ["", "Tất cả đang chờ", () => true],
] as const;
export const deptOf = (id: string) => person(id).dept ?? "Chưa có phòng ban";
export const typeName = (request: Request) => typeOf(request.type).name;
export const ends: Record<string, { text: string; tone: Tone }> = {
    approved: { text: "Đã xong", tone: "success" },
    rejected: { text: "Bị từ chối", tone: "error" },
    taken: { text: "Đã rút", tone: "neutral" },
};
export const endOf = ({ steps, sent }: Request) =>
    steps
        .map(({ when, state }) => (state === "next" ? "" : clockIn(when)))
        .reduce((a, b) => (timeOf(b) > timeOf(a) ? b : a), sent);

export const Type = ({ request }: { request: Request }) => {
    const { icon, category, color, name } = typeOf(request.type);
    return (
        <span className="flex items-center gap-2">
            <TypeTile icon={icon} category={category} color={color} size="small" />
            <span className="min-w-0 break-words">{name}</span>
        </span>
    );
};
const Sender = ({ request: { by } }: { request: Request }) => (
    <>
        {person(by).name}
        <span className="block text-xs text-ink-secondary">{deptOf(by)}</span>
    </>
);
export const Holder = ({ op: { kind, holder, step } }: { op: Op }) => (
    <>
        <span className={cn("font-semibold", kind === "stuck" && "text-error")}>
            {kind === "stuck"
                ? person(holder).locked
                    ? `${person(holder).name}, đang tạm khóa`
                    : "Chưa có người"
                : kind === "sender"
                  ? `Người gửi, ${person(holder).name}`
                  : person(holder).name}
        </span>
        <span className="block text-xs text-ink-secondary">{step}</span>
    </>
);
export const Limit = ({ op: { kind, request } }: { op: Op }) =>
    kind === "stuck" || kind === "sender" ? (
        <span className="text-xs text-ink-secondary">
            {kind === "stuck" ? "Chưa tính hạn" : "Không đặt hạn"}
        </span>
    ) : (
        <Due due={request.due} />
    );
export const code = (request: Request) => (
    <span className="font-semibold whitespace-nowrap">{codeOf(request)}</span>
);

export function Ops() {
    const { amount, nudged, unsaved, touch } = useSketch();
    const query = useQuery();
    const navigate = useNavigate();
    const ops = useOps();
    const [picked, setPicked] = useState<string[]>([]);
    const [switching, setSwitching] = useState<Request[]>();
    const [finding, setFinding] = useState<Request[]>();
    const [results, setResults] = useState<{ title: string; list: Result[] }>();
    const [exporting, setExporting] = useState(false);
    const { get } = query;
    const over = get("muc") === "xong";

    const inDept = get("phong") && deptsUnder(get("phong"));
    /** Lọc chung cho cả hai mục. */
    const fits = (request: Request, holder = "") =>
        (!get("loai") || typeOf(request.type).id === get("loai")) &&
        (!inDept || inDept.includes(person(request.by).dept ?? "")) &&
        matches(
            [
                codeOf(request),
                `#${request.no}`,
                person(request.by).name,
                holder && holder !== "?" ? person(holder).name : "",
            ].join(" "),
            get("tim"),
        );
    const days = Number(get("cho"));
    const chosen = ops.pending.filter(
        (op) =>
            fits(op.request, op.holder) &&
            (!get("giu") ||
                (get("giu") === "gui"
                    ? op.kind === "sender"
                    : op.kind !== "sender" && op.holder === get("giu"))) &&
            op.hours >= days * 24,
    );
    const test = tiles.find(([key]) => key === get("o")) ?? tiles[3];
    const rows = chosen.filter(test[2]);
    const done = ops.done.filter((request) => fits(request));
    const picks = rows.filter(({ request }) =>
        picked.includes(String(request.no)),
    );
    const requests = picks.map(({ request }) => request);

    /** Một đơn làm xong thì báo ngắn, còn lại hiện kết quả từng đơn. */
    const tell = (title: string, list: Result[]) => {
        const [one] = list;
        if (list.length === 1 && one?.ok) unsaved(one.text);
        else setResults({ title, list });
        setPicked([]);
    };

    const stuck = ops.pending.filter(({ kind }) => kind === "stuck");
    const causes = grouped(
        stuck.map(({ request }) => ({ request, cause: ops.causeOf(request) })),
        ({ cause }) => cause.key,
    ).filter(([, group]) => group.length > 1);
    const openCause = (key: { person?: string; dept?: string }) =>
        navigate(
            key.person
                ? `${root}/thanh-vien?mo=${key.person}`
                : `${root}/thanh-vien?muc=phong-ban&mo=${encodeURIComponent(key.dept!)}`,
        );

    const menu = (op: Op) => {
        const { request } = op;
        return (
            <DropdownMenu
                label={`Thao tác khác với ${codeOf(request)}`}
                icon={<Ellipsis aria-hidden />}
                actions={[
                    {
                        label: "Nhắc",
                        run: () => tell("Nhắc", ops.nudge([request])),
                    },
                    ...(ops.fixed(request)
                        ? []
                        : [
                              {
                                  label: "Đổi người duyệt",
                                  run: () => setSwitching([request]),
                              },
                              {
                                  label: "Tìm lại người duyệt",
                                  run: () => setFinding([request]),
                              },
                          ]),
                ]}
            />
        );
    };
    const main = (op: Op) => {
        const { request, kind, holder } = op;
        if (query.get("mo") && ops.pending.some((one) => String(one.request.no) === query.get("mo")))
            return null;
        if (kind === "stuck")
            return ops.fixed(request) ? null : (
                <Button
                    variant="outline"
                    size="small"
                    onClick={() => setSwitching([request])}
                >
                    Chọn người
                </Button>
            );
        if (nudged[request.no])
            return (
                <span className="px-1 text-xs text-ink-secondary">
                    Đã nhắc lúc {nudged[request.no]}
                </span>
            );
        return holder === me ? null : (
            <Button
                variant="outline"
                size="small"
                onClick={() => tell("Nhắc", ops.nudge([request]))}
            >
                Nhắc
            </Button>
        );
    };

    const columns: Column<Op>[] = [
        {
            id: "so",
            label: "Số đơn",
            keep: true,
            cell: ({ request }) => code(request),
            by: ({ request }) => request.no,
        },
        {
            id: "loai-don",
            label: "Loại đơn",
            cell: ({ request }) => <Type request={request} />,
            by: ({ request }) => typeName(request),
        },
        {
            id: "gui",
            label: "Người gửi",
            cell: ({ request }) => <Sender request={request} />,
            by: ({ request }) => person(request.by).name,
        },
        {
            id: "ai",
            label: "Đang chờ ai",
            keep: true,
            cell: (op) => <Holder op={op} />,
            by: ({ holder }) => person(holder).name,
        },
        {
            id: "lau",
            label: "Đã chờ",
            keep: true,
            className: "whitespace-nowrap",
            cell: ({ hours }) => waitText(hours),
            by: ({ hours }) => hours,
        },
        {
            id: "han",
            label: "Hạn",
            keep: true,
            className: "whitespace-nowrap",
            cell: (op) => <Limit op={op} />,
            by: urgency,
        },
    ];
    const doneColumns: Column<Request>[] = [
        {
            id: "so",
            label: "Số đơn",
            keep: true,
            cell: code,
            by: ({ no }) => no,
        },
        {
            id: "loai-don",
            label: "Loại đơn",
            keep: true,
            cell: (request) => <Type request={request} />,
            by: typeName,
        },
        {
            id: "gui",
            label: "Người gửi",
            cell: (request) => <Sender request={request} />,
            by: ({ by }) => person(by).name,
        },
        {
            id: "ket-qua",
            label: "Kết quả",
            keep: true,
            cell: ({ status }) => (
                <StatusBadge tone={ends[status]!.tone}>
                    {ends[status]!.text}
                </StatusBadge>
            ),
            by: ({ status }) => ends[status]!.text,
        },
        {
            id: "luc",
            label: "Kết thúc lúc",
            className: "whitespace-nowrap",
            cell: endOf,
            by: (request) => timeOf(endOf(request)),
        },
    ];

    const holders = grouped(
        ops.pending.filter(({ kind }) => kind !== "sender"),
        ({ holder }) => holder,
    ).sort((a, b) => b[1].length - a[1].length);
    const kinds = [
        ...new Map(
            (over ? ops.done : ops.pending.map(({ request }) => request)).map(
                (request) => {
                    const { id, name } = typeOf(request.type);
                    return [id, name];
                },
            ),
        ),
    ].sort((a, b) => a[1].localeCompare(b[1], "vi"));
    const filters = (
        <>
            <Filter label="Mọi loại đơn" name="loai" query={query} options={kinds} />
            <Filter
                label="Mọi phòng ban"
                name="phong"
                query={query}
                options={openDepts().map((dept) => [dept, dept])}
            />
            {!over && (
                <>
                    <Filter
                        label="Đang chờ ai"
                        name="giu"
                        query={query}
                        options={[
                            ["gui", "Người gửi"],
                            ...holders.map(
                                ([id, list]) =>
                                    [
                                        id,
                                        `${id === "?" ? "Chưa có người" : person(id).name} (${list.length})`,
                                    ] as const,
                            ),
                        ]}
                    />
                    <Filter
                        label="Đã chờ bao lâu"
                        name="cho"
                        query={query}
                        options={[
                            ["1", "Từ 1 ngày"],
                            ["3", "Từ 3 ngày"],
                            ["7", "Từ 7 ngày"],
                        ]}
                    />
                </>
            )}
        </>
    );
    const opened = [...ops.pending.map(({ request }) => request), ...ops.done].find(
        ({ no }) => String(no) === get("mo"),
    );
    const panel = opened && (
        <Detail
            key={opened.no}
            request={opened}
            op={ops.pending.find(({ request }) => request === opened)}
            ops={ops}
            onSwitch={() => setSwitching([opened])}
            onFind={() => setFinding([opened])}
            onNudge={() => tell("Nhắc", ops.nudge([opened]))}
            onCause={openCause}
        />
    );
    const shared = {
        query,
        searchLabel: "Tìm số đơn, người gửi, người đang giữ",
        unit: "đơn",
        filters,
        panel,
    };
    const names = over
        ? doneColumns.map(({ label }) => label)
        : columns.flatMap(({ label, id }) =>
              id === "gui" ? [label, "Phòng ban"] : id === "ai" ? [label, "Bước"] : [label],
          );
    const count = over ? done.length : rows.length;
    const nothing = !ops.pending.length && !ops.done.length;

    return (
        <>
            <PageTitle title="Gỡ đơn kẹt">
                <p className="min-w-0 text-sm text-ink-secondary">
                    Tìm và gỡ đơn bị kẹt. Bạn không xem được nội dung đơn tại
                    đây.
                </p>
                <Button
                    variant="outline"
                    size="small"
                    className="ms-auto"
                    disabled={!count}
                    onClick={() => setExporting(true)}
                >
                    <Download aria-hidden />
                    Xuất danh sách
                </Button>
            </PageTitle>
            {nothing ? (
                <Blank
                    icon={CircleCheck}
                    color="teal"
                    title="Chưa có đơn nào"
                    description="Khi có người gửi đơn, bạn theo dõi đơn đang chờ ai ở đây."
                />
            ) : (
                <div className={cn("grid gap-3", opened && "max-split:[&>*:not(:last-child)]:hidden")}>
                    <Segments
                        label="Nhóm đơn"
                        className="w-fit"
                        value={over ? "xong" : "cho"}
                        options={[
                            { value: "cho", label: `Đang chờ (${ops.pending.length})` },
                            { value: "xong", label: `Đã xong (${ops.done.length})` },
                        ]}
                        onChange={(value) => {
                            setPicked([]);
                            query.set(
                                {
                                    muc: value === "xong" ? "xong" : "",
                                    mo: "",
                                    xep: "",
                                    trang: "",
                                    o: "",
                                    giu: "",
                                    cho: "",
                                    loai: "",
                                },
                                true,
                            );
                        }}
                    />
                    {!over && (
                        <div
                            role="group"
                            aria-label="Lọc theo tình trạng"
                            className="grid grid-cols-2 gap-2 shell:grid-cols-4"
                        >
                            {tiles.map(([key, label, is]) => {
                                const total = chosen.filter(is).length;
                                return (
                                    <button
                                        key={label}
                                        type="button"
                                        aria-pressed={test[0] === key}
                                        onClick={() => query.filter({ o: key })}
                                        className="flex items-baseline gap-2 rounded-panel border border-border bg-surface px-3 py-2 text-start hover:bg-surface-muted aria-pressed:border-primary aria-pressed:bg-selected"
                                    >
                                        <b
                                            className={cn(
                                                "text-xl tabular-nums",
                                                total > 0 &&
                                                    (key === "thieu" || key === "qua") &&
                                                    "text-error",
                                                total > 0 && key === "sap" && "text-warning",
                                            )}
                                        >
                                            {total}
                                        </b>
                                        <span className="text-sm">{label}</span>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                    {!over &&
                        causes.map(([, group]) => {
                            const { cause } = group[0]!;
                            return (
                                <div
                                    key={cause.key}
                                    className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-panel bg-warning-soft px-3 py-1.5 text-sm"
                                >
                                    <p className="min-w-0">
                                        <b>{group.length} đơn</b>{" "}
                                        {cause.ready
                                            ? "nay đã có người duyệt phù hợp"
                                            : `kẹt vì ${cause.text}`}
                                    </p>
                                    {cause.ready ? (
                                        <Button
                                            variant="outline"
                                            size="small"
                                            onClick={() =>
                                                setFinding(
                                                    group.map(({ request }) => request),
                                                )
                                            }
                                        >
                                            Tìm lại người duyệt
                                        </Button>
                                    ) : (
                                        (cause.person || cause.dept) && (
                                            <Button
                                                variant="outline"
                                                size="small"
                                                onClick={() => openCause(cause)}
                                            >
                                                {cause.person
                                                    ? `Mở ${person(cause.person).name}`
                                                    : `Mở phòng ${cause.dept}`}
                                            </Button>
                                        )
                                    )}
                                </div>
                            );
                        })}
                    {over ? (
                        <AdminList
                            {...shared}
                            label="Đơn đã kết thúc"
                            rows={done}
                            keyOf={({ no }) => String(no)}
                            nameOf={codeOf}
                            columns={doneColumns}
                            first="-luc"
                            card={(request) => (
                                <span className="grid gap-1">
                                    <span className="flex flex-wrap items-center justify-between gap-2">
                                        {code(request)}
                                        <StatusBadge tone={ends[request.status]!.tone}>
                                            {ends[request.status]!.text}
                                        </StatusBadge>
                                    </span>
                                    <Type request={request} />
                                    <span className="text-ink-secondary">
                                        {person(request.by).name}, {deptOf(request.by)}
                                    </span>
                                    <span className="text-ink-secondary">
                                        Kết thúc lúc {endOf(request)}
                                    </span>
                                </span>
                            )}
                        />
                    ) : (
                        <AdminList
                            {...shared}
                            label="Đơn đang chờ"
                            rows={rows}
                            keyOf={({ request }) => String(request.no)}
                            nameOf={({ request }) => codeOf(request)}
                            columns={columns}
                            first="han"
                            action={(op) => (
                                <>
                                    {main(op)}
                                    {menu(op)}
                                </>
                            )}
                            card={(op) => (
                                <span className="grid gap-1">
                                    <span className="flex flex-wrap items-center justify-between gap-2">
                                        {code(op.request)}
                                        <Limit op={op} />
                                    </span>
                                    <Type request={op.request} />
                                    <span className="text-ink-secondary">
                                        {person(op.request.by).name}, {deptOf(op.request.by)}
                                    </span>
                                    <span>
                                        <Holder op={op} />
                                    </span>
                                    <span className="text-ink-secondary">
                                        Đã chờ {waitText(op.hours).toLowerCase()}
                                    </span>
                                </span>
                            )}
                            picked={picks.map(({ request }) => String(request.no))}
                            onPick={setPicked}
                            bulk={
                                requests.length > mostAtOnce ? (
                                    <span className="text-error">
                                        Mỗi lần tối đa {mostAtOnce} đơn, hãy bỏ bớt{" "}
                                        {requests.length - mostAtOnce} đơn.
                                    </span>
                                ) : (
                                    <>
                                        <Button
                                            variant="outline"
                                            size="small"
                                            onClick={() => tell("Nhắc", ops.nudge(requests))}
                                        >
                                            Nhắc
                                        </Button>
                                        <Button
                                            variant="outline"
                                            size="small"
                                            onClick={() => setSwitching(requests)}
                                        >
                                            Đổi người duyệt
                                        </Button>
                                        <Button
                                            variant="outline"
                                            size="small"
                                            onClick={() => setFinding(requests)}
                                        >
                                            Tìm lại người duyệt
                                        </Button>
                                    </>
                                )
                            }
                        />
                    )}
                </div>
            )}
            {switching && (
                <SwitchDialog
                    requests={switching}
                    amount={amount}
                    ops={ops}
                    onClose={() => setSwitching(undefined)}
                    onDone={(list) => {
                        setSwitching(undefined);
                        tell("Đổi người duyệt", list);
                    }}
                />
            )}
            <Dialog
                shown={Boolean(finding)}
                onDismiss={() => setFinding(undefined)}
                title={`Tìm lại người duyệt cho ${finding?.length ?? 0} đơn`}
                description="Dùng sau khi đã sửa phòng ban hoặc quản lý. Người giữ bước đang chờ được tính lại, các bước đã duyệt giữ nguyên."
                actions={(close) => (
                    <>
                        <Button variant="outline" onClick={close}>
                            Thôi
                        </Button>
                        <Button
                            onClick={() => {
                                const list = ops.refind(finding!);
                                setFinding(undefined);
                                tell("Tìm lại người duyệt", list);
                            }}
                        >
                            Tìm lại
                        </Button>
                    </>
                )}
            />
            <Dialog
                shown={Boolean(results)}
                onDismiss={() => setResults(undefined)}
                title={results?.title ?? ""}
                description={
                    results &&
                    `Xong ${results.list.filter(({ ok }) => ok).length} trong ${results.list.length} đơn.`
                }
                actions={(close) => <Button onClick={close}>Đã hiểu</Button>}
            >
                {results && <Results list={results.list} />}
            </Dialog>
            <Dialog
                shown={exporting}
                onDismiss={() => setExporting(false)}
                title={`Xuất ${count} đơn ra tệp CSV`}
                description="Đúng những dòng đang lọc trên màn hình."
                actions={(close) => (
                    <>
                        <Button variant="outline" onClick={close}>
                            Thôi
                        </Button>
                        <Button
                            onClick={() => {
                                close();
                                record("LIST_EXPORTED", `${count} đơn`);
                                touch(`Đã xuất ${count} đơn`);
                            }}
                        >
                            Xuất tệp
                        </Button>
                    </>
                )}
            >
                <div className="grid gap-3 text-sm">
                    <p>
                        <b>Các cột:</b> {names.join(", ")}.
                    </p>
                    <p>Tệp không có nội dung đơn.</p>
                    <p className="rounded-control bg-info-soft px-3 py-2 text-info">
                        Lần xuất này được ghi vào nhật ký.
                    </p>
                </div>
            </Dialog>
        </>
    );
}

/** Tiến trình của một đơn. Trưởng phòng xem thì chỉ có nút Nhắc và nút mở đơn, không đổi người. */
export function Detail({
    request,
    op,
    ops,
    team,
    onSwitch,
    onFind,
    onNudge,
    onCause,
}: {
    request: Request;
    op?: Op;
    ops: ReturnType<typeof useOps>;
    /** Có thì đây là trang Đơn phòng tôi: nút mở đơn, hoặc câu nói vì sao không mở được. */
    team?: ReactNode;
    onSwitch?: () => void;
    onFind?: () => void;
    onNudge: () => void;
    onCause?: (cause: { person?: string; dept?: string }) => void;
}) {
    const { nudged } = useSketch();
    const { by, filedBy, steps, status, resent, sent, rounds } = request;
    const cause = op?.kind === "stuck" ? ops.causeOf(request) : undefined;
    const fixed = ops.fixed(request);
    const type = typeOf(request.type);
    const stopped = isStopped(steps);
    const unneeded = ops.unneeded(request);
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
                    <h2 className="text-section font-semibold">{codeOf(request)}</h2>
                    <p className="break-words text-ink-secondary">{formOf(request).name}</p>
                </div>
            </div>
            <dl className="grid gap-1.5">
                {line(
                    "Người gửi",
                    team ? (
                        person(by).name
                    ) : (
                        <Link
                            to={`${root}/thanh-vien?mo=${by}`}
                            className="text-info underline-offset-4 hover:underline"
                        >
                            {person(by).name}
                        </Link>
                    ),
                )}
                {line("Phòng ban", deptOf(by))}
                {filedBy && line("Nộp hộ", person(filedBy).name)}
                {line("Ngày gửi", sent)}
                {resent && line("Gửi lại", `${resent}, lần ${rounds?.length ?? 1}`)}
                {op && line("Đang chờ", <Holder op={op} />)}
                {op && line("Đã chờ", waitText(op.hours))}
                {op
                    ? line("Hạn", <Limit op={op} />)
                    : line("Kết quả", `${ends[status]!.text}, ${endOf(request)}`)}
            </dl>
            {team}
            {cause && (
                <div className="grid gap-2 rounded-panel bg-warning-soft p-3">
                    <p>
                        <b>Vì sao kẹt:</b> {cause.text}.
                        {team && " Quản trị sẽ xử lý."}
                    </p>
                    {!fixed && !team && (
                        <div className="flex flex-wrap gap-2">
                            {(cause.person || cause.dept) && (
                                <Button size="small" onClick={() => onCause?.(cause)}>
                                    {cause.person
                                        ? `Mở ${person(cause.person).name}`
                                        : `Mở phòng ${cause.dept}`}
                                </Button>
                            )}
                            <Button
                                size="small"
                                variant={cause.ready ? "primary" : "outline"}
                                onClick={onFind}
                            >
                                Tìm lại người duyệt
                            </Button>
                        </div>
                    )}
                </div>
            )}
            {op &&
                (fixed && op.kind !== "sender" && !team ? (
                    <p className="rounded-control bg-surface-muted px-3 py-2">{fixed}.</p>
                ) : (
                    <div className="flex flex-wrap items-center gap-2">
                        {!fixed && !team && (
                            <Button variant="outline" size="small" onClick={onSwitch}>
                                Đổi người duyệt
                            </Button>
                        )}
                        {op.kind !== "stuck" &&
                            op.holder !== me &&
                            (nudged[request.no] ? (
                                <span className="text-ink-secondary">
                                    Đã nhắc lúc {nudged[request.no]}
                                </span>
                            ) : (
                                <Button variant="outline" size="small" onClick={onNudge}>
                                    Nhắc {op.kind === "sender" ? "người gửi" : person(op.holder).name}
                                </Button>
                            ))}
                    </div>
                ))}
            <div className="border-t border-border pt-3">
                <h3 className="mb-3 font-semibold">Tiến trình</h3>
                <ol className="grid">
                    {steps.map((step, at) => {
                        const { who, what, state, when, instead, moved, switched, stuck } = step;
                        const clock = clockIn(when);
                        const held = state === "now" && op?.kind === "sender";
                        const text =
                            state === "next"
                                ? stopped
                                    ? unreached
                                    : "Chưa tới"
                                : state === "now"
                                  ? held
                                      ? step.confirms
                                          ? "Chờ người gửi xác nhận"
                                          : "Chờ bản đã ký"
                                      : who === "?"
                                        ? "Chưa có người"
                                        : "Đang chờ"
                                  : state === "returned"
                                    ? `Trả lại ${clock}`
                                    : state === "rejected"
                                      ? `Từ chối ${clock}`
                                      : !at || step.act === "tell" || what === "Rút đơn"
                                        ? clock
                                        : `${isWork(step) ? "Xong" : "Duyệt"} ${clock}`;
                        return (
                            <li
                                key={at}
                                aria-current={state === "now" ? "step" : undefined}
                                className="group relative flex gap-3 pb-3 last:pb-0"
                            >
                                <span
                                    aria-hidden
                                    className="absolute start-4 top-8 bottom-0 border-s-2 border-border group-last:hidden"
                                />
                                <span className={cn("h-fit", state === "next" && "opacity-55")}>
                                    <Avatar id={who} strong={state === "now"} />
                                </span>
                                <span className="min-w-0 break-words">
                                    <span className="block font-semibold">
                                        {who === "?" ? "Chưa có người" : person(who).name}
                                    </span>
                                    <span className="block">{what}</span>
                                    <span className="block text-ink-secondary">
                                        {text}
                                        {instead && `, thay ${person(instead).name}`}
                                    </span>
                                    {switched?.length
                                        ? switched.map((one, index) => (
                                              <span
                                                  key={index}
                                                  className="mt-1 block rounded-control bg-surface-muted px-2 py-1"
                                              >
                                                  Đổi người lúc {one.when}: từ{" "}
                                                  {one.from === "?"
                                                      ? "chưa có người"
                                                      : person(one.from).name}{" "}
                                                  sang {person(one.to).name}.
                                                  {!team && ` Lý do: ${one.why}`}
                                              </span>
                                          ))
                                        : moved &&
                                          who !== "?" && (
                                              <span className="block text-ink-secondary">
                                                  {cleaned(moved)}.
                                              </span>
                                          )}
                                    {stuck && state === "now" && (
                                        <span className="mt-1 block rounded-control bg-warning-soft px-2 py-1">
                                            Báo chưa làm được, dự kiến xong {stuck.until}.
                                        </span>
                                    )}
                                </span>
                            </li>
                        );
                    })}
                </ol>
                {unneeded.length > 0 && (
                    <ul className="mt-3 grid gap-1 border-t border-border pt-3 text-ink-secondary">
                        {unneeded.map((name) => (
                            <li key={name}>{name}: Không cần với đơn này</li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}

const longest = 200;
function SwitchDialog({
    requests,
    amount,
    ops,
    onClose,
    onDone,
}: {
    requests: Request[];
    amount: "normal" | "empty" | "many";
    ops: ReturnType<typeof useOps>;
    onClose: () => void;
    onDone: (list: Result[]) => void;
}) {
    const [to, setTo] = useState("");
    const [why, setWhy] = useState("");
    const [tried, setTried] = useState(false);
    const free = requests.filter((request) => !ops.fixed(request));
    const [first] = free;
    const one = requests.length === 1;
    /** Nhiều đơn: chỉ mờ đi khi không nhận được đơn nào. */
    const blocked = (id: string) => {
        const reasons = free.map((request) => blockOf(request, id));
        return reasons.every(Boolean) ? reasons[0] : undefined;
    };
    const skipped = to ? free.filter((request) => blockOf(request, to)).length : 0;
    const now = first && first.steps.find(({ state }) => state === "now");
    const kept = requests.length - free.length;
    return (
        <Dialog
            shown
            onDismiss={onClose}
            title={one ? `Đổi người duyệt ${codeOf(requests[0]!)}` : `Đổi người duyệt ${requests.length} đơn`}
            description={
                one && now
                    ? `Chỉ đổi bước đang chờ: ${now.what}${now.who === "?" ? ", chưa có người" : `, ${person(now.who).name} đang giữ`}.`
                    : "Chỉ đổi bước đang chờ của từng đơn."
            }
            actions={(close) => (
                <>
                    <Button variant="outline" onClick={close}>
                        Thôi
                    </Button>
                    <Button
                        disabled={!free.length}
                        onClick={() => {
                            if (!to || !why.trim()) return setTried(true);
                            onDone(ops.change(requests, to, why.trim()));
                        }}
                    >
                        Đổi người
                    </Button>
                </>
            )}
        >
            <div className="grid gap-4">
                {kept > 0 && (
                    <p className="rounded-control bg-surface-muted px-3 py-2 text-sm">
                        {kept} đơn không đổi người được, vì là đơn của bạn hoặc đang chờ người gửi.
                    </p>
                )}
                <div>
                    <PickPerson
                        label="Người nhận"
                        value={to}
                        onChange={setTo}
                        from={roster(amount).filter(({ off }) => !off)}
                        groups={groupsFor(free)}
                        blocked={blocked}
                    />
                    {tried && !to && (
                        <p role="alert" className="mt-1 text-sm text-error">
                            Chọn người nhận.
                        </p>
                    )}
                    {skipped > 0 && (
                        <p className="mt-1 text-sm text-warning">
                            {skipped} đơn không giao cho {person(to).name} được, sẽ giữ nguyên.
                        </p>
                    )}
                </div>
                <Field
                    label="Lý do đổi"
                    required
                    hint="Chỉ ghi vì sao đổi người. Không ghi nội dung đơn."
                    error={
                        tried && !why.trim()
                            ? "Ghi lý do đổi."
                            : undefined
                    }
                >
                    {(attributes) => (
                        <Textarea
                            {...attributes}
                            rows={2}
                            maxLength={longest}
                            value={why}
                            onChange={(event) => setWhy(event.target.value)}
                        />
                    )}
                </Field>
            </div>
        </Dialog>
    );
}
