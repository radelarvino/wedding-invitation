/**
 * Broadcast model (v6):
 * - No built-in/preset intro templates — user writes their own messages per category
 * - 4 guest-category spreadsheets: Prioritas Pria, Prioritas Perempuan, Umum Pria, Umum Perempuan
 *   (+ optional "Belum Ditentukan" sheet so no guest is ever omitted)
 * - Side detection from guest columns/notes + manual overrides saved in localStorage
 * - Synced effective max/maxPax link builder
 * - Real multi-sheet OOXML (.xlsx) workbook export + per-category CSV export
 */

import { buildXlsxBytes } from "../utils/xlsxWriter.js?v=1";

const SETTINGS_KEY = "wedding_broadcast_settings_v4";
const SENT_LOG_KEY = "wedding_broadcast_sent_v1";
const GUEST_SIDES_KEY = "wedding_guest_sides_v1";

export const GROOM_FULL_NAME = "Ramiz Qudamah";
export const BRIDE_FULL_NAME = "Denayu Tiara Annisa Faisal";

export const EVENT_DEFAULTS = {
  couple_names: `${BRIDE_FULL_NAME} & ${GROOM_FULL_NAME}`,
  event_date: "Senin, 11 Januari 2027",
  priority_time: "10.30 – 14.30 WIB",
  general_time: "12.00 – 14.30 WIB",
  priority_venue: "KUA Tebet & Roemah Kraton",
  general_venue: "Roemah Kraton",
  priority_address: "Jl. Tebet Barat Dalam Raya No.6B & No.34, Tebet Barat, Kec. Tebet, Jakarta Selatan 12810",
  general_address: "Jl. Tebet Barat Dalam Raya No.34, RT.14/RW.3, Tebet Barat, Kec. Tebet, Kota Jakarta Selatan, DKI Jakarta 12810",
  guest_title_default: "Bapak/Ibu",
  dress_code: "",
  rsvp_deadline: ""
};

export const GUEST_SIDE_LABELS = {
  pria: "Mempelai Pria",
  perempuan: "Mempelai Perempuan",
  "": "Belum ditentukan"
};

export const FOUR_CATEGORIES = [
  {
    id: "priority_pria",
    sheetName: "Prioritas Pria",
    shortLabel: "Prioritas Pria",
    label: "Tamu Prioritas — Mempelai Pria",
    helper: `Pesan untuk tamu Prioritas (Akad & Tasyakuran) dari pihak Mempelai Pria (${GROOM_FULL_NAME}).`,
    hostShort: "Ramiz",
    hostName: GROOM_FULL_NAME,
    tier: "priority",
    side: "pria",
    fileSlug: "prioritas-pria"
  },
  {
    id: "priority_perempuan",
    sheetName: "Prioritas Perempuan",
    shortLabel: "Prioritas Perempuan",
    label: "Tamu Prioritas — Mempelai Perempuan",
    helper: `Pesan untuk tamu Prioritas (Akad & Tasyakuran) dari pihak Mempelai Perempuan (${BRIDE_FULL_NAME}).`,
    hostShort: "Denayu",
    hostName: BRIDE_FULL_NAME,
    tier: "priority",
    side: "perempuan",
    fileSlug: "prioritas-perempuan"
  },
  {
    id: "general_pria",
    sheetName: "Umum Pria",
    shortLabel: "Umum Pria",
    label: "Tamu Umum — Mempelai Pria",
    helper: `Pesan untuk tamu Umum (Tasyakuran) dari pihak Mempelai Pria (${GROOM_FULL_NAME}).`,
    hostShort: "Ramiz",
    hostName: GROOM_FULL_NAME,
    tier: "general",
    side: "pria",
    fileSlug: "umum-pria"
  },
  {
    id: "general_perempuan",
    sheetName: "Umum Perempuan",
    shortLabel: "Umum Perempuan",
    label: "Tamu Umum — Mempelai Perempuan",
    helper: `Pesan untuk tamu Umum (Tasyakuran) dari pihak Mempelai Perempuan (${BRIDE_FULL_NAME}).`,
    hostShort: "Denayu",
    hostName: BRIDE_FULL_NAME,
    tier: "general",
    side: "perempuan",
    fileSlug: "umum-perempuan"
  }
];

