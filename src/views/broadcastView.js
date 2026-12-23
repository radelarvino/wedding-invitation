/**
 * Broadcast view helpers (v6):
 * - No built-in templates — admin/moderator writes their own kata pengantar per category
 * - Clean, spacious, distraction-free editor with side-by-side live preview
 * - Plain-Indonesian essential insert buttons (+ Nama Tamu, + Link Undangan, + Kuota Tamu, + Kode Prioritas)
 *   with extra variables and optional metadata tucked neatly inside collapsible sections
 * - 1-click "Salin ke semua kategori" and "Kosongkan" actions
 * - 4-category spreadsheet (.xlsx) + per-category CSV downloads & inline side tagging
 */

import {
  FOUR_CATEGORIES,
  CATEGORY_MAP,
  GUEST_SIDE_LABELS,
  PRIMARY_PLACEHOLDERS,
  EXTRA_PLACEHOLDERS,
  getGuestKey,
  isGuestPriority,
  detectGuestSide,
  buildCategoryGroups,
  getGuestEffectiveMax,
  buildSyncedGuestLink,
  normalizeWaNumber,
  formatInvitationMessage,
  formatInvitationSubject,
  buildWaHref,
  buildMailtoHref,
  buildSheetsFormula,
  buildAppsScriptBlastSnippet
} from "../models/broadcastModel.js?v=6";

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

function renderCategoryCardsHTML(groups, sideFilter, settings, sentLog, fmtNum) {
  const catTemplates = (settings && settings.categoryTemplates) || {};
  return `
    <div class="bc-cat-grid" role="region" aria-label="Pembagian 4 spreadsheet tamu">
      ${FOUR_CATEGORIES.map(cat => {
        const list = groups[cat.id] || [];
        const pax = list.reduce((sum, g) => sum + getGuestEffectiveMax(g), 0);
        const sent = list.filter(g => !!sentLog[getGuestKey(g)]).length;
        const hasText = Boolean(String(catTemplates[cat.id] || "").trim());
        const active = sideFilter === cat.id;
        return `
          <article class="bc-cat-card is-${cat.side}${active ? " is-selected" : ""}">
            <button class="bc-cat-main" type="button" data-bc-side-filter="${cat.id}" aria-pressed="${active}">
              <span class="bc-cat-tag">${cat.tier === "priority" ? "Prioritas" : "Umum"} · ${cat.hostShort}</span>
              <b>${esc(cat.shortLabel)}</b>
              <small>${fmtNum(list.length)} tamu · ${fmtNum(pax)} pax · ${fmtNum(sent)} terkirim</small>
            </button>
            <div class="bc-cat-foot">
              <span class="bc-cat-msg-state${hasText ? " is-ready" : ""}">${hasText ? "Pesan siap" : "Belum ditulis"}</span>
              <button class="btn btn-sm btn-ghost" type="button" data-bc-export-cat="${cat.id}"${!list.length ? " disabled" : ""}>${ic("download")} CSV</button>
            </div>
          </article>`;
      }).join("")}
    </div>
    ${groups.unassigned.length > 0 ? `
      <div class="bc-unassigned-bar">
        <span><b>${fmtNum(groups.unassigned.length)} tamu</b> belum ditentukan pihak mempelainya (tetap masuk ke sheet <i>Belum Ditentukan</i> saat ekspor).</span>
        <button class="btn btn-sm btn-ghost" type="button" data-bc-side-filter="unassigned">Filter &amp; tandai pihak</button>
      </div>` : ""}
  `;
}

