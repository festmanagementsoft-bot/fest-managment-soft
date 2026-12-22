import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Award,
  CheckCircle2,
  ChevronRight,
  Clock,
  Layers,
  Monitor,
  RotateCcw,
  Search,
  Sparkles,
  Trophy,
} from "lucide-react";
import {
  GlassIcon,
  LiquidGlassPanel,
  ProgressRing,
} from "../components/LiquidGlass.jsx";
import PublicIdentityHeader from "../components/PublicIdentityHeader.jsx";
import {
  ActionFeedbackBanner,
  EmptyState,
} from "../components/UiPrimitives.jsx";
import WinnerSpotlightModal from "../components/WinnerSpotlightModal.jsx";
import { useAuth } from "../lib/authContext.jsx";
import {
  computeTeamLeaderboard,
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
  computeCategoryStandings,
  filterCascadingHubResults,
} from "../lib/publicHubAnalytics.ts";

function rankBadgeClasses(rank) {
  if (rank === 1) {
    return "bg-amber-400/20 text-amber-700 dark:text-amber-300 border-amber-400/40";
  }
  if (rank === 2) {
    return "bg-slate-400/20 text-slate-700 dark:text-slate-200 border-slate-400/40";
  }
  if (rank === 3) {
    return "bg-orange-400/20 text-orange-700 dark:text-orange-300 border-orange-400/40";
  }
  return "bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30";
}

function rankTextClass(idx) {
  if (idx === 0) return "text-amber-600 dark:text-amber-400";
  if (idx === 1) return "text-slate-500 dark:text-slate-300";
  if (idx === 2) return "text-orange-600 dark:text-orange-400";
  return "text-[var(--color-ink-soft)]";
}