export const CATEGORY_MAP = Object.fromEntries(FOUR_CATEGORIES.map(c => [c.id, c]));

// Kept empty so no built-in template text is forced on users
export const TEMPLATE_PRESETS = {};

export const PRIMARY_PLACEHOLDERS = [
  { token: "{{guest_name}}", label: "Nama Tamu", desc: "Otomatis diganti nama lengkap tamu" },
  { token: "{{invitation_url}}", label: "Link Undangan", desc: "Otomatis berisi link unik tanpa parameter pax" },
  { token: "{max}", label: "Kuota Tamu", desc: "Jumlah maksimal orang sesuai database" },
  { token: "{kode}", label: "Kode Prioritas", desc: "Kode unik tamu prioritas" }
];

export const EXTRA_PLACEHOLDERS = [
  { token: "{{guest_title}}", label: "Sapaan", desc: "Sapaan default (kosong jika nama sudah diawali Bapak/Ibu/Keluarga)" },
  { token: "{{guest_side}}", label: "Pihak Mempelai", desc: "Mempelai Pria / Mempelai Perempuan" },
  { token: "{{event_date}}", label: "Tanggal Acara", desc: EVENT_DEFAULTS.event_date },
  { token: "{{event_time}}", label: "Jam Acara", desc: "Jam Prioritas atau Umum" },
  { token: "{{venue_name}}", label: "Nama Tempat", desc: "KUA Tebet & Roemah Kraton / Roemah Kraton" },
  { token: "{{venue_address}}", label: "Alamat Tempat", desc: "Alamat lengkap lokasi acara" },
  { token: "{{dress_code}}", label: "Dress Code", desc: "Sesuai kolom info tambahan" },
  { token: "{{rsvp_deadline}}", label: "Batas RSVP", desc: "Sesuai kolom info tambahan" },
  { token: "{{couple_names}}", label: "Nama Mempelai", desc: EVENT_DEFAULTS.couple_names }
];

export const TEMPLATE_PLACEHOLDERS = [...PRIMARY_PLACEHOLDERS, ...EXTRA_PLACEHOLDERS];

const VALID_EDITORS = ["priority_pria", "priority_perempuan", "general_pria", "general_perempuan", "email"];

export function defaultBroadcastSettings() {
  return {
    channel: "whatsapp",
    priority: "",
    general: "",
    categoryTemplates: {
      priority_pria: "",
      priority_perempuan: "",
      general_pria: "",
      general_perempuan: ""
    },
    emailSubject: "",
    emailBody: "",
    guestTitleDefault: EVENT_DEFAULTS.guest_title_default,
    dressCode: "",
    rsvpDeadline: "",
    activeEditor: "priority_pria"
  };
}

export function loadBroadcastSettings() {
  const fallback = defaultBroadcastSettings();
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "null");
    if (!raw || typeof raw !== "object") return fallback;
    const rawCats = raw.categoryTemplates && typeof raw.categoryTemplates === "object" ? raw.categoryTemplates : {};
    const activeEditor = VALID_EDITORS.includes(raw.activeEditor) ? raw.activeEditor : fallback.activeEditor;
    return {
      channel: activeEditor === "email" ? "email" : "whatsapp",
      priority: typeof raw.priority === "string" ? raw.priority : "",
      general: typeof raw.general === "string" ? raw.general : "",
      categoryTemplates: {
        priority_pria: typeof rawCats.priority_pria === "string" ? rawCats.priority_pria : "",
        priority_perempuan: typeof rawCats.priority_perempuan === "string" ? rawCats.priority_perempuan : "",
        general_pria: typeof rawCats.general_pria === "string" ? rawCats.general_pria : "",
        general_perempuan: typeof rawCats.general_perempuan === "string" ? rawCats.general_perempuan : ""
      },
      emailSubject: typeof raw.emailSubject === "string" ? raw.emailSubject : "",
      emailBody: typeof raw.emailBody === "string" ? raw.emailBody : "",
      guestTitleDefault: typeof raw.guestTitleDefault === "string" ? raw.guestTitleDefault : fallback.guestTitleDefault,
      dressCode: typeof raw.dressCode === "string" ? raw.dressCode : "",
      rsvpDeadline: typeof raw.rsvpDeadline === "string" ? raw.rsvpDeadline : "",
      activeEditor
    };
  } catch (_) {
    return fallback;
  }
}

