import { useEffect, useRef, useState } from "react";
import { isOk, type ApiResult } from "@/lib/api";
import { apiMessage } from "../session/copy";
import { useSession, type Workspace } from "../session/session";
import { toDefinition, type TypeDraft } from "./typeDraft";

export type Stored = { code: string; revision: number };

export const typesApi = (workspace: Workspace) =>
    `/api/workspaces/${workspace.id}/form-types` as const;

export const isStale = (result: ApiResult) =>
    result.kind === "response" && result.problemCode === "STALE";

/** Ngừng gõ chừng này thì tự lưu. */
const autosaveAfter = 2_000;

/**
 * Lưu bản đang soạn. Mỗi lúc chỉ có một lần gửi, vì số lần sửa phải đi đúng thứ tự.
 * Sau lần lưu đầu thì tự lưu khi ngừng gõ. Khi người khác vừa sửa thì dừng hẳn, không ghi đè.
 */
export function useTypeSaving({
    workspace,
    saved,
    draft,
    paused,
    onCreated,
}: {
    workspace: Workspace;
    saved?: Stored;
    draft: TypeDraft;
    /** Tạm chưa tự lưu, ví dụ khi đang phát hành. */
    paused: boolean;
    onCreated: (code: string) => void;
}) {
    const { call } = useSession();
    // Bản máy chủ đang giữ, hoặc bản mẫu khi chưa lưu lần nào.
    const [clean, setClean] = useState(draft);
    const [code, setCode] = useState(saved?.code);
    const [working, setWorking] = useState(false);
    const [failure, setFailure] = useState<{
        text: string;
        draft: TypeDraft;
    }>();
    const [stale, setStale] = useState(false);
    const [savedAt, setSavedAt] = useState<Date>();
    const latest = useRef(draft);
    const held = useRef(draft);
    const stored = useRef(saved);
    // Lần gửi mất câu trả lời có thể đã được ghi, nên phải gửi lại đúng bản đó trước.
    const lost = useRef<TypeDraft>(undefined);
    const stopped = useRef(false);
    const queue = useRef<Promise<Stored | undefined>>(
        Promise.resolve(undefined),
    );
    useEffect(() => {
        latest.current = draft;
    }, [draft]);

    async function send(next: TypeDraft) {
        const body = {
            name: next.name.trim(),
            definition: toDefinition(next),
        };
        const current = stored.current;
        const result = current
            ? await call("PUT", `${typesApi(workspace)}/${current.code}`, {
                  body: { revision: current.revision, ...body },
              })
            : await call("POST", typesApi(workspace), { body });
        const answered = result.kind === "response";
        if (!isOk(result)) {
            if (current && !answered) lost.current = next;
            if (isStale(result)) {
                stopped.current = true;
                setStale(true);
            } else setFailure({ text: apiMessage(result), draft: next });
            return false;
        }
        lost.current = undefined;
        held.current = next;
        stored.current = current
            ? {
                  code: current.code,
                  revision: (result.body as { revision: number }).revision,
              }
            : { code: (result.body as { code: string }).code, revision: 1 };
        setClean(next);
        setSavedAt(new Date());
        setCode(stored.current.code);
        if (!current) onCreated(stored.current.code);
        return true;
    }

    async function write() {
        const next = latest.current;
        if (stopped.current) return;
        if (stored.current && held.current === next) {
            setFailure(undefined);
            return stored.current;
        }
        setFailure(undefined);
        setWorking(true);
        const again = lost.current;
        const sent =
            again && again !== next
                ? (await send(again)) && (await send(next))
                : await send(next);
        setWorking(false);
        return sent ? stored.current : undefined;
    }

    const dirty = draft !== clean;
    const store = () => (queue.current = queue.current.then(write));
    const latestStore = useRef(store);
    useEffect(() => {
        latestStore.current = store;
    });
    // Bản vừa lưu hỏng thì chờ người dùng bấm thử lại hoặc sửa tiếp.
    const due =
        Boolean(code) &&
        dirty &&
        !stale &&
        !paused &&
        Boolean(draft.name.trim()) &&
        failure?.draft !== draft;
    useEffect(() => {
        if (!due) return;
        const timer = setTimeout(
            () => void latestStore.current(),
            autosaveAfter,
        );
        return () => clearTimeout(timer);
    }, [due, draft]);

    return {
        code,
        dirty,
        working,
        /** Lý do lần lưu gần nhất chưa được. */
        failure: failure?.text,
        /** Người khác vừa sửa loại đơn này, nên trang không lưu nữa. */
        stale,
        stop: () => {
            stopped.current = true;
            setStale(true);
        },
        savedAt,
        /** Trả về bản vừa lưu, hoặc undefined khi chưa lưu được. */
        store,
    };
}
