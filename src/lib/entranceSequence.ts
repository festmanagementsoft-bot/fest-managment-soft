export type EntrancePhase = "assemble" | "tear" | "done";
export type AdminLoginLoadingMode = "auto" | "on" | "off";

export const ADMIN_LOGIN_PATH = "/authorized-by-me/pages/admin";
export const ADMIN_LOGIN_LOADING_MODE_KEY = "fms_admin_login_loading_mode";
export const LOADING_EFFECT_CACHE_KEY = "fms_loading_effect_cache";
export const LOADING_EFFECT_CHANGE_EVENT = "fms-loading-effect-change";
export const LOADING_EFFECT_REPLAY_EVENT = "fms-loading-effect-replay";

export const ENTRANCE_TIMING = {
  assembleMs: 3600,
  tearMs: 950,
} as const;

export const ENTRANCE_TOTAL_MS =
  ENTRANCE_TIMING.assembleMs + ENTRANCE_TIMING.tearMs;

export interface LoadingEffectConfig {
  enabled: boolean;
  showOnAdminLogin: boolean;
  blurPx: number;
  assembleMs: number;
}

export const DEFAULT_LOADING_EFFECT_CONFIG: LoadingEffectConfig = {
  enabled: false,
  showOnAdminLogin: false,
  blurPx: 42,
  assembleMs: ENTRANCE_TIMING.assembleMs,
};

export function normalizeLoadingEffectConfig(raw: any = null): LoadingEffectConfig {
  const source = raw && typeof raw === "object" ? raw : {};
  const enabled =
    source.loadingEffectEnabled !== undefined
      ? Boolean(source.loadingEffectEnabled)
      : source.enabled !== undefined
        ? Boolean(source.enabled)
        : DEFAULT_LOADING_EFFECT_CONFIG.enabled;
  const showOnAdminLogin =
    source.loadingEffectOnAdminLogin !== undefined
      ? Boolean(source.loadingEffectOnAdminLogin)
      : source.showOnAdminLogin !== undefined
        ? Boolean(source.showOnAdminLogin)
        : DEFAULT_LOADING_EFFECT_CONFIG.showOnAdminLogin;
  const rawBlur = Number(
    source.loadingEffectBlur ?? source.blurPx ?? DEFAULT_LOADING_EFFECT_CONFIG.blurPx,
  );
  const blurPx = Number.isFinite(rawBlur)
    ? Math.max(0, Math.min(64, Math.round(rawBlur)))
    : DEFAULT_LOADING_EFFECT_CONFIG.blurPx;
  const rawDuration = Number(
    source.loadingEffectDurationMs ??
      source.assembleMs ??
      DEFAULT_LOADING_EFFECT_CONFIG.assembleMs,
  );
  const assembleMs = Number.isFinite(rawDuration)
    ? Math.max(1000, Math.min(6000, Math.round(rawDuration)))
    : DEFAULT_LOADING_EFFECT_CONFIG.assembleMs;

  return {
    enabled,
    showOnAdminLogin,
    blurPx,
    assembleMs,
  };
}

export function normalizeAdminLoginLoadingMode(raw: unknown): AdminLoginLoadingMode {
  if (raw === "on" || raw === "off" || raw === "auto") return raw;
  return "auto";
}

export function isAdminLoginRoute(pathname = ""): boolean {
  return String(pathname || "").startsWith(ADMIN_LOGIN_PATH);
}

export function shouldShowLoadingEffect({
  pathname = "/",
  search = "",
  reducedMotion = false,
  config = DEFAULT_LOADING_EFFECT_CONFIG,
  localAdminLoginMode = "auto",
}: {
  pathname?: string;
  search?: string;
  reducedMotion?: boolean;
  config?: Partial<LoadingEffectConfig> | null;
  localAdminLoginMode?: AdminLoginLoadingMode;
} = {}): boolean {
  if (reducedMotion) return false;
  const params = new URLSearchParams(String(search || ""));
  if (params.get("nointro") === "1") return false;

  const normalized = normalizeLoadingEffectConfig(config);
  const mode = normalizeAdminLoginLoadingMode(localAdminLoginMode);

  if (isAdminLoginRoute(pathname)) {
    if (mode === "off") return false;
    if (mode === "on") return true;
    return normalized.enabled && normalized.showOnAdminLogin;
  }

  return normalized.enabled;
}

export function readAdminLoginLoadingMode(): AdminLoginLoadingMode {
  if (typeof window === "undefined") return "auto";
  try {
    return normalizeAdminLoginLoadingMode(
      window.localStorage?.getItem(ADMIN_LOGIN_LOADING_MODE_KEY),
    );
  } catch {
    return "auto";
  }
}

