// Phép năm và lịch làm việc: phép từng người, quy định theo ngày áp dụng, lịch làm việc và loại nghỉ.
// Nhân sự và quản trị cùng sửa, trừ phép của chính mình. Phép của người Nhân sự do quản trị sửa. Ai duyệt đơn nghỉ thì đặt ở Loại đơn, không đặt ở đây.
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { Plus, Trash2 } from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Card, Segments, StatusBadge } from "@/components/ui/display";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { ConfirmationDialog } from "@/components/ui/overlay";
import { formatDate, parseDate } from "@/lib/date";
import { fold } from "@/lib/text";
import { leaveCopy as copy } from "../requests/leaveCopy";
import { Avatar, PageTitle } from "./bits";
import { root, useSketch } from "./context";
import { me, person, sheetOf, syncCatalog, typeOf } from "./data";
import { changed, record } from "./journal";
import {
    coming,
    entitled,
    nextYear,
    ownOf,
    policyNotes,
    ruleAt,
    ruledDays,
    rules,
    setOwn,
    setWork,
    toHours,
    workFor,
    years,
    type Rule,
} from "./leavePolicy";
import {
    deptsUnder,
    openDepts,
    policyBlock,
    roster,
    seesPolicy,
    today,
    type Person,
} from "./people";
import { leaveIn } from "./sheet";
import { useBalances, useRequests } from "./store";
import { AdminList, Filter, matches, useQuery, type Column } from "./table";
import {
    calendarNow,
    calendars,
    durationText,
    factsOf,
    leaveKinds,
    type Calendar,
    type LeaveKind,
} from "./workdays";

const todayIso = parseDate(today)!;
const clock = "08:30 28/12";
const daysText = (days: number) => `${days.toLocaleString("vi-VN")} ngày`;
/** 12 hoặc 12,5. Không hợp lệ thì trống. */
function parseDays(text: string) {
    const value = Number(text.trim().replace(",", "."));
    return /^\d{1,3}([.,]\d{1,2})?$/.test(text.trim()) && value <= 366 ? value : undefined;
}
const Note = ({ children }: { children: ReactNode }) => (
    <p className="rounded-control bg-info-soft px-3 py-2 text-sm text-info">{children}</p>
);
const Problem = ({ text }: { text?: string }) =>
    text && (
        <p role="alert" className="text-sm text-error">
            {text}
        </p>
    );

const tabs = [
    { value: "", label: "Phép từng người" },
    { value: "quy-dinh", label: "Quy định" },
    { value: "lich", label: "Lịch và loại nghỉ" },
];
export function Policy() {
    const query = useQuery();
    const tab = query.get("muc");
    const admin = seesPolicy(me);
    return (
        <>
            <PageTitle title="Phép năm và lịch làm việc" />
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
                <Segments
                    label="Phần của chính sách"
                    className="w-fit max-w-full"
                    value={tab}
                    options={tabs}
                    onChange={(value) =>
                        query.set({ muc: value, mo: "", tim: "", phong: "", nam: "", nhom: "", trang: "", xep: "" }, true)
                    }
                />
                {tab === "quy-dinh" ? (
                    <Rules admin={admin} />
                ) : tab === "lich" ? (
                    <CalendarTab admin={admin} />
                ) : (
                    <Balances />
                )}
            </div>
        </>
    );
}

/* ---------- Phép từng người ---------- */

