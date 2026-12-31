// Danh mục dùng chung: xe, phòng họp, thiết bị và ngân sách năm. Các ô chọn trên đơn lấy từ đây.
import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, StatusBadge } from "@/components/ui/display";
import { Field, Input } from "@/components/ui/form";
import { ConfirmationDialog, Dialog } from "@/components/ui/overlay";
import { cn } from "@/lib/utils";
import { fold } from "@/lib/text";
import { hasBegun, places, type PlaceKind } from "./booking";
import { useSketch } from "./context";
import { changed, record } from "./journal";
import { money, syncCatalog } from "./data";
import { budgets, dotted } from "./sheet";
import { useOthers } from "./store";

type Kind = PlaceKind | "budget";
const kinds: { kind: Kind; title: string; one: string; seats?: string; hint?: string }[] = [
    { kind: "car", title: "Xe", one: "xe", seats: "Số chỗ", hint: "Ví dụ: Xe 7 chỗ 29A-123.45" },
    { kind: "room", title: "Phòng họp", one: "phòng họp", seats: "Số người", hint: "Ví dụ: Phòng họp tầng 4" },
    { kind: "device", title: "Thiết bị chung", one: "thiết bị", hint: "Ví dụ: Loa di động" },
    { kind: "budget", title: "Ngân sách năm 2026", one: "ngân sách", hint: "Ví dụ: Đi lại, công tác" },
];
/** Phòng họp ghi sức chứa ngay trong tên để người đặt thấy. */
const plain = (name: string) => name.replace(/ \(\d+ người\)$/, "");
const digits = (text: string) => Number(text.replace(/\D/g, ""));

/** Đổi tên một mục mà giữ nguyên thứ tự trong danh sách. */
function put<Value>(list: Record<string, Value>, from: string, to: string, value: Value) {
    const all = Object.entries(list);
    const next = from
        ? all.map(([key, old]) => (key === from ? ([to, value] as const) : ([key, old] as const)))
        : [...all, [to, value] as const];
    for (const [key] of all) delete list[key];
    for (const [key, one] of next) list[key] = one;
}

