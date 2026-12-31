import { useEffect, useState, type ReactNode } from "react";
import {
    Link,
    Navigate,
    NavLink,
    Route,
    Routes,
    useLocation,
    useNavigate,
} from "react-router";
import {
    Bell,
    Building2,
    CalendarClock,
    CalendarDays,
    Eye,
    FileSearch,
    FileCheck,
    Files,
    Gauge,
    GitFork,
    Handshake,
    History,
    LogIn,
    Menu,
    PencilRuler,
    Send,
    SquarePlus,
    Users,
    Workflow,
    type LucideIcon,
} from "lucide-react";
import { Select } from "@/components/ui/form";
import { Dialog, DropdownMenu } from "@/components/ui/overlay";
import { cn } from "@/lib/utils";
import TypeTrialPage from "../type-trial/TypeTrialPage";
import { Avatar, Blank, root, SketchContext, useSketch, type Amount } from "./bits";
import type { Unsent } from "./context";
import { CreateForm, CreateList } from "./Create";
import { company, firstDrafts, me, person, type Request } from "./data";
import { Delegate } from "./Delegate";
import { ForInfo } from "./ForInfo";
import { askText, firstDelegations } from "./delegations";
import { approves, askedOfMe } from "./typebook";
import { Inbox } from "./Inbox";
import { changed, record } from "./journal";
import { Journal } from "./JournalPage";
import { Journey } from "./Journey";
import { Members } from "./Members";
import { Mine } from "./Mine";
import { NoticeBell, Notices } from "./NoticePage";
import { useNotices } from "./notices";
import { Ops } from "./Ops";
import { Policy } from "./Policy";
import { SignIn } from "./SignIn";
import { Spend } from "./Spend";
import { Team } from "./Team";
import { Timesheet } from "./Timesheet";
import { TypesPage } from "./TypesPage";
import { Account } from "./Account";
import {
    heads,
    isAdmin,
    isHr,
    isOverseer,
    keyPeople,
    leadsOf,
    openDepts,
    seesJournal,
    seesPolicy,
    setMe,
    signatures as firstSignatures,
} from "./people";
import { seesSpend, tellKey, useRequests } from "./store";

/**
 * Bản phác thảo toàn bộ JinFlow, chỉ có trong development, dữ liệu giả.
 * Bỏ bản phác thảo: xóa thư mục này, route trong App.tsx và liên kết trong Showcase.tsx.
 */
