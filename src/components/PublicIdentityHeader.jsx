import { useEffect, useState } from "react";
import { Building2, MapPin } from "lucide-react";
import { GlassIcon, LiquidGlassPanel } from "./LiquidGlass.jsx";
import { FESTIVAL_HOST } from "../lib/festivalExports.js";
import {
  cleanMetadataField,
  formatHeroDateLine,
  formatOrganizationLocationLine,
  getOptionalFestivalAbout,
  getOptionalOrganizationAbout,
} from "../lib/headerFormatting.ts";
import { safeImageSource } from "../lib/securityFirewall.js";

export function FestivalMonogram({
  title = "FMS",
  size = "sm",
  className = "",
}) {
  const words = String(title || "FMS")
    .trim()
    .split(/\s+/)
    .map((w) => w.replace(/[^A-Za-z0-9]/g, ""))
    .filter(Boolean);
  const initials =
    words.length >= 2
      ? `${words[0][0]}${words[1][0]}`.toUpperCase()
      : (words[0] || "FM").slice(0, 2).toUpperCase();
  const dims =
    size === "lg"
      ? "h-16 w-16 sm:h-20 sm:w-20 rounded-2xl text-xl"
      : size === "xs"
        ? "h-9 w-9 rounded-xl text-xs"
        : "h-11 w-11 rounded-xl text-sm";

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center font-display font-bold tracking-tight text-white shadow-sm ring-1 ring-white/50 dark:ring-white/20 bg-gradient-to-br from-indigo-600 via-violet-600 to-purple-600 ${dims} ${className}`}
    >
      {initials}
    </span>
  );
}

export function getLogoFrameClasses(shape = "circle", size = "lg") {
  const isCompact = size === "sm" || size === "xs";
  const squareSmall = size === "xs" ? "h-9 w-9" : "h-12 w-12";
  const rectSmall = size === "xs" ? "h-9 w-20 p-1" : "h-11 w-28 p-1";

  switch (shape) {
    case "square":
      return isCompact
        ? `${squareSmall} rounded-none object-cover`
        : "h-16 w-16 sm:h-20 sm:w-20 rounded-none object-cover";
    case "rounded":
      return isCompact
        ? `${squareSmall} rounded-xl object-cover`
        : "h-16 w-16 sm:h-20 sm:w-20 rounded-2xl object-cover";
    case "rectangle":
      return isCompact
        ? `${rectSmall} rounded-none object-contain`
        : "h-16 w-40 sm:h-20 sm:w-48 rounded-none object-contain p-1.5";
    case "rounded_rectangle":
      return isCompact
        ? `${rectSmall} rounded-2xl object-contain`
        : "h-16 w-40 sm:h-20 sm:w-48 rounded-2xl object-contain p-1.5";
    case "circle":
    default:
      return isCompact
        ? `${squareSmall} rounded-full object-cover`
        : "h-16 w-16 sm:h-20 sm:w-20 rounded-full object-cover";
  }
}

export function LogoStrip({
  settings,
  logos = [],
  size = "lg",
  showFallbackEmblem = false,
  maxLogos = null,
  className = "",
}) {
  const [logoError, setLogoError] = useState(false);
  const [brokenExtraIds, setBrokenExtraIds] = useState({});

  useEffect(() => {
    setLogoError(false);
  }, [settings?.logoUrl]);

  useEffect(() => {
    setBrokenExtraIds({});
  }, [logos]);

  const shape = settings?.logoShape || "circle";
  const frameClasses = getLogoFrameClasses(shape, size);
  const customLogo = !logoError ? safeImageSource(settings?.logoUrl) : "";
  const rawValidExtras = (logos || [])
    .map((item) => ({
      ...item,
      safeUrl: !brokenExtraIds[item.id] ? safeImageSource(item.url) : "",
    }))
    .filter((item) => Boolean(item.safeUrl));
  const validExtraLogos =
    typeof maxLogos === "number" && maxLogos >= 0
      ? rawValidExtras.slice(0, Math.max(0, maxLogos - (customLogo ? 1 : 0)))
      : rawValidExtras;

  if (!customLogo && validExtraLogos.length === 0) {
    if (!showFallbackEmblem) return null;
    return (
      <div className={`flex items-center shrink-0 ${className}`}>
        <FestivalMonogram
          title={settings?.festivalTitle || settings?.instituteName || "FMS"}
          size={size}
        />
      </div>
    );
  }

  return (
    <div className={`flex flex-wrap items-center gap-2.5 shrink-0 ${className}`}>
      {customLogo && (
        <div
          className={`shrink-0 overflow-hidden border border-slate-200/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-900/75 shadow-sm ring-1 ring-white/70 dark:ring-white/10 ${frameClasses}`}
        >
          <img
            src={customLogo}
            alt={`${settings?.instituteName || "Festival"} logo`}
            referrerPolicy="no-referrer"
            draggable={false}
            decoding="async"
            onError={() => setLogoError(true)}
            className="h-full w-full select-none"
            style={{
              objectFit:
                shape === "rectangle" || shape === "rounded_rectangle"
                  ? "contain"
                  : "cover",
            }}
          />
        </div>
      )}

      {validExtraLogos.map((item, idx) => {
        const itemShape = item.shape || "circle";
        const itemFrame = getLogoFrameClasses(itemShape, size);
        return (
          <div
            key={item.id || idx}
            className={`shrink-0 overflow-hidden border border-slate-200/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-900/75 shadow-sm ring-1 ring-white/70 dark:ring-white/10 ${itemFrame}`}
          >
            <img
              src={item.safeUrl}
              alt={item.label || `Logo ${idx + 1}`}
              referrerPolicy="no-referrer"
              draggable={false}
              decoding="async"
              onError={() =>
                setBrokenExtraIds((prev) => ({ ...prev, [item.id]: true }))
              }
              className="h-full w-full select-none"
              style={{
                objectFit:
                  itemShape === "rectangle" || itemShape === "rounded_rectangle"
                    ? "contain"
                    : "cover",
              }}
            />
          </div>
        );
      })}
    </div>
  );
}

export default function PublicIdentityHeader({
  settings,
  logos = [],
  subtitle = "",
  compact = false,
  publishedCount = 0,
  totalProgramsCount = 0,
}) {
  const [orgLogoError, setOrgLogoError] = useState(false);

  useEffect(() => {
    setOrgLogoError(false);
  }, [settings?.organizationLogoUrl]);

  const dateLine = formatHeroDateLine(settings);
  const orgLocationLine = formatOrganizationLocationLine(settings);
  const organizationAbout = getOptionalOrganizationAbout(settings);
  const festivalAbout = getOptionalFestivalAbout(settings);
  const organizationName =
    cleanMetadataField(settings?.instituteName, 140) ||
    "Hidayathussibiyan Madrasa";
  const locationLabel = cleanMetadataField(settings?.location, 100);
  const academicYearLabel = cleanMetadataField(settings?.academicYear, 40);
  const cleanTagline = cleanMetadataField(settings?.tagline, 200);
  const orgLogoShape = settings?.organizationLogoShape || "circle";
  const orgLogoUrl = !orgLogoError
    ? safeImageSource(settings?.organizationLogoUrl)
    : "";

  if (compact) {
    return (
      <section className="mx-auto w-full max-w-6xl px-4 sm:px-6 pt-5 pb-4">
        <LiquidGlassPanel interactive className="rounded-[24px] p-5 sm:p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-4 min-w-0">
            <LogoStrip settings={settings} logos={logos} size="sm" showFallbackEmblem />

            <div className="min-w-0">
              <p className="font-mono text-xs font-medium text-[var(--color-ink-soft)] tabular-nums truncate">
                {dateLine}
              </p>
              <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--color-sky-950)] text-balance">
                {subtitle || settings?.festivalTitle}
              </h1>
              <p className="mt-1 text-xs font-medium text-[var(--color-ink-soft)] truncate">
                {orgLocationLine}
              </p>
            </div>
          </div>
        </LiquidGlassPanel>
      </section>
    );
  }

  return (
    <section className="mx-auto w-full max-w-6xl px-4 sm:px-6 pt-6 pb-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Card 1: Date only -> Logos + Festival Title (Jashne Rabeeh / Prathibothsava) -> Organization · Location */}
        <LiquidGlassPanel interactive className="lg:col-span-7 rounded-[26px] p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <p className="font-mono text-xs font-medium text-[var(--color-ink-soft)] tabular-nums truncate">
              {dateLine}
            </p>

            <div className="flex flex-col sm:flex-row sm:items-start gap-4 sm:gap-5">
              <LogoStrip settings={settings} logos={logos} size="lg" showFallbackEmblem />

              <div className="min-w-0">
                <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-tight text-[var(--color-sky-950)] leading-[1.1] text-balance max-w-2xl">
                  {settings?.festivalTitle || "Jashne Rabeeh"}
                </h1>
                <p className="mt-2.5 max-w-xl text-sm sm:text-base leading-relaxed text-[var(--color-ink-soft)]">
                  {subtitle ||
                    cleanTagline ||
                    "Official Festival Results Hub & Stage Portal"}
                </p>
                {festivalAbout && (
                  <p className="mt-2.5 max-w-2xl text-xs sm:text-sm leading-relaxed text-[var(--color-ink-soft)] whitespace-pre-line">
                    {festivalAbout}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="border-t border-[var(--color-line)] pt-5">
            <p className="text-xs font-medium text-[var(--color-ink-soft)]">
              <span>{orgLocationLine}</span>
              {totalProgramsCount > 0 && (
                <>
                  <span aria-hidden="true" className="mx-2 opacity-45">
                    ·
                  </span>
                  <span className="font-mono tabular-nums text-[var(--color-sky-700)]">
                    {publishedCount}/{totalProgramsCount} events published
                  </span>
                </>
              )}
            </p>
          </div>
        </LiquidGlassPanel>

        {/* Card 2: Dedicated Organization Card with optional Organization Logo and About Organization */}
        <LiquidGlassPanel interactive className="lg:col-span-5 rounded-[26px] p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-semibold text-[var(--color-sky-700)]">
              Organization
            </p>
            {orgLogoUrl ? (
              <div
                className={`shrink-0 overflow-hidden border border-slate-200/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-900/75 shadow-sm ring-1 ring-white/70 dark:ring-white/10 ${getLogoFrameClasses(
                  orgLogoShape,
                  "sm",
                )}`}
              >
                <img
                  src={orgLogoUrl}
                  alt={`${organizationName} organization logo`}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  decoding="async"
                  onError={() => setOrgLogoError(true)}
                  className="h-full w-full select-none"
                  style={{
                    objectFit:
                      orgLogoShape === "rectangle" ||
                      orgLogoShape === "rounded_rectangle"
                        ? "contain"
                        : "cover",
                  }}
                />
              </div>
            ) : (
              <GlassIcon icon={Building2} tone="sky" size="sm" />
            )}
          </div>

          <div className="space-y-3">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[var(--color-sky-950)] leading-snug text-balance">
              {organizationName}
            </h2>
            {organizationAbout && (
              <p className="text-xs sm:text-sm leading-relaxed text-[var(--color-ink-soft)] whitespace-pre-line">
                {organizationAbout}
              </p>
            )}
          </div>

          <div className="border-t border-[var(--color-line)] pt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[var(--color-ink-soft)] min-w-0">
              {locationLabel && (
                <MapPin
                  className="h-3.5 w-3.5 shrink-0 text-[var(--color-sky-700)]"
                  aria-hidden="true"
                />
              )}
              <span className="break-words">
                {locationLabel || academicYearLabel || "Festival Host"}
              </span>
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
