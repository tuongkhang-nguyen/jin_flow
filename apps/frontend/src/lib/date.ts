// Ngày không kèm giờ. Nhập và hiển thị dd/mm/yyyy, trao đổi dữ liệu bằng yyyy-mm-dd.
const typed =
    /^(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{4})$|^(\d{2})(\d{2})(\d{4})$/;

export function parseDate(text: string): string | undefined {
    const match = typed.exec(text.trim());
    if (!match) return;
    const day = Number(match[1] ?? match[4]);
    const month = Number(match[2] ?? match[5]);
    const year = Number(match[3] ?? match[6]);
    if (year < 1900) return;
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return;
    return date.toISOString().slice(0, 10);
}

export function formatDate(iso: string): string {
    return iso.split("-").reverse().join("/");
}

const businessDay = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
});

/** Hôm nay theo múi giờ nghiệp vụ, giống backend, dạng yyyy-mm-dd. */
export function todayIso(now = new Date()) {
    const part = Object.fromEntries(
        businessDay.formatToParts(now).map(({ type, value }) => [type, value]),
    );
    return `${part.year}-${part.month}-${part.day}`;
}

const dateTime = new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
});

/** Thời điểm theo múi giờ của trình duyệt. */
export function formatDateTime(value: string) {
    return dateTime.format(new Date(value));
}

const time = new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
});

/** Giờ và phút theo múi giờ của trình duyệt. */
export function formatTime(value: Date) {
    return time.format(value);
}
