// Vercel Routing Middleware (Edge Runtime — zero external dependencies)
// Melindungi dashboard admin dengan HTTP Basic Auth, opsional ganti path ADMIN_ROUTE,
// memblokir akses file internal, dan mendukung kebijakan opsional untuk root "/" (ROOT_POLICY).

const encoder = new TextEncoder();

export const config = {
  matcher: ["/((?!assets/|src/|favicon\\.ico$|robots\\.txt$).*)"]
};

const OG_BOT_RE = /facebookexternalhit|Facebot|WhatsApp|TelegramBot|Twitterbot|LinkedInBot|Slackbot|Discordbot/i;
const GUEST_PARAMS = ["k", "to", "vip", "tier", "pax", "guard"];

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

  // 4. Lewatkan aset statis publik secara cepat
  if (isSafePublicStaticAsset(pathname)) {
    return passThrough();
  }

  // 5. Kebijakan opsional untuk root "/" polos (ROOT_POLICY: allow | deny | redirect)
  if (pathname === "/" || pathname === "/index.html") {
    const rootPolicy = (getEnv("ROOT_POLICY").trim() || "allow").toLowerCase();
    if (rootPolicy === "deny" || rootPolicy === "redirect") {
      const hasGuestParam = GUEST_PARAMS.some(p => url.searchParams.has(p));
      const ua = request.headers.get("user-agent") || "";
      const isOgBot = OG_BOT_RE.test(ua);

      if (!hasGuestParam && !isOgBot) {
        if (rootPolicy === "redirect") {
          const target = safeRedirectUrl(getEnv("ROOT_REDIRECT_URL"), url);
          if (target) {
            return Response.redirect(target, 302);
          }
        }
        return new Response("Undangan ini bersifat privat. Silakan buka melalui tautan yang dikirimkan.", {
          status: 403,
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "no-store",
            "X-Robots-Tag": "noindex, nofollow"
          }
        });
      }
    }
  }

  return passThrough();
}
