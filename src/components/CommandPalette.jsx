import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Award,
  Calendar,
  Home,
  LayoutDashboard,
  Megaphone,
  Moon,
  Search,
  Sun,
  UserCheck,
  X,
} from "lucide-react";
import { toggleTheme, useTheme } from "../lib/themeStore.js";

export default function CommandPalette({
  open,
  onClose,
  mode = "public",
  results = [],
  scorers = [],
  schedules = [],
  isSuperAdmin = false,
  onSelectResult,
}) {
  const [query, setQuery] = useState("");
  const inputRef = useRef(null);
  const navigate = useNavigate();
  const theme = useTheme();

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    const timer = setTimeout(() => inputRef.current?.focus(), 40);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (open) onClose();
      } else if (e.key === "Escape" && open) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const routes = useMemo(() => {
    const publicRoutes = [
      { id: "pub-home", label: "Festival Hub Overview", sub: "Live standings, spotlight & passport", to: "/", icon: Home },
      { id: "pub-results", label: "Published Results Archive", sub: "Filter events, teams & chest winners", to: "/results", icon: Award },
      { id: "pub-schedule", label: "Stage Schedule & Venues", sub: "Live on-stage programs & timings", to: "/schedule", icon: Calendar },
      { id: "pub-notices", label: "Official Notices & Circulars", sub: "Announcements and attachments", to: "/announcements", icon: Megaphone },
    ];
    if (mode !== "admin") return publicRoutes;

    const adminRoutes = [
      { id: "adm-overview", label: "Command Overview", sub: "Admin dashboard & sample seeder", to: "/admin", icon: LayoutDashboard },
      { id: "adm-teams", label: "Teams & Categories", sub: "Houses, zones & participation caps", to: "/admin/teams", icon: LayoutDashboard },
      { id: "adm-students", label: "Students & ID Cards", sub: "Roster, Excel import & QR chest cards", to: "/admin/students", icon: UserCheck },
      { id: "adm-programs", label: "Programs & Entries", sub: "Events, green room & code letters", to: "/admin/programs", icon: Award },
      { id: "adm-schedule", label: "Schedule & Stages", sub: "Live stage status & A4 stage slips", to: "/admin/schedule", icon: Calendar },
      { id: "adm-notices", label: "Announcements Admin", sub: "Publish & pin official circulars", to: "/admin/announcements", icon: Megaphone },
      { id: "adm-marks", label: "Judge Mark Entry", sub: "Blind evaluation, grading & publishing", to: "/admin/mark-entry", icon: Award },
      { id: "adm-results", label: "Results & Certificates", sub: "A4 certificates, batch ZIP & PDFs", to: "/admin/results", icon: Award },
      { id: "adm-finance", label: "Finance Ledger", sub: "Income, expenses & statement PDF", to: "/admin/finance", icon: LayoutDashboard },
      ...(isSuperAdmin
        ? [{ id: "adm-access", label: "Super Admin Access", sub: "Approve admin requests & roles", to: "/admin/access", icon: LayoutDashboard }]
        : []),
      { id: "adm-settings", label: "Institution Settings", sub: "Logo, scoring rules & Edition Vault", to: "/admin/settings", icon: LayoutDashboard },
    ];
    return [...adminRoutes, ...publicRoutes];
  }, [mode, isSuperAdmin]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matchedRoutes = routes.filter(
      (r) =>
        !q ||
        r.label.toLowerCase().includes(q) ||
        r.sub.toLowerCase().includes(q),
    );

    const matchedScorers = q.length >= 2
      ? scorers
          .filter(
            (s) =>
              s.name?.toLowerCase().includes(q) ||
              s.chestNo?.toLowerCase().includes(q) ||
              s.teamName?.toLowerCase().includes(q),
          )
          .slice(0, 4)
      : [];

    const matchedResults = q.length >= 2
      ? results
          .filter(
            (r) =>
              r.programName?.toLowerCase().includes(q) ||
              r.programCode?.toLowerCase().includes(q),
          )
          .slice(0, 4)
      : [];

    const matchedSchedules = q.length >= 2
      ? schedules
          .filter(
            (s) =>
              s.programName?.toLowerCase().includes(q) ||
              s.stageName?.toLowerCase().includes(q),
          )
          .slice(0, 3)
      : [];

    return { matchedRoutes, matchedScorers, matchedResults, matchedSchedules };
  }, [query, routes, scorers, results, schedules]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quick command search"
      className="no-print fixed inset-0 z-50 flex items-start justify-center bg-slate-950/45 backdrop-blur-md px-4 pt-20 pb-8 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="liquid-glass w-full max-w-xl rounded-3xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[var(--color-line)] px-4 py-3.5">
          <Search className="h-4 w-4 text-[var(--color-sky-700)] shrink-0" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chest number, student, event, or jump to page..."
            className="flex-1 bg-transparent text-sm text-[var(--color-ink)] placeholder:text-[var(--color-ink-soft)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search palette"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto divide-y divide-[var(--color-line)]">
          {filteredItems.matchedScorers.length > 0 && (
            <div className="p-2">
              <p className="px-3 py-1.5 text-[11px] font-semibold text-[var(--color-ink-soft)]">
                Participants
              </p>
              {filteredItems.matchedScorers.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate(`/results?q=${encodeURIComponent(s.chestNo || s.name)}`);
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left hover:bg-[var(--color-surface)] transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--color-ink)] truncate">
                      {s.name}
                    </p>
                    <p className="text-xs text-[var(--color-ink-soft)] truncate">
                      Chest {s.chestNo} · {s.teamName}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-bold tabular-nums text-[var(--color-sky-700)] shrink-0">
                    {s.totalPoints} pts
                  </span>
                </button>
              ))}
            </div>
          )}

          {filteredItems.matchedResults.length > 0 && (
            <div className="p-2">
              <p className="px-3 py-1.5 text-[11px] font-semibold text-[var(--color-ink-soft)]">
                Published Events
              </p>
              {filteredItems.matchedResults.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    if (onSelectResult) {
                      onSelectResult(r);
                    } else {
                      navigate(`/results?q=${encodeURIComponent(r.programCode || r.programName)}`);
                    }
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left hover:bg-[var(--color-surface)] transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--color-ink)] truncate">
                      {r.programName}
                    </p>
                    <p className="text-xs text-[var(--color-ink-soft)] truncate">
                      {r.programCode} · {r.categoryName || "General"}
                    </p>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-[var(--color-ink-soft)] shrink-0" />
                </button>
              ))}
            </div>
          )}

          {filteredItems.matchedSchedules.length > 0 && (
            <div className="p-2">
              <p className="px-3 py-1.5 text-[11px] font-semibold text-[var(--color-ink-soft)]">
                Stage Slots
              </p>
              {filteredItems.matchedSchedules.map((slot) => (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate("/schedule");
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left hover:bg-[var(--color-surface)] transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--color-ink)] truncate">
                      {slot.programName}
                    </p>
                    <p className="text-xs text-[var(--color-ink-soft)] truncate">
                      {slot.stageName} · {slot.dayLabel} · {slot.startTime}
                    </p>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-[var(--color-ink-soft)] shrink-0" />
                </button>
              ))}
            </div>
          )}

          <div className="p-2">
            <p className="px-3 py-1.5 text-[11px] font-semibold text-[var(--color-ink-soft)]">
              Navigation
            </p>
            {filteredItems.matchedRoutes.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate(item.to);
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left hover:bg-[var(--color-surface)] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon className="h-4 w-4 text-[var(--color-sky-700)] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--color-ink)] truncate">
                        {item.label}
                      </p>
                      <p className="text-xs text-[var(--color-ink-soft)] truncate">
                        {item.sub}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-[var(--color-ink-soft)] shrink-0" />
                </button>
              );
            })}
          </div>

          <div className="p-2">
            <button
              type="button"
              onClick={() => {
                toggleTheme();
                onClose();
              }}
              className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left hover:bg-[var(--color-surface)] transition-colors"
            >
              <div className="flex items-center gap-3">
                {theme === "dark" ? (
                  <Sun className="h-4 w-4 text-[var(--color-gold-500)]" />
                ) : (
                  <Moon className="h-4 w-4 text-[var(--color-sky-700)]" />
                )}
                <span className="text-sm font-semibold text-[var(--color-ink)]">
                  Switch to {theme === "dark" ? "Light" : "Dark"} Appearance
                </span>
              </div>
              <span className="font-mono text-xs text-[var(--color-ink-soft)]">
                Theme
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
