// Chức vụ: danh sách dùng chung, ô chọn, và chọn người giữ thay khi một chức vụ sắp trống.
import { useId, useState } from "react";
import { Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/display";
import { Checkbox, Field, Input } from "@/components/ui/form";
import { ConfirmationDialog, Dialog } from "@/components/ui/overlay";
import { fold } from "@/lib/text";
import { useSketch } from "./context";
import { draftOf, moreTypes, replaceType, types, typesFor } from "./data";
import { moneyRole } from "./flow";
import { changed, record } from "./journal";
import {
    crowd,
    holdersOf,
    people,
    person,
    roster,
    selfBlock,
    titles,
    type Person,
    type Title,
} from "./people";
import { PickPerson } from "./picker";
import { AdminList, matches, useQuery, type Column } from "./table";
import { retitleIn, usesOfTitle } from "./typebook";

/* ---------- Ô chọn ---------- */

const most = 30;
export function PickTitle({
    value,
    onChange,
    required,
    error,
}: {
    value: string;
    onChange: (name: string) => void;
    required?: boolean;
    error?: string;
}) {
    const id = useId();
    const [open, setOpen] = useState(false);
    const [text, setText] = useState("");
    if (value && !open)
        return (
            <div className="grid gap-1 text-sm">
                <span className="font-semibold">Chức vụ</span>
                <div className="flex min-h-11 items-center gap-2 rounded-control border border-control bg-surface py-1 ps-3 pe-2">
                    <span className="min-w-0 flex-1 break-words">{value}</span>
                    <Button
                        variant="ghost"
                        size="small"
                        aria-label="Đổi: Chức vụ"
                        onClick={() => {
                            setText("");
                            setOpen(true);
                        }}
                    >
                        Đổi
                    </Button>
                </div>
            </div>
        );
    const found = titles.filter(({ name, off }) => !off && matches(name, text));
    return (
        <div className="grid gap-1 text-sm">
            <label htmlFor={id} className="font-semibold">
                Chức vụ{" "}
                {required && <span className="font-normal">(Bắt buộc)</span>}
            </label>
            <div className="flex gap-1">
                <div className="relative min-w-0 flex-1">
                    <Search
                        aria-hidden
                        className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
                    />
                    <Input
                        id={id}
                        type="search"
                        autoComplete="off"
                        className="ps-9"
                        placeholder="Tìm chức vụ"
                        aria-invalid={Boolean(error) || undefined}
                        value={text}
                        onChange={(event) => setText(event.target.value)}
                    />
                </div>
                {value && (
                    <Button variant="ghost" onClick={() => setOpen(false)}>
                        Thôi
                    </Button>
                )}
            </div>
            {error && (
                <p role="alert" className="text-error">
                    {error}
                </p>
            )}
            <div
                role="group"
                aria-label="Kết quả: Chức vụ"
                className="max-h-48 overflow-y-auto rounded-control border border-border"
            >
                {found.slice(0, most).map(({ name }) => (
                    <button
                        key={name}
                        type="button"
                        className="flex min-h-10 w-full items-center justify-between gap-2 px-3 py-1 text-start hover:bg-surface-muted"
                        onClick={() => {
                            onChange(name);
                            setOpen(false);
                        }}
                    >
                        <span className="min-w-0 break-words">{name}</span>
                        <span className="shrink-0 text-xs text-ink-secondary">
                            {holdersOf(name).length} người
                        </span>
                    </button>
                ))}
                {!found.length && (
                    <p role="status" className="p-3 text-ink-secondary">
                        Không có chức vụ này. Quản trị thêm được ở mục Chức vụ.
                    </p>
                )}
            </div>
        </div>
    );
}

/* ---------- Chức vụ sắp trống ---------- */

type Types = ReturnType<typeof typesFor>;
/** Khi một người thôi giữ chức vụ: còn mấy người giữ, loại đơn nào sẽ kẹt. */
export function vacancy(title: string, id: string, list: Types) {
    const left = holdersOf(title).filter((one) => one.id !== id).length;
    const uses = usesOfTitle(list, title).filter(
        ({ type }) => type.state === "live",
    );
    return {
        left,
        uses,
        /** Không còn ai giữ mà đường duyệt đang dùng. */
        stuck: !left && uses.length > 0,
        /** Có bước kế toán kiểm tra tiền, nên không để trống được. */
        money: uses.some(({ money }) => money),
    };
}
export function vacancyText(title: string, id: string, list: Types) {
    const { left, uses, stuck } = vacancy(title, id, list);
    return left
        ? `Chức vụ ${title} vẫn còn ${left} người giữ.`
        : stuck
          ? `${title} không còn ai giữ. ${uses.length} loại đơn sẽ kẹt ở bước này: ${uses.map(({ type }) => type.name).join(", ")}.`
          : `Chức vụ ${title} sẽ bỏ trống, không loại đơn nào dùng tới.`;
}
/** Vì sao không chuyển người này sang chức vụ khác được. */
export function heirBlock(one: string, list: Types, taking = "") {
    const own = selfBlock(one);
    if (own) return own;
    const { title } = person(one);
    const { stuck, money } = vacancy(title, one, list);
    return stuck && money && taking !== title
        ? `là người duy nhất giữ chức vụ ${title}, bước kế toán kiểm tra sẽ trống`
        : undefined;
}
export const later = "later";
export function PickHeir({
    id,
    title,
    taking,
    value,
    onChange,
    from,
    list,
}: {
    /** Người đang giữ và sắp thôi. */
    id: string;
    title: string;
    /** Chức vụ mới của người đó. Trống khi nghỉ việc. */
    taking?: string;
    value: string;
    onChange: (value: string) => void;
    from: Person[];
    list: Types;
}) {
    const { uses, money } = vacancy(title, id, list);
    const heir = value && value !== later ? person(value) : undefined;
    const pays = heir
        ? list.filter(
              ({ state, flow }) =>
                  state === "live" && moneyRole(flow, value) === "work",
          )
        : [];
    return (
        <div className="grid gap-2 rounded-control bg-warning-soft p-3 text-sm">
            <p className="font-semibold">
                {title} không còn ai giữ. {uses.length} loại đơn sẽ kẹt ở bước
                này
            </p>
            <ul className="list-disc ps-5">
                {uses.map(({ type, notes }) => (
                    <li key={type.id}>
                        <b className="font-semibold">{type.name}</b>:{" "}
                        {notes.join(", ")}
                    </li>
                ))}
            </ul>
            {value !== later && (
                <PickPerson
                    label={`Người giữ chức vụ ${title}`}
                    value={value}
                    onChange={onChange}
                    from={from.filter((one) => one.id !== id)}
                    groups={[
                        {
                            title: "Cùng phòng",
                            ids: from
                                .filter(
                                    (one) =>
                                        one.id !== id &&
                                        one.dept === person(id).dept,
                                )
                                .slice(0, 6)
                                .map((one) => one.id),
                        },
                    ]}
                    blocked={(one) => heirBlock(one, list, taking)}
                />
            )}
            {heir && (
                <p role="status">
                    {heir.name} đang là {heir.title}.{" "}
                    {taking === heir.title
                        ? `${person(id).name} nhận lại chức vụ này nên không bỏ trống.`
                        : vacancyText(heir.title, value, list)}
                    {pays.length > 0 &&
                        ` ${heir.name} cũng là người chuyển tiền ở ${pays.map(({ name }) => name).join(", ")}. Đơn nào người này đã kiểm tra thì người dự phòng chuyển tiền.`}
                </p>
            )}
            {money ? (
                <p>
                    Có bước kế toán kiểm tra tiền nên phải chọn người ngay.
                </p>
            ) : (
                <Checkbox
                    label="Để sau, các loại đơn này được đánh dấu cần xem lại"
                    checked={value === later}
                    onChange={(event) =>
                        onChange(event.target.checked ? later : "")
                    }
                />
            )}
        </div>
    );
}

/* ---------- Tab Chức vụ ---------- */

const nameError = (name: string, own = "") => {
    const twin = titles.find(
        (one) => one.name !== own && fold(one.name) === fold(name.trim()),
    );
    return !name.trim()
        ? "Nhập tên chức vụ."
        : twin
          ? `Đã có chức vụ ${twin.name}${twin.off ? ", đang ngừng dùng" : ""}.`
          : "";
};
/** Đổi tên ở mọi nơi: người giữ và các loại đơn, kể cả phần đang sửa. */
function rename(title: Title, to: string) {
    const from = title.name;
    title.name = to;
    title.aliases = [...(title.aliases ?? []), from];
    for (const one of [...people, ...crowd])
        if (one.title === from) one.title = to;
    for (const type of [...types, ...moreTypes])
        replaceType(type.id, {
            ...retitleIn(draftOf(type), from, to),
            draft: type.draft && retitleIn(type.draft, from, to),
        });
}
const accountingLabel = "Làm kế toán, được kiểm tra đơn chi tiền";

export function Titles() {
    const { amount, touch } = useSketch();
    const query = useQuery();
    const [adding, setAdding] = useState(false);
    const list = typesFor(amount);
    const here = roster(amount);
    const countOf = ({ name }: Title) =>
        here.filter((one) => !one.off && one.title === name).length;
    const usesOf = ({ name }: Title) => usesOfTitle(list, name);
    const rows = titles.filter(({ name }) => matches(name, query.get("tim")));
    const opened = titles.find(({ name }) => name === query.get("mo"));
    const State = ({ one }: { one: Title }) => (
        <StatusBadge tone={one.off ? "neutral" : "success"}>
            {one.off ? "Đã ngừng" : "Đang dùng"}
        </StatusBadge>
    );
    const columns: Column<Title>[] = [
        {
            id: "ten",
            label: "Chức vụ",
            keep: true,
            by: ({ name }) => name,
            cell: ({ name }) => <span className="font-semibold">{name}</span>,
        },
        {
            id: "nguoi",
            label: "Số người giữ",
            keep: true,
            className: "tabular-nums",
            by: countOf,
            cell: (one) =>
                countOf(one) || (
                    <span className={usesOf(one).length ? "text-error" : ""}>
                        0
                    </span>
                ),
        },
        {
            id: "loai-don",
            label: "Loại đơn dùng tới",
            className: "tabular-nums",
            by: (one) => usesOf(one).length,
            cell: (one) => usesOf(one).length,
        },
        {
            id: "tt",
            label: "Trạng thái",
            keep: true,
            by: ({ off }) => (off ? 1 : 0),
            cell: (one) => <State one={one} />,
        },
    ];
    return (
        <>
            <AdminList
                label="Danh sách chức vụ"
                query={query}
                rows={rows}
                keyOf={({ name }) => name}
                nameOf={({ name }) => name}
                columns={columns}
                first="ten"
                searchLabel="Tìm chức vụ"
                unit="chức vụ"
                filters={
                    <Button
                        variant="outline"
                        size="small"
                        onClick={() => setAdding(true)}
                    >
                        <Plus aria-hidden />
                        Thêm chức vụ
                    </Button>
                }
                card={(one) => (
                    <span className="grid gap-1">
                        <span className="flex flex-wrap items-center justify-between gap-2">
                            <b className="min-w-0 break-words">{one.name}</b>
                            <State one={one} />
                        </span>
                        <span className="text-ink-secondary">
                            {countOf(one)} người giữ, {usesOf(one).length} loại
                            đơn dùng tới
                        </span>
                    </span>
                )}
                panel={
                    opened && (
                        <Detail
                            key={opened.name}
                            one={opened}
                            count={countOf(opened)}
                            uses={usesOf(opened)}
                            onRename={(name) => query.set({ mo: name })}
                        />
                    )
                }
            />
            {adding && (
                <Add
                    onClose={() => setAdding(false)}
                    onAdd={(name) => {
                        setAdding(false);
                        record("POSITION_CREATED", name);
                        touch(`Đã thêm chức vụ ${name}`);
                        query.set({ tim: "", mo: name }, true);
                    }}
                />
            )}
        </>
    );
}

function Detail({
    one,
    count,
    uses,
    onRename,
}: {
    one: Title;
    count: number;
    uses: ReturnType<typeof usesOfTitle>;
    onRename: (name: string) => void;
}) {
    const { touch } = useSketch();
    const [name, setName] = useState(one.name);
    const [accounting, setAccounting] = useState(Boolean(one.accounting));
    const error = nameError(name, one.name);
    const checks = uses.some(({ money }) => money);
    const dirty =
        name.trim() !== one.name || accounting !== Boolean(one.accounting);
    const yes = (value?: boolean) => (value ? "Có" : "Không");
    function save() {
        const next = name.trim();
        record("POSITION_CHANGED", one.name, {
            changes: changed([
                ["Tên", one.name, next],
                [accountingLabel, yes(one.accounting), yes(accounting)],
            ]),
        });
        one.accounting = accounting;
        if (next !== one.name) {
            rename(one, next);
            onRename(next);
        }
        touch(`Đã lưu chức vụ ${next}`);
    }
    const flip = (off: boolean) => {
        one.off = off;
        record(off ? "POSITION_ARCHIVED" : "POSITION_RESTORED", one.name);
        touch(`${off ? "Đã ngừng dùng" : "Đã dùng lại"} chức vụ ${one.name}`);
    };
    return (
        <div className="grid gap-4 p-4 text-sm">
            <h2 className="pe-10 text-section font-semibold break-words">
                {one.name}
            </h2>
            {one.off ? (
                <>
                    <p className="rounded-control bg-surface-muted px-3 py-2">
                        Chức vụ này đã ngừng dùng nên không chọn được ở nơi
                        khác.
                    </p>
                    <Button variant="outline" onClick={() => flip(false)}>
                        Dùng lại
                    </Button>
                </>
            ) : (
                <>
                    <Field label="Tên chức vụ" error={error}>
                        {(attributes) => (
                            <Input
                                {...attributes}
                                value={name}
                                onChange={(event) =>
                                    setName(event.target.value)
                                }
                            />
                        )}
                    </Field>
                    <div>
                        <Checkbox
                            label={accountingLabel}
                            checked={accounting}
                            disabled={checks && Boolean(one.accounting)}
                            onChange={(event) =>
                                setAccounting(event.target.checked)
                            }
                        />
                        {checks && (
                            <p className="text-ink-secondary">
                                Đang có loại đơn giao bước kiểm tra tiền cho
                                chức vụ này.
                            </p>
                        )}
                    </div>
                    {name.trim() !== one.name && !error && uses.length > 0 && (
                        <p
                            role="status"
                            className="rounded-control bg-info-soft px-3 py-2 text-info"
                        >
                            {uses.length} loại đơn sẽ theo tên mới.
                        </p>
                    )}
                    <div>
                        <Button
                            disabled={!dirty || Boolean(error)}
                            onClick={save}
                        >
                            Lưu
                        </Button>
                    </div>
                    <section className="grid gap-1 border-t border-border pt-3">
                        <h3 className="font-semibold">
                            {count} người đang giữ
                        </h3>
                        {count > 0 && (
                            <p className="break-words">
                                {holdersOf(one.name)
                                    .slice(0, 5)
                                    .map((held) => held.name)
                                    .join(", ")}
                                {count > 5 && ` và ${count - 5} người khác`}
                            </p>
                        )}
                    </section>
                    <section className="grid gap-1 border-t border-border pt-3">
                        <h3 className="font-semibold">
                            {uses.length} loại đơn dùng tới
                        </h3>
                        <ul className="list-disc ps-5">
                            {uses.map(({ type, notes }) => (
                                <li key={type.id}>
                                    {type.name}: {notes.join(", ")}
                                </li>
                            ))}
                        </ul>
                    </section>
                    <div className="border-t border-border pt-3">
                        {count > 0 || uses.length > 0 ? (
                            <p>
                                Chưa ngừng được: còn{" "}
                                {[
                                    count > 0 && `${count} người giữ`,
                                    uses.length > 0 &&
                                        `${uses.length} loại đơn dùng`,
                                ]
                                    .filter(Boolean)
                                    .join(" và ")}
                                .
                            </p>
                        ) : (
                            <ConfirmationDialog
                                trigger="Ngừng dùng"
                                title={`Ngừng dùng chức vụ ${one.name}?`}
                                description="Không chọn được chức vụ này cho người khác nữa. Bạn dùng lại được bất cứ lúc nào."
                                confirmLabel="Ngừng dùng"
                                onConfirm={() => flip(true)}
                            />
                        )}
                    </div>
                </>
            )}
        </div>
    );
}

function Add({
    onClose,
    onAdd,
}: {
    onClose: () => void;
    onAdd: (name: string) => void;
}) {
    const [name, setName] = useState("");
    const [accounting, setAccounting] = useState(false);
    const [tried, setTried] = useState(false);
    const error = nameError(name);
    return (
        <Dialog
            shown
            onDismiss={onClose}
            title="Thêm chức vụ"
            actions={(close) => (
                <>
                    <Button variant="outline" onClick={close}>
                        Thôi
                    </Button>
                    <Button
                        onClick={() => {
                            if (error) return setTried(true);
                            titles.push({ name: name.trim(), accounting });
                            onAdd(name.trim());
                        }}
                    >
                        Thêm
                    </Button>
                </>
            )}
        >
            <div className="grid gap-4">
                <Field
                    label="Tên chức vụ"
                    required
                    error={tried || name.trim() ? error : ""}
                >
                    {(attributes) => (
                        <Input
                            {...attributes}
                            value={name}
                            onChange={(event) => setName(event.target.value)}
                        />
                    )}
                </Field>
                <Checkbox
                    label={accountingLabel}
                    checked={accounting}
                    onChange={(event) => setAccounting(event.target.checked)}
                />
            </div>
        </Dialog>
    );
}