type Row = { who: Person; all: number; used: number; waiting: number; left: number };
function Balances() {
    const { amount } = useSketch();
    const query = useQuery();
    const balances = useBalances();
    const { get } = query;
    const year = Number(get("nam")) || nextYear;
    const former = get("nhom") === "nghi";
    const inDept = get("phong") && deptsUnder(get("phong"));
    const isFormer = ({ id, off }: Person) => Boolean(off) || (workFor(id).end ?? "9999") < todayIso;
    const rows = roster(amount)
        .filter(
            (one) =>
                isFormer(one) === former &&
                (!inDept || inDept.includes(one.dept ?? "")) &&
                matches(`${one.name} ${one.dept ?? ""}`, get("tim")),
        )
        .map((who): Row => {
            const { left, waiting } = balances(who.id, undefined, year);
            const all = entitled(who.id, year);
            return { who, all, used: all - left, waiting, left };
        });
    const dateOf = (iso?: string) => (iso ? formatDate(iso) : "Chưa nhập");
    const time = (id: string, label: string, pick: (row: Row) => number, keep = false): Column<Row> => ({
        id,
        label,
        keep,
        className: "whitespace-nowrap tabular-nums",
        cell: (row) => durationText(pick(row)),
        by: pick,
    });
    const own = (id: string) =>
        ownOf(id, year) !== undefined && <StatusBadge tone="info">Đặt riêng</StatusBadge>;
    const columns: Column<Row>[] = [
        {
            id: "ten",
            label: "Thành viên",
            keep: true,
            cell: ({ who }) => (
                <span className="flex items-center gap-2">
                    <Avatar id={who.id} />
                    <span className="min-w-0">
                        <span className="block font-semibold break-words">{who.name}</span>
                        <span className="block text-xs text-ink-secondary">
                            {who.dept ?? "Chưa có phòng ban"}
                        </span>
                    </span>
                </span>
            ),
            by: ({ who }) => who.name,
        },
        {
            id: "vao",
            label: former ? "Ngày làm việc cuối" : "Ngày vào làm",
            className: "whitespace-nowrap",
            cell: ({ who }) => dateOf(former ? workFor(who.id).end : workFor(who.id).start),
            by: ({ who }) => (former ? workFor(who.id).end : workFor(who.id).start) ?? "",
        },
        {
            ...time("huong", "Được hưởng", ({ all }) => all),
            cell: ({ all, who }) => (
                <span className="flex flex-wrap items-center gap-1.5">
                    {durationText(all)}
                    {own(who.id)}
                </span>
            ),
        },
        time("duyet", "Đã duyệt", ({ used }) => used),
        time("cho", "Đang chờ", ({ waiting }) => waiting),
        time("con", "Còn lại", ({ left }) => left, true),
    ];
    const opened = roster(amount).find(({ id }) => id === get("mo"));
    return (
        <>
            {former && (
                <p className="text-sm text-ink-secondary">
                    Số còn lại tính tới ngày làm việc cuối, dùng để thanh toán phép
                    chưa nghỉ. Chưa nhập ngày thì lấy ngày bàn giao.
                </p>
            )}
            <AdminList
                query={query}
                label={`Số ngày phép năm ${year}`}
                rows={rows}
                keyOf={({ who }) => who.id}
                nameOf={({ who }) => who.name}
                columns={columns}
                first="ten"
                searchLabel="Tìm tên, phòng ban"
                unit="người"
                filters={
                    <>
                        <Select
                            aria-label="Năm"
                            value={year}
                            onChange={(event) =>
                                query.filter({
                                    nam: event.target.value === String(nextYear) ? "" : event.target.value,
                                })
                            }
                        >
                            {years.map((one) => (
                                <option key={one} value={one}>
                                    Năm {one}
                                </option>
                            ))}
                        </Select>
                        <Filter
                            label="Mọi phòng ban"
                            name="phong"
                            query={query}
                            options={openDepts().map((dept) => [dept, dept])}
                        />
                        <Filter
                            label="Đang làm việc"
                            name="nhom"
                            query={query}
                            options={[["nghi", "Đã nghỉ việc"]]}
                        />
                    </>
                }
                card={({ who, all, used, waiting, left }) => (
                    <span className="grid gap-1">
                        <span className="flex flex-wrap items-center gap-2 font-semibold">
                            {who.name} {own(who.id)}
                        </span>
                        <span className="text-ink-secondary">{who.dept ?? "Chưa có phòng ban"}</span>
                        <span>
                            Còn lại <b>{durationText(left)}</b> trong {durationText(all)}
                        </span>
                        <span className="text-ink-secondary">
                            Đã duyệt {durationText(used)}, đang chờ {durationText(waiting)}
                        </span>
                    </span>
                )}
                panel={
                    opened && (
                        <Profile
                            key={`${opened.id}-${year}`}
                            who={opened}
                            year={year}
                            onDone={query.close}
                        />
                    )
                }
            />
        </>
    );
}

