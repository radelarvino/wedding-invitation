/**
 * RSVP & Wishes view helpers: clean dropdown without single-pax restriction copy,
 * white input surfaces, and slim centered Wishes cards.
 */

import { getWishDeckState } from "../models/wishesStoreModel.js?v=2";

const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
}[c]));

/**
 * Populate the RSVP guest count select silently respecting maxPax (no restriction label text).
 */
export function renderRsvpCountControl(selectEl, labelEl, hintEl, maxPax) {
  const max = Math.min(20, Math.max(1, Math.floor(Number(maxPax) || 1)));
  if (selectEl) {
    selectEl.innerHTML = Array.from({ length: max }, (_, i) =>
      `<option value="${i + 1}">${i + 1} orang</option>`
    ).join("");
    selectEl.value = "1";
    selectEl.dataset.maxPax = String(max);
  }
  if (labelEl) {
    labelEl.textContent = "Jumlah tamu";
  }
  if (hintEl) {
    hintEl.textContent = "Mohon konfirmasi kehadiran sebelum hari acara.";
  }
}

/**
 * Render a slim, centered wish card for the 6-second Wishes deck.
 */
export function renderWishCardHTML(wish = {}, index = 0) {
  const name = String(wish.nama || "Tamu").trim();
  const initial = name.charAt(0).toUpperCase() || "?";
  const delayMs = Math.min(index, 8) * 45;
  return `<article class="card wish" data-wish-id="${esc(wish.id || "")}" style="--d:${delayMs}ms">
    <div class="wish-top">
      <span class="avatar" aria-hidden="true">${esc(initial)}</span>
      <div class="wish-who">
        <b>${esc(name)}</b>
      </div>
    </div>
    <p>${esc(wish.ucapan || "")}</p>
  </article>`;
}

/**
 * Commit active slide, leaving slide, counter label, and nav button states
 * in one atomic DOM pass while keeping track scrollLeft pinned to 0.
 */
export function syncWishDeckView({ stage, car, countEl, prevBtn, nextBtn, activeIndex, prevIndex, dir }) {
  const items = car ? [...car.children] : [];
  const deck = getWishDeckState(activeIndex, items.length);

  if (car && car.scrollLeft !== 0) {
    car.scrollLeft = 0;
  }

  stage.classList.toggle("single", deck.isSingle);
  if (countEl) countEl.textContent = deck.label;
  if (prevBtn) prevBtn.disabled = deck.isSingle;
  if (nextBtn) nextBtn.disabled = deck.isSingle;

  const isTransitioning = deck.canNavigate && prevIndex !== deck.index && prevIndex >= 0 && prevIndex < deck.total;
  if (isTransitioning) {
    stage.setAttribute("data-wish-dir", dir >= 0 ? "next" : "prev");
    stage.classList.add("is-wish-shifting");
  }

  items.forEach((el, i) => {
    const isActive = i === deck.index;
    const isLeaving = isTransitioning && i === prevIndex;
    el.classList.toggle("act", isActive);
    el.classList.toggle("is-wish-active", isActive);
    el.classList.toggle("is-wish-leaving", isLeaving);
    el.setAttribute("aria-hidden", String(!isActive));
  });

  return { ...deck, isTransitioning };
}
