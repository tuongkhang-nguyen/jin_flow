import { useRef, useState } from "react";
import {
    Link,
    useBlocker,
    useNavigate,
    useParams,
    useSearchParams,
} from "react-router";
import { FilePlus2 } from "lucide-react";
import { Breadcrumb, PageHeader } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { Segments } from "@/components/ui/display";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { fold } from "@/lib/text";
import type { Typed } from "../requests/forms";
import { resend } from "./act";
import { Blank, root, useSketch } from "./bits";
import {
    codeOf,
    findType,
    formOf,
    me,
    money,
    often,
    person,
    editable,
    sheetOf,
    typeOf,
    types,
    typesFor,
    type RequestType,
} from "./data";
import { Filling, requestFrom } from "./filling";
import { TypeTile } from "./palette";
import { behalfPeople } from "./people";
import { advanceLabel, spentLabel } from "./documents";
import {
    accountLabel,
    advances,
    answer,
    presets,
    reuse,
    rowsIn,
    shownIn,
} from "./sheet";
import { firstNew, useRequests } from "./store";


export function CreateList() {
    const { amount } = useSketch();
    const [search, setSearch] = useState("");
    const dept = person(me).dept ?? "";
    const all = typesFor(amount).filter(
        ({ state, audience }) =>
            state === "live" && (!audience || audience.includes(dept)),
    );
    const found = all.filter(({ name, category, description }) =>
        fold(`${name} ${category} ${description}`).includes(
            fold(search.trim()),
        ),
    );
    const groups = [...new Set(found.map(({ category }) => category))];
    return (
        <>
            <PageHeader
                title="Tạo đơn"
                description="Bạn cần việc gì? Chọn loại đơn, điền rồi gửi."
            />
            {!all.length ? (
                <Blank
                    icon={FilePlus2}
                    color="indigo"
                    title="Chưa có loại đơn nào"
                    description="Quản trị cần phát hành ít nhất một loại đơn thì bạn mới gửi được."
                />
            ) : (
                <div className="grid gap-5">
                    <Input
                        type="search"
                        aria-label="Tìm loại đơn"
                        className="max-w-xl"
                        placeholder="Tìm, ví dụ: nghỉ phép, mua hàng, cong tac"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                    />
                    {!search.trim() && amount !== "empty" && <Recent />}
                    {!search.trim() && (
                        <Group
                            title="Bạn hay gửi"
                            list={often.flatMap((id) =>
                                all.filter((type) => type.id === id),
                            )}
                        />
                    )}
                    {groups.map((group) => (
                        <Group
                            key={group}
                            title={group}
                            list={found.filter(
                                ({ category }) => category === group,
                            )}
                        />
                    ))}
                    {!found.length && (
                        <EmptyState
                            title="Không có loại đơn nào khớp"
                            description="Thử từ ngắn hơn, không cần gõ dấu."
                        />
                    )}
                </div>
            )}
        </>
    );
}

function Group({ title, list }: { title: string; list: RequestType[] }) {
    return (
        <section>
            <h2 className="mb-2 text-section font-semibold">{title}</h2>
            <ul className="grid gap-2 sm:grid-cols-2 split:grid-cols-3">
                {list.map(({ id, name, category, description, icon, color }) => (
                    <li key={id}>
                        <Link
                            to={`${root}/tao-don/${id}`}
                            className="flex h-full items-start gap-3 rounded-panel border border-border bg-surface p-3 text-sm hover:border-primary"
                        >
                            <TypeTile
                                icon={icon}
                                color={color}
                                category={category}
                            />
                            <span className="grid min-w-0 gap-0.5">
                                <span className="font-semibold">{name}</span>
                                <span className="text-ink-secondary">
                                    {description}
                                </span>
                            </span>
                        </Link>
                    </li>
                ))}
            </ul>
        </section>
    );
}

