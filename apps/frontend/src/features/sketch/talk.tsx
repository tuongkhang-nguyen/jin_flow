// Hỏi đáp trên đơn: ai xem được đơn thì thấy, không in ra giấy.
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { useSketch } from "./context";
import type { Question, Request } from "./data";
import { me, person } from "./people";

const mineToAnswer = ({ to, answer }: Question) => to === me && !answer;

/** Nhãn hỏi đáp của một đơn trong danh sách. */
export function chatTag({ chat = [], seen }: Request) {
    if (chat.some(mineToAnswer)) return "Chờ bạn trả lời";
    const own = chat.filter(({ from }) => from === me);
    if (own.some(({ answer }) => !answer)) return "Chờ trả lời";
    return own.length && !seen ? "Có trả lời mới" : undefined;
}

export function Talk({ request: { no, chat = [] } }: { request: Request }) {
    const { patch, viewer, clock } = useSketch();
    const [text, setText] = useState("");
    const nameOf = (id: string) => (id === viewer ? "Bạn" : person(id).name);
    if (!chat.length) return null;
    return (
        <section className="mt-3 border-t border-border pt-4">
            <h3 className="mb-3 text-section font-semibold">Trao đổi</h3>
            <ul className="grid gap-3 text-sm">
                {chat.map((one, at) => (
                    <li
                        key={at}
                        className="grid gap-2 rounded-panel border border-border p-3"
                    >
                        <div>
                            <p className="text-ink-secondary">
                                <b className="text-ink">{nameOf(one.from)}</b>{" "}
                                hỏi {one.to === viewer ? "bạn" : nameOf(one.to)}{" "}
                                ·{" "}
                                {one.when}
                            </p>
                            <p className="break-words whitespace-pre-line">
                                {one.text}
                            </p>
                        </div>
                        {one.answer ? (
                            <div className="border-s-2 border-primary ps-3">
                                <p className="text-ink-secondary">
                                    <b className="text-ink">{nameOf(one.to)}</b>{" "}
                                    trả lời · {one.answered}
                                </p>
                                <p className="break-words whitespace-pre-line">
                                    {one.answer}
                                </p>
                            </div>
                        ) : one.to === viewer ? (
                            <form
                                className="grid justify-items-end gap-2"
                                onSubmit={(event) => {
                                    event.preventDefault();
                                    if (!text.trim()) return;
                                    patch(
                                        no,
                                        {
                                            chat: chat.map((other) =>
                                                other === one
                                                    ? {
                                                          ...one,
                                                          answer: text.trim(),
                                                          answered: clock,
                                                      }
                                                    : other,
                                            ),
                                        },
                                        "Đã trả lời",
                                    );
                                    setText("");
                                }}
                            >
                                <Textarea
                                    aria-label={`Trả lời ${nameOf(one.from)}`}
                                    placeholder="Viết câu trả lời"
                                    maxLength={500}
                                    value={text}
                                    onChange={(event) =>
                                        setText(event.target.value)
                                    }
                                />
                                <Button
                                    type="submit"
                                    size="small"
                                    disabled={!text.trim()}
                                >
                                    Trả lời
                                </Button>
                            </form>
                        ) : (
                            <p className="font-semibold text-warning">
                                Chờ {nameOf(one.to)} trả lời
                            </p>
                        )}
                    </li>
                ))}
            </ul>
        </section>
    );
}

/** Hỏi người gửi hoặc người đã duyệt trước. Đơn vẫn ở bước hiện tại. */
export function AskDialog({
    request: { no, by, steps, chat = [] },
    onClose,
}: {
    request: Request;
    onClose: () => void;
}) {
    const { patch, viewer, clock } = useSketch();
    const [to, setTo] = useState(by);
    const [text, setText] = useState("");
    const [invalid, setInvalid] = useState(false);
    const before = steps
        .slice(1)
        .filter(({ state, who }) => state === "done" && who !== viewer);
    return (
        <Dialog
            shown
            onDismiss={onClose}
            title="Hỏi thêm"
            description="Đơn vẫn chờ bạn duyệt và hạn vẫn tính. Ai xem được đơn đều đọc được câu hỏi."
            actions={(close) => (
                <>
                    <Button variant="outline" onClick={close}>
                        Quay lại
                    </Button>
                    <Button
                        onClick={() => {
                            if (!text.trim()) return setInvalid(true);
                            patch(
                                no,
                                {
                                    seen: false,
                                    chat: [
                                        ...chat,
                                        {
                                            from: viewer,
                                            to,
                                            text: text.trim(),
                                            when: clock,
                                        },
                                    ],
                                },
                                `Đã hỏi ${person(to).name}`,
                            );
                            onClose();
                        }}
                    >
                        Gửi câu hỏi
                    </Button>
                </>
            )}
        >
            <div className="grid gap-4">
                <Field label="Hỏi ai">
                    {(attributes) => (
                        <Select
                            {...attributes}
                            value={to}
                            onChange={(event) => setTo(event.target.value)}
                        >
                            <option value={by}>
                                {person(by).name}, người đề nghị
                            </option>
                            {before.map(({ who }) => (
                                <option key={who} value={who}>
                                    {person(who).name}, đã duyệt trước bạn
                                </option>
                            ))}
                        </Select>
                    )}
                </Field>
                <Field
                    label="Câu hỏi"
                    required
                    hint={`${text.length}/500 ký tự`}
                    error={
                        invalid && !text.trim() ? "Viết câu hỏi." : undefined
                    }
                >
                    {(attributes) => (
                        <Textarea
                            {...attributes}
                            maxLength={500}
                            value={text}
                            onChange={(event) => setText(event.target.value)}
                        />
                    )}
                </Field>
            </div>
        </Dialog>
    );
}
