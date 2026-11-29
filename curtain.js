/* =====================================================================
   TIRAI PANGGUNG — KONTROL OVERLAY
   API publik: openCurtain() / closeCurtain()
   Tidak menyentuh script.js. Alur lama (tombol "Buka undangan" → musik →
   halaman utama) tetap berjalan setelah tirai tersingkap.
   ===================================================================== */
(function () {
  "use strict";

  var curtain = document.getElementById("curtain");
  if (!curtain) return;

  var stage = curtain.querySelector(".curtain__stage");
  var panels = Array.prototype.slice.call(curtain.querySelectorAll(".curtain__panel"));
  var strips = Array.prototype.slice.call(curtain.querySelectorAll(".ct-pleat"));
  var stageLight = document.getElementById("stageLight");
  var backdrop = curtain.querySelector(".curtain__backdrop");
  var mono = curtain.querySelector(".curtain__mono");
  var shellL = curtain.querySelector(".mono-shell--l");
  var shellR = curtain.querySelector(".mono-shell--r");
  var textL = curtain.querySelector(".mono-text--l");
  var textR = curtain.querySelector(".mono-text--r");
  var reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  var reduce = function () { return reduceQuery.matches; };

  /* Versi love: ?love=1 mengganti heksagon dengan jantung 4D. */
  var loveMode = new URLSearchParams(window.location.search).get("love") === "1";
  if (loveMode) document.body.classList.add("love-mode");
  var loveL = curtain.querySelector(".love-half--l");
  var loveR = curtain.querySelector(".love-half--r");
  var loveWord = curtain.querySelector(".love-word");

  var ctDuration = 3200;   // dari token --ct-duration, dibaca sekali saat siaga
  var BURST_AT = 0.14;     // celah selebar referensi: kilat pink masuk
  var LIGHT_FADE_AT = 0.4; // pink mulai surut menjelang tengah bukaan
  var WELCOME_AT = 0.5;    // welcome mulai wipe tepat di tengah bukaan
  var lightTriggered = false;
  var burstTriggered = false;
  var fadeStarted = false;
  var welcomeTriggered = false;
  var opening = false;
  var wipeTimer = 0;
  var lastGap = 0;

  var vw = window.innerWidth;
  var vh = window.innerHeight;
  var p = 0;              // 0 tertutup, 1 terbuka
  var raf = 0;
  var openTimer = 0;
  var fadeTimer = 0;
  var hideTimer = 0;
  var doneTimer = 0;
  var phase = "idle";     // idle | drag | anim | open
  var startX = 0;
  var startY = 0;
  var startP = 0;
  var lastX = 0;
  var lastT = 0;
  var velocity = 0;
  var dragged = false;
  var pointerId = null;
  var closing = false;

  /* ---------- Utilitas ---------- */
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  /* Satu kecepatan statis: tirai terbuka linear, tanpa anticipation dan
     tanpa akselerasi tambahan. Tetap berbasis waktu, bukan hitungan frame. */
  function easeOpen(t) {
    return t;
  }

  function easeInOut(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function cancelRaf() {
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    if (openTimer) {
      clearTimeout(openTimer);
      openTimer = 0;
    }
    if (fadeTimer) {
      clearTimeout(fadeTimer);
      fadeTimer = 0;
    }
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = 0;
    }
    if (doneTimer) {
      clearTimeout(doneTimer);
      doneTimer = 0;
    }
  }

  /* ---------- Ukur panel: bobot geser & fase per lipatan ---------- */
  function measure(silent) {
    vw = window.innerWidth;
    vh = window.innerHeight;
    if (curtain.hidden) return;

    panels.forEach(function (panel) {
      var isLeft = panel.classList.contains("curtain__panel--l");
      var side = isLeft ? -1 : 1;
      var panelW = panel.getBoundingClientRect().width || vw * 0.504;
      var list = Array.prototype.slice.call(panel.querySelectorAll(".ct-pleat"));
      var n = list.length;

      panel._side = side;
      panel._w = panelW;
      panel._garland = panel.querySelector(".curtain__garland");
      panel._footlight = panel.querySelector(".curtain__footlight");

      list.forEach(function (el, i) {
        var off = el.offsetLeft + el.offsetWidth / 2;
        // Panel kanan memakai urutan cermin dari kiri, jadi setiap frame
        // kedua sisi benar-benar ekuivalen (termasuk lift/phase).
        var seq = isLeft ? i : n - 1 - i;
        el._side = side;
        el._panelIndex = isLeft ? 0 : 1;
        el._off = el.offsetLeft;
        el._wid = el.offsetWidth;
        el._mx = isLeft ? off : Math.max(0, panelW - off);
        /* Potongan gambar tirai: panel kiri separuh kiri, panel kanan
           separuh kanan, mengikuti lipatan saat kain bergerak. */
        el.style.backgroundSize = (panelW * 2).toFixed(1) + "px 100%";
        el.style.backgroundPosition =
          (-(isLeft ? el.offsetLeft : panelW + el.offsetLeft)).toFixed(1) + "px 0";
        el._delay = (n - 1 - seq) * 0.01;
        el._dur = 1;
        el._inner = seq / (n - 1);
        el._lift = seq < 6 ? seq / 6 : (11 - seq) / 6;
      });
    });

    if (silent !== true) render(p);
  }

  /* ---------- Gambar satu frame ---------- */
  function render(progress) {
    p = progress;

    /* Di akhir animasi seluruh kain benar-benar keluar frame, bukan cuma
       mengumpul di tepi. Keluar frame mengikuti satu kecepatan linear yang
       sama dengan bukaan, tanpa lonjakan di awal/akhir. */
    var ep = clamp((p - 0.62) / 0.38, 0, 1);
    var exit = ep * vw * 0.78;
    /* Tepi kain paling dalam di bagian atas: batas tempat rangkaian bunga
       menempel. Kiri memakai tepi kanan terjauh, kanan memakai tepi kiri
       terdekat. */
    var panelEdge = [0, Infinity];

    for (var i = 0; i < strips.length; i++) {
      var el = strips[i];
      var d = el._delay || 0;
      var local = d >= 0.999 ? 1 : (p - d) / (1 - d);
      local = clamp(local * (el._dur || 1), 0, 1);

      /* Tangan menarik dari bawah: bawah berangkat lebih cepat (ease-out),
         atas menyusul lebih lambat (ease-in). Kain jadi lentur, bukan papan. */
      var seBottom = easeOpen(1 - Math.pow(1 - local, 2.1));
      var seTop = easeOpen(Math.pow(local, 1.5));
      var se = 0.68 * seBottom + 0.32 * seTop;
      var lag = seBottom - seTop;
      /* Kemiringan mengikuti selisih bawah-atas: makin jauh kaki berjalan,
         makin miring kain. Kiri/kanan tetap cermin. */
      var bend = Math.min(5.5, (4 + 2 * el._inner) *
        Math.sin(Math.PI * Math.sqrt(local)) * (0.5 + 0.9 * lag));

      var dx = el._side * (el._mx * se * 0.42 + exit);
      var sc = 1 - 0.36 * seTop;
      var ty = seBottom * (3 + 5 * el._lift);
      var sk = el._side * bend;

      /* Satu penulisan transform per lipatan: tidak ada variabel CSS yang
         diubah berulang kali, jadi style recalc per frame lebih ringan. */
      el.style.transform = "translate3d(" + dx.toFixed(2) + "px," +
        ty.toFixed(2) + "px,0) skewY(" + sk.toFixed(2) + "deg) scaleX(" +
        sc.toFixed(3) + ")";

      if (el._panelIndex === 0) {
        var rEdge = el._off + el._wid * sc + dx;
        if (rEdge > panelEdge[0]) panelEdge[0] = rEdge;
      } else if (el._panelIndex === 1) {
        var lEdge = el._off + el._wid * (1 - sc) + dx;
        if (lEdge < panelEdge[1]) panelEdge[1] = lEdge;
      }
    }

    /* Tepi dalam kain: dipakai celah, garland, dan heksagon. */
    var rightW = panels[1] ? panels[1]._w : vw * 0.504;
    var edgeL = panelEdge[0];
    var edgeR = panelEdge[1] + (vw - rightW);
    lastGap = Math.max(0, edgeR - edgeL);

    /* Pink sudah terlihat melalui celah sejak 5%. Histeresis: drag yang
       dibatalkan sebelum p 3% mengembalikan keadaan siaga. */
    if (!lightTriggered && p > 0.05) {
      lightTriggered = true;
      if (backdrop) backdrop.style.opacity = "0";
      if (stageLight) {
        stageLight.style.transition = "none";
        stageLight.style.opacity = "0.88";
      }
    } else if (lightTriggered && !opening && p < 0.03) {
      lightTriggered = false;
      if (backdrop) backdrop.style.opacity = "1";
      if (mono) mono.style.opacity = "1";
      if (stageLight) {
        stageLight.style.transition = "none";
        stageLight.style.opacity = "0";
        stageLight.classList.remove("is-flash");
      }
    }

    /* Cahaya diam di belakang kain — tidak ada transform per frame. Yang
       berubah hanyalah celah tirai yang membuatnya terlihat sedikit demi
       sedikit; kilat dan wipe dijadwalkan terpisah. */

    /* Heksagon tidak dibuang: dua belahnya ikut tepi dalam panel masing-
       masing, seperti garland. Jahitan 12 px tetap ada di awal bukaan. */
    var split = 12 * clamp(p / 0.05, 0, 1);
    var monoL = edgeL - vw / 2 - split;
    var monoR = edgeR - vw / 2 + split;
    if (shellL) shellL.style.transform = "translate3d(" + monoL.toFixed(2) + "px,0,0)";
    if (shellR) shellR.style.transform = "translate3d(" + monoR.toFixed(2) + "px,0,0)";
    if (textL) textL.style.transform =
      "translate(calc(-50% + " + monoL.toFixed(2) + "px), -50%) translateY(-0.05em)";
    if (textR) textR.style.transform =
      "translate(calc(-50% + " + monoR.toFixed(2) + "px), -50%) translateY(-0.05em)";
    if (mono) {
      mono.style.opacity = "1";
      mono.style.setProperty("--mono-glow",
        (0.38 * (1 - clamp(p / 0.6, 0, 1))).toFixed(3));
    }
    if (loveMode) {
      /* Jantung adalah gagang yang dijahit tepat di ujung pinggir kain:
         sisi belahnya harus berimpitan dengan tepi dalam panel, tanpa
         jarak sedikit pun (loveSplit = 0). */
      if (loveL) loveL.style.transform =
        "translate3d(" + (edgeL - vw / 2).toFixed(2) + "px,0,0)";
      if (loveR) loveR.style.transform =
        "translate3d(" + (edgeR - vw / 2 + vw * 0.004).toFixed(2) + "px,0,0)";
      if (loveWord) loveWord.style.setProperty("--love-word-op",
        (1 - clamp(p / 0.35, 0, 1)).toFixed(3));
    }

    var panelOut = 1 - clamp((p - 0.9) / 0.1, 0, 1);
    for (var j = 0; j < panels.length; j++) {
      var pd = panels[j];
      pd.style.opacity = panelOut.toFixed(3);
      /* panelEdge disimpan dalam koordinat lokal panel. Untuk panel kanan
         ditambah posisi panelnya supaya ujung garland benar-benar menempel
         pada tepi kain (sebelumnya separuh garland ikut ke kiri). */
      var innerEdge = j === 0 ? edgeL : edgeR;
      if (pd._garland) {
        pd._garland.style.transform =
          "translate3d(" + (innerEdge - vw / 2).toFixed(2) + "px,0,0)";
        pd._garland.style.opacity =
          (0.8 * (1 - clamp((p - 0.55) / 0.35, 0, 1))).toFixed(3);
      }
      if (pd._footlight) {
        pd._footlight.style.opacity =
          (0.6 * (1 - clamp((p - 0.35) / 0.5, 0, 1))).toFixed(3);
      }
    }
  }

  /* ---------- Bunga sakura jatuh (dipicu setelah tirai selesai) ---------- */
  function spawnSakura() {
    var host = document.getElementById("sakuraFall");
    if (!host || reduce()) return;
    /* Sakura jatuh: ~20 desktop, ~12 HP, bergantian dua bentuk bunga. */
    var count = vw < 600 ? 12 : 20;

    for (var i = 0; i < count; i++) {
      var bloom = document.createElement("span");
      bloom.className = "sakura-petal" + (i % 3 === 0 ? " sakura-petal--kluster" : "");
      bloom.style.left = (6 + Math.random() * 88).toFixed(2) + "%";
      bloom.style.setProperty("--dx", (Math.random() * 140 - 70).toFixed(0) + "px");
      bloom.style.setProperty("--rot", (Math.random() * 460 - 160).toFixed(0) + "deg");
      bloom.style.animationDuration = (3.4 + Math.random() * 2.4).toFixed(2) + "s";
      bloom.style.animationDelay = (Math.random() * 1.1).toFixed(2) + "s";
      bloom.addEventListener("animationend", function () {
        if (this.parentNode) this.parentNode.removeChild(this);
      });
      host.appendChild(bloom);
    }
  }

  function clearSakura() {
    var host = document.getElementById("sakuraFall");
    if (host) host.innerHTML = "";
  }

  /* ---------- Kilat + welcome mengikuti progres bukaan ----------
     Kilat dipasang saat celah masih kecil (14%). Pink mulai surut di 40%,
     dan welcome baru wipe-in tepat saat tirai berada di tengah (50%).
     Semua dipicu dari progress, bukan timer, supaya sinkron dengan kain. */
  function maybeBurst(progress) {
    if (burstTriggered || progress < BURST_AT) return;
    burstTriggered = true;

    if (stageLight) {
      /* Commit dulu nilai pink dari frame drag (bisa terjadi di task yang
         sama dengan pelepasan) supaya transisi kilat/surut punya titik awal. */
      void stageLight.offsetWidth;
      stageLight.style.setProperty("--gap", Math.max(0, lastGap).toFixed(0) + "px");
      stageLight.style.transition = "opacity 0.24s ease";
      stageLight.style.opacity = "1";
      stageLight.classList.remove("is-flash");
      void stageLight.offsetWidth;
      stageLight.classList.add("is-flash");
    }
  }

  function maybeFadeLight(progress) {
    if (fadeStarted || progress < LIGHT_FADE_AT) return;
    fadeStarted = true;
    if (stageLight) {
      /* Kilat dan surut bisa jatuh di frame yang sama (drag dilepas di atas
         40%). Commit transisi dulu supaya pink benar-benar memudar, bukan
         langsung lompat ke 0. */
      stageLight.style.transition = "opacity 0.5s ease";
      void stageLight.offsetWidth;
      stageLight.style.opacity = "0";
    }
  }

  function maybeWelcome(progress) {
    if (welcomeTriggered || progress < WELCOME_AT) return;
    welcomeTriggered = true;
    revealWelcome();
  }

  /* ---------- Buka tirai ---------- */
  function openCurtain() {
    if (phase === "open" || phase === "anim") return;

    cancelRaf();
    if (wipeTimer) {
      clearTimeout(wipeTimer);
      wipeTimer = 0;
    }
    closing = false;
    opening = true;
    phase = "anim";
    curtain.classList.add("is-live", "is-moving");
    curtain.classList.remove("is-idle");
    document.body.classList.add("curtain-reveal", "env-entered", "curtain-anim", "curtain-ambient-off");

    // Ranting sakura bingkai sampul ikut mekar saat tirai tersingkap.
    try {
      if (typeof coverFlorals !== "undefined" && coverFlorals) {
        coverFlorals.forEach(function (el) { el.classList.add("in"); });
      }
      Array.prototype.forEach.call(
        document.querySelectorAll("#cover .cover-frame .floral, #cover > .floral"),
        function (el) { el.classList.add("in"); }
      );
    } catch (err) {}

    if (reduce()) {
      curtain.classList.add("is-leaving");
      openTimer = window.setTimeout(finishOpen, 320);
      return;
    }

    // Satu kecepatan statis: langsung buka, tanpa anticipation.
    startOpening();

    function startOpening() {
      var from = p;
      var started = 0;
      var duration = ctDuration * (1 - from);

      /* Jika drag sudah melewati titik tertentu, efek masuk seketika. */
      maybeBurst(from);
      maybeFadeLight(from);
      maybeWelcome(from);

      function step(now) {
        if (!started) started = now;
        var t = clamp((now - started) / duration, 0, 1);
        var eased = easeOpen(t);
        var raw = from + (1 - from) * eased;

        /* Begitu celah tampak penuh, kain langsung diselesaikan: tidak ada
           masa tunggu dengan sisa lipatan masih terlihat di tepi layar. */
        if (raw >= 0.995 || t >= 1) {
          render(1);
          maybeBurst(1);
          maybeFadeLight(1);
          maybeWelcome(1);
          finishOpen();
          return;
        }

        render(raw);
        maybeBurst(raw);
        maybeFadeLight(raw);
        maybeWelcome(raw);
        raf = requestAnimationFrame(step);
      }

      raf = requestAnimationFrame(step);
    }
  }

  function finishOpen() {
    if (phase === "open") return;
    opening = false;
    closing = false;
    phase = "open";
    cancelRaf();
    render(1);
    curtain.style.pointerEvents = "none";
    curtain.setAttribute("aria-hidden", "true");
    stage.setAttribute("tabindex", "-1");

    fadeTimer = window.setTimeout(function () {
      fadeTimer = 0;
      curtain.classList.add("is-leaving");
    }, reduce() ? 0 : 60);

    hideTimer = window.setTimeout(function () {
      hideTimer = 0;
      curtain.classList.add("is-leaving");
      curtain.hidden = true;
      curtain.classList.remove("is-live", "is-moving");
      Array.prototype.forEach.call(
        document.querySelectorAll("#cover .cover-frame .floral, #cover > .floral"),
        function (el) { el.classList.add("in"); }
      );
      /* Tirai sudah keluar frame: bunga sakura mulai jatuh. Welcome sudah
        berjalan di belakang kain sejak bukaan mencapai tengah. */
      spawnSakura();
    }, reduce() ? 0 : 460);

    /* Kilat sudah dipasang di celah; di sini hanya jaga-jaga. */
    doneTimer = window.setTimeout(function () {
      doneTimer = 0;
      document.body.classList.add("curtain-done");
      document.body.classList.remove("curtain-reveal", "curtain-text", "curtain-ambient-off");
    }, reduce() ? 0 : 60);

    if (reduce()) {
      revealWelcome();
    } else {
      /* Jika tab tersembunyi saat animasi, jalankan sisa efek sekarang. */
      maybeBurst(1);
      maybeFadeLight(1);
      maybeWelcome(1);
    }
  }

  /* Cahaya pink surut sambil welcome wipe-in dari tengah. */
  function revealWelcome() {
    if (document.body.classList.contains("welcome-in")) return;
    document.body.classList.add("welcome-in");

    var content = document.querySelector("#cover .cover-content");
    if (!reduce() && content) {
      document.body.classList.add("welcome-play");
      content.addEventListener("animationend", onWipeEnd);
      /* Fallback kalau wipe dibatalkan (misal tombol ditekan) sehingga
         animationend tidak pernah firing. */
      wipeTimer = window.setTimeout(function () {
        wipeTimer = 0;
        document.body.classList.remove("welcome-play");
      }, 1650);
    }

    if (stageLight) {
      if (reduce()) {
        stageLight.style.transition = "none";
        stageLight.style.opacity = "0";
      } else {
        stageLight.style.transition = "opacity 0.5s ease";
        stageLight.style.opacity = "0";
      }
    }
    focusOpenButton();
  }

  function onWipeEnd(e) {
    if (e.animationName !== "typeReveal") return;
    var items = document.querySelectorAll("#cover .cover-content > *");
    if (items.length && e.target !== items[items.length - 1]) return;
    var content = e.currentTarget;
    content.removeEventListener("animationend", onWipeEnd);
    if (wipeTimer) {
      clearTimeout(wipeTimer);
      wipeTimer = 0;
    }
    document.body.classList.remove("welcome-play");
  }

  function focusOpenButton() {
    var btn = document.getElementById("openBtn");
    if (!btn) return;
    try {
      btn.focus({ preventScroll: true });
    } catch (err) {}
  }

  /* ---------- Tutup / kembalikan tirai ---------- */
  function closeCurtain(instant) {
    cancelRaf();
    if (wipeTimer) {
      clearTimeout(wipeTimer);
      wipeTimer = 0;
    }
    opening = false;
    var wasHidden = curtain.hidden;
    curtain.hidden = false;
    lightTriggered = false;
    burstTriggered = false;
    fadeStarted = false;
    welcomeTriggered = false;
    lastGap = 0;
    if (stageLight) {
      stageLight.style.transition = "none";
      stageLight.style.opacity = "0";
      stageLight.classList.remove("is-flash");
      stageLight.style.removeProperty("--gap");
    }
    if (backdrop) backdrop.style.opacity = "1";
    if (mono) mono.style.opacity = "1";
    curtain.removeAttribute("aria-hidden");
    curtain.style.pointerEvents = "";
    stage.setAttribute("tabindex", "0");
    curtain.classList.remove("is-leaving", "is-moving", "is-live");
    document.body.classList.remove(
      "curtain-reveal", "curtain-text", "curtain-done", "welcome-in", "welcome-play",
      "env-entered", "curtain-anim", "curtain-ambient-off"
    );
    if (wasHidden) measure(true);

    clearSakura();

    Array.prototype.forEach.call(
      document.querySelectorAll("#cover .anim"),
      function (el) {
        el.style.animation = "";
        el.style.opacity = "";
        el.style.transform = "";
      }
    );

    if (instant || reduce() || p <= 0.001) {
      closing = false;
      render(0);
      curtain.classList.add("is-idle");
      phase = "idle";
      stage.setAttribute("tabindex", "0");
      return;
    }

    closing = true;
    phase = "anim";
    var from = p;
    var started = 0;
    var duration = 900;

    function step(now) {
      if (!started) started = now;
      var t = clamp((now - started) / duration, 0, 1);
      render(from * (1 - easeInOut(t)));
      if (t < 1) {
        raf = requestAnimationFrame(step);
      } else {
        closing = false;
        render(0);
        phase = "idle";
        curtain.classList.remove("is-moving", "is-live");
        curtain.classList.add("is-idle");
        document.body.classList.remove("curtain-text");
        stage.setAttribute("tabindex", "0");
      }
    }

    raf = requestAnimationFrame(step);
  }

  /* ---------- Interaksi pointer (drag / tap) ---------- */
  function onDown(e) {
    if (phase === "open" || phase === "anim" || e.button === 2) return;
    cancelRaf();
    phase = "drag";
    closing = false;
    pointerId = e.pointerId;
    startX = lastX = e.clientX;
    startY = e.clientY;
    startP = p;
    lastT = performance.now();
    velocity = 0;
    dragged = false;

    curtain.classList.add("is-live", "is-moving");
    curtain.classList.remove("is-idle");

    try { stage.setPointerCapture(e.pointerId); } catch (err) {}
  }

  function onMove(e) {
    if (phase !== "drag" || e.pointerId !== pointerId) return;

    var now = performance.now();
    var dx = e.clientX - startX;
    var dy = e.clientY - startY;

    if (!dragged && Math.abs(dx) > 5 && Math.abs(dx) > Math.abs(dy)) {
      dragged = true;
      document.body.classList.add("curtain-reveal", "env-entered", "curtain-anim", "curtain-ambient-off");
    }
    if (!dragged) return;

    var dt = Math.max(1, now - lastT);
    velocity = Math.abs(e.clientX - lastX) / dt;
    lastX = e.clientX;
    lastT = now;

    var next = startP + Math.abs(dx) / (vw * 0.55);
    render(clamp(next, 0, 1));
  }

  function onUp(e) {
    if (phase !== "drag" || e.pointerId !== pointerId) return;
    pointerId = null;

    try { stage.releasePointerCapture(e.pointerId); } catch (err) {}

    if (!dragged) {
      openCurtain();
      return;
    }

    if (p >= 0.4 || velocity > 0.55) {
      openCurtain();
    } else {
      springBack();
    }
  }

  function springBack() {
    opening = false;
    phase = "anim";
    var from = p;
    var started = 0;
    var duration = 620;

    function step(now) {
      if (!started) started = now;
      var t = clamp((now - started) / duration, 0, 1);
      // pegas teredam dengan sedikit overshoot negatif
      var eased = 1 - Math.pow(1 - t, 3);
      var wobble = t >= 1 ? 0 : Math.sin(t * Math.PI * 3) * (1 - t) * 0.05;
      render(Math.max(0, from * (1 - eased) - wobble));

      if (t < 1) {
        raf = requestAnimationFrame(step);
      } else {
        render(0);
        lightTriggered = false;
        burstTriggered = false;
        fadeStarted = false;
        welcomeTriggered = false;
        if (backdrop) backdrop.style.opacity = "1";
        if (mono) mono.style.opacity = "1";
        if (stageLight) {
          stageLight.style.transition = "none";
          stageLight.style.opacity = "0";
          stageLight.classList.remove("is-flash");
        }
        closing = false;
        phase = "idle";
        curtain.classList.remove("is-moving", "is-live");
        curtain.classList.add("is-idle");
        document.body.classList.remove("curtain-text", "curtain-reveal", "curtain-ambient-off");
      }
    }
    raf = requestAnimationFrame(step);
  }

  /* ---------- Pasang semua ---------- */
  var token = parseFloat(getComputedStyle(curtain).getPropertyValue("--ct-duration"));
  if (token > 0) ctDuration = token * 1000;
  curtain.style.setProperty("--curtain-img", 'url("assets/img/tirai-cover.webp?v=16")');
  curtain.classList.add("has-cover-image");
  measure();

  curtain.classList.add("is-idle");

  stage.addEventListener("pointerdown", onDown);
  stage.addEventListener("pointermove", onMove);
  stage.addEventListener("pointerup", onUp);
  stage.addEventListener("pointercancel", onUp);

  stage.addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") {
      e.preventDefault();
      openCurtain();
    }
  });

  window.addEventListener("resize", measure, { passive: true });
  document.addEventListener("visibilitychange", function () {
    document.body.classList.toggle("curtain-ambient-off", document.hidden);
    if (document.hidden && opening) {
      cancelRaf();
      render(1);
      finishOpen();
    }
  });
  reduceQuery.addEventListener("change", function () {
    if (reduce() && phase === "idle") {
      curtain.classList.remove("is-moving");
    }
  });

  window.openCurtain = openCurtain;
  window.closeCurtain = closeCurtain;
})();
