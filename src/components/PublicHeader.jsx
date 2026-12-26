import { useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  CalendarDays,
  LayoutGrid,
  Megaphone,
  MoonStar,
  SunMedium,
  Trophy,
} from "lucide-react";
import { PUBLIC_NAV_ROUTES } from "../lib/publicNavigation.ts";
import { prefetchPublicRoute } from "../lib/publicRouteLoaders.js";
import { toggleTheme, useTheme } from "../lib/themeStore.js";
import { FESTIVAL_HOST } from "../lib/festivalExports.js";
import { cleanMetadataField } from "../lib/headerFormatting.ts";

const ROUTE_ICONS = {
  "/": LayoutGrid,
  "/results": Trophy,
  "/schedule": CalendarDays,
  "/announcements": Megaphone,
};

const NAV_LINKS = PUBLIC_NAV_ROUTES.map((route) => ({
  ...route,
  icon: ROUTE_ICONS[route.to] || LayoutGrid,
}));

export default function PublicHeader({ brandTitle = "Jashne Rabeeh" }) {
  const location = useLocation();
  const theme = useTheme();
  const isDark = theme === "dark";

  const desktopNavRef = useRef(null);
  const desktopItemRefs = useRef([]);
  const [desktopPill, setDesktopPill] = useState({ left: 0, width: 0, animate: false });
  const desktopMeasuredRef = useRef(false);

  const mobileDockRef = useRef(null);
  const mobileItemRefs = useRef([]);
  const [mobilePill, setMobilePill] = useState({ left: 0, width: 0, animate: false });
  const mobileMeasuredRef = useRef(false);

  useLayoutEffect(() => {
    const activeIdx = NAV_LINKS.findIndex((item) => item.to === location.pathname);

    const measure = () => {
      const dContainer = desktopNavRef.current;
      const dItem = activeIdx >= 0 ? desktopItemRefs.current[activeIdx] : null;
      if (dContainer && dItem && dItem.offsetWidth > 0) {
        const shouldAnimate = desktopMeasuredRef.current;
        desktopMeasuredRef.current = true;
        setDesktopPill({
          left: dItem.offsetLeft,
          width: dItem.offsetWidth,
          animate: shouldAnimate,
        });
      } else {
        setDesktopPill({ left: 0, width: 0, animate: false });
      }

      const mContainer = mobileDockRef.current;
      const mItem = activeIdx >= 0 ? mobileItemRefs.current[activeIdx] : null;
      if (mContainer && mItem && mItem.offsetWidth > 0) {
        const shouldAnimate = mobileMeasuredRef.current;
        mobileMeasuredRef.current = true;
        setMobilePill({
          left: mItem.offsetLeft,
          width: mItem.offsetWidth,
          animate: shouldAnimate,
        });
      } else {
        setMobilePill({ left: 0, width: 0, animate: false });
      }
    };

    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(measure);
    if (desktopNavRef.current) ro.observe(desktopNavRef.current);
    if (mobileDockRef.current) ro.observe(mobileDockRef.current);
    return () => ro.disconnect();
  }, [location.pathname, brandTitle]);

  return (
    <>
      {/* Subtle scroll-edge legibility veil behind floating top navigation bar */}
      <div
        aria-hidden="true"
        className="no-print pointer-events-none fixed inset-x-0 top-0 z-20 h-20 liquid-scroll-edge-top"
      />
      {/* 3-Zone Floating Liquid Glass Bar: [Brand wordmark] — [Gliding Liquid Glass capsule] — [Theme control] */}
      <header className="no-print sticky top-2.5 z-30 mx-auto w-full max-w-6xl px-3 sm:px-6 pointer-events-none">
        <div className="pointer-events-auto flex h-12 sm:h-14 items-center justify-between gap-4 md:gap-8 rounded-full px-4 sm:px-5 liquid-glass-nav">
          {/* Zone 1: Single-line Brand Wordmark */}
          <Link
            to="/"
            className="min-w-0 flex-1 md:flex-initial inline-flex items-center gap-2.5 truncate font-display text-base sm:text-lg font-bold tracking-tight text-[var(--color-sky-950)] whitespace-nowrap shrink-0"
          >
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-[9px] bg-[#06130F] ring-1 ring-emerald-500/30 shadow-sm">
              <img
                src="/assets/fms-logo.svg"
                alt="FMS"
                width="32"
                height="32"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </span>
            <span className="truncate">{brandTitle}</span>
          </Link>

          {/* Zone 2: Unified Liquid Glass Capsule Navigation with Gliding Morph Indicator */}
          <nav
            ref={desktopNavRef}
            aria-label="Primary navigation"
            className="liquid-glass-group relative hidden md:flex items-center gap-1 rounded-full p-1 text-sm font-medium shrink-0"
          >
            {desktopPill.width > 0 && (
              <span
                aria-hidden="true"
                className="liquid-morph-capsule top-1 bottom-1 left-0 z-0"
                style={{
                  width: `${desktopPill.width}px`,
                  transform: `translate3d(${desktopPill.left}px, 0, 0)`,
                  transition: desktopPill.animate ? undefined : "none",
                }}
              />
            )}
            {NAV_LINKS.map((item, idx) => {
              const Icon = item.icon;
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  ref={(el) => {
                    desktopItemRefs.current[idx] = el;
                  }}
                  to={item.to}
                  onMouseEnter={() => prefetchPublicRoute(item.to)}
                  onFocus={() => prefetchPublicRoute(item.to)}
                  onTouchStart={() => prefetchPublicRoute(item.to)}
                  className={`relative z-10 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 ${
                    active
                      ? desktopPill.width > 0
                        ? "text-white"
                        : "liquid-glass-pill-active"
                      : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={2.15} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Zone 3: Live TV Display Link & Surface Mode Control */}
          <div className="hidden md:flex items-center gap-2 shrink-0">
            <Link
              to="/live-display"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full liquid-glass-input px-3 py-1.5 text-xs font-semibold text-violet-700 dark:text-violet-300 hover:border-violet-500 whitespace-nowrap shrink-0"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
              <span>Live Display</span>
            </Link>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? "Switch to Light mode" : "Switch to Dark mode"}
              className="inline-flex min-h-[36px] items-center gap-2 rounded-full liquid-glass-input px-3.5 py-1.5 text-xs font-semibold text-[var(--color-ink)] hover:border-violet-500 whitespace-nowrap shrink-0"
            >
              {isDark ? (
                <SunMedium
                  className="h-4 w-4 text-[var(--color-gold-500)] shrink-0"
                  strokeWidth={2.15}
                />
              ) : (
                <MoonStar
                  className="h-4 w-4 text-violet-600 shrink-0"
                  strokeWidth={2.15}
                />
              )}
              <span>{isDark ? "Light Mode" : "Dark Mode"}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Subtle scroll-edge legibility veil behind floating mobile dock */}
      <div
        aria-hidden="true"
        className="no-print md:hidden pointer-events-none fixed inset-x-0 bottom-0 z-30 h-20 liquid-scroll-edge-bottom"
      />
      {/* Mobile Floating Clear Liquid Glass Capsule Dock */}
      <nav
        aria-label="Mobile navigation"
        className="no-print md:hidden fixed bottom-2.5 inset-x-3 z-40 rounded-full liquid-glass-dock p-1"
      >
        <div
          ref={mobileDockRef}
          className="relative grid grid-cols-5 items-stretch gap-1"
        >
          {mobilePill.width > 0 && (
            <span
              aria-hidden="true"
              className="liquid-morph-capsule top-0 bottom-0 left-0 z-0"
              style={{
                width: `${mobilePill.width}px`,
                transform: `translate3d(${mobilePill.left}px, 0, 0)`,
                transition: mobilePill.animate ? undefined : "none",
              }}
            />
          )}
          {NAV_LINKS.map((item, idx) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                ref={(el) => {
                  mobileItemRefs.current[idx] = el;
                }}
                to={item.to}
                onTouchStart={() => prefetchPublicRoute(item.to)}
                onFocus={() => prefetchPublicRoute(item.to)}
                className={`relative z-10 flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1 text-[10px] font-semibold transition-colors duration-150 min-w-0 ${
                  active
                    ? mobilePill.width > 0
                      ? "text-white"
                      : "liquid-glass-pill-active"
                    : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                }`}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={2.15} />
                <span className="truncate max-w-full">{item.label}</span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? "Switch to Light mode" : "Switch to Dark mode"}
            className="relative z-10 flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1 text-[10px] font-semibold text-[var(--color-ink-soft)] hover:text-[var(--color-ink)] transition-colors duration-150 min-w-0"
          >
            {isDark ? (
              <SunMedium
                className="h-[18px] w-[18px] text-[var(--color-gold-500)] shrink-0"
                strokeWidth={2.15}
              />
            ) : (
              <MoonStar
                className="h-[18px] w-[18px] text-[var(--color-sky-700)] shrink-0"
                strokeWidth={2.15}
              />
            )}
            <span className="truncate max-w-full">
              {isDark ? "Light" : "Dark"}
            </span>
          </button>
        </div>
      </nav>
    </>
  );
}

export function PublicFooter({ settings }) {
  const instituteName =
    cleanMetadataField(settings?.instituteName, 140) ||
    "Hidayathussibiyan Madrasa";
  const festivalTitle =
    cleanMetadataField(settings?.festivalTitle, 140) || "Festival Portal";
  const academicYear = cleanMetadataField(settings?.academicYear, 40);
  const location = cleanMetadataField(settings?.location, 100);
  const footerMeta = [festivalTitle, academicYear, location]
    .filter(Boolean)
    .join(" · ");

  return (
    <footer className="no-print mt-auto border-t border-[var(--color-line)] liquid-glass-footer pb-24 md:pb-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 pt-7 pb-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-[#06130F] ring-1 ring-emerald-500/30 shadow-sm">
            <img
              src="/assets/fms-logo.svg"
              alt="FMS"
              width="36"
              height="36"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </span>
          <div>
            <p className="font-display text-lg font-bold text-[var(--color-sky-950)]">
              {instituteName}
            </p>
            <p className="mt-0.5 text-xs text-[var(--color-ink-soft)]">
              {footerMeta}
            </p>
          </div>
        </div>

        <p className="font-mono text-xs font-semibold text-[var(--color-sky-900)]">
          {FESTIVAL_HOST}
        </p>
      </div>
    </footer>
  );
}
