/* =====================================================================
   DASHBOARD TAMU — front-end untuk Web App Apps Script
   ===================================================================== */
const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ic = n => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const CONFIG = window.WEDDING_CONFIG || {};
const API = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(CONFIG.SCRIPT_URL || "") ? CONFIG.SCRIPT_URL : "";

const SESSION_KEY = "wedding_admin_session";
const state = {
  token: "",
  username: "",
  name: "",
  role: "",
  guests: [],
  wishes: [],
  accounts: [],
  stats: {},
  demo: false,
  filter: "all",
  sort: "default",
  q: "",
  wishFilter: "all",
  wishQ: "",
  activeTab: "overview",
  selectedGuestRows: new Set(),
  lastSelectedGuestRow: null,
  broadcastFilter: "pending",
  broadcastSideFilter: "all",
  broadcastQ: "",
  broadcastIndex: 0,
  broadcastSettings: null,
  broadcastSentLog: null,
  guestSideMap: null,
  auditLocale: "id"
};
let mfaChallenge = "";
const isAdmin = () => state.role === "admin";
const canEditGuest = () => state.role === "admin" || state.role === "moderator";
const isAuthError = err => /sesi berakhir|sesi admin tidak valid|token tidak valid|silakan masuk kembali/i.test((err && err.message) || "");

/* ---------- demo ---------- */
const demoLink = (k, n, tipe = "Prioritas") => {
  const url = new URL("index.html", location.href);
  const prio = String(tipe).toLowerCase() !== "umum";
  if (prio && k) url.searchParams.set("k", String(k).trim());
  else {
    url.searchParams.set("vip", prio ? "1" : "0");
    if (k) url.searchParams.set("kd", String(k).trim());
  }
  if (n) url.searchParams.set("to", String(n).trim());
  return url.toString();
};
const demoGuests = [
  { row: 2, nama: "Budi Santoso", max: 3, maxPax: 3, kode: "DEMO123", tipe: "Prioritas", sisi: "pria", wa: "6281234567890", konfirmasi: "Hadir", jumlahKonfirmasi: 3, catatan: "Keluarga mempelai pria" },
  { row: 3, nama: "Keluarga Hartono", max: 4, maxPax: 4, kode: "HRT889", tipe: "Prioritas", sisi: "perempuan", wa: "6281298765432", konfirmasi: "Hadir", jumlahKonfirmasi: 4, catatan: "Keluarga mempelai perempuan" },
  { row: 4, nama: "Siti Aminah", max: 2, maxPax: 2, kode: "STA220", tipe: "Prioritas", sisi: "perempuan", wa: "", konfirmasi: "Tidak dapat hadir", jumlahKonfirmasi: 0, catatan: "" },
  { row: 5, nama: "Rizky Pratama", max: 2, maxPax: 2, kode: "RZK551", tipe: "Prioritas", sisi: "pria", wa: "6281355566677", konfirmasi: "Hadir", jumlahKonfirmasi: 2, catatan: "" },
  { row: 6, nama: "Nadia Safitri", max: 1, maxPax: 1, kode: "NAD771", tipe: "Prioritas", sisi: "perempuan", wa: "6281199911122", konfirmasi: "Belum", jumlahKonfirmasi: 0, catatan: "" },
  { row: 7, nama: "Keluarga Wijaya", max: 4, maxPax: 4, kode: "WJY332", tipe: "Prioritas", sisi: "pria", wa: "", konfirmasi: "Belum", jumlahKonfirmasi: 0, catatan: "" },
  { row: 8, nama: "Alya Putri", max: 2, maxPax: 2, kode: "", tipe: "Umum", sisi: "perempuan", wa: "", konfirmasi: "Belum", jumlahKonfirmasi: 0, catatan: "" },
  { row: 9, nama: "Fajar Nugroho", max: 1, maxPax: 1, kode: "", tipe: "Umum", sisi: "pria", wa: "", konfirmasi: "Hadir", jumlahKonfirmasi: 1, catatan: "" }
].map(g => ({ ...g, link: demoLink(g.kode, g.nama, g.tipe) }));
const demoWishes = [
  { id: "fajar nugroho|2026-12-01T20:10:00+07:00", nama: "Fajar Nugroho", hadir: "Hadir", ucapan: "Barakallahu lakuma wa baraka alaikuma wa jama'a bainakuma fii khair.", waktu: "2026-12-01T20:10:00+07:00", status: "Tampil" },
  { id: "keluarga hartono|2026-11-30T13:22:00+07:00", nama: "Keluarga Hartono", hadir: "Hadir", ucapan: "Selamat menempuh hidup baru. Semoga sakinah, mawaddah, warahmah.", waktu: "2026-11-30T13:22:00+07:00", status: "Tampil" },
  { id: "siti aminah|2026-11-28T09:05:00+07:00", nama: "Siti Aminah", hadir: "Tidak dapat hadir", ucapan: "Mohon maaf belum bisa hadir. Semoga hari bahagianya penuh berkah.", waktu: "2026-11-28T09:05:00+07:00", status: "Tampil" },
  { id: "rizky pratama|2026-11-27T18:45:00+07:00", nama: "Rizky Pratama", hadir: "Hadir", ucapan: "Congrats Denayu & Ramiz! Sampai jumpa di hari H.", waktu: "2026-11-27T18:45:00+07:00", status: "Tampil" }
];
const demoAccounts = [
  { username: "moderator1", nama: "Sari Kusuma", role: "moderator", status: "Aktif", dibuat: "2026-11-20T10:00:00+07:00", terakhir: "2026-12-13T07:45:00+07:00" },
  { username: "moderator2", nama: "Dian Pratama", role: "moderator", status: "Nonaktif", dibuat: "2026-11-21T09:30:00+07:00", terakhir: "" }
];

