/** Các bản sao có sửa của một danh sách. next trống thì xóa mục đó. */
export function replaceAt<T>(items: T[], index: number, next?: T) {
    return items.flatMap((item, at) =>
        at !== index ? [item] : next === undefined ? [] : [next],
    );
}

export function insertAt<T>(items: T[], index: number, item: T) {
    return [...items.slice(0, index), item, ...items.slice(index)];
}

export function moveTo<T>(items: T[], from: number, to: number) {
    const rest = replaceAt(items, from);
    return [
        ...rest.slice(0, to),
        ...items.slice(from, from + 1),
        ...rest.slice(to),
    ];
}
