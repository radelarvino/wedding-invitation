/**
 * Event book view: renders symmetric 5-row spreads for both Priority
 * (Tasyakuran + Roemah Kraton) and General (Akad Nikah + KUA Tebet <->
 * Tasyakuran + Roemah Kraton) modes.
 * Both columns share identical wrapper geometry:
 *   icon badge | kicker | title | detail | actions
 * Left leaf contains Simpan Jadwal ONLY (no Maps button), with an invisible
 * spacer slot matching Maps height on the right so Simpan Jadwal aligns
 * horizontally with Salin alamat across desktop and mobile.
 */

const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
}[c]));

const ic = n => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;

function renderLocationLeaf(eventItem, locations, venueFallback) {
  const index = locations.findIndex(l => l.event === eventItem.name || l.id === eventItem.type);
  const loc = locations[index];
  const mapDest = encodeURIComponent((loc && (loc.query || loc.address)) || eventItem.location || venueFallback || "");

  if (!loc) {
    return `<article class="evc ev-leaf ev-leaf--right event-right card is-in pt-ready" data-event-type="${esc(eventItem.type || "")}">
      <div class="evp evp--page ev-leaf-inner">
        <div class="evp-venue ev-leaf-grid">
          <span class="evp-pin ev-icon-badge" aria-hidden="true">${ic("pin")}</span>
          <span class="evp-kicker ev-kicker">Lokasi</span>
          <h4 class="evp-place ev-title">${esc(eventItem.name)}</h4>
          <p class="evp-addr ev-detail"></p>
          <div class="evp-actions ev-actions">
            <span class="ev-btn-spacer" aria-hidden="true"></span>
            <span class="ev-btn-spacer" aria-hidden="true"></span>
          </div>
        </div>
      </div>
    </article>`;
  }

  return `<article class="evc ev-leaf ev-leaf--right event-right card is-in pt-ready" data-event-type="${esc(eventItem.type || "")}">
    <div class="evp evp--page ev-leaf-inner">
      <div class="evp-venue ev-leaf-grid">
        <span class="evp-pin ev-icon-badge" aria-hidden="true">${ic("pin")}</span>
        <span class="evp-kicker ev-kicker">Lokasi ${esc(loc.event || eventItem.name)}</span>
        <h4 class="evp-place ev-title">${esc(loc.place)}</h4>
        <p class="evp-addr ev-detail">${esc(loc.address)}</p>
        <div class="evp-actions ev-actions">
          <button class="btn ghost evp-copy ev-btn" type="button" data-copy="${index}">${ic("copy")}<span>Salin alamat</span></button>
          <a class="btn ev-map-btn ev-btn" href="https://www.google.com/maps/dir/?api=1&destination=${mapDest}" target="_blank" rel="noopener" aria-label="Buka lokasi ${esc(loc.place)} di Google Maps">${ic("pin")}<span>Maps</span></a>
        </div>
      </div>
    </div>
  </article>`;
}

function renderEventLeaf(eventItem, calendarURL) {
  const calUrl = typeof calendarURL === "function" ? calendarURL(eventItem) : "#";
  return `<article class="evc ev-leaf ev-leaf--left event-left card is-in pt-ready" data-event-type="${esc(eventItem.type || "")}">
    <div class="evb ev-leaf-inner">
      <div class="ev-leaf-grid">
        <span class="ev-pin ev-icon-badge" aria-hidden="true">${ic("calendar")}</span>
        <div class="ev-eyebrow ev-kicker">${ic("clock")}<span>${esc(eventItem.time)}</span></div>
        <h3 class="ev-title">${esc(eventItem.name)}</h3>
        <p class="ev-date ev-detail">${esc(eventItem.label)}</p>
        <div class="ev-actions">
          <a class="btn ghost ev-btn" href="${esc(calUrl)}" target="_blank" rel="noopener">${ic("calendar")}<span>Simpan Jadwal</span></a>
          <span class="ev-btn-spacer" aria-hidden="true"></span>
        </div>
      </div>
    </div>
  </article>`;
}

/**
 * Render the event book into #ev for either priority (1 spread) or general (2 spreads with 1 <-> 2 nav).
 */
export function renderEventBookView(container, { isPriority, events, locations, venueFallback, calendarURL }) {
  if (!container) return { spreadCount: 0 };

  const safeEvents = Array.isArray(events) ? events : [];
  const tasyakuran = safeEvents.find(e => e.type === "tasyakuran") || safeEvents[1] || safeEvents[0];
  const ordered = isPriority
    ? (tasyakuran ? [tasyakuran] : [])
    : safeEvents.filter(e => !e.only);

  const spreadsHTML = ordered.map((evItem, idx) => `
    <div class="ev-spread ev-book-spread${idx === 0 ? " is-active-spread" : ""}" data-spread-index="${idx}" data-event-type="${esc(evItem.type || "")}"${idx === 0 ? "" : " hidden"}>
      ${renderEventLeaf(evItem, calendarURL)}
      ${renderLocationLeaf(evItem, locations || [], venueFallback)}
    </div>
  `).join("");

  const navHTML = ordered.length > 1
    ? `<div class="ev-book-nav" role="group" aria-label="Navigasi halaman buku acara">
        <button class="ev-book-btn" type="button" data-book-dir="-1" aria-label="Halaman sebelumnya" disabled>${ic("chevron-left")}</button>
        <span class="ev-book-indicator" aria-live="polite">1 / ${ordered.length}</span>
        <button class="ev-book-btn" type="button" data-book-dir="1" aria-label="Halaman berikutnya">${ic("chevron-right")}</button>
      </div>`
    : "";

  container.dataset.eventMode = isPriority ? "priority" : "general";
  container.innerHTML = `<div class="ev-pages" id="evPages" data-book-mode="${isPriority ? "priority" : "general"}">${spreadsHTML}</div>${navHTML}`;
  return { spreadCount: ordered.length };
}
