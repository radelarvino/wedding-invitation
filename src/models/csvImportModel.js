/**
 * CSV Import & 4-Category Separation Model:
 * - Parses RFC-4180 CSV files containing side-by-side Ramiz (Pria) & Inay (Perempuan) lists
 *   (or standard single-table CSV with Nama / Jumlah / Jenis / Pihak columns)
 * - Reads only Nama Undangan, Jumlah Undangan, and Jenis Undangan for each side
 * - Automatically strips trailing spaces, skips summary totals & section headers,
 *   flags incomplete rows (blank jumlah/jenis), detects duplicates, and separates into
 *   the 4 admin spreadsheets: Prioritas Pria, Prioritas Perempuan, Umum Pria, Umum Perempuan
 * - Generates a clean multi-sheet OOXML (.xlsx) workbook ready for Google Sheets import
 */

import { buildXlsxBytes } from "../utils/xlsxWriter.js?v=1";

export function parseCsvRows(text) {
  const clean = String(text || "").replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let cur = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cur);
      cur = "";
    } else if (ch === "\n") {
      row.push(cur);
      rows.push(row);
      row = [];
      cur = "";
    } else if (ch === "\r") {
      // ignore CR
    } else {
      cur += ch;
    }
  }
  if (cur.length > 0 || row.length > 0) {
    row.push(cur);
    rows.push(row);
  }
  return rows;
}

function cleanText(val) {
  return String(val == null ? "" : val).replace(/\s+/g, " ").trim();
}

function normalizeTier(raw) {
  const s = cleanText(raw).toLowerCase();
  if (!s) return "";
  if (s === "prioritas" || s === "priority" || s === "vip") return "Prioritas";
  if (s === "umum" || s === "general" || s === "reguler") return "Umum";
  return "";
}

function normalizeSide(raw) {
  const s = cleanText(raw).toLowerCase();
  if (!s) return "";
  if (/\b(pria|laki|cowok|groom|cpp|ramiz|suami)\b/.test(s)) return "pria";
  if (/\b(perempuan|wanita|cewek|bride|cpw|denayu|inay|istri)\b/.test(s)) return "perempuan";
  return "";
}

function parsePax(raw) {
  const s = cleanText(raw);
  if (!s || !/^\d+$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 1) return null;
  return Math.min(20, Math.floor(n));
}

function getCategoryId(side, tipe) {
  if (side === "pria") return tipe === "Prioritas" ? "priority_pria" : tipe === "Umum" ? "general_pria" : "incomplete";
  if (side === "perempuan") return tipe === "Prioritas" ? "priority_perempuan" : tipe === "Umum" ? "general_perempuan" : "incomplete";
  return "incomplete";
}

function detectSideBySideColumns(rows) {
  for (let r = 0; r < Math.min(rows.length, 10); r++) {
    const cols = rows[r].map(c => cleanText(c).toLowerCase());
    const ramizCol = cols.findIndex(c => c === "ramiz" || c.includes("ramiz") || c === "pria");
    const inayCol = cols.findIndex((c, idx) => idx !== ramizCol && (c === "inay" || c.includes("inay") || c.includes("denayu") || c === "perempuan"));
    if (ramizCol >= 0 && inayCol >= 0) {
      const findRel = (start, end, matcher, fallback) => {
        for (let i = start; i < end && i < cols.length; i++) {
          if (matcher(cols[i])) return i;
        }
        return fallback;
      };
      const leftFirst = ramizCol < inayCol;
      const ramizEnd = leftFirst ? inayCol : cols.length;
      const inayEnd = leftFirst ? cols.length : ramizCol;

      return {
        type: "side-by-side",
        headerRow: r,
        ramiz: {
          labelCol: ramizCol,
          namaCol: findRel(ramizCol, ramizEnd, c => c.includes("nama"), ramizCol + 1),
          jumlahCol: findRel(ramizCol, ramizEnd, c => c.includes("jumlah") || c.includes("pax") || c.includes("maks"), ramizCol + 2),
          jenisCol: findRel(ramizCol, ramizEnd, c => c.includes("jenis") || c.includes("tipe"), ramizCol + 3)
        },
        inay: {
          labelCol: inayCol,
          namaCol: findRel(inayCol, inayEnd, c => c.includes("nama"), inayCol + 1),
          jumlahCol: findRel(inayCol, inayEnd, c => c.includes("jumlah") || c.includes("pax") || c.includes("maks"), inayCol + 2),
          jenisCol: findRel(inayCol, inayEnd, c => c.includes("jenis") || c.includes("tipe"), inayCol + 3)
        }
      };
    }
  }
  return null;
}

