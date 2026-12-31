// Phòng ban: cây phòng, trưởng phòng, đổi tên, đổi phòng cha và ngừng dùng.
import { useState } from "react";
import { Link } from "react-router";
import { ArrowLeft, ChevronRight, Plus, X } from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { Card, StatusBadge } from "@/components/ui/display";
import { Field, Input, Select } from "@/components/ui/form";
import { ConfirmationDialog, Dialog } from "@/components/ui/overlay";
import { cn } from "@/lib/utils";
import { fold } from "@/lib/text";
import { root, useSketch } from "./context";
import { draftOf, moreTypes, replaceType, types, typesFor } from "./data";
import {
    closed,
    crowd,
    departments,
    deptsUnder,

    heads,
    openDepts,
    parents,
    people,
    person,
    roster,
    selfBlock,
    setHead,
} from "./people";
import { changed, record } from "./journal";
import { PickPerson } from "./picker";
import { useQuery } from "./table";
import { renameIn, usesOfDept } from "./typebook";

const childrenOf = (dept?: string) =>
    departments.filter((one) => parents[one] === dept);

/** Đổi tên ở mọi nơi: người, phòng con, trưởng phòng và các loại đơn. */
function rename(from: string, to: string) {
    departments[departments.indexOf(from)] = to;
    for (const one of [...people, ...crowd]) if (one.dept === from) one.dept = to;
    for (const [child, parent] of Object.entries(parents))
        if (parent === from) parents[child] = to;
    if (parents[from]) parents[to] = parents[from];
    delete parents[from];
    // Đơn đã gửi còn ghi tên cũ, nên tên cũ vẫn tra ra trưởng phòng.
    if (heads[from]) heads[to] = heads[from];
    for (const type of [...types, ...moreTypes])
        replaceType(type.id, {
            ...renameIn(draftOf(type), from, to),
            draft: type.draft && renameIn(type.draft, from, to),
        });
}
const nameError = (name: string, own = "") =>
    !name.trim()
        ? "Nhập tên phòng ban."
        : departments.some(
                (one) => one !== own && fold(one) === fold(name.trim()),
            )
          ? "Tên này đã có."
          : "";

export function Departments() {
    const { amount, touch } = useSketch();
    const query = useQuery();
    const [shut, setShut] = useState<string[]>([]);
    const [adding, setAdding] = useState(false);
    const opened = departments.find((dept) => dept === query.get("mo"));
    const list = roster(amount).filter(({ off }) => !off);
    const countOf = (dept: string) => {
        const all = deptsUnder(dept);
        return list.filter((one) => one.dept && all.includes(one.dept)).length;
    };
    const tree = (dept: string, depth = 0) => {
        const inside = childrenOf(dept);
        const folded = shut.includes(dept);
        const head = heads[dept];
        return (
            <li key={dept}>
                <div
                    className={cn(
                        "flex items-center border-b border-border hover:bg-surface-muted",
                        dept === opened && "bg-selected",
                    )}
                    style={{ paddingInlineStart: `${depth * 1.5}rem` }}
                >
                    {inside.length ? (
                        <IconButton
                            label={`${folded ? "Mở" : "Thu gọn"} ${dept}`}
                            aria-expanded={!folded}
                            onClick={() =>
                                setShut(
                                    folded
                                        ? shut.filter((one) => one !== dept)
                                        : [...shut, dept],
                                )
                            }
                        >
                            <ChevronRight
                                aria-hidden
                                className={cn(!folded && "rotate-90")}
                            />
                        </IconButton>
                    ) : (
                        <span className="w-11 shrink-0" />
                    )}
                    <button
                        type="button"
                        aria-expanded={dept === opened}
                        className="flex min-h-12 min-w-0 flex-1 flex-wrap items-center gap-x-4 py-1.5 pe-3 text-start text-sm"
                        onClick={() => query.open(dept)}
                    >
                        <span className="min-w-0 flex-1 basis-40 font-semibold break-words">
                            {dept}
                            {closed.includes(dept) && (
                                <span className="ms-2">
                                    <StatusBadge tone="neutral">Đã ngừng</StatusBadge>
                                </span>
                            )}
                        </span>
                        <span className="basis-64 text-ink-secondary">
                            {closed.includes(dept) ? (
                                ""
                            ) : head && !person(head).off ? (
                                `Trưởng phòng: ${person(head).name}`
                            ) : (
                                <span className="text-error">Chưa có trưởng phòng</span>
                            )}
                        </span>
                        <span className="w-20 text-ink-secondary tabular-nums">
                            {countOf(dept)} người
                        </span>
                    </button>
                </div>
                {inside.length > 0 && !folded && (
                    <ul>{inside.map((one) => tree(one, depth + 1))}</ul>
                )}
            </li>
        );
    };
    return (
        <div
            className={cn(
                "grid items-start gap-4",
                opened && "split:grid-cols-[minmax(0,1fr)_24rem]",
            )}
        >
            <Card className={cn(opened && "hidden split:block")}>
                <div className="flex items-center justify-between gap-2 border-b border-border p-2 ps-4 text-sm">
                    <span>{openDepts().length} phòng ban đang dùng</span>
                    <Button variant="outline" size="small" onClick={() => setAdding(true)}>
                        <Plus aria-hidden />
                        Thêm phòng ban
                    </Button>
                </div>
                <ul aria-label="Cây phòng ban">{childrenOf().map((dept) => tree(dept))}</ul>
            </Card>
            {opened && (
                <Card className="split:sticky split:top-[calc(var(--header-height)+1rem)]">
                    <aside aria-label="Chi tiết">
                        <div className="border-b border-border px-1 split:hidden">
                            <Button variant="ghost" onClick={query.close}>
                                <ArrowLeft aria-hidden />
                                Về danh sách
                            </Button>
                        </div>
                        <Detail
                            key={opened}
                            dept={opened}
                            count={countOf(opened)}
                            onRename={(name) => query.set({ mo: name })}
                            onClose={query.close}
                        />
                    </aside>
                </Card>
            )}
            {adding && (
                <Add
                    onClose={() => setAdding(false)}
                    onAdd={(name) => {
                        setAdding(false);
                        touch(`Đã thêm phòng ${name}`);
                        query.open(name);
                    }}
                />
            )}
        </div>
    );
}

