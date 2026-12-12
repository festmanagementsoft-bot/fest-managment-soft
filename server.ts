import express, { type NextFunction, type Request, type Response } from "express";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

// =====================================================
// SELF-INTEGRATED APPLICATION FIREWALL (WAF + RATE LIMIT)
// =====================================================
const DISALLOWED_METHODS = new Set(["TRACE", "TRACK", "CONNECT"]);
const BLOCKED_PROBE_PATHS = [
  "/.env",
  "/.git",
  "/.aws",
  "/.htaccess",
  "/.htpasswd",
  "/assets/aistudio",
  "/firebase-applet-config.json",
  "/firebase-blueprint.json",
  "/firestore.rules",
  "/metadata.json",
  "/package.json",
  "/package-lock.json",
  "/vite.config.js",
  "/server.ts",
  ...(isProduction ? ["/src"] : []),
  "/wp-admin",
  "/wp-login.php",
  "/phpmyadmin",
  "/server-status",
  "/etc/passwd",
];
const ATTACK_SIGNATURE_RE =
  /(<\s*script\b|javascript:|vbscript:|on(?:error|load|click|mouseover)\s*=|\bunion\s+all?\s+select\b|\bdrop\s+table\b|__proto__|constructor\.prototype|\.\.\/|\.\.\\|%00)/i;

interface RateBucket {
  count: number;
  resetAt: number;
}
const ipRateBuckets = new Map<string, RateBucket>();

function getClientIp(req: Request): string {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.trim()) {
    return fwd.split(",")[0].trim().slice(0, 64);
  }
  return (req.ip || req.socket.remoteAddress || "unknown").slice(0, 64);
}

function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  if (ipRateBuckets.size > 5000) {
    for (const [bucketKey, bucket] of ipRateBuckets.entries()) {
      if (bucket.resetAt <= now) ipRateBuckets.delete(bucketKey);
    }
  }
  const existing = ipRateBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    ipRateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (existing.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }
  existing.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

function hasMaliciousPayload(value: unknown, depth = 0): boolean {
  if (depth > 8 || value === null || value === undefined) return false;
  if (typeof value === "string") {
    return ATTACK_SIGNATURE_RE.test(value);
  }
  if (Array.isArray(value)) {
    return value.some((item) => hasMaliciousPayload(item, depth + 1));
  }
  if (typeof value === "object") {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (
        k === "__proto__" ||
        k === "constructor" ||
        k === "prototype" ||
        k.startsWith("$") ||
        ATTACK_SIGNATURE_RE.test(k)
      ) {
        return true;
      }
      if (hasMaliciousPayload(v, depth + 1)) return true;
    }
  }
  return false;
}

function firewallHeadersMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-DNS-Prefetch-Control", "off");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  );
  if (
    req.path.startsWith("/admin") ||
    req.path.startsWith("/authorized-by-me")
  ) {
    res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
    res.setHeader("Cache-Control", "no-store");
  }
  res.setHeader(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com https://accounts.google.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' data: https://fonts.gstatic.com",
      "img-src 'self' data: blob: https:",
      "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com wss://*.firebaseio.com https://accounts.google.com",
      "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com",
      "frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.usercontent.goog",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
  );
  if (req.secure || req.headers["x-forwarded-proto"] === "https") {
    res.setHeader(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains",
    );
  }
  next();
}

function firewallInspectionMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (DISALLOWED_METHODS.has(req.method.toUpperCase())) {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const rawUrl = req.originalUrl || req.url || "/";
  if (rawUrl.length > 2048) {
    res.status(414).json({ error: "Request URI too long" });
    return;
  }

  let decodedUrl = rawUrl;
  try {
    decodedUrl = decodeURIComponent(rawUrl);
  } catch {
    res.status(400).json({ error: "Malformed request URI" });
    return;
  }

  const lowerPath = decodedUrl.split("?")[0].toLowerCase();
  if (
    lowerPath.includes("..") ||
    decodedUrl.includes("\0") ||
    BLOCKED_PROBE_PATHS.some((p) => lowerPath === p || lowerPath.startsWith(`${p}/`))
  ) {
    res.status(403).json({ error: "Blocked by application firewall" });
    return;
  }

  const ip = getClientIp(req);
  const isApi = lowerPath.startsWith("/api/");
  const limitCheck = checkRateLimit(
    `${ip}:${isApi ? "api" : "web"}`,
    isApi ? 120 : 360,
    60_000,
  );
  if (!limitCheck.allowed) {
    res.setHeader("Retry-After", String(limitCheck.retryAfterSec));
    res.status(429).json({ error: "Too many requests" });
    return;
  }

  if (
    hasMaliciousPayload(req.query) ||
    hasMaliciousPayload(req.body) ||
    ATTACK_SIGNATURE_RE.test(decodedUrl)
  ) {
    res.status(403).json({ error: "Blocked by application firewall" });
    return;
  }

  next();
}

async function startServer() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  app.use(firewallHeadersMiddleware);
  app.use(express.json({ limit: "512kb" }));
  app.use(firewallInspectionMiddleware);

  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError) {
      res.status(400).json({ error: "Invalid JSON payload" });
      return;
    }
    next(err);
  });

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, firewall: "active" });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(
      express.static(distDir, {
        dotfiles: "deny",
        maxAge: "1h",
        setHeaders(res, filePath) {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          }
        },
      }),
    );
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Fatal server startup error:", err);
  process.exit(1);
});