type Item = {
    to: string;
    label: string;
    /** Tên ngắn trên thanh phác thảo. */
    short?: string;
    icon: LucideIcon;
    /** Ai thấy mục này. Trống là mọi người. */
    only?: (id: string) => boolean;
    /** Dành cho ai, viết khi người khác mở thẳng địa chỉ. */
    who?: string;
};
const admin = { only: isAdmin, who: "quản trị hệ thống" };
/** Mở từ menu tài khoản, vì chỉ người có việc duyệt mới cần và lâu lâu mới dùng. */
const standing: Item = {
    to: "uy-quyen",
    label: "Nhờ duyệt thay",
    short: "Duyệt thay",
    icon: Handshake,
    only: (id) =>
        approves(id) || firstDelegations.some(({ from }) => from === id),
    who: "người có việc duyệt",
};
const menu: { label: string; items: Item[] }[] = [
    {
        label: "Của tôi",
        items: [
            { to: "viec", label: "Việc cần xử lý", short: "Cần xử lý", icon: FileCheck },
            { to: "don-cua-toi", label: "Đơn của tôi", icon: Send },
            { to: "tao-don", label: "Tạo đơn", icon: SquarePlus },
            {
                to: "don-cua-phong",
                label: "Đơn phòng tôi",
                short: "Đơn phòng",
                icon: Files,
                // Ban Giám đốc đã có mục Đơn toàn công ty.
                only: (id) => leadsOf(id).length > 0 && !isOverseer(id),
                who: "trưởng phòng",
            },
            {
                to: "don-toan-cong-ty",
                label: "Đơn toàn công ty",
                short: "Toàn công ty",
                icon: Building2,
                only: isOverseer,
                who: "người được giao xem toàn công ty",
            },
            {
                to: "tra-cuu",
                label: "Tra cứu đơn chi tiền",
                short: "Đơn chi tiền",
                icon: FileSearch,
                only: seesSpend,
                who: "kế toán và người được giao xem toàn công ty",
            },
            {
                to: "bang-cong",
                label: "Nghỉ và làm thêm",
                short: "Bảng nghỉ",
                icon: CalendarClock,
                only: isHr,
                who: "Nhân sự",
            },
            {
                to: "de-biet",
                label: "Đơn được báo tin",
                short: "Báo tin",
                icon: Eye,
            },
        ],
    },
    {
        label: "Quản trị",
        items: [
            { to: "van-hanh", label: "Gỡ đơn kẹt", icon: Gauge, ...admin },
            { to: "thanh-vien", label: "Thành viên", icon: Users, ...admin },
            { to: "loai-don", label: "Loại đơn", icon: PencilRuler, ...admin },
            {
                to: "chinh-sach-nghi",
                label: "Phép năm và lịch",
                short: "Phép năm",
                icon: CalendarDays,
                only: seesPolicy,
                who: "Nhân sự và quản trị hệ thống",
            },
            {
                to: "nhat-ky",
                label: "Nhật ký",
                icon: History,
                only: seesJournal,
                who: "quản trị hệ thống và người kiểm soát",
            },
        ],
    },
];
const pages = [...menu.flatMap((group) => group.items), standing];
/** Mọi trang đã vẽ, gom lên một thanh để mở từ bất kỳ trang nào. Thông báo và Tài khoản mở từ đầu trang. */
const drawn: Item[] = [
    { to: "tron-luong", label: "Trọn luồng", icon: Workflow },
    ...pages,
    { to: "dang-nhap", label: "Đăng nhập", icon: LogIn },
];
const allowed = (list: Item[]) => list.filter(({ only }) => !only || only(me));
/** Xem với vai: những người chính trong dữ liệu giả và mọi trưởng phòng hiện tại. */
const viewers = () =>
    [
        ...new Set([
            ...keyPeople.map(({ id }) => id),
            ...openDepts().flatMap((dept) => heads[dept] ?? []),
        ]),
    ].filter((id) => !person(id).off && !person(id).locked);

