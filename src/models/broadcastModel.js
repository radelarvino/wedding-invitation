/**
 * Broadcast model (v4):
 * - 5 ready-to-use invitation templates (4 WhatsApp + 1 Email)
 * - 10 standard {{placeholder}} variables + backward-compatible {nama}/{link}/{kode}/{max}/{tipe}
 * - Synced effective max/maxPax link builder
 * - Sent status tracking persisted in localStorage
 * - WhatsApp & mailto URL builders, CSV export, and Google Sheets/Apps Script automation snippets
 */

const SETTINGS_KEY = "wedding_broadcast_settings_v2";
const LEGACY_SETTINGS_KEY = "wedding_broadcast_settings_v1";
const SENT_LOG_KEY = "wedding_broadcast_sent_v1";

export const EVENT_DEFAULTS = {
  couple_names: "Denayu Tiara Annisa Faisal & Ramiz Qudamah",
  event_date: "Senin, 11 Januari 2027",
  priority_time: "10.30 – 14.30 WIB",
  general_time: "12.00 – 14.30 WIB",
  priority_venue: "KUA Tebet & Roemah Kraton",
  general_venue: "Roemah Kraton",
  priority_address: "Jl. Tebet Barat Dalam Raya No.6B & No.34, Tebet Barat, Kec. Tebet, Jakarta Selatan 12810",
  general_address: "Jl. Tebet Barat Dalam Raya No.34, RT.14/RW.3, Tebet Barat, Kec. Tebet, Kota Jakarta Selatan, DKI Jakarta 12810",
  guest_title_default: "Bapak/Ibu",
  dress_code: "Formal / Batik / Busana Muslim",
  rsvp_deadline: "4 Januari 2027"
};

