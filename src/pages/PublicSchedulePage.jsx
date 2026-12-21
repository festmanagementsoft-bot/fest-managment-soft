import { useEffect, useMemo, useState } from "react";
import { Calendar, Clock, Coffee, Download, ListOrdered, MapPin, Radio } from "lucide-react";
import { GlassIcon, LiquidGlassPanel } from "../components/LiquidGlass.jsx";
import PublicIdentityHeader from "../components/PublicIdentityHeader.jsx";
import {
  ActionFeedbackBanner,
  EmptyState,
  StatusTag,
} from "../components/UiPrimitives.jsx";
import { useAuth } from "../lib/authContext.jsx";
import {
  formatOrdinal,
  getCachedLogos,
  getCachedPublicCollection,
  getCachedSettings,
  hasCachedPublicCollection,
  subscribeLogos,
  subscribePublicCollection,
  subscribeSettings,
} from "../lib/festivalService.js";
import { exportStageSlipsPdf } from "../lib/festivalExports.js";

export default function PublicSchedulePage() {
  const { activeFestival } = useAuth();
  const isPrathibothsava = activeFestival === "prathibothsava";
  const [settings, setSettings] = useState(() =>
    getCachedSettings(activeFestival),
  );
  const [logos, setLogos] = useState(() => getCachedLogos(activeFestival));
  const [schedules, setSchedules] = useState(() =>
    [...getCachedPublicCollection(activeFestival, "schedules", 200)].sort(
      (a, b) =>
        (a.orderNumber ?? a.sortOrder ?? 0) -
        (b.orderNumber ?? b.sortOrder ?? 0),
    ),
  );
  const [stageFilter, setStageFilter] = useState("all");
  const [stageTypeFilter, setStageTypeFilter] = useState("all");
  const [dayFilter, setDayFilter] = useState("all");
  const [loading, setLoading] = useState(
    () => !hasCachedPublicCollection(activeFestival, "schedules", 200),
  );
  const [loadError, setLoadError] = useState("");
  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    const cachedSchedules = getCachedPublicCollection(
      activeFestival,
      "schedules",
      200,
    );
    setLoading(!hasCachedPublicCollection(activeFestival, "schedules", 200));
    setLoadError("");
    setSettings(getCachedSettings(activeFestival));
    setLogos(getCachedLogos(activeFestival));
    setSchedules(
      [...cachedSchedules].sort(
        (a, b) =>
          (a.orderNumber ?? a.sortOrder ?? 0) -
          (b.orderNumber ?? b.sortOrder ?? 0),
      ),
    );
    setStageFilter("all");
    setStageTypeFilter("all");
    setDayFilter("all");

    const onSubError = () => {
      setLoadError(
        "Unable to refresh stage schedule. Check your network connection.",
      );
      setLoading(false);
    };

    const u1 = subscribeSettings(activeFestival, setSettings, onSubError);
    const uLogos = subscribeLogos(activeFestival, setLogos, onSubError);
    const u2 = subscribePublicCollection(
      activeFestival,
      "schedules",
      (rows) => {
        setSchedules(
          [...rows].sort(
            (a, b) =>
              (a.orderNumber ?? a.sortOrder ?? 0) -
              (b.orderNumber ?? b.sortOrder ?? 0),
          ),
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
      uLogos();
      u2();
    };
  }, [activeFestival, retryToken]);

  const dates = useMemo(
    () =>
      Array.from(
        new Set(
          schedules
            .map((s) => s.eventDate || s.dayLabel)
            .filter(Boolean),
        ),
      ),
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
      const dateVal = s.eventDate || s.dayLabel;
      if (dayFilter !== "all" && dateVal !== dayFilter) return false;
      if (stageFilter !== "all" && s.stageName !== stageFilter) return false;
      if (
        stageTypeFilter !== "all" &&
        (s.stageZone || "Stage") !== stageTypeFilter
      ) {
        return false;
      }
      return true;
    });
  }, [schedules, dayFilter, stageFilter, stageTypeFilter]);

  const hasFilters =
    dayFilter !== "all" || stageFilter !== "all" || stageTypeFilter !== "all";

  return (
    <>
      <PublicIdentityHeader
        settings={settings}
        logos={logos}
        subtitle={
          isPrathibothsava
            ? "Stage & Off-Stage Schedule"
            : "Madrasa Program Sequence & Schedule"
        }
        compact
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 pt-4 pb-16 space-y-8">
        {/* Stage Showcase Banner */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <LiquidGlassPanel interactive className="lg:col-span-8 rounded-[24px] p-6 flex flex-col justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <GlassIcon icon={Calendar} tone="sky" size="md" className="mt-0.5" />
              <div>
                <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
                  {isPrathibothsava
                    ? "One-Day Multi-Stage Schedule"
                    : "Program Sequence & Stage Order"}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[var(--color-ink-soft)] max-w-xl">
                  {isPrathibothsava
                    ? "Live stage and off-stage timings, break slots, and event status."
                    : "Event dates, stage order, off-stage programs, and live status updates."}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-line)] pt-4">
              <p className="text-xs font-medium text-[var(--color-ink-soft)] tabular-nums">
                {schedules.length} total items · {stages.length} stages/halls ·{" "}
                {liveSlots.length} ongoing
              </p>
              <button
                type="button"
                disabled={filtered.length === 0}
                onClick={() =>
                  exportStageSlipsPdf(filtered, settings, activeFestival)
                }
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl liquid-glass-pill-active px-4 py-2 text-xs font-semibold hover:brightness-105 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-4 w-4" />
                <span>Download Schedule PDF</span>
              </button>
            </div>
          </LiquidGlassPanel>

          <LiquidGlassPanel interactive className="lg:col-span-4 rounded-[24px] p-6 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[var(--color-sky-700)]">
                {stages[0] || "Main Stage"}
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
                {liveSlots[0]?.programName || "Live Program Queue"}
              </p>
              <p className="mt-1 text-xs text-[var(--color-ink-soft)]">
                {liveSlots[0]
                  ? `${liveSlots[0].eventDate || liveSlots[0].dayLabel || ""}${
                      isPrathibothsava && liveSlots[0].startTime
                        ? ` · ${liveSlots[0].startTime}`
                        : ` · ${formatOrdinal(liveSlots[0].orderNumber ?? liveSlots[0].sortOrder ?? 1)} on Stage`
                    }`
                  : "Stage updates sync automatically."}
              </p>
            </div>

            <div className="border-t border-[var(--color-line)] pt-3 flex items-center justify-between text-xs font-mono tabular-nums text-[var(--color-ink-soft)]">
              <span>{liveSlots.length} Ongoing</span>
              <span>{stages.length} Venues</span>
            </div>
          </LiquidGlassPanel>
        </section>

        <ActionFeedbackBanner
          error={loadError}
          onDismissError={() => setLoadError("")}
          onRetry={() => setRetryToken((t) => t + 1)}
        />

        {liveSlots.length > 0 && (
          <section aria-label="Currently ongoing" className="space-y-4">
            <div className="flex items-center gap-3">
              <GlassIcon icon={Radio} tone="emerald" size="sm" />
              <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
                Ongoing Programs
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {liveSlots.map((slot) => (
                <LiquidGlassPanel
                  interactive
                  key={`live-${slot.id}`}
                  className="rounded-2xl p-5 flex items-center justify-between gap-4 min-w-0"
                >
                  <div className="min-w-0">
                    <StatusTag status="live" />
                    <h3 className="mt-1 font-display text-xl font-bold text-[var(--color-ink)] truncate">
                      {slot.programName}
                    </h3>
                    <p className="mt-0.5 text-xs text-[var(--color-ink-soft)]">
                      {slot.stageName} ({slot.stageZone || "Stage"}) ·{" "}
                      {slot.zoneType || slot.categoryName || "General"} Zone ·{" "}
                      {slot.eventDate || slot.dayLabel || "00/00/0000"}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    {isPrathibothsava ? (
                      <>
                        <p className="font-mono text-sm font-bold tabular-nums text-[var(--color-sky-950)]">
                          {slot.startTime || "—"}
                        </p>
                        {slot.endTime && (
                          <p className="font-mono text-[11px] tabular-nums text-[var(--color-ink-soft)]">
                            to {slot.endTime}
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="font-mono text-sm font-bold tabular-nums text-[var(--color-sky-950)]">
                        {formatOrdinal(slot.orderNumber ?? slot.sortOrder ?? 1)}
                      </p>
                    )}
                  </div>
                </LiquidGlassPanel>
              ))}
            </div>
          </section>
        )}

        {/* Filters */}
        <section className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-line)] pb-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDayFilter("all")}
              className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                dayFilter === "all"
                  ? "liquid-glass-pill-active"
                  : "liquid-glass-input text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
              }`}
            >
              All Dates ({schedules.length})
            </button>
            {dates.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDayFilter(d)}
                className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-mono font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  dayFilter === d
                    ? "liquid-glass-pill-active"
                    : "liquid-glass-input text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                }`}
              >
                {d}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={stageTypeFilter}
              onChange={(e) => setStageTypeFilter(e.target.value)}
              aria-label="Filter Stage or Off Stage"
              className="min-h-[40px] rounded-lg liquid-glass-input px-3 py-2 text-xs font-semibold text-[var(--color-ink)]"
            >
              <option value="all">Stage &amp; Off Stage</option>
              <option value="Stage">Stage Only</option>
              <option value="Off Stage">Off Stage Only</option>
            </select>

            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              aria-label="Filter by stage"
              className="min-h-[40px] rounded-lg liquid-glass-input px-3.5 py-2 text-xs font-semibold text-[var(--color-ink)]"
            >
              <option value="all">All Stages &amp; Halls</option>
              {stages.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* Chronological / Sequential Schedule Ledger */}
        <LiquidGlassPanel className="divide-y divide-[var(--color-line)] rounded-[24px] overflow-hidden">
          {loading && schedules.length === 0 ? (
            <div className="p-8 space-y-3">
              {[1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-14 rounded-xl bg-[var(--color-surface-muted)] opacity-70"
                />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={Calendar}
              title="No schedule items match the selected filter."
              description="Try switching dates, Stage/Off-Stage, or selecting all stages."
              actionLabel={hasFilters ? "Clear filters" : ""}
              onAction={
                hasFilters
                  ? () => {
                      setDayFilter("all");
                      setStageFilter("all");
                      setStageTypeFilter("all");
                    }
                  : undefined
              }
            />
          ) : (
            filtered.map((item) => {
              const stageTypeLabel = item.stageZone || "Stage";
              const zoneLabel = item.zoneType || item.categoryName || "General";
              const dateDisplay = item.eventDate || item.dayLabel || "00/00/0000";
              const orderLabel = formatOrdinal(
                item.orderNumber ?? item.sortOrder ?? 1,
              );
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between hover:bg-[var(--color-surface-muted)]/60 transition-colors"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5 min-w-0">
                    <div className="flex items-center gap-3 sm:w-56 shrink-0">
                      {item.isBreak ? (
                        <GlassIcon icon={Coffee} tone="amber" size="sm" />
                      ) : isPrathibothsava ? (
                        <GlassIcon icon={Clock} tone="sky" size="sm" />
                      ) : (
                        <GlassIcon icon={ListOrdered} tone="indigo" size="sm" />
                      )}
                      <div className="min-w-0">
                        <p className="font-mono text-sm font-bold tabular-nums text-[var(--color-sky-900)]">
                          {isPrathibothsava
                            ? item.startTime
                              ? `${item.startTime}${item.endTime ? ` – ${item.endTime}` : ""}`
                              : "Time TBD"
                            : stageTypeLabel === "Stage"
                              ? `${orderLabel} Stage Program`
                              : "Off Stage (Between Classes)"}
                        </p>
                        <p className="font-mono text-xs text-[var(--color-ink-soft)]">
                          {dateDisplay}
                        </p>
                      </div>
                    </div>

                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-[var(--color-ink)] truncate">
                        {item.isBreak ? `Break · ${item.programName}` : item.programName}
                      </h3>
                      <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--color-ink-soft)]">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-[var(--color-sky-700)] shrink-0" />
                          <span>
                            {item.stageName} ({stageTypeLabel})
                          </span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{zoneLabel} Zone</span>
                        {item.stageChangeNote && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-amber-700 dark:text-amber-300">
                              {item.stageChangeNote}
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  <StatusTag
                    status={item.status}
                    className="shrink-0 self-start sm:self-auto"
                  />
                </div>
              );
            })
          )}
        </LiquidGlassPanel>
      </main>
    </>
  );
}
