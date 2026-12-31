import { useState, type HTMLAttributes, type ReactNode } from "react";
import {
    ArrowDown,
    ArrowLeft,
    ArrowRight,
    ArrowUp,
    Copy,
    GitFork,
    Plus,
    Trash2,
} from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { Segments } from "@/components/ui/display";
import {
    Checkbox,
    Field,
    Input,
    Select,
    Textarea,
} from "@/components/ui/form";
import { moveTo, replaceAt } from "@/lib/list";
import {
    autoName,
    branchText,

    isMany,
    maybePays,
    newBranch,
    newWho,
    nodeName,
    whoText,
    withWho,
    type Branch,
    type FlowNode,
    type NodeAct,
    type Who,
} from "../sketch/flow";
import { Advanced } from "./FlowList";
import { PayChoice } from "./PayChoice";
import { RuleFields, WhenEditor } from "./WhenEditor";
import { WhoSearch } from "./WhoSearch";
import { ActTile } from "../sketch/palette";
import { holdersOf, keyPeople, person, staff } from "../sketch/people";
import {
    dotted,
    isAsk,
    nameOf,
    type SheetField,
} from "../sketch/sheet";
import { optionFields } from "./trial";
import type { Piece } from "./useGapDrag";

const pieces: { act: NodeAct; label: string; about: string }[] = [
    { act: "approve", label: "Người duyệt", about: "Đồng ý, trả lại hoặc từ chối." },
    { act: "tell", label: "Báo tin", about: "Cho biết, không cần làm gì." },
    {
        act: "work",
        label: "Giao việc",
        about: "Làm sau khi duyệt xong, như đặt hàng, chuyển tiền. Luôn đứng sau người duyệt cuối.",
    },
];

export function AddStepTab({
    where,
    inBranch,
    handle,
    wasDrag,
    onAdd,
}: {
    where: string;
    /** Đang thêm vào trong một nhánh. */
    inBranch: boolean;
    handle: (piece: Piece) => HTMLAttributes<HTMLElement>;
    wasDrag: () => boolean;
    onAdd: (act: NodeAct) => void;
}) {
    return (
        <div className="grid min-h-0 flex-1 content-start gap-3 overflow-y-auto p-3 text-sm">
            <p
                role="status"
                className="rounded-control bg-surface-muted px-3 py-2 font-semibold"
            >
                {where}
            </p>
            <ul className="grid gap-2">
                {pieces.map(({ act, label, about }) => (
                    <li key={act}>
                        <button
                            type="button"
                            title="Bấm để thêm, hoặc kéo sang sơ đồ."
                            {...handle({ act, label })}
                            onClick={() => {
                                if (!wasDrag()) onAdd(act);
                            }}
                            className="flex w-full cursor-grab items-start gap-3 rounded-control border border-border p-2.5 text-start select-none hover:border-primary"
                        >
                            <ActTile act={act} size="small" />
                            <span>
                                <span className="block font-semibold">
                                    {label}
                                </span>
                                <span className="text-ink-secondary">
                                    {about}
                                </span>
                            </span>
                        </button>
                    </li>
                ))}
            </ul>
            <Advanced>
                <Button
                    variant="outline"
                    size="small"
                    disabled={inBranch}
                    onClick={() => onAdd("fork")}
                >
                    <GitFork aria-hidden />
                    Thêm chỗ rẽ nhánh
                </Button>
                {inBranch && (
                    <p className="text-ink-secondary">
                        Trong một nhánh không rẽ tiếp được.
                    </p>
                )}
            </Advanced>
        </div>
    );
}

function Frame({
    children,
    actions,
}: {
    children: ReactNode;
    actions: ReactNode;
}) {
    return (
        <>
            <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto p-3">
                {children}
            </div>
            <div className="flex items-center border-t border-border p-1">
                {actions}
            </div>
        </>
    );
}

