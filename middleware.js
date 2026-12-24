// Vercel Routing Middleware (Edge Runtime — zero external dependencies)
// Melindungi dashboard admin + asetnya dengan HTTP Basic Auth, normalisasi path anti-bypass,
// memblokir akses file internal, dan menegakkan kebijakan ketat untuk root "/" (ROOT_POLICY)
// termasuk opsional verifikasi tanda tangan HMAC-SHA256 (INVITE_SIGNING_SECRET).

const encoder = new TextEncoder();

export const config = {
  matcher: ["/((?!assets/|favicon\\.ico$|robots\\.txt$).*)"]
};

const OG_BOT_RE = /facebookexternalhit|Facebot|WhatsApp|TelegramBot|Twitterbot|LinkedInBot|Slackbot|Discordbot/i;
const GUEST_CODE_RE = /^[A-Za-z0-9_-]{3,64}$/;
const SIG_HEX_RE = /^[a-f0-9]{32,64}$/i;
const APPS_SCRIPT_URL_RE = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;

const ADMIN_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  "Pragma": "no-cache",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "frame-ancestors 'none';"
};

const ADMIN_ASSET_RE = /^\/(admin\.js|admin\.css|src\/styles\/admin\.css|src\/controllers\/adminController\.js|src\/views\/adminPanelView\.js|src\/views\/broadcastView\.js|src\/views\/auditView\.js|src\/views\/csvImportView\.js|src\/models\/broadcastModel\.js|src\/models\/auditModel\.js|src\/models\/csvImportModel\.js|src\/utils\/xlsxWriter\.js)$/i;

function getEnv(name) {
  return typeof process !== "undefined" && process.env ? String(process.env[name] || "") : "";
}

function getAdminRoute() {
  const raw = getEnv("ADMIN_ROUTE").trim();
  if (!raw) return "/admin";
  const withSlash = raw.startsWith("/") ? raw : `/${raw}`;
  const trimmed = withSlash.replace(/\/+$/, "") || "/admin";
  if (trimmed.includes("//") || /(^|\/)\.\.?(\/|$)/.test(trimmed)) return "/admin";
  if (/^\/[a-z0-9][a-z0-9/_-]{1,63}$/i.test(trimmed)) {
    return trimmed;
  }
  return "/admin";
}

function normalizePathname(rawPathname) {
  if (!rawPathname || typeof rawPathname !== "string") return "/";
  let decoded = rawPathname;
  for (let i = 0; i < 2; i++) {
    try {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
    } catch {
      return null;
    }
  }
  if (decoded.includes("\0") || decoded.includes("\\")) return null;
  const parts = [];
  for (const seg of decoded.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") {
      parts.pop();
    } else {
      parts.push(seg);
    }
  }
  return "/" + parts.join("/");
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
  if (/\/\.(?!well-known\/)/i.test(pathname)) return true;
  if (/^\/(node_modules|apps-script(-mfa)?|deploy|src\/server)(\/|$)/i.test(pathname)) return true;
  if (/^\/(server\.js|middleware\.js|metadata\.json|package(-lock)?\.json|vercel\.json|README\.md|LAPORAN_REVISI\.md)$/i.test(pathname)) return true;
  if (/\.(gs|md|lock|env|example|sh|yml|yaml|htaccess|htpasswd|bak|old|orig|csv|xlsx)$/i.test(pathname)) return true;
  if (/^\/public\/assets\/aistudio\/.*\.json$/i.test(pathname)) return true;
  return false;
}

function isSafePublicStaticAsset(pathname) {
  if (ADMIN_ASSET_RE.test(pathname)) return false;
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

function bytesToHex(buf) {
  const bytes = new Uint8Array(buf);
  let out = "";
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, "0");
  return out;
}

