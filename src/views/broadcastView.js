/**
 * Broadcast view helpers (v4):
 * - Tab "Kirim massal" UI with 4 WhatsApp presets + 1 Email Formal template
 * - Editable metadata (sapaan, dress code, batas RSVP) + 10 {{placeholder}} chips
 * - Auto-advance quick-send queue supporting both WhatsApp and Email (mailto:)
 * - Automation guide modal (Google Sheets formula + Fonnte Apps Script snippet)
 */

import {
  TEMPLATE_PRESETS,
  TEMPLATE_PLACEHOLDERS,
  getGuestKey,
  isGuestPriority,
  getGuestEffectiveMax,
  normalizeWaNumber,
  formatInvitationMessage,
  formatInvitationSubject,
  buildWaHref,
  buildMailtoHref,
  buildSheetsFormula,
  buildAppsScriptBlastSnippet
} from "../models/broadcastModel.js?v=4";

const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
}[c]));

const ic = n => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;

function fmtWaDisplay(raw) {
  const n = normalizeWaNumber(raw);
  return n ? `+${n}` : "Belum ada no. WA";
}

function renderActiveQueueCard(guest, { idx, total, settings, sentLog }) {
  if (!guest) {
    return `
      <div class="bc-focus-empty">
        <span class="bc-focus-check">${ic("check")}</span>
        <h3>Semua tamu pada antrean ini sudah selesai</h3>
        <p>Ubah filter ke <b>Semua</b> atau <b>Sudah dikirim</b> untuk melihat ulang daftar, atau reset status kirim bila ingin mengirim pengingat baru.</p>
        <div class="bc-focus-actions">
          <button class="btn btn-sm btn-ghost" type="button" data-bc-filter="all">Lihat semua tamu</button>
          <button class="btn btn-sm btn-ghost" type="button" data-bc-open-guide>Panduan broadcast otomatis</button>
        </div>
      </div>`;
  }

  const key = getGuestKey(guest);
  const sentAt = sentLog[key];
  const waNum = normalizeWaNumber(guest.wa);
  const isEmail = settings.channel === "email";
  const subject = isEmail ? formatInvitationSubject(guest, settings) : "";
  const msg = formatInvitationMessage(guest, settings);
  const href = isEmail ? buildMailtoHref(guest, settings) : buildWaHref(guest, msg);
  const prio = isGuestPriority(guest);

  return `
    <div class="bc-focus-top">
      <div>
        <span class="bc-step-badge">Antrean ${idx + 1} dari ${total} · ${isEmail ? "Email" : "WhatsApp"}</span>
        <h3>${esc(guest.nama)}</h3>
        <p class="bc-focus-meta">
          <span class="pill ${prio ? "ok" : "wait"}">${prio ? "Prioritas" : "Umum"}</span>
          ${guest.kode ? `<span class="code">${esc(guest.kode)}</span>` : ""}
          <span>Maks. ${esc(getGuestEffectiveMax(guest))} orang</span>
          <span class="${waNum ? "bc-wa-ok" : "bc-wa-miss"}">${esc(fmtWaDisplay(guest.wa))}</span>
          ${sentAt ? `<span class="pill ok">Sudah dikirim</span>` : ""}
        </p>
      </div>
      <div class="bc-focus-nav">
        <button class="icon-btn" type="button" data-bc-prev aria-label="Tamu sebelumnya" title="Sebelumnya"${idx <= 0 ? " disabled" : ""}>←</button>
        <button class="icon-btn" type="button" data-bc-next aria-label="Tamu berikutnya" title="Berikutnya"${idx >= total - 1 ? " disabled" : ""}>→</button>
      </div>
    </div>

    ${!isEmail && !waNum ? `<div class="bc-warn">Nomor WhatsApp belum diisi. Klik <b>Pilih kontak WA &amp; lanjut</b> untuk memilih kontak manual di WhatsApp, atau beralih ke kanal <b>Email</b>.</div>` : ""}

    ${isEmail ? `
      <div class="bc-subject-bar">
        <div>
          <small>Subjek email</small>
          <b class="bc-subject-preview">${esc(subject)}</b>
        </div>
        <button class="btn btn-sm btn-ghost" type="button" data-bc-copy-subject="${esc(guest.row)}">${ic("copy")} Salin subjek</button>
      </div>` : ""}

    <div class="bc-preview-box">
      <div class="bc-preview-head">
        <span>${isEmail ? "Pratinjau isi email personal" : "Pratinjau pesan WhatsApp personal"}</span>
        <span>${msg.length} karakter</span>
      </div>
      <pre class="bc-preview-text">${esc(msg)}</pre>
    </div>

    <div class="bc-focus-actions">
      ${isEmail
        ? `<a class="btn" href="${esc(href)}" data-bc-send-next="${esc(guest.row)}">${ic("mail")} Buka Email &amp; lanjut</a>`
        : `<a class="btn" href="${esc(href)}" target="_blank" rel="noopener" data-bc-send-next="${esc(guest.row)}">${ic("send")} ${waNum ? "Kirim WA & lanjut" : "Pilih kontak WA & lanjut"}</a>`
      }
      <button class="btn btn-ghost" type="button" data-bc-mark="${esc(guest.row)}" data-bc-sent="${sentAt ? "0" : "1"}">
        ${ic("check")} ${sentAt ? "Batal terkirim" : "Tandai terkirim"}
      </button>
      <button class="btn btn-ghost" type="button" data-bc-copy-msg="${esc(guest.row)}">${ic("copy")} Salin pesan</button>
      <button class="btn btn-ghost" type="button" data-bc-copy-link="${esc(guest.row)}">${ic("link")} Salin link</button>
      ${idx < total - 1 ? `<button class="text-btn bc-skip-btn" type="button" data-bc-next>Lewati tamu ini →</button>` : ""}
    </div>`;
}