export default function PublicFestivalHub() {
  const { activeFestival } = useAuth();
  const isPrathibothsava = activeFestival === "prathibothsava";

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
  const [results, setResults] = useState(
    () => getCachedPublishedResults(activeFestival, 250).items,
  );
  const [loadError, setLoadError] = useState("");
  const [retryToken, setRetryToken] = useState(0);

  // Cascading Finder State (Category -> Wing -> Program + Search)
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedGender, setSelectedGender] = useState("");
  const [selectedProgramId, setSelectedProgramId] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [spotlightResult, setSpotlightResult] = useState(null);

  // Collapsible Category Standings Accordion (first expanded by default)
  const [openCategories, setOpenCategories] = useState({});

  useEffect(() => {
    setLoadError("");
    setSettings(getCachedSettings(activeFestival));
    setLogos(getCachedLogos(activeFestival));
    setTeams(getCachedPublicCollection(activeFestival, "teams", 50));
    setCategories(getCachedPublicCollection(activeFestival, "categories", 50));
    setPrograms(getCachedPublicCollection(activeFestival, "programs", 250));
    setResults(getCachedPublishedResults(activeFestival, 250).items);
    setSelectedCategory("");
    setSelectedGender("");
    setSelectedProgramId("");
    setSearchQuery("");
    setSpotlightResult(null);

    const onSubError = () => {
      setLoadError(
        "Unable to reach live database right now. Showing cached or default data.",
      );
    };

    const unsubSettings = subscribeSettings(
      activeFestival,
      setSettings,
      onSubError,
    );
    const unsubLogos = subscribeLogos(activeFestival, setLogos, onSubError);
    const unsubTeams = subscribePublicCollection(
      activeFestival,
      "teams",
      setTeams,
      50,
      onSubError,
    );
    const unsubCats = subscribePublicCollection(
      activeFestival,
      "categories",
      setCategories,
      50,
      onSubError,
    );
    const unsubPrograms = subscribePublicCollection(
      activeFestival,
      "programs",
      setPrograms,
      250,
      onSubError,
    );
    const unsubResults = subscribePublishedResults(
      activeFestival,
      setResults,
      250,
      onSubError,
    );

    return () => {
      unsubSettings();
      unsubLogos();
      unsubTeams();
      unsubCats();
      unsubPrograms();
      unsubResults();
    };
  }, [activeFestival, retryToken]);

  const leaderboard = useMemo(
    () => computeTeamLeaderboard(teams, results),
    [teams, results],
  );

  const categoryStandings = useMemo(
    () => computeCategoryStandings(teams, results, categories),
    [teams, results, categories],
  );

  // Auto-open the first category accordion when standings populate
  useEffect(() => {
    if (categoryStandings.length === 0) return;
    setOpenCategories((prev) => {
      if (Object.keys(prev).length > 0) return prev;
      return { [categoryStandings[0].key]: true };
    });
  }, [categoryStandings]);

  const cascading = useMemo(
    () =>
      filterCascadingHubResults(results, {
        categoryName: selectedCategory,
        gender: selectedGender,
        programId: selectedProgramId,
        searchQuery,
        isPrathibothsava,
      }),
    [
      results,
      selectedCategory,
      selectedGender,
      selectedProgramId,
      searchQuery,
      isPrathibothsava,
    ],
  );

  const totalProgramsCount = Math.max(programs.length, results.length);
  const publishedCount = results.length;
  const pendingCount = Math.max(0, totalProgramsCount - publishedCount);
  const progressPct =
    totalProgramsCount > 0
      ? Math.round((publishedCount / totalProgramsCount) * 100)
      : 0;
  const maxTeamScore = Math.max(
    1,
    ...leaderboard.map((t) => Number(t.totalPoints || 0)),
  );

  const hasFinderFilter =
    Boolean(selectedCategory) ||
    Boolean(selectedGender) ||
    Boolean(selectedProgramId) ||
    searchQuery.trim() !== "";

  const resetFinder = () => {
    setSelectedCategory("");
    setSelectedGender("");
    setSelectedProgramId("");
    setSearchQuery("");
  };

  const toggleCategoryAccordion = (key) => {
    setOpenCategories((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <>
      <PublicIdentityHeader
        settings={settings}
        logos={logos}
        publishedCount={publishedCount}
        totalProgramsCount={totalProgramsCount}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 pt-4 pb-16 space-y-8">
        <ActionFeedbackBanner
          error={loadError}
          onDismissError={() => setLoadError("")}
          onRetry={() => setRetryToken((t) => t + 1)}
        />

        {/* Summary KPI Cards + Live Progress */}
        <section aria-label="Live festival status" className="space-y-3">
          <LiquidGlassPanel interactive className="rounded-[24px] overflow-hidden">
            <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--color-line)]">
              <div className="p-5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--color-ink-soft)]">
                    Results Published
                  </p>
                  <p className="mt-1.5 font-display text-3xl font-extrabold tabular-nums text-[var(--color-sky-700)]">
                    {publishedCount}
                  </p>
                </div>
                <GlassIcon icon={CheckCircle2} tone="emerald" size="md" />
              </div>

              <div className="p-5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--color-ink-soft)]">
                    Pending Programs
                  </p>
                  <p className="mt-1.5 font-display text-3xl font-extrabold tabular-nums text-[var(--color-ink)]">
                    {pendingCount}
                  </p>
                </div>
                <GlassIcon icon={Clock} tone="amber" size="md" />
              </div>

              <div className="p-5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--color-ink-soft)]">
                    Total Events
                  </p>
                  <p className="mt-1.5 font-display text-3xl font-extrabold tabular-nums text-[var(--color-sky-950)]">
                    {totalProgramsCount}
                  </p>
                </div>
                <GlassIcon icon={Layers} tone="purple" size="md" />
              </div>

              <div className="p-5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--color-ink-soft)]">
                    Overall Progress
                  </p>
                  <p className="mt-1.5 font-display text-3xl font-extrabold tabular-nums text-[var(--color-sky-900)]">
                    {progressPct}%
                  </p>
                </div>
                <ProgressRing value={progressPct} size={50} strokeWidth={4} />
              </div>
            </div>

            <div className="border-t border-[var(--color-line)] bg-[var(--color-surface-muted)] px-5 py-3 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-medium text-[var(--color-ink-soft)]">
                Live Judging &amp; Publication Progress
              </span>
              <div className="flex items-center gap-3 flex-1 max-w-md min-w-[180px]">
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-300/60 dark:bg-white/15 border border-[var(--color-line)]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#4F46E5] via-[#7C3AED] to-[#A855F7] transition-[width] duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <span className="font-mono text-xs font-semibold tabular-nums text-[var(--color-ink-soft)] shrink-0">
                  {publishedCount} of {totalProgramsCount}
                </span>
              </div>
            </div>
          </LiquidGlassPanel>
        </section>

        {/* Find Result (Cascading Category -> Wing -> Program + Search) */}
        <section aria-label="Find program result">
          <LiquidGlassPanel className="rounded-[24px] p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-line)] pb-4">
              <div className="flex items-center gap-3 min-w-0">
                <GlassIcon icon={Search} tone="purple" size="sm" />
                <div className="min-w-0">
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-[var(--color-sky-950)]">
                    Find Result
                  </h2>
                  <p className="text-xs text-[var(--color-ink-soft)]">
                    Filter by category, wing, and program — or search any student name, chest number, or event.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {hasFinderFilter && (
                  <button
                    type="button"
                    onClick={resetFinder}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl liquid-glass-input px-3 py-1.5 text-xs font-semibold text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset</span>
                  </button>
                )}
                <Link
                  to="/results"
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl liquid-glass-pill-active px-3.5 py-1.5 text-xs font-semibold hover:brightness-105 whitespace-nowrap"
                >
                  <span>Full Archive</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label
                  htmlFor="hub-filter-category"
                  className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[var(--color-ink-soft)]"
                >
                  1. Category
                </label>
                <select
                  id="hub-filter-category"
                  value={selectedCategory}
                  onChange={(e) => {
                    setSelectedCategory(e.target.value);
                    setSelectedGender("");
                    setSelectedProgramId("");
                  }}
                  className="min-h-[42px] w-full rounded-xl liquid-glass-input px-3.5 py-2 text-xs font-semibold text-[var(--color-ink)]"
                >
                  <option value="">All Categories</option>
                  {cascading.availableCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="hub-filter-wing"
                  className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[var(--color-ink-soft)]"
                >
                  2. Wing / Gender
                </label>
                <select
                  id="hub-filter-wing"
                  value={selectedGender}
                  onChange={(e) => {
                    setSelectedGender(e.target.value);
                    setSelectedProgramId("");
                  }}
                  className="min-h-[42px] w-full rounded-xl liquid-glass-input px-3.5 py-2 text-xs font-semibold text-[var(--color-ink)]"
                >
                  <option value="">All Wings</option>
                  {cascading.availableGenders.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="hub-filter-program"
                  className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[var(--color-ink-soft)]"
                >
                  3. Program
                </label>
                <select
                  id="hub-filter-program"
                  value={selectedProgramId}
                  onChange={(e) => setSelectedProgramId(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl liquid-glass-input px-3.5 py-2 text-xs font-semibold text-[var(--color-ink)]"
                >
                  <option value="">
                    Select Program ({cascading.availablePrograms.length})
                  </option>
                  {cascading.availablePrograms.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.programCode
                        ? `${formatProgramNumber(p.programCode)} · ${p.programName}`
                        : p.programName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="hub-search-input"
                  className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[var(--color-ink-soft)]"
                >
                  Quick Search
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-[var(--color-sky-700)]" />
                  <input
                    id="hub-search-input"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Name, chest no, or program..."
                    className="min-h-[42px] w-full rounded-xl liquid-glass-input py-2 pl-9 pr-3 text-xs font-medium text-[var(--color-ink)] placeholder:text-slate-500 dark:placeholder:text-slate-400"
                  />
                </div>
              </div>
            </div>

            {/* Matching quick-select chips when filtering/searching multiple results */}
            {hasFinderFilter && cascading.matchingResults.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] font-semibold text-[var(--color-ink-soft)] mr-1">
                  Matching Events ({cascading.matchingResults.length}):
                </span>
                {cascading.matchingResults.slice(0, 8).map((item) => {
                  const active = cascading.selectedResult?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedProgramId(item.id)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                        active
                          ? "liquid-glass-pill-active"
                          : "liquid-glass-input text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                      }`}
                    >
                      {item.programCode
                        ? `${formatProgramNumber(item.programCode)} · `
                        : ""}
                      {item.programName}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Program Result Sheet Card */}
            {cascading.selectedResult ? (
              <div className="rounded-2xl border border-[var(--color-line)] bg-[var(--color-surface-muted)]/60 p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--color-line)] pb-3.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center rounded-md bg-violet-600/15 px-2 py-0.5 font-mono text-xs font-bold text-violet-700 dark:text-violet-300 tabular-nums">
                        {formatProgramNumber(cascading.selectedResult.programCode)}
                      </span>
                      <span className="text-xs font-semibold text-[var(--color-ink-soft)]">
                        {cascading.selectedResult.categoryName || "General"}
                      </span>
                      <span aria-hidden="true" className="text-[var(--color-ink-soft)]">
                        ·
                      </span>
                      <span className="text-xs font-medium text-[var(--color-ink-soft)]">
                        {cascading.selectedResult.stageZone || "Stage"}
                      </span>
                    </div>
                    <h3 className="mt-1.5 font-display text-xl sm:text-2xl font-bold text-[var(--color-sky-950)]">
                      {cascading.selectedResult.programName}
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      Published
                    </span>
                    <button
                      type="button"
                      onClick={() => setSpotlightResult(cascading.selectedResult)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg liquid-glass-pill-active px-3 py-1.5 text-xs font-semibold hover:brightness-105 whitespace-nowrap"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Winner Card / PDF</span>
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-[var(--color-line)]">
                  {(cascading.selectedResult.winners || []).map((w, idx) => (
                    <div
                      key={idx}
                      className="flex flex-wrap items-center justify-between gap-3 py-2.5"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`inline-flex h-8 w-10 items-center justify-center rounded-lg border font-mono text-xs font-extrabold tabular-nums shrink-0 ${rankBadgeClasses(w.rank)}`}
                        >
                          {w.rank === 1
                            ? "1st"
                            : w.rank === 2
                              ? "2nd"
                              : w.rank === 3
                                ? "3rd"
                                : w.grade || "Gr"}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[var(--color-ink)] truncate">
                            {w.participantName}
                          </p>
                          <p className="text-xs text-[var(--color-ink-soft)] truncate">
                            {w.teamName}
                            {w.chestNo ? ` · Chest ${w.chestNo}` : ""}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {w.grade && w.grade !== "None" && (
                          <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                            Grade {w.grade}
                          </span>
                        )}
                        <span className="font-mono text-sm font-extrabold tabular-nums text-[var(--color-sky-900)]">
                          {formatPoints(w.points)} pts
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-[var(--color-line)] px-5 py-6 text-center text-xs text-[var(--color-ink-soft)]">
                {results.length === 0
                  ? "Published program results will appear here live as soon as Mark Entry results are declared."
                  : hasFinderFilter && cascading.matchingResults.length === 0
                    ? "No published program results match your current filter or search term."
                    : "Select a Program above or type a name / chest number to inspect the official podium sheet and download a Winner Card."}
              </div>
            )}
          </LiquidGlassPanel>
        </section>

        {/* Team Championship Standings */}
        <section aria-label="Team championship standings">
          <LiquidGlassPanel className="rounded-[24px] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-line)] px-6 py-5">
              <div>
                <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
                  Team Championship
                </h2>
                <p className="mt-0.5 text-xs text-[var(--color-ink-soft)]">
                  Live cumulative house totals across all published events
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {leaderboard[0] && (
                  <p className="text-xs font-semibold text-[var(--color-sky-700)] flex items-center gap-1.5">
                    <Trophy className="h-3.5 w-3.5 text-[var(--color-gold-500)] shrink-0" />
                    <span>Leading: {leaderboard[0].name}</span>
                  </p>
                )}
                <Link
                  to="/live-display"
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold text-[var(--color-sky-700)] hover:border-[var(--color-sky-700)] whitespace-nowrap"
                >
                  <Monitor className="h-3.5 w-3.5" />
                  <span>Live Screen</span>
                </Link>
              </div>
            </div>

            {leaderboard.length === 0 ? (
              <EmptyState
                icon={Trophy}
                title="No team standings yet"
                description="Team standings will populate live once houses and results are published."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[var(--color-line)] text-xs font-semibold text-[var(--color-ink-soft)]">
                    <tr>
                      <th className="px-6 py-3.5 w-16">Rank</th>
                      <th className="px-4 py-3.5">Team</th>
                      <th className="px-3 py-3.5 text-right">1st</th>
                      <th className="px-3 py-3.5 text-right">2nd</th>
                      <th className="px-3 py-3.5 text-right">3rd</th>
                      <th className="px-4 py-3.5 text-right">Points</th>
                      <th className="px-6 py-3.5 hidden sm:table-cell w-48">
                        Share
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-line)]">
                    {leaderboard.map((team, idx) => {
                      const pct =
                        Number(team.totalPoints || 0) > 0
                          ? Math.min(
                              100,
                              Math.max(
                                4,
                                Math.round(
                                  (Number(team.totalPoints || 0) /
                                    maxTeamScore) *
                                    100,
                                ),
                              ),
                            )
                          : 0;
                      return (
                        <tr
                          key={team.id}
                          className="hover:bg-[var(--color-surface-muted)]/60 transition-colors"
                        >
                          <td
                            className={`px-6 py-3.5 font-display text-base font-black tabular-nums ${rankTextClass(idx)}`}
                          >
                            #{idx + 1}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="h-3 w-3 rounded-sm shrink-0"
                                style={{
                                  backgroundColor: team.color || "#7C3AED",
                                }}
                                aria-hidden="true"
                              />
                              <span className="font-bold text-[var(--color-ink)] truncate">
                                {team.name}
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-3.5 text-right font-mono tabular-nums text-[var(--color-ink-soft)]">
                            {team.firstCount}
                          </td>
                          <td className="px-3 py-3.5 text-right font-mono tabular-nums text-[var(--color-ink-soft)]">
                            {team.secondCount}
                          </td>
                          <td className="px-3 py-3.5 text-right font-mono tabular-nums text-[var(--color-ink-soft)]">
                            {team.thirdCount}
                          </td>
                          <td className="px-4 py-3.5 text-right font-display text-base font-black tabular-nums text-[var(--color-sky-950)]">
                            {formatPoints(team.totalPoints)}
                          </td>
                          <td className="px-6 py-3.5 hidden sm:table-cell w-48">
                            <div className="flex items-center gap-2.5">
                              <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-300/60 dark:bg-white/15 border border-[var(--color-line)]">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-[#A855F7] to-[#7C3AED] transition-all duration-300"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span className="w-9 text-right font-mono text-[11px] font-bold tabular-nums text-[var(--color-ink-soft)]">
                                {pct}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </LiquidGlassPanel>
        </section>

        {/* Category Standings Accordion Cards */}
        {categoryStandings.length > 0 && (
          <section aria-label="Category standings" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2.5">
                <Award className="h-5 w-5 text-[var(--color-sky-700)]" />
                <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
                  Category Standings
                </h2>
              </div>
              <span className="font-mono text-xs text-[var(--color-ink-soft)] tabular-nums">
                {categoryStandings.length} categories
              </span>
            </div>

            <div className="space-y-3">
              {categoryStandings.map((cat) => {
                const isOpen = Boolean(openCategories[cat.key]);
                return (
                  <LiquidGlassPanel
                    key={cat.key}
                    className="rounded-2xl overflow-hidden"
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => toggleCategoryAccordion(cat.key)}
                      className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left hover:bg-[var(--color-surface-muted)]/50 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          aria-hidden="true"
                          className="h-5 w-1 rounded-full bg-[var(--color-sky-700)] shrink-0"
                        />
                        <span className="font-display text-base font-extrabold uppercase tracking-wide text-[var(--color-sky-950)] truncate">
                          {cat.categoryName}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono text-xs font-semibold text-[var(--color-ink-soft)] tabular-nums">
                          {cat.resultCount} events · {cat.teams.length} teams
                        </span>
                        <ChevronRight
                          className={`h-4 w-4 text-[var(--color-ink-soft)] transition-transform duration-200 ${
                            isOpen ? "rotate-90 text-[var(--color-sky-700)]" : ""
                          }`}
                        />
                      </div>
                    </button>

                    {isOpen && (
                      <div className="border-t border-[var(--color-line)] overflow-x-auto">
                        <table className="w-full text-left text-xs sm:text-sm">
                          <thead className="border-b border-[var(--color-line)] bg-[var(--color-surface-muted)]/40 text-[11px] font-semibold text-[var(--color-ink-soft)]">
                            <tr>
                              <th className="px-5 py-2.5 w-14">Rank</th>
                              <th className="px-3 py-2.5">Team</th>
                              <th className="px-3 py-2.5 text-right">1st</th>
                              <th className="px-3 py-2.5 text-right">2nd</th>
                              <th className="px-3 py-2.5 text-right">3rd</th>
                              <th className="px-4 py-2.5 text-right">Points</th>
                              <th className="px-5 py-2.5 hidden sm:table-cell w-40">
                                Share
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--color-line)]">
                            {cat.teams.map((t, idx) => (
                              <tr
                                key={t.id}
                                className="hover:bg-[var(--color-surface-muted)]/40 transition-colors"
                              >
                                <td
                                  className={`px-5 py-2.5 font-display font-black tabular-nums ${rankTextClass(idx)}`}
                                >
                                  #{t.rank}
                                </td>
                                <td className="px-3 py-2.5 font-semibold text-[var(--color-ink)]">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span
                                      className="h-2.5 w-2.5 rounded-sm shrink-0"
                                      style={{
                                        backgroundColor: t.color || "#7C3AED",
                                      }}
                                    />
                                    <span className="truncate">{t.name}</span>
                                  </div>
                                </td>
                                <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[var(--color-ink-soft)]">
                                  {t.firstCount}
                                </td>
                                <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[var(--color-ink-soft)]">
                                  {t.secondCount}
                                </td>
                                <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[var(--color-ink-soft)]">
                                  {t.thirdCount}
                                </td>
                                <td className="px-4 py-2.5 text-right font-display font-black tabular-nums text-[var(--color-sky-950)]">
                                  {formatPoints(t.totalPoints)}
                                </td>
                                <td className="px-5 py-2.5 hidden sm:table-cell w-40">
                                  <div className="flex items-center gap-2">
                                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-300/60 dark:bg-white/15 border border-[var(--color-line)]">
                                      <div
                                        className="h-full rounded-full bg-gradient-to-r from-[#A855F7] to-[#7C3AED]"
                                        style={{ width: `${t.pct}%` }}
                                      />
                                    </div>
                                    <span className="w-8 text-right font-mono text-[11px] font-bold tabular-nums text-[var(--color-ink-soft)]">
                                      {t.pct}%
                                    </span>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </LiquidGlassPanel>
                );
              })}
            </div>
          </section>
        )}
      </main>

      <WinnerSpotlightModal
        result={spotlightResult}
        settings={settings}
        onClose={() => setSpotlightResult(null)}
      />
    </>
  );
}
