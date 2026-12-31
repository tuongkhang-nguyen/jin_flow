// Đường duyệt của đơn chi tiền do quản trị soạn, chờ Kế toán trưởng hoặc Giám đốc xác nhận.
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/display";
import { Field, Textarea } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { FlowWords } from "../type-trial/FlowWords";
import { useSketch } from "./context";
import { person, type RequestType } from "./data";
import { TypeTile } from "./palette";
import { askedOfMe, confirmType, refuseType } from "./typebook";

/** Khung ở đầu Việc cần xử lý. Không có gì chờ thì không hiện. */
export function TypeAsks({ className }: { className?: string }) {
    const [open, setOpen] = useState<string>();
    const list = askedOfMe();
    const opened = list.find(({ id }) => id === open);
    if (!list.length) return null;
    return (
        <div className={className}>
            <Card className="mb-3 grid gap-2 p-3 text-sm">
                <h2 className="font-semibold">
                    Đường duyệt chờ bạn xác nhận ({list.length})
                </h2>
                <ul className="divide-y divide-border">
                    {list.map((type) => (
                        <li
                            key={type.id}
                            className="flex flex-wrap items-center gap-3 py-2 first:pt-0 last:pb-0"
                        >
                            <TypeTile
                                icon={type.icon}
                                category={type.category}
                                color={type.color}
                                size="small"
                            />
                            <span className="min-w-0 flex-1 basis-48">
                                <b className="block break-words">
                                    {type.asked!.draft.name}
                                </b>
                                <span className="text-ink-secondary">
                                    {person(type.asked!.by).name} gửi lúc{" "}
                                    {type.asked!.when}
                                </span>
                            </span>
                            <Button
                                size="small"
                                onClick={() => setOpen(type.id)}
                            >
                                Xem và trả lời
                            </Button>
                        </li>
                    ))}
                </ul>
            </Card>
            {opened && (
                <Answer type={opened} onClose={() => setOpen(undefined)} />
            )}
        </div>
    );
}

function Answer({
    type,
    onClose,
}: {
    type: RequestType;
    onClose: () => void;
}) {
    const { touch } = useSketch();
    const [refusing, setRefusing] = useState(false);
    const [why, setWhy] = useState("");
    const [tried, setTried] = useState(false);
    const { by, when, notes, draft } = type.asked!;
    const running = type.state === "live";
    const finish = (said: string) => {
        onClose();
        touch(said);
    };
    return (
        <Dialog
            shown
            onDismiss={onClose}
            title={`Đường duyệt: ${draft.name}`}
            description={`${person(by).name} gửi lúc ${when}. ${
                running
                    ? "Bạn đồng ý thì đơn gửi từ lúc đó đi theo bản mới, đơn đã gửi không đổi."
                    : "Bạn đồng ý thì nhân viên bắt đầu dùng được loại đơn này."
            }`}
            actions={() =>
                refusing ? (
                    <>
                        <Button
                            variant="outline"
                            onClick={() => setRefusing(false)}
                        >
                            Quay lại
                        </Button>
                        <Button
                            onClick={() => {
                                if (!why.trim()) return setTried(true);
                                refuseType(type.id, why.trim());
                                finish(`Đã báo ${person(by).name}`);
                            }}
                        >
                            Gửi trả lời
                        </Button>
                    </>
                ) : (
                    <>
                        <Button
                            variant="outline"
                            onClick={() => setRefusing(true)}
                        >
                            Không đồng ý
                        </Button>
                        <Button
                            onClick={() => {
                                confirmType(type.id);
                                finish(
                                    `Đã xác nhận, ${draft.name} đi theo bản mới`,
                                );
                            }}
                        >
                            Đồng ý
                        </Button>
                    </>
                )
            }
        >
            <div className="grid gap-4 text-sm">
                <section>
                    <h3 className="mb-1 font-semibold">Thay đổi</h3>
                    <ul className="list-disc ps-5">
                        {notes.map((note) => (
                            <li key={note} className="break-words">
                                {note}
                            </li>
                        ))}
                    </ul>
                </section>
                <div className="grid gap-3 shell:grid-cols-2">
                    {running && (
                        <section className="rounded-control border border-border p-3">
                            <h3 className="mb-2 font-semibold">Đang dùng</h3>
                            <FlowWords flow={type.flow} fields={type.fields} />
                        </section>
                    )}
                    <section className="rounded-control border border-primary p-3">
                        <h3 className="mb-2 font-semibold">
                            {running ? "Sẽ đổi thành" : "Đơn đi qua ai"}
                        </h3>
                        <FlowWords flow={draft.flow} fields={draft.fields} />
                    </section>
                </div>
                {refusing && (
                    <Field
                        label="Vì sao chưa đồng ý"
                        required
                        error={
                            tried && !why.trim()
                                ? "Ghi lý do để người soạn sửa."
                                : undefined
                        }
                    >
                        {(attributes) => (
                            <Textarea
                                {...attributes}
                                rows={2}
                                maxLength={300}
                                value={why}
                                onChange={(event) => setWhy(event.target.value)}
                            />
                        )}
                    </Field>
                )}
            </div>
        </Dialog>
    );
}
