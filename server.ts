import { GoogleGenAI, Type } from "@google/genai";
import crypto from "crypto";
import express, { type NextFunction, type Request, type Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";
const GEMINI_MODEL = "gemini-3.5-flash-lite";
const GEMINI_MODEL_LABEL = "Gemini 3.5 Flash-Lite";

interface FirebaseClientConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

const FIREBASE_CFG: FirebaseClientConfig = (() => {
  try {
    const raw = fs.readFileSync(
      path.resolve(__dirname, "firebase-applet-config.json"),
      "utf8",
    );
    return JSON.parse(raw) as FirebaseClientConfig;
  } catch {
    return {};
  }
})();

const PRIMARY_ADMIN_EMAIL = "festmanagementsoft@gmail.com";
const BOOTSTRAP_ADMIN_EMAILS = new Set([
  "festmanagementsoft@gmail.com",
  "hidayathussibiyanmadarasayenmo@gmail.com",
]);

let cachedCerts: { certs: Record<string, string>; expiresAt: number } = {
  certs: {},
  expiresAt: 0,
};

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err || "");
  const statusMatch = raw.match(/\b(400|401|403|404|429|500|503)\b/);
  const statusCode = statusMatch ? Number(statusMatch[1]) : 502;
  const upper = raw.toUpperCase();

  if (
    statusCode === 403 ||
    statusCode === 400 ||
    upper.includes("PERMISSION_DENIED") ||
    upper.includes("API_KEY_INVALID")
  ) {
    return {
      status: statusCode === 400 ? 400 : 403,
      message:
        "Gemini API key could not be verified. Check GEMINI_API_KEY in Settings > Secrets.",
    };
  }
  if (statusCode === 429 || upper.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      message:
        "Gemini quota reached right now. Wait a moment or check your key in Settings > Secrets.",
    };
  }
  if (statusCode === 404 || upper.includes("NOT_FOUND")) {
    return {
      status: 404,
      message: `${GEMINI_MODEL_LABEL} returned model not found.`,
    };
  }
  return {
    status: 502,
    message: "Unable to complete the Gemini request right now.",
  };
}

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < cachedCerts.expiresAt && Object.keys(cachedCerts.certs).length > 0) {
    return cachedCerts.certs;
  }
  const resp = await fetch(
    "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com",
  );
  if (!resp.ok) {
    throw new Error("Unable to fetch authentication certificates");
  }
  const cacheControl = resp.headers.get("cache-control") || "";
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600_000;
  const certs = (await resp.json()) as Record<string, string>;
  cachedCerts = { certs, expiresAt: now + maxAgeMs };
  return certs;
}

function decodeBase64Url(segment: string): Buffer {
  const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
  const pad = normalized.length % 4;
  return Buffer.from(
    pad ? normalized + "=".repeat(4 - pad) : normalized,
    "base64",
  );
}

interface VerifiedGoogleIdentity {
  token: string;
  uid: string;
  email: string;
  name: string;
}

async function verifyVerifiedGoogleToken(
  authHeader: string | undefined,
): Promise<VerifiedGoogleIdentity | null> {
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  const parts = token.split(".");
  if (parts.length !== 3 || !FIREBASE_CFG.projectId) return null;

  try {
    const header = JSON.parse(decodeBase64Url(parts[0]).toString("utf8")) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(decodeBase64Url(parts[1]).toString("utf8")) as {
      iss?: string;
      aud?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      name?: string;
      email_verified?: boolean;
      firebase?: {
        sign_in_provider?: string;
      };
    };

    if (header.alg !== "RS256" || !header.kid) return null;
    const certs = await getFirebasePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify("RSA-SHA256");
    verifier.update(`${parts[0]}.${parts[1]}`);
    const signatureOk = verifier.verify(cert, decodeBase64Url(parts[2]));
    if (!signatureOk) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    if (
      payload.aud !== FIREBASE_CFG.projectId ||
      payload.iss !== `https://securetoken.google.com/${FIREBASE_CFG.projectId}` ||
      !payload.sub ||
      !payload.exp ||
      payload.exp <= nowSec ||
      (payload.iat && payload.iat > nowSec + 300) ||
      payload.email_verified !== true ||
      payload.firebase?.sign_in_provider !== "google.com"
    ) {
      return null;
    }

    const email = String(payload.email || "").trim().toLowerCase();
    if (!email) return null;

    return {
      token,
      uid: payload.sub,
      email,
      name: String(payload.name || "").trim().slice(0, 120),
    };
  } catch {
    return null;
  }
}

