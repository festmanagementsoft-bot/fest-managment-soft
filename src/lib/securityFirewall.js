const BLOCKED_PROTOCOLS = new Set(["javascript:", "data:", "vbscript:", "file:", "blob:"]);

const PRIVATE_IP_RE =
  /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|0\.0\.0\.0|\[?::1\]?)$/i;

const RASTER_DATA_URL_RE =
  /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const actionBuckets = new Map();

/**
 * Strips invisible bidi overrides and unsafe ASCII control characters.
 */
export function sanitizeText(value, maxLen = 500, allowNewlines = false) {
  let text = String(value ?? "");
  text = text.replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "");
  text = allowNewlines
    ? text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    : text.replace(/[\x00-\x1F\x7F]/g, " ");
  return text.trim().slice(0, maxLen);
}

/**
 * Validates external attachment/document URLs.
 * Allows only public http:/https: targets and rejects local/metadata hosts & script schemes.
 */
export function safeExternalUrl(rawUrl, maxLen = 500) {
  const cleaned = sanitizeText(rawUrl, maxLen, false);
  if (!cleaned) return "";
  try {
    const parsed = new URL(cleaned);
    const proto = parsed.protocol.toLowerCase();
    if (BLOCKED_PROTOCOLS.has(proto)) return "";
    if (proto !== "https:" && proto !== "http:") return "";
    if (!parsed.hostname || PRIVATE_IP_RE.test(parsed.hostname)) return "";
    return parsed.href.slice(0, maxLen);
  } catch {
    return "";
  }
}

/**
 * Validates institution/festival logo sources.
 * Permits public http(s) URLs or strict raster base64 data URIs (blocks SVG script vectors).
 */
export function safeImageSource(rawUrl, maxLen = 145000) {
  const trimmed = String(rawUrl ?? "").trim().slice(0, maxLen);
  if (!trimmed) return "";
  if (trimmed.toLowerCase().startsWith("data:")) {
    return RASTER_DATA_URL_RE.test(trimmed) ? trimmed : "";
  }
  return safeExternalUrl(trimmed, 500);
}

/**
 * Recursively strips prototype-pollution keys and $-prefixed NoSQL operators before persistence.
 */
export function guardPayloadObject(value, depth = 0) {
  if (depth > 8 || value === null || value === undefined) return value;
  if (typeof value === "string") {
    return value.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "");
  }
  if (typeof value !== "object") return value;
  if (value instanceof Date || typeof value.toDate === "function" || value._methodName) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => guardPayloadObject(item, depth + 1));
  }
  const clean = {};
  for (const [key, val] of Object.entries(value)) {
    if (DANGEROUS_KEYS.has(key) || key.startsWith("$")) continue;
    clean[key] = guardPayloadObject(val, depth + 1);
  }
  return clean;
}

/**
 * Sliding-window client-side action shield to block click-spam and write floods.
 */
export function enforceClientActionQuota(
  actionKey,
  maxActions = 12,
  windowMs = 30000,
) {
  const now = Date.now();
  const timestamps = (actionBuckets.get(actionKey) || []).filter(
    (ts) => now - ts < windowMs,
  );
  if (timestamps.length >= maxActions) {
    actionBuckets.set(actionKey, timestamps);
    throw new Error(
      "Too many rapid requests detected by the security shield. Please wait a few seconds.",
    );
  }
  timestamps.push(now);
  actionBuckets.set(actionKey, timestamps);
}
