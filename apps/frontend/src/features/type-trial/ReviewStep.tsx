import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import {
    ChevronRight,
    CircleAlert,
    CircleCheckBig,
    Printer,
    TriangleAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Segments } from "@/components/ui/display";

import { Checkbox, Input, Select } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import type { Typed } from "../requests/forms";
import { root, signsOf, submitted } from "../sketch/bits";
import { stepsOf } from "../sketch/steps";
import {
    alwaysChecked,
    byAmount,
    change,
    everyNode,
    levelsOf,
    maybePays,
    nodeName,
    nodeWho,
    priceOf,
    rulesOf,
    run,
    runText,
} from "../sketch/flow";
import { ActTile } from "../sketch/palette";
import { Paper } from "../sketch/Paper";
import { PrintDialog, PrintPreview } from "../sketch/PaperDialog";
import type { Printable } from "../sketch/PrintSheet";
import {
    behalfNames,
    openDepts,
    keyPeople,
    person,
    today,
    type Behalf,
} from "../sketch/people";
import {
    amountOf,
    approverSees,
    askedOf,
    exampleOf,
    hasAmount,
    hasBudget,
    overBudget,
    typing,
    veiled,
} from "../sketch/sheet";
import { namesOf } from "./FlowList";
import { dotted } from "./FlowPanel";
import { Footer } from "./layout";
import { PayChoice } from "./PayChoice";

import { exampleCode, problemsOf, senders, shown, type Draft, type Problem } from "./trial";

type Done = { id: string; notes: string[]; waiting?: string };
type View = "sender" | "approver" | "print" | "phone";
const views: { value: View; label: string }[] = [
    { value: "sender", label: "Người gửi" },
    { value: "approver", label: "Người duyệt" },
    { value: "print", label: "Bản in" },
    { value: "phone", label: "Điện thoại" },
];

