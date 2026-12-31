// Bản giấy đã ký tay: người gửi in rồi gắn vào đơn, người xử lý xem trước khi làm.
import { useState } from "react";
import { useNavigate } from "react-router";
import { Eye, FilePlus2, FileText, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { cn } from "@/lib/utils";
import { FileViewer } from "./attachments";
import { root, useSketch } from "./context";
import { codeOf, person, type Request } from "./data";
import { isOwed, isOwner, nowOf, paperOf } from "./status";

export function SignedCopy({
    request,
    locked,
    onPrint,
}: {
    request: Request;
    /** Chỉ để xem. */
    locked?: boolean;
    onPrint: () => void;
}) {
    const { viewer, clock, patch, trip } = useSketch();
    const navigate = useNavigate();
    const [viewing, setViewing] = useState(false);
    const [asking, setAsking] = useState(false);
    const [why, setWhy] = useState("");
    const [tried, setTried] = useState(false);
    const stage = paperOf(request);
    if (!stage) return null;
    const { no, by, paper, status } = request;
    const file = paper?.file;
    const notes = paper?.notes ?? [];
    const owner = !locked && isOwner(request, viewer);
    const worker =
        !locked && status === "working" && nowOf(request)?.who === viewer;
    const sender = person(by).name;
    const last = notes.at(-1);
    const said =
        stage === "ready" ? (
            <>
                <b>Bản đã ký</b> gắn lúc {paper?.when}
                {worker && ". Xem đủ chữ ký rồi hãy làm."}
            </>
        ) : stage === "redo" ? (
            <>
                <b>
                    {owner
                        ? "Cần bạn gắn lại bản đã ký."
                        : `Chờ ${sender} gắn lại bản đã ký.`}
                </b>{" "}
                {last && `${person(last.who).name}: ${last.why}`}
            </>
        ) : owner ? (
            <>
                <b>
                    {stage === "wait"
                        ? "Chờ bản đã ký."
                        : stage === "missing"
                          ? "Còn thiếu bản đã ký."
                          : "Đơn đã duyệt."}
                </b>{" "}
                In ra, ký tay đủ người, rồi gắn vào đây
                {stage === "wait" && " để đơn được xử lý"}
                {stage === "missing" && " thì đơn mới xong"}.
            </>
        ) : (
            <b>Chờ {sender} gắn bản đã ký.</b>
        );
    function attach() {
        const times = notes.length;
        patch(
            no,
            {
                paper: {
                    ...paper,
                    redo: false,
                    when: clock,
                    file: `ban-da-ky-${codeOf(request)}${times ? `-lan-${times + 1}` : ""}.pdf`,
                },
            },
            "Đã gắn bản đã ký",
        );
        // Đơn chuyển sang nhóm khác, nên giữ đúng đơn này trên màn hình.
        if (!trip) void navigate(`${root}/don-cua-toi/${no}`);
    }
    return (
        <section
            aria-label="Bản đã ký"
            className={cn(
                "flex flex-wrap items-center gap-2 rounded-panel border px-3 py-2 text-sm",
                isOwed(request)
                    ? "border-warning bg-warning-soft"
                    : "border-border",
            )}
        >
            <p className="min-w-52 flex-1 break-words">{said}</p>
            {file && (
                <Button
                    size="small"
                    variant={worker && stage === "ready" ? "primary" : "outline"}
                    onClick={() => setViewing(true)}
                >
                    <Eye aria-hidden />
                    Xem bản đã ký
                </Button>
            )}
            {worker && stage === "ready" && (
                <Button
                    size="small"
                    variant="outline"
                    onClick={() => setAsking(true)}
                >
                    Cần gắn lại
                </Button>
            )}
            {owner && stage !== "ready" && (
                <>
                    <Button size="small" variant="outline" onClick={onPrint}>
                        <Printer aria-hidden />
                        In để ký
                    </Button>
                    <Button size="small" onClick={attach}>
                        <FilePlus2 aria-hidden />
                        {stage === "redo" ? "Gắn lại bản đã ký" : "Gắn bản đã ký"}
                    </Button>
                </>
            )}
            <FileViewer
                name={viewing ? file : undefined}
                onClose={() => setViewing(false)}
            />
            <Dialog
                shown={asking}
                onDismiss={() => setAsking(false)}
                title="Cần gắn lại bản đã ký?"
                description={`${sender} được báo ngay. Đơn chờ tới khi có bản mới.`}
                actions={(close) => (
                    <>
                        <Button variant="outline" onClick={close}>
                            Quay lại
                        </Button>
                        <Button
                            onClick={() => {
                                if (!why.trim()) return setTried(true);
                                setAsking(false);
                                patch(
                                    no,
                                    {
                                        paper: {
                                            ...paper,
                                            redo: true,
                                            notes: [
                                                ...notes,
                                                {
                                                    who: viewer,
                                                    why: why.trim(),
                                                    when: clock,
                                                },
                                            ],
                                        },
                                    },
                                    `Đã báo ${sender} gắn lại`,
                                );
                                setWhy("");
                            }}
                        >
                            Báo người gửi
                        </Button>
                    </>
                )}
            >
                <Field
                    label="Lý do"
                    required
                    hint="Ví dụ: bản chụp bị mờ, thiếu chữ ký giám đốc."
                    error={
                        tried && !why.trim()
                            ? "Viết lý do để người gửi biết."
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
        </section>
    );
}

/** Những lần phải gắn lại, ghi dưới Lịch sử. */
export function SignedNotes({ request: { paper } }: { request: Request }) {
    if (!paper?.notes?.length) return null;
    return (
        <div className="mt-4 border-t border-border pt-4 text-sm">
            <h3 className="mb-2 font-semibold">Bản đã ký</h3>
            <ul className="grid gap-1.5">
                {paper.notes.map(({ who, why, when }, at) => (
                    <li key={at} className="flex gap-2 break-words">
                        <FileText
                            aria-hidden
                            className="mt-0.5 size-4 shrink-0 text-ink-muted"
                        />
                        <span className="min-w-0">
                            {person(who).name} yêu cầu gắn lại, {when}: {why}
                        </span>
                    </li>
                ))}
                {!paper.redo && paper.file && (
                    <li className="ps-6">Bản đang dùng gắn lúc {paper.when}.</li>
                )}
            </ul>
        </div>
    );
}
