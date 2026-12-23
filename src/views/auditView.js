/**
 * Audit & Database Safety view helpers:
 * - Live reconciliation between Tamu sheet and RSVP/Wishes
 * - Copyable Google Sheets Ringkasan formula fixes (comma & semicolon locales)
 * - Safe shareable CSV export (excludes Akun hashes/salts)
 */

import { AUDIT_SAFETY_NOTES, RINGKASAN_FORMULAS } from "../models/auditModel.js?v=1";

const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
}[c]));

const ic = n => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;

export function renderAuditPanelHTML({ audit, formulaLocale = "id", fmtNum }) {
  const locKey = formulaLocale === "us" ? "us" : "id";
  const formulaSet = RINGKASAN_FORMULAS[locKey];
  const unmatched = audit.unmatched_rsvp || [];
  const hasMismatch = unmatched.length > 0;

  return `
    <div class="panel-card bc-summary-card">
      <div class="panel-head bc-head">
        <div>
          <p class="eyebrow">Audit Spreadsheet</p>
          <h2>Rekonsiliasi Database &amp; Rekap Aman</h2>
          <p class="panel-copy bc-sub">Status salinan: <span class="pill wait">Aman dengan catatan</span> — ekspor di halaman ini hanya menyertakan data tamu aman (tanpa tab Akun, password hash, atau salt).</p>
        </div>
        <div class="bc-head-actions">
          <button class="btn btn-sm" type="button" data-audit-export-safe>${ic("download")} Ekspor Rekap Aman (CSV)</button>
        </div>
      </div>

      <div class="bc-kpi-row">
        <div class="bc-kpi">
          <small>Tamu terdaftar</small>
          <b>${fmtNum(audit.total_tamu_terdaftar)} <span>(${fmtNum(audit.total_prioritas)} P · ${fmtNum(audit.total_umum)} U)</span></b>
        </div>
        <div class="bc-kpi">
          <small>Total kapasitas</small>
          <b>${fmtNum(audit.total_kapasitas)} <span>orang</span></b>
        </div>
        <div class="bc-kpi">
          <small>Hadir (Tamu / RSVP)</small>
          <b>${fmtNum(audit.total_konfirmasi_hadir_tamu)} <span>/ ${fmtNum(audit.total_konfirmasi_hadir_rsvp)}</span></b>
        </div>
        <div class="bc-kpi">
          <small>Check-in lokasi</small>
          <b>${fmtNum(audit.total_check_in_lokasi)}</b>
        </div>
      </div>

      ${hasMismatch ? `
        <div class="bc-warn">
          Ditemukan <b>${fmtNum(unmatched.length)} konfirmasi Hadir</b> pada data RSVP/Ucapan yang namanya belum tercatat di tab <b>Tamu</b>:
          <b>${unmatched.slice(0, 8).map(u => esc(u.nama)).join(", ")}${unmatched.length > 8 ? ` (+${unmatched.length - 8} lainnya)` : ""}</b>.
          Ini sebabnya angka hadir di tab <i>Tamu</i> bisa berbeda dengan tab <i>RSVP</i>.
        </div>` : `
        <div class="audit-ok-box">${ic("check")} Seluruh konfirmasi Hadir pada RSVP saat ini cocok dengan daftar tamu terdaftar.</div>`}
    </div>

    <div class="bc-grid">
      <section class="panel-card">
        <div class="panel-head">
          <div>
            <p class="eyebrow">Keamanan Salinan</p>
            <h2>Catatan Audit Spreadsheet</h2>
          </div>
        </div>
        <ul class="audit-notes">
          ${AUDIT_SAFETY_NOTES.map(note => `<li>${esc(note)}</li>`).join("")}
        </ul>
      </section>

      <section class="panel-card">
        <div class="panel-head bc-head">
          <div>
            <p class="eyebrow">Perbaikan #ERROR!</p>
            <h2>Rumus Sheet Ringkasan</h2>
          </div>
          <div class="audit-locale-switch" role="group" aria-label="Pemisah rumus">
            <button class="chip${locKey === "id" ? " on" : ""}" type="button" data-audit-locale="id">Indonesia (;)</button>
            <button class="chip${locKey === "us" ? " on" : ""}" type="button" data-audit-locale="us">English (,)</button>
          </div>
        </div>
        <p class="bc-tpl-note" style="margin-top:0;margin-bottom:0.65rem">${esc(formulaSet.label)}. Pilih sesuai pengaturan lokal Google Sheets Anda agar rumus tidak lagi <code>#ERROR!</code>.</p>
        <div class="audit-formula-list">
          ${formulaSet.rows.map(r => `
            <div class="audit-formula-row">
              <div class="audit-formula-main">
                <b>${esc(r.metric)}</b>
                <code>${esc(r.formula)}</code>
              </div>
              <button class="icon-btn" type="button" data-bc-copy-raw="${esc(r.formula)}" title="Salin rumus ${esc(r.metric)}" aria-label="Salin rumus ${esc(r.metric)}">${ic("copy")}</button>
            </div>
          `).join("")}
        </div>
      </section>
    </div>

    <section class="panel-card">
      <div class="panel-head">
        <div>
          <p class="eyebrow">Aturan Ekspor</p>
          <h2>Kolom yang Disertakan (Aman Dibagikan)</h2>
        </div>
      </div>
      <div class="audit-chip-row">
        <span class="pill ok">nama</span>
        <span class="pill ok">jenis_undangan</span>
        <span class="pill ok">link_undangan (tersinkron ?pax=)</span>
        <span class="pill ok">maks_tamu</span>
        <span class="pill ok">status_konfirmasi</span>
        <span class="pill ok">check_in_hadir</span>
        <span class="pill no">Akun / hash / salt dikecualikan</span>
      </div>
    </section>
  `;
}
