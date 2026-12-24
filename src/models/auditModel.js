/**
 * Spreadsheet database audit & safe export model:
 * - Reconciles Tamu list vs RSVP/Wishes records in real time
 * - Computes exact required totals (registered, capacity, RSVP confirmed, check-in)
 * - Exports ONLY non-sensitive columns (never Akun hashes/salts)
 * - Provides locale-safe Google Sheets Ringkasan formula fixes (comma & semicolon)
 */

import { buildSyncedGuestLink, getGuestEffectiveMax, isGuestPriority } from "./broadcastModel.js?v=10";

export const AUDIT_SAFETY_NOTES = [
  "Aman untuk menyalin isi sel atau membuat cadangan (File → Make a copy).",
  "Beberapa rumus di sheet Ringkasan (Konfirmasi hadir, Total dikonfirmasi, Tidak dapat hadir, Ucapan masuk) berstatus #ERROR! akibat perbedaan pemisah rumus (',' vs ';') atau pergeseran kolom.",
  "Jangan mengubah urutan kolom atau nama tab (Tamu, RSVP, Kehadiran, Akun, Ringkasan) agar integrasi website tetap berjalan.",
  "Hapus atau sembunyikan tab Akun (berisi Username, Password hash, dan Salt moderator) sebelum membagikan salinan ke panitia lain."
];

export const RINGKASAN_FORMULAS = {
  us: {
    label: "Format Koma (English / US Locale)",
    rows: [
      { metric: "Tamu terdaftar", formula: '=COUNTA(Tamu!A2:A)' },
      { metric: "Total kapasitas", formula: '=SUM(Tamu!B2:B)' },
      { metric: "Konfirmasi hadir (Tamu)", formula: '=COUNTIF(Tamu!G2:G,"Hadir")' },
      { metric: "Total orang hadir (Tamu)", formula: '=SUMIF(Tamu!G2:G,"Hadir",Tamu!H2:H)' },
      { metric: "Tidak dapat hadir", formula: '=COUNTIF(Tamu!G2:G,"Tidak dapat hadir")' },
      { metric: "Konfirmasi hadir (RSVP)", formula: '=COUNTIF(RSVP!D2:D,"Hadir")' },
      { metric: "Ucapan masuk", formula: '=COUNTA(FILTER(RSVP!F2:F,LEN(TRIM(RSVP!F2:F))>0))' },
      { metric: "Total check-in lokasi", formula: '=SUM(Tamu!K2:K)' }
    ]
  },
  id: {
    label: "Format Titik Koma (Indonesia Locale)",
    rows: [
      { metric: "Tamu terdaftar", formula: '=COUNTA(Tamu!A2:A)' },
      { metric: "Total kapasitas", formula: '=SUM(Tamu!B2:B)' },
      { metric: "Konfirmasi hadir (Tamu)", formula: '=COUNTIF(Tamu!G2:G;"Hadir")' },
      { metric: "Total orang hadir (Tamu)", formula: '=SUMIF(Tamu!G2:G;"Hadir";Tamu!H2:H)' },
      { metric: "Tidak dapat hadir", formula: '=COUNTIF(Tamu!G2:G;"Tidak dapat hadir")' },
      { metric: "Konfirmasi hadir (RSVP)", formula: '=COUNTIF(RSVP!D2:D;"Hadir")' },
      { metric: "Ucapan masuk", formula: '=COUNTA(FILTER(RSVP!F2:F;LEN(TRIM(RSVP!F2:F))>0))' },
      { metric: "Total check-in lokasi", formula: '=SUM(Tamu!K2:K)' }
    ]
  }
};

function normKey(v) {
  return String(v || "").trim().toLowerCase();
}