export function renderBroadcastPanelHTML({
  allGuests,
  queue,
  selectedCount,
  filter,
  search,
  activeIndex,
  settings,
  sentLog,
  fmtNum
}) {
  const totalAll = allGuests.length;
  const sentAll = allGuests.filter(g => !!sentLog[getGuestKey(g)]).length;
  const withWa = allGuests.filter(g => !!normalizeWaNumber(g.wa)).length;
  const pct = totalAll ? Math.round((sentAll / totalAll) * 100) : 0;

  const safeIdx = queue.length ? Math.max(0, Math.min(activeIndex, queue.length - 1)) : 0;
  const currentGuest = queue.length ? queue[safeIdx] : null;
  const activeEditor = ["priority", "general", "email"].includes(settings.activeEditor)
    ? settings.activeEditor
    : (settings.channel === "email" ? "email" : "priority");
  const editorVal = activeEditor === "email"
    ? settings.emailBody
    : activeEditor === "general"
      ? settings.general
      : settings.priority;

  const chips = [
    { id: "pending", label: "Belum dikirim" },
    { id: "sent", label: "Sudah dikirim" },
    { id: "with-wa", label: "Ada no. WA" },
    { id: "no-wa", label: "Tanpa no. WA" },
    { id: "all", label: "Semua" }
  ];
  if (selectedCount > 0) {
    chips.unshift({ id: "selected", label: `Terpilih (${fmtNum(selectedCount)})` });
  }

  return `
    <div class="bc-summary-card panel-card">
      <div class="panel-head bc-head">
        <div>
          <p class="eyebrow">Pengiriman Massal</p>
          <h2>Skema &amp; Antrean Kirim Link (WhatsApp &amp; Email)</h2>
          <p class="panel-copy bc-sub">Kirim undangan personal secara berurutan dengan 5 template siap pakai (4 WhatsApp &amp; 1 Email), atau ekspor CSV lengkap untuk tool WA Blast &amp; Mail Merge.</p>
        </div>
        <div class="bc-head-actions">
          <button class="btn btn-sm btn-ghost" type="button" data-bc-open-guide>${ic("book")} Panduan otomatis</button>
          <button class="btn btn-sm" type="button" data-bc-export-csv>${ic("download")} Ekspor CSV Broadcast</button>
        </div>
      </div>

      <div class="bc-kpi-row">
        <div class="bc-kpi">
          <small>Sudah dikirim</small>
          <b>${fmtNum(sentAll)} <span>/ ${fmtNum(totalAll)}</span></b>
        </div>
        <div class="bc-kpi">
          <small>Belum dikirim</small>
          <b>${fmtNum(Math.max(0, totalAll - sentAll))}</b>
        </div>
        <div class="bc-kpi">
          <small>Siap kirim (ada no. WA)</small>
          <b>${fmtNum(withWa)}</b>
        </div>
        <div class="bc-kpi">
          <small>Tanpa no. WA</small>
          <b>${fmtNum(Math.max(0, totalAll - withWa))}</b>
        </div>
      </div>

      <div class="progress-top">
        <span>Progres pengiriman undangan (tersimpan di perangkat ini)</span>
        <b>${pct}%</b>
      </div>
      <div class="progress-track"><i style="width:${pct}%"></i></div>
    </div>

    <div class="bc-grid">
      <section class="panel-card bc-focus-card" aria-label="Mode kirim cepat">
        ${renderActiveQueueCard(currentGuest, { idx: safeIdx, total: queue.length, settings, sentLog })}
      </section>

      <section class="panel-card bc-template-card" aria-label="Template pesan undangan">
        <div class="panel-head bc-tpl-head">
          <div>
            <p class="eyebrow">Template Pesan</p>
            <h2>Sesuaikan teks &amp; metadata</h2>
          </div>
        </div>

        <div class="bc-presets" role="group" aria-label="Preset pesan">
          ${Object.values(TEMPLATE_PRESETS).map(p => `
            <button class="chip${settings.preset === p.id ? " on" : ""}" type="button" data-bc-preset="${p.id}">${esc(p.label)}</button>
          `).join("")}
        </div>

        <div class="bc-editor-tabs bc-editor-tabs--three" role="tablist">
          <button class="bc-etab${activeEditor === "priority" ? " on" : ""}" type="button" data-bc-editor="priority" role="tab" aria-selected="${activeEditor === "priority"}">WA Prioritas</button>
          <button class="bc-etab${activeEditor === "general" ? " on" : ""}" type="button" data-bc-editor="general" role="tab" aria-selected="${activeEditor === "general"}">WA Umum</button>
          <button class="bc-etab${activeEditor === "email" ? " on" : ""}" type="button" data-bc-editor="email" role="tab" aria-selected="${activeEditor === "email"}">Email Formal</button>
        </div>

        <div class="bc-meta-grid">
          <div class="field">
            <label for="bcGuestTitle">Sapaan default</label>
            <input id="bcGuestTitle" type="text" maxlength="40" value="${esc(settings.guestTitleDefault || "Bapak/Ibu")}" placeholder="Bapak/Ibu">
          </div>
          <div class="field">
            <label for="bcDressCode">Dress code</label>
            <input id="bcDressCode" type="text" maxlength="60" value="${esc(settings.dressCode || "")}" placeholder="Formal / Batik">
          </div>
          <div class="field">
            <label for="bcRsvpDeadline">Batas RSVP</label>
            <input id="bcRsvpDeadline" type="text" maxlength="40" value="${esc(settings.rsvpDeadline || "")}" placeholder="4 Januari 2027">
          </div>
        </div>

        ${activeEditor === "email" ? `
          <div class="field" style="margin-bottom:0.55rem">
            <label for="bcEmailSubjectInput">Subjek Email</label>
            <input id="bcEmailSubjectInput" type="text" maxlength="140" value="${esc(settings.emailSubject || "")}" placeholder="Subjek email undangan…">
          </div>` : ""}

        <div class="field">
          <label for="bcTemplateInput" class="sr-only">Isi template pesan</label>
          <textarea id="bcTemplateInput" class="bc-textarea" rows="8" placeholder="Tulis pesan undangan…">${esc(editorVal)}</textarea>
        </div>

        <div class="bc-placeholders">
          <small>Sisipkan variabel:</small>
          ${TEMPLATE_PLACEHOLDERS.map(ph => `
            <button class="bc-var-chip" type="button" data-bc-insert="${esc(ph.token)}" title="${esc(ph.desc)}">${esc(ph.token)}</button>
          `).join("")}
        </div>

        <p class="bc-tpl-note">Perubahan template &amp; metadata otomatis tersimpan, termasuk sinkronisasi parameter <code>?pax=</code> sesuai kuota database.</p>
      </section>
    </div>

    <section class="panel-card bc-queue-card" aria-label="Daftar antrean pengiriman">
      <div class="toolbar bc-toolbar">
        <div class="search-box">
          ${ic("search")}
          <input id="bcSearch" type="search" value="${esc(search)}" placeholder="Cari tamu di antrean…" autocomplete="off">
        </div>
        <div class="chips" id="bcFilters">
          ${chips.map(c => `
            <button class="chip${filter === c.id ? " on" : ""}" type="button" data-bc-filter="${c.id}">${esc(c.label)}</button>
          `).join("")}
        </div>
      </div>

      <div class="bc-bulk-actions">
        <p class="list-count">${fmtNum(queue.length)} tamu pada antrean ini</p>
        <div class="bc-bulk-btns">
          <button class="btn btn-sm btn-ghost" type="button" data-bc-copy-all-msgs${!queue.length ? " disabled" : ""}>${ic("copy")} Salin semua pesan</button>
          <button class="btn btn-sm btn-ghost" type="button" data-bc-copy-all-links${!queue.length ? " disabled" : ""}>${ic("link")} Salin semua link</button>
          <button class="btn btn-sm btn-ghost" type="button" data-bc-mark-all${!queue.length ? " disabled" : ""}>${ic("check")} Tandai semua terkirim</button>
          <button class="btn btn-sm btn-ghost" type="button" data-bc-reset-sent${!sentAll ? " disabled" : ""}>${ic("refresh")} Reset status</button>
        </div>
      </div>

      ${!queue.length
        ? `<div class="empty"><span>${ic("check")}</span><p>Tidak ada tamu di filter antrean ini.</p></div>`
        : `<div class="bc-list">${queue.map((g, i) => {
            const sentAt = sentLog[getGuestKey(g)];
            const waNum = normalizeWaNumber(g.wa);
            const active = i === safeIdx;
            const prio = isGuestPriority(g);
            const isEmail = settings.channel === "email";
            const actionHref = isEmail ? buildMailtoHref(g, settings) : buildWaHref(g, settings);
            return `
              <article class="bc-row${active ? " is-active" : ""}${sentAt ? " is-sent" : ""}" data-bc-row="${esc(g.row)}">
                <label class="bc-row-check" title="${sentAt ? "Sudah dikirim (klik untuk batal)" : "Tandai sudah dikirim"}">
                  <input type="checkbox" data-bc-toggle="${esc(g.row)}"${sentAt ? " checked" : ""} aria-label="Status kirim ${esc(g.nama)}">
                </label>
                <button class="bc-row-main" type="button" data-bc-focus="${i}">
                  <b>${esc(g.nama)}</b>
                  <small>
                    <span>${prio ? "Prioritas" : "Umum"}</span>
                    ${g.kode ? `· <span class="code">${esc(g.kode)}</span>` : ""}
                    · <span>Maks. ${esc(getGuestEffectiveMax(g))}</span>
                    · <span class="${waNum ? "bc-wa-ok" : "bc-wa-miss"}">${esc(fmtWaDisplay(g.wa))}</span>
                  </small>
                </button>
                <div class="bc-row-status">
                  ${sentAt ? `<span class="pill ok">Terkirim</span>` : `<span class="pill wait">Belum</span>`}
                </div>
                <div class="bc-row-actions">
                  <button class="icon-btn" type="button" data-bc-copy-msg="${esc(g.row)}" title="Salin pesan personal" aria-label="Salin pesan ${esc(g.nama)}">${ic("copy")}</button>
                  <a class="btn btn-sm btn-ghost" href="${esc(actionHref)}"${isEmail ? "" : ' target="_blank" rel="noopener"'} data-bc-mark-click="${esc(g.row)}">${ic(isEmail ? "mail" : "wa")} ${isEmail ? "Email" : "WA"}</a>
                </div>
              </article>`;
          }).join("")}</div>`}
    </section>
  `;
}

