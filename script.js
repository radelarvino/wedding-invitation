/* =====================================================================
   DATA UNDANGAN — ubah bagian ini sesuai kebutuhan
   ===================================================================== */
/* ====== 1. CONSTANTS & CONFIGURATION ====== */
const C = {
  SCRIPT_URL: "",                    // opsional; lebih mudah diisi di config.js
  music: "",                        // kosong = pakai src pada <audio id="bgm">
  musicVolume: 0.65,                // 0 - 1
  generalMax: 1,                    // max tamu default untuk select jumlah
  bgImage: "assets/prewed.webp",    // foto prewedding sebagai latar lembut halaman
  cover: ["assets/prewed.webp"],    // foto prewedding pada layar sampul
  couple: [
    {
      full: "Denayu Tiara Annisa Faisal",
      nick: "Denayu",
      role: "The Bride",
      parents: "Putri Pertama dari Bapak R. Ikhsan Nurfaisal & Ibu Firda Meutia",
      photo: "public/assets/aistudio/denayu-portrait-v3.webp",
      photoPos: "50% 18%"
    },
    {
      full: "Ramiz Qudamah",
      nick: "Ramiz",
      role: "The Groom",
      parents: "Putra Pertama dari Bapak Alm. Andi Munadi & Ibu Huswatun Hasanah",
      photo: "public/assets/aistudio/Denayu__5__0efcf5ad.png",
      photoPos: "50% 18%"
    }
  ],
  motive: "Kami percaya pernikahan adalah ibadah terpanjang: belajar saling menjaga, bertumbuh bersama, dan pulang ke tempat yang sama.",
  story: [
    { date: "2024", t: "How It Started", d: "It all began with a simple hello, a few conversations, and a connection neither of us expected. And just like that, our journey together began." },
    { date: "2025", t: "Growing Together", d: "Through good days, tough days, and a few silly arguments, we learned, grew, and kept choosing each other." },
    { date: "2026", t: "The Beginning of Forever", d: "After all the ups and downs, we've found our forever in each other. Here's to a lifetime of love, growth, and figuring it all out together." }
  ],
  events: [
    {
      type: "akad",
      name: "Akad Nikah",
      label: "Senin, 11 Januari 2027",
      time: "10.30 – 11.30 WIB",
      start: "2027-01-11T10:30:00+07:00",
      end: "2027-01-11T11:30:00+07:00",
      location: "KUA Tebet, Jl. Tebet Barat Dalam Raya No.6B, RT.13/RW.2, Tebet Barat, Kec. Tebet, Kota Jakarta Selatan, DKI Jakarta 12810",
      photo: "assets/prewed-640.webp"
    },
    {
      type: "tasyakuran",
      name: "Tasyakuran",
      label: "Senin, 11 Januari 2027",
      time: "12.00 – 14.30 WIB",
      start: "2027-01-11T12:00:00+07:00",
      end: "2027-01-11T14:30:00+07:00",
      location: "Roemah Kraton, Jl. Tebet Barat Dalam Raya No.34, RT.14/RW.3, Tebet Barat, Kec. Tebet, Kota Jakarta Selatan, DKI Jakarta 12810",
      photo: "assets/dummy-prewed-wide.webp"
    }
  ],
  venueName: "Roemah Kraton",
  venueShort: "Roemah Kraton, Tebet, Jakarta Selatan",
  venue: "Jl. Tebet Barat Dalam Raya No.34, RT.14/RW.3, Tebet Barat, Kec. Tebet, Kota Jakarta Selatan, DKI Jakarta 12810",
  venuePhoto: "",                    // opsional: foto asli gedung, mis. "assets/roemah-kraton.jpg"
  mapQuery: "Roemah Kraton, Jl. Tebet Barat Dalam Raya No.34, Jakarta Selatan",
  /* Dua lokasi acara: Akad Nikah dan Tasyakuran. */
  locations: [
    {
      id: "akad",
      event: "Akad Nikah",
      place: "KUA Tebet",
      address: "Jl. Tebet Barat Dalam Raya No.6B, RT.13/RW.2, Tebet Barat, Kec. Tebet, Kota Jakarta Selatan, DKI Jakarta 12810",
      query: "KUA Tebet, Jl. Tebet Barat Dalam Raya No.6B, Jakarta Selatan",
      photo: "",
      time: "10.30 – 11.30 WIB"
    },
    {
      id: "tasyakuran",
      event: "Tasyakuran",
      place: "Roemah Kraton",
      address: "Jl. Tebet Barat Dalam Raya No.34, RT.14/RW.3, Tebet Barat, Kec. Tebet, Kota Jakarta Selatan, DKI Jakarta 12810",
      query: "Roemah Kraton, Jl. Tebet Barat Dalam Raya No.34, Jakarta Selatan",
      photo: "",
      time: "12.00 – 14.30 WIB"
    }
  ],
  generalMax: 1,                    // kapasitas tamu untuk tautan umum
  demoGuests: {
    DEMO123: { name: "Budi Santoso", max: 3, maxPax: 3 },
    DEMO456: { name: "Anggi", max: 4, maxPax: 2 }
  },
  floralImg: ""                     // opsional: PNG/WebP transparan bunga, mis. "assets/sakura.png"
};

const [a, b] = C.couple;
const P = new URLSearchParams(location.search);
/* Hapus parameter ?pax= segera dari URL agar tidak tampil maupun dijadikan acuan. */
if (P.has("pax")) {
  P.delete("pax");
  try {
    const cleanUrl = new URL(location.href);
    cleanUrl.searchParams.delete("pax");
    history.replaceState(null, "", cleanUrl.pathname + (cleanUrl.search || "") + (cleanUrl.hash || ""));
  } catch (_) {}
}
const KEY = (P.get("k") || "").trim();
const TO = (P.get("to") || "").trim();
/* Tautan umum dari sheet membawa kode tamu di ?kd= (bukan ?k=). Dipakai hanya untuk mencari kuota. */
const KD = (P.get("kd") || "").trim().slice(0, 64);
const CONFIG = window.WEDDING_CONFIG || {};
const API = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(C.SCRIPT_URL || CONFIG.SCRIPT_URL || "")
  ? (C.SCRIPT_URL || CONFIG.SCRIPT_URL) : "";
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;

const IS_PROD_DOMAIN = /^(www\.)?tiaramiz\.my\.id$/i.test(location.hostname);
const _vipInit = (P.get("vip") || "").trim().toLowerCase();
const _tierInit = (P.get("tier") || "").trim().toLowerCase();
const IS_GENERAL_LINK = !KEY && (
  _vipInit === "0" || _vipInit === "false" ||
  _tierInit === "umum" || _tierInit === "general"
);
const guest = {
  name: IS_PROD_DOMAIN ? "Tamu Undangan" : ((TO || "").trim().slice(0, 60) || "Tamu Undangan"),
  max: C.generalMax || 1,
  maxPax: C.generalMax || 1,
  priority: false,
  fromServer: false,
  rsvp: null
};

/* Kuota dan status RSVP terkunci dalam closure agar tidak bisa diubah lewat DevTools atau URL ?pax=. */
let _authoritativeMaxPax = Math.max(1, Math.min(20, +(C.generalMax || 1)));
let _lockedRsvpSnapshot = null;
function setAuthoritativeMaxPax(val) {
  const n = parseGuestPax(val);
  if (n != null) {
    _authoritativeMaxPax = n;
    guest.max = n;
    guest.maxPax = n;
  }
}
function getAuthoritativeMaxPax() {
  return _authoritativeMaxPax;
}
function lockRsvpSnapshot(snap) {
  if (!snap || typeof snap !== "object") return;
  const hadir = String(snap.hadir || "").trim();
  if (!hadir || /^(belum|-|0)/i.test(hadir)) return;
  const maxAllowed = getAuthoritativeMaxPax();
  const jumlah = hadir.toLowerCase() === "hadir"
    ? Math.max(1, Math.min(maxAllowed, Math.floor(Number(snap.jumlah) || 1)))
    : 0;
  _lockedRsvpSnapshot = Object.freeze({
    nama: String(snap.nama || guest.name || "").trim().slice(0, 80),
    hadir,
    jumlah,
    ucapan: String(snap.ucapan || "").trim()
  });
}

/**
 * Mendeteksi mode tamu prioritas dari parameter URL (?vip=1, ?vip=true, ?tier=priority/vip),
 * konfigurasi opsional window.GUEST_CONFIG.isPriority, atau status tamu undangan (?k=).
 * Aman kembali ke tamu standar bila parameter/data tidak tersedia.
 * @returns {boolean}
 */
function detectPriorityGuest() {
  if (window.WeddingMVC && typeof window.WeddingMVC.resolveGuestMode === "function") {
    const resolved = window.WeddingMVC.resolveGuestMode(location.search, window.GUEST_CONFIG, guest.priority);
    return resolved.isPriority;
  }
  const vip = (P.get("vip") || "").trim().toLowerCase();
  const tier = (P.get("tier") || "").trim().toLowerCase();
  if (vip === "0" || vip === "false" || tier === "general" || tier === "umum") {
    return false;
  }
  const cfg = window.GUEST_CONFIG;
  return Boolean(
    guest.priority ||
    vip === "1" ||
    vip === "true" ||
    tier === "priority" ||
    tier === "vip" ||
    (cfg && cfg.isPriority === true)
  );
}

/**
 * Menyelaraskan kelas .is-priority-guest pada body serta cakupan acara:
 * - Tamu umum (default / ?vip=0 / ?tier=umum): Tasyakuran saja
 * - Tamu prioritas (?vip=1 / ?tier=priority / ?k=): Akad Nikah & Tasyakuran
 * Lalu menjadwalkan kalibrasi ulang tata letak/scroll.
 * @returns {boolean}
 */
function syncPriorityGuestMode() {
  const isPriority = detectPriorityGuest();
  if (isPriority) guest.priority = true;
  document.body.classList.toggle("is-priority-guest", isPriority);

  const desiredMode = isPriority ? "priority" : "general";
  const desiredScope = isPriority ? "akad_nikah_and_tasyakuran" : "tasyakuran_only";

  const acaraSec = $("#acara");
  if (acaraSec) {
    acaraSec.setAttribute("data-event-type", isPriority ? "wedding-event" : "tasyakuran");
    acaraSec.setAttribute("data-event-scope", desiredScope);
  }

  const evEl = $("#ev");
  if (evEl) {
    if (evEl.dataset.eventMode !== desiredMode || evEl.dataset.eventScope !== desiredScope) {
      renderEventPage(evEl, isPriority);
    }
  }

  requestAnimationFrame(() => {
    if (typeof updateProgress === "function") updateProgress();
    if (typeof layoutJourneyLine === "function" && JL.active) layoutJourneyLine();
  });

  return isPriority;
}


/* ====== 2. UTILITY FUNCTIONS ====== */
const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);

/**
 * Melakukan escape string agar aman disematkan ke dalam innerHTML
 * @param {*} s - String input
 * @returns {string} String aman HTML
 */
const esc = s => String(s).replace(/[&<>"']/g, c => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
}[c]));

/**
 * Menghasilkan markup elemen SVG icon berdasarkan id sprite
 * @param {string} n - Nama ikon pada symbol sprite (i-{n})
 * @returns {string} String elemen SVG
 */
const ic = n => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;

/* Foto prewedding dipilih sesuai lebar layar: ponsel memakai 640 px (~80 KB),
   layar lebar 860 px. Versi asli 1000 px (302 KB) tidak perlu diunduh. */
const PHOTO_SM = "assets/prewed-640.webp";
const PHOTO_LG = "assets/prewed-860.webp";
const photoURL = src => {
  const raw = String(src || "").trim();
  if (!raw || /^(javascript|data|vbscript):/i.test(raw)) return "";
  return /(^|\/)prewed\.webp(\?|$)/i.test(raw)
    ? (innerWidth >= 600 ? PHOTO_LG : PHOTO_SM)
    : raw;
};

/* Pekerjaan berat dijadwalkan ke waktu luang agar tidak menumpuk menjadi satu
   tugas panjang yang menunda ketukan atau gulir pertama pengunjung. */
const whenIdle = fn => ("requestIdleCallback" in window
  ? requestIdleCallback(fn, { timeout: 1200 })
  : setTimeout(fn, 120));
const afterPaint = fn => requestAnimationFrame(() => setTimeout(fn, 0));

/* Registrasi terpusat observer & cleanup agar tidak ada listener/timer bocor saat pagehide. */
const trackedObservers = new Set();
const trackedCleanups = new Set();
const trackObserver = obs => { if (obs) trackedObservers.add(obs); return obs; };
const trackCleanup = fn => { if (typeof fn === "function") trackedCleanups.add(fn); return fn; };
window.addEventListener("pagehide", () => {
  trackedObservers.forEach(obs => { try { obs.disconnect(); } catch (_) {} });
  trackedObservers.clear();
  trackedCleanups.forEach(fn => { try { fn(); } catch (_) {} });
  trackedCleanups.clear();
}, { once: true });

/**
 * Menampilkan pesan toast sementara di bagian bawah layar
 * @param {string} text - Teks pesan
 */
function toast(text) {
  const el = $("#toast");
  if (!el) return;
  el.textContent = text;
  el.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove("show"), text.length > 40 ? 4000 : 2200);
}

/**
 * Menyalin teks ke clipboard dengan dukungan fallback execCommand
 * @param {string} text - Teks yang akan disalin
 * @returns {Promise<boolean>} Berhasil atau tidaknya proses salin
 */
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.cssText = "position:fixed;opacity:0;pointer-events:none";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch (_) {
      return false;
    }
  }
}


/* ====== 3. GUEST RESOLUTION & PRIVATE GATE ====== */
/* Gate private dilepas sementara agar undangan dapat diakses publik.
   Kembalikan menjadi `!LOCAL_DEV || FORCE_GUARD` bila ingin mengaktifkan
   kunci perangkat lagi. ?guard=1 tetap bisa dipakai untuk menguji halaman
   peringatan. */
const LOCAL_DEV = location.protocol === "file:" ||
  ["localhost", "127.0.0.1", "[::1]"].indexOf(location.hostname) !== -1;
const FORCE_GUARD = P.get("guard") === "1";
const HAS_GUEST_IDENTIFIER = Boolean(KEY || KD || TO);
const privateGate = FORCE_GUARD || IS_PROD_DOMAIN || Boolean(KEY) || (!LOCAL_DEV && HAS_GUEST_IDENTIFIER);

let guardTimer = 0;

function parseGuestPax(value) {
  if (value === null || value === undefined) return null;
  const str = String(value).trim();
  if (!str) return null;
  const direct = Number(str);
  const matched = str.match(/\d+/);
  const n = Number.isFinite(direct) ? Math.floor(direct) : (matched ? Math.floor(Number(matched[0])) : NaN);
  return Number.isFinite(n) && n >= 1 ? Math.min(20, n) : null;
}

/**
 * Mengisi data tamu dari respons server.
 * Jumlah maksimal hanya berasal dari server; parameter ?pax= di URL diabaikan.
 * @returns {boolean} true bila respons berisi nama tamu yang sah
 */
function applyGuest(data) {
  const raw = data && data.data && typeof data.data === "object" ? data.data : data;
  if (!raw || !(raw.name || raw.nama)) return false;

  guest.name = String(raw.name || raw.nama).slice(0, 80);

  const serverMax = parseGuestPax(raw.max ?? raw.maks ?? raw.kapasitas ?? raw.maksTamu ?? raw.maxGuest);
  const serverMaxPax = parseGuestPax(raw.maxPax ?? raw.max_pax ?? raw.maksPax ?? raw.pax);
  const effectiveMax = serverMax ?? serverMaxPax ?? 1;
  const effectivePax = serverMaxPax > 1 ? serverMaxPax : effectiveMax;

  setAuthoritativeMaxPax(effectivePax);
  guest.max = effectiveMax;
  guest.fromServer = true;

  const tipeRaw = String(raw.tipe || raw.type || "Prioritas").trim().toLowerCase();
  guest.priority = !(tipeRaw === "umum" || tipeRaw === "general");
  guest.rsvp = raw.rsvp || null;
  if (guest.rsvp) {
    lockRsvpSnapshot(guest.rsvp);
    try {
      const rk = "rsvp:" + (KEY || KD || (TO ? "to:" + TO.toLowerCase() : "umum"));
      if (!localStorage.getItem(rk)) localStorage.setItem(rk, JSON.stringify(_lockedRsvpSnapshot || guest.rsvp));
    } catch (_) {}
  }
  return true;
}

/**
 * Verifikasi tamu (baik prioritas ?k= maupun umum ?kd=/?to=) langsung ke database Spreadsheet.
 * Link yang tidak terdaftar atau sudah dihapus dari panel admin akan ditolak.
 */
async function resolveGuest() {
  /* Pratinjau lokal: kode demo selalu dilayani dari data demo agar form RSVP
     (batas max pax) bisa diuji tanpa deployment Apps Script baru. */
  if (LOCAL_DEV && KEY && C.demoGuests[KEY]) {
    return applyGuest(C.demoGuests[KEY]) ? { ok: true, preview: true } : { ok: false, reason: "invalid" };
  }

  if (!privateGate) {
    return { ok: true, preview: true };
  }

  if (!KEY && !KD && !TO) return { ok: false, reason: "missing" };

  try {
    if (KEY) {
      let data = null;
      if (API) {
        const res = await fetch(
          `${API}?action=guest&k=${encodeURIComponent(KEY)}&d=${encodeURIComponent(DID)}`,
          { cache: "no-store" }
        );
        data = await res.json();
      } else if (C.demoGuests[KEY]) {
        return applyGuest(C.demoGuests[KEY]) ? { ok: true } : { ok: false, reason: "deleted" };
      } else {
        return { ok: false, reason: "deleted" };
      }
      if (!data || data.ok === false) return { ok: false, reason: (data && data.reason) || "deleted" };
      if (!applyGuest(data)) return { ok: false, reason: "deleted" };
      return { ok: true };
    }

    /* Tautan umum (?kd= atau ?to=): wajib terdaftar di database Spreadsheet. */
    if (!API) return { ok: false, reason: "deleted" };
    const res = await fetch(
      `${API}?action=kuota&kd=${encodeURIComponent(KD)}&nama=${encodeURIComponent(TO)}`,
      { cache: "no-store" }
    );
    const json = await res.json();
    const data = json && json.ok && json.data && typeof json.data === "object" ? json.data : null;
    if (!data) return { ok: false, reason: "deleted" };
    if (data.exists === false) return { ok: false, reason: "deleted" };
    if (data.exists === undefined) {
      /* Kompatibilitas MFA.gs lama: hanya lookup ?kd= yang mengisi data.nama bila tamu terdaftar. */
      if (!KD || !String(data.nama || "").trim()) return { ok: false, reason: "deleted" };
    }
    setAuthoritativeMaxPax(data.kuota);
    guest.fromServer = true;
    const nama = String(data.nama || "").trim().slice(0, 80);
    if (KD && nama) guest.name = nama;
    if (data.terkunci && data.hadir) {
      guest.rsvp = { nama: guest.name, hadir: data.hadir, jumlah: data.jumlah };
      lockRsvpSnapshot(guest.rsvp);
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: "network" };
  }
}

/**
 * Tautan tanpa ?k=: ambil kuota dari sheet berdasarkan kode ?kd= (utama) atau nama pada tautan.
 * Selama belum ada jawaban yang sah, dropdown tetap pada C.generalMax.
 */
