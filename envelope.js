/* =====================================================================
   AMPLOP PEMBUKA
   Segel diketuk, lilin pecah, flap terangkat, lalu sampul undangan
   muncul dari balik cahaya. Tidak mengubah alur script.js: tombol
   "Buka undangan" tetap menjadi langkah berikutnya.
   ===================================================================== */
(function () {
  "use strict";

  var amp = document.getElementById("amp");
  if (!amp) return;

  var seal = document.getElementById("ampSeal");
  var cover = document.getElementById("cover");
  var openBtn = document.getElementById("openBtn");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  var opened = false;
  var revealTimer = 0;

  /* Sampul di belakang amplop tidak boleh menerima fokus atau dibaca
     pembaca layar selama amplop masih tertutup. */
  if (cover) {
    cover.setAttribute("aria-hidden", "true");
    cover.setAttribute("inert", "");
  }

  function revealCover() {
    revealTimer = 0;

    document.body.classList.add("env-entered");
    amp.classList.add("is-done");
    amp.setAttribute("aria-hidden", "true");

    if (cover) {
      cover.removeAttribute("inert");
      cover.removeAttribute("aria-hidden");
    }

    if (openBtn) {
      openBtn.focus({ preventScroll: true });
    }
  }

  function openEnvelope() {
    if (opened) return;
    opened = true;

    if (seal) {
      seal.disabled = true;
      seal.setAttribute("aria-label", "Membuka undangan");
    }

    amp.classList.add("is-opening");
    document.body.classList.add("env-open");

    /* Gestur pertama pengunjung, jadi browser mengizinkan musik diputar. */
    if (typeof window.startMusic === "function") {
      window.startMusic();
    }

    /* Ranting bunga sampul ikut mekar saat amplop terbuka. */
    Array.prototype.forEach.call(
      document.querySelectorAll("#cover .cover-frame .floral, #cover > .floral"),
      function (el) {
        el.classList.add("in");
      }
    );

    var wait = reduce.matches ? 260 : 2480;
    revealTimer = window.setTimeout(revealCover, wait);
  }

  if (seal) {
    seal.addEventListener("click", openEnvelope);
  }

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !opened) {
      e.preventDefault();
      openEnvelope();
    }
  });

  /* Fokus awal ke segel supaya pengguna keyboard langsung bisa membuka. */
  window.requestAnimationFrame(function () {
    if (seal) seal.focus({ preventScroll: true });
  });

  /* Bersihkan timer bila halaman ditinggalkan. */
  window.addEventListener("pagehide", function () {
    if (revealTimer) {
      window.clearTimeout(revealTimer);
      revealTimer = 0;
    }
  });
})();