export function Catalog() {
    const { touch } = useSketch();
    const others = useOthers()();
    const [editing, setEditing] = useState<{ kind: Kind; name: string }>();
    const [stopping, setStopping] = useState<{ kind: Kind; name: string }>();
    /** Số lịch còn tới, để báo trước khi ngừng. */
    const booked = (name: string) =>
        others.filter(({ booking }) => booking?.place === name && !hasBegun(booking.leave)).length;
    const spent = (name: string) =>
        (budgets[name]?.used ?? 0) +
        others.filter((one) => one.budget === name && one.paid).reduce((sum, one) => sum + one.amount, 0);
    const itemOf = (kind: Kind, name: string) => (kind === "budget" ? budgets : places)[name];
    function toggle({ kind, name }: { kind: Kind; name: string }) {
        const item = itemOf(kind, name)!;
        item.off = !item.off;
        syncCatalog();
        record(item.off ? "CATALOG_ARCHIVED" : "CATALOG_RESTORED", plain(name));
        touch(`${item.off ? "Đã ngừng" : "Đã dùng lại"} ${plain(name)}`);
    }
    const count = stopping ? booked(stopping.name) : 0;
    return (
        <div className="grid items-start gap-4 split:grid-cols-2">
            {kinds.map(({ kind, title, one, seats }) => {
                const names =
                    kind === "budget"
                        ? Object.keys(budgets)
                        : Object.keys(places).filter((name) => places[name]!.kind === kind);
                return (
                    <Card key={kind}>
                        <section aria-label={title}>
                            <div className="flex items-center justify-between gap-2 border-b border-border p-2 ps-4">
                                <h2 className="font-semibold">{title}</h2>
                                <Button
                                    variant="outline"
                                    size="small"
                                    onClick={() => setEditing({ kind, name: "" })}
                                >
                                    <Plus aria-hidden />
                                    Thêm {one}
                                </Button>
                            </div>
                            <ul className="divide-y divide-border text-sm">
                                {names.map((name) => {
                                    const { off } = itemOf(kind, name)!;
                                    const budget = kind === "budget" ? budgets[name]! : undefined;
                                    const lines = budget
                                        ? [
                                              `Được duyệt ${money(budget.approved)}`,
                                              `Đã dùng ${money(spent(name))}`,
                                          ]
                                        : [
                                              seats && places[name]!.seats
                                                  ? `${seats}: ${places[name]!.seats}`
                                                  : "",
                                              booked(name) ? `${booked(name)} lịch đặt sắp tới` : "",
                                          ].filter(Boolean);
                                    return (
                                        <li key={name} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2 ps-4 pe-2">
                                            <div className="min-w-0 flex-1 basis-48">
                                                <p className={cn("font-semibold break-words", off && "text-ink-muted")}>
                                                    {plain(name)}
                                                    {off && (
                                                        <span className="ms-2">
                                                            <StatusBadge tone="neutral">Đã ngừng</StatusBadge>
                                                        </span>
                                                    )}
                                                </p>
                                                {lines.length > 0 && (
                                                    <p
                                                        className={cn(
                                                            "text-ink-secondary",
                                                            budget && spent(name) > budget.approved && "text-error",
                                                        )}
                                                    >
                                                        {lines.join(" · ")}
                                                    </p>
                                                )}
                                            </div>
                                            <Button
                                                variant="ghost"
                                                size="small"
                                                aria-label={`Sửa ${plain(name)}`}
                                                onClick={() => setEditing({ kind, name })}
                                            >
                                                Sửa
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="small"
                                                aria-label={`${off ? "Dùng lại" : "Ngừng"} ${plain(name)}`}
                                                onClick={() =>
                                                    off ? toggle({ kind, name }) : setStopping({ kind, name })
                                                }
                                            >
                                                {off ? "Dùng lại" : "Ngừng"}
                                            </Button>
                                        </li>
                                    );
                                })}
                            </ul>
                        </section>
                    </Card>
                );
            })}
            {editing && (
                <Edit
                    {...editing}
                    locked={
                        editing.name && editing.kind === "budget"
                            ? spent(editing.name) > 0 || others.some((one) => one.budget === editing.name)
                            : others.some(({ booking }) => booking?.place === editing.name)
                    }
                    used={spent(editing.name)}
                    onClose={() => setEditing(undefined)}
                    onSave={(name) => {
                        setEditing(undefined);
                        syncCatalog();
                        touch(`Đã lưu ${plain(name)}`);
                    }}
                />
            )}
            <ConfirmationDialog
                shown={Boolean(stopping)}
                onDismiss={() => setStopping(undefined)}
                title={`Ngừng ${stopping ? plain(stopping.name) : ""}?`}
                description={`${count ? `Còn ${count} lịch đặt sắp tới, các lịch này vẫn giữ. ` : ""}Người tạo đơn mới không chọn được mục này nữa.`}
                confirmLabel="Ngừng dùng"
                onConfirm={() => {
                    if (stopping) toggle(stopping);
                    setStopping(undefined);
                }}
            />
        </div>
    );
}

