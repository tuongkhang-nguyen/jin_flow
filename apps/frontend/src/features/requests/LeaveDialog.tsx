import { useEffect, useState } from "react";
import { useBlocker, type Blocker } from "react-router";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlay";
import { typeCopy as copy } from "./formCopy";

/** Giữ người dùng lại khi còn thay đổi chưa lưu. stays cho biết địa chỉ mới vẫn thuộc trang này. */
export function useLeaveGuard(
    dirty: boolean,
    stays: (pathname: string) => boolean,
) {
    useEffect(() => {
        if (!dirty) return;
        const warn = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [dirty]);
    return useBlocker(
        ({ nextLocation }) => dirty && !stays(nextLocation.pathname),
    );
}

export function LeaveDialog({
    blocker,
    save,
    onFailed,
}: {
    blocker: Blocker;
    /** Trả về false khi chưa lưu được. Trang tự báo lý do. */
    save: () => Promise<boolean>;
    onFailed?: () => void;
}) {
    const [saving, setSaving] = useState(false);

    async function saveAndLeave() {
        setSaving(true);
        const done = await save();
        setSaving(false);
        if (done) blocker.proceed?.();
        else {
            blocker.reset?.();
            onFailed?.();
        }
    }

    return (
        <Dialog
            shown={blocker.state === "blocked"}
            onDismiss={() => blocker.reset?.()}
            title={copy.leaveTitle}
            description={copy.leaveHelp}
            actions={(close) => (
                <>
                    <Button
                        variant="ghost"
                        disabled={saving}
                        onClick={() => blocker.proceed?.()}
                    >
                        {copy.discard}
                    </Button>
                    <Button
                        variant="outline"
                        loading={saving}
                        onClick={() => void saveAndLeave()}
                    >
                        {copy.saveAndLeave}
                    </Button>
                    <Button disabled={saving} onClick={close}>
                        {copy.stay}
                    </Button>
                </>
            )}
        />
    );
}