function WhoPicker({
    label,
    act,
    who,
    onChange,
    onRemove,
}: {
    label: string;
    act: NodeAct;
    who: Who;
    onChange: (next: Who, mode?: FlowNode["mode"]) => void;
    onRemove?: () => void;
}) {
    const blank = who.kind === "person" && !who.id;
    const [open, setOpen] = useState(blank);
    const holders = who.kind === "position" ? holdersOf(who.title) : [];
    const about =
        who.kind === "person" && who.id
            ? person(who.id).title
            : holders.length > 1
              ? `${holders.length} người giữ`
              : holders[0]?.name;
    return (
        <div className="grid gap-2 text-sm">
            {open || blank ? (
                <WhoSearch
                    focus
                    label={label}
                    askMode={act === "approve"}
                    sender={act === "work"}
                    onPick={(next, mode) => {
                        setOpen(false);
                        onChange(next, mode);
                    }}
                    onCancel={blank ? undefined : () => setOpen(false)}
                />
            ) : (
                <>
                    <span className="font-semibold">{label}</span>
                    <div className="flex items-center gap-1 rounded-control border border-control ps-3">
                        <span className="min-w-0 flex-1 py-1.5 break-words">
                            <b>{whoText(who) || "Người gửi chọn trong danh sách"}</b>
                            {about && (
                                <span className="block text-ink-secondary">
                                    {about}
                                </span>
                            )}
                        </span>
                        <Button
                            variant="ghost"
                            size="small"
                            aria-label={`${label}: đổi người`}
                            onClick={() => setOpen(true)}
                        >
                            Đổi
                        </Button>
                    </div>
                </>
            )}
            {onRemove && (
                <Button
                    variant="ghost"
                    size="small"
                    className="justify-self-start"
                    onClick={onRemove}
                >
                    <Trash2 aria-hidden />
                    Bỏ người này
                </Button>
            )}
            {!open && who.kind === "person" && who.id && (
                <p className="text-ink-secondary">{personHint}</p>
            )}
            {who.kind === "pick" && (
                <fieldset>
                    <legend className="font-semibold">
                        Người gửi được chọn ai
                    </legend>
                    <div className="max-h-48 overflow-y-auto rounded-control border border-border px-2">
                        {keyPeople.filter(({ off }) => !off).map(({ id, name, title }) => (
                            <Checkbox
                                key={id}
                                label={`${name}, ${title}`}
                                checked={who.ids.includes(id)}
                                onChange={() =>
                                    onChange({
                                        ...who,
                                        ids: who.ids.includes(id)
                                            ? who.ids.filter((one) => one !== id)
                                            : [...who.ids, id],
                                    })
                                }
                            />
                        ))}
                    </div>
                </fieldset>
            )}
        </div>
    );
}
export const personHint =
    "Người này nghỉ việc hoặc đổi vị trí thì phải sửa lại. Chọn theo chức vụ sẽ bền hơn.";

/** Ô tên bước. Chưa tự sửa thì tên đi theo người được chọn. */
function NameField({
    node,
    onChange,
}: {
    node: FlowNode;
    onChange: (change: Partial<FlowNode>, tag?: string) => void;
}) {
    const [cleared, setCleared] = useState(false);
    return (
        <Field
            label={node.act === "work" ? "Việc cần làm" : "Tên bước"}
            hint={
                node.act === "work"
                    ? undefined
                    : "Tự đặt theo người được chọn, sửa được."
            }
        >
            {(attributes) => (
                <Input
                    {...attributes}
                    maxLength={60}
                    placeholder={
                        node.act === "work" ? "Ví dụ: Đặt hàng" : autoName(node)
                    }
                    value={
                        cleared || node.act === "work"
                            ? node.name
                            : nodeName(node)
                    }
                    onBlur={() => setCleared(false)}
                    onChange={({ target: { value } }) => {
                        setCleared(!value);
                        onChange({ name: value, named: Boolean(value) }, "name");
                    }}
                />
            )}
        </Field>
    );
}