const ParentSelect = ({
    value,
    onChange,
    without = [],
}: {
    value: string;
    onChange: (value: string) => void;
    without?: string[];
}) => (
    <Field label="Thuộc phòng ban">
        {(attributes) => (
            <Select
                {...attributes}
                value={value}
                onChange={(event) => onChange(event.target.value)}
            >
                <option value="">Không thuộc phòng nào</option>
                {openDepts()
                    .filter((dept) => !without.includes(dept))
                    .map((dept) => (
                        <option key={dept}>{dept}</option>
                    ))}
            </Select>
        )}
    </Field>
);

function Detail({
    dept,
    count,
    onRename,
    onClose,
}: {
    dept: string;
    count: number;
    onRename: (name: string) => void;
    onClose: () => void;
}) {
    const { amount, touch } = useSketch();
    const first = {
        name: dept,
        parent: parents[dept] ?? "",
        head: heads[dept] ?? "",
    };
    const [draft, setDraft] = useState(first);
    const set = (change: Partial<typeof draft>) =>
        setDraft((last) => ({ ...last, ...change }));
    const error = nameError(draft.name, dept);
    const dirty =
        draft.name.trim() !== dept ||
        draft.parent !== first.parent ||
        draft.head !== first.head;
    const off = closed.includes(dept);
    const uses = usesOfDept(typesFor(amount), dept);
    const inside = childrenOf(dept).filter((one) => !closed.includes(one));
    const staying = roster(amount).filter((one) => !one.off && one.dept === dept).length;
    const affected = [
        `${count} người`,
        uses.length
            ? `${uses.length} loại đơn: ${uses.map(({ type }) => type.name).join(", ")}`
            : "không loại đơn nào nhắc tới",
    ].join(", ");
    function save() {
        const name = draft.name.trim();
        const who = (id: string) => (id ? person(id).name : "");
        record("DEPARTMENT_CHANGED", dept, {
            changes: changed([
                ["Tên", dept, name],
                ["Thuộc phòng ban", first.parent, draft.parent],
                ["Trưởng phòng", who(first.head), who(draft.head)],
            ]),
        });
        if (draft.head && draft.head !== first.head) setHead(dept, draft.head);
        if (draft.parent) parents[dept] = draft.parent;
        else delete parents[dept];
        if (name !== dept) {
            rename(dept, name);
            onRename(name);
        }
        touch(`Đã lưu phòng ${name}`);
    }
    return (
        <div className="grid gap-4 p-4 text-sm">
            <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                    <h2 className="text-section font-semibold break-words">{dept}</h2>
                    <Link
                        to={`${root}/thanh-vien?phong=${encodeURIComponent(dept)}`}
                        className="text-info underline-offset-4 hover:underline"
                    >
                        Xem {count} người
                    </Link>
                </div>
                <span className="hidden split:block">
                    <IconButton label="Đóng khung chi tiết" onClick={onClose}>
                        <X aria-hidden />
                    </IconButton>
                </span>
            </div>
            {off ? (
                <>
                    <p className="rounded-control bg-surface-muted px-3 py-2">
                        Phòng này đã ngừng dùng nên không chọn được ở nơi khác.
                    </p>
                    <Button
                        variant="outline"
                        onClick={() => {
                            closed.splice(closed.indexOf(dept), 1);
                            record("DEPARTMENT_RESTORED", dept);
                            touch(`Đã dùng lại phòng ${dept}`);
                        }}
                    >
                        Dùng lại
                    </Button>
                </>
            ) : (
                <>
                    <Field label="Tên phòng ban" error={error}>
                        {(attributes) => (
                            <Input
                                {...attributes}
                                value={draft.name}
                                onChange={(event) => set({ name: event.target.value })}
                            />
                        )}
                    </Field>
                    <ParentSelect
                        value={draft.parent}
                        onChange={(parent) => set({ parent })}
                        without={deptsUnder(dept)}
                    />
                    <PickPerson
                        label="Trưởng phòng"
                        value={draft.head}
                        blocked={selfBlock}
                        onChange={(head) => set({ head })}
                        from={roster(amount).filter((one) => !one.off)}
                        groups={[
                            {
                                title: "Người trong phòng",
                                ids: roster(amount)
                                    .filter((one) => one.dept === dept && !one.off)
                                    .slice(0, 6)
                                    .map(({ id }) => id),
                            },
                        ]}
                    />
                    {draft.head !== first.head && (
                        <p role="status" className="rounded-control bg-info-soft px-3 py-2 text-info">
                            Đơn đang chờ giữ người duyệt cũ. Đơn gửi từ bây giờ đi theo trưởng
                            phòng mới.
                        </p>
                    )}
                    <div>
                        <Button disabled={!dirty || Boolean(error)} onClick={save}>
                            Lưu
                        </Button>
                    </div>
                    <div className="grid justify-items-start gap-2 border-t border-border pt-3">
                        <p className="text-ink-secondary">Ngừng dùng ảnh hưởng tới: {affected}.</p>
                        {staying > 0 || inside.length > 0 ? (
                            <p>
                                Chưa ngừng được:{" "}
                                {staying > 0
                                    ? `còn ${staying} người, hãy chuyển họ sang phòng khác trước.`
                                    : `còn phòng con ${inside.join(", ")}.`}
                            </p>
                        ) : (
                            <ConfirmationDialog
                                trigger="Ngừng dùng"
                                title={`Ngừng dùng phòng ${dept}?`}
                                description={
                                    uses.length
                                        ? `${uses.length} loại đơn nhắc tới phòng này sẽ được đánh dấu cần xem lại: ${uses.map(({ type }) => type.name).join(", ")}.`
                                        : "Không có người hay loại đơn nào bị ảnh hưởng."
                                }
                                confirmLabel="Ngừng dùng"
                                onConfirm={() => {
                                    closed.push(dept);
                                    record("DEPARTMENT_ARCHIVED", dept);
                                    touch(`Đã ngừng dùng phòng ${dept}`);
                                }}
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
    const { amount } = useSketch();
    const [name, setName] = useState("");
    const [parent, setParent] = useState("");
    const [head, setHeadId] = useState("");
    const [tried, setTried] = useState(false);
    const error = nameError(name);
    return (
        <Dialog
            shown
            onDismiss={onClose}
            title="Thêm phòng ban"
            actions={(close) => (
                <>
                    <Button variant="outline" onClick={close}>
                        Thôi
                    </Button>
                    <Button
                        onClick={() => {
                            if (error) return setTried(true);
                            const dept = name.trim();
                            departments.push(dept);
                            if (parent) parents[dept] = parent;
                            if (head) setHead(dept, head);
                            record("DEPARTMENT_CREATED", dept, {
                                changes: changed([
                                    ["Thuộc phòng ban", "", parent],
                                    ["Trưởng phòng", "", head && person(head).name],
                                ]),
                            });
                            onAdd(dept);
                        }}
                    >
                        Thêm
                    </Button>
                </>
            )}
        >
            <div className="grid gap-4">
                <Field label="Tên phòng ban" required error={tried ? error : ""}>
                    {(attributes) => (
                        <Input
                            {...attributes}
                            value={name}
                            onChange={(event) => setName(event.target.value)}
                        />
                    )}
                </Field>
                <ParentSelect value={parent} onChange={setParent} />
                <PickPerson
                    label="Trưởng phòng"
                    value={head}
                    blocked={selfBlock}
                    onChange={setHeadId}
                    from={roster(amount).filter(({ off }) => !off)}
                    clear="Bỏ chọn"
                />
            </div>
        </Dialog>
    );
}
