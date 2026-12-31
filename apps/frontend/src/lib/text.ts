/** Bỏ dấu và chữ hoa, để tìm "mua hang" cũng ra "Mua hàng". */
export function fold(text: string) {
    return text
        .normalize("NFD")
        .replace(/\p{Mn}/gu, "")
        .replace(/đ/gi, "d")
        .toLowerCase();
}