export function StepTab({
    node,
    fields,
    first,
    last,
    onChange,
    onMove,
    onCopy,
    onRemove,
    onAddAmount,
}: {
    node: FlowNode;
    fields: SheetField[];
    onAddAmount: () => void;
    first: boolean;
    last: boolean;
    onChange: (change: Partial<FlowNode>, tag?: string) => void;
    onMove: (by: number) => void;
    onCopy: () => void;
    onRemove: () => void;
}) {
    const { act, who, others, mode } = node;
    const approve = act === "approve";
    const tell = act === "tell";
    const days = (
        key: "days" | "remind",
        label: string,
        hint: string,
        disabled = false,
    ) => (
        <Field label={label} hint={hint}>
            {(attributes) => (
                <Input
                    {...attributes}
                    inputMode="numeric"
                    maxLength={2}
                    disabled={disabled}
                    value={node[key]}
                    onChange={(event) =>
                        onChange(
                            { [key]: event.target.value.replace(/\D/g, "") },
                            key,
                        )
                    }
                />
            )}
        </Field>
    );
    const check = (
        <Field
            label={
                approve ? "Người duyệt cần kiểm tra gì" : "Người xử lý cần làm gì"
            }
            hint={approve ? "Hiện cho người duyệt khi mở đơn." : undefined}
        >
            {(attributes) => (
                <Textarea
                    {...attributes}
                    maxLength={200}
                    value={node.check}
                    onChange={(event) =>
                        onChange({ check: event.target.value }, "check")
                    }
                />
            )}
        </Field>
    );
    return (
        <Frame
            actions={
                <>
                    <IconButton
                        label="Lên"
                        title="Chuyển lên"
                        size="small"
                        disabled={first}
                        onClick={() => onMove(-1)}
                    >
                        <ArrowUp aria-hidden />
                    </IconButton>
                    <IconButton
                        label="Xuống"
                        title="Chuyển xuống"
                        size="small"
                        disabled={last}
                        onClick={() => onMove(1)}
                    >
                        <ArrowDown aria-hidden />
                    </IconButton>
                    <Button
                        variant="ghost"
                        size="small"
                        className="ms-auto"
                        onClick={onCopy}
                    >
                        <Copy aria-hidden />
                        Nhân bản
                    </Button>
                    <Button variant="ghost" size="small" onClick={onRemove}>
                        <Trash2 aria-hidden />
                        Xóa
                    </Button>
                </>
            }
        >
            {act === "work" && <NameField node={node} onChange={onChange} />}
            <WhoPicker
                label={approve ? "Ai duyệt" : tell ? "Báo cho ai" : "Ai làm"}
                act={act}
                who={who}
                onChange={(next, picked) =>
                    onChange(withWho(node, next, picked))
                }
            />
            {approve && (others.length > 0 || isMany(who)) && (
                <Segments
                    label="Cần mấy người đồng ý"
                    className="justify-self-start"
                    value={mode}
                    options={[
                        { value: "any", label: "Một người là đủ" },
                        { value: "all", label: "Cần tất cả" },
                    ]}
                    onChange={(next) => onChange({ mode: next })}
                />
            )}
            <WhenEditor
                when={node.when}
                fields={fields}
                onChange={(next, tag) => onChange({ when: next }, tag)}
                onAddAmount={onAddAmount}
            />
            {act === "work" && who.kind === "sender" && (
                <Segments
                    label="Người gửi xác nhận gì"
                    className="justify-self-start"
                    value={node.goods ? "goods" : "done"}
                    options={[
                        { value: "done", label: "Việc đã xong" },
                        { value: "goods", label: "Đã nhận đủ hàng" },
                    ]}
                    onChange={(next) => onChange({ goods: next === "goods" })}
                />
            )}
            {act === "work" && who.kind !== "sender" && (
                <Field
                    label="Người dự phòng"
                    hint="Làm bước này khi người chính không được làm. Để trống thì báo quản trị chọn người."
                >
                    {(attributes) => (
                        <Select
                            {...attributes}
                            value={node.backup}
                            onChange={(event) =>
                                onChange({ backup: event.target.value })
                            }
                        >
                            <option value="">Chưa chọn</option>
                            {staff()
                                .filter(
                                    ({ id }) =>
                                        who.kind !== "person" || id !== who.id,
                                )
                                .map(({ id, name, title }) => (
                                    <option key={id} value={id}>
                                        {name}, {title}
                                    </option>
                                ))}
                        </Select>
                    )}
                </Field>
            )}
            {!tell &&
                days(
                    "days",
                    "Thời hạn (ngày làm việc)",
                    "Để trống là không đặt hạn.",
                )}
            {act !== "work" && <NameField node={node} onChange={onChange} />}
            {act === "work" && check}
            {act === "work" && who.kind !== "sender" && (
                <div>
                    <Checkbox
                        label="Bước này chi tiền của công ty"
                        checked={node.pays}
                        onChange={(event) =>
                            onChange({
                                pays: event.target.checked,
                                notPays: undefined,
                            })
                        }
                    />
                    <p className="text-sm text-ink-secondary">
                        {node.pays
                            ? "Phải có kế toán kiểm tra trước bước này. Người gửi và người đã duyệt không được làm, khi đó giao cho người dự phòng."
                            : "Bật khi bước này chuyển khoản, trả tiền mặt hoặc thanh toán cho người khác."}
                    </p>
                </div>
            )}
            {maybePays([node]).length > 0 && (
                <PayChoice node={node} onChange={onChange} />
            )}
            {!tell && !node.pays && who.kind !== "sender" && (
                <div>
                    <Checkbox
                        label={
                            approve
                                ? "Luôn cần một người khác kiểm tra"
                                : "Không để người gửi tự làm"
                        }
                        checked={node.always}
                        onChange={(event) =>
                            onChange({ always: event.target.checked })
                        }
                    />
                    <p className="text-sm text-ink-secondary">
                        {approve
                            ? "Bước này không bị bỏ qua. Người duyệt đã tham gia đơn thì chuyển lên cấp trên."
                            : "Đơn có bước kiểm tra tiền thì người đã duyệt cũng không được làm. Khi đó giao cho người dự phòng."}
                    </p>
                </div>
            )}
            {tell && (
                <Others
                    act={act}
                    others={others}
                    label="Báo thêm người"
                    onChange={(next) => onChange({ others: next })}
                />
            )}
            {approve && (
                <details className="rounded-control border border-border [&[open]>summary]:border-b">
                    <summary className="min-h-11 cursor-pointer border-border px-3 py-2.5 text-sm font-semibold">
                        Tùy chọn khác
                    </summary>
                    <div className="grid gap-4 p-3">
                        {check}
                        <Others
                            act={act}
                            others={others}
                            label="Thêm người duyệt cùng lúc"
                            onChange={(next) => onChange({ others: next })}
                        />
                        {days(
                            "remind",
                            "Nhắc trước (ngày)",
                            Number(node.days)
                                ? "Để trống là không nhắc."
                                : "Đặt thời hạn trước.",
                            !Number(node.days),
                        )}
                        <div>
                            <Checkbox
                                label="Quá hạn thì chuyển lên cấp trên"
                                checked={node.escalate}
                                disabled={!Number(node.days)}
                                onChange={(event) =>
                                    onChange({ escalate: event.target.checked })
                                }
                            />
                        </div>
                        <fieldset>
                            <legend className="text-sm font-semibold">
                                Người duyệt được làm gì
                            </legend>
                            <Checkbox
                                label="Trả lại để sửa"
                                checked={node.canReturn}
                                onChange={(event) =>
                                    onChange({
                                        canReturn: event.target.checked,
                                    })
                                }
                            />
                            <Checkbox
                                label="Từ chối"
                                checked={node.canReject}
                                onChange={(event) =>
                                    onChange({
                                        canReject: event.target.checked,
                                    })
                                }
                            />
                            <Checkbox
                                label="Bắt buộc ghi ý kiến"
                                checked={node.mustComment}
                                onChange={(event) =>
                                    onChange({
                                        mustComment: event.target.checked,
                                    })
                                }
                            />
                        </fieldset>
                        <fieldset>
                            <legend className="text-sm font-semibold">
                                Điền thêm ô nào của đơn
                            </legend>
                            <div className="max-h-40 overflow-y-auto">
                                {fields.filter(isAsk).map((field) => (
                                    <Checkbox
                                        key={field.id}
                                        label={nameOf(field)}
                                        checked={node.fills.includes(field.id)}
                                        onChange={(event) =>
                                            onChange({
                                                fills: event.target.checked
                                                    ? [...node.fills, field.id]
                                                    : node.fills.filter(
                                                          (id) =>
                                                              id !== field.id,
                                                      ),
                                            })
                                        }
                                    />
                                ))}
                            </div>
                        </fieldset>
                        <Field label="Không tìm được người thì">
                            {(attributes) => (
                                <Select
                                    {...attributes}
                                    value={node.missing}
                                    onChange={(event) =>
                                        onChange({
                                            missing: event.target
                                                .value as FlowNode["missing"],
                                        })
                                    }
                                >
                                    <option value="admin">Báo quản trị</option>
                                    <option value="up">
                                        Chuyển lên cấp trên
                                    </option>
                                </Select>
                            )}
                        </Field>
                    </div>
                </details>
            )}
        </Frame>
    );
}