async function loadQuota() {
  if (!API || (!TO && !KD)) return;
  try {
    const res = await fetch(`${API}?action=kuota&kd=${encodeURIComponent(KD)}&nama=${encodeURIComponent(TO)}`, { cache: "no-store" });
    const json = await res.json();
    const data = json && json.ok && json.data ? json.data : null;
    if (!data) return;
    if (data.exists === false || (data.exists === undefined && KD && !String(data.nama || "").trim())) {
      showGuard("deleted");
      return;
    }
    setAuthoritativeMaxPax(data.kuota);
    /* Nama dari sheet (lewat kode ?kd=) menggantikan ?to= agar tidak bisa diubah lewat alamat. */
    const nama = String(data.nama || "").trim().slice(0, 80);
    if (KD && nama) guest.name = nama;
    if (data.terkunci && data.hadir) {
      guest.rsvp = { nama: guest.name, hadir: data.hadir, jumlah: data.jumlah };
      lockRsvpSnapshot(guest.rsvp);
    }
    if ($("#j")) {
      renderRsvpCount();
      const n = $("#n");
      if (n && !n.readOnly) {
        n.value = guest.name === "Tamu Undangan" ? "" : guest.name;
        n.readOnly = guest.name !== "Tamu Undangan";
      }
      restoreRsvp();
    }
  } catch (_) {}
}

/**
 * Menampilkan halaman peringatan undangan private.
 * @param {string} reason - missing | invalid | device | network
 */
function safeHttpUrl(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  try {
    const u = new URL(s, location.origin);
    return (u.protocol === "https:" || u.protocol === "http:") ? u.toString() : "";
  } catch (_) {
    return "";
  }
}

function showGuard(reason) {
  const el = $("#guard");
  if (!el) return;
  document.body.classList.add("guard-on");
  el.hidden = false;
  const desc = $("#guardDesc");
  const note = $("#guardNote");
  const back = $("#guardBack");
  const redirect = safeHttpUrl(CONFIG.REDIRECT_URL);

  const messages = {
    missing: "Tautan undangan tidak lengkap. Buka tautan resmi yang dikirim kepada Anda.",
    invalid: "Kode undangan tidak valid atau sudah tidak berlaku.",
    deleted: "Tautan undangan ini tidak terdaftar atau sudah dihapus oleh penyelenggara.",
    device: "Undangan ini sudah dibuka di perangkat lain. Hubungi pengirim undangan bila perlu.",
    network: "Koneksi bermasalah sehingga undangan belum dapat diverifikasi."
  };
  if (desc && messages[reason]) desc.textContent = messages[reason];

  if (redirect && note) {
    let left = 5;
    note.innerHTML = `Anda akan dialihkan dalam <b>${left}</b> detik.`;
    guardTimer = setInterval(() => {
      left--;
      if (left <= 0) {
        clearInterval(guardTimer);
        location.replace(redirect);
        return;
      }
      note.innerHTML = `Anda akan dialihkan dalam <b>${left}</b> detik.`;
    }, 1000);
  } else if (note) {
    note.textContent = reason === "network"
      ? "Periksa koneksi lalu muat ulang halaman ini."
      : "Silakan tutup halaman ini atau hubungi pengirim undangan.";
  }

  if (back) {
    back.onclick = () => {
      clearInterval(guardTimer);
      if (redirect) {
        location.replace(redirect);
        return;
      }
      if (history.length > 1) history.back();
      else location.href = safeHttpUrl(CONFIG.SITE_URL) || "about:blank";
    };
  }
}


/* ====== 4. CONTENT RENDERING ====== */
const coverLetters = (text, offset, dir = 1) => {
  const chars = [...text];
  const len = chars.length;
  return chars.map((ch, i) => {
    const dist = dir < 0 ? (len - i) : (i + 1);
    return `<span class="l" aria-hidden="true" style="--k:${i + offset};--dist:${dist};--dir:${dir}">${ch === " " ? "&nbsp;" : esc(ch)}</span>`;
  }).join("");
};

/**
 * Merender informasi pada layar sampul (cover)
 */
function renderCover() {
  document.title = `Undangan Pernikahan ${a.nick} & ${b.nick}`;
  const opNames = $("#opNames");
  if (opNames) {
    opNames.setAttribute("aria-label", `${a.nick} & ${b.nick}`);
    opNames.innerHTML =
      `<span class="nm">${coverLetters(a.nick, 0, -1)}</span>` +
      `<span class="am l" aria-hidden="true" style="--k:${a.nick.length};--dist:0;--dir:0">&amp;</span>` +
      `<span class="nm">${coverLetters(b.nick, a.nick.length + 1, 1)}</span>`;
    opNames.classList.add("ready");
  }

  const opDate = $("#opDate");
  if (opDate) opDate.textContent = C.coverDate || "11.1.2027";

  const opLocSpan = $("#opLoc span");
  if (opLocSpan) opLocSpan.textContent = C.venueShort || C.venue;

  const guestEl = $("#guest");
  if (guestEl) guestEl.textContent = guest.name;

  const tagEl = $("#tag");
  if (tagEl) {
    tagEl.hidden = true;
    tagEl.textContent = "";
  }

  const guestNote = $("#guestNote");
  if (guestNote) {
    guestNote.hidden = true;
    guestNote.textContent = "";
  }

  const nickEl = $("#nick");
  if (nickEl) {
    const fullNick = `${a.nick} & ${b.nick}`;
    const words = fullNick.trim().split(/\s+/);
    let charIdx = 0;
    const wordHTML = words.map(w => {
      const chars = [...w].map(ch =>
        `<span class="nick-ch" style="--ci:${charIdx++}">${esc(ch)}</span>`
      ).join("");
      return `<span class="nick-wd${w === "&" ? " nick-amp" : ""}">${chars}</span>`;
    }).join('<span class="nick-space" aria-hidden="true">&nbsp;</span>');
    nickEl.dataset.fullText = fullNick;
    nickEl.dataset.shapeState = reduceMotion ? "done" : "idle";
    nickEl.setAttribute("aria-label", fullNick);
    nickEl.classList.remove("is-typing", "nick-typed-done", "nick-in", "nick-out", "is-shape-in", "is-animating-shape");
    nickEl.innerHTML = `<span class="nick-shape-stage" aria-hidden="true">${wordHTML}</span>`;
    if (reduceMotion) nickEl.classList.add("is-shape-in", "nick-in");
  }

  const creditNames = $("#creditNames");
  if (creditNames) creditNames.textContent = `${a.nick} & ${b.nick}`;

  // Gambar latar belakang opsional
  if (C.bgImage) {
    const photoEl = $("#bg .photo");
    if (photoEl) {
      photoEl.style.backgroundImage = `url("${esc(photoURL(C.bgImage))}")`;
      photoEl.classList.add("on");
    }
  }

  // Slideshow foto sampul opsional
  if (C.cover && C.cover.length) {
    const slidesEl = $("#slides");
    if (slidesEl) {
      slidesEl.innerHTML = C.cover.map((src, i) =>
        `<img src="${esc(photoURL(src))}" class="${i === 0 ? "on" : ""}" ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} alt="Foto Sampul ${i + 1}">`
      ).join("");
      if (C.cover.length > 1 && !slidesEl.dataset.timer) {
        slidesEl.dataset.timer = "1";
        let cur = 0;
        setInterval(() => {
          const imgs = slidesEl.querySelectorAll("img");
          if (imgs.length < 2) return;
          imgs[cur].classList.remove("on");
          cur = (cur + 1) % imgs.length;
          imgs[cur].classList.add("on");
        }, 5000);
      }
    }
  }
}

/**
 * Memecah teks nama menjadi huruf-huruf yang muncul bergantian saat elemen terlihat
 * @param {HTMLElement} el - Elemen berisi nama
 */
function splitText(el) {
  if (!el || el.dataset.split) return;
  const text = el.textContent;
  el.dataset.split = "1";
  el.setAttribute("aria-label", text);
  el.classList.add("split");
  // Setiap kata dibungkus agar tidak putus di tengah kata. Nama mempelai yang
  // lebih dari dua kata selalu dipecah 2 baris: dua kata pertama, lalu sisanya.
  const words = text.trim().split(/\s+/);
  const breakAfter = el.closest(".person") && words.length > 2 ? 2 : -1;
  let k = 0;
  el.innerHTML = words.map((w, wi) => {
    const chars = [...w].map(ch =>
      `<span class="ch" aria-hidden="true" style="--k:${k++}">${esc(ch)}</span>`
    ).join("");
    const sep = wi === words.length - 1 ? "" : (wi + 1 === breakAfter ? "<br>" : " ");
    k++;
    return `<span class="wd">${chars}</span>${sep}`;
  }).join("");
}

/**
 * Menghasilkan markup kartu mempelai
 * @param {Object} p - Data mempelai
 * @param {number} i - Indeks urutan untuk jeda animasi
 * @returns {string} HTML string
 */
