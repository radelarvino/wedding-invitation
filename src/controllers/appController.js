/**
 * Main application MVC bridge controller.
 * Exposes clean model/view/controller helpers for script.js, manages the
 * centralized 6-second Wishes deck controller (anti-clipping wrap & cleanup),
 * and wires cross-tab reactive sync when administrators edit or hide wishes.
 */

import {
  EVENT_SCOPE,
  getEventScope,
  resolveVisibleEvents,
  getPrimaryEvent,
  resolveGuestMode,
  normalizeGuestPayload,
  canPerformAdminAction
} from "../models/guestStateModel.js?v=6";
import {
  WISHES_SYNC_KEY,
  applyWishOverrides,
  normalizeWish,
  normalizeWishIndex
} from "../models/wishesStoreModel.js?v=2";
import { renderEventBookView } from "../views/eventBookView.js?v=4";
import {
  renderRsvpCountControl,
  renderWishCardHTML,
  syncWishDeckView
} from "../views/rsvpWishesView.js?v=2";
import { createBookTransitionController } from "./bookTransitionController.js?v=2";

let activeBookController = null;
let activeWishDeckController = null;
let syncBound = false;

/**
 * Create a single centralized Wishes deck controller with:
 * - Strict modulo index wrapping (2/2 -> 1/2, 1/2 -> 2/2)
 * - Cancellation of pending rAF/timers before each transition (no clipped overlap)
 * - Single 6-second auto-rotation scheduler paused on hidden/offscreen/hover/focus/drag
 * - Full lifecycle cleanup on destroy / pagehide
 */