export function saveBroadcastSettings(settings) {
  const cats = (settings && settings.categoryTemplates) || {};
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({
      channel: settings.activeEditor === "email" ? "email" : "whatsapp",
      priority: String(settings.priority ?? ""),
      general: String(settings.general ?? ""),
      categoryTemplates: {
        priority_pria: String(cats.priority_pria ?? ""),
        priority_perempuan: String(cats.priority_perempuan ?? ""),
        general_pria: String(cats.general_pria ?? ""),
        general_perempuan: String(cats.general_perempuan ?? "")
      },
      emailSubject: String(settings.emailSubject ?? ""),
      emailBody: String(settings.emailBody ?? ""),
      guestTitleDefault: String(settings.guestTitleDefault ?? "").trim(),
      dressCode: String(settings.dressCode ?? "").trim(),
      rsvpDeadline: String(settings.rsvpDeadline ?? "").trim(),
      activeEditor: VALID_EDITORS.includes(settings.activeEditor) ? settings.activeEditor : "priority_pria"
    }));
  } catch (_) {}
}

export function getGuestKey(g) {
  if (!g) return "";
  const kode = String(g.kode || "").trim().toUpperCase();
  if (kode) return `k:${kode}`;
  return `n:${String(g.nama || "").trim().toLowerCase()}`;
}

export function isGuestPriority(g) {
  return String((g && g.tipe) || "Prioritas").trim().toLowerCase() !== "umum";
}

export function normalizeSideValue(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (!s) return "";
  if (/\b(pria|laki|cowok|groom|cpp|ramiz|suami)\b/.test(s)) return "pria";
  if (/\b(perempuan|wanita|cewek|bride|cpw|denayu|istri)\b/.test(s)) return "perempuan";
  return "";
}

export function loadGuestSides() {
  try {
    const raw = JSON.parse(localStorage.getItem(GUEST_SIDES_KEY) || "{}");
    return raw && typeof raw === "object" ? raw : {};
  } catch (_) {
    return {};
  }
}

export function saveGuestSides(sideMap) {
  try {
    localStorage.setItem(GUEST_SIDES_KEY, JSON.stringify(sideMap || {}));
  } catch (_) {}
}

export function setGuestSide(sideMap, guest, side) {
  const key = getGuestKey(guest);
  if (!key) return sideMap || {};
  const next = { ...(sideMap || {}) };
  const clean = side === "pria" || side === "perempuan" ? side : "";
  if (clean) next[key] = clean;
  else delete next[key];
  saveGuestSides(next);
  return next;
}

export function setGuestsSideBulk(sideMap, guests, side) {
  const next = { ...(sideMap || {}) };
  const clean = side === "pria" || side === "perempuan" ? side : "";
  for (const g of guests || []) {
    const key = getGuestKey(g);
    if (!key) continue;
    if (clean) next[key] = clean;
    else delete next[key];
  }
  saveGuestSides(next);
  return next;
}

export function detectGuestSide(guest, sideMap) {
  if (!guest) return "";
  const key = getGuestKey(guest);
  if (sideMap && key && (sideMap[key] === "pria" || sideMap[key] === "perempuan")) {
    return sideMap[key];
  }
  const explicitFields = [
    guest.sisi,
    guest.pihak,
    guest.mempelai,
    guest.side,
    guest.dari,
    guest.kelompok,
    guest.group,
    guest.keluarga
  ];
  for (const val of explicitFields) {
    const found = normalizeSideValue(val);
    if (found) return found;
  }
  const note = String(guest.catatan || "").toLowerCase();
  if (note) {
    if (/(mempelai|pihak|keluarga|tamu)\s+(pria|laki|ramiz)|\bcpp\b/.test(note)) return "pria";
    if (/(mempelai|pihak|keluarga|tamu)\s+(perempuan|wanita|denayu)|\bcpw\b/.test(note)) return "perempuan";
  }
  return "";
}

export function getGuestCategoryKey(guest, sideMap) {
  const prio = isGuestPriority(guest);
  const side = detectGuestSide(guest, sideMap);
  if (side === "pria") return prio ? "priority_pria" : "general_pria";
  if (side === "perempuan") return prio ? "priority_perempuan" : "general_perempuan";
  return "unassigned";
}