function personHTML(p, i) {
  const initials = p.nick.split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase();
  const pos = p.photoPos ? ` style="object-position:${esc(p.photoPos)}"` : "";
  return `<article class="person reveal tilt" style="--d:${i * 110}ms">
    <span class="role-tag">${esc(p.role || "Mempelai")}</span>
    <div class="ph">
      ${p.photo ? `<img src="${esc(p.photo)}" width="480" height="600" alt="${esc(p.full)}"${pos} loading="lazy" decoding="async">` : `<div class="ph-fallback"><span>${esc(initials)}</span><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-flower"/></svg></div>`}
    </div>
    ${p.category ? `<span class="role">${esc(p.category)}</span>` : ""}
    <h3>${esc(p.full)}</h3>
    <p class="parents">${esc(p.parents)}</p>
  </article>`;
}

/**
 * Isi panel venue pada kartu acara (menggantikan foto): nama tempat, alamat,
 * dan tombol salin alamat. Tempat dicocokkan dengan nama acara di C.locations.
 */
function venueHTML(e) {
  const i = C.locations.findIndex(l => l.event === e.name);
  const loc = C.locations[i];
  if (!loc) {
    return `<div class="evp-venue"><span class="evp-pin" aria-hidden="true">${ic("pin")}</span><h4 class="evp-place">${esc(e.name)}</h4></div>`;
  }
  return `<div class="evp-venue">
    <span class="evp-pin" aria-hidden="true">${ic("pin")}</span>
    <h4 class="evp-place">${esc(loc.place)}</h4>
    <p class="evp-addr">${esc(loc.address)}</p>
    <button class="btn ghost evp-copy" type="button" data-copy="${i}">${ic("copy")} Salin alamat</button>
  </div>`;
}

function venueBookHTML(e) {
  const i = C.locations.findIndex(l => l.event === e.name || l.id === e.type);
  const loc = C.locations[i];
  const mapDest = encodeURIComponent((loc && (loc.query || loc.address)) || e.location || C.venue);
  if (!loc) {
    return `<div class="evp-venue ev-leaf-grid ev-leaf-grid--no-kicker">
      <span class="evp-pin ev-icon-badge" aria-hidden="true">${ic("pin")}</span>
      <h4 class="evp-place ev-title">${esc(e.name)}</h4>
      <p class="evp-addr ev-detail"></p>
      <div class="evp-actions ev-actions">
        <span class="ev-btn-spacer" aria-hidden="true"></span>
        <span class="ev-btn-spacer" aria-hidden="true"></span>
      </div>
    </div>`;
  }
  return `<div class="evp-venue ev-leaf-grid ev-leaf-grid--no-kicker">
    <span class="evp-pin ev-icon-badge" aria-hidden="true">${ic("pin")}</span>
    <h4 class="evp-place ev-title">${esc(loc.place)}</h4>
    <p class="evp-addr ev-detail">${esc(loc.address)}</p>
    <div class="evp-actions ev-actions">
      <button class="btn ghost evp-copy ev-btn" type="button" data-copy="${i}">${ic("copy")}<span>Salin alamat</span></button>
      <a class="btn ev-map-btn ev-btn" href="https://www.google.com/maps/dir/?api=1&destination=${mapDest}" target="_blank" rel="noopener" aria-label="Buka lokasi ${esc(loc.place)} di Google Maps">${ic("pin")}<span>Maps</span></a>
    </div>
  </div>`;
}

function eventLeftLeafHTML(e, eventType) {
  return `<article class="evc ev-leaf ev-leaf--left card" data-event-type="${esc(eventType)}">
    <div class="evb">
      <span class="ev-pin" aria-hidden="true">${ic("calendar")}</span>
      <div class="ev-eyebrow"><svg class="ic" aria-hidden="true"><use href="#i-clock"/></svg> ${esc(e.time)}</div>
      <h3>${esc(e.name)}</h3>
      <p class="ev-date">${esc(e.label)}</p>
      <div class="ev-actions">
        <a class="btn ghost" href="${esc(calendarURL(e))}" target="_blank" rel="noopener">${ic("calendar")} Simpan Jadwal</a>
      </div>
    </div>
  </article>`;
}

function eventRightLocationLeafHTML(e, eventType) {
  return `<article class="evc ev-leaf ev-leaf--right card" data-event-type="${esc(eventType)}">
    <div class="evp evp--page">
      ${venueBookHTML(e)}
    </div>
  </article>`;
}

/**
 * Tamu prioritas: konsep buku tetap dipakai. Satu spread terbuka, kiri Tasyakuran
 * (jam, tanggal, Simpan Jadwal) dan kanan lokasi Roemah Kraton, tanpa navigasi halaman.
 */
function renderPriorityBook(evEl, tasyakuranEv) {
  evEl.innerHTML = `<div class="ev-pages" id="evPages" data-book-mode="priority">
    <div class="ev-spread is-active-spread" data-spread-index="0" data-event-type="tasyakuran">
      ${eventLeftLeafHTML(tasyakuranEv, "tasyakuran")}
      ${eventRightLocationLeafHTML(tasyakuranEv, "tasyakuran")}
    </div>
  </div>`;
}

/**
 * Render satu halaman buku acara (fallback sinkron bila modul MVC belum siap):
 * - Tamu umum (default): Tasyakuran saja (kiri: jadwal, kanan: Roemah Kraton)
 * - Tamu prioritas (?vip=1 / ?tier=priority / ?k=): Akad Nikah & Tasyakuran lengkap
 */
function renderEventPage(evEl, isPriority) {
  if (!evEl) return;
  if (window.WeddingMVC && typeof window.WeddingMVC.renderEventBook === "function") {
    window.WeddingMVC.renderEventBook(evEl, {
      isPriority,
      events: C.events,
      locations: C.locations,
      venueFallback: C.venue,
      calendarURL
    });
    initEventPointer(evEl);
    initEventBook(evEl);
    return;
  }

  const desiredMode = isPriority ? "priority" : "general";
  const desiredScope = isPriority ? "akad_nikah_and_tasyakuran" : "tasyakuran_only";
  evEl.dataset.eventMode = desiredMode;
  evEl.dataset.eventScope = desiredScope;

  if (isPriority) {
    const akad = C.events.find(e => e.type === "akad");
    const tasyakuran = C.events.find(e => e.type === "tasyakuran");
    const ordered = [akad, tasyakuran].filter(Boolean);
    evEl.innerHTML = `<div class="ev-pages" id="evPages" data-book-mode="priority-combined" data-event-scope="${desiredScope}">
      <div class="ev-spread ev-book-spread ev-book-spread--combined is-active-spread" data-spread-index="0" data-event-scope="${desiredScope}">
        ${ordered.map((evItem, idx) => {
          const i = C.locations.findIndex(l => l.event === evItem.name || l.id === evItem.type);
          const loc = C.locations[i];
          const mapDest = encodeURIComponent((loc && (loc.query || loc.address)) || evItem.location || C.venue);
          const sideClass = idx === 0 ? "ev-leaf--left" : "ev-leaf--right";
          const venueBlock = loc
            ? `<div class="evp-venue ev-combined-venue">
                <span class="evp-pin ev-icon-badge" aria-hidden="true">${ic("pin")}</span>
                <h4 class="evp-place ev-title">${esc(loc.place)}</h4>
                <p class="evp-addr ev-detail">${esc(loc.address)}</p>
                <div class="evp-actions ev-actions">
                  <button class="btn ghost evp-copy ev-btn" type="button" data-copy="${i}">${ic("copy")}<span>Salin alamat</span></button>
                  <a class="btn ev-map-btn ev-btn" href="https://www.google.com/maps/dir/?api=1&destination=${mapDest}" target="_blank" rel="noopener" aria-label="Buka lokasi ${esc(loc.place)} di Google Maps">${ic("pin")}<span>Maps</span></a>
                </div>
              </div>`
            : "";
          return `<article class="evc ev-leaf ${sideClass} ev-combined-leaf card is-in pt-ready" data-event-type="${esc(evItem.type || "")}">
            <div class="evb ev-leaf-inner ev-combined-top">
              <div class="ev-leaf-grid">
                <span class="ev-pin ev-icon-badge" aria-hidden="true">${ic("calendar")}</span>
                <div class="ev-eyebrow ev-kicker">${ic("clock")}<span>${esc(evItem.time)}</span></div>
                <h3 class="ev-title">${esc(evItem.name)}</h3>
                <p class="ev-date ev-detail">${esc(evItem.label)}</p>
                <div class="ev-actions">
                  <a class="btn ghost ev-btn" href="${esc(calendarURL(evItem))}" target="_blank" rel="noopener">${ic("calendar")}<span>Simpan Jadwal</span></a>
                </div>
              </div>
            </div>
            <div class="evp evp--page ev-leaf-inner ev-combined-bottom">${venueBlock}</div>
          </article>`;
        }).join("")}
      </div>
    </div>`;
  } else {
    const tasyakuran = C.events.find(e => e.type === "tasyakuran") || C.events[1] || C.events[0];
    evEl.innerHTML = `<div class="ev-pages" id="evPages" data-book-mode="general-tasyakuran" data-event-scope="${desiredScope}">
      <div class="ev-spread ev-book-spread ev-book-spread--single-event is-active-spread" data-spread-index="0" data-event-type="${esc((tasyakuran && tasyakuran.type) || "tasyakuran")}" data-event-scope="${desiredScope}">
        ${tasyakuran ? `<article class="evc ev-leaf ev-leaf--left event-left card is-in pt-ready" data-event-type="${esc(tasyakuran.type || "tasyakuran")}">
          <div class="evb ev-leaf-inner">
            <div class="ev-leaf-grid">
              <span class="ev-pin ev-icon-badge" aria-hidden="true">${ic("calendar")}</span>
              <div class="ev-eyebrow ev-kicker">${ic("clock")}<span>${esc(tasyakuran.time)}</span></div>
              <h3 class="ev-title">${esc(tasyakuran.name)}</h3>
              <p class="ev-date ev-detail">${esc(tasyakuran.label)}</p>
              <div class="ev-actions">
                <a class="btn ghost ev-btn" href="${esc(calendarURL(tasyakuran))}" target="_blank" rel="noopener">${ic("calendar")}<span>Simpan Jadwal</span></a>
                <span class="ev-btn-spacer" aria-hidden="true"></span>
              </div>
            </div>
          </div>
        </article>
        <article class="evc ev-leaf ev-leaf--right event-right card is-in pt-ready" data-event-type="${esc(tasyakuran.type || "tasyakuran")}">
          <div class="evp evp--page ev-leaf-inner">${venueBookHTML(tasyakuran)}</div>
        </article>` : ""}
      </div>
    </div>`;
  }

  initEventPointer(evEl);
  initEventBook(evEl);
}

/**
 * Merender seluruh konten utama undangan pernikahan
 */
function renderContent() {
  const isPriority = detectPriorityGuest();
  if (isPriority) guest.priority = true;
  renderCover();

  const pairEl = $("#pair");
  if (pairEl) {
    pairEl.innerHTML = personHTML(a, 0) + `<div class="amp reveal" style="--d:160ms" aria-hidden="true">&amp;</div>` + personHTML(b, 1);
  }

  const motiveEl = $("#motive");
  if (motiveEl) motiveEl.textContent = C.motive;

  const primaryEvent = (window.WeddingMVC && typeof window.WeddingMVC.getPrimaryEvent === "function")
    ? window.WeddingMVC.getPrimaryEvent(C.events, isPriority)
    : (isPriority
        ? (C.events.find(e => e.type === "akad") || C.events[0])
        : (C.events.find(e => e.type === "tasyakuran") || C.events[1] || C.events[0]));
  const dp = Object.fromEntries(new Intl.DateTimeFormat("id-ID", {
    weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta"
  }).formatToParts(new Date(primaryEvent.start)).map(p => [p.type, p.value]));

  const evDate = $("#evDate");
  if (evDate) {
    evDate.innerHTML = `<span class="dt-fl" aria-hidden="true">${ic("flower")}</span><span>${dp.weekday}</span><b>${dp.day}</b><span>${dp.month}</span><span>${dp.year}</span>`;
  }

  const evEl = $("#ev");
  if (evEl) {
    renderEventPage(evEl, isPriority);
  }
  syncPriorityGuestMode();

  startCountdown(new Date(primaryEvent.start));

  const tlEl = $("#tl");
  if (tlEl) {
    /* The Journey: baris tanggal + judul. Satu baris terbuka pada satu waktu,
       isinya tersapu dari kiri ke kanan agar terasa ringan dan bersih. */
    tlEl.innerHTML = C.story.map((s, i) => {
      const open = i === 0;
      return `<article class="jr-item reveal${open ? " open" : ""}" style="--d:${i * 70}ms">
      <button class="jr-head" type="button" id="jr-h-${i}" aria-expanded="${open}" aria-controls="jr-p-${i}">
        <span class="jr-num jr-dot" aria-hidden="true"></span>
        <span class="jr-meta">
          <span class="jr-date">${esc(s.date)}</span>
          <span class="jr-title">${esc(s.t)}</span>
        </span>
        <span class="jr-ic" aria-hidden="true">${ic("chevron-down")}</span>
      </button>
      <div class="jr-panel" id="jr-p-${i}" role="region" aria-labelledby="jr-h-${i}" aria-hidden="${!open}">
        <div class="jr-panel-in">
          <p>${esc(s.d)}</p>
          ${s.full ? `<p class="jr-full">${esc(s.full)}</p>` : ""}
        </div>
      </div>
    </article>`;
    }).join("");
  }

  renderGifts();
  setupRsvpForm();
  initJourney();
  initJourneyLine();
  initDepthLayers();
  initFloral();
  $$(".person h3").forEach(splitText);
}

/**
 * Merender 2 kartu pada bagian E-Gift: 1 kartu BCA dan 1 kartu Alamat pengiriman hadiah.
 */
function renderGifts() {
  const giftBox = $("#giftBox");
  if (!giftBox) return;
  const accounts = (Array.isArray(CONFIG.accounts) ? CONFIG.accounts : [])
    .map((g, i) => ({ ...g, _idx: i }))
    .filter(g => !/dana/i.test(`${g.label || ""} ${g.bank || ""}`));
  const acc = accounts[0] || { label: "BCA", bank: "BCA", number: "5425198375", holder: "Denayu Tiara Annisa Faisal", _idx: 0 };
  const addr = CONFIG.giftAddress && typeof CONFIG.giftAddress === "object"
    ? CONFIG.giftAddress
    : { label: "Alamat", recipient: "Denayu Tiara Annisa Faisal", address: "" };

  const bcaCard = `<article class="card gift gift--bank tilt reveal" style="--d:0ms">
    <span class="gift-icon">${ic("gift")}</span>
    <b>${esc(acc.label || acc.bank || "BCA")}</b>
    ${acc.holder ? `<p class="gift-holder">a/n ${esc(acc.holder)}</p>` : ""}
    <div class="no">${esc(acc.number || "")}</div>
    <button class="btn ghost" type="button" data-c="${acc._idx}">${ic("copy")} Salin</button>
  </article>`;

  const addrCard = `<article class="card gift gift--address tilt reveal" style="--d:90ms">
    <span class="gift-icon">${ic("pin")}</span>
    <b>${esc(addr.label || "Alamat")}</b>
    ${addr.recipient ? `<p class="gift-addr-recipient">${esc(addr.recipient)}</p>` : ""}
    <div class="no gift-addr-text">${esc(addr.address || "")}</div>
    <button class="btn ghost" type="button" data-gift-address>${ic("copy")} Salin alamat</button>
  </article>`;

  giftBox.innerHTML = bcaCard + addrCard;
  initEventPointer(giftBox);
}


/* ====== 5. COUNTDOWN ====== */
let countdownTimer;

/**
 * Memulai penghitungan mundur ke tanggal hari bahagia
 * @param {Date} target - Tanggal target acara
 */
function startCountdown(target) {
  clearInterval(countdownTimer);
  const el = $("#cd");
  if (!el) return;
  el.innerHTML = ["Hari", "Jam", "Menit", "Detik"].map((label, i) =>
    `<div class="cd-cell" style="--ci:${i}"><b>00</b><span>${label}</span></div>`
  ).join("");
  const cells = [...el.querySelectorAll(".cd-cell b")];

  const tick = () => {
    const s = Math.max(0, Math.floor((target - Date.now()) / 1000));
    if (Date.now() >= target) {
      el.innerHTML = `<p class="cd-done">Hari bahagia telah tiba. Terima kasih atas doa Anda.</p>`;
      clearInterval(countdownTimer);
      return;
    }
    const values = [
      Math.floor(s / 86400),
      Math.floor((s % 86400) / 3600),
      Math.floor((s % 3600) / 60),
      s % 60
    ].map(v => String(v).padStart(2, "0"));

    values.forEach((v, i) => {
      if (cells[i] && cells[i].textContent !== v) {
        cells[i].textContent = v;
        if (!reduceMotion) {
          cells[i].classList.remove("tick");
          /* Cukup segarkan gaya, tanpa memaksa tata letak ulang seluruh
             halaman setiap detik (bisa membuat gulir tersendat). */
          getComputedStyle(cells[i]).animationName;
          cells[i].classList.add("tick");
        }
      }
    });
  };

  tick();
  countdownTimer = setInterval(tick, 1000);
}


/* ====== 6. GOOGLE CALENDAR ====== */
/**
 * Membuat tautan "Tambah ke Google Calendar" untuk satu jadwal acara.
 * Tanggal dikirim dalam UTC agar zona waktu Asia/Jakarta tetap tepat.
 * @param {Object} e - Objek jadwal acara
 * @returns {string} URL template Google Calendar
 */
function calendarURL(e) {
  const stamp = d => new Date(d).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `${e.name} — ${a.nick} & ${b.nick}`,
    dates: `${stamp(e.start)}/${stamp(e.end)}`,
    details: "Merupakan kehormatan apabila Anda berkenan hadir dan memberikan doa restu.",
    location: e.location || C.venue,
    ctz: "Asia/Jakarta"
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}


/* ====== 7. CAROUSEL / SLIDER ====== */
/**
 * Inisialisasi komponen slider/carousel berkemampuan loop, snap, dan auto-slide
 * @param {HTMLElement} stage - Elemen pembungkus .stage
 */
function initWishDeck(stage, car, count, prev, next) {
  if (window.WeddingMVC && typeof window.WeddingMVC.createWishDeckController === "function") {
    window.WeddingMVC.createWishDeckController({
      stage,
      car,
      countEl: count,
      prevBtn: prev,
      nextBtn: next,
      intervalMs: +stage.dataset.auto || 6000
    });
    return;
  }
  stage.dataset.wishDeck = "1";
  const pp = stage.querySelector(".pp");
  const intervalMs = +stage.dataset.auto || 6000;

  let index = 0;
  let leavingTimer = 0;
  let autoTimer = 0;
  let paused = false;
  let visible = true;
  let hovering = false;
  let focused = false;
  let touchStartX = 0;
  let touchActive = false;

  const getItems = () => [...car.children];

  const clearTimers = () => {
    clearTimeout(autoTimer);
    autoTimer = 0;
    clearTimeout(leavingTimer);
    leavingTimer = 0;
  };

  const applyClasses = (nextIdx, prevIdx, dir) => {
    const list = getItems();
    const total = list.length;
    if (!total) {
      if (count) count.textContent = "0 / 0";
      stage.classList.add("single");
      return;
    }

    index = ((nextIdx % total) + total) % total;
    stage.classList.toggle("single", total < 2);
    if (count) count.textContent = `${index + 1} / ${total}`;
    if (prev) prev.disabled = total < 2;
    if (next) next.disabled = total < 2;

    if (total > 1 && prevIdx !== index && prevIdx >= 0 && prevIdx < total) {
      stage.setAttribute("data-wish-dir", dir >= 0 ? "next" : "prev");
      stage.classList.add("is-wish-shifting");
      clearTimeout(leavingTimer);
      leavingTimer = setTimeout(() => {
        stage.classList.remove("is-wish-shifting");
        list.forEach((el, i) => {
          if (i !== index) el.classList.remove("is-wish-leaving");
        });
      }, 680);
    }

    list.forEach((el, i) => {
      const isActive = i === index;
      const isLeaving = total > 1 && i === prevIdx && prevIdx !== index;
      el.classList.toggle("act", isActive);
      el.classList.toggle("is-wish-active", isActive);
      el.classList.toggle("is-wish-leaving", isLeaving);
      el.setAttribute("aria-hidden", String(!isActive));
    });
  };

  const arm = () => {
    clearTimers();
    if (reduceMotion) return;
    const total = car.children.length;
    if (total < 2 || paused || !visible || document.hidden || hovering || focused || touchActive) return;
    autoTimer = setTimeout(() => {
      autoTimer = 0;
      if (paused || !visible || document.hidden || hovering || focused || touchActive) return;
      go(1);
    }, intervalMs);
  };

  const go = dir => {
    const total = car.children.length;
    if (total < 2) return;
    const prevIdx = index;
    const step = dir >= 0 ? 1 : -1;
    applyClasses(index + step, prevIdx, step);
    arm();
  };

  car.go = go;
  car.mark = () => {
    const list = getItems();
    const total = list.length;
    if (index >= total) index = 0;
    stage.classList.remove("is-wish-shifting");
    clearTimeout(leavingTimer);
    applyClasses(index, -1, 1);
    arm();
  };
  car.refresh = () => {
    index = 0;
    car.mark();
  };

  stage.addEventListener("click", e => {
    const btn = e.target.closest(".nav");
    if (!btn) return;
    go(+btn.dataset.d || 1);
  });

  car.addEventListener("keydown", e => {
    if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
    else if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
  });

  stage.addEventListener("pointerenter", () => {
    hovering = true;
    clearTimers();
  }, { passive: true });

  stage.addEventListener("pointerleave", () => {
    hovering = false;
    arm();
  }, { passive: true });

  stage.addEventListener("focusin", () => {
    focused = true;
    clearTimers();
  });

  stage.addEventListener("focusout", () => {
    focused = stage.matches(":focus-within");
    if (!focused) arm();
  });

  car.addEventListener("pointerdown", e => {
    touchActive = true;
    touchStartX = e.clientX;
    clearTimers();
  }, { passive: true });

  const endSwipe = e => {
    if (!touchActive) return;
    touchActive = false;
    const dx = e && typeof e.clientX === "number" ? e.clientX - touchStartX : 0;
    if (Math.abs(dx) > 38) go(dx < 0 ? 1 : -1);
    else arm();
  };
  car.addEventListener("pointerup", endSwipe, { passive: true });
  car.addEventListener("pointercancel", () => { touchActive = false; arm(); }, { passive: true });

  if (pp) {
    pp.onclick = () => {
      paused = !paused;
      pp.innerHTML = ic(paused ? "play" : "pause");
      pp.setAttribute("aria-pressed", String(paused));
      pp.setAttribute("aria-label", paused ? "Putar geser otomatis" : "Jeda geser otomatis");
      if (paused) clearTimers();
      else arm();
    };
  }

  if ("IntersectionObserver" in window) {
    trackObserver(new IntersectionObserver(es => {
      visible = Boolean(es[0] && es[0].isIntersecting);
      if (visible) arm();
      else clearTimers();
    }, { threshold: 0.12 })).observe(stage);
  }

  const onVisibilityChange = () => {
    if (document.hidden) clearTimers();
    else arm();
  };
  document.addEventListener("visibilitychange", onVisibilityChange);
  trackCleanup(() => {
    clearTimers();
    document.removeEventListener("visibilitychange", onVisibilityChange);
  });

  car.mark();
}

/**
 * Inisialisasi komponen slider/carousel berkemampuan loop, snap, dan auto-slide
 * @param {HTMLElement} stage - Elemen pembungkus .stage
 */
function initStage(stage) {
  if (!stage || stage.dataset.ready) return;
  stage.dataset.ready = "1";

  const car = stage.querySelector(".car");
  if (!car) return;

  const count = stage.parentElement ? stage.parentElement.querySelector(".count") : null;
  const [prev, next] = stage.querySelectorAll(".nav");

  if (stage.classList.contains("s-wish")) {
    initWishDeck(stage, car, count, prev, next);
    return;
  }

  const loop = "loop" in stage.dataset;
  const start = "start" in stage.dataset;
  const items = () => [...car.children];
  const total = () => (loop ? items().length / 3 : items().length);

  /* Cache posisi scroll setiap slide agar handler scroll/rAF bebas layout thrashing */
  let cachedPositions = [];
  const measurePositions = () => {
    const padL = start ? (parseFloat(getComputedStyle(car).paddingLeft) || 0) : 0;
    const halfCar = car.clientWidth / 2;
    cachedPositions = items().map(el => (
      start ? el.offsetLeft - padL : el.offsetLeft + el.offsetWidth / 2 - halfCar
    ));
  };

  const posAt = i => cachedPositions[i] ?? 0;

  const current = () => {
    let best = 0;
    let bestDist = Infinity;
    const sl = car.scrollLeft;
    for (let i = 0; i < cachedPositions.length; i++) {
      const d = Math.abs(cachedPositions[i] - sl);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    return best;
  };

  const to = (i, smooth = true) => {
    if (!cachedPositions.length) measurePositions();
    if (i >= 0 && i < items().length) {
      car.scrollTo({ left: posAt(i), behavior: smooth ? "smooth" : "auto" });
    }
  };

  car.go = d => {
    const n = items().length;
    if (n < 2) return;
    const i = current() + d;
    if (loop || start) to(Math.max(0, Math.min(n - 1, i)));
    else to((i + n) % n);
  };

  let raf = 0;
  let jumpTimer = 0;
  let touching = false;

  car.mark = () => {
    raf = 0;
    const list = items();
    if (!list.length) return;
    if (cachedPositions.length !== list.length) measurePositions();
    const active = current();
    const t = total();

    list.forEach((el, i) => {
      el.classList.toggle("act", i === active);
    });

    if (count && t) count.textContent = `${(active % t) + 1} / ${t}`;
    stage.classList.toggle("single", t < 2);
    if (start && prev && next) {
      prev.disabled = car.scrollLeft < 4;
      next.disabled = car.scrollLeft > car.scrollWidth - car.clientWidth - 4;
    }
  };

  const recenter = () => {
    if (!loop || touching) return;
    const t = total();
    if (!t) return;
    const i = current();
    if (i >= t && i < 2 * t) return;
    car.style.scrollSnapType = "none";
    car.scrollLeft = posAt((i % t) + t);
    requestAnimationFrame(() => {
      car.style.scrollSnapType = "";
      car.mark();
    });
  };

  car.addEventListener("scroll", () => {
    raf = raf || requestAnimationFrame(car.mark);
    clearTimeout(jumpTimer);
    jumpTimer = setTimeout(recenter, 170);
  }, { passive: true });

  car.addEventListener("touchstart", () => {
    touching = true;
  }, { passive: true });

  car.addEventListener("touchend", () => {
    touching = false;
    clearTimeout(jumpTimer);
    jumpTimer = setTimeout(recenter, 260);
  }, { passive: true });

  let resizeRaf = 0;
  addEventListener("resize", () => {
    if (resizeRaf) return;
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0;
      measurePositions();
      car.mark && car.mark();
    });
  }, { passive: true });

  stage.addEventListener("click", e => {
    const btn = e.target.closest(".nav");
    if (btn) car.go(+btn.dataset.d);
  });

  car.addEventListener("keydown", e => {
    if (e.key === "ArrowLeft") car.go(-1);
    if (e.key === "ArrowRight") car.go(1);
  });

  measurePositions();
  if (loop) to(total(), false);
  else car.scrollLeft = 0;
  car.mark();

  const pp = stage.querySelector(".pp");
  const ms = +stage.dataset.auto;
  if (ms && !reduceMotion) {
    let paused = false;
    let visible = true;
    trackObserver(new IntersectionObserver(es => { visible = es[0].isIntersecting; })).observe(stage);

    if (pp) {
      pp.onclick = () => {
        paused = !paused;
        pp.innerHTML = ic(paused ? "play" : "pause");
        pp.setAttribute("aria-pressed", String(paused));
        pp.setAttribute("aria-label", paused ? "Putar geser otomatis" : "Jeda geser otomatis");
      };
    }

    let autoTimer = 0;
    const arm = () => {
      clearTimeout(autoTimer);
      autoTimer = setTimeout(tick, ms);
    };
    const tick = () => {
      const canMove = !(paused || !visible || document.hidden || touching || car.matches(":hover, :focus-within"));
      if (canMove) {
        car.go(1);
        clearTimeout(autoTimer);
        autoTimer = setTimeout(arm, 700);
      } else {
        arm();
      }
    };
    trackCleanup(() => { clearTimeout(autoTimer); if (resizeRaf) cancelAnimationFrame(resizeRaf); });
    ["pointerdown", "wheel", "keydown", "touchstart"].forEach(ev => stage.addEventListener(ev, arm, { passive: true }));
    arm();
  }
}

/**
 * Menginisialisasi semua slider yang ada di halaman
 */
function initAllStages() {
  $$(".stage").forEach(initStage);
}

/* ====== 7c. TIMELINE "THE JOURNEY" ======
   Garis terisi mengikuti scroll: tumbuh ke bawah saat turun, menyusut saat
   naik. Titik menyala ketika garis mencapainya. Posisi dihitung dari elemen
   titik sebenarnya, jadi sejajar di semua ukuran layar. */
const TL = { el: null, track: null, line: null, items: [], offs: [], lit: [], top: 0, len: 1, docTop: 0, active: false, raf: 0, lastP: -1 };

function layoutTimeline() {
  const t = TL;
  if (!t.el) return;
  t.items = [...t.el.querySelectorAll(".tl-item")];
  if (!t.items.length) return;
  const ys = t.items.map(it => it.offsetTop + it.querySelector(".tl-dot").offsetTop);
  t.top = ys[0];
  t.len = Math.max(1, ys[ys.length - 1] - ys[0]);
  t.offs = ys.map(y => y - ys[0]);
  /* Simpan posisi bagian di dokumen sekali saja. Saat menggulir cukup
     memakai scrollY, jadi tidak ada pembacaan layout paksa tiap bingkai. */
  t.docTop = t.el.getBoundingClientRect().top + scrollY;
  [t.track, t.line].forEach(el => {
    el.style.top = t.top + "px";
    el.style.height = t.len + "px";
  });
}

function updateTimeline() {
  const t = TL;
  t.raf = 0;
  if (!t.el || !t.items.length) return;
  const y = innerHeight * 0.62 - (t.docTop - scrollY + t.top);
  const p = Math.min(1, Math.max(0, y / t.len));
  if (Math.abs(p - t.lastP) > 0.0005) {
    t.line.style.transform = `scaleY(${p.toFixed(4)})`;
    t.lastP = p;
  }
  t.items.forEach((it, i) => {
    const on = y >= t.offs[i];
    if (on !== t.lit[i]) {
      t.lit[i] = on;
      it.classList.toggle("lit", on);
    }
  });
}

function initTimeline() {
  const el = $("#tl");
  if (!el || TL.el === el) return;
  TL.el = el;
  TL.track = el.querySelector(".tl-track");
  TL.line = el.querySelector(".tl-line");
  TL.lit = [];
  TL.lastP = -1;
  if (!TL.track || !TL.line) return;

  const queue = () => { if (!TL.raf) TL.raf = requestAnimationFrame(updateTimeline); };

  layoutTimeline();
  queue();

  trackObserver(new IntersectionObserver(es => {
    TL.active = es[0].isIntersecting;
    /* Saat bagian masuk layar, ukur ulang posisinya: gambar di atasnya bisa
       saja baru selesai dimuat dan menggeser halaman. */
    if (TL.active) layoutTimeline();
    queue(); /* satu pembaruan terakhir saat keluar layar agar garis berakhir di posisi yang benar */
  }, { rootMargin: "160px 0px" })).observe(el);

  addEventListener("scroll", () => { if (TL.active) queue(); }, { passive: true });

  if ("ResizeObserver" in window) {
    trackObserver(new ResizeObserver(() => { layoutTimeline(); queue(); })).observe(el);
  } else {
    addEventListener("resize", () => { layoutTimeline(); queue(); }, { passive: true });
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { layoutTimeline(); queue(); });
}


/* ====== 7d. THE JOURNEY (ACCORDION) ======
   Satu cerita terbuka pada satu waktu. Klik baris lain menutup baris
   sebelumnya, lalu panel baru tersapu masuk dari kiri ke kanan. */
function initJourney() {
  const el = $("#tl");
  if (!el || el.dataset.jr) return;
  el.dataset.jr = "1";

  el.addEventListener("click", e => {
    const head = e.target.closest(".jr-head");
    if (!head || !el.contains(head)) return;

    const item = head.closest(".jr-item");
    if (!item) return;
    const wasOpen = item.classList.contains("open");

    el.querySelectorAll(".jr-item.open").forEach(other => {
      other.classList.remove("open");
      const btn = other.querySelector(".jr-head");
      const panel = other.querySelector(".jr-panel");
      if (btn) btn.setAttribute("aria-expanded", "false");
      if (panel) panel.setAttribute("aria-hidden", "true");
    });

    if (!wasOpen) {
      item.classList.add("open");
      head.setAttribute("aria-expanded", "true");
      const panel = item.querySelector(".jr-panel");
      if (panel) panel.setAttribute("aria-hidden", "false");
    }

    /* Tinggi baris berubah; ukur ulang garis setelah animasi panel. */
    clearTimeout(el._lineTimer);
    el._lineTimer = setTimeout(layoutJourneyLine, 520);
  });
}


/* ====== 7e. GARIS THE JOURNEY ======
   Titik tanpa nomor menyala saat garis mencapainya. Warna garis dan titik
   bergerak mengikuti scroll dari deep pink ke pink lalu champagne cream.
   Posisi dihitung dari titik baris yang sebenarnya, jadi tetap sejajar di
   ponsel, tablet, dan desktop. */
const JR_STOPS = [[217, 85, 127], [234, 131, 167], [229, 207, 168]];
const JL = { el: null, track: null, line: null, items: [], offs: [], lit: [], top: 0, len: 1, docTop: 0, docTopMeasured: false, active: false, raf: 0, lastP: -1 };

/**
 * Mencampur warna palet deep pink → pink → champagne cream sesuai progres scroll.
 * @param {number} p Progres 0..1
 * @returns {string} Warna rgb()
 */
function journeyColor(p) {
  const x = Math.min(1, Math.max(0, p)) * (JR_STOPS.length - 1);
  const i = Math.min(JR_STOPS.length - 2, Math.floor(x));
  const f = x - i;
  const a = JR_STOPS[i];
  const b = JR_STOPS[i + 1];
  const c = a.map((v, k) => Math.round(v + (b[k] - v) * f));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

/**
 * Menyiapkan garis, butir cahaya, dan titik The Journey bila belum ada.
 */
function mountJourneyLine() {
  const el = $("#tl");
  if (!el) return null;

  if (!el.querySelector(":scope > .jr-track")) {
    const track = document.createElement("span");
    track.className = "jr-track";
    track.setAttribute("aria-hidden", "true");
    const line = document.createElement("span");
    line.className = "jr-line";
    line.setAttribute("aria-hidden", "true");
    el.prepend(track, line);
  }

  JL.el = el;
  JL.track = el.querySelector(":scope > .jr-track");
  JL.line = el.querySelector(":scope > .jr-line");
  return JL.track && JL.line ? JL.line : null;
}

/**
 * Menghitung posisi garis dari pusat titik tiap baris.
 */
function layoutJourneyLine() {
  const t = JL;
  if (!t.el || !mountJourneyLine()) return;
  if (t.inited && !t.active) return;
  t.items = [...t.el.querySelectorAll(".jr-item")];
  if (!t.items.length) return;

  /* Batch seluruh pembacaan geometri & gaya sebelum penulisan agar nol layout thrashing. */
  const dpr = window.devicePixelRatio || 1;
  const prevSnap = parseFloat(t.el.style.getPropertyValue("--jr-snap")) || 0;
  const jrRect = t.el.getBoundingClientRect();
  const rawRects = t.items.map(it => {
    const num = it.querySelector(".jr-dot, .jr-num");
    return (num || it).getBoundingClientRect();
  });
  const transforms = t.items.map(it => getComputedStyle(it).transform);
  const pts = rawRects.map((r, i) => {
    let dx = 0, dy = 0;
    const tr = transforms[i];
    if (tr && tr !== "none") {
      try {
        const m = new DOMMatrixReadOnly(tr);
        dx = m.m41;
        dy = m.m42;
      } catch (_) {}
    }
    return {
      x: r.left - jrRect.left + r.width / 2 - dx,
      y: r.top - jrRect.top + r.height / 2 - dy
    };
  });

  const rawX = pts[0].x - prevSnap;
  const x = Math.round(rawX * dpr) / dpr;

  t.top = pts[0].y;
  t.len = Math.max(1, pts[pts.length - 1].y - t.top);
  t.offs = pts.map(p => p.y - t.top);
  t.docTop = jrRect.top + scrollY;
  t.docTopMeasured = true;

  /* Batch seluruh penulisan gaya setelah pembacaan selesai. */
  t.el.style.setProperty("--jr-snap", `${(x - rawX).toFixed(3)}px`);

  t.items.forEach((it, i) => {
    const f = t.items.length > 1 ? i / (t.items.length - 1) : 0;
    it.style.setProperty("--dot-c", journeyColor(f));
  });

  [t.track, t.line].forEach(el => {
    el.style.left = x + "px";
    el.style.top = t.top + "px";
    el.style.height = t.len + "px";
  });

  t.lastP = -1;
  requestAnimationFrame(updateJourneyLine);
}

/**
 * Mengisi garis sesuai posisi scroll dan menyalakan titik saat garis
 * mencapainya. Titik memakai warna yang sama dengan garis agar menyatu.
 */
function updateJourneyLine() {
  const t = JL;
  t.raf = 0;
  if (!t.el || !t.items.length) return;

  /* Gunakan docTop yang telah diukur di layoutJourneyLine agar scroll rAF bebas layout thrashing. */
  if (!t.docTopMeasured) {
    t.docTop = t.el.getBoundingClientRect().top + scrollY;
    t.docTopMeasured = true;
  }
  const y = innerHeight * 0.62 - (t.docTop - scrollY + t.top);
  const p = Math.min(1, Math.max(0, y / t.len));

  if (Math.abs(p - t.lastP) > 0.0005) {
    t.line.style.transform = `scaleY(${p.toFixed(4)})`;
    t.lastP = p;
  }

  t.items.forEach((it, i) => {
    const on = y >= t.offs[i];
    if (on !== t.lit[i]) {
      t.lit[i] = on;
      it.classList.toggle("lit", on);
    }
  });
}

/**
 * Mengaktifkan garis The Journey dan pengamatannya saat scroll.
 */
function initJourneyLine() {
  if (!mountJourneyLine()) return;

  /* renderContent bisa dipanggil ulang saat koneksi gagal; cukup pasang
     pengamat sekali, lalu segarkan ukuran garisnya. */
  if (JL.inited) {
    JL.lit = [];
    JL.lastP = -1;
    layoutJourneyLine();
    updateJourneyLine();
    return;
  }
  JL.inited = true;
  JL.lit = [];
  JL.lastP = -1;

  const queue = () => { if (!JL.raf) JL.raf = requestAnimationFrame(updateJourneyLine); };

  layoutJourneyLine();
  queue();

  trackObserver(new IntersectionObserver(es => {
    JL.active = es[0].isIntersecting;
    if (JL.active) layoutJourneyLine();
    queue();
  }, { rootMargin: "160px 0px" })).observe(JL.el);

  /* Animasi masuk: rel dan titik tumbuh ke bawah, hanya satu kali saat
     bagian pertama kali terlihat. Kelas tidak dilepas lagi, jadi saat
     pengunjung menggulir naik garis tidak mengulang dari awal; ia hanya
     mengikuti posisi scroll (menyusut/tumbuh sesuai arah gulir). */
  if (!JL.entranceWatched) {
    JL.entranceWatched = true;
    if (reduceMotion) {
      JL.el.classList.add("jr-in");
    } else {
      const entrance = trackObserver(new IntersectionObserver(es => {
        if (es.some(en => en.isIntersecting)) {
          JL.el.classList.add("jr-in");
          entrance.disconnect();
        }
      }, { threshold: 0.22 }));
      entrance.observe(JL.el);
    }
  }

  addEventListener("scroll", () => { if (JL.active) queue(); }, { passive: true });

  if ("ResizeObserver" in window) {
    trackObserver(new ResizeObserver(() => { layoutJourneyLine(); queue(); })).observe(JL.el);
  } else {
    addEventListener("resize", () => { layoutJourneyLine(); queue(); }, { passive: true });
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => { layoutJourneyLine(); queue(); });
  }
}

/**
 * Menyisipkan lapisan cahaya matahari ke kartu agar masuk terasa 4D.
 */
function initDepthLayers() {
  const targets = $$(".venue-card, .rsvp-card, .s-gift .gift, #acara .evc, #cerita .jr-item, #pair .ph");
  targets.forEach(el => {
    if (!el || el.querySelector(":scope > .sun-sweep")) return;
    const sun = document.createElement("span");
    sun.className = "sun-sweep";
    sun.setAttribute("aria-hidden", "true");
    el.appendChild(sun);
  });
}


/* ====== 8. RSVP & WISHES ====== */
const demoWishes = [
  { nama: "firda", ucapan: "congrats" },
  { nama: "Keluarga Besar", hadir: "Hadir", ucapan: "Barakallahu lakuma wa baraka alaikuma wa jama'a bainakuma fii khair." }
];
const emptyWish = [{ nama: "Belum ada ucapan", hadir: "", ucapan: "Jadilah yang pertama mengirim doa dan ucapan." }];
let wishes = [];
let myWish = null;

/**
 * Menghasilkan markup kartu ucapan
 * @param {Object} w - Objek data ucapan
 * @returns {string} HTML string
 */
function wishCard(w, i = 0) {
  if (window.WeddingMVC && typeof window.WeddingMVC.renderWishCardHTML === "function") {
    return window.WeddingMVC.renderWishCardHTML(w, i);
  }
  const name = String(w.nama || "Tamu").trim();
  const initial = name.charAt(0).toUpperCase() || "?";
  return `<article class="card wish" style="--d:${Math.min(i, 8) * 45}ms">
    <div class="wish-top">
      <span class="avatar" aria-hidden="true">${esc(initial)}</span>
      <div class="wish-who">
        <b>${esc(name)}</b>
      </div>
    </div>
    <p>${esc(w.ucapan)}</p>
  </article>`;
}

/**
 * Menampilkan daftar ucapan ke elemen #wishes
 */
function drawWishes() {
  const wishesEl = $("#wishes");
  if (!wishesEl) return;
  const rawList = API
    ? (wishes.length ? wishes : emptyWish)
    : (wishes.length ? [...wishes, ...demoWishes] : demoWishes);
  const list = window.WeddingMVC && typeof window.WeddingMVC.applyWishOverrides === "function"
    ? window.WeddingMVC.applyWishOverrides(rawList)
    : rawList;
  const safeList = list.length ? list : emptyWish;
  wishesEl.innerHTML = safeList.map((w, i) => wishCard(w, i)).join("");
  if (wishesEl.refresh) wishesEl.refresh();
  else if (wishesEl.mark) wishesEl.mark();
}

/**
 * Memuat ucapan terbaru dari server atau Spreadsheet
 */
async function loadWishes() {
  if (API) {
    try {
      const res = await fetch(`${API}?action=wishes&t=${Date.now()}`, { cache: "no-store" });
      const data = await res.json();
      if (Array.isArray(data)) wishes = data.filter(w => w && w.ucapan).slice(0, 30);
    } catch (e) {}
  }
  drawWishes();
}

const RK = "rsvp:" + (KEY || KD || (TO ? "to:" + TO.toLowerCase() : "umum"));
const DID = (() => {
  try {
    let d = localStorage.getItem("did");
    if (!d) {
      d = crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
      localStorage.setItem("did", d);
    }
    return d;
  } catch (e) {
    return "x" + Math.random().toString(36).slice(2);
  }
})();

const savedRsvp = () => {
  if (_lockedRsvpSnapshot) return _lockedRsvpSnapshot;
  try {
    const raw = JSON.parse(localStorage.getItem(RK));
    if (raw && raw.hadir) lockRsvpSnapshot(raw);
    return _lockedRsvpSnapshot || raw;
  } catch (e) {
    return guest.rsvp || null;
  }
};

/**
 * Mengisi pilihan jumlah tamu strictly sesuai kuota terverifikasi server (mengabaikan ?pax= & edit DOM).
 */
function renderRsvpCount() {
  const max = Math.max(1, getAuthoritativeMaxPax());
  const j = $("#j");
  const jl = $("#jl");
  const rsvpHint = $("#rsvpHint");
  if (window.WeddingMVC && typeof window.WeddingMVC.renderRsvpCountControl === "function") {
    window.WeddingMVC.renderRsvpCountControl(j, jl, rsvpHint, max);
  } else {
    if (j) {
      j.innerHTML = Array.from({ length: max }, (_, i) =>
        `<option value="${i + 1}">${i + 1} orang</option>`
      ).join("");
      j.value = "1";
      j.dataset.maxPax = String(max);
    }
    if (jl) jl.textContent = "Jumlah tamu";
    if (rsvpHint) rsvpHint.textContent = "Mohon konfirmasi kehadiran sebelum hari acara.";
  }
}

/**
 * Menyiapkan form konfirmasi RSVP dan kapasitas tamu
 */
function setupRsvpForm() {
  const n = $("#n");
  if (n) {
    n.value = guest.name === "Tamu Undangan" ? "" : guest.name;
    n.readOnly = guest.name !== "Tamu Undangan";
  }
  renderRsvpCount();
  restoreRsvp();
}

/**
 * Menampilkan ringkasan jika tamu sudah pernah mengirim RSVP
 */
function restoreRsvp() {
  const r = savedRsvp();
  const form = $("#rsvpForm");

  const apply = () => {
    const sum = $("#sum");
    const rsvpCta = $("#rsvpCta");
    const sumTxt = $("#sumTxt");
    const sbtn = $("#sbtn");

    if (sum) sum.hidden = !r;
    if (rsvpCta) rsvpCta.hidden = true;
    if (form) form.hidden = !!r;

    if (r && sumTxt && sbtn) {
      const who = r.hadir === "Hadir"
        ? `Terima kasih, ${r.nama}. Kami mencatat konfirmasi kehadiran Anda untuk ${r.jumlah} orang.`
        : `Terima kasih atas kabarnya, ${r.nama}. Kami mendoakan yang terbaik untuk Anda.`;
      sumTxt.textContent = who;
      sbtn.innerHTML = ic("check") + " Simpan ucapan";
    } else if (sbtn) {
      sbtn.innerHTML = ic("check") + " Kirim konfirmasi";
    }
  };

  /* Tutup form dengan animasi yang sama halusnya seperti saat dibuka,
     lalu tampilkan ringkasan konfirmasi. */
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (form && !form.hidden && !reduce) {
    const formH = form.getBoundingClientRect().height;
    form.style.overflow = "hidden";
    const anim = form.animate(
      [
        { height: `${formH}px`, opacity: 1, transform: "none" },
        { height: "0px", opacity: 0, transform: "translateY(-6px)" }
      ],
      { duration: 320, easing: "cubic-bezier(.4,0,.2,1)", fill: "both" }
    );
    anim.onfinish = () => {
      anim.cancel();
      form.style.height = "";
      form.style.opacity = "";
      form.style.transform = "";
      form.style.overflow = "";
      apply();
    };
  } else {
    apply();
  }
}

let rsvpAnimating = false;

/**
 * Membuka form RSVP dengan cross-fade compositor & transisi kartu yang halus.
 */
function openRsvpForm({ focus = true } = {}) {
  const cta = $("#rsvpCta");
  const form = $("#rsvpForm");
  const card = form && form.closest(".rsvp-card");
  if (!form || rsvpAnimating) return;

  if (!form.hidden) {
    if (focus) {
      const n = $("#n");
      if (n) n.focus({ preventScroll: true });
    }
    return;
  }

  const reduce = reduceMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finishOpen = () => {
    rsvpAnimating = false;
    form.hidden = false;
    form.style.pointerEvents = "";
    form.style.opacity = "";
    form.style.transform = "";
    form.style.willChange = "";
    if (cta) {
      cta.hidden = true;
      cta.style.position = "";
      cta.style.inset = "";
      cta.style.pointerEvents = "";
      cta.style.opacity = "";
      cta.style.transform = "";
      cta.style.willChange = "";
    }
    if (card) {
      card.classList.remove("is-rsvp-transition");
      card.style.height = "";
      card.style.transition = "";
    }
    if (rsvpOpenBtn) rsvpOpenBtn.setAttribute("aria-expanded", "true");
    const closeBtn = $("#rsvpClose");
    if (closeBtn) closeBtn.setAttribute("aria-expanded", "true");
    if (focus) {
      const n = $("#n");
      if (n) n.focus({ preventScroll: true });
    }
  };

  if (reduce || !card) {
    finishOpen();
    return;
  }

  rsvpAnimating = true;
  const startH = card.getBoundingClientRect().height;
  const cardCS = getComputedStyle(card);
  const innerW = cta ? cta.offsetWidth : 0;

  card.classList.add("is-rsvp-transition");
  if (cta && !cta.hidden) {
    cta.style.position = "absolute";
    cta.style.top = cardCS.paddingTop;
    cta.style.left = cardCS.paddingLeft;
    if (innerW) cta.style.width = `${innerW}px`;
    cta.style.pointerEvents = "none";
    cta.style.willChange = "transform, opacity";
  }

  form.hidden = false;
  form.style.opacity = "0";
  form.style.transform = "translate3d(0, 10px, 0) scale(0.985)";
  form.style.willChange = "transform, opacity";
  const endH = card.getBoundingClientRect().height;

  card.style.height = `${startH}px`;
  card.style.transition = "height 0.4s cubic-bezier(0.22, 1, 0.36, 1)";

  requestAnimationFrame(() => {
    card.style.height = `${endH}px`;
    let ctaAnim = null;
    if (cta && !cta.hidden) {
      ctaAnim = cta.animate(
        [
          { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" },
          { opacity: 0, transform: "translate3d(0, -8px, 0) scale(0.985)" }
        ],
        { duration: 200, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "both" }
      );
    }
    const formAnim = form.animate(
      [
        { opacity: 0, transform: "translate3d(0, 10px, 0) scale(0.985)" },
        { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" }
      ],
      { duration: 340, delay: 70, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "both" }
    );
    let settled = false;
    const onDone = () => {
      if (settled) return;
      settled = true;
      formAnim.cancel();
      if (ctaAnim) ctaAnim.cancel();
      finishOpen();
    };
    formAnim.onfinish = onDone;
    setTimeout(onDone, 440);
  });
}

/**
 * Menutup formulir RSVP lewat tombol dropdown di dalam kotak form.
 * Menggunakan transisi compositor (opacity + transform) + glide tinggi kartu mulus.
 */
function closeRsvpForm() {
  const form = $("#rsvpForm");
  const cta = $("#rsvpCta");
  const card = form && form.closest(".rsvp-card");
  if (!form || form.hidden || rsvpAnimating) return;

  const reduce = reduceMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finishClose = () => {
    rsvpAnimating = false;
    form.hidden = true;
    form.style.position = "";
    form.style.top = "";
    form.style.left = "";
    form.style.width = "";
    form.style.pointerEvents = "";
    form.style.opacity = "";
    form.style.transform = "";
    form.style.willChange = "";
    if (cta) {
      cta.hidden = false;
      cta.style.opacity = "";
      cta.style.transform = "";
      cta.style.willChange = "";
    }
    if (card) {
      card.classList.remove("is-rsvp-transition");
      card.style.height = "";
      card.style.transition = "";
    }
    const closeBtn = $("#rsvpClose");
    if (closeBtn) closeBtn.setAttribute("aria-expanded", "false");
    const openBtn = $("#rsvpOpen");
    if (openBtn) {
      openBtn.setAttribute("aria-expanded", "false");
      try {
        openBtn.focus({ preventScroll: true });
      } catch (_) {}
    }
  };

  if (reduce || !card) {
    finishClose();
    return;
  }

  rsvpAnimating = true;
  const startH = card.getBoundingClientRect().height;
  const cardCS = getComputedStyle(card);
  const formW = form.offsetWidth;

  card.classList.add("is-rsvp-transition");
  form.style.position = "absolute";
  form.style.top = cardCS.paddingTop;
  form.style.left = cardCS.paddingLeft;
  if (formW) form.style.width = `${formW}px`;
  form.style.pointerEvents = "none";
  form.style.willChange = "transform, opacity";

  if (cta) {
    cta.hidden = false;
    cta.style.opacity = "0";
    cta.style.transform = "translate3d(0, 8px, 0) scale(0.985)";
    cta.style.willChange = "transform, opacity";
  }

  const endH = card.getBoundingClientRect().height;
  card.style.height = `${startH}px`;
  card.style.transition = "height 0.38s cubic-bezier(0.22, 1, 0.36, 1)";

  requestAnimationFrame(() => {
    card.style.height = `${endH}px`;

    const formAnim = form.animate(
      [
        { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" },
        { opacity: 0, transform: "translate3d(0, -10px, 0) scale(0.985)" }
      ],
      { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "both" }
    );

    let ctaAnim = null;
    if (cta) {
      ctaAnim = cta.animate(
        [
          { opacity: 0, transform: "translate3d(0, 8px, 0) scale(0.985)" },
          { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" }
        ],
        { duration: 280, delay: 90, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "both" }
      );
    }

    let settled = false;
    const onDone = () => {
      if (settled) return;
      settled = true;
      formAnim.cancel();
      if (ctaAnim) ctaAnim.cancel();
      finishClose();
    };

    if (ctaAnim) ctaAnim.onfinish = onDone;
    else formAnim.onfinish = onDone;
    setTimeout(onDone, 410);
  });
}

const rsvpOpenBtn = $("#rsvpOpen");
if (rsvpOpenBtn) {
  rsvpOpenBtn.onclick = () => openRsvpForm();
}

const rsvpCloseBtn = $("#rsvpClose");
if (rsvpCloseBtn) {
  rsvpCloseBtn.onclick = closeRsvpForm;
}

const editBtn = $("#edit");
if (editBtn) {
  editBtn.onclick = () => {
    const r = savedRsvp() || {};
    const n = $("#n");
    const k = $("#k");
    const u = $("#u");
    const j = $("#j");
    const sbtn = $("#sbtn");
    const sum = $("#sum");

    if (n) n.value = r.nama || n.value;
    if (k) k.value = r.hadir || "Hadir";
    if (u) u.value = r.ucapan || "";
    if (j && r.jumlah) j.value = String(r.jumlah);
    /* Kehadiran dan jumlah tamu hanya bisa diisi sekali; yang bisa diubah hanya ucapan. */
    if (k) k.disabled = true;
    if (j) j.disabled = true;
    if (sbtn) sbtn.innerHTML = ic("check") + " Simpan ucapan";
    if (sum) sum.hidden = true;
    openRsvpForm({ focus: false });
  };
}

const kSelect = $("#k");
if (kSelect) {
  kSelect.onchange = e => {
    const j = $("#j");
    const locked = savedRsvp();
    if (locked && locked.hadir) {
      e.target.value = locked.hadir;
      e.target.disabled = true;
      if (j) j.disabled = true;
      return;
    }
    if (j) j.disabled = e.target.value !== "Hadir";
  };
}

const jSelect = $("#j");
if (jSelect) {
  jSelect.onchange = e => {
    const locked = savedRsvp();
    if (locked && locked.hadir) {
      if (locked.jumlah) e.target.value = String(locked.jumlah);
      e.target.disabled = true;
      return;
    }
    const maxAllowed = getAuthoritativeMaxPax();
    const raw = Math.floor(Number(e.target.value));
    if (!Number.isFinite(raw) || raw < 1 || raw > maxAllowed) {
      renderRsvpCount();
      toast(`Jumlah tamu dibatasi maksimal ${maxAllowed} orang.`);
    }
  };
}

function openRsvpConfirmModal({ nama, hadir, jumlah }) {
  const modal = $("#rsvpConfirmModal");
  const okBtn = $("#rsvpConfirmOk");
  const cancelBtn = $("#rsvpConfirmCancel");
  if (!modal || !okBtn) return Promise.resolve(true);

  const namaEl = $("#rsvpConfirmNama");
  const hadirEl = $("#rsvpConfirmHadir");
  const jumlahEl = $("#rsvpConfirmJumlah");
  if (namaEl) namaEl.textContent = nama || "—";
  if (hadirEl) hadirEl.textContent = hadir || "—";
  if (jumlahEl) jumlahEl.textContent = hadir === "Hadir" ? `${jumlah} orang` : "-";

  const prevFocus = document.activeElement;
  modal.hidden = false;
  modal.setAttribute("aria-hidden", "false");
  document.body.classList.add("rsvp-modal-open");

  return new Promise(resolve => {
    let settled = false;
    const close = result => {
      if (settled) return;
      settled = true;
      modal.hidden = true;
      modal.setAttribute("aria-hidden", "true");
      document.body.classList.remove("rsvp-modal-open");
      modal.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKeydown);
      if (!result && prevFocus && typeof prevFocus.focus === "function") {
        try {
          prevFocus.focus({ preventScroll: true });
        } catch (_) {}
      }
      resolve(result);
    };
    const onClick = ev => {
      if (ev.target.closest("#rsvpConfirmOk")) close(true);
      else if (ev.target.closest("[data-rsvp-cancel]")) close(false);
    };
    const onKeydown = ev => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        close(false);
      }
    };
    modal.addEventListener("click", onClick);
    document.addEventListener("keydown", onKeydown);
    setTimeout(() => {
      if (cancelBtn && typeof cancelBtn.focus === "function") {
        try {
          cancelBtn.focus({ preventScroll: true });
        } catch (_) {}
      }
    }, 0);
  });
}

const rsvpForm = $("#rsvpForm");
if (rsvpForm) {
  rsvpForm.addEventListener("submit", async e => {
    e.preventDefault();
    const btn = $("#sbtn");
    const n = $("#n");
    const k = $("#k");
    const j = $("#j");
    const u = $("#u");
    const msg = $("#msg");

    const nama = n ? n.value.trim() : "";
    if (!nama) {
      if (n) n.focus();
      return;
    }
    /* Isian kedua dan seterusnya: kehadiran + jumlah selalu terkunci pada data server/isian pertama. */
    const maxAllowed = getAuthoritativeMaxPax();
    const first = savedRsvp();
    const hadir = first && first.hadir ? first.hadir : (k ? k.value : "Hadir");
    let jumlah = 0;
    if (first && first.hadir) {
      jumlah = first.hadir === "Hadir"
        ? Math.max(1, Math.min(maxAllowed, Math.floor(Number(first.jumlah) || 1)))
        : 0;
    } else if (hadir === "Hadir") {
      const requested = j ? Math.floor(Number(j.value)) : 1;
      if (!Number.isFinite(requested) || requested < 1 || requested > maxAllowed) {
        renderRsvpCount();
        if (msg) {
          msg.textContent = `Jumlah tamu tidak valid. Maksimal ${maxAllowed} orang.`;
          msg.className = "error";
        }
        return;
      }
      jumlah = requested;
    }
    const isFirstSubmission = !(first && first.hadir);
    if (isFirstSubmission) {
      const confirmed = await openRsvpConfirmModal({ nama, hadir, jumlah });
      if (!confirmed) return;
    }
    const data = {
      action: "rsvp",
      nama: first && first.nama ? first.nama : nama,
      hadir,
      jumlah,
      ucapan: u ? u.value.trim() : "",
      k: KEY || "",
      to: TO,
      kd: KD,
      d: DID
    };

    if (btn) {
      btn.disabled = true;
      var oldHTML = btn.innerHTML;
      btn.innerHTML = ic("send") + " Mengirim…";
    }
    if (msg) {
      msg.textContent = "";
      msg.className = "";
    }

    try {
      if (API) {
        const res = await fetch(API, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify(data)
        });
        const json = await res.json().catch(() => ({ ok: true }));
        if (json && json.ok === false) throw new Error(json.error || "Data ditolak server.");
        /* Server memakai isian pertama bila kehadiran sudah pernah dikirim dari perangkat lain. */
        if (json && json.kunci) {
          data.hadir = json.kunci.hadir;
          data.jumlah = json.kunci.jumlah;
        }
      }
      lockRsvpSnapshot(data);
      try {
        localStorage.setItem(RK, JSON.stringify(_lockedRsvpSnapshot || data));
      } catch (_) {}

      wishes = wishes.filter(w => w !== myWish);
      myWish = data.ucapan ? data : null;
      if (myWish) wishes.unshift(myWish);
      drawWishes();
      if (API) await loadWishes();
      restoreRsvp();

      if (msg) msg.textContent = API ? "" : "Mode demo: konfirmasi tersimpan di perangkat ini saja.";
      if (API) toast("Konfirmasi berhasil dikirim. Terima kasih!");
      else toast("Mode demo: data belum tersimpan ke Spreadsheet.");
    } catch (err) {
      if (msg) {
        const serverMsg = err && err.message && !/failed to fetch|networkerror|load failed/i.test(err.message);
        msg.textContent = serverMsg ? err.message : "Gagal mengirim. Periksa koneksi lalu coba lagi.";
        msg.classList.add("error");
      }
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = oldHTML;
      }
      return;
    }

    if (btn) {
      btn.disabled = false;
      btn.innerHTML = oldHTML;
    }
  });
}


/* ====== 10. COPY (SINGLE DELEGATED HANDLER + DEFERRED SIDE-EFFECTS) ====== */
document.addEventListener("click", e => {
  const bankBtn = e.target.closest("[data-c]");
  if (bankBtn) {
    const accounts = Array.isArray(CONFIG.accounts) ? CONFIG.accounts : [];
    const acc = accounts[+bankBtn.dataset.c];
    if (acc) {
      setTimeout(() => {
        copyText(acc.number || "").then(ok => toast(ok ? "Nomor tersalin" : "Gagal menyalin, salin manual"));
      }, 0);
    }
    return;
  }

  const giftAddrBtn = e.target.closest("[data-gift-address]");
  if (giftAddrBtn) {
    const addr = CONFIG.giftAddress && CONFIG.giftAddress.address ? String(CONFIG.giftAddress.address) : "";
    if (addr) {
      setTimeout(() => {
        copyText(addr).then(ok => toast(ok ? "Alamat tersalin" : "Gagal menyalin, salin manual"));
      }, 0);
    }
    return;
  }

  const copyBtn = e.target.closest("[data-copy]");
  if (copyBtn) {
    const loc = C.locations[+copyBtn.dataset.copy];
    if (loc) {
      setTimeout(() => {
        copyText(loc.address).then(ok => toast(ok ? "Alamat tersalin" : "Gagal menyalin, salin manual"));
      }, 0);
    }
  }
});

const topBtn = $("#topBtn");
if (topBtn) {
  topBtn.onclick = () => window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
}


/* ====== 11. AUDIO / MUSIC ====== */
const bgm = $("#bgm");
const audioBtn = $("#audioBtn");
const VOLUME = Math.min(1, Math.max(0, C.musicVolume ?? 0.7));

if (C.music && bgm) bgm.src = C.music;
if (bgm) {
  bgm.loop = true;
  bgm.volume = 0;
}

let wantMusic = true;
let resumeOnShow = false;
let fadeTimer;

const setAudioUI = playing => {
  if (!audioBtn) return;
  audioBtn.innerHTML = ic(playing ? "pause" : "music");
  audioBtn.classList.toggle("playing", playing);
  audioBtn.setAttribute("aria-pressed", String(playing));
};

if (bgm) {
  bgm.addEventListener("play", () => setAudioUI(true));
  bgm.addEventListener("pause", () => setAudioUI(false));
  bgm.addEventListener("error", () => toast("File musik tidak ditemukan: " + (bgm.getAttribute("src") || "")));
}

/**
 * Memudarkan (fade) volume latar musik secara halus
 * @param {number} target - Nilai volume tujuan (0 - 1)
 * @param {number} ms - Durasi transisi fade dalam milidetik
 * @param {Function} [done] - Callback setelah fade selesai
 */
function fadeVolume(target, ms = 1400, done) {
  if (!bgm) return;
  clearInterval(fadeTimer);
  const start = bgm.volume;
  const t0 = performance.now();
  fadeTimer = setInterval(() => {
    const k = Math.min(1, (performance.now() - t0) / ms);
    bgm.volume = start + (target - start) * k;
    if (k >= 1) {
      clearInterval(fadeTimer);
      done && done();
    }
  }, 50);
}

/**
 * Memulai pemutaran audio dengan fade in volume
 * @returns {Promise<boolean>} Status berhasil diputar
 */
async function playMusic() {
  if (!bgm) return false;
  try {
    await bgm.play();
    fadeVolume(VOLUME);
    return true;
  } catch (e) {
    return false;
  }
}

/**
 * Memasang pendengar gestur pertama pengguna untuk membuka proteksi autoplay browser
 */
function unlockMusicOnGesture() {
  const events = ["pointerdown", "touchend", "keydown"];
  const handler = () => {
    events.forEach(x => removeEventListener(x, handler));
    if (wantMusic && bgm && bgm.paused) playMusic();
  };
  events.forEach(x => addEventListener(x, handler, { passive: true }));
}

/**
 * Memulai musik jika diizinkan dan audio belum berjalan
 */
function startMusic() {
  if (!bgm || !wantMusic || !bgm.paused) return;
  playMusic().then(ok => {
    if (!ok) {
      toast("Ketuk layar untuk memutar musik");
      unlockMusicOnGesture();
    }
  });
}

if (audioBtn) {
  audioBtn.onclick = () => {
    if (!bgm) return;
    if (bgm.paused) {
      wantMusic = true;
      playMusic().then(ok => ok || toast("Musik tidak dapat diputar"));
    } else {
      wantMusic = false;
      fadeVolume(0, 350, () => bgm.pause());
    }
  };
}

document.addEventListener("visibilitychange", () => {
  if (!bgm) return;
  if (document.hidden) {
    if (!bgm.paused) {
      resumeOnShow = true;
      bgm.pause();
    }
  } else if (resumeOnShow) {
    resumeOnShow = false;
    if (wantMusic) bgm.play().catch(() => {});
  }
});


/* ====== 12. ANIMATIONS (REVEAL, TILT) ====== */
const revealObserver = new IntersectionObserver(entries => {
  entries.forEach(entry => {
    /* Satu arah: setelah masuk layar, kelas is-in dipertahankan. Toggle
       dua arah membuat transform reveal mengayun elemen melewati threshold
       berulang kali di bawah halaman sehingga border kartu bergetar. */
    if (!entry.isIntersecting) return;
    entry.target.classList.add("is-in");
    revealObserver.unobserve(entry.target);
  });
}, { threshold: 0.04, rootMargin: "0px 0px 220px 0px" });

let revealStarted = false;

/**
 * Mendaftarkan elemen .reveal ke IntersectionObserver
 * @param {HTMLElement|Document} scope - Lingkup pencarian elemen reveal
 */
function observeReveals(scope = document) {
  if (!revealStarted) return;
  /* Elemen berhenti diamati setelah reveal pertama; tidak ada toggle balik. */
  scope.querySelectorAll(".reveal").forEach(el => revealObserver.observe(el));
}

/**
 * Mengaktifkan pengamatan reveal elemen saat undangan dibuka
 */
function startReveals() {
  revealStarted = true;
  observeReveals();
  initSectionFlow();
}

let sectionFlowObserver = null;
let sectionFlowVisited = new WeakSet();
function initSectionFlow() {
  if (sectionFlowObserver || reduceMotion || !("IntersectionObserver" in window)) return;

  const sections = [...document.querySelectorAll("main > section")];
  if (!sections.length) return;

  const update = (sec, entry) => {
    if (!document.body.classList.contains("open")) return;
    const vh = entry.intersectionRect ? entry.intersectionRect.height : 0;
    const boxH = entry.boundingClientRect ? entry.boundingClientRect.height : innerHeight;
    const base = Math.max(1, Math.min(innerHeight, boxH || innerHeight));
    const ratio = vh / base;

    if (entry.isIntersecting && ratio >= 0.6) {
      sectionFlowVisited.add(sec);
      sec.classList.remove("sec-out-up", "sec-out-down");
      sec.classList.add("sec-in");
      return;
    }

    if (sectionFlowVisited.has(sec) && (!entry.isIntersecting || ratio <= 0.12)) {
      const top = entry.boundingClientRect ? entry.boundingClientRect.top : 0;
      sec.classList.remove("sec-in", "sec-out-up", "sec-out-down");
      sec.classList.add(top < 0 ? "sec-out-up" : "sec-out-down");
    }
  };

  sectionFlowObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => update(entry.target, entry));
  }, { threshold: [0, 0.12, 0.6, 0.75] });

  sections.forEach(sec => sectionFlowObserver.observe(sec));
}

function resetSectionFlow() {
  if (sectionFlowObserver) {
    sectionFlowObserver.disconnect();
    sectionFlowObserver = null;
  }
  sectionFlowVisited = new WeakSet();
  $$("main > section").forEach(sec => sec.classList.remove("sec-in", "sec-out-up", "sec-out-down"));
}

/**
 * Inisialisasi efek 3D tilt interaktif dengan akselerasi GPU (requestAnimationFrame).
 * Dijalankan pada kursor desktop halus, dan dilewati untuk .gift agar kartu hadiah tetap stabil.
 * @param {HTMLElement|Document} scope - Lingkup pencarian elemen tilt
 */
function initTilt(scope = document) {
  return; /* dinonaktifkan: efeknya tertimpa gaya reveal dan hanya menambah beban CPU */
  if (!finePointer || reduceMotion) return;
  const tiltElements = scope.querySelectorAll(".tilt:not([data-tilt]):not(.gift)");

  tiltElements.forEach(el => {
    el.dataset.tilt = "1";
    let rect = null;
    let tiltRaf = 0;
    let lastX = 0;
    let lastY = 0;
    const invalidate = () => { rect = null; };
    addEventListener("scroll", invalidate, { passive: true });
    addEventListener("resize", invalidate, { passive: true });

    el.addEventListener("pointerenter", () => {
      rect = el.getBoundingClientRect();
    }, { passive: true });

    el.addEventListener("pointermove", e => {
      lastX = e.clientX;
      lastY = e.clientY;
      if (tiltRaf) return;

      tiltRaf = requestAnimationFrame(() => {
        tiltRaf = 0;
        if (!rect) rect = el.getBoundingClientRect();
        const x = (lastX - rect.left) / (rect.width || 1) - 0.5;
        const y = (lastY - rect.top) / (rect.height || 1) - 0.5;
        const rx = (-y * 12).toFixed(2);
        const ry = (x * 12).toFixed(2);
        const mx = ((x + 0.5) * 100).toFixed(1) + "%";
        const my = ((y + 0.5) * 100).toFixed(1) + "%";

        el.style.setProperty("--rx", `${rx}deg`);
        el.style.setProperty("--ry", `${ry}deg`);
        el.style.setProperty("--ty", "-6px");
        el.style.setProperty("--tz", "16px");
        el.style.setProperty("--mx", mx);
        el.style.setProperty("--my", my);
      });
    }, { passive: true });

    el.addEventListener("pointerleave", () => {
      if (tiltRaf) {
        cancelAnimationFrame(tiltRaf);
        tiltRaf = 0;
      }
      rect = null;
      el.style.setProperty("--rx", "0deg");
      el.style.setProperty("--ry", "0deg");
      el.style.setProperty("--ty", "0px");
      el.style.setProperty("--tz", "0px");
      el.style.setProperty("--mx", "50%");
      el.style.setProperty("--my", "0%");
    }, { passive: true });
  });
}

/* ====== 12a. ANIMASI POINTER — KARTU AKAD NIKAH, RESEPSI & HADIAH ======
   Kartu diam di tempat; hanya cahaya lembut + garis tepi yang menyala
   mengikuti titik pointer. Berlaku untuk mouse, pena, dan sentuhan (saat ditekan).
   Efek baru aktif setelah animasi "reveal" kartu selesai (kelas .pt-ready),
   supaya tidak bertabrakan dengan transform reveal. Hanya mengubah variabel
   CSS lewat requestAnimationFrame, sehingga ringan. */
const pointerRectInvalidators = new Set();
let pointerInvalidationBound = false;

function initEventPointer(scope = document) {
  if (reduceMotion) return;

  if (!pointerInvalidationBound) {
    pointerInvalidationBound = true;
    const invalidateAll = () => pointerRectInvalidators.forEach(fn => fn());
    addEventListener("scroll", invalidateAll, { passive: true });
    addEventListener("resize", invalidateAll, { passive: true });
  }

  scope.querySelectorAll(".evc, .gift").forEach(card => {
    if (card.dataset.pfx) return;
    card.dataset.pfx = "1";

    let rect = null;
    let last = null;
    let raf = 0;
    pointerRectInvalidators.add(() => { rect = null; });

    const arm = () => {
      if (card.classList.contains("is-in")) card.classList.add("pt-ready");
    };
    card.addEventListener("transitionend", e => {
      if (e.target === card && e.propertyName === "transform") arm();
    });

    const paint = () => {
      raf = 0;
      if (!last) return;
      if (!rect) rect = card.getBoundingClientRect();
      const x = Math.min(1, Math.max(0, (last.clientX - rect.left) / (rect.width || 1)));
      const y = Math.min(1, Math.max(0, (last.clientY - rect.top) / (rect.height || 1)));
      const s = card.style;
      s.setProperty("--mx", (x * 100).toFixed(1) + "%");
      s.setProperty("--my", (y * 100).toFixed(1) + "%");
    };

    const reset = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      last = null;
      rect = null;
      card.classList.remove("pt-on", "pt-press");
      ["--mx", "--my"].forEach(k => card.style.removeProperty(k));
    };

    card.addEventListener("pointerenter", e => {
      arm();
      if (!card.classList.contains("pt-ready")) return;
      rect = null;
      last = e;
      card.classList.add("pt-on");
      raf = raf || requestAnimationFrame(paint);
    }, { passive: true });

    card.addEventListener("pointermove", e => {
      if (!card.classList.contains("pt-on")) return;
      last = e;
      raf = raf || requestAnimationFrame(paint);
    }, { passive: true });

    card.addEventListener("pointerdown", e => {
      arm();
      if (!card.classList.contains("pt-ready")) return;
      if (!card.classList.contains("pt-on")) {
        rect = null;
        card.classList.add("pt-on");
      }
      last = e;
      card.classList.add("pt-press");
      raf = raf || requestAnimationFrame(paint);
    }, { passive: true });

    const release = e => {
      card.classList.remove("pt-press");
      if (e.pointerType && e.pointerType !== "mouse") setTimeout(reset, 380);
    };
    card.addEventListener("pointerup", release, { passive: true });
    card.addEventListener("pointercancel", () => reset(), { passive: true });
    card.addEventListener("pointerleave", () => reset(), { passive: true });
  });
}

/* ====== 12a-2. BUKU ACARA: ANIMASI BUKU SEMUA LINK & SEMUA VIEWPORT ======
   Siklus masuk saat scroll ke #acara, menutup/menghilang saat keluar viewport,
   dan masuk kembali saat di-scroll ulang.
   - Compositor-only (transform & opacity)
   - Zero getBoundingClientRect() / offsetHeight reads
   - will-change hanya aktif selama transisi (.is-book-animating) lalu dibersihkan */
let bookAnimTimer = 0;
function setBookState(ev, isOpen) {
  if (!ev) return;
  const wasOpen = ev.classList.contains("book-in");
  if (wasOpen === isOpen) return;
  ev.classList.add("is-book-animating");
  ev.classList.toggle("book-in", isOpen);
  clearTimeout(bookAnimTimer);
  bookAnimTimer = setTimeout(() => {
    ev.classList.remove("is-book-animating");
  }, 1520);
}

function initEventBook(scope = document) {
  const ev = scope && scope.matches && scope.matches(".ev")
    ? scope
    : (scope.querySelector && scope.querySelector(".ev"));
  if (!ev || ev.dataset.bookWatch) return;
  ev.dataset.bookWatch = "1";

  if (reduceMotion || !("IntersectionObserver" in window)) {
    ev.classList.add("book-in");
    return;
  }

  const io = trackObserver(new IntersectionObserver(entries => {
    const entry = entries[entries.length - 1];
    if (!entry) return;
    if (entry.isIntersecting && entry.intersectionRatio >= 0.16) {
      setBookState(ev, true);
    } else if (!entry.isIntersecting || entry.intersectionRatio <= 0.01) {
      setBookState(ev, false);
    }
  }, { threshold: [0, 0.16], rootMargin: "-4% 0px -4% 0px" }));
  io.observe(ev);
  trackCleanup(() => clearTimeout(bookAnimTimer));
}

/* ====== 12b. AKSEN BUNGA SAKURA ======
   Ranting sakura menempel di sudut elemen. Muncul (mekar) saat elemen pertama
   kali terlihat, lalu bergoyang pelan seperti tertiup angin selama elemen ada
   di layar. Di luar layar animasi dijeda agar hemat baterai. */
const FLORAL_ART = `<svg viewBox="0 0 240 240" aria-hidden="true" focusable="false"><g class="wind">
<circle class="halo" cx="118" cy="62" r="78" fill="url(#flHalo)"/>
<path d="M-8 14C40 12 84 28 126 66S190 128 214 186" fill="none" stroke="#8a6b6f" stroke-width="2.6" stroke-linecap="round"/>
<g transform="translate(104 50)"><path class="lf" style="--bd:0s" d="M0 0c6-8 16-10 24-6-5 8-15 10-24 6z" fill="#9db9d3"/></g><g transform="translate(160 106)"><path class="lf" style="--bd:-1.1s" d="M0 0c8-5 18-3 23 3-8 6-18 5-23-3z" fill="#9db9d3"/></g><g transform="translate(196 150)"><path class="lf" style="--bd:-2.2s" d="M0 0c4-8 12-12 20-9-2 9-11 13-20 9z" fill="#9db9d3"/></g>
<g class="tw tw1" style="transform-origin:58px 20px"><path d="M58 20C74 4 98 0 120 12" fill="none" stroke="#8a6b6f" stroke-width="1.8" stroke-linecap="round"/>
<g transform="translate(119 12)"><g class="br" style="--bd:0s"><use href="#fl-bloom" transform="rotate(20) scale(.85)"/></g></g>
<ellipse cx="138" cy="24" rx="2.3" ry="3.6" fill="#f7b6ca" transform="rotate(-30 138 24)"/></g>
<g transform="translate(86 34)"><g class="br" style="--bd:-1.3s"><use href="#fl-bloom" transform="rotate(40) scale(.8)"/></g></g>
<g transform="translate(127 67)"><g class="br" style="--bd:-2.6s"><use href="#fl-bloom" transform="rotate(8) scale(1.05)"/></g></g>
<g class="tw tw2" style="transform-origin:136px 76px"><path d="M136 74C158 66 178 72 192 88" fill="none" stroke="#8a6b6f" stroke-width="1.8" stroke-linecap="round"/>
<g transform="translate(191 88)"><g class="br" style="--bd:-0.7s"><use href="#fl-bloom" transform="rotate(-10) scale(.85)"/></g></g>
<ellipse cx="170" cy="62" rx="2.3" ry="3.6" fill="#f7b6ca" transform="rotate(20 170 62)"/></g>
<g transform="translate(214 186)"><g class="br" style="--bd:-1.9s"><use href="#fl-bloom" transform="rotate(30) scale(.8)"/></g></g>
</g></svg>`;

/* Ranting bingkai sampul: dua batang menyusuri sisi atas dan sisi kiri bingkai
   (bergelombang melintasi garis), dengan kuntum, daun, dan tunas di sepanjang batang.
   Titik (0,0) = sudut bingkai; sudut lain didapat dengan pencerminan (CSS). */
const bloomG = (x, y, r, s, d, sway) => `<g transform="translate(${x} ${y})"><g class="br${sway ? " sway" : ""}" style="--bd:${d}s"><use href="#fl-bloom" transform="rotate(${r}) scale(${s})"/></g></g>`;
const leafG = (x, y, r, d) => `<g transform="translate(${x} ${y}) rotate(${r})"><path class="lf" style="--bd:${d}s" d="M0 0c6-8 16-10 24-6-5 8-15 10-24 6z" fill="#9db9d3"/></g>`;
const budG = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M0 5C-3.6 2 -4 -4 0 -7 4 -4 3.6 2 0 5Z" fill="#f7b6ca" stroke="#ea83a7" stroke-width=".4"/><path d="M0 -6C.6 -3 .6 1 0 3.6" stroke="#d9557f" stroke-width=".4" stroke-linecap="round" fill="none"/></g>`;
const COVER_ART = `<svg viewBox="0 0 260 260" aria-hidden="true" focusable="false"><g class="wind">
<circle class="halo" cx="46" cy="46" r="96" fill="url(#flHalo)" style="transform-origin:46px 46px"/>
<g class="tw tw1" style="transform-origin:0px 0px">
<path d="M-6 -4C34 -12 62 16 104 6S170 -10 214 10" fill="none" stroke="#8a6b6f" stroke-width="2.2" stroke-linecap="round"/>
<path d="M104 6C116 -8 132 -14 150 -9" fill="none" stroke="#8a6b6f" stroke-width="1.5" stroke-linecap="round"/>
<path d="M170 -4C180 -14 192 -18 204 -15" fill="none" stroke="#8a6b6f" stroke-width="1.3" stroke-linecap="round"/>
${leafG(56, 8, -22, 0)}${leafG(126, -4, 24, -1.2)}${leafG(180, -6, -16, -0.6)}
${bloomG(78, 13, 30, 0.9, -1.4, 1)}${bloomG(152, -9, -20, 0.78, -2.6)}${bloomG(214, 10, 15, 0.62, -0.8)}${bloomG(206, -15, 40, 0.5, -3.2)}
${budG(122, -15, -30)}${budG(36, -9, 20)}${budG(190, 6, 10)}
</g>
<g class="tw tw2" style="transform-origin:0px 0px">
<path d="M-4 -6C-12 34 16 62 6 104S-10 170 10 214" fill="none" stroke="#8a6b6f" stroke-width="2.2" stroke-linecap="round"/>
<path d="M6 104C-8 116 -14 132 -9 150" fill="none" stroke="#8a6b6f" stroke-width="1.5" stroke-linecap="round"/>
<path d="M-4 170C-14 180 -18 192 -15 204" fill="none" stroke="#8a6b6f" stroke-width="1.3" stroke-linecap="round"/>
${leafG(8, 56, 112, -0.4)}${leafG(-4, 126, 66, -1.8)}${leafG(-6, 180, 106, -2.4)}
${bloomG(13, 78, -30, 0.9, -2.1, 1)}${bloomG(-9, 152, 20, 0.78, -0.5)}${bloomG(10, 214, -15, 0.62, -1.7)}${bloomG(-15, 206, -40, 0.5, -2.9)}
${budG(-15, 122, 60)}${budG(-9, 36, 70)}${budG(6, 190, 80)}
</g>
${bloomG(10, 10, 12, 1.25, 0, 1)}${bloomG(38, 0, -8, 0.7, -2)}${bloomG(0, 38, 8, 0.7, -3.4)}
</g></svg>`;

/* Ranting di bagian isi undangan baru "mekar" setelah pengunjung benar-benar
   menggulir dan ranting itu sendiri terlihat di layar (bukan sekadar bagian
   induknya mulai tampak). Ranting di sampul mekar saat sampul tampil. */
let floralScrolled = false;
const floralPending = [];

function bloomVisibleFlorals() {
  if (!floralScrolled || !document.body.classList.contains("open")) return;
  floralPending.forEach(f => { if (f.visible) f.el.classList.add("in"); });
}

addEventListener("scroll", () => {
  if (!floralScrolled && scrollY > 24) {
    floralScrolled = true;
    bloomVisibleFlorals();
  }
}, { passive: true });

/* Rumpun sakura simpel untuk aksen kartu: 2 kuntum, 1 kuncup,
   dan 2 daun halus agar proporsional dan tidak menutupi foto. */
const FLOWER_ART = `<svg viewBox="0 0 200 200" aria-hidden="true" focusable="false"><g class="wind">
<circle class="halo" cx="72" cy="72" r="56" fill="url(#flHalo)"/>
<g class="tw tw1">
<g opacity=".88">
<g transform="translate(96 86) rotate(-26)"><path class="lf" style="--bd:-1.4s" d="M0 0c6-8 16-9 24-5-5 8-15 10-24 5z" fill="#9db9d3"/></g>
<g transform="translate(38 96) rotate(56)"><path class="lf" style="--bd:-2.1s" d="M0 0c6-8 16-9 24-5-5 8-15 10-24 5z" fill="#a9c1d8"/></g>
</g>
${bloomG(68, 68, 8, 2.3, 0)}${bloomG(114, 38, -18, 1.45, -1.2)}
${budG(44, 114, 24)}
</g>
</g></svg>`;

const coverFlorals = [];

/* Decode aset sampul lebih dulu supaya bingkai bunga tidak sempat berkedip
   saat .in dipasang di tengah animasi tirai. */
function primeCoverArt() {
  const urls = [];
  if (C.floralImg) urls.push(C.floralImg);
  if (CONFIG.venuePhoto) urls.push(CONFIG.venuePhoto);
  urls.forEach(src => {
    const im = new Image();
    im.decoding = "async";
    im.src = src;
    if (im.decode) im.decode().catch(() => {});
  });
  const coverImg = document.querySelector("#slides img.on");
  if (coverImg && coverImg.decode) coverImg.decode().catch(() => {});
}

const floralHostItems = new WeakMap();
const floralPendingMap = new WeakMap();
let floralRunObserver = null;
let floralBloomObserver = null;

function initFloral() {
  /* Sampul memakai ilustrasi ranting utuh. Foto mempelai dan kartu acara
     memakai rumpun bunga sakura di sudut luar bingkai agar seragam. */
  const groups = [
    [".cover-frame", "tl tr bl br", "branch"],
    ["#pair .person .ph", "tl bl", "flower"],
    ["#ev", "tl tr bl br", "flower"],
    [".s-event", "tl tr", "flower"]
  ];

  if (!floralRunObserver && "IntersectionObserver" in window) {
    floralRunObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        const items = floralHostItems.get(entry.target);
        if (!items) return;
        const on = entry.isIntersecting && !reduceMotion && !document.hidden;
        items.forEach(el => el.classList.toggle("run", on));
      });
    }, { threshold: 0.08 });
  }

  if (!floralBloomObserver && "IntersectionObserver" in window) {
    floralBloomObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        const f = floralPendingMap.get(entry.target);
        if (!f) return;
        f.visible = entry.isIntersecting;
      });
      bloomVisibleFlorals();
    }, { threshold: 0.25 });
  }

  groups.forEach(([sel, pos, kind]) => {
    $$(sel).forEach(host => {
      if (!host || host.dataset.fl) return;
      host.dataset.fl = "1";
      const isCover = kind === "branch";
      const hasBranch = kind === "branch" || kind === "pair-branch";
      const positions = sel === "#pair .person .ph"
        ? ["tl", "tr", "bl", "br"]
        : pos.split(" ");
      const items = positions.map(p => {
        const el = document.createElement("span");
        el.className = `floral ${kind} ${p}`;
        el.setAttribute("aria-hidden", "true");
        el.innerHTML = `<span class="fl-in">${isCover
          ? (C.floralImg ? `<img src="${esc(C.floralImg)}" alt="" draggable="false" decoding="async">` : COVER_ART)
          : (hasBranch ? COVER_ART : FLOWER_ART)}</span>`;
        host.appendChild(el);
        return el;
      });

      floralHostItems.set(host, items);
      if (floralRunObserver) {
        floralRunObserver.observe(host);
      } else if (!reduceMotion) {
        items.forEach(el => el.classList.add("run"));
      }

      if (isCover) {
        coverFlorals.push(...items);
        if (document.body.classList.contains("env-open")) {
          items.forEach(el => el.classList.add("in"));
        }
        return;
      }

      items.forEach(el => {
        const f = { el, visible: false };
        floralPending.push(f);
        floralPendingMap.set(el, f);
        if (floralBloomObserver) floralBloomObserver.observe(el);
      });
    });
  });

  const closingFlorals = document.querySelector("#hadiah > .closing-florals");
  if (closingFlorals && !closingFlorals.dataset.cfWatch) {
    closingFlorals.dataset.cfWatch = "1";
    let closingVisible = false;
    const syncClosingMotion = () => {
      const active = closingVisible && !reduceMotion && !document.hidden;
      closingFlorals.classList.toggle("is-visible", active);
    };
    if ("IntersectionObserver" in window && !reduceMotion) {
      const cfObserver = new IntersectionObserver(entries => {
        closingVisible = Boolean(entries[0] && entries[0].isIntersecting);
        syncClosingMotion();
      }, { threshold: 0.05 });
      cfObserver.observe(closingFlorals);
    }
    document.addEventListener("visibilitychange", syncClosingMotion);
  }

  if (!initFloral._visBound) {
    initFloral._visBound = true;
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        $$(".floral.run").forEach(el => el.classList.remove("run"));
      }
    });
  }
}