/* ---------- util ---------- */
function toast(text) {
  const el = $("#toast");
  el.textContent = text;
  el.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove("show"), 3000);
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch (e) {
    try {
      const ta = document.createElement("textarea");
      ta.value = text; ta.style.cssText = "position:fixed;opacity:0";
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand("copy"); ta.remove(); return ok;
    } catch (_) { return false; }
  }
}
function fmtTime(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (isNaN(d)) return String(value);
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(d);
}
function fmtNum(n) { return (+n || 0).toLocaleString("id-ID"); }
let adminMvcLoadPromise = null;
let adminMvcLoadError = "";
function ensureAdminMvcLoaded() {
  if (window.AdminMVC) return Promise.resolve(window.AdminMVC);
  if (adminMvcLoadPromise) return adminMvcLoadPromise;
  adminMvcLoadError = "";
  adminMvcLoadPromise = import("/src/controllers/adminController.js?v=20")
    .then(mod => {
      if (mod && mod.AdminMVC && !window.AdminMVC) window.AdminMVC = mod.AdminMVC;
      return window.AdminMVC || null;
    })
    .catch(err => {
      adminMvcLoadError = (err && err.message) || "Modul panel gagal dimuat.";
      adminMvcLoadPromise = null;
      return null;
    });
  return adminMvcLoadPromise;
}
function renderModuleFallback(panel, label) {
  if (!panel) return;
  if (adminMvcLoadError) {
    panel.innerHTML = `<div class="panel-card"><div class="panel-head"><div><p class="eyebrow">${esc(label)}</p><h2>Gagal memuat modul</h2></div><button class="btn btn-sm" type="button" data-retry-mvc>${ic("refresh")} Coba lagi</button></div><p class="panel-copy">${esc(adminMvcLoadError)} Muat ulang halaman (Ctrl/Cmd+Shift+R) atau pastikan login pengunci browser masih aktif.</p></div>`;
    const btn = panel.querySelector("[data-retry-mvc]");
    if (btn) {
      btn.onclick = () => {
        adminMvcLoadError = "";
        adminMvcLoadPromise = null;
        ensureAdminMvcLoaded().then(() => renderAll());
      };
    }
    return;
  }
  panel.innerHTML = `<div class="panel-card"><p class="panel-copy">Memuat panel ${esc(label)}…</p></div>`;
  ensureAdminMvcLoaded().then(mvc => {
    if (mvc) {
      if (!$("#app").hidden) renderAll();
    } else if (adminMvcLoadError) {
      renderModuleFallback(panel, label);
    }
  });
}
window.addEventListener("wedding:admin-mvc-ready", () => {
  adminMvcLoadError = "";
  if (typeof state !== "undefined" && $("#app") && !$("#app").hidden) {
    renderAll();
  }
});
function getBroadcast() {
  return window.AdminMVC && window.AdminMVC.Broadcast ? window.AdminMVC.Broadcast : null;
}
function ensureBroadcastState() {
  const bc = getBroadcast();
  if (!bc) return null;
  if (!state.broadcastSettings) state.broadcastSettings = bc.loadBroadcastSettings();
  if (!state.broadcastSentLog) state.broadcastSentLog = bc.loadSentLog();
  if (!state.guestSideMap && typeof bc.loadGuestSides === "function") state.guestSideMap = bc.loadGuestSides();
  if (!state.guestSideMap) state.guestSideMap = {};
  return bc;
}
/* ---------- kata pengantar bersama (admin & moderator) ---------- */
const INTRO_KEYS = ["priority_pria", "priority_perempuan", "general_pria", "general_perempuan", "emailSubject", "emailBody"];
const introDirty = new Set();   // kolom yang diubah di sini dan belum tersimpan di server
let introReady = false;         // server sudah menjawab introget
let introTimer = 0;
function introValue(key) {
  const s = state.broadcastSettings;
  return String((key.startsWith("email") ? s[key] : (s.categoryTemplates || {})[key]) || "");
}
function setIntroValue(key, value) {
  const s = state.broadcastSettings;
  if (key.startsWith("email")) s[key] = value;
  else s.categoryTemplates = { ...s.categoryTemplates, [key]: value };
}
function queueIntroSave(keys) {
  if (state.demo) return;
  keys.forEach(k => introDirty.add(k));
  clearTimeout(introTimer);
  introTimer = setTimeout(flushIntro, 800);
}
async function flushIntro() {
  clearTimeout(introTimer);
  if (state.demo || !state.token || !introReady || !introDirty.size) return;
  const items = {};
  introDirty.forEach(k => { items[k] = introValue(k); });
  try {
    await apiPost({ action: "introsave", items });
    Object.keys(items).forEach(k => { if (introValue(k) === items[k]) introDirty.delete(k); });
  } catch (err) {
    toast(`Kata pengantar belum tersimpan bersama: ${err.message}`);
  }
}
/* Pihak mempelai dibagikan dengan cara yang sama. sidesSeen = isi terakhir yang sama dengan server. */
let sidesSeen = null;
let sidesTimer = 0;
function sideChanges() {
  const now = state.guestSideMap || {};
  const changes = {};
  new Set([...Object.keys(now), ...Object.keys(sidesSeen || {})]).forEach(k => {
    if ((now[k] || "") !== (sidesSeen[k] || "")) changes[k] = now[k] || "";
  });
  return changes;
}
function queueSidePush() {
  if (state.demo || !sidesSeen) return;
  clearTimeout(sidesTimer);
  sidesTimer = setTimeout(flushSides, 800);
}
async function flushSides() {
  clearTimeout(sidesTimer);
  if (state.demo || !state.token || !sidesSeen) return;
  const sides = sideChanges();
  if (!Object.keys(sides).length) return;
  try {
    await apiPost({ action: "introsave", sides });
    if (sidesSeen) Object.assign(sidesSeen, sides);
  } catch (err) {
    toast(`Pihak mempelai belum tersimpan bersama: ${err.message}`);
  }
}
/* Admin: data lama di perangkat ini ikut terunggah. Moderator: mengikuti data admin. */
async function applySharedSides(bc, sides) {
  if (!sides) throw new Error("perbarui Apps Script untuk pihak mempelai");
  let local = state.guestSideMap || {};
  if (isAdmin()) {
    const seed = {};
    Object.keys(local).forEach(k => { if (!(k in sides)) seed[k] = local[k]; });
    if (Object.keys(seed).length) ({ sides } = await apiPost({ action: "introsave", seed: true, sides: seed }));
  }
  const next = Object.keys(sides).length ? {} : { ...local };
  Object.entries(sides).forEach(([k, v]) => { if (v) next[k] = v; });
  const changed = JSON.stringify(next) !== JSON.stringify(local);
  state.guestSideMap = next;
  sidesSeen = { ...next };
  bc.saveGuestSides(next);
  return changed;
}
async function syncIntro() {
  if (state.demo) return;
  await ensureAdminMvcLoaded();
  const bc = ensureBroadcastState();
  if (!bc) return;
  try {
    await flushSides();
    let { intro, sides } = await apiPost({ action: "introget" });
    if (!intro) throw new Error("perbarui Apps Script");
    if (isAdmin()) {
      // Teks admin yang sudah ada menjadi isi awal bersama.
      const seed = {};
      INTRO_KEYS.forEach(k => { if (!(k in intro) && introValue(k).trim()) seed[k] = introValue(k); });
      if (Object.keys(seed).length) ({ intro } = await apiPost({ action: "introsave", seed: true, items: seed }));
    }
    let changed = false;
    INTRO_KEYS.forEach(k => {
      if (k in intro && !introDirty.has(k) && intro[k] !== introValue(k)) {
        setIntroValue(k, intro[k]);
        changed = true;
      }
    });
    introReady = true;
    if (changed) bc.saveBroadcastSettings(state.broadcastSettings);
    await flushIntro();
    if (await applySharedSides(bc, sides)) changed = true;
    if (changed && !$("#app").hidden) renderAll();
  } catch (err) {
    toast(`Kata pengantar belum tersinkron: ${err.message}`);
  }
}
function guestLink(g) {
  const bc = getBroadcast();
  if (bc && typeof bc.buildSyncedGuestLink === "function") {
    return bc.buildSyncedGuestLink(g);
  }
  const raw = String((g && g.link) || "").trim();
  if (!raw) return "";
  try {
    const url = new URL(raw, location.href);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    url.searchParams.delete("pax");
    const prio = String((g && g.tipe) || "Prioritas").toLowerCase() !== "umum";
    const kode = String((g && g.kode) || "").trim();
    if (prio && kode) {
      url.searchParams.set("k", kode);
      url.searchParams.delete("kd");
      url.searchParams.delete("vip");
      url.searchParams.delete("tier");
    } else {
      if (!url.searchParams.has("vip")) url.searchParams.set("vip", "0");
      if (kode) url.searchParams.set("kd", kode);
    }
    if (!url.searchParams.has("to") && g && g.nama) url.searchParams.set("to", String(g.nama).trim());
    return url.toString();
  } catch (_) {
    return "";
  }
}
function waMessage(g) {
  const bc = ensureBroadcastState();
  if (bc) return bc.formatInvitationMessage(g, state.broadcastSettings);
  const link = guestLink(g);
  return `Assalamu'alaikum ${g.nama}, kami mengundang Anda untuk hadir di pernikahan Denayu & Ramiz. Berikut tautan undangannya: ${link}`;
}
function waHref(g) {
  const bc = ensureBroadcastState();
  const msg = waMessage(g);
  if (bc) return bc.buildWaHref(g, msg);
  let n = String(g.wa || "").replace(/\D/g, "");
  if (n.startsWith("0")) n = "62" + n.slice(1);
  if (n.startsWith("8")) n = "62" + n;
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`;
}
function csvCell(value) {
  let s = String(value == null ? "" : value).replace(/\r?\n/g, " ");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}
function openSpreadsheetResultModal({ title, subtitle, url = "", tabs = [], tsv = "", error = "", rowCount = 0 }) {
  modal.classList.remove("modal--wide");
  const tabHtml = tabs.length
    ? `<p class="modal-sub">Tab yang dirapikan: <b>${tabs.map(esc).join("</b>, <b>")}</b>.</p>`
    : "";
  const errHtml = error
    ? `<div class="bc-warn" role="alert">${esc(error)}</div>`
    : "";
  const openBtn = url
    ? `<a class="btn" href="${esc(url)}" target="_blank" rel="noopener">${ic("link")} Buka Google Spreadsheet</a>`
    : "";
  $("#modalCard").innerHTML = `
    <button class="modal-close" type="button" data-close aria-label="Tutup">${ic("x")}</button>
    <p class="eyebrow">Google Spreadsheet</p>
    <h2>${esc(title)}</h2>
    <p class="modal-sub">${subtitle}</p>
    ${tabHtml}
    ${errHtml}
    <div class="modal-info">
      <span>Format 1 sheet rapi (<b>Rekap Kirim Undangan</b>): <b>No · Nama Tamu · Pihak Mempelai · Tipe Undangan · Kode · Maks Tamu · Kata Pengantar + Link Undangan</b> (${fmtNum(rowCount)} baris).</span>
    </div>
    <div class="modal-actions">
      ${openBtn}
      <button class="btn ${url ? "btn-ghost" : ""}" type="button" id="copySheetsTsvBtn">${ic("copy")} Salin Tabel untuk Google Sheets</button>
      <button class="btn btn-ghost" type="button" data-close>Tutup</button>
    </div>`;
  modal.showModal();
  const copyBtn = $("#copySheetsTsvBtn");
  if (copyBtn) {
    copyBtn.onclick = async () => {
      const ok = await copyText(tsv);
      toast(ok ? "Tabel tersalin! Buka Google Sheets lalu tekan Ctrl+V (Cmd+V)." : "Gagal menyalin tabel.");
    };
  }
}

async function exportToGoogleSpreadsheet(singleCategoryKey = "") {
  const bc = ensureBroadcastState();
  if (!bc) return toast("Modul ekspor belum siap. Muat ulang halaman.");
  const groups = bc.buildCategoryGroups(state.guests, state.guestSideMap);
  const targets = singleCategoryKey
    ? (groups[singleCategoryKey] || [])
    : (getFilteredGuests().length ? getFilteredGuests() : state.guests);
  if (!targets.length) return toast("Tidak ada data tamu untuk diekspor.");

  const payload = bc.buildSpreadsheetExportPayload(
    singleCategoryKey ? state.guests : targets,
    state.broadcastSettings,
    state.guestSideMap,
    { singleCategoryKey }
  );
  const tsv = bc.buildSheetsTsv(targets, state.broadcastSettings, state.guestSideMap);

  if (state.demo) {
    openSpreadsheetResultModal({
      title: "Siap ditempel ke Google Spreadsheet",
      subtitle: "Mode demo tidak terhubung ke Spreadsheet langsung. Klik <b>Salin Tabel</b> lalu tempel (<code>Ctrl+V</code>) di sel <code>A1</code> Google Sheets—semua 7 kolom tertata rapi dalam 1 sheet.",
      tsv,
      rowCount: targets.length
    });
    return;
  }

  if (!isAdmin()) {
    openSpreadsheetResultModal({
      title: "Salin ke Google Spreadsheet",
      subtitle: "Hanya administrator yang dapat menulis langsung ke Spreadsheet. Anda tetap dapat menyalin tabel 7 kolom ini ke Google Sheets.",
      tsv,
      rowCount: targets.length
    });
    return;
  }

  const topBtn = $("#exportCsvBtn");
  const prevHtml = topBtn ? topBtn.innerHTML : "";
  if (topBtn) {
    topBtn.disabled = true;
    topBtn.innerHTML = `${ic("refresh")} Mengirim…`;
  }
  toast("Menyiapkan 1 sheet rapi di Google Spreadsheet…");

  try {
    const res = await apiPost({
      action: "exportspreadsheet",
      headers: payload.headers,
      sheets: payload.sheets,
      removeTabs: payload.removeTabs || []
    });
    const url = (res && res.url) || "";
    const tabs = (res && Array.isArray(res.tabs)) ? res.tabs : payload.sheets.map(s => s.name);
    const removed = (res && Array.isArray(res.removedTabs)) ? res.removedTabs : [];
    const removedNote = removed.length
      ? ` Tab lama yang dihapus: <b>${removed.map(esc).join("</b>, <b>")}</b>.`
      : " Ke-4 kategori dikelola langsung dari dashboard Admin &amp; Moderator.";
    openSpreadsheetResultModal({
      title: "Berhasil diekspor ke Google Spreadsheet",
      subtitle: `Semua 7 kolom tamu (termasuk <b>Kata Pengantar + Link Undangan</b>) sudah dirapikan dalam 1 tab <b>Rekap Kirim Undangan</b>.${removedNote}`,
      url,
      tabs,
      tsv,
      rowCount: targets.length
    });
    toast("Data berhasil dikirim rapi ke Google Spreadsheet.");
  } catch (err) {
    const rawMsg = (err && err.message) || "Gagal mengirim ke Google Spreadsheet.";
    const friendlyMsg = /aksi tidak dikenal|unknown action|tidak didukung/i.test(rawMsg)
      ? "Endpoint exportspreadsheet belum aktif di Apps Script. Perbarui file apps-script-mfa/MFA.gs lalu deploy versi baru. Sementara itu, gunakan tombol Salin Tabel di bawah lalu tempel (Ctrl+V) ke sel A1 Google Sheets."
      : rawMsg;
    openSpreadsheetResultModal({
      title: "Salin langsung ke Google Spreadsheet",
      subtitle: "Anda dapat menempelkan seluruh tabel 7 kolom ini langsung ke sel <code>A1</code> Google Sheets tanpa file CSV atau XLSX.",
      tsv,
      error: friendlyMsg,
      rowCount: targets.length
    });
    if (isAuthError(err)) logout(true);
  } finally {
    if (topBtn) {
      topBtn.disabled = false;
      topBtn.innerHTML = prevHtml;
    }
  }
}

function exportGuestsCsv() {
  return exportToGoogleSpreadsheet("");
}
function deriveStats() {
  const g = state.guests;
  const confirmed = g.filter(x => x.konfirmasi === "Hadir");
  const no = g.filter(x => x.konfirmasi === "Tidak dapat hadir");
  return {
    terdaftar: g.length,
    prioritas: g.filter(x => String(x.tipe).toLowerCase() !== "umum").length,
    kapasitas: g.reduce((a, x) => a + (+x.max || 1), 0),
    konfirmasiHadir: confirmed.length,
    konfirmasiOrang: confirmed.reduce((a, x) => a + (+x.jumlahKonfirmasi || +x.max || 1), 0),
    konfirmasiTidak: no.length,
    ucapan: state.wishes.length
  };
}

/* ---------- API ---------- */
async function readJson(res) {
  const text = await res.text();
  try { return JSON.parse(text); }
  catch (_) { throw new Error("Respons server tidak valid. Periksa URL Apps Script."); }
}
async function apiLogin(username, password) {
  const res = await fetch(API, {
    method: "POST",
    referrerPolicy: "no-referrer",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action: "login", username, password })
  });
  const json = await readJson(res);
  if (!json || json.ok === false) throw new Error((json && json.error) || "Tidak dapat masuk.");
  return json.data || {};
}
async function apiGet(type) {
  const url = new URL(API);
  url.search = new URLSearchParams({ action: "admin", token: state.token, type });
  const res = await fetch(url.toString(), { cache: "no-store", referrerPolicy: "no-referrer" });
  const json = await readJson(res);
  if (!json || json.ok === false) throw new Error((json && json.error) || "Permintaan gagal.");
  return json.data;
}
async function apiPost(payload) {
  const res = await fetch(API, {
    method: "POST",
    referrerPolicy: "no-referrer",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ ...payload, token: state.token })
  });
  const json = await readJson(res);
  if (!json || json.ok === false) throw new Error((json && json.error) || "Data gagal disimpan.");
  return json;
}
async function loadAll(silent) {
  if (state.demo) {
    state.stats = deriveStats();
    renderAll();
    return;
  }
  if (!silent) setBusy(true);
  try {
    const requests = [
      apiGet("stats"), apiGet("guests"), apiGet("wishes")
    ];
    if (isAdmin()) requests.push(apiGet("accounts"));
    const [stats, guests, wishes, accounts] = await Promise.all(requests);
    state.guests = guests || [];
    state.wishes = (wishes || []).map((w, i) =>
      window.AdminMVC ? window.AdminMVC.normalizeWish(w, i) : w
    );
    state.accounts = accounts || [];
    state.stats = stats || deriveStats();
    pruneGuestSelection();
    renderAll();
  } catch (err) {
    toast(err.message || "Gagal memuat data.");
    if (isAuthError(err)) logout(true);
  } finally {
    if (!silent) setBusy(false);
  }
}
function setBusy(on) {
  $("#refreshBtn").disabled = on;
  $("#refreshBtn").classList.toggle("loading", on);
  $("#refreshBtn").innerHTML = on ? `${ic("refresh")} Memuat…` : `${ic("refresh")} Muat ulang`;
}

/* ---------- login & sesi (token hanya di memori JS, tidak disimpan ke Web Storage) ---------- */
function readSession() {
  try { sessionStorage.removeItem(SESSION_KEY); } catch (_) {}
  return null;
}
function saveSession() {
  try { sessionStorage.removeItem(SESSION_KEY); } catch (_) {}
}
function clearSession() {
  try { sessionStorage.removeItem(SESSION_KEY); } catch (_) {}
}
function applyRoleUI() {
  const admin = isAdmin();
  document.body.dataset.role = state.role || "";
  $("#roleBadge").hidden = !state.role;
  $("#roleBadge").textContent = admin ? "Administrator" : "Moderator";
  $("#userChip").hidden = !state.role;
  $("#userName").textContent = state.name || "Panitia";
  $("#userRole").textContent = admin ? "Administrator" : "Moderator";
  $("#userAvatar").textContent = (state.name || (admin ? "A" : "M")).charAt(0).toUpperCase();
  $("#welcomeName").textContent = state.name || (admin ? "Admin" : "Moderator");
  $("#pageSub").textContent = admin
    ? "Pantau tamu, tautan undangan, konfirmasi RSVP, dan kelola akses panitia dari satu tempat."
    : "Pantau daftar tamu, ubah data/jumlah pax tamu, pratinjau kata pengantar, dan salin tautan undangan.";
  $$("[data-admin-only]").forEach(el => { el.hidden = !admin; });
  $$(".tab").forEach(t => { if (t.dataset.tab === "accounts") t.hidden = !admin; });
  if (!admin && $("#panel-accounts").classList.contains("on")) openTab("overview");
}
let mfaResendTimer = null;
function startResendCooldown(btn, seconds, baseLabel = "Kirim ulang kode") {
  if (!btn) return;
  clearInterval(mfaResendTimer);
  let left = Math.max(0, Math.floor(+seconds || 0));
  if (left <= 0) {
    btn.disabled = false;
    btn.innerHTML = `${ic("mail")} ${baseLabel}`;
    return;
  }
  btn.disabled = true;
  btn.textContent = `Kirim ulang dalam ${left}d…`;
  mfaResendTimer = setInterval(() => {
    left -= 1;
    if (left <= 0) {
      clearInterval(mfaResendTimer);
      mfaResendTimer = null;
      btn.disabled = false;
      btn.innerHTML = `${ic("mail")} ${baseLabel}`;
    } else {
      btn.textContent = `Kirim ulang dalam ${left}d…`;
    }
  }, 1000);
}
function showMfaGate(data) {
  mfaChallenge = data.challenge;
  $("#gateForm").hidden = true;
  $("#mfaGateForm").hidden = false;
  $("#mfaGateDesc").textContent = `Kode 6 digit telah dikirim ke ${data.maskedEmail || "email Anda"}. Periksa Inbox atau Spam (berlaku 5 menit).`;
  $("#mfaGateMsg").textContent = "";
  $("#mfaCodeInput").value = "";
  $("#mfaGateBtn").disabled = false;
  $("#mfaGateBtn").textContent = "Verifikasi & masuk";
  $("#mfaResendBtn").hidden = false;
  startResendCooldown($("#mfaResendBtn"), 60);
  $("#mfaCodeInput").focus();
}
function hideMfaGate() {
  clearInterval(mfaResendTimer);
  mfaChallenge = "";
  $("#mfaGateForm").hidden = true;
  $("#mfaResendBtn").hidden = true;
  $("#gateForm").hidden = false;
}
async function mfaPost(payload) {
  const res = await fetch(API, {
    method: "POST",
    referrerPolicy: "no-referrer",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(payload)
  });
  const json = await readJson(res);
  if (!json || json.ok === false) throw new Error((json && json.error) || "Verifikasi gagal.");
  return json.data || json;
}
function startSession(data, fallbackName) {
  const user = data.user || {};
  state.token = data.token || "";
  state.username = user.username || fallbackName;
  state.name = user.name || fallbackName;
  state.role = user.role === "admin" ? "admin" : "moderator";
  state.demo = false;
  saveSession();
}
async function login(username, password) {
  const btn = $("#gateBtn");
  const msg = $("#gateMsg");
  btn.disabled = true;
  btn.textContent = "Memeriksa…";
  msg.textContent = "";
  if (!API) {
    const user = String(username).trim().toLowerCase();
    if (user === "admin" && password === "admin") { await enterDemo("admin"); return; }
    if (user === "moderator" && password === "moderator") { await enterDemo("moderator"); return; }
    msg.textContent = "Mode demo: gunakan admin / admin atau moderator / moderator.";
    btn.disabled = false;
    btn.textContent = "Masuk dashboard";
    $("#loginPass").focus();
    return;
  }
  try {
    const data = await apiLogin(username, password);
    if (data.mfaRequired) {
      showMfaGate(data);
      btn.disabled = false;
      btn.textContent = "Masuk dashboard";
      return;
    }
    // Gagal tertutup: tanpa MFA di server, dashboard tidak dibuka.
    if (data.mfaVerified !== true) throw new Error("Verifikasi 2 langkah belum dipasang di Apps Script (lihat apps-script-mfa/MFA.gs).");
    startSession(data, username);
    await enterApp();
  } catch (err) {
    state.token = "";
    clearSession();
    msg.textContent = err.message || "Tidak dapat terhubung ke Spreadsheet.";
    btn.disabled = false;
    btn.textContent = "Masuk dashboard";
    $("#loginPass").focus();
  }
}
async function enterApp() {
  $("#gate").hidden = true;
  $("#app").hidden = false;
  $("#logoutBtn").hidden = false;
  $("#modeBadge").hidden = !state.demo;
  $("#modeBadge").textContent = "Mode demo — data tidak tersimpan";
  applyRoleUI();
  openTab("overview");
  await loadAll();
  if (state.token) await syncIntro();
}
function logout(expired) {
  if (!state.demo && state.token && API) {
    fetch(API, {
      method: "POST",
      referrerPolicy: "no-referrer",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "logout", token: state.token })
    }).catch(() => {});
  }
  clearSession();
  clearTimeout(introTimer);
  introDirty.clear();
  introReady = false;
  clearTimeout(sidesTimer);
  sidesSeen = null;
  state.token = "";
  state.username = "";
  state.name = "";
  state.role = "";
  state.demo = false;
  state.accounts = [];
  state.selectedGuestRows.clear();
  state.lastSelectedGuestRow = null;
  state.activeTab = "overview";
  $("#app").hidden = true;
  $("#gate").hidden = false;
  $("#logoutBtn").hidden = true;
  $("#roleBadge").hidden = true;
  $("#userChip").hidden = true;
  $("#modeBadge").hidden = true;
  hideMfaGate();
  $("#gateBtn").disabled = false;
  $("#gateBtn").textContent = "Masuk dashboard";
  $("#demoBox").hidden = !!API;
  $("#loginPass").value = "";
  $("#gateMsg").textContent = expired ? "Sesi berakhir. Silakan masuk kembali." : "";
  $("#loginUser").focus();
  window.scrollTo(0, 0);
}
async function enterDemo(role) {
  $("#gateBtn").disabled = false;
  $("#gateBtn").textContent = "Masuk dashboard";
  $("#gateMsg").textContent = "";
  state.demo = true;
  state.token = "";
  state.username = role === "admin" ? "demo-admin" : "demo-moderator";
  state.name = role === "admin" ? "Admin Demo" : "Moderator Demo";
  state.role = role === "admin" ? "admin" : "moderator";
  state.guests = demoGuests.map(g => ({ ...g }));
  state.wishes = demoWishes.map(w => ({ ...w }));
  state.accounts = role === "admin" ? demoAccounts.map(a => ({ ...a })) : [];
  state.stats = deriveStats();
  await enterApp();
  toast(`Mode demo ${role === "admin" ? "admin" : "moderator"} aktif. Data hanya tersimpan selama halaman terbuka.`);
}

/* ---------- render ---------- */
function renderAll() {
  queueSidePush();
  renderStats();
  renderProgress();
  renderStatusSummary();
  renderRecent();
  renderGuests();
  renderBroadcast();
  renderWishes();
  renderAudit();
  if (isAdmin()) renderAccounts();
}

function renderStats() {
  const s = state.stats;
  const belum = Math.max(0, state.guests.length - (+s.konfirmasiHadir || 0) - (+s.konfirmasiTidak || 0));
  const cards = [
    { icon: "users", label: "Tamu terdaftar", value: fmtNum(s.terdaftar), sub: `${fmtNum(s.prioritas)} prioritas · ${fmtNum(Math.max(0, (+s.terdaftar || 0) - (+s.prioritas || 0)))} umum` },
    { icon: "heart", label: "Konfirmasi hadir", value: fmtNum(s.konfirmasiHadir), sub: `${fmtNum(s.konfirmasiOrang)} orang diperkirakan hadir` },
    { icon: "clock", label: "Belum konfirmasi", value: fmtNum(belum), sub: `dari ${fmtNum(s.kapasitas)} kapasitas total` },
    { icon: "message", label: "Ucapan masuk", value: fmtNum(s.ucapan), sub: `${fmtNum(s.konfirmasiTidak)} tamu berhalangan` }
  ];
  $("#stats").innerHTML = cards.map((c, i) => `<article class="stat-card" style="--i:${i}">
    <span class="stat-icon">${ic(c.icon)}</span>
    <span class="stat-label">${c.label}</span>
    <strong class="stat-value">${c.value}</strong>
    <span class="stat-sub">${c.sub}</span>
  </article>`).join("");
}
function renderProgress() {
  const s = state.stats;
  const totalGuests = Math.max(1, state.guests.length || +s.terdaftar || 0);
  const responded = (+s.konfirmasiHadir || 0) + (+s.konfirmasiTidak || 0);
  const pct = state.guests.length || s.terdaftar ? Math.min(100, Math.round(responded / totalGuests * 100)) : 0;
  $("#progressFill").style.width = pct + "%";
  $("#progressLabel").textContent = pct + "%";
  $("#progressNote").textContent = `${fmtNum(responded)} dari ${fmtNum(state.guests.length || s.terdaftar)} tamu sudah mengisi konfirmasi. ${fmtNum(s.konfirmasiOrang)} orang diperkirakan hadir.`;
}
function renderStatusSummary() {
  const total = Math.max(1, state.guests.length);
  const hadir = state.guests.filter(g => g.konfirmasi === "Hadir").length;
  const tidak = state.guests.filter(g => g.konfirmasi === "Tidak dapat hadir").length;
  const belum = Math.max(0, state.guests.length - hadir - tidak);
  const rows = [
    { label: "Hadir", value: hadir, color: "var(--moss)" },
    { label: "Belum konfirmasi", value: belum, color: "var(--gold)" },
    { label: "Tidak dapat hadir", value: tidak, color: "var(--blush)" }
  ];
  $("#statusSummary").innerHTML = rows.map(r => `<div class="status-row">
    <div class="status-row-top"><span><i style="background:${r.color}"></i>${r.label}</span><b>${fmtNum(r.value)}</b></div>
    <div class="mini-bar"><i style="width:${Math.round(r.value / total * 100)}%;background:${r.color}"></i></div>
  </div>`).join("");
}
function renderRecent() {
  const list = state.wishes.slice(0, 5);
  $("#recentActivity").innerHTML = list.length ? list.map(w => `<div class="tl-row">
    <span class="tl-dot"></span>
    <div class="tl-main"><b>${esc(w.nama)}</b><small>${fmtTime(w.waktu)} · ${esc(w.ucapan || "Mengirim ucapan")}</small></div>
    <span class="count-badge">${esc(w.hadir || "Ucapan")}</span>
  </div>`).join("") : `<div class="empty"><span>${ic("message")}</span><p>Belum ada ucapan atau konfirmasi RSVP yang masuk.</p></div>`;
}
function getFilteredGuests() {
  const q = state.q.trim().toLowerCase();
  const filtered = state.guests.filter(g => {
    const f = state.filter;
    if (f === "priority" && String(g.tipe).toLowerCase() === "umum") return false;
    if (f === "general" && String(g.tipe).toLowerCase() !== "umum") return false;
    if (f === "confirmed" && g.konfirmasi !== "Hadir") return false;
    if (f === "declined" && g.konfirmasi !== "Tidak dapat hadir") return false;
    if (f === "unconfirmed" && (g.konfirmasi === "Hadir" || g.konfirmasi === "Tidak dapat hadir")) return false;
    if (!q) return true;
    return [g.nama, g.kode, g.wa, g.catatan].some(v => String(v || "").toLowerCase().includes(q));
  });
  const mode = state.sort || "default";
  if (mode === "default") return filtered;
  const rankConfirmed = g => g.konfirmasi === "Hadir" ? 0 : g.konfirmasi === "Belum" || !g.konfirmasi ? 1 : 2;
  const rankPending = g => g.konfirmasi === "Hadir" ? 1 : g.konfirmasi === "Tidak dapat hadir" ? 2 : 0;
  return [...filtered].sort((a, b) => {
    if (mode === "name-asc") return String(a.nama || "").localeCompare(String(b.nama || ""), "id");
    if (mode === "name-desc") return String(b.nama || "").localeCompare(String(a.nama || ""), "id");
    if (mode === "status-confirmed") return rankConfirmed(a) - rankConfirmed(b) || String(a.nama || "").localeCompare(String(b.nama || ""), "id");
    if (mode === "status-pending") return rankPending(a) - rankPending(b) || String(a.nama || "").localeCompare(String(b.nama || ""), "id");
    if (mode === "max-desc") return (+b.max || 1) - (+a.max || 1) || String(a.nama || "").localeCompare(String(b.nama || ""), "id");
    return 0;
  });
}
function getFilteredWishes() {
  const q = state.wishQ.trim().toLowerCase();
  const f = state.wishFilter || "all";
  return state.wishes
    .map((w, i) => (window.AdminMVC ? window.AdminMVC.normalizeWish(w, i) : w))
    .filter(w => {
      if (f === "visible" && w.status === "Disembunyikan") return false;
      if (f === "hidden" && w.status !== "Disembunyikan") return false;
      if (f === "confirmed" && w.hadir !== "Hadir") return false;
      if (f === "declined" && w.hadir !== "Tidak dapat hadir") return false;
      if (!q) return true;
      return [w.nama, w.ucapan].some(v => String(v || "").toLowerCase().includes(q));
    });
}
function pruneGuestSelection() {
  const valid = new Set(state.guests.map(g => String(g.row)));
  for (const rowKey of [...state.selectedGuestRows]) {
    if (!valid.has(rowKey)) state.selectedGuestRows.delete(rowKey);
  }
  if (state.lastSelectedGuestRow && !valid.has(String(state.lastSelectedGuestRow))) {
    state.lastSelectedGuestRow = null;
  }
}
function syncBulkBar(visibleList) {
  const bar = $("#guestBulkBar");
  if (!bar) return;
  const list = visibleList || getFilteredGuests();
  const admin = isAdmin();
  bar.hidden = !admin || !state.guests.length;
  if (bar.hidden) return;

  pruneGuestSelection();
  const selectedTotal = state.selectedGuestRows.size;
  const visibleSelected = list.filter(g => state.selectedGuestRows.has(String(g.row))).length;
  const allVisibleSelected = list.length > 0 && visibleSelected === list.length;

  const selectAllCb = $("#guestSelectAll");
  if (selectAllCb) {
    selectAllCb.checked = allVisibleSelected;
    selectAllCb.indeterminate = visibleSelected > 0 && visibleSelected < list.length;
    selectAllCb.disabled = list.length === 0;
  }
  const selectAllLabel = $("#guestSelectAllLabel");
  if (selectAllLabel) {
    selectAllLabel.textContent = list.length ? `Pilih semua (${fmtNum(list.length)})` : "Pilih semua";
  }

  const countEl = $("#guestSelectedCount");
  if (countEl) {
    countEl.hidden = selectedTotal === 0;
    countEl.textContent = `${fmtNum(selectedTotal)} dipilih`;
  }

  const actionsEl = $("#guestBulkActions");
  if (actionsEl) actionsEl.hidden = selectedTotal === 0;

  const delLabel = $("#guestBulkDeleteLabel");
  if (delLabel) {
    delLabel.textContent = selectedTotal > 0 ? `Hapus terpilih (${fmtNum(selectedTotal)})` : "Hapus terpilih";
  }

  bar.classList.toggle("is-active", selectedTotal > 0);
}
function renderGuests() {
  const list = getFilteredGuests();
  pruneGuestSelection();
  syncBulkBar(list);
  $("#guestCount").textContent = `${fmtNum(list.length)} dari ${fmtNum(state.guests.length)} tamu ditampilkan`;
  if (!list.length) {
    $("#guestList").innerHTML = `<div class="empty wide"><span>${ic("search")}</span><p>Tidak ada tamu yang cocok dengan pencarian atau filter ini.</p></div>`;
    return;
  }
  const admin = isAdmin();
  const canEdit = canEditGuest();
  const bc = ensureBroadcastState();
  $("#guestList").innerHTML = list.map(g => {
    const isSelected = admin && state.selectedGuestRows.has(String(g.row));
    const side = bc && typeof bc.detectGuestSide === "function"
      ? bc.detectGuestSide(g, state.guestSideMap)
      : (g.sisi || "");
    if (window.AdminMVC && typeof window.AdminMVC.renderAdminGuestCardHTML === "function") {
      return window.AdminMVC.renderAdminGuestCardHTML(g, { admin, canEdit, selected: isSelected, side, waHref, fmtNum });
    }
    const confirmClass = g.konfirmasi === "Hadir" ? "ok" : g.konfirmasi === "Tidak dapat hadir" ? "no" : "wait";
    const confirmLabel = g.konfirmasi === "Hadir" ? "Hadir" : g.konfirmasi === "Tidak dapat hadir" ? "Berhalangan" : "Belum konfirmasi";
    const rawMax = Math.max(1, +g.max || 1);
    const rawMaxPax = g.maxPax != null && String(g.maxPax).trim() !== "" ? Math.max(1, +g.maxPax || 1) : null;
    const maxPax = Math.min(20, Math.max(1, rawMaxPax != null && rawMaxPax > 1 ? rawMaxPax : rawMax));
    const confirmedCount = Math.max(0, +g.jumlahKonfirmasi || 0);
    const countValue = confirmedCount ? `${fmtNum(confirmedCount)} / ${fmtNum(maxPax)} orang` : `Maks. ${fmtNum(maxPax)} orang`;
    const sideText = side === "pria" ? "Ramiz" : side === "perempuan" ? "Inay" : "";
    return `<article class="guest-card${isSelected ? " is-selected" : ""}" data-row="${esc(g.row)}">
      <div class="guest-top">
        ${admin ? `<label class="guest-select-wrap" title="Pilih peserta (Shift+Klik untuk rentang)">
          <input class="guest-select-cb" type="checkbox" data-guest-select="${esc(g.row)}" aria-label="Pilih peserta ${esc(g.nama)}"${isSelected ? " checked" : ""}>
        </label>` : ""}
        <span class="guest-avatar">${esc((g.nama || "?").charAt(0).toUpperCase())}</span>
        <div class="guest-id">
          <b>${esc(g.nama)}</b>
          <small>${esc(g.tipe || "Prioritas")}${sideText ? ` · ${esc(sideText)}` : ""}${g.kode ? ` · <span class="code">${esc(g.kode)}</span>` : ""}</small>
        </div>
        <span class="pill ${confirmClass}">${confirmLabel}</span>
      </div>
      <div class="guest-meta">
        <div><small>Tipe</small><span>${esc(g.tipe || "Prioritas")}</span></div>
        <div><small>Konfirmasi tamu</small><span>${countValue}</span></div>
      </div>
      <div class="guest-actions">
        <button class="btn btn-sm" type="button" data-copy="${esc(g.row)}">${ic("copy")} Salin link</button>
        <a class="btn btn-sm btn-ghost" href="${esc(waHref(g))}" target="_blank" rel="noopener">${ic("wa")} WhatsApp</a>
        ${canEdit ? `<button class="icon-btn guest-edit-btn" type="button" data-guest-edit="${esc(g.row)}" aria-label="Edit undangan ${esc(g.nama)}" title="Edit undangan">${ic("edit")}</button>` : ""}
        ${admin ? `<button class="icon-btn guest-delete-btn" type="button" data-guest-delete="${esc(g.row)}" aria-label="Hapus peserta ${esc(g.nama)}" title="Hapus peserta">${ic("trash")}</button>` : ""}
      </div>
    </article>`;
  }).join("");
}
function renderWishes() {
  const list = getFilteredWishes();
  const countEl = $("#wishCount");
  if (countEl) {
    countEl.textContent = `${fmtNum(list.length)} dari ${fmtNum(state.wishes.length)} ucapan ditampilkan`;
  }
  if (!state.wishes.length) {
    $("#wishList").innerHTML = `<div class="empty wide"><span>${ic("message")}</span><p>Belum ada ucapan yang masuk.</p></div>`;
    return;
  }
  if (!list.length) {
    $("#wishList").innerHTML = `<div class="empty wide"><span>${ic("search")}</span><p>Tidak ada ucapan yang cocok dengan pencarian atau filter ini.</p></div>`;
    return;
  }
  $("#wishList").innerHTML = list.map(normalized => {
    if (window.AdminMVC && typeof window.AdminMVC.renderAdminWishCardHTML === "function") {
      return window.AdminMVC.renderAdminWishCardHTML(normalized, { admin: isAdmin(), fmtTime });
    }
    return `<article class="wish-card" data-wish-id="${esc(normalized.id || "")}">
      <div class="wish-head">
        <span class="guest-avatar small">${esc((normalized.nama || "?").charAt(0).toUpperCase())}</span>
        <div><b>${esc(normalized.nama)}</b><small>${fmtTime(normalized.waktu)}</small></div>
        ${normalized.hadir === "Hadir" ? `<span class="pill ok">Hadir</span>` : ""}
      </div>
      <p>${esc(normalized.ucapan)}</p>
    </article>`;
  }).join("");
}
function renderAccounts() {
  const list = state.accounts || [];
  const rows = list.some(a => a.role === "admin")
    ? list
    : [{ username: state.username || "admin", nama: state.name || "Administrator", role: "admin", status: "Aktif", primary: true, terakhir: "" }, ...list];
  const moderators = rows.filter(a => a.role !== "admin");
  const active = moderators.filter(a => a.status === "Aktif").length;
  $("#accountCount").textContent = `${fmtNum(moderators.length)} akun moderator · ${fmtNum(active)} aktif`;
  $("#accountList").innerHTML = rows.map(a => {
    const primary = a.role === "admin" || a.primary;
    const active = a.status !== "Nonaktif";
    const last = a.terakhir ? `Terakhir masuk ${fmtTime(a.terakhir)}` : "Belum pernah masuk";
    return `<article class="account-card">
      <div class="account-info">
        <span class="account-avatar">${esc((a.nama || a.username || "?").charAt(0).toUpperCase())}</span>
        <div class="account-copy">
          <b>${esc(a.nama || a.username)}</b>
          <small>@${esc(a.username)} · ${primary ? "Administrator" : "Moderator"}</small>
        </div>
        <span class="account-badge ${primary ? "primary" : active ? "on" : ""}">${primary ? "Admin utama" : active ? "Aktif" : "Nonaktif"}</span>
      </div>
      <p class="account-note">${primary ? "Akun utama diatur melalui ADMIN_USERNAME dan ADMIN_PASSWORD di Code.gs." : esc(last)}</p>
      ${primary ? "" : `<div class="account-actions">
        <button class="btn btn-sm btn-ghost" type="button" data-account-reset="${esc(a.username)}">${ic("key")} Reset password</button>
        <button class="btn btn-sm btn-ghost" type="button" data-account-toggle="${esc(a.username)}" data-status="${active ? "Aktif" : "Nonaktif"}">${ic(active ? "x" : "check")} ${active ? "Nonaktifkan" : "Aktifkan"}</button>
        <button class="icon-btn" type="button" data-account-delete="${esc(a.username)}" aria-label="Hapus akun ${esc(a.username)}" title="Hapus akun">${ic("trash")}</button>
      </div>`}
    </article>`;
  }).join("");
}

/* ---------- interaksi daftar ---------- */
function findGuestByRow(row) {
  return state.guests.find(g => String(g.row) === String(row));
}

async function handleGuestBulkDelete() {
  if (!isAdmin()) return toast("Hanya administrator yang dapat menghapus peserta.");
  pruneGuestSelection();
  const targets = state.guests.filter(g => state.selectedGuestRows.has(String(g.row)));
  if (!targets.length) return toast("Pilih minimal satu peserta terlebih dahulu.");
  if (!window.AdminMVC || typeof window.AdminMVC.removeGuestsBulk !== "function") {
    return toast("Fitur hapus massal belum siap. Muat ulang halaman.");
  }

  const bulkBtn = $("#guestBulkDeleteBtn");
  const clearBtn = $("#guestClearSelectionBtn");
  const delLabel = $("#guestBulkDeleteLabel");

  if (bulkBtn) bulkBtn.disabled = true;
  if (clearBtn) clearBtn.disabled = true;

  await window.AdminMVC.removeGuestsBulk({
    state,
    guests: targets,
    confirmAction: (title, text, yesLabel) => confirmAction(title, text, yesLabel, true),
    apiPost,
    deriveStats,
    onRender: renderAll,
    onProgress: (done, total) => {
      if (delLabel && total > 0) delLabel.textContent = `Menghapus ${done}/${total}…`;
    },
    onToast: toast,
    onAuthError: err => { if (isAuthError(err)) logout(true); }
  });

  if (bulkBtn) bulkBtn.disabled = false;
  if (clearBtn) clearBtn.disabled = false;
  syncBulkBar();
}

$("#guestList").addEventListener("click", async e => {
  const cb = e.target.closest("[data-guest-select]");
  if (cb) {
    if (!isAdmin()) {
      cb.checked = false;
      return toast("Hanya administrator yang dapat memilih peserta.");
    }
    const rowKey = String(cb.dataset.guestSelect);
    const list = getFilteredGuests();
    const shouldCheck = cb.checked;

    if (e.shiftKey && state.lastSelectedGuestRow != null) {
      const aIdx = list.findIndex(g => String(g.row) === String(state.lastSelectedGuestRow));
      const bIdx = list.findIndex(g => String(g.row) === rowKey);
      if (aIdx !== -1 && bIdx !== -1) {
        const [start, end] = aIdx < bIdx ? [aIdx, bIdx] : [bIdx, aIdx];
        for (let i = start; i <= end; i++) {
          const rk = String(list[i].row);
          if (shouldCheck) state.selectedGuestRows.add(rk);
          else state.selectedGuestRows.delete(rk);
        }
      } else if (shouldCheck) {
        state.selectedGuestRows.add(rowKey);
      } else {
        state.selectedGuestRows.delete(rowKey);
      }
      state.lastSelectedGuestRow = rowKey;
      renderGuests();
      return;
    }

    if (shouldCheck) state.selectedGuestRows.add(rowKey);
    else state.selectedGuestRows.delete(rowKey);
    state.lastSelectedGuestRow = rowKey;
    const card = cb.closest(".guest-card");
    if (card) card.classList.toggle("is-selected", shouldCheck);
    syncBulkBar(list);
    return;
  }

  const copy = e.target.closest("[data-copy]");
  if (copy) {
    const g = findGuestByRow(copy.dataset.copy);
    if (!g) return;
    const link = guestLink(g);
    if (!link) return toast("Link belum dibuat. Jalankan menu Undangan → Buat / perbarui link tamu.");
    const ok = await copyText(link);
    toast(ok ? "Link undangan tersalin" : "Gagal menyalin link");
    return;
  }

  const copyMsg = e.target.closest("[data-copy-msg]");
  if (copyMsg) {
    const g = findGuestByRow(copyMsg.dataset.copyMsg);
    if (!g) return;
    if (!g.link) return toast("Link belum dibuat. Jalankan menu Undangan → Buat / perbarui link tamu.");
    const ok = await copyText(waMessage(g));
    toast(ok ? "Pesan undangan WhatsApp tersalin" : "Gagal menyalin pesan");
    return;
  }

  const editBtn = e.target.closest("[data-guest-edit]");
  if (editBtn) {
    if (!canEditGuest()) return toast("Hanya administrator atau moderator yang dapat mengubah data undangan.");
    const g = findGuestByRow(editBtn.dataset.guestEdit);
    if (g) openEditGuestModal(g);
    return;
  }

  const del = e.target.closest("[data-guest-delete]");
  if (del) {
    if (!isAdmin()) return toast("Hanya administrator yang dapat menghapus peserta.");
    const g = findGuestByRow(del.dataset.guestDelete);
    if (!g || !window.AdminMVC) return;
    del.disabled = true;
    const res = await window.AdminMVC.removeGuest({
      state,
      guest: g,
      confirmAction: (title, text, yesLabel) => confirmAction(title, text, yesLabel, true),
      apiPost,
      deriveStats,
      onRender: renderAll,
      onToast: toast,
      onAuthError: err => { if (isAuthError(err)) logout(true); }
    });
    if (res && res.ok) state.selectedGuestRows.delete(String(g.row));
    del.disabled = false;
    syncBulkBar();
  }
});

if ($("#guestSelectAll")) {
  $("#guestSelectAll").addEventListener("change", e => {
    if (!isAdmin()) return;
    const list = getFilteredGuests();
    if (e.target.checked) {
      list.forEach(g => state.selectedGuestRows.add(String(g.row)));
    } else {
      list.forEach(g => state.selectedGuestRows.delete(String(g.row)));
    }
    state.lastSelectedGuestRow = null;
    renderGuests();
  });
}

if ($("#guestClearSelectionBtn")) {
  $("#guestClearSelectionBtn").addEventListener("click", () => {
    state.selectedGuestRows.clear();
    state.lastSelectedGuestRow = null;
    renderGuests();
  });
}

if ($("#guestBulkBroadcastBtn")) {
  $("#guestBulkBroadcastBtn").addEventListener("click", () => {
    pruneGuestSelection();
    if (!state.selectedGuestRows.size) return toast("Pilih minimal satu tamu terlebih dahulu.");
    state.broadcastFilter = "selected";
    state.broadcastQ = "";
    state.broadcastIndex = 0;
    openTab("broadcast");
  });
}

if ($("#guestBulkCopyBtn")) {
  $("#guestBulkCopyBtn").addEventListener("click", async () => {
    pruneGuestSelection();
    const targets = state.guests.filter(g => state.selectedGuestRows.has(String(g.row)) && g.link);
    if (!targets.length) return toast("Belum ada link tamu terpilih untuk disalin.");
    const text = targets.map(g => `${g.nama}: ${guestLink(g)}`).join("\n");
    const ok = await copyText(text);
    toast(ok ? `${fmtNum(targets.length)} link undangan tersalin.` : "Gagal menyalin link.");
  });
}

if ($("#guestBulkDeleteBtn")) {
  $("#guestBulkDeleteBtn").addEventListener("click", handleGuestBulkDelete);
}

// Keyboard shortcuts for bulk guest management (Admin + Daftar tamu tab only)
document.addEventListener("keydown", e => {
  if (!isAdmin() || state.activeTab !== "guests" || $("#app").hidden) return;
  if ($("#modal") && $("#modal").open) return;
  const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : "";
  if (tag === "input" || tag === "textarea" || tag === "select" || (e.target && e.target.isContentEditable)) {
    return;
  }

  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
    const list = getFilteredGuests();
    if (!list.length) return;
    e.preventDefault();
    list.forEach(g => state.selectedGuestRows.add(String(g.row)));
    renderGuests();
    toast(`${fmtNum(state.selectedGuestRows.size)} peserta dipilih`);
    return;
  }

  if (e.key === "Escape" && state.selectedGuestRows.size > 0) {
    e.preventDefault();
    state.selectedGuestRows.clear();
    state.lastSelectedGuestRow = null;
    renderGuests();
    return;
  }

  if ((e.key === "Delete" || e.key === "Backspace") && state.selectedGuestRows.size > 0) {
    e.preventDefault();
    handleGuestBulkDelete();
  }
});

function findWishById(id) {
  return state.wishes.find((w, i) => {
    const wid = window.AdminMVC ? window.AdminMVC.getWishId(w, i) : (w.id || "");
    return String(wid) === String(id);
  });
}

function openEditWishModal(wish) {
  if (!isAdmin() || !window.AdminMVC) {
    toast("Hanya administrator yang dapat mengubah ucapan.");
    return;
  }
  const normalized = window.AdminMVC.normalizeWish(wish);
  $("#modalCard").innerHTML = window.AdminMVC.renderEditWishModalHTML(normalized, window.AdminMVC.WISHES_MAX_LENGTH);
  modal.showModal();
  const textarea = $("#ewText");
  const countEl = $("#ewCount");
  if (textarea && countEl) {
    const updateCount = () => {
      countEl.textContent = `${textarea.value.length} / ${window.AdminMVC.WISHES_MAX_LENGTH}`;
    };
    textarea.addEventListener("input", updateCount);
    textarea.focus();
  }
  $("#editWishForm").addEventListener("submit", async e => {
    e.preventDefault();
    const form = e.currentTarget;
    const submitBtn = $("#ewSubmit");
    const msgEl = $("#ewMsg");
    submitBtn.disabled = true;
    submitBtn.innerHTML = "Menyimpan…";
    msgEl.textContent = "";

    const result = await window.AdminMVC.submitWishEdit({
      state,
      wish: normalized,
      formData: {
        ucapan: form.ucapan.value,
        hadir: form.hadir.value,
        status: form.status.value
      },
      apiPost,
      onRender: renderAll,
      onToast: toast,
      onAuthError: err => { if (isAuthError(err)) logout(true); }
    });

    if (result.ok) {
      closeModal();
    } else {
      msgEl.textContent = result.error || "Gagal menyimpan perubahan.";
      submitBtn.disabled = false;
      submitBtn.innerHTML = `${ic("check")} Simpan perubahan`;
    }
  });
}

$("#wishList").addEventListener("click", e => {
  const edit = e.target.closest("[data-wish-edit]");
  if (!edit) return;
  if (!isAdmin()) return toast("Hanya administrator yang dapat mengubah ucapan.");
  const wish = findWishById(edit.dataset.wishEdit);
  if (wish) openEditWishModal(wish);
});

$("#guestSearch").addEventListener("input", e => { state.q = e.target.value; renderGuests(); });
if ($("#guestSort")) {
  $("#guestSort").addEventListener("change", e => { state.sort = e.target.value; renderGuests(); });
}
$("#guestFilters").addEventListener("click", e => {
  const chip = e.target.closest("[data-filter]");
  if (!chip) return;
  state.filter = chip.dataset.filter;
  $$("#guestFilters .chip").forEach(c => c.classList.toggle("on", c === chip));
  renderGuests();
});
if ($("#wishSearch")) {
  $("#wishSearch").addEventListener("input", e => { state.wishQ = e.target.value; renderWishes(); });
}
if ($("#wishFilters")) {
  $("#wishFilters").addEventListener("click", e => {
    const chip = e.target.closest("[data-wish-filter]");
    if (!chip) return;
    state.wishFilter = chip.dataset.wishFilter;
    $$("#wishFilters .chip").forEach(c => c.classList.toggle("on", c === chip));
    renderWishes();
  });
}

/* ---------- tabs ---------- */
function getAudit() {
  return window.AdminMVC && window.AdminMVC.Audit ? window.AdminMVC.Audit : null;
}
function renderAudit() {
  const panel = $("#panel-audit");
  if (!panel) return;
  const auditMod = getAudit();
  if (!auditMod) {
    renderModuleFallback(panel, "Audit");
    return;
  }
  try {
    const audit = auditMod.computeDatabaseAudit(state.guests, state.wishes);
    panel.innerHTML = auditMod.renderAuditPanelHTML({
      audit,
      formulaLocale: state.auditLocale || "id",
      fmtNum
    });
  } catch (err) {
    panel.innerHTML = `<div class="panel-card"><p class="panel-copy">Gagal menampilkan panel Audit: ${esc((err && err.message) || err)}</p></div>`;
  }
}
function exportSafeAuditCsv() {
  const auditMod = getAudit();
  if (!auditMod) return;
  if (!state.guests.length) return toast("Belum ada data tamu untuk diekspor.");
  const csv = auditMod.buildSafeAuditExportCsv(state.guests, state.wishes);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `rekap-aman-tamu-denayu-ramiz-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast("Rekap aman (tanpa data Akun) berhasil diekspor.");
}
if ($("#panel-audit")) {
  $("#panel-audit").addEventListener("click", e => {
    const locBtn = e.target.closest("[data-audit-locale]");
    if (locBtn) {
      state.auditLocale = locBtn.dataset.auditLocale === "us" ? "us" : "id";
      renderAudit();
      return;
    }
    if (e.target.closest("[data-audit-export-safe]")) {
      exportSafeAuditCsv();
    }
  });
}