export function buildCategoryGroups(guests, sideMap) {
  const groups = {
    priority_pria: [],
    priority_perempuan: [],
    general_pria: [],
    general_perempuan: [],
    unassigned: []
  };
  for (const g of guests || []) {
    const cat = getGuestCategoryKey(g, sideMap);
    groups[cat].push(g);
  }
  return groups;
}

export function normalizeWaNumber(raw) {
  let n = String(raw || "").replace(/\D/g, "");
  if (n.startsWith("0")) n = "62" + n.slice(1);
  if (n.startsWith("8")) n = "62" + n;
  return n;
}

export function loadSentLog() {
  try {
    const raw = JSON.parse(localStorage.getItem(SENT_LOG_KEY) || "{}");
    return raw && typeof raw === "object" ? raw : {};
  } catch (_) {
    return {};
  }
}

export function saveSentLog(log) {
  try {
    localStorage.setItem(SENT_LOG_KEY, JSON.stringify(log || {}));
  } catch (_) {}
}

export function markGuestSent(log, guest, sent = true) {
  const key = getGuestKey(guest);
  if (!key) return log;
  const next = { ...(log || {}) };
  if (sent) {
    next[key] = new Date().toISOString();
  } else {
    delete next[key];
  }
  saveSentLog(next);
  return next;
}

export function getTemplateForGuest(guest, settings, sideMap) {
  const s = settings || defaultBroadcastSettings();
  if (s.channel === "email") return String(s.emailBody || "");
  const catKey = getGuestCategoryKey(guest, sideMap);
  const catTemplates = s.categoryTemplates || {};
  if (catKey !== "unassigned") {
    return String(catTemplates[catKey] || "");
  }
  // Unassigned guests fall back to the corresponding tier's last edited text if present, else empty
  return String(isGuestPriority(guest) ? (s.priority || "") : (s.general || ""));
}

function parsePositivePax(value) {
  if (value === null || value === undefined) return null;
  const str = String(value).trim();
  if (!str) return null;
  const direct = Number(str);
  const matched = str.match(/\d+/);
  const n = Number.isFinite(direct) ? Math.floor(direct) : (matched ? Math.floor(Number(matched[0])) : NaN);
  return Number.isFinite(n) && n >= 1 ? Math.min(20, n) : null;
}

export function getGuestEffectiveMax(guest) {
  if (!guest) return 1;
  const max = parsePositivePax(guest.max ?? guest.maks ?? guest.kapasitas ?? guest.maksTamu ?? guest.maxGuest);
  const maxPax = parsePositivePax(guest.maxPax ?? guest.max_pax ?? guest.maksPax ?? guest.pax);
  if (maxPax != null && maxPax > 1) return maxPax;
  if (max != null) return max;
  return maxPax ?? 1;
}

export function buildSyncedGuestLink(guest) {
  if (!guest) return "";
  const config = (typeof window !== "undefined" && window.WEDDING_CONFIG) || {};
  const rawLink = String(guest.link || "").trim() || String(config.SITE_URL || "").trim();
  if (!rawLink) return "";
  try {
    const base = typeof location !== "undefined" ? location.href : undefined;
    const url = new URL(rawLink, base);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    const params = url.searchParams;
    const nama = String(guest.nama || "").trim();
    const kode = String(guest.kode || "").trim() || params.get("k") || params.get("kd") || "";
    const prio = isGuestPriority(guest);
    ["k", "kd", "vip", "tier", "to", "pax"].forEach(key => params.delete(key));
    if (prio && kode) {
      params.set("k", kode);
    } else {
      params.set("vip", prio ? "1" : "0");
      if (kode) params.set("kd", kode);
    }
    if (nama) params.set("to", nama);
    return url.toString();
  } catch (_) {
    return "";
  }
}

