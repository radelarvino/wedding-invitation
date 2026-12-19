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

function renderCombinedEventLeaf(eventItem, side, locations, venueFallback, calendarURL) {
  const index = locations.findIndex(l => l.event === eventItem.name || l.id === eventItem.type);
  const loc = locations[index];
  const mapDest = encodeURIComponent((loc && (loc.query || loc.address)) || eventItem.location || venueFallback || "");
  const calUrl = typeof calendarURL === "function" ? calendarURL(eventItem) : "#";
  const sideClass = side === "left" ? "ev-leaf--left" : "ev-leaf--right";

  const venueBlock = loc
    ? `<div class="evp-venue ev-combined-venue">
        <span class="evp-pin ev-icon-badge" aria-hidden="true">${ic("pin")}</span>
        <span class="evp-kicker ev-kicker">Lokasi ${esc(loc.event || eventItem.name)}</span>
        <h4 class="evp-place ev-title">${esc(loc.place)}</h4>
        <p class="evp-addr ev-detail">${esc(loc.address)}</p>
        <div class="evp-actions ev-actions">
          <button class="btn ghost evp-copy ev-btn" type="button" data-copy="${index}">${ic("copy")}<span>Salin alamat</span></button>
          <a class="btn ev-map-btn ev-btn" href="https://www.google.com/maps/dir/?api=1&destination=${mapDest}" target="_blank" rel="noopener" aria-label="Buka lokasi ${esc(loc.place)} di Google Maps">${ic("pin")}<span>Maps</span></a>
        </div>
      </div>`
    : `<div class="evp-venue ev-combined-venue">
        <span class="evp-pin ev-icon-badge" aria-hidden="true">${ic("pin")}</span>
        <span class="evp-kicker ev-kicker">Lokasi</span>
        <h4 class="evp-place ev-title">${esc(eventItem.name)}</h4>
        <p class="evp-addr ev-detail"></p>
        <div class="evp-actions ev-actions">
          <span class="ev-btn-spacer" aria-hidden="true"></span>
          <span class="ev-btn-spacer" aria-hidden="true"></span>
        </div>
      </div>`;

  return `<article class="evc ev-leaf ${sideClass} ev-combined-leaf card is-in pt-ready" data-event-type="${esc(eventItem.type || "")}">
    <div class="evb ev-leaf-inner ev-combined-top">
      <div class="ev-leaf-grid">
        <span class="ev-pin ev-icon-badge" aria-hidden="true">${ic("calendar")}</span>
        <div class="ev-eyebrow ev-kicker">${ic("clock")}<span>${esc(eventItem.time)}</span></div>
        <h3 class="ev-title">${esc(eventItem.name)}</h3>
        <p class="ev-date ev-detail">${esc(eventItem.label)}</p>
        <div class="ev-actions">
          <a class="btn ghost ev-btn" href="${esc(calUrl)}" target="_blank" rel="noopener">${ic("calendar")}<span>Simpan Jadwal</span></a>
        </div>
      </div>
    </div>
    <div class="evp evp--page ev-leaf-inner ev-combined-bottom">
      ${venueBlock}
    </div>
  </article>`;
}

/**
 * Render the event book into #ev:
 * - Priority mode: 1 spread — Tasyakuran (left) & Roemah Kraton location (right)
 * - General mode: 1 open book page — Akad Nikah + KUA Tebet (left) & Tasyakuran + Roemah Kraton (right)
 */
export function renderEventBookView(container, { isPriority, events, locations, venueFallback, calendarURL }) {
  if (!container) return { spreadCount: 0 };

  const safeEvents = Array.isArray(events) ? events : [];
  const locs = locations || [];

  if (isPriority) {
    const tasyakuran = safeEvents.find(e => e.type === "tasyakuran") || safeEvents[1] || safeEvents[0];
    const spreadHTML = tasyakuran
      ? `<div class="ev-spread ev-book-spread is-active-spread" data-spread-index="0" data-event-type="${esc(tasyakuran.type || "")}">
          ${renderEventLeaf(tasyakuran, calendarURL)}
          ${renderLocationLeaf(tasyakuran, locs, venueFallback)}
        </div>`
      : "";
    container.dataset.eventMode = "priority";
    container.innerHTML = `<div class="ev-pages" id="evPages" data-book-mode="priority">${spreadHTML}</div>`;
    return { spreadCount: tasyakuran ? 1 : 0 };
  }

  const generalEvents = safeEvents.filter(e => !e.only).slice(0, 2);
  const spreadHTML = generalEvents.length
    ? `<div class="ev-spread ev-book-spread ev-book-spread--combined is-active-spread" data-spread-index="0">
        ${generalEvents.map((evItem, idx) => renderCombinedEventLeaf(evItem, idx === 0 ? "left" : "right", locs, venueFallback, calendarURL)).join("")}
      </div>`
    : "";

  container.dataset.eventMode = "general";
  container.innerHTML = `<div class="ev-pages" id="evPages" data-book-mode="general-single">${spreadHTML}</div>`;
  return { spreadCount: generalEvents.length ? 1 : 0 };
}
