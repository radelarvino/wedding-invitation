/**
 * Admin panel view helpers: guest cards (with admin-only delete button),
 * wish cards (with admin-only edit button & moderation status), and edit wish modal.
 */

const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
}[c]));

const ic = n => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;

/**
 * Render guest cards list with admin-only delete action and no single-pax restriction copy.
 */
export function renderAdminGuestCardHTML(g, { admin, selected = false, waHref, fmtNum }) {
  const confirmClass = g.konfirmasi === "Hadir" ? "ok" : g.konfirmasi === "Tidak dapat hadir" ? "no" : "wait";
  const confirmLabel = g.konfirmasi === "Hadir" ? "Hadir" : g.konfirmasi === "Tidak dapat hadir" ? "Berhalangan" : "Belum konfirmasi";
  const rawMax = Math.max(1, +g.max || 1);
  const rawMaxPax = g.maxPax != null && String(g.maxPax).trim() !== "" ? Math.max(1, +g.maxPax || 1) : null;
  const maxPax = rawMaxPax != null && rawMaxPax > 1 ? rawMaxPax : rawMax;
  const mismatch = rawMaxPax != null && rawMaxPax !== rawMax ? ` (Max pax DB: ${fmtNum(rawMaxPax)})` : "";
  const countValue = g.jumlahKonfirmasi
    ? `${fmtNum(g.jumlahKonfirmasi)} / ${fmtNum(maxPax)} orang`
    : `Maks. ${fmtNum(maxPax)} orang${mismatch}`;
  const metaSub = `${esc(g.tipe || "Prioritas")}${g.kode ? ` · <span class="code">${esc(g.kode)}</span>` : ""}`;
  const noteText = String(g.catatan || "").trim();
  const isSelected = Boolean(admin && selected);

  return `<article class="guest-card${isSelected ? " is-selected" : ""}" data-row="${esc(g.row)}">
    <div class="guest-top">
      ${admin ? `<label class="guest-select-wrap" title="Pilih peserta (Shift+Klik untuk rentang)">
        <input class="guest-select-cb" type="checkbox" data-guest-select="${esc(g.row)}" aria-label="Pilih peserta ${esc(g.nama)}"${isSelected ? " checked" : ""}>
      </label>` : ""}
      <span class="guest-avatar">${esc((g.nama || "?").charAt(0).toUpperCase())}</span>
      <div class="guest-id">
        <b>${esc(g.nama)}</b>
        <small>${metaSub}</small>
      </div>
      <span class="pill ${confirmClass}">${confirmLabel}</span>
    </div>
    <div class="guest-meta">
      <div><small>Tipe</small><span>${esc(g.tipe || "Prioritas")}</span></div>
      <div><small>Konfirmasi tamu</small><span>${countValue}</span></div>
    </div>
    ${noteText ? `<p class="guest-note"><small>Catatan:</small> ${esc(noteText)}</p>` : ""}
    <div class="guest-actions">
      <button class="btn btn-sm" type="button" data-copy="${esc(g.row)}">${ic("copy")} Salin link</button>
      <button class="btn btn-sm btn-ghost" type="button" data-copy-msg="${esc(g.row)}" title="Salin teks undangan WhatsApp">${ic("message")} Pesan WA</button>
      <a class="btn btn-sm btn-ghost" href="${esc(waHref(g))}" target="_blank" rel="noopener">${ic("wa")} Kirim WA</a>
      ${admin ? `<button class="icon-btn guest-delete-btn" type="button" data-guest-delete="${esc(g.row)}" aria-label="Hapus peserta ${esc(g.nama)}" title="Hapus peserta">${ic("trash")}</button>` : ""}
    </div>
  </article>`;
}

/**
 * Render wish card with admin-only edit button and optional moderation status badge.
 */
export function renderAdminWishCardHTML(w, { admin, fmtTime }) {
  const hiddenStatus = w.status === "Disembunyikan";
  return `<article class="wish-card" data-wish-id="${esc(w.id)}">
    <div class="wish-head">
      <span class="guest-avatar small">${esc((w.nama || "?").charAt(0).toUpperCase())}</span>
      <div>
        <b>${esc(w.nama)}</b>
        <small>${fmtTime(w.waktu)}</small>
      </div>
      <div class="wish-head-right">
        ${hiddenStatus ? `<span class="pill no wish-status-pill">Disembunyikan</span>` : ""}
        ${w.hadir === "Hadir" ? `<span class="pill ok">Hadir</span>` : w.hadir === "Tidak dapat hadir" ? `<span class="pill no">Berhalangan</span>` : ""}
      </div>
    </div>
    <p>${esc(w.ucapan)}</p>
    ${admin ? `<div class="wish-actions">
      <button class="btn btn-sm btn-ghost wish-edit-btn" type="button" data-wish-edit="${esc(w.id)}" aria-label="Edit ucapan dari ${esc(w.nama)}">${ic("edit")} Edit ucapan</button>
    </div>` : ""}
  </article>`;
}

/**
 * Render the modal form used by administrators to edit a wish and its moderation status.
 */
export function renderEditWishModalHTML(wish, maxLength = 300) {
  const attendance = wish.hadir || "";
  const status = wish.status === "Disembunyikan" ? "Disembunyikan" : "Tampil";

  return `
    <button class="modal-close" type="button" data-close aria-label="Tutup">${ic("x")}</button>
    <p class="eyebrow">Moderasi Ucapan</p>
    <h2>Edit ucapan</h2>
    <p class="modal-sub">Perubahan akan langsung diperbarui pada daftar Wishes.</p>
    <form id="editWishForm" class="modal-form">
      <div class="modal-info">
        <span>Pengirim: <b>${esc(wish.nama)}</b></span>
      </div>
      <div class="field">
        <label for="ewText">Isi ucapan &amp; doa restu</label>
        <textarea id="ewText" name="ucapan" rows="4" maxlength="${maxLength}" required>${esc(wish.ucapan)}</textarea>
        <span class="wish-char-count" id="ewCount">${String(wish.ucapan || "").length} / ${maxLength}</span>
      </div>
      <div class="row">
        <div class="field">
          <label for="ewHadir">Status kehadiran</label>
          <select id="ewHadir" name="hadir">
            <option value="Hadir"${attendance === "Hadir" ? " selected" : ""}>Hadir</option>
            <option value="Tidak dapat hadir"${attendance === "Tidak dapat hadir" ? " selected" : ""}>Tidak dapat hadir</option>
            <option value=""${attendance === "" ? " selected" : ""}>Ucapan saja</option>
          </select>
        </div>
        <div class="field">
          <label for="ewStatus">Status moderasi</label>
          <select id="ewStatus" name="status">
            <option value="Tampil"${status === "Tampil" ? " selected" : ""}>Tampil</option>
            <option value="Disembunyikan"${status === "Disembunyikan" ? " selected" : ""}>Disembunyikan</option>
          </select>
        </div>
      </div>
      <div class="modal-actions">
        <button class="btn btn-ghost" type="button" data-close>Batal</button>
        <button class="btn" type="submit" id="ewSubmit">${ic("check")} Simpan perubahan</button>
      </div>
      <p class="form-msg" id="ewMsg" role="status"></p>
    </form>`;
}
