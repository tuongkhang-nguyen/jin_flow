import { useEffect, useRef, type RefObject } from "react";

/**
 * Đưa focus tới một phần tử chỉ có mặt, hoặc chỉ đứng đúng chỗ, sau lần vẽ kế tiếp.
 * Nhận nhiều bộ chọn, dùng cái đầu tiên tìm thấy.
 */
export function useNextFocus(box: RefObject<HTMLElement | null>) {
    const wanted = useRef<string[]>([]);
    useEffect(() => {
        for (const selector of wanted.current.splice(0)) {
            const target = box.current?.querySelector<HTMLElement>(selector);
            if (!target) continue;
            target.focus();
            return;
        }
    });
    return (...selectors: string[]) => {
        wanted.current = selectors;
    };
}
