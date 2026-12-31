// Bảng nghỉ và làm thêm giờ theo tháng, chỉ Nhân sự xem. Ghi vào bảng công nhiều đơn một lần, hoặc tải ra Excel.
import { useState } from "react";
import { useNavigate } from "react-router";
import { CalendarClock, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/display";
import { Select } from "@/components/ui/form";
import { parseDate } from "@/lib/date";
import { cn } from "@/lib/utils";
import { advance } from "./act";
import { Avatar, Blank, PageTitle } from "./bits";
import { useSketch } from "./context";
import { codeOf, me, person, sheetOf, typeOf, type Request } from "./data";
import type { Cell } from "./excel";
import { ExportDialog } from "./ExportDialog";
import { deptOf } from "./Ops";
import { deptsUnder, openDepts } from "./people";
import { leaveIn, shownIn } from "./sheet";
import { nowOf } from "./status";
import { pathTo, useRequests } from "./store";
import { AdminList, Filter, grouped, matches, useQuery, type Column } from "./table";
import { dayKind, durationText, leaveKinds, periodText, workOf, type Leave } from "./workdays";

type Entry = {
    request: Request;
    /** Tên loại nghỉ, hoặc Làm thêm. */
    kind: string;
    /** Làm thêm vào ngày nào: ngày thường, ngày nghỉ hay ngày lễ. */
    day?: "Ngày thường" | "Ngày nghỉ" | "Ngày lễ";
    /** Chỉ phần nằm trong tháng đang xem. */
    hours: number;
    when: string;
    /** Trả tiền hay nghỉ bù. */
    back: string;
    /** wait là chờ duyệt, todo là đã duyệt chưa ghi, done là đã ghi vào bảng công. */
    state: "wait" | "todo" | "done";
};
type Row = { who: string; list: Entry[] };
const overtime = "Làm thêm";
const dayNames = ["Ngày thường", "Ngày nghỉ", "Ngày lễ"] as const;
const states = {
    wait: { text: "Chờ duyệt", tone: "warning" },
    todo: { text: "Chưa ghi", tone: "info" },
    done: { text: "Đã ghi", tone: "success" },
} as const;

/** Số giờ nghỉ nằm trong tháng viết 2026-12. */
function hoursIn(leave: Leave, month: string) {
    const minutes = (workOf(leave)?.spans ?? [])
        .filter(([start]) =>
            new Date(start * 60_000).toISOString().startsWith(month),
        )
        .reduce((sum, [start, end]) => sum + end - start, 0);
    return minutes / 60;
}
function entryOf(request: Request, month: string): Entry | undefined {
    const { status, change } = request;
    if (!["waiting", "working", "approved"].includes(status)) return;
    const state =
        status === "waiting" ? "wait" : status === "working" ? "todo" : "done";
    const { fields, typed } = sheetOf(request);
    const { id } = typeOf(request.type);
    if (change || id === "leave") {
        const leave = change ? change.after : leaveIn(fields, typed)?.leave;
        const hours = leave ? hoursIn(leave, month) : 0;
        return leave && hours
            ? {
                  request,
                  kind:
                      (change ? change.kind : leaveIn(fields, typed)?.kind) ||
                      "Phép năm",
                  hours,
                  when: periodText(leave, true),
                  back: "",
                  state,
              }
            : undefined;
    }
    if (id !== "overtime") return;
    const date = shownIn(fields, typed, "Ngày làm thêm");
    if (!parseDate(date)?.startsWith(month)) return;
    const kind = dayKind(date, request.cal ?? 0) ?? "";
    return {
        request,
        kind: overtime,
        day: kind.startsWith("Ngày lễ")
            ? "Ngày lễ"
            : kind === "Ngày làm việc"
              ? "Ngày thường"
              : "Ngày nghỉ",
        hours: Number(
            shownIn(fields, typed, "Số giờ").replace(",", ".").match(/[\d.]+/)?.[0] ?? 0,
        ),
        when: date.slice(0, 5),
        back: shownIn(fields, typed, "Hình thức bù"),
        state,
    };
}
/** Tổng số giờ đã duyệt, đơn chờ duyệt không cộng vào. */
const sum = (list: Entry[], kind: string, day?: Entry["day"]) =>
    list
        .filter(
            (one) =>
                one.state !== "wait" &&
                one.kind === kind &&
                (!day || one.day === day),
        )
        .reduce((total, { hours }) => total + hours, 0);
const hoursText = (hours: number) => `${hours.toLocaleString("vi-VN")} giờ`;
const months = ["2026-11", "2026-12", "2027-01"];
const monthText = (month: string) =>
    `Tháng ${Number(month.slice(5))}/${month.slice(0, 4)}`;

export function Timesheet() {
    const { patch, clock, unsaved } = useSketch();
    const found = useRequests();
    const { all } = found;
    const navigate = useNavigate();
    const query = useQuery();
    const { get } = query;
    const [picked, setPicked] = useState<string[]>([]);
    const [exporting, setExporting] = useState(false);
    const month = months.includes(get("thang")) ? get("thang") : "2026-12";

    /** Đơn gốc đã được duyệt đổi ngày hoặc hủy thì không tính nữa. */
    const replaced = all.filter(
        ({ change, status }) =>
            change && (status === "working" || status === "approved"),
    );
    const entries = all.flatMap(
        (one) =>
            (!replaced.some(
                ({ change, by }) => change!.of === one.no && by === one.by,
            ) &&
                entryOf(one, month)) ||
            [],
    );
    const rows: Row[] = grouped(entries, ({ request }) => request.by).map(
        ([who, list]) => ({ who, list }),
    );
    const mineToDo = ({ list }: Row) =>
        list.filter(
            ({ state, request }) =>
                state === "todo" && nowOf(request)?.who === me,
        );
    const inDept = get("phong") && deptsUnder(get("phong"));
    const shown = rows.filter(
        (row) =>
            (!inDept || inDept.includes(person(row.who).dept ?? "")) &&
            (!get("ghi") || mineToDo(row).length > 0) &&
            matches(
                `${person(row.who).name} ${row.list.map(({ request }) => codeOf(request)).join(" ")}`,
                get("tim"),
            ),
    );
    const todo = rows.flatMap(mineToDo);
    const write = (list: Entry[]) => {
        for (const { request } of list)
            patch(request.no, advance(request, clock));
        unsaved(`Đã ghi ${list.length} đơn vào bảng công`);
        setPicked([]);
    };
    const chosen = shown
        .filter(({ who }) => picked.includes(who))
        .flatMap(mineToDo);

    const usedKinds = leaveKinds
        .map(({ name }) => name)
        .filter((name) => entries.some(({ kind }) => kind === name));
    const cellOf = (hours: number, leave = true) =>
        hours ? (
            <span className="whitespace-nowrap tabular-nums">
                {leave ? durationText(hours, 0) : hoursText(hours)}
            </span>
        ) : (
            <span className="text-ink-muted" aria-label="Không có">
                –
            </span>
        );
    const count = (row: Row, state: Entry["state"]) =>
        row.list.filter((one) => one.state === state).length;
    const Marks = ({ row }: { row: Row }) => (
        <span className="flex flex-wrap gap-1">
            {(["todo", "wait"] as const).map(
                (state) =>
                    count(row, state) > 0 && (
                        <StatusBadge key={state} tone={states[state].tone}>
                            {states[state].text} {count(row, state)}
                        </StatusBadge>
                    ),
            )}
            {!count(row, "todo") && !count(row, "wait") && (
                <StatusBadge tone="success">Đã ghi đủ</StatusBadge>
            )}
        </span>
    );
    const Name = ({ who }: { who: string }) => (
        <>
            <b>{person(who).name}</b>
            <span className="block text-xs text-ink-secondary">{deptOf(who)}</span>
        </>
    );
    const columns: Column<Row>[] = [
        { id: "ten", label: "Nhân viên", keep: true, cell: ({ who }) => <Name who={who} />, by: ({ who }) => person(who).name },
        ...usedKinds.map((name, at): Column<Row> => ({
            id: `nghi${at}`,
            label: name,
            cell: ({ list }) => cellOf(sum(list, name)),
            by: ({ list }) => sum(list, name),
        })),
        ...dayNames
            .filter((day) => entries.some((one) => one.day === day))
            .map((day, at): Column<Row> => ({
                id: `them${at}`,
                label: `Làm thêm, ${day.toLowerCase()}`,
                cell: ({ list }) => cellOf(sum(list, overtime, day), false),
                by: ({ list }) => sum(list, overtime, day),
            })),
        { id: "ghi-chua", label: "Bảng công", keep: true, cell: (row) => <Marks row={row} />, by: (row) => count(row, "todo") * 100 + count(row, "wait") },
    ];

    const opened = shown.find(({ who }) => who === get("mo"));
    const panel = opened && (
        <div className="grid gap-4 p-4 text-sm">
            <div className="flex items-start gap-3 pe-10">
                <Avatar id={opened.who} />
                <div className="min-w-0">
                    <h2 className="text-section font-semibold">
                        {person(opened.who).name}
                    </h2>
                    <p className="text-ink-secondary">
                        {monthText(month)}, {deptOf(opened.who)}
                    </p>
                </div>
            </div>
            <ul className="divide-y divide-border rounded-control border border-border">
                {opened.list.map(({ request, kind, day, hours, when, back, state }) => {
                    const path = pathTo(found, request);
                    return (
                        <li key={request.no} className="grid gap-1 px-3 py-2.5">
                            <span className="flex flex-wrap items-center justify-between gap-2">
                                <b>
                                    {day ? `${kind}, ${day.toLowerCase()}` : kind}
                                </b>
                                <StatusBadge tone={states[state].tone}>
                                    {states[state].text}
                                </StatusBadge>
                            </span>
                            <span>
                                {when[0]!.toUpperCase() + when.slice(1)}:{" "}
                                {day ? hoursText(hours) : durationText(hours, 0)}
                            </span>
                            {back && (
                                <span className="text-ink-secondary">{back}</span>
                            )}
                            <span className="text-ink-secondary">
                                {codeOf(request)}
                                {path && (
                                    <>
                                        {" · "}
                                        <button
                                            type="button"
                                            className="font-semibold text-info underline"
                                            onClick={() => void navigate(path)}
                                        >
                                            Mở đơn
                                        </button>
                                    </>
                                )}
                            </span>
                        </li>
                    );
                })}
            </ul>
            {mineToDo(opened).length > 0 && (
                <div>
                    <Button size="small" onClick={() => write(mineToDo(opened))}>
                        Ghi {mineToDo(opened).length} đơn vào bảng công
                    </Button>
                </div>
            )}
        </div>
    );

    const base = (row: Row): Cell[] => [
        person(row.who).name,
        deptOf(row.who),
        ...usedKinds.map((name) => sum(row.list, name)),
        ...dayNames.map((day) => sum(row.list, overtime, day)),
        row.list
            .filter(({ back, state }) => back === "Nghỉ bù" && state !== "wait")
            .reduce((total, { hours }) => total + hours, 0),
        count(row, "todo"),
        count(row, "wait"),
    ];
    return (
        <>
            <PageTitle title="Nghỉ và làm thêm giờ">
                <Select
                    aria-label="Tháng"
                    className="w-auto shell:min-h-9 shell:py-1"
                    value={month}
                    onChange={(event) => {
                        setPicked([]);
                        query.set({ thang: event.target.value, mo: "", trang: "" });
                    }}
                >
                    {months.map((one) => (
                        <option key={one} value={one}>
                            {monthText(one)}
                        </option>
                    ))}
                </Select>
                <Button
                    variant="outline"
                    size="small"
                    className="ms-auto"
                    disabled={!shown.length}
                    onClick={() => setExporting(true)}
                >
                    <Download aria-hidden />
                    Xuất Excel
                </Button>
            </PageTitle>
            {!rows.length ? (
                <Blank
                    icon={CalendarClock}
                    color="teal"
                    title={`${monthText(month)} chưa có ai nghỉ hoặc làm thêm`}
                    description="Chọn tháng khác, hoặc đợi có đơn nghỉ phép và làm thêm giờ."
                />
            ) : (
                <div className={cn("grid gap-3", opened && "max-split:[&>*:not(:last-child)]:hidden")}>
                    {todo.length > 0 && (
                        <button
                            type="button"
                            aria-pressed={Boolean(get("ghi"))}
                            onClick={() => query.filter({ ghi: get("ghi") ? "" : "chua" })}
                            className="flex min-h-11 w-fit items-baseline gap-2 rounded-control border border-border bg-surface px-3 py-2 text-sm hover:bg-surface-muted aria-pressed:border-primary aria-pressed:bg-selected shell:min-h-10"
                        >
                            <b>{todo.length}</b>
                            đơn đã duyệt, chưa ghi vào bảng công
                        </button>
                    )}
                    <AdminList
                        query={query}
                        label={`Nghỉ và làm thêm giờ, ${monthText(month)}`}
                        unit="người"
                        searchLabel="Tìm nhân viên, số đơn"
                        filters={
                            <Filter
                                label="Mọi phòng ban"
                                name="phong"
                                query={query}
                                options={openDepts().map((dept) => [dept, dept])}
                            />
                        }
                        rows={shown}
                        keyOf={({ who }) => who}
                        nameOf={({ who }) => person(who).name}
                        columns={columns}
                        first="-ghi-chua"
                        picked={picked}
                        onPick={setPicked}
                        bulk={
                            chosen.length ? (
                                <Button size="small" onClick={() => write(chosen)}>
                                    Ghi {chosen.length} đơn vào bảng công
                                </Button>
                            ) : (
                                <span className="text-ink-secondary">
                                    Không có đơn nào cần ghi
                                </span>
                            )
                        }
                        panel={panel}
                        card={(row) => (
                            <span className="grid gap-1">
                                <span className="flex flex-wrap items-start justify-between gap-2">
                                    <span>
                                        <Name who={row.who} />
                                    </span>
                                    <Marks row={row} />
                                </span>
                                {[...usedKinds, overtime].map((name) => {
                                    const hours = sum(row.list, name);
                                    return (
                                        hours > 0 && (
                                            <span key={name}>
                                                {name}:{" "}
                                                {cellOf(hours, name !== overtime)}
                                            </span>
                                        )
                                    );
                                })}
                            </span>
                        )}
                    />
                </div>
            )}
            <ExportDialog
                shown={exporting}
                onClose={() => setExporting(false)}
                title={`Tải bảng ${monthText(month).toLowerCase()} ra tệp Excel`}
                file={`nghi-va-lam-them-${month}.xlsx`}
                what={`Bảng nghỉ và làm thêm giờ ${monthText(month).toLowerCase()}, ${shown.length} người`}
                about="Số giờ chỉ tính đơn đã duyệt. Tệp có loại nghỉ của từng người, chỉ gửi cho người làm lương."
                sheets={[
                    {
                        name: "Tổng hợp",
                        columns: [
                            { label: "Nhân viên", width: 28 },
                            { label: "Phòng ban", width: 22 },
                            ...usedKinds.map((name) => ({ label: `${name} (giờ)` })),
                            ...dayNames.map((day) => ({
                                label: `Làm thêm ${day.toLowerCase()} (giờ)`,
                            })),
                            { label: "Trong đó nghỉ bù (giờ)" },
                            { label: "Đơn chưa ghi" },
                            { label: "Đơn chờ duyệt" },
                        ],
                        rows: shown.map(base),
                    },
                    {
                        name: "Từng đơn",
                        columns: [
                            { label: "Số đơn" },
                            { label: "Nhân viên", width: 28 },
                            { label: "Phòng ban", width: 22 },
                            { label: "Loại", width: 24 },
                            { label: "Thời gian", width: 34 },
                            { label: "Số giờ", width: 10 },
                            { label: "Hình thức bù", width: 20 },
                            { label: "Bảng công", width: 14 },
                        ],
                        rows: shown.flatMap(({ who, list }) =>
                            list.map(({ request, kind, day, hours, when, back, state }) => [
                                codeOf(request),
                                person(who).name,
                                deptOf(who),
                                day ? `${kind}, ${day.toLowerCase()}` : kind,
                                when,
                                hours,
                                back,
                                states[state].text,
                            ]),
                        ),
                    },
                ]}
            />
        </>
    );
}