function Edit({
    kind,
    name: old,
    locked,
    used,
    onClose,
    onSave,
}: {
    kind: Kind;
    /** Trống là thêm mới. */
    name: string;
    /** Đã có đơn dùng tới nên không đổi tên. */
    locked: boolean;
    used: number;
    onClose: () => void;
    onSave: (name: string) => void;
}) {
    const { one, seats: seatsLabel, hint } = kinds.find((item) => item.kind === kind)!;
    const [name, setName] = useState(plain(old));
    const [seats, setSeats] = useState(String(places[old]?.seats ?? ""));
    const [approved, setApproved] = useState(
        budgets[old] ? dotted(String(budgets[old].approved)) : "",
    );
    const [tried, setTried] = useState(false);
    const kept = Boolean(old) && locked;
    const full =
        kept ? old : kind === "room" ? `${name.trim()} (${digits(seats)} người)` : name.trim();
    const all = Object.keys(kind === "budget" ? budgets : places);
    const errors = {
        name: !name.trim()
            ? "Nhập tên."
            : all.some((key) => key !== old && fold(plain(key)) === fold(name.trim()))
              ? "Tên này đã có."
              : "",
        seats: seatsLabel && !digits(seats) ? "Nhập số từ 1 trở lên." : "",
        approved: kind === "budget" && !digits(approved) ? "Nhập số tiền được duyệt." : "",
    };
    const short = kind === "budget" && digits(approved) > 0 && digits(approved) < used;
    function save() {
        if (Object.values(errors).some(Boolean)) return setTried(true);
        const was = budgets[old]?.approved;
        record(old ? "CATALOG_CHANGED" : "CATALOG_CREATED", plain(old || full), {
            changes: changed([
                ["Tên", old && plain(old), old && plain(full)],
                ...(kind === "budget"
                    ? [
                          [
                              "Số được duyệt",
                              was === undefined ? "" : money(was),
                              money(digits(approved)),
                          ] as [string, string, string],
                      ]
                    : seatsLabel
                      ? [
                            [
                                seatsLabel,
                                String(places[old]?.seats ?? ""),
                                String(digits(seats)),
                            ] as [string, string, string],
                        ]
                      : []),
            ]),
        });
        if (kind === "budget")
            put(budgets, old, full, {
                used: budgets[old]?.used ?? 0,
                off: budgets[old]?.off,
                approved: digits(approved),
            });
        else
            put(places, old, full, {
                kind,
                off: places[old]?.off,
                seats: seatsLabel ? digits(seats) : undefined,
            });
        onSave(full);
    }
    return (
        <Dialog
            shown
            onDismiss={onClose}
            title={old ? `Sửa ${plain(old)}` : `Thêm ${one}`}
            actions={(close) => (
                <>
                    <Button variant="outline" onClick={close}>
                        Thôi
                    </Button>
                    <Button onClick={save}>Lưu</Button>
                </>
            )}
        >
            <div className="grid gap-4">
                <Field
                    label="Tên"
                    required
                    hint={
                        kept
                            ? kind === "budget"
                                ? "Đã có đơn dùng ngân sách này nên không đổi tên."
                                : "Đang có lịch đặt nên không đổi tên và sức chứa."
                            : hint
                    }
                    error={tried ? errors.name : ""}
                >
                    {(attributes) => (
                        <Input
                            {...attributes}
                            value={name}
                            disabled={kept}
                            onChange={(event) => setName(event.target.value)}
                        />
                    )}
                </Field>
                {seatsLabel && (
                    <Field label={seatsLabel} required error={tried ? errors.seats : ""}>
                        {(attributes) => (
                            <Input
                                {...attributes}
                                inputMode="numeric"
                                value={seats}
                                disabled={kept}
                                onChange={(event) => setSeats(event.target.value.replace(/\D/g, ""))}
                            />
                        )}
                    </Field>
                )}
                {kind === "budget" && (
                    <>
                        <Field label="Số được duyệt (đồng)" required error={tried ? errors.approved : ""}>
                            {(attributes) => (
                                <Input
                                    {...attributes}
                                    inputMode="numeric"
                                    value={approved}
                                    onChange={(event) => setApproved(dotted(event.target.value))}
                                />
                            )}
                        </Field>
                        <p className="text-sm">
                            <span className="text-ink-secondary">Đã dùng:</span> {money(used)}
                        </p>
                        {short && (
                            <p role="alert" className="rounded-control bg-warning-soft px-3 py-2 text-sm">
                                Thấp hơn số đã dùng {money(used - digits(approved))}. Vẫn lưu được, nhưng
                                đơn mua mới dùng ngân sách này đều tính là vượt.
                            </p>
                        )}
                    </>
                )}
            </div>
        </Dialog>
    );
}
