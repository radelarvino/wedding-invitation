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
  broadcastQ: "",
  broadcastIndex: 0,
  broadcastSettings: null,
  broadcastSentLog: null,
  auditLocale: "id"
};
let mfaSessionToken = "";
let mfaChallengeToken = "";
let mfaStatus = {
  mfaEnabled: false,
  mfaVerified: false,
  backupCodesRemaining: 0,
  persistence: "in-memory"
};
const isAdmin = () => state.role === "admin";
const isAuthError = err => /sesi berakhir|sesi admin tidak valid|token tidak valid|silakan masuk kembali/i.test((err && err.message) || "");

/* ---------- demo ---------- */
const demoLink = (k, n, max = 1, tipe = "Prioritas") => {
  const url = new URL("index.html", location.href);
  const prio = String(tipe).toLowerCase() !== "umum";
  if (k) url.searchParams.set("k", String(k).trim());
  if (!prio) url.searchParams.set("vip", "0");
  if (n) url.searchParams.set("to", String(n).trim());
  url.searchParams.set("pax", String(Math.max(1, +max || 1)));
  return url.toString();
};
const demoGuests = [
  { row: 2, nama: "Budi Santoso", max: 3, maxPax: 3, kode: "DEMO123", tipe: "Prioritas", wa: "6281234567890", konfirmasi: "Hadir", jumlahKonfirmasi: 3, catatan: "" },
  { row: 3, nama: "Keluarga Hartono", max: 4, maxPax: 4, kode: "HRT889", tipe: "Prioritas", wa: "6281298765432", konfirmasi: "Hadir", jumlahKonfirmasi: 4, catatan: "" },
  { row: 4, nama: "Siti Aminah", max: 2, maxPax: 2, kode: "STA220", tipe: "Prioritas", wa: "", konfirmasi: "Tidak dapat hadir", jumlahKonfirmasi: 0, catatan: "" },
  { row: 5, nama: "Rizky Pratama", max: 2, maxPax: 2, kode: "RZK551", tipe: "Prioritas", wa: "6281355566677", konfirmasi: "Hadir", jumlahKonfirmasi: 2, catatan: "" },
  { row: 6, nama: "Nadia Safitri", max: 1, maxPax: 1, kode: "NAD771", tipe: "Prioritas", wa: "6281199911122", konfirmasi: "Belum", jumlahKonfirmasi: 0, catatan: "" },
  { row: 7, nama: "Keluarga Wijaya", max: 4, maxPax: 4, kode: "WJY332", tipe: "Prioritas", wa: "", konfirmasi: "Belum", jumlahKonfirmasi: 0, catatan: "" },
  { row: 8, nama: "Alya Putri", max: 2, maxPax: 2, kode: "", tipe: "Umum", wa: "", konfirmasi: "Belum", jumlahKonfirmasi: 0, catatan: "" },
  { row: 9, nama: "Fajar Nugroho", max: 1, maxPax: 1, kode: "", tipe: "Umum", wa: "", konfirmasi: "Hadir", jumlahKonfirmasi: 1, catatan: "" }
].map(g => ({ ...g, link: demoLink(g.kode, g.nama, g.max, g.tipe) }));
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
function getBroadcast() {
  return window.AdminMVC && window.AdminMVC.Broadcast ? window.AdminMVC.Broadcast : null;
}
function ensureBroadcastState() {
  const bc = getBroadcast();
  if (!bc) return null;
  if (!state.broadcastSettings) state.broadcastSettings = bc.loadBroadcastSettings();
  if (!state.broadcastSentLog) state.broadcastSentLog = bc.loadSentLog();
  return bc;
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
    const max = Math.max(1, +(g && (g.maxPax > 1 ? g.maxPax : g.max)) || 1);
    const prio = String((g && g.tipe) || "Prioritas").toLowerCase() !== "umum";
    if (!prio && !url.searchParams.has("vip")) url.searchParams.set("vip", "0");
    if (!url.searchParams.has("to") && g && g.nama) url.searchParams.set("to", String(g.nama).trim());
    url.searchParams.set("pax", String(max));
    return url.toString();
  } catch (_) {
    return raw;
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
function exportGuestsCsv() {
  const list = getFilteredGuests();
  if (!list.length) return toast("Tidak ada data tamu untuk diekspor.");
  const headers = ["Nama", "Tipe", "Kode", "Kapasitas", "Status Konfirmasi", "Jumlah Hadir", "WhatsApp", "Catatan", "Link Undangan"];
  const rows = list.map(g => [
    g.nama,
    g.tipe || "Prioritas",
    g.kode || "",
    +g.max || 1,
    g.konfirmasi || "Belum",
    +g.jumlahKonfirmasi || 0,
    g.wa || "",
    g.catatan || "",
    guestLink(g)
  ].map(csvCell).join(","));
  const csv = "\uFEFF" + [headers.map(csvCell).join(","), ...rows].join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `daftar-tamu-denayu-ramiz-${stamp}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast(`${fmtNum(list.length)} data tamu diekspor ke CSV.`);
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
function syncMfaButtonUI() {
  const btn = $("#mfaBtn");
  const label = $("#mfaBtnLabel");
  if (!btn || !label) return;
  btn.hidden = !state.role;
  btn.classList.toggle("is-on", Boolean(mfaStatus.mfaEnabled));
  const methodLabel = mfaStatus.mfaMethod === "email" ? "Gmail" : "TOTP";
  label.textContent = mfaStatus.mfaEnabled ? `MFA ${methodLabel}` : "Atur MFA";
  btn.title = mfaStatus.mfaEnabled
    ? `Verifikasi 2 langkah (${mfaStatus.mfaMethod === "email" ? "OTP Gmail" : "Authenticator"}) aktif.`
    : "Aktifkan verifikasi 2 langkah (OTP Gmail atau Authenticator).";
}
let mfaResendTimer = null;
function startResendCooldown(btn, seconds, baseLabel = "Kirim ulang OTP ke Gmail") {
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
async function mfaApi(path, { method = "GET", body, token } = {}) {
  const bearer = token || mfaSessionToken || mfaChallengeToken;
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (bearer) headers.Authorization = `Bearer ${bearer}`;
  let res;
  try {
    res = await fetch(path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: "no-store"
    });
  } catch (_) {
    throw new Error("Tidak dapat menghubungi server MFA. Periksa koneksi internet Anda.");
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || !json || json.ok === false) {
    if (json && json.error) {
      throw new Error(json.error);
    }
    if (res.status === 404 || res.status === 405) {
      throw new Error(`Endpoint MFA belum aktif di hosting ini (HTTP ${res.status}). Deploy ulang dengan folder api/ atau jalankan melalui server Node.js.`);
    }
    throw new Error(`Permintaan keamanan MFA gagal (HTTP ${res.status}).`);
  }
  return json.data || {};
}
async function requestMfaChallenge({ username, scriptToken, demoMode }) {
  const data = await mfaApi("/api/mfa/challenge", {
    method: "POST",
    body: { username, scriptToken: scriptToken || "", demoMode: Boolean(demoMode) }
  });
  if (data.requiresMfa) {
    mfaChallengeToken = data.challengeToken || "";
    mfaSessionToken = "";
    const isEmail = data.mfaMethod === "email";
    mfaStatus = {
      mfaEnabled: true,
      mfaMethod: data.mfaMethod || "totp",
      maskedEmail: data.maskedEmail || "",
      emailConfigured: Boolean(data.emailConfigured),
      mfaVerified: false,
      backupCodesRemaining: 0,
      persistence: "in-memory"
    };
    $("#gate").hidden = false;
    $("#app").hidden = true;
    $("#gateForm").hidden = true;
    $("#mfaGateForm").hidden = false;
    const titleEl = $("#mfaGateTitle");
    const descEl = $("#mfaGateDesc");
    const resendBtn = $("#mfaResendBtn");
    if (titleEl) titleEl.textContent = isEmail ? "Verifikasi OTP Gmail" : "Verifikasi 2 Langkah (MFA)";
    if (descEl) {
      descEl.textContent = isEmail
        ? (data.otpSent
            ? `Kode OTP 6 digit telah dikirim ke ${data.maskedEmail || "email Anda"}. Cek Inbox/Spam (berlaku 5 menit).`
            : (data.otpError || `Masukkan kode OTP 6 digit untuk ${data.maskedEmail || "email Anda"} atau kode cadangan.`))
        : "Masukkan kode 6 digit dari aplikasi Authenticator atau salah satu kode cadangan Anda.";
    }
    if (resendBtn) {
      resendBtn.hidden = !isEmail;
      if (isEmail) {
        if (data.retryAfterSec > 0) startResendCooldown(resendBtn, data.retryAfterSec);
        else startResendCooldown(resendBtn, 0);
      }
    }
    $("#mfaGateMsg").textContent = !data.otpSent && data.otpError ? data.otpError : "";
    $("#mfaCodeInput").value = "";
    $("#mfaGateBtn").disabled = false;
    $("#mfaGateBtn").textContent = "Verifikasi & masuk";
    setTimeout(() => $("#mfaCodeInput").focus(), 40);
    return { requiresMfa: true };
  }
  mfaChallengeToken = "";
  mfaSessionToken = data.sessionToken || "";
  mfaStatus = {
    mfaEnabled: Boolean(data.mfaEnabled),
    mfaMethod: data.mfaMethod || null,
    maskedEmail: data.maskedEmail || "",
    emailConfigured: Boolean(data.emailConfigured),
    mfaVerified: false,
    backupCodesRemaining: +data.backupCodesRemaining || 0,
    persistence: "in-memory"
  };
  syncMfaButtonUI();
  return { requiresMfa: false };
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
    const user = data.user || {};
    state.token = data.token || "";
    state.username = user.username || username;
    state.name = user.name || username;
    state.role = user.role === "admin" ? "admin" : "moderator";
    state.demo = false;
    saveSession();
    const challenge = await requestMfaChallenge({
      username: state.username,
      scriptToken: state.token,
      demoMode: false
    });
    if (challenge.requiresMfa) {
      btn.disabled = false;
      btn.textContent = "Masuk dashboard";
      return;
    }
    await enterApp();
  } catch (err) {
    state.token = "";
    mfaSessionToken = "";
    mfaChallengeToken = "";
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
  syncMfaButtonUI();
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
  mfaSessionToken = "";
  mfaChallengeToken = "";
  mfaStatus = { mfaEnabled: false, mfaVerified: false, backupCodesRemaining: 0, persistence: "in-memory" };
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
  if ($("#mfaBtn")) $("#mfaBtn").hidden = true;
  if ($("#mfaGateForm")) $("#mfaGateForm").hidden = true;
  $("#gateForm").hidden = false;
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
  try {
    const challenge = await requestMfaChallenge({
      username: state.username,
      scriptToken: "",
      demoMode: true
    });
    if (challenge.requiresMfa) return;
  } catch (err) {
    toast(err.message || "Gagal memeriksa status MFA server.");
  }
  await enterApp();
  toast(`Mode demo ${role === "admin" ? "admin" : "moderator"} aktif. Data hanya tersimpan selama halaman terbuka.`);
}

/* ---------- render ---------- */
function renderAll() {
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
  $("#guestList").innerHTML = list.map(g => {
    const isSelected = admin && state.selectedGuestRows.has(String(g.row));
    if (window.AdminMVC && typeof window.AdminMVC.renderAdminGuestCardHTML === "function") {
      return window.AdminMVC.renderAdminGuestCardHTML(g, { admin, selected: isSelected, waHref, fmtNum });
    }
    const confirmClass = g.konfirmasi === "Hadir" ? "ok" : g.konfirmasi === "Tidak dapat hadir" ? "no" : "wait";
    const confirmLabel = g.konfirmasi === "Hadir" ? "Hadir" : g.konfirmasi === "Tidak dapat hadir" ? "Berhalangan" : "Belum konfirmasi";
    const countValue = g.jumlahKonfirmasi ? fmtNum(g.jumlahKonfirmasi) + " orang" : "—";
    return `<article class="guest-card${isSelected ? " is-selected" : ""}" data-row="${g.row}">
      <div class="guest-top">
        ${admin ? `<label class="guest-select-wrap" title="Pilih peserta (Shift+Klik untuk rentang)">
          <input class="guest-select-cb" type="checkbox" data-guest-select="${esc(g.row)}" aria-label="Pilih peserta ${esc(g.nama)}"${isSelected ? " checked" : ""}>
        </label>` : ""}
        <span class="guest-avatar">${esc((g.nama || "?").charAt(0).toUpperCase())}</span>
        <div class="guest-id">
          <b>${esc(g.nama)}</b>
          <small>${esc(g.tipe || "Prioritas")}${g.kode ? ` · <span class="code">${esc(g.kode)}</span>` : ""}</small>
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
  const auditMod = getAudit();
  if (!panel || !auditMod) return;
  const audit = auditMod.computeDatabaseAudit(state.guests, state.wishes);
  panel.innerHTML = auditMod.renderAuditPanelHTML({
    audit,
    formulaLocale: state.auditLocale || "id",
    fmtNum
  });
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
  return state.guests.filter(g => {
    const sent = !!state.broadcastSentLog[bc.getGuestKey(g)];
    const hasWa = !!bc.normalizeWaNumber(g.wa);
    if (f === "selected" && !state.selectedGuestRows.has(String(g.row))) return false;
    if (f === "pending" && sent) return false;
    if (f === "sent" && !sent) return false;
    if (f === "with-wa" && !hasWa) return false;
    if (f === "no-wa" && hasWa) return false;
    if (!q) return true;
    return [g.nama, g.kode, g.wa, g.catatan].some(v => String(v || "").toLowerCase().includes(q));
  });
}

function renderBroadcast() {
  const panel = $("#panel-broadcast");
  if (!panel) return;
  const bc = ensureBroadcastState();
  if (!bc) return;
  const queue = getBroadcastQueue();
  if (state.broadcastIndex >= queue.length) state.broadcastIndex = Math.max(0, queue.length - 1);
  panel.innerHTML = bc.renderBroadcastPanelHTML({
    allGuests: state.guests,
    queue,
    selectedCount: state.selectedGuestRows.size,
    filter: state.broadcastFilter,
    search: state.broadcastQ,
    activeIndex: state.broadcastIndex,
    settings: state.broadcastSettings,
    sentLog: state.broadcastSentLog,
    fmtNum
  });
}

function exportBroadcastCsv() {
  const bc = ensureBroadcastState();
  if (!bc) return;
  const list = getBroadcastQueue();
  const targets = list.length ? list : state.guests;
  if (!targets.length) return toast("Belum ada data tamu untuk diekspor.");
  const csv = bc.buildBroadcastCsv(targets, state.broadcastSettings, state.broadcastSentLog);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `broadcast-undangan-denayu-ramiz-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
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
  const queue = getBroadcastQueue();
  const guest = queue[Math.max(0, Math.min(state.broadcastIndex, queue.length - 1))];
  if (!guest) return;
  const isEmail = state.broadcastSettings.channel === "email";
  const msg = bc.formatInvitationMessage(guest, state.broadcastSettings);
  const preview = $("#panel-broadcast .bc-preview-text");
  if (preview) preview.textContent = msg;
  const count = $("#panel-broadcast .bc-preview-head span:last-child");
  if (count) count.textContent = `${msg.length} karakter`;
  if (isEmail) {
    const subjEl = $("#panel-broadcast .bc-subject-preview");
    if (subjEl) subjEl.textContent = bc.formatInvitationSubject(guest, state.broadcastSettings);
  }
  const sendLink = $("#panel-broadcast [data-bc-send-next]");
  if (sendLink) {
    sendLink.href = isEmail ? bc.buildMailtoHref(guest, state.broadcastSettings) : bc.buildWaHref(guest, msg);
  }
  $$("#panel-broadcast [data-bc-mark-click]").forEach(el => {
    const g = findGuestByRow(el.dataset.bcMarkClick);
    if (g) el.href = isEmail ? bc.buildMailtoHref(g, state.broadcastSettings) : bc.buildWaHref(g, state.broadcastSettings);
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
      const field = ed === "email" ? "emailBody" : ed === "general" ? "general" : "priority";
      state.broadcastSettings[field] = e.target.value;
      state.broadcastSettings.preset = "custom";
      bc.saveBroadcastSettings(state.broadcastSettings);
      $$("#panel-broadcast [data-bc-preset]").forEach(c => c.classList.remove("on"));
      syncBroadcastPreviewOnly();
      return;
    }
    if (e.target.id === "bcEmailSubjectInput") {
      state.broadcastSettings.emailSubject = e.target.value;
      state.broadcastSettings.preset = "custom";
      bc.saveBroadcastSettings(state.broadcastSettings);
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

    const filterBtn = e.target.closest("[data-bc-filter]");
    if (filterBtn) {
      state.broadcastFilter = filterBtn.dataset.bcFilter;
      state.broadcastIndex = 0;
      renderBroadcast();
      return;
    }

    const presetBtn = e.target.closest("[data-bc-preset]");
    if (presetBtn) {
      const p = bc.TEMPLATE_PRESETS[presetBtn.dataset.bcPreset];
      if (!p) return;
      if (p.channel === "email") {
        state.broadcastSettings = {
          ...state.broadcastSettings,
          preset: p.id,
          channel: "email",
          activeEditor: "email",
          emailSubject: p.subject,
          emailBody: p.body
        };
      } else {
        const nextEditor = state.broadcastSettings.activeEditor === "general" ? "general" : "priority";
        state.broadcastSettings = {
          ...state.broadcastSettings,
          preset: p.id,
          channel: "whatsapp",
          activeEditor: nextEditor,
          priority: p.priority,
          general: p.general
        };
      }
      bc.saveBroadcastSettings(state.broadcastSettings);
      renderBroadcast();
      toast(`Template "${p.label}" diterapkan.`);
      return;
    }

    const editorTab = e.target.closest("[data-bc-editor]");
    if (editorTab) {
      const ed = editorTab.dataset.bcEditor;
      state.broadcastSettings.activeEditor = ["priority", "general", "email"].includes(ed) ? ed : "priority";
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
      const field = ed === "email" ? "emailBody" : ed === "general" ? "general" : "priority";
      state.broadcastSettings[field] = ta.value;
      state.broadcastSettings.preset = "custom";
      bc.saveBroadcastSettings(state.broadcastSettings);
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
      const ok = await copyText(bc.formatInvitationSubject(g, state.broadcastSettings));
      toast(ok ? `Subjek email untuk ${g.nama} tersalin.` : "Gagal menyalin subjek.");
      return;
    }

    const copyMsg = e.target.closest("[data-bc-copy-msg]");
    if (copyMsg) {
      const g = findGuestByRow(copyMsg.dataset.bcCopyMsg);
      if (!g) return;
      const ok = await copyText(bc.formatInvitationMessage(g, state.broadcastSettings));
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
        `=== ${g.nama}${g.wa ? ` (+${bc.normalizeWaNumber(g.wa)})` : ""} ===\n${bc.formatInvitationMessage(g, state.broadcastSettings)}`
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

    if (e.target.closest("[data-bc-export-csv]")) {
      exportBroadcastCsv();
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
modal.addEventListener("close", () => { $("#modalCard").innerHTML = ""; });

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
    <p class="modal-sub">${reset ? "Buat password baru untuk akun moderator ini." : "Akun moderator dapat melihat data tamu dan memantau ucapan, tetapi tidak dapat menambah tamu atau mengelola akun."}</p>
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
    data.maxPax = data.max;
    if (!data.nama) return;
    btn.disabled = true;
    btn.innerHTML = "Menyimpan…";
    try {
      if (state.demo) {
        const row = Math.max(0, ...state.guests.map(g => +g.row || 0)) + 1;
        const kode = data.tipe === "prioritas" ? Math.random().toString(36).slice(2, 8).toUpperCase() : "";
        const tipeLabel = data.tipe === "prioritas" ? "Prioritas" : "Umum";
        state.guests.push({
          row, nama: data.nama, max: data.max, maxPax: data.max, kode, tipe: tipeLabel,
          wa: data.wa, konfirmasi: "Belum", jumlahKonfirmasi: 0,
          catatan: data.catatan, link: demoLink(kode, data.nama, data.max, tipeLabel)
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
if ($("#exportCsvBtn")) $("#exportCsvBtn").onclick = exportGuestsCsv;
$("#refreshBtn").onclick = async () => {
  if (state.demo) { state.stats = deriveStats(); renderAll(); toast("Data demo dimuat ulang."); return; }
  await loadAll();
  toast("Data terbaru dimuat.");
};
$("#logoutBtn").onclick = () => logout(false);

/* ---------- keamanan / MFA modal (Gmail OTP & TOTP) ---------- */
function renderBackupCodesHTML(codes, methodText) {
  const codesText = (codes || []).join("\n");
  return `
    <div class="audit-ok-box">${ic("check")} ${esc(methodText)} Simpan 8 kode cadangan sekali pakai ini sekarang (hanya tampil satu kali).</div>
    <div class="mfa-backup-grid">
      ${(codes || []).map(c => `<div class="mfa-backup-code">${esc(c)}</div>`).join("")}
    </div>
    <div class="modal-actions">
      <button class="btn btn-ghost btn-sm" type="button" data-bc-copy-raw="${esc(codesText)}">${ic("copy")} Salin semua kode</button>
      <button class="btn btn-sm" type="button" data-close>Selesai</button>
    </div>`;
}

async function openMfaModal() {
  if (!mfaSessionToken) {
    return toast("Sesi keamanan server belum tersedia. Silakan login ulang.");
  }
  $("#modalCard").innerHTML = `
    <button class="modal-close" type="button" data-close aria-label="Tutup">${ic("x")}</button>
    <p class="eyebrow">Keamanan Dashboard</p>
    <h2>Verifikasi 2 Langkah (MFA)</h2>
    <p class="modal-sub">Memuat status keamanan akun…</p>`;
  modal.showModal();

  let status;
  try {
    status = await mfaApi("/api/mfa/status");
    mfaStatus = status;
    syncMfaButtonUI();
  } catch (err) {
    $("#modalCard").innerHTML = `
      <button class="modal-close" type="button" data-close aria-label="Tutup">${ic("x")}</button>
      <p class="eyebrow">Keamanan Dashboard</p>
      <h2>Verifikasi 2 Langkah (MFA)</h2>
      <div class="bc-warn">${esc(err.message || "Gagal memuat status MFA.")}</div>
      <div class="modal-actions"><button class="btn" type="button" data-close>Tutup</button></div>`;
    return;
  }

  const roleLabel = status.role === "administrator" ? "Administrator" : "Moderator";
  const isEmailActive = status.mfaEnabled && status.mfaMethod === "email";

  $("#modalCard").innerHTML = `
    <button class="modal-close" type="button" data-close aria-label="Tutup">${ic("x")}</button>
    <p class="eyebrow">Keamanan Dashboard</p>
    <h2>Verifikasi 2 Langkah (MFA)</h2>
    <p class="modal-sub">Pilih menerima kode OTP 6 digit langsung ke <b>Gmail</b> atau melalui aplikasi Authenticator (TOTP).</p>

    <div class="mfa-status-card">
      <div>
        <b>${esc(status.username)} · ${esc(roleLabel)}</b>
        <small>${status.mfaEnabled
          ? (isEmailActive
              ? `OTP Gmail (${esc(status.maskedEmail || "-")}) · Sisa kode cadangan: ${esc(status.backupCodesRemaining)}`
              : `Aplikasi Authenticator (TOTP) · Sisa kode cadangan: ${esc(status.backupCodesRemaining)}`)
          : "Disarankan aktif untuk seluruh akun Administrator & Moderator."}</small>
      </div>
      <span class="pill ${status.mfaEnabled ? "ok" : "wait"}">${status.mfaEnabled ? (isEmailActive ? "Gmail OTP Aktif" : "TOTP Aktif") : "Belum Aktif"}</span>
    </div>

    <div id="mfaModalBody">
      ${status.mfaEnabled ? `
        <form id="mfaDisableForm" class="modal-form">
          <div class="field">
            <label for="mfaDisableCode">${isEmailActive ? "Masukkan OTP Gmail atau kode cadangan untuk menonaktifkan MFA" : "Masukkan kode OTP Authenticator atau kode cadangan untuk menonaktifkan MFA"}</label>
            <input id="mfaDisableCode" type="text" maxlength="16" placeholder="cth. 123456 atau XXXX-XXXX" required>
          </div>
          <div class="modal-actions" style="justify-content:space-between">
            <div style="display:flex;flex-wrap:wrap;gap:0.45rem">
              ${isEmailActive ? `<button class="btn btn-ghost btn-sm" type="button" id="mfaSendDisableOtpBtn">${ic("mail")} Kirim OTP ke Gmail</button>` : ""}
              <button class="btn btn-danger btn-sm" type="submit" id="mfaDisableBtn">Nonaktifkan MFA</button>
            </div>
            <button class="btn btn-ghost btn-sm" type="button" data-close>Tutup</button>
          </div>
          <p class="form-msg" id="mfaDisableMsg" role="status"></p>
        </form>
      ` : `
        ${!status.emailConfigured ? `
          <div class="bc-warn" style="margin-bottom:0.75rem">
            <b>GMAIL_USER &amp; GMAIL_APP_PASSWORD belum diisi di server.</b> Tambahkan kedua variabel tersebut di Environment Variables Vercel/server agar kode OTP bisa terkirim ke Gmail. Sementara itu Anda tetap dapat memakai Authenticator (TOTP).
          </div>` : ""}
        <form id="mfaEmailSetupForm" class="modal-form" style="margin-bottom:0.9rem">
          <div class="field">
            <label for="mfaEmailAddress">Alamat Gmail penerima OTP</label>
            <input id="mfaEmailAddress" type="email" inputmode="email" maxlength="120" placeholder="cth. namakamu@gmail.com" required>
          </div>
          <div class="modal-actions" style="justify-content:flex-start;margin-top:0.2rem">
            <button class="btn" type="submit" id="mfaStartEmailBtn">${ic("mail")} Kirim OTP ke Gmail</button>
            <button class="btn btn-ghost" type="button" id="mfaStartSetupBtn">${ic("shield")} Pakai Authenticator (QR)</button>
          </div>
          <p class="form-msg" id="mfaSetupMsg" role="status"></p>
        </form>
        <p class="bc-tpl-note" style="margin-top:0">Catatan: gunakan <b>App Password 16 digit</b> dari Akun Google (bukan password Gmail biasa). Pada environment container sementara/serverless, status MFA tersimpan di memori (terreset saat cold start/restart).</p>
      `}
    </div>`;

  const emailForm = $("#mfaEmailSetupForm");
  if (emailForm) {
    emailForm.onsubmit = async ev => {
      ev.preventDefault();
      const email = $("#mfaEmailAddress").value.trim();
      const emailBtn = $("#mfaStartEmailBtn");
      const msgEl = $("#mfaSetupMsg");
      emailBtn.disabled = true;
      emailBtn.textContent = "Mengirim OTP…";
      msgEl.textContent = "";
      try {
        const res = await mfaApi("/api/mfa/email/setup", {
          method: "POST",
          body: { email }
        });
        $("#mfaModalBody").innerHTML = `
          <div class="audit-ok-box" style="margin-bottom:0.8rem">${ic("mail")} Kode OTP 6 digit telah dikirim ke <b>${esc(res.maskedEmail)}</b> (cek Inbox/Spam, berlaku 5 menit).</div>
          <form id="mfaEmailConfirmForm" class="modal-form">
            <div class="field">
              <label for="mfaEmailOtpInput">Masukkan 6 digit kode OTP dari Gmail</label>
              <input id="mfaEmailOtpInput" type="text" inputmode="numeric" maxlength="6" pattern="\\d{6}" placeholder="123456" required>
            </div>
            <div class="modal-actions" style="justify-content:space-between">
              <button class="btn btn-ghost btn-sm" type="button" id="mfaEmailResendSetupBtn">${ic("mail")} Kirim ulang</button>
              <button class="btn" type="submit" id="mfaEmailConfirmBtn">${ic("check")} Konfirmasi &amp; Aktifkan</button>
            </div>
            <p class="form-msg" id="mfaEmailConfirmMsg" role="status"></p>
          </form>`;
        $("#mfaEmailOtpInput").focus();
        startResendCooldown($("#mfaEmailResendSetupBtn"), res.retryAfterSec || 60, "Kirim ulang");
        $("#mfaEmailResendSetupBtn").onclick = async () => {
          const rBtn = $("#mfaEmailResendSetupBtn");
          const cMsg = $("#mfaEmailConfirmMsg");
          rBtn.disabled = true;
          cMsg.textContent = "";
          try {
            const again = await mfaApi("/api/mfa/email/send", { method: "POST" });
            startResendCooldown(rBtn, again.retryAfterSec || 60, "Kirim ulang");
            toast(`OTP baru dikirim ke ${again.maskedEmail}.`);
          } catch (err) {
            cMsg.textContent = err.message || "Gagal mengirim ulang OTP.";
            rBtn.disabled = false;
          }
        };
        $("#mfaEmailConfirmForm").onsubmit = async ev2 => {
          ev2.preventDefault();
          const cBtn = $("#mfaEmailConfirmBtn");
          const cMsg = $("#mfaEmailConfirmMsg");
          cBtn.disabled = true;
          cBtn.textContent = "Memverifikasi…";
          cMsg.textContent = "";
          try {
            const confirmed = await mfaApi("/api/mfa/email/confirm", {
              method: "POST",
              body: { code: $("#mfaEmailOtpInput").value.trim() }
            });
            mfaSessionToken = confirmed.sessionToken || mfaSessionToken;
            mfaStatus = {
              mfaEnabled: true,
              mfaMethod: "email",
              maskedEmail: confirmed.maskedEmail || res.maskedEmail,
              emailConfigured: true,
              mfaVerified: true,
              backupCodesRemaining: +confirmed.backupCodesRemaining || 0,
              persistence: "in-memory"
            };
            syncMfaButtonUI();
            $("#mfaModalBody").innerHTML = renderBackupCodesHTML(
              confirmed.backupCodes,
              "MFA OTP Gmail berhasil diaktifkan!"
            );
            toast("MFA OTP Gmail aktif.");
          } catch (err) {
            cMsg.textContent = err.message || "Kode OTP tidak cocok.";
            cBtn.disabled = false;
            cBtn.innerHTML = `${ic("check")} Konfirmasi &amp; Aktifkan`;
          }
        };
      } catch (err) {
        msgEl.textContent = err.message || "Gagal mengirim kode OTP ke Gmail.";
        emailBtn.disabled = false;
        emailBtn.innerHTML = `${ic("mail")} Kirim OTP ke Gmail`;
      }
    };
  }

  const startBtn = $("#mfaStartSetupBtn");
  if (startBtn) {
    startBtn.onclick = async () => {
      startBtn.disabled = true;
      startBtn.textContent = "Menyiapkan QR…";
      try {
        const setup = await mfaApi("/api/mfa/setup", { method: "POST" });
        $("#mfaModalBody").innerHTML = `
          <div class="mfa-qr-box">
            <img src="${esc(setup.qrDataUrl)}" alt="QR Code Authenticator MFA">
            <div class="mfa-manual-key">
              <span>Kunci manual:</span>
              <code>${esc(setup.manualKey)}</code>
              <button class="btn btn-sm btn-ghost" type="button" data-bc-copy-raw="${esc(setup.manualKey)}">${ic("copy")} Salin</button>
            </div>
          </div>
          <form id="mfaConfirmForm" class="modal-form">
            <div class="field">
              <label for="mfaConfirmCode">Masukkan 6 digit kode dari aplikasi Authenticator</label>
              <input id="mfaConfirmCode" type="text" inputmode="numeric" maxlength="6" pattern="\\d{6}" placeholder="123456" required>
            </div>
            <button class="btn" type="submit" id="mfaConfirmBtn">${ic("check")} Konfirmasi &amp; Aktifkan MFA</button>
            <p class="form-msg" id="mfaConfirmMsg" role="status"></p>
          </form>`;
        $("#mfaConfirmCode").focus();
        $("#mfaConfirmForm").onsubmit = async ev => {
          ev.preventDefault();
          const cBtn = $("#mfaConfirmBtn");
          const cMsg = $("#mfaConfirmMsg");
          cBtn.disabled = true;
          cBtn.textContent = "Memverifikasi…";
          cMsg.textContent = "";
          try {
            const res = await mfaApi("/api/mfa/confirm", {
              method: "POST",
              body: { code: $("#mfaConfirmCode").value.trim() }
            });
            mfaSessionToken = res.sessionToken || mfaSessionToken;
            mfaStatus = {
              mfaEnabled: true,
              mfaMethod: "totp",
              maskedEmail: "",
              emailConfigured: status.emailConfigured,
              mfaVerified: true,
              backupCodesRemaining: +res.backupCodesRemaining || 0,
              persistence: "in-memory"
            };
            syncMfaButtonUI();
            $("#mfaModalBody").innerHTML = renderBackupCodesHTML(
              res.backupCodes,
              "MFA Authenticator berhasil diaktifkan!"
            );
            toast("MFA berhasil diaktifkan.");
          } catch (err) {
            cMsg.textContent = err.message || "Kode OTP tidak cocok.";
            cBtn.disabled = false;
            cBtn.innerHTML = `${ic("check")} Konfirmasi &amp; Aktifkan MFA`;
          }
        };
      } catch (err) {
        $("#mfaSetupMsg").textContent = err.message || "Gagal membuat QR Code MFA.";
        startBtn.disabled = false;
        startBtn.innerHTML = `${ic("shield")} Pakai Authenticator (QR)`;
      }
    };
  }

  const sendDisableBtn = $("#mfaSendDisableOtpBtn");
  if (sendDisableBtn) {
    sendDisableBtn.onclick = async () => {
      const dMsg = $("#mfaDisableMsg");
      sendDisableBtn.disabled = true;
      dMsg.textContent = "";
      try {
        const res = await mfaApi("/api/mfa/email/send", { method: "POST" });
        startResendCooldown(sendDisableBtn, res.retryAfterSec || 60, "Kirim OTP ke Gmail");
        toast(`OTP dikirim ke ${res.maskedEmail}.`);
      } catch (err) {
        dMsg.textContent = err.message || "Gagal mengirim OTP.";
        sendDisableBtn.disabled = false;
      }
    };
  }

  const disableForm = $("#mfaDisableForm");
  if (disableForm) {
    disableForm.onsubmit = async ev => {
      ev.preventDefault();
      const dBtn = $("#mfaDisableBtn");
      const dMsg = $("#mfaDisableMsg");
      dBtn.disabled = true;
      dBtn.textContent = "Memproses…";
      dMsg.textContent = "";
      try {
        await mfaApi("/api/mfa/disable", {
          method: "POST",
          body: { code: $("#mfaDisableCode").value.trim() }
        });
        mfaStatus = {
          mfaEnabled: false,
          mfaMethod: null,
          maskedEmail: "",
          emailConfigured: status.emailConfigured,
          mfaVerified: false,
          backupCodesRemaining: 0,
          persistence: "in-memory"
        };
        syncMfaButtonUI();
        closeModal();
        toast("MFA berhasil dinonaktifkan.");
      } catch (err) {
        dMsg.textContent = err.message || "Gagal menonaktifkan MFA.";
        dBtn.disabled = false;
        dBtn.textContent = "Nonaktifkan MFA";
      }
    };
  }
}
if ($("#mfaBtn")) $("#mfaBtn").onclick = openMfaModal;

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

/* ---------- mulai ---------- */
$("#gateForm").addEventListener("submit", e => {
  e.preventDefault();
  const username = $("#loginUser").value.trim();
  const password = $("#loginPass").value;
  if (username && password) login(username, password);
});
if ($("#mfaResendBtn")) {
  $("#mfaResendBtn").onclick = async () => {
    const btn = $("#mfaResendBtn");
    const msg = $("#mfaGateMsg");
    if (!mfaChallengeToken) return;
    btn.disabled = true;
    msg.textContent = "";
    try {
      const res = await mfaApi("/api/mfa/email/send", {
        method: "POST",
        token: mfaChallengeToken
      });
      startResendCooldown(btn, res.retryAfterSec || 60);
      msg.textContent = `Kode OTP baru telah dikirim ke ${res.maskedEmail || "email Anda"}.`;
    } catch (err) {
      msg.textContent = err.message || "Gagal mengirim ulang kode OTP.";
      btn.disabled = false;
    }
  };
}
if ($("#mfaGateForm")) {
  $("#mfaGateForm").addEventListener("submit", async e => {
    e.preventDefault();
    const code = $("#mfaCodeInput").value.trim();
    const btn = $("#mfaGateBtn");
    const msg = $("#mfaGateMsg");
    if (!code || !mfaChallengeToken) return;
    btn.disabled = true;
    btn.textContent = "Memverifikasi…";
    msg.textContent = "";
    try {
      const data = await mfaApi("/api/mfa/verify", {
        method: "POST",
        token: mfaChallengeToken,
        body: { code }
      });
      clearInterval(mfaResendTimer);
      mfaChallengeToken = "";
      mfaSessionToken = data.sessionToken || "";
      mfaStatus = {
        ...mfaStatus,
        mfaEnabled: true,
        mfaVerified: true,
        backupCodesRemaining: +data.backupCodesRemaining || 0,
        persistence: "in-memory"
      };
      $("#mfaGateForm").hidden = true;
      $("#gateForm").hidden = false;
      if ($("#mfaResendBtn")) $("#mfaResendBtn").hidden = true;
      await enterApp();
      if (data.method === "backup_code") {
        toast(`Masuk dengan kode cadangan. Sisa kode cadangan: ${mfaStatus.backupCodesRemaining}.`);
      }
    } catch (err) {
      msg.textContent = err.message || "Kode OTP atau kode cadangan tidak valid.";
      btn.disabled = false;
      btn.textContent = "Verifikasi & masuk";
      $("#mfaCodeInput").focus();
    }
  });
}
if ($("#mfaGateCancel")) {
  $("#mfaGateCancel").onclick = () => {
    clearInterval(mfaResendTimer);
    logout(false);
  };
}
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
    try {
      const challenge = await requestMfaChallenge({
        username: state.username,
        scriptToken: state.token,
        demoMode: false
      });
      if (!challenge.requiresMfa) await enterApp();
    } catch (err) {
      clearSession();
      state.token = "";
      $("#gateMsg").textContent = err.message || "Sesi berakhir. Silakan masuk kembali.";
      $("#loginUser").focus();
    }
  } else {
    $("#loginUser").focus();
  }
})();
