import { useEffect, useState } from "react";
import { Building2, MapPin } from "lucide-react";
import { GlassIcon, LiquidGlassPanel } from "./LiquidGlass.jsx";
import { FESTIVAL_HOST } from "../lib/festivalExports.js";
import {
  formatHeroDateLine,
  formatOrganizationLocationLine,
  getOptionalFestivalAbout,
  getOptionalOrganizationAbout,
} from "../lib/headerFormatting.ts";
import { safeImageSource } from "../lib/securityFirewall.js";

export function getLogoFrameClasses(shape = "circle", size = "lg") {
  const isCompact = size === "sm";
  switch (shape) {
    case "square":
      return isCompact
        ? "h-12 w-12 rounded-none object-cover"
        : "h-16 w-16 sm:h-20 sm:w-20 rounded-none object-cover";
    case "rounded":
      return isCompact
        ? "h-12 w-12 rounded-xl object-cover"
        : "h-16 w-16 sm:h-20 sm:w-20 rounded-2xl object-cover";
    case "rectangle":
      return isCompact
        ? "h-11 w-28 rounded-none object-contain p-1"
        : "h-16 w-40 sm:h-20 sm:w-48 rounded-none object-contain p-1.5";
    case "rounded_rectangle":
      return isCompact
        ? "h-11 w-28 rounded-2xl object-contain p-1"
        : "h-16 w-40 sm:h-20 sm:w-48 rounded-2xl object-contain p-1.5";
    case "circle":
    default:
      return isCompact
        ? "h-12 w-12 rounded-full object-cover"
        : "h-16 w-16 sm:h-20 sm:w-20 rounded-full object-cover";
  }
}

export function LogoStrip({ settings, logos = [], size = "lg", className = "" }) {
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
  const validExtraLogos = (logos || [])
    .map((item) => ({
      ...item,
      safeUrl: !brokenExtraIds[item.id] ? safeImageSource(item.url) : "",
    }))
    .filter((item) => Boolean(item.safeUrl));

  if (!customLogo && validExtraLogos.length === 0) return null;

  return (
    <div className={`flex flex-wrap items-center gap-2.5 shrink-0 ${className}`}>
      {customLogo && (
        <div
          className={`neon-logo-flicker-soft shrink-0 overflow-hidden border border-cyan-300/60 bg-[var(--color-surface)] ${frameClasses}`}
        >
          <img
            src={customLogo}
            alt={`${settings?.instituteName || "Festival"} logo`}
            referrerPolicy="no-referrer"
            onError={() => setLogoError(true)}
            className="h-full w-full"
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
            className={`neon-logo-flicker-soft shrink-0 overflow-hidden border border-emerald-300/55 bg-[var(--color-surface)] ${itemFrame}`}
          >
            <img
              src={item.safeUrl}
              alt={item.label || `Logo ${idx + 1}`}
              referrerPolicy="no-referrer"
              onError={() =>
                setBrokenExtraIds((prev) => ({ ...prev, [item.id]: true }))
              }
              className="h-full w-full"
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
    String(settings?.instituteName || "").trim() || "Hidayathussibiyan Madrasa";
  const locationLabel = String(settings?.location || "").trim();
  const orgLogoShape = settings?.organizationLogoShape || "circle";
  const orgLogoUrl = !orgLogoError
    ? safeImageSource(settings?.organizationLogoUrl)
    : "";

  if (compact) {
    return (
      <section className="mx-auto w-full max-w-6xl px-4 sm:px-6 pt-5 pb-4">
        <LiquidGlassPanel className="rounded-[24px] p-5 sm:p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-4 min-w-0">
            <LogoStrip settings={settings} logos={logos} size="sm" />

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
        <LiquidGlassPanel className="lg:col-span-7 rounded-[26px] p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <p className="font-mono text-xs font-medium text-[var(--color-ink-soft)] tabular-nums truncate">
              {dateLine}
            </p>

            <div className="flex flex-col sm:flex-row sm:items-start gap-4 sm:gap-5">
              <LogoStrip settings={settings} logos={logos} size="lg" />

              <div className="min-w-0">
                <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-tight text-[var(--color-sky-950)] leading-[1.1] text-balance max-w-2xl">
                  {settings?.festivalTitle || "Jashne Rabeeh"}
                </h1>
                <p className="mt-2.5 max-w-xl text-sm sm:text-base leading-relaxed text-[var(--color-ink-soft)]">
                  {subtitle ||
                    settings?.tagline ||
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
        <LiquidGlassPanel className="lg:col-span-5 rounded-[26px] p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-semibold text-[var(--color-sky-700)]">
              Organization
            </p>
            {orgLogoUrl ? (
              <div
                className={`neon-logo-flicker-soft shrink-0 overflow-hidden border border-sky-400/55 bg-[var(--color-surface)] ${getLogoFrameClasses(
                  orgLogoShape,
                  "sm",
                )}`}
              >
                <img
                  src={orgLogoUrl}
                  alt={`${organizationName} organization logo`}
                  referrerPolicy="no-referrer"
                  onError={() => setOrgLogoError(true)}
                  className="h-full w-full"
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
                {locationLabel || settings?.academicYear || "Festival Host"}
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
