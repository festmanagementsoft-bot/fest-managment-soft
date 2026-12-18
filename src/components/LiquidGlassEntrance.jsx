import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../lib/authContext.jsx";
import {
  getCachedSettings,
  getDefaultSettings,
  subscribeLogos,
  subscribeSettings,
} from "../lib/festivalService.js";
import { safeImageSource } from "../lib/securityFirewall.js";
import { useTheme } from "../lib/themeStore.js";
import {
  buildTearClipPolygons,
  computeRemainingAssembleMs,
  ENTRANCE_TIMING,
  LOADING_EFFECT_CHANGE_EVENT,
  LOADING_EFFECT_REPLAY_EVENT,
  normalizeLoadingEffectConfig,
  readAdminLoginLoadingMode,
  readCachedLoadingEffectConfig,
  SEAM_FRACTURE_POINTS,
  shouldShowLoadingEffect,
} from "../lib/entranceSequence.ts";

export default function LiquidGlassEntrance({ onPhaseChange }) {
  const { activeFestival } = useAuth();
  const location = useLocation();
  const theme = useTheme();
  const isDark = theme === "dark";

  const [settings, setSettings] = useState(() =>
    getCachedSettings(activeFestival) || getDefaultSettings(activeFestival),
  );
  const [logos, setLogos] = useState([]);
  const [brokenIds, setBrokenIds] = useState({});
  const [previewConfig, setPreviewConfig] = useState(null);
  const [replayCount, setReplayCount] = useState(0);

  const [phase, setPhase] = useState(() => {
    if (typeof window === "undefined") return "done";
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    const show = shouldShowLoadingEffect({
      pathname: window.location.pathname,
      search: window.location.search,
      reducedMotion: Boolean(reduced),
      config: readCachedLoadingEffectConfig(),
      localAdminLoginMode: readAdminLoginLoadingMode(),
    });
    return show ? "assemble" : "done";
  });

  const isVisible = phase !== "done";
  const settingsRef = useRef(settings);
  const previewConfigRef = useRef(previewConfig);
  const locationRef = useRef(location);
  const assembleStartAtRef = useRef(Date.now());

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    previewConfigRef.current = previewConfig;
  }, [previewConfig]);

  useEffect(() => {
    locationRef.current = location;
  }, [location]);

  useEffect(() => {
    const onConfigChange = () => {
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
      const show = shouldShowLoadingEffect({
        pathname: locationRef.current.pathname,
        search: locationRef.current.search,
        reducedMotion: Boolean(reduced),
        config: normalizeLoadingEffectConfig(settingsRef.current),
        localAdminLoginMode: readAdminLoginLoadingMode(),
      });
      if (!show && !previewConfigRef.current) {
        setPhase((curr) => (curr === "assemble" ? "tear" : curr));
      }
    };

    const onReplay = (event) => {
      assembleStartAtRef.current = Date.now();
      setPreviewConfig(event?.detail || null);
      setReplayCount((c) => c + 1);
      setPhase("assemble");
    };

    window.addEventListener(LOADING_EFFECT_CHANGE_EVENT, onConfigChange);
    window.addEventListener(LOADING_EFFECT_REPLAY_EVENT, onReplay);
    return () => {
      window.removeEventListener(LOADING_EFFECT_CHANGE_EVENT, onConfigChange);
      window.removeEventListener(LOADING_EFFECT_REPLAY_EVENT, onReplay);
    };
  }, []);

  useEffect(() => {
    if (!isVisible) return undefined;
    setBrokenIds({});
    const u1 = subscribeSettings(
      activeFestival,
      (nextSettings) => {
        setSettings(nextSettings);
        if (!previewConfigRef.current) {
          const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
          const show = shouldShowLoadingEffect({
            pathname: locationRef.current.pathname,
            search: locationRef.current.search,
            reducedMotion: Boolean(reduced),
            config: normalizeLoadingEffectConfig(nextSettings),
            localAdminLoginMode: readAdminLoginLoadingMode(),
          });
          if (!show) {
            setPhase((curr) => (curr === "assemble" ? "tear" : curr));
          }
        }
      },
      () => {},
    );
    const u2 = subscribeLogos(activeFestival, setLogos, () => {});
    return () => {
      u1();
      u2();
    };
  }, [activeFestival, isVisible]);

  const activeConfig = useMemo(
    () => previewConfig || normalizeLoadingEffectConfig(settings),
    [previewConfig, settings],
  );

  const clipGeo = useMemo(
    () => buildTearClipPolygons(SEAM_FRACTURE_POINTS),
    [],
  );

  useEffect(() => {
    onPhaseChange?.(phase);
  }, [phase, onPhaseChange]);

  useEffect(() => {
    if (phase === "done") return undefined;

    if (phase === "assemble") {
      const remaining = computeRemainingAssembleMs(
        activeConfig.assembleMs,
        Date.now() - assembleStartAtRef.current,
      );
      const tearTimer = setTimeout(() => {
        setPhase("tear");
      }, remaining);
      return () => clearTimeout(tearTimer);
    }

    if (phase === "tear") {
      const doneTimer = setTimeout(() => {
        setPreviewConfig(null);
        setPhase("done");
      }, ENTRANCE_TIMING.tearMs);
      return () => clearTimeout(doneTimer);
    }

    return undefined;
  }, [phase, activeConfig.assembleMs, replayCount]);

  if (phase === "done") return null;

  const isTearing = phase === "tear";
  const primaryCustomLogo = !brokenIds.main
    ? safeImageSource(settings?.logoUrl)
    : "";
  const orgCustomLogo = !brokenIds.org
    ? safeImageSource(settings?.organizationLogoUrl)
    : "";
  const extraLogos = (logos || [])
    .map((item) => ({
      ...item,
      safeUrl: !brokenIds[item.id] ? safeImageSource(item.url) : "",
    }))
    .filter((item) => Boolean(item.safeUrl))
    .slice(0, 3);

  const hasUploadedLogos =
    Boolean(primaryCustomLogo) ||
    Boolean(orgCustomLogo) ||
    extraLogos.length > 0;

  return (
    <div
      key={replayCount}
      data-testid="liquid-glass-entrance"
      data-phase={phase}
      aria-hidden={isTearing}
      className="no-print fixed inset-0 z-50 overflow-hidden pointer-events-auto"
    >
      {!isTearing ? (
        /* Unbroken Seamless Liquid Glass Curtain during Logo Assembly */
        <div
          data-testid="entrance-solid-curtain"
          className="liquid-entrance-curtain fixed inset-0"
        />
      ) : (
        <>
          {/* Left Liquid Glass Curtain with Crystalline Torn Seam */}
          <div
            data-testid="entrance-tear-left"
            className="liquid-entrance-curtain entrance-curtain-left fixed inset-0"
            style={{
              clipPath: clipGeo.leftPolygon,
              WebkitClipPath: clipGeo.leftPolygon,
            }}
          >
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="entrance-crack-line pointer-events-none h-full w-full"
            >
              <polyline
                points={clipGeo.svgPolylinePoints}
                fill="none"
                stroke={isDark ? "rgba(255, 255, 255, 0.92)" : "rgba(2, 132, 199, 0.85)"}
                strokeWidth="2.2"
                vectorEffect="non-scaling-stroke"
              />
              <polyline
                points={clipGeo.svgPolylinePoints}
                fill="none"
                stroke="rgba(56, 189, 248, 0.72)"
                strokeWidth="5"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </div>

          {/* Right Liquid Glass Curtain with Complementary Torn Seam */}
          <div
            data-testid="entrance-tear-right"
            className="liquid-entrance-curtain entrance-curtain-right fixed inset-0"
            style={{
              clipPath: clipGeo.rightPolygon,
              WebkitClipPath: clipGeo.rightPolygon,
            }}
          >
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="entrance-crack-line pointer-events-none h-full w-full"
            >
              <polyline
                points={clipGeo.svgPolylinePoints}
                fill="none"
                stroke={isDark ? "rgba(255, 255, 255, 0.92)" : "rgba(37, 99, 235, 0.82)"}
                strokeWidth="2.2"
                vectorEffect="non-scaling-stroke"
              />
              <polyline
                points={clipGeo.svgPolylinePoints}
                fill="none"
                stroke="rgba(129, 140, 248, 0.72)"
                strokeWidth="5"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </div>

          {/* Center Refractive Fracture Beam on Tear Initiation */}
          <div
            data-testid="entrance-seam-flare"
            aria-hidden="true"
            className="entrance-seam-flare pointer-events-none fixed inset-y-0 left-1/2 -translate-x-1/2 z-20 w-[3px] bg-gradient-to-b from-transparent via-sky-300 to-transparent shadow-[0_0_24px_4px_rgba(125,211,252,0.88)]"
          />
        </>
      )}

      {/* Kinetic Liquid Glass Brand Crest (Adaptive Light + Dark Crystal Contrast) */}
      <div
        className="relative z-10 flex h-full w-full flex-col items-center justify-center gap-6 px-6 text-center select-none"
        style={{
          transition:
            "transform 540ms cubic-bezier(0.22, 1, 0.36, 1), opacity 380ms ease",
          transform: isTearing
            ? "translate3d(0, 0, 0) scale(1.06)"
            : "translate3d(0, 0, 0) scale(1)",
          opacity: isTearing ? 0 : 1,
        }}
      >
        {/* Uploaded Institute / Festival Logos (when configured in Firestore) */}
        {hasUploadedLogos && (
          <div className="entrance-text-reveal flex flex-wrap items-center justify-center gap-3">
            {primaryCustomLogo && (
              <div className="neon-logo-flicker-soft h-14 w-14 overflow-hidden rounded-2xl border border-cyan-500/50 bg-white/60 dark:bg-white/10 p-0.5">
                <img
                  src={primaryCustomLogo}
                  alt={`${settings?.festivalTitle || "Festival"} logo`}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setBrokenIds((prev) => ({ ...prev, main: true }))
                  }
                  className="h-full w-full rounded-[14px] object-cover"
                />
              </div>
            )}
            {orgCustomLogo && (
              <div className="neon-logo-flicker-soft h-14 w-14 overflow-hidden rounded-2xl border border-sky-500/50 bg-white/60 dark:bg-white/10 p-0.5">
                <img
                  src={orgCustomLogo}
                  alt={`${settings?.instituteName || "Organization"} logo`}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setBrokenIds((prev) => ({ ...prev, org: true }))
                  }
                  className="h-full w-full rounded-[14px] object-cover"
                />
              </div>
            )}
            {extraLogos.map((item, idx) => (
              <div
                key={item.id || idx}
                className="neon-logo-flicker-soft h-14 w-14 overflow-hidden rounded-2xl border border-emerald-500/45 bg-white/60 dark:bg-white/10 p-0.5"
              >
                <img
                  src={item.safeUrl}
                  alt={item.label || `Festival logo ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setBrokenIds((prev) => ({ ...prev, [item.id]: true }))
                  }
                  className="h-full w-full rounded-[14px] object-cover"
                />
              </div>
            ))}
          </div>
        )}

        {/* Kinetic Animated FMS Crystal Crest */}
        <div
          data-testid="entrance-kinetic-logo"
          className="relative flex h-60 w-60 sm:h-72 sm:w-72 shrink-0 aspect-square items-center justify-center"
        >
          {/* Counter-Rotating Glassy Orbital Geometry */}
          <svg
            viewBox="0 0 360 360"
            className="entrance-halo-spin pointer-events-none absolute inset-0 h-full w-full"
            fill="none"
            aria-hidden="true"
          >
            <circle
              cx="180"
              cy="180"
              r="164"
              stroke={isDark ? "rgba(34, 211, 238, 0.56)" : "rgba(2, 132, 199, 0.44)"}
              strokeWidth="1.5"
              strokeDasharray="18 12"
            />
            <polygon
              points="180,14 297,63 346,180 297,297 180,346 63,297 14,180 63,63"
              stroke={isDark ? "rgba(255, 255, 255, 0.42)" : "rgba(15, 23, 42, 0.2)"}
              strokeWidth="1.2"
            />
          </svg>

          <svg
            viewBox="0 0 360 360"
            className="entrance-halo-counter pointer-events-none absolute inset-3 h-[calc(100%-1.5rem)] w-[calc(100%-1.5rem)]"
            fill="none"
            aria-hidden="true"
          >
            <circle
              cx="180"
              cy="180"
              r="142"
              stroke={isDark ? "rgba(52, 211, 153, 0.58)" : "rgba(13, 148, 136, 0.48)"}
              strokeWidth="1.5"
              strokeDasharray="6 10"
            />
            <polygon
              points="180,36 305,108 305,252 180,324 55,252 55,108"
              stroke={isDark ? "rgba(56, 189, 248, 0.44)" : "rgba(37, 99, 235, 0.34)"}
              strokeWidth="1.25"
            />
          </svg>

          {/* Self-Drawing Crystalline Crest + FMS Wordmark */}
          <div className="neon-logo-flicker relative z-10 flex h-44 w-44 sm:h-52 sm:w-52 shrink-0 aspect-square items-center justify-center overflow-hidden rounded-full">
            <svg
              viewBox="0 0 240 240"
              className="h-full w-full block"
              fill="none"
              role="img"
              aria-label="FMS Animated Brand Logo"
            >
              <defs>
                <radialGradient id="fms-ambient-halo" cx="50%" cy="50%" r="50%">
                  <stop
                    offset="0%"
                    stopColor={isDark ? "rgba(34, 211, 238, 0.24)" : "rgba(2, 132, 199, 0.16)"}
                  />
                  <stop offset="100%" stopColor="rgba(56, 189, 248, 0)" />
                </radialGradient>
                <linearGradient
                  id="fms-kinetic-stroke"
                  x1="20"
                  y1="20"
                  x2="220"
                  y2="220"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset="0%" stopColor={isDark ? "#67E8F9" : "#0284C7"} />
                  <stop offset="50%" stopColor={isDark ? "#34D399" : "#0D9488"} />
                  <stop offset="100%" stopColor={isDark ? "#3B82F6" : "#1D4ED8"} />
                </linearGradient>
                <linearGradient
                  id="fms-kinetic-fill"
                  x1="36"
                  y1="68"
                  x2="204"
                  y2="172"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset="0%" stopColor={isDark ? "#ECFEFF" : "#0F172A"} />
                  <stop offset="48%" stopColor={isDark ? "#22D3EE" : "#0369A1"} />
                  <stop offset="100%" stopColor={isDark ? "#10B981" : "#047857"} />
                </linearGradient>
              </defs>

              <circle cx="120" cy="120" r="106" fill="url(#fms-ambient-halo)" />

              {/* Self-Drawing Outer Ring */}
              <circle
                cx="120"
                cy="120"
                r="102"
                stroke="url(#fms-kinetic-stroke)"
                strokeWidth="3"
                className="entrance-crest-draw"
              />

              {/* Self-Drawing Architectural Inner Frame */}
              <path
                d="M120 28 L198 74 L198 166 L120 212 L42 166 L42 74 Z"
                stroke={isDark ? "rgba(255, 255, 255, 0.65)" : "rgba(15, 23, 42, 0.34)"}
                strokeWidth="1.75"
                className="entrance-crest-draw"
              />

              {/* Animated Kinetic FMS Monogram */}
              <text
                x="120"
                y="134"
                textAnchor="middle"
                fontSize="58"
                fontWeight="800"
                letterSpacing="4"
                fontFamily="-apple-system, BlinkMacSystemFont, 'SF Pro Display', system-ui, sans-serif"
                stroke="url(#fms-kinetic-stroke)"
                strokeWidth="2.5"
                fill="none"
                className="entrance-fms-stroke"
              >
                FMS
              </text>
              <text
                x="120"
                y="134"
                textAnchor="middle"
                fontSize="58"
                fontWeight="800"
                letterSpacing="4"
                fontFamily="-apple-system, BlinkMacSystemFont, 'SF Pro Display', system-ui, sans-serif"
                fill="url(#fms-kinetic-fill)"
                className="entrance-fms-fill"
              >
                FMS
              </text>

              {/* Accent Horizon Bar */}
              <line
                x1="72"
                y1="154"
                x2="168"
                y2="154"
                stroke="url(#fms-kinetic-stroke)"
                strokeWidth="2.5"
                strokeLinecap="round"
                className="entrance-crest-draw"
              />
            </svg>

            {/* Diagonal Specular Light Sweep */}
            <div
              aria-hidden="true"
              className="entrance-specular-sweep pointer-events-none absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/45 to-transparent"
            />
          </div>
        </div>

        {/* Kinetic Brand Typography Reveal */}
        <div className="entrance-text-reveal max-w-md px-2">
          <p className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[var(--color-sky-950)]">
            Fest Management Soft
          </p>
        </div>

        {/* Refractive Progress Filament */}
        <div
          aria-hidden="true"
          className="h-1.5 w-44 overflow-hidden rounded-full bg-slate-900/10 dark:bg-white/15"
        >
          <div
            className="entrance-progress-bar h-full w-full rounded-full bg-gradient-to-r from-emerald-500 via-cyan-500 to-sky-600 dark:from-emerald-400 dark:via-cyan-400 dark:to-sky-500"
            style={{ animationDuration: `${activeConfig.assembleMs}ms` }}
          />
        </div>
      </div>
    </div>
  );
}
