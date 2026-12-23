/**
 * Zero-dependency browser & Node OOXML (.xlsx) workbook writer.
 * Uses stored ZIP entries (method 0) with valid CRC32 so the generated file
 * opens cleanly in Microsoft Excel, Google Sheets, LibreOffice Calc, and Numbers.
 */

const TEXT_ENCODER = new TextEncoder();

// Precomputed CRC-32 lookup table (IEEE 802.3)
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function escapeXml(value) {
  // Strip XML 1.0 illegal control characters (keep tab, LF, CR)
  const clean = String(value == null ? "" : value).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "");
  return clean
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function sanitizeSheetName(raw, fallback, usedNames) {
  let base = String(raw || fallback || "Sheet")
    .replace(/[\\/?*[\]:]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!base) base = fallback || "Sheet";
  base = base.slice(0, 31).trim();
  let name = base;
  let counter = 2;
  while (usedNames.has(name.toLowerCase())) {
    const suffix = ` ${counter}`;
    name = base.slice(0, Math.max(1, 31 - suffix.length)).trim() + suffix;
    counter++;
  }
  usedNames.add(name.toLowerCase());
  return name;
}

function colIndexToLetter(index) {
  let n = index + 1;
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function buildStylesXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="4">
    <font><sz val="10"/><color rgb="FF1F2733"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF4B2435"/><name val="Calibri"/></font>
    <font><b/><sz val="12"/><color rgb="FF17234A"/><name val="Calibri"/></font>
    <font><u/><sz val="10"/><color rgb="FF9E3A64"/><name val="Calibri"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF6E5EC"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFBF6EC"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFD8C8CE"/></left>
      <right style="thin"><color rgb="FFD8C8CE"/></right>
      <top style="thin"><color rgb="FFD8C8CE"/></top>
      <bottom style="thin"><color rgb="FFD8C8CE"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="5">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top" wrapText="1"/></xf>
  </cellXfs>
</styleSheet>`;
}

function normalizeCell(raw) {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return {
      v: raw.v == null ? "" : raw.v,
      t: raw.t || (typeof raw.v === "number" ? "n" : "s"),
      s: Number.isInteger(raw.s) ? raw.s : 0,
      formulaSafe: Boolean(raw.formulaSafe)
    };
  }
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return { v: raw, t: "n", s: 4, formulaSafe: true };
  }
  return { v: raw == null ? "" : String(raw), t: "s", s: 0, formulaSafe: false };
}

function buildWorksheetXml(sheet) {
  const rows = Array.isArray(sheet.rows) ? sheet.rows : [];
  const colWidths = Array.isArray(sheet.colWidths) ? sheet.colWidths : [];
  const freezeHeader = sheet.freezeHeader !== false && rows.length > 0;
  const maxColCount = Math.max(
    colWidths.length,
    ...rows.map(r => (Array.isArray(r) ? r.length : 0)),
    1
  );

  const colsXml = colWidths.length
    ? `<cols>${colWidths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.max(8, Math.min(90, Number(w) || 18))}" customWidth="1"/>`).join("")}</cols>`
    : "";

  const sheetViewsXml = freezeHeader
    ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    : `<sheetViews><sheetView workbookViewId="0"/></sheetViews>`;

  const lastCol = colIndexToLetter(maxColCount - 1);
  const autoFilterXml = (sheet.autoFilter && rows.length >= 1)
    ? `<autoFilter ref="A1:${lastCol}${rows.length}"/>`
    : "";

  const rowsXml = rows.map((row, rIdx) => {
    const rowNum = rIdx + 1;
    const cells = Array.isArray(row) ? row : [];
    const customHeight = sheet.rowHeights && Number(sheet.rowHeights[rIdx]);
    const isHeader = rIdx === 0 && sheet.headerStyle !== false;
    const htAttr = customHeight
      ? ` ht="${customHeight}" customHeight="1"`
      : (isHeader ? ` ht="26" customHeight="1"` : "");

    const cellsXml = cells.map((raw, cIdx) => {
      const cell = normalizeCell(raw);
      const ref = `${colIndexToLetter(cIdx)}${rowNum}`;
      const styleIdx = isHeader && cell.s === 0 ? 1 : cell.s;
      if (cell.t === "n" && typeof cell.v === "number" && Number.isFinite(cell.v)) {
        return `<c r="${ref}" s="${styleIdx}"><v>${cell.v}</v></c>`;
      }
      let text = String(cell.v).replace(/\r\n/g, "\n");
      if (!cell.formulaSafe && /^[=+\-@\t\r]/.test(text)) {
        text = "'" + text;
      }
      const preserveSpace = /^\s|\s$|\n/.test(text) ? ' xml:space="preserve"' : "";
      return `<c r="${ref}" t="inlineStr" s="${styleIdx}"><is><t${preserveSpace}>${escapeXml(text)}</t></is></c>`;
    }).join("");

    return `<row r="${rowNum}"${htAttr}>${cellsXml}</row>`;
  }).join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  ${sheetViewsXml}
  <sheetFormatPr defaultRowHeight="18"/>
  ${colsXml}
  <sheetData>${rowsXml}</sheetData>
  ${autoFilterXml}
</worksheet>`;
}

function writeU16(view, offset, value) {
  view.setUint16(offset, value & 0xffff, true);
}

function writeU32(view, offset, value) {
  view.setUint32(offset, value >>> 0, true);
}

function createStoredZip(files) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = TEXT_ENCODER.encode(file.name);
    const dataBytes = typeof file.content === "string" ? TEXT_ENCODER.encode(file.content) : file.content;
    const crc = crc32(dataBytes);
    const size = dataBytes.length;

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lh = new DataView(localHeader.buffer);
    writeU32(lh, 0, 0x04034b50); // Local file header signature
    writeU16(lh, 4, 20);         // Version needed
    writeU16(lh, 6, 0x0800);     // UTF-8 filename flag
    writeU16(lh, 8, 0);          // Store (no compression)
    writeU16(lh, 10, 0);         // Mod time
    writeU16(lh, 12, 0x5421);    // Mod date
    writeU32(lh, 14, crc);
    writeU32(lh, 18, size);
    writeU32(lh, 22, size);
    writeU16(lh, 26, nameBytes.length);
    writeU16(lh, 28, 0);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const ch = new DataView(centralHeader.buffer);
    writeU32(ch, 0, 0x02014b50); // Central directory signature
    writeU16(ch, 4, 20);         // Version made by
    writeU16(ch, 6, 20);         // Version needed
    writeU16(ch, 8, 0x0800);     // UTF-8 flag
    writeU16(ch, 10, 0);         // Store
    writeU16(ch, 12, 0);
    writeU16(ch, 14, 0x5421);
    writeU32(ch, 16, crc);
    writeU32(ch, 20, size);
    writeU32(ch, 24, size);
    writeU16(ch, 28, nameBytes.length);
    writeU16(ch, 30, 0);
    writeU16(ch, 32, 0);
    writeU16(ch, 34, 0);
    writeU16(ch, 36, 0);
    writeU32(ch, 38, 0);
    writeU32(ch, 42, offset);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + size;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const endRecord = new Uint8Array(22);
  const er = new DataView(endRecord.buffer);
  writeU32(er, 0, 0x06054b50);
  writeU16(er, 4, 0);
  writeU16(er, 6, 0);
  writeU16(er, 8, files.length);
  writeU16(er, 10, files.length);
  writeU32(er, 12, centralSize);
  writeU32(er, 16, offset);
  writeU16(er, 20, 0);

  const totalLength = offset + centralSize + endRecord.length;
  const result = new Uint8Array(totalLength);
  let pos = 0;
  for (const part of localParts) {
    result.set(part, pos);
    pos += part.length;
  }
  for (const part of centralParts) {
    result.set(part, pos);
    pos += part.length;
  }
  result.set(endRecord, pos);
  return result;
}

/**
 * Generate a real multi-sheet .xlsx workbook binary.
 * @param {Array<{name:string, rows:Array<Array>, colWidths?:number[], freezeHeader?:boolean, autoFilter?:boolean, headerStyle?:boolean, rowHeights?:Record<number,number>}>} sheets
 * @returns {Uint8Array}
 */
export function buildXlsxBytes(sheets) {
  const usedNames = new Set();
  const safeSheets = (sheets && sheets.length ? sheets : [{ name: "Sheet1", rows: [] }]).map((s, idx) => ({
    ...s,
    name: sanitizeSheetName(s.name, `Sheet${idx + 1}`, usedNames)
  }));

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${safeSheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("\n  ")}
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${safeSheets.map((s, i) => `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("\n    ")}
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${safeSheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("\n  ")}
  <Relationship Id="rId${safeSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const entries = [
    { name: "[Content_Types].xml", content: contentTypesXml },
    { name: "_rels/.rels", content: rootRelsXml },
    { name: "xl/workbook.xml", content: workbookXml },
    { name: "xl/_rels/workbook.xml.rels", content: workbookRelsXml },
    { name: "xl/styles.xml", content: buildStylesXml() },
    ...safeSheets.map((s, i) => ({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      content: buildWorksheetXml(s)
    }))
  ];

  return createStoredZip(entries);
}