async function verifyInviteSignature(searchParams, secret) {
  const sig = (searchParams.get("sig") || "").trim().toLowerCase();
  if (!SIG_HEX_RE.test(sig)) return false;

  const k = (searchParams.get("k") || "").trim();
  const to = (searchParams.get("to") || "").trim();
  const vip = (searchParams.get("vip") || "").trim().toLowerCase();
  const tier = (searchParams.get("tier") || "").trim().toLowerCase();
  const pax = (searchParams.get("pax") || "").trim();

  const payload = [k, to, vip, tier, pax].join("|");
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const mac = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  const expectedFull = bytesToHex(mac);
  const expectedSlice = expectedFull.slice(0, sig.length);
  return safeEqual(sig, expectedSlice);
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

async function hasValidGuestAccess(searchParams) {
  const signingSecret = getEnv("INVITE_SIGNING_SECRET").trim();
  const k = (searchParams.get("k") || "").trim();
  const kd = (searchParams.get("kd") || "").trim();
  const to = (searchParams.get("to") || "").trim();
  const vip = (searchParams.get("vip") || "").trim().toLowerCase();
  const tier = (searchParams.get("tier") || "").trim().toLowerCase();
  const isGeneralQuery = vip === "0" || vip === "false" || tier === "umum" || tier === "general";
  const allowGeneral = getEnv("ALLOW_GENERAL_LINK").trim().toLowerCase() !== "false";

  if (signingSecret) {
    const sigOk = await verifyInviteSignature(searchParams, signingSecret);
    if (!sigOk) return false;
    if (k && GUEST_CODE_RE.test(k)) return true;
    if (allowGeneral && isGeneralQuery && ((kd && GUEST_CODE_RE.test(kd)) || to)) return true;
    return false;
  }

  if (k && GUEST_CODE_RE.test(k)) {
    return true;
  }

  if (allowGeneral && isGeneralQuery && ((kd && GUEST_CODE_RE.test(kd)) || to)) {
    return true;
  }

  return false;
}

async function verifyGuestInDatabase(searchParams) {
  const scriptUrl = getEnv("SCRIPT_URL").trim();
  if (!APPS_SCRIPT_URL_RE.test(scriptUrl)) return false;

  const k = (searchParams.get("k") || "").trim();
  const kd = (searchParams.get("kd") || "").trim();
  const to = (searchParams.get("to") || "").trim();
  const allowGeneral = getEnv("ALLOW_GENERAL_LINK").trim().toLowerCase() !== "false";

  try {
    if (k) {
      if (!GUEST_CODE_RE.test(k)) return false;
      const target = new URL(scriptUrl);
      target.searchParams.set("action", "guest");
      target.searchParams.set("k", k);
      const res = await fetch(target.toString(), {
        cache: "no-store",
        signal: AbortSignal.timeout(5000)
      });
      if (!res.ok) return false;
      const json = await res.json();
      if (!json || json.ok === false) return false;
      const raw = json.data && typeof json.data === "object" ? json.data : json;
      return Boolean(raw && String(raw.name || raw.nama || "").trim());
    }

    if (!allowGeneral || (!kd && !to)) return false;
    if (kd && !GUEST_CODE_RE.test(kd)) return false;

    const target = new URL(scriptUrl);
    target.searchParams.set("action", "kuota");
    if (kd) target.searchParams.set("kd", kd);
    if (to) target.searchParams.set("nama", to);
    const res = await fetch(target.toString(), {
      cache: "no-store",
      signal: AbortSignal.timeout(5000)
    });
    if (!res.ok) return false;
    const json = await res.json();
    if (!json || json.ok === false || !json.data || typeof json.data !== "object") return false;
    const d = json.data;
    if (d.exists === true) return true;
    if (d.exists === false) return false;
    return Boolean(kd && String(d.nama || "").trim());
  } catch {
    return false;
  }
}

function ogPreviewOnlyResponse(origin) {
  const ogImage = `${origin}/assets/og-cover.jpg`;
  const html = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow,noarchive">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Denayu & Ramiz">
<meta property="og:locale" content="id_ID">
<meta property="og:title" content="Undangan Pernikahan Denayu & Ramiz">
<meta property="og:description" content="Silakan buka melalui tautan undangan resmi yang dikirimkan kepada Anda.">
<meta property="og:image" content="${ogImage}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="Undangan Pernikahan Denayu & Ramiz">
<meta name="twitter:description" content="Silakan buka melalui tautan undangan resmi yang dikirimkan kepada Anda.">
<meta name="twitter:image" content="${ogImage}">
<title>Undangan Pernikahan Denayu &amp; Ramiz</title>
</head>
<body><p>Akses privat.</p></body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate, private",
      "X-Robots-Tag": "noindex, nofollow, noarchive",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer"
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
  const pathname = normalizePathname(url.pathname || "/");

  // 0. Tolak URL dengan encoding tidak valid atau karakter berbahaya
  if (!pathname) {
    return new Response("Bad Request", {
      status: 400,
      headers: { "Content-Type": "text/plain; charset=utf-8" }
    });
  }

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

  // 3. Lindungi path dashboard admin & seluruh modul JS/CSS admin dengan HTTP Basic Auth (Edge)
  const isCustomAdminHit = hasCustomAdmin && normalizedPath.toLowerCase() === adminRoute.toLowerCase();
  const isDefaultAdminHit = !hasCustomAdmin && (normalizedPath.toLowerCase() === "/admin" || normalizedPath.toLowerCase() === "/admin.html");
  const isAdminAssetHit = ADMIN_ASSET_RE.test(normalizedPath);

  if (isCustomAdminHit || isDefaultAdminHit || isAdminAssetHit) {
    const authError = await verifyBasicAuth(request);
    if (authError) return authError;

    if (isCustomAdminHit && pathname !== adminRoute) {
      url.pathname = adminRoute;
      return Response.redirect(url.toString(), 308);
    }

    if (isCustomAdminHit || (isDefaultAdminHit && normalizedPath.toLowerCase() === "/admin")) {
      return rewriteTo(new URL("/admin.html", url.origin), ADMIN_HEADERS);
    }
    return passThrough(ADMIN_HEADERS);
  }

  // 4. Alias /umum diteruskan kecuali ALLOW_GENERAL_LINK=false; /prioritas ditolak bila ROOT_POLICY=deny/redirect
  if (normalizedPath === "/umum" || normalizedPath === "/prioritas") {
    const rootPolicy = (getEnv("ROOT_POLICY").trim() || "deny").toLowerCase();
    const allowGeneral = getEnv("ALLOW_GENERAL_LINK").trim().toLowerCase() !== "false";
    if ((rootPolicy === "deny" || rootPolicy === "redirect") && !(normalizedPath === "/umum" && allowGeneral)) {
      return blockedRootResponse();
    }
    return passThrough();
  }

  // 5. Lewatkan aset statis publik secara cepat (aset admin sudah ditahan di langkah 3)
  if (isSafePublicStaticAsset(pathname)) {
    return passThrough();
  }

  // 6. Hapus ?pax= (bila HMAC nonaktif) & verifikasi langsung ke database Spreadsheet bila ROOT_POLICY=deny/redirect.
  if (pathname === "/" || pathname.toLowerCase() === "/index.html") {
    const signingSecret = getEnv("INVITE_SIGNING_SECRET").trim();
    if (!signingSecret && url.searchParams.has("pax")) {
      const cleanUrl = new URL(url.toString());
      cleanUrl.searchParams.delete("pax");
      return Response.redirect(cleanUrl.toString(), 302);
    }

    const rootPolicy = (getEnv("ROOT_POLICY").trim() || "deny").toLowerCase();
    if (rootPolicy === "deny" || rootPolicy === "redirect") {
      const hasGuestAccess = await hasValidGuestAccess(url.searchParams);
      if (!hasGuestAccess) {
        const ua = request.headers.get("user-agent") || "";
        if (OG_BOT_RE.test(ua)) {
          return ogPreviewOnlyResponse(url.origin);
        }
        if (rootPolicy === "redirect") {
          const target = safeRedirectUrl(getEnv("ROOT_REDIRECT_URL"), url);
          if (target) {
            return Response.redirect(target, 302);
          }
        }
        return blockedRootResponse();
      }

      const existsInDb = await verifyGuestInDatabase(url.searchParams);
      if (!existsInDb) {
        if (rootPolicy === "redirect") {
          const target = safeRedirectUrl(getEnv("ROOT_REDIRECT_URL"), url);
          if (target) {
            return Response.redirect(target, 302);
          }
        }
        return blockedRootResponse();
      }

      return passThrough({
        "Cache-Control": "no-store, no-cache, must-revalidate, private",
        "Pragma": "no-cache"
      });
    }
  }

  return passThrough();
}