/* ====== 12c. HUJAN BUNGA SAKURA ======
   Hujan bunga sakura kecil (5 kelopak dari assets/img/bunga-satu.webp) saja,
   tanpa bentuk love/kelopak tunggal. Satu sprite diraster sekali ke kanvas kecil
   lalu digambar ulang dengan setTransform tanpa save/restore atau shadowBlur. */
function initPetals() {
  const cv = $("#petals");
  if (!cv || reduceMotion) return;
  const ctx = cv.getContext("2d", { alpha: true });
  if (!ctx) return;

  const lowEnd = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 4) <= 2;
  const MAX_N = lowEnd ? 40 : 78;
  const computeTargetCount = (w, h) => {
    if (w < 420) return lowEnd ? 24 : 40;               /* ponsel kecil */
    if (w < 600) return lowEnd ? 28 : 48;               /* ponsel standar */
    if (h < 520 && w < 920) return lowEnd ? 26 : 44;    /* ponsel lanskap */
    if (w < 1024) return lowEnd ? 34 : 62;              /* tablet */
    return MAX_N;                                       /* desktop / layar lebar */
  };

  let DPR = Math.min(devicePixelRatio || 1, lowEnd ? 1 : 1.25);
  let W = innerWidth, H = innerHeight;
  let targetN = computeTargetCount(W, H);
  let activeCount = targetN;
  let minCount = Math.max(16, Math.round(targetN * 0.65));
  let sized = false;
  let ps = null;

  const resize = () => {
    const nextW = innerWidth;
    const nextH = innerHeight;
    /* Abaikan perubahan tinggi kecil (bilah alamat ponsel naik-turun) agar kanvas tidak dialokasikan ulang */
    if (sized && W === nextW && Math.abs(H - nextH) < 120) return;
    const prevW = W || nextW;
    sized = true;
    W = nextW;
    H = nextH;
    DPR = Math.min(devicePixelRatio || 1, lowEnd ? 1 : 1.25);
    cv.width = Math.round(W * DPR);
    cv.height = Math.round(H * DPR);
    targetN = computeTargetCount(W, H);
    minCount = Math.max(16, Math.round(targetN * 0.65));
    activeCount = targetN;
    if (ps && prevW > 0 && prevW !== W) {
      const ratio = W / prevW;
      for (let i = 0; i < ps.length; i++) {
        ps[i].x *= ratio;
        if (ps[i].x < -40 || ps[i].x > W + 40) {
          ps[i].x = Math.random() * W;
        }
      }
    }
  };
  resize();
  addEventListener("resize", resize, { passive: true });
  addEventListener("orientationchange", resize, { passive: true });

  const rand = (a, b) => a + Math.random() * (b - a);

  /* Sprite 1: kuntum bunga sakura 5 kelopak (48px tajam untuk ukuran tampil 10–22px). */
  const ART = "assets/img/bunga-satu.webp?v=4";
  const BLOSSOM_PX = 48;
  const makeBlossomSprite = img => {
    const s = document.createElement("canvas");
    s.width = s.height = BLOSSOM_PX;
    const g = s.getContext("2d");
    if (img && img.naturalWidth) {
      g.drawImage(img, 0, 0, BLOSSOM_PX, BLOSSOM_PX);
      return s;
    }
    const cx = BLOSSOM_PX / 2;
    g.translate(cx, cx);
    const grd = g.createRadialGradient(0, -4, 1, 0, -10, 12);
    grd.addColorStop(0, "#fce4ec");
    grd.addColorStop(0.55, "#f7b2c8");
    grd.addColorStop(1, "#e87ea2");
    g.fillStyle = grd;
    for (let i = 0; i < 5; i++) {
      g.save();
      g.rotate((Math.PI * 2 * i) / 5);
      g.beginPath();
      g.moveTo(0, -1);
      g.bezierCurveTo(-7, -6, -9, -15, -3.5, -18.5);
      g.lineTo(0, -15.5);
      g.lineTo(3.5, -18.5);
      g.bezierCurveTo(9, -15, 7, -6, 0, -1);
      g.closePath();
      g.fill();
      g.restore();
    }
    g.fillStyle = "#f9e3be";
    g.beginPath();
    g.arc(0, 0, 3.2, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#d9557f";
    for (let i = 0; i < 5; i++) {
      const a = (Math.PI * 2 * i) / 5 - 0.3;
      g.beginPath();
      g.arc(Math.cos(a) * 4.5, Math.sin(a) * 4.5, 0.9, 0, Math.PI * 2);
      g.fill();
    }
    return s;
  };

  let blossomSprite = makeBlossomSprite(null);

  /* Semua partikel adalah kuntum bunga sakura 5 kelopak dengan variasi kedalaman (z). */
  const reset = (p, initial) => {
    const z = rand(0.15, 1); /* 0 = jauh/kecil, 1 = dekat/lebih jelas */
    p.z = z;
    p.size = 8.5 + z * 13.5 + rand(0, 2);       /* bunga sakura kecil: ~10.5–24px */
    p.vy = 32 + z * 46 + rand(0, 14);
    p.sway = 14 + z * 24;
    p.swayFreq = rand(0.42, 0.86);
    p.rotSpd = rand(-0.95, 0.95);
    p.flipFreq = rand(0.8, 1.5);
    p.alpha = 0.36 + z * 0.54;

    p.x = rand(-40, W + 30);
    p.y = initial ? rand(-H * 0.15, H * 0.98) : -p.size - rand(4, H * 0.18);
    p.driftBias = rand(-6, 12);
    p.phase = rand(0, Math.PI * 2);
    p.rot = rand(0, Math.PI * 2);
    p.flipPhase = rand(0, Math.PI * 2);
    p.wobbleAmp = rand(0.08, 0.24);
    p.age = initial ? rand(0.6, 2.2) : 0;
    p.active = true;
    p.wait = initial ? 0 : rand(0.05, 0.65);
  };

  ps = Array.from({ length: MAX_N }, () => {
    const p = {};
    reset(p, true);
    return p;
  });

  let t = 0;
  let last = 0;
  let raf = 0;
  let isOffscreen = false;
  /* Adaptive EMA frame guard: sinkron native vsync 60–240fps tanpa skip frame.
     Bila perangkat sempat kewalahan (>22ms/frame), jumlah partikel yang digambar
     diturunkan halus agar tetap stabil, lalu pulih otomatis saat frame lega. */
  let emaMs = 16.6;
  let adaptCooldown = 0;

  let rainStarted = false;
  const resetFromTop = () => {
    for (let i = 0; i < ps.length; i++) {
      reset(ps[i], false);
      ps[i].y = -ps[i].size - rand(0, H * 1.15);
      ps[i].age = 0;
    }
  };

  const clearCanvas = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
  };

  const hasCurtain = Boolean(document.getElementById("curtain"));
  const isAmbientBlocked = () => {
    const b = document.body.classList;
    const welcomeReady = b.contains("petals-ready") || b.contains("open") || !hasCurtain;
    return (
      document.hidden ||
      isOffscreen ||
      !welcomeReady ||
      b.contains("curtain-ambient-off") ||
      b.contains("curtain-hold") ||
      b.contains("guard-pending") ||
      b.contains("guard-on")
    );
  };

  const halt = () => {
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    clearCanvas();
    const b = document.body.classList;
    if (!b.contains("petals-ready") && !b.contains("open")) {
      rainStarted = false;
    }
  };

  const run = () => {
    if (!raf && !isAmbientBlocked()) {
      if (!rainStarted) {
        rainStarted = true;
        resetFromTop();
      }
      last = 0;
      raf = requestAnimationFrame(frame);
    }
  };

  const syncPlayback = () => {
    if (isAmbientBlocked()) halt();
    else run();
  };

  const frame = now => {
    raf = 0;
    if (isAmbientBlocked()) {
      clearCanvas();
      return;
    }

    const rawGap = last ? now - last : 16.6667;
    last = now;
    /* Clamped delta-time agar kecepatan konstan di 60Hz, 90Hz, 120Hz, 144Hz, hingga 240Hz */
    const dt = rawGap > 0 ? (rawGap < 50 ? rawGap * 0.001 : 0.05) : 0.0166667;
    t += dt;

    /* Pantau frame time rata-rata (hanya saat tab aktif & bukan lonjakan awal) */
    if (rawGap > 0 && rawGap < 120) {
      emaMs += (rawGap - emaMs) * 0.08;
      adaptCooldown += dt;
      if (adaptCooldown >= 0.45) {
        adaptCooldown = 0;
        if (emaMs > 22 && activeCount > minCount) {
          activeCount = Math.max(minCount, activeCount - 4);
        } else if (emaMs < 14 && activeCount < targetN) {
          activeCount = Math.min(targetN, activeCount + 2);
        }
      }
    }

    /* Angin lembut dengan hembusan berkala berbasis waktu nyata (bukan jumlah frame). */
    const gustWave = Math.sin(t * 0.28) * 0.6 + Math.sin(t * 0.13 + 1.1) * 0.4;
    const wind = 14 + (gustWave > -0.35 ? gustWave : -0.35) * 28;
    const wPad = W + 50;
    const hPad = H + 30;
    const dpr = DPR;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);

    let prevAlpha = -1;
    const drawCount = activeCount < ps.length ? activeCount : ps.length;
    for (let i = 0; i < drawCount; i++) {
      const p = ps[i];

      const depthFactor = 0.45 + p.z * 0.65;
      p.age += dt;
      p.y += p.vy * dt;
      p.x += (wind * depthFactor + p.driftBias) * dt;
      p.rot += p.rotSpd * dt;

      if (p.y > hPad + p.size) {
        reset(p, false);
        continue;
      }
      if (p.x > wPad) p.x = -36;
      else if (p.x < -50) p.x = W + 36;

      const swayPhase = t * p.swayFreq + p.phase;
      const drawX = p.x + Math.sin(swayPhase) * p.sway;
      const fadeIn = p.age < 1.1 ? p.age * 0.909 : 1;
      const outSpan = H + p.size - p.y;
      const fadeOut = outSpan < 110 ? (outSpan > 0 ? outSpan * 0.00909 : 0) : 1;
      const a = p.alpha * fadeIn * fadeOut;
      if (a <= 0.01) continue;

      if (Math.abs(a - prevAlpha) > 0.015) {
        ctx.globalAlpha = a;
        prevAlpha = a;
      }

      const half = p.size * 0.5;
      const flip = Math.sin(t * p.flipFreq + p.flipPhase);
      const angle = p.rot + Math.cos(swayPhase) * p.wobbleAmp;
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      const absFlip = flip < 0 ? -flip : flip;
      const scale = 0.76 + 0.24 * absFlip;
      const dcx = dpr * c * scale;
      const dsx = dpr * s * scale;

      ctx.setTransform(
        dcx,
        dsx,
        -dsx,
        dcx,
        dpr * drawX,
        dpr * p.y
      );
      ctx.drawImage(blossomSprite, -half, -half, p.size, p.size);
    }

    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(frame);
  };

  document.addEventListener("visibilitychange", syncPlayback);
  if ("MutationObserver" in window) {
    trackObserver(new MutationObserver(syncPlayback)).observe(document.body, {
      attributes: true,
      attributeFilter: ["class"]
    });
  }
  if ("IntersectionObserver" in window) {
    trackObserver(new IntersectionObserver(entries => {
      isOffscreen = Boolean(entries[0] && !entries[0].isIntersecting);
      syncPlayback();
    }, { threshold: 0 })).observe(cv);
  }
  trackCleanup(() => {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    document.removeEventListener("visibilitychange", syncPlayback);
  });

  /* Jalankan segera dengan sprite cadangan agar hujan sakura tampil mulus sejak awal,
     lalu ganti kuntum bunga secara halus begitu gambar asli selesai dimuat. */
  syncPlayback();

  const img = new Image();
  img.decoding = "async";
  img.onload = () => whenIdle(() => {
    blossomSprite = makeBlossomSprite(img);
  });
  img.src = ART;
}
initPetals();


