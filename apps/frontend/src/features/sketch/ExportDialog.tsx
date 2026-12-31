// Hộp xác nhận trước khi tải tệp Excel. Trang Tra cứu đơn chi tiền và Bảng nghỉ cùng dùng.
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlay";
import { useSketch } from "./context";
import { saveExcel, type Sheet } from "./excel";
import { record } from "./journal";

export function ExportDialog({
    shown,
    onClose,
    title,
    file,
    sheets,
    about,
    what,
}: {
    shown: boolean;
    onClose: () => void;
    title: string;
    file: string;
    sheets: Sheet[];
    /** Trong tệp có gì cần giữ kín. */
    about: string;
    /** Ghi vào nhật ký. */
    what: string;
}) {
    const { touch } = useSketch();
    return (
        <Dialog
            shown={shown}
            onDismiss={onClose}
            title={title}
            description="Đúng những dòng đang lọc trên màn hình."
            actions={(close) => (
                <>
                    <Button variant="outline" onClick={close}>
                        Thôi
                    </Button>
                    <Button
                        onClick={() => {
                            saveExcel(file, sheets);
                            record("LIST_EXPORTED", what);
                            close();
                            touch(`Đã tải ${file}`);
                        }}
                    >
                        Tải tệp Excel
                    </Button>
                </>
            )}
        >
            <div className="grid gap-3 text-sm">
                {sheets.map(({ name, columns, rows }) => (
                    <p key={name}>
                        <b>
                            {name}, {rows.length} dòng:
                        </b>{" "}
                        {columns.map(({ label }) => label).join(", ")}.
                    </p>
                ))}
                <p>{about}</p>
                <p className="rounded-control bg-info-soft px-3 py-2 text-info">
                    Lần xuất này được ghi vào nhật ký.
                </p>
            </div>
        </Dialog>
    );
}
