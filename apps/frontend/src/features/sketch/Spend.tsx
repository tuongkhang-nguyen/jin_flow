// Tra cứu đơn chi tiền: kế toán và lãnh đạo tìm mọi đơn chi tiền của công ty, và theo dõi tạm ứng chưa quyết toán.
import { useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router";
import { ArrowLeft, Download, FileSearch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Segments, StatusBadge } from "@/components/ui/display";
import { cn } from "@/lib/utils";
import { Blank, PageTitle, RequestView } from "./bits";
import { root, useSketch } from "./context";
import {
    codeOf,
    formOf,
    me,
    money,
    person,
    sheetOf,
    typeOf,
    type Request,
    type Step,
} from "./data";
import { ExportDialog } from "./ExportDialog";
import { everyNode, nodeName } from "./flow";
import { record } from "./journal";
import { code, deptOf, Type } from "./Ops";
import { deptsUnder, openDepts } from "./people";
import { advances, payeeOf, rowsIn, type Advance } from "./sheet";
import { clockIn, daysLeft, statusOf, timeOf } from "./status";
import { isSpend, useRequests } from "./store";
import { AdminList, Filter, matches, useQuery, type Column } from "./table";

type Row = {
    request: Request;
    amount: number;
    /** Nơi nhận tiền: nhà cung cấp, bên ký hợp đồng, hoặc người tạm ứng. */
    payee: string;
    invoice: string;
    /** 2026-12, theo ngày gửi. */
    month: string;
    /** Tiền ra khỏi công ty từ chính đơn này, nên cộng được mà không tính hai lần. */
    out: boolean;
    /** Lúc đã chuyển tiền. */
    paid?: string;
    state: "wait" | "work" | "done" | "stop";
};
const stateNames: Record<Row["state"], string> = {
    wait: "Đang chờ duyệt",
    work: "Đã duyệt, đang xử lý",
    done: "Đã xong",
    stop: "Trả lại, từ chối, đã rút",
};
/** Bước chi tiền của đơn, tìm theo đúng bản loại đơn lúc gửi. */
function payStep(request: Request): Step | undefined {
    const pays = everyNode(formOf(request).flow).filter((node) => node.pays);
    return request.steps.find(
        (step) =>
            step.act !== "tell" &&
            pays.some((node) => node.id === step.node || nodeName(node) === step.what),
    );
}
function rowOf(request: Request): Row {
    const { fields, typed } = sheetOf(request);
    const { payee, invoice } = payeeOf(fields, typed);
    const { id } = typeOf(request.type);
    const chosen = rowsIn(fields, typed, "Các báo giá").find(
        (row) => row[3] === "Chọn",
    );
    const partner = rowsIn(fields, typed, "Hai bên")[1];
    const out = id === "payment" || id === "advance";
    const step = out ? payStep(request) : undefined;
    const [, day = "", month = ""] =
        /(\d{1,2})\/(\d{1,2})/.exec(clockIn(request.sent)) ?? [];
    return {
        request,
        amount: request.amount ?? 0,
        payee:
            payee ||
            chosen?.[0] ||
            partner?.[1] ||
            (id === "advance" || id === "settle" ? person(request.by).name : ""),
        invoice,
        month: day && `2026-${month.padStart(2, "0")}`,
        out,
        paid: step?.state === "done" ? clockIn(step.when) : undefined,
        state:
            request.status === "waiting"
                ? "wait"
                : request.status === "working"
                  ? "work"
                  : request.status === "approved"
                    ? "done"
                    : "stop",
    };
}
const monthText = (month: string) =>
    `Tháng ${Number(month.slice(5))}/${month.slice(0, 4)}`;
const dayOf = (text = "") => {
    const [, day, month] = /(\d{1,2})\/(\d{1,2})/.exec(text) ?? [];
    return day && month
        ? new Date(Date.UTC(2026, Number(month) - 1, Number(day)))
        : undefined;
};
const totalOf = (rows: Row[]) =>
    rows.reduce((sum, { amount }) => sum + amount, 0);

export function Spend() {
    const { nudged, nudge, touch } = useSketch();
    const { all } = useRequests();
    const { no } = useParams();
    const navigate = useNavigate();
    const query = useQuery();
    const { get } = query;
    const [exporting, setExporting] = useState(false);
    const spend = all.filter((one) => one.status !== "taken" && isSpend(one));

    const reading = spend.find((one) => String(one.no) === no);
    if (reading)
        return (
            <>
                <PageTitle
                    title="Tra cứu đơn chi tiền"
                    className="hidden shell:flex"
                />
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
                            <Button
                                variant="outline"
                                onClick={() => void navigate(-1)}
                            >
                                <ArrowLeft aria-hidden />
                                Về danh sách
                            </Button>
                        }
                    />
                </Card>
            </>
        );

    const rows = spend.map(rowOf);
    const debts = advances.filter(
        ({ stage, no: number }) => stage !== "settled" && number !== 189,
    );
    const lending = get("muc") === "tam-ung";
    const inDept = get("phong") && deptsUnder(get("phong"));
    const fitsDept = (by: string) =>
        !inDept || inDept.includes(person(by).dept ?? "");
    const found = rows.filter(
        ({ request, payee, invoice, month, state }) =>
            (!get("thang") || month === get("thang")) &&
            (!get("noi") || payee === get("noi")) &&
            (!get("loai") || typeOf(request.type).id === get("loai")) &&
            (!get("tt") || state === get("tt")) &&
            fitsDept(request.by) &&
            matches(
                [
                    codeOf(request),
                    `#${request.no}`,
                    person(request.by).name,
                    payee,
                    invoice,
                    request.brief,
                ].join(" "),
                get("tim"),
            ),
    );
    const owing = debts.filter(
        ({ by, code: number, text }) =>
            fitsDept(by) &&
            matches(`${number} ${person(by).name} ${text}`, get("tim")),
    );
    const paid = found.filter((row) => row.out && row.paid);
    const due = found.filter(
        (row) => row.out && !row.paid && row.state !== "stop" && row.state !== "done",
    );

    const open = (number: number) =>
        void navigate(`${root}/tra-cuu/${number}`);
    const badge = (request: Request) => (
        <StatusBadge tone={statusOf(request).tone}>
            {statusOf(request).text}
        </StatusBadge>
    );
    const amount = (value: number) => (
        <span className="font-semibold tabular-nums">{money(value)}</span>
    );
    const Who = ({ id }: { id: string }) => (
        <>
            {person(id).name}
            <span className="block text-xs text-ink-secondary">{deptOf(id)}</span>
        </>
    );
    const columns: Column<Row>[] = [
        { id: "so", label: "Số đơn", keep: true, cell: ({ request }) => code(request), by: ({ request }) => request.no },
        { id: "loai-don", label: "Loại đơn", cell: ({ request }) => <Type request={request} />, by: ({ request }) => typeOf(request.type).name },
        { id: "gui", label: "Người gửi", cell: ({ request }) => <Who id={request.by} />, by: ({ request }) => person(request.by).name },
        {
            id: "nhan",
            label: "Nơi nhận tiền",
            keep: true,
            cell: ({ payee, invoice }) => (
                <>
                    {payee || <span className="text-ink-muted">Chưa có</span>}
                    {invoice && (
                        <span className="block text-xs text-ink-secondary">
                            Hóa đơn {invoice}
                        </span>
                    )}
                </>
            ),
            by: ({ payee }) => payee,
        },
        { id: "ngay", label: "Ngày gửi", className: "whitespace-nowrap", cell: ({ request }) => clockIn(request.sent).slice(6), by: ({ request }) => timeOf(request.sent) },
        { id: "tien", label: "Số tiền", keep: true, className: "whitespace-nowrap", cell: (row) => amount(row.amount), by: (row) => row.amount },
        { id: "tinh-trang", label: "Tình trạng", keep: true, cell: ({ request }) => badge(request), by: ({ request }) => statusOf(request).text },
    ];
    const left = ({ due: day }: Advance) => daysLeft(day);
    const dueBadge = (one: Advance) => (
        <StatusBadge
            tone={
                one.stage !== "open"
                    ? "info"
                    : left(one) < 0
                      ? "error"
                      : left(one) <= 7
                        ? "warning"
                        : "neutral"
            }
        >
            {one.stage !== "open"
                ? `Đang quyết toán ở đơn #${one.settleNo}`
                : left(one) < 0
                  ? `Quá hạn ${-left(one)} ngày`
                  : `Còn ${left(one)} ngày`}
        </StatusBadge>
    );
    const debtColumns: Column<Advance>[] = [
        { id: "so", label: "Số đơn", keep: true, cell: ({ code: number }) => <b>{number}</b>, by: ({ no: number }) => number },
        { id: "gui", label: "Người tạm ứng", keep: true, cell: ({ by }) => <Who id={by} />, by: ({ by }) => person(by).name },
        { id: "viec", label: "Dùng vào việc gì", cell: ({ text }) => text.split(" · ")[1], by: ({ text }) => text.split(" · ")[1] ?? "" },
        { id: "tien", label: "Đã tạm ứng", keep: true, className: "whitespace-nowrap", cell: (one) => amount(one.amount), by: (one) => one.amount },
        { id: "han", label: "Hạn hoàn ứng", keep: true, className: "whitespace-nowrap", cell: ({ due: day }) => day, by: left },
        { id: "tinh-trang", label: "Tình trạng", keep: true, cell: dueBadge, by: left },
    ];
    const names = (list: [string, string][]) =>
        [...new Map(list)].sort((a, b) => a[1].localeCompare(b[1], "vi"));
    const deptFilter = (
        <Filter
            label="Mọi phòng ban"
            name="phong"
            query={query}
            options={openDepts().map((dept) => [dept, dept])}
        />
    );
    const Tile = ({
        label,
        value,
        note,
    }: {
        label: string;
        value: number;
        note: ReactNode;
    }) => (
        <div className="rounded-control border border-border bg-surface px-3 py-2">
            <p className="text-xs text-ink-secondary">{label}</p>
            <p className="text-section font-semibold tabular-nums">
                {money(value)}
            </p>
            <p className="text-xs text-ink-secondary">{note}</p>
        </div>
    );
    const opened = found.find(({ request }) => String(request.no) === get("mo"));
    const file = `don-chi-tien-${get("thang") || "tat-ca"}.xlsx`;
    return (
        <>
            <PageTitle title="Tra cứu đơn chi tiền">
                <p className="min-w-0 text-sm text-ink-secondary">
                    Mọi đơn chi tiền của công ty. Mở đơn chỉ để xem.
                </p>
                {!lending && (
                    <Button
                        variant="outline"
                        size="small"
                        className="ms-auto"
                        disabled={!found.length}
                        onClick={() => setExporting(true)}
                    >
                        <Download aria-hidden />
                        Xuất Excel
                    </Button>
                )}
            </PageTitle>
            {!rows.length ? (
                <Blank
                    icon={FileSearch}
                    color="teal"
                    title="Chưa có đơn chi tiền nào"
                    description="Đơn thanh toán, tạm ứng, mua hàng và hợp đồng của mọi phòng sẽ hiện ở đây."
                />
            ) : (
                <div className={cn("grid gap-3", opened && "max-split:[&>*:not(:last-child)]:hidden")}>
                    <Segments
                        label="Nhóm đơn"
                        className="w-fit"
                        value={lending ? "tam-ung" : "don"}
                        options={[
                            { value: "don", label: `Đơn chi tiền (${rows.length})` },
                            { value: "tam-ung", label: `Tạm ứng chưa quyết toán (${debts.length})` },
                        ]}
                        onChange={(value) =>
                            query.set(
                                { muc: value === "don" ? "" : value, mo: "", xep: "", trang: "", tim: "", thang: "", noi: "", phong: "", loai: "", tt: "" },
                                true,
                            )
                        }
                    />
                    {lending ? (
                        <>
                            <div className="grid grid-cols-2 gap-2 shell:max-w-xl">
                                <Tile
                                    label="Chưa quyết toán"
                                    value={owing.reduce((sum, one) => sum + one.amount, 0)}
                                    note={`${owing.length} đơn tạm ứng`}
                                />
                                <Tile
                                    label="Trong đó quá hạn"
                                    value={owing
                                        .filter((one) => one.stage === "open" && left(one) < 0)
                                        .reduce((sum, one) => sum + one.amount, 0)}
                                    note={`${owing.filter((one) => one.stage === "open" && left(one) < 0).length} đơn tạm ứng`}
                                />
                            </div>
                            <AdminList
                                query={{ ...query, open: (id) => open(Number(id)) }}
                                label="Tạm ứng chưa quyết toán"
                                unit="đơn tạm ứng"
                                searchLabel="Tìm số đơn, người tạm ứng"
                                filters={deptFilter}
                                rows={owing}
                                keyOf={({ no: number }) => String(number)}
                                nameOf={({ code: number }) => number}
                                columns={debtColumns}
                                first="han"
                                action={({ no: number, by, stage, code: name }) =>
                                    stage !== "open" || by === me ? null : nudged[number] ? (
                                        <span className="px-1 text-xs text-ink-secondary">
                                            Đã nhắc lúc {nudged[number]}
                                        </span>
                                    ) : (
                                        <Button
                                            variant="outline"
                                            size="small"
                                            onClick={() => {
                                                nudge([number]);
                                                record("REQUEST_REMINDED", name);
                                                touch(`Đã nhắc ${person(by).name} quyết toán`);
                                            }}
                                        >
                                            Nhắc
                                        </Button>
                                    )
                                }
                                card={(one) => (
                                    <span className="grid gap-1">
                                        <span className="flex flex-wrap items-center justify-between gap-2">
                                            <b>{one.code}</b>
                                            {dueBadge(one)}
                                        </span>
                                        <span>{one.text.split(" · ")[1]}</span>
                                        <span className="text-ink-secondary">
                                            {person(one.by).name}, {deptOf(one.by)}
                                        </span>
                                        <span>
                                            {amount(one.amount)}, hạn {one.due}
                                        </span>
                                    </span>
                                )}
                            />
                        </>
                    ) : (
                        <>
                            <div className="grid grid-cols-2 gap-2 shell:max-w-xl">
                                <Tile
                                    label="Đã trả"
                                    value={totalOf(paid)}
                                    note={`${paid.length} đơn thanh toán, tạm ứng`}
                                />
                                <Tile
                                    label="Đang chờ trả"
                                    value={totalOf(due)}
                                    note={`${due.length} đơn thanh toán, tạm ứng`}
                                />
                            </div>
                            <AdminList
                                query={{ ...query, open: (id) => open(Number(id)) }}
                                label="Đơn chi tiền"
                                unit="đơn"
                                searchLabel="Tìm số đơn, người gửi, nơi nhận tiền, số hóa đơn"
                                filters={
                                    <>
                                        <Filter
                                            label="Mọi tháng"
                                            name="thang"
                                            query={query}
                                            options={[...new Set(rows.map(({ month }) => month))]
                                                .filter(Boolean)
                                                .sort()
                                                .reverse()
                                                .map((month) => [month, monthText(month)])}
                                        />
                                        <Filter
                                            label="Mọi nơi nhận tiền"
                                            name="noi"
                                            query={query}
                                            options={names(
                                                rows
                                                    .filter(({ payee }) => payee)
                                                    .map(({ payee }) => [payee, payee]),
                                            )}
                                        />
                                        {deptFilter}
                                        <Filter
                                            label="Mọi loại đơn"
                                            name="loai"
                                            query={query}
                                            options={names(
                                                rows.map(({ request }) => [
                                                    typeOf(request.type).id,
                                                    typeOf(request.type).name,
                                                ]),
                                            )}
                                        />
                                        <Filter
                                            label="Mọi tình trạng"
                                            name="tt"
                                            query={query}
                                            options={Object.entries(stateNames)}
                                        />
                                    </>
                                }
                                rows={found}
                                keyOf={({ request }) => String(request.no)}
                                nameOf={({ request }) => codeOf(request)}
                                columns={columns}
                                first="-ngay"
                                card={(row) => (
                                    <span className="grid gap-1">
                                        <span className="flex flex-wrap items-center justify-between gap-2">
                                            {code(row.request)}
                                            {badge(row.request)}
                                        </span>
                                        <Type request={row.request} />
                                        <span className="flex justify-between gap-2">
                                            <span className="min-w-0 break-words">
                                                {row.payee}
                                            </span>
                                            {amount(row.amount)}
                                        </span>
                                        <span className="text-ink-secondary">
                                            {person(row.request.by).name}, gửi{" "}
                                            {clockIn(row.request.sent).slice(6)}
                                        </span>
                                    </span>
                                )}
                            />
                        </>
                    )}
                </div>
            )}
            <ExportDialog
                shown={exporting}
                onClose={() => setExporting(false)}
                title={`Tải ${found.length} đơn ra tệp Excel`}
                file={file}
                what={`${found.length} đơn chi tiền`}
                about="Tệp có số tiền và nơi nhận tiền, chỉ gửi cho người cần xem."
                sheets={[
                    {
                        name: "Đơn chi tiền",
                        columns: [
                            { label: "Số đơn" },
                            { label: "Loại đơn", width: 28 },
                            { label: "Người gửi", width: 26 },
                            { label: "Phòng ban", width: 20 },
                            { label: "Nơi nhận tiền", width: 34 },
                            { label: "Số hóa đơn", width: 20 },
                            { label: "Ngày gửi", width: 12 },
                            { label: "Số tiền", width: 16, money: true },
                            { label: "Tình trạng", width: 24 },
                            { label: "Ngày trả tiền", width: 13 },
                        ],
                        rows: found.map(({ request, amount: value, payee, invoice, paid: at }) => [
                            codeOf(request),
                            typeOf(request.type).name,
                            person(request.by).name,
                            deptOf(request.by),
                            payee,
                            invoice,
                            dayOf(request.sent),
                            value,
                            statusOf(request).text,
                            dayOf(at),
                        ]),
                    },
                ]}
            />
        </>
    );
}
