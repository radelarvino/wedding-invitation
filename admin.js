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
  qrActive: {},
  stats: {},
  demo: false,
  filter: "all",
  q: ""
};
const isAdmin = () => state.role === "admin";
const isAuthError = err => /sesi berakhir|sesi admin tidak valid|token tidak valid|silakan masuk kembali/i.test((err && err.message) || "");
const QR_TOKEN_RE = /^[A-Za-z0-9_-]{20,128}$/;

/* ---------- demo ---------- */
const demoLink = (k, n) => {
  const base = new URL("index.html", location.href).href;
  return k ? base + "?k=" + encodeURIComponent(k) : base + "?to=" + encodeURIComponent(n);
};
const demoGuests = [
  { row: 2, nama: "Budi Santoso", max: 3, kode: "DEMO123", tipe: "Prioritas", wa: "6281234567890", konfirmasi: "Hadir", jumlahKonfirmasi: 3, catatan: "" },
  { row: 3, nama: "Keluarga Hartono", max: 4, kode: "HRT889", tipe: "Prioritas", wa: "6281298765432", konfirmasi: "Hadir", jumlahKonfirmasi: 4, catatan: "" },
  { row: 4, nama: "Siti Aminah", max: 2, kode: "STA220", tipe: "Prioritas", wa: "", konfirmasi: "Tidak dapat hadir", jumlahKonfirmasi: 0, catatan: "" },
  { row: 5, nama: "Rizky Pratama", max: 2, kode: "RZK551", tipe: "Prioritas", wa: "6281355566677", konfirmasi: "Hadir", jumlahKonfirmasi: 2, catatan: "" },
  { row: 6, nama: "Nadia Safitri", max: 1, kode: "NAD771", tipe: "Prioritas", wa: "6281199911122", konfirmasi: "Belum", jumlahKonfirmasi: 0, catatan: "" },
  { row: 7, nama: "Keluarga Wijaya", max: 4, kode: "WJY332", tipe: "Prioritas", wa: "", konfirmasi: "Belum", jumlahKonfirmasi: 0, catatan: "" },
  { row: 8, nama: "Alya Putri", max: 1, kode: "", tipe: "Umum", wa: "", konfirmasi: "Belum", jumlahKonfirmasi: 0, catatan: "" },
  { row: 9, nama: "Fajar Nugroho", max: 1, kode: "", tipe: "Umum", wa: "", konfirmasi: "Hadir", jumlahKonfirmasi: 1, catatan: "" }
].map(g => ({ ...g, link: demoLink(g.kode, g.nama) }));
const demoWishes = [
  { nama: "Fajar Nugroho", hadir: "Hadir", ucapan: "Barakallahu lakuma wa baraka alaikuma wa jama'a bainakuma fii khair.", waktu: "2026-12-01T20:10:00+07:00" },
  { nama: "Keluarga Hartono", hadir: "Hadir", ucapan: "Selamat menempuh hidup baru. Semoga sakinah, mawaddah, warahmah.", waktu: "2026-11-30T13:22:00+07:00" },
  { nama: "Siti Aminah", hadir: "Tidak dapat hadir", ucapan: "Mohon maaf belum bisa hadir. Semoga hari bahagianya penuh berkah.", waktu: "2026-11-28T09:05:00+07:00" },
  { nama: "Rizky Pratama", hadir: "Hadir", ucapan: "Congrats Denayu & Ramiz! Sampai jumpa di hari H.", waktu: "2026-11-27T18:45:00+07:00" }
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
function waHref(g) {
  const link = g.link || "";
  const msg = `Assalamu'alaikum ${g.nama}, kami mengundang Anda untuk hadir di pernikahan Denayu & Ramiz. Berikut tautan undangannya: ${link}`;
  let n = String(g.wa || "").replace(/\D/g, "");
  if (n.startsWith("0")) n = "62" + n.slice(1);
  if (n.startsWith("8")) n = "62" + n;
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`;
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
  const res = await fetch(url.toString(), { cache: "no-store" });
  const json = await readJson(res);
  if (!json || json.ok === false) throw new Error((json && json.error) || "Permintaan gagal.");
  return json.data;
}
async function apiPost(payload) {
  const res = await fetch(API, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ ...payload, token: state.token })
  });
  const json = await readJson(res);
  if (!json || json.ok === false) throw new Error((json && json.error) || "Data gagal disimpan.");
  return json;
}
async function qrApi(endpoint, payload) {
  let res;
  try {
    res = await fetch(endpoint, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload || {})
    });
  } catch (_) {
    throw new Error("Gagal terhubung ke server QR. Periksa koneksi internet.");
  }
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (_) {}
  if (!res.ok || !json || json.ok === false) {
    const fallback = json ? "Permintaan QR gagal." : `Layanan QR tidak merespons dengan benar (HTTP ${res.status}).`;
    throw new Error((json && json.error) || fallback);
  }
  return json.data;
}
async function loadActiveQr() {
  if (!isAdmin()) { state.qrActive = {}; return; }
  try {
    const list = await qrApi("/api/qr-login/active", {
      mode: state.demo ? "demo" : "live",
      adminToken: state.token
    });
    const map = {};
    (list || []).forEach(item => {
      if (item && item.username && item.expiresAt > Date.now()) {
        map[String(item.username).toLowerCase()] = item.expiresAt;
      }
    });
    state.qrActive = map;
  } catch (_) {
    state.qrActive = {};
  }
}
async function loadAll(silent) {
  if (state.demo) {
    await loadActiveQr();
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
    state.wishes = wishes || [];
    state.accounts = accounts || [];
    state.stats = stats || deriveStats();
    await loadActiveQr();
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

/* ---------- login & sesi ---------- */
function readSession() {
  try {
    const raw = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
    return raw && raw.token ? raw : null;
  } catch (_) { return null; }
}
function saveSession() {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify({
    token: state.token, username: state.username, name: state.name, role: state.role
  }));
}
function clearSession() {
  sessionStorage.removeItem(SESSION_KEY);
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
    : "Pantau daftar tamu, tautan undangan, konfirmasi RSVP, dan ucapan. Hubungi administrator untuk perubahan data tamu.";
  $$("[data-admin-only]").forEach(el => { el.hidden = !admin; });
  $$(".tab").forEach(t => { if (t.dataset.tab === "accounts") t.hidden = !admin; });
  if (!admin && $("#panel-accounts").classList.contains("on")) openTab("overview");
}
async function login(username, password) {
  const btn = $("#gateBtn");
  const msg = $("#gateMsg");
  btn.disabled = true;
  btn.textContent = "Memeriksa…";
  msg.textContent = "";
  if (!API) {
    const user = String(username).trim().toLowerCase();
    if (user === "admin" && password === "admin") { enterDemo("admin"); return; }
    if (user === "moderator" && password === "moderator") { enterDemo("moderator"); return; }
    msg.textContent = "Mode demo: gunakan admin / admin atau moderator / moderator.";
    btn.disabled = false;
    btn.textContent = "Masuk dashboard";
    $("#loginPass").focus();
    return;
  }
  try {
    const data = await apiLogin(username, password);
    const user = data.user || {};
    state.token = data.token || "";
    state.username = user.username || username;
    state.name = user.name || username;
    state.role = user.role === "admin" ? "admin" : "moderator";
    state.demo = false;
    saveSession();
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
}
function logout(expired) {
  if (!state.demo && state.token && API) {
    fetch(API, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "logout", token: state.token })
    }).catch(() => {});
  }
  clearSession();
  state.token = "";
  state.username = "";
  state.name = "";
  state.role = "";
  state.demo = false;
  state.accounts = [];
  state.qrActive = {};
  $("#app").hidden = true;
  $("#gate").hidden = false;
  $("#logoutBtn").hidden = true;
  $("#roleBadge").hidden = true;
  $("#userChip").hidden = true;
  $("#modeBadge").hidden = true;
  $("#gateForm").hidden = false;
  $("#demoBox").hidden = !!API;
  $("#loginPass").value = "";
  $("#gateMsg").textContent = expired ? "Sesi berakhir. Silakan masuk kembali." : "";
  $("#loginUser").focus();
  window.scrollTo(0, 0);
}
async function enterDemo(role, customUser) {
  $("#gateBtn").disabled = false;
  $("#gateBtn").textContent = "Masuk dashboard";
  $("#gateMsg").textContent = "";
  state.demo = true;
  state.token = "";
  state.username = (customUser && customUser.username) || (role === "admin" ? "demo-admin" : "demo-moderator");
  state.name = (customUser && customUser.name) || (role === "admin" ? "Admin Demo" : "Moderator Demo");
  state.role = role === "admin" ? "admin" : "moderator";
  state.guests = demoGuests.map(g => ({ ...g }));
  state.wishes = demoWishes.map(w => ({ ...w }));
  state.accounts = role === "admin" ? demoAccounts.map(a => ({ ...a })) : [];
  state.stats = deriveStats();
  await enterApp();
  toast(customUser ? `Masuk sebagai ${state.name} via QR (mode demo).` : `Mode demo ${role === "admin" ? "admin" : "moderator"} aktif. Data hanya tersimpan selama halaman terbuka.`);
}
function extractQrToken(raw) {
  const val = String(raw || "").trim();
  if (!val) return "";
  if (QR_TOKEN_RE.test(val)) return val;
  try {
    const parsed = new URL(val, location.origin);
    const param = String(parsed.searchParams.get("qr") || "").trim();
    return QR_TOKEN_RE.test(param) ? param : "";
  } catch (_) {
    return "";
  }
}
async function loginWithQr(rawValue) {
  const qrToken = extractQrToken(rawValue);
  if (!qrToken) {
    throw new Error("QR Code tidak dikenali sebagai tautan login moderator.");
  }
  const result = await qrApi("/api/qr-login/redeem", { qrToken });
  const user = result.user || {};
  if (result.mode === "demo") {
    await enterDemo("moderator", {
      username: user.username || "moderator",
      name: user.name || user.username || "Moderator"
    });
    return;
  }
  state.token = result.token || "";
  state.username = user.username || "moderator";
  state.name = user.name || user.username || "Moderator";
  state.role = "moderator";
  state.demo = false;
  saveSession();
  await enterApp();
  toast(`Selamat datang, ${state.name}. Login QR berhasil.`);
}

/* ---------- render ---------- */
function renderAll() {
  renderStats();
  renderProgress();
  renderStatusSummary();
  renderRecent();
  renderGuests();
  renderWishes();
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
function renderGuests() {
  const q = state.q.toLowerCase();
  let list = state.guests.filter(g => {
    const f = state.filter;
    if (f === "priority" && String(g.tipe).toLowerCase() === "umum") return false;
    if (f === "general" && String(g.tipe).toLowerCase() !== "umum") return false;
    if (f === "confirmed" && g.konfirmasi !== "Hadir") return false;
    if (f === "declined" && g.konfirmasi !== "Tidak dapat hadir") return false;
    if (f === "unconfirmed" && (g.konfirmasi === "Hadir" || g.konfirmasi === "Tidak dapat hadir")) return false;
    if (!q) return true;
    return [g.nama, g.kode, g.wa].some(v => String(v || "").toLowerCase().includes(q));
  });
  $("#guestCount").textContent = `${fmtNum(list.length)} dari ${fmtNum(state.guests.length)} tamu ditampilkan`;
  if (!list.length) {
    $("#guestList").innerHTML = `<div class="empty wide"><span>${ic("search")}</span><p>Tidak ada tamu yang cocok dengan pencarian atau filter ini.</p></div>`;
    return;
  }
  $("#guestList").innerHTML = list.map(g => {
    const confirmClass = g.konfirmasi === "Hadir" ? "ok" : g.konfirmasi === "Tidak dapat hadir" ? "no" : "wait";
    const confirmLabel = g.konfirmasi === "Hadir" ? "Hadir" : g.konfirmasi === "Tidak dapat hadir" ? "Berhalangan" : "Belum konfirmasi";
    const countValue = g.jumlahKonfirmasi ? fmtNum(g.jumlahKonfirmasi) + " orang" : "—";
    return `<article class="guest-card" data-row="${g.row}">
      <div class="guest-top">
        <span class="guest-avatar">${esc((g.nama || "?").charAt(0).toUpperCase())}</span>
        <div class="guest-id">
          <b>${esc(g.nama)}</b>
          <small>${esc(g.tipe || "Prioritas")} · maks. ${fmtNum(g.max)} orang${g.kode ? ` · <span class="code">${esc(g.kode)}</span>` : ""}</small>
        </div>
        <span class="pill ${confirmClass}">${confirmLabel}</span>
      </div>
      <div class="guest-meta">
        <div><small>Tipe</small><span>${esc(g.tipe || "Prioritas")}</span></div>
        <div><small>Konfirmasi tamu</small><span>${countValue}</span></div>
      </div>
      <div class="guest-actions">
        <button class="btn btn-sm" type="button" data-copy="${g.row}">${ic("copy")} Salin link</button>
        <a class="btn btn-sm btn-ghost" href="${esc(waHref(g))}" target="_blank" rel="noopener">${ic("wa")} WhatsApp</a>
      </div>
    </article>`;
  }).join("");
}
function renderWishes() {
  if (!state.wishes.length) {
    $("#wishList").innerHTML = `<div class="empty wide"><span>${ic("message")}</span><p>Belum ada ucapan yang masuk.</p></div>`;
    return;
  }
  $("#wishList").innerHTML = state.wishes.map(w => `<article class="wish-card">
    <div class="wish-head">
      <span class="guest-avatar small">${esc((w.nama || "?").charAt(0).toUpperCase())}</span>
      <div><b>${esc(w.nama)}</b><small>${fmtTime(w.waktu)}</small></div>
      ${w.hadir === "Hadir" ? `<span class="pill ok">Hadir</span>` : ""}
    </div>
    <p>${esc(w.ucapan)}</p>
  </article>`).join("");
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
    const unameKey = String(a.username || "").toLowerCase();
    const qrExpires = !primary && state.qrActive[unameKey] && state.qrActive[unameKey] > Date.now() ? state.qrActive[unameKey] : 0;
    const qrLeftMin = qrExpires ? Math.max(1, Math.ceil((qrExpires - Date.now()) / 60000)) : 0;
    const last = a.terakhir ? `Terakhir masuk ${fmtTime(a.terakhir)}` : "Belum pernah masuk";
    return `<article class="account-card">
      <div class="account-info">
        <span class="account-avatar">${esc((a.nama || a.username || "?").charAt(0).toUpperCase())}</span>
        <div class="account-copy">
          <b>${esc(a.nama || a.username)}</b>
          <small>@${esc(a.username)} · ${primary ? "Administrator" : "Moderator"}</small>
        </div>
        ${qrExpires ? `<span class="account-badge qr">QR aktif · ±${qrLeftMin}m</span>` : ""}
        <span class="account-badge ${primary ? "primary" : active ? "on" : ""}">${primary ? "Admin utama" : active ? "Aktif" : "Nonaktif"}</span>
      </div>
      <p class="account-note">${primary ? "Akun utama diatur melalui ADMIN_USERNAME dan ADMIN_PASSWORD di Code.gs." : esc(last)}</p>
      ${primary ? "" : `<div class="account-actions">
        <button class="btn btn-sm" type="button" data-account-qr="${esc(a.username)}" ${active ? "" : "disabled"}>${ic("qr")} QR Login</button>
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

$("#guestList").addEventListener("click", async e => {
  const copy = e.target.closest("[data-copy]");
  if (copy) {
    const g = findGuestByRow(copy.dataset.copy);
    if (!g) return;
    if (!g.link) return toast("Link belum dibuat. Jalankan menu Undangan → Buat / perbarui link tamu.");
    const ok = await copyText(g.link);
    toast(ok ? "Link undangan tersalin" : "Gagal menyalin link");
  }
});

$("#guestSearch").addEventListener("input", e => { state.q = e.target.value; renderGuests(); });
$("#guestFilters").addEventListener("click", e => {
  const chip = e.target.closest("[data-filter]");
  if (!chip) return;
  state.filter = chip.dataset.filter;
  $$("#guestFilters .chip").forEach(c => c.classList.toggle("on", c === chip));
  renderGuests();
});

/* ---------- tabs ---------- */
function openTab(name) {
  if (name === "accounts" && !isAdmin()) return;
  $$(".tab").forEach(t => t.classList.toggle("on", t.dataset.tab === name));
  $$(".panel").forEach(p => p.classList.toggle("on", p.id === "panel-" + name));
}
$$(".tab").forEach(t => t.addEventListener("click", () => openTab(t.dataset.tab)));
document.addEventListener("click", e => {
  const go = e.target.closest("[data-goto]");
  if (go) openTab(go.dataset.goto);
});

/* ---------- modal ---------- */
const modal = $("#modal");
function closeModal() { modal.close(); }
modal.addEventListener("click", e => { if (e.target === modal) closeModal(); });
modal.addEventListener("close", () => { $("#modalCard").innerHTML = ""; });

/* ---------- kelola akun moderator ---------- */
function findAccount(username) {
  return state.accounts.find(a => String(a.username).toLowerCase() === String(username).toLowerCase());
}
function confirmAction(title, text, yesLabel) {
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
        <button class="btn" type="button" id="confirmYes">${esc(yesLabel || "Lanjutkan")}</button>
      </div>`;
    modal.showModal();
    $("#confirmNo").onclick = () => finish(false);
    $("#confirmYes").onclick = () => finish(true);
    modal.addEventListener("close", () => finish(false), { once: true });
  });
}
function fmtCountdown(ms) {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}
async function openQrModal(account, initialQrData) {
  if (!isAdmin() || !account) return;
  let qrTimerId = 0;
  const clearQrTimer = () => { if (qrTimerId) { clearInterval(qrTimerId); qrTimerId = 0; } };

  const renderLoading = () => {
    $("#modalCard").innerHTML = `
      <button class="modal-close" type="button" data-close aria-label="Tutup">${ic("x")}</button>
      <p class="eyebrow">QR Login Moderator</p>
      <h2>${esc(account.nama || account.username)}</h2>
      <p class="modal-sub">Menyiapkan QR Code sekali pakai untuk @${esc(account.username)}…</p>
      <div class="qr-box"><div class="empty"><span>${ic("refresh")}</span><p>Membuat tiket QR aman…</p></div></div>`;
  };

  const renderQr = data => {
    clearQrTimer();
    const safeImg = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(data.qrImage || "") ? data.qrImage : "";
    const uname = String(account.username || data.username || "").toLowerCase();
    state.qrActive[uname] = data.expiresAt;
    renderAccounts();

    $("#modalCard").innerHTML = `
      <button class="modal-close" type="button" data-close aria-label="Tutup">${ic("x")}</button>
      <p class="eyebrow">QR Login Moderator</p>
      <h2>${esc(account.nama || data.name || account.username)}</h2>
      <div class="qr-meta">
        <span class="account-badge">@${esc(account.username)}</span>
        <span class="account-badge qr">Sekali pakai</span>
        <span class="account-badge on qr-timer" id="qrCountdown">${fmtCountdown(data.expiresAt - Date.now())}</span>
      </div>
      <div class="qr-box">
        <div class="qr-frame">${safeImg ? `<img class="qr-img" src="${safeImg}" alt="QR Login Moderator ${esc(account.username)}">` : ""}</div>
        <p class="qr-note">Minta moderator membuka halaman login dashboard dan menekan <b>Scan QR dari Admin</b>, atau pindai langsung dengan kamera HP. Berlaku 1 kali selama 5 menit.</p>
        <div class="qr-actions">
          <button class="btn btn-sm" type="button" id="qrRefreshBtn">${ic("refresh")} Perbarui QR</button>
          <button class="btn btn-sm btn-ghost" type="button" id="qrCopyBtn">${ic("copy")} Salin tautan</button>
          ${safeImg ? `<a class="btn btn-sm btn-ghost" href="${safeImg}" download="qr-${esc(account.username)}.png">${ic("download")} Simpan PNG</a>` : ""}
          <button class="btn btn-sm btn-ghost" type="button" id="qrRevokeBtn">${ic("x")} Batalkan QR</button>
        </div>
      </div>`;

    const tick = () => {
      const el = $("#qrCountdown");
      if (!el) { clearQrTimer(); return; }
      const left = data.expiresAt - Date.now();
      if (left <= 0) {
        clearQrTimer();
        el.textContent = "Kedaluwarsa";
        el.classList.remove("on");
        delete state.qrActive[uname];
        renderAccounts();
        return;
      }
      el.textContent = fmtCountdown(left);
    };
    tick();
    qrTimerId = setInterval(tick, 1000);

    $("#qrCopyBtn").onclick = async () => {
      const ok = await copyText(data.qrUrl);
      toast(ok ? "Tautan QR sekali pakai tersalin." : "Gagal menyalin tautan QR.");
    };
    $("#qrRefreshBtn").onclick = async () => {
      renderLoading();
      try {
        const fresh = await qrApi("/api/qr-login/issue", {
          mode: state.demo ? "demo" : "live",
          adminToken: state.token,
          username: account.username,
          nama: account.nama,
          actionType: "existing"
        });
        renderQr(fresh);
        toast("QR Login baru dibuat.");
      } catch (err) {
        closeModal();
        toast(err.message || "Gagal memperbarui QR.");
        if (isAuthError(err)) logout(true);
      }
    };
    $("#qrRevokeBtn").onclick = async () => {
      try {
        await qrApi("/api/qr-login/revoke", {
          mode: state.demo ? "demo" : "live",
          adminToken: state.token,
          username: account.username
        });
        delete state.qrActive[uname];
        renderAccounts();
        closeModal();
        toast(`QR Login @${account.username} dibatalkan.`);
      } catch (err) {
        toast(err.message || "Gagal membatalkan QR.");
      }
    };
  };

  const renderError = message => {
    clearQrTimer();
    $("#modalCard").innerHTML = `
      <button class="modal-close" type="button" data-close aria-label="Tutup">${ic("x")}</button>
      <p class="eyebrow">QR Login Moderator</p>
      <h2>${esc(account.nama || account.username)}</h2>
      <p class="modal-sub">Tidak dapat membuat QR Code untuk @${esc(account.username)}.</p>
      <div class="qr-box">
        <p class="form-msg">${esc(message || "Gagal membuat QR Code.")}</p>
        <div class="qr-actions">
          <button class="btn btn-sm" type="button" id="qrRetryBtn">${ic("refresh")} Coba lagi</button>
          <button class="btn btn-sm btn-ghost" type="button" data-close>Tutup</button>
        </div>
      </div>`;
    $("#qrRetryBtn").onclick = () => issueExisting();
  };

  const issueExisting = async () => {
    renderLoading();
    try {
      const fresh = await qrApi("/api/qr-login/issue", {
        mode: state.demo ? "demo" : "live",
        adminToken: state.token,
        username: account.username,
        nama: account.nama,
        actionType: "existing"
      });
      renderQr(fresh);
    } catch (err) {
      if (isAuthError(err)) {
        closeModal();
        toast(err.message || "Sesi berakhir.");
        logout(true);
        return;
      }
      renderError(err.message);
    }
  };

  modal.addEventListener("close", clearQrTimer, { once: true });
  if (!modal.open) modal.showModal();

  if (initialQrData) {
    renderQr(initialQrData);
    return;
  }

  await issueExisting();
}

