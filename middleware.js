// Vercel Routing Middleware (Edge Runtime — zero external dependencies)
// Melindungi dashboard admin dengan HTTP Basic Auth, opsional ganti path ADMIN_ROUTE,
// memblokir akses file internal, dan mendukung kebijakan opsional untuk root "/" (ROOT_POLICY).

const encoder = new TextEncoder();

export const config = {
  matcher: ["/((?!assets/|src/|favicon\\.ico$|robots\\.txt$).*)"]
};

const OG_BOT_RE = /facebookexternalhit|Facebot|WhatsApp|TelegramBot|Twitterbot|LinkedInBot|Slackbot|Discordbot/i;

const ADMIN_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  "Pragma": "no-cache",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "frame-ancestors 'none';"
};

function getEnv(name) {
  return typeof process !== "undefined" && process.env ? String(process.env[name] || "") : "";
}

function getAdminRoute() {
  const raw = getEnv("ADMIN_ROUTE").trim() || "/admin";
  if (/^\/[a-z0-9][a-z0-9/_-]{1,63}$/i.test(raw)) {
    return raw.replace(/\/+$/, "");
  }
  return "/admin";
}

function passThrough(extraHeaders) {
  const headers = new Headers(extraHeaders || undefined);
  headers.set("x-middleware-next", "1");
  return new Response(null, { status: 200, headers });
}

function rewriteTo(targetUrl, extraHeaders) {
  const headers = new Headers(extraHeaders || undefined);
  headers.set("x-middleware-rewrite", targetUrl.toString());
  return new Response(null, { status: 200, headers });
}

function isBlockedInternalPath(pathname) {
  if (/^\/\.(?!well-known\/)/i.test(pathname)) return true;
  if (/^\/(apps-script(-mfa)?|deploy|src\/server)(\/|$)/i.test(pathname)) return true;
  if (/^\/(server\.js|middleware\.js|package(-lock)?\.json|vercel\.json)$/i.test(pathname)) return true;
  if (/\.(gs|md|lock|env|htaccess|htpasswd|bak|old|orig)$/i.test(pathname)) return true;
  if (/^\/public\/assets\/aistudio\/.*\.json$/i.test(pathname)) return true;
  return false;
}

function isSafePublicStaticAsset(pathname) {
  return /\.(css|js|webp|jpg|jpeg|png|svg|ico|woff2|otf|mp3)$/i.test(pathname);
}

function decodeBase64Utf8(b64) {
  try {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

async function safeEqual(a, b) {
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(String(a))),
    crypto.subtle.digest("SHA-256", encoder.encode(String(b)))
  ]);
  const bytesA = new Uint8Array(hashA);
  const bytesB = new Uint8Array(hashB);
  let diff = 0;
  for (let i = 0; i < bytesA.length; i++) diff |= bytesA[i] ^ bytesB[i];
  return diff === 0;
}

function unauthorizedResponse(message) {
  return new Response(message, {
    status: 401,
    headers: {
      ...ADMIN_HEADERS,
      "Content-Type": "text/plain; charset=utf-8",
      "WWW-Authenticate": 'Basic realm="Area Panitia", charset="UTF-8"'
    }
  });
}

async function verifyBasicAuth(request) {
  const expectedUser = getEnv("ADMIN_BASIC_USER");
  const expectedPass = getEnv("ADMIN_BASIC_PASS");

  // Fail-closed di produksi bila env var belum diatur di dashboard Vercel.
  if (!expectedUser || !expectedPass) {
    return new Response(
      "Proteksi dashboard belum dikonfigurasi. Tambahkan ADMIN_BASIC_USER dan ADMIN_BASIC_PASS di Environment Variables Vercel lalu redeploy.",
      {
        status: 503,
        headers: {
          ...ADMIN_HEADERS,
          "Content-Type": "text/plain; charset=utf-8"
        }
      }
    );
  }

  const header = request.headers.get("authorization") || "";
  if (!header.startsWith("Basic ")) {
    return unauthorizedResponse("Autentikasi diperlukan.");
  }

  const decoded = decodeBase64Utf8(header.slice(6).trim());
  if (!decoded) {
    return unauthorizedResponse("Autentikasi diperlukan.");
  }

  const sep = decoded.indexOf(":");
  if (sep < 0) {
    return unauthorizedResponse("Autentikasi diperlukan.");
  }

  const user = decoded.slice(0, sep);
  const pass = decoded.slice(sep + 1);
  const [userOk, passOk] = await Promise.all([
    safeEqual(user, expectedUser),
    safeEqual(pass, expectedPass)
  ]);

  if (!userOk || !passOk) {
    return unauthorizedResponse("Kredensial tidak valid.");
  }

  return null;
}

