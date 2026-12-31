/** Chữ và nét của tờ đơn khi in: đen trắng, chữ có chân, không nhỏ hơn 11 pt. Trang tệp đính kèm không dùng. */
export const paperStyle = `
[data-print], [data-print] * { color: #000 !important; border-color: #000 !important; background-color: transparent !important; font-family: "Times New Roman", serif !important; }
[data-print] { font-size: 11pt; line-height: 20px; text-rendering: geometricPrecision; }
[data-print] img { filter: grayscale(1) contrast(1.4); }
[data-printout] { display: none; }
`;
/** Khi in chỉ còn các tờ A4 đã chia sẵn, mỗi tờ đúng một trang giấy. Hụt 0,2 mm để không dư trang trắng. */
export const printStyle = `
@page { size: A4; margin: 0; }
@media print {
    html, body { height: auto !important; margin: 0 !important; padding: 0 !important; overflow: visible !important; background: #fff !important; }
    body > *:not([data-printout]) { display: none !important; }
    [data-printout] { display: block !important; }
    [data-printout] [data-sheet] { height: 296.8mm !important; break-after: page; break-inside: avoid; }
    [data-printout] [data-sheet]:last-child { break-after: auto; }
    [data-printout] * { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
}`;