function detectSingleTableColumns(rows) {
  for (let r = 0; r < Math.min(rows.length, 5); r++) {
    const cols = rows[r].map(c => cleanText(c).toLowerCase());
    const namaCol = cols.findIndex(c => c.includes("nama"));
    if (namaCol < 0) continue;
    const jumlahCol = cols.findIndex(c => c.includes("jumlah") || c.includes("pax") || c.includes("maks") || c.includes("kapasitas"));
    const jenisCol = cols.findIndex(c => c.includes("jenis") || c.includes("tipe"));
    const sideCol = cols.findIndex(c => c.includes("pihak") || c.includes("mempelai") || c.includes("sisi"));
    return {
      type: "single",
      headerRow: r,
      namaCol,
      jumlahCol,
      jenisCol,
      sideCol
    };
  }
  return null;
}

function buildReviewNotes(nama, jumlah, extra) {
  const notes = [];
  if (extra.usedLabelFallback) notes.push("Diambil dari kolom label (Nama Undangan kosong)");
  if (extra.isIncomplete) notes.push("Jumlah / jenis belum lengkap");
  if (extra.isDuplicate) notes.push("Nama sudah ada di database");
  if (nama && jumlah != null) {
    const looksPair = /\b(dan|&|istri|suami|pasangan|keluarga)\b/i.test(nama);
    if (looksPair && jumlah === 1) notes.push("Nama berpasangan tapi jumlah = 1");
    if (!looksPair && jumlah >= 2 && !extra.isSectionGroup) notes.push(`1 nama dengan jumlah ${jumlah} orang`);
  }
  return notes;
}