function openTab(name) {
  if (name === "accounts" && !isAdmin()) return;
  state.activeTab = name;
  $$(".tab").forEach(t => t.classList.toggle("on", t.dataset.tab === name));
  $$(".panel").forEach(p => p.classList.toggle("on", p.id === "panel-" + name));
  if (name === "guests") syncBulkBar();
  if (name === "broadcast") renderBroadcast();
  if (name === "audit") renderAudit();
}

/* ---------- broadcast / kirim massal ---------- */
function getBroadcastQueue() {
  const bc = ensureBroadcastState();
  if (!bc) return [];
  if (state.broadcastFilter === "selected" && state.selectedGuestRows.size === 0) {
    state.broadcastFilter = "pending";
  }
  const q = state.broadcastQ.trim().toLowerCase();
  const f = state.broadcastFilter || "pending";
  const sf = state.broadcastSideFilter || "all";
  return state.guests.filter(g => {
    const sent = !!state.broadcastSentLog[bc.getGuestKey(g)];
    const hasWa = !!bc.normalizeWaNumber(g.wa);
    const catKey = bc.getGuestCategoryKey(g, state.guestSideMap);
    if (f === "selected" && !state.selectedGuestRows.has(String(g.row))) return false;
    if (f === "pending" && sent) return false;
    if (f === "sent" && !sent) return false;
    if (f === "with-wa" && !hasWa) return false;
    if (f === "no-wa" && hasWa) return false;
    if (sf !== "all" && catKey !== sf) return false;
    if (!q) return true;
    return [g.nama, g.kode, g.wa, g.catatan, g.sisi, g.pihak, g.kelompok].some(v => String(v || "").toLowerCase().includes(q));
  });
}