export function writeAdminLoginLoadingMode(mode: AdminLoginLoadingMode): AdminLoginLoadingMode {
  const clean = normalizeAdminLoginLoadingMode(mode);
  if (typeof window !== "undefined") {
    try {
      window.localStorage?.setItem(ADMIN_LOGIN_LOADING_MODE_KEY, clean);
    } catch {
      // Ignore private-mode storage errors
    }
    window.dispatchEvent(
      new CustomEvent(LOADING_EFFECT_CHANGE_EVENT, { detail: { mode: clean } }),
    );
  }
  return clean;
}

export function readCachedLoadingEffectConfig(): LoadingEffectConfig {
  if (typeof window === "undefined") return { ...DEFAULT_LOADING_EFFECT_CONFIG };
  try {
    const raw = window.localStorage?.getItem(LOADING_EFFECT_CACHE_KEY);
    if (!raw) return { ...DEFAULT_LOADING_EFFECT_CONFIG };
    return normalizeLoadingEffectConfig(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_LOADING_EFFECT_CONFIG };
  }
}

export function writeCachedLoadingEffectConfig(raw: any): LoadingEffectConfig {
  const clean = normalizeLoadingEffectConfig(raw);
  if (typeof window !== "undefined") {
    try {
      window.localStorage?.setItem(LOADING_EFFECT_CACHE_KEY, JSON.stringify(clean));
    } catch {
      // Ignore storage errors
    }
  }
  return clean;
}

export function dispatchLoadingEffectReplay(overrideConfig?: Partial<LoadingEffectConfig>) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(LOADING_EFFECT_REPLAY_EVENT, {
      detail: overrideConfig ? normalizeLoadingEffectConfig(overrideConfig) : null,
    }),
  );
}

/**
 * Crystalline vertical seam points down the center (50%) of the viewport.
 * Coordinates are percentage [x, y] from top (0) to bottom (100).
 */
export const SEAM_FRACTURE_POINTS: ReadonlyArray<readonly [number, number]> = [
  [50, 0],
  [51.4, 9],
  [48.7, 19],
  [51.6, 29],
  [48.9, 39],
  [51.2, 48],
  [48.5, 57],
  [51.5, 67],
  [48.8, 77],
  [51.1, 87],
  [49.1, 94],
  [50, 100],
];

export interface TearClipGeometry {
  leftPolygon: string;
  rightPolygon: string;
  svgPolylinePoints: string;
}

export function buildTearClipPolygons(
  points: ReadonlyArray<readonly [number, number]> = SEAM_FRACTURE_POINTS,
): TearClipGeometry {
  if (points.length < 2) {
    return {
      leftPolygon: "polygon(0% 0%, 50% 0%, 50% 100%, 0% 100%)",
      rightPolygon: "polygon(50% 0%, 100% 0%, 100% 100%, 50% 100%)",
      svgPolylinePoints: "50,0 50,100",
    };
  }

  const forwardSeam = points.map(([x, y]) => `${x}% ${y}%`).join(", ");
  const reverseSeam = [...points]
    .reverse()
    .map(([x, y]) => `${x}% ${y}%`)
    .join(", ");

  return {
    leftPolygon: `polygon(0% 0%, ${forwardSeam}, 0% 100%)`,
    rightPolygon: `polygon(100% 0%, 100% 100%, ${reverseSeam})`,
    svgPolylinePoints: points.map(([x, y]) => `${x},${y}`).join(" "),
  };
}

export function getEntrancePhase(
  elapsedMs: number,
  reducedMotion = false,
  assembleMs: number = ENTRANCE_TIMING.assembleMs,
): EntrancePhase {
  const safeAssemble = Math.max(1000, Math.min(6000, Number(assembleMs) || ENTRANCE_TIMING.assembleMs));
  const total = safeAssemble + ENTRANCE_TIMING.tearMs;
  if (reducedMotion || elapsedMs >= total) {
    return "done";
  }
  if (elapsedMs >= safeAssemble) {
    return "tear";
  }
  return "assemble";
}

export function computeRemainingAssembleMs(
  targetAssembleMs: number,
  elapsedMs: number,
): number {
  const safeTarget = Math.max(
    1000,
    Math.min(6000, Number(targetAssembleMs) || ENTRANCE_TIMING.assembleMs),
  );
  const safeElapsed = Math.max(0, Number(elapsedMs) || 0);
  return Math.max(0, Math.round(safeTarget - safeElapsed));
}
