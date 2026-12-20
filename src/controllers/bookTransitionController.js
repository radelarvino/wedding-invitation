/**
 * Book transition controller: guards spread flips (1 <-> 2) with isTurning,
 * prevents overlap, keeps centerline spine aligned, and clears will-change after finish.
 */

const TURN_OUT_MS = 320;
const TURN_IN_MS = 420;

export function createBookTransitionController(container, { reduceMotion = false } = {}) {
  if (!container) return { destroy() {} };

  let currentIndex = 0;
  let isTurning = false;
  let outTimer = 0;
  let inTimer = 0;

  const getSpreads = () => [...container.querySelectorAll(".ev-spread")];
  const getIndicator = () => container.querySelector(".ev-book-indicator");
  const getPrevBtn = () => container.querySelector('[data-book-dir="-1"]');
  const getNextBtn = () => container.querySelector('[data-book-dir="1"]');

  const syncControls = (total) => {
    const ind = getIndicator();
    const prev = getPrevBtn();
    const next = getNextBtn();
    if (ind) ind.textContent = `${currentIndex + 1} / ${total}`;
    if (prev) prev.disabled = isTurning || currentIndex <= 0;
    if (next) next.disabled = isTurning || currentIndex >= total - 1;
  };

  const cleanupClasses = (el) => {
    if (!el) return;
    el.classList.remove(
      "is-turning",
      "is-turning-out-next",
      "is-turning-in-next",
      "is-turning-out-prev",
      "is-turning-in-prev"
    );
    el.style.willChange = "";
  };

  const turnTo = (targetIndex, dir) => {
    const spreads = getSpreads();
    const total = spreads.length;
    if (total < 2 || isTurning) return;
    if (targetIndex < 0 || targetIndex >= total || targetIndex === currentIndex) return;

    const fromEl = spreads[currentIndex];
    const toEl = spreads[targetIndex];
    if (!fromEl || !toEl) return;

    isTurning = true;
    const isNext = dir >= 0;

    if (reduceMotion) {
      fromEl.hidden = true;
      fromEl.classList.remove("is-active-spread");
      toEl.hidden = false;
      toEl.classList.add("is-active-spread");
      currentIndex = targetIndex;
      isTurning = false;
      syncControls(total);
      return;
    }

    syncControls(total);
    fromEl.classList.add("is-turning", isNext ? "is-turning-out-next" : "is-turning-out-prev");

    clearTimeout(outTimer);
    outTimer = setTimeout(() => {
      cleanupClasses(fromEl);
      fromEl.hidden = true;
      fromEl.classList.remove("is-active-spread");

      toEl.hidden = false;
      toEl.classList.add("is-active-spread", "is-turning", isNext ? "is-turning-in-next" : "is-turning-in-prev");
      currentIndex = targetIndex;

      clearTimeout(inTimer);
      inTimer = setTimeout(() => {
        cleanupClasses(toEl);
        isTurning = false;
        syncControls(total);
      }, TURN_IN_MS);
    }, TURN_OUT_MS);
  };

  const onClick = (e) => {
    const btn = e.target.closest("[data-book-dir]");
    if (!btn || btn.disabled) return;
    const dir = Number(btn.dataset.bookDir) || 1;
    turnTo(currentIndex + dir, dir);
  };

  container.addEventListener("click", onClick);
  syncControls(getSpreads().length);

  const destroy = () => {
    clearTimeout(outTimer);
    clearTimeout(inTimer);
    outTimer = 0;
    inTimer = 0;
    container.removeEventListener("click", onClick);
    window.removeEventListener("pagehide", destroy);
    getSpreads().forEach(cleanupClasses);
    isTurning = false;
  };

  window.addEventListener("pagehide", destroy, { once: true });

  return {
    sync() {
      syncControls(getSpreads().length);
    },
    destroy
  };
}