export function resolveTemplateVars(guest, settings, sideMap) {
  const s = settings || defaultBroadcastSettings();
  const prio = isGuestPriority(guest);
  const tipe = prio ? "Prioritas" : "Umum";
  const side = detectGuestSide(guest, sideMap);
  const guestSide = GUEST_SIDE_LABELS[side] || "Belum ditentukan";
  const hostSignature = side === "pria"
    ? `${GROOM_FULL_NAME} beserta keluarga mempelai pria`
    : side === "perempuan"
      ? `${BRIDE_FULL_NAME} beserta keluarga mempelai perempuan`
      : "Denayu & Ramiz beserta keluarga";
  const max = getGuestEffectiveMax(guest);
  const kode = String((guest && guest.kode) || "").trim() || "-";
  const link = buildSyncedGuestLink(guest);
  const nama = String((guest && guest.nama) || "Tamu Undangan").trim();
  const hasOwnTitle = /^(keluarga|bapak|ibu|bpk|sdr|sdri|saudara|saudari|kak|mas|mbak|om|tante|h\.|hj\.)(?=\s|$|\/)/i.test(nama);
  const guestTitle = String(
    (guest && (guest.sapaan || guest.title || guest.guest_title)) ||
    (hasOwnTitle ? "" : s.guestTitleDefault || "")
  ).trim();

  return {
    guest_name: nama,
    guest_title: guestTitle,
    guest_side: guestSide,
    host_name: side === "pria" ? GROOM_FULL_NAME : side === "perempuan" ? BRIDE_FULL_NAME : EVENT_DEFAULTS.couple_names,
    host_signature: hostSignature,
    invitation_url: link,
    event_date: EVENT_DEFAULTS.event_date,
    event_time: prio ? EVENT_DEFAULTS.priority_time : EVENT_DEFAULTS.general_time,
    venue_name: prio ? EVENT_DEFAULTS.priority_venue : EVENT_DEFAULTS.general_venue,
    venue_address: prio ? EVENT_DEFAULTS.priority_address : EVENT_DEFAULTS.general_address,
    dress_code: String(s.dressCode || "").trim(),
    rsvp_deadline: String(s.rsvpDeadline || "").trim(),
    couple_names: EVENT_DEFAULTS.couple_names,
    nama,
    link,
    kode,
    max: String(max),
    tipe
  };
}