/* ====== 12d. NAMA FOOTER: ANIMASI SHAPE-IN PER HURUF BERULANG VIA IO ======
   Setiap huruf dibungkus span (.nick-ch), muncul dengan translate3d + scale + opacity
   secara stagger tiap kali #nick masuk viewport, dan di-reset saat keluar viewport. */
let footerTypingController = { reset() {}, triggerIfVisible() {} };

function initFooterName() {
  const section = document.querySelector("#penutup");
  const nick = section && section.querySelector("#nick");
  if (!section || !nick) return;

  let isVisible = false;
  let rafOne = 0;
  let rafTwo = 0;
  let willChangeTimer = 0;

  const cancelPending = () => {
    if (rafOne) { cancelAnimationFrame(rafOne); rafOne = 0; }
    if (rafTwo) { cancelAnimationFrame(rafTwo); rafTwo = 0; }
    clearTimeout(willChangeTimer);
    willChangeTimer = 0;
  };

  const resetShapeState = () => {
    cancelPending();
    if (reduceMotion) {
      nick.dataset.shapeState = "done";
      nick.classList.add("is-shape-in", "nick-in");
      nick.classList.remove("is-animating-shape");
      return;
    }
    nick.dataset.shapeState = "idle";
    nick.classList.remove("is-shape-in", "nick-in", "nick-out", "is-animating-shape");
  };

  const playShapeIn = () => {
    if (!document.body.classList.contains("open")) return;
    if (reduceMotion) {
      nick.dataset.shapeState = "done";
      nick.classList.add("is-shape-in", "nick-in");
      nick.classList.remove("is-animating-shape");
      return;
    }
    cancelPending();
    nick.classList.remove("is-shape-in", "nick-in", "nick-out");
    nick.classList.add("is-animating-shape");
    nick.dataset.shapeState = "running";

    rafOne = requestAnimationFrame(() => {
      rafOne = 0;
      rafTwo = requestAnimationFrame(() => {
        rafTwo = 0;
        if (!isVisible && !document.body.classList.contains("open")) return;
        nick.classList.add("is-shape-in", "nick-in");
        nick.dataset.shapeState = "done";
        willChangeTimer = setTimeout(() => {
          nick.classList.remove("is-animating-shape");
        }, 1680);
      });
    });
  };

  footerTypingController = {
    triggerIfVisible() {
      if (isVisible && document.body.classList.contains("open")) playShapeIn();
    },
    reset() {
      resetShapeState();
    }
  };

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(entries => {
      const entry = entries[0];
      if (!entry) return;
      if (entry.isIntersecting && entry.intersectionRatio >= 0.2) {
        if (!isVisible) {
          isVisible = true;
          if (document.body.classList.contains("open")) playShapeIn();
        }
      } else if (!entry.isIntersecting || entry.intersectionRatio <= 0.02) {
        isVisible = false;
        resetShapeState();
      }
    }, { threshold: [0, 0.02, 0.2, 0.45] }).observe(nick);
  } else {
    isVisible = true;
    playShapeIn();
  }
}
initFooterName();