function renderBroadcast() {
  queueSidePush();
  const panel = $("#panel-broadcast");
  if (!panel) return;
  const bc = ensureBroadcastState();
  if (!bc) {
    renderModuleFallback(panel, "Kirim massal");
    return;
  }
  try {
    const queue = getBroadcastQueue();
    if (state.broadcastIndex >= queue.length) state.broadcastIndex = Math.max(0, queue.length - 1);
    panel.innerHTML = bc.renderBroadcastPanelHTML({
      allGuests: state.guests,
      queue,
      selectedCount: state.selectedGuestRows.size,
      filter: state.broadcastFilter,
      sideFilter: state.broadcastSideFilter || "all",
      search: state.broadcastQ,
      activeIndex: state.broadcastIndex,
      settings: state.broadcastSettings,
      sentLog: state.broadcastSentLog,
      sideMap: state.guestSideMap,
      fmtNum
    });
  } catch (err) {
    panel.innerHTML = `<div class="panel-card"><p class="panel-copy">Gagal menampilkan panel Kirim massal: ${esc((err && err.message) || err)}</p></div>`;
  }
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportBroadcastXlsx() {
  const bc = ensureBroadcastState();
  if (!bc) return;
  if (!state.guests.length) return toast("Belum ada data tamu untuk diekspor.");
  const bytes = bc.buildFourSheetWorkbookBytes(
    state.guests,
    state.broadcastSettings,
    state.broadcastSentLog,
    state.guestSideMap
  );
  const blob = new Blob([bytes], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  });
  const stamp = new Date().toISOString().slice(0, 10);
  downloadBlob(blob, `spreadsheet-undangan-4-kategori-${stamp}.xlsx`);
  const groups = bc.buildCategoryGroups(state.guests, state.guestSideMap);
  const extra = groups.unassigned.length ? ` (+ ${groups.unassigned.length} di sheet Belum Ditentukan)` : "";
  toast(`Spreadsheet 4 kategori berhasil diunduh${extra}.`);
}