function createWishDeckController({ stage, car, countEl, prevBtn, nextBtn, intervalMs = 6000 }) {
  if (!stage || !car) return null;

  if (activeWishDeckController) {
    activeWishDeckController.destroy();
    activeWishDeckController = null;
  }

  stage.dataset.wishDeck = "1";
  const pp = stage.querySelector(".pp");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ic = n => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;

  let index = 0;
  let autoTimer = 0;
  let leavingTimer = 0;
  let rafId = 0;
  let paused = false;
  let visible = true;
  let hovering = false;
  let focused = false;
  let touchActive = false;
  let touchStartX = 0;
  let destroyed = false;
  let observer = null;

  const cancelAuto = () => {
    clearTimeout(autoTimer);
    autoTimer = 0;
  };

  const cancelTransition = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    clearTimeout(leavingTimer);
    leavingTimer = 0;
    stage.classList.remove("is-wish-shifting");
    [...car.children].forEach(el => {
      el.classList.remove("is-wish-leaving");
      el.style.willChange = "";
    });
  };

  const arm = () => {
    cancelAuto();
    if (destroyed || reduceMotion) return;
    const total = car.children.length;
    if (total < 2 || paused || !visible || document.hidden || hovering || focused || touchActive) return;
    autoTimer = setTimeout(() => {
      autoTimer = 0;
      if (destroyed || paused || !visible || document.hidden || hovering || focused || touchActive) return;
      go(1);
    }, intervalMs);
  };

  const commitSlide = (nextRawIndex, prevIndex, dir) => {
    const total = car.children.length;
    if (total <= 0) {
      cancelTransition();
      syncWishDeckView({ stage, car, countEl, prevBtn, nextBtn, activeIndex: 0, prevIndex: -1, dir: 1 });
      return;
    }

    const nextIndex = normalizeWishIndex(nextRawIndex, total);
    index = nextIndex;

    const result = syncWishDeckView({
      stage,
      car,
      countEl,
      prevBtn,
      nextBtn,
      activeIndex: nextIndex,
      prevIndex,
      dir
    });

    if (result.isTransitioning) {
      const durationMs = reduceMotion ? 220 : 680;
      leavingTimer = setTimeout(() => {
        leavingTimer = 0;
        stage.classList.remove("is-wish-shifting");
        [...car.children].forEach((el, i) => {
          if (i !== index) el.classList.remove("is-wish-leaving");
          el.style.willChange = "";
        });
        if (car.scrollLeft !== 0) car.scrollLeft = 0;
      }, durationMs);
    }
  };

  const go = (dir = 1) => {
    const total = car.children.length;
    if (total < 2) return;
    const prevIdx = index;
    const step = dir >= 0 ? 1 : -1;
    // Cancel any unfinished leaving animation before starting the next turn
    cancelTransition();
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      if (destroyed) return;
      commitSlide(prevIdx + step, prevIdx, step);
      arm();
    });
  };

  const mark = () => {
    cancelTransition();
    const total = car.children.length;
    index = normalizeWishIndex(index, total);
    commitSlide(index, -1, 1);
    arm();
  };

  const refresh = () => {
    cancelTransition();
    const total = car.children.length;
    index = normalizeWishIndex(index, total);
    commitSlide(index, -1, 1);
    arm();
  };

  const onStageClick = e => {
    const btn = e.target.closest(".nav");
    if (!btn || btn.disabled) return;
    go(Number(btn.dataset.d) || 1);
  };

  const onKeydown = e => {
    if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
    else if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
  };

  const onPointerEnter = () => { hovering = true; cancelAuto(); };
  const onPointerLeave = () => { hovering = false; arm(); };
  const onFocusIn = () => { focused = true; cancelAuto(); };
  const onFocusOut = () => {
    focused = stage.matches(":focus-within");
    if (!focused) arm();
  };

  const onPointerDown = e => {
    touchActive = true;
    touchStartX = e.clientX;
    cancelAuto();
  };

  const endSwipe = e => {
    if (!touchActive) return;
    touchActive = false;
    const dx = e && typeof e.clientX === "number" ? e.clientX - touchStartX : 0;
    if (car.scrollLeft !== 0) car.scrollLeft = 0;
    if (Math.abs(dx) > 38) go(dx < 0 ? 1 : -1);
    else arm();
  };

  const onPointerCancel = () => {
    touchActive = false;
    if (car.scrollLeft !== 0) car.scrollLeft = 0;
    arm();
  };

  const onPauseClick = () => {
    paused = !paused;
    pp.innerHTML = ic(paused ? "play" : "pause");
    pp.setAttribute("aria-pressed", String(paused));
    pp.setAttribute("aria-label", paused ? "Putar geser otomatis" : "Jeda geser otomatis");
    if (paused) cancelAuto();
    else arm();
  };

  const onVisibilityChange = () => {
    if (document.hidden) cancelAuto();
    else arm();
  };

  stage.addEventListener("click", onStageClick);
  car.addEventListener("keydown", onKeydown);
  stage.addEventListener("pointerenter", onPointerEnter, { passive: true });
  stage.addEventListener("pointerleave", onPointerLeave, { passive: true });
  stage.addEventListener("focusin", onFocusIn);
  stage.addEventListener("focusout", onFocusOut);
  car.addEventListener("pointerdown", onPointerDown, { passive: true });
  car.addEventListener("pointerup", endSwipe, { passive: true });
  car.addEventListener("pointercancel", onPointerCancel, { passive: true });
  if (pp) pp.addEventListener("click", onPauseClick);
  document.addEventListener("visibilitychange", onVisibilityChange);

  if ("IntersectionObserver" in window) {
    observer = new IntersectionObserver(entries => {
      visible = Boolean(entries[0] && entries[0].isIntersecting);
      if (visible) arm();
      else cancelAuto();
    }, { threshold: 0.12 });
    observer.observe(stage);
  }

  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    cancelAuto();
    cancelTransition();
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    stage.removeEventListener("click", onStageClick);
    car.removeEventListener("keydown", onKeydown);
    stage.removeEventListener("pointerenter", onPointerEnter);
    stage.removeEventListener("pointerleave", onPointerLeave);
    stage.removeEventListener("focusin", onFocusIn);
    stage.removeEventListener("focusout", onFocusOut);
    car.removeEventListener("pointerdown", onPointerDown);
    car.removeEventListener("pointerup", endSwipe);
    car.removeEventListener("pointercancel", onPointerCancel);
    if (pp) pp.removeEventListener("click", onPauseClick);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.removeEventListener("pagehide", destroy);
  };

  window.addEventListener("pagehide", destroy, { once: true });

  car.go = go;
  car.mark = mark;
  car.refresh = refresh;

  mark();

  activeWishDeckController = { go, mark, refresh, destroy };
  return activeWishDeckController;
}

export const WeddingMVC = {
  EVENT_SCOPE,
  getEventScope,
  resolveVisibleEvents,
  getPrimaryEvent,
  resolveGuestMode,
  normalizeGuestPayload,
  canPerformAdminAction,
  applyWishOverrides,
  normalizeWish,
  normalizeWishIndex,
  renderRsvpCountControl,
  renderWishCardHTML,
  createWishDeckController,

  renderEventBook(container, options) {
    if (activeBookController) {
      activeBookController.destroy();
      activeBookController = null;
    }
    const result = renderEventBookView(container, options);
    const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (result.spreadCount > 1) {
      activeBookController = createBookTransitionController(container, { reduceMotion });
    }
    return result;
  },

  bindWishesSync(onSync) {
    if (syncBound || typeof onSync !== "function") return;
    syncBound = true;

    const handleUpdate = () => {
      requestAnimationFrame(() => onSync());
    };

    window.addEventListener("wedding:wishes-updated", handleUpdate);
    window.addEventListener("storage", e => {
      if (e.key === WISHES_SYNC_KEY) handleUpdate();
    });
  }
};

window.WeddingMVC = WeddingMVC;
window.dispatchEvent(new CustomEvent("wedding:mvc-ready", { detail: WeddingMVC }));