export function computeDatabaseAudit(guests = [], wishes = []) {
  const safeGuests = Array.isArray(guests) ? guests : [];
  const safeWishes = Array.isArray(wishes) ? wishes : [];

  const guestNameSet = new Set(safeGuests.map(g => normKey(g.nama)).filter(Boolean));
  const guestCodeSet = new Set(safeGuests.map(g => normKey(g.kode)).filter(Boolean));

  const totalTamuTerdaftar = safeGuests.length;
  const totalKapasitas = safeGuests.reduce((sum, g) => sum + getGuestEffectiveMax(g), 0);
  const hadirGuests = safeGuests.filter(g => g.konfirmasi === "Hadir");
  const totalKonfirmasiHadirTamu = hadirGuests.length;
  const totalOrangHadirTamu = hadirGuests.reduce((sum, g) => sum + Math.max(0, +g.jumlahKonfirmasi || 0), 0);
  const totalTidakHadir = safeGuests.filter(g => g.konfirmasi === "Tidak dapat hadir").length;
  const totalCheckInLokasi = safeGuests.reduce((sum, g) => sum + Math.max(0, +g.jumlahHadir || 0), 0);

  const hadirRsvp = safeWishes.filter(w => String(w.hadir || "").trim() === "Hadir");
  const totalKonfirmasiHadirRsvp = hadirRsvp.length;
  const unmatchedRsvp = hadirRsvp.filter(w => {
    const hasCodeMatch = w.kode && guestCodeSet.has(normKey(w.kode));
    const hasNameMatch = w.nama && guestNameSet.has(normKey(w.nama));
    return !hasCodeMatch && !hasNameMatch;
  });

  const priorityCount = safeGuests.filter(g => isGuestPriority(g)).length;
  const generalCount = Math.max(0, totalTamuTerdaftar - priorityCount);
  const maxMismatchGuests = safeGuests.filter(g => {
    const rawMax = Math.max(1, +g.max || 1);
    const hasMaxPax = g.maxPax != null && String(g.maxPax).trim() !== "";
    return hasMaxPax && Math.max(1, +g.maxPax || 1) !== rawMax;
  });

  return {
    total_tamu_terdaftar: totalTamuTerdaftar,
    total_prioritas: priorityCount,
    total_umum: generalCount,
    total_kapasitas: totalKapasitas,
    total_konfirmasi_hadir_rsvp: totalKonfirmasiHadirRsvp,
    total_konfirmasi_hadir_tamu: totalKonfirmasiHadirTamu,
    total_orang_hadir_tamu: totalOrangHadirTamu,
    total_tidak_hadir: totalTidakHadir,
    total_check_in_lokasi: totalCheckInLokasi,
    unmatched_rsvp: unmatchedRsvp,
    max_mismatch_guests: maxMismatchGuests
  };
}

function csvCell(value) {
  let s = String(value == null ? "" : value).replace(/\r?\n/g, " ");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

/**
 * Safe shareable CSV strictly following export_rules:
 * nama, jenis_undangan, link_undangan, maks_tamu, status_konfirmasi, check_in_hadir
 * plus summary totals footer — NO password hashes, salts, or account records.
 */
export function buildSafeAuditExportCsv(guests = [], wishes = []) {
  const audit = computeDatabaseAudit(guests, wishes);
  const headers = [
    "nama",
    "jenis_undangan",
    "link_undangan",
    "maks_tamu",
    "status_konfirmasi",
    "check_in_hadir"
  ];

  const rows = (guests || []).map(g => [
    g.nama || "",
    isGuestPriority(g) ? "Prioritas" : "Umum",
    buildSyncedGuestLink(g),
    getGuestEffectiveMax(g),
    g.konfirmasi || "Belum",
    Math.max(0, +g.jumlahHadir || 0)
  ].map(csvCell).join(","));

  const summaryRows = [
    "",
    ["RINGKASAN REKAP AMAN", "NILAI"].map(csvCell).join(","),
    ["total_tamu_terdaftar", audit.total_tamu_terdaftar].map(csvCell).join(","),
    ["total_kapasitas", audit.total_kapasitas].map(csvCell).join(","),
    ["total_konfirmasi_hadir_rsvp", audit.total_konfirmasi_hadir_rsvp].map(csvCell).join(","),
    ["total_konfirmasi_hadir_tamu", audit.total_konfirmasi_hadir_tamu].map(csvCell).join(","),
    ["total_check_in_lokasi", audit.total_check_in_lokasi].map(csvCell).join(",")
  ];

  return "\uFEFF" + [headers.map(csvCell).join(","), ...rows, ...summaryRows].join("\r\n");
}