export const TEMPLATE_PRESETS = {
  whatsapp_formal: {
    id: "whatsapp_formal",
    label: "WA Formal",
    channel: "whatsapp",
    tone: "formal",
    priority:
      "Kepada Yth.\n{{guest_title}} {{guest_name}}\n\n" +
      "Assalamu'alaikum Warahmatullahi Wabarakatuh.\n\n" +
      "Dengan memohon rahmat dan rida Allah SWT, kami bermaksud mengundang {{guest_title}} untuk hadir dan memberikan doa restu pada Akad Nikah serta Tasyakuran pernikahan {{couple_names}}.\n\n" +
      "Hari, tanggal: {{event_date}}\nWaktu: {{event_time}}\nTempat: {{venue_name}}\nAlamat: {{venue_address}}\n\n" +
      "Undangan lengkap dan konfirmasi kehadiran:\n{{invitation_url}}\n\n" +
      "Undangan ini berlaku untuk {max} orang. Kami mohon konfirmasi kehadiran paling lambat {{rsvp_deadline}}.\n\n" +
      "Merupakan kehormatan dan kebahagiaan bagi kami apabila {{guest_title}} berkenan hadir. Mohon maaf undangan ini kami sampaikan melalui pesan elektronik.\n\n" +
      "Wassalamu'alaikum Warahmatullahi Wabarakatuh.\n\nHormat kami,\nDenayu & Ramiz beserta keluarga",
    general:
      "Kepada Yth.\n{{guest_title}} {{guest_name}}\n\n" +
      "Assalamu'alaikum Warahmatullahi Wabarakatuh.\n\n" +
      "Dengan penuh rasa syukur, kami bermaksud mengundang {{guest_title}} untuk hadir dan memberikan doa restu pada Tasyakuran pernikahan {{couple_names}}.\n\n" +
      "Hari, tanggal: {{event_date}}\nWaktu: {{event_time}}\nTempat: {{venue_name}}\nAlamat: {{venue_address}}\n\n" +
      "Undangan lengkap dan konfirmasi kehadiran:\n{{invitation_url}}\n\n" +
      "Undangan ini berlaku untuk {max} orang. Kami mohon konfirmasi kehadiran paling lambat {{rsvp_deadline}}.\n\n" +
      "Merupakan kehormatan dan kebahagiaan bagi kami apabila {{guest_title}} berkenan hadir. Mohon maaf undangan ini kami sampaikan melalui pesan elektronik.\n\n" +
      "Wassalamu'alaikum Warahmatullahi Wabarakatuh.\n\nHormat kami,\nDenayu & Ramiz beserta keluarga"
  },
  whatsapp_warm_casual: {
    id: "whatsapp_warm_casual",
    label: "WA Kasual Hangat",
    channel: "whatsapp",
    tone: "warm_casual",
    priority:
      "Halo {{guest_name}}! {{couple_names}} mau berbagi kabar bahagia nih. Kami mengundangmu hadir di hari pernikahan kami (kuota {max} orang) pada {{event_date}} jam {{event_time}} di {{venue_name}}. Cek detail lokasi, dress code ({{dress_code}}), dan isi RSVP di sini ya: {{invitation_url}}. Ditunggu kehadirannya!",
    general:
      "Halo {{guest_name}}! {{couple_names}} mau berbagi kabar bahagia nih. Kami mengundangmu hadir di hari pernikahan kami pada {{event_date}} jam {{event_time}} di {{venue_name}}. Cek detail lokasi, dress code ({{dress_code}}), dan isi RSVP di sini ya: {{invitation_url}}. Ditunggu kehadirannya!"
  },
  whatsapp_vip_priority: {
    id: "whatsapp_vip_priority",
    label: "WA VIP Prioritas",
    channel: "whatsapp",
    tone: "vip_priority",
    priority:
      "Yth. {{guest_title}} {{guest_name}}, kami merasa terhormat mengundang Anda sebagai tamu kehormatan pada akad & resepsi {{couple_names}}, {{event_date}} pukul {{event_time}} di {{venue_name}}. Akses undangan prioritas (kode: {kode}, kuota {max} orang) & panduan parkir khusus tersedia di: {{invitation_url}}.",
    general:
      "Yth. {{guest_title}} {{guest_name}}, kami merasa terhormat mengundang Anda pada acara tasyakuran {{couple_names}}, {{event_date}} pukul {{event_time}} di {{venue_name}}. Akses undangan & informasi lokasi tersedia di: {{invitation_url}}."
  },
  short_reminder: {
    id: "short_reminder",
    label: "WA Pengingat",
    channel: "whatsapp",
    tone: "reminder",
    priority:
      "Pengingat ramah untuk {{guest_name}}: acara pernikahan {{couple_names}} akan berlangsung pada {{event_date}} ({{event_time}}) di {{venue_name}}. Jika belum sempat konfirmasi RSVP, silakan buka {{invitation_url}}.",
    general:
      "Pengingat ramah untuk {{guest_name}}: acara pernikahan {{couple_names}} akan berlangsung pada {{event_date}} ({{event_time}}) di {{venue_name}}. Jika belum sempat konfirmasi RSVP, silakan buka {{invitation_url}}."
  },
  email_subject_and_body: {
    id: "email_subject_and_body",
    label: "Email Formal",
    channel: "email",
    tone: "formal",
    subject: "Undangan Pernikahan {{couple_names}} — Untuk {{guest_name}}",
    body:
      "Kepada Yth. {{guest_title}} {{guest_name}},\n\n" +
      "Dengan penuh syukur, kami mengundang Anda untuk hadir pada pernikahan {{couple_names}}.\n\n" +
      "Tanggal: {{event_date}}\n" +
      "Waktu: {{event_time}}\n" +
      "Lokasi: {{venue_name}} — {{venue_address}}\n" +
      "Dress Code: {{dress_code}}\n\n" +
      "Buka undangan digital & konfirmasi RSVP: {{invitation_url}}\n" +
      "Batas RSVP: {{rsvp_deadline}}\n\n" +
      "Hormat kami,\n{{couple_names}}"
  }
};

