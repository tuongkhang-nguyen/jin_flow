// Việc làm sau khi duyệt xong: báo đã làm xong, hoặc chưa làm được và hẹn ngày.
import { useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Alert } from "@/components/ui/feedback";
import { Field, Textarea } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { parseDate } from "@/lib/date";
import type { Request, Step } from "./data";
import { Files } from "./Paper";
import { person, today } from "./people";
import { confirmWords, isHeld, nowOf } from "./status";

/** Các bước của đơn sau khi đổi bước đang làm. */
export const withNow = ({ steps }: Request, change: Partial<Step>) =>
    steps.map((step) => (step.state === "now" ? { ...step, ...change } : step));

export function WorkActions({
    request,
    onDone,
    onStuck,
}: {
    request: Request;
    onDone: (note: string, files: string[]) => void;
    onStuck: (why: string, until: string) => void;
}) {
    const [asking, setAsking] = useState<"done" | "stuck">();
    const [note, setNote] = useState("");
    const [files, setFiles] = useState<string[]>([]);
    const step = nowOf(request);
    const [why, setWhy] = useState(step?.stuck?.why ?? "");
    const [until, setUntil] = useState(step?.stuck?.until ?? "");
    const [tried, setTried] = useState(false);
    const date = parseDate(until);
    const errors = {
        why: why.trim() ? undefined : "Viết lý do để người gửi biết.",
        until: !date
            ? "Chọn ngày dự kiến làm xong."
            : date < parseDate(today)!
              ? "Ngày dự kiến phải từ hôm nay."
              : undefined,
    };
    const close = () => setAsking(undefined);
    if (!step) return null;
    const held = isHeld(request);
    return (
        <>
            <p className="min-w-0 flex-1 basis-40 px-1 text-sm break-words">
                <span className="text-ink-secondary">Việc cần làm:</span>{" "}
                <b>{step.what}</b>
                {held && (
                    <span className="block text-warning">
                        Chưa có bản đã ký nên chưa làm được.
                    </span>
                )}
            </p>
            <Button variant="outline" onClick={() => setAsking("stuck")}>
                Chưa làm được
            </Button>
            {(step.again ?? []).length > 0 && (
                <p className="order-first basis-full rounded-control bg-warning-soft px-3 py-2 text-sm">
                    <b>
                        {person(request.by).name} {confirmWords(request).again}:
                    </b>{" "}
                    {step.again!.at(-1)!.why}
                </p>
            )}
            <Button disabled={held} onClick={() => setAsking("done")}>
                <Check aria-hidden />
                Đã làm xong
            </Button>
            <Dialog
                shown={asking === "done"}
                onDismiss={close}
                title={`Đã làm xong: ${step.what}?`}
                description="Người gửi được báo ngay và đọc được ghi chú của bạn."
                actions={() => (
                    <>
                        <Button variant="outline" onClick={close}>
                            Quay lại
                        </Button>
                        <Button
                            onClick={() => {
                                close();
                                onDone(note.trim(), files);
                            }}
                        >
                            Đã làm xong
                        </Button>
                    </>
                )}
            >
                <div className="grid gap-4">
                    <Field
                        label="Ghi chú"
                        optional
                        hint="Ví dụ: số chứng từ chuyển tiền, nơi nhận đồ."
                    >
                        {(attributes) => (
                            <Textarea
                                {...attributes}
                                maxLength={500}
                                value={note}
                                onChange={(event) =>
                                    setNote(event.target.value)
                                }
                            />
                        )}
                    </Field>
                    <Files names={files} onChange={setFiles} />
                </div>
            </Dialog>
            <Dialog
                shown={asking === "stuck"}
                onDismiss={close}
                title={`Chưa làm được: ${step.what}`}
                description="Đơn vẫn ở mục Cần thực hiện của bạn. Người gửi thấy lý do và ngày dự kiến."
                actions={() => (
                    <>
                        <Button variant="outline" onClick={close}>
                            Quay lại
                        </Button>
                        <Button
                            onClick={() => {
                                if (errors.why || errors.until)
                                    return setTried(true);
                                close();
                                onStuck(why.trim(), until);
                            }}
                        >
                            Báo người gửi
                        </Button>
                    </>
                )}
            >
                <div className="grid gap-4">
                    <Field
                        label="Lý do"
                        required
                        error={tried ? errors.why : undefined}
                    >
                        {(attributes) => (
                            <Textarea
                                {...attributes}
                                maxLength={500}
                                value={why}
                                onChange={(event) => setWhy(event.target.value)}
                            />
                        )}
                    </Field>
                    <Field
                        label="Dự kiến làm xong ngày"
                        required
                        error={tried ? errors.until : undefined}
                    >
                        {(attributes) => (
                            <DateInput
                                {...attributes}
                                label="Dự kiến làm xong ngày"
                                value={until}
                                onChange={setUntil}
                            />
                        )}
                    </Field>
                </div>
            </Dialog>
        </>
    );
}

/** Người gửi xem lại kết quả: đã xong, hoặc chưa xong kèm lý do. */
export function ConfirmDone({
    request,
    onYes,
    onNo,
}: {
    request: Request;
    onYes: () => void;
    onNo: (why: string) => void;
}) {
    const [open, setOpen] = useState(false);
    const [why, setWhy] = useState("");
    const [tried, setTried] = useState(false);
    const close = () => setOpen(false);
    const words = confirmWords(request);
    return (
        <>
            <span className="min-w-0 flex-1 basis-40 max-sm:basis-full px-1 text-sm text-ink-secondary">
                {words.ask}
            </span>
            <Button variant="outline" onClick={() => setOpen(true)}>
                {words.no}
            </Button>
            <Button onClick={onYes}>
                <Check aria-hidden />
                {words.yes}
            </Button>
            <Dialog
                shown={open}
                onDismiss={close}
                title={words.title}
                description="Việc quay lại người đã làm, kèm lời bạn ghi."
                actions={() => (
                    <>
                        <Button variant="outline" onClick={close}>
                            Quay lại
                        </Button>
                        <Button
                            onClick={() => {
                                if (!why.trim()) return setTried(true);
                                close();
                                onNo(why.trim());
                            }}
                        >
                            Báo làm tiếp
                        </Button>
                    </>
                )}
            >
                <Field
                    label={words.label}
                    required
                    error={
                        tried && !why.trim()
                            ? words.error
                            : undefined
                    }
                >
                    {(attributes) => (
                        <Textarea
                            {...attributes}
                            maxLength={500}
                            value={why}
                            onChange={(event) => setWhy(event.target.value)}
                        />
                    )}
                </Field>
            </Dialog>
        </>
    );
}
/** Người xử lý đã báo xong, chờ người gửi xem lại. */
export function DoneNotice({ request }: { request: Request }) {
    const { steps } = request;
    const at = steps.findIndex(({ state }) => state === "now");
    const done = steps
        .slice(0, at)
        .filter(({ act }) => act === "work")
        .at(-1);
    return (
        done && (
            <Alert
                tone="info"
                title={`${person(done.who).name} báo đã làm xong, ${done.when.replace(/^\D+/, "")}`}
            >
                {done.note ? `${done.note} ` : ""}
                {confirmWords(request).hint}
            </Alert>
        )
    );
}
