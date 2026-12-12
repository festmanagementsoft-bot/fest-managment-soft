import { useCallback, useEffect, useRef } from "react";

/**
 * Fixed ambient optical refraction backdrop behind all Liquid Glass panels.
 * Uses strictly GPU-composited transform animations and honors prefers-reduced-motion.
 */
export function AmbientLiquidCanvas() {
  return (
    <div
      aria-hidden="true"
      className="no-print pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      {/* Subtle architectural coordinate hairlines */}
      <div
        className="absolute inset-0 opacity-[0.35] dark:opacity-[0.18]"
        style={{
          backgroundImage:
            "radial-gradient(circle at 1px 1px, rgba(2,132,199,0.14) 1px, transparent 0)",
          backgroundSize: "32px 32px",
        }}
      />

      {/* Primary sapphire refractive caustic */}
      <div
        className="animate-liquid-a absolute -top-[18%] -left-[10%] h-[560px] w-[760px] rounded-full blur-3xl opacity-75 dark:opacity-45"
        style={{
          background:
            "radial-gradient(circle at 40% 40%, rgba(56, 189, 248, 0.28), rgba(14, 165, 233, 0.08) 55%, transparent 75%)",
        }}
      />

      {/* Secondary champagne-gold & cyan caustic */}
      <div
        className="animate-liquid-b absolute top-[14%] -right-[12%] h-[520px] w-[660px] rounded-full blur-3xl opacity-70 dark:opacity-35"
        style={{
          background:
            "radial-gradient(circle at 55% 45%, rgba(186, 230, 253, 0.42), rgba(254, 243, 199, 0.22) 48%, transparent 75%)",
        }}
      />

      {/* Lower ambient sky pool */}
      <div
        className="animate-liquid-a absolute -bottom-[22%] left-[22%] h-[500px] w-[720px] rounded-full blur-3xl opacity-65 dark:opacity-40"
        style={{
          background:
            "radial-gradient(circle at 50% 50%, rgba(125, 211, 252, 0.24), rgba(2, 132, 199, 0.06) 60%, transparent 78%)",
        }}
      />
    </div>
  );
}

/**
 * Pointer-reactive Liquid Glass surface.
 * Updates CSS custom properties (--mx, --my) via requestAnimationFrame with zero React re-renders.
 */
export function LiquidGlassPanel({
  as: Component = "div",
  interactive = false,
  className = "",
  children,
  onPointerMove,
  onPointerLeave,
  ...rest
}) {
  const ref = useRef(null);
  const frameRef = useRef(0);

  useEffect(() => {
    return () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
    };
  }, []);

  const handlePointerMove = useCallback(
    (e) => {
      if (onPointerMove) onPointerMove(e);
      const el = ref.current;
      if (!el || e.pointerType === "touch") return;
      const clientX = e.clientX;
      const clientY = e.clientY;
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
      frameRef.current = requestAnimationFrame(() => {
        const rect = el.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const x = ((clientX - rect.left) / rect.width) * 100;
        const y = ((clientY - rect.top) / rect.height) * 100;
        el.style.setProperty("--mx", `${x.toFixed(1)}%`);
        el.style.setProperty("--my", `${y.toFixed(1)}%`);
      });
    },
    [onPointerMove],
  );

  const handlePointerLeave = useCallback(
    (e) => {
      if (onPointerLeave) onPointerLeave(e);
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
      const el = ref.current;
      if (!el) return;
      el.style.setProperty("--mx", "50%");
      el.style.setProperty("--my", "18%");
    },
    [onPointerLeave],
  );

  return (
    <Component
      ref={ref}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`liquid-glass ${interactive ? "liquid-glass-interactive" : ""} ${className}`}
      {...rest}
    >
      {children}
    </Component>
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
          style={{ transition: "stroke-dashoffset 280ms cubic-bezier(0.16, 1, 0.3, 1)" }}
        />
      </svg>
      <span className="absolute font-mono text-[11px] font-bold tabular-nums text-[var(--color-sky-950)]">
        {pct}%
      </span>
    </div>
  );
}