/* ====== 13. COVER & NAVIGATION ====== */
let coverHideTimer;
let coverOutTimer;
let startedAt = 0;

/**
 * Mengecek apakah halaman undangan sedang dalam status terbuka
 * @returns {boolean} Status terbuka
 */
const isOpen = () => document.body.classList.contains("open");

/**
 * Membuka undangan: layar sambutan bergeser halus ke dashboard.
 * Hanya perubahan UI kritis berjalan sinkron agar Processing Duration INP minimal.
 */
function enterInvitation() {
  if (isOpen()) return;

  document.body.classList.remove("locked");
  document.body.classList.add("open", "env-open");

  const cover = $("#cover");
  if (cover) {
    cover.classList.remove("returning");
    cover.classList.add("leave");
    clearTimeout(coverOutTimer);
    clearTimeout(coverHideTimer);
    requestAnimationFrame(() => {
      cover.classList.add("out");
    });
    coverHideTimer = setTimeout(() => {
      cover.style.display = "none";
      coverFlorals.forEach(el => el.classList.remove("run"));
      if (typeof window.clearSakura === "function") window.clearSakura();
    }, 1150);
  }

  startedAt = Date.now();

  /* Tunda inisialisasi non-kritis agar click handler selesai < 10ms */
  afterPaint(() => {
    window.scrollTo(0, 0);
    applyActiveNav("#home");
    const home = $("#home");
    if (home) {
      home.setAttribute("tabindex", "-1");
      try {
        home.focus({ preventScroll: true });
      } catch (_) {}
    }
    startReveals();
    footerTypingController.triggerIfVisible();
  });

  setTimeout(() => {
    startMusic();
  }, 0);

  whenIdle(() => {
    $$(".car").forEach(c => c.mark && c.mark());
  });
}

