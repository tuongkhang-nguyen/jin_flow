import { useState } from "react";
import { useSearchParams } from "react-router";
import { Handshake, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Card, Segments } from "@/components/ui/display";
import { Alert } from "@/components/ui/feedback";
import {
    Checkbox,
    Field,
    Input,
    Select,
    Textarea,
} from "@/components/ui/form";
import { ConfirmationDialog } from "@/components/ui/overlay";
import { parseDate } from "@/lib/date";
import { Avatar, Blank, PageTitle, useSketch } from "./bits";
import { liveTypes, me, person } from "./data";
import { askText, phaseOf, type Delegation, type Phase } from "./delegations";
import { moneyRole, priceOf } from "./flow";
import { standIns, today } from "./people";
import { dotted, periodOrder } from "./sheet";

const phases: { phase: Phase; title: string }[] = [
    { phase: "now", title: "Đang dùng" },
    { phase: "soon", title: "Sắp tới" },
    { phase: "over", title: "Đã hết" },
];

export function Delegate() {
    const { amount, delegations, delegate, stopDelegation } = useSketch();
    const [query, setQuery] = useSearchParams();
    const start = query.get("tu") ?? "";
    const [open, setOpen] = useState(Boolean(start));
    const all = amount === "empty" ? [] : delegations;
    const own = all.filter(({ from }) => from === me);
    const received = all.filter(
        (one) => one.to === me && phaseOf(one) === "now",
    );
    const close = () => {
        setOpen(false);
        setQuery({}, { replace: true });
    };
    return (
        <div className="grid max-w-4xl gap-5">
            <PageTitle title="Nhờ duyệt thay" className="mb-0">
                {!open && (
                    <Button
                        size="small"
                        className="ms-auto"
                        onClick={() => setOpen(true)}
                    >
                        <Plus aria-hidden />
                        Nhờ người duyệt thay
                    </Button>
                )}
            </PageTitle>
            {open && (
                <NewDelegation
                    start={start}
                    end={query.get("den") ?? ""}
                    onClose={close}
                    onAdd={(one) => {
                        delegate(one);
                        close();
                    }}
                />
            )}
            {received.length > 0 && (
                <section>
                    <h2 className="mb-2 text-section font-semibold">
                        Bạn đang duyệt thay
                    </h2>
                    <Card className="divide-y divide-border">
                        {received.map((one) => (
                            <Row key={one.id} one={one} who={one.from} />
                        ))}
                    </Card>
                    <p className="mt-2 text-sm text-ink-secondary">
                        Đơn duyệt thay hiện trong Việc cần xử lý với nhãn “Duyệt
                        thay” hoặc “Làm thay”. Đơn do chính bạn gửi thì bạn không duyệt được,
                        JinFlow chuyển đơn lên cấp trên.
                    </p>
                </section>
            )}
            {!own.length && !open ? (
                <Blank
                    icon={Handshake}
                    color="teal"
                    title="Bạn chưa nhờ ai duyệt thay"
                    description="Khi nghỉ hoặc đi công tác, nhờ một người duyệt thay để đơn không phải chờ."
                />
            ) : (
                phases.map(({ phase, title }) => {
                    const list = own.filter((one) => phaseOf(one) === phase);
                    return (
                        list.length > 0 && (
                            <section key={phase}>
                                <h2 className="mb-2 text-section font-semibold">
                                    {title}
                                </h2>
                                <Card className="divide-y divide-border">
                                    {list.map((one) => (
                                        <Row
                                            key={one.id}
                                            one={one}
                                            who={one.to}
                                            onStop={
                                                phase === "over"
                                                    ? undefined
                                                    : () =>
                                                          stopDelegation(one.id)
                                            }
                                        />
                                    ))}
                                </Card>
                            </section>
                        )
                    );
                })
            )}
        </div>
    );
}

function Row({
    one,
    who,
    onStop,
}: {
    one: Delegation;
    who: string;
    onStop?: () => void;
}) {
    const { start, end, reason, stopped } = one;
    const soon = phaseOf(one) === "soon";
    return (
        <div className="flex flex-wrap items-start gap-3 p-3 text-sm">
            <Avatar id={who} />
            <div className="min-w-0 flex-1 basis-52">
                <p className="font-semibold break-words">
                    {person(who).name}
                    <span className="font-normal text-ink-secondary">
                        , {person(who).title}
                    </span>
                </p>
                <p>
                    {start} đến {end}
                    {stopped && " · đã dừng sớm"}
                </p>
                <p className="break-words text-ink-secondary">
                    {askText(one)}
                    {reason && ` · ${reason}`}
                </p>
            </div>
            {onStop && (
                <ConfirmationDialog
                    trigger={soon ? "Bỏ" : "Dừng sớm"}
                    triggerVariant="outline"
                    triggerSize="small"
                    title={
                        soon
                            ? `Không nhờ ${person(who).name} duyệt thay nữa?`
                            : `Thôi nhờ ${person(who).name} duyệt thay?`
                    }
                    description="Đơn chưa duyệt quay về cho bạn. Đơn đã duyệt thay vẫn giữ nguyên."
                    confirmLabel={soon ? "Không nhờ nữa" : "Thôi nhờ"}
                    onConfirm={onStop}
                />
            )}
        </div>
    );
}