/** Ba đơn gần nhất của chính tôi, để chép nội dung sang đơn mới. */
function Recent() {
    const { mine } = useRequests();
    const list = mine
        .filter(
            ({ by, filedBy, change, type }) =>
                by === me &&
                !filedBy &&
                !change &&
                typeOf(type).state === "live",
        )
        .sort((a, b) => b.no - a.no)
        .slice(0, 3);
    if (!list.length) return null;
    return (
        <section>
            <h2 className="mb-2 text-section font-semibold">
                Dùng lại đơn gần đây
            </h2>
            <ul className="grid gap-2 sm:grid-cols-2 split:grid-cols-3">
                {list.map(({ no, type, brief, amount }) => {
                    const found = typeOf(type);
                    return (
                        <li key={no}>
                            <Link
                                to={`${root}/tao-don/${found.id}?tu=${no}`}
                                className="flex h-full items-start gap-3 rounded-panel border border-border bg-surface p-3 text-sm hover:border-primary"
                            >
                                <TypeTile
                                    icon={found.icon}
                                    color={found.color}
                                    category={found.category}
                                />
                                <span className="grid min-w-0 gap-0.5">
                                    <span className="font-semibold">
                                        {type} #{no}
                                    </span>
                                    <span className="break-words text-ink-secondary">
                                        {amount ? `${money(amount)} · ` : ""}
                                        {brief}
                                    </span>
                                </span>
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

/** Loại đơn đã ngừng hoặc chưa phát hành thì không tạo đơn mới được. Đơn bị trả lại vẫn sửa được. */
export function CreateForm() {
    const { typeId = "" } = useParams();
    const [query] = useSearchParams();
    const type = findType(typeId);
    if (type && type.state !== "live" && !query.has("sua"))
        return (
            <>
                <Breadcrumb
                    parent={{ to: `${root}/tao-don`, label: "Tạo đơn" }}
                    current={type.name}
                />
                <Blank
                    icon={FilePlus2}
                    color="slate"
                    title={
                        type.state === "stopped"
                            ? `${type.name} đã ngừng dùng`
                            : `${type.name} chưa được phát hành`
                    }
                    description="Hiện không tạo đơn mới được. Chọn loại đơn khác, hoặc hỏi quản trị."
                />
            </>
        );
    return <OneForm />;
}

function OneForm() {
    const { typeId = "" } = useParams();
    const { unsaved, patch, drafts, saveDraft, dropDraft, sent, submit } =
        useSketch();
    const { mine } = useRequests();
    const navigate = useNavigate();
    const [query] = useSearchParams();
    const numbered = (key: string) =>
        mine.find(({ no }) => String(no) === query.get(key));
    /** Đơn bị trả lại đang sửa, hoặc đơn cũ được chép sang. */
    const [old] = useState(() => numbered("sua"));
    /** Đơn bị trả lại vẫn theo bản loại đơn lúc gửi. */
    const type = old ? formOf(old) : (findType(typeId) ?? types[0]!);
    const [copied] = useState(() => {
        const from = numbered("tu");
        return from?.by === me
            ? { no: from.no, ...reuse(type.fields, sheetOf(from).typed) }
            : undefined;
    });
    /** Quyết toán mở từ đơn tạm ứng: điền sẵn đơn, tên các khoản và tài khoản. */
    const [settling] = useState((): Typed | undefined => {
        const from = numbered("ung");
        const debt = advances.find(({ no }) => no === from?.no);
        if (!from || !debt || debt.by !== me) return;
        const { fields, typed: known } = sheetOf(from);
        return answer(type.fields, {
            [advanceLabel]: debt.text,
            [spentLabel]: rowsIn(fields, known, "Các khoản dự kiến chi").map(
                ([item = ""]) => ["", item, "", ""],
            ),
            [accountLabel]: shownIn(fields, known, accountLabel),
        });
    });
    const [draft] = useState(() =>
        drafts.find(({ id }) => String(id) === query.get("nhap")),
    );
    const [draftId, setDraftId] = useState(draft?.id);
    const [typed, setTyped] = useState<Typed>(
        () =>
            draft?.typed ??
            (old
                ? (old.editing ?? editable(sheetOf(old).typed))
                : { ...presets(type.fields), ...copied?.typed, ...settling }),
    );
    const [by, setBy] = useState(draft?.by ?? old?.by ?? me);
    const [dirty, setDirty] = useState(false);
    /** Đã lưu nháp, và từ đó chưa sửa thêm. */
    const [kept, setKept] = useState(false);
    /** Vừa gửi hoặc vừa lưu xong nên được rời trang mà không hỏi. */
    const free = useRef(false);
    const blocker = useBlocker(
        ({ currentLocation, nextLocation }) =>
            dirty &&
            !free.current &&
            currentLocation.pathname !== nextLocation.pathname,
    );
    const back = old?.steps.find(({ state }) => state === "returned");
    const others = behalfPeople(type.behalf);
    const filedBy = old ? old.filedBy : by === me ? undefined : me;

    function choose(next: string) {
        setBy(next);
        setDirty(true);
        // Tài khoản nhận tiền điền sẵn là của người cũ.
        const account = type.fields.find(
            ({ label, preset }) => label === accountLabel && preset,
        );
        if (account)
            setTyped((last) => ({
                ...last,
                [account.id]: next === me ? account.preset! : "",
            }));
    }
    function save() {
        // Đơn bị trả lại giữ nguyên số đơn, nên lưu ngay vào đơn đó.
        if (old) {
            patch(old.no, { editing: typed }, "Đã lưu phần đang sửa");
            return setDirty(false);
        }
        const id = draftId ?? Date.now();
        setDraftId(id);
        saveDraft({ id, typeId: type.id, by, saved: "08:30 28/12", typed });
        setDirty(false);
        setKept(true);
        unsaved("Đã lưu nháp");
    }

    return (
        <>
            <Breadcrumb
                parent={{ to: `${root}/tao-don`, label: "Tạo đơn" }}
                current={old ? `Sửa ${type.name} #${old.no}` : type.name}
            />
            <div className="mb-3 flex flex-wrap items-center gap-3">
                <TypeTile
                    icon={type.icon}
                    color={type.color}
                    category={type.category}
                />
                <div className="min-w-0 flex-1 basis-60">
                    <h1 className="text-section font-semibold break-words">
                        {type.name}
                    </h1>
                    <p className="text-sm text-ink-secondary">
                        {type.description}
                    </p>
                </div>
                {!old && others.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                        <Segments
                            label="Đơn này của ai"
                            value={by === me ? "me" : "other"}
                            options={[
                                { value: "me", label: "Đơn của tôi" },
                                { value: "other", label: "Nộp hộ người khác" },
                            ]}
                            onChange={(value) =>
                                choose(value === "me" ? me : others[0]!.id)
                            }
                        />
                        {by !== me && (
                            <Select
                                aria-label="Nộp hộ ai"
                                className="w-auto max-w-full"
                                value={by}
                                onChange={(event) => choose(event.target.value)}
                            >
                                {others.map(({ id, name }) => (
                                    <option key={id} value={id}>
                                        {name}
                                    </option>
                                ))}
                            </Select>
                        )}
                    </div>
                )}
            </div>
            <div className="mb-3 grid gap-3 empty:hidden">
                {back && (
                    <Alert
                        tone="warning"
                        title={`${person(back.who).name} cần bạn sửa`}
                    >
                        {back.note}
                    </Alert>
                )}
                {copied && (
                    <Alert title={`Đã chép nội dung từ đơn #${copied.no}`}>
                        {copied.left.length
                            ? `Đã để trống để bạn điền lại: ${copied.left.join(", ")}.`
                            : "Xem lại trước khi gửi."}
                    </Alert>
                )}
                {by !== me && !old && (
                    <Alert title={`Bạn đang nộp hộ ${person(by).name}`}>
                        Người này sẽ thấy đơn trong Đơn của tôi và rút được đơn.
                        Bạn không tự duyệt đơn mình nộp hộ.
                    </Alert>
                )}
            </div>
            <Filling
                type={type}
                by={by}
                filedBy={filedBy}
                typed={typed}
                onTyped={(change) => {
                    setDirty(true);
                    setTyped((last) => ({ ...last, ...change }));
                }}
                old={old}
                code={old && codeOf(old)}
                sendLabel={old ? "Gửi lại" : "Gửi đơn"}
                saved={
                    kept &&
                    !dirty && (
                        <>
                            Đã lưu nháp.{" "}
                            <Link
                                to={`${root}/don-cua-toi?nhap`}
                                className="font-semibold text-info underline"
                            >
                                Xem nháp
                            </Link>
                        </>
                    )
                }
                onSave={save}
                onSend={(steps) => {
                    const no = old?.no ?? firstNew + sent.length;
                    free.current = true;
                    if (draftId) dropDraft(draftId);
                    const next = requestFrom({
                        no,
                        type,
                        by,
                        filedBy,
                        typed,
                        steps,
                        when: "08:30 28/12",
                    });
                    submit(old ? resend(old, next) : next);
                    void navigate(`${root}/don-cua-toi/${no}`);
                }}
            />
            <Dialog
                shown={blocker.state === "blocked"}
                onDismiss={() => blocker.reset?.()}
                title="Bạn đang điền dở"
                description="Lưu nháp để điền tiếp sau, hoặc bỏ những gì vừa điền."
                actions={() => (
                    <>
                        <Button
                            variant="ghost"
                            onClick={() => blocker.proceed?.()}
                        >
                            Bỏ
                        </Button>
                        <Button
                            variant="outline"
                            onClick={() => blocker.reset?.()}
                        >
                            Ở lại
                        </Button>
                        <Button
                            onClick={() => {
                                save();
                                blocker.proceed?.();
                            }}
                        >
                            Lưu nháp
                        </Button>
                    </>
                )}
            />
        </>
    );
}