async function verifyFirebaseAdminBearer(
  authHeader: string | undefined,
): Promise<{ uid: string; email: string } | null> {
  const verified = await verifyVerifiedGoogleToken(authHeader);
  if (!verified || !FIREBASE_CFG.projectId) return null;

  if (BOOTSTRAP_ADMIN_EMAILS.has(verified.email)) {
    return { uid: verified.uid, email: verified.email };
  }

  try {
    const dbId = FIREBASE_CFG.firestoreDatabaseId || "(default)";
    const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      FIREBASE_CFG.projectId,
    )}/databases/${encodeURIComponent(dbId)}/documents/admins/${encodeURIComponent(
      verified.uid,
    )}`;
    const adminCheck = await fetch(docUrl, {
      headers: { Authorization: `Bearer ${verified.token}` },
    });
    if (!adminCheck.ok) return null;
    return { uid: verified.uid, email: verified.email };
  } catch {
    return null;
  }
}

function isSafePublicHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === "localhost" ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      host === "::1" ||
      host.startsWith("127.") ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host.startsWith("fc") ||
      host.startsWith("fd") ||
      host.startsWith("fe80")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function sanitizePlainLine(raw: unknown, maxLen: number): string {
  return String(raw || "")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, " ")
    .replace(/\r?\n/g, " ")
    .trim()
    .slice(0, maxLen);
}

function redactSensitiveText(raw: string): string {
  return String(raw || "")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted-email]")
    .replace(/\b(?:\+?\d[\s-]?){8,14}\d\b/g, "[redacted-phone]")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .trim()
    .slice(0, 1200);
}

// =====================================================
// SECURITY TELEMETRY & ATTACK REPORTING (IN-MEMORY)
// =====================================================
type SecurityCategory =
  | "probe_attempt"
  | "malicious_payload"
  | "rate_limit"
  | "auth_failure"
  | "method_blocked"
  | "malformed_request";

type SecuritySeverity = "high" | "medium" | "low";

interface SecurityEvent {
  id: string;
  timestamp: string;
  category: SecurityCategory;
  severity: SecuritySeverity;
  method: string;
  path: string;
  maskedIp: string;
  reason: string;
  statusCode: number;
}

const MAX_SECURITY_EVENTS = 150;
const securityEvents: SecurityEvent[] = [];
const securityCounts: Record<SecurityCategory, number> = {
  probe_attempt: 0,
  malicious_payload: 0,
  rate_limit: 0,
  auth_failure: 0,
  method_blocked: 0,
  malformed_request: 0,
};
let totalBlockedCount = 0;
let lastAttackAt: string | null = null;

function maskClientIp(rawIp: string): string {
  const cleaned = String(rawIp || "unknown").replace(/^::ffff:/, "");
  if (cleaned.includes(".")) {
    const parts = cleaned.split(".");
    if (parts.length === 4) {
      return `${parts[0]}.${parts[1]}.${parts[2]}.***`;
    }
  }
  if (cleaned.includes(":")) {
    const parts = cleaned.split(":").filter(Boolean);
    return `${parts.slice(0, 2).join(":")}:****`;
  }
  return "masked";
}

function recordSecurityEvent(params: {
  req: Request;
  category: SecurityCategory;
  severity: SecuritySeverity;
  reason: string;
  statusCode: number;
}) {
  const timestamp = new Date().toISOString();
  const safePath = String(params.req.originalUrl || params.req.url || "/")
    .split("?")[0]
    .replace(/[\x00-\x1F\x7F]/g, "")
    .slice(0, 140);

  const event: SecurityEvent = {
    id: `${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
    timestamp,
    category: params.category,
    severity: params.severity,
    method: String(params.req.method || "GET").toUpperCase().slice(0, 12),
    path: safePath || "/",
    maskedIp: maskClientIp(getClientIp(params.req)),
    reason: params.reason.slice(0, 140),
    statusCode: params.statusCode,
  };

  securityEvents.unshift(event);
  if (securityEvents.length > MAX_SECURITY_EVENTS) {
    securityEvents.length = MAX_SECURITY_EVENTS;
  }
  securityCounts[params.category] += 1;
  totalBlockedCount += 1;
  lastAttackAt = timestamp;
}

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
    req.path.startsWith("/authorized-by-me") ||
    req.path.startsWith("/api/")
  ) {
    res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
    res.setHeader("Cache-Control", "no-store");
  }
  res.setHeader(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com https://accounts.google.com https://www.gstatic.com https://cdnjs.cloudflare.com https://cdn.jsdelivr.net",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' data: https://fonts.gstatic.com",
      "img-src 'self' data: blob: https:",
      `connect-src 'self' ${!isProduction ? "ws://localhost:* " : ""}https://*.googleapis.com https://apis.google.com https://*.gstatic.com https://www.gstatic.com https://*.firebaseio.com https://*.firebaseapp.com https://*.web.app wss://*.firebaseio.com https://accounts.google.com https://cdnjs.cloudflare.com https://cdn.jsdelivr.net`,
      "frame-src 'self' https://*.firebaseapp.com https://*.web.app https://accounts.google.com",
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
    recordSecurityEvent({
      req,
      category: "method_blocked",
      severity: "medium",
      reason: `Blocked disallowed HTTP method (${req.method})`,
      statusCode: 405,
    });
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const rawUrl = req.originalUrl || req.url || "/";
  if (rawUrl.length > 2048) {
    recordSecurityEvent({
      req,
      category: "malformed_request",
      severity: "medium",
      reason: "Oversized request URI (>2048 bytes)",
      statusCode: 414,
    });
    res.status(414).json({ error: "Request URI too long" });
    return;
  }

  let decodedUrl = rawUrl;
  try {
    decodedUrl = decodeURIComponent(rawUrl);
  } catch {
    recordSecurityEvent({
      req,
      category: "malformed_request",
      severity: "low",
      reason: "Malformed URL encoding",
      statusCode: 400,
    });
    res.status(400).json({ error: "Malformed request URI" });
    return;
  }

  const lowerPath = decodedUrl.split("?")[0].toLowerCase();
  const isViteDevConfigImport =
    !isProduction &&
    lowerPath === "/firebase-applet-config.json" &&
    Object.prototype.hasOwnProperty.call(req.query, "import");
  if (
    lowerPath.includes("..") ||
    decodedUrl.includes("\0") ||
    (!isViteDevConfigImport &&
      BLOCKED_PROBE_PATHS.some(
        (p) => lowerPath === p || lowerPath.startsWith(`${p}/`),
      ))
  ) {
    recordSecurityEvent({
      req,
      category: "probe_attempt",
      severity: "high",
      reason: `Blocked restricted path probe (${lowerPath.slice(0, 60)})`,
      statusCode: 403,
    });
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
    recordSecurityEvent({
      req,
      category: "rate_limit",
      severity: "medium",
      reason: `Exceeded ${isApi ? "API (120/min)" : "Web (360/min)"} rate limit`,
      statusCode: 429,
    });
    res.setHeader("Retry-After", String(limitCheck.retryAfterSec));
    res.status(429).json({ error: "Too many requests" });
    return;
  }

  if (
    hasMaliciousPayload(req.query) ||
    hasMaliciousPayload(req.body) ||
    ATTACK_SIGNATURE_RE.test(decodedUrl)
  ) {
    recordSecurityEvent({
      req,
      category: "malicious_payload",
      severity: "high",
      reason: "Blocked XSS / SQLi / prototype-pollution payload signature",
      statusCode: 403,
    });
    res.status(403).json({ error: "Blocked by application firewall" });
    return;
  }

  next();
}

