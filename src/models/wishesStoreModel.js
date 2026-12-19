/**
 * Wishes store model: CRUD operations, validation, API sync,
 * and cross-tab localStorage bridge for the 6-second Wishes deck.
 */

export const WISHES_SYNC_KEY = "wedding_wishes_overrides_v1";
export const WISHES_MAX_LENGTH = 300;
export const VALID_ATTENDANCE = new Set(["Hadir", "Tidak dapat hadir", "Ucapan", ""]);

/**
 * Generate a stable deterministic key for identifying a wish row across demo & API.
 */
export function getWishId(wish = {}, index = 0) {
  if (wish.id != null && String(wish.id).trim() !== "") return String(wish.id);
  if (wish.row != null && String(wish.row).trim() !== "") return `row:${wish.row}`;
  const nama = String(wish.nama || "Tamu").trim().toLowerCase();
  const waktu = String(wish.waktu || "").trim();
  return waktu ? `${nama}|${waktu}` : `${nama}|${index}`;
}

/**
 * Normalize a wish record into a consistent shape.
 */
export function normalizeWish(raw = {}, index = 0) {
  const nama = String(raw.nama || "Tamu").trim().slice(0, 80);
  const ucapan = String(raw.ucapan || "").trim().slice(0, WISHES_MAX_LENGTH);
  const hadirRaw = String(raw.hadir || "").trim();
  const hadir = VALID_ATTENDANCE.has(hadirRaw) ? hadirRaw : "";
  const waktu = raw.waktu ? String(raw.waktu) : "";
  const status = String(raw.status || "Tampil").trim();

  return {
    id: getWishId(raw, index),
    row: raw.row ?? null,
    nama,
    ucapan,
    hadir,
    waktu,
    status
  };
}

/**
 * Validate edited wish fields before committing.
 */
export function validateWishEdit(input = {}) {
  const ucapan = String(input.ucapan || "").trim();
  const hadir = String(input.hadir || "").trim();
  const status = String(input.status || "Tampil").trim();

  if (!ucapan) {
    return { ok: false, error: "Isi ucapan tidak boleh kosong." };
  }
  if (ucapan.length > WISHES_MAX_LENGTH) {
    return { ok: false, error: `Ucapan maksimal ${WISHES_MAX_LENGTH} karakter.` };
  }
  if (!VALID_ATTENDANCE.has(hadir)) {
    return { ok: false, error: "Status kehadiran tidak valid." };
  }
  return {
    ok: true,
    value: {
      ucapan,
      hadir: hadir === "Ucapan" ? "" : hadir,
      status: status === "Disembunyikan" ? "Disembunyikan" : "Tampil"
    }
  };
}

/**
 * Read locally persisted wish overrides so admin edits propagate to the invitation Wishes deck.
 */
export function readWishOverrides() {
  try {
    const parsed = JSON.parse(localStorage.getItem(WISHES_SYNC_KEY) || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * Write wish override map and dispatch a same-tab custom event for reactive UI updates.
 */
export function writeWishOverrides(overrides) {
  try {
    localStorage.setItem(WISHES_SYNC_KEY, JSON.stringify(overrides || {}));
    window.dispatchEvent(new CustomEvent("wedding:wishes-updated", { detail: overrides }));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

/**
 * Apply persisted admin edits & moderation visibility flags to a list of wishes.
 */
export function applyWishOverrides(list = []) {
  const overrides = readWishOverrides();
  return list
    .map((item, idx) => {
      const normalized = normalizeWish(item, idx);
      const override = overrides[normalized.id];
      if (!override) return normalized;
      return {
        ...normalized,
        ucapan: override.ucapan != null ? String(override.ucapan) : normalized.ucapan,
        hadir: override.hadir != null ? String(override.hadir) : normalized.hadir,
        status: override.status || normalized.status
      };
    })
    .filter(w => w.status !== "Disembunyikan");
}

/**
 * Save a single wish edit into the cross-page override store.
 */
export function saveWishOverride(wish) {
  const overrides = readWishOverrides();
  overrides[wish.id] = {
    ucapan: wish.ucapan,
    hadir: wish.hadir,
    status: wish.status || "Tampil",
    updatedAt: new Date().toISOString()
  };
  writeWishOverrides(overrides);
}

/**
 * Strictly normalize carousel index with safe modulo wrap.
 * Returns 0 when total <= 0 so slide transforms never go out of bounds.
 */
export function normalizeWishIndex(nextIndex, total) {
  const safeTotal = Math.max(0, Math.floor(Number(total) || 0));
  if (safeTotal <= 0) return 0;
  const n = Math.trunc(Number(nextIndex) || 0);
  return ((n % safeTotal) + safeTotal) % safeTotal;
}

/**
 * Compute synchronized deck state (counter, disabled flags, single flag)
 * so View and Controller commit from one source of truth.
 */
export function getWishDeckState(rawIndex, total) {
  const safeTotal = Math.max(0, Math.floor(Number(total) || 0));
  const index = normalizeWishIndex(rawIndex, safeTotal);
  const canNavigate = safeTotal > 1;
  return {
    index,
    total: safeTotal,
    isSingle: !canNavigate,
    canNavigate,
    label: safeTotal ? `${index + 1} / ${safeTotal}` : "0 / 0"
  };
}