const openBtn = $("#openBtn");
if (openBtn) {
  openBtn.onclick = enterInvitation;
}

const pill = $("#pill");
const pillBtn = $("#pillBtn");
if (pillBtn && pill) {
  pillBtn.onclick = () => {
    pill.classList.toggle("min");
    pillBtn.blur();
  };
}

const navLinks = [...$$("#pill a")];
const sectionRatios = new Map();
let activeNavHash = "#home";
let navLockUntil = 0;
let navSyncRaf = 0;

function applyActiveNav(hash) {
  if (!hash) return;
  activeNavHash = hash;
  navLinks.forEach(link => {
    const isMatch = link.hash === hash;
    link.classList.toggle("on", isMatch);
    if (isMatch) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
}

function scheduleNavSync() {
  if (navSyncRaf) return;
  navSyncRaf = requestAnimationFrame(() => {
    navSyncRaf = 0;
    if (Date.now() < navLockUntil) return;
    if (window.scrollY < 72 && sectionRatios.has("home")) {
      applyActiveNav("#home");
      return;
    }
    let bestId = "";
    let bestScore = 0;
    sectionRatios.forEach((ratio, id) => {
      if (ratio > bestScore) {
        bestScore = ratio;
        bestId = id;
      }
    });
    if (bestId && bestScore > 0.04) applyActiveNav("#" + bestId);
  });
}

document.addEventListener("click", e => {
  const p = $("#pill");
  if (!p) return;
  const anchor = e.target.closest("a[href^='#']");
  if (!p.contains(e.target) || anchor) {
    p.classList.add("min");
  }
  if (anchor) {
    const hash = anchor.getAttribute("href");
    const target = hash ? document.querySelector(hash) : null;
    anchor.blur();
    if (target) {
      e.preventDefault();
      navLockUntil = Date.now() + 700;
      applyActiveNav(hash);
      /* Pastikan section tujuan & reveal dalamnya segera aktif saat lompat melewati area content-visibility:auto. */
      target.querySelectorAll(".reveal:not(.is-in)").forEach(el => {
        el.classList.add("is-in");
        revealObserver.unobserve(el);
      });
      target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });

      /* Penyelarasan ulang 1 frame setelah visibility/render aktif agar posisi anchor akurat. */
      requestAnimationFrame(() => {
        if (typeof updateProgress === "function") updateProgress();
        if (reduceMotion) {
          const top = target.getBoundingClientRect().top;
          if (Math.abs(top) > 28) target.scrollIntoView({ behavior: "auto", block: "start" });
        }
      });
      setTimeout(() => {
        if (!target) return;
        const rect = target.getBoundingClientRect();
        if (Math.abs(rect.top) > 72) {
          target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
        }
        if (typeof updateProgress === "function") updateProgress();
      }, reduceMotion ? 40 : 480);
      setTimeout(scheduleNavSync, reduceMotion ? 60 : 720);
    }
  }
});