function exportBroadcastCsv(categoryKey) {
  const bc = ensureBroadcastState();
  if (!bc) return;
  const stamp = new Date().toISOString().slice(0, 10);
  if (categoryKey) {
    const groups = bc.buildCategoryGroups(state.guests, state.guestSideMap);
    const list = groups[categoryKey] || [];
    if (!list.length) return toast("Belum ada tamu di kategori ini.");
    const cat = bc.CATEGORY_MAP[categoryKey];
    const csv = bc.buildCategoryCsv(state.guests, categoryKey, state.broadcastSettings, state.broadcastSentLog, state.guestSideMap);
    downloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8;" }), `undangan-${cat ? cat.fileSlug : categoryKey}-${stamp}.csv`);
    toast(`${fmtNum(list.length)} tamu (${cat ? cat.shortLabel : categoryKey}) diekspor ke CSV.`);
    return;
  }
  const list = getBroadcastQueue();
  const targets = list.length ? list : state.guests;
  if (!targets.length) return toast("Belum ada data tamu untuk diekspor.");
  const csv = bc.buildBroadcastCsv(targets, state.broadcastSettings, state.broadcastSentLog, state.guestSideMap);
  downloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8;" }), `broadcast-undangan-denayu-ramiz-${stamp}.csv`);
  toast(`${fmtNum(targets.length)} baris broadcast diekspor ke CSV.`);
}

function openAutomationGuide() {
  const bc = ensureBroadcastState();
  if (!bc) return;
  $("#modalCard").innerHTML = bc.renderAutomationGuideModalHTML();
  modal.showModal();
}

function syncBroadcastPreviewOnly() {
  const bc = ensureBroadcastState();
  if (!bc) return;
  const s = state.broadcastSettings;
  const validEditors = ["priority_pria", "priority_perempuan", "general_pria", "general_perempuan", "email"];
  const activeEditor = validEditors.includes(s.activeEditor) ? s.activeEditor : "priority_pria";
  const isEmail = activeEditor === "email";
  const catTemplates = s.categoryTemplates || {};
  const rawVal = isEmail ? String(s.emailBody || "") : String(catTemplates[activeEditor] || "");
  const activeCat = bc.CATEGORY_MAP ? bc.CATEGORY_MAP[activeEditor] : null;

  const charEl = $("#bcCharCount");
  if (charEl) charEl.textContent = fmtNum(rawVal.length);

  const applyAllBtn = $("#panel-broadcast [data-bc-apply-all-cats]");
  if (applyAllBtn) applyAllBtn.disabled = !rawVal.trim();
  const clearBtn = $("#panel-broadcast [data-bc-clear-template]");
  if (clearBtn) clearBtn.disabled = !rawVal.trim() && !(isEmail && String(s.emailSubject || "").trim());

  // Sync status dots & category card badges
  $$("#panel-broadcast [data-bc-editor]").forEach(btn => {
    const id = btn.dataset.bcEditor;
    const filled = id === "email"
      ? Boolean(String(s.emailBody || "").trim())
      : Boolean(String(catTemplates[id] || "").trim());
    const dot = btn.querySelector(".bc-dot");
    if (dot) dot.classList.toggle("is-filled", filled);
  });
  const filledCats = (bc.FOUR_CATEGORIES || []).filter(c => Boolean(String(catTemplates[c.id] || "").trim())).length;
  const filledBadge = $("#panel-broadcast .bc-filled-badge");
  if (filledBadge) {
    filledBadge.textContent = `${fmtNum(filledCats)} / 4 kustom`;
    filledBadge.classList.toggle("is-complete", filledCats === 4);
  }
  $$("#panel-broadcast .bc-cat-card").forEach(card => {
    const btn = card.querySelector("[data-bc-side-filter]");
    const st = card.querySelector(".bc-cat-msg-state");
    if (btn && st) {
      const filled = Boolean(String(catTemplates[btn.dataset.bcSideFilter] || "").trim());
      st.textContent = filled ? "Pesan kustom" : "Default siap";
      st.classList.add("is-ready");
    }
  });

  // Pick sample guest matching the editor category
  const groups = bc.buildCategoryGroups(state.guests, state.guestSideMap);
  const samplePool = !isEmail && groups[activeEditor] && groups[activeEditor].length
    ? groups[activeEditor]
    : state.guests;
  const sampleGuest = samplePool.length
    ? samplePool[0]
    : {
        nama: "Nama Contoh Tamu",
        kode: activeCat && activeCat.tier === "general" ? "" : "CONTOH",
        tipe: activeCat && activeCat.tier === "general" ? "Umum" : "Prioritas",
        sisi: activeCat ? activeCat.side : "pria",
        max: 2,
        link: "https://contoh-undangan.id/?vip=0&to=Nama+Contoh+Tamu"
      };
  const sampleSideMap = activeCat
    ? { ...state.guestSideMap, [bc.getGuestKey(sampleGuest)]: activeCat.side }
    : state.guestSideMap;
  const previewMsg = bc.formatInvitationMessage(sampleGuest, { ...s, channel: isEmail ? "email" : "whatsapp" }, sampleSideMap);
  const bubble = $("#panel-broadcast .bc-preview-bubble");
  if (bubble) {
    bubble.classList.toggle("is-empty", !previewMsg);
    if (previewMsg) {
      bubble.innerHTML = `<pre class="bc-preview-text">${esc(previewMsg)}</pre>`;
    } else {
      const catLabel = activeCat ? activeCat.shortLabel : "Email";
      bubble.innerHTML = `<p class="bc-preview-empty">Belum ada kata pengantar untuk kategori <b>${esc(catLabel)}</b>.<br>Mulai ketik di kotak sebelah kiri — pratinjau otomatis muncul di sini.</p>`;
    }
  }
  if (isEmail) {
    const subjEl = $("#panel-broadcast .bc-preview-subj span");
    if (subjEl) subjEl.textContent = bc.formatInvitationSubject(sampleGuest, s, sampleSideMap);
  }

  // Update quick-send links in queue
  const queue = getBroadcastQueue();
  const guest = queue[Math.max(0, Math.min(state.broadcastIndex, queue.length - 1))];
  if (guest) {
    const sendLink = $("#panel-broadcast [data-bc-send-next]");
    if (sendLink) {
      sendLink.href = isEmail
        ? bc.buildMailtoHref(guest, s, state.guestSideMap)
        : bc.buildWaHref(guest, s, state.guestSideMap);
    }
    const focusMsg = bc.formatInvitationMessage(guest, s, state.guestSideMap);
    const focusPreview = $("#panel-broadcast .bc-focus-preview-text");
    if (focusPreview) focusPreview.textContent = focusMsg;
    const copyMsgBtn = $("#panel-broadcast .bc-focus-compact [data-bc-copy-msg]");
    if (copyMsgBtn) copyMsgBtn.disabled = !focusMsg.trim();
  }
  $$("#panel-broadcast [data-bc-mark-click]").forEach(el => {
    const g = findGuestByRow(el.dataset.bcMarkClick);
    if (g) {
      el.href = isEmail
        ? bc.buildMailtoHref(g, s, state.guestSideMap)
        : bc.buildWaHref(g, s, state.guestSideMap);
    }
  });
}

