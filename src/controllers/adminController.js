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
} from "../views/adminPanelView.js";

const inFlightDeletes = new Set();
const inFlightWishEdits = new Set();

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
  }
};

window.AdminMVC = AdminMVC;
window.dispatchEvent(new CustomEvent("wedding:admin-mvc-ready", { detail: AdminMVC }));
