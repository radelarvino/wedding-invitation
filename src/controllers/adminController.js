/**
 * Admin controller MVC helpers:
 * - Strictly guards edit wishes & delete guest actions behind admin session role
 * - Performs optimistic state updates with rollback on API errors
 * - Prevents duplicate concurrent mutations (double-click guard)
 * - Syncs edited/moderated wishes into the main invitation Wishes deck
 */

import { canPerformAdminAction } from "../models/guestStateModel.js";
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
  renderEditWishModalHTML
} from "../views/adminPanelView.js?v=5";
import * as BroadcastModel from "../models/broadcastModel.js?v=6";
import {
  renderBroadcastPanelHTML,
  renderAutomationGuideModalHTML
} from "../views/broadcastView.js?v=6";
import * as AuditModel from "../models/auditModel.js?v=1";
import { renderAuditPanelHTML } from "../views/auditView.js?v=1";
import * as CsvImportModel from "../models/csvImportModel.js?v=1";
import { renderCsvImportModalHTML } from "../views/csvImportView.js?v=1";

const inFlightDeletes = new Set();
const inFlightWishEdits = new Set();
let bulkDeleteInFlight = false;

export const AdminMVC = {
  WISHES_MAX_LENGTH,
  canPerformAdminAction,
  getWishId,
  normalizeWish,
  validateWishEdit,
  saveWishOverride,
  renderAdminGuestCardHTML,
  renderAdminWishCardHTML,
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