if ($("#panel-broadcast")) {
  $("#panel-broadcast").addEventListener("input", e => {
    const bc = ensureBroadcastState();
    if (!bc) return;
    if (e.target.id === "bcSearch") {
      const start = e.target.selectionStart;
      state.broadcastQ = e.target.value;
      state.broadcastIndex = 0;
      renderBroadcast();
      const input = $("#bcSearch");
      if (input) {
        input.focus();
        try { input.setSelectionRange(start, start); } catch (_) {}
      }
      return;
    }
    if (e.target.id === "bcTemplateInput") {
      const ed = state.broadcastSettings.activeEditor;
      if (ed === "email") {
        state.broadcastSettings.emailBody = e.target.value;
      } else {
        if (!state.broadcastSettings.categoryTemplates) state.broadcastSettings.categoryTemplates = {};
        state.broadcastSettings.categoryTemplates[ed] = e.target.value;
        if (ed.startsWith("general")) state.broadcastSettings.general = e.target.value;
        else state.broadcastSettings.priority = e.target.value;
      }
      state.broadcastSettings.preset = "custom";
      bc.saveBroadcastSettings(state.broadcastSettings);
      queueIntroSave([ed === "email" ? "emailBody" : ed]);
      $$("#panel-broadcast [data-bc-preset]").forEach(c => c.classList.remove("on"));
      syncBroadcastPreviewOnly();
      return;
    }
    if (e.target.id === "bcEmailSubjectInput") {
      state.broadcastSettings.emailSubject = e.target.value;
      state.broadcastSettings.preset = "custom";
      bc.saveBroadcastSettings(state.broadcastSettings);
      queueIntroSave(["emailSubject"]);
      $$("#panel-broadcast [data-bc-preset]").forEach(c => c.classList.remove("on"));
      syncBroadcastPreviewOnly();
      return;
    }
    if (e.target.id === "bcGuestTitle") {
      state.broadcastSettings.guestTitleDefault = e.target.value;
      bc.saveBroadcastSettings(state.broadcastSettings);
      syncBroadcastPreviewOnly();
      return;
    }
    if (e.target.id === "bcDressCode") {
      state.broadcastSettings.dressCode = e.target.value;
      bc.saveBroadcastSettings(state.broadcastSettings);
      syncBroadcastPreviewOnly();
      return;
    }
    if (e.target.id === "bcRsvpDeadline") {
      state.broadcastSettings.rsvpDeadline = e.target.value;
      bc.saveBroadcastSettings(state.broadcastSettings);
      syncBroadcastPreviewOnly();
    }
  });

  $("#panel-broadcast").addEventListener("change", e => {
    const toggle = e.target.closest("[data-bc-toggle]");
    if (!toggle) return;
    const bc = ensureBroadcastState();
    const g = findGuestByRow(toggle.dataset.bcToggle);
    if (!bc || !g) return;
    state.broadcastSentLog = bc.markGuestSent(state.broadcastSentLog, g, toggle.checked);
    renderBroadcast();
  });

  $("#panel-broadcast").addEventListener("click", async e => {
    const bc = ensureBroadcastState();
    if (!bc) return;

    const sideFilterBtn = e.target.closest("[data-bc-side-filter]");
    if (sideFilterBtn) {
      const nextSide = sideFilterBtn.dataset.bcSideFilter || "all";
      state.broadcastSideFilter = nextSide;
      if (nextSide !== "all" && state.broadcastFilter === "pending") {
        // When selecting a category card, show all guests inside it so none look hidden
        state.broadcastFilter = "all";
      }
      state.broadcastIndex = 0;
      renderBroadcast();
      return;
    }

    const filterBtn = e.target.closest("[data-bc-filter]");
    if (filterBtn) {
      state.broadcastFilter = filterBtn.dataset.bcFilter;
      state.broadcastIndex = 0;
      renderBroadcast();
      return;
    }

    const setSideBtn = e.target.closest("[data-bc-set-side]");
    if (setSideBtn) {
      const g = findGuestByRow(setSideBtn.dataset.bcSetSide);
      if (!g) return;
      const side = setSideBtn.dataset.bcSide || "";
      state.guestSideMap = bc.setGuestSide(state.guestSideMap, g, side);
      renderBroadcast();
      toast(side ? `${g.nama} → ${bc.GUEST_SIDE_LABELS[side]}.` : `Pihak mempelai ${g.nama} dikosongkan.`);
      return;
    }

    const bulkSideBtn = e.target.closest("[data-bc-bulk-side]");
    if (bulkSideBtn) {
      const queue = getBroadcastQueue();
      if (!queue.length) return;
      const side = bulkSideBtn.dataset.bcBulkSide;
      state.guestSideMap = bc.setGuestsSideBulk(state.guestSideMap, queue, side);
      renderBroadcast();
      toast(`${fmtNum(queue.length)} tamu ditandai sebagai ${bc.GUEST_SIDE_LABELS[side]}.`);
      return;
    }

    if (e.target.closest("[data-bc-apply-all-cats]")) {
      const ed = state.broadcastSettings.activeEditor;
      const cats = state.broadcastSettings.categoryTemplates || {};
      const text = String(cats[ed] || "");
      if (!text.trim()) return;
      state.broadcastSettings.categoryTemplates = {
        priority_pria: text,
        priority_perempuan: text,
        general_pria: text,
        general_perempuan: text
      };
      state.broadcastSettings.priority = text;
      state.broadcastSettings.general = text;
      bc.saveBroadcastSettings(state.broadcastSettings);
      queueIntroSave(INTRO_KEYS.filter(k => !k.startsWith("email")));
      renderBroadcast();
      toast("Kata pengantar disalin ke semua 4 kategori. Tinggal sesuaikan seperlunya.");
      return;
    }

    if (e.target.closest("[data-bc-clear-template]")) {
      const ed = state.broadcastSettings.activeEditor;
      const isEmail = ed === "email";
      const ok = await confirmAction(
        "Kosongkan kata pengantar?",
        isEmail
          ? "Subjek dan isi email yang Anda tulis akan dihapus."
          : "Isi kata pengantar untuk kategori ini akan dikosongkan.",
        "Kosongkan",
        true
      );
      if (!ok) return;
      if (isEmail) {
        state.broadcastSettings.emailSubject = "";
        state.broadcastSettings.emailBody = "";
      } else {
        if (!state.broadcastSettings.categoryTemplates) state.broadcastSettings.categoryTemplates = {};
        state.broadcastSettings.categoryTemplates[ed] = "";
      }
      bc.saveBroadcastSettings(state.broadcastSettings);
      queueIntroSave(isEmail ? ["emailSubject", "emailBody"] : [ed]);
      renderBroadcast();
      toast("Kata pengantar dikosongkan.");
      return;
    }

    const editorTab = e.target.closest("[data-bc-editor]");
    if (editorTab) {
      const ed = editorTab.dataset.bcEditor;
      const valid = ["priority_pria", "priority_perempuan", "general_pria", "general_perempuan", "email"];
      state.broadcastSettings.activeEditor = valid.includes(ed) ? ed : "priority_pria";
      state.broadcastSettings.channel = state.broadcastSettings.activeEditor === "email" ? "email" : "whatsapp";
      bc.saveBroadcastSettings(state.broadcastSettings);
      renderBroadcast();
      return;
    }

    const insertBtn = e.target.closest("[data-bc-insert]");
    if (insertBtn) {
      const ta = $("#bcTemplateInput");
      if (!ta) return;
      const token = insertBtn.dataset.bcInsert;
      const start = ta.selectionStart ?? ta.value.length;
      const end = ta.selectionEnd ?? ta.value.length;
      ta.value = ta.value.slice(0, start) + token + ta.value.slice(end);
      const ed = state.broadcastSettings.activeEditor;
      if (ed === "email") {
        state.broadcastSettings.emailBody = ta.value;
      } else {
        if (!state.broadcastSettings.categoryTemplates) state.broadcastSettings.categoryTemplates = {};
        state.broadcastSettings.categoryTemplates[ed] = ta.value;
        if (ed.startsWith("general")) state.broadcastSettings.general = ta.value;
        else state.broadcastSettings.priority = ta.value;
      }
      state.broadcastSettings.preset = "custom";
      bc.saveBroadcastSettings(state.broadcastSettings);
      queueIntroSave([ed === "email" ? "emailBody" : ed]);
      syncBroadcastPreviewOnly();
      ta.focus();
      ta.setSelectionRange(start + token.length, start + token.length);
      return;
    }

    if (e.target.closest("[data-bc-prev]")) {
      state.broadcastIndex = Math.max(0, state.broadcastIndex - 1);
      renderBroadcast();
      return;
    }
    if (e.target.closest("[data-bc-next]")) {
      const queue = getBroadcastQueue();
      state.broadcastIndex = Math.min(Math.max(0, queue.length - 1), state.broadcastIndex + 1);
      renderBroadcast();
      return;
    }

    const focusBtn = e.target.closest("[data-bc-focus]");
    if (focusBtn) {
      state.broadcastIndex = Math.max(0, +focusBtn.dataset.bcFocus || 0);
      renderBroadcast();
      return;
    }

    const sendNext = e.target.closest("[data-bc-send-next]");
    if (sendNext) {
      const g = findGuestByRow(sendNext.dataset.bcSendNext);
      if (g) {
        setTimeout(() => {
          state.broadcastSentLog = bc.markGuestSent(state.broadcastSentLog, g, true);
          if (state.broadcastFilter !== "pending") {
            const queue = getBroadcastQueue();
            state.broadcastIndex = Math.min(Math.max(0, queue.length - 1), state.broadcastIndex + 1);
          }
          renderBroadcast();
          toast(`${g.nama} ditandai sudah dikirim.`);
        }, 80);
      }
      return;
    }

    const markClick = e.target.closest("[data-bc-mark-click]");
    if (markClick) {
      const g = findGuestByRow(markClick.dataset.bcMarkClick);
      if (g) {
        setTimeout(() => {
          state.broadcastSentLog = bc.markGuestSent(state.broadcastSentLog, g, true);
          renderBroadcast();
        }, 80);
      }
      return;
    }

    const markBtn = e.target.closest("[data-bc-mark]");
    if (markBtn) {
      const g = findGuestByRow(markBtn.dataset.bcMark);
      if (!g) return;
      const sent = markBtn.dataset.bcSent === "1";
      state.broadcastSentLog = bc.markGuestSent(state.broadcastSentLog, g, sent);
      renderBroadcast();
      toast(sent ? `${g.nama} ditandai terkirim.` : `Status kirim ${g.nama} direset.`);
      return;
    }

    const copySubject = e.target.closest("[data-bc-copy-subject]");
    if (copySubject) {
      const g = findGuestByRow(copySubject.dataset.bcCopySubject);
      if (!g) return;
      const ok = await copyText(bc.formatInvitationSubject(g, state.broadcastSettings, state.guestSideMap));
      toast(ok ? `Subjek email untuk ${g.nama} tersalin.` : "Gagal menyalin subjek.");
      return;
    }

    const copyMsg = e.target.closest("[data-bc-copy-msg]");
    if (copyMsg) {
      const g = findGuestByRow(copyMsg.dataset.bcCopyMsg);
      if (!g) return;
      const ok = await copyText(bc.formatInvitationMessage(g, state.broadcastSettings, state.guestSideMap));
      toast(ok ? `Pesan untuk ${g.nama} tersalin.` : "Gagal menyalin pesan.");
      return;
    }

    const copyLink = e.target.closest("[data-bc-copy-link]");
    if (copyLink) {
      const g = findGuestByRow(copyLink.dataset.bcCopyLink);
      const link = guestLink(g);
      if (!g || !link) return toast("Link tamu belum tersedia.");
      const ok = await copyText(link);
      toast(ok ? "Link undangan tersalin." : "Gagal menyalin link.");
      return;
    }

    if (e.target.closest("[data-bc-copy-all-msgs]")) {
      const queue = getBroadcastQueue();
      if (!queue.length) return;
      const text = queue.map(g =>
        `=== ${g.nama}${g.wa ? ` (+${bc.normalizeWaNumber(g.wa)})` : ""} ===\n${bc.formatInvitationMessage(g, state.broadcastSettings, state.guestSideMap)}`
      ).join("\n\n--------------------------------\n\n");
      const ok = await copyText(text);
      toast(ok ? `${fmtNum(queue.length)} pesan personal tersalin.` : "Gagal menyalin pesan.");
      return;
    }

    if (e.target.closest("[data-bc-copy-all-links]")) {
      const queue = getBroadcastQueue().filter(g => g.link);
      if (!queue.length) return toast("Belum ada link tersedia di antrean.");
      const text = queue.map(g => `${g.nama}: ${guestLink(g)}`).join("\n");
      const ok = await copyText(text);
      toast(ok ? `${fmtNum(queue.length)} link tersalin.` : "Gagal menyalin link.");
      return;
    }

    if (e.target.closest("[data-bc-mark-all]")) {
      const queue = getBroadcastQueue();
      if (!queue.length) return;
      const ok = await confirmAction(
        `Tandai ${queue.length} tamu terkirim?`,
        "Semua tamu pada antrean ini akan ditandai sudah dikirim di perangkat ini.",
        "Tandai terkirim"
      );
      if (!ok) return;
      const next = { ...state.broadcastSentLog };
      const now = new Date().toISOString();
      queue.forEach(g => { next[bc.getGuestKey(g)] = now; });
      bc.saveSentLog(next);
      state.broadcastSentLog = next;
      state.broadcastIndex = 0;
      renderBroadcast();
      toast(`${fmtNum(queue.length)} tamu ditandai terkirim.`);
      return;
    }

    if (e.target.closest("[data-bc-reset-sent]")) {
      const ok = await confirmAction(
        "Reset status pengiriman?",
        "Semua tanda terkirim pada perangkat ini akan dikosongkan agar antrean bisa dimulai ulang.",
        "Reset status",
        true
      );
      if (!ok) return;
      bc.saveSentLog({});
      state.broadcastSentLog = {};
      state.broadcastIndex = 0;
      renderBroadcast();
      toast("Status pengiriman berhasil direset.");
      return;
    }

    if (e.target.closest("[data-bc-export-sheet]") || e.target.closest("[data-bc-export-xlsx]") || e.target.closest("[data-bc-export-csv]")) {
      exportToGoogleSpreadsheet("");
      return;
    }

    const exportCatBtn = e.target.closest("[data-bc-export-cat-sheet]") || e.target.closest("[data-bc-export-cat]");
    if (exportCatBtn) {
      exportToGoogleSpreadsheet(exportCatBtn.dataset.bcExportCatSheet || exportCatBtn.dataset.bcExportCat || "");
      return;
    }

    if (e.target.closest("[data-bc-open-guide]")) {
      openAutomationGuide();
    }
  });
}