export default function SketchApp() {
    const [amount, setAmount] = useState<Amount>("normal");
    /** Thông báo của lần bấm gần nhất. */
    const [said, setSaid] = useState<{ text: string }>();

    const [signatures, setSignatures] = useState(firstSignatures);
    const [sent, setSent] = useState<Request[]>([]);
    const [patches, setPatches] = useState<Record<number, Partial<Request>>>(
        {},
    );
    const [drafts, setDrafts] = useState<Unsent[]>(firstDrafts);
    const [delegations, setDelegations] = useState(firstDelegations);
    /** Đơn quản trị khác đã nhắc sáng nay. */
    const [nudged, setNudged] = useState<Record<number, string>>({ 134: "08:05" });
    /** Thông báo, đơn được báo tin đã xem và loại tin đã tắt. Khóa có mã người ở đầu. */
    const [seen, setSeen] = useState(["phong:tin-84", "phong:tin-85", "phong:tin-94"]);
    const [muted, setMuted] = useState<string[]>([]);
    const [, setCount] = useState(0);
    const [more, setMore] = useState(false);
    const { pathname } = useLocation();
    const navigate = useNavigate();
    useEffect(() => {
        window.scrollTo(0, 0);
    }, [pathname]);
    useEffect(() => {
        if (!said) return;
        const timer = setTimeout(() => setSaid(undefined), 3000);
        return () => clearTimeout(timer);
    }, [said]);
    /** Đang mở một đơn: điện thoại nhường chỗ của menu dưới cho hàng nút. */
    const reading = /\/(viec|don-cua-toi|de-biet|don-cua-phong|don-toan-cong-ty|tra-cuu)\/\d+/.test(pathname);
    const say = (what?: string) =>
        setSaid({ text: what ?? "Đã xong" });
    /** Phần của người đang dùng, bỏ mã người ở đầu. */
    const own = (list: string[]) =>
        list
            .filter((one) => one.startsWith(`${me}:`))
            .map((one) => one.slice(me.length + 1));
    /** Đổi người đang dùng, mọi trang dựng lại từ đầu. */
    const viewAs = (id: string) => {
        setMe(id);
        setCount((last) => last + 1);
        setMore(false);
        void navigate(`${root}/viec`);
        say(`Đang xem với vai ${person(id).name}`);
    };
    /** Trang dành riêng cho một số người. */
    const guard = (to: string, page: ReactNode) => {
        const { only, who, label, icon } = pages.find((one) => one.to === to)!;
        return !only || only(me) ? (
            page
        ) : (
            <Blank
                icon={icon}
                color="slate"
                title={`Bạn không mở được ${label}`}
                description={`Trang này dành cho ${who}.`}
            />
        );
    };
    return (
        <SketchContext
            value={{
                amount,
                viewer: me,
                clock: "08:30 28/12",
                unsaved: say,
                touch: (what) => {
                    setCount((last) => last + 1);
                    if (what) say(what);
                },
                nudged,
                nudge: (nos) =>
                    setNudged((last) => ({
                        ...last,
                        ...Object.fromEntries(nos.map((no) => [no, "08:30"])),
                    })),
                changeDelegations: (ids, change) =>
                    setDelegations((last) =>
                        last.map((one) =>
                            ids.includes(one.id) ? { ...one, ...change } : one,
                        ),
                    ),

                sent,
                submit: (request) => {
                    setSent((last) => [
                        request,
                        ...last.filter(({ no }) => no !== request.no),
                    ]);
                    setPatches(({ [request.no]: _, ...rest }) => rest);
                    say(`Đã gửi đơn #${request.no}`);
                },
                patches,
                patch: (no, change, what) => {
                    setPatches((last) => ({
                        ...last,
                        [no]: { ...last[no], ...change },
                    }));
                    if (what) say(what);
                },
                seen: own(seen),
                see: (keys) =>
                    setSeen((last) => [
                        ...new Set([...last, ...keys.map((key) => `${me}:${key}`)]),
                    ]),
                muted: own(muted),
                mute: (kind, off) =>
                    setMuted((last) => [
                        ...last.filter((one) => one !== `${me}:${kind}`),
                        ...(off ? [`${me}:${kind}`] : []),
                    ]),
                drafts: drafts.filter(({ owner = "phong" }) => owner === me),
                saveDraft: (draft) =>
                    setDrafts((last) => [
                        { ...draft, owner: me },
                        ...last.filter(({ id }) => id !== draft.id),
                    ]),
                dropDraft: (id) =>
                    setDrafts((last) => last.filter((one) => one.id !== id)),
                delegations,
                delegate: (one) => {
                    setDelegations((last) => [one, ...last]);
                    record("DELEGATION_CREATED", person(one.to).name, {
                        changes: changed([
                            ["Thời gian", "", `${one.start} đến ${one.end}`],
                            ["Loại đơn", "", one.types.join(", ") || "Mọi loại đơn"],
                        ]),
                    });
                    say(
                        `Đã báo ${person(one.to).name}: ${person(me).name} nhờ duyệt thay. ${askText(one)}`,
                    );
                },
                stopDelegation: (id) => {
                    const one = delegations.find((deal) => deal.id === id);
                    if (one) record("DELEGATION_REVOKED", person(one.to).name);
                    setDelegations((last) =>
                        last.map((one) =>
                            one.id === id ? { ...one, stopped: true } : one,
                        ),
                    );
                    say("Đã thôi nhờ duyệt thay");
                },
                signatures,
                signAs: (image) =>
                    setSignatures(({ [me]: _, ...rest }) =>
                        image ? { ...rest, [me]: image } : rest,
                    ),
            }}
        >
            {pathname.endsWith("/dang-nhap") ? (
                <SignIn />
            ) : (
            <div
                className={cn(
                    // Đầu trang cao thêm một hàng cho thanh phác thảo.
                    "shell-grid shell:[--header-height:6.5rem]",
                    reading && "[--bottom-height:0rem]",
                )}
            >
                <header className="shell-header col-span-full h-(--header-height) border-b border-border bg-surface">
                    <div className="flex h-15 items-center gap-3 px-(--page-pad)">
                        <Link
                            to={`${root}/viec`}
                            className="inline-flex min-h-11 items-center gap-3 text-lg font-bold tracking-tight"
                        >
                            <span className="grid size-9 place-items-center rounded-panel bg-brand text-primary-foreground">
                                <GitFork
                                    aria-hidden
                                    className="size-[19px]"
                                    strokeWidth={2.35}
                                />
                            </span>
                            <span className="sr-only shell:not-sr-only">
                                JinFlow
                            </span>
                        </Link>
                        <span className="hidden min-w-0 truncate text-sm text-ink-secondary split:inline">
                            {company}
                        </span>
                        <div className="ms-auto shell:hidden">
                            <AmountSelect value={amount} onChange={setAmount} />
                        </div>
                        <NoticeBell />
                        <div className="flex items-center gap-1 text-sm font-semibold">
                            <span className="hidden split:inline">
                                {person(me).name}
                            </span>
                            <DropdownMenu
                                label={`Tài khoản: ${person(me).name}`}
                                icon={<Avatar id={me} />}
                                actions={[
                                    {
                                        label: "Tài khoản của tôi",
                                        run: () =>
                                            void navigate(`${root}/tai-khoan`),
                                    },
                                    ...(standing.only!(me)
                                        ? [
                                              {
                                                  label: standing.label,
                                                  run: () =>
                                                      void navigate(
                                                          `${root}/${standing.to}`,
                                                      ),
                                              },
                                          ]
                                        : []),
                                    {
                                        label: "Đăng xuất",
                                        run: () =>
                                            void navigate(`${root}/dang-nhap`),
                                    },
                                ]}
                            />
                        </div>
                    </div>
                    <SketchBar amount={amount} onAmount={setAmount} onViewer={viewAs} />
                </header>
                <aside className="hidden border-e border-border bg-surface shell:block">
                    <nav
                        aria-label="Điều hướng"
                        className="shell-rail space-y-4 px-3 py-4"
                    >
                        <MenuGroups />
                    </nav>
                </aside>
                <main className="shell-main px-(--page-pad) pt-7 shell:pt-8">
                    <div key={me} className="mx-auto max-w-(--page-width)">
                        <Routes>
                            <Route path="viec/:no?" element={<Inbox />} />
                            <Route path="don-cua-toi/:no?" element={<Mine />} />
                            <Route path="tai-khoan" element={<Account />} />
                            <Route path="uy-quyen" element={guard("uy-quyen", <Delegate />)} />
                            <Route path="tron-luong" element={<Journey />} />
                            <Route path="tao-don" element={<CreateList />} />
                            <Route
                                path="tao-don/:typeId"
                                element={<CreateForm key={pathname} />}
                            />
                            <Route
                                path="loai-don/tao"
                                element={guard("loai-don", <TypeTrialPage />)}
                            />
                            <Route
                                path="loai-don/sua/:typeId"
                                element={guard("loai-don", <TypeTrialPage />)}
                            />
                            <Route path="van-hanh" element={guard("van-hanh", <Ops />)} />
                            <Route path="thanh-vien" element={guard("thanh-vien", <Members />)} />
                            <Route path="loai-don" element={guard("loai-don", <TypesPage />)} />
                            <Route
                                path="don-cua-phong/:no?"
                                element={guard("don-cua-phong", <Team />)}
                            />
                            <Route
                                path="don-toan-cong-ty/:no?"
                                element={guard("don-toan-cong-ty", <Team all />)}
                            />
                            <Route
                                path="tra-cuu/:no?"
                                element={guard("tra-cuu", <Spend />)}
                            />
                            <Route
                                path="bang-cong"
                                element={guard("bang-cong", <Timesheet />)}
                            />
                            <Route path="de-biet/:no?" element={<ForInfo />} />
                            <Route
                                path="chinh-sach-nghi"
                                element={guard("chinh-sach-nghi", <Policy />)}
                            />
                            <Route path="nhat-ky" element={guard("nhat-ky", <Journal />)} />
                            <Route path="thong-bao" element={<Notices />} />
                            <Route
                                path="*"
                                element={
                                    <Navigate to={`${root}/viec`} replace />
                                }
                            />
                        </Routes>
                    </div>
                </main>
                <nav
                    aria-label="Điều hướng chính trên điện thoại"
                    className={cn(
                        "mobile-nav fixed inset-x-0 bottom-0 border-t border-border bg-surface shell:hidden",
                        reading ? "hidden" : "flex",
                    )}
                >
                    <PhoneLinks />
                    <Phone
                        icon={Menu}
                        label="Thêm"
                        count={0}
                        onClick={() => setMore(true)}
                    />
                </nav>
                <Dialog
                    sheet
                    title="Tất cả các mục"
                    shown={more}
                    onDismiss={() => setMore(false)}
                >
                    {() => (
                        <div className="space-y-4">
                            <ViewerSelect onChange={viewAs} />
                            <div className="space-y-4" onClick={() => setMore(false)}>
                                <MenuGroups />
                                <MenuGroups
                                    groups={[
                                        {
                                            label: "Bản phác thảo",
                                            items: drawn.filter((one) => !pages.includes(one)),
                                        },
                                    ]}
                                />
                            </div>
                        </div>
                    )}
                </Dialog>
                {/* Đặt ở trên để không che nút chính ở dưới. */}
                <p
                    role="status"
                    className="pointer-events-none fixed inset-x-0 top-[calc(var(--header-height)+0.5rem)] z-(--layer-toast) text-center"
                >
                    {said && (
                        <span className="inline-block rounded-panel bg-ink px-4 py-2.5 text-sm font-semibold text-surface shadow-layer">
                            {said.text}
                        </span>
                    )}
                </p>
            </div>
            )}
        </SketchContext>
    );
}

