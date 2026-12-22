import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ChevronRight,
  Clock,
  Crown,
  Flame,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Radio,
  Trophy,
} from "lucide-react";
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
  subscribeLogos,
  subscribePublicCollection,
  subscribePublishedResults,
  subscribeSettings,
} from "../lib/festivalService.js";
import {
  buildLiveDisplaySlides,
  computeCategoryStandings,
  formatRelativeResultTime,
} from "../lib/publicHubAnalytics.ts";

const SLIDE_DURATION_MS = 8000;

export default function LiveDisplayPage() {
  const { activeFestival } = useAuth();
  const [settings, setSettings] = useState(() =>
    getCachedSettings(activeFestival),
  );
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
    setSlideIndex(0);

    const unsubSettings = subscribeSettings(activeFestival, setSettings);
    const unsubLogos = subscribeLogos(activeFestival, setLogos);
    const unsubTeams = subscribePublicCollection(
      activeFestival,
      "teams",
      setTeams,
      50,
    );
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
    const unsubResults = subscribePublishedResults(
      activeFestival,
      setResults,
      250,
    );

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

  const leaderboard = useMemo(
    () => computeTeamLeaderboard(teams, results),
    [teams, results],
  );

  const categoryStandings = useMemo(
    () => computeCategoryStandings(teams, results, categories),
    [teams, results, categories],
  );

  const slides = useMemo(
    () =>
      buildLiveDisplaySlides(categoryStandings, {
        includeStageSlide: schedules.length > 0,
      }),
    [categoryStandings, schedules.length],
  );

  const safeSlideIndex =
    slides.length > 0 ? slideIndex % slides.length : 0;
  const activeSlide = slides[safeSlideIndex] || {
    id: "championship",
    type: "championship",
    title: "Team Championship",
    categoryName: null,
  };

  useEffect(() => {
    if (paused || slides.length <= 1) return undefined;
    const timer = setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % slides.length);
    }, SLIDE_DURATION_MS);
    return () => clearInterval(timer);
  }, [paused, slides.length]);

  const activeCategoryData = useMemo(() => {
    if (!activeSlide.categoryKey) return null;
    return (
      categoryStandings.find((c) => c.key === activeSlide.categoryKey) || null
    );
  }, [categoryStandings, activeSlide.categoryKey]);

  const stageSummary = useMemo(() => {
    const liveSlots = schedules.filter((s) => s.status === "live");
    const upNextSlots = schedules
      .filter((s) => s.status === "scheduled")
      .slice(0, 6);
    return { liveSlots, upNextSlots };
  }, [schedules]);

  const recentResults = useMemo(() => {
    return [...results]
      .sort((a, b) => {
        const ta = a.publishedAt?.toMillis?.() || 0;
        const tb = b.publishedAt?.toMillis?.() || 0;
        return tb - ta;
      })
      .slice(0, 8);
  }, [results]);

  const totalPrograms = Math.max(programs.length, results.length);
  const pendingPrograms = Math.max(0, totalPrograms - results.length);
  const progressPct =
    totalPrograms > 0 ? Math.round((results.length / totalPrograms) * 100) : 0;
  const maxLeaderboardPts = Math.max(
    1,
    ...leaderboard.map((t) => Number(t.totalPoints || 0)),
  );
  const editionLabel =
    FESTIVAL_EDITIONS[activeFestival]?.label || activeFestival;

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
    <div className="live-arena-shell min-h-screen flex flex-col justify-between gap-4 px-4 sm:px-6 lg:px-8 py-4 sm:py-5 text-slate-100">
      <div className="mx-auto w-full max-w-[1440px] flex-1 flex flex-col justify-between gap-4">
        {/* Top Broadcast Header */}
        <header className="rounded-2xl border border-white/10 bg-slate-900/75 backdrop-blur-xl px-4 py-3 sm:px-6 flex flex-wrap items-center justify-between gap-4 shadow-2xl">
          <div className="flex items-center gap-3.5 min-w-0">
            <LogoStrip
              settings={settings}
              logos={logos}
              size="sm"
              showFallbackEmblem
              maxLogos={2}
            />
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-2xl font-extrabold tracking-tight text-white uppercase truncate">
                {settings.festivalTitle || "MEELAD CHAMPIONSHIP"}
              </h1>
              <div className="mt-0.5 flex flex-wrap items-center gap-2">
                <span className="rounded-md border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-amber-300 uppercase">
                  LIVE CHAMPIONSHIP
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300 uppercase">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  LIVE
                </span>
                <span className="hidden md:inline font-mono text-[11px] text-slate-400">
                  {editionLabel}
                </span>
              </div>
            </div>
          </div>

          {/* 4 Right Broadcast Telemetry Metrics + Compact Controls */}
          <div className="flex flex-wrap items-center gap-3 sm:gap-5 shrink-0">
            <div className="hidden lg:flex items-center gap-4 border-r border-white/10 pr-5">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Completed Programs
                </p>
                <p className="font-display text-lg font-extrabold tabular-nums text-amber-400">
                  {results.length} / {totalPrograms}
                </p>
              </div>
              <div className="h-7 w-px bg-white/10" />
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Overall Progress
                </p>
                <p className="font-display text-lg font-extrabold tabular-nums text-emerald-400">
                  {progressPct}%
                </p>
              </div>
              <div className="h-7 w-px bg-white/10" />
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Pending Results
                </p>
                <p className="font-display text-lg font-extrabold tabular-nums text-white">
                  {pendingPrograms}
                </p>
              </div>
              <div className="h-7 w-px bg-white/10" />
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Last Updated
                </p>
                <p className="font-mono text-sm font-bold tabular-nums text-slate-200">
                  {clockText}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={
                  paused ? "Resume slide rotation" : "Pause slide rotation"
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 min-h-[36px] text-xs font-semibold text-slate-200 hover:bg-white/10 whitespace-nowrap"
              >
                {paused ? (
                  <Play className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Pause className="h-3.5 w-3.5 text-amber-400" />
                )}
                <span className="hidden sm:inline">
                  {paused ? "Resume" : "Pause"}
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setSlideIndex((prev) =>
                    slides.length > 0 ? (prev + 1) % slides.length : 0,
                  )
                }
                aria-label="Next slide"
                className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-3.5 py-2 min-h-[36px] text-xs font-semibold text-white hover:brightness-110 whitespace-nowrap"
              >
                <span>Next Slide</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={
                  isFullscreen ? "Exit fullscreen" : "Enter fullscreen"
                }
                className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/10"
              >
                {isFullscreen ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </button>

              <Link
                to="/"
                className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2 min-h-[36px] text-xs font-semibold text-slate-200 hover:bg-white/10 whitespace-nowrap"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Hub</span>
              </Link>
            </div>
          </div>
        </header>

        {/* Rotator Title Bar & Animated Golden Progress Track */}
        <section className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-amber-400 shrink-0">
                <Trophy className="h-4 w-4" />
              </span>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white truncate">
                {activeSlide.title}
              </h2>
              {activeSlide.categoryName && (
                <span className="rounded-lg border border-violet-400/40 bg-violet-500/20 px-2.5 py-0.5 font-mono text-xs font-bold uppercase tracking-wider text-violet-200">
                  {activeSlide.categoryName}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {slides.slice(0, 7).map((slide, idx) => {
                const isActive = idx === safeSlideIndex;
                return (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => setSlideIndex(idx)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      isActive
                        ? "bg-amber-400 text-slate-950 font-bold"
                        : "border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
                    }`}
                  >
                    {slide.categoryName
                      ? `${slide.type === "catLeaders" ? "Leaders" : "Comp"}: ${slide.categoryName}`
                      : slide.title}
                  </button>
                );
              })}
              <span className="ml-1 font-mono text-[11px] text-slate-400">
                {paused ? "Paused" : "Auto 8s"}
              </span>
            </div>
          </div>

          <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
            <div
              key={`${activeSlide.id}-${paused ? "paused" : "run"}`}
              className="h-full rounded-full bg-gradient-to-r from-amber-400 via-yellow-300 to-violet-500"
              style={{
                width: paused ? "100%" : "100%",
                transformOrigin: "left",
                animation: paused
                  ? "none"
                  : `liveRotatorSweep ${SLIDE_DURATION_MS}ms linear forwards`,
              }}
            />
          </div>
          <style>{`@keyframes liveRotatorSweep { from { transform: scaleX(0); } to { transform: scaleX(1); } }`}</style>
        </section>

        {/* Main Viewport: Rotating Broadcast Screens */}
        <main className="flex-1 flex flex-col justify-center min-h-[340px]">
          {activeSlide.type === "championship" && (
            <section className="rounded-3xl border border-white/10 bg-slate-900/65 backdrop-blur-xl p-5 sm:p-7 space-y-4 shadow-2xl">
              {leaderboard.length === 0 ? (
                <EmptyState
                  icon={Trophy}
                  title="No team standings yet"
                  description="Teams and published scores will project here automatically in real time."
                />
              ) : (
                <div className="grid grid-cols-1 gap-3.5">
                  {leaderboard.map((team, idx) => {
                    const pct = Math.max(
                      4,
                      Math.round(
                        (Number(team.totalPoints || 0) / maxLeaderboardPts) *
                          100,
                      ),
                    );
                    const borderTone =
                      idx === 0
                        ? "border-amber-400/50 bg-gradient-to-r from-amber-500/15 via-slate-900/80 to-slate-900/80"
                        : idx === 1
                          ? "border-slate-300/35 bg-slate-800/55"
                          : idx === 2
                            ? "border-orange-400/35 bg-orange-500/10"
                            : "border-white/10 bg-slate-900/60";
                    const rankTone =
                      idx === 0
                        ? "text-amber-400"
                        : idx === 1
                          ? "text-slate-200"
                          : idx === 2
                            ? "text-orange-300"
                            : "text-violet-300";

                    return (
                      <div
                        key={team.id}
                        className={`rounded-2xl border p-4 sm:p-5 space-y-3 transition-all ${borderTone}`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3.5 min-w-0">
                            <span
                              className={`font-display text-2xl sm:text-3xl font-black tabular-nums w-12 shrink-0 ${rankTone}`}
                            >
                              #{idx + 1}
                            </span>
                            <span
                              className="h-4 w-4 rounded shrink-0"
                              style={{
                                backgroundColor: team.color || "#7C3AED",
                              }}
                            />
                            <div className="min-w-0">
                              <p className="font-display text-lg sm:text-2xl font-bold text-white truncate">
                                {team.name}
                              </p>
                              <p className="font-mono text-xs text-slate-300 tabular-nums">
                                1st: {team.firstCount} · 2nd: {team.secondCount}{" "}
                                · 3rd: {team.thirdCount}
                              </p>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <p className="font-display text-3xl sm:text-4xl font-black tabular-nums text-white">
                              {formatPoints(team.totalPoints)}
                            </p>
                            <p className="text-[10px] font-bold tracking-widest text-slate-400 uppercase">
                              POINTS
                            </p>
                          </div>
                        </div>

                        <div className="h-3 w-full rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: team.color || "#7C3AED",
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {activeSlide.type === "catLeaders" && activeCategoryData && (
            <section className="space-y-4">
              {/* 1st Place Category Champion Hero */}
              {activeCategoryData.teams[0] && (
                <div className="rounded-3xl border border-amber-400/50 bg-gradient-to-br from-amber-500/20 via-slate-900/90 to-violet-900/40 p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4 shadow-2xl">
                  <div className="flex items-center gap-4 min-w-0">
                    <span className="h-14 w-14 rounded-2xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0 shadow-lg">
                      <Crown className="h-7 w-7" />
                    </span>
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-bold uppercase tracking-widest text-amber-300">
                        Category Champion · #1 in{" "}
                        {activeCategoryData.categoryName}
                      </p>
                      <h3 className="mt-1 font-display text-2xl sm:text-4xl font-black text-white truncate">
                        {activeCategoryData.teams[0].name}
                      </h3>
                      <p className="mt-1 font-mono text-xs text-slate-300 tabular-nums">
                        1st: {activeCategoryData.teams[0].firstCount} · 2nd:{" "}
                        {activeCategoryData.teams[0].secondCount} · 3rd:{" "}
                        {activeCategoryData.teams[0].thirdCount}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-display text-4xl sm:text-5xl font-black tabular-nums text-amber-300">
                      {formatPoints(activeCategoryData.teams[0].totalPoints)}
                    </p>
                    <p className="text-xs font-bold uppercase tracking-widest text-amber-200/80">
                      Total Points
                    </p>
                  </div>
                </div>
              )}

              {/* 2nd & 3rd Place Runner-Up Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeCategoryData.teams.slice(1, 3).map((t, i) => (
                  <div
                    key={t.id}
                    className={`rounded-2xl border p-5 sm:p-6 flex items-center justify-between gap-4 ${
                      i === 0
                        ? "border-slate-300/35 bg-slate-800/70"
                        : "border-orange-400/35 bg-orange-500/10"
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-xs font-bold uppercase tracking-wider text-slate-300">
                        {i === 0 ? "2nd Place" : "3rd Place"}
                      </span>
                      <p className="mt-1 font-display text-xl sm:text-2xl font-bold text-white truncate">
                        {t.name}
                      </p>
                      <p className="mt-1 font-mono text-xs text-slate-400 tabular-nums">
                        1st: {t.firstCount} · 2nd: {t.secondCount} · 3rd:{" "}
                        {t.thirdCount}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-display text-3xl font-black tabular-nums text-white">
                        {formatPoints(t.totalPoints)}
                      </p>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Points
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {activeSlide.type === "catComparison" && activeCategoryData && (
            <section className="rounded-3xl border border-white/10 bg-slate-900/65 backdrop-blur-xl p-5 sm:p-7 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeCategoryData.teams.map((t) => (
                  <div
                    key={t.id}
                    className="rounded-2xl border border-white/10 bg-slate-950/55 p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono text-sm font-black text-violet-300">
                          #{t.rank}
                        </span>
                        <span
                          className="h-3 w-3 rounded-sm shrink-0"
                          style={{ backgroundColor: t.color || "#7C3AED" }}
                        />
                        <span className="font-display text-base font-bold text-white truncate">
                          {t.name}
                        </span>
                      </div>
                      <span className="font-display text-xl font-black tabular-nums text-amber-300 shrink-0">
                        {formatPoints(t.totalPoints)} pts
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#4F46E5] to-[#A855F7]"
                        style={{ width: `${t.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {activeSlide.type === "stages" && (
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="rounded-3xl border border-white/10 bg-slate-900/65 backdrop-blur-xl p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <span className="inline-flex items-center gap-2 font-display text-lg font-bold text-emerald-400">
                    <Radio className="h-4 w-4" />
                    On Stage Now
                  </span>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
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
                          <p className="font-mono text-xs font-bold text-emerald-300">
                            {slot.stageName || "Main Stage"} ·{" "}
                            {slot.timeSlot || "Live"}
                          </p>
                          <p className="mt-0.5 font-display text-base font-bold text-white truncate">
                            {slot.programName}
                          </p>
                          {slot.categoryName && (
                            <p className="text-xs text-slate-300">
                              {slot.categoryName}
                            </p>
                          )}
                        </div>
                        <span className="font-mono text-xs font-bold text-emerald-300 uppercase shrink-0">
                          LIVE
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-3xl border border-white/10 bg-slate-900/65 backdrop-blur-xl p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <span className="inline-flex items-center gap-2 font-display text-lg font-bold text-white">
                    <Clock className="h-4 w-4 text-violet-400" />
                    Up Next
                  </span>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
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
                  <div className="divide-y divide-white/10">
                    {stageSummary.upNextSlots.map((slot) => (
                      <div
                        key={slot.id}
                        className="py-3 flex items-center justify-between gap-3 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-white truncate">
                            {slot.programName}
                          </p>
                          <p className="text-xs text-slate-400 truncate">
                            {slot.stageName || "Stage"} ·{" "}
                            {slot.categoryName || ""}
                          </p>
                        </div>
                        <span className="font-mono text-xs font-semibold text-violet-300 shrink-0">
                          {slot.timeSlot || "TBA"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}
        </main>

        {/* Bottom Latest Published Results Broadcast Marquee Ribbon */}
        <footer className="rounded-2xl border border-white/10 bg-slate-900/80 backdrop-blur-xl p-3.5 sm:p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-amber-400" />
              <h3 className="font-display text-xs sm:text-sm font-bold uppercase tracking-wider text-white">
                Latest Published Results
              </h3>
            </div>
            <div className="flex items-center gap-3">
              <span className="rounded-md bg-violet-500/20 border border-violet-400/30 px-2 py-0.5 font-mono text-[10px] font-bold text-violet-200 uppercase">
                LIVE RESULTS RIBBON
              </span>
              <Link
                to="/results"
                className="text-xs font-semibold text-amber-300 hover:underline whitespace-nowrap"
              >
                All Results →
              </Link>
            </div>
          </div>

          {recentResults.length === 0 ? (
            <p className="text-xs text-slate-400 py-2 px-1">
              Waiting for published competition results...
            </p>
          ) : recentResults.length === 1 ? (
            <div className="grid grid-cols-1 gap-3">
              {recentResults.map((res) => (
                <div
                  key={res.id}
                  className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <span className="font-mono text-[11px] font-bold text-amber-300">
                      {formatProgramNumber(res.programCode)} ·{" "}
                      {res.categoryName || res.zoneType || "General"}
                    </span>
                    <p className="font-display text-sm font-bold text-white truncate">
                      {res.programName}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-200">
                    {(res.winners || []).slice(0, 3).map((w, i) => (
                      <span key={i} className="font-medium">
                        <span className="font-mono text-amber-300 mr-1">
                          #{w.rank || i + 1}
                        </span>
                        {w.participantName} ({w.teamName})
                      </span>
                    ))}
                    <span className="font-mono text-[11px] text-slate-400">
                      {formatRelativeResultTime(res.publishedAt)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="live-ribbon-wrapper">
              <div className="live-ribbon-track">
                {[...recentResults, ...recentResults].map((res, idx) => (
                  <div
                    key={`${res.id}-${idx}`}
                    className="w-[300px] sm:w-[330px] shrink-0 rounded-xl border border-white/10 bg-slate-950/70 p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-amber-300 tabular-nums">
                        {formatProgramNumber(res.programCode)}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        {formatRelativeResultTime(res.publishedAt)}
                      </span>
                    </div>
                    <p className="font-display text-sm font-bold text-white truncate">
                      {res.programName}
                    </p>
                    <div className="space-y-0.5 text-[11px] text-slate-200">
                      {(res.winners || []).slice(0, 2).map((w, wi) => (
                        <div
                          key={wi}
                          className="flex items-center justify-between gap-2"
                        >
                          <span className="truncate">
                            <span className="font-mono text-violet-300 mr-1">
                              #{w.rank || wi + 1}
                            </span>
                            {w.participantName}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400 shrink-0">
                            {w.teamName}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </footer>
      </div>
    </div>
  );
}