export function analyzeInvitationCsv(text, existingGuests = []) {
  const rows = parseCsvRows(text);
  const existingNames = new Set(
    (existingGuests || [])
      .map(g => cleanText(g && g.nama).toLowerCase())
      .filter(Boolean)
  );

  const entries = [];
  const skipped = [];
  let idCounter = 1;

  const sideLayout = detectSideBySideColumns(rows);
  if (sideLayout) {
    let inJambiSection = false;

    const processSide = (sideKey, sideCfg, r, rowIndex, otherSideHasName) => {
      const rowNum = rowIndex + 1;
      const label = cleanText(r[sideCfg.labelCol]);
      const namaRaw = cleanText(r[sideCfg.namaCol]);
      const jumlahRaw = cleanText(r[sideCfg.jumlahCol]);
      const jenisRaw = cleanText(r[sideCfg.jenisCol]);

      if (!label && !namaRaw && !jumlahRaw && !jenisRaw) return;

      // Skip summary rows (e.g. total 110, 84, 9, 203)
      if (!label && !namaRaw && !jenisRaw && /^\d+$/.test(jumlahRaw)) {
        skipped.push({ row: rowNum, side: sideKey, reason: `Baris total (${jumlahRaw})` });
        if (sideKey === "perempuan" && inJambiSection) inJambiSection = false;
        return;
      }

      // Track section header "HANYA UNDANGAN (JAMBI)" on Inay side
      if (sideKey === "perempuan" && /^hanya undangan/i.test(label) && !namaRaw && !jumlahRaw && !jenisRaw) {
        inJambiSection = true;
        skipped.push({ row: rowNum, side: sideKey, reason: `Judul bagian: ${label}` });
        return;
      }

      // Skip stray duplicate note in Inay col aligned with Ramiz's Bapak kukuh
      if (sideKey === "perempuan" && !namaRaw && !jumlahRaw && !jenisRaw && otherSideHasName && label.toLowerCase() === "pak kukuh") {
        skipped.push({ row: rowNum, side: sideKey, reason: `Catatan samping (${label})` });
        return;
      }

      // Skip label-only rows where Nama Undangan, Jumlah Undangan, and Jenis are all blank
      if (!namaRaw && !jumlahRaw && !jenisRaw) {
        skipped.push({ row: rowNum, side: sideKey, reason: `Bukan baris undangan (${label})` });
        return;
      }

      const nama = namaRaw || label;
      const jumlah = parsePax(jumlahRaw);
      const tipe = normalizeTier(jenisRaw);
      const usedLabelFallback = !namaRaw && Boolean(label);
      const isJambi = sideKey === "perempuan" && inJambiSection;
      const isIncomplete = !nama || jumlah == null || !tipe;
      const isDuplicate = Boolean(nama && existingNames.has(nama.toLowerCase()));
      const catatan = isJambi && !isIncomplete ? "Hanya undangan (Jambi)" : "";
      const notes = buildReviewNotes(nama, jumlah, {
        usedLabelFallback,
        isIncomplete,
        isDuplicate
      });

      entries.push({
        id: `csv_${idCounter++}`,
        rowNum,
        side: sideKey,
        hostName: sideKey === "pria" ? "Ramiz" : "Inay",
        nama,
        label,
        jumlah: jumlah != null ? jumlah : "",
        tipe,
        catatan,
        categoryId: getCategoryId(sideKey, tipe),
        usedLabelFallback,
        isIncomplete,
        isDuplicate,
        isJambi: isJambi && !isIncomplete,
        notes,
        selected: !isIncomplete && !isDuplicate
      });
    };

    for (let i = sideLayout.headerRow + 1; i < rows.length; i++) {
      const r = rows[i];
      const ramizHasText = Boolean(cleanText(r[sideLayout.ramiz.namaCol]) || cleanText(r[sideLayout.ramiz.labelCol]));
      processSide("pria", sideLayout.ramiz, r, i, false);
      processSide("perempuan", sideLayout.inay, r, i, ramizHasText);
    }
  } else {
    const single = detectSingleTableColumns(rows);
    if (!single) {
      return {
        ok: false,
        error: "Header CSV tidak dikenali. Pastikan ada kolom Nama Undangan, Jumlah Undangan, dan Jenis.",
        entries: [],
        skipped: [],
        summary: computeImportSummary([])
      };
    }

    for (let i = single.headerRow + 1; i < rows.length; i++) {
      const r = rows[i];
      const rowNum = i + 1;
      const nama = cleanText(r[single.namaCol]);
      const jumlahRaw = single.jumlahCol >= 0 ? cleanText(r[single.jumlahCol]) : "";
      const jenisRaw = single.jenisCol >= 0 ? cleanText(r[single.jenisCol]) : "";
      const sideRaw = single.sideCol >= 0 ? cleanText(r[single.sideCol]) : "";

      if (!nama && !jumlahRaw && !jenisRaw) continue;
      if (!nama && /^\d+$/.test(jumlahRaw)) {
        skipped.push({ row: rowNum, side: "", reason: `Baris total (${jumlahRaw})` });
        continue;
      }

      const side = normalizeSide(sideRaw) || "pria";
      const jumlah = parsePax(jumlahRaw);
      const tipe = normalizeTier(jenisRaw);
      const isIncomplete = !nama || jumlah == null || !tipe;
      const isDuplicate = Boolean(nama && existingNames.has(nama.toLowerCase()));
      const notes = buildReviewNotes(nama, jumlah, { isIncomplete, isDuplicate });

      entries.push({
        id: `csv_${idCounter++}`,
        rowNum,
        side,
        hostName: side === "pria" ? "Ramiz" : "Inay",
        nama,
        label: nama,
        jumlah: jumlah != null ? jumlah : "",
        tipe,
        catatan: "",
        categoryId: getCategoryId(side, tipe),
        usedLabelFallback: false,
        isIncomplete,
        isDuplicate,
        isJambi: false,
        notes,
        selected: !isIncomplete && !isDuplicate
      });
    }
  }

  // Also detect duplicate names inside the CSV itself (e.g. Aisyah row 4 vs Aisyah row 45)
  const seenInCsv = new Map();
  for (const e of entries) {
    const key = `${e.side}:${cleanText(e.nama).toLowerCase()}`;
    if (!e.nama) continue;
    if (!seenInCsv.has(key)) seenInCsv.set(key, []);
    seenInCsv.get(key).push(e);
  }
  for (const [, list] of seenInCsv) {
    if (list.length > 1) {
      for (const e of list) {
        if (!e.notes.includes("Nama ganda di dalam CSV")) {
          e.notes.push("Nama ganda di dalam CSV");
        }
      }
    }
  }

  return {
    ok: true,
    format: sideLayout ? "side-by-side" : "single",
    entries,
    skipped,
    summary: computeImportSummary(entries)
  };
}

