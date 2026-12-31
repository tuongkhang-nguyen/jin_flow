// Tạo tệp Excel ngay trên trình duyệt, không cần thư viện. Tệp .xlsx là một gói zip gồm vài tệp XML.

/** Date là ô ngày, number là ô số cộng được, còn lại là chữ. */
export type Cell = string | number | Date | undefined;
export type Sheet = {
    name: string;
    columns: { label: string; width?: number; money?: boolean }[];
    rows: Cell[][];
};

const escape = (text: string) =>
    text
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const rels = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const packageRels = "http://schemas.openxmlformats.org/package/2006/relationships";
const types = "application/vnd.openxmlformats-officedocument.spreadsheetml";

/** Cột thứ 0 là A, thứ 26 là AA. */
const letter = (at: number): string =>
    (at >= 26 ? letter(Math.floor(at / 26) - 1) : "") +
    String.fromCharCode(65 + (at % 26));
/** Excel đếm ngày từ 30/12/1899. */
const serial = (date: Date) =>
    Math.round(date.getTime() / 86_400_000) + 25_569;

/* Kiểu ô: 0 thường, 1 tiêu đề, 2 tiền, 3 ngày, 4 số. */
const styles = `${head}<styleSheet xmlns="${main}"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8EDF3"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="5"><xf xfId="0"/><xf xfId="0" fontId="1" fillId="2" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf xfId="0" numFmtId="3" applyNumberFormat="1"/><xf xfId="0" numFmtId="164" applyNumberFormat="1"/><xf xfId="0" numFmtId="0"/></cellXfs></styleSheet>`;

function sheetXml({ columns, rows }: Sheet) {
    const cell = (value: Cell, row: number, at: number, title = false) => {
        const ref = `${letter(at)}${row}`;
        if (value === undefined || value === "") return "";
        if (typeof value === "number")
            return `<c r="${ref}" s="${columns[at]?.money ? 2 : 4}"><v>${value}</v></c>`;
        if (value instanceof Date)
            return `<c r="${ref}" s="3"><v>${serial(value)}</v></c>`;
        return `<c r="${ref}" s="${title ? 1 : 0}" t="inlineStr"><is><t xml:space="preserve">${escape(value)}</t></is></c>`;
    };
    const line = (cells: Cell[], row: number, title = false) =>
        `<row r="${row}">${cells.map((one, at) => cell(one, row, at, title)).join("")}</row>`;
    const end = `${letter(columns.length - 1)}${rows.length + 1}`;
    return `${head}<worksheet xmlns="${main}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${columns
        .map(
            ({ width = 16 }, at) =>
                `<col min="${at + 1}" max="${at + 1}" width="${width}" customWidth="1"/>`,
        )
        .join("")}</cols><sheetData>${line(
        columns.map(({ label }) => label),
        1,
        true,
    )}${rows.map((row, at) => line(row, at + 2)).join("")}</sheetData><autoFilter ref="A1:${end}"/></worksheet>`;
}

const table = Array.from({ length: 256 }, (_, at) => {
    let value = at;
    for (let bit = 0; bit < 8; bit++)
        value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    return value >>> 0;
});
const crc = (bytes: Uint8Array) => {
    let value = 0xffffffff;
    for (const one of bytes) value = table[(value ^ one) & 255]! ^ (value >>> 8);
    return (value ^ 0xffffffff) >>> 0;
};
/** Zip không nén. 0x5c21 là ngày 01/01/2026, tên tệp viết bằng UTF-8. */
function zip(files: [string, string][]) {
    const encoder = new TextEncoder();
    const parts: Uint8Array[] = [];
    const index: Uint8Array[] = [];
    let offset = 0;
    const block = (list: [number, 2 | 4][]) => {
        const bytes = new Uint8Array(list.reduce((sum, [, size]) => sum + size, 0));
        const view = new DataView(bytes.buffer);
        let at = 0;
        for (const [value, size] of list) {
            if (size === 2) view.setUint16(at, value, true);
            else view.setUint32(at, value, true);
            at += size;
        }
        return bytes;
    };
    for (const [path, text] of files) {
        const name = encoder.encode(path);
        const data = encoder.encode(text);
        const same: [number, 2 | 4][] = [
            [20, 2],
            [0x800, 2],
            [0, 2],
            [0, 2],
            [0x5c21, 2],
            [crc(data), 4],
            [data.length, 4],
            [data.length, 4],
            [name.length, 2],
            [0, 2],
        ];
        const local = block([[0x04034b50, 4], ...same]);
        parts.push(local, name, data);
        index.push(
            block([
                [0x02014b50, 4],
                [20, 2],
                ...same,
                [0, 2],
                [0, 2],
                [0, 2],
                [0, 4],
                [offset, 4],
            ]),
            name,
        );
        offset += local.length + name.length + data.length;
    }
    const size = index.reduce((sum, { length }) => sum + length, 0);
    const end = block([
        [0x06054b50, 4],
        [0, 2],
        [0, 2],
        [files.length, 2],
        [files.length, 2],
        [size, 4],
        [offset, 4],
        [0, 2],
    ]);
    return new Blob([...parts, ...index, end] as BlobPart[], {
        type: `${types}.sheet`,
    });
}

/** Tạo tệp rồi tải về máy người dùng. */
export function saveExcel(file: string, sheets: Sheet[]) {
    const ids = sheets.map((_, at) => at + 1);
    const blob = zip([
        [
            "[Content_Types].xml",
            `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${types}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${types}.styles+xml"/>${ids.map((id) => `<Override PartName="/xl/worksheets/sheet${id}.xml" ContentType="${types}.worksheet+xml"/>`).join("")}</Types>`,
        ],
        [
            "_rels/.rels",
            `${head}<Relationships xmlns="${packageRels}"><Relationship Id="rId1" Type="${rels}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
        ],
        [
            "xl/workbook.xml",
            `${head}<workbook xmlns="${main}" xmlns:r="${rels}"><sheets>${sheets.map(({ name }, at) => `<sheet name="${escape(name)}" sheetId="${at + 1}" r:id="rId${at + 1}"/>`).join("")}</sheets></workbook>`,
        ],
        [
            "xl/_rels/workbook.xml.rels",
            `${head}<Relationships xmlns="${packageRels}">${ids.map((id) => `<Relationship Id="rId${id}" Type="${rels}/worksheet" Target="worksheets/sheet${id}.xml"/>`).join("")}<Relationship Id="rId${ids.length + 1}" Type="${rels}/styles" Target="styles.xml"/></Relationships>`,
        ],
        ["xl/styles.xml", styles],
        ...sheets.map((sheet, at): [string, string] => [
            `xl/worksheets/sheet${at + 1}.xml`,
            sheetXml(sheet),
        ]),
    ]);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = file;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
