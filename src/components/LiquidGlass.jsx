import { useLayoutEffect, useRef, useState } from "react";
import {
  computeInteractiveOpticsVars,
  getLiquidGlassDisplacementMapDataUrl,
} from "../lib/liquidGlassOptics.ts";

/**
 * Layered architectural optical backdrop behind transparent Liquid Glass surfaces.
 * Supplies rich spectral ribbons, caustic arcs, and hidden-layout SVG Snell displacement
 * filters so glass cards, headers, and docks visibly refract light with zero blur.
 */
export function AmbientLiquidCanvas() {
  const standardLensHref = getLiquidGlassDisplacementMapDataUrl("standard");
  const strongLensHref = getLiquidGlassDisplacementMapDataUrl("strong");
  const capsuleLensHref = getLiquidGlassDisplacementMapDataUrl("capsule");

  return (
    <div
      aria-hidden="true"
      className="no-print pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[var(--color-canvas)]"
    >
      {/* Hidden-layout SVG Optical Light-Bending Filters (zero blur, Snell's-law squircle bezel refraction) */}
      <svg
        width="0"
        height="0"
        style={{
          position: "fixed",
          width: 0,
          height: 0,
          pointerEvents: "none",
          overflow: "hidden",
        }}
        aria-hidden="true"
      >
        <defs>
          <filter
            id="liquid-glass-bend"
            x="0%"
            y="0%"
            width="100%"
            height="100%"
            colorInterpolationFilters="sRGB"
          >
            <feImage
              href={standardLensHref}
              x="0%"
              y="0%"
              width="100%"
              height="100%"
              preserveAspectRatio="none"
              result="opticalLens"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="opticalLens"
              scale="24"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>

          <filter
            id="liquid-glass-bend-strong"
            x="0%"
            y="0%"
            width="100%"
            height="100%"
            colorInterpolationFilters="sRGB"
          >
            <feImage
              href={strongLensHref}
              x="0%"
              y="0%"
              width="100%"
              height="100%"
              preserveAspectRatio="none"
              result="opticalLensStrong"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="opticalLensStrong"
              scale="22"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>

          <filter
            id="liquid-glass-bend-capsule"
            x="0%"
            y="0%"
            width="100%"
            height="100%"
            colorInterpolationFilters="sRGB"
          >
            <feImage
              href={capsuleLensHref}
              x="0%"
              y="0%"
              width="100%"
              height="100%"
              preserveAspectRatio="none"
              result="opticalLensCapsule"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="opticalLensCapsule"
              scale="20"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>

      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full opacity-95 dark:opacity-100"
      >
        <defs>
          <radialGradient id="lgCausticGlowA" cx="18%" cy="16%" r="54%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.48" />
            <stop offset="50%" stopColor="#2563eb" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#2563eb" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="lgCausticGlowB" cx="84%" cy="74%" r="50%">
            <stop offset="0%" stopColor="#818cf8" stopOpacity="0.42" />
            <stop offset="48%" stopColor="#0ea5e9" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="lgCausticWarm" cx="76%" cy="18%" r="38%">
            <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.26" />
            <stop offset="55%" stopColor="#38bdf8" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="lgRibbonA" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#2563eb" stopOpacity="0.58" />
            <stop offset="46%" stopColor="#0ea5e9" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#6366f1" stopOpacity="0.52" />
          </linearGradient>
          <linearGradient id="lgRibbonB" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.38" />
            <stop offset="46%" stopColor="#38bdf8" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0.46" />
          </linearGradient>
          <linearGradient id="lgPrismC" x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.42" />
            <stop offset="50%" stopColor="#818cf8" stopOpacity="0.36" />
            <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.42" />
          </linearGradient>
        </defs>

        <rect width="1440" height="900" fill="url(#lgCausticGlowA)" />
        <rect width="1440" height="900" fill="url(#lgCausticGlowB)" />
        <rect width="1440" height="900" fill="url(#lgCausticWarm)" />

        <g className="liquid-ribbon-drift-a">
          <path
            d="M-80,165 C255,30 520,248 865,112 C1140,8 1345,126 1520,54 L1520,-40 L-80,-40 Z"
            fill="url(#lgRibbonA)"
          />
          <circle
            cx="1180"
            cy="148"
            r="198"
            fill="none"
            stroke="rgba(56, 189, 248, 0.38)"
            strokeWidth="1.5"
          />
          <circle
            cx="1180"
            cy="148"
            r="264"
            fill="none"
            stroke="rgba(96, 165, 250, 0.24)"
            strokeWidth="1"
          />
        </g>
        <g className="liquid-prism-drift">
          <path
            d="M-60,395 C320,305 640,485 980,355 C1240,260 1390,390 1520,330 L1520,515 C1240,575 960,445 620,520 C320,585 100,485 -60,540 Z"
            fill="url(#lgPrismC)"
            opacity="0.86"
          />
          <circle
            cx="720"
            cy="440"
            r="285"
            fill="none"
            stroke="rgba(129, 140, 248, 0.3)"
            strokeWidth="1.25"
          />
          <circle
            cx="720"
            cy="440"
            r="355"
            fill="none"
            stroke="rgba(56, 189, 248, 0.18)"
            strokeWidth="1"
          />
        </g>
        <g className="liquid-ribbon-drift-b">
          <path
            d="M-60,635 C280,490 580,745 940,585 C1210,475 1380,625 1520,555 L1520,960 L-60,960 Z"
            fill="url(#lgRibbonB)"
          />
          <circle
            cx="220"
            cy="720"
            r="240"
            fill="none"
            stroke="rgba(56, 189, 248, 0.38)"
            strokeWidth="1.5"
          />
          <circle
            cx="220"
            cy="720"
            r="310"
            fill="none"
            stroke="rgba(251, 191, 36, 0.2)"
            strokeWidth="1"
          />
        </g>
      </svg>

      {/* Light-bending optical side lines: subtle chromatic prism rays without opaque framing */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 bottom-0 hidden lg:block w-px opacity-85 dark:opacity-55 z-0"
        style={{
          left: "max(10px, calc(50% - 37rem))",
          background:
            "linear-gradient(180deg, transparent 4%, rgba(255, 255, 255, 0.96) 20%, rgba(56, 189, 248, 0.78) 46%, rgba(129, 140, 248, 0.56) 74%, transparent 96%)",
          boxShadow: "0 0 12px rgba(56, 189, 248, 0.36)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 bottom-0 hidden lg:block w-px opacity-85 dark:opacity-55 z-0"
        style={{
          right: "max(10px, calc(50% - 37rem))",
          background:
            "linear-gradient(180deg, transparent 4%, rgba(255, 255, 255, 0.96) 20%, rgba(56, 189, 248, 0.78) 46%, rgba(129, 140, 248, 0.56) 74%, transparent 96%)",
          boxShadow: "0 0 12px rgba(56, 189, 248, 0.36)",
        }}
      />
      {/* Viewport perimeter light-bending side seams */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 bottom-0 left-0 w-px opacity-65 dark:opacity-40 z-0"
        style={{
          background:
            "linear-gradient(180deg, transparent 0%, rgba(255, 255, 255, 0.94) 22%, rgba(56, 189, 248, 0.6) 54%, transparent 100%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 bottom-0 right-0 w-px opacity-65 dark:opacity-40 z-0"
        style={{
          background:
            "linear-gradient(180deg, transparent 0%, rgba(255, 255, 255, 0.94) 22%, rgba(56, 189, 248, 0.6) 54%, transparent 100%)",
        }}
      />
    </div>
  );
}

/**
 * Transparent Liquid Glass content panel with specular border highlight
 * and rAF-throttled pointer-tracked optical refraction when interactive.
 */
export function LiquidGlassPanel({
  as: Component = "div",
  interactive = false,
  className = "",
  onMouseMove,
  onPointerMove,
  onPointerLeave,
  children,
  ...rest
}) {
  const rafRef = useRef(0);

  const handlePointerMove = (e) => {
    if (interactive && e.pointerType !== "touch") {
      const target = e.currentTarget;
      const clientX = e.clientX;
      const clientY = e.clientY;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = 0;
        const rect = target.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const { mxPct, myPct } = computeInteractiveOpticsVars(
            clientX,
            clientY,
            rect,
          );
          target.style.setProperty("--glass-mx", mxPct);
          target.style.setProperty("--glass-my", myPct);
        }
      });
    }
    onPointerMove?.(e);
  };

  const handlePointerLeave = (e) => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (interactive) {
      e.currentTarget.style.removeProperty("--glass-mx");
      e.currentTarget.style.removeProperty("--glass-my");
    }
    onPointerLeave?.(e);
  };

  return (
    <Component
      onMouseMove={onMouseMove}
      onPointerMove={interactive || onPointerMove ? handlePointerMove : undefined}
      onPointerLeave={interactive || onPointerLeave ? handlePointerLeave : undefined}
      className={`liquid-glass ${interactive ? "liquid-glass-interactive" : ""} ${className}`}
      {...rest}
    >
      {children}
    </Component>
  );
}

/**
 * Grouped Liquid Glass container for cohesive segmented bars and navigation capsules.
 */
export function GlassEffectContainer({
  as: Component = "div",
  className = "",
  children,
  ...rest
}) {
  return (
    <Component className={`liquid-glass-group ${className}`} {...rest}>
      {children}
    </Component>
  );
}

/**
 * Segmented Liquid Glass switcher with smooth gliding active capsule.
 */
export function SlidingGlassTabs({
  options = [],
  value,
  onChange,
  ariaLabel = "View selector",
  className = "",
  buttonClassName = "px-3.5 py-1.5 text-xs",
}) {
  const containerRef = useRef(null);
  const itemRefs = useRef([]);
  const [pill, setPill] = useState({ left: 0, width: 0 });

  useLayoutEffect(() => {
    const update = () => {
      const idx = options.findIndex((o) => o.id === value);
      const container = containerRef.current;
      const el = idx >= 0 ? itemRefs.current[idx] : null;
      if (!container || !el || el.offsetWidth === 0) {
        setPill({ left: 0, width: 0 });
        return;
      }
      setPill({ left: el.offsetLeft, width: el.offsetWidth });
    };
    update();
    if (typeof ResizeObserver === "undefined" || !containerRef.current) return undefined;
    const ro = new ResizeObserver(update);
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, [value, options]);

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      className={`liquid-glass-group relative inline-flex flex-nowrap items-center gap-1 rounded-full p-1 max-w-full overflow-x-auto [scrollbar-width:none] ${className}`}
    >
      {pill.width > 0 && (
        <span
          aria-hidden="true"
          className="liquid-morph-capsule top-1 bottom-1 left-0 z-0"
          style={{
            width: `${pill.width}px`,
            transform: `translate3d(${pill.left}px, 0, 0)`,
          }}
        />
      )}
      {options.map((opt, idx) => {
        const active = opt.id === value;
        const Icon = opt.icon;
        return (
          <button
            key={opt.id}
            ref={(el) => {
              itemRefs.current[idx] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange?.(opt.id)}
            className={`relative z-10 inline-flex items-center gap-1.5 rounded-full font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 ${buttonClassName} ${
              active
                ? pill.width > 0
                  ? "text-white dark:text-[#061224]"
                  : "liquid-glass-pill-active"
                : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
            }`}
          >
            {Icon && <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={2.15} />}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

const ICON_TONES = {
  sky: "bg-gradient-to-br from-sky-400/28 via-blue-500/18 to-indigo-500/22 text-[var(--color-sky-700)]",
  amber:
    "bg-gradient-to-br from-amber-400/30 via-orange-400/18 to-yellow-500/22 text-amber-600 dark:text-amber-300",
  emerald:
    "bg-gradient-to-br from-emerald-400/28 via-teal-400/18 to-sky-500/18 text-emerald-700 dark:text-emerald-300",
  indigo:
    "bg-gradient-to-br from-indigo-400/28 via-violet-500/18 to-sky-500/22 text-indigo-700 dark:text-indigo-300",
  rose: "bg-gradient-to-br from-rose-400/28 via-pink-500/18 to-amber-500/16 text-[var(--color-rose-700)]",
};

/**
 * Rich, glitch-free chromatic glass icon well for headings, metrics, and cards.
 */
export function GlassIcon({
  icon: Icon,
  tone = "sky",
  size = "md",
  className = "",
}) {
  if (!Icon) return null;
  const boxSize =
    size === "sm"
      ? "h-8 w-8 rounded-xl"
      : size === "lg"
        ? "h-11 w-11 rounded-2xl"
        : "h-10 w-10 rounded-xl";
  const iconSize =
    size === "sm" ? "h-4 w-4" : size === "lg" ? "h-5 w-5" : "h-[18px] w-[18px]";

  return (
    <span
      aria-hidden="true"
      className={`liquid-glass-icon ${boxSize} ${ICON_TONES[tone] || ICON_TONES.sky} ${className}`}
    >
      <Icon className={`${iconSize} shrink-0`} strokeWidth={2.15} />
    </span>
  );
}

/**
 * Precision SVG radial progress indicator with tabular numerals.
 */
export function ProgressRing({ value = 0, size = 56, strokeWidth = 4.5 }) {
  const pct = Math.min(100, Math.max(0, Number(value) || 0));
  const r = (size - strokeWidth * 2) / 2;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - pct / 100);

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="h-full w-full -rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--color-line)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--color-sky-700)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 240ms cubic-bezier(0.16, 1, 0.3, 1)" }}
        />
      </svg>
      <span className="absolute font-mono text-[11px] font-bold tabular-nums text-[var(--color-sky-950)]">
        {pct}%
      </span>
    </div>
  );
}
