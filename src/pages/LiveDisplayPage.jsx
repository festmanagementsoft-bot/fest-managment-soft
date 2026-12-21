import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ChevronRight,
  Clock,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  Play,
  Radio,
  Sun,
  Trophy,
} from "lucide-react";
import { LiquidGlassPanel, ProgressRing } from "../components/LiquidGlass.jsx";
import { LogoStrip } from "../components/PublicIdentityHeader.jsx";
import { EmptyState } from "../components/UiPrimitives.jsx";
import { useAuth } from "../lib/authContext.jsx";
import {
  computeTeamLeaderboard,
  FESTIVAL_EDITIONS,
  formatPoints,
  formatProgramNumber,
  getCachedLogos,
  getCachedPublicCollection,
  getCachedPublishedResults,
  getCachedSettings,
  resolveFestivalZones,
  subscribeLogos,
  subscribePublicCollection,
  subscribePublishedResults,
  subscribeSettings,
} from "../lib/festivalService.js";
import { setTheme, useTheme } from "../lib/themeStore.js";

const SLIDE_TITLES = [
  "Team Championship Standings",
  "Zone Leaders Breakdown",
  "Live & Upcoming Stages",
];

function computeZoneLeaders(teams, results, categories, zonesList) {
  const catById = new Map(categories.map((c) => [c.id, c]));
  return zonesList.map((zone) => {
    const zoneResults = results.filter((r) => {
      const cat = catById.get(r.categoryId);
      const resZone = String(r.zoneType || cat?.zoneType || cat?.name || "").trim();
      return resZone.toLowerCase() === zone.toLowerCase();
    });
    const ranked = computeTeamLeaderboard(teams, zoneResults);
    return {
      zone,
      resultCount: zoneResults.length,
      ranked: ranked.slice(0, 4),
      maxPts: Math.max(1, ...ranked.map((t) => Number(t.totalPoints || 0))),
    };
  });
}