function openAccountForm(account) {
  const reset = !!account;
  let method = reset ? "password" : "qr";
  $("#modalCard").innerHTML = `
    <button class="modal-close" type="button" data-close aria-label="Tutup">${ic("x")}</button>
    <p class="eyebrow">Hak akses</p>
    <h2>${reset ? "Reset password" : "Buat akun moderator"}</h2>
    <p class="modal-sub">${reset ? "Buat password baru untuk akun moderator ini." : "Buat akun moderator dengan QR Sekali Pindai atau lengkapi password manual."}</p>
    <form id="accountForm" class="modal-form">
      ${reset ? `<div class="modal-info"><span>Akun: <b>@${esc(account.username)}</b></span><span>Nama: <b>${esc(account.nama)}</b></span></div>` : `
        <div class="field">
          <label>Metode masuk awal</label>
          <div class="method-switch" id="acMethodSwitch">
            <button class="method-opt on" type="button" data-method="qr"><b>QR Sekali Pindai</b><small>Langsung tampilkan QR tanpa ketik password</small></button>
            <button class="method-opt" type="button" data-method="password"><b>Password Manual</b><small>Atur username &amp; password tetap</small></button>
          </div>
        </div>
        <div class="field"><label for="acName">Nama moderator</label><input id="acName" name="nama" maxlength="60" placeholder="cth. Sari Kusuma" required></div>
        <div class="field"><label for="acUser">Username</label><input id="acUser" name="username" maxlength="24" autocapitalize="none" spellcheck="false" placeholder="cth. sari.kusuma" required></div>`}
      <div id="acPassFields" class="pass-fields" ${reset ? "" : "hidden"}>
        <div class="field"><label for="acPass">${reset ? "Password baru" : "Password"}</label><input id="acPass" name="password" type="password" minlength="6" maxlength="64" autocomplete="new-password" placeholder="Minimal 6 karakter" ${reset ? "required" : ""}></div>
        <div class="field"><label for="acPass2">Ulangi password</label><input id="acPass2" name="password2" type="password" minlength="6" maxlength="64" autocomplete="new-password" placeholder="Ketik ulang password" ${reset ? "required" : ""}></div>
      </div>
      <button class="btn" type="submit" id="acSubmit">${ic(reset ? "key" : "qr")} ${reset ? "Simpan password" : "Buat akun & Tampilkan QR"}</button>
      <p class="form-msg" id="acMsg" role="status"></p>
    </form>`;
  modal.showModal();
  ($("#acName") || $("#acPass")).focus();

  const syncMethodUI = () => {
    const passWrap = $("#acPassFields");
    const p1 = $("#acPass");
    const p2 = $("#acPass2");
    const btn = $("#acSubmit");
    const showPass = reset || method === "password";
    passWrap.hidden = !showPass;
    p1.required = showPass;
    p2.required = showPass;
    if (!reset) {
      btn.innerHTML = method === "qr"
        ? `${ic("qr")} Buat akun &amp; Tampilkan QR`
        : `${ic("user-plus")} Buat akun`;
    }
  };
  if (!reset) {
    $("#acMethodSwitch").addEventListener("click", e => {
      const opt = e.target.closest("[data-method]");
      if (!opt) return;
      method = opt.dataset.method === "password" ? "password" : "qr";
      $$("#acMethodSwitch .method-opt").forEach(b => b.classList.toggle("on", b === opt));
      $("#acMsg").textContent = "";
      syncMethodUI();
    });
  }

  $("#accountForm").addEventListener("submit", async e => {
    e.preventDefault();
    const form = e.currentTarget;
    const btn = $("#acSubmit");
    const msg = $("#acMsg");
    const username = reset ? account.username : form.username.value.trim().toLowerCase();
    const nama = reset ? account.nama : form.nama.value.trim();
    const password = form.password ? form.password.value : "";
    if (!reset && !/^[a-z0-9._-]{3,24}$/.test(username)) {
      msg.textContent = "Username 3–24 karakter: huruf kecil, angka, titik, garis bawah, atau minus.";
      return;
    }
    if (!nama) { msg.textContent = "Nama moderator wajib diisi."; return; }
    if (reset || method === "password") {
      if (password.length < 6) { msg.textContent = "Password minimal 6 karakter."; return; }
      if (password !== form.password2.value) { msg.textContent = "Password dan ulangi password belum sama."; return; }
    }
    btn.disabled = true;
    btn.innerHTML = "Menyimpan…";
    try {
      if (!reset && method === "qr") {
        if (state.demo && state.accounts.some(a => String(a.username).toLowerCase() === username)) {
          throw new Error("Username sudah dipakai. Pilih username lain.");
        }
        const qrData = await qrApi("/api/qr-login/issue", {
          mode: state.demo ? "demo" : "live",
          adminToken: state.token,
          username,
          nama,
          actionType: "create"
        });
        const newAccount = { username, nama, role: "moderator", status: "Aktif", dibuat: new Date().toISOString(), terakhir: "" };
        if (state.demo) {
          state.accounts.push(newAccount);
          renderAccounts();
        } else {
          state.accounts = [...state.accounts, newAccount];
          renderAccounts();
          loadAll(true).catch(() => {});
        }
        toast(`Akun @${username} dibuat. Silakan pindai QR.`);
        await openQrModal(newAccount, qrData);
        return;
      }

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
      syncMethodUI();
      if (isAuthError(err)) logout(true);
    }
  });
}
async function toggleAccount(username) {
  const account = findAccount(username);
  if (!account) return;
  const next = account.status === "Nonaktif" ? "Aktif" : "Nonaktif";
  try {
    if (next === "Nonaktif") {
      qrApi("/api/qr-login/revoke", { mode: state.demo ? "demo" : "live", adminToken: state.token, username }).catch(() => {});
      delete state.qrActive[String(username).toLowerCase()];
    }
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
    qrApi("/api/qr-login/revoke", { mode: state.demo ? "demo" : "live", adminToken: state.token, username }).catch(() => {});
    delete state.qrActive[String(username).toLowerCase()];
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
  const qrBtn = e.target.closest("[data-account-qr]");
  if (qrBtn) { const a = findAccount(qrBtn.dataset.accountQr); if (a) openQrModal(a); return; }
  const reset = e.target.closest("[data-account-reset]");
  if (reset) { const a = findAccount(reset.dataset.accountReset); if (a) openAccountForm(a); return; }
  const toggle = e.target.closest("[data-account-toggle]");
  if (toggle) { toggleAccount(toggle.dataset.accountToggle); return; }
  const del = e.target.closest("[data-account-delete]");
  if (del) deleteAccount(del.dataset.accountDelete);
});
$("#addAccountBtn").onclick = () => openAccountForm(null);

