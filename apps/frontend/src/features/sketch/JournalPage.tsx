// Nhật ký: ai đã làm gì, lúc nào, với ai hoặc với gì. Chỉ xem.
import { Link } from "react-router";
import { ArrowRight, History } from "lucide-react";
import { DateInput } from "@/components/ui/date-input";
import { parseDate } from "@/lib/date";
import { Avatar, Blank, PageTitle } from "./bits";
import { root } from "./context";
import { me } from "./data";
import { actions, entriesOf, groupNames, groupOf, type Entry } from "./journal";
import { person, seesPolicy } from "./people";
import { timeOf } from "./status";
import { useRequests } from "./store";
import { AdminList, Filter, matches, useQuery, type Column } from "./table";

const nameOf = ({ action }: Entry) => actions[action] ?? action;
/** 08:30 28/12 thành 2026-12-28 để so với khoảng ngày. */
const dayOf = ({ when }: Entry) => {
    const [day = "", month = ""] = when.split(" ")[1]?.split("/") ?? [];
    return `2026-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
};

export function Journal() {
    const { all } = useRequests();
    const query = useQuery();
    const { get } = query;
    const entries = entriesOf(all);
    const [from, to] = [parseDate(get("tu")), parseDate(get("den"))];
    const rows = entries.filter(
        (one) =>
            (!get("ai") || one.by === get("ai")) &&
            (!get("nhom") || groupOf(one.action) === get("nhom")) &&
            (!from || dayOf(one) >= from) &&
            (!to || dayOf(one) <= to) &&
            matches(`${person(one.by).name} ${nameOf(one)} ${one.target}`, get("tim")),
    );
    const who = [...new Set(entries.map(({ by }) => by))]
        .map((id) => [id, person(id).name] as const)
        .sort((a, b) => a[1].localeCompare(b[1], "vi"));
    const columns: Column<Entry>[] = [
        {
            id: "luc",
            label: "Lúc",
            keep: true,
            className: "whitespace-nowrap tabular-nums",
            cell: ({ when }) => when,
            // Cùng một phút thì việc ghi sau đứng sau khi xếp tăng dần.
            by: ({ when }) => timeOf(when),
        },
        {
            id: "ai-lam",
            label: "Ai làm",
            keep: true,
            cell: ({ by }) => (
                <span className="flex items-center gap-2">
                    <Avatar id={by} />
                    {person(by).name}
                </span>
            ),
            by: ({ by }) => person(by).name,
        },
        { id: "viec", label: "Việc", keep: true, cell: nameOf, by: nameOf },
        {
            id: "voi",
            label: "Với ai, với gì",
            cell: ({ target }) => target,
            by: ({ target }) => target,
        },
    ];
    const opened = entries.find(({ id }) => id === get("mo"));
    const date = (key: "tu" | "den", label: string) => (
        <div className="flex w-full flex-col gap-1 text-xs text-ink-secondary shell:w-auto shell:flex-row shell:items-center">
            <span aria-hidden>{label}</span>
            <div className="shell:w-34">
                <DateInput
                    label={label}
                    aria-label={label}
                    className="shell:min-h-9 shell:py-1"
                    value={get(key)}
                    onChange={(value) => query.filter({ [key]: value })}
                />
            </div>
        </div>
    );
    return (
        <>
            <PageTitle title="Nhật ký">
                <p className="min-w-0 text-sm text-ink-secondary">
                    Chỉ xem, không sửa và không xóa được. Nhật ký không ghi nội
                    dung đơn.
                </p>
            </PageTitle>
            {!entries.length ? (
                <Blank
                    icon={History}
                    color="slate"
                    title="Chưa có gì được ghi"
                    description="Khi có người đổi cài đặt hoặc xử lý đơn, việc đó hiện ở đây."
                />
            ) : (
                <AdminList
                    query={query}
                    label="Nhật ký"
                    rows={rows}
                    keyOf={({ id }) => id}
                    nameOf={nameOf}
                    columns={columns}
                    first="-luc"
                    searchLabel="Tìm người, việc, số đơn"
                    unit="dòng"
                    filters={
                        <>
                            <Filter label="Mọi người" name="ai" query={query} options={who} />
                            <Filter
                                label="Mọi việc"
                                name="nhom"
                                query={query}
                                options={groupNames.map((one) => [one, one])}
                            />
                            {date("tu", "Từ ngày")}
                            {date("den", "Đến ngày")}
                        </>
                    }
                    card={(one) => (
                        <span className="grid gap-0.5">
                            <span className="font-semibold">{nameOf(one)}</span>
                            <span className="break-words">{one.target}</span>
                            <span className="text-ink-secondary">
                                {person(one.by).name}, {one.when}
                            </span>
                        </span>
                    )}
                    panel={opened && <Detail entry={opened} />}
                />
            )}
        </>
    );
}

function Detail({ entry }: { entry: Entry }) {
    const { by, when, target, changes = [], why, policy } = entry;
    return (
        <div className="grid gap-4 p-4 text-sm">
            <div className="pe-10">
                <h2 className="text-section font-semibold break-words">{nameOf(entry)}</h2>
                <p className="break-words">{target}</p>
            </div>
            <div className="flex items-center gap-3">
                <Avatar id={by} />
                <p className="min-w-0">
                    <b className="block">{person(by).name}</b>
                    <span className="text-ink-secondary">{when}</span>
                </p>
            </div>
            {changes.length > 0 && (
                <section className="grid gap-2 border-t border-border pt-3">
                    <h3 className="font-semibold">Đã đổi</h3>
                    <ul className="grid gap-2">
                        {changes.map(({ label, from, to }, at) => (
                            <li key={at} className="rounded-control bg-surface-muted px-3 py-2 break-words">
                                {from || to ? (
                                    <>
                                        <span className="block text-ink-secondary">{label}</span>
                                        <span className="flex flex-wrap items-center gap-x-2">
                                            <span>{from || "Trống"}</span>
                                            <ArrowRight aria-label="sang" className="size-4 shrink-0 text-ink-muted" />
                                            <b>{to || "Đã bỏ"}</b>
                                        </span>
                                    </>
                                ) : (
                                    label
                                )}
                            </li>
                        ))}
                    </ul>
                </section>
            )}
            {why && (
                <section className="grid gap-1 border-t border-border pt-3">
                    <h3 className="font-semibold">Lý do</h3>
                    <p className="break-words">{why}</p>
                </section>
            )}
            {policy && (
                <p className="border-t border-border pt-3">
                    Nhật ký không ghi con số.{" "}
                    {seesPolicy(me) && (
                        <Link
                            to={`${root}/chinh-sach-nghi?mo=${policy}`}
                            className="text-info underline underline-offset-4"
                        >
                            Xem ở Phép năm và lịch làm việc
                        </Link>
                    )}
                </p>
            )}
            {!changes.length && !why && !policy && (
                <p className="border-t border-border pt-3 text-ink-secondary">
                    Không có chi tiết nào khác được ghi.
                </p>
            )}
        </div>
    );
}