export function ReviewStep({
    draft,
    tried,
    onChange,
    onFix,
    onBack,
    confirmers,
    onPublish,
}: {
    draft: Draft;
    /** Những gì đã điền thử ở bước Nội dung đơn. */
    tried: Typed;
    onChange: (change: Partial<Draft>) => void;
    onFix: (at: Problem["at"]) => void;
    onBack: () => void;
    /** Ai phải đồng ý trước khi áp dụng. Trống là phát hành được ngay. */
    confirmers?: string;
    /** Phát hành, rồi trả về mã loại đơn và những gì đã đổi. */
    onPublish: () => Done;
}) {
    const { name, flow, audience, behalf, top } = draft;
    const fields = draft.fields.map(shown);
    const [open, setOpen] = useState(false);
    const [done, setDone] = useState<Done>();
    const navigate = useNavigate();
    const [printing, setPrinting] = useState(false);
    const [view, setView] = useState<View>("sender");
    const [typed, setTyped] = useState<Typed>(() => ({
        ...exampleOf(draft.fields, {}, draft.sample),
        ...tried,
    }));
    const problems = problemsOf(draft);
    const blocked = problems.filter(({ must }) => must).length;
    const listed = problems.filter(({ pay }) => !pay);
    const asking = maybePays(flow);

    /* Tờ đơn ví dụ do người gửi thử đầu tiên gửi. */
    const by = senders[0]!;
    const steps = stepsOf(
        run(
            flow,
            {
                sender: by,
                amount: amountOf(fields, typed),
                choices: typed,
                over: overBudget(fields, typed),
                top,
            },
            fields,
        ),
        by,
    );
    const signs = signsOf(steps);
    const first = everyNode(flow).find(({ act }) => act === "approve");
    const reading = (
        <Paper
            read
            look={draft}
            {...veiled(askedOf(fields, typed), typed)}
            balance={approverSees(by)}
            by={by}
            code={exampleCode}
            signs={submitted(signs)}
        />
    );

    const doc: Printable = {
        look: draft,
        fields: askedOf(fields, typed),
        typed,
        by,
        code: exampleCode,
        sent: today,
        signs: submitted(signs),
    };

    /* Mỗi mức tiền đang dùng trong điều kiện: một đơn ngay dưới mức, một đơn đúng mức. */
    const withMoney = hasAmount(fields) || byAmount(flow);
    const [cases, setCases] = useState<
        { sender: string; amount: string; over?: boolean }[]
    >(() => {
        const levels = levelsOf(flow).slice(0, 4);
        /** Một đơn dưới mọi mức tiền nhưng vượt ngân sách. */
        const beyond =
            hasBudget(fields) && rulesOf(flow).some(({ over }) => over)
                ? [
                      {
                          sender: "an",
                          amount: dotted(
                              String(
                                  Math.min(4_000_000, (levels[0] ?? 8e6) / 2),
                              ),
                          ),
                          over: true,
                      },
                  ]
                : [];
        if (!levels.length)
            return [
                ...["an", "oanh", "nv5"].map((sender) => ({
                    sender,
                    amount: "5.000.000",
                })),
                ...beyond,
            ];
        const byLevel = levels.flatMap((level, at) => {
            const last = levels[at - 1] ?? 0;
            const under =
                level - 1_000_000 > last
                    ? level - 1_000_000
                    : Math.round((last + level) / 2);
            return [under, level].map((amount) => ({
                sender: "an",
                amount: dotted(String(amount)),
            }));
        });
        return [...byLevel, ...beyond];
    });
    const put = (at: number, next: Partial<(typeof cases)[number]>) =>
        setCases((last) =>
            last.map((one, index) => (index === at ? { ...one, ...next } : one)),
        );
    const after = flow.filter(({ act }) => act === "work");
    const told = everyNode(flow).filter(({ act }) => act === "tell");

    return (
        <>
            <div className="mb-5 grid items-start gap-5 split:grid-cols-[minmax(0,1fr)_27rem]">
                <section
                    aria-label="Xem trước đơn"
                    className="order-last grid min-w-0 gap-3 split:order-first"
                >
                    <div className="flex flex-wrap items-center gap-3">
                        <Segments
                            label="Xem đơn như"
                            value={view}
                            options={views}
                            onChange={setView}
                            className="[&_button]:px-1.5 [&_button]:text-xs shell:[&_button]:px-3 shell:[&_button]:text-sm"
                        />
                        <span className="text-sm text-ink-secondary">
                            Có dữ liệu ví dụ.
                        </span>
                        {view === "print" && (
                            <Button
                                variant="outline"
                                size="small"
                                className="ms-auto"
                                onClick={() => setPrinting(true)}
                            >
                                <Printer aria-hidden />
                                Mở bản in A4
                            </Button>
                        )}
                    </div>
                    {view === "approver" && first?.check.trim() && (
                        <p className="rounded-control bg-info-soft p-3 text-sm text-info">
                            <b>Cần kiểm tra:</b> {first.check}
                        </p>
                    )}
                    {view === "print" ? (
                        <PrintPreview doc={doc} mark="Chưa duyệt xong" />
                    ) : view === "approver" ? (
                        reading
                    ) : (
                        <Paper
                            look={draft}
                            className={
                                view === "phone" ? "max-w-90" : undefined
                            }
                            fields={askedOf(fields, typed)}
                            typed={typed}
                            by={by}
                            signs={signs}
                            onType={(key, value) =>
                                setTyped((last) => ({
                                    ...last,
                                    ...typing(fields, key, value, last),
                                }))
                            }
                        />
                    )}
                </section>
                <div className="grid min-w-0 gap-4">
                    <Part title="Kiểm tra">
                        {listed.length || asking.length ? (
                            <ul className="-mx-4 -mb-4 divide-y divide-border border-t border-border">
                                {asking.map((node) => (
                                    <li key={node.id} className="px-4 py-3">
                                        <PayChoice
                                            node={node}
                                            onChange={(next) =>
                                                onChange({
                                                    flow: change(
                                                        flow,
                                                        node.id,
                                                        next,
                                                    ),
                                                })
                                            }
                                        />
                                    </li>
                                ))}
                                {listed.map(({ text, at, must }, index) => (
                                    <li key={index}>
                                        <button
                                            type="button"
                                            onClick={() => onFix(at)}
                                            className="flex min-h-11 w-full items-center gap-3 px-4 py-2 text-start text-sm hover:bg-surface-muted"
                                        >
                                            {must ? (
                                                <CircleAlert
                                                    aria-hidden
                                                    className="size-4 shrink-0 text-error"
                                                />
                                            ) : (
                                                <TriangleAlert
                                                    aria-hidden
                                                    className="size-4 shrink-0 text-warning"
                                                />
                                            )}
                                            <span className="min-w-0 flex-1 break-words">
                                                <b
                                                    className={
                                                        must
                                                            ? "text-error"
                                                            : "text-warning"
                                                    }
                                                >
                                                    {must
                                                        ? "Phải sửa"
                                                        : "Nên xem"}
                                                    :
                                                </b>{" "}
                                                {text}
                                            </span>
                                            <ChevronRight
                                                aria-hidden
                                                className="size-4 shrink-0 text-ink-muted"
                                            />
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="flex items-center gap-2 text-sm">
                                <CircleCheckBig
                                    aria-hidden
                                    className="size-4 text-success"
                                />
                                Không còn gì phải sửa.
                            </p>
                        )}
                    </Part>
                    <Part
                        title="Ai duyệt trong từng trường hợp"
                        onEdit={() => onFix("approval")}
                    >
                        <table className="block w-full text-sm">
                            <thead className="sr-only">
                                <tr>
                                    <th>Người gửi</th>
                                    <th>Số tiền</th>
                                    <th>Đi qua ai, tối đa bao lâu</th>
                                </tr>
                            </thead>
                            <tbody className="grid divide-y divide-border">
                                {cases.map(({ sender, amount, over }, at) => {
                                    const result = run(
                                        flow,
                                        {
                                            sender,
                                            amount: withMoney
                                                ? (priceOf(amount) ?? 0)
                                                : 0,
                                            choices: typed,
                                            over,
                                            top,
                                        },
                                        fields,
                                    );
                                    const asked = result.stops.filter(
                                        ({ node }) => node.act === "approve",
                                    );
                                    const going = asked.filter(
                                        ({ skipped }) => !skipped,
                                    );
                                    return (
                                        <tr
                                            key={at}
                                            className="grid grid-cols-2 gap-2 py-3 first:pt-0 last:pb-0"
                                        >
                                            <td
                                                className={
                                                    withMoney
                                                        ? undefined
                                                        : "col-span-2"
                                                }
                                            >
                                                <Select
                                                    aria-label={`Người gửi, trường hợp ${at + 1}`}
                                                    className="shell:min-h-9 shell:py-1"
                                                    value={sender}
                                                    onChange={(event) =>
                                                        put(at, {
                                                            sender: event.target
                                                                .value,
                                                        })
                                                    }
                                                >
                                                    {senders.map((id) => (
                                                        <option
                                                            key={id}
                                                            value={id}
                                                        >
                                                            {person(id).name}
                                                        </option>
                                                    ))}
                                                </Select>
                                            </td>
                                            {withMoney && (
                                                <td className="flex items-center gap-2">
                                                    <Input
                                                        aria-label={`Số tiền, trường hợp ${at + 1}`}
                                                        className="text-end shell:min-h-9 shell:py-1"
                                                        inputMode="numeric"
                                                        value={amount}
                                                        onChange={(event) =>
                                                            put(at, {
                                                                amount: dotted(
                                                                    event.target
                                                                        .value,
                                                                ),
                                                            })
                                                        }
                                                    />
                                                    đồng
                                                </td>
                                            )}
                                            <td className="col-span-2">
                                                {over && (
                                                    <span className="block text-warning">
                                                        Đơn này vượt ngân sách
                                                    </span>
                                                )}
                                                <span className="block font-semibold break-words">
                                                    {going
                                                        .map(
                                                            (stop) =>
                                                                namesOf(stop) ||
                                                                stop.problem,
                                                        )
                                                        .join(" → ")}
                                                </span>
                                                <span className="block text-ink-secondary">
                                                    {runText(result)}
                                                </span>
                                                {asked
                                                    .filter(
                                                        ({ skipped }) =>
                                                            skipped,
                                                    )
                                                    .map(
                                                        ({ node, skipped }) => (
                                                            <span
                                                                key={node.id}
                                                                className="block break-words text-ink-secondary"
                                                            >
                                                                {nodeWho(node)}:{" "}
                                                                {skipped![0]!.toLowerCase()}
                                                                {skipped!.slice(
                                                                    1,
                                                                )}
                                                            </span>
                                                        ),
                                                    )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </Part>
                    <Part title="Ai được gửi đơn này">
                        <div id="audience" className="grid gap-2">
                            <Segments
                                label="Ai được gửi đơn này"
                                className="justify-self-start"
                                value={audience ? "some" : "all"}
                                options={[
                                    { value: "all", label: "Mọi người" },
                                    { value: "some", label: "Chọn phòng ban" },
                                ]}
                                onChange={(next) =>
                                    onChange({
                                        audience:
                                            next === "all" ? undefined : [],
                                    })
                                }
                            />
                            {audience && (
                                <div className="grid sm:grid-cols-2">
                                    {openDepts().map((dept) => (
                                        <Checkbox
                                            key={dept}
                                            label={dept}
                                            checked={audience.includes(dept)}
                                            onChange={(event) =>
                                                onChange({
                                                    audience: event.target
                                                        .checked
                                                        ? [...audience, dept]
                                                        : audience.filter(
                                                              (one) =>
                                                                  one !== dept,
                                                          ),
                                                })
                                            }
                                        />
                                    ))}
                                </div>
                            )}
                        </div>
                    </Part>
                    <Part title="Khi người gửi không có cấp trên">
                        <Select
                            aria-label="Khi người gửi không có cấp trên"
                            value={top}
                            onChange={(event) =>
                                onChange({ top: event.target.value })
                            }
                        >
                            <option value="">Không cần duyệt bước đó</option>
                            {keyPeople.filter(({ off }) => !off).map(({ id, name: who, title }) => (
                                <option key={id} value={id}>
                                    {who}, {title} duyệt
                                </option>
                            ))}
                        </Select>
                        {alwaysChecked(flow) && (
                            <p className="text-sm text-ink-secondary">
                                Bước kế toán kiểm tra vẫn luôn có.
                            </p>
                        )}
                    </Part>
                    <Part title="Cho phép nộp hộ">
                        <Select
                            aria-label="Cho phép nộp hộ"
                            value={behalf.mode}
                            onChange={(event) =>
                                onChange({
                                    behalf: {
                                        ...behalf,
                                        mode: event.target
                                            .value as Behalf["mode"],
                                    },
                                })
                            }
                        >
                            {Object.entries(behalfNames).map(
                                ([mode, label]) => (
                                    <option key={mode} value={mode}>
                                        {label}
                                    </option>
                                ),
                            )}
                        </Select>
                        {behalf.mode === "chosen" && (
                            <div className="grid sm:grid-cols-2">
                                {keyPeople.filter(({ off }) => !off).map(({ id, name }) => (
                                    <Checkbox
                                        key={id}
                                        label={name}
                                        checked={behalf.ids.includes(id)}
                                        onChange={(event) =>
                                            onChange({
                                                behalf: {
                                                    ...behalf,
                                                    ids: event.target.checked
                                                        ? [...behalf.ids, id]
                                                        : behalf.ids.filter(
                                                              (one) =>
                                                                  one !== id,
                                                          ),
                                                },
                                            })
                                        }
                                    />
                                ))}
                            </div>
                        )}
                        {behalf.mode !== "none" && (
                            <p className="text-sm text-ink-secondary">
                                Người nộp hộ không tự duyệt đơn đó. Tờ đơn ghi
                                rõ ai nộp hộ.
                            </p>
                        )}
                    </Part>
                    <Part
                        title="Sau khi duyệt xong"
                        onEdit={() => onFix("approval")}
                    >
                        <ul className="grid gap-2 text-sm">
                            {[...after, ...told].map((node) => (
                                <li key={node.id} className="flex gap-2">
                                    <ActTile act={node.act} />
                                    <span>
                                        <b>{nodeWho(node)}</b>{" "}
                                        {node.act === "work"
                                            ? `xử lý: ${nodeName(node)}`
                                            : "được báo tin"}
                                        {asking.includes(node) &&
                                            node.notPays?.trim() && (
                                                <span className="block break-words text-ink-secondary">
                                                    Không chi tiền:{" "}
                                                    {node.notPays.trim()}
                                                </span>
                                            )}
                                    </span>
                                </li>
                            ))}
                            <li className="flex gap-2">
                                <ActTile act="tell" />
                                <span>
                                    <b>Người gửi</b> được báo kết quả
                                </span>
                            </li>
                        </ul>
                        {!after.length && (
                            <p className="text-sm text-ink-secondary">
                                Không có ai phải xử lý tiếp.
                            </p>
                        )}
                    </Part>
                </div>
            </div>
            <Footer
                onBack={onBack}
                next={
                    confirmers ? "Gửi đi xác nhận" : "Phát hành để mọi người dùng"
                }
                nextShort={confirmers ? "Gửi xác nhận" : "Phát hành"}
                disabled={blocked > 0}
                note={
                    blocked
                        ? `Còn ${blocked} việc phải sửa trước khi phát hành.`
                        : confirmers &&
                          `Đơn này chi tiền của công ty. ${confirmers} đồng ý thì đường duyệt mới áp dụng.`
                }
                onNext={() => {
                    setDone(onPublish());
                    setOpen(true);
                }}
            />
            {printing && (
                <PrintDialog
                    doc={doc}
                    turns={[{ steps: submitted(steps) }]}
                    mark="Chưa duyệt xong"
                    onClose={() => setPrinting(false)}
                />
            )}
            <Dialog
                shown={open}
                onDismiss={() => setOpen(false)}
                title={`${done?.waiting !== undefined ? "Đã gửi đi xác nhận" : "Đã phát hành"} “${name.trim()}”`}
                description={
                    done?.waiting !== undefined
                        ? `Đang chờ ${done.waiting || "Kế toán trưởng hoặc Giám đốc"}. Bạn được báo khi có trả lời.`
                        : audience
                        ? `Người thuộc ${audience.join(", ")} gửi được đơn này từ bây giờ.`
                        : "Mọi thành viên gửi được đơn này từ bây giờ."
                }
                actions={() => (
                    <>
                        {done?.waiting === undefined && (
                            <Button
                                variant="outline"
                                onClick={() =>
                                    void navigate(`${root}/tao-don/${done?.id}`)
                                }
                            >
                                Tạo thử một đơn
                            </Button>
                        )}
                        <Button
                            onClick={() =>
                                void navigate(`${root}/loai-don?mo=${done?.id}`)
                            }
                        >
                            Về danh sách loại đơn
                        </Button>
                    </>
                )}
            >
                {() => (
                    <div className="grid gap-2 text-sm">
                        <p className="font-semibold">Thay đổi ở bản này</p>
                        <ul className="list-disc ps-5">
                            {done?.notes.map((note) => (
                                <li key={note}>{note}</li>
                            ))}
                        </ul>
                        <p className="text-ink-secondary">
                            {done?.waiting !== undefined
                                ? "Trong lúc chờ, mọi đơn vẫn đi theo bản đang dùng."
                                : "Đơn đã gửi vẫn đi theo bản cũ."}
                        </p>
                    </div>
                )}
            </Dialog>
        </>
    );
}

function Part({
    title,
    onEdit,
    children,
}: {
    title: string;
    onEdit?: () => void;
    children: ReactNode;
}) {
    return (
        <Card className="grid gap-3 p-4">
            <div className="flex items-center justify-between gap-3">
                <h2 className="text-section font-semibold">{title}</h2>
                {onEdit && (
                    <Button
                        variant="outline"
                        size="small"
                        aria-label={`Sửa: ${title}`}
                        onClick={onEdit}
                    >
                        Sửa
                    </Button>
                )}
            </div>
            {children}
        </Card>
    );
}