export function recalcImportEntry(entry, existingGuests = []) {
  const existingNames = new Set(
    (existingGuests || [])
      .map(g => cleanText(g && g.nama).toLowerCase())
      .filter(Boolean)
  );
  const nama = cleanText(entry.nama);
  const jumlah = parsePax(entry.jumlah);
  const tipe = normalizeTier(entry.tipe);
  const side = entry.side === "perempuan" ? "perempuan" : "pria";
  const isIncomplete = !nama || jumlah == null || !tipe;
  const isDuplicate = Boolean(nama && existingNames.has(nama.toLowerCase()));
  return {
    ...entry,
    side,
    hostName: side === "pria" ? "Ramiz" : "Inay",
    nama,
    jumlah: jumlah != null ? jumlah : "",
    tipe,
    categoryId: getCategoryId(side, tipe),
    isIncomplete,
    isDuplicate
  };
}

export function computeImportSummary(entries) {
  const buckets = {
    priority_pria: { count: 0, pax: 0, selectedCount: 0, selectedPax: 0 },
    priority_perempuan: { count: 0, pax: 0, selectedCount: 0, selectedPax: 0 },
    general_pria: { count: 0, pax: 0, selectedCount: 0, selectedPax: 0 },
    general_perempuan: { count: 0, pax: 0, selectedCount: 0, selectedPax: 0 },
    incomplete: { count: 0, pax: 0, selectedCount: 0, selectedPax: 0 }
  };
  let selectedTotal = 0;
  let selectedPax = 0;
  let duplicateCount = 0;

  for (const e of entries || []) {
    const key = getCategoryId(e.side, e.tipe);
    const b = buckets[key] || buckets.incomplete;
    const p = Number(e.jumlah) || 0;
    b.count += 1;
    b.pax += p;
    if (e.isDuplicate) duplicateCount += 1;
    if (e.selected && !e.isIncomplete) {
      b.selectedCount += 1;
      b.selectedPax += p;
      selectedTotal += 1;
      selectedPax += p;
    }
  }

  return {
    buckets,
    totalRows: (entries || []).length,
    selectedTotal,
    selectedPax,
    duplicateCount,
    incompleteCount: buckets.incomplete.count
  };
}