/** Thanh của bản phác thảo: mọi trang đã vẽ và lượng dữ liệu giả. Điện thoại xem trong mục Thêm. */
function SketchBar({
    amount,
    onAmount,
    onViewer,
}: {
    amount: Amount;
    onAmount: (amount: Amount) => void;
    onViewer: (id: string) => void;
}) {
    return (
        <div className="hidden h-11 items-center gap-2 border-t border-border bg-surface-muted px-(--page-pad) text-sm shell:flex">
            <nav
                aria-label="Các trang phác thảo"
                className="flex min-w-0 flex-1 gap-0.5 overflow-x-auto p-1 [scrollbar-width:none]"
            >
                {allowed(drawn).map(({ to, label, short = label, icon: Icon }) => (
                    <NavLink
                        key={to}
                        to={`${root}/${to}`}
                        className="flex min-h-8 shrink-0 items-center gap-1.5 rounded-control px-1.5 font-semibold whitespace-nowrap text-ink-secondary hover:bg-surface aria-[current=page]:bg-selected aria-[current=page]:text-selected-ink"
                    >
                        <Icon
                            aria-hidden
                            className="hidden size-4 shrink-0 min-[110rem]:block"
                        />
                        {short}
                    </NavLink>
                ))}
            </nav>
            <ViewerSelect onChange={onViewer} />
            <AmountSelect value={amount} onChange={onAmount} />
        </div>
    );
}

