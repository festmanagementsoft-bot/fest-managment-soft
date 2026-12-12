import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Award, Moon, Sun, Trophy } from "lucide-react";
import heroPavilionImg from "../assets/images/liquid_glass_pavilion_1797052021969.jpg";
import prismCrestImg from "../assets/images/prism_crest_sculpture_1797052020177.jpg";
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
  sideImage = null,
}) {
  const [logoError, setLogoError] = useState(false);
  const [heroError, setHeroError] = useState(false);
  const theme = useTheme();
  const isDark = theme === "dark";

  const shape = settings?.logoShape || "circle";
  const frameClasses = getLogoFrameClasses(shape, compact ? "sm" : "lg");
  const visualSrc = sideImage || heroPavilionImg;

  useEffect(() => {
    setLogoError(false);
  }, [settings?.logoUrl]);

  useEffect(() => {
    setHeroError(false);
  }, [visualSrc]);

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
            <div
              className={`shrink-0 overflow-hidden border border-[var(--color-line)] bg-white/70 dark:bg-sky-950/50 ${frameClasses}`}
            >
              {customLogo ? (
                <img
                  src={customLogo}
                  alt={`${settings?.instituteName || "Institution"} logo`}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoError(true)}
                  className="h-full w-full"
                  style={{ objectFit: shape === "rectangle" ? "contain" : "cover" }}
                />
              ) : (
                <img
                  src={prismCrestImg}
                  alt={`${settings?.instituteName || "Institution"} crest`}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoError(true)}
                  className="h-full w-full object-cover"
                />
              )}
            </div>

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
              <p className="text-xs font-medium text-[var(--color-ink-soft)]">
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
              <div
                className={`shrink-0 overflow-hidden border border-[var(--color-line)] bg-white/75 dark:bg-sky-950/50 ${frameClasses}`}
              >
                {customLogo ? (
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
                ) : !logoError ? (
                  <img
                    src={prismCrestImg}
                    alt={`${settings?.instituteName || "Institution"} crystal emblem`}
                    referrerPolicy="no-referrer"
                    onError={() => setLogoError(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="h-full w-full flex items-center justify-center">
                    <Award className="h-7 w-7 text-[var(--color-sky-700)]" />
                  </div>
                )}
              </div>

              <div className="min-w-0">
                <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[var(--color-sky-950)] leading-[1.06] text-balance max-w-2xl">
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

        {/* Right 5 Cols: Full-Bleed Architectural Glass Visual + Live Standings Overlay */}
        <div className="lg:col-span-5 relative min-h-[260px] lg:min-h-0 rounded-3xl overflow-hidden border border-[var(--color-line)] bg-gradient-to-br from-sky-50 to-sky-100 dark:from-[#08172E] dark:to-[#0C2548]">
          {!heroError ? (
            <img
              src={visualSrc}
              alt={`${settings?.festivalTitle || "Festival"} architectural pavilion`}
              referrerPolicy="no-referrer"
              onError={() => setHeroError(true)}
              className="h-full w-full object-cover lg:h-full"
            />
          ) : (
            <div className="h-full w-full flex items-center justify-center p-8">
              <Award className="h-14 w-14 text-[var(--color-sky-700)] opacity-50" />
            </div>
          )}

          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />

          <div className="absolute inset-x-4 bottom-4 rounded-2xl border border-white/30 bg-slate-950/55 backdrop-blur-xl px-4 py-3.5 text-white flex items-center justify-between gap-3">
            {leadTeam ? (
              <>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-sky-200">
                    Championship Leader
                  </p>
                  <p className="mt-0.5 font-display text-lg font-bold truncate flex items-center gap-2">
                    <Trophy className="h-4 w-4 text-amber-300 shrink-0" />
                    <span className="truncate">{leadTeam.name}</span>
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono text-2xl font-bold tabular-nums text-white">
                    {leadTeam.totalPoints}
                  </p>
                  <p className="text-[11px] text-sky-200">Points</p>
                </div>
              </>
            ) : (
              <>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-sky-200">
                    {settings?.academicYear || "Annual Edition"}
                  </p>
                  <p className="mt-0.5 font-display text-base font-bold truncate">
                    {settings?.instituteName || "Hidayathussibiyan Madrasa"}
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-sky-200 shrink-0">
                  {FESTIVAL_HOST}
                </span>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
