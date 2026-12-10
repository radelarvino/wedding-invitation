/* =====================================================================
   TIRAI PANGGUNG — KONTROL OVERLAY
   API publik: openCurtain() / closeCurtain()
   Tidak menyentuh script.js. Alur lama (tombol "Buka undangan" -> musik ->
   halaman utama) tetap berjalan setelah tirai tersingkap.
   ===================================================================== */
(function () {
  "use strict";

  var curtain = document.getElementById("curtain");
  if (!curtain) return;

  var stage = curtain.querySelector(".curtain__stage");
  var grabZone = curtain.querySelector(".curtain__grab-zone");
  var panels = Array.prototype.slice.call(curtain.querySelectorAll(".curtain__panel"));
  var stageLight = document.getElementById("stageLight");
  var backdrop = curtain.querySelector(".curtain__backdrop");
  var depthLayer = curtain.querySelector(".curtain__depth");
  var spotlight = curtain.querySelector(".curtain__spotlight");
  var fxCanvas = curtain.querySelector(".curtain__fx");
  var fxCtx = fxCanvas ? fxCanvas.getContext("2d") : null;
  var mono = curtain.querySelector(".curtain__mono");
  var monoGlint = curtain.querySelector(".mono-glint");
  var shellL = curtain.querySelector(".mono-shell--l");
  var shellR = curtain.querySelector(".mono-shell--r");
  var textL = curtain.querySelector(".mono-text--l");
  var textR = curtain.querySelector(".mono-text--r");
  var loveWrap = curtain.querySelector(".curtain__love");
  var reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  var reduce = function () { return reduceQuery.matches; };

  /* Versi love: ?love=1 mengganti heksagon dengan jantung 4D. */
  var loveMode = new URLSearchParams(window.location.search).get("love") === "1";
  if (loveMode) document.body.classList.add("love-mode");
  var loveL = curtain.querySelector(".love-half--l");
  var loveR = curtain.querySelector(".love-half--r");
  var loveWord = curtain.querySelector(".love-word");

  var ctDuration = 2600;   // dari token --ct-duration, dibaca sekali saat siaga
  var BURST_AT = 0.14;     // celah selebar referensi: kilat pink masuk
  var LIGHT_FADE_AT = 0.4; // pink mulai surut menjelang tengah bukaan
  var WELCOME_AT = 0.5;    // welcome mulai menyatu tepat di tengah bukaan
  var lightTriggered = false;
  var burstTriggered = false;
  var fadeStarted = false;
  var welcomeTriggered = false;
  var opening = false;
  var lastGap = 0;
  var lastBackdropOp = -1;

  var vw = window.innerWidth;
  var vh = window.innerHeight;
  var grabBottom = 54;    // tinggi pita tangkap: 3.4 rem + safe-area bawah
  var p = 0;              // 0 tertutup, 1 terbuka
  var pTarget = 0;        // target progres saat drag manual
  var pVel = 0;           // kecepatan progres kain untuk inersia & kelenturan
  var hemLag = 0;         // ayunan kelenturan tepi bawah kain terhadap rel atas
  var hemVel = 0;         // kecepatan ayunan hemLag
  var clothRipple = 0;    // gelombang sekunder lembut pada lapisan kain dalam
  var dragRaf = 0;
  var dragLastMs = 0;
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
  var velSmooth = 0;
  var dragged = false;
  var fromHex = false;
  var pointerId = null;
  var closing = false;

  /* State 3D interaktif & partikel volumetrik */
  var targetNx = 0;
  var targetNy = 0;
  var curNx = 0;
  var curNy = 0;
  var hasPointer = false;
  var idleRaf = 0;
  var fxDpr = 1;
  var fxLastMs = 0;
  var fxVisible = true;
  var seamCenter = vw / 2;
  var motes = [];

  var DEG_TO_RAD = Math.PI / 180;

  /* ---------- Utilitas ---------- */
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  /* Kurva tarikan tangan manusia (bezier kubik): awal lepas dengan lembut,
     tengah menyapu lentur dan bertenaga, akhir melambat halus seperti beludru
     berat yang mengumpul di sisi panggung. */
  function cubicBezier(x1, y1, x2, y2, x) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    var t = x;
    for (var i = 0; i < 5; i++) {
      var u = 1 - t;
      var bx = 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t - x;
      var dbx = 3 * u * u * x1 + 6 * u * t * (x2 - x1) + 3 * t * t * (1 - x2);
      if (Math.abs(dbx) < 1e-5) break;
      t = clamp(t - bx / dbx, 0, 1);
    }
    var u2 = 1 - t;
    return 3 * u2 * u2 * t * y1 + 3 * u2 * t * t * y2 + t * t * t;
  }

  function humanPullCurve(t) {
    return cubicBezier(0.32, 0.02, 0.18, 1.0, clamp(t, 0, 1));
  }

  function easeInOut(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function stopDragLoop() {
    if (dragRaf) {
      cancelAnimationFrame(dragRaf);
      dragRaf = 0;
    }
  }

  function cancelRaf() {
    stopDragLoop();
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

  /* Update pegas kelenturan tepi bawah & gelombang sekunder kain (sub-step aman 60/120fps) */
  function stepClothDynamics(targetLag, dt, stiffness, damping) {
    var steps = dt > 0.017 ? 2 : 1;
    var h = dt / steps;
    for (var i = 0; i < steps; i++) {
      var force = (targetLag - hemLag) * stiffness - hemVel * damping;
      hemVel += force * h;
      hemLag = clamp(hemLag + hemVel * h, -1.1, 1.25);
      clothRipple += (hemLag - clothRipple) * Math.min(1, h * 9.5);
    }
  }

  /* ---------- Ukur panel ---------- */
  function measure(silent) {
    vw = window.innerWidth;
    vh = window.innerHeight;
    if (grabZone) {
      grabBottom = parseFloat(getComputedStyle(grabZone).height) || 54;
    }
    if (fxCanvas) {
      /* Debu panggung cukup 1x di ponsel dan 1,25x di desktop: canvas
         penuh layar di-DPR 1,5 menghabiskan frame budget saat kain
         bergerak, sementara partikelnya lembut dan tidak perlu tajam. */
      fxDpr = Math.min(window.devicePixelRatio || 1, vw < 700 ? 1 : 1.25);
      fxCanvas.width = Math.max(1, Math.floor(vw * fxDpr));
      fxCanvas.height = Math.max(1, Math.floor(vh * fxDpr));
    }
    if (curtain.hidden) return;

    panels.forEach(function (panel) {
      var isLeft = panel.classList.contains("curtain__panel--l");
      panel._side = isLeft ? -1 : 1;
      panel._w = panel.getBoundingClientRect().width || vw * 0.504;
      panel._footlight = panel.querySelector(".curtain__footlight");
      panel._pleats = panel.querySelector(".curtain__pleats");
      if (panel._pleats) {
        panel._pleats.style.transformOrigin = isLeft ? "left top" : "right top";
        panel._pleats.style.backfaceVisibility = "hidden";
      }
    });

    if (silent !== true) render(p);
  }

  /* ---------- Gambar satu frame (60fps GPU-composited) ---------- */
  function render(progress, timeSec) {
    p = clamp(progress, 0, 1);
    var tNow = typeof timeSec === "number" ? timeSec : performance.now() * 0.001;
    var noMotion = reduce();
    var idleAmp = (1 - clamp(p / 0.14, 0, 1)) * (noMotion ? 0 : 1);
    var openBlend = clamp(p / 0.06, 0, 1);

    var arc = Math.sin(Math.PI * p);
    var earlyArc = Math.sin(Math.PI * clamp(p / 0.68, 0, 1));
    var settleWave = noMotion ? 0 : Math.sin(p * Math.PI * 2.15) * (1 - p) * openBlend;

    /* Hembusan panggung saat diam: dua gelombang harmonik lambat agar kain
       terlihat bernapas alami tanpa celah di sambungan tengah. */
    var idleWave1 = Math.sin(tNow * 0.92);
    var idleWave2 = Math.sin(tNow * 1.51 + 0.85) * 0.45;
    var idleSharedSkew = idleAmp * (idleWave1 * 0.32 + idleWave2 * 0.18) * (1 - openBlend);
    var idleSharedRz = idleAmp * idleWave1 * 0.09 * (1 - openBlend);

    var edgeL = vw * 0.5;
    var edgeR = vw * 0.5;
    var clothW = vw * 0.5;
    var yMono = vh * 0.44;
    var panelOut = 1 - clamp((p - 0.88) / 0.12, 0, 1);

    for (var j = 0; j < panels.length; j++) {
      var pd = panels[j];
      var side = pd._side || (j === 0 ? -1 : 1);
      var pw = pd._w || vw * 0.504;

      var breezeY = idleAmp * Math.sin(tNow * 1.08 + side * 0.35) * 1.4;
      var liftY = -7.0 * arc;
      var ty = breezeY + liftY;
      var tx = side * p * pw * 0.96;
      var sc = 1 - 0.38 * p;

      /* Kelenturan kain: tarikan tangan menggerakkan tepi bawah lebih dulu
         (skew searah tarikan), lalu ayunan lembut mengikutinya. */
      var skPull = side * clamp(4.6 * earlyArc + hemLag * 7.2 + settleWave * 1.4, -9.5, 11.5);
      var sk = skPull * openBlend + idleSharedSkew;
      var rz = -side * (0.95 * arc + hemLag * 1.35) * openBlend + idleSharedRz;
      var ry = side * ((9.5 * arc + Math.abs(hemLag) * 2.8) * openBlend + idleAmp * (idleWave1 * 0.55 + idleWave2 * 0.35));

      pd.style.transform = "translate3d(" + tx.toFixed(2) + "px," +
        ty.toFixed(2) + "px,0) skewX(" +
        sk.toFixed(2) + "deg) rotateZ(" +
        rz.toFixed(2) + "deg) rotateY(" +
        ry.toFixed(2) + "deg) scaleX(" +
        sc.toFixed(4) + ")";
      pd.style.opacity = panelOut.toFixed(3);

      /* Lapisan kain dalam: gelombang sekunder lembut fase-tertunda tanpa memecah kain */
      if (pd._pleats) {
        var pleatSkew = side * clamp((clothRipple - hemLag) * 4.2 + settleWave * 0.8, -5.0, 5.0) * openBlend +
          idleAmp * idleWave2 * 0.24 * (1 - openBlend);
        var pleatTiltX = (1.6 * arc + Math.abs(clothRipple) * 1.15) * openBlend + idleAmp * idleWave1 * 0.42;
        var pleatY = -2.2 * Math.sin(Math.PI * clamp(p / 0.8, 0, 1));
        pd._pleats.style.transform = "translate3d(0," + pleatY.toFixed(2) + "px,0) skewX(" +
          pleatSkew.toFixed(2) + "deg) rotateX(" + pleatTiltX.toFixed(2) + "deg)";
      }

      if (pd._footlight) {
        pd._footlight.style.opacity =
          (0.32 * (1 - clamp((p - 0.35) / 0.5, 0, 1))).toFixed(3);
      }

      /* Hitung posisi tepi dalam kain tepat di ketinggian monogram (44% tinggi) */
      var wProj = clothW * sc * Math.cos(ry * DEG_TO_RAD);
      var rzRad = rz * DEG_TO_RAD;
      var skRad = sk * DEG_TO_RAD;
      var edgeShiftY = -yMono * Math.sin(rzRad) + yMono * Math.tan(skRad);

      if (side < 0) {
        var rawL = tx + wProj * Math.cos(rzRad) + edgeShiftY;
        edgeL = clamp(rawL, 0, clothW);
      } else {
        var rawR = vw + tx - wProj * Math.cos(rzRad) + edgeShiftY;
        edgeR = clamp(rawR, clothW, vw);
      }
    }

    lastGap = Math.max(0, edgeR - edgeL);
    seamCenter = (edgeL + edgeR) * 0.5;

    /* Backdrop navy memudar bersamaan dengan celah yang membesar. Dulu
       lapisan ini melompat dari 1 ke 0 di 5%, sehingga sempat terlihat
       sebagai pita rata terpisah dari kain. Sekarang nilainya mengikuti
       progres tiap frame, jadi kain dan cahaya menyatu mulus. Tulis gaya
       hanya saat nilainya berubah supaya frame tetap ringan (60 fps). */
    if (backdrop) {
      var backdropOp = 1 - clamp((p - 0.02) / 0.12, 0, 1);
      if (Math.abs(backdropOp - lastBackdropOp) >= 0.002) {
        lastBackdropOp = backdropOp;
        backdrop.style.opacity = backdropOp.toFixed(3);
      }
    }

    /* Pink sudah terlihat melalui celah sejak 5%. Histeresis: drag yang
       dibatalkan sebelum p 3% mengembalikan keadaan siaga. */
    if (!lightTriggered && p > 0.05) {
      lightTriggered = true;
      if (stageLight) {
        stageLight.style.transition = "none";
        stageLight.style.opacity = "0.88";
      }
    } else if (lightTriggered && !opening && p < 0.03) {
      lightTriggered = false;
      if (mono) mono.style.opacity = "1";
      if (stageLight) {
        stageLight.style.transition = "none";
        stageLight.style.opacity = "0";
        stageLight.classList.remove("is-flash");
      }
    }

    /* Heksagon tidak dibuang: dua belahnya ikut tepi dalam panel masing-
       masing dan berengsel dalam ruang 3D saat tirai terbuka. */
    var splitRatio = clamp(p / 0.25, 0, 1);
    var split = 12 * clamp(p / 0.05, 0, 1);
    var hingeDeg = 32 * splitRatio;
    var monoL = edgeL - vw / 2 - split;
    var monoR = edgeR - vw / 2 + split;
    if (shellL) shellL.style.transform =
      "translate3d(" + monoL.toFixed(2) + "px,0,0) rotateY(" + (-hingeDeg).toFixed(2) + "deg)";
    if (shellR) shellR.style.transform =
      "translate3d(" + monoR.toFixed(2) + "px,0,0) rotateY(" + hingeDeg.toFixed(2) + "deg)";
    if (textL) textL.style.transform =
      "translate3d(calc(-50% + " + monoL.toFixed(2) + "px), -50%, 24px) translateY(-0.05em) rotateY(" +
      (-hingeDeg).toFixed(2) + "deg)";
    if (textR) textR.style.transform =
      "translate3d(calc(-50% + " + monoR.toFixed(2) + "px), -50%, 24px) translateY(-0.05em) rotateY(" +
      hingeDeg.toFixed(2) + "deg)";
    if (mono) {
      mono.style.opacity = "1";
      mono.style.setProperty("--mono-glow",
        (0.38 * (1 - clamp(p / 0.6, 0, 1))).toFixed(3));

      /* Heksagon ikut miring & berayun mengikuti gerak kain. Nilainya
         diturunkan dari progres bukaan (p) dan ayunan hem yang sama dengan
         panel, jadi tempo serta arahnya selalu selaras tanpa timer baru. */
      if (!loveMode && (phase !== "idle" || p > 0.0005)) {
        var monoSway = Math.sin(Math.PI * p);
        var monoDrift = Math.sin(p * Math.PI * 2.2) * (1 - p) * 4.8;
        mono.style.transform =
          "translate3d(-50%, -50%, 30px) rotateY(" +
          (curNx * 14 + 13 * monoSway).toFixed(2) + "deg) rotateX(" +
          (-curNy * 11 + 5.5 * monoSway).toFixed(2) + "deg) rotateZ(" +
          (hemLag * 3.4 + monoDrift).toFixed(2) + "deg)";
      }
    }
    if (loveMode) {
      /* Jantung adalah gagang yang dijahit tepat di ujung pinggir kain:
         sisi belahnya harus berimpitan dengan tepi dalam panel, tanpa
         jarak sedikit pun (loveSplit = 0). */
      if (loveL) loveL.style.transform =
        "translate3d(" + (edgeL - vw / 2).toFixed(2) + "px,0,0)";
      if (loveR) loveR.style.transform =
        "translate3d(" + (edgeR - vw / 2).toFixed(2) + "px,0,0)";
      if (loveWord) loveWord.style.setProperty("--love-word-op",
        (1 - clamp(p / 0.35, 0, 1)).toFixed(3));
    }

    renderFx(tNow);
  }

  /* ---------- Bunga sakura jatuh (dipicu saat welcome masuk) ----------
     Satu elemen = satu kuntum utuh. Posisi horizontal dibagi ke beberapa
     lajur supaya dua bunga tidak lahir di titik yang sama dan terlihat
     bergabung. Kuntum dibuat sekali (object pool) saat halaman dimuat, lalu
     hanya dijalankan/dijeda lewat kelas .is-on, jadi tidak ada node DOM yang
     dibuat atau dihapus selama hujan berjalan.

     Ramp-up: delay awal tiap kuntum disebar acak 0..RAMP dengan kurva
     ease-out (1-√(1-r)), sehingga hujan mulai dari beberapa kelopak
     lalu perlahan mencapai kepadatan normal dalam ±2 detik, bukan meledak
     serentak. Setelah kuntum pertama jatuh, loop berjalan seperti semula. */
  var sakuraPool = [];
  var SAKURA_RAMP = 2.2;

  function buildSakuraPool() {
    if (sakuraPool.length) return;
    var host = document.getElementById("sakuraFall");
    if (!host) return;

    var count = vw < 600 ? 9 : 16;
    var lane = 92 / count;

    for (var i = 0; i < count; i++) {
      var bloom = document.createElement("span");
      bloom.className = "sakura-petal";
      bloom.style.left = (4 + lane * (i + 0.5) +
        (Math.random() * lane * 0.5 - lane * 0.25)).toFixed(2) + "%";
      bloom.style.setProperty("--sc", (0.72 + Math.random() * 0.56).toFixed(2));
      bloom.style.setProperty("--dx", (Math.random() * 96 - 48).toFixed(0) + "px");
      bloom.style.setProperty("--rot", (Math.random() * 520 - 200).toFixed(0) + "deg");

      var dur = 7 + Math.random() * 3.8;
      /* Sebar acak, bukan urut indeks: kalau delay mengikuti i, kelopak
         datang sebagai gelombang kiri→kanan. r^1.25 menyebar kedatangan
         merata dengan sedikit berat di awal (ease-out); karena tiap kuntum
         butuh ±0.9s untuk memudar masuk, kepadatan terlihat naik halus
         hampir sepanjang 2-3 detik. */
      var r = Math.random();
      var ramp = SAKURA_RAMP * Math.pow(r, 1.25);
      bloom.style.animationDuration = dur.toFixed(2) + "s";
      bloom.style.animationDelay =
        (ramp + Math.random() * 0.12).toFixed(2) + "s";
      bloom.style.animationIterationCount = "infinite";
      host.appendChild(bloom);
      sakuraPool.push(bloom);
    }
  }

  function spawnSakura() {
    var host = document.getElementById("sakuraFall");
    if (!host || reduce()) return;
    buildSakuraPool();

    /* Ulangi dari fase delay awal setiap kali undangan dibuka lagi. */
    for (var i = 0; i < sakuraPool.length; i++) {
      sakuraPool[i].style.animationName = "none";
    }
    void host.offsetWidth;
    for (var j = 0; j < sakuraPool.length; j++) {
      sakuraPool[j].style.animationName = "";
    }
    host.classList.add("is-on");
  }

  function clearSakura() {
    var host = document.getElementById("sakuraFall");
    if (host) host.classList.remove("is-on");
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
  function openCurtain(fromDrag) {
    if (phase === "open" || phase === "anim") return;

    cancelRaf();
    closing = false;
    opening = true;
    phase = "anim";
    stopIdle();
    curtain.classList.add("is-live", "is-moving");
    curtain.classList.remove("is-idle");
    document.body.classList.add("curtain-reveal", "env-entered", "curtain-anim", "curtain-ambient-off");

    if (reduce()) {
      curtain.classList.add("is-leaving");
      openTimer = window.setTimeout(finishOpen, 320);
      return;
    }

    startOpening(!!fromDrag);

    function startOpening(continuedFromDrag) {
      var from = p;
      var vStart = continuedFromDrag ? Math.max(0, pVel) : 0;
      var started = 0;
      var prevNow = 0;
      var duration = continuedFromDrag
        ? Math.max(620, ctDuration * (1 - from) * 0.92)
        : ctDuration * (1 - from);
      var prevP = from;

      /* Jika drag sudah melewati titik tertentu, efek masuk seketika. */
      maybeBurst(from);
      maybeFadeLight(from);
      maybeWelcome(from);

      function step(now) {
        if (!started) {
          started = now;
          prevNow = now;
        }
        var dt = clamp((now - prevNow) / 1000, 0.001, 0.033);
        prevNow = now;
        var t = clamp((now - started) / duration, 0, 1);

        var raw;
        if (continuedFromDrag && vStart > 0.05) {
          /* Teruskan momentum tarikan tangan secara mulus tanpa sentakan kecepatan */
          var easeTail = cubicBezier(0.18, 0.05, 0.16, 1.0, t);
          var momentumCarry = vStart * (duration / 1000) * t * Math.pow(1 - t, 2.2) * 0.55;
          raw = clamp(from + (1 - from) * easeTail + momentumCarry, from, 1);
        } else {
          raw = from + (1 - from) * humanPullCurve(t);
        }

        var instVel = (raw - prevP) / dt;
        prevP = raw;
        var initialTug = continuedFromDrag ? 0 : Math.sin(Math.PI * clamp(t / 0.36, 0, 1)) * 0.34;
        var targetLag = clamp(instVel * 0.52 + initialTug, -0.35, 1.05);
        stepClothDynamics(targetLag, dt, 105, 11.5);

        /* Begitu celah tampak penuh, kain langsung diselesaikan: tidak ada
           masa tunggu dengan sisa lipatan masih terlihat di tepi layar. */
        if (raw >= 0.996 || t >= 1) {
          hemLag = 0;
          hemVel = 0;
          clothRipple = 0;
          pVel = 0;
          render(1, now * 0.001);
          maybeBurst(1);
          maybeFadeLight(1);
          maybeWelcome(1);
          finishOpen();
          return;
        }

        render(raw, now * 0.001);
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
      document.body.classList.remove("curtain-hold");
      Array.prototype.forEach.call(
        document.querySelectorAll("#cover .cover-frame .floral, #cover > .floral"),
        function (el) { el.classList.add("in"); }
      );
    }, reduce() ? 0 : 460);

    /* Bunga sakura sudah mulai saat welcome masuk (lihat revealWelcome),
       jadi tidak ada timer tambahan di sini. */

    /* Kilat sudah dipasang di celah; di sini hanya jaga-jaga. Kelas ini juga
       yang memunculkan ranting sampul (display:none selama tirai bergerak),
       jadi baru dipasang setelah kain benar-benar keluar frame: raster SVG
       besar tidak lagi berebut frame dengan animasi tirai. */
    doneTimer = window.setTimeout(function () {
      doneTimer = 0;
      document.body.classList.add("curtain-done");
      document.body.classList.remove("curtain-reveal", "curtain-text", "curtain-ambient-off");
    }, reduce() ? 0 : 520);

    if (reduce()) {
      revealWelcome();
    } else {
      /* Jika tab tersembunyi saat animasi, jalankan sisa efek sekarang. */
      maybeBurst(1);
      maybeFadeLight(1);
      maybeWelcome(1);
    }
  }

  /* Cahaya pink surut sambil welcome menyatu dari tengah. Isi sampul
     dianimasikan oleh CSS lewat transisi opacity/transform: tidak ada
     clip-path, tidak ada visibility yang dinyalakan di tengah jalan. */
  function revealWelcome() {
    if (document.body.classList.contains("welcome-in")) return;
    document.body.classList.add("welcome-in");

    /* Bingkai bunga mekar tepat saat teks masuk, bukan setelah tirai hilang.
       Satu frame ditunda agar elemen yang tadinya display:none sempat
       dihitung ulang, sehingga transisinya berjalan mulus tanpa kedipan. */
    /* Hujan bunga mulai di frame yang sama dengan teks welcome, jadi satu
       rangkaian dengan bukaan. Ramp-up internal membuatnya tidak meledak. */
    requestAnimationFrame(function () {
      try {
        if (typeof coverFlorals !== "undefined" && coverFlorals) {
          coverFlorals.forEach(function (el) { el.classList.add("in"); });
        }
        Array.prototype.forEach.call(
          document.querySelectorAll("#cover .cover-frame .floral, #cover > .floral"),
          function (el) { el.classList.add("in"); }
        );
      } catch (err) {}
      spawnSakura();
    });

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
    opening = false;
    var wasHidden = curtain.hidden;
    curtain.hidden = false;
    document.body.classList.add("curtain-hold");
    lightTriggered = false;
    burstTriggered = false;
    fadeStarted = false;
    welcomeTriggered = false;
    lastGap = 0;
    pTarget = 0;
    pVel = 0;
    hemLag = 0;
    hemVel = 0;
    clothRipple = 0;
    if (stageLight) {
      stageLight.style.transition = "none";
      stageLight.style.opacity = "0";
      stageLight.classList.remove("is-flash");
      stageLight.style.removeProperty("--gap");
    }
    if (backdrop) backdrop.style.opacity = "1";
    lastBackdropOp = -1;
    if (mono) mono.style.opacity = "1";
    curtain.removeAttribute("aria-hidden");
    curtain.style.pointerEvents = "";
    stage.setAttribute("tabindex", "0");
    curtain.classList.remove("is-leaving", "is-moving", "is-live");
    document.body.classList.remove(
      "curtain-reveal", "curtain-text", "curtain-done", "welcome-in",
      "env-entered", "curtain-anim", "curtain-ambient-off"
    );
    if (wasHidden) measure(true);

    clearSakura();

    /* Ranting bingkai sampul kembali ke kondisi kuncup agar bukaan
       berikutnya tetap mekar dengan transisi, bukan muncul mendadak. */
    try {
      if (typeof coverFlorals !== "undefined" && coverFlorals) {
        coverFlorals.forEach(function (el) { el.classList.remove("in"); });
      }
      Array.prototype.forEach.call(
        document.querySelectorAll("#cover .cover-frame .floral, #cover > .floral"),
        function (el) { el.classList.remove("in"); }
      );
    } catch (err) {}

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
      startIdle();
      return;
    }

    closing = true;
    phase = "anim";
    var from = p;
    var started = 0;
    var prevNow = 0;
    var prevP = from;
    var duration = 900;

    function step(now) {
      if (!started) {
        started = now;
        prevNow = now;
      }
      var dt = clamp((now - prevNow) / 1000, 0.001, 0.033);
      prevNow = now;
      var t = clamp((now - started) / duration, 0, 1);
      var next = from * (1 - easeInOut(t));
      var instVel = (next - prevP) / dt;
      prevP = next;
      stepClothDynamics(clamp(instVel * 0.4, -0.7, 0.7), dt, 100, 12);
      render(next, now * 0.001);
      if (t < 1) {
        raf = requestAnimationFrame(step);
      } else {
        closing = false;
        hemLag = 0;
        hemVel = 0;
        clothRipple = 0;
        render(0);
        phase = "idle";
        curtain.classList.remove("is-moving", "is-live");
        curtain.classList.add("is-idle");
        document.body.classList.remove("curtain-text");
        stage.setAttribute("tabindex", "0");
        startIdle();
      }
    }

    raf = requestAnimationFrame(step);
  }

  /* ---------- Loop drag 60fps: kain mengikuti tangan dengan massa & kelenturan ---------- */
  function startDragLoop() {
    if (dragRaf) return;
    dragLastMs = performance.now();

    function tickDrag(now) {
      if (phase !== "drag") {
        dragRaf = 0;
        return;
      }
      var dt = clamp((now - dragLastMs) / 1000, 0.001, 0.033);
      dragLastMs = now;

      if (dragged) {
        var sub = dt > 0.017 ? 2 : 1;
        var h = dt / sub;
        var curP = p;
        for (var i = 0; i < sub; i++) {
          var accel = (pTarget - curP) * 210 - pVel * 24;
          pVel += accel * h;
          curP = clamp(curP + pVel * h, 0, 1);
        }
        stepClothDynamics(clamp(pVel * 0.62, -0.95, 1.05), dt, 95, 10.5);
        render(curP, now * 0.001);
      }

      dragRaf = requestAnimationFrame(tickDrag);
    }

    dragRaf = requestAnimationFrame(tickDrag);
  }

  /* ---------- Interaksi pointer (drag / tap) ---------- */
  function onDown(e) {
    if (phase === "open" || phase === "anim" || phase === "drag" || e.button === 2) return;
    /* Seluruh area tirai aktif: tap/klik di mana pun membuka undangan, dan
       tarikan dari titik mana pun tetap bisa menggeser kain. Heksagon
       dikecualikan dari perubahan progres supaya tap emblem tidak dianggap
       tarikan; keyboard Enter/Space pada stage tetap jalan. */
    fromHex = !!(e.target && e.target.closest &&
      e.target.closest(".curtain__mono, .curtain__love"));
    cancelRaf();
    stopIdle();
    phase = "drag";
    closing = false;
    pointerId = e.pointerId;
    startX = lastX = e.clientX;
    startY = e.clientY;
    startP = p;
    pTarget = p;
    pVel = 0;
    lastT = performance.now();
    velocity = 0;
    velSmooth = 0;
    dragged = false;

    curtain.classList.add("is-live", "is-moving");
    curtain.classList.remove("is-idle");

    try { stage.setPointerCapture(e.pointerId); } catch (err) {}
    if (!fromHex && !reduce()) startDragLoop();
  }

  function onMove(e) {
    if (phase !== "drag" || e.pointerId !== pointerId) return;
    /* Klik heksagon bukan gerakan menarik: jangan pernah mengubah progress
       lewat gerakan pointer yang kebetulan dimulai di monogram. */
    if (fromHex) return;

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
    velSmooth = velSmooth * 0.65 + velocity * 0.35;
    lastX = e.clientX;
    lastT = now;

    pTarget = clamp(startP + Math.abs(dx) / (vw * 0.55), 0, 1);
    if (reduce()) render(pTarget, now * 0.001);
  }

  function onUp(e) {
    if (phase !== "drag" || e.pointerId !== pointerId) return;
    pointerId = null;
    stopDragLoop();

    try { stage.releasePointerCapture(e.pointerId); } catch (err) {}

    if (!dragged) {
      openCurtain(false);
      return;
    }

    if (pTarget >= 0.34 || p >= 0.34 || velSmooth > 0.42) {
      openCurtain(true);
    } else {
      springBack();
    }
  }

  function springBack() {
    opening = false;
    phase = "anim";
    var prevNow = 0;

    function step(now) {
      if (!prevNow) prevNow = now;
      var dt = clamp((now - prevNow) / 1000, 0.001, 0.033);
      prevNow = now;

      var sub = dt > 0.017 ? 2 : 1;
      var h = dt / sub;
      var curP = p;
      for (var i = 0; i < sub; i++) {
        var force = -curP * 115 - pVel * 13.5;
        pVel += force * h;
        curP = Math.max(0, curP + pVel * h);
      }
      stepClothDynamics(clamp(pVel * 0.55, -0.8, 0.8), dt, 90, 9.5);
      render(curP, now * 0.001);

      var settled = curP < 0.0015 && Math.abs(pVel) < 0.012 && Math.abs(hemLag) < 0.008;
      if (!settled) {
        raf = requestAnimationFrame(step);
      } else {
        pVel = 0;
        hemLag = 0;
        hemVel = 0;
        clothRipple = 0;
        render(0, now * 0.001);
        lightTriggered = false;
        burstTriggered = false;
        fadeStarted = false;
        welcomeTriggered = false;
        if (backdrop) backdrop.style.opacity = "1";
        lastBackdropOp = -1;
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
        startIdle();
      }
    }
    raf = requestAnimationFrame(step);
  }

  /* ---------- Partikel volumetrik & cahaya celah (Canvas2D) ---------- */
  function initMotes() {
    motes.length = 0;
    var count = vw < 600 ? 22 : 38;
    for (var i = 0; i < count; i++) {
      motes.push({
        x: Math.random() * vw,
        y: Math.random() * vh,
        z: 0.25 + Math.random() * 0.75,
        r: 1 + Math.random() * 2.4,
        vx: (Math.random() - 0.5) * 0.22,
        vy: -0.15 - Math.random() * 0.32,
        ph: Math.random() * Math.PI * 2,
        warm: i % 3 === 0
      });
    }
  }

  function renderFx(tSec) {
    if (!fxCtx || !fxCanvas || reduce()) return;
    var w = fxCanvas.width;
    var h = fxCanvas.height;

    /* Debu bergerak lambat: 30 fps sudah mulus dan menghemat separuh
       anggaran canvas saat bukaan. */
    var nowMs = tSec * 1000;
    if (nowMs - fxLastMs < 30) return;
    fxLastMs = nowMs;

    if (p >= 0.98) {
      if (fxVisible) {
        fxCtx.clearRect(0, 0, w, h);
        fxVisible = false;
      }
      return;
    }
    fxVisible = true;
    fxCtx.clearRect(0, 0, w, h);
    fxCtx.save();
    fxCtx.scale(fxDpr, fxDpr);

    /* 1. Berkas cahaya celah anamorfik saat kain mulai tersingkap */
    if (lastGap > 1 && p < 0.75) {
      var beamAlpha = clamp(lastGap / 90, 0, 1) * (1 - clamp((p - 0.42) / 0.33, 0, 1));
      var beamW = Math.max(14, lastGap * 1.45);
      var grad = fxCtx.createLinearGradient(seamCenter - beamW, 0, seamCenter + beamW, 0);
      grad.addColorStop(0, "rgba(255, 224, 232, 0)");
      grad.addColorStop(0.38, "rgba(255, 214, 226, " + (0.28 * beamAlpha).toFixed(3) + ")");
      grad.addColorStop(0.5, "rgba(255, 252, 248, " + (0.72 * beamAlpha).toFixed(3) + ")");
      grad.addColorStop(0.62, "rgba(255, 214, 226, " + (0.28 * beamAlpha).toFixed(3) + ")");
      grad.addColorStop(1, "rgba(255, 224, 232, 0)");
      fxCtx.fillStyle = grad;
      fxCtx.fillRect(seamCenter - beamW, 0, beamW * 2, vh);
    }

    /* 2. Partikel debu panggung & bokeh champagne-blush */
    var wake = p > 0.02 ? (1 + p * 6.5) : 1;
    var fadeOut = 1 - clamp((p - 0.72) / 0.26, 0, 1);
    for (var i = 0; i < motes.length; i++) {
      var m = motes[i];
      var pushX = p > 0.02 ? (m.x < vw * 0.5 ? -1 : 1) * p * 1.4 * m.z : 0;
      m.x += (m.vx + Math.sin(tSec * 0.8 + m.ph) * 0.16) * m.z + pushX;
      m.y += m.vy * wake * m.z;

      if (m.y < -12) { m.y = vh + 12; m.x = Math.random() * vw; }
      if (m.x < -12) m.x = vw + 12;
      if (m.x > vw + 12) m.x = -12;

      var pulse = 0.45 + 0.55 * Math.sin(tSec * 1.6 + m.ph);
      var alpha = (0.14 + 0.32 * m.z) * pulse * fadeOut;
      if (alpha <= 0.01) continue;

      var rad = m.r * (0.75 + 0.6 * m.z);
      fxCtx.beginPath();
      fxCtx.arc(m.x, m.y, rad, 0, Math.PI * 2);
      fxCtx.fillStyle = m.warm
        ? "rgba(252, 240, 228, " + alpha.toFixed(3) + ")"
        : "rgba(248, 200, 214, " + alpha.toFixed(3) + ")";
      fxCtx.fill();
    }

    fxCtx.restore();
  }

  /* ---------- Loop 3D interaktif saat diam (hembusan + paralaks kursor) ---------- */
  function startIdle() {
    if (idleRaf || reduce() || phase !== "idle" || document.hidden) return;
    function tick(now) {
      if (phase !== "idle" || document.hidden || reduce()) {
        idleRaf = 0;
        return;
      }
      curNx += (targetNx - curNx) * 0.085;
      curNy += (targetNy - curNy) * 0.085;

      if (depthLayer) {
        depthLayer.style.transform =
          "translate3d(" + (curNx * 18).toFixed(2) + "px," +
          (curNy * 12).toFixed(2) + "px,0) rotateY(" +
          (curNx * 3.5).toFixed(2) + "deg) rotateX(" +
          (-curNy * 2.5).toFixed(2) + "deg)";
      }
      if (spotlight && hasPointer) {
        var sx = (curNx + 0.5) * vw;
        var sy = (curNy + 0.5) * vh;
        spotlight.style.transform =
          "translate3d(" + sx.toFixed(1) + "px," + sy.toFixed(1) + "px,0)";
      }
      var tiltTarget = loveMode ? loveWrap : mono;
      if (tiltTarget) {
        tiltTarget.style.transform =
          "translate3d(-50%, -50%, 30px) rotateY(" +
          (curNx * 14).toFixed(2) + "deg) rotateX(" +
          (-curNy * 11).toFixed(2) + "deg)";
      }
      if (monoGlint && hasPointer) {
        monoGlint.style.setProperty("--gx", ((curNx + 0.5) * 100).toFixed(1) + "%");
        monoGlint.style.setProperty("--gy", ((curNy + 0.5) * 100).toFixed(1) + "%");
      }

      render(0, now * 0.001);
      idleRaf = requestAnimationFrame(tick);
    }
    idleRaf = requestAnimationFrame(tick);
  }

  function stopIdle() {
    if (idleRaf) {
      cancelAnimationFrame(idleRaf);
      idleRaf = 0;
    }
  }

  /* ---------- Pasang semua ---------- */
  var token = parseFloat(getComputedStyle(curtain).getPropertyValue("--ct-duration"));
  if (token > 0) ctDuration = token * 1000;
  curtain.classList.add("has-cover-image");
  document.body.classList.add("curtain-hold");
  initMotes();
  measure();

  curtain.classList.add("is-idle");
  startIdle();

  function parallax(e) {
    if (reduce() || phase !== "idle") return;
    var r = stage.getBoundingClientRect();
    targetNx = clamp((e.clientX - r.left) / r.width - 0.5, -0.5, 0.5);
    targetNy = clamp((e.clientY - r.top) / r.height - 0.5, -0.5, 0.5);
    if (!hasPointer) {
      hasPointer = true;
      curtain.classList.add("has-pointer");
    }
  }
  function parallaxReset() {
    targetNx = 0;
    targetNy = 0;
    hasPointer = false;
    curtain.classList.remove("has-pointer");
  }
  stage.addEventListener("pointermove", parallax, { passive: true });
  stage.addEventListener("pointerleave", parallaxReset);

  curtain.addEventListener("pointerdown", onDown);
  curtain.addEventListener("pointermove", onMove);
  curtain.addEventListener("pointerup", onUp);
  curtain.addEventListener("pointercancel", onUp);

  stage.addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") {
      e.preventDefault();
      openCurtain();
    }
  });

  window.addEventListener("resize", function () {
    initMotes();
    measure();
  }, { passive: true });
  document.addEventListener("visibilitychange", function () {
    document.body.classList.toggle("curtain-ambient-off", document.hidden);
    if (document.hidden) {
      stopIdle();
      if (opening) {
        cancelRaf();
        render(1);
        finishOpen();
      }
    } else if (phase === "idle") {
      startIdle();
    }
  });
  reduceQuery.addEventListener("change", function () {
    if (reduce()) {
      stopIdle();
      if (phase === "idle") curtain.classList.remove("is-moving");
    } else if (phase === "idle") {
      startIdle();
    }
  });

  window.openCurtain = openCurtain;
  window.closeCurtain = closeCurtain;

  /* Siapkan kolam kelopak dan decode asetnya saat halaman dimuat. Dengan
     begitu, saat welcome masuk hanya kelas .is-on yang ditambahkan: tidak
     ada pembuatan node atau decode gambar di tengah animasi bukaan. */
  buildSakuraPool();
  try {
    var sakuraImg = new Image();
    sakuraImg.src = "assets/img/bunga-satu.webp?v=4";
    if (sakuraImg.decode) sakuraImg.decode().catch(function () {});
  } catch (err) {}
})();
