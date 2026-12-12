/**
 * A minimal .xlsx writer.
 *
 * An xlsx file is a ZIP of XML parts. Rather than pull in SheetJS - the npm
 * `xlsx` build is still 0.18.5, which carries CVE-2023-30533 - this writes the
 * handful of parts Excel needs and stores them in a ZIP with no compression.
 * Stored entries are legal ZIP and keep the code to one CRC32 plus fixed-size
 * headers, with no deflate dependency.
 *
 * Scope is deliberately narrow: strings and numbers in a single sheet.
 */

type Cell = string | number | null;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC_TABLE[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/** Growable little-endian byte buffer. */
class Bytes {
  private buf = new Uint8Array(1024);
  private len = 0;

  private ensure(extra: number) {
    if (this.len + extra <= this.buf.length) return;
    let size = this.buf.length * 2;
    while (size < this.len + extra) size *= 2;
    const next = new Uint8Array(size);
    next.set(this.buf.subarray(0, this.len));
    this.buf = next;
  }

  u16(value: number) {
    this.ensure(2);
    this.buf[this.len] = value & 0xff;
    this.buf[this.len + 1] = (value >>> 8) & 0xff;
    this.len += 2;
  }

  u32(value: number) {
    this.ensure(4);
    this.buf[this.len] = value & 0xff;
    this.buf[this.len + 1] = (value >>> 8) & 0xff;
    this.buf[this.len + 2] = (value >>> 16) & 0xff;
    this.buf[this.len + 3] = (value >>> 24) & 0xff;
    this.len += 4;
  }

  raw(bytes: Uint8Array) {
    this.ensure(bytes.length);
    this.buf.set(bytes, this.len);
    this.len += bytes.length;
  }

  done() {
    return this.buf.subarray(0, this.len);
  }
}

const encoder = new TextEncoder();

/** Builds a ZIP archive from name/content pairs, stored uncompressed. */
function zip(entries: { name: string; data: Uint8Array }[]) {
  const out = new Bytes();
  const offsets: number[] = [];
  // A fixed timestamp (1980-01-01) keeps output byte-identical between runs,
  // which makes the file diffable and avoids leaking build time.
  const dosTime = 0;
  const dosDate = 33; // 1980-01-01

  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    const crc = crc32(entry.data);
    offsets.push(out.done().length);

    out.u32(0x04034b50); // local file header
    out.u16(20); // version needed
    out.u16(0x0800); // UTF-8 names
    out.u16(0); // stored
    out.u16(dosTime);
    out.u16(dosDate);
    out.u32(crc);
    out.u32(entry.data.length);
    out.u32(entry.data.length);
    out.u16(name.length);
    out.u16(0); // extra length
    out.raw(name);
    out.raw(entry.data);
  }

  const centralStart = out.done().length;

  entries.forEach((entry, index) => {
    const name = encoder.encode(entry.name);
    const crc = crc32(entry.data);

    out.u32(0x02014b50); // central directory header
    out.u16(20); // version made by
    out.u16(20); // version needed
    out.u16(0x0800);
    out.u16(0);
    out.u16(dosTime);
    out.u16(dosDate);
    out.u32(crc);
    out.u32(entry.data.length);
    out.u32(entry.data.length);
    out.u16(name.length);
    out.u16(0); // extra
    out.u16(0); // comment
    out.u16(0); // disk
    out.u16(0); // internal attrs
    out.u32(0); // external attrs
    out.u32(offsets[index]!);
    out.raw(name);
  });

  const centralSize = out.done().length - centralStart;

  out.u32(0x06054b50); // end of central directory
  out.u16(0);
  out.u16(0);
  out.u16(entries.length);
  out.u16(entries.length);
  out.u32(centralSize);
  out.u32(centralStart);
  out.u16(0);

  return out.done();
}

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    // Strip control characters XML 1.0 forbids, or Excel rejects the file.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
}

/** 1 → "A", 27 → "AA". */
function columnName(index: number) {
  let name = "";
  let n = index;
  while (n >= 0) {
    name = String.fromCharCode(65 + (n % 26)) + name;
    n = Math.floor(n / 26) - 1;
  }
  return name;
}

export type SheetCell = string | number | null;

/**
 * Builds a one-sheet workbook.
 *
 * @param rows  Row-major values; a string is written as an inline string, a
 *              number as a numeric cell so Excel can sum it.
 * @param widths Column widths in character units.
 */
export function buildXlsx({
  sheetName = "Sheet1",
  rows,
  widths = [],
}: {
  sheetName?: string;
  rows: SheetCell[][];
  widths?: number[];
}) {
  const sheetRows = rows
    .map((cells, rowIndex) => {
      const r = rowIndex + 1;
      const inner = cells
        .map((value, colIndex) => {
          if (value === null || value === "") return "";
          const ref = `${columnName(colIndex)}${r}`;
          if (typeof value === "number") {
            return `<c r="${ref}"><v>${value}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(
            value,
          )}</t></is></c>`;
        })
        .join("");
      return `<row r="${r}">${inner}</row>`;
    })
    .join("");

  const cols = widths.length
    ? `<cols>${widths
        .map(
          (w, i) =>
            `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`,
        )
        .join("")}</cols>`
    : "";

  // <cols> must precede <sheetData>. CT_Worksheet is a strict sequence, and
  // Excel enforces it: with the widths after the rows it opens the file to a
  // blank sheet instead of reporting anything useful.
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${cols}<sheetData>${sheetRows}</sheetData></worksheet>`;

  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${escapeXml(
    sheetName,
  )}" sheetId="1" r:id="rId1"/></sheets></workbook>`;

  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`;

  return zip([
    { name: "[Content_Types].xml", data: encoder.encode(contentTypes) },
    { name: "_rels/.rels", data: encoder.encode(rootRels) },
    { name: "xl/workbook.xml", data: encoder.encode(workbook) },
    {
      name: "xl/_rels/workbook.xml.rels",
      data: encoder.encode(workbookRels),
    },
    { name: "xl/worksheets/sheet1.xml", data: encoder.encode(sheet) },
  ]);
}
