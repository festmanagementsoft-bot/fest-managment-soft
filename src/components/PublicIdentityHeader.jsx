import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Moon, Sun, Trophy } from "lucide-react";
import { LiquidGlassPanel } from "./LiquidGlass.jsx";
import { FESTIVAL_HOST } from "../lib/festivalExports.js";
import { safeImageSource } from "../lib/securityFirewall.js";
import { toggleTheme, useTheme } from "../lib/themeStore.js";

export function getLogoFrameClasses(shape = "circle", size = "lg") {
  const isCompact = size === "sm";
  switch (shape) {
    case "square":
      return isCompact
        ? "h-12 w-12 rounded-none object-cover"
        : "h-16 w-16 sm:h-20 sm:w-20 rounded-none object-cover";
    case "rounded":
      return isCompact
        ? "h-12 w-12 rounded-2xl object-cover"
        : "h-16 w-16 sm:h-20 sm:w-20 rounded-2xl object-cover";
    case "rectangle":
      return isCompact
        ? "h-11 w-28 rounded-xl object-contain p-1"
        : "h-16 w-40 sm:h-20 sm:w-48 rounded-2xl object-contain p-1.5";
    case "circle":
    default:
      return isCompact
        ? "h-12 w-12 rounded-full object-cover"
        : "h-16 w-16 sm:h-20 sm:w-20 rounded-full object-cover";
  }
}

