// Thành viên: ai làm ở đâu, ai quản lý ai, vai trò nào. Sửa ở đây thì mọi trang khác thấy ngay.
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { Ellipsis, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Segments, StatusBadge } from "@/components/ui/display";
import { Checkbox, Field, Input, Select, Switch } from "@/components/ui/form";
import { ConfirmationDialog, Dialog, DropdownMenu } from "@/components/ui/overlay";
import { cn } from "@/lib/utils";
import { Avatar, PageTitle } from "./bits";
import { root, useSketch } from "./context";
import { askText, phaseOf } from "./delegations";
import { Departments } from "./Departments";
import { typesFor } from "./data";
import { handOver } from "./handovers";
import { changed, record } from "./journal";
import { heldBy, useOps } from "./stuck";
import {
    addPerson,
    deptsUnder,
    dutyLabels,
    dutyNotes,
    dutyText,
    everyone,
    givenDuties,
    lacksDept,
    lacksManager,
    leadsOf,
    managerBlock,
    me,
    openDepts,
    person,
    rolesOf,
    roster,
    standIns,
    today,
    type Duty,
    type Person,
} from "./people";
import { PickPerson } from "./picker";
import { Revoke } from "./Revoke";
import {
    AdminList,
    Filter,
    matches,
    Results,
    useQuery,
    type Column,
    type Result,
} from "./table";
import { later, PickHeir, PickTitle, Titles, vacancy, vacancyText } from "./titles";

export const admins = () =>
    everyone().filter(
        (one) => !one.off && !one.locked && one.roles.includes("TENANT_ADMIN"),
    );
/** Vì sao không khóa hay cho nghỉ việc được. */
const cannotLeave = ({ id, locked, roles: has }: Person) =>
    id === me
        ? "Bạn không tự khóa tài khoản hay tự bàn giao cho mình được. Nhờ quản trị khác làm."
        : locked
          ? undefined
        : has.includes("TENANT_ADMIN") && admins().length < 2
          ? "Đây là quản trị cuối cùng. Giao vai trò quản trị cho người khác trước."
          : undefined;
const State = ({ one }: { one: Person }) => (
    <StatusBadge tone={one.off ? "neutral" : one.locked ? "warning" : "success"}>
        {one.off ? "Đã nghỉ việc" : one.locked ? "Tạm khóa" : "Đang làm việc"}
    </StatusBadge>
);
/** Vai trò tích tay, dưới mỗi ô ghi người đó làm được gì. */
function Duties({
    value,
    onChange,
    lastAdmin,
}: {
    value: Duty[];
    onChange: (next: Duty[]) => void;
    /** Quản trị cuối cùng thì không bỏ vai trò này được. */
    lastAdmin?: boolean;
}) {
    /** Người kiểm soát xem lại việc của quản trị, nên không giữ cả hai. */
    const clash = (role: Duty) =>
        (role === "AUDITOR" && value.includes("TENANT_ADMIN")) ||
        (role === "TENANT_ADMIN" && value.includes("AUDITOR"));
    return (
        <fieldset className="grid gap-1 text-sm">
            <legend className="font-semibold">Vai trò</legend>
            {givenDuties.map((role) => (
                <div key={role}>
                    <Checkbox
                        label={dutyLabels[role]}
                        checked={value.includes(role)}
                        disabled={
                            clash(role) || (role === "TENANT_ADMIN" && lastAdmin)
                        }
                        onChange={(event) =>
                            onChange(
                                event.target.checked
                                    ? [...value, role]
                                    : value.filter((has) => has !== role),
                            )
                        }
                    />
                    <p className="ps-7 text-xs text-ink-secondary">
                        {clash(role)
                            ? "Quản trị hệ thống và Kiểm soát phải là hai người khác nhau."
                            : dutyNotes[role]}
                    </p>
                </div>
            ))}
        </fieldset>
    );
}
const Missing = ({ children }: { children: ReactNode }) => (
    <span className="text-error">{children}</span>
);
const Dept = ({ one }: { one: Person }) =>
    one.dept ?? (one.off ? "" : <Missing>Chưa có</Missing>);
const Boss = ({ one }: { one: Person }) =>
    one.manager
        ? person(one.manager).name
        : lacksManager(one)
          ? <Missing>Chưa có</Missing>
          : "";