export default function LiveDisplayPage() {
  const { activeFestival } = useAuth();
  const theme = useTheme();
  const [settings, setSettings] = useState(() => getCachedSettings(activeFestival));
  const [logos, setLogos] = useState(() => getCachedLogos(activeFestival));
  const [teams, setTeams] = useState(() =>
    getCachedPublicCollection(activeFestival, "teams", 50),
  );
  const [categories, setCategories] = useState(() =>
    getCachedPublicCollection(activeFestival, "categories", 50),
  );
  const [programs, setPrograms] = useState(() =>
    getCachedPublicCollection(activeFestival, "programs", 250),
  );
  const [schedules, setSchedules] = useState(() =>
    getCachedPublicCollection(activeFestival, "schedules", 250),
  );
  const [results, setResults] = useState(
    () => getCachedPublishedResults(activeFestival, 250).items,
  );

  const [slideIndex, setSlideIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }),
  );

  useEffect(() => {
    const timer = setInterval(() => {
      setClockText(
        new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
      );
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (paused) return undefined;
    const timer = setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % SLIDE_TITLES.length);
    }, 8000);
    return () => clearInterval(timer);
  }, [paused]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  useEffect(() => {
    setSettings(getCachedSettings(activeFestival));
    setLogos(getCachedLogos(activeFestival));
    setTeams(getCachedPublicCollection(activeFestival, "teams", 50));
    setCategories(getCachedPublicCollection(activeFestival, "categories", 50));
    setPrograms(getCachedPublicCollection(activeFestival, "programs", 250));
    setSchedules(getCachedPublicCollection(activeFestival, "schedules", 250));
    setResults(getCachedPublishedResults(activeFestival, 250).items);

    const unsubSettings = subscribeSettings(activeFestival, setSettings);
    const unsubLogos = subscribeLogos(activeFestival, setLogos);
    const unsubTeams = subscribePublicCollection(activeFestival, "teams", setTeams, 50);
    const unsubCats = subscribePublicCollection(
      activeFestival,
      "categories",
      setCategories,
      50,
    );
    const unsubPrograms = subscribePublicCollection(
      activeFestival,
      "programs",
      setPrograms,
      250,
    );
    const unsubSchedules = subscribePublicCollection(
      activeFestival,
      "schedules",
      setSchedules,
      250,
    );
    const unsubResults = subscribePublishedResults(activeFestival, setResults, 250);

    return () => {
      unsubSettings();
      unsubLogos();
      unsubTeams();
      unsubCats();
      unsubPrograms();
      unsubSchedules();
      unsubResults();
    };
  }, [activeFestival]);

  const zonesList = useMemo(
    () => resolveFestivalZones(settings, categories),
    [settings, categories],
  );

  const leaderboard = useMemo(
    () => computeTeamLeaderboard(teams, results),
    [teams, results],
  );

  const zoneLeaders = useMemo(
    () => computeZoneLeaders(teams, results, categories, zonesList),
    [teams, results, categories, zonesList],
  );

  const stageSummary = useMemo(() => {
    const liveSlots = schedules.filter((s) => s.status === "live");
    const upNextSlots = schedules.filter((s) => s.status === "scheduled").slice(0, 6);
    return { liveSlots, upNextSlots };
  }, [schedules]);

  const recentResults = useMemo(() => {
    return [...results]
      .sort((a, b) => {
        const ta = a.publishedAt?.toMillis?.() || 0;
        const tb = b.publishedAt?.toMillis?.() || 0;
        return tb - ta;
      })
      .slice(0, 4);
  }, [results]);

  const totalPrograms = Math.max(programs.length, results.length);
  const progressPct =
    totalPrograms > 0 ? Math.round((results.length / totalPrograms) * 100) : 0;
  const maxLeaderboardPts = Math.max(
    1,
    ...leaderboard.map((t) => Number(t.totalPoints || 0)),
  );
  const editionLabel = FESTIVAL_EDITIONS[activeFestival]?.label || activeFestival;

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial in embedded iframes
    }
  };

  return (
    <div className="min-h-screen flex flex-col text-[var(--color-ink)] px-4 sm:px-6 lg:px-8 py-4 sm:py-6 max-w-[1440px] w-full mx-auto gap-5">
      {/* Top Auditorium Header */}
      <LiquidGlassPanel className="rounded-2xl px-4 py-3 sm:px-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <LogoStrip
            settings={settings}
            logos={logos}
            size="sm"
            showFallbackEmblem
            maxLogos={2}
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-[#16A34A] uppercase tracking-wider whitespace-nowrap">
                <Radio className="h-3.5 w-3.5 shrink-0" />
                Live Auditorium Display
              </span>
              <span className="hidden sm:inline font-mono text-[11px] text-[var(--color-ink-soft)]">
                · {editionLabel}
              </span>
            </div>
            <h1 className="font-display text-lg sm:text-2xl font-bold text-[var(--color-sky-950)] truncate">
              {settings.festivalTitle || "Arts & Literature Festival"}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="hidden sm:flex items-center gap-3 pr-2 border-r border-[var(--color-line)]">
            <div className="text-right">
              <p className="font-mono text-sm font-bold tabular-nums text-[var(--color-sky-950)]">
                {clockText}
              </p>
              <p className="font-mono text-[11px] text-[var(--color-ink-soft)] tabular-nums">
                {results.length}/{totalPrograms} Published
              </p>
            </div>
            <ProgressRing value={progressPct} size={40} strokeWidth={4} />
          </div>

          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? "Resume slide rotation" : "Pause slide rotation"}
            className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-2 min-h-[36px] text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap"
          >
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{paused ? "Resume" : "Pause"}</span>
          </button>

          <button
            type="button"
            onClick={() => setSlideIndex((prev) => (prev + 1) % SLIDE_TITLES.length)}
            aria-label="Next slide"
            className="inline-flex items-center gap-1 rounded-lg liquid-glass-pill-active px-3 py-2 min-h-[36px] text-xs font-semibold hover:brightness-105 whitespace-nowrap"
          >
            <span>Next Slide</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            aria-label="Toggle Light or Dark display"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg liquid-glass-input hover:border-[var(--color-sky-700)]"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-lg liquid-glass-input hover:border-[var(--color-sky-700)]"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>

          <Link
            to="/"
            className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-3 py-2 min-h-[36px] text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Hub</span>
          </Link>
        </div>
      </LiquidGlassPanel>

      {/* Slide Selector Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {SLIDE_TITLES.map((label, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => setSlideIndex(idx)}
              className={`rounded-xl px-3.5 py-2 min-h-[36px] text-xs font-semibold whitespace-nowrap ${
                slideIndex === idx
                  ? "liquid-glass-pill-active"
                  : "liquid-glass-input text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
              }`}
            >
              {idx + 1}. {label}
            </button>
          ))}
        </div>
        <span className="font-mono text-[11px] text-[var(--color-ink-soft)]">
          {paused ? "Auto-cycle paused" : "Auto-cycling every 8s"}
        </span>
      </div>

      {/* Main Projector Stage */}
      <div className="flex-1 flex flex-col gap-5">
        {slideIndex === 0 && (
          <LiquidGlassPanel className="rounded-3xl p-5 sm:p-7 space-y-5 flex-1">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--color-line)] pb-4">
              <div className="flex items-center gap-2.5">
                <Trophy className="h-5 w-5 text-amber-500 shrink-0" />
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[var(--color-sky-950)]">
                  Overall Team Championship Standings
                </h2>
              </div>
              <span className="font-mono text-xs font-semibold text-[var(--color-ink-soft)] tabular-nums">
                {results.length} published programs
              </span>
            </div>

            {leaderboard.length === 0 ? (
              <EmptyState
                icon={Trophy}
                title="No team standings yet"
                description="Teams and published scores will project here automatically in real time."
              />
            ) : (
              <div className="space-y-4">
                {leaderboard.map((team, idx) => {
                  const pct = Math.max(
                    4,
                    Math.round((Number(team.totalPoints || 0) / maxLeaderboardPts) * 100),
                  );
                  return (
                    <div
                      key={team.id}
                      className="rounded-2xl border border-[var(--color-line)] bg-[var(--color-surface-muted)]/45 p-4 sm:p-5 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="font-mono text-xl sm:text-2xl font-extrabold tabular-nums text-[var(--color-sky-700)] w-10 shrink-0">
                            #{idx + 1}
                          </span>
                          <span
                            className="h-4 w-4 rounded shrink-0"
                            style={{ backgroundColor: team.color || "#0284C7" }}
                          />
                          <div className="min-w-0">
                            <p className="font-display text-lg sm:text-xl font-bold text-[var(--color-sky-950)] truncate">
                              {team.name}
                            </p>
                            <p className="font-mono text-xs text-[var(--color-ink-soft)] tabular-nums">
                              1st: {team.firstCount} · 2nd: {team.secondCount} · 3rd:{" "}
                              {team.thirdCount}
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="font-mono text-2xl sm:text-3xl font-extrabold tabular-nums text-[var(--color-sky-950)]">
                            {formatPoints(team.totalPoints)}
                          </p>
                          <p className="text-[11px] font-semibold text-[var(--color-ink-soft)]">
                            POINTS
                          </p>
                        </div>
                      </div>

                      <div className="h-3 w-full rounded-full bg-[var(--color-line)] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: team.color || "var(--color-sky-700)",
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </LiquidGlassPanel>
        )}

        {slideIndex === 1 && (
          <div
            className={`grid grid-cols-1 gap-4 flex-1 ${
              zoneLeaders.length <= 1
                ? "lg:grid-cols-1"
                : zoneLeaders.length === 2
                  ? "md:grid-cols-2"
                  : "md:grid-cols-2 lg:grid-cols-3"
            }`}
          >
            {zoneLeaders.map((zl) => (
              <LiquidGlassPanel
                key={zl.zone}
                className="rounded-2xl p-5 space-y-4 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 border-b border-[var(--color-line)] pb-3">
                    <h2 className="font-display text-lg font-bold text-[var(--color-sky-950)]">
                      {zl.zone}
                    </h2>
                    <span className="font-mono text-xs font-semibold text-[var(--color-ink-soft)] tabular-nums">
                      {zl.resultCount} results
                    </span>
                  </div>

                  {zl.ranked.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[var(--color-ink-soft)]">
                      No published results in {zl.zone} yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {zl.ranked.map((t, i) => (
                        <div key={t.id} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold truncate">
                              <span className="font-mono text-[var(--color-sky-700)] mr-1.5">
                                #{i + 1}
                              </span>
                              {t.name}
                            </span>
                            <span className="font-mono font-bold tabular-nums shrink-0">
                              {formatPoints(t.totalPoints)} pts
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[var(--color-line)] overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{
                                width: `${Math.max(
                                  4,
                                  Math.round((Number(t.totalPoints || 0) / zl.maxPts) * 100),
                                )}%`,
                                backgroundColor: t.color || "var(--color-sky-700)",
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </LiquidGlassPanel>
            ))}
          </div>
        )}

        {slideIndex === 2 && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 flex-1">
            <LiquidGlassPanel className="rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-[var(--color-line)] pb-3">
                <span className="inline-flex items-center gap-2 font-display text-lg font-bold text-[#16A34A]">
                  <Radio className="h-4.5 w-4.5" />
                  On Stage Now
                </span>
                <span className="font-mono text-xs text-[var(--color-ink-soft)] tabular-nums">
                  {stageSummary.liveSlots.length} live
                </span>
              </div>

              {stageSummary.liveSlots.length === 0 ? (
                <EmptyState
                  icon={Radio}
                  title="No live stages marked right now"
                  description="Mark any stage slot as Live in Schedule to spotlight it here."
                />
              ) : (
                <div className="space-y-3">
                  {stageSummary.liveSlots.map((slot) => (
                    <div
                      key={slot.id}
                      className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-bold text-[#16A34A]">
                          {slot.stageName || "Main Stage"} · {slot.timeSlot || "Live"}
                        </p>
                        <p className="mt-0.5 font-display text-base font-bold text-[var(--color-sky-950)] truncate">
                          {slot.programName}
                        </p>
                        {slot.categoryName && (
                          <p className="text-xs text-[var(--color-ink-soft)]">
                            {slot.categoryName}
                          </p>
                        )}
                      </div>
                      <span className="font-mono text-xs font-bold text-[#16A34A] uppercase shrink-0">
                        LIVE
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </LiquidGlassPanel>

            <LiquidGlassPanel className="rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-[var(--color-line)] pb-3">
                <span className="inline-flex items-center gap-2 font-display text-lg font-bold text-[var(--color-sky-950)]">
                  <Clock className="h-4.5 w-4.5 text-[var(--color-sky-700)]" />
                  Up Next
                </span>
                <span className="font-mono text-xs text-[var(--color-ink-soft)] tabular-nums">
                  {stageSummary.upNextSlots.length} upcoming
                </span>
              </div>

              {stageSummary.upNextSlots.length === 0 ? (
                <EmptyState
                  icon={Clock}
                  title="No upcoming slots queued"
                  description="Upcoming stage items will appear here automatically."
                />
              ) : (
                <div className="divide-y divide-[var(--color-line)]">
                  {stageSummary.upNextSlots.map((slot) => (
                    <div
                      key={slot.id}
                      className="py-3 flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold truncate">{slot.programName}</p>
                        <p className="text-xs text-[var(--color-ink-soft)] truncate">
                          {slot.stageName || "Stage"} · {slot.categoryName || ""}
                        </p>
                      </div>
                      <span className="font-mono text-xs font-semibold text-[var(--color-sky-700)] shrink-0">
                        {slot.timeSlot || "TBA"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </LiquidGlassPanel>
          </div>
        )}

        {/* Latest Published Results Ticker */}
        <LiquidGlassPanel className="rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-ink-soft)]">
              Latest Announced Results
            </h3>
            <Link
              to="/results"
              className="text-xs font-semibold text-[var(--color-sky-700)] hover:underline whitespace-nowrap shrink-0"
            >
              All Results →
            </Link>
          </div>

          {recentResults.length === 0 ? (
            <p className="text-xs text-[var(--color-ink-soft)] py-2">
              Published competition winners will stream here immediately after Mark Entry publication.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {recentResults.map((res) => (
                <div
                  key={res.id}
                  className="rounded-xl border border-[var(--color-line)] bg-[var(--color-surface-muted)]/45 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold text-[var(--color-sky-700)] tabular-nums">
                      {formatProgramNumber(res.programCode)}
                    </span>
                    <span className="text-[11px] text-[var(--color-ink-soft)] truncate">
                      {res.categoryName || res.zoneType || ""}
                    </span>
                  </div>
                  <p className="font-display text-sm font-bold text-[var(--color-sky-950)] truncate">
                    {res.programName}
                  </p>
                  <div className="space-y-1 text-xs">
                    {(res.winners || []).slice(0, 3).map((w, i) => (
                      <div key={i} className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium">
                          <span className="font-mono text-[11px] text-[var(--color-sky-700)] mr-1">
                            #{w.rank || i + 1}
                          </span>
                          {w.participantName}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--color-ink-soft)] shrink-0">
                          {w.teamName}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </LiquidGlassPanel>
      </div>
    </div>
  );
}