document.addEventListener("click", async e => {
  const copyRaw = e.target.closest("[data-bc-copy-raw]");
  if (!copyRaw) return;
  const ok = await copyText(copyRaw.dataset.bcCopyRaw || "");
  toast(ok ? "Skrip / rumus tersalin." : "Gagal menyalin.");
});

window.addEventListener("wedding:admin-mvc-ready", () => {
  if (!$("#app").hidden) {
    renderGuests();
    renderBroadcast();
    renderAudit();
  }
});
$$(".tab").forEach(t => t.addEventListener("click", () => openTab(t.dataset.tab)));
document.addEventListener("click", e => {
  const go = e.target.closest("[data-goto]");
  if (go) openTab(go.dataset.goto);
});

/* ---------- modal ---------- */
const modal = $("#modal");
function closeModal() { modal.close(); }
modal.addEventListener("click", e => { if (e.target === modal) closeModal(); });
modal.addEventListener("close", () => {
  modal.classList.remove("modal--wide");
  $("#modalCard").innerHTML = "";
});

/* ---------- kelola akun moderator ---------- */
function findAccount(username) {
  return state.accounts.find(a => String(a.username).toLowerCase() === String(username).toLowerCase());
}
function confirmAction(title, text, yesLabel, isDanger = false) {
  return new Promise(resolve => {
    let done = false;
    const finish = value => {
      if (done) return;
      done = true;
      resolve(value);
      modal.close();
    };
    $("#modalCard").innerHTML = `
      <button class="modal-close" type="button" data-close aria-label="Tutup">${ic("x")}</button>
      <p class="eyebrow">Konfirmasi</p>
      <h2>${esc(title)}</h2>
      <p class="modal-sub">${esc(text)}</p>
      <div class="modal-actions">
        <button class="btn btn-ghost" type="button" id="confirmNo">Batal</button>
        <button class="btn${isDanger ? " btn-danger" : ""}" type="button" id="confirmYes">${esc(yesLabel || "Lanjutkan")}</button>
      </div>`;
    modal.showModal();
    $("#confirmNo").onclick = () => finish(false);
    $("#confirmYes").onclick = () => finish(true);
    modal.addEventListener("close", () => finish(false), { once: true });
  });
}
function openAccountForm(account) {
  const reset = !!account;
  $("#modalCard").innerHTML = `
    <button class="modal-close" type="button" data-close aria-label="Tutup">${ic("x")}</button>
    <p class="eyebrow">Hak akses</p>
    <h2>${reset ? "Reset password" : "Buat akun moderator"}</h2>
    <p class="modal-sub">${reset ? "Buat password baru untuk akun moderator ini." : "Akun moderator dapat melihat & mengubah data tamu (termasuk jumlah pax), mengelola pratinjau kata pengantar, serta menyalin tautan/pesan undangan. Tidak dapat menambah/menghapus tamu atau mengelola akun."}</p>
    <form id="accountForm" class="modal-form">
      ${reset ? `<div class="modal-info"><span>Akun: <b>@${esc(account.username)}</b></span><span>Nama: <b>${esc(account.nama)}</b></span></div>` : `
        <div class="field"><label for="acName">Nama moderator</label><input id="acName" name="nama" maxlength="60" placeholder="cth. Sari Kusuma" required></div>
        <div class="field"><label for="acUser">Username</label><input id="acUser" name="username" maxlength="24" autocapitalize="none" spellcheck="false" placeholder="cth. sari.kusuma" required></div>`}
      <div class="field"><label for="acPass">${reset ? "Password baru" : "Password"}</label><input id="acPass" name="password" type="password" minlength="6" maxlength="64" autocomplete="new-password" placeholder="Minimal 6 karakter" required></div>
      <div class="field"><label for="acPass2">Ulangi password</label><input id="acPass2" name="password2" type="password" minlength="6" maxlength="64" autocomplete="new-password" placeholder="Ketik ulang password" required></div>
      <button class="btn" type="submit" id="acSubmit">${ic(reset ? "key" : "user-plus")} ${reset ? "Simpan password" : "Buat akun"}</button>
      <p class="form-msg" id="acMsg" role="status"></p>
    </form>`;
  modal.showModal();
  ($("#acName") || $("#acPass")).focus();
  $("#accountForm").addEventListener("submit", async e => {
    e.preventDefault();
    const form = e.currentTarget;
    const btn = $("#acSubmit");
    const msg = $("#acMsg");
    const username = reset ? account.username : form.username.value.trim().toLowerCase();
    const nama = reset ? account.nama : form.nama.value.trim();
    const password = form.password.value;
    if (!reset && !/^[a-z0-9._-]{3,24}$/.test(username)) {
      msg.textContent = "Username 3–24 karakter: huruf kecil, angka, titik, garis bawah, atau minus.";
      return;
    }
    if (!nama) { msg.textContent = "Nama moderator wajib diisi."; return; }
    if (password.length < 6) { msg.textContent = "Password minimal 6 karakter."; return; }
    if (password !== form.password2.value) { msg.textContent = "Password dan ulangi password belum sama."; return; }
    btn.disabled = true;
    btn.innerHTML = "Menyimpan…";
    try {
      if (state.demo) {
        if (reset) {
          toast(`Password demo @${username} diperbarui.`);
        } else {
          if (state.accounts.some(a => String(a.username).toLowerCase() === username)) {
            throw new Error("Username sudah dipakai. Pilih username lain.");
          }
          state.accounts.push({ username, nama, role: "moderator", status: "Aktif", dibuat: new Date().toISOString(), terakhir: "" });
          toast(`Akun moderator @${username} dibuat (mode demo).`);
        }
        renderAccounts();
        closeModal();
      } else {
        await apiPost({ action: reset ? "userreset" : "useradd", username, nama, password });
        closeModal();
        toast(reset ? `Password @${username} berhasil direset.` : `Akun moderator @${username} berhasil dibuat.`);
        await loadAll();
      }
    } catch (err) {
      msg.textContent = err.message || "Gagal menyimpan akun.";
      btn.disabled = false;
      btn.innerHTML = `${ic(reset ? "key" : "user-plus")} ${reset ? "Simpan password" : "Buat akun"}`;
      if (isAuthError(err)) logout(true);
    }
  });
}
async function toggleAccount(username) {
  const account = findAccount(username);
  if (!account) return;
  const next = account.status === "Nonaktif" ? "Aktif" : "Nonaktif";
  try {
    if (state.demo) {
      account.status = next;
      renderAccounts();
      toast(`@${username} ${next === "Aktif" ? "diaktifkan" : "dinonaktifkan"} (mode demo).`);
    } else {
      await apiPost({ action: "usertoggle", username, status: next });
      toast(`@${username} ${next === "Aktif" ? "diaktifkan" : "dinonaktifkan"}.`);
      await loadAll();
    }
  } catch (err) {
    toast(err.message || "Gagal mengubah status akun.");
    if (isAuthError(err)) logout(true);
  }
}
async function deleteAccount(username) {
  const account = findAccount(username);
  if (!account) return;
  const ok = await confirmAction("Hapus akun moderator?", `Akun @${username} (${account.nama}) akan dihapus permanen dan tidak bisa dipakai masuk lagi.`, "Hapus akun");
  if (!ok) return;
  try {
    if (state.demo) {
      state.accounts = state.accounts.filter(a => a.username !== username);
      renderAccounts();
      toast(`Akun @${username} dihapus (mode demo).`);
    } else {
      await apiPost({ action: "userdelete", username });
      toast(`Akun @${username} dihapus.`);
      await loadAll();
    }
  } catch (err) {
    toast(err.message || "Gagal menghapus akun.");
    if (isAuthError(err)) logout(true);
  }
}
$("#accountList").addEventListener("click", e => {
  if (!isAdmin()) return;
  const reset = e.target.closest("[data-account-reset]");
  if (reset) { const a = findAccount(reset.dataset.accountReset); if (a) openAccountForm(a); return; }
  const toggle = e.target.closest("[data-account-toggle]");
  if (toggle) { toggleAccount(toggle.dataset.accountToggle); return; }
  const del = e.target.closest("[data-account-delete]");
  if (del) deleteAccount(del.dataset.accountDelete);
});
$("#addAccountBtn").onclick = () => openAccountForm(null);

function rebuildGuestLink(g) {
  if (!g) return "";
  const bc = getBroadcast();
  if (bc && typeof bc.buildSyncedGuestLink === "function") {
    return bc.buildSyncedGuestLink(g);
  }
  return demoLink(g.kode, g.nama, g.tipe);
}

function openEditGuestModal(guest) {
  if (!canEditGuest() || !window.AdminMVC || typeof window.AdminMVC.renderEditGuestModalHTML !== "function") {
    toast("Hanya administrator atau moderator yang dapat mengubah data undangan.");
    return;
  }
  const bc = ensureBroadcastState();
  const side = bc && typeof bc.detectGuestSide === "function"
    ? bc.detectGuestSide(guest, state.guestSideMap)
    : (guest.sisi || "pria");
  modal.classList.remove("modal--wide");
  $("#modalCard").innerHTML = window.AdminMVC.renderEditGuestModalHTML(guest, { side });
  modal.showModal();
  const nameInput = $("#egName");
  if (nameInput) nameInput.focus();

  const egMaxInput = $("#egMax");
  const syncEgPaxButtons = () => {
    if (!egMaxInput) return;
    const val = Math.min(20, Math.max(1, Math.floor(Number(egMaxInput.value) || 1)));
    const dec = $('[data-eg-pax-step="-1"]');
    const inc = $('[data-eg-pax-step="1"]');
    if (dec) dec.disabled = val <= 1;
    if (inc) inc.disabled = val >= 20;
  };
  $$("[data-eg-pax-step]").forEach(btn => {
    btn.addEventListener("click", () => {
      if (!egMaxInput) return;
      const step = parseInt(btn.dataset.egPaxStep, 10) || 0;
      const cur = Math.min(20, Math.max(1, Math.floor(Number(egMaxInput.value) || 1)));
      egMaxInput.value = String(Math.min(20, Math.max(1, cur + step)));
      syncEgPaxButtons();
    });
  });
  if (egMaxInput) {
    egMaxInput.addEventListener("input", syncEgPaxButtons);
    syncEgPaxButtons();
  }

  $("#editGuestForm").addEventListener("submit", async e => {
    e.preventDefault();
    const form = e.currentTarget;
    const submitBtn = $("#egSubmit");
    const msgEl = $("#egMsg");
    submitBtn.disabled = true;
    submitBtn.innerHTML = "Menyimpan…";
    msgEl.textContent = "";

    const result = await window.AdminMVC.submitGuestEdit({
      state,
      guest,
      formData: {
        nama: form.nama.value,
        max: form.max.value,
        tipe: form.tipe.value,
        sisi: form.sisi.value,
        kode: form.kode.value,
        wa: form.wa.value,
        catatan: form.catatan.value
      },
      apiPost,
      rebuildLink: g => state.demo ? demoLink(g.kode, g.nama, g.tipe) : rebuildGuestLink(g),
      deriveStats,
      onRender: renderAll,
      onToast: toast,
      onAuthError: err => { if (isAuthError(err)) logout(true); }
    });

    if (result.ok) {
      closeModal();
    } else {
      msgEl.textContent = result.error || "Gagal menyimpan perubahan.";
      submitBtn.disabled = false;
      submitBtn.innerHTML = `${ic("check")} Simpan perubahan`;
    }
  });
}

function openAddGuest() {
  if (!isAdmin()) { toast("Hanya administrator yang dapat menambah tamu."); return; }
  modal.classList.remove("modal--wide");
  $("#modalCard").innerHTML = `
    <button class="modal-close" type="button" data-close aria-label="Tutup">${ic("x")}</button>
    <p class="eyebrow">Tamu baru</p>
    <h2>Tambah tamu</h2>
    <p class="modal-sub">Tamu prioritas akan mendapat kode unik dan link undangan personal.</p>
    <form id="addGuestForm" class="modal-form">
      <div class="field"><label for="agName">Nama tamu / keluarga</label><input id="agName" name="nama" required maxlength="80" placeholder="cth. Keluarga Hartono"></div>
      <div class="row">
        <div class="field"><label for="agMax">Kapasitas</label><input id="agMax" name="max" type="number" min="1" max="20" value="2" required></div>
        <div class="field"><label for="agType">Tipe</label><select id="agType" name="tipe"><option value="prioritas">Prioritas</option><option value="umum">Umum</option></select></div>
      </div>
      <div class="field"><label for="agSide">Pihak Mempelai</label><select id="agSide" name="sisi"><option value="pria">Ramiz (Pria)</option><option value="perempuan">Inay (Perempuan)</option></select></div>
      <div class="field"><label for="agWa">Nomor WhatsApp <small>(opsional)</small></label><input id="agWa" name="wa" inputmode="tel" maxlength="20" placeholder="08xxxxxxxxxx"></div>
      <div class="field"><label for="agNote">Catatan <small>(opsional)</small></label><input id="agNote" name="catatan" maxlength="120" placeholder="cth. teman kantor"></div>
      <button class="btn" type="submit" id="agSubmit">${ic("plus")} Simpan tamu</button>
      <p class="form-msg" id="agMsg" role="status"></p>
    </form>`;
  modal.showModal();
  $("#agName").focus();
  $("#addGuestForm").addEventListener("submit", async e => {
    e.preventDefault();
    const form = e.currentTarget;
    const btn = $("#agSubmit");
    const data = {
      nama: form.nama.value.trim(),
      max: Math.max(1, Math.min(20, +form.max.value || 1)),
      tipe: form.tipe.value,
      sisi: form.sisi.value,
      wa: form.wa.value.trim(),
      catatan: form.catatan.value.trim()
    };
    data.maxPax = data.max;
    if (!data.nama) return;
    btn.disabled = true;
    btn.innerHTML = "Menyimpan…";
    try {
      const bc = ensureBroadcastState();
      if (state.demo) {
        const row = Math.max(0, ...state.guests.map(g => +g.row || 0)) + 1;
        const kode = data.tipe === "prioritas" ? Math.random().toString(36).slice(2, 8).toUpperCase() : "";
        const tipeLabel = data.tipe === "prioritas" ? "Prioritas" : "Umum";
        const newGuest = {
          row, nama: data.nama, max: data.max, maxPax: data.max, kode, tipe: tipeLabel,
          sisi: data.sisi, wa: data.wa, konfirmasi: "Belum", jumlahKonfirmasi: 0,
          catatan: data.catatan, link: demoLink(kode, data.nama, tipeLabel)
        };
        state.guests.push(newGuest);
        if (bc && typeof bc.setGuestSide === "function") {
          state.guestSideMap = bc.setGuestSide(state.guestSideMap || {}, newGuest, data.sisi);
        }
        state.stats = deriveStats();
        renderAll();
        closeModal();
        toast("Tamu ditambahkan (mode demo).");
      } else {
        const result = await apiPost({ action: "addguest", ...data });
        if (bc && typeof bc.setGuestSide === "function") {
          const guestRef = (result && result.guest) || { nama: data.nama, kode: "" };
          state.guestSideMap = bc.setGuestSide(state.guestSideMap || {}, guestRef, data.sisi);
        }
        closeModal();
        toast(`${result.guest ? result.guest.nama : data.nama} ditambahkan.`);
        await loadAll();
      }
    } catch (err) {
      $("#agMsg").textContent = err.message || "Gagal menambah tamu.";
      btn.disabled = false;
      btn.innerHTML = `${ic("plus")} Simpan tamu`;
      if (isAuthError(err)) logout(true);
    }
  });
}
document.addEventListener("click", e => {
  if (e.target.closest("[data-close]")) closeModal();
});