function openAddGuest() {
  if (!isAdmin()) { toast("Hanya administrator yang dapat menambah tamu."); return; }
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
      <div class="field"><label for="agWa">Nomor WhatsApp <small>(opsional)</small></label><input id="agWa" name="wa" inputmode="tel" maxlength="20" placeholder="08xxxxxxxxxx"></div>
      <div class="field"><label for="agNote">Catatan <small>(opsional)</small></label><input id="agNote" name="catatan" maxlength="80" placeholder="cth. teman kantor"></div>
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
      wa: form.wa.value.trim(),
      catatan: form.catatan.value.trim()
    };
    if (!data.nama) return;
    btn.disabled = true;
    btn.innerHTML = "Menyimpan…";
    try {
      if (state.demo) {
        const row = Math.max(0, ...state.guests.map(g => +g.row || 0)) + 1;
        const kode = data.tipe === "prioritas" ? Math.random().toString(36).slice(2, 8).toUpperCase() : "";
        state.guests.push({
          row, nama: data.nama, max: data.max, kode, tipe: data.tipe === "prioritas" ? "Prioritas" : "Umum",
          wa: data.wa, konfirmasi: "Belum", jumlahKonfirmasi: 0,
          catatan: data.catatan, link: demoLink(kode, data.nama)
        });
        state.stats = deriveStats();
        renderAll();
        closeModal();
        toast("Tamu ditambahkan (mode demo).");
      } else {
        const result = await apiPost({ action: "addguest", ...data });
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

/* ---------- tombol global ---------- */
$("#addGuestBtn").onclick = openAddGuest;
$("#refreshBtn").onclick = async () => {
  if (state.demo) { state.stats = deriveStats(); renderAll(); toast("Data demo dimuat ulang."); return; }
  await loadAll();
  toast("Data terbaru dimuat.");
};
$("#logoutBtn").onclick = () => logout(false);

/* ---------- tautan pengajuan moderator ---------- */
function initRequestLink() {
  const adminName = CONFIG.ADMIN_NAME || "Admin";
  let number = String(CONFIG.ADMIN_WA || "").replace(/\D/g, "");
  if (number.startsWith("0")) number = "62" + number.slice(1);
  const text = `Halo ${adminName}, saya ingin mengajukan akun moderator untuk Dashboard Undangan Denayu & Ramiz.\n\nNama lengkap: \nUsername yang diinginkan: \nNomor WhatsApp: \n\nTerima kasih.`;
  const href = number
    ? `https://wa.me/${number}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;
  $("#requestModBtn").href = href;
}

/* ---------- pemindai QR login moderator ---------- */
async function decodeQrFromCanvas(canvas) {
  if ("BarcodeDetector" in window) {
    try {
      const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
      const hits = await detector.detect(canvas);
      if (hits && hits.length && hits[0].rawValue) return hits[0].rawValue;
    } catch (_) {}
  }
  if (typeof window.jsQR === "function") {
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (ctx) {
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = window.jsQR(imgData.data, canvas.width, canvas.height, { inversionAttempts: "dontInvert" });
      if (code && code.data) return code.data;
    }
  }
  return "";
}

function openQrScannerModal() {
  let stream = null;
  let rafId = 0;
  let scanTimerId = 0;
  let busyRedeem = false;
  let facing = "environment";
  const scanCanvas = document.createElement("canvas");

  const stopCamera = () => {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    if (scanTimerId) { clearTimeout(scanTimerId); scanTimerId = 0; }
    if (stream) {
      stream.getTracks().forEach(t => t.stop());
      stream = null;
    }
    const vid = $("#qrVideo");
    if (vid) vid.srcObject = null;
  };

  $("#modalCard").innerHTML = `
    <button class="modal-close" type="button" data-close aria-label="Tutup">${ic("x")}</button>
    <p class="eyebrow">Login Moderator</p>
    <h2>Scan QR dari Admin</h2>
    <p class="modal-sub">Arahkan kamera ke QR Code yang ditampilkan pada dashboard admin, atau pilih gambar QR.</p>
    <div class="qr-scanner-wrap">
      <div class="qr-video-box">
        <video id="qrVideo" class="qr-video" playsinline muted autoplay></video>
        <div class="qr-guide" aria-hidden="true"></div>
        <div class="qr-video-placeholder" id="qrCamStatus">Menyiapkan kamera…</div>
      </div>
      <div class="qr-scanner-tools">
        <button class="btn btn-sm btn-ghost" type="button" id="qrFlipBtn">${ic("camera")} Ganti kamera</button>
        <label class="btn btn-sm btn-ghost" for="qrFileInput">${ic("upload")} Pilih gambar QR</label>
        <input class="qr-file-input" id="qrFileInput" type="file" accept="image/*">
      </div>
      <form class="qr-manual-form" id="qrManualForm">
        <input id="qrManualInput" type="text" placeholder="Atau tempel tautan / kode QR di sini…" autocomplete="off">
        <button class="btn btn-sm" type="submit">Masuk</button>
      </form>
      <p class="form-msg" id="qrScanMsg" role="status"></p>
    </div>`;

  modal.addEventListener("close", stopCamera, { once: true });
  if (!modal.open) modal.showModal();

  const tryRedeem = async (raw, fromCamera) => {
    if (busyRedeem) return;
    const msgEl = $("#qrScanMsg");
    const token = extractQrToken(raw);
    if (!token) {
      if (msgEl) msgEl.textContent = "QR terdeteksi, tetapi bukan QR login moderator.";
      return;
    }
    busyRedeem = true;
    stopCamera();
    if (msgEl) msgEl.textContent = "Memverifikasi QR Code…";
    try {
      await loginWithQr(token);
      if (modal.open) closeModal();
    } catch (err) {
      busyRedeem = false;
      if (msgEl) msgEl.textContent = err.message || "QR Code tidak valid atau sudah kedaluwarsa.";
      if (fromCamera && modal.open) startCamera();
    }
  };

  const scanLoop = async () => {
    const vid = $("#qrVideo");
    if (!vid || !stream || busyRedeem) return;
    if (vid.readyState >= 2 && vid.videoWidth > 0) {
      const targetW = Math.min(640, vid.videoWidth);
      const scale = targetW / vid.videoWidth;
      scanCanvas.width = targetW;
      scanCanvas.height = Math.round(vid.videoHeight * scale);
      const ctx = scanCanvas.getContext("2d", { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(vid, 0, 0, scanCanvas.width, scanCanvas.height);
        const value = await decodeQrFromCanvas(scanCanvas);
        if (value) {
          await tryRedeem(value, true);
          return;
        }
      }
    }
    if (stream && !busyRedeem) {
      scanTimerId = setTimeout(() => {
        rafId = requestAnimationFrame(scanLoop);
      }, 140);
    }
  };

  const startCamera = async () => {
    stopCamera();
    const statusEl = $("#qrCamStatus");
    const vid = $("#qrVideo");
    if (!statusEl || !vid) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      statusEl.textContent = "Kamera tidak didukung di browser ini. Gunakan tombol Pilih gambar QR atau tempel tautan di bawah.";
      return;
    }
    statusEl.hidden = false;
    statusEl.textContent = "Membuka kamera…";
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facing }, width: { ideal: 720 } },
        audio: false
      });
      vid.srcObject = stream;
      await vid.play();
      statusEl.hidden = true;
      scanLoop();
    } catch (_) {
      statusEl.hidden = false;
      statusEl.textContent = "Izin kamera tidak aktif. Gunakan tombol Pilih gambar QR atau tempel tautan di bawah.";
    }
  };

  $("#qrFlipBtn").onclick = () => {
    facing = facing === "environment" ? "user" : "environment";
    startCamera();
  };

  $("#qrFileInput").addEventListener("change", async e => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const msgEl = $("#qrScanMsg");
    msgEl.textContent = "Membaca gambar QR…";
    try {
      const img = new Image();
      const url = URL.createObjectURL(file);
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = url;
      });
      URL.revokeObjectURL(url);
      const maxSide = 960;
      const ratio = Math.min(1, maxSide / Math.max(img.width, img.height));
      scanCanvas.width = Math.max(1, Math.round(img.width * ratio));
      scanCanvas.height = Math.max(1, Math.round(img.height * ratio));
      const ctx = scanCanvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, scanCanvas.width, scanCanvas.height);
      const value = await decodeQrFromCanvas(scanCanvas);
      if (!value) {
        msgEl.textContent = "QR Code tidak ditemukan pada gambar tersebut.";
        return;
      }
      await tryRedeem(value, false);
    } catch (_) {
      msgEl.textContent = "Gagal membaca file gambar QR.";
    }
  });

  $("#qrManualForm").addEventListener("submit", async e => {
    e.preventDefault();
    const raw = $("#qrManualInput").value.trim();
    if (raw) await tryRedeem(raw, false);
  });

  startCamera();
}
$("#scanQrLoginBtn").onclick = openQrScannerModal;

/* ---------- mulai ---------- */
$("#gateForm").addEventListener("submit", e => {
  e.preventDefault();
  const username = $("#loginUser").value.trim();
  const password = $("#loginPass").value;
  if (username && password) login(username, password);
});
function fillDemo(role) {
  $("#loginUser").value = role;
  $("#loginPass").value = role;
  $("#gateMsg").textContent = "";
  $("#gateBtn").focus();
}
$("#fillAdminBtn").onclick = () => fillDemo("admin");
$("#fillModBtn").onclick = () => fillDemo("moderator");

(async () => {
  initRequestLink();
  const params = new URLSearchParams(location.search);
  const qrParam = params.get("qr");
  if (qrParam) {
    history.replaceState(null, "", location.pathname);
  }
  if (!API) {
    $("#demoBox").hidden = false;
    $("#modeBadge").hidden = true;
  } else {
    $("#demoBox").hidden = true;
  }
  if (qrParam) {
    $("#gateMsg").textContent = "Memverifikasi QR login moderator…";
    try {
      await loginWithQr(qrParam);
      return;
    } catch (err) {
      $("#gateMsg").textContent = err.message || "QR Code tidak valid atau sudah kedaluwarsa.";
    }
  }
  if (!API) {
    $("#loginUser").focus();
    return;
  }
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