const sectionObserver = new IntersectionObserver(entries => {
  entries.forEach(entry => {
    const id = entry.target && entry.target.id;
    if (!id) return;
    sectionRatios.set(id, entry.isIntersecting ? entry.intersectionRatio : 0);
  });
  scheduleNavSync();
}, { rootMargin: "-14% 0px -24% 0px", threshold: [0, 0.12, 0.3, 0.55, 0.8] });

$$("main section[id]").forEach(s => {
  sectionRatios.set(s.id, s.id === "home" ? 1 : 0);
  sectionObserver.observe(s);
});
applyActiveNav(activeNavHash);

/* Ornamen sakura di footer Mempelai hanya bergoyang saat terlihat, supaya
   compositor tidak bekerja untuk bagian yang jauh di luar layar. Mulai
   dalam keadaan jeda agar tidak ada satu frame animasi sebelum observer
   melapor. rootMargin memberi jeda masuk sedikit sebelum section tampak. */
const mempelaiBand = document.querySelector("#mempelai > .sakura-branches");
if (mempelaiBand && "IntersectionObserver" in window) {
  mempelaiBand.classList.add("is-paused");
  const sakuraWave = createSakuraWave(mempelaiBand);
  trackObserver(new IntersectionObserver(entries => {
    const visible = entries[0].isIntersecting;
    mempelaiBand.classList.toggle("is-paused", !visible);
    if (sakuraWave) sakuraWave.setActive(visible);
  }, { rootMargin: "120px 0px", threshold: 0 })).observe(mempelaiBand);
}

/* Ranting sakura footer Mempelai yang bergerak seperti tertiup angin.
   Sebelumnya seluruh ranting digeser sebagai satu bidang kaku, sehingga semua
   bunga bergerak serentak. Di sini ranting digambar per kolom sempit di
   <canvas>: tiap kolom punya fase sendiri, jadi hembusan merambat dari kiri
   ke kanan seperti gelombang. Tiga gerak digabung:
   1) riak vertikal tangkai (dua gelombang berjalan dengan panjang berbeda),
   2) ayunan bunga dan daun terhadap garis tangkai (skala vertikal),
   3) pergeseran mendatar halus (daun terdorong angin).
   Kekuatan angin naik-turun pelan (embusan), tidak seragam. Gambar dasar
   (ubin + glow) dirender sekali saja; tiap frame hanya menyalin potongan
   kolom, jadi ringan. Hanya berjalan saat terlihat. Jika gagal dimuat,
   animasi CSS lama tetap dipakai sebagai cadangan. */
function createSakuraWave(band) {
  const SRC = "assets/sakura-branch-h.svg?v=16";
  const TILE_W = 900, TILE_H = 240;  // ukuran viewBox SVG
  const STEM = 0.55;                 // posisi garis tangkai (fraksi tinggi)
  const COL = 10;                    // lebar kolom (px CSS) untuk efisiensi GPU canvas
  const MARGIN = 16;                 // sisa sumber kiri/kanan untuk geser mendatar
  const BLEED = 18;                  // kelebihan kiri/kanan, sama seperti versi CSS
  const canvas = document.createElement("canvas");
  canvas.className = "sakura-wave";
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d");
  if (!ctx || !window.fetch) return null;

  let img = null, base = null, dpr = 1;
  let ready = false, active = false, raf = 0, resizeTimer = 0;

  const loadImage = () => fetch(SRC)
    .then(r => { if (!r.ok) throw new Error("svg"); return r.text(); })
    .then(txt => {
      const svg = txt.replace("<svg", `<svg width="${TILE_W}" height="${TILE_H}"`);
      const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
      return new Promise((res, rej) => {
        const im = new Image();
        im.onload = () => { URL.revokeObjectURL(url); res(im); };
        im.onerror = err => { URL.revokeObjectURL(url); rej(err); };
        im.src = url;
      });
    });

  function build() {
    const w = band.clientWidth + BLEED * 2;
    const h = band.clientHeight;
    if (!img || w <= BLEED * 2 || h <= 0) return false;
    dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);

    const m = Math.round(MARGIN * dpr);
    const sw = canvas.width + m * 2;
    const th = canvas.height;
    const tw = Math.round(th * TILE_W / TILE_H);

    const tiles = document.createElement("canvas");
    tiles.width = sw;
    tiles.height = th;
    const tc = tiles.getContext("2d");
    tc.imageSmoothingQuality = "medium";
    let x = Math.round((sw - tw) / 2);
    x -= Math.ceil(x / tw) * tw;
    for (; x < sw; x += tw) tc.drawImage(img, x, 0, tw, th);

    base = document.createElement("canvas");
    base.width = sw;
    base.height = th;
    const bc = base.getContext("2d");
    bc.shadowColor = "rgba(234, 131, 167, 0.16)";
    bc.shadowBlur = 16 * dpr;
    bc.drawImage(tiles, 0, 0);
    return true;
  }

  function draw(t, still) {
    if (!base) return;
    const W = canvas.width, H = canvas.height;
    const m = Math.round(MARGIN * dpr);
    const col = Math.max(2, Math.round(COL * dpr));
    const cssH = H / dpr;
    ctx.clearRect(0, 0, W, H);

    const gust = still ? 0 : 0.5 + 0.5 * Math.sin(t * 0.14) * (0.65 + 0.35 * Math.sin(t * 0.38 + 1.3));
    const amp = still ? 0 : 0.34 + 0.56 * gust;
    const stem = STEM * H;

    for (let x = 0; x < W; x += col) {
      const xc = x / dpr;
      const ripple = Math.sin(xc * 0.0105 - t * 0.65) + 0.5 * Math.sin(xc * 0.023 - t * 1.2 + 1.1);
      const dy = cssH * 0.024 * amp * ripple * dpr;
      const f = 1 + 0.036 * amp * Math.sin(xc * 0.008 - t * 0.8 + 0.6);
      const dx = cssH * 0.044 * amp * Math.sin(xc * 0.006 - t * 0.6 + 0.4) * dpr;

      let sx = x + m + dx;
      sx = Math.max(0, Math.min(base.width - col, sx));
      ctx.drawImage(base, sx, 0, col, H, x, stem - stem * f + dy, col, H * f);
    }
  }

  function frame(now) {
    raf = 0;
    if (!active || document.hidden) return;
    /* Sinkron native vsync 60–240fps: gerak berbasis waktu nyata (now / 1000) */
    draw(now * 0.001, false);
    raf = requestAnimationFrame(frame);
  }

  function sync() {
    if (!ready) return;
    if (reduceMotion) { draw(0, true); return; }
    if (active && !raf) raf = requestAnimationFrame(frame);
  }

  loadImage().then(im => {
    img = im;
    if (!build()) return;
    band.appendChild(canvas);
    band.classList.add("has-wave");
    ready = true;
    draw(0, true);
    sync();
  }).catch(() => { /* cadangan: animasi CSS lama */ });

  if ("ResizeObserver" in window) {
    trackObserver(new ResizeObserver(() => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (ready && build()) draw(performance.now() / 1000, reduceMotion);
      }, 120);
    })).observe(band);
  }
  trackCleanup(() => {
    clearTimeout(resizeTimer);
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
  });

  return {
    setActive(v) {
      active = v;
      if (v) sync();
      else if (raf) { cancelAnimationFrame(raf); raf = 0; }
    }
  };
}


/* ====== 14. HERO SCROLL RETURN ====== */
let upScrollCount = 0;
let lastUpScrollTime = 0;

window.addEventListener("wheel", e => {
  if (!isOpen()) return;
  if (window.scrollY > 60) {
    upScrollCount = 0;
    return;
  }

  if (e.deltaY < 0) {
    const now = Date.now();
    if (now - lastUpScrollTime < 1000) {
      upScrollCount++;
    } else {
      upScrollCount = 1;
    }
    lastUpScrollTime = now;

    if (upScrollCount >= 4) {
      returnToCover();
      upScrollCount = 0;
    }
  } else {
    upScrollCount = 0;
  }
}, { passive: true });

// Touch: tarik ke bawah saat di bagian paling atas halaman
let heroTouchStartY = 0;
window.addEventListener("touchstart", e => {
  if (!isOpen() || window.scrollY > 60) return;
  heroTouchStartY = e.touches[0].clientY;
}, { passive: true });

window.addEventListener("touchmove", e => {
  if (!isOpen() || window.scrollY > 60 || heroTouchStartY === 0) return;
  const dy = e.touches[0].clientY - heroTouchStartY;
  if (dy > 120) {
    returnToCover();
    heroTouchStartY = 0;
  }
}, { passive: true });

/**
 * Menutup kembali undangan dan menampilkan layar sampul (cover).
 * Dipicu saat pengguna menggulir ke atas berulang kali dari puncak halaman hero.
 */
function returnToCover() {
  const cover = $("#cover");
  if (!cover) return;

  // Hapus timer penutupan cover yang sedang berjalan
  clearTimeout(coverHideTimer);
  clearTimeout(coverOutTimer);

  // Kembalikan visibilitas cover; masuk lagi dilakukan lewat tombol.
  cover.style.display = "";
  cover.classList.remove("out", "leave");

  // Tambahkan kelas animasi kembali
  cover.classList.add("returning");

  // Kunci scroll body dan hapus status open
  document.body.classList.add("locked");
  document.body.classList.remove("open");

  // Redupkan musik jika sedang berputar
  if (bgm && !bgm.paused) {
    fadeVolume(0, 500, () => bgm.pause());
  }

  // Gulir ke puncak layar
  window.scrollTo(0, 0);

  // Animasi ulang konten cover tanpa memicu forced reflow per elemen
  const coverAnims = [...cover.querySelectorAll(".anim, .cover-names .l, .cover-kicker .orn")];
  coverAnims.forEach(el => { el.style.animation = "none"; });
  requestAnimationFrame(() => {
    coverAnims.forEach(el => { el.style.animation = ""; });
  });

  // Bersihkan kelas returning setelah animasi selesai
  setTimeout(() => {
    cover.classList.remove("returning");
  }, 900);

  // Reset pengamatan reveal agar dapat beranimasi ulang saat cover dibuka kembali
  revealObserver.disconnect();
  $$(".reveal.is-in").forEach(el => {
    el.classList.remove("is-in");
  });
  footerTypingController.reset();
  resetSectionFlow();
  revealStarted = false;
}


/* ====== 15. PROGRESS BAR ====== */
const progressBar = $("#progress i");
const progressEl = $("#progress");
let progressRaf = 0;
let progressMax = 0;

function measureProgressMax() {
  const h = document.documentElement;
  progressMax = Math.max(0, h.scrollHeight - h.clientHeight);
}

/**
 * Memperbarui posisi indikator progress scroll di bagian atas layar (zero layout read saat scroll)
 */
function updateProgress() {
  progressRaf = 0;
  const st = document.documentElement.scrollTop || window.scrollY || 0;
  const value = progressMax > 0 ? Math.min(1, st / progressMax) : 0;
  if (progressBar) progressBar.style.transform = `scaleX(${value})`;
  if (progressEl) progressEl.classList.toggle("show", isOpen() && st > 20);
}

const queueProgress = () => {
  progressRaf = progressRaf || requestAnimationFrame(updateProgress);
};

const onProgressLayoutChange = () => {
  measureProgressMax();
  queueProgress();
};

measureProgressMax();
addEventListener("scroll", queueProgress, { passive: true });
addEventListener("resize", onProgressLayoutChange, { passive: true });
addEventListener("orientationchange", onProgressLayoutChange, { passive: true });
if ("ResizeObserver" in window) {
  const mainEl = document.querySelector("main");
  if (mainEl) trackObserver(new ResizeObserver(onProgressLayoutChange)).observe(mainEl);
}


/* ====== 16. AMPLOP 3D PEMBUKA UNDANGAN ====== */
const envBox = $("#env");
const envSeal = $("#envSeal");
let envelopeOpened = false;

/**
 * Membuka lipatan amplop 3D, lalu memperlihatkan cover yang sudah ada.
 * Cover tetap utuh; amplop hanya lapisan pembuka di atasnya.
 */
function openEnvelope() {
  if (!envBox || envelopeOpened) return;
  envelopeOpened = true;

  const cover = $("#cover");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  envBox.classList.add("opening");

  /* Tirai mulai terbuka: cover di belakangnya ikut memulai alur masuknya,
     termasuk ranting yang selama ini menunggu di balik tirai. */
  document.body.classList.add("env-open");
  coverFlorals.forEach(el => el.classList.add("in"));

  /* Musik dimulai dari ketukan segel: gestur pertama pengunjung, jadi
     browser mengizinkan pemutaran tanpa perlu klik kedua. */
  startMusic();

  if (envSeal) {
    envSeal.disabled = true;
    envSeal.setAttribute("aria-label", "Membuka undangan");
  }

  setTimeout(() => {
    envBox.hidden = true;
    envBox.classList.add("done");
    document.body.classList.add("env-entered");
    if (cover) {
      cover.removeAttribute("inert");
      cover.removeAttribute("aria-hidden");
    }

    /* Layar sambutan menunggu pengunjung. Tombol "Buka undangan" menjadi
       satu-satunya jalan masuk agar momennya tidak terlewat. */
    const btn = $("#openBtn");
    if (btn) {
      try {
        btn.focus({ preventScroll: true });
      } catch (_) {}
    }
  }, reduce ? 260 : 2900);
}

/**
 * Menggeser plakat dan tirai sedikit mengikuti kursor supaya panggung
 * pembuka terasa memiliki kedalaman. Hanya aktif di perangkat dengan
 * penunjuk presisi dan tidak berjalan saat gerak minimal diminta.
 */
function initEnvDepth() {
  if (!envBox || envelopeOpened) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;

  let raf = 0;
  let mx = 0;
  let my = 0;

  const paint = () => {
    raf = 0;
    envBox.style.setProperty("--env-mx", mx.toFixed(3));
    envBox.style.setProperty("--env-my", my.toFixed(3));
  };

  let envRect = null;
  const invalidateEnvRect = () => { envRect = null; };
  addEventListener("resize", invalidateEnvRect, { passive: true });
  addEventListener("scroll", invalidateEnvRect, { passive: true });

  const aim = (e) => {
    if (envelopeOpened) return;
    if (!envRect) envRect = envBox.getBoundingClientRect();
    mx = Math.max(-1, Math.min(1, ((e.clientX - envRect.left) / (envRect.width || 1) - 0.5) * 2));
    my = Math.max(-1, Math.min(1, ((e.clientY - envRect.top) / (envRect.height || 1) - 0.5) * 2));
    if (!raf) raf = requestAnimationFrame(paint);
  };

  envBox.addEventListener("pointermove", aim, { passive: true });
  envBox.addEventListener("pointerleave", () => {
    envRect = null;
    mx = 0;
    my = 0;
    if (!raf) raf = requestAnimationFrame(paint);
  }, { passive: true });
}

/**
 * Menyelaraskan dua belahan kres dengan tombol #envSeal.
 * Setiap belahan hidup di dalam tirai masing-masing, jadi saat kain ditarik
 * kres ikut terbelah tanpa animasi tambahan yang bisa terlihat patah.
 * Ukuran dipetakan ke koordinat lokal tirai agar skala panggung ikut terhitung.
 */
function syncCrestSplit() {
  if (!envBox || !envSeal || envelopeOpened) return;
  const left = envBox.querySelector(".env-curtain-l");
  const right = envBox.querySelector(".env-curtain-r");
  const sr = envSeal.getBoundingClientRect();
  if (!left || !right || !sr.width || !sr.height) return;

  /* Batch seluruh pembacaan geometri sebelum penulisan custom properties. */
  const curtains = [left, right];
  const measures = curtains.map(curtain => ({
    curtain,
    cr: curtain.getBoundingClientRect(),
    ow: curtain.offsetWidth || 1,
    oh: curtain.offsetHeight || 1
  }));

  measures.forEach(({ curtain, cr, ow, oh }) => {
    if (!cr.width || !cr.height) return;
    const sx = cr.width / ow;
    const sy = cr.height / oh;
    const w = sr.width / sx;
    const h = sr.height / sy;
    const cx = (sr.left + sr.width / 2 - cr.left) / sx;
    const cy = (sr.top + sr.height / 2 - cr.top) / sy;
    curtain.style.setProperty("--crest-x", cx.toFixed(2) + "px");
    curtain.style.setProperty("--crest-y", cy.toFixed(2) + "px");
    curtain.style.setProperty("--crest-w", w.toFixed(2) + "px");
    curtain.style.setProperty("--crest-h", h.toFixed(2) + "px");
  });
}

if (envBox && envSeal) {
  const cover = $("#cover");
  if (cover) {
    cover.setAttribute("inert", "");
    cover.setAttribute("aria-hidden", "true");
  }
  envSeal.addEventListener("click", openEnvelope);
  // Ketukan di mana pun pada amplop juga mempercepat pembukaan
  envBox.addEventListener("click", openEnvelope);
  addEventListener("keydown", (e) => {
    if (e.key === "Escape") openEnvelope();
  });
  // Fokus awal di dalam dialog agar pengguna keyboard langsung bisa membuka
  try {
    envSeal.focus({ preventScroll: true });
  } catch (_) {}
  syncCrestSplit();
  requestAnimationFrame(syncCrestSplit);
  /* Font dan tata letak panggung bisa bergeser sedikit setelah frame
     pertama; ukur ulang beberapa kali agar kedua belahan tetap presisi
     sampai tirai benar-benar dibuka. */
  [120, 360, 720, 1100].forEach(ms => setTimeout(syncCrestSplit, ms));
  addEventListener("resize", syncCrestSplit, { passive: true });
  addEventListener("orientationchange", syncCrestSplit, { passive: true });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(syncCrestSplit);
  }
  initEnvDepth();
}


/* ====== 17. INITIALIZATION ====== */
function waitForMVC(timeoutMs = 1500) {
  if (window.WeddingMVC) return Promise.resolve(window.WeddingMVC);
  return new Promise(resolve => {
    const timer = setTimeout(() => resolve(null), timeoutMs);
    window.addEventListener("wedding:mvc-ready", () => {
      clearTimeout(timer);
      resolve(window.WeddingMVC);
    }, { once: true });
  });
}

async function boot() {
  try {
    const mvc = await waitForMVC();
    if (mvc && typeof mvc.bindWishesSync === "function") {
      mvc.bindWishesSync(() => drawWishes());
    }
    if (!privateGate && !KEY) {
      await Promise.race([loadQuota(), new Promise(r => setTimeout(r, 3000))]);
      const guardEl = $("#guard");
      if (guardEl && !guardEl.hidden) return;
      document.body.classList.remove("guard-pending");
      renderContent();
      primeCoverArt();
      whenIdle(() => initAllStages());
      whenIdle(() => loadWishes());
      return;
    }

    const gate = await resolveGuest();
    if (!gate || !gate.ok) {
      showGuard((gate && gate.reason) || "invalid");
      return;
    }
    document.body.classList.remove("guard-pending");
    renderContent();
    primeCoverArt();
    whenIdle(() => initAllStages());
    await loadWishes();
    observeReveals();
  } catch (err) {
    console.error("Inisialisasi undangan:", err);
    if (privateGate) {
      showGuard("network");
      return;
    }
    document.body.classList.remove("guard-pending");
    renderContent();
    primeCoverArt();
    initAllStages();
  }
}
boot();
