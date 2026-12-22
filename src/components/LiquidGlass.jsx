import { useLayoutEffect, useRef, useState } from "react";

/**
 * Clean ambient backdrop with soft atmospheric side blurs and zero optical
 * reflection or displacement warping so text remains sharp and undistorted.
 */
export function AmbientLiquidCanvas() {
  return (
    <div
      aria-hidden="true"
      className="no-print pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[var(--color-canvas)]"
    >
      {/* Left side atmospheric blur */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -left-24 top-0 bottom-0 w-72 sm:w-96 rounded-full opacity-75 dark:opacity-45"
        style={{
          background:
            "radial-gradient(closest-side at 28% 36%, rgba(56, 189, 248, 0.34), rgba(59, 130, 246, 0.14) 55%, transparent 100%)",
          filter: "blur(56px)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -left-20 bottom-0 h-[55vh] w-64 sm:w-80 rounded-full opacity-65 dark:opacity-40"
        style={{
          background:
            "radial-gradient(closest-side at 24% 68%, rgba(251, 191, 36, 0.22), rgba(56, 189, 248, 0.14) 58%, transparent 100%)",
          filter: "blur(60px)",
        }}
      />

      {/* Right side atmospheric blur */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -right-24 top-0 bottom-0 w-72 sm:w-96 rounded-full opacity-75 dark:opacity-45"
        style={{
          background:
            "radial-gradient(closest-side at 72% 30%, rgba(99, 102, 241, 0.3), rgba(56, 189, 248, 0.14) 55%, transparent 100%)",
          filter: "blur(58px)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -right-20 bottom-0 h-[55vh] w-64 sm:w-80 rounded-full opacity-65 dark:opacity-40"
        style={{
          background:
            "radial-gradient(closest-side at 76% 72%, rgba(14, 165, 233, 0.28), rgba(129, 140, 248, 0.14) 58%, transparent 100%)",
          filter: "blur(60px)",
        }}
      />
    </div>
  );
}

/**
 * Clean frosted glass content panel with subtle side-edge framing (no reflection/refraction).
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
  return (
    <Component
      onMouseMove={onMouseMove}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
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
