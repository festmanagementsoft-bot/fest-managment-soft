import { useEffect, useMemo, useState } from "react";
import { Calendar, Clock, Download, MapPin, Radio } from "lucide-react";
import CommandPalette from "../components/CommandPalette.jsx";
import { LiquidGlassPanel } from "../components/LiquidGlass.jsx";
import PublicHeader, { PublicFooter } from "../components/PublicHeader.jsx";
import PublicIdentityHeader from "../components/PublicIdentityHeader.jsx";
import { useAuth } from "../lib/authContext.jsx";
import {
  getDefaultSettings,
  subscribePublicCollection,
  subscribeSettings,
} from "../lib/festivalService.js";
import { exportStageSlipsPdf } from "../lib/festivalExports.js";

export default function PublicSchedulePage() {
  const { activeFestival } = useAuth();
  const [settings, setSettings] = useState(() =>
    getDefaultSettings(activeFestival),
  );
  const [schedules, setSchedules] = useState([]);
  const [stageFilter, setStageFilter] = useState("all");
  const [dayFilter, setDayFilter] = useState("all");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    setLoading(true);
    setLoadError("");
    setSettings(getDefaultSettings(activeFestival));
    setSchedules([]);
    setStageFilter("all");
    setDayFilter("all");

    const onSubError = () => {
      setLoadError("Unable to refresh stage schedule. Check your network connection.");
      setLoading(false);
    };

    const u1 = subscribeSettings(activeFestival, setSettings, onSubError);
    const u2 = subscribePublicCollection(
      activeFestival,
      "schedules",
      (rows) => {
        setSchedules(
          [...rows].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
        );
        setLoading(false);
      },
      200,
      onSubError,
    );
    const timer = setTimeout(() => setLoading(false), 1200);
    return () => {
      clearTimeout(timer);
      u1();
      u2();
    };
  }, [activeFestival]);

  const days = useMemo(
    () => Array.from(new Set(schedules.map((s) => s.dayLabel).filter(Boolean))),
    [schedules],
  );
  const stages = useMemo(
    () => Array.from(new Set(schedules.map((s) => s.stageName).filter(Boolean))),
    [schedules],
  );

  const liveSlots = useMemo(
    () => schedules.filter((s) => s.status === "live"),
    [schedules],
  );

  const filtered = useMemo(() => {
    return schedules.filter((s) => {
      if (dayFilter !== "all" && s.dayLabel !== dayFilter) return false;
      if (stageFilter !== "all" && s.stageName !== stageFilter) return false;
      return true;
    });
  }, [schedules, dayFilter, stageFilter]);

  return (
    <div className="min-h-screen flex flex-col text-[var(--color-ink)] overflow-x-clip">
      <PublicHeader
        brandTitle={settings.festivalTitle}
        onOpenSearch={() => setPaletteOpen(true)}
      />

      <PublicIdentityHeader
        settings={settings}
        subtitle="Stage Schedule & Program Call Times"
        compact
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 pt-4 pb-16 space-y-8">
        {/* Stage Showcase Banner */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <LiquidGlassPanel className="lg:col-span-8 rounded-3xl p-6 flex flex-col justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <Calendar className="h-5 w-5 text-[var(--color-sky-700)] shrink-0 mt-1" />
              <div>
                <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
                  Stage Schedule &amp; Call Times
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[var(--color-ink-soft)] max-w-xl">
                  Chronological stage schedule across all venues, auditoriums, and judging sessions. Export printable A4 stage call slips directly.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-line)] pt-4">
              <p className="text-xs font-medium text-[var(--color-ink-soft)] tabular-nums">
                {schedules.length} total slots · {stages.length} active stages ·{" "}
                {liveSlots.length} on stage now
              </p>
              <button
                type="button"
                disabled={filtered.length === 0}
                onClick={() => exportStageSlipsPdf(filtered, settings)}
                className="inline-flex items-center gap-2 rounded-xl liquid-glass-pill-active px-4 py-2 text-xs font-semibold hover:brightness-105 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-4 w-4" />
                <span>Download Schedule PDF</span>
              </button>
            </div>
          </LiquidGlassPanel>

          <LiquidGlassPanel className="lg:col-span-4 rounded-3xl p-6 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[var(--color-sky-700)]">
                {stages[0] || "Main Auditorium"}
              </p>
              <Radio
                className={`h-4 w-4 shrink-0 ${
                  liveSlots.length > 0
                    ? "text-[#16A34A]"
                    : "text-[var(--color-sky-700)]"
                }`}
              />
            </div>

            <div>
              <p className="font-display text-xl font-bold text-[var(--color-sky-950)] leading-snug text-balance">
                {liveSlots[0]?.programName || "Live Stage Program Queue"}
              </p>
              <p className="mt-1 text-xs text-[var(--color-ink-soft)]">
                {liveSlots[0]
                  ? `${liveSlots[0].dayLabel || ""} · ${liveSlots[0].startTime || ""}`
                  : "Stage updates sync automatically."}
              </p>
            </div>

            <div className="border-t border-[var(--color-line)] pt-3 flex items-center justify-between text-xs font-mono tabular-nums text-[var(--color-ink-soft)]">
              <span>{liveSlots.length} Live Now</span>
              <span>{stages.length} Venues</span>
            </div>
          </LiquidGlassPanel>
        </section>

        {loadError && (
          <div className="rounded-2xl border border-[var(--color-rose-500)]/40 bg-[var(--color-rose-100)] px-4 py-2.5 text-xs font-semibold text-[var(--color-rose-700)]">
            {loadError}
          </div>
        )}

        {liveSlots.length > 0 && (
          <section aria-label="Currently on stage" className="space-y-4">
            <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)] flex items-center gap-2.5">
              <Radio className="h-4 w-4 text-[#16A34A] shrink-0" />
              <span>Currently On Stage</span>
            </h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {liveSlots.map((slot) => (
                <LiquidGlassPanel
                  key={`live-${slot.id}`}
                  className="rounded-3xl p-5 flex items-center justify-between gap-4 min-w-0"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#16A34A]">
                      On Stage Now · {slot.stageName}
                    </p>
                    <h3 className="mt-1 font-display text-xl font-bold text-[var(--color-ink)] truncate">
                      {slot.programName}
                    </h3>
                    <p className="mt-0.5 text-xs text-[var(--color-ink-soft)]">
                      {slot.categoryName || "General"} · {slot.dayLabel}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono text-sm font-bold tabular-nums text-[var(--color-sky-950)]">
                      {slot.startTime}
                    </p>
                    {slot.endTime && (
                      <p className="font-mono text-[11px] tabular-nums text-[var(--color-ink-soft)]">
                        to {slot.endTime}
                      </p>
                    )}
                  </div>
                </LiquidGlassPanel>
              ))}
            </div>
          </section>
        )}

        {/* Day & Stage Filters */}
        <section className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-line)] pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDayFilter("all")}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                dayFilter === "all"
                  ? "liquid-glass-pill-active"
                  : "liquid-glass-input text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
              }`}
            >
              All Days ({schedules.length})
            </button>
            {days.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDayFilter(d)}
                className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  dayFilter === d
                    ? "liquid-glass-pill-active"
                    : "liquid-glass-input text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                }`}
              >
                {d}
              </button>
            ))}
          </div>

          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            aria-label="Filter by stage"
            className="rounded-xl liquid-glass-input px-4 py-2 text-xs font-semibold text-[var(--color-ink)]"
          >
            <option value="all">All Stages &amp; Halls</option>
            {stages.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </section>

        {/* Chronological Schedule Ledger */}
        <LiquidGlassPanel className="divide-y divide-[var(--color-line)] rounded-3xl overflow-hidden">
          {loading && schedules.length === 0 ? (
            <div className="p-8 space-y-3">
              {[1, 2, 3].map((idx) => (
                <div key={idx} className="h-14 rounded-2xl bg-[var(--color-surface)] opacity-70" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center">
              <Calendar className="mx-auto h-6 w-6 text-[var(--color-sky-700)]" />
              <p className="mt-3 text-sm font-semibold text-[var(--color-ink)]">
                No schedule slots match the selected filter.
              </p>
              <p className="mt-1 text-xs text-[var(--color-ink-soft)]">
                Try switching days or selecting all stages.
              </p>
            </div>
          ) : (
            filtered.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between hover:bg-[var(--color-surface)] transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5 min-w-0">
                  <div className="flex items-center gap-3 sm:w-52 shrink-0">
                    <Clock className="h-4 w-4 text-[var(--color-sky-700)] shrink-0" />
                    <div className="min-w-0">
                      <p className="font-mono text-sm font-bold tabular-nums text-[var(--color-sky-900)]">
                        {item.startTime}
                        {item.endTime ? ` – ${item.endTime}` : ""}
                      </p>
                      <p className="text-xs text-[var(--color-ink-soft)]">
                        {item.dayLabel}
                      </p>
                    </div>
                  </div>

                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-[var(--color-ink)] truncate">
                      {item.programName}
                    </h3>
                    <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--color-ink-soft)]">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3 text-[var(--color-sky-700)] shrink-0" />
                        <span>{item.stageName}</span>
                      </span>
                      {item.categoryName && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{item.categoryName}</span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <span
                  className={`font-mono text-xs font-bold shrink-0 self-start sm:self-auto ${
                    item.status === "live"
                      ? "text-[#16A34A]"
                      : item.status === "completed"
                        ? "text-[var(--color-ink-soft)]"
                        : "text-[var(--color-sky-700)]"
                  }`}
                >
                  {item.status === "live"
                    ? "On Stage Now"
                    : item.status === "completed"
                      ? "Completed"
                      : "Scheduled"}
                </span>
              </div>
            ))
          )}
        </LiquidGlassPanel>
      </main>

      <PublicFooter settings={settings} />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        mode="public"
        schedules={schedules}
      />
    </div>
  );
}
