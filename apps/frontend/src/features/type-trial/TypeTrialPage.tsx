import { useEffect, useRef, useState } from "react";
import { Link, useBlocker, useNavigate, useParams, useSearchParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlay";
import { ui } from "@/i18n/ui";
import type { Typed } from "../requests/forms";
import { ApprovalStep } from "./ApprovalStep";
import { ContentStep } from "./ContentStep";
import { Stepper } from "./layout";
import { MeterContext, useMeter } from "./meter";
import { ReviewStep } from "./ReviewStep";
import { firstStart, StartStep } from "./StartStep";
import { root, useSketch } from "../sketch/context";
import { draftOf, findType } from "../sketch/data";
import { TypeTile } from "../sketch/palette";
import { me, person } from "../sketch/people";
import {
    confirmersFor,
    keepDraft,
    needsConfirm,
    publishType,
} from "../sketch/typebook";
import type { Draft, Problem } from "./trial";

/**
 * Trang soạn loại đơn: tạo mới hoặc sửa một loại đang có. Chỉ có trong development, mọi thứ nằm trong bộ nhớ.
 * Bỏ bản thử: xóa thư mục này, route trong App.tsx và liên kết trong Showcase.tsx.
 */
export default function TypeTrialPage() {
    const [round, setRound] = useState(0);
    const { typeId } = useParams();
    return (
        <Trial
            key={`${typeId}:${round}`}
            typeId={typeId}
            onRestart={() => {
                window.scrollTo(0, 0);
                setRound((last) => last + 1);
            }}
        />
    );
}

type History = { past: Draft[]; present?: Draft; tag?: string };

function Trial({
    typeId,
    onRestart,
}: {
    /** Loại đơn đang sửa. Trống là tạo mới. */
    typeId?: string;
    onRestart: () => void;
}) {
    const { touch } = useSketch();
    const navigate = useNavigate();
    const [query] = useSearchParams();
    const editing = typeId ? findType(typeId) : undefined;
    /** Loại đơn mà phần đang soạn được lưu vào. */
    const [savedId, setSavedId] = useState(editing?.id);
    const [step, setStep] = useState(
        editing ? (query.get("buoc") === "duyet" ? 2 : 1) : 0,
    );
    const [start, setStart] = useState(firstStart);
    const [made, setMade] = useState<string>();
    const [{ past, present: draft }, setHistory] = useState<History>({
        past: [],
        present: editing && (editing.draft ?? draftOf(editing)),
    });
    /** Bản đã lưu hoặc đã phát hành gần nhất, để biết có gì chưa lưu. */
    const [kept, setKept] = useState<Draft | undefined>(draft);
    const dirty = Boolean(draft) && draft !== kept;
    const free = useRef(false);
    const blocker = useBlocker(
        ({ currentLocation, nextLocation }) =>
            dirty &&
            !free.current &&
            currentLocation.pathname !== nextLocation.pathname,
    );
    const saved = savedId ? findType(savedId) : undefined;
    const live = saved?.state === "live";
    function keep() {
        if (!draft) return;
        setSavedId(keepDraft(savedId, draft));
        setKept(draft);
        touch(
            live
                ? "Đã lưu. Bản đang dùng chưa đổi cho tới khi phát hành"
                : "Đã lưu bản nháp",
        );
    }
    function publish() {
        const { id, waiting } = publishType(savedId, draft!);
        setSavedId(id);
        setKept(draft);
        free.current = true;
        finish();
        touch();
        const { asked, versions } = findType(id)!;
        return {
            id,
            waiting: waiting ? confirmers : undefined,
            notes: asked?.notes ?? versions[0]!.notes,
        };
    }
    /** Ai phải đồng ý thì bản này mới áp dụng, viết thành câu. */
    const confirmers = confirmersFor(me)
        .map(({ id }) => `${person(id).name} (${person(id).title})`)
        .join(" hoặc ");
    const [selected, setSelected] = useState<string>();
    /** Bước hoặc nhánh đang chọn trên sơ đồ. */
    const [stepId, setStepId] = useState<string>();
    const [typed, setTyped] = useState<Typed>({});
    const [hidden, setHidden] = useState(Boolean(editing));
    const { handlers, finish, ...meter } = useMeter();

    useEffect(() => {
        document.title = `${editing ? "Sửa loại đơn" : "Tạo loại đơn"} · ${ui.brand}`;
    }, [editing]);

    function change(next: Partial<Draft>, tag?: string) {
        free.current = false;
        setHistory(({ past, present, tag: last }) =>
            present
                ? {
                      past:
                          tag && tag === last
                              ? past
                              : [...past, present].slice(-50),
                      present: { ...present, ...next },
                      tag,
                  }
                : { past },
        );
    }
    const undo = () =>
        setHistory(({ past, present }) => ({
            past: past.slice(0, -1),
            present: past.at(-1) ?? present,
        }));

    function go(next: number) {
        // Đang sửa thì đã có điểm bắt đầu, lùi nữa là về danh sách.
        if (!next && editing) return void navigate(`${root}/loai-don?mo=${typeId}`);
        setStep(next);
        window.scrollTo(0, 0);
    }

    function fix(at: Problem["at"]) {
        if (at === "audience")
            return document
                .getElementById("audience")
                ?.scrollIntoView({ block: "center" });
        if (at === "approval" || (typeof at === "object" && "step" in at)) {
            setStepId(at === "approval" ? undefined : at.step);
            return go(2);
        }
        setSelected(
            at === "name" ? "head" : at === "add" ? undefined : at.field,
        );
        // Bước Nội dung đơn tự đưa ô được chọn vào tầm nhìn.
        go(1);
    }

    return (
        <MeterContext
            value={{
                ...meter,
                hidden,
                hide: () => setHidden(true),
                restart: onRestart,
            }}
        >
            <div
                {...handlers}
                className="flex min-h-[calc(100dvh-var(--header-height)-var(--bottom-height)-3.25rem)] flex-col shell:min-h-[calc(100dvh-var(--header-height)-4rem)]"
                onKeyDown={(event) => {
                    const typing = (event.target as Element).closest(
                        "input, textarea, select",
                    );
                    if (
                        event.ctrlKey &&
                        event.key.toLowerCase() === "z" &&
                        !typing &&
                        (step === 1 || step === 2) &&
                        past.length
                    ) {
                        event.preventDefault();
                        undo();
                    }
                }}
            >
                <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                    {step > 0 && draft && <TypeTile icon={draft.icon} category={draft.category} color={draft.color} />}
                    <h1 className="min-w-0 text-page font-semibold tracking-tight break-words">
                        {step && draft
                            ? draft.name.trim() || "Loại đơn chưa đặt tên"
                            : "Tạo loại đơn mới"}
                    </h1>
                    {step > 0 && draft?.description.trim() && (
                        <p className="min-w-0 text-sm break-words text-ink-secondary">
                            {draft.description}
                        </p>
                    )}
                    <div className="ms-auto flex flex-wrap items-center gap-2 text-sm">
                        <Link
                            to={`${root}/loai-don`}
                            className="inline-flex min-h-8 items-center px-2 text-info underline-offset-4 hover:underline"
                        >
                            Về Loại đơn
                        </Link>
                        {step > 0 && (
                            <Button
                                variant="outline"
                                size="small"
                                disabled={!dirty}
                                onClick={keep}
                            >
                                {dirty || !kept ? "Lưu nháp" : "Đã lưu"}
                            </Button>
                        )}
                    </div>
                </div>
                {(live || saved?.asked) && step > 0 && (
                    <p className="mb-1 rounded-control bg-info-soft px-3 py-1.5 text-sm text-info">
                        {saved?.asked
                            ? "Một bản đang chờ xác nhận. Gửi lại từ đây thì bản mới thay bản đang chờ."
                            : "Bản đang dùng không đổi cho tới khi bạn phát hành."}
                    </p>
                )}
                <Stepper
                    current={step}
                    ready={Boolean(draft)}
                    onGo={(next) => {
                        if (next !== step) go(next);
                    }}
                />
                {step === 0 || !draft ? (
                    <StartStep
                        start={start}
                        onStart={(next) =>
                            setStart((last) => ({ ...last, ...next }))
                        }
                        made={made}
                        draftName={draft?.name ?? ""}
                        edited={past.length > 0}
                        onMake={(next, key) => {
                            setHistory({ past: [], present: next });
                            setMade(key);
                            setSelected(undefined);
                            setStepId(undefined);
                            setTyped({});
                            go(1);
                        }}
                        onContinue={() => go(1)}
                    />
                ) : step === 1 ? (
                    <ContentStep
                        draft={draft}
                        onChange={change}
                        selected={selected}
                        onSelect={setSelected}
                        typed={typed}
                        onTyped={(next) =>
                            setTyped((last) => ({ ...last, ...next }))
                        }
                        canUndo={past.length > 0}
                        onUndo={undo}
                        onBack={() => go(0)}
                        onNext={() => go(2)}
                    />
                ) : step === 2 ? (
                    <ApprovalStep
                        draft={draft}
                        onChange={change}
                        selected={stepId}
                        onSelect={setStepId}
                        canUndo={past.length > 0}
                        onUndo={undo}
                        onBack={() => go(1)}
                        onNext={() => go(3)}
                    />
                ) : (
                    <ReviewStep
                        draft={draft}
                        tried={typed}
                        onChange={change}
                        onFix={fix}
                        onBack={() => go(2)}
                        confirmers={
                            needsConfirm(savedId, draft)
                                ? confirmers || "Kế toán trưởng hoặc Giám đốc"
                                : undefined
                        }
                        onPublish={publish}
                    />
                )}
            </div>
            <Dialog
                shown={blocker.state === "blocked"}
                onDismiss={() => blocker.reset?.()}
                title="Loại đơn chưa lưu"
                description="Lưu nháp để soạn tiếp sau, hoặc bỏ những gì vừa sửa."
                actions={() => (
                    <>
                        <Button
                            variant="ghost"
                            onClick={() => blocker.proceed?.()}
                        >
                            Bỏ
                        </Button>
                        <Button
                            variant="outline"
                            onClick={() => blocker.reset?.()}
                        >
                            Ở lại
                        </Button>
                        <Button
                            onClick={() => {
                                keep();
                                blocker.proceed?.();
                            }}
                        >
                            Lưu nháp
                        </Button>
                    </>
                )}
            />
        </MeterContext>
    );
}