export function renderAutomationGuideModalHTML() {
  const formula = buildSheetsFormula();
  const snippet = buildAppsScriptBlastSnippet();

  return `
    <button class="modal-close" type="button" data-close aria-label="Tutup">${ic("x")}</button>
    <p class="eyebrow">Otomasi Pengiriman</p>
    <h2>Skema Kirim Tanpa Satu per Satu</h2>
    <p class="modal-sub">Pilih skema sesuai jumlah tamu dan kebutuhan keamanan akun WhatsApp / Email Anda.</p>

    <div class="bc-guide">
      <div class="bc-guide-step">
        <b>1. Antrean Kirim Cepat di Dashboard (Paling Aman &amp; Gratis)</b>
        <p>Gunakan tab <b>Kirim massal</b>: pilih salah satu dari 5 template (WA Formal, WA Kasual Hangat, WA VIP Prioritas, WA Pengingat, atau Email Formal). Setiap klik kirim otomatis menandai tamu sudah dikirim dan memindahkan antrean ke tamu berikutnya.</p>
      </div>

      <div class="bc-guide-step">
        <b>2. Ekspor CSV untuk Tool WA Blast / Mail Merge Email</b>
        <p>Klik <b>Ekspor CSV Broadcast</b> untuk mengunduh file berisi nomor ternormalisasi (<code>628...</code>), link personal tersinkron <code>?pax=</code>, pesan WA lengkap, link <code>wa.me</code>, serta <b>subjek &amp; isi Email</b>. Gunakan jeda minimal <b>15–30 detik</b> antar pesan WA.</p>
      </div>

      <div class="bc-guide-step">
        <div class="bc-code-head">
          <b>3. Rumus Google Sheets (tombol WA otomatis di kolom baru)</b>
          <button class="btn btn-sm btn-ghost" type="button" data-bc-copy-raw="${esc(formula)}">${ic("copy")} Salin</button>
        </div>
        <p>Asumsi kolom <code>A</code>=Nama, <code>B</code>=WhatsApp, <code>G</code>=Link Undangan. Tempel di baris ke-2 lalu tarik ke bawah.</p>
        <pre class="bc-code">${esc(formula)}</pre>
      </div>

      <div class="bc-guide-step">
        <div class="bc-code-head">
          <b>4. Apps Script + API Fonnte (otomatis penuh dengan jeda 15 detik)</b>
          <button class="btn btn-sm btn-ghost" type="button" data-bc-copy-raw="${esc(snippet)}">${ic("copy")} Salin</button>
        </div>
        <p>Simpan API token di <i>Project Settings → Script Properties</i> dengan nama <code>FONNTE_TOKEN</code>, lalu jadwalkan trigger per jam agar pengiriman bertahap aman.</p>
        <pre class="bc-code">${esc(snippet)}</pre>
      </div>
    </div>

    <div class="modal-actions">
      <button class="btn" type="button" data-close>Tutup</button>
    </div>`;
}