function safeRedirectUrl(raw, currentUrl) {
  const s = String(raw || "").trim();
  if (!s) return "";
  try {
    const target = new URL(s, currentUrl.origin);
    if (target.protocol !== "https:" && target.protocol !== "http:") return "";
    if (target.origin === currentUrl.origin && (target.pathname === "/" || target.pathname === "/index.html")) {
      return "";
    }
    return target.toString();
  } catch {
    return "";
  }
}

const GUEST_CODE_RE = /^[A-Za-z0-9_-]{4,64}$/;
const GUEST_VERIFY_TIMEOUT_MS = 4000;
const GUEST_ALLOWED_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  "Pragma": "no-cache",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Vary": "User-Agent"
};

function getSafeGuestScriptUrl() {
  const raw = getEnv("GUEST_SCRIPT_URL").trim();
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    if (
      parsed.protocol !== "https:" ||
      parsed.hostname !== "script.google.com" ||
      !/^\/macros\/s\/[\w-]+\/exec$/.test(parsed.pathname)
    ) {
      return "";
    }
    return parsed.origin + parsed.pathname;
  } catch {
    return "";
  }
}

function hasGuestNamePayload(data) {
  if (!data || typeof data !== "object" || data.ok === false) return false;
  const payload = data.data && typeof data.data === "object" ? data.data : data;
  const name = String(payload.name || payload.nama || "").trim();
  return name.length > 0;
}

async function verifyGuestAccess(searchParams) {
  // Never trust client-controlled display/tier params (?to, ?vip, ?tier, ?guard) as access credentials.
  const values = searchParams.getAll("k");
  if (values.length !== 1) return false;
  const code = values[0].trim();
  if (!GUEST_CODE_RE.test(code)) return false;

  const scriptUrl = getSafeGuestScriptUrl();
  if (!scriptUrl) return false;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GUEST_VERIFY_TIMEOUT_MS);
  try {
    const target = `${scriptUrl}?action=guest&k=${encodeURIComponent(code)}`;
    const res = await fetch(target, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      redirect: "follow",
      signal: controller.signal
    });
    if (!res.ok) return false;
    const data = await res.json();
    return hasGuestNamePayload(data);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function ogPreviewResponse() {
  const html = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex,nofollow,noarchive">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Denayu &amp; Ramiz">
<meta property="og:locale" content="id_ID">
<meta property="og:title" content="Undangan Pernikahan Denayu &amp; Ramiz">
<meta property="og:description" content="Dengan penuh syukur kami mengundang Anda untuk berbagi kebahagiaan di hari istimewa kami, Senin, 11 Januari 2027.">
<meta property="og:url" content="https://www.tiaramiz.my.id/">
<meta property="og:image" content="https://radelarvino.github.io/wedding-invitation/assets/og-cover.jpg">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Foto prewedding Denayu dan Ramiz">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="Undangan Pernikahan Denayu &amp; Ramiz">
<meta name="twitter:description" content="Dengan penuh syukur kami mengundang Anda untuk berbagi kebahagiaan di hari istimewa kami, Senin, 11 Januari 2027.">
<meta name="twitter:image" content="https://radelarvino.github.io/wedding-invitation/assets/og-cover.jpg">
<title>Undangan Pernikahan Denayu &amp; Ramiz</title>
</head>
<body></body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      "X-Robots-Tag": "noindex, nofollow, noarchive",
      "X-Content-Type-Options": "nosniff",
      "Vary": "User-Agent"
    }
  });
}

