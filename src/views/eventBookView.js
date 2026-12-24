/**
 * Event book view (v3.6.0):
 * Swapped guest link mapping read from guestStateModel single source of truth:
 * - General mode (default / ?vip=0 / ?tier=umum):
 *     Tasyakuran only — 1 spread: Tasyakuran (left) & Roemah Kraton (right)
 *     Akad Nikah is hidden/omitted completely.
 * - Priority mode (?vip=1 / ?tier=priority / verified ?k=):
 *     Akad Nikah & Tasyakuran — 1 open book page:
 *     Akad Nikah + KUA Tebet (left) & Tasyakuran + Roemah Kraton (right)
 *
 * Copy cleanup:
 * - 'Lokasi Akad Nikah' and 'Lokasi Tasyakuran' kicker labels removed.
 * - Location grids use clean 4-row symmetry (badge | title | detail | actions)
 *   so cards remain balanced with zero wasted blank space.
 */

import { EVENT_SCOPE, getEventScope, resolveVisibleEvents } from "../models/guestStateModel.js?v=6";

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
        <div class="evp-venue ev-leaf-grid ev-leaf-grid--no-kicker">
          <span class="evp-pin ev-icon-badge" aria-hidden="true">${ic("pin")}</span>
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
      <div class="evp-venue ev-leaf-grid ev-leaf-grid--no-kicker">
        <span class="evp-pin ev-icon-badge" aria-hidden="true">${ic("pin")}</span>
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
        <h4 class="evp-place ev-title">${esc(loc.place)}</h4>
        <p class="evp-addr ev-detail">${esc(loc.address)}</p>
        <div class="evp-actions ev-actions">
          <button class="btn ghost evp-copy ev-btn" type="button" data-copy="${index}">${ic("copy")}<span>Salin alamat</span></button>
          <a class="btn ev-map-btn ev-btn" href="https://www.google.com/maps/dir/?api=1&destination=${mapDest}" target="_blank" rel="noopener" aria-label="Buka lokasi ${esc(loc.place)} di Google Maps">${ic("pin")}<span>Maps</span></a>
        </div>
      </div>`
    : `<div class="evp-venue ev-combined-venue">
        <span class="evp-pin ev-icon-badge" aria-hidden="true">${ic("pin")}</span>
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
 * Render the event book into #ev using the swapped scope mapping:
 * - GENERAL (tasyakuran_only): 1 spread — Tasyakuran (left) & Roemah Kraton (right)
 * - PRIORITY (akad_nikah_and_tasyakuran): 1 open book page — Akad Nikah + KUA Tebet (left) & Tasyakuran + Roemah Kraton (right)
 */
export function renderEventBookView(container, { isPriority, events, locations, venueFallback, calendarURL }) {
  if (!container) return { spreadCount: 0, eventScope: EVENT_SCOPE.GENERAL };

  const scopeMeta = getEventScope(isPriority);
  const visibleEvents = resolveVisibleEvents(events, scopeMeta.isPriority);
  const locs = locations || [];

  container.dataset.eventMode = scopeMeta.mode;
  container.dataset.eventScope = scopeMeta.eventScope;

  if (scopeMeta.eventScope === EVENT_SCOPE.PRIORITY) {
    const spreadHTML = visibleEvents.length
      ? `<div class="ev-spread ev-book-spread ev-book-spread--combined is-active-spread" data-spread-index="0" data-event-scope="${EVENT_SCOPE.PRIORITY}">
          ${visibleEvents.map((evItem, idx) => renderCombinedEventLeaf(evItem, idx === 0 ? "left" : "right", locs, venueFallback, calendarURL)).join("")}
        </div>`
      : "";
    container.innerHTML = `<div class="ev-pages" id="evPages" data-book-mode="priority-combined" data-event-scope="${EVENT_SCOPE.PRIORITY}">${spreadHTML}</div>`;
    return { spreadCount: visibleEvents.length ? 1 : 0, eventScope: EVENT_SCOPE.PRIORITY };
  }

  const tasyakuran = visibleEvents[0] || null;
  const spreadHTML = tasyakuran
    ? `<div class="ev-spread ev-book-spread ev-book-spread--single-event is-active-spread" data-spread-index="0" data-event-type="${esc(tasyakuran.type || "tasyakuran")}" data-event-scope="${EVENT_SCOPE.GENERAL}">
        ${renderEventLeaf(tasyakuran, calendarURL)}
        ${renderLocationLeaf(tasyakuran, locs, venueFallback)}
      </div>`
    : "";
  container.innerHTML = `<div class="ev-pages" id="evPages" data-book-mode="general-tasyakuran" data-event-scope="${EVENT_SCOPE.GENERAL}">${spreadHTML}</div>`;
  return { spreadCount: tasyakuran ? 1 : 0, eventScope: EVENT_SCOPE.GENERAL };
}
