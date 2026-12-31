import { useRef, type ComponentProps } from "react";
import { CalendarDays } from "lucide-react";
import { ui } from "@/i18n/ui";
import { formatDate, parseDate } from "@/lib/date";
import { IconButton } from "./button";
import { Input } from "./form";

type DateInputProps = Omit<
    ComponentProps<"input">,
    "type" | "value" | "defaultValue" | "onChange" | "min" | "max"
> & {
    /** Tên trường, dùng để đặt tên cho nút mở lịch. */
    label: string;
    /** Nội dung đang nhập. Dùng parseDate để lấy yyyy-mm-dd khi kiểm tra. */
    value: string;
    onChange: (text: string) => void;
    /** Ngày sớm nhất chọn được trong lịch, dạng yyyy-mm-dd. */
    min?: string;
};

export function DateInput({
    label,
    value,
    onChange,
    onBlur,
    min,
    disabled,
    readOnly,
    ...props
}: DateInputProps) {
    const field = useRef<HTMLInputElement>(null);
    const picker = useRef<HTMLInputElement>(null);

    function openPicker() {
        try {
            picker.current?.showPicker();
        } catch {
            // Trình duyệt chặn hoặc chưa hỗ trợ lịch. Vẫn nhập bằng bàn phím được.
            field.current?.focus();
        }
    }

    return (
        <div className="relative">
            {/* Chỉ làm điểm neo cho lịch của trình duyệt. */}
            <input
                ref={picker}
                type="date"
                tabIndex={-1}
                aria-hidden
                disabled={disabled}
                min={min}
                value={parseDate(value) ?? ""}
                onChange={(event) => {
                    if (event.target.value)
                        onChange(formatDate(event.target.value));
                }}
                className="pointer-events-none absolute inset-0 size-full opacity-0"
            />
            <Input
                {...props}
                ref={field}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder={ui.datePlaceholder}
                disabled={disabled}
                readOnly={readOnly}
                value={value}
                onChange={(event) => onChange(event.target.value)}
                onBlur={(event) => {
                    const iso = parseDate(value);
                    if (iso && formatDate(iso) !== value)
                        onChange(formatDate(iso));
                    onBlur?.(event);
                }}
                className="relative pe-12"
            />
            <IconButton
                label={ui.openCalendar(label)}
                disabled={disabled || readOnly}
                onClick={openPicker}
                className="absolute inset-e-0 top-0"
            >
                <CalendarDays aria-hidden />
            </IconButton>
        </div>
    );
}