function Others({
    act,
    others,
    label,
    onChange,
}: {
    act: NodeAct;
    others: Who[];
    label: string;
    onChange: (next: Who[]) => void;
}) {
    return (
        <div className="grid gap-3">
            {others.map((who, at) => (
                <WhoPicker
                    key={at}
                    act={act}
                    label={`Người thứ ${at + 2}`}
                    who={who}
                    onChange={(next) => onChange(replaceAt(others, at, next))}
                    onRemove={() => onChange(replaceAt(others, at))}
                />
            ))}
            <Button
                variant="outline"
                size="small"
                className="justify-self-start"
                disabled={others.length >= 4}
                onClick={() => onChange([...others, newWho("person")])}
            >
                <Plus aria-hidden />
                {label}
            </Button>
        </div>
    );
}

export function ForkTab({
    node,
    fields,
    onChange,
    onOpen,
    onCopy,
    onRemove,
}: {
    node: FlowNode;
    fields: SheetField[];
    onChange: (change: Partial<FlowNode>, tag?: string) => void;
    /** Mở một nhánh để sửa. */
    onOpen: (branch: string) => void;
    onCopy: () => void;
    onRemove: () => void;
}) {
    const { branches } = node;
    return (
        <Frame
            actions={
                <>
                    <Button
                        variant="ghost"
                        size="small"
                        className="ms-auto"
                        onClick={onCopy}
                    >
                        <Copy aria-hidden />
                        Nhân bản
                    </Button>
                    <Button variant="ghost" size="small" onClick={onRemove}>
                        <Trash2 aria-hidden />
                        Xóa chỗ rẽ
                    </Button>
                </>
            }
        >
            <Field label="Tên chỗ rẽ nhánh">
                {(attributes) => (
                    <Input
                        {...attributes}
                        maxLength={60}
                        placeholder="Ví dụ: Theo số tiền"
                        value={node.name}
                        onChange={(event) =>
                            onChange({ name: event.target.value }, "name")
                        }
                    />
                )}
            </Field>
            <div className="grid gap-1.5 text-sm">
                <span className="font-semibold">Các nhánh</span>
                <span className="text-ink-secondary">
                    Xét từ trái sang phải, đơn vào nhánh đúng đầu tiên.
                </span>
                {branches.map((branch) => (
                    <button
                        key={branch.id}
                        type="button"
                        onClick={() => onOpen(branch.id)}
                        className="flex min-h-11 items-center gap-2 rounded-control border border-border px-2.5 py-1.5 text-start hover:border-primary"
                    >
                        <span className="min-w-0 flex-1">
                            <span className="block font-semibold break-words">
                                {branch.name.trim() || "Chưa đặt tên"}
                            </span>
                            <span className="text-ink-secondary">
                                {branchText(branch, fields) ||
                                    "Chưa có điều kiện"}
                            </span>
                        </span>
                        <ArrowRight
                            aria-hidden
                            className="size-4 text-ink-muted"
                        />
                    </button>
                ))}
                <Button
                    variant="outline"
                    size="small"
                    className="justify-self-start"
                    disabled={branches.length >= 5}
                    onClick={() => {
                        const branch = newBranch({
                            name: `Nhánh ${branches.length}`,
                        });
                        onChange({
                            branches: [
                                ...branches.slice(0, -1),
                                branch,
                                ...branches.slice(-1),
                            ],
                        });
                        onOpen(branch.id);
                    }}
                >
                    <Plus aria-hidden />
                    Thêm nhánh
                </Button>
            </div>
        </Frame>
    );
}