function NewDelegation({
    start: from,
    end: until,
    onClose,
    onAdd,
}: {
    start: string;
    end: string;
    onClose: () => void;
    onAdd: (one: Delegation) => void;
}) {
    const [to, setTo] = useState("");
    const [start, setStart] = useState(from);
    const [end, setEnd] = useState(until);
    const [some, setSome] = useState<string[]>();
    const [limit, setLimit] = useState("");
    const [reason, setReason] = useState(from ? "Nghỉ phép." : "");
    const [tried, setTried] = useState(false);
    const types = liveTypes();
    const [first, last] = [parseDate(start), parseDate(end)];
    const errors = {
        to: to ? undefined : "Chọn người duyệt thay.",
        start: !first
            ? "Chọn ngày bắt đầu."
            : first < parseDate(today)!
              ? "Ngày bắt đầu phải từ hôm nay."
              : undefined,
        end: last ? periodOrder(start, end) : "Chọn ngày kết thúc.",
        types: some && !some.length ? "Chọn ít nhất một loại đơn." : undefined,
    };
    /** Người thay đang giữ bước kế toán hoặc chuyển tiền ở những loại đơn này. */
    const clashes = (role: "approve" | "work") =>
        to
            ? types
                  .filter(
                      ({ name, flow }) =>
                          (!some || some.includes(name)) &&
                          moneyRole(flow, to) === role,
                  )
                  .map(({ name }) => name)
            : [];
    const [checks, pays] = [clashes("approve"), clashes("work")];
    const shown = tried ? errors : { end: last && errors.end };
    return (
        <Card className="grid gap-4 p-4">
            <h2 className="text-section font-semibold">
                Nhờ người duyệt thay
            </h2>
            <Field
                label="Người duyệt thay"
                required
                hint="Người này không duyệt được đơn do chính họ gửi. Những đơn đó chuyển lên cấp trên của bạn."
                error={"to" in shown ? shown.to : undefined}
            >
                {(attributes) => (
                    <Select
                        {...attributes}
                        value={to}
                        onChange={(event) => setTo(event.target.value)}
                    >
                        <option value="">Chọn một người</option>
                        {standIns
                            .filter((id) => id !== me)
                            .map(person)
                            .filter(({ off }) => !off)
                            .map(({ id, name, title }) => (
                                <option key={id} value={id}>
                                    {name}, {title}
                                </option>
                            ))}
                    </Select>
                )}
            </Field>
            <p className="-mt-3 text-sm text-ink-secondary">
                Cần thêm người? Nhờ quản trị cho phép trong Thành viên.
            </p>
            {checks.length > 0 && (
                <Alert
                    tone="warning"
                    title={`${person(to).name} đang giữ bước kế toán kiểm tra`}
                >
                    Có ở: {checks.join(", ")}. Đơn nào người này đã duyệt thay
                    bạn thì bước kế toán chuyển lên cấp trên. Bạn vẫn tạo được.
                </Alert>
            )}
            {pays.length > 0 && (
                <Alert
                    tone="warning"
                    title={`${person(to).name} đang là người chuyển tiền`}
                >
                    Có ở: {pays.join(", ")}. Đơn nào người này đã duyệt thay bạn
                    thì người dự phòng chuyển tiền. Bạn vẫn tạo được.
                </Alert>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
                <Field
                    label="Từ ngày"
                    required
                    error={"start" in shown ? shown.start : undefined}
                >
                    {(attributes) => (
                        <DateInput
                            {...attributes}
                            label="Từ ngày"
                            value={start}
                            onChange={setStart}
                        />
                    )}
                </Field>
                <Field label="Đến ngày" required error={shown.end}>
                    {(attributes) => (
                        <DateInput
                            {...attributes}
                            label="Đến ngày"
                            value={end}
                            onChange={setEnd}
                        />
                    )}
                </Field>
            </div>
            <div className="grid justify-items-start gap-2 text-sm">
                <span className="font-semibold">Loại đơn</span>
                <Segments
                    label="Loại đơn"
                    value={some ? "some" : "all"}
                    options={[
                        { value: "all", label: "Mọi loại đơn" },
                        { value: "some", label: "Chọn loại" },
                    ]}
                    onChange={(value) =>
                        setSome(value === "all" ? undefined : [])
                    }
                />
                {some && (
                    <div className="grid w-full gap-x-4 sm:grid-cols-2">
                        {types.map(({ id, name }) => (
                            <Checkbox
                                key={id}
                                label={name}
                                checked={some.includes(name)}
                                onChange={(event) =>
                                    setSome(
                                        event.target.checked
                                            ? [...some, name]
                                            : some.filter(
                                                  (one) => one !== name,
                                              ),
                                    )
                                }
                            />
                        ))}
                    </div>
                )}
                {"types" in shown && shown.types && (
                    <p role="alert" className="text-error">
                        {shown.types}
                    </p>
                )}
            </div>
            <Field
                label="Tối đa mỗi đơn (đồng)"
                optional
                hint="Để trống là không giới hạn. Đơn vượt mức này chuyển lên cấp trên của bạn."
            >
                {(attributes) => (
                    <Input
                        {...attributes}
                        inputMode="numeric"
                        maxLength={17}
                        className="max-w-md"
                        placeholder="Ví dụ: 100.000.000"
                        value={limit}
                        onChange={(event) =>
                            setLimit(dotted(event.target.value))
                        }
                    />
                )}
            </Field>
            <Field label="Lý do" optional>
                {(attributes) => (
                    <Textarea
                        {...attributes}
                        maxLength={200}
                        value={reason}
                        onChange={(event) => setReason(event.target.value)}
                    />
                )}
            </Field>
            <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={onClose}>
                    Thôi
                </Button>
                <Button
                    onClick={() => {
                        if (Object.values(errors).some(Boolean))
                            return setTried(true);
                        onAdd({
                            id: Date.now(),
                            from: me,
                            to,
                            start,
                            end,
                            types: some ?? [],
                            limit: priceOf(limit),
                            reason: reason.trim(),
                        });
                    }}
                >
                    Nhờ duyệt thay
                </Button>
            </div>
        </Card>
    );
}