/** Xem bản phác thảo với vai của người khác. */
const ViewerSelect = ({ onChange }: { onChange: (id: string) => void }) => (
    <label className="flex shrink-0 items-center gap-2 text-xs text-ink-secondary">
        <span className="shell:sr-only">Xem với vai</span>
        <Select
            aria-label="Xem với vai"
            title="Xem với vai"
            className="min-w-0 flex-1 px-1 text-xs shell:min-h-8 shell:w-36 shell:py-0"
            value={me}
            onChange={(event) => onChange(event.target.value)}
        >
            {viewers().map((id) => (
                <option key={id} value={id}>
                    {person(id).name}, {person(id).title}
                </option>
            ))}
        </Select>
    </label>
);

function AmountSelect({
    value,
    onChange,
}: {
    value: Amount;
    onChange: (amount: Amount) => void;
}) {
    return (
        <label className="flex shrink-0 items-center gap-1 text-xs text-ink-secondary">
            <Select
                aria-label="Lượng dữ liệu giả"
                className="min-h-9 w-auto px-1 text-xs shell:min-h-8 shell:py-0"
                value={value}
                onChange={(event) => onChange(event.target.value as Amount)}
            >
                <option value="normal">Bình thường</option>
                <option value="empty">Trống</option>
                <option value="many">Nhiều dữ liệu</option>
            </Select>
        </label>
    );
}

