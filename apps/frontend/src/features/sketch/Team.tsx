// Đơn phòng tôi và Đơn toàn công ty: theo dõi đơn của người khác. Đơn chi tiền mở được, đơn khác chỉ thấy tiến trình.
import type { ReactNode } from "react";
import { useNavigate, useParams } from "react-router";
import { ArrowLeft, Files } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Segments, StatusBadge } from "@/components/ui/display";
import { cn } from "@/lib/utils";
import { Blank, PageTitle, RequestView } from "./bits";
import { useSketch } from "./context";
import { codeOf, me, money, person, typeOf, type Request } from "./data";
import { code, deptOf, Detail, endOf, ends, Holder, Limit, Type, typeName } from "./Ops";
import { deptsUnder, leadsOf, openDepts } from "./people";
import { statusOf, timeOf } from "./status";
import { canRead, isSpend, pathTo, useRequests } from "./store";
import { urgency, useOps, waitText, type Op } from "./stuck";
import { AdminList, Filter, grouped, matches, useQuery, type Column } from "./table";

const isLate = ({ kind, request }: Op) =>
    kind === "stuck" || (kind !== "sender" && request.due.level === "late");

/** Loại đơn, kèm tổng tiền nếu là đơn chi tiền. */
const Kind = ({ request }: { request: Request }) => (
    <>
        <Type request={request} />
        {isSpend(request) && request.amount && (
            <span className="block text-xs font-semibold tabular-nums">
                {money(request.amount)}
            </span>
        )}
    </>
);

