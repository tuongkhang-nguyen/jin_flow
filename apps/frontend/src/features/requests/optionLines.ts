import { fold } from "@/lib/text";

/** Một lựa chọn trong lúc soạn. Dòng trống vẫn giữ mã, vì người dùng có thể xóa hết chữ rồi gõ lại. */
export type Line = { id: string; label: string };

/** Khớp giới hạn ở máy chủ. */
export const optionLimits = { count: 20, length: 100 };

/**
 * Gắn mã cũ cho các dòng vừa sửa. Câu trả lời đã lưu theo mã, nên dòng giữ nguyên chữ thì giữ mã,
 * và dòng được đổi chữ cũng giữ mã. Không chắc thì coi là lựa chọn mới, vì gán nhầm làm câu trả lời cũ đổi nghĩa.
 */
export function matchLines(
    before: Line[],
    labels: string[],
    /** Các lựa chọn lúc bắt đầu sửa, để cắt một dòng rồi dán lại vẫn nhận ra. */
    known: Line[] = [],
): Line[] {
    const ids: (string | undefined)[] = labels.map(() => undefined);
    const left = new Map(before.map((line, at) => [at, line]));
    const take = (line: number, at: number) => {
        ids[line] = left.get(at)?.id;
        left.delete(at);
    };

    const shorter = Math.min(before.length, labels.length);
    let head = 0;
    while (head < shorter && before[head]?.label === labels[head])
        take(head, head++);
    for (
        let tail = 1;
        tail <= shorter - head && before.at(-tail)?.label === labels.at(-tail);
        tail++
    )
        take(labels.length - tail, before.length - tail);
    labels.forEach((label, line) => {
        if (ids[line] || !label.trim()) return;
        const same = [...left].find(
            ([, old]) => old.label.trim() === label.trim(),
        );
        if (same) take(line, same[0]);
    });

    const present = new Set(before.map(({ id }) => id));
    labels.forEach((label, line) => {
        if (ids[line] || !label.trim()) return;
        const back = known.find(
            (old) =>
                old.label.trim() === label.trim() &&
                !present.has(old.id) &&
                !ids.includes(old.id),
        );
        ids[line] = back?.id;
    });

    // Phần còn lại chỉ so trong cùng một chỗ, tức là ngay sau cùng một dòng được giữ.
    const places = new Map<number, { old: number[]; fresh: number[] }>();
    const at = (place: number) => {
        const found = places.get(place) ?? { old: [], fresh: [] };
        places.set(place, found);
        return found;
    };
    let place = -1;
    before.forEach((_, index) => {
        if (left.has(index)) at(place).old.push(index);
        else place = index;
    });
    place = -1;
    labels.forEach((_, line) => {
        if (!ids[line]) at(place).fresh.push(line);
        else {
            const index = before.findIndex(({ id }) => id === ids[line]);
            if (index >= 0) place = index;
        }
    });
    for (const { old, fresh } of places.values()) {
        // Một dòng thành một dòng là đổi chữ. Nhiều dòng thì chỉ nhận khi chữ mới còn chứa chữ cũ.
        const only = old.length === 1 && fresh.length === 1;
        for (const index of old) {
            const line = fresh.find(
                (item) =>
                    !ids[item] &&
                    (only || alike(before[index]?.label, labels[item])),
            );
            if (line !== undefined) take(line, index);
        }
    }
    return labels.map((label, line) => ({
        id: ids[line] ?? crypto.randomUUID(),
        label,
    }));
}

function alike(a = "", b = "") {
    const [short, long] = [fold(a).trim(), fold(b).trim()].sort(
        (x, y) => x.length - y.length,
    ) as [string, string];
    return short.length >= 3 && long.includes(short);
}

/** Phần được lưu: bỏ dòng trống và phần vượt giới hạn. */
export function usedLines(lines: Line[]): Line[] {
    return lines
        .filter(({ label }) => label.trim())
        .slice(0, optionLimits.count)
        .map(({ id, label }) => ({
            id,
            label: label.slice(0, optionLimits.length),
        }));
}

export function linesOf(text: string) {
    // Excel ngăn các cột bằng dấu tab.
    return text.replace(/\t/g, " ").split(/\r?\n/);
}