export function applyTemplatePlaceholders(tpl, vars) {
  let out = String(tpl || "");
  if (!out.trim()) return "";
  if (vars && !vars.guest_title) {
    out = out
      .replace(/\{\{\s*guest_title\s*\}\}[ \t]+(?=\{\{\s*guest_name)/gi, "")
      .replace(/\{\{\s*guest_title\s*\}\}/gi, "Bapak/Ibu");
  }
  for (const [key, value] of Object.entries(vars || {})) {
    const doubleRe = new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, "gi");
    out = out.replace(doubleRe, String(value == null ? "" : value));
  }
  return out
    .replace(/\{nama\}/gi, vars.nama || "")
    .replace(/\{link\}/gi, vars.link || "")
    .replace(/\{kode\}/gi, vars.kode || "")
    .replace(/\{max\}/gi, vars.max || "1")
    .replace(/\{tipe\}/gi, vars.tipe || "Prioritas")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function buildDefaultInvitationMessage(guest, sideMap) {
  if (!guest) return "";
  const prio = isGuestPriority(guest);
  const nama = String(guest.nama || "Tamu Undangan").trim();
  const link = buildSyncedGuestLink(guest);
  const timeText = prio ? "10.30 – 14.30 WIB" : "12.00 – 14.30 WIB";
  const linkLine = link ? `*${link}*` : "";

  return [
    "Assalamualaikum Warahmatullahi Wabarakatuh",
    "",
    `Kepada *${nama},* Tanpa mengurangi rasa hormat, perkenankan kami mengundang *Bapak/Ibu/Saudara/i* untuk menghadiri acara pernikahan kami yang akan diselenggarakan pada:`,
    "",
    "* Senin, 11 Januari 2027",
    `* Pukul ${timeText}`,
    "* Roemah Keraton Tebet",
    "",
    "Berikut Undangan digital kami:",
    linkLine,
    "",
    "Mohon maaf perihal undangan hanya di bagikan melalui pesan ini.",
    "",
    "Kami *memahami* apabila waktu atau tempat menjadi kendala, sehingga mohon kesediaannya untuk menyampaikan konfirmasi kehadiran/ketidakhadiran.",
    "",
    "Kehadiran atapun doa adalah kado terindah bagi kami. Tidak ada yang dapat kami ungkapkan selain rasa terima kasih dari hati yang tulus.",
    "",
    "Wassalamualaikum Warahmatullahi Wabarakatuh",
    "",
    "Hormat Kami,",
    "Denayu dan Ramiz"
  ].join("\n");
}

export function formatInvitationMessage(guest, settingsOrTemplate, sideMap) {
  if (!guest) return "";
  const settings = typeof settingsOrTemplate === "object" && settingsOrTemplate
    ? settingsOrTemplate
    : defaultBroadcastSettings();
  const tpl = typeof settingsOrTemplate === "string"
    ? settingsOrTemplate
    : getTemplateForGuest(guest, settings, sideMap);
  if (!String(tpl || "").trim()) return "";
  return applyTemplatePlaceholders(tpl, resolveTemplateVars(guest, settings, sideMap));
}

export function formatInvitationSubject(guest, settings, sideMap) {
  if (!guest) return "";
  const s = settings || defaultBroadcastSettings();
  const subjectTpl = String(s.emailSubject || "").trim();
  if (!subjectTpl) return "";
  return applyTemplatePlaceholders(subjectTpl, resolveTemplateVars(guest, s, sideMap));
}

export function buildWaHref(guest, settingsOrMessage, sideMap) {
  const msg = typeof settingsOrMessage === "string"
    ? settingsOrMessage
    : formatInvitationMessage(guest, { ...(settingsOrMessage || defaultBroadcastSettings()), channel: "whatsapp" }, sideMap);
  const num = normalizeWaNumber(guest && guest.wa);
  const fallbackText = msg || buildSyncedGuestLink(guest);
  return num
    ? `https://wa.me/${num}?text=${encodeURIComponent(fallbackText)}`
    : `https://wa.me/?text=${encodeURIComponent(fallbackText)}`;
}

export function buildMailtoHref(guest, settings, sideMap) {
  const s = settings || defaultBroadcastSettings();
  const to = String((guest && guest.email) || "").trim();
  const subject = formatInvitationSubject(guest, s, sideMap);
  const body = formatInvitationMessage(guest, { ...s, channel: "email" }, sideMap) || buildSyncedGuestLink(guest);
  const params = new URLSearchParams();
  if (subject) params.set("subject", subject);
  if (body) params.set("body", body);
  const qs = params.toString().replace(/\+/g, "%20");
  return `mailto:${encodeURIComponent(to)}${qs ? `?${qs}` : ""}`;
}

function csvCell(value) {
  let s = String(value == null ? "" : value).replace(/\r\n/g, "\n");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

function buildGuestSheetRow(g, index, settings, sentLog, sideMap, { asXlsx = false } = {}) {
  const max = getGuestEffectiveMax(g);
  const prio = isGuestPriority(g);
  const side = detectGuestSide(g, sideMap);
  const sideLabel = GUEST_SIDE_LABELS[side] || "Belum ditentukan";
  const customMsg = formatInvitationMessage(g, { ...settings, channel: "whatsapp" }, sideMap);
  const fullMessage = customMsg || buildDefaultInvitationMessage(g, sideMap);

  const safeFormulaCell = v => {
    const s = String(v == null ? "" : v);
    return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
  };

  if (asXlsx) {
    return [
      { v: index + 1, t: "n", s: 4 },
      safeFormulaCell(g.nama || ""),
      safeFormulaCell(sideLabel),
      prio ? "Prioritas" : "Umum",
      safeFormulaCell(g.kode || "-"),
      { v: max, t: "n", s: 4 },
      safeFormulaCell(fullMessage)
    ];
  }

  return [
    String(index + 1),
    g.nama || "",
    sideLabel,
    prio ? "Prioritas" : "Umum",
    g.kode || "",
    String(max),
    fullMessage
  ];
}

const XLSX_GUEST_HEADERS = [
  "No",
  "Nama Tamu",
  "Pihak Mempelai",
  "Tipe Undangan",
  "Kode",
  "Maks Tamu",
  "Kata Pengantar + Link Undangan"
];

const XLSX_GUEST_COL_WIDTHS = [6, 30, 20, 15, 14, 12, 68];

export function buildFourSheetWorkbookBytes(guests, settings, sentLog, sideMap) {
  const s = settings || defaultBroadcastSettings();
  const groups = buildCategoryGroups(guests, sideMap);
  const exportDate = new Date().toISOString().slice(0, 10);

  const summaryRows = [
    ["Sheet / Kategori", "Pihak Mempelai", "Tipe Tamu", "Jumlah Tamu", "Total Kuota (Pax)", "Sudah Terkirim", "Belum Terkirim"],
    ...FOUR_CATEGORIES.map(cat => {
      const list = groups[cat.id];
      const pax = list.reduce((sum, g) => sum + getGuestEffectiveMax(g), 0);
      const sent = list.filter(g => !!(sentLog && sentLog[getGuestKey(g)])).length;
      return [
        cat.sheetName,
        GUEST_SIDE_LABELS[cat.side],
        cat.tier === "priority" ? "Prioritas (Akad & Tasyakuran)" : "Umum (Tasyakuran)",
        list.length,
        pax,
        sent,
        Math.max(0, list.length - sent)
      ];
    })
  ];

  if (groups.unassigned.length > 0) {
    const list = groups.unassigned;
    const pax = list.reduce((sum, g) => sum + getGuestEffectiveMax(g), 0);
    const sent = list.filter(g => !!(sentLog && sentLog[getGuestKey(g)])).length;
    summaryRows.push([
      "Belum Ditentukan",
      "Perlu dipilih (Pria / Perempuan)",
      "Campuran",
      list.length,
      pax,
      sent,
      Math.max(0, list.length - sent)
    ]);
  }

  const totalGuests = (guests || []).length;
  const totalPax = (guests || []).reduce((sum, g) => sum + getGuestEffectiveMax(g), 0);
  const totalSent = (guests || []).filter(g => !!(sentLog && sentLog[getGuestKey(g)])).length;
  summaryRows.push([
    { v: "TOTAL KESELURUHAN", t: "s", s: 2 },
    { v: "", t: "s", s: 2 },
    { v: "", t: "s", s: 2 },
    { v: totalGuests, t: "n", s: 2 },
    { v: totalPax, t: "n", s: 2 },
    { v: totalSent, t: "n", s: 2 },
    { v: Math.max(0, totalGuests - totalSent), t: "n", s: 2 }
  ]);
  summaryRows.push([]);
  summaryRows.push([`Tanggal ekspor: ${exportDate}`, "Undangan Denayu & Ramiz", "Buka di Google Sheets: File → Impor → Upload file .xlsx ini"]);

  const sheets = [
    {
      name: "Ringkasan",
      rows: summaryRows,
      colWidths: [24, 28, 30, 15, 18, 16, 16],
      freezeHeader: true,
      autoFilter: false
    },
    ...FOUR_CATEGORIES.map(cat => ({
      name: cat.sheetName,
      rows: [
        XLSX_GUEST_HEADERS,
        ...groups[cat.id].map((g, i) => buildGuestSheetRow(g, i, s, sentLog, sideMap, { asXlsx: true }))
      ],
      colWidths: XLSX_GUEST_COL_WIDTHS,
      freezeHeader: true,
      autoFilter: true
    }))
  ];

  if (groups.unassigned.length > 0) {
    sheets.push({
      name: "Belum Ditentukan",
      rows: [
        XLSX_GUEST_HEADERS,
        ...groups.unassigned.map((g, i) => buildGuestSheetRow(g, i, s, sentLog, sideMap, { asXlsx: true }))
      ],
      colWidths: XLSX_GUEST_COL_WIDTHS,
      freezeHeader: true,
      autoFilter: true
    });
  }

  return buildXlsxBytes(sheets);
}

const CSV_HEADERS = [
  "No",
  "Nama Tamu",
  "Pihak Mempelai",
  "Tipe Undangan",
  "Kode",
  "Maks Tamu",
  "Kata Pengantar + Link Undangan"
];

export function buildBroadcastCsv(guests, settings, sentLog, sideMap) {
  const s = settings || defaultBroadcastSettings();
  const rows = (guests || []).map((g, i) =>
    buildGuestSheetRow(g, i, s, sentLog, sideMap, { asXlsx: false }).map(csvCell).join(",")
  );
  return "\uFEFF" + [CSV_HEADERS.map(csvCell).join(","), ...rows].join("\r\n");
}

function tsvCell(value) {
  const s = String(value == null ? "" : value).replace(/\r\n/g, "\n");
  if (/[\t\n"]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildSpreadsheetExportPayload(guests, settings, sideMap, { singleCategoryKey = "" } = {}) {
  const s = settings || defaultBroadcastSettings();
  const groups = buildCategoryGroups(guests, sideMap);
  const toPlainRows = list => (list || []).map((g, i) => {
    const max = getGuestEffectiveMax(g);
    const prio = isGuestPriority(g);
    const side = detectGuestSide(g, sideMap);
    const sideLabel = GUEST_SIDE_LABELS[side] || "Belum ditentukan";
    const customMsg = formatInvitationMessage(g, { ...s, channel: "whatsapp" }, sideMap);
    const fullMessage = customMsg || buildDefaultInvitationMessage(g, sideMap);
    return [
      i + 1,
      String(g.nama || "").trim(),
      sideLabel,
      prio ? "Prioritas" : "Umum",
      String(g.kode || "").trim(),
      max,
      fullMessage
    ];
  });

  if (singleCategoryKey && CATEGORY_MAP[singleCategoryKey]) {
    const cat = CATEGORY_MAP[singleCategoryKey];
    return {
      headers: [...CSV_HEADERS],
      sheets: [{ name: cat.sheetName, rows: toPlainRows(groups[cat.id] || []) }]
    };
  }

  const sheets = [
    { name: "Rekap Kirim Undangan", rows: toPlainRows(guests || []) },
    ...FOUR_CATEGORIES
      .filter(cat => (groups[cat.id] || []).length > 0)
      .map(cat => ({ name: cat.sheetName, rows: toPlainRows(groups[cat.id]) }))
  ];
  if ((groups.unassigned || []).length > 0) {
    sheets.push({ name: "Belum Ditentukan", rows: toPlainRows(groups.unassigned) });
  }
  return { headers: [...CSV_HEADERS], sheets };
}

export function buildSheetsTsv(guests, settings, sideMap) {
  const s = settings || defaultBroadcastSettings();
  const rows = (guests || []).map((g, i) =>
    buildGuestSheetRow(g, i, s, {}, sideMap, { asXlsx: false }).map(tsvCell).join("\t")
  );
  return [CSV_HEADERS.map(tsvCell).join("\t"), ...rows].join("\n");
}

export function buildCategoryCsv(guests, categoryKey, settings, sentLog, sideMap) {
  const groups = buildCategoryGroups(guests, sideMap);
  const targets = categoryKey === "all" ? (guests || []) : (groups[categoryKey] || []);
  return buildBroadcastCsv(targets, settings, sentLog, sideMap);
}

export function buildSheetsFormula() {
  return '=IF(I2="","",IF(M2="","",HYPERLINK(M2,"Kirim WA")))';
}

export function buildAppsScriptBlastSnippet() {
  return `// Jalankan di Google Apps Script (gunakan Script Properties untuk FONNTE_TOKEN)
function kirimBroadcastFonnte() {
  const token = PropertiesService.getScriptProperties().getProperty("FONNTE_TOKEN");
  if (!token) throw new Error("Isi FONNTE_TOKEN di Project Settings > Script Properties.");

  // Ganti nama sheet sesuai kategori: "Prioritas Pria", "Prioritas Perempuan", "Umum Pria", atau "Umum Perempuan"
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Prioritas Pria");
  const rows = sheet.getDataRange().getValues();
  const MAX_PER_RUN = 15; // jeda aman anti-spam
  let sent = 0;

  for (let i = 1; i < rows.length && sent < MAX_PER_RUN; i++) {
    const wa = rows[i][7];
    const statusKirim = rows[i][8];
    const pesan = rows[i][9];
    const link = rows[i][10];
    if (!wa || !link || !String(pesan).trim() || String(statusKirim).startsWith("Terkirim")) continue;

    const nomor = String(wa).replace(/\\D/g, "").replace(/^0/, "62");
    UrlFetchApp.fetch("https://api.fonnte.com/send", {
      method: "post",
      headers: { Authorization: token },
      payload: { target: nomor, message: String(pesan), countryCode: "62" },
      muteHttpExceptions: true
    });

    sheet.getRange(i + 1, 9).setValue("Terkirim");
    sent++;
    Utilities.sleep(15000); // jeda 15 detik antar pesan
  }
}`;
}