export default function PublicIdentityHeader({
  settings,
  subtitle = "",
  compact = false,
  leadTeam = null,
  publishedCount = 0,
  totalProgramsCount = 0,
}) {
  const [logoError, setLogoError] = useState(false);
  const theme = useTheme();
  const isDark = theme === "dark";

  const shape = settings?.logoShape || "circle";
  const frameClasses = getLogoFrameClasses(shape, compact ? "sm" : "lg");

  useEffect(() => {
    setLogoError(false);
  }, [settings?.logoUrl]);

  const customLogo = !logoError ? safeImageSource(settings?.logoUrl) : "";

  const metaParts = [
    settings?.location,
    settings?.eventDate,
    settings?.eventTime,
  ].filter(Boolean);

  if (compact) {
    return (
      <section className="mx-auto w-full max-w-6xl px-4 sm:px-6 pt-5 pb-4">
        <LiquidGlassPanel className="rounded-3xl p-6 sm:p-7 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4 min-w-0">
            {customLogo && (
              <div
                className={`shrink-0 overflow-hidden border border-[var(--color-line)] bg-white/70 dark:bg-sky-950/50 ${frameClasses}`}
              >
                <img
                  src={customLogo}
                  alt={`${settings?.instituteName || "Institution"} logo`}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoError(true)}
                  className="h-full w-full"
                  style={{ objectFit: shape === "rectangle" ? "contain" : "cover" }}
                />
              </div>
            )}

            <div className="min-w-0">
              <p className="text-xs font-medium text-[var(--color-ink-soft)] truncate">
                {settings?.instituteName || "Hidayathussibiyan Madrasa"}
                {settings?.academicYear ? ` · ${settings.academicYear}` : ""}
                {metaParts.length > 0 ? ` · ${metaParts.join(" · ")}` : ""}
              </p>
              <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--color-sky-950)] text-balance">
                {subtitle || settings?.festivalTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? "Switch to Light mode" : "Switch to Dark mode"}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl liquid-glass-input px-3.5 py-2 text-xs font-semibold text-[var(--color-ink)] whitespace-nowrap"
            >
              {isDark ? (
                <Sun className="h-3.5 w-3.5 text-[var(--color-gold-500)]" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
              )}
              <span>{isDark ? "Light" : "Dark"}</span>
            </button>
          </div>
        </LiquidGlassPanel>
      </section>
    );
  }

  return (
    <section className="mx-auto w-full max-w-6xl px-4 sm:px-6 pt-6 pb-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left 7 Cols: Institutional Liquid Glass Masthead */}
        <LiquidGlassPanel
          interactive
          className="lg:col-span-7 rounded-3xl p-6 sm:p-8 lg:p-9 flex flex-col justify-between gap-6"
        >
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-4">
              <p className="text-xs font-medium text-[var(--color-ink-soft)] min-w-0 truncate">
                <span>{settings?.instituteName || "Hidayathussibiyan Madrasa"}</span>
                {settings?.academicYear && (
                  <>
                    <span aria-hidden="true" className="mx-2 opacity-40">
                      ·
                    </span>
                    <span className="font-mono tabular-nums">
                      {settings.academicYear}
                    </span>
                  </>
                )}
              </p>

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={isDark ? "Switch to Light mode" : "Switch to Dark mode"}
                className="hidden md:inline-flex items-center gap-1.5 rounded-xl liquid-glass-input px-3 py-1.5 text-xs font-semibold text-[var(--color-ink)] whitespace-nowrap shrink-0"
              >
                {isDark ? (
                  <Sun className="h-3.5 w-3.5 text-[var(--color-gold-500)]" />
                ) : (
                  <Moon className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                )}
                <span>{isDark ? "Light" : "Dark"}</span>
              </button>
            </div>

            <div className="flex items-start gap-4 sm:gap-5">
              {customLogo && (
                <div
                  className={`shrink-0 overflow-hidden border border-[var(--color-line)] bg-white/75 dark:bg-sky-950/50 ${frameClasses}`}
                >
                  <img
                    src={customLogo}
                    alt={`${settings?.instituteName || "Institution"} logo`}
                    referrerPolicy="no-referrer"
                    onError={() => setLogoError(true)}
                    className="h-full w-full"
                    style={{
                      objectFit: shape === "rectangle" ? "contain" : "cover",
                    }}
                  />
                </div>
              )}

              <div className="min-w-0">
                <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[var(--color-sky-950)] leading-[1.12] text-balance max-w-2xl">
                  {settings?.festivalTitle || "Jashne Rabeeh"}
                </h1>
                <p className="mt-2.5 max-w-xl text-sm sm:text-base leading-relaxed text-[var(--color-ink-soft)]">
                  {subtitle ||
                    settings?.tagline ||
                    "Official Festival Results Hub & Stage Portal"}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-4 border-t border-[var(--color-line)] pt-5">
            <p className="text-xs font-medium text-[var(--color-ink-soft)]">
              {metaParts.length > 0 ? metaParts.join(" · ") : FESTIVAL_HOST}
              {totalProgramsCount > 0 && (
                <>
                  <span aria-hidden="true" className="mx-2 opacity-40">
                    ·
                  </span>
                  <span className="font-mono tabular-nums text-[var(--color-sky-700)]">
                    {publishedCount}/{totalProgramsCount} events published
                  </span>
                </>
              )}
            </p>

            <div className="flex flex-wrap items-center gap-4">
              <Link
                to="/results"
                className="inline-flex items-center gap-2 rounded-xl liquid-glass-pill-active px-5 py-2.5 text-xs font-semibold hover:brightness-105 whitespace-nowrap shrink-0"
              >
                <span>Explore Live Results</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                to="/schedule"
                className="text-xs font-semibold text-[var(--color-sky-900)] hover:text-[var(--color-sky-700)] underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                View Stage Schedule
              </Link>
            </div>
          </div>
        </LiquidGlassPanel>

        {/* Right 5 Cols: Pure Liquid Glass Championship Leader Panel (Zero Bundled Images) */}
        <LiquidGlassPanel
          interactive
          className="lg:col-span-5 rounded-3xl p-6 sm:p-8 flex flex-col justify-between gap-6"
        >
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-semibold text-[var(--color-sky-700)]">
              {leadTeam ? "Championship Leader" : "Live Portal Status"}
            </p>
            <Trophy className="h-5 w-5 text-[var(--color-gold-500)] shrink-0" />
          </div>

          {leadTeam ? (
            <div className="space-y-3">
              <p className="font-display text-3xl sm:text-4xl font-bold text-[var(--color-sky-950)] leading-tight text-balance">
                {leadTeam.name}
              </p>
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-4xl font-bold tabular-nums text-[var(--color-sky-700)]">
                  {leadTeam.totalPoints}
                </span>
                <span className="text-xs font-semibold text-[var(--color-ink-soft)]">
                  total points
                </span>
              </div>
              <p className="font-mono text-xs text-[var(--color-ink-soft)] tabular-nums">
                {leadTeam.firstCount} First · {leadTeam.secondCount} Second ·{" "}
                {leadTeam.thirdCount} Third
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="font-display text-2xl sm:text-3xl font-bold text-[var(--color-sky-950)] leading-snug text-balance">
                {settings?.instituteName || "Hidayathussibiyan Madrasa"}
              </p>
              <p className="text-xs leading-relaxed text-[var(--color-ink-soft)]">
                Live house standings, individual point leaders, and verified certificates appear here as results are published.
              </p>
            </div>
          )}

          <div className="border-t border-[var(--color-line)] pt-4 flex items-center justify-between gap-3 text-xs">
            <span className="text-[var(--color-ink-soft)] truncate">
              {settings?.academicYear || "Annual Edition"}
            </span>
            <span className="font-mono font-semibold text-[var(--color-sky-900)] shrink-0">
              {FESTIVAL_HOST}
            </span>
          </div>
        </LiquidGlassPanel>
      </div>
    </section>
  );
}