// =====================================================
// DETERMINISTIC SCORING ENGINE VERIFICATION (ZERO-PII)
// =====================================================
function roundTwo(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function computeDeterministicAudit(params: {
  maxMarks: number;
  programType: string;
  entries: Array<{
    slotCode: string;
    score: number;
    manualGrade?: string;
    memberCount?: number;
  }>;
}) {
  const safeMax = Math.max(1, Math.min(100, Number(params.maxMarks || 100)));
  const isGroup = params.programType === "group";
  const normalized = params.entries.map((entry, idx) => {
    const raw = Number(entry.score || 0);
    const outOfRange = Number.isNaN(raw) || raw < 0 || raw > safeMax;
    const clamped = Number.isNaN(raw) ? 0 : Math.max(0, Math.min(safeMax, raw));
    const slotCode = String(entry.slotCode || `Slot-${idx + 1}`)
      .replace(/[^a-zA-Z0-9_-]/g, "")
      .slice(0, 12) || `Slot-${idx + 1}`;
    const memberCount = Math.max(1, Math.min(40, Number(entry.memberCount || 1)));
    return {
      slotCode,
      score: clamped,
      outOfRange,
      manualGrade: String(entry.manualGrade || "").slice(0, 6),
      memberCount,
    };
  });

  const sorted = [...normalized].sort((a, b) => b.score - a.score);
  let currentRank = 0;
  let lastScore: number | null = null;

  const computed = sorted.map((entry) => {
    if (entry.score <= 0) {
      return {
        ...entry,
        rank: 0,
        grade: entry.manualGrade || "None",
        points: 0,
        dividedIndividualPoints: 0,
      };
    }
    if (lastScore === null || entry.score < lastScore) {
      currentRank += 1;
      lastScore = entry.score;
    }
    const pct = (entry.score / safeMax) * 100;
    const autoGrade =
      pct >= 90 ? "A+" : pct >= 80 ? "A" : pct >= 70 ? "B" : pct >= 60 ? "C" : "None";
    const grade = entry.manualGrade || autoGrade;
    const rank = currentRank <= 3 ? currentRank : 0;
    const points = rank === 1 ? 10 : rank === 2 ? 7 : rank === 3 ? 4 : 0;
    const dividedIndividualPoints = isGroup
      ? roundTwo(points / entry.memberCount)
      : points;

    return {
      ...entry,
      rank,
      grade,
      points,
      dividedIndividualPoints,
    };
  });

  // Detect ties among ranked placements (1st/2nd/3rd)
  const scoreBuckets = new Map<number, string[]>();
  computed.forEach((c) => {
    if (c.score > 0 && c.rank >= 1 && c.rank <= 3) {
      const list = scoreBuckets.get(c.score) || [];
      list.push(c.slotCode);
      scoreBuckets.set(c.score, list);
    }
  });
  const tieGroups = Array.from(scoreBuckets.entries())
    .filter(([, codes]) => codes.length > 1)
    .map(([score, codes]) => ({ score, slots: codes }));

  const outOfRangeSlots = computed
    .filter((c) => c.outOfRange)
    .map((c) => c.slotCode);
  const scoredEntries = computed.filter((c) => c.score > 0);
  const avgScore =
    scoredEntries.length > 0
      ? roundTwo(
          scoredEntries.reduce((s, e) => s + e.score, 0) / scoredEntries.length,
        )
      : 0;

  return {
    maxMarks: safeMax,
    programType: isGroup ? "group" : params.programType,
    totalEntries: computed.length,
    scoredCount: scoredEntries.length,
    averageScore: avgScore,
    tieGroups,
    outOfRangeSlots,
    rankedSlots: computed.map((c) => ({
      slotCode: c.slotCode,
      score: c.score,
      rank: c.rank,
      grade: c.grade,
      points: c.points,
      dividedIndividualPoints: c.dividedIndividualPoints,
    })),
  };
}

async function startServer() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  app.use(firewallHeadersMiddleware);
  app.use(express.json({ limit: "512kb" }));
  app.use(firewallInspectionMiddleware);

  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError) {
      recordSecurityEvent({
        req,
        category: "malformed_request",
        severity: "low",
        reason: "Malformed JSON body rejected",
        statusCode: 400,
      });
      res.status(400).json({ error: "Invalid JSON payload" });
      return;
    }
    next(err);
  });

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, firewall: "active", aiModel: GEMINI_MODEL });
  });

  // =====================================================
  // AUTOMATIC ADMIN ACCESS REQUEST EMAIL DISPATCH
  // =====================================================
  app.post("/api/admin-requests/notify", async (req, res) => {
    const applicant = await verifyVerifiedGoogleToken(req.headers.authorization);
    if (!applicant) {
      recordSecurityEvent({
        req,
        category: "auth_failure",
        severity: "medium",
        reason: "Unauthorized or non-Google admin request notification attempt",
        statusCode: 401,
      });
      res.status(401).json({
        error: "Verified Google Sign-In is required to submit an admin request.",
      });
      return;
    }

    const notifyRate = checkRateLimit(`admin_req_notify:${applicant.uid}`, 4, 300_000);
    if (!notifyRate.allowed) {
      res.setHeader("Retry-After", String(notifyRate.retryAfterSec));
      res.status(429).json({
        error: "Please wait a few minutes before sending another email notification.",
      });
      return;
    }

    const body = (req.body || {}) as {
      message?: unknown;
      festivalTitle?: unknown;
      instituteName?: unknown;
    };
    const applicantNote = String(body.message || "")
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
      .trim()
      .slice(0, 500);
    const cleanFestivalTitle =
      sanitizePlainLine(body.festivalTitle, 120) || "Fest Management Soft";
    const cleanInstituteName =
      sanitizePlainLine(body.instituteName, 120) || "Festival Portal";

    const subject = `Admin Access Request: ${applicant.name || applicant.email} — ${cleanFestivalTitle}`;
    const emailBody = [
      `New Admin Access Request submitted via verified Google Sign-In`,
      ``,
      `Organization: ${cleanInstituteName}`,
      `Festival: ${cleanFestivalTitle}`,
      `Applicant Name: ${applicant.name || "Google User"}`,
      `Google Email: ${applicant.email}`,
      `Firebase UID: ${applicant.uid}`,
      `Message: ${applicantNote || "(Automatic request sent on Google sign-in)"}`,
      ``,
      `Review this request inside Website Admin Panel -> Admin Access.`,
    ].join("\n");

    const resendKey = (process.env.RESEND_API_KEY || "").trim();
    const resendFrom =
      sanitizePlainLine(process.env.RESEND_FROM_EMAIL, 120) ||
      "Fest Management Soft <onboarding@resend.dev>";
    const webhookUrl = (process.env.ADMIN_EMAIL_WEBHOOK_URL || "").trim();

    if (resendKey) {
      try {
        const resendResp = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: resendFrom,
            to: [PRIMARY_ADMIN_EMAIL],
            subject,
            text: emailBody,
          }),
        });
        if (resendResp.ok) {
          res.json({
            ok: true,
            savedToAdminPanel: true,
            emailSent: true,
            deliveryChannel: "resend",
            recipient: PRIMARY_ADMIN_EMAIL,
          });
          return;
        }
      } catch {
        // Fall through cleanly to webhook/response fallback
      }
    }

    if (webhookUrl && isSafePublicHttpsUrl(webhookUrl)) {
      try {
        const hookResp = await fetch(webhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            recipient: PRIMARY_ADMIN_EMAIL,
            applicantUid: applicant.uid,
            applicantEmail: applicant.email,
            applicantName: applicant.name || "Google User",
            festivalTitle: cleanFestivalTitle,
            instituteName: cleanInstituteName,
            message: applicantNote || "Requesting admin panel access.",
            submittedAt: new Date().toISOString(),
          }),
        });
        if (hookResp.ok) {
          res.json({
            ok: true,
            savedToAdminPanel: true,
            emailSent: true,
            deliveryChannel: "webhook",
            recipient: PRIMARY_ADMIN_EMAIL,
          });
          return;
        }
      } catch {
        // Fall through cleanly
      }
    }

    res.json({
      ok: true,
      savedToAdminPanel: true,
      emailSent: false,
      deliveryChannel: "admin_panel",
      recipient: PRIMARY_ADMIN_EMAIL,
    });
  });

  // =====================================================
  // ADMIN SECURITY MONITOR ENDPOINTS
  // =====================================================
  app.get("/api/security/events", async (req, res) => {
    const admin = await verifyFirebaseAdminBearer(req.headers.authorization);
    if (!admin) {
      recordSecurityEvent({
        req,
        category: "auth_failure",
        severity: "medium",
        reason: "Unauthorized access attempt to security monitor",
        statusCode: 401,
      });
      res.status(401).json({ error: "Admin authentication required" });
      return;
    }

    const recentHighCount = securityEvents.filter(
      (ev) => ev.severity === "high",
    ).length;

    res.json({
      totalBlocked: totalBlockedCount,
      lastAttackAt,
      recentHighCount,
      counts: { ...securityCounts },
      events: securityEvents.slice(0, 80),
    });
  });

  app.post("/api/security/clear", async (req, res) => {
    const admin = await verifyFirebaseAdminBearer(req.headers.authorization);
    if (!admin) {
      recordSecurityEvent({
        req,
        category: "auth_failure",
        severity: "medium",
        reason: "Unauthorized attempt to clear security monitor",
        statusCode: 401,
      });
      res.status(401).json({ error: "Admin authentication required" });
      return;
    }

    securityEvents.length = 0;
    (Object.keys(securityCounts) as SecurityCategory[]).forEach((k) => {
      securityCounts[k] = 0;
    });
    totalBlockedCount = 0;
    lastAttackAt = null;
    res.json({ ok: true });
  });

  // =====================================================
  // GEMINI FLASH-LITE STATELESS ENDPOINTS (ZERO PII SENT)
  // =====================================================
  app.get("/api/ai/status", async (req, res) => {
    const admin = await verifyFirebaseAdminBearer(req.headers.authorization);
    if (!admin) {
      recordSecurityEvent({
        req,
        category: "auth_failure",
        severity: "medium",
        reason: "Unauthorized request to AI status endpoint",
        statusCode: 401,
      });
      res.status(401).json({ error: "Admin authentication required" });
      return;
    }
    res.json({
      configured: Boolean((process.env.GEMINI_API_KEY || "").trim()),
      model: GEMINI_MODEL,
      modelLabel: GEMINI_MODEL_LABEL,
      stateless: true,
      zeroPiiSent: true,
    });
  });

  app.post("/api/ai/assist", async (req, res) => {
    const admin = await verifyFirebaseAdminBearer(req.headers.authorization);
    if (!admin) {
      recordSecurityEvent({
        req,
        category: "auth_failure",
        severity: "medium",
        reason: "Unauthorized request to AI drafting endpoint",
        statusCode: 401,
      });
      res.status(401).json({ error: "Admin authentication required" });
      return;
    }

    const aiRate = checkRateLimit(`ai:${admin.uid}`, 20, 60_000);
    if (!aiRate.allowed) {
      recordSecurityEvent({
        req,
        category: "rate_limit",
        severity: "low",
        reason: "Admin AI assist rate limit reached",
        statusCode: 429,
      });
      res.setHeader("Retry-After", String(aiRate.retryAfterSec));
      res.status(429).json({ error: "Too many AI requests. Please wait a moment." });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          "Gemini API key is not configured yet. Set GEMINI_API_KEY in Settings > Secrets, or switch to Local Only mode.",
      });
      return;
    }

    const body = (req.body || {}) as { prompt?: unknown; edition?: unknown };
    const cleanPrompt = redactSensitiveText(
      typeof body.prompt === "string" ? body.prompt : "",
    );
    if (cleanPrompt.length < 3) {
      res.status(400).json({ error: "Prompt must be at least 3 characters." });
      return;
    }

    const edition =
      body.edition === "prathibothsava" ? "prathibothsava" : "jashne_rabeeh";
    const editionRules =
      edition === "prathibothsava"
        ? "Prathibothsava edition (Boys-only festival; Stage events -> Star of the Fest, Off Stage events -> Pen of the Fest; one-day timed multi-stage schedule with Break Time and overlapping stage slots)."
        : "Jashne Rabeeh edition (Boys & Girls wings; Star of the Fest = Boys leader, Pen of the Fest = Girls leader; Madrasa date DD/MM/YYYY with Off-Stage between classes and sequential 1st/2nd/3rd stage order without fixed clock times).";

    try {
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: cleanPrompt,
        config: {
          systemInstruction: [
            "You are a concise, committee-focused festival assistant.",
            editionRules,
            "Official scoring rules: Individual & Group 1st=10, 2nd=7, 3rd=4; 0 grade bonus points; Group points divide equally among members for Star & Pen awards; ties break by highest total raw marks else Tie.",
            "Keep replies clear, respectful, under 220 words, and ready to copy or publish. Never invent participant names or private records.",
          ].join(" "),
        },
      });

      const reply = String(response.text || "").trim();
      if (!reply) {
        res.status(502).json({ error: "Empty response received from Gemini." });
        return;
      }

      res.json({
        reply,
        model: GEMINI_MODEL,
        modelLabel: GEMINI_MODEL_LABEL,
        redactedInput: cleanPrompt !== String(body.prompt || "").trim(),
        zeroPiiSent: true,
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post("/api/ai/calculate", async (req, res) => {
    const admin = await verifyFirebaseAdminBearer(req.headers.authorization);
    if (!admin) {
      recordSecurityEvent({
        req,
        category: "auth_failure",
        severity: "medium",
        reason: "Unauthorized request to AI calculation audit endpoint",
        statusCode: 401,
      });
      res.status(401).json({ error: "Admin authentication required" });
      return;
    }

    const aiRate = checkRateLimit(`ai_calc:${admin.uid}`, 20, 60_000);
    if (!aiRate.allowed) {
      res.setHeader("Retry-After", String(aiRate.retryAfterSec));
      res.status(429).json({ error: "Too many AI calculation checks. Please wait a moment." });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          "Gemini API key is not configured yet. Add GEMINI_API_KEY in Settings > Secrets to run AI calculation verification.",
      });
      return;
    }

    const body = (req.body || {}) as {
      mode?: unknown;
      edition?: unknown;
      maxMarks?: unknown;
      programType?: unknown;
      stageZone?: unknown;
      entries?: unknown;
      standingsSummary?: unknown;
    };

    const mode = body.mode === "results_audit" ? "results_audit" : "program_marks";
    const edition =
      body.edition === "prathibothsava" ? "prathibothsava" : "jashne_rabeeh";

    if (mode === "program_marks") {
      const rawEntries = Array.isArray(body.entries) ? body.entries.slice(0, 80) : [];
      if (rawEntries.length === 0) {
        res.status(400).json({ error: "At least one entry slot is required to verify calculations." });
        return;
      }

      const cleanEntries = rawEntries.map((item, idx) => {
        const rec = (item || {}) as Record<string, unknown>;
        return {
          slotCode: String(rec.slotCode || `Slot-${idx + 1}`),
          score: Number(rec.score ?? 0),
          manualGrade: typeof rec.manualGrade === "string" ? rec.manualGrade : "",
          memberCount: Number(rec.memberCount ?? 1),
        };
      });

      const metrics = computeDeterministicAudit({
        maxMarks: Number(body.maxMarks ?? 100),
        programType: typeof body.programType === "string" ? body.programType : "individual",
        entries: cleanEntries,
      });

      const anonymizedPrompt = [
        `Festival Edition: ${edition}`,
        `Scoring Mode: ${metrics.programType} (${body.stageZone === "Off Stage" ? "Off Stage" : "Stage"})`,
        `Max Marks: ${metrics.maxMarks}`,
        `Entries Scored: ${metrics.scoredCount}/${metrics.totalEntries}, Average Score: ${metrics.averageScore}`,
        `Tie Groups: ${JSON.stringify(metrics.tieGroups)}`,
        `Out of Range Slots: ${JSON.stringify(metrics.outOfRangeSlots)}`,
        `Anonymized Ranked Slots: ${JSON.stringify(metrics.rankedSlots.slice(0, 20))}`,
        "Review these anonymized marks under the 10/7/4 (0 grade bonus, group points divided by memberCount) rubric. Highlight any score ties, narrow margins (<= 1 mark), grade threshold boundaries (60/70/80/90%), or readiness to publish.",
      ].join("\n");

      try {
        const response = await ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: anonymizedPrompt,
          config: {
            systemInstruction:
              "You are a precision festival scoring auditor. Analyze only anonymized slot codes and numeric marks. Never invent personal names. Keep findings factual, short, and actionable.",
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                summary: { type: Type.STRING },
                anomalies: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                tieAnalysis: { type: Type.STRING },
                recommendations: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: ["summary", "anomalies", "tieAnalysis", "recommendations"],
            },
          },
        });

        const parsed = JSON.parse((response.text || "{}").trim()) as {
          summary?: string;
          anomalies?: string[];
          tieAnalysis?: string;
          recommendations?: string[];
        };

        res.json({
          mode,
          metrics,
          aiInsights: {
            summary: String(parsed.summary || "Calculation check complete."),
            anomalies: Array.isArray(parsed.anomalies) ? parsed.anomalies : [],
            tieAnalysis: String(parsed.tieAnalysis || "No tie conflicts flagged."),
            recommendations: Array.isArray(parsed.recommendations)
              ? parsed.recommendations
              : [],
          },
          model: GEMINI_MODEL,
          modelLabel: GEMINI_MODEL_LABEL,
          zeroPiiSent: true,
        });
      } catch (err) {
        const mapped = mapGeminiError(err);
        res.status(mapped.status).json({ error: mapped.message });
      }
      return;
    }

    // Mode: results_audit (anonymized festival standings & Star/Pen check)
    const summaryObj = (body.standingsSummary || {}) as {
      publishedCount?: unknown;
      draftCount?: unknown;
      totalPrograms?: unknown;
      teamTotals?: Array<Record<string, unknown>>;
      starStatus?: Record<string, unknown>;
      penStatus?: Record<string, unknown>;
    };

    const sanitizedTeams = (Array.isArray(summaryObj.teamTotals)
      ? summaryObj.teamTotals
      : []
    )
      .slice(0, 20)
      .map((t, idx) => ({
        teamSlot: `Team-${idx + 1}`,
        totalPoints: Number(t.totalPoints ?? 0),
        firsts: Number(t.firsts ?? 0),
        seconds: Number(t.seconds ?? 0),
        thirds: Number(t.thirds ?? 0),
      }));

    const auditPayload = {
      edition,
      publishedCount: Number(summaryObj.publishedCount ?? 0),
      draftCount: Number(summaryObj.draftCount ?? 0),
      totalPrograms: Number(summaryObj.totalPrograms ?? 0),
      teamStandings: sanitizedTeams,
      starStatus: {
        isTie: Boolean(summaryObj.starStatus?.isTie),
        tieResolvedByRawMarks: Boolean(summaryObj.starStatus?.tieResolvedByRawMarks),
        topPoints: Number(summaryObj.starStatus?.topPoints ?? 0),
        runnerUpPoints: Number(summaryObj.starStatus?.runnerUpPoints ?? 0),
        topRawMarks: Number(summaryObj.starStatus?.topRawMarks ?? 0),
      },
      penStatus: {
        isTie: Boolean(summaryObj.penStatus?.isTie),
        tieResolvedByRawMarks: Boolean(summaryObj.penStatus?.tieResolvedByRawMarks),
        topPoints: Number(summaryObj.penStatus?.topPoints ?? 0),
        runnerUpPoints: Number(summaryObj.penStatus?.runnerUpPoints ?? 0),
        topRawMarks: Number(summaryObj.penStatus?.topRawMarks ?? 0),
      },
    };

    try {
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Audit these anonymized festival standings and champion margins:\n${JSON.stringify(auditPayload)}`,
        config: {
          systemInstruction:
            "You are a festival results controller auditing anonymized team totals, Star/Pen champion point margins, tie-breaker status, and draft-vs-published completion. Never invent names. Give crisp, factual guidance.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              anomalies: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              tieAnalysis: { type: Type.STRING },
              recommendations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ["summary", "anomalies", "tieAnalysis", "recommendations"],
          },
        },
      });

      const parsed = JSON.parse((response.text || "{}").trim()) as {
        summary?: string;
        anomalies?: string[];
        tieAnalysis?: string;
        recommendations?: string[];
      };

      res.json({
        mode,
        aiInsights: {
          summary: String(parsed.summary || "Results audit complete."),
          anomalies: Array.isArray(parsed.anomalies) ? parsed.anomalies : [],
          tieAnalysis: String(parsed.tieAnalysis || "Standings verified."),
          recommendations: Array.isArray(parsed.recommendations)
            ? parsed.recommendations
            : [],
        },
        model: GEMINI_MODEL,
        modelLabel: GEMINI_MODEL_LABEL,
        zeroPiiSent: true,
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  const meladDir = isProduction
    ? path.resolve(__dirname, "dist", "melad")
    : path.resolve(__dirname, "public", "melad");

  const RESERVED_FEST_SLUGS = new Set([
    "admin",
    "login",
    "super-admin",
    "pages",
    "js",
    "css",
    "assets",
    "images",
    "api",
    "results",
    "schedule",
    "announcements",
    "live-display",
    "team-point-poster",
    "certificate-studio",
    "leader-portal",
    "judge-portal",
    "finance-access",
    "melad",
    "src",
    "node_modules",
  ]);

  const meladRedirects: Array<[string | RegExp, string]> = [
    ["/pages/login.html", "/admin"],
    ["/pages/login", "/admin"],
    ["/login", "/admin"],
    ["/authorized-by-me/pages/admin", "/admin"],
    [/^\/admin\/.+/, "/pages/admin-dashboard.html"],
    ["/super-admin", "/pages/super-admin.html"],
    ["/results", "/pages/public-results.html?id=hidayathussibiyan"],
    ["/schedule", "/pages/public-results-hub.html?id=hidayathussibiyan"],
    ["/announcements", "/pages/public-results-hub.html?id=hidayathussibiyan"],
    ["/live-display", "/pages/live-display.html?id=hidayathussibiyan"],
    ["/team-point-poster", "/pages/team-point-poster.html?id=hidayathussibiyan"],
    ["/certificate-studio", "/pages/certificate-generator.html"],
    ["/leader-portal", "/pages/leader-portal.html"],
    ["/judge-portal", "/pages/judge-portal.html"],
    ["/finance-access", "/pages/finance-access.html"],
    ["/melad", "/"],
    ["/melad/", "/"],
  ];

  for (const [routePattern, destination] of meladRedirects) {
    app.get(routePattern, (_req, res) => {
      res.redirect(destination);
    });
  }

  app.get(["/", "/index.html"], (_req, res) => {
    res.sendFile(path.join(meladDir, "index.html"));
  });

  app.get("/admin", (_req, res) => {
    res.sendFile(path.join(meladDir, "pages", "admin-login.html"));
  });

  const staticCacheHeaders = (res: Response, filePath: string) => {
    const base = path.basename(filePath);
    if (base === "sw-app.js") {
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    } else if (/\.(?:js|css|html)$/i.test(base)) {
      res.setHeader("Cache-Control", "no-cache");
    }
  };

  app.use(
    express.static(meladDir, {
      dotfiles: "deny",
      index: ["index.html"],
      maxAge: isProduction ? "1h" : 0,
      setHeaders: staticCacheHeaders,
    }),
  );

  app.use(
    "/melad",
    express.static(meladDir, {
      dotfiles: "deny",
      index: ["index.html"],
      maxAge: isProduction ? "1h" : 0,
      setHeaders: staticCacheHeaders,
    }),
  );

  app.get(/^\/([a-zA-Z0-9][a-zA-Z0-9_-]{0,63})$/, (req, res, next) => {
    const slug = String(req.params[0] || "").toLowerCase();
    if (!slug || RESERVED_FEST_SLUGS.has(slug)) {
      next();
      return;
    }
    res.sendFile(path.join(meladDir, "pages", "public-results-hub.html"));
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: "custom",
    });
    app.use(vite.middlewares);
    app.use((_req, res) => {
      res.status(404).sendFile(path.join(meladDir, "404.html"));
    });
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
    app.use((_req, res) => {
      res.status(404).sendFile(path.join(meladDir, "404.html"));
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
