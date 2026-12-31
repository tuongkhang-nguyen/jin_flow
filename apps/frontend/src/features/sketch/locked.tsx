import { cn } from "@/lib/utils";

/** Ô khóa: thấp hơn ô đang điền để đọc được nhiều hơn, chữ dài thì ô tự cao lên. */
export function Locked({
    text,
    cell,
    number,
}: {
    text: string;
    /** Nằm trong bảng. */
    cell?: boolean;
    number?: boolean;
}) {
    return (
        <div
            className={cn(
                "flex min-h-8 w-full min-w-0 items-center rounded-control border border-control bg-surface-muted px-3 py-1 text-sm text-ink",
                cell && "px-2",
                number && "whitespace-nowrap tabular-nums",
                number && cell && "@lg:justify-end",
            )}
        >
            <span className="min-w-0 break-words whitespace-pre-line">
                {text || "Không điền"}
            </span>
        </div>
    );
}
