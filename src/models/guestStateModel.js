/**
 * Guest state resolution, URL parsing, payload normalization, and admin guard rules.
 */

export const DEFAULT_MAX_PAX = 1;

/**
 * Normalize a guest mode from URL query parameters and optional window config.
 * Supports:
 * - ?vip=1 / ?vip=true / ?tier=priority / ?tier=vip -> priority (Tasyakuran + Roemah Kraton)
 * - ?vip=0 / ?vip=false / ?tier=general / ?tier=umum -> general (Akad + KUA Tebet ⇄ Tasyakuran + Roemah Kraton)
 * - ?pax=N -> locks maxPax silently (e.g. ?pax=1 keeps select locked to 1 option without restriction copy)
 */
export function resolveGuestMode(search = location.search, guestConfig = window.GUEST_CONFIG, hasPriorityKey = false) {
  const params = new URLSearchParams(search);
  const vip = (params.get("vip") || "").trim().toLowerCase();
  const tier = (params.get("tier") || "").trim().toLowerCase();
  const paxParam = params.get("pax");

  const forcedGeneral = vip === "0" || vip === "false" || tier === "general" || tier === "umum";
  const forcedPriority = vip === "1" || vip === "true" || tier === "priority" || tier === "vip";
  const cfgPriority = Boolean(guestConfig && guestConfig.isPriority === true);

  const isPriority = forcedGeneral ? false : Boolean(hasPriorityKey || forcedPriority || cfgPriority);

  let maxPaxOverride = null;
  if (paxParam !== null && paxParam !== "") {
    const parsed = Math.floor(Number(paxParam));
    if (Number.isFinite(parsed) && parsed >= 1) {
      maxPaxOverride = Math.min(20, parsed);
    }
  }

  return {
    isPriority,
    mode: isPriority ? "priority" : "general",
    maxPaxOverride,
    key: (params.get("k") || "").trim(),
    to: (params.get("to") || "").trim().slice(0, 60)
  };
}

/**
 * Normalize a raw guest payload from API or demo seed.
 */
export function normalizeGuestPayload(raw = {}, fallbackMax = DEFAULT_MAX_PAX) {
  const rawMax = Math.floor(Number(raw.max));
  const rawPax = Math.floor(Number(raw.maxPax));
  const max = Number.isFinite(rawMax) && rawMax >= 1 ? Math.min(20, rawMax) : Math.max(1, fallbackMax);
  const maxPax = Number.isFinite(rawPax) && rawPax >= 1 ? Math.min(max, rawPax) : max;
  const nama = String(raw.nama || raw.name || "Tamu Undangan").trim().slice(0, 80);
  const tipeRaw = String(raw.tipe || raw.type || "Prioritas").trim().toLowerCase();
  const tipe = tipeRaw === "umum" || tipeRaw === "general" ? "Umum" : "Prioritas";

  return {
    row: raw.row ?? null,
    nama,
    name: nama,
    max,
    maxPax,
    kode: String(raw.kode || raw.code || "").trim(),
    tipe,
    wa: String(raw.wa || "").trim(),
    konfirmasi: String(raw.konfirmasi || "Belum").trim(),
    jumlahKonfirmasi: Math.max(0, Math.floor(Number(raw.jumlahKonfirmasi) || 0)),
    catatan: String(raw.catatan || "").trim(),
    link: String(raw.link || "").trim(),
    rsvp: raw.rsvp || null
  };
}

/**
 * Guard helper: verify whether a session object grants administrator privileges.
 */
export function canPerformAdminAction(session) {
  return Boolean(session && session.role === "admin");
}