export function Members() {
    const { amount, touch } = useSketch();
    const query = useQuery();
    const { pending } = useOps();
    const [picked, setPicked] = useState<string[]>([]);
    const [adding, setAdding] = useState(false);
    const [assign, setAssign] = useState<"dept" | "manager">();
    const [leaving, setLeaving] = useState<string>();
    const [locking, setLocking] = useState<Person>();
    const [results, setResults] = useState<Result[]>();
    const { get } = query;
    const part = get("muc");
    const list = roster(amount);
    const inDept = get("phong") && deptsUnder(get("phong"));
    const chosen = list.filter(
        (one) =>
            matches(`${one.name} ${one.email} ${one.title}`, get("tim")) &&
            (!inDept || inDept.includes(one.dept ?? "")) &&
            (!get("chuc") || one.title === get("chuc")) &&
            (!get("vai") ||
                (get("vai") === "thanh-vien"
                    ? !rolesOf(one).length
                    : rolesOf(one).includes(get("vai") as Duty))) &&
            (!get("tt") ||
                get("tt") === (one.off ? "nghi" : one.locked ? "khoa" : "dang")),
    );
    const switchLock = (one: Person) => {
        const shut = !one.locked;
        one.locked = shut ? today : undefined;
        record(shut ? "MEMBER_LOCKED" : "MEMBER_UNLOCKED", one.name);
        setLocking(undefined);
        touch(shut ? `Đã tạm khóa ${one.name}` : `Đã mở khóa ${one.name}`);
    };
    /** Khóa thì hỏi lại, mở khóa thì làm ngay. */
    const askLock = (one: Person) =>
        one.locked ? switchLock(one) : setLocking(one);
    const needs = [
        ["phong", "Chưa có phòng ban", lacksDept],
        ["quan-ly", "Chưa có quản lý", lacksManager],
    ] as const;
    const need = needs.find(([key]) => key === get("can"));
    const rows = need ? chosen.filter(need[2]) : chosen;
    const picks = rows.filter(({ id }) => picked.includes(id));
    const opened = list.find(({ id }) => id === get("mo"));
    const titles = [...new Set(list.map(({ title }) => title))].sort((a, b) =>
        a.localeCompare(b, "vi"),
    );

    const columns: Column<Person>[] = [
        {
            id: "ten",
            label: "Tên",
            keep: true,
            by: ({ name }) => name.split(" ").at(-1)!,
            cell: (one) => (
                <span className="flex items-center gap-2">
                    <Avatar id={one.id} />
                    <span className="min-w-0">
                        <span className="block font-semibold break-words">
                            {one.name}
                            {one.id === me && " (bạn)"}
                        </span>
                        <span className="block text-xs break-all text-ink-secondary">
                            {one.email}
                        </span>
                    </span>
                </span>
            ),
        },
        {
            id: "phong-ban",
            label: "Phòng ban",
            keep: true,
            by: ({ dept }) => dept ?? "",
            cell: (one) => <Dept one={one} />,
        },
        {
            id: "chuc-vu",
            label: "Chức vụ",
            by: ({ title }) => title,
            cell: ({ title }) => title,
        },
        {
            id: "quan-ly",
            label: "Quản lý",
            by: ({ manager }) => (manager ? person(manager).name : ""),
            cell: (one) => <Boss one={one} />,
        },
        {
            id: "vai-tro",
            label: "Vai trò",
            by: (one) => dutyText(rolesOf(one)),
            cell: (one) => dutyText(rolesOf(one)),
        },
        {
            id: "trang-thai",
            label: "Trạng thái",
            keep: true,
            className: "whitespace-nowrap",
            by: ({ off, locked }) => (off ? 2 : locked ? 1 : 0),
            cell: (one) => <State one={one} />,
        },
    ];
    const bulk = (ids: string[], change: (one: Person) => string, value: string) => {
        setResults(
            ids.map((id) => {
                const one = person(id);
                const why = change(one);
                return {
                    key: id,
                    title: one.name,
                    ok: !why,
                    text: why || value,
                };
            }),
        );
        setAssign(undefined);
        setPicked([]);
        touch();
    };

    return (
        <>
            <PageTitle title="Thành viên">
                <p className="text-sm text-ink-secondary">
                    {list.filter(({ off }) => !off).length} người đang làm việc
                </p>
                <Button
                    size="small"
                    className="ms-auto"
                    onClick={() => setAdding(true)}
                >
                    <UserPlus aria-hidden />
                    Thêm thành viên
                </Button>
            </PageTitle>
            <div className={cn("grid gap-3", (opened || (part && get("mo"))) && "max-split:[&>*:not(:last-child)]:hidden")}>
                <Segments
                    label="Mục"
                    className="w-fit"
                    value={part || "nguoi"}
                    options={[
                        { value: "nguoi", label: "Thành viên" },
                        { value: "phong-ban", label: "Phòng ban" },
                        { value: "chuc-vu", label: "Chức vụ" },
                    ]}
                    onChange={(value) =>
                        query.set(
                            {
                                muc: value === "nguoi" ? "" : value,
                                mo: "",
                                tim: "",
                                trang: "",
                                xep: "",
                                can: "",
                                phong: "",
                                chuc: "",
                                vai: "",
                                tt: "",
                            },
                            true,
                        )
                    }
                />
                {part === "phong-ban" ? (
                    <Departments />
                ) : part === "chuc-vu" ? (
                    <Titles />
                ) : (
                    <>
                        <div
                            role="group"
                            aria-label="Cần bổ sung"
                            className="flex flex-wrap items-center gap-2 text-sm"
                        >
                            {needs.map(([key, label, is]) => {
                                const total = chosen.filter(is).length;
                                return (
                                    <button
                                        key={key}
                                        type="button"
                                        aria-pressed={get("can") === key}
                                        onClick={() =>
                                            query.filter({
                                                can: get("can") === key ? "" : key,
                                            })
                                        }
                                        className="inline-flex min-h-11 items-center gap-2 rounded-panel border border-border bg-surface px-3 hover:bg-surface-muted aria-pressed:border-primary aria-pressed:bg-selected shell:min-h-9"
                                    >
                                        <b className={cn("tabular-nums", total > 0 && "text-error")}>
                                            {total}
                                        </b>
                                        {label}
                                    </button>
                                );
                            })}
                        </div>
                        <AdminList
                            label="Danh sách thành viên"
                            query={query}
                            rows={rows}
                            keyOf={({ id }) => id}
                            nameOf={({ name }) => name}
                            columns={columns}
                            first="ten"
                            searchLabel="Tìm tên, email, chức vụ"
                            unit="người"
                            filters={
                                <>
                                    <Filter
                                        label="Mọi phòng ban"
                                        name="phong"
                                        query={query}
                                        options={openDepts().map((dept) => [dept, dept])}
                                    />
                                    <Filter
                                        label="Mọi chức vụ"
                                        name="chuc"
                                        query={query}
                                        options={titles.map((title) => [title, title])}
                                    />
                                    <Filter
                                        label="Mọi vai trò"
                                        name="vai"
                                        query={query}
                                        options={[
                                            ...(Object.keys(dutyLabels) as Duty[]).map(
                                                (role) => [role, dutyLabels[role]] as const,
                                            ),
                                            ["thanh-vien", dutyText([])],
                                        ]}
                                    />
                                    <Filter
                                        label="Mọi trạng thái"
                                        name="tt"
                                        query={query}
                                        options={[
                                            ["dang", "Đang làm việc"],
                                            ["khoa", "Tạm khóa"],
                                            ["nghi", "Đã nghỉ việc"],
                                        ]}
                                    />
                                </>
                            }
                            card={(one) => (
                                <span className="grid gap-1">
                                    <span className="flex items-center gap-2">
                                        <Avatar id={one.id} />
                                        <b className="min-w-0 break-words">{one.name}</b>
                                    </span>
                                    <span className="break-all text-ink-secondary">{one.email}</span>
                                    <span>
                                        {one.title}, {one.dept ?? <Missing>chưa có phòng ban</Missing>}
                                    </span>
                                    <span className="text-ink-secondary">
                                        {one.manager
                                            ? `Quản lý: ${person(one.manager).name}`
                                            : lacksManager(one) && <Missing>Chưa có quản lý</Missing>}
                                    </span>
                                    <span className="flex flex-wrap items-center justify-between gap-2">
                                        {dutyText(rolesOf(one))}
                                        <State one={one} />
                                    </span>
                                </span>
                            )}
                            action={(one) => (
                                <>
                                    {!opened && (lacksDept(one) || lacksManager(one)) && (
                                        <Button
                                            variant="outline"
                                            size="small"
                                            onClick={() => query.open(one.id)}
                                        >
                                            Bổ sung
                                        </Button>
                                    )}
                                    <DropdownMenu
                                        label={`Thao tác khác với ${one.name}`}
                                        icon={<Ellipsis aria-hidden />}
                                        actions={[
                                            {
                                                label: "Xem và sửa",
                                                run: () => query.open(one.id),
                                            },
                                            ...(one.off || cannotLeave(one)
                                                ? []
                                                : [
                                                      {
                                                          label: one.locked
                                                              ? "Mở khóa tài khoản"
                                                              : "Tạm khóa tài khoản",
                                                          run: () => askLock(one),
                                                      },
                                                      {
                                                          label: "Nghỉ việc và bàn giao",
                                                          run: () => setLeaving(one.id),
                                                      },
                                                  ]),
                                        ]}
                                    />
                                </>
                            )}
                            picked={picks.map(({ id }) => id)}
                            onPick={setPicked}
                            bulk={
                                <>
                                    <Button variant="outline" size="small" onClick={() => setAssign("dept")}>
                                        Gán phòng ban
                                    </Button>
                                    <Button variant="outline" size="small" onClick={() => setAssign("manager")}>
                                        Gán quản lý
                                    </Button>
                                </>
                            }
                            panel={
                                opened && (
                                    <Profile
                                        key={opened.id}
                                        one={opened}
                                        held={heldBy(pending, opened.id).length}
                                        onLock={() => askLock(opened)}
                                        onRevoke={() => setLeaving(opened.id)}
                                    />
                                )
                            }
                        />
                    </>
                )}
            </div>
            {adding && (
                <Add
                    onClose={() => setAdding(false)}
                    onAdd={(id) => {
                        setAdding(false);
                        record("MEMBER_ADDED", person(id).name, {
                            changes: changed([
                                ["Phòng ban", "", person(id).dept ?? ""],
                                ["Chức vụ", "", person(id).title],
                                ["Vai trò", "", dutyText(person(id).roles)],
                            ]),
                        });
                        touch(`Đã thêm ${person(id).name}`);
                        query.set({ muc: "", mo: id }, true);
                    }}
                />
            )}
            {assign && (
                <Assign
                    what={assign}
                    count={picks.length}
                    onClose={() => setAssign(undefined)}
                    onDone={(value) =>
                        bulk(
                            picks.map(({ id }) => id),
                            (one) => {
                                if (one.off) return "người này đã nghỉ việc";
                                if (one.id === me)
                                    return "bạn không tự đổi phòng ban, quản lý của mình";
                                if (assign === "dept") {
                                    record("ASSIGNMENT_CHANGED", one.name, {
                                        changes: changed([["Phòng ban", one.dept ?? "", value]]),
                                    });
                                    one.dept = value;
                                    return "";
                                }
                                const why = managerBlock(one.id, value);
                                if (why) return `${person(value).name} ${why}`;
                                record("ASSIGNMENT_CHANGED", one.name, {
                                    changes: changed([
                                        [
                                            "Quản lý",
                                            one.manager ? person(one.manager).name : "",
                                            person(value).name,
                                        ],
                                    ]),
                                });
                                one.manager = value;
                                return "";
                            },
                            assign === "dept"
                                ? `chuyển vào ${value}`
                                : `quản lý là ${person(value).name}`,
                        )
                    }
                />
            )}
            <ConfirmationDialog
                shown={Boolean(locking)}
                onDismiss={() => setLocking(undefined)}
                title={`Tạm khóa ${locking?.name ?? ""}?`}
                description={`Dùng khi mất điện thoại, nghi lộ mật khẩu hoặc nghỉ dài ngày. Người này không đăng nhập được cho tới khi bạn mở khóa, vẫn là nhân viên và giữ nguyên chức vụ. ${
                    locking && heldBy(pending, locking.id).length
                        ? `${heldBy(pending, locking.id).length} đơn đang chờ người này sẽ hiện ở Gỡ đơn kẹt.`
                        : "Không có đơn nào đang chờ người này."
                }`}
                confirmLabel="Tạm khóa"
                onConfirm={() => locking && switchLock(locking)}
            />
            {leaving && (
                <Revoke
                    id={leaving}
                    onClose={() => setLeaving(undefined)}
                    onDone={() => {
                        const { name } = person(leaving);
                        query.set({ mo: leaving });
                        setLeaving(undefined);
                        touch(`${name} đã nghỉ việc, việc đã bàn giao xong`);
                    }}
                />
            )}
            <Dialog
                shown={Boolean(results)}
                onDismiss={() => setResults(undefined)}
                title="Kết quả"
                description={
                    results &&
                    `Xong ${results.filter(({ ok }) => ok).length} trong ${results.length} người. Đơn đang chờ giữ người duyệt cũ, đơn gửi từ bây giờ đi theo cài đặt mới.`
                }
                actions={(close) => <Button onClick={close}>Đã hiểu</Button>}
            >
                {results && <Results list={results} />}
            </Dialog>
        </>
    );
}

