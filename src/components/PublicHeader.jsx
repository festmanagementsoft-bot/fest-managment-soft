import { Link, useLocation } from "react-router-dom";
import { Award, Calendar, Home, Megaphone, Moon, Search, Sun } from "lucide-react";
import { toggleTheme, useTheme } from "../lib/themeStore.js";
import { FESTIVAL_HOST } from "../lib/festivalExports.js";

const NAV_LINKS = [
  { to: "/", label: "Overview", icon: Home },
  { to: "/results", label: "Results", icon: Award },
  { to: "/schedule", label: "Schedule", icon: Calendar },
  { to: "/announcements", label: "Notices", icon: Megaphone },
];

export default function PublicHeader({
  brandTitle = "Jashne Rabeeh",
  onOpenSearch,
}) {
  const location = useLocation();
  const theme = useTheme();
  const isDark = theme === "dark";

  return (
    <>
      {/* 3-Zone Top Bar Contract: [Brand wordmark] — [4 clean text links] — [1 primary action] */}
      <header className="no-print sticky top-0 z-30 w-full liquid-glass-nav">
        <div className="mx-auto flex h-13 md:h-14 max-w-6xl items-center justify-between gap-3 md:gap-8 px-4 sm:px-6">
          {/* Zone 1: Single-line Brand Wordmark */}
          <Link
            to="/"
            className="min-w-0 flex-1 md:flex-initial truncate font-display text-base sm:text-xl font-bold tracking-tight text-[var(--color-sky-950)] whitespace-nowrap"
          >
            {brandTitle}
          </Link>

          {/* Zone 2: 4 Clean Single-Line Text Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium shrink-0"
          >
            {NAV_LINKS.map((item) => {
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? "border-[var(--color-sky-700)] text-[var(--color-sky-950)] font-semibold"
                      : "border-transparent text-[var(--color-ink-soft)] hover:text-[var(--color-ink)] hover:border-[var(--color-line)]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onOpenSearch}
              className="inline-flex items-center gap-1.5 sm:gap-2 rounded-xl liquid-glass-input px-3 sm:px-3.5 py-1.5 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
            >
              <Search className="h-3.5 w-3.5 text-[var(--color-sky-700)] shrink-0" />
              <span>Quick Search</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Compact Thumb Dock (< 15% viewport height) */}
      <nav
        aria-label="Mobile navigation"
        className="no-print md:hidden fixed bottom-2.5 left-1/2 z-40 w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2"
      >
        <div className="liquid-glass-dock grid grid-cols-5 items-stretch gap-1 rounded-2xl p-1">
          {NAV_LINKS.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] font-semibold transition-colors min-w-0 ${
                  active
                    ? "liquid-glass-pill-active"
                    : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate max-w-full">{item.label}</span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? "Switch to Light mode" : "Switch to Dark mode"}
            className="flex flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] font-semibold text-[var(--color-ink-soft)] hover:text-[var(--color-ink)] min-w-0"
          >
            {isDark ? (
              <Sun className="h-4 w-4 text-[var(--color-gold-500)] shrink-0" />
            ) : (
              <Moon className="h-4 w-4 text-[var(--color-sky-700)] shrink-0" />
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
  const theme = useTheme();
  const isDark = theme === "dark";

  return (
    <footer className="no-print mt-auto border-t border-[var(--color-line)] liquid-glass rounded-none border-x-0 border-b-0 pb-20 md:pb-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 pt-8 pb-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <p className="font-display text-lg font-bold text-[var(--color-sky-950)]">
            {settings?.instituteName || "Hidayathussibiyan Madrasa"}
          </p>
          <p className="mt-0.5 text-xs text-[var(--color-ink-soft)]">
            {settings?.festivalTitle || "Festival Portal"}
            {settings?.academicYear ? ` · ${settings.academicYear}` : ""}
            {settings?.location ? ` · ${settings.location}` : ""}
            {` · ${FESTIVAL_HOST}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-[var(--color-ink-soft)]">
          <Link to="/results" className="hover:text-[var(--color-ink)]">
            Results
          </Link>
          <Link to="/schedule" className="hover:text-[var(--color-ink)]">
            Schedule
          </Link>
          <Link to="/announcements" className="hover:text-[var(--color-ink)]">
            Notices
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-input px-3 py-1.5 font-semibold text-[var(--color-ink)]"
          >
            {isDark ? (
              <Sun className="h-3.5 w-3.5 text-[var(--color-gold-500)]" />
            ) : (
              <Moon className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
            )}
            <span>{isDark ? "Light Mode" : "Dark Mode"}</span>
          </button>
        </div>
      </div>
    </footer>
  );
}