function renderComposerCardHTML({ allGuests, groups, settings, sideMap, fmtNum }) {
  const validEditors = ["priority_pria", "priority_perempuan", "general_pria", "general_perempuan", "email"];
  const activeEditor = validEditors.includes(settings.activeEditor) ? settings.activeEditor : "priority_pria";
  const isEmail = activeEditor === "email";
  const catTemplates = settings.categoryTemplates || {};
  const activeCat = CATEGORY_MAP[activeEditor] || null;
  const editorVal = isEmail ? String(settings.emailBody || "") : String(catTemplates[activeEditor] || "");
  const helperText = isEmail
    ? "Pesan opsional bila Anda ingin mengirim undangan melalui email (mailto)."
    : (activeCat ? activeCat.helper : "");

  // Pick a real guest from the selected category for accurate live preview
  const samplePool = !isEmail && groups[activeEditor] && groups[activeEditor].length
    ? groups[activeEditor]
    : allGuests;
  const sampleGuest = samplePool.length
    ? samplePool[0]
    : {
        nama: "Nama Contoh Tamu",
        kode: activeCat && activeCat.tier === "general" ? "" : "CONTOH",
        tipe: activeCat && activeCat.tier === "general" ? "Umum" : "Prioritas",
        sisi: activeCat ? activeCat.side : "pria",
        max: 2,
        link: "https://contoh-undangan.id/?to=Nama+Contoh+Tamu&pax=2"
      };

  const previewMsg = isEmail
    ? formatInvitationMessage(sampleGuest, { ...settings, channel: "email" }, sideMap)
    : formatInvitationMessage(sampleGuest, { ...settings, channel: "whatsapp" }, {
        ...sideMap,
        [getGuestKey(sampleGuest)]: activeCat ? activeCat.side : detectGuestSide(sampleGuest, sideMap)
      });
  const previewSubject = isEmail ? formatInvitationSubject(sampleGuest, settings, sideMap) : "";
  const sampleLink = buildSyncedGuestLink(sampleGuest);

  const filledCount = FOUR_CATEGORIES.filter(c => Boolean(String(catTemplates[c.id] || "").trim())).length;

  return `
    <section class="panel-card bc-composer-card" aria-label="Editor kata pengantar">
      <div class="panel-head bc-composer-head">
        <div>
          <p class="eyebrow">Langkah 1 · Kata Pengantar Anda</p>
          <h2>Tulis Pesan per Kategori</h2>
          <p class="panel-copy bc-sub">Tidak ada template bawaan — tulis kata pengantar versi Anda sendiri. Pesan otomatis tersimpan di perangkat ini dan langsung dipakai saat ekspor spreadsheet maupun kirim cepat.</p>
        </div>
        <span class="bc-filled-badge${filledCount === 4 ? " is-complete" : ""}">${fmtNum(filledCount)} / 4 kategori terisi</span>
      </div>

      <div class="bc-cat-tabs" role="tablist" aria-label="Pilih kategori kata pengantar">
        ${FOUR_CATEGORIES.map(cat => {
          const hasText = Boolean(String(catTemplates[cat.id] || "").trim());
          const count = (groups[cat.id] || []).length;
          return `
            <button class="bc-ctab${activeEditor === cat.id ? " on" : ""}" type="button" data-bc-editor="${cat.id}" role="tab" aria-selected="${activeEditor === cat.id}">
              <span class="bc-dot${hasText ? " is-filled" : ""}" aria-hidden="true"></span>
              <span class="bc-ctab-label">${esc(cat.shortLabel)}</span>
              <small>${fmtNum(count)}</small>
            </button>`;
        }).join("")}
        <button class="bc-ctab bc-ctab--email${isEmail ? " on" : ""}" type="button" data-bc-editor="email" role="tab" aria-selected="${isEmail}">
          <span class="bc-dot${String(settings.emailBody || "").trim() ? " is-filled" : ""}" aria-hidden="true"></span>
          <span class="bc-ctab-label">Email</span>
          <small>Opsional</small>
        </button>
      </div>

      <div class="bc-composer-grid">
        <div class="bc-composer-editor">
          <div class="bc-editor-meta">
            <p class="bc-editor-helper">${esc(helperText)}</p>
          </div>

          ${isEmail ? `
            <div class="field bc-subject-field">
              <label for="bcEmailSubjectInput">Subjek email</label>
              <input id="bcEmailSubjectInput" type="text" maxlength="140" value="${esc(settings.emailSubject || "")}" placeholder="Contoh: Undangan Pernikahan Denayu & Ramiz">
            </div>` : ""}

          <div class="bc-insert-bar" role="group" aria-label="Sisipkan data tamu otomatis">
            <small>Sisipkan otomatis:</small>
            <div class="bc-insert-btns">
              ${PRIMARY_PLACEHOLDERS.map(ph => `
                <button class="bc-ins-btn" type="button" data-bc-insert="${esc(ph.token)}" title="${esc(ph.desc)}">+ ${esc(ph.label)}</button>
              `).join("")}
            </div>
          </div>

          <div class="field">
            <label for="bcTemplateInput" class="sr-only">Kata pengantar untuk ${esc(activeCat ? activeCat.shortLabel : "Email")}</label>
            <textarea
              id="bcTemplateInput"
              class="bc-textarea bc-textarea--xl"
              rows="10"
              placeholder="Tulis kata pengantar Anda di sini…&#10;&#10;Gunakan tombol “+ Nama Tamu” dan “+ Link Undangan” di atas agar otomatis berubah sesuai data masing-masing tamu."
            >${esc(editorVal)}</textarea>
          </div>

          <div class="bc-editor-foot">
            <span class="bc-save-hint"><span class="bc-save-dot" aria-hidden="true"></span> Tersimpan otomatis · <span id="bcCharCount">${fmtNum(editorVal.length)}</span> karakter</span>
            <div class="bc-editor-actions">
              ${!isEmail ? `
                <button class="btn btn-sm btn-ghost" type="button" data-bc-apply-all-cats${!editorVal.trim() ? " disabled" : ""} title="Salin teks ini ke keempat kategori agar Anda tinggal menyesuaikan seperlunya">${ic("copy")} Terapkan ke 4 kategori</button>
              ` : ""}
              <button class="btn btn-sm btn-ghost" type="button" data-bc-clear-template${!editorVal.trim() && !(isEmail && String(settings.emailSubject || "").trim()) ? " disabled" : ""}>${ic("trash")} Kosongkan</button>
            </div>
          </div>

          <details class="bc-collapse">
            <summary>Variabel lainnya (opsional)</summary>
            <div class="bc-collapse-body">
              <p class="bc-collapse-note">Klik untuk menyisipkan data acara otomatis ke posisi kursor:</p>
              <div class="bc-extra-chips">
                ${EXTRA_PLACEHOLDERS.map(ph => `
                  <button class="bc-var-chip" type="button" data-bc-insert="${esc(ph.token)}" title="${esc(ph.desc)}">+ ${esc(ph.label)}</button>
                `).join("")}
              </div>
            </div>
          </details>

          <details class="bc-collapse">
            <summary>Info acara tambahan (opsional)</summary>
            <div class="bc-collapse-body">
              <div class="bc-meta-grid">
                <div class="field">
                  <label for="bcGuestTitle">Sapaan default</label>
                  <input id="bcGuestTitle" type="text" maxlength="40" value="${esc(settings.guestTitleDefault || "")}" placeholder="Bapak/Ibu">
                </div>
                <div class="field">
                  <label for="bcDressCode">Dress code</label>
                  <input id="bcDressCode" type="text" maxlength="60" value="${esc(settings.dressCode || "")}" placeholder="Opsional">
                </div>
                <div class="field">
                  <label for="bcRsvpDeadline">Batas RSVP</label>
                  <input id="bcRsvpDeadline" type="text" maxlength="40" value="${esc(settings.rsvpDeadline || "")}" placeholder="Opsional">
                </div>
              </div>
            </div>
          </details>
        </div>

        <aside class="bc-composer-preview" aria-label="Pratinjau pesan langsung">
          <div class="bc-preview-card">
            <div class="bc-preview-card-head">
              <div>
                <small>Pratinjau langsung</small>
                <b>${esc(sampleGuest.nama)}</b>
              </div>
              <span class="pill ${isGuestPriority(sampleGuest) ? "ok" : "wait"}">${isGuestPriority(sampleGuest) ? "Prioritas" : "Umum"}</span>
            </div>

            ${isEmail && previewSubject ? `
              <div class="bc-preview-subj">
                <small>Subjek:</small>
                <span>${esc(previewSubject)}</span>
              </div>` : ""}

            <div class="bc-preview-bubble${previewMsg ? "" : " is-empty"}">
              ${previewMsg
                ? `<pre class="bc-preview-text">${esc(previewMsg)}</pre>`
                : `<p class="bc-preview-empty">Belum ada kata pengantar untuk kategori <b>${esc(activeCat ? activeCat.shortLabel : "Email")}</b>.<br>Mulai ketik di kotak sebelah kiri — pratinjau otomatis muncul di sini.</p>`}
            </div>

            ${sampleLink ? `
              <div class="bc-preview-link">
                <small>Link undangan contoh tamu ini:</small>
                <span>${esc(sampleLink)}</span>
              </div>` : ""}
          </div>
        </aside>
      </div>
    </section>
  `;
}