function MenuGroups({ groups = menu }: { groups?: typeof menu }) {
    const { seen } = useSketch();
    const { inbox, told } = useRequests();
    const counts: Record<string, number> = {
        viec: inbox.length + askedOfMe().length,
        "de-biet": told.filter((one) => !seen.includes(tellKey(one))).length,
    };
    return groups
        .map((group) => ({ ...group, items: allowed(group.items) }))
        .filter(({ items }) => items.length)
        .map((group) => (
        <div key={group.label}>
            <p className="mb-1 px-3 text-xs font-semibold text-ink-muted">
                {group.label}
            </p>
            <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
                {group.items.map(({ to, label, icon: Icon }) => (
                    <li key={to}>
                        <NavLink
                            to={`${root}/${to}`}
                            className="flex min-h-11 items-center gap-2.5 rounded-control px-3 py-1.5 text-sm font-semibold text-ink-secondary hover:bg-surface-muted aria-[current=page]:bg-selected aria-[current=page]:text-selected-ink shell:min-h-10"
                        >
                            <Icon aria-hidden className="size-5 shrink-0" />
                            <span className="min-w-0 flex-1 truncate">{label}</span>
                            {counts[to] ? <Count value={counts[to]} /> : null}
                        </NavLink>
                    </li>
                ))}
            </ul>
        </div>
    ));
}

const Count = ({ value }: { value: number }) => (
    <span className="rounded-full bg-primary px-1.5 text-xs leading-5 font-semibold text-primary-foreground">
        {value}
    </span>
);

function Phone({
    icon: Icon,
    label,
    count,
    to,
    onClick,
}: {
    icon: LucideIcon;
    label: string;
    count: number;
    to?: string;
    onClick?: () => void;
}) {
    const look =
        "relative m-1 flex min-h-13 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-control text-xs font-semibold text-ink-secondary aria-[current=page]:bg-selected aria-[current=page]:text-selected-ink";
    const inside: ReactNode = (
        <>
            <Icon aria-hidden className="size-5" />
            {label}
            {count > 0 && (
                <span className="absolute start-1/2 top-0.5 ms-2">
                    <Count value={count} />
                </span>
            )}
        </>
    );
    return to ? (
        <NavLink to={to} className={look}>
            {inside}
        </NavLink>
    ) : (
        <button type="button" className={look} onClick={onClick}>
            {inside}
        </button>
    );
}

/** Bốn mục đầu của menu dưới trên điện thoại. */
function PhoneLinks() {
    const { inbox } = useRequests();
    const { fresh } = useNotices();
    return [
        {
            to: "viec",
            label: "Cần xử lý",
            icon: FileCheck,
            count: inbox.length + askedOfMe().length,
        },
        { to: "don-cua-toi", label: "Đơn của tôi", icon: Send, count: 0 },
        { to: "tao-don", label: "Tạo đơn", icon: SquarePlus, count: 0 },
        { to: "thong-bao", label: "Thông báo", icon: Bell, count: fresh.length },
    ].map(({ to, ...one }) => <Phone key={to} {...one} to={`${root}/${to}`} />);
}
