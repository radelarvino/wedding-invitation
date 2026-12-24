/**
 * Admin controller MVC helpers:
 * - Strictly guards edit wishes & delete guest actions behind admin session role
 * - Performs optimistic state updates with rollback on API errors
 * - Prevents duplicate concurrent mutations (double-click guard)
 * - Syncs edited/moderated wishes into the main invitation Wishes deck
 */

import { canPerformAdminAction, canEditGuest } from "../models/guestStateModel.js?v=2";
import {
  WISHES_MAX_LENGTH,
  getWishId,
  normalizeWish,
  validateWishEdit,
  saveWishOverride
} from "../models/wishesStoreModel.js";
import {
  renderAdminGuestCardHTML,
  renderAdminWishCardHTML,
  renderEditGuestModalHTML,
  renderEditWishModalHTML
} from "../views/adminPanelView.js?v=9";
import * as BroadcastModel from "../models/broadcastModel.js?v=10";
import {
  renderBroadcastPanelHTML,
  renderAutomationGuideModalHTML
} from "../views/broadcastView.js?v=10";
import * as AuditModel from "../models/auditModel.js?v=2";
import { renderAuditPanelHTML } from "../views/auditView.js?v=2";
import * as CsvImportModel from "../models/csvImportModel.js?v=3";
import { renderCsvImportModalHTML } from "../views/csvImportView.js?v=4";

const inFlightDeletes = new Set();
const inFlightWishEdits = new Set();
const inFlightGuestEdits = new Set();
let bulkDeleteInFlight = false;

export function validateGuestEdit(formData = {}) {
  const nama = String(formData.nama || "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (!nama) return { ok: false, error: "Nama undangan wajib diisi." };

  const rawMax = Math.floor(Number(formData.max));
  if (!Number.isFinite(rawMax) || rawMax < 1 || rawMax > 20) {
    return { ok: false, error: "Jumlah undangan (pax) harus antara 1 sampai 20." };
  }

  const tipeRaw = String(formData.tipe || "prioritas").trim().toLowerCase();
  const tipe = tipeRaw === "umum" || tipeRaw === "general" ? "Umum" : "Prioritas";
  const tipeApi = tipe === "Umum" ? "umum" : "prioritas";

  const sideRaw = String(formData.sisi || "").trim().toLowerCase();
  const sisi = sideRaw === "perempuan" ? "perempuan" : sideRaw === "pria" ? "pria" : "";

  const kode = String(formData.kode || "").trim().replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64);
  const wa = String(formData.wa || "").trim().slice(0, 20);
  const catatan = String(formData.catatan || "").trim().slice(0, 120);

  return {
    ok: true,
    value: {
      nama,
      max: rawMax,
      maxPax: rawMax,
      tipe,
      tipeApi,
      sisi,
      kode,
      wa,
      catatan
    }
  };
}