function renderActiveQueueCard(guest, { idx, total, settings, sentLog, sideMap }) {
  if (!guest) {
    return `
      <div class="bc-focus-empty">
        <span class="bc-focus-check">${ic("check")}</span>
        <h3>Semua tamu pada antrean ini sudah selesai</h3>
        <p>Ubah filter ke <b>Semua</b> atau pilih salah satu kartu kategori di atas untuk melihat daftar tamu.</p>
        <div class="bc-focus-actions">
          <button class="btn btn-sm btn-ghost" type="button" data-bc-filter="all" data-bc-side-filter="all">Lihat semua tamu</button>
          <button class="btn btn-sm" type="button" data-bc-export-xlsx>${ic("download")} Unduh Spreadsheet 4 Sheet (.xlsx)</button>
        </div>
      </div>`;
  }

  const key = getGuestKey(guest);
  const sentAt = sentLog[key];
  const waNum = normalizeWaNumber(guest.wa);
  const isEmail = settings.channel === "email";
  const side = detectGuestSide(guest, sideMap);
  const msg = formatInvitationMessage(guest, settings, sideMap);
  const href = isEmail ? buildMailtoHref(guest, settings, sideMap) : buildWaHref(guest, msg, sideMap);
  const prio = isGuestPriority(guest);
  const missingMsg = !msg.trim();

  return `
    <div class="bc-focus-top">
      <div>
        <span class="bc-step-badge">Kirim cepat · ${idx + 1} dari ${total}</span>
        <h3>${esc(guest.nama)}</h3>
        <p class="bc-focus-meta">
          <span class="pill ${prio ? "ok" : "wait"}">${prio ? "Prioritas" : "Umum"}</span>
          <span class="pill bc-side-pill${side ? ` is-${side}` : ""}">${esc(GUEST_SIDE_LABELS[side] || "Belum ditentukan")}</span>
          ${guest.kode ? `<span class="code">${esc(guest.kode)}</span>` : ""}
          <span>Maks. ${esc(getGuestEffectiveMax(guest))} orang</span>
          <span class="${waNum ? "bc-wa-ok" : "bc-wa-miss"}">${esc(fmtWaDisplay(guest.wa))}</span>
          ${sentAt ? `<span class="pill ok">Terkirim</span>` : ""}
        </p>
      </div>
      <div class="bc-focus-nav">
        <button class="icon-btn" type="button" data-bc-prev aria-label="Tamu sebelumnya" title="Sebelumnya"${idx <= 0 ? " disabled" : ""}>←</button>
        <button class="icon-btn" type="button" data-bc-next aria-label="Tamu berikutnya" title="Berikutnya"${idx >= total - 1 ? " disabled" : ""}>→</button>
      </div>
    </div>

    <div class="bc-focus-side-bar" role="group" aria-label="Pilih pihak mempelai">
      <span>Pihak mempelai:</span>
      <button class="bc-side-btn${side === "pria" ? " on is-pria" : ""}" type="button" data-bc-set-side="${esc(guest.row)}" data-bc-side="pria">Mempelai Pria (Ramiz)</button>
      <button class="bc-side-btn${side === "perempuan" ? " on is-perempuan" : ""}" type="button" data-bc-set-side="${esc(guest.row)}" data-bc-side="perempuan">Mempelai Perempuan (Denayu)</button>
      ${side ? `<button class="bc-side-btn bc-side-clear" type="button" data-bc-set-side="${esc(guest.row)}" data-bc-side="" title="Kosongkan pihak">Reset</button>` : ""}
    </div>

    ${missingMsg ? `<div class="bc-warn">Kata pengantar untuk kategori tamu ini belum ditulis. Tulis dulu di bagian <b>Langkah 1 · Kata Pengantar Anda</b> di atas (atau tombol Kirim akan menyertakan link undangannya saja).</div>` : ""}
    ${!isEmail && !waNum ? `<div class="bc-warn">Nomor WhatsApp belum diisi. Anda tetap bisa klik <b>Pilih kontak WA &amp; lanjut</b> untuk memilih kontak manual di WhatsApp.</div>` : ""}

    <div class="bc-focus-actions">
      ${isEmail
        ? `<a class="btn" href="${esc(href)}" data-bc-send-next="${esc(guest.row)}">${ic("mail")} Buka Email &amp; lanjut</a>`
        : `<a class="btn" href="${esc(href)}" target="_blank" rel="noopener" data-bc-send-next="${esc(guest.row)}">${ic("send")} ${waNum ? "Kirim WA & lanjut" : "Pilih kontak WA & lanjut"}</a>`
      }
      <button class="btn btn-ghost" type="button" data-bc-mark="${esc(guest.row)}" data-bc-sent="${sentAt ? "0" : "1"}">
        ${ic("check")} ${sentAt ? "Batal terkirim" : "Tandai terkirim"}
      </button>
      <button class="btn btn-ghost" type="button" data-bc-copy-msg="${esc(guest.row)}"${missingMsg ? " disabled" : ""}>${ic("copy")} Salin pesan</button>
      <button class="btn btn-ghost" type="button" data-bc-copy-link="${esc(guest.row)}">${ic("link")} Salin link</button>
      ${idx < total - 1 ? `<button class="text-btn bc-skip-btn" type="button" data-bc-next>Lewati →</button>` : ""}
    </div>`;
}

