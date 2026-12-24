/**
 * Guest state resolution, URL parsing, payload normalization, and admin guard rules.
 * Single source of truth for the swapped guest link mapping (v3.6.0):
 * - General (default / ?vip=0 / ?vip=false / ?tier=general / ?tier=umum):
 *     eventScope = "tasyakuran_only" (Tasyakuran + Roemah Kraton only; Akad Nikah hidden)
 * - Priority (?vip=1 / ?vip=true / ?tier=priority / ?tier=vip / verified ?k=):
 *     eventScope = "akad_nikah_and_tasyakuran" (Akad Nikah + KUA Tebet & Tasyakuran + Roemah Kraton)
 */

export const DEFAULT_MAX_PAX = 1;

export const EVENT_SCOPE = {
  GENERAL: "tasyakuran_only",
  PRIORITY: "akad_nikah_and_tasyakuran"
};

/**
 * Resolve explicit event scope metadata from priority flag.
 * Ensures no stale fallback can invert General vs Priority event contents.
 */
export function getEventScope(isPriority) {
  const priority = Boolean(isPriority);
  return {
    isPriority: priority,
    mode: priority ? "priority" : "general",
    eventScope: priority ? EVENT_SCOPE.PRIORITY : EVENT_SCOPE.GENERAL,
    showAkad: priority,
    showTasyakuran: true,
    visibleEventTypes: priority ? ["akad", "tasyakuran"] : ["tasyakuran"]
  };
}

/**
 * Return the ordered list of visible events for the given guest tier.
 * - General  -> Tasyakuran only
 * - Priority -> Akad Nikah & Tasyakuran
 */
export function resolveVisibleEvents(events, isPriority) {
  const safeEvents = Array.isArray(events) ? events : [];
  if (isPriority) {
    const akad = safeEvents.find(e => e && e.type === "akad");
    const tasyakuran = safeEvents.find(e => e && e.type === "tasyakuran");
    const ordered = [akad, tasyakuran].filter(Boolean);
    return ordered.length ? ordered : safeEvents.slice(0, 2);
  }
  const tasyakuran = safeEvents.find(e => e && e.type === "tasyakuran");
  if (tasyakuran) return [tasyakuran];
  const fallback = safeEvents[1] || safeEvents[0];
  return fallback ? [fallback] : [];
}

/**
 * Return the primary event used for countdown & date header.
 * - General  -> Tasyakuran (12.00 WIB)
 * - Priority -> Akad Nikah (10.30 WIB)
 */
export function getPrimaryEvent(events, isPriority) {
  const visible = resolveVisibleEvents(events, isPriority);
  if (isPriority) {
    return visible.find(e => e && e.type === "akad") || visible[0] || (Array.isArray(events) ? events[0] : null);
  }
  return visible.find(e => e && e.type === "tasyakuran") || visible[0] || (Array.isArray(events) ? events[0] : null);
}

/**
 * Normalize a guest mode from URL query parameters and optional window config.
 * Supports:
 * - ?vip=1 / ?vip=true / ?tier=priority / ?tier=vip -> priority (Akad Nikah + Tasyakuran)
 * - ?vip=0 / ?vip=false / ?tier=general / ?tier=umum -> general (Tasyakuran only)
 * ?pax= is ignored on purpose: the guest quota comes from the server only.
 */
export function resolveGuestMode(search = location.search, guestConfig = window.GUEST_CONFIG, hasPriorityKey = false) {
  const params = new URLSearchParams(search);
  const vip = (params.get("vip") || "").trim().toLowerCase();
  const tier = (params.get("tier") || "").trim().toLowerCase();

  const forcedGeneral = vip === "0" || vip === "false" || tier === "general" || tier === "umum";
  const forcedPriority = vip === "1" || vip === "true" || tier === "priority" || tier === "vip";
  const cfgPriority = Boolean(guestConfig && guestConfig.isPriority === true);

  const isPriority = forcedGeneral ? false : Boolean(hasPriorityKey || forcedPriority || cfgPriority);
  const scopeMeta = getEventScope(isPriority);

  return {
    ...scopeMeta,
    key: (params.get("k") || "").trim(),
    to: (params.get("to") || "").trim().slice(0, 60)
  };
}

function parsePositiveInt(value) {
  if (value === null || value === undefined) return null;
  const str = String(value).trim();
  if (!str) return null;
  const direct = Number(str);
  const matched = str.match(/\d+/);
  const n = Number.isFinite(direct) ? Math.floor(direct) : (matched ? Math.floor(Number(matched[0])) : NaN);
  return Number.isFinite(n) && n >= 1 ? Math.min(20, n) : null;
}

/**
 * Normalize a raw guest payload from API or demo seed.
 */
export function normalizeGuestPayload(raw = {}, fallbackMax = DEFAULT_MAX_PAX) {
  const payload = raw && raw.data && typeof raw.data === "object" ? raw.data : raw;
  const rawMax = parsePositiveInt(payload.max ?? payload.maks ?? payload.kapasitas ?? payload.maksTamu ?? payload.maxGuest);
  const rawPax = parsePositiveInt(payload.maxPax ?? payload.max_pax ?? payload.maksPax ?? payload.pax);
  const max = rawMax ?? rawPax ?? Math.max(1, fallbackMax);
  const maxPax = rawPax != null && rawPax > 1 ? rawPax : max;
  const nama = String(payload.nama || payload.name || "Tamu Undangan").trim().slice(0, 80);
  const tipeRaw = String(payload.tipe || payload.type || "Prioritas").trim().toLowerCase();
  const tipe = tipeRaw === "umum" || tipeRaw === "general" ? "Umum" : "Prioritas";

  return {
    row: payload.row ?? null,
    nama,
    name: nama,
    max,
    maxPax,
    kode: String(payload.kode || payload.code || "").trim(),
    tipe,
    wa: String(payload.wa || "").trim(),
    konfirmasi: String(payload.konfirmasi || "Belum").trim(),
    jumlahKonfirmasi: Math.max(0, Math.floor(Number(payload.jumlahKonfirmasi) || 0)),
    catatan: String(payload.catatan || "").trim(),
    link: String(payload.link || "").trim(),
    rsvp: payload.rsvp || null
  };
}

/**
 * Guard helper: verify whether a session object grants administrator privileges.
 */
export function canPerformAdminAction(session) {
  return Boolean(session && session.role === "admin");
}

/**
 * Guard helper: both administrators and moderators may edit guest data (pax, name, type, WA, note).
 * Deletion, bulk actions, wish moderation, and account management remain admin-only.
 */
export function canEditGuest(session) {
  return Boolean(session && (session.role === "admin" || session.role === "moderator"));
}