export function Team({ all: whole }: { all?: boolean }) {
    const title = whole ? "Đơn toàn công ty" : "Đơn phòng tôi";
    const { unsaved, nudged } = useSketch();
    const { no } = useParams();
    const navigate = useNavigate();
    const query = useQuery();
    const ops = useOps();
    const found = useRequests();
    const { get } = query;
    const depts = [...new Set(leadsOf(me).flatMap(deptsUnder))];
    /** Đơn của người khác trong phòng và phòng con. Đơn của tôi đã có trang riêng. */
    const ours = ({ by }: Request) =>
        by !== me && (whole || depts.includes(person(by).dept ?? ""));
    const inDept = get("phong") && deptsUnder(get("phong"));
    const pending = ops.pending.filter(({ request }) => ours(request));
    const over = ops.done.filter(ours);
    const past = get("muc") === "xong";

    const reading = found.all.find((one) => String(one.no) === no && ours(one) && canRead(one));
    if (reading)
        return (
            <>
                <PageTitle title={title} className="hidden shell:flex" />
                <Card className="flex flex-col">
                    <RequestView
                        key={reading.no}
                        request={reading}
                        locked
                        badge={
                            <StatusBadge tone={statusOf(reading).tone}>
                                {statusOf(reading).text}
                            </StatusBadge>
                        }
                        onBack={() => void navigate(-1)}
                        actions={
                            <Button variant="outline" onClick={() => void navigate(-1)}>
                                <ArrowLeft aria-hidden />
                                Về danh sách
                            </Button>
                        }
                    />
                </Card>
            </>
        );

    const all = past ? over : pending.map(({ request }) => request);
    const fits = (request: Request, holder = "") =>
        (!get("ai") || request.by === get("ai")) &&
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
    const chosen = pending.filter(({ request, holder }) => fits(request, holder));
    const rows = get("o") ? chosen.filter(isLate) : chosen;
    const done = over.filter((request) => fits(request));

    const nudge = (request: Request) => {
        const [result] = ops.nudge([request]);
        if (result) unsaved(result.text);
    };
    const Who = ({ id }: { id: string }) => (
        <>
            {person(id).name}
            {whole && (
                <span className="block text-xs text-ink-secondary">{deptOf(id)}</span>
            )}
        </>
    );
    const sender = {
        id: "gui",
        label: "Người gửi",
        keep: true,
    };
    const columns: Column<Op>[] = [
        { id: "so", label: "Số đơn", keep: true, cell: ({ request }) => code(request), by: ({ request }) => request.no },
        { id: "loai-don", label: "Loại đơn", cell: ({ request }) => <Kind request={request} />, by: ({ request }) => typeName(request) },
        {
            ...sender,
            cell: ({ request }) => <Who id={request.by} />,
            by: ({ request }) => person(request.by).name,
        },
        { id: "cho", label: "Đang chờ ai", keep: true, cell: (op) => <Holder op={op} />, by: ({ holder }) => person(holder).name },
        { id: "lau", label: "Đã chờ", className: "whitespace-nowrap", cell: ({ hours }) => waitText(hours), by: ({ hours }) => hours },
        { id: "han", label: "Tình trạng", keep: true, className: "whitespace-nowrap", cell: (op) => (op.kind === "stuck" ? <StatusBadge tone="error">Đang kẹt</StatusBadge> : <Limit op={op} />), by: urgency },
    ];
    const result = ({ status }: Request) => (
        <StatusBadge tone={ends[status]!.tone}>{ends[status]!.text}</StatusBadge>
    );
    const doneColumns: Column<Request>[] = [
        { id: "so", label: "Số đơn", keep: true, cell: code, by: ({ no: number }) => number },
        { id: "loai-don", label: "Loại đơn", keep: true, cell: (request) => <Kind request={request} />, by: typeName },
        { ...sender, cell: ({ by }) => <Who id={by} />, by: ({ by }) => person(by).name },
        { id: "ket-qua", label: "Tình trạng", keep: true, cell: result, by: ({ status }) => ends[status]!.text },
        { id: "luc", label: "Kết thúc lúc", className: "whitespace-nowrap", cell: endOf, by: (request) => timeOf(endOf(request)) },
    ];
    const names = (list: [string, string][]) =>
        [...new Map(list)].sort((a, b) => a[1].localeCompare(b[1], "vi"));
    const filters = (
        <>
            {whole && (
                <Filter
                    label="Mọi phòng ban"
                    name="phong"
                    query={query}
                    options={openDepts().map((dept) => [dept, dept])}
                />
            )}
            <Filter
                label="Mọi người"
                name="ai"
                query={query}
                options={grouped(all, ({ by }) => by)
                    .map(([id, list]) => [id, `${person(id).name} (${list.length})`] as const)
                    .sort((a, b) => a[1].localeCompare(b[1], "vi"))}
            />
            <Filter
                label="Mọi loại đơn"
                name="loai"
                query={query}
                options={names(all.map(({ type }) => [typeOf(type).id, typeOf(type).name]))}
            />
        </>
    );
    const opened = [...pending.map(({ request }) => request), ...over].find(
        (one) => String(one.no) === get("mo"),
    );
    const path = opened && pathTo(found, opened);
    const panel = opened && (
        <Detail
            key={opened.no}
            request={opened}
            op={pending.find(({ request }) => request === opened)}
            ops={ops}
            onNudge={() => nudge(opened)}
            team={
                path ? (
                    <div>
                        <Button size="small" onClick={() => void navigate(path)}>
                            Mở đơn
                        </Button>
                    </div>
                ) : (
                    <p className="rounded-control bg-surface-muted px-3 py-2">
                        Chỉ xem được tiến trình. Nội dung đơn này chỉ người gửi
                        và người trên đường duyệt đọc được.
                    </p>
                )
            }
        />
    );
    const shared = {
        query,
        searchLabel: "Tìm số đơn, người gửi, người đang giữ",
        unit: "đơn",
        filters,
        panel,
    };
    const remind = ({ request, kind, holder }: Op) =>
        kind === "stuck" || holder === me ? null : nudged[request.no] ? (
            <span className="px-1 text-xs text-ink-secondary">
                Đã nhắc lúc {nudged[request.no]}
            </span>
        ) : (
            <Button variant="outline" size="small" onClick={() => nudge(request)}>
                Nhắc
            </Button>
        );
    const card = (request: Request, badge: ReactNode, more: ReactNode) => (
        <span className="grid gap-1">
            <span className="flex flex-wrap items-center justify-between gap-2">
                {code(request)}
                {badge}
            </span>
            <Kind request={request} />
            <span className="text-ink-secondary">
                {person(request.by).name}, {deptOf(request.by)}
            </span>
            {more}
        </span>
    );
    return (
        <>
            <PageTitle title={title}>
                <p className="min-w-0 text-sm text-ink-secondary">
                    {!whole && `${depts.join(", ")}. `}
                    Bạn mở được đơn chi tiền, đơn bạn duyệt hoặc được báo tin.
                    Đơn khác chỉ thấy tiến trình.
                </p>
            </PageTitle>
            {!pending.length && !over.length ? (
                <Blank
                    icon={Files}
                    color="teal"
                    title="Chưa có đơn nào"
                    description="Khi có người gửi đơn, bạn theo dõi đơn đang chờ ai ở đây."
                />
            ) : (
                <div className={cn("grid gap-3", opened && "max-split:[&>*:not(:last-child)]:hidden")}>
                    <div className="flex flex-wrap items-center gap-2">
                        <Segments
                            label="Nhóm đơn"
                            className="w-fit"
                            value={past ? "xong" : "cho"}
                            options={[
                                { value: "cho", label: `Đang chờ (${pending.length})` },
                                { value: "xong", label: `Đã xong (${over.length})` },
                            ]}
                            onChange={(value) =>
                                query.set(
                                    { muc: value === "xong" ? "xong" : "", mo: "", xep: "", trang: "", o: "", ai: "", loai: "", phong: "" },
                                    true,
                                )
                            }
                        />
                        {!past && (
                            <button
                                type="button"
                                aria-pressed={Boolean(get("o"))}
                                onClick={() => query.filter({ o: get("o") ? "" : "ket" })}
                                className="flex min-h-11 items-baseline gap-2 rounded-control border border-border bg-surface px-3 py-2 text-sm hover:bg-surface-muted aria-pressed:border-primary aria-pressed:bg-selected shell:min-h-10"
                            >
                                <b className={cn(chosen.some(isLate) && "text-error")}>
                                    {chosen.filter(isLate).length}
                                </b>
                                Đang kẹt hoặc quá hạn
                            </button>
                        )}
                    </div>
                    {past ? (
                        <AdminList
                            {...shared}
                            label="Đơn đã kết thúc"
                            rows={done}
                            keyOf={({ no: number }) => String(number)}
                            nameOf={codeOf}
                            columns={doneColumns}
                            first="-luc"
                            card={(request) =>
                                card(
                                    request,
                                    result(request),
                                    <span className="text-ink-secondary">
                                        Kết thúc lúc {endOf(request)}
                                    </span>,
                                )
                            }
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
                            action={remind}
                            card={(op) =>
                                card(
                                    op.request,
                                    <Limit op={op} />,
                                    <>
                                        <span>
                                            <Holder op={op} />
                                        </span>
                                        <span className="text-ink-secondary">
                                            Đã chờ {waitText(op.hours).toLowerCase()}
                                        </span>
                                    </>,
                                )
                            }
                        />
                    )}
                </div>
            )}
        </>
    );
}
