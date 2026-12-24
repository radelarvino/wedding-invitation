/**
 * CSV Import Modal View:
 * - Renders file picker, 4-category breakdown cards, warnings for incomplete/duplicate rows,
 *   inline-editable preview table, and import/export actions inside the admin panel modal.
 */

import { computeImportSummary } from "../models/csvImportModel.js?v=3";

const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
}[c]));

const ic = n => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;

const CAT_META = [
  { id: "priority_pria", label: "Prioritas Pria", sub: "Ramiz · Akad & Tasyakuran", sideClass: "is-pria" },
  { id: "priority_perempuan", label: "Prioritas Perempuan", sub: "Inay · Akad & Tasyakuran", sideClass: "is-perempuan" },
  { id: "general_pria", label: "Umum Pria", sub: "Ramiz · Tasyakuran", sideClass: "is-pria" },
  { id: "general_perempuan", label: "Umum Perempuan", sub: "Inay · Tasyakuran", sideClass: "is-perempuan" }
];

export function renderCsvImportModalHTML({
  fileName = "",
  entries = [],
  skipped = [],
  filter = "all",
  error = "",
  importing = false,
  progressDone = 0,
  progressTotal = 0,
  fmtNum = n => String(n)
}) {
  const hasData = entries.length > 0;
  const summary = computeImportSummary(entries);
  const filtered = entries.filter(e => {
    if (filter === "all") return true;
    if (filter === "incomplete") return e.isIncomplete;
    if (filter === "duplicate") return e.isDuplicate;
    return e.categoryId === filter;
  });

  const filterChips = [
    { id: "all", label: `Semua (${fmtNum(entries.length)})` },
    { id: "priority_pria", label: `Prioritas Pria (${fmtNum(summary.buckets.priority_pria.count)})` },
    { id: "priority_perempuan", label: `Prioritas Perempuan (${fmtNum(summary.buckets.priority_perempuan.count)})` },
    { id: "general_pria", label: `Umum Pria (${fmtNum(summary.buckets.general_pria.count)})` },
    { id: "general_perempuan", label: `Umum Perempuan (${fmtNum(summary.buckets.general_perempuan.count)})` }
  ];
  if (summary.incompleteCount > 0) {
    filterChips.push({ id: "incomplete", label: `Perlu dilengkapi (${fmtNum(summary.incompleteCount)})` });
  }
  if (summary.duplicateCount > 0) {
    filterChips.push({ id: "duplicate", label: `Sudah ada (${fmtNum(summary.duplicateCount)})` });
  }

  const pct = progressTotal > 0 ? Math.min(100, Math.round((progressDone / progressTotal) * 100)) : 0;

  return `
    <div class="csv-modal-inner">
      <button class="modal-close" type="button" data-close aria-label="Tutup"${importing ? " disabled" : ""}>${ic("x")}</button>
      <p class="eyebrow">Impor Database &amp; 4 Spreadsheet</p>
      <h2>Impor CSV Daftar Tamu</h2>
      <p class="modal-sub">Sistem hanya membaca kolom <b>Nama Undangan</b>, <b>Jumlah Undangan</b>, dan <b>Jenis</b> dari daftar <b>Ramiz</b> dan <b>Inay</b>, lalu memisahkannya ke 4 sheet kategori.</p>

      <label class="csv-dropzone${hasData ? " is-compact" : ""}">
        <input type="file" id="csvFileInput" accept=".csv,text/csv"${importing ? " disabled" : ""}>
        <span class="csv-dropzone-icon">${ic("download")}</span>
        <span class="csv-dropzone-copy">
          <b>${fileName ? esc(fileName) : "Pilih file CSV daftar undangan"}</b>
          <small>${hasData ? "Klik untuk mengganti file CSV lain" : "Mendukung format berdampingan Ramiz & Inay (.csv)"}</small>
        </span>
      </label>

      ${error ? `<div class="bc-warn" role="alert">${esc(error)}</div>` : ""}

      ${hasData ? `
        <div class="bc-cat-grid csv-cat-grid">
          ${CAT_META.map(cat => {
            const b = summary.buckets[cat.id];
            const active = filter === cat.id;
            return `
              <button class="bc-cat-card csv-cat-btn ${cat.sideClass}${active ? " is-selected" : ""}" type="button" data-csv-filter="${cat.id}"${importing ? " disabled" : ""}>
                <span class="bc-cat-tag">${esc(cat.sub)}</span>
                <b>${esc(cat.label)}</b>
                <small>${fmtNum(b.count)} undangan · ${fmtNum(b.pax)} pax</small>
              </button>`;
          }).join("")}
        </div>

        ${(summary.incompleteCount > 0 || summary.duplicateCount > 0 || skipped.length > 0) ? `
          <div class="csv-issues">
            ${summary.incompleteCount > 0 ? `<p><b>${fmtNum(summary.incompleteCount)} baris belum lengkap</b> (jumlah/jenis kosong) — tidak dicentang otomatis. Anda dapat mengisinya langsung pada tabel di bawah atau melewati.</p>` : ""}
            ${summary.duplicateCount > 0 ? `<p><b>${fmtNum(summary.duplicateCount)} nama sudah terdaftar</b> di database — dilewati otomatis agar tidak ganda.</p>` : ""}
            ${skipped.length > 0 ? `<p class="csv-skipped-note">${fmtNum(skipped.length)} baris non-tamu dilewati otomatis (${skipped.slice(0, 4).map(s => esc(s.reason)).join(", ")}${skipped.length > 4 ? ", …" : ""}).</p>` : ""}
          </div>` : ""}

        <div class="chips csv-filter-chips">
          ${filterChips.map(c => `<button class="chip${filter === c.id ? " on" : ""}" type="button" data-csv-filter="${c.id}"${importing ? " disabled" : ""}>${esc(c.label)}</button>`).join("")}
        </div>

        <div class="csv-table-wrap">
          <table class="csv-table">
            <thead>
              <tr>
                <th class="col-check"><input type="checkbox" id="csvSelectAll" aria-label="Pilih semua baris tampil"${importing ? " disabled" : ""}></th>
                <th>Nama Undangan</th>
                <th class="col-pax">Jumlah</th>
                <th class="col-type">Jenis</th>
                <th class="col-side">Pihak</th>
                <th>Keterangan</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.length ? filtered.map(e => `
                <tr class="${e.isIncomplete ? "is-incomplete" : ""}${e.isDuplicate ? " is-duplicate" : ""}" data-csv-row-id="${esc(e.id)}">
                  <td class="col-check">
                    <input type="checkbox" data-csv-toggle="${esc(e.id)}"${e.selected && !e.isIncomplete ? " checked" : ""}${e.isIncomplete || importing ? " disabled" : ""} aria-label="Pilih ${esc(e.nama || "baris " + e.rowNum)}">
                  </td>
                  <td>
                    <input class="csv-inline-input" type="text" data-csv-edit="${esc(e.id)}" data-csv-field="nama" value="${esc(e.nama)}" maxlength="80" placeholder="Isi nama tamu"${importing ? " disabled" : ""}>
                  </td>
                  <td class="col-pax">
                    <input class="csv-inline-input csv-inline-num" type="number" min="1" max="20" data-csv-edit="${esc(e.id)}" data-csv-field="jumlah" value="${esc(e.jumlah)}" placeholder="-"${importing ? " disabled" : ""}>
                  </td>
                  <td class="col-type">
                    <select class="csv-inline-select" data-csv-edit="${esc(e.id)}" data-csv-field="tipe"${importing ? " disabled" : ""}>
                      <option value=""${!e.tipe ? " selected" : ""}>—</option>
                      <option value="Prioritas"${e.tipe === "Prioritas" ? " selected" : ""}>Prioritas</option>
                      <option value="Umum"${e.tipe === "Umum" ? " selected" : ""}>Umum</option>
                    </select>
                  </td>
                  <td class="col-side">
                    <span class="pill bc-side-pill is-${esc(e.side)}">${esc(e.hostName)}</span>
                  </td>
                  <td class="col-notes">
                    ${e.catatan ? `<span class="csv-note-tag">${esc(e.catatan)}</span>` : ""}
                    ${(e.notes || []).map(n => `<small class="csv-note-item">${esc(n)}</small>`).join("")}
                  </td>
                </tr>`).join("") : `<tr><td colspan="6" class="csv-empty-cell">Tidak ada baris pada filter ini.</td></tr>`}
            </tbody>
          </table>
        </div>

        ${importing ? `
          <div class="csv-progress">
            <div class="progress-top"><span>Memasukkan ke database… (${fmtNum(progressDone)} / ${fmtNum(progressTotal)})</span><b>${pct}%</b></div>
            <div class="progress-track"><i style="width:${pct}%"></i></div>
          </div>` : ""}

        <div class="modal-actions csv-modal-actions">
          <button class="btn btn-ghost" type="button" id="csvExportXlsxBtn"${importing ? " disabled" : ""}>${ic("download")} Unduh Excel 4 Sheet (.xlsx)</button>
          <button class="btn" type="button" id="csvImportSubmitBtn"${importing || summary.selectedTotal === 0 ? " disabled" : ""}>
            ${importing ? "Mengimpor…" : `${ic("plus")} Masukkan ${fmtNum(summary.selectedTotal)} tamu (${fmtNum(summary.selectedPax)} pax)`}
          </button>
        </div>
      ` : `
        <div class="modal-actions csv-modal-actions">
          <button class="btn btn-ghost" type="button" data-close>Tutup</button>
        </div>
      `}
    </div>
  `;
}