export const AdminMVC = {
  WISHES_MAX_LENGTH,
  canPerformAdminAction,
  canEditGuest,
  getWishId,
  normalizeWish,
  validateWishEdit,
  validateGuestEdit,
  saveWishOverride,
  renderAdminGuestCardHTML,
  renderAdminWishCardHTML,
  renderEditGuestModalHTML,
  renderEditWishModalHTML,
  Broadcast: {
    ...BroadcastModel,
    renderBroadcastPanelHTML,
    renderAutomationGuideModalHTML
  },
  Audit: {
    ...AuditModel,
    renderAuditPanelHTML
  },
  CsvImport: {
    ...CsvImportModel,
    renderCsvImportModalHTML
  },

  /**
   * Execute wish edit with validation, optimistic update, rollback on failure,
   * and double-submit prevention.
   */
  async submitWishEdit({ state, wish, formData, apiPost, onRender, onToast, onAuthError }) {
    if (!canPerformAdminAction(state)) {
      onToast("Hanya administrator yang dapat mengubah ucapan.");
      return { ok: false };
    }
    const id = getWishId(wish);
    if (inFlightWishEdits.has(id)) return { ok: false, pending: true };

    const check = validateWishEdit(formData);
    if (!check.ok) {
      return { ok: false, error: check.error };
    }

    inFlightWishEdits.add(id);
    const prevSnapshot = { ...wish };
    const nextWish = { ...wish, ...check.value };

    // Optimistic state update
    const idx = state.wishes.findIndex(w => getWishId(w) === id);
    if (idx !== -1) state.wishes[idx] = nextWish;
    onRender();

    try {
      if (!state.demo) {
        await apiPost({
          action: "wishupdate",
          id,
          row: wish.row,
          nama: wish.nama,
          ucapan: nextWish.ucapan,
          hadir: nextWish.hadir,
          status: nextWish.status
        });
      }
      saveWishOverride(nextWish);
      onToast("Ucapan berhasil diperbarui.");
      return { ok: true, wish: nextWish };
    } catch (err) {
      // Rollback optimistic update on failure
      if (idx !== -1) state.wishes[idx] = prevSnapshot;
      onRender();
      const message = (err && err.message) || "Gagal memperbarui ucapan.";
      onToast(message);
      if (onAuthError) onAuthError(err);
      return { ok: false, error: message };
    } finally {
      inFlightWishEdits.delete(id);
    }
  },

  /**
   * Execute guest/invitation edit with admin guard, validation, optimistic update,
   * side mapping sync, rollback on failure, and double-submit protection.
   */
  async submitGuestEdit({
    state,
    guest,
    formData,
    apiPost,
    rebuildLink,
    deriveStats,
    onRender,
    onPersistDemo,
    onToast,
    onAuthError
  }) {
    if (!canEditGuest(state)) {
      onToast("Hanya administrator atau moderator yang dapat mengubah data undangan.");
      return { ok: false };
    }
    const key = String(guest.row ?? guest.kode ?? guest.nama);
    if (inFlightGuestEdits.has(key)) return { ok: false, pending: true };

    const check = validateGuestEdit(formData);
    if (!check.ok) return { ok: false, error: check.error };

    inFlightGuestEdits.add(key);
    const idx = state.guests.findIndex(g => String(g.row) === String(guest.row));
    const prevSnapshot = idx !== -1 ? { ...state.guests[idx] } : { ...guest };
    const prevSideMap = state.guestSideMap ? { ...state.guestSideMap } : null;
    const prevStats = { ...state.stats };
    const v = check.value;

    const nextGuest = {
      ...prevSnapshot,
      nama: v.nama,
      max: v.max,
      maxPax: v.maxPax,
      tipe: v.tipe,
      sisi: v.sisi || prevSnapshot.sisi || "",
      kode: v.kode,
      wa: v.wa,
      catatan: v.catatan
    };
    if (typeof rebuildLink === "function") {
      nextGuest.link = rebuildLink(nextGuest);
    }

    if (idx !== -1) state.guests[idx] = nextGuest;
    if (v.sisi && typeof BroadcastModel.setGuestSide === "function") {
      state.guestSideMap = BroadcastModel.setGuestSide(state.guestSideMap || {}, nextGuest, v.sisi);
    }
    state.stats = deriveStats();
    onRender();

    try {
      if (!state.demo) {
        const res = await apiPost({
          action: "guestupdate",
          row: guest.row,
          prevKode: prevSnapshot.kode || "",
          prevNama: prevSnapshot.nama || "",
          nama: v.nama,
          max: v.max,
          maxPax: v.maxPax,
          tipe: v.tipeApi,
          sisi: v.sisi,
          kode: v.kode,
          wa: v.wa,
          catatan: v.catatan
        });
        if (res && res.guest && typeof res.guest === "object" && idx !== -1) {
          state.guests[idx] = {
            ...nextGuest,
            ...res.guest,
            sisi: v.sisi || nextGuest.sisi || ""
          };
          if (v.sisi && typeof BroadcastModel.setGuestSide === "function") {
            state.guestSideMap = BroadcastModel.setGuestSide(state.guestSideMap || {}, state.guests[idx], v.sisi);
          }
          state.stats = deriveStats();
          onRender();
        }
      } else if (typeof onPersistDemo === "function") {
        onPersistDemo();
      }
      onToast(`Undangan ${v.nama} berhasil diperbarui.`);
      return { ok: true, guest: idx !== -1 ? state.guests[idx] : nextGuest };
    } catch (err) {
      if (idx !== -1) state.guests[idx] = prevSnapshot;
      if (prevSideMap) {
        state.guestSideMap = prevSideMap;
        if (typeof BroadcastModel.saveGuestSides === "function") {
          BroadcastModel.saveGuestSides(prevSideMap);
        }
      }
      state.stats = prevStats;
      onRender();
      const rawMsg = (err && err.message) || "Gagal memperbarui data undangan.";
      const message = /aksi tidak dikenal|unknown action|tidak didukung/i.test(rawMsg)
        ? "Endpoint edit tamu belum aktif di Apps Script. Perbarui file apps-script-mfa/MFA.gs lalu deploy versi baru."
        : rawMsg;
      onToast(message);
      if (onAuthError) onAuthError(err);
      return { ok: false, error: message };
    } finally {
      inFlightGuestEdits.delete(key);
    }
  },

  /**
   * Execute guest deletion with admin guard, optimistic removal, rollback on error,
   * and double-click protection.
   */
  async removeGuest({ state, guest, confirmAction, apiPost, deriveStats, onRender, onToast, onAuthError }) {
    if (!canPerformAdminAction(state)) {
      onToast("Hanya administrator yang dapat menghapus peserta.");
      return { ok: false };
    }
    const key = String(guest.row ?? guest.kode ?? guest.nama);
    if (inFlightDeletes.has(key)) return { ok: false, pending: true };

    const confirmed = await confirmAction(
      "Hapus peserta undangan?",
      `Data ${guest.nama} akan dihapus dari daftar tamu dan RSVP. Tindakan ini tidak dapat dibatalkan.`,
      "Hapus peserta"
    );
    if (!confirmed) return { ok: false, cancelled: true };

    inFlightDeletes.add(key);
    const prevGuests = [...state.guests];
    const prevStats = { ...state.stats };

    // Optimistic removal
    state.guests = state.guests.filter(g => String(g.row) !== String(guest.row));
    state.stats = deriveStats();
    onRender();

    try {
      if (!state.demo) {
        await apiPost({
          action: "guestdelete",
          row: guest.row,
          kode: guest.kode || "",
          nama: guest.nama || ""
        });
      }
      onToast(`${guest.nama} telah dihapus dari daftar tamu.`);
      return { ok: true };
    } catch (err) {
      // Rollback on failure
      state.guests = prevGuests;
      state.stats = prevStats;
      onRender();
      const message = (err && err.message) || "Gagal menghapus peserta.";
      onToast(message);
      if (onAuthError) onAuthError(err);
      return { ok: false, error: message };
    } finally {
      inFlightDeletes.delete(key);
    }
  },

  /**
   * Bulk-delete multiple selected guests sequentially from highest sheet row to lowest
   * so Google Sheets row indices never shift mid-operation. Keeps only failed rows selected.
   */
  async removeGuestsBulk({
    state,
    guests,
    confirmAction,
    apiPost,
    deriveStats,
    onRender,
    onProgress,
    onToast,
    onAuthError
  }) {
    if (!canPerformAdminAction(state)) {
      onToast("Hanya administrator yang dapat menghapus peserta.");
      return { ok: false };
    }
    if (bulkDeleteInFlight) return { ok: false, pending: true };

    const targets = [...new Map(
      (guests || [])
        .filter(g => g && g.row != null)
        .map(g => [String(g.row), g])
    ).values()].sort((a, b) => (Number(b.row) || 0) - (Number(a.row) || 0));

    if (!targets.length) {
      onToast("Pilih minimal satu peserta terlebih dahulu.");
      return { ok: false, empty: true };
    }

    const previewNames = targets.slice(0, 3).map(g => g.nama || "Tanpa nama").join(", ");
    const extraCount = targets.length > 3 ? ` dan ${targets.length - 3} lainnya` : "";
    const confirmed = await confirmAction(
      `Hapus ${targets.length} peserta terpilih?`,
      `Data ${previewNames}${extraCount} akan dihapus dari daftar tamu dan RSVP. Tindakan ini tidak dapat dibatalkan.`,
      `Hapus ${targets.length} peserta`
    );
    if (!confirmed) return { ok: false, cancelled: true };

    bulkDeleteInFlight = true;
    const deletedRows = new Set();
    const failedRows = new Set();
    let lastError = "";
    let authFailed = false;

    try {
      for (let i = 0; i < targets.length; i++) {
        const g = targets[i];
        const rowKey = String(g.row);
        if (onProgress) onProgress(i + 1, targets.length, g);
        try {
          if (!state.demo) {
            await apiPost({
              action: "guestdelete",
              row: g.row,
              kode: g.kode || "",
              nama: g.nama || ""
            });
          }
          deletedRows.add(rowKey);
          state.guests = state.guests.filter(item => String(item.row) !== rowKey);
          if (state.selectedGuestRows) state.selectedGuestRows.delete(rowKey);
        } catch (err) {
          failedRows.add(rowKey);
          lastError = (err && err.message) || "Gagal menghapus peserta.";
          if (onAuthError && /sesi berakhir|sesi admin tidak valid|token tidak valid|silakan masuk kembali/i.test(lastError)) {
            authFailed = true;
            onAuthError(err);
            break;
          }
        }
      }

      if (authFailed) {
        for (let j = 0; j < targets.length; j++) {
          const k = String(targets[j].row);
          if (!deletedRows.has(k)) failedRows.add(k);
        }
      }

      state.stats = deriveStats();
      onRender();

      if (failedRows.size === 0) {
        onToast(`${deletedRows.size} peserta berhasil dihapus.`);
        return { ok: true, deletedCount: deletedRows.size, failedCount: 0 };
      }

      if (deletedRows.size > 0) {
        onToast(`${deletedRows.size} dihapus, ${failedRows.size} gagal (${lastError}).`);
      } else {
        onToast(lastError || "Gagal menghapus peserta terpilih.");
      }
      return { ok: false, deletedCount: deletedRows.size, failedCount: failedRows.size, error: lastError };
    } finally {
      bulkDeleteInFlight = false;
      if (onProgress) onProgress(0, 0, null);
    }
  }
};

window.AdminMVC = AdminMVC;
window.dispatchEvent(new CustomEvent("wedding:admin-mvc-ready", { detail: AdminMVC }));