function blockedRootResponse() {
  const html = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow,noarchive">
<meta name="theme-color" content="#0E1527">
<title>Akses Terbatas</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:radial-gradient(circle at top,#1c2a4d 0%,#0E1527 65%,#090e1a 100%);color:#f3ebdd;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center}
  main{max-width:440px;width:100%;padding:36px 28px;border-radius:16px;background:rgba(255,255,255,.04);border:1px solid rgba(243,235,221,.16);backdrop-filter:blur(8px)}
  .eyebrow{margin:0 0 10px;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#d6b88e}
  h1{margin:0 0 12px;font-size:24px;font-weight:600}
  p{margin:0;font-size:14px;line-height:1.65;color:rgba(243,235,221,.8)}
</style>
</head>
<body>
  <main>
    <p class="eyebrow">Akses Privat</p>
    <h1>Halaman Tidak Tersedia</h1>
    <p>Silakan buka halaman ini melalui tautan undangan resmi yang dikirimkan kepada Anda.</p>
  </main>
</body>
</html>`;

  return new Response(html, {
    status: 403,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate, private",
      "Pragma": "no-cache",
      "X-Robots-Tag": "noindex, nofollow, noarchive",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer"
    }
  });
}

export default async function middleware(request) {
  const url = new URL(request.url);
  const pathname = url.pathname || "/";

  // 1. Blokir file internal, Apps Script, dokumentasi, dan JSON artifact
  if (isBlockedInternalPath(pathname)) {
    return new Response("Not Found", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" }
    });
  }

  const adminRoute = getAdminRoute();
  const hasCustomAdmin = adminRoute.toLowerCase() !== "/admin";
  const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;

  // 2. Sembunyikan path default /admin bila ADMIN_ROUTE diganti
  if (hasCustomAdmin && /^\/admin(\.html)?(\/|$)/i.test(pathname)) {
    return new Response("Not Found", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" }
    });
  }

  // 3. Lindungi path dashboard admin dengan HTTP Basic Auth (Edge)
  const isCustomAdminHit = hasCustomAdmin && normalizedPath.toLowerCase() === adminRoute.toLowerCase();
  const isDefaultAdminHit = !hasCustomAdmin && (normalizedPath === "/admin" || normalizedPath === "/admin.html");

  if (isCustomAdminHit || isDefaultAdminHit) {
    const authError = await verifyBasicAuth(request);
    if (authError) return authError;

    // Hilangkan trailing slash pada custom admin route agar path aset relatif tetap valid
    if (isCustomAdminHit && pathname !== adminRoute) {
      url.pathname = adminRoute;
      return Response.redirect(url.toString(), 308);
    }

    if (isCustomAdminHit) {
      return rewriteTo(new URL("/admin.html", url.origin), ADMIN_HEADERS);
    }
    return passThrough(ADMIN_HEADERS);
  }

  // 4. Izinkan alias resmi /umum dan /prioritas (diteruskan ke redirect vercel.json -> /?vip=0|1)
  if (normalizedPath === "/umum" || normalizedPath === "/prioritas") {
    return passThrough();
  }

  // 5. Lewatkan aset statis publik secara cepat
  if (isSafePublicStaticAsset(pathname)) {
    return passThrough();
  }

  // 6. Tahan / sembunyikan root "/" polos secara default (ROOT_POLICY: deny | redirect | allow)
  //    Hanya loloskan tamu dengan kode ?k= yang terverifikasi ke backend Apps Script.
  //    Parameter tampilan/tier seperti ?to=, ?vip=, ?tier=, ?guard= tidak pernah meloloskan akses.
  //    Bot preview OG (WhatsApp, dll.) hanya menerima meta tag OG minimal tanpa isi undangan.
  const lowerNormPath = normalizedPath.toLowerCase();
  if (lowerNormPath === "/" || lowerNormPath === "/index" || lowerNormPath === "/index.html") {
    const rootPolicy = (getEnv("ROOT_POLICY").trim() || "deny").toLowerCase();
    if (rootPolicy === "deny" || rootPolicy === "redirect") {
      const hasGuestAccess = await verifyGuestAccess(url.searchParams);
      if (hasGuestAccess) {
        return passThrough(GUEST_ALLOWED_HEADERS);
      }

      const ua = request.headers.get("user-agent") || "";
      if (OG_BOT_RE.test(ua)) {
        return ogPreviewResponse();
      }

      if (rootPolicy === "redirect") {
        const target = safeRedirectUrl(getEnv("ROOT_REDIRECT_URL"), url);
        if (target) {
          return Response.redirect(target, 302);
        }
      }
      return blockedRootResponse();
    }
  }

  return passThrough();
}