function safeFormula(val) {
  const s = String(val == null ? "" : val);
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

export function buildCleanImportWorkbookBytes(entries) {
  const summary = computeImportSummary(entries);
  const categories = [
    { id: "priority_pria", name: "Prioritas Pria", side: "Mempelai Pria (Ramiz)", tipe: "Prioritas" },
    { id: "priority_perempuan", name: "Prioritas Perempuan", side: "Mempelai Perempuan (Inay)", tipe: "Prioritas" },
    { id: "general_pria", name: "Umum Pria", side: "Mempelai Pria (Ramiz)", tipe: "Umum" },
    { id: "general_perempuan", name: "Umum Perempuan", side: "Mempelai Perempuan (Inay)", tipe: "Umum" }
  ];

  const today = new Date().toISOString().slice(0, 10);
  const summaryRows = [
    ["Sheet / Kategori", "Pihak Mempelai", "Jenis Undangan", "Jumlah Undangan", "Total Orang (Pax)"],
    ...categories.map(c => [
      c.name,
      c.side,
      c.tipe,
      summary.buckets[c.id].count,
      summary.buckets[c.id].pax
    ])
  ];

  const totalValidCount = categories.reduce((s, c) => s + summary.buckets[c.id].count, 0);
  const totalValidPax = categories.reduce((s, c) => s + summary.buckets[c.id].pax, 0);
  summaryRows.push([
    { v: "TOTAL LENGKAP", t: "s", s: 2 },
    "",
    "",
    { v: totalValidCount, t: "n", s: 2 },
    { v: totalValidPax, t: "n", s: 2 }
  ]);

  if (summary.incompleteCount > 0) {
    summaryRows.push([
      "Perlu Dilengkapi",
      "Lihat tab Perlu Dilengkapi",
      "Belum ada jumlah/jenis",
      summary.incompleteCount,
      0
    ]);
  }
  summaryRows.push([]);
  summaryRows.push([`Tanggal: ${today}`, "Sumber: CSV Undangan (Nama, Jumlah, Jenis)", "Siap diimpor ke Google Sheets"]);

  const headers = ["No", "Nama Undangan", "Jumlah Undangan", "Jenis Undangan", "Pihak", "Catatan", "Baris CSV"];
  const colWidths = [6, 36, 17, 16, 22, 26, 11];

  const sheets = [
    {
      name: "Ringkasan",
      rows: summaryRows,
      colWidths: [24, 30, 22, 18, 18],
      freezeHeader: true,
      autoFilter: false
    },
    ...categories.map(cat => {
      const list = (entries || []).filter(e => !e.isIncomplete && e.categoryId === cat.id);
      return {
        name: cat.name,
        rows: [
          headers,
          ...list.map((e, idx) => [
            { v: idx + 1, t: "n", s: 4 },
            safeFormula(e.nama),
            { v: Number(e.jumlah) || 1, t: "n", s: 4 },
            e.tipe,
            e.side === "pria" ? "Ramiz (Pria)" : "Inay (Perempuan)",
            safeFormula(e.catatan || ""),
            { v: e.rowNum, t: "n", s: 4 }
          ])
        ],
        colWidths,
        freezeHeader: true,
        autoFilter: true
      };
    })
  ];

  const incomplete = (entries || []).filter(e => e.isIncomplete);
  if (incomplete.length > 0) {
    sheets.push({
      name: "Perlu Dilengkapi",
      rows: [
        headers,
        ...incomplete.map((e, idx) => [
          { v: idx + 1, t: "n", s: 4 },
          safeFormula(e.nama),
          e.jumlah ? { v: Number(e.jumlah), t: "n", s: 4 } : "",
          e.tipe || "",
          e.side === "pria" ? "Ramiz (Pria)" : "Inay (Perempuan)",
          safeFormula((e.notes || []).join("; ")),
          { v: e.rowNum, t: "n", s: 4 }
        ])
      ],
      colWidths: [6, 30, 17, 16, 22, 38, 11],
      freezeHeader: true,
      autoFilter: true
    });
  }

  return buildXlsxBytes(sheets);
}