export function BranchTab({
    fork,
    branch,
    fields,
    onChange,
    onFork,
    onBack,
    onAddAmount,
    onAddStep,
}: {
    /** Thêm một người duyệt vào cuối nhánh này. */
    onAddStep: () => void;
    fork: FlowNode;
    branch: Branch;
    fields: SheetField[];
    onChange: (change: Partial<Branch>, tag?: string) => void;
    /** Đổi chỗ hoặc xóa nhánh. */
    onFork: (branches: Branch[]) => void;
    onBack: () => void;
    onAddAmount: () => void;
}) {
    const { by } = branch;
    const { branches } = fork;
    const index = branches.indexOf(branch);
    const rest = by === "rest";
    const options = optionFields(fields);
    return (
        <Frame
            actions={
                <>
                    <IconButton
                        label="Sang trái"
                        title="Xét trước"
                        size="small"
                        disabled={rest || !index}
                        onClick={() =>
                            onFork(moveTo(branches, index, index - 1))
                        }
                    >
                        <ArrowLeft aria-hidden />
                    </IconButton>
                    <IconButton
                        label="Sang phải"
                        title="Xét sau"
                        size="small"
                        disabled={rest || index >= branches.length - 2}
                        onClick={() =>
                            onFork(moveTo(branches, index, index + 1))
                        }
                    >
                        <ArrowRight aria-hidden />
                    </IconButton>
                    <Button
                        variant="ghost"
                        size="small"
                        className="ms-auto"
                        disabled={rest || branches.length <= 2}
                        onClick={() => {
                            onFork(replaceAt(branches, index));
                            onBack();
                        }}
                    >
                        <Trash2 aria-hidden />
                        Xóa nhánh
                    </Button>
                </>
            }
        >
            <Button
                variant="ghost"
                size="small"
                className="-ms-1 justify-self-start"
                onClick={onBack}
            >
                <ArrowLeft aria-hidden />
                Về chỗ rẽ nhánh
            </Button>
            <Field label="Tên nhánh">
                {(attributes) => (
                    <Input
                        {...attributes}
                        maxLength={40}
                        value={branch.name}
                        onChange={(event) =>
                            onChange({ name: event.target.value }, "name")
                        }
                    />
                )}
            </Field>
            {rest ? (
                <p className="text-sm text-ink-secondary">
                    Nhánh này nhận mọi đơn không vào các nhánh trước, nên không
                    cần điều kiện và luôn đứng cuối.
                </p>
            ) : (
                <>
                    <Field label="Xét theo">
                        {(attributes) => (
                            <Select
                                {...attributes}
                                value={by}
                                onChange={(event) =>
                                    onChange({
                                        by: event.target.value as Branch["by"],
                                        field: options[0]?.id ?? "",
                                        options: [],
                                    })
                                }
                            >
                                <option value="money">Tổng tiền của đơn</option>
                                <option
                                    value="option"
                                    disabled={!options.length}
                                >
                                    Lựa chọn trên đơn
                                    {!options.length &&
                                        " (đơn chưa có ô phù hợp)"}
                                </option>
                                <option value="dept">
                                    Phòng ban của người gửi
                                </option>
                            </Select>
                        )}
                    </Field>
                    <RuleFields
                        rule={branch}
                        fields={fields}
                        onChange={onChange}
                        onAddAmount={onAddAmount}
                    />
                    <p
                        role="status"
                        className="rounded-control bg-surface-muted p-3 text-sm font-semibold"
                    >
                        {branchText(branch, fields) || "Chưa có điều kiện"}
                    </p>
                </>
            )}
            <Button
                variant="secondary"
                size="small"
                className="justify-self-start"
                onClick={onAddStep}
            >
                <Plus aria-hidden />
                Thêm người duyệt vào nhánh này
            </Button>
        </Frame>
    );
}

export { dotted };