export const TEMPLATE_PLACEHOLDERS = [
  { token: "{{guest_name}}", desc: "Nama tamu" },
  { token: "{{guest_title}}", desc: "Sapaan (mis. Bapak/Ibu, Kak)" },
  { token: "{{invitation_url}}", desc: "Link undangan tersinkron ?pax=" },
  { token: "{{event_date}}", desc: "Tanggal acara" },
  { token: "{{event_time}}", desc: "Jam acara (Prioritas / Umum)" },
  { token: "{{venue_name}}", desc: "Nama lokasi acara" },
  { token: "{{venue_address}}", desc: "Alamat lengkap lokasi" },
  { token: "{{dress_code}}", desc: "Ketentuan busana" },
  { token: "{{rsvp_deadline}}", desc: "Batas konfirmasi RSVP" },
  { token: "{{couple_names}}", desc: "Nama kedua mempelai" },
  { token: "{kode}", desc: "Kode tamu prioritas" },
  { token: "{max}", desc: "Kuota orang (tersinkron)" }
];

export function defaultBroadcastSettings() {
  return {
    channel: "whatsapp",
    preset: "whatsapp_formal",
    priority: TEMPLATE_PRESETS.whatsapp_formal.priority,
    general: TEMPLATE_PRESETS.whatsapp_formal.general,
    emailSubject: TEMPLATE_PRESETS.email_subject_and_body.subject,
    emailBody: TEMPLATE_PRESETS.email_subject_and_body.body,
    guestTitleDefault: EVENT_DEFAULTS.guest_title_default,
    dressCode: EVENT_DEFAULTS.dress_code,
    rsvpDeadline: EVENT_DEFAULTS.rsvp_deadline,
    activeEditor: "priority"
  };
}

export function loadBroadcastSettings() {
  const fallback = defaultBroadcastSettings();
  try {
    const raw =
      JSON.parse(localStorage.getItem(SETTINGS_KEY) || "null") ||
      JSON.parse(localStorage.getItem(LEGACY_SETTINGS_KEY) || "null");
    if (!raw || typeof raw !== "object") return fallback;
    const validEditor = ["priority", "general", "email"].includes(raw.activeEditor)
      ? raw.activeEditor
      : fallback.activeEditor;
    if (raw.preset === "whatsapp_formal") {
      raw.priority = fallback.priority;
      raw.general = fallback.general;
    }
    return {
      channel: raw.channel === "email" ? "email" : "whatsapp",
      preset: typeof raw.preset === "string" ? raw.preset : fallback.preset,
      priority: typeof raw.priority === "string" && raw.priority.trim() ? raw.priority : fallback.priority,
      general: typeof raw.general === "string" && raw.general.trim() ? raw.general : fallback.general,
      emailSubject: typeof raw.emailSubject === "string" && raw.emailSubject.trim() ? raw.emailSubject : fallback.emailSubject,
      emailBody: typeof raw.emailBody === "string" && raw.emailBody.trim() ? raw.emailBody : fallback.emailBody,
      guestTitleDefault: typeof raw.guestTitleDefault === "string" && raw.guestTitleDefault.trim()
        ? raw.guestTitleDefault.trim()
        : fallback.guestTitleDefault,
      dressCode: typeof raw.dressCode === "string" && raw.dressCode.trim()
        ? raw.dressCode.trim()
        : fallback.dressCode,
      rsvpDeadline: typeof raw.rsvpDeadline === "string" && raw.rsvpDeadline.trim()
        ? raw.rsvpDeadline.trim()
        : fallback.rsvpDeadline,
      activeEditor: validEditor
    };
  } catch (_) {
    return fallback;
  }
}

