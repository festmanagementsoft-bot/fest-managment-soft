import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Award,
  Download,
  Medal,
  RotateCcw,
  Search,
  Trophy,
} from "lucide-react";
import {
  GlassIcon,
  LiquidGlassPanel,
  SlidingGlassTabs,
} from "../components/LiquidGlass.jsx";
import PublicIdentityHeader from "../components/PublicIdentityHeader.jsx";
import StarPenAwardsCard from "../components/StarPenAwardsCard.jsx";
import { ActionFeedbackBanner, EmptyState } from "../components/UiPrimitives.jsx";
import WinnerSpotlightModal from "../components/WinnerSpotlightModal.jsx";
import { useAuth } from "../lib/authContext.jsx";
import {
  computeStarAndPenAwards,
  computeTeamLeaderboard,
  computeTopScorers,
  formatPoints,
  formatProgramNumber,
  getCachedLogos,
  getCachedPublicCollection,
  getCachedPublishedResults,
  getCachedSettings,
  resolveFestivalZones,
  sortCategoriesZoneFirst,
  subscribeLogos,
  subscribePublicCollection,
  subscribePublishedResults,
  subscribeSettings,
} from "../lib/festivalService.js";
import { exportResultsSummaryPdf } from "../lib/festivalExports.js";

export default function PublicResultsPage() {
  const { activeFestival } = useAuth();
  const [searchParams] = useSearchParams();
  const [settings, setSettings] = useState(() =>
    getCachedSettings(activeFestival),
  );
  const isPrathibothsava = activeFestival === "prathibothsava";
  const [logos, setLogos] = useState(() => getCachedLogos(activeFestival));
  const [teams, setTeams] = useState(() =>
    getCachedPublicCollection(activeFestival, "teams", 50),
  );
  const [rawCategories, setRawCategories] = useState(() =>
    getCachedPublicCollection(activeFestival, "categories", 50),
  );
  const [programs, setPrograms] = useState(() =>
    getCachedPublicCollection(activeFestival, "programs", 250),
  );
  const [results, setResults] = useState(
    () => getCachedPublishedResults(activeFestival, 250).items,
  );
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [stageZoneFilter, setStageZoneFilter] = useState("all");
  const [genderFilter, setGenderFilter] = useState("all");
  const [scorerWing, setScorerWing] = useState("Boys");
  const [searchQuery, setSearchQuery] = useState(
    () => searchParams.get("q") || "",
  );
  const [activeTab, setActiveTab] = useState("programs");
  const [spotlightResult, setSpotlightResult] = useState(null);
  const [loading, setLoading] = useState(
    () => !getCachedPublishedResults(activeFestival, 250).hasCached,
  );
  const [loadError, setLoadError] = useState("");
  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    const qParam = searchParams.get("q");
    if (qParam !== null) {
      setSearchQuery(qParam);
    }
  }, [searchParams]);

  useEffect(() => {
    const cachedResults = getCachedPublishedResults(activeFestival, 250);
    setLoading(!cachedResults.hasCached);
    setLoadError("");
    setSettings(getCachedSettings(activeFestival));
    setLogos(getCachedLogos(activeFestival));
    setTeams(getCachedPublicCollection(activeFestival, "teams", 50));
    setRawCategories(
      getCachedPublicCollection(activeFestival, "categories", 50),
    );
    setPrograms(getCachedPublicCollection(activeFestival, "programs", 250));
    setResults(cachedResults.items);
    setCategoryFilter("all");
    setStageZoneFilter("all");
    setGenderFilter("all");
    setScorerWing("Boys");
    setSpotlightResult(null);

    const onSubError = () => {
      setLoadError(
        "Live data connection interrupted. Showing available records.",
      );
      setLoading(false);
    };

    const u1 = subscribeSettings(activeFestival, setSettings, onSubError);
    const uLogos = subscribeLogos(activeFestival, setLogos, onSubError);
    const u2 = subscribePublicCollection(
      activeFestival,
      "teams",
      setTeams,
      50,
      onSubError,
    );
    const u3 = subscribePublicCollection(
      activeFestival,
      "categories",
      setRawCategories,
      50,
      onSubError,
    );
    const uProgs = subscribePublicCollection(
      activeFestival,
      "programs",
      setPrograms,
      250,
      onSubError,
    );
    const u4 = subscribePublishedResults(
      activeFestival,
      (rows) => {
        setResults(rows);
        setLoading(false);
      },
      250,
      onSubError,
    );
    const timer = setTimeout(() => setLoading(false), 1200);
    return () => {
      clearTimeout(timer);
      u1();
      uLogos();
      u2();
      u3();
      uProgs();
      u4();
    };
  }, [activeFestival, retryToken]);

  const zonesList = useMemo(() => resolveFestivalZones(settings), [settings]);

  const categories = useMemo(
    () => sortCategoriesZoneFirst(rawCategories, zonesList),
    [rawCategories, zonesList],
  );

  const leaderboard = useMemo(
    () => computeTeamLeaderboard(teams, results),
    [teams, results],
  );

  const allScorers = useMemo(
    () => computeTopScorers(results, [], programs, categories),
    [results, programs, categories],
  );

  const awardScopeMode = settings?.awardScopeMode || "all";
  const awardSelectedZones =
    Array.isArray(settings?.awardSelectedZones) &&
    settings.awardSelectedZones.length > 0
      ? settings.awardSelectedZones
      : zonesList;

  // Always compute Boys & Girls leaders for the public Star & Pen top-3 card (no "All" option)
  const publicStarAndPen = useMemo(
    () =>
      computeStarAndPenAwards(allScorers, {
        festivalId: "jashne_rabeeh",
        scopeMode: awardScopeMode,
        selectedZones: awardSelectedZones,
        availableZones: zonesList,
      }),
    [allScorers, awardScopeMode, awardSelectedZones, zonesList],
  );

  const wingScorers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allScorers.filter((s) => {
      const gender = (s.gender || "Mixed").toLowerCase();
      if (gender !== scorerWing.toLowerCase()) return false;
      if (categoryFilter !== "all" && s.categoryId !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.chestNo.toLowerCase().includes(q) ||
        s.teamName.toLowerCase().includes(q)
      );
    });
  }, [allScorers, scorerWing, categoryFilter, searchQuery]);

  const filteredPrograms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return results.filter((r) => {
      if (categoryFilter !== "all" && r.categoryId !== categoryFilter) {
        return false;
      }
      if (
        stageZoneFilter !== "all" &&
        (r.stageZone || "Stage") !== stageZoneFilter
      ) {
        return false;
      }
      if (
        genderFilter !== "all" &&
        (r.gender || "Mixed").toLowerCase() !== genderFilter.toLowerCase()
      ) {
        return false;
      }
      if (!q) return true;
      return (
        r.programName?.toLowerCase().includes(q) ||
        r.programCode?.toLowerCase().includes(q) ||
        (r.winners || []).some(
          (w) =>
            w.participantName?.toLowerCase().includes(q) ||
            w.chestNo?.toLowerCase().includes(q) ||
            w.teamName?.toLowerCase().includes(q),
        )
      );
    });
  }, [
    results,
    categoryFilter,
    stageZoneFilter,
    genderFilter,
    searchQuery,
  ]);

  const hasFilters =
    categoryFilter !== "all" ||
    stageZoneFilter !== "all" ||
    genderFilter !== "all" ||
    searchQuery.trim() !== "";

  const resetFilters = () => {
    setCategoryFilter("all");
    setStageZoneFilter("all");
    setGenderFilter("all");
    setSearchQuery("");
  };

  return (
    <>
      <PublicIdentityHeader
        settings={settings}
        logos={logos}
        subtitle="Official Results Archive & Individual Standings"
        compact
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 pt-4 pb-16 space-y-6">
        <LiquidGlassPanel className="rounded-[24px] p-5 sm:p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5 min-w-0">
            <GlassIcon icon={Trophy} tone="amber" size="md" />
            <div className="min-w-0">
              <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)] truncate">
                Published Results Archive
              </h2>
              <p className="mt-0.5 text-xs text-[var(--color-ink-soft)]">
                Select any event card to export a printable PNG or A4 PDF Winner Card.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={results.length === 0}
            onClick={() =>
              exportResultsSummaryPdf(results, leaderboard, settings)
            }
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl liquid-glass-pill-active px-4 py-2 text-xs font-semibold hover:brightness-105 disabled:opacity-50 whitespace-nowrap self-start sm:self-auto shrink-0"
          >
            <Download className="h-4 w-4" />
            <span>Official Results PDF</span>
          </button>
        </LiquidGlassPanel>

        <ActionFeedbackBanner
          error={loadError}
          onDismissError={() => setLoadError("")}
          onRetry={() => setRetryToken((t) => t + 1)}
        />

        {/* Single-Line Results Mode Switcher (Programs, Top Scorers) + Categories */}
        <section className="space-y-3 border-b border-[var(--color-line)] pb-4">
          <div className="flex items-center justify-between gap-3">
            <SlidingGlassTabs
              ariaLabel="Results view mode"
              value={activeTab}
              onChange={setActiveTab}
              buttonClassName="px-2.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs"
              options={[
                {
                  id: "programs",
                  label: `Programs (${filteredPrograms.length})`,
                  icon: Award,
                },
                {
                  id: "scorers",
                  label: `Top Scorers (${wingScorers.length})`,
                  icon: Medal,
                },
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryFilter("all")}
              className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                categoryFilter === "all"
                  ? "liquid-glass-pill-active"
                  : "liquid-glass-input text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
              }`}
            >
              All Categories
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  categoryFilter === cat.id
                    ? "liquid-glass-pill-active"
                    : "liquid-glass-input text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </section>

        {/* Detailed Filters */}
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-[var(--color-sky-700)]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search student, chest no, or program..."
              aria-label="Search results"
              className="min-h-[42px] w-full rounded-xl liquid-glass-input py-2 pl-10 pr-4 text-xs font-medium text-[var(--color-ink)] placeholder:text-slate-600 dark:placeholder:text-slate-300"
            />
          </div>

          {activeTab === "scorers" ? (
            <div className="sm:col-span-1 lg:col-span-2 flex items-center justify-between gap-2">
              <SlidingGlassTabs
                ariaLabel="Filter top scorers by wing"
                value={scorerWing}
                onChange={setScorerWing}
                buttonClassName="px-4 py-1.5 text-xs"
                options={[
                  { id: "Boys", label: "Boys" },
                  { id: "Girls", label: "Girls" },
                ]}
              />
              {hasFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  aria-label="Reset filters"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg liquid-glass-input text-[var(--color-ink-soft)] hover:text-[var(--color-ink)] shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ) : (
            <>
              <select
                value={stageZoneFilter}
                onChange={(e) => setStageZoneFilter(e.target.value)}
                aria-label="Filter by stage format"
                className="min-h-[42px] rounded-lg liquid-glass-input px-3.5 py-2 text-xs font-medium text-[var(--color-ink)]"
              >
                <option value="all">Stage &amp; Off Stage</option>
                <option value="Stage">On Stage</option>
                <option value="Off Stage">Off Stage</option>
              </select>

              <div className="flex items-center gap-2">
                <select
                  value={
                    isPrathibothsava && genderFilter === "Girls"
                      ? "all"
                      : genderFilter
                  }
                  onChange={(e) => setGenderFilter(e.target.value)}
                  aria-label="Filter by wing"
                  className="min-h-[42px] flex-1 rounded-lg liquid-glass-input px-3.5 py-2 text-xs font-medium text-[var(--color-ink)]"
                >
                  <option value="all">All Wings</option>
                  <option value="Boys">Boys Wing</option>
                  {!isPrathibothsava && (
                    <option value="Girls">Girls Wing</option>
                  )}
                  <option value="Mixed">Mixed / Open</option>
                </select>

                {hasFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    aria-label="Reset filters"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg liquid-glass-input text-[var(--color-ink-soft)] hover:text-[var(--color-ink)] shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </>
          )}
        </section>

        {/* Active View Content */}
        {activeTab === "programs" && (
          <section className="animate-surface-in">
            {loading && results.length === 0 ? (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {[1, 2].map((idx) => (
                  <div
                    key={idx}
                    className="liquid-glass h-44 rounded-2xl opacity-70"
                  />
                ))}
              </div>
            ) : filteredPrograms.length === 0 ? (
              <LiquidGlassPanel className="rounded-2xl">
                <EmptyState
                  icon={Award}
                  title="No published program results match your filters."
                  description="Adjust the category, stage format, wing, or search term."
                  actionLabel={hasFilters ? "Clear filters" : ""}
                  onAction={hasFilters ? resetFilters : undefined}
                />
              </LiquidGlassPanel>
            ) : (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {filteredPrograms.map((res) => (
                  <LiquidGlassPanel
                    as="article"
                    key={res.id}
                    interactive
                    onClick={() => setSpotlightResult(res)}
                    className="cursor-pointer rounded-[24px] p-6 flex flex-col justify-between gap-4 min-w-0"
                  >
                    <div className="space-y-1 min-w-0">
                      <p className="text-xs font-medium text-[var(--color-ink-soft)] truncate">
                        <span className="font-mono font-semibold text-[var(--color-sky-700)] tabular-nums">
                          {formatProgramNumber(res.programCode)}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>{res.categoryName || "General"}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{res.stageZone || "Stage"}</span>
                      </p>
                      <h3 className="font-display text-2xl font-bold text-[var(--color-sky-950)] leading-snug">
                        {res.programName}
                      </h3>
                    </div>

                    <div className="divide-y divide-[var(--color-line)] border-t border-[var(--color-line)]">
                      {(res.winners || []).map((w, i) => (
                        <div
                          key={i}
                          className="flex items-center justify-between gap-3 py-2.5 text-sm"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="font-mono text-xs font-bold tabular-nums text-[var(--color-sky-700)] w-6 shrink-0">
                              {w.rank === 1
                                ? "1st"
                                : w.rank === 2
                                  ? "2nd"
                                  : w.rank === 3
                                    ? "3rd"
                                    : "Gr"}
                            </span>
                            <div className="min-w-0">
                              <p className="font-semibold text-[var(--color-ink)] truncate">
                                {w.participantName}
                              </p>
                              <p className="text-xs text-[var(--color-ink-soft)] truncate">
                                {w.teamName}
                                {w.chestNo ? ` · Chest ${w.chestNo}` : ""}
                              </p>
                            </div>
                          </div>
                          <span className="font-mono text-xs font-semibold tabular-nums text-[var(--color-ink-soft)] shrink-0">
                            {w.grade && w.grade !== "None"
                              ? `${w.grade} · `
                              : ""}
                            {formatPoints(w.points)} pts
                          </span>
                        </div>
                      ))}
                    </div>
                  </LiquidGlassPanel>
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === "scorers" && (
          <LiquidGlassPanel className="animate-surface-in rounded-[24px] overflow-hidden">
            <StarPenAwardsCard
              publicTopThreeMode
              showScopeControls={false}
              showExplainability={false}
              starAndPen={publicStarAndPen}
            />

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--color-line)] text-xs font-semibold text-[var(--color-ink-soft)]">
                  <tr>
                    <th className="px-5 py-3.5">Chest No</th>
                    <th className="px-5 py-3.5">Participant</th>
                    <th className="px-5 py-3.5">Category</th>
                    <th className="px-5 py-3.5">House</th>
                    <th className="px-5 py-3.5 text-right">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-line)]">
                  {wingScorers.map((s) => (
                    <tr
                      key={s.key}
                      className="hover:bg-[var(--color-surface-muted)]/60 transition-colors"
                    >
                      <td className="px-5 py-3.5 font-mono text-xs font-semibold tabular-nums">
                        {s.chestNo}
                      </td>
                      <td className="px-5 py-3.5 font-semibold text-[var(--color-ink)]">
                        {s.name}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[var(--color-ink-soft)]">
                        {s.categoryName}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[var(--color-ink-soft)]">
                        {s.teamName}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono font-bold tabular-nums text-[var(--color-sky-900)]">
                        {formatPoints(s.totalPoints)} pts
                      </td>
                    </tr>
                  ))}
                  {wingScorers.length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-5 py-10 text-center text-xs text-[var(--color-ink-soft)]"
                      >
                        No {scorerWing} scorers found for the current filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </LiquidGlassPanel>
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