function Profile({
    who,
    year,
    onDone,
}: {
    who: Person;
    year: number;
    onDone: () => void;
}) {
    /** Không ai tự sửa phép của mình. */
    const block = policyBlock(who.id);
    const { touch } = useSketch();
    const { left, waiting } = useBalances()(who.id, undefined, year);
    const work = workFor(who.id);
    const special = ownOf(who.id, year);
    const textOf = (iso?: string) => (iso ? formatDate(iso) : "");
    const old = {
        start: textOf(work.start),
        end: textOf(work.end),
        days: special === undefined ? "" : special.toLocaleString("vi-VN"),
    };
    const [draft, setDraft] = useState(old);
    const [why, setWhy] = useState("");
    const [tried, setTried] = useState(false);
    const put = (change: Partial<typeof draft>) => setDraft((last) => ({ ...last, ...change }));
    const [start, end] = [draft.start, draft.end].map((one) => (one.trim() ? parseDate(one) : undefined));
    const days = draft.days.trim() ? parseDays(draft.days) : undefined;
    const errors = {
        start: draft.start.trim() && !start ? "Nhập ngày theo dạng 28/12/2026." : undefined,
        end:
            draft.end.trim() && !end
                ? "Nhập ngày theo dạng 28/12/2026."
                : start && end && end < start
                  ? copy.employmentOrder
                  : undefined,
        days: draft.days.trim() && days === undefined ? copy.entitledError : undefined,
    };
    const wrong = Boolean(errors.start || errors.end || errors.days);
    const same = (Object.keys(old) as (keyof typeof old)[]).every((key) => old[key] === draft[key].trim());
    const all = entitled(who.id, year);
    const next = wrong ? all : toHours(days ?? ruledDays(who.id, year, undefined, { start, end }));
    const used = all - left;
    const fact = (label: string, hours: number) => (
        <div className="flex justify-between gap-3">
            <dt className="text-ink-secondary">{label}</dt>
            <dd className="font-semibold tabular-nums">{durationText(hours)}</dd>
        </div>
    );
    function save() {
        setTried(true);
        if (wrong || !why.trim()) return;
        const list = changed([
            ["Ngày vào làm", old.start || "chưa nhập", draft.start.trim() || "chưa nhập"],
            ["Ngày làm việc cuối", old.end || "chưa nhập", draft.end.trim() || "chưa nhập"],
            [
                `Số ngày đặt riêng năm ${year}`,
                old.days ? `${old.days} ngày` : "tự tính",
                days === undefined ? "tự tính" : daysText(days),
            ],
        ]);
        setWork(who.id, { start, end });
        setOwn(who.id, year, days);
        policyNotes.unshift({
            who: who.id,
            what: list.map(({ label, from, to }) => `${label}: ${from} sang ${to}`).join(". "),
            why: why.trim(),
            by: me,
            when: clock,
        });
        // Nhật ký chung không ghi con số.
        record("LEAVE_ENTITLEMENT_CHANGED", who.name, { policy: who.id });
        touch(copy.entitledSaved);
        onDone();
    }
    const notes = policyNotes.filter((one) => one.who === who.id);
    return (
        <div className="grid gap-4 p-4 text-sm">
            <div className="flex items-start gap-3 pe-10">
                <Avatar id={who.id} />
                <div className="min-w-0">
                    <h2 className="text-section font-semibold break-words">{who.name}</h2>
                    <p className="text-ink-secondary">
                        {who.title}, {who.dept ?? "chưa có phòng ban"}
                    </p>
                </div>
            </div>
            <section className="grid gap-2">
                <h3 className="font-semibold">Phép năm {year}</h3>
                <dl className="grid gap-1.5">
                    {fact("Được hưởng", all)}
                    {fact("Đã duyệt", used)}
                    {fact("Còn lại", left)}
                    {fact("Đang chờ duyệt", waiting)}
                </dl>
                <p className="text-xs text-ink-secondary">
                    {special === undefined
                        ? "Tự tính theo quy định và ngày vào làm."
                        : "Số ngày đặt riêng, không tự tính."}
                </p>
            </section>
            {!block ? (
                <form
                    className="grid gap-3 border-t border-border pt-3"
                    onSubmit={(event) => {
                        event.preventDefault();
                        save();
                    }}
                >
                    <h3 className="font-semibold">Sửa</h3>
                    {(["start", "end"] as const).map((key) => {
                        const label = key === "start" ? copy.startedOn : copy.endedOn;
                        return (
                            <Field
                                key={key}
                                label={label}
                                hint={key === "start" ? copy.startedHint : copy.endedHint}
                                error={errors[key]}
                            >
                                {(attributes) => (
                                    <DateInput
                                        {...attributes}
                                        label={label}
                                        value={draft[key]}
                                        onChange={(value) => put({ [key]: value })}
                                    />
                                )}
                            </Field>
                        );
                    })}
                    <Field label={`${copy.entitledField}, năm ${year}`} hint={copy.entitledHint} error={errors.days}>
                        {(attributes) => (
                            <Input
                                {...attributes}
                                inputMode="decimal"
                                value={draft.days}
                                onChange={(event) => put({ days: event.target.value })}
                            />
                        )}
                    </Field>
                    {!same && !wrong && (
                        <Note>
                            {next === all
                                ? `Số phép năm ${year} không đổi, vẫn là ${durationText(all)}.`
                                : `Số phép năm ${year}: ${durationText(all)} sang ${durationText(next)}. Đơn đã gửi giữ nguyên.`}
                            {next < used + waiting &&
                                " Số mới ít hơn số đã duyệt và đang chờ, đơn đang chờ có thể không duyệt được."}
                        </Note>
                    )}
                    <Field
                        label="Lý do sửa"
                        required
                        hint="Chỉ Nhân sự và quản trị hệ thống đọc được."
                        error={tried && !why.trim() ? "Ghi lý do sửa." : undefined}
                    >
                        {(attributes) => (
                            <Textarea
                                {...attributes}
                                rows={2}
                                maxLength={200}
                                value={why}
                                onChange={(event) => setWhy(event.target.value)}
                            />
                        )}
                    </Field>
                    <Button type="submit" disabled={same}>
                        Lưu
                    </Button>
                </form>
            ) : (
                <div className="grid gap-3 border-t border-border pt-3">
                    <dl className="grid gap-1.5">
                        {[
                            [copy.startedOn, old.start],
                            [copy.endedOn, old.end],
                        ].map(([label, value]) => (
                            <div key={label} className="flex justify-between gap-3">
                                <dt className="text-ink-secondary">{label}</dt>
                                <dd>{value || "Chưa nhập"}</dd>
                            </div>
                        ))}
                    </dl>
                    <p className="rounded-control bg-surface-muted px-3 py-2">{block}</p>
                </div>
            )}
            {notes.length > 0 && (
                <section className="grid gap-2 border-t border-border pt-3">
                    <h3 className="font-semibold">Những lần sửa</h3>
                    <ul className="grid gap-2">
                        {notes.map(({ what, why: reason, by, when }, at) => (
                            <li key={at} className="rounded-control bg-surface-muted px-3 py-2 break-words">
                                <span className="block text-ink-secondary">
                                    {person(by).name}, {when}
                                </span>
                                {what}.
                                <span className="block">Lý do: {reason}</span>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </div>
    );
}

/* ---------- Quy định ---------- */

const ruleText = ({ days, senior }: Rule) =>
    `${daysText(days)} mỗi năm, ${copy.seniorityOption(senior).toLowerCase()}`;
function Rules({ admin }: { admin: boolean }) {
    const { amount, touch } = useSketch();
    const now = ruleAt(todayIso);
    const planned = coming();
    const start = { from: "", days: now.days.toLocaleString("vi-VN"), senior: now.senior };
    const [draft, setDraft] = useState(start);
    /** Đang sửa quy định sắp áp dụng từ ngày này. */
    const [editing, setEditing] = useState("");
    const [tried, setTried] = useState(false);
    const [cancelling, setCancelling] = useState<Rule>();
    const put = (change: Partial<typeof draft>) => setDraft((last) => ({ ...last, ...change }));
    const reset = () => {
        setDraft(start);
        setEditing("");
        setTried(false);
    };
    const from = parseDate(draft.from);
    const days = parseDays(draft.days);
    const errors = {
        from: !from || from < todayIso ? copy.validFromError : undefined,
        days: days === undefined ? copy.invalid.annualDays : undefined,
    };
    const next = from && days !== undefined ? { from, days, senior: draft.senior } : undefined;
    /** Bao nhiêu người đổi số phép trong năm quy định bắt đầu áp dụng. */
    const effect = (to: Rule, list = rules) => {
        const year = Number(to.from.slice(0, 4));
        const before = ruleAt(to.from, list);
        const team = roster(amount).filter(({ off }) => !off);
        const apart = team.filter(({ id }) => ownOf(id, year) !== undefined).length;
        const moved = team
            .filter(({ id }) => ownOf(id, year) === undefined)
            .map(({ id, name }) => ({ name, a: ruledDays(id, year, before), b: ruledDays(id, year, to) }))
            .filter(({ a, b }) => a !== b);
        const [one] = moved;
        return [
            one
                ? `${moved.length} người đổi số phép năm ${year}, ví dụ ${one.name}: ${durationText(toHours(one.a))} sang ${durationText(toHours(one.b))}.`
                : `Không ai đổi số phép năm ${year}.`,
            apart > 0 && `${apart} người có số đặt riêng thì giữ nguyên.`,
            "Đơn đã gửi giữ nguyên.",
        ]
            .filter(Boolean)
            .join(" ");
    };
    function save() {
        setTried(true);
        if (errors.from || errors.days || !next) return;
        const old = rules.find((one) => one.from === (editing || next.from));
        const before = old ?? ruleAt(next.from);
        for (const day of [editing, next.from]) {
            const at = rules.findIndex((one) => one.from === day);
            if (day && at >= 0) rules.splice(at, 1);
        }
        rules.push(next);
        record("LEAVE_RULES_CHANGED", `Từ ngày ${formatDate(next.from)}`, {
            changes: changed([
                ["Số ngày phép mỗi năm", daysText(before.days), daysText(next.days)],
                ["Thâm niên", copy.seniorityOption(before.senior), copy.seniorityOption(next.senior)],
            ]),
        });
        touch(copy.rulesSaved);
        setDraft(next.from <= todayIso ? { ...start, days: next.days.toLocaleString("vi-VN"), senior: next.senior } : start);
        setEditing("");
        setTried(false);
    }
    const same = next && !editing && ruleAt(next.from).days === next.days && ruleAt(next.from).senior === next.senior;
    return (
        <div className="grid max-w-3xl gap-4 text-sm">
            <Card className="grid gap-3 p-4">
                <div>
                    <h2 className="font-semibold">Đang áp dụng</h2>
                    <p>
                        {ruleText(now)}. Từ ngày {formatDate(now.from)}.
                    </p>
                </div>
                <div className="border-t border-border pt-3">
                    <h2 className="font-semibold">{copy.scheduled}</h2>
                    {planned.length ? (
                        <ul className="divide-y divide-border">
                            {planned.map((rule) => (
                                <li key={rule.from} className="flex flex-wrap items-center gap-2 py-2">
                                    <span className="min-w-0 flex-1 basis-52">
                                        <b className="block">Từ ngày {formatDate(rule.from)}</b>
                                        {ruleText(rule)}
                                    </span>
                                    {admin && (
                                        <>
                                            <Button
                                                variant="outline"
                                                size="small"
                                                onClick={() => {
                                                    setEditing(rule.from);
                                                    setTried(false);
                                                    setDraft({
                                                        from: formatDate(rule.from),
                                                        days: rule.days.toLocaleString("vi-VN"),
                                                        senior: rule.senior,
                                                    });
                                                }}
                                            >
                                                Sửa
                                            </Button>
                                            <Button variant="ghost" size="small" onClick={() => setCancelling(rule)}>
                                                Hủy
                                            </Button>
                                        </>
                                    )}
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="text-ink-secondary">Chưa có quy định nào sắp áp dụng.</p>
                    )}
                </div>
                <p className="border-t border-border pt-3">
                    <b>Ai duyệt đơn nghỉ:</b> đặt trong đường duyệt của{" "}
                    {admin ? (
                        <Link
                            to={`${root}/loai-don?mo=leave`}
                            className="text-info underline underline-offset-4"
                        >
                            {typeOf("Đơn nghỉ phép").name}
                        </Link>
                    ) : (
                        "Đơn nghỉ phép"
                    )}
                    , ở trang Loại đơn.
                </p>
            </Card>
            {admin && (
                <Card className="p-4">
                    <form
                        className="grid gap-4"
                        onSubmit={(event) => {
                            event.preventDefault();
                            save();
                        }}
                    >
                        <div>
                            <h2 className="font-semibold">
                                {editing ? `Sửa quy định từ ngày ${formatDate(editing)}` : "Đổi quy định"}
                            </h2>
                            <p className="text-ink-secondary">
                                Quy định mới áp dụng từ ngày bạn chọn.
                            </p>
                        </div>
                        <div className="grid items-start gap-4 shell:grid-cols-3">
                            <Field label={copy.validFrom} required error={tried ? errors.from : undefined}>
                                {(attributes) => (
                                    <DateInput
                                        {...attributes}
                                        label={copy.validFrom}
                                        min={todayIso}
                                        value={draft.from}
                                        onChange={(value) => put({ from: value })}
                                    />
                                )}
                            </Field>
                            <Field
                                label={copy.annualDays}
                                hint={copy.annualDaysHint}
                                required
                                error={errors.days}
                            >
                                {(attributes) => (
                                    <Input
                                        {...attributes}
                                        inputMode="decimal"
                                        value={draft.days}
                                        onChange={(event) => put({ days: event.target.value })}
                                    />
                                )}
                            </Field>
                            <Field label={copy.seniorityYears} hint={copy.seniorityHint}>
                                {(attributes) => (
                                    <Select
                                        {...attributes}
                                        value={draft.senior}
                                        onChange={(event) => put({ senior: Number(event.target.value) })}
                                    >
                                        {[5, 4, 3, 2, 1].map((one) => (
                                            <option key={one} value={one}>
                                                {copy.seniorityOption(one)}
                                            </option>
                                        ))}
                                    </Select>
                                )}
                            </Field>
                        </div>
                        {next && !errors.from && (
                            <Note>
                                {same
                                    ? "Giống quy định đang dùng ở ngày đó, chưa có gì để lưu."
                                    : effect(next, rules.filter((one) => one.from !== editing && one.from !== next.from))}
                            </Note>
                        )}
                        <div className="flex flex-wrap gap-2">
                            <Button type="submit" disabled={Boolean(same)}>
                                {copy.saveRules}
                            </Button>
                            {editing && (
                                <Button variant="outline" onClick={reset}>
                                    Thôi
                                </Button>
                            )}
                        </div>
                    </form>
                </Card>
            )}
            <ConfirmationDialog
                shown={Boolean(cancelling)}
                onDismiss={() => setCancelling(undefined)}
                title={copy.cancelScheduledTitle(cancelling ? formatDate(cancelling.from) : "")}
                description={copy.cancelScheduledHelp}
                confirmLabel="Hủy quy định"
                onConfirm={() => {
                    if (!cancelling) return;
                    rules.splice(rules.indexOf(cancelling), 1);
                    record("LEAVE_RULES_CANCELLED", `Từ ngày ${formatDate(cancelling.from)}`);
                    setCancelling(undefined);
                    reset();
                    touch(copy.scheduleCancelled);
                }}
            />
        </div>
    );
}

/* ---------- Lịch và loại nghỉ ---------- */

const weekdays: [number, string][] = [
    [1, "Thứ Hai"],
    [2, "Thứ Ba"],
    [3, "Thứ Tư"],
    [4, "Thứ Năm"],
    [5, "Thứ Sáu"],
    [6, "Thứ Bảy"],
    [0, "Chủ nhật"],
];
const halfHours = Array.from(
    { length: 48 },
    (_, at) => `${String(Math.floor(at / 2)).padStart(2, "0")}:${at % 2 ? "30" : "00"}`,
);
const hourText = (hours: number) => `${hours.toLocaleString("vi-VN")} giờ`;
type Day = { date: string; name: string };
function CalendarTab({ admin }: { admin: boolean }) {
    return (
        <div className="grid items-start gap-4 text-sm split:grid-cols-2">
            <CalendarForm key={calendarNow()} admin={admin} />
            <Kinds admin={admin} />
        </div>
    );
}
function CalendarForm({ admin }: { admin: boolean }) {
    const { touch } = useSketch();
    const now = calendars[calendarNow()]!;
    const [hours, setHours] = useState(now.hours);
    const [days, setDays] = useState(now.days);
    const [holidays, setHolidays] = useState<Day[]>(
        now.holidays.map(({ date, name }) => ({ date: formatDate(date), name })),
    );
    const [year, setYear] = useState(nextYear);
    const [tried, setTried] = useState(false);
    const [morning, afternoon] = [hours[0]!, hours[1]!];
    const hoursOk =
        morning[0] < morning[1] && morning[1] <= afternoon[0] && afternoon[0] < afternoon[1];
    const facts = hoursOk ? factsOf({ hours, days, holidays: [] }) : undefined;
    const read = holidays.map(({ date, name }) => ({ date: parseDate(date), name: name.trim() }));
    const holidaysOk =
        read.every(({ date, name }) => date && name) && new Set(read.map(({ date }) => date)).size === read.length;
    const yearOfDay = ({ date }: Day) => Number(parseDate(date)?.slice(0, 4)) || year;
    const setTime = (half: number, side: number, value: string) =>
        setHours(
            hours.map((one, at) =>
                at === half ? (side ? [one[0], value] : [value, one[1]]) : one,
            ),
        );
    const next: Calendar | undefined =
        hoursOk && holidaysOk && days.length
            ? {
                  hours,
                  days: weekdays.map(([one]) => one).filter((one) => days.includes(one)),
                  holidays: read
                      .map(({ date, name }) => ({ date: date!, name }))
                      .sort((a, b) => a.date.localeCompare(b.date)),
              }
            : undefined;
    const same = JSON.stringify(next) === JSON.stringify(now);
    function save() {
        setTried(true);
        if (!next || same) return;
        const dayNames = (list: number[]) =>
            weekdays.filter(([one]) => list.includes(one)).map(([, name]) => name).join(", ");
        const label = ({ date, name }: Day) => `${formatDate(date)}, ${name}`;
        const lost = now.holidays.filter((one) => !next.holidays.some((two) => label(one) === label(two)));
        const added = next.holidays.filter((one) => !now.holidays.some((two) => label(one) === label(two)));
        const slot = (one: [string, string]) => one.join(" đến ");
        calendars.push(next);
        record("LEAVE_POLICY_CHANGED", "Lịch làm việc", {
            changes: changed([
                ["Giờ sáng", slot(now.hours[0]!), slot(next.hours[0]!)],
                ["Giờ chiều", slot(now.hours[1]!), slot(next.hours[1]!)],
                ["Ngày làm việc", dayNames(now.days), dayNames(next.days)],
                ["Ngày lễ", lost.map(label).join("; "), added.map(label).join("; ")],
            ]),
        });
        touch("Đã lưu lịch làm việc. Đơn đã gửi giữ số giờ cũ");
    }
    return (
        <Card className="p-4">
            <form
                onSubmit={(event) => {
                    event.preventDefault();
                    save();
                }}
            >
                <fieldset disabled={!admin} className="grid min-w-0 gap-4">
                    <h2 className="font-semibold">Lịch làm việc</h2>
                    {["Giờ sáng", "Giờ chiều"].map((label, half) => (
                        <div key={label} className="grid gap-1">
                            <span className="font-semibold">{label}</span>
                            <div className="flex items-center gap-2">
                                {[0, 1].map((side) => (
                                    <span key={side} className="contents">
                                        {side === 1 && <span>đến</span>}
                                        <Select
                                            aria-label={`${label}, ${side ? "kết thúc" : "bắt đầu"}`}
                                            className="w-28"
                                            value={hours[half]![side]}
                                            onChange={(event) => setTime(half, side, event.target.value)}
                                        >
                                            {halfHours.map((one) => (
                                                <option key={one}>{one}</option>
                                            ))}
                                        </Select>
                                    </span>
                                ))}
                            </div>
                        </div>
                    ))}
                    {facts ? (
                        <Note>
                            Một ngày làm là {hourText(facts.dayHours)}, nửa ngày đầu {hourText(facts.halves[0]!)}, nửa
                            ngày sau {hourText(facts.halves[1]!)}.
                        </Note>
                    ) : (
                        <Problem text={copy.invalid.hours} />
                    )}
                    <fieldset className="min-w-0">
                        <legend className="font-semibold">{copy.workdays}</legend>
                        <div className="grid grid-cols-2 gap-x-4 shell:grid-cols-4">
                            {weekdays.map(([one, label]) => (
                                <Checkbox
                                    key={one}
                                    label={label}
                                    checked={days.includes(one)}
                                    onChange={(event) =>
                                        setDays(
                                            event.target.checked
                                                ? [...days, one]
                                                : days.filter((other) => other !== one),
                                        )
                                    }
                                />
                            ))}
                        </div>
                        {!days.length && <Problem text={copy.invalid.workdays} />}
                    </fieldset>
                    <section className="grid gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-semibold">Ngày lễ và nghỉ bù</h3>
                            {/* Chỉ đổi năm đang xem, nên Nhân sự cũng dùng được. */}
                            <div className="ms-auto flex gap-1">
                                {years.slice(1).map((one) => (
                                    <a
                                        key={one}
                                        role="button"
                                        tabIndex={0}
                                        aria-pressed={one === year}
                                        className="grid min-h-9 cursor-pointer place-items-center rounded-control border border-border px-3 font-semibold aria-pressed:border-primary aria-pressed:bg-selected"
                                        onClick={() => setYear(one)}
                                        onKeyDown={(event) => event.key === "Enter" && setYear(one)}
                                    >
                                        {one}
                                    </a>
                                ))}
                            </div>
                        </div>
                        <p className="text-ink-secondary">{copy.holidaysHelp}</p>
                        <ul className="grid gap-2">
                            {holidays.map(
                                (one, at) =>
                                    yearOfDay(one) === year && (
                                        <li key={at} className="flex items-start gap-2">
                                            <div className="w-36 shrink-0">
                                                <DateInput
                                                    label={copy.holidayDate(at + 1)}
                                                    aria-label={copy.holidayDate(at + 1)}
                                                    disabled={!admin}
                                                    value={one.date}
                                                    onChange={(date) =>
                                                        setHolidays(
                                                            holidays.map((other, index) =>
                                                                index === at ? { ...other, date } : other,
                                                            ),
                                                        )
                                                    }
                                                />
                                            </div>
                                            <Input
                                                aria-label={copy.holidayName(at + 1)}
                                                placeholder="Tên ngày lễ"
                                                className="min-w-0 flex-1"
                                                maxLength={60}
                                                value={one.name}
                                                onChange={(event) =>
                                                    setHolidays(
                                                        holidays.map((other, index) =>
                                                            index === at
                                                                ? { ...other, name: event.target.value }
                                                                : other,
                                                        ),
                                                    )
                                                }
                                            />
                                            {admin && (
                                                <IconButton
                                                    label={`Xóa ngày lễ ${one.name || one.date}`}
                                                    onClick={() =>
                                                        setHolidays(holidays.filter((_, index) => index !== at))
                                                    }
                                                >
                                                    <Trash2 aria-hidden />
                                                </IconButton>
                                            )}
                                        </li>
                                    ),
                            )}
                        </ul>
                        {!holidays.some((one) => yearOfDay(one) === year) && (
                            <p className="text-ink-secondary">Chưa nhập ngày lễ nào của năm {year}.</p>
                        )}
                        {tried && !holidaysOk && <Problem text={copy.invalid.holidays} />}
                        {admin && (
                            <Button
                                variant="outline"
                                size="small"
                                className="justify-self-start"
                                onClick={() => setHolidays([...holidays, { date: "", name: "" }])}
                            >
                                <Plus aria-hidden />
                                {copy.addHoliday}
                            </Button>
                        )}
                    </section>
                    {admin && (
                        <Button type="submit" className="justify-self-start" disabled={same}>
                            Lưu lịch làm việc
                        </Button>
                    )}
                </fieldset>
            </form>
        </Card>
    );
}

type KindDraft = LeaveKind & { key: number; old?: string };
function Kinds({ admin }: { admin: boolean }) {
    const { touch } = useSketch();
    const { all } = useRequests();
    const [draft, setDraft] = useState<KindDraft[]>(() =>
        leaveKinds.map((one, key) => ({ ...one, key, old: one.name })),
    );
    const [tried, setTried] = useState(false);
    /** Loại nghỉ đã có trên đơn thì không đổi tên và cách trừ phép, để đơn cũ không tính lại. */
    const inUse = new Set(
        all.flatMap((one) => {
            const { fields, typed } = sheetOf(one);
            return [leaveIn(fields, typed)?.kind ?? "", one.change?.kind ?? ""];
        }),
    );
    const live = draft.filter(({ off }) => !off);
    const ok =
        live.length > 0 &&
        draft.every(({ name }) => name.trim()) &&
        new Set(draft.map(({ name }) => fold(name.trim()))).size === draft.length;
    const put = (key: number, change: Partial<LeaveKind>) =>
        setDraft(draft.map((one) => (one.key === key ? { ...one, ...change } : one)));
    const words = ({ annual, paper, late, off }: LeaveKind) =>
        [
            off ? "đã ngừng" : "đang dùng",
            annual ? "trừ phép năm" : "không trừ phép năm",
            paper ? "cần giấy tờ" : "không cần giấy tờ",
            late && "gửi sau được",
        ]
            .filter(Boolean)
            .join(", ");
    const changes = changed([
        ...draft.map((one): [string, string, string] => {
            const old = leaveKinds.find(({ name }) => name === one.old);
            return [
                one.name.trim() || "Loại nghỉ mới",
                old ? (old.name === one.name.trim() ? words(old) : `${old.name}, ${words(old)}`) : "",
                words(one),
            ];
        }),
        ...leaveKinds
            .filter(({ name }) => !draft.some(({ old }) => old === name))
            .map((one): [string, string, string] => [one.name, words(one), ""]),
    ]);
    function save() {
        setTried(true);
        if (!ok) return;
        const next = draft.map(
            ({ name, annual, paper, late, off }): LeaveKind => ({ name: name.trim(), annual, paper, late, off }),
        );
        leaveKinds.splice(0, leaveKinds.length, ...next);
        syncCatalog();
        setDraft(next.map((one, key) => ({ ...one, key, old: one.name })));
        setTried(false);
        record("LEAVE_POLICY_CHANGED", "Loại nghỉ", { changes });
        touch("Đã lưu loại nghỉ. Đơn đã gửi giữ nguyên");
    }
    return (
        <Card className="p-4">
            <form
                onSubmit={(event) => {
                    event.preventDefault();
                    save();
                }}
            >
                <fieldset disabled={!admin} className="grid min-w-0 gap-3">
                    <div>
                        <h2 className="font-semibold">{copy.types}</h2>
                        <p className="text-ink-secondary">
                            Người duyệt thấy tên loại nghỉ, nên không dùng tên để lộ chuyện sức khỏe hoặc riêng tư.
                        </p>
                    </div>
                    <ul className="grid gap-3">
                        {draft.map((one, at) => {
                            const used = Boolean(one.old && inUse.has(one.old));
                            return (
                                <li key={one.key} className="grid gap-1 rounded-control border border-border p-3">
                                    <div className="flex items-center gap-2">
                                        <Input
                                            aria-label={copy.typeName(at + 1)}
                                            className="min-w-0 flex-1"
                                            maxLength={60}
                                            readOnly={used}
                                            value={one.name}
                                            onChange={(event) => put(one.key, { name: event.target.value })}
                                        />
                                        {!one.old && (
                                            <IconButton
                                                label="Bỏ loại nghỉ này"
                                                onClick={() => setDraft(draft.filter((other) => other !== one))}
                                            >
                                                <Trash2 aria-hidden />
                                            </IconButton>
                                        )}
                                    </div>
                                    <div className="grid shell:grid-cols-2">
                                        <Checkbox
                                            label="Trừ phép năm"
                                            disabled={used}
                                            checked={one.annual}
                                            onChange={(event) => put(one.key, { annual: event.target.checked })}
                                        />
                                        <Checkbox
                                            label="Có ô gắn giấy tờ"
                                            checked={one.paper}
                                            onChange={(event) => put(one.key, { paper: event.target.checked })}
                                        />
                                        <Checkbox
                                            label="Gửi sau ngày nghỉ được"
                                            checked={one.late}
                                            onChange={(event) => put(one.key, { late: event.target.checked })}
                                        />
                                        <Checkbox
                                            label="Đang dùng"
                                            checked={!one.off}
                                            onChange={(event) => put(one.key, { off: !event.target.checked })}
                                        />
                                    </div>
                                    {used && admin && (
                                        <p className="text-xs text-ink-secondary">
                                            Đã có đơn dùng nên không đổi tên và cách trừ phép.
                                        </p>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                    {tried && !ok && <Problem text={copy.invalid.types} />}
                    {admin && (
                        <div className="flex flex-wrap gap-2">
                            <Button
                                variant="outline"
                                onClick={() =>
                                    setDraft([
                                        ...draft,
                                        {
                                            key: Math.max(0, ...draft.map(({ key }) => key)) + 1,
                                            name: "",
                                            annual: false,
                                            paper: false,
                                            late: false,
                                        },
                                    ])
                                }
                            >
                                <Plus aria-hidden />
                                {copy.addType}
                            </Button>
                            <Button type="submit" disabled={!changes.length}>
                                Lưu loại nghỉ
                            </Button>
                        </div>
                    )}
                </fieldset>
            </form>
        </Card>
    );
}