export function renderBroadcastPanelHTML({
  allGuests,
  queue,
  selectedCount,
  filter,
  sideFilter = "all",
  search,
  activeIndex,
  settings,
  sentLog,
  sideMap = {},
  fmtNum
}) {
  const totalAll = allGuests.length;
  const sentAll = allGuests.filter(g => !!sentLog[getGuestKey(g)]).length;
  const withWa = allGuests.filter(g => !!normalizeWaNumber(g.wa)).length;
  const pct = totalAll ? Math.round((sentAll / totalAll) * 100) : 0;
  const groups = buildCategoryGroups(allGuests, sideMap);

  const safeIdx = queue.length ? Math.max(0, Math.min(activeIndex, queue.length - 1)) : 0;
  const currentGuest = queue.length ? queue[safeIdx] : null;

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

  const sideChips = [
    { id: "all", label: "Semua pihak" },
    { id: "priority_pria", label: `Prioritas Pria (${fmtNum(groups.priority_pria.length)})` },
    { id: "priority_perempuan", label: `Prioritas Perempuan (${fmtNum(groups.priority_perempuan.length)})` },
    { id: "general_pria", label: `Umum Pria (${fmtNum(groups.general_pria.length)})` },
    { id: "general_perempuan", label: `Umum Perempuan (${fmtNum(groups.general_perempuan.length)})` }
  ];
  if (groups.unassigned.length > 0) {
    sideChips.push({ id: "unassigned", label: `Belum ditentukan (${fmtNum(groups.unassigned.length)})` });
  }

  return `
    <div class="bc-summary-card panel-card">
      <div class="panel-head bc-head">
        <div>
          <p class="eyebrow">Spreadsheet 4 Kategori &amp; Kirim Massal</p>
          <h2>Kata Pengantar &amp; Link per Pihak Mempelai</h2>
          <p class="panel-copy bc-sub">Bagi tamu ke <b>4 sheet</b> (Prioritas Pria, Prioritas Perempuan, Umum Pria, Umum Perempuan), tulis kata pengantar Anda sendiri, lalu unduh Excel siap impor ke Google Sheets.</p>
        </div>
        <div class="bc-head-actions">
          <button class="btn btn-sm" type="button" data-bc-export-xlsx${!totalAll ? " disabled" : ""}>${ic("download")} Unduh Spreadsheet 4 Sheet (.xlsx)</button>
          <button class="btn btn-sm btn-ghost" type="button" data-bc-export-csv${!totalAll ? " disabled" : ""}>${ic("download")} Ekspor CSV</button>
          <button class="btn btn-sm btn-ghost" type="button" data-bc-open-guide>${ic("book")} Panduan</button>
        </div>
      </div>

      ${renderCategoryCardsHTML(groups, sideFilter, settings, sentLog, fmtNum)}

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

    ${renderComposerCardHTML({ allGuests, groups, settings, sideMap, fmtNum })}

    <section class="panel-card bc-focus-compact" aria-label="Mode kirim cepat">
      ${renderActiveQueueCard(currentGuest, { idx: safeIdx, total: queue.length, settings, sentLog, sideMap })}
    </section>

    <section class="panel-card bc-queue-card" aria-label="Daftar antrean pengiriman">
      <div class="panel-head bc-queue-head">
        <div>
          <p class="eyebrow">Langkah 2 · Kelompokkan &amp; Kirim</p>
          <h2>Daftar Tamu &amp; Pihak Mempelai</h2>
        </div>
      </div>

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

      <div class="chips bc-side-chips" role="group" aria-label="Filter kategori pihak mempelai">
        ${sideChips.map(c => `
          <button class="chip${sideFilter === c.id ? " on" : ""}" type="button" data-bc-side-filter="${c.id}">${esc(c.label)}</button>
        `).join("")}
      </div>

      <div class="bc-bulk-actions">
        <p class="list-count">${fmtNum(queue.length)} tamu pada antrean ini</p>
        <div class="bc-bulk-btns">
          <button class="btn btn-sm btn-ghost" type="button" data-bc-bulk-side="pria"${!queue.length ? " disabled" : ""}>Tandai antrean: Pria</button>
          <button class="btn btn-sm btn-ghost" type="button" data-bc-bulk-side="perempuan"${!queue.length ? " disabled" : ""}>Tandai antrean: Perempuan</button>
          <button class="btn btn-sm btn-ghost" type="button" data-bc-copy-all-msgs${!queue.length ? " disabled" : ""}>${ic("copy")} Salin pesan</button>
          <button class="btn btn-sm btn-ghost" type="button" data-bc-copy-all-links${!queue.length ? " disabled" : ""}>${ic("link")} Salin link</button>
          <button class="btn btn-sm btn-ghost" type="button" data-bc-mark-all${!queue.length ? " disabled" : ""}>${ic("check")} Tandai terkirim</button>
          <button class="btn btn-sm btn-ghost" type="button" data-bc-reset-sent${!sentAll ? " disabled" : ""}>${ic("refresh")} Reset</button>
        </div>
      </div>

      ${!queue.length
        ? `<div class="empty"><span>${ic("check")}</span><p>Tidak ada tamu di filter antrean ini.</p></div>`
        : `<div class="bc-list">${queue.map((g, i) => {
            const sentAt = sentLog[getGuestKey(g)];
            const waNum = normalizeWaNumber(g.wa);
            const active = i === safeIdx;
            const prio = isGuestPriority(g);
            const side = detectGuestSide(g, sideMap);
            const isEmail = settings.channel === "email";
            const actionHref = isEmail ? buildMailtoHref(g, settings, sideMap) : buildWaHref(g, settings, sideMap);
            const hasMsg = Boolean(formatInvitationMessage(g, settings, sideMap).trim());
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
                <div class="bc-row-side" role="group" aria-label="Pihak mempelai ${esc(g.nama)}">
                  <button class="bc-side-mini${side === "pria" ? " on is-pria" : ""}" type="button" data-bc-set-side="${esc(g.row)}" data-bc-side="${side === "pria" ? "" : "pria"}" title="Tandai Mempelai Pria">Pria</button>
                  <button class="bc-side-mini${side === "perempuan" ? " on is-perempuan" : ""}" type="button" data-bc-set-side="${esc(g.row)}" data-bc-side="${side === "perempuan" ? "" : "perempuan"}" title="Tandai Mempelai Perempuan">Wanita</button>
                </div>
                <div class="bc-row-status">
                  ${sentAt ? `<span class="pill ok">Terkirim</span>` : `<span class="pill wait">Belum</span>`}
                </div>
                <div class="bc-row-actions">
                  <button class="icon-btn" type="button" data-bc-copy-msg="${esc(g.row)}" title="Salin pesan personal" aria-label="Salin pesan ${esc(g.nama)}"${hasMsg ? "" : " disabled"}>${ic("copy")}</button>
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
    <p class="eyebrow">Otomasi &amp; Spreadsheet</p>
    <h2>Cara Pakai Spreadsheet 4 Kategori</h2>
    <p class="modal-sub">Semua file dibuka rapi di Google Sheets atau Microsoft Excel.</p>

    <div class="bc-guide">
      <div class="bc-guide-step">
        <b>1. Tulis Kata Pengantar Anda Sendiri</b>
        <p>Pilih tab <b>Prioritas Pria</b>, <b>Prioritas Perempuan</b>, <b>Umum Pria</b>, atau <b>Umum Perempuan</b>, lalu ketik pesan Anda. Gunakan tombol <b>+ Nama Tamu</b> dan <b>+ Link Undangan</b> agar otomatis berganti per tamu. Klik <b>Terapkan ke 4 kategori</b> jika teksnya mirip dan hanya perlu diedit sedikit.</p>
      </div>

      <div class="bc-guide-step">
        <b>2. Unduh Spreadsheet 4 Sheet (.xlsx) → Impor ke Google Sheets</b>
        <p>Klik <b>Unduh Spreadsheet 4 Sheet (.xlsx)</b>. Untuk membukanya di Google Sheets: buka <i>sheets.google.com</i> → <b>File → Impor → Upload</b> file <code>.xlsx</code> tersebut.</p>
      </div>

      <div class="bc-guide-step">
        <div class="bc-code-head">
          <b>3. Tombol Klik Kirim WA di Google Sheets</b>
          <button class="btn btn-sm btn-ghost" type="button" data-bc-copy-raw="${esc(formula)}">${ic("copy")} Salin</button>
        </div>
        <p>Kolom <code>M</code> berisi link <code>wa.me</code> lengkap. Tempel rumus ini di kolom baru baris ke-2:</p>
        <pre class="bc-code">${esc(formula)}</pre>
      </div>

      <div class="bc-guide-step">
        <div class="bc-code-head">
          <b>4. Apps Script + API Fonnte (kirim bertahap per sheet)</b>
          <button class="btn btn-sm btn-ghost" type="button" data-bc-copy-raw="${esc(snippet)}">${ic("copy")} Salin</button>
        </div>
        <p>Simpan API token di <i>Project Settings → Script Properties</i> dengan nama <code>FONNTE_TOKEN</code>, lalu pilih nama sheet kategori yang ingin dikirim.</p>
        <pre class="bc-code">${esc(snippet)}</pre>
      </div>
    </div>

    <div class="modal-actions">
      <button class="btn" type="button" data-close>Tutup</button>
    </div>`;
}