/* ---------- impor CSV & pemisahan 4 spreadsheet ---------- */
const csvImportState = {
  fileName: "",
  entries: [],
  skipped: [],
  filter: "all",
  error: "",
  importing: false,
  progressDone: 0,
  progressTotal: 0
};

function getCsvImport() {
  return window.AdminMVC && window.AdminMVC.CsvImport ? window.AdminMVC.CsvImport : null;
}

function renderCsvImportModal() {
  const mod = getCsvImport();
  if (!mod) return toast("Fitur impor CSV belum siap. Muat ulang halaman.");
  modal.classList.add("modal--wide");
  $("#modalCard").innerHTML = mod.renderCsvImportModalHTML({
    ...csvImportState,
    fmtNum
  });
  bindCsvImportEvents();
}

function syncCsvSelectAll() {
  const selAll = $("#csvSelectAll");
  if (!selAll) return;
  const visible = csvImportState.entries.filter(e => {
    if (csvImportState.filter === "all") return true;
    if (csvImportState.filter === "incomplete") return e.isIncomplete;
    if (csvImportState.filter === "duplicate") return e.isDuplicate;
    return e.categoryId === csvImportState.filter;
  }).filter(e => !e.isIncomplete);
  const checked = visible.filter(e => e.selected).length;
  selAll.checked = visible.length > 0 && checked === visible.length;
  selAll.indeterminate = checked > 0 && checked < visible.length;
  selAll.disabled = csvImportState.importing || visible.length === 0;
}

function syncCsvSubmitButton() {
  const mod = getCsvImport();
  const btn = $("#csvImportSubmitBtn");
  if (!mod || !btn || csvImportState.importing) return;
  const summary = mod.computeImportSummary(csvImportState.entries);
  btn.disabled = summary.selectedTotal === 0;
  btn.innerHTML = `${ic("plus")} Masukkan ${fmtNum(summary.selectedTotal)} tamu (${fmtNum(summary.selectedPax)} pax)`;
}

function bindCsvImportEvents() {
  const mod = getCsvImport();
  if (!mod) return;

  const fileInput = $("#csvFileInput");
  if (fileInput) {
    fileInput.onchange = async e => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const res = mod.analyzeInvitationCsv(text, state.guests);
        csvImportState.fileName = file.name;
        csvImportState.error = res.ok ? "" : (res.error || "Gagal membaca CSV.");
        csvImportState.entries = res.ok ? res.entries : [];
        csvImportState.skipped = res.ok ? res.skipped : [];
        csvImportState.filter = "all";
        renderCsvImportModal();
      } catch (err) {
        csvImportState.error = err.message || "Gagal membaca file CSV.";
        renderCsvImportModal();
      }
    };
  }

  $$("#modalCard [data-csv-filter]").forEach(btn => {
    btn.onclick = () => {
      csvImportState.filter = btn.dataset.csvFilter || "all";
      renderCsvImportModal();
    };
  });

  const selAll = $("#csvSelectAll");
  if (selAll) {
    selAll.onchange = () => {
      const f = csvImportState.filter;
      csvImportState.entries.forEach(e => {
        if (e.isIncomplete) return;
        const match = f === "all" || (f === "duplicate" ? e.isDuplicate : e.categoryId === f);
        if (match) e.selected = selAll.checked;
      });
      renderCsvImportModal();
    };
  }

  $$("#modalCard [data-csv-toggle]").forEach(cb => {
    cb.onchange = () => {
      const entry = csvImportState.entries.find(x => x.id === cb.dataset.csvToggle);
      if (entry && !entry.isIncomplete) entry.selected = cb.checked;
      syncCsvSelectAll();
      syncCsvSubmitButton();
    };
  });

  $$("#modalCard [data-csv-edit]").forEach(el => {
    const handler = () => {
      const idx = csvImportState.entries.findIndex(x => x.id === el.dataset.csvEdit);
      if (idx === -1) return;
      const field = el.dataset.csvField;
      const prevIncomplete = csvImportState.entries[idx].isIncomplete;
      const updated = mod.recalcImportEntry(
        { ...csvImportState.entries[idx], [field]: el.value },
        state.guests
      );
      // Auto-select once a previously incomplete row becomes valid
      if (prevIncomplete && !updated.isIncomplete && !updated.isDuplicate) {
        updated.selected = true;
      }
      if (updated.isIncomplete) updated.selected = false;
      csvImportState.entries[idx] = updated;
      if (field === "tipe") {
        renderCsvImportModal();
      } else {
        const row = el.closest("tr");
        if (row) {
          row.classList.toggle("is-incomplete", updated.isIncomplete);
          row.classList.toggle("is-duplicate", updated.isDuplicate);
          const cb = row.querySelector("[data-csv-toggle]");
          if (cb) {
            cb.disabled = updated.isIncomplete;
            cb.checked = updated.selected && !updated.isIncomplete;
          }
        }
        syncCsvSelectAll();
        syncCsvSubmitButton();
      }
    };
    if (el.tagName === "SELECT") el.onchange = handler;
    else el.oninput = handler;
  });

  const exportBtn = $("#csvExportXlsxBtn");
  if (exportBtn) {
    exportBtn.onclick = () => {
      if (!csvImportState.entries.length) return;
      const bytes = mod.buildCleanImportWorkbookBytes(csvImportState.entries);
      const blob = new Blob([bytes], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      });
      const stamp = new Date().toISOString().slice(0, 10);
      downloadBlob(blob, `daftar-undangan-4-kategori-${stamp}.xlsx`);
      toast("File Excel 4 kategori berhasil diunduh.");
    };
  }

  const submitBtn = $("#csvImportSubmitBtn");
  if (submitBtn) {
    submitBtn.onclick = async () => {
      if (!isAdmin()) return toast("Hanya administrator yang dapat mengimpor tamu.");
      const targets = csvImportState.entries.filter(e => e.selected && !e.isIncomplete);
      if (!targets.length) return toast("Pilih minimal 1 tamu yang lengkap untuk dimasukkan.");

      const bc = ensureBroadcastState();
      csvImportState.importing = true;
      csvImportState.progressDone = 0;
      csvImportState.progressTotal = targets.length;
      renderCsvImportModal();

      let successCount = 0;
      let failCount = 0;
      let lastError = "";
      const importedSidePairs = [];

      for (let i = 0; i < targets.length; i++) {
        const entry = targets[i];
        const max = Math.max(1, Math.min(20, Number(entry.jumlah) || 1));
        const tipeApi = entry.tipe === "Umum" ? "umum" : "prioritas";
        const tipeLabel = entry.tipe === "Umum" ? "Umum" : "Prioritas";
        const catatan = entry.catatan || "";
        try {
          if (state.demo) {
            const row = Math.max(0, ...state.guests.map(g => +g.row || 0)) + 1;
            const kode = tipeApi === "prioritas" ? Math.random().toString(36).slice(2, 8).toUpperCase() : "";
            const newGuest = {
              row,
              nama: entry.nama,
              max,
              maxPax: max,
              kode,
              tipe: tipeLabel,
              sisi: entry.side,
              wa: "",
              konfirmasi: "Belum",
              jumlahKonfirmasi: 0,
              catatan,
              link: demoLink(kode, entry.nama, tipeLabel)
            };
            state.guests.push(newGuest);
            importedSidePairs.push({ guest: newGuest, side: entry.side });
          } else {
            const result = await apiPost({
              action: "addguest",
              nama: entry.nama,
              max,
              maxPax: max,
              tipe: tipeApi,
              wa: "",
              catatan
            });
            const guestRef = (result && result.guest) || { nama: entry.nama, kode: "" };
            importedSidePairs.push({ guest: guestRef, side: entry.side });
          }
          successCount += 1;
        } catch (err) {
          failCount += 1;
          lastError = (err && err.message) || "Gagal menambahkan tamu.";
          if (isAuthError(err)) {
            csvImportState.importing = false;
            closeModal();
            logout(true);
            return;
          }
        }
        csvImportState.progressDone = i + 1;
        const bar = $("#modalCard .csv-progress .progress-track i");
        const top = $("#modalCard .csv-progress .progress-top");
        if (bar && top) {
          const pct = Math.round(((i + 1) / targets.length) * 100);
          bar.style.width = `${pct}%`;
          top.innerHTML = `<span>Memasukkan ke database… (${fmtNum(i + 1)} / ${fmtNum(targets.length)})</span><b>${pct}%</b>`;
        }
      }

      if (bc && typeof bc.setGuestSide === "function") {
        let nextMap = { ...(state.guestSideMap || {}) };
        for (const pair of importedSidePairs) {
          nextMap = bc.setGuestSide(nextMap, pair.guest, pair.side);
        }
        state.guestSideMap = nextMap;
      }

      csvImportState.importing = false;
      closeModal();

      if (state.demo) {
        state.stats = deriveStats();
        renderAll();
      } else {
        await loadAll();
        // Match newly loaded guests by name to guarantee side mapping uses exact kode key
        if (bc && typeof bc.setGuestSide === "function") {
          let nextMap = { ...(state.guestSideMap || {}) };
          for (const pair of importedSidePairs) {
            const targetName = String((pair.guest && pair.guest.nama) || "").trim().toLowerCase();
            const found = state.guests.find(g => String(g.nama || "").trim().toLowerCase() === targetName);
            if (found) nextMap = bc.setGuestSide(nextMap, found, pair.side);
          }
          state.guestSideMap = nextMap;
          renderBroadcast();
        }
      }

      if (failCount === 0) {
        toast(`${fmtNum(successCount)} tamu berhasil diimpor dan dipisahkan ke 4 kategori spreadsheet.`);
      } else {
        toast(`${fmtNum(successCount)} berhasil, ${fmtNum(failCount)} gagal (${lastError}).`);
      }
    };
  }

  syncCsvSelectAll();
}

function openCsvImport() {
  if (!isAdmin()) { toast("Hanya administrator yang dapat mengimpor tamu."); return; }
  csvImportState.fileName = "";
  csvImportState.entries = [];
  csvImportState.skipped = [];
  csvImportState.filter = "all";
  csvImportState.error = "";
  csvImportState.importing = false;
  csvImportState.progressDone = 0;
  csvImportState.progressTotal = 0;
  renderCsvImportModal();
  modal.showModal();
}

/* ---------- tombol global ---------- */
$("#addGuestBtn").onclick = openAddGuest;
if ($("#importCsvBtn")) $("#importCsvBtn").onclick = openCsvImport;
if ($("#exportCsvBtn")) $("#exportCsvBtn").onclick = exportGuestsCsv;
$("#refreshBtn").onclick = async () => {
  if (state.demo) { state.stats = deriveStats(); renderAll(); toast("Data demo dimuat ulang."); return; }
  await loadAll();
  if (state.token) await syncIntro();
  toast("Data terbaru dimuat.");
};
$("#logoutBtn").onclick = () => logout(false);


/* ---------- tautan pengajuan moderator ---------- */
/* ---------- mulai ---------- */
$("#gateForm").addEventListener("submit", e => {
  e.preventDefault();
  const username = $("#loginUser").value.trim();
  const password = $("#loginPass").value;
  if (username && password) login(username, password);
});
$("#mfaResendBtn").onclick = async () => {
  const btn = $("#mfaResendBtn");
  const msg = $("#mfaGateMsg");
  if (!mfaChallenge) return;
  btn.disabled = true;
  try {
    const data = await mfaPost({ action: "mfaresend", challenge: mfaChallenge });
    startResendCooldown(btn, 60);
    msg.textContent = `Kode baru telah dikirim ke ${data.maskedEmail}.`;
  } catch (err) {
    msg.textContent = err.message;
    btn.disabled = false;
  }
};
$("#mfaGateForm").addEventListener("submit", async e => {
  e.preventDefault();
  const code = $("#mfaCodeInput").value.trim();
  const btn = $("#mfaGateBtn");
  if (!code || !mfaChallenge) return;
  btn.disabled = true;
  btn.textContent = "Memverifikasi…";
  $("#mfaGateMsg").textContent = "";
  try {
    const data = await mfaPost({ action: "mfaverify", challenge: mfaChallenge, code });
    startSession(data, $("#loginUser").value.trim());
    hideMfaGate();
    await enterApp();
  } catch (err) {
    $("#mfaGateMsg").textContent = err.message;
    btn.disabled = false;
    btn.textContent = "Verifikasi & masuk";
  }
});
$("#mfaGateCancel").onclick = () => logout(false);
function fillDemo(role) {
  $("#loginUser").value = role;
  $("#loginPass").value = role;
  $("#gateMsg").textContent = "";
  $("#gateBtn").focus();
}
$("#fillAdminBtn").onclick = () => fillDemo("admin");
$("#fillModBtn").onclick = () => fillDemo("moderator");

(async () => {
  if (!API) {
    $("#demoBox").hidden = false;
    $("#modeBadge").hidden = true;
    $("#loginUser").focus();
    return;
  }
  $("#demoBox").hidden = true;
  const saved = readSession();
  if (saved) {
    state.token = saved.token;
    state.username = saved.username || "";
    state.name = saved.name || "";
    state.role = saved.role || "";
    await enterApp();
  } else {
    $("#loginUser").focus();
  }
})();