export function saveBroadcastSettings(settings) {
  const fallback = defaultBroadcastSettings();
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({
      channel: settings.channel === "email" ? "email" : "whatsapp",
      preset: settings.preset || "custom",
      priority: String(settings.priority ?? fallback.priority),
      general: String(settings.general ?? fallback.general),
      emailSubject: String(settings.emailSubject ?? fallback.emailSubject),
      emailBody: String(settings.emailBody ?? fallback.emailBody),
      guestTitleDefault: String(settings.guestTitleDefault || fallback.guestTitleDefault).trim(),
      dressCode: String(settings.dressCode || fallback.dressCode).trim(),
      rsvpDeadline: String(settings.rsvpDeadline || fallback.rsvpDeadline).trim(),
      activeEditor: ["priority", "general", "email"].includes(settings.activeEditor)
        ? settings.activeEditor
        : "priority"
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

export function getTemplateForGuest(guest, settings) {
  const s = settings || defaultBroadcastSettings();
  if (s.channel === "email") return s.emailBody || TEMPLATE_PRESETS.email_subject_and_body.body;
  return isGuestPriority(guest) ? s.priority : s.general;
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
    const params = url.searchParams;
    const nama = String(guest.nama || "").trim();
    const kode = String(guest.kode || "").trim() || params.get("k") || "";
    const prio = isGuestPriority(guest);
    ["k", "vip", "tier", "to", "pax"].forEach(key => params.delete(key));
    if (prio && kode) params.set("k", kode);
    else params.set("vip", prio ? "1" : "0");
    if (nama) params.set("to", nama);
    params.set("pax", String(getGuestEffectiveMax(guest)));
    return url.toString();
  } catch (_) {
    return rawLink;
  }
}

export function resolveTemplateVars(guest, settings) {
  const s = settings || defaultBroadcastSettings();
  const prio = isGuestPriority(guest);
  const tipe = prio ? "Prioritas" : "Umum";
  const max = getGuestEffectiveMax(guest);
  const kode = String((guest && guest.kode) || "").trim() || "-";
  const link = buildSyncedGuestLink(guest);
  const nama = String((guest && guest.nama) || "Tamu Undangan").trim();
  const hasOwnTitle = /^(keluarga|bapak|ibu|bpk|sdr|sdri|saudara|saudari|kak|mas|mbak|om|tante|h\.|hj\.)(?=\s|$|\/)/i.test(nama);
  const guestTitle = String(
    (guest && (guest.sapaan || guest.title || guest.guest_title)) ||
    (hasOwnTitle ? "" : s.guestTitleDefault || EVENT_DEFAULTS.guest_title_default)
  ).trim();

  return {
    guest_name: nama,
    guest_title: guestTitle,
    invitation_url: link,
    event_date: EVENT_DEFAULTS.event_date,
    event_time: prio ? EVENT_DEFAULTS.priority_time : EVENT_DEFAULTS.general_time,
    venue_name: prio ? EVENT_DEFAULTS.priority_venue : EVENT_DEFAULTS.general_venue,
    venue_address: prio ? EVENT_DEFAULTS.priority_address : EVENT_DEFAULTS.general_address,
    dress_code: String(s.dressCode || EVENT_DEFAULTS.dress_code).trim(),
    rsvp_deadline: String(s.rsvpDeadline || EVENT_DEFAULTS.rsvp_deadline).trim(),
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

export function formatInvitationMessage(guest, settingsOrTemplate) {
  if (!guest) return "";
  const settings = typeof settingsOrTemplate === "object" && settingsOrTemplate
    ? settingsOrTemplate
    : defaultBroadcastSettings();
  const tpl = typeof settingsOrTemplate === "string"
    ? settingsOrTemplate
    : getTemplateForGuest(guest, settings);
  return applyTemplatePlaceholders(tpl, resolveTemplateVars(guest, settings));
}

export function formatInvitationSubject(guest, settings) {
  if (!guest) return "";
  const s = settings || defaultBroadcastSettings();
  const subjectTpl = s.emailSubject || TEMPLATE_PRESETS.email_subject_and_body.subject;
  return applyTemplatePlaceholders(subjectTpl, resolveTemplateVars(guest, s));
}

export function buildWaHref(guest, settingsOrMessage) {
  const msg = typeof settingsOrMessage === "string"
    ? settingsOrMessage
    : formatInvitationMessage(guest, { ...(settingsOrMessage || defaultBroadcastSettings()), channel: "whatsapp" });
  const num = normalizeWaNumber(guest && guest.wa);
  return num
    ? `https://wa.me/${num}?text=${encodeURIComponent(msg)}`
    : `https://wa.me/?text=${encodeURIComponent(msg)}`;
}

export function buildMailtoHref(guest, settings) {
  const s = settings || defaultBroadcastSettings();
  const to = String((guest && guest.email) || "").trim();
  const subject = formatInvitationSubject(guest, s);
  const body = applyTemplatePlaceholders(
    s.emailBody || TEMPLATE_PRESETS.email_subject_and_body.body,
    resolveTemplateVars(guest, s)
  );
  const params = new URLSearchParams({ subject, body });
  return `mailto:${encodeURIComponent(to)}?${params.toString().replace(/\+/g, "%20")}`;
}

function csvCell(value) {
  let s = String(value == null ? "" : value).replace(/\r\n/g, "\n");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

export function buildBroadcastCsv(guests, settings, sentLog) {
  const s = settings || defaultBroadcastSettings();
  const headers = [
    "Nama",
    "WhatsApp",
    "Tipe",
    "Kode",
    "Kapasitas",
    "Status Kirim",
    "Link Undangan",
    "Pesan WA Siap Kirim",
    "Link WA Direct",
    "Email Subjek",
    "Email Isi"
  ];
  const rows = (guests || []).map(g => {
    const wa = normalizeWaNumber(g.wa);
    const max = getGuestEffectiveMax(g);
    const syncedLink = buildSyncedGuestLink(g);
    const waMsg = formatInvitationMessage(g, { ...s, channel: "whatsapp" });
    const waLink = buildWaHref(g, waMsg);
    const emailSubject = formatInvitationSubject(g, s);
    const emailBody = formatInvitationMessage(g, { ...s, channel: "email" });
    const sentAt = sentLog && sentLog[getGuestKey(g)];
    return [
      g.nama || "",
      wa,
      isGuestPriority(g) ? "Prioritas" : "Umum",
      g.kode || "",
      max,
      sentAt ? `Terkirim (${sentAt.slice(0, 10)})` : "Belum",
      syncedLink,
      waMsg,
      waLink,
      emailSubject,
      emailBody
    ].map(csvCell).join(",");
  });
  return "\uFEFF" + [headers.map(csvCell).join(","), ...rows].join("\r\n");
}

export function buildSheetsFormula() {
  return (
    '=IF(B2="","",HYPERLINK("https://wa.me/"&REGEXREPLACE(TEXT(B2,"0"),"^0","62")' +
    '&"?text="&ENCODEURL("Assalamu\'alaikum "&A2&", kami mengundang Anda pada pernikahan Denayu & Ramiz. "' +
    '&"Tautan undangan: "&G2),"Kirim WA"))'
  );
}

export function buildAppsScriptBlastSnippet() {
  return `// Jalankan di Google Apps Script (gunakan Script Properties untuk FONNTE_TOKEN)
function kirimBroadcastFonnte() {
  const token = PropertiesService.getScriptProperties().getProperty("FONNTE_TOKEN");
  if (!token) throw new Error("Isi FONNTE_TOKEN di Project Settings > Script Properties.");

  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Tamu");
  const rows = sheet.getDataRange().getValues();
  const MAX_PER_RUN = 15; // jeda aman anti-spam
  let sent = 0;

  for (let i = 1; i < rows.length && sent < MAX_PER_RUN; i++) {
    const [nama, max, kode, tipe, wa, , , , link, statusKirim] = rows[i];
    if (!wa || !link || statusKirim === "Terkirim") continue;

    const nomor = String(wa).replace(/\\D/g, "").replace(/^0/, "62");
    const pesan = "Assalamu'alaikum " + nama + ",\\n\\n"
      + "Kami mengundang Anda di pernikahan Denayu & Ramiz.\\n"
      + "Tautan undangan: " + link;

    UrlFetchApp.fetch("https://api.fonnte.com/send", {
      method: "post",
      headers: { Authorization: token },
      payload: { target: nomor, message: pesan, countryCode: "62" },
      muteHttpExceptions: true
    });

    sheet.getRange(i + 1, 10).setValue("Terkirim");
    sent++;
    Utilities.sleep(15000); // jeda 15 detik antar pesan
  }
}`;
}