function Profile({
    one,
    held,
    onLock,
    onRevoke,
}: {
    one: Person;
    held: number;
    onLock: () => void;
    onRevoke: () => void;
}) {
    const { amount, delegations, changeDelegations, touch } = useSketch();
    const ops = useOps();
    const { id, off } = one;
    const now = () => ({
        dept: one.dept ?? "",
        title: one.title,
        manager: one.manager ?? "",
        roles: one.roles,
        stand: standIns.includes(id),
        /** Người giữ thay chức vụ cũ. */
        heir: "",
    });
    const [draft, setDraft] = useState(now);
    const [saved, setSaved] = useState(false);
    const [results, setResults] = useState<Result[]>();
    const old = now();
    const set = (change: Partial<typeof draft>) => {
        setDraft((last) => ({ ...last, ...change }));
        setSaved(false);
    };
    const moved = draft.dept !== old.dept || draft.manager !== old.manager;
    const dirty =
        moved ||
        draft.title !== old.title ||
        draft.stand !== old.stand ||
        givenDuties.some(
            (role) => draft.roles.includes(role) !== old.roles.includes(role),
        );
    const own = ops.pending.filter(({ request }) => request.by === id);
    const waiting = own.filter(({ kind }) => kind === "approve").length;
    const stuck = own.filter(({ kind }) => kind === "stuck");
    const leads = leadsOf(id);
    const list = typesFor(amount);
    const retitled = draft.title !== old.title;
    const empties = retitled && vacancy(old.title, id, list).stuck;
    const why = empties && !draft.heir;
    const standing = delegations.filter(
        (deal) => (deal.to === id || deal.from === id) && phaseOf(deal) !== "over",
    );
    const ending = standing.filter(({ to }) => to === id);
    const stops = old.stand && !draft.stand ? ending : [];
    const lastAdmin = admins().length < 2;

    function save() {
        const nameOf = (who: string) => (who ? person(who).name : "");
        const yes = (value: boolean) => (value ? "Có" : "Không");
        const log = (action: string, list: [string, string, string][]) => {
            const changes = changed(list);
            if (changes.length) record(action, one.name, { changes });
        };
        log("ASSIGNMENT_CHANGED", [
            ["Phòng ban", old.dept, draft.dept],
            ["Chức vụ", old.title, draft.title],
            ["Quản lý", nameOf(old.manager), nameOf(draft.manager)],
        ]);
        log("MEMBER_ROLES_CHANGED", [
            ["Vai trò", dutyText(old.roles), dutyText(draft.roles)],
        ]);
        log("STAND_IN_CHANGED", [
            ["Được duyệt thay người khác", yes(old.stand), yes(draft.stand)],
        ]);
        if (empties && draft.heir !== later) {
            const heir = person(draft.heir);
            record("ASSIGNMENT_CHANGED", heir.name, {
                changes: changed([["Chức vụ", heir.title, old.title]]),
            });
            heir.title = old.title;
            handOver(id, [[heir.id, `chức vụ ${old.title}`]]);
        }
        Object.assign(one, {
            dept: draft.dept || null,
            title: draft.title,
            manager: draft.manager || null,
            roles: draft.roles,
        });
        const at = standIns.indexOf(id);
        if (draft.stand && at < 0) standIns.push(id);
        if (!draft.stand && at >= 0) standIns.splice(at, 1);
        if (stops.length)
            changeDelegations(stops.map((deal) => deal.id), { stopped: true });
        setSaved(moved);
        setDraft((last) => ({ ...last, heir: "" }));
        touch(`Đã lưu ${one.name}`);
    }
    const line = (label: string, value: ReactNode) => (
        <div className="flex gap-2">
            <dt className="w-28 shrink-0 text-ink-secondary">{label}</dt>
            <dd className="min-w-0 break-words">{value}</dd>
        </div>
    );
    return (
        <div className="grid gap-4 p-4 text-sm">
            <div className="flex items-start gap-3 pe-10">
                <Avatar id={id} />
                <div className="min-w-0">
                    <h2 className="text-section font-semibold break-words">{one.name}</h2>
                    <p className="break-all text-ink-secondary">{one.email}</p>
                </div>
            </div>
            {off ? (
                <>
                    <p className="rounded-control bg-surface-muted px-3 py-2">
                        Đã nghỉ việc ngày {off}. Tên và chữ ký trên các đơn cũ
                        giữ nguyên.
                    </p>
                    <dl className="grid gap-1.5">
                        {line("Phòng ban", one.dept ?? "Chưa có")}
                        {line("Chức vụ", one.title)}
                    </dl>
                </>
            ) : (
                <>
                    {one.locked && (
                        <p className="rounded-control bg-warning-soft px-3 py-2">
                            Tài khoản tạm khóa từ {one.locked}, chưa đăng nhập được.
                            {held > 0 && " Đơn đang chờ người này nằm ở Gỡ đơn kẹt."}
                        </p>
                    )}
                    {(lacksDept(one) || lacksManager(one)) && (
                        <p className="rounded-control bg-warning-soft px-3 py-2">
                            Chưa có{" "}
                            {[lacksDept(one) && "phòng ban", lacksManager(one) && "quản lý"]
                                .filter(Boolean)
                                .join(" và ")}{" "}
                            nên chưa gửi được đơn cần quản lý hoặc trưởng phòng duyệt.
                        </p>
                    )}
                    <dl className="grid gap-1.5">
                        {line(
                            "Đang giữ",
                            held ? (
                                <Link
                                    to={`${root}/van-hanh?giu=${id}`}
                                    className="text-info underline-offset-4 hover:underline"
                                >
                                    {held} đơn
                                </Link>
                            ) : (
                                "Không có đơn nào"
                            ),
                        )}
                        {leads.length > 0 &&
                            line(
                                "Vai trò",
                                <ul>
                                    {leads.map((dept) => (
                                        <li key={dept}>
                                            <Link
                                                to={`${root}/thanh-vien?muc=phong-ban&mo=${encodeURIComponent(dept)}`}
                                                className="text-info underline-offset-4 hover:underline"
                                            >
                                                Trưởng phòng {dept}
                                            </Link>
                                        </li>
                                    ))}
                                </ul>,
                            )}
                        {line(
                            "Duyệt thay",
                            standing.length ? (
                                <ul className="grid gap-1">
                                    {standing.map((deal) => (
                                        <li key={deal.id}>
                                            {deal.to === id
                                                ? `Duyệt thay ${person(deal.from).name}`
                                                : `Nhờ ${person(deal.to).name} duyệt thay`}
                                            , {deal.start} đến {deal.end}. {askText(deal)}
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                "Không có"
                            ),
                        )}
                    </dl>
                    {id === me ? (
                        <div className="grid gap-2 border-t border-border pt-3">
                            <dl className="grid gap-1.5">
                                {line("Phòng ban", one.dept ?? "Chưa có")}
                                {line("Chức vụ", one.title)}
                                {line("Quản lý", <Boss one={one} />)}
                                {line("Vai trò", dutyText(one.roles))}
                                {line(
                                    "Được nhờ duyệt",
                                    old.stand ? "Có" : "Không",
                                )}
                            </dl>
                            <p className="text-ink-secondary">
                                Thông tin của bạn do quản trị khác sửa:{" "}
                                {admins()
                                    .filter((other) => other.id !== me)
                                    .map(({ name }) => name)
                                    .join(", ") || "chưa có ai"}
                                .
                            </p>
                        </div>
                    ) : (
                    <div className="grid gap-3 border-t border-border pt-3">
                        <Field label="Phòng ban">
                            {(attributes) => (
                                <Select
                                    {...attributes}
                                    value={draft.dept}
                                    onChange={(event) => set({ dept: event.target.value })}
                                >
                                    <option value="">Chưa có phòng ban</option>
                                    {openDepts().map((dept) => (
                                        <option key={dept}>{dept}</option>
                                    ))}
                                </Select>
                            )}
                        </Field>
                        <PickTitle
                            value={draft.title}
                            onChange={(title) => set({ title, heir: "" })}
                        />
                        {empties ? (
                            <PickHeir
                                id={id}
                                title={old.title}
                                taking={draft.title}
                                value={draft.heir}
                                onChange={(heir) => set({ heir })}
                                from={roster(amount).filter((other) => !other.off)}
                                list={list}
                            />
                        ) : (
                            retitled && (
                                <p role="status" className="text-ink-secondary">
                                    {vacancyText(old.title, id, list)}
                                </p>
                            )
                        )}
                        <PickPerson
                            label="Quản lý"
                            value={draft.manager}
                            onChange={(manager) => set({ manager })}
                            from={roster(amount).filter((other) => !other.off)}
                            blocked={(boss) => managerBlock(id, boss)}
                            clear="Bỏ quản lý"
                        />
                        <Duties
                            value={draft.roles}
                            lastAdmin={lastAdmin && old.roles.includes("TENANT_ADMIN")}
                            onChange={(next) => set({ roles: next })}
                        />
                        <Switch
                            label="Được duyệt thay người khác"
                            checked={draft.stand}
                            onChange={(event) => set({ stand: event.target.checked })}
                        />
                        {dirty && (moved || stops.length > 0) && (
                            <ul
                                role="status"
                                className="grid gap-1 rounded-control bg-info-soft px-3 py-2 text-info"
                            >
                                {moved && (
                                    <>
                                        {waiting > 0 && (
                                            <li>{waiting} đơn đang chờ giữ người duyệt cũ.</li>
                                        )}
                                        <li>
                                            Đơn gửi từ bây giờ đi theo{" "}
                                            {[
                                                draft.manager !== old.manager && "quản lý mới",
                                                draft.dept !== old.dept && "phòng ban mới",
                                            ]
                                                .filter(Boolean)
                                                .join(" và ")}
                                            .
                                        </li>
                                        {stuck.length > 0 && (
                                            <li>
                                                {stuck.length} đơn đang kẹt, lưu xong thì tìm lại
                                                người duyệt.
                                            </li>
                                        )}
                                        {draft.dept !== old.dept && leads.includes(old.dept) && (
                                            <li>
                                                Vẫn là trưởng phòng {old.dept} cho tới khi đổi ở mục
                                                Phòng ban.
                                            </li>
                                        )}
                                    </>
                                )}
                                {stops.map((deal) => (
                                    <li key={deal.id}>
                                        Sẽ thôi duyệt thay {person(deal.from).name},{" "}
                                        {deal.start} đến {deal.end}.
                                    </li>
                                ))}
                            </ul>
                        )}
                        <div className="flex flex-wrap gap-2">
                            <Button disabled={!dirty || Boolean(why)} onClick={save}>
                                Lưu
                            </Button>
                            {dirty && (
                                <Button variant="ghost" onClick={() => setDraft(now())}>
                                    Bỏ thay đổi
                                </Button>
                            )}
                        </div>
                        {saved && stuck.length > 0 && (
                            <div className="grid justify-items-start gap-2 rounded-control bg-warning-soft px-3 py-2">
                                <p>
                                    {stuck.length} đơn của {one.name} đang kẹt, nay có thể tìm lại
                                    người duyệt.
                                </p>
                                <Button
                                    size="small"
                                    onClick={() =>
                                        setResults(ops.refind(stuck.map(({ request }) => request)))
                                    }
                                >
                                    Tìm lại người duyệt
                                </Button>
                            </div>
                        )}
                    </div>
                    )}
                    <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                        {cannotLeave(one) ? (
                            <p className="text-ink-secondary">{cannotLeave(one)}</p>
                        ) : (
                            <>
                                <Button variant="outline" onClick={onLock}>
                                    {one.locked
                                        ? "Mở khóa tài khoản"
                                        : "Tạm khóa tài khoản"}
                                </Button>
                                <Button variant="destructive" onClick={onRevoke}>
                                    Nghỉ việc và bàn giao
                                </Button>
                            </>
                        )}
                    </div>
                </>
            )}
            <Dialog
                shown={Boolean(results)}
                onDismiss={() => setResults(undefined)}
                title="Tìm lại người duyệt"
                actions={(close) => <Button onClick={close}>Đã hiểu</Button>}
            >
                {results && <Results list={results} />}
            </Dialog>
        </div>
    );
}

function Assign({
    what,
    count,
    onClose,
    onDone,
}: {
    what: "dept" | "manager";
    count: number;
    onClose: () => void;
    onDone: (value: string) => void;
}) {
    const { amount } = useSketch();
    const [value, setValue] = useState("");
    return (
        <Dialog
            shown
            onDismiss={onClose}
            title={`${what === "dept" ? "Gán phòng ban" : "Gán quản lý"} cho ${count} người`}
            description="Đơn đang chờ giữ người duyệt cũ. Đơn gửi từ bây giờ đi theo cài đặt mới."
            actions={(close) => (
                <>
                    <Button variant="outline" onClick={close}>
                        Thôi
                    </Button>
                    <Button disabled={!value} onClick={() => onDone(value)}>
                        Gán cho {count} người
                    </Button>
                </>
            )}
        >
            {what === "dept" ? (
                <Field label="Phòng ban">
                    {(attributes) => (
                        <Select
                            {...attributes}
                            value={value}
                            onChange={(event) => setValue(event.target.value)}
                        >
                            <option value="">Chọn phòng ban</option>
                            {openDepts().map((dept) => (
                                <option key={dept}>{dept}</option>
                            ))}
                        </Select>
                    )}
                </Field>
            ) : (
                <PickPerson
                    label="Quản lý"
                    value={value}
                    onChange={setValue}
                    from={roster(amount).filter(({ off }) => !off)}
                />
            )}
        </Dialog>
    );
}

let count = 1;
function Add({
    onClose,
    onAdd,
}: {
    onClose: () => void;
    onAdd: (id: string) => void;
}) {
    const { amount } = useSketch();
    const [draft, setDraft] = useState({
        name: "",
        email: "",
        dept: "",
        title: "",
        manager: "",
        roles: [] as Duty[],
    });
    const [tried, setTried] = useState(false);
    const set = (change: Partial<typeof draft>) =>
        setDraft((last) => ({ ...last, ...change }));
    const email = draft.email.trim().toLowerCase();
    const twin = everyone().find((one) => one.email.toLowerCase() === email);
    const errors = {
        name: draft.name.trim() ? "" : "Nhập họ tên.",
        email: twin
            ? `Email này đã có, của ${twin.name}${twin.off ? ", đã nghỉ việc" : ""}.`
            : /^\S+@\S+\.\S+$/.test(email)
              ? ""
              : "Nhập email theo dạng ten@congty.vn.",
        title: draft.title ? "" : "Chọn chức vụ.",
    };
    const missing = [!draft.dept && "phòng ban", !draft.manager && "quản lý"].filter(Boolean);
    function add() {
        if (Object.values(errors).some(Boolean)) return setTried(true);
        const id = `moi${count++}`;
        addPerson({
            id,
            name: draft.name.trim(),
            email,
            title: draft.title,
            dept: draft.dept || null,
            manager: draft.manager || null,
            roles: draft.roles,
            added: true,
        });
        onAdd(id);
    }
    return (
        <Dialog
            shown
            onDismiss={onClose}
            title="Thêm thành viên"
            actions={(close) => (
                <>
                    <Button variant="outline" onClick={close}>
                        Thôi
                    </Button>
                    <Button onClick={add}>Thêm</Button>
                </>
            )}
        >
            <div className="grid gap-4">
                <Field label="Họ tên" required error={tried ? errors.name : ""}>
                    {(attributes) => (
                        <Input
                            {...attributes}
                            value={draft.name}
                            onChange={(event) => set({ name: event.target.value })}
                        />
                    )}
                </Field>
                <Field label="Email" required error={tried || twin ? errors.email : ""}>
                    {(attributes) => (
                        <Input
                            {...attributes}
                            type="email"
                            value={draft.email}
                            onChange={(event) => set({ email: event.target.value })}
                        />
                    )}
                </Field>
                <PickTitle
                    required
                    value={draft.title}
                    onChange={(title) => set({ title })}
                    error={tried ? errors.title : ""}
                />
                <Field label="Phòng ban">
                    {(attributes) => (
                        <Select
                            {...attributes}
                            value={draft.dept}
                            onChange={(event) => set({ dept: event.target.value })}
                        >
                            <option value="">Chưa có phòng ban</option>
                            {openDepts().map((dept) => (
                                <option key={dept}>{dept}</option>
                            ))}
                        </Select>
                    )}
                </Field>
                <PickPerson
                    label="Quản lý"
                    value={draft.manager}
                    onChange={(manager) => set({ manager })}
                    from={roster(amount).filter(({ off }) => !off)}
                    clear="Bỏ quản lý"
                />
                <Duties
                    value={draft.roles}
                    onChange={(next) => set({ roles: next })}
                />
                {missing.length > 0 && (
                    <p className="rounded-control bg-warning-soft px-3 py-2 text-sm">
                        Chưa có {missing.join(" và ")}: vẫn thêm được, nhưng người này chưa gửi
                        được đơn cần quản lý duyệt.
                    </p>
                )}
            </div>
        </Dialog>
    );
}
