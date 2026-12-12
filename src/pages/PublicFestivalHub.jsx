import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Megaphone,
  Pin,
  RotateCcw,
  Search,
  Sparkles,
  Trophy,
  UserCheck,
  X,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import CommandPalette from "../components/CommandPalette.jsx";
import { LiquidGlassPanel, ProgressRing } from "../components/LiquidGlass.jsx";
import PublicHeader, { PublicFooter } from "../components/PublicHeader.jsx";
import PublicIdentityHeader from "../components/PublicIdentityHeader.jsx";
import { useAuth } from "../lib/authContext.jsx";
import {
  computeTeamLeaderboard,
  computeTopScorers,
  getDefaultSettings,
  sortCategoriesZoneFirst,
  subscribePublicCollection,
  subscribePublishedAnnouncements,
  subscribePublishedResults,
  subscribeSettings,
} from "../lib/festivalService.js";
import {
  FESTIVAL_DOMAIN,
  FESTIVAL_HOST,
  downloadNodeAsPng,
  exportNodeAsPdf,
  exportResultsSummaryPdf,
} from "../lib/festivalExports.js";
import { safeExternalUrl } from "../lib/securityFirewall.js";

export default function PublicFestivalHub() {
  const { activeFestival } = useAuth();
  const [settings, setSettings] = useState(() =>
    getDefaultSettings(activeFestival),
  );
  const [teams, setTeams] = useState([]);
  const [categories, setCategories] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [results, setResults] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);

  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedStageZone, setSelectedStageZone] = useState("all");
  const [selectedGender, setSelectedGender] = useState("all");
  const [selectedProgram, setSelectedProgram] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [scorerWing, setScorerWing] = useState("all");
  const [openCategories, setOpenCategories] = useState({});
  const [paletteOpen, setPaletteOpen] = useState(false);

  const [spotlightResult, setSpotlightResult] = useState(null);
  const [loadError, setLoadError] = useState("");
  const spotlightCardRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (e.key === "Escape" && spotlightResult) {
        setSpotlightResult(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [spotlightResult]);

  useEffect(() => {
    setLoading(true);
    setLoadError("");
    setSettings(getDefaultSettings(activeFestival));
    setTeams([]);
    setCategories([]);
    setPrograms([]);
    setResults([]);
    setSchedules([]);
    setAnnouncements([]);
    setSelectedCategory("all");
    setSelectedStageZone("all");
    setSelectedGender("all");
    setSelectedProgram("all");
    setScorerWing("all");
    setSpotlightResult(null);

    const onSubError = () => {
      setLoadError("Unable to reach live database right now. Showing cached or default data.");
      setLoading(false);
    };

    const unsubSettings = subscribeSettings(activeFestival, setSettings, onSubError);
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
      (rows) => {
        const sorted = sortCategoriesZoneFirst(rows);
        setCategories(sorted);
        if (sorted[0]?.id) {
          setOpenCategories({ [sorted[0].id]: true });
        }
      },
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
      (rows) => {
        setResults(rows);
        setLoading(false);
      },
      250,
      onSubError,
    );
    const unsubSchedules = subscribePublicCollection(
      activeFestival,
      "schedules",
      (rows) => {
        setSchedules(
          [...rows].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
        );
      },
      150,
      onSubError,
    );
    const unsubAnnouncements = subscribePublishedAnnouncements(
      activeFestival,
      setAnnouncements,
      10,
      onSubError,
    );

    const timer = setTimeout(() => setLoading(false), 1100);
    return () => {
      clearTimeout(timer);
      unsubSettings();
      unsubTeams();
      unsubCats();
      unsubPrograms();
      unsubResults();
      unsubSchedules();
      unsubAnnouncements();
    };
  }, [activeFestival]);

  const leaderboard = useMemo(
    () => computeTeamLeaderboard(teams, results),
    [teams, results],
  );

  const allScorers = useMemo(() => computeTopScorers(results), [results]);

  const topScorers = useMemo(() => {
    return allScorers
      .filter((s) => {
        if (scorerWing === "all") return true;
        return (s.gender || "Mixed").toLowerCase() === scorerWing.toLowerCase();
      })
      .slice(0, 6);
  }, [allScorers, scorerWing]);

  const programsMap = useMemo(
    () => new Map(programs.map((p) => [p.id, p])),
    [programs],
  );

  const getResultStageZone = (res) => {
    if (res.stageZone) return res.stageZone;
    const prog = programsMap.get(res.programId);
    if (prog?.stageZone) return prog.stageZone;
    if (prog?.isStageItem === false) return "Off Stage";
    return "Stage";
  };

  const availablePrograms = useMemo(() => {
    return results.filter((r) => {
      if (selectedCategory !== "all" && r.categoryId !== selectedCategory) {
        return false;
      }
      if (
        selectedStageZone !== "all" &&
        getResultStageZone(r) !== selectedStageZone
      ) {
        return false;
      }
      if (
        selectedGender !== "all" &&
        (r.gender || "Mixed").toLowerCase() !== selectedGender.toLowerCase()
      ) {
        return false;
      }
      return true;
    });
  }, [
    results,
    selectedCategory,
    selectedStageZone,
    selectedGender,
    programsMap,
  ]);

  const filteredResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return availablePrograms
      .filter((r) => {
        if (selectedProgram !== "all" && r.programId !== selectedProgram) {
          return false;
        }
        if (!q) return true;
        const matchProg =
          r.programName?.toLowerCase().includes(q) ||
          r.programCode?.toLowerCase().includes(q);
        const matchWinner = (r.winners || []).some(
          (w) =>
            w.participantName?.toLowerCase().includes(q) ||
            w.chestNo?.toLowerCase().includes(q) ||
            w.teamName?.toLowerCase().includes(q),
        );
        return matchProg || matchWinner;
      })
      .slice(0, selectedProgram === "all" ? 10 : 20);
  }, [availablePrograms, selectedProgram, searchQuery]);

  const passportMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    return allScorers
      .filter(
        (s) =>
          s.chestNo?.toLowerCase().includes(q) ||
          s.name?.toLowerCase().includes(q),
      )
      .slice(0, 3);
  }, [allScorers, searchQuery]);

  const hasActiveFilter =
    selectedCategory !== "all" ||
    selectedStageZone !== "all" ||
    selectedGender !== "all" ||
    selectedProgram !== "all" ||
    searchQuery.trim() !== "";

  const resetFilters = () => {
    setSelectedCategory("all");
    setSelectedStageZone("all");
    setSelectedGender("all");
    setSelectedProgram("all");
    setSearchQuery("");
  };

  const totalProgramsCount = Math.max(programs.length, results.length);
  const publishedCount = results.length;
  const pendingCount = Math.max(0, totalProgramsCount - publishedCount);
  const progressPct =
    totalProgramsCount > 0
      ? Math.round((publishedCount / totalProgramsCount) * 100)
      : 0;
  const maxTeamScore = Math.max(
    1,
    ...leaderboard.map((t) => t.totalPoints || 0),
  );

  const categoryStandings = useMemo(() => {
    const visibleCategories =
      selectedCategory === "all"
        ? categories
        : categories.filter((c) => c.id === selectedCategory);

    return visibleCategories.map((cat) => {
      const catResults = results.filter((r) => r.categoryId === cat.id);
      const ptsByTeam = new Map();
      teams.forEach((t) => {
        ptsByTeam.set(t.id, {
          id: t.id,
          name: t.name,
          color: t.color || "#0284C7",
          points: 0,
        });
      });
      catResults.forEach((res) => {
        (res.winners || []).forEach((w) => {
          const entry = ptsByTeam.get(w.teamId);
          if (entry) entry.points += Number(w.points || 0);
        });
      });
      const standings = Array.from(ptsByTeam.values()).sort(
        (a, b) => b.points - a.points,
      );
      const catScorers = computeTopScorers(catResults);
      return {
        category: cat,
        eventCount: catResults.length,
        standings,
        topScorer: catScorers[0] || null,
      };
    });
  }, [categories, selectedCategory, results, teams]);

  const toggleCategoryAccordion = (id) => {
    setOpenCategories((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="min-h-screen flex flex-col text-[var(--color-ink)] overflow-x-clip">
      <PublicHeader
        brandTitle={settings.festivalTitle}
        onOpenSearch={() => setPaletteOpen(true)}
      />

      <PublicIdentityHeader
        settings={settings}
        leadTeam={leaderboard[0] || null}
        publishedCount={publishedCount}
        totalProgramsCount={totalProgramsCount}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 pt-4 pb-16 space-y-12">
        {loadError && (
          <div className="rounded-2xl border border-[var(--color-rose-500)]/40 bg-[var(--color-rose-100)] px-4 py-2.5 text-xs font-semibold text-[var(--color-rose-700)]">
            {loadError}
          </div>
        )}
        {/* 1. Full-Width 4-Column Telemetry Strip */}
        <section aria-label="Festival publication telemetry" className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <LiquidGlassPanel
              interactive
              className="rounded-3xl p-5 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-[var(--color-ink-soft)]">
                  Total Events
                </p>
                <p className="mt-1.5 font-mono text-3xl font-bold tabular-nums text-[var(--color-sky-950)]">
                  {totalProgramsCount}
                </p>
              </div>
              <Layers className="h-5 w-5 text-[var(--color-sky-700)] shrink-0" />
            </LiquidGlassPanel>

            <LiquidGlassPanel
              interactive
              className="rounded-3xl p-5 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-[var(--color-ink-soft)]">
                  Results Published
                </p>
                <p className="mt-1.5 font-mono text-3xl font-bold tabular-nums text-[var(--color-sky-700)]">
                  {publishedCount}
                </p>
              </div>
              <CheckCircle2 className="h-5 w-5 text-[var(--color-sky-700)] shrink-0" />
            </LiquidGlassPanel>

            <LiquidGlassPanel
              interactive
              className="rounded-3xl p-5 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-[var(--color-ink-soft)]">
                  Remaining
                </p>
                <p className="mt-1.5 font-mono text-3xl font-bold tabular-nums text-[var(--color-ink)]">
                  {pendingCount}
                </p>
              </div>
              <Clock className="h-5 w-5 text-[var(--color-sky-700)] shrink-0" />
            </LiquidGlassPanel>

            <LiquidGlassPanel
              interactive
              className="rounded-3xl p-5 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-[var(--color-ink-soft)]">
                  Completion Rate
                </p>
                <p className="mt-1.5 font-mono text-3xl font-bold tabular-nums text-[var(--color-sky-900)]">
                  {progressPct}%
                </p>
              </div>
              <ProgressRing value={progressPct} size={52} strokeWidth={4} />
            </LiquidGlassPanel>
          </div>

          <LiquidGlassPanel className="rounded-2xl px-5 py-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs text-[var(--color-ink-soft)]">
              <span>Live Judging & Publication Progress</span>
              <span className="font-mono font-semibold tabular-nums">
                {publishedCount} of {totalProgramsCount} events
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--color-line)]">
              <div
                className="h-full rounded-full bg-[var(--color-sky-700)] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </LiquidGlassPanel>
        </section>

        {/* 2. Live Championship Stage & Top Scorers / Stage Schedule */}
        <section
          aria-label="Championship standings and individual scorers"
          className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start"
        >
          {/* Left 7 Cols: Team Championship Leaderboard */}
          <LiquidGlassPanel className="lg:col-span-7 rounded-3xl overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-line)] px-6 py-5">
              <div>
                <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
                  Team Championship
                </h2>
                <p className="mt-0.5 text-xs text-[var(--color-ink-soft)]">
                  Live cumulative house totals across all published events
                </p>
              </div>
              {leaderboard[0] && (
                <p className="text-xs font-semibold text-[var(--color-sky-700)] flex items-center gap-1.5">
                  <Trophy className="h-3.5 w-3.5 text-[var(--color-gold-500)] shrink-0" />
                  <span>Leading: {leaderboard[0].name}</span>
                </p>
              )}
            </div>

            {leaderboard.length === 0 ? (
              <div className="p-8 text-center text-xs text-[var(--color-ink-soft)]">
                Team standings will populate live once houses and results are published.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[var(--color-line)] text-xs font-semibold text-[var(--color-ink-soft)]">
                    <tr>
                      <th className="px-6 py-3.5 w-14">Rank</th>
                      <th className="px-4 py-3.5">House / Team</th>
                      <th className="px-3 py-3.5 text-right">1st</th>
                      <th className="px-3 py-3.5 text-right">2nd</th>
                      <th className="px-3 py-3.5 text-right">3rd</th>
                      <th className="px-4 py-3.5 text-right">Points</th>
                      <th className="px-6 py-3.5 hidden sm:table-cell w-40">
                        Momentum
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-line)]">
                    {leaderboard.map((team, idx) => {
                      const pct = Math.max(
                        5,
                        Math.round(
                          ((team.totalPoints || 0) / maxTeamScore) * 100,
                        ),
                      );
                      return (
                        <tr
                          key={team.id}
                          className="hover:bg-[var(--color-surface)] transition-colors"
                        >
                          <td className="px-6 py-3.5 font-mono text-xs font-bold tabular-nums text-[var(--color-sky-700)]">
                            #{idx + 1}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="h-2.5 w-2.5 rounded-sm shrink-0"
                                style={{
                                  backgroundColor: team.color || "#0284C7",
                                }}
                                aria-hidden="true"
                              />
                              <span className="font-semibold text-[var(--color-ink)] truncate">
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
                          <td className="px-4 py-3.5 text-right font-mono font-bold tabular-nums text-[var(--color-sky-950)]">
                            {team.totalPoints}
                          </td>
                          <td className="px-6 py-3.5 hidden sm:table-cell w-40">
                            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--color-line)]">
                              <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{
                                  width: `${pct}%`,
                                  backgroundColor: team.color || "var(--color-sky-700)",
                                }}
                              />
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

          {/* Right 5 Cols: Top Individual Scorers */}
          <LiquidGlassPanel className="lg:col-span-5 rounded-3xl overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-line)] px-6 py-5">
              <div>
                <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
                  Top Scorers
                </h2>
                <p className="mt-0.5 text-xs text-[var(--color-ink-soft)]">
                  Star &amp; Pen of the Fest leaders
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-xl liquid-glass-input p-1 shrink-0">
                {[
                  { id: "all", label: "All" },
                  { id: "Boys", label: "Boys" },
                  { id: "Girls", label: "Girls" },
                ].map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setScorerWing(w.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      scorerWing === w.id
                        ? "liquid-glass-pill-active"
                        : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-[var(--color-line)]">
              {topScorers.length === 0 ? (
                <p className="p-6 text-xs text-[var(--color-ink-soft)]">
                  Top individual scorers will appear once individual results are published.
                </p>
              ) : (
                topScorers.map((s, idx) => (
                  <div
                    key={s.key}
                    className="flex items-center justify-between gap-3 px-6 py-3.5 hover:bg-[var(--color-surface)] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono text-xs font-bold tabular-nums text-[var(--color-sky-700)] w-6 shrink-0">
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--color-ink)]">
                          {s.name}
                        </p>
                        <p className="text-xs text-[var(--color-ink-soft)] truncate">
                          Chest {s.chestNo} · {s.teamName} · {s.categoryName}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-bold tabular-nums text-[var(--color-sky-900)] shrink-0">
                      {s.totalPoints} pts
                    </span>
                  </div>
                ))
              )}
            </div>
          </LiquidGlassPanel>
        </section>

        {/* 3. Published Results & Instant Chest Number Passport */}
        <section className="space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[var(--color-line)] pb-4">
            <div className="space-y-1">
              <h2 className="font-display text-3xl font-bold text-[var(--color-sky-950)]">
                Published Results &amp; Chest Lookup
              </h2>
              <p className="text-xs text-[var(--color-ink-soft)]">
                Filter by category, stage format, wing, or enter a chest number to inspect participant placements.
              </p>
            </div>

            <button
              type="button"
              disabled={results.length === 0}
              onClick={() =>
                exportResultsSummaryPdf(results, leaderboard, settings)
              }
              className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-pill-active px-4 py-2 text-xs font-semibold hover:brightness-105 disabled:opacity-50 whitespace-nowrap self-start sm:self-auto shrink-0"
            >
              <Download className="h-3.5 w-3.5 shrink-0" />
              <span>Official Results PDF</span>
            </button>
          </div>

          {/* Segmented Category Filter Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedCategory("all");
                setSelectedProgram("all");
              }}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === "all"
                  ? "liquid-glass-pill-active"
                  : "liquid-glass-input text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
              }`}
            >
              All Categories
            </button>
            {categories.map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat.id);
                    setSelectedProgram("all");
                  }}
                  className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? "liquid-glass-pill-active"
                      : "liquid-glass-input text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                  }`}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>

          {/* Structured Filter Bar */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <select
              value={selectedStageZone}
              onChange={(e) => {
                setSelectedStageZone(e.target.value);
                setSelectedProgram("all");
              }}
              aria-label="Filter by stage format"
              className="rounded-xl liquid-glass-input px-4 py-2.5 text-xs font-medium text-[var(--color-ink)]"
            >
              <option value="all">Stage &amp; Off Stage</option>
              <option value="Stage">On Stage</option>
              <option value="Off Stage">Off Stage</option>
            </select>

            <select
              value={selectedGender}
              onChange={(e) => {
                setSelectedGender(e.target.value);
                setSelectedProgram("all");
              }}
              aria-label="Filter by wing"
              className="rounded-xl liquid-glass-input px-4 py-2.5 text-xs font-medium text-[var(--color-ink)]"
            >
              <option value="all">All Wings</option>
              <option value="Boys">Boys Wing</option>
              <option value="Girls">Girls Wing</option>
              <option value="Mixed">Mixed / Open</option>
            </select>

            <select
              value={selectedProgram}
              onChange={(e) => setSelectedProgram(e.target.value)}
              aria-label="Select program"
              className="rounded-xl liquid-glass-input px-4 py-2.5 text-xs font-medium text-[var(--color-ink)]"
            >
              <option value="all">
                All Programs ({availablePrograms.length})
              </option>
              {availablePrograms.map((r) => (
                <option key={r.programId} value={r.programId}>
                  {r.programCode} · {r.programName}
                </option>
              ))}
            </select>

            <div className="relative flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-ink-soft)]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Chest no. or name..."
                  aria-label="Search chest number or name"
                  className="w-full rounded-xl liquid-glass-input py-2.5 pl-9 pr-4 text-xs text-[var(--color-ink)] placeholder:text-[var(--color-ink-soft)]"
                />
              </div>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={resetFilters}
                  aria-label="Reset filters"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl liquid-glass-input text-[var(--color-ink-soft)] hover:text-[var(--color-ink)] shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Instant Participant Passport Strip (no nested cards; hairline grid) */}
          {passportMatches.length > 0 && (
            <LiquidGlassPanel className="rounded-3xl overflow-hidden">
              <div className="flex items-center gap-2 border-b border-[var(--color-line)] px-6 py-3.5 text-xs font-semibold text-[var(--color-sky-700)]">
                <UserCheck className="h-4 w-4 shrink-0" />
                <span>Participant Result Passport</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--color-line)]">
                {passportMatches.map((p) => (
                  <div key={p.key} className="p-5 space-y-3 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[var(--color-ink)] truncate">
                          {p.name}
                        </p>
                        <p className="text-xs text-[var(--color-ink-soft)]">
                          Chest {p.chestNo} · {p.teamName}
                        </p>
                      </div>
                      <span className="font-mono text-xs font-bold tabular-nums text-[var(--color-sky-700)] shrink-0">
                        {p.totalPoints} pts
                      </span>
                    </div>
                    <div className="border-t border-[var(--color-line)] pt-2.5 space-y-1.5">
                      {p.programs.slice(0, 4).map((ev, idx) => (
                        <div
                          key={`${p.key}_${idx}`}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="truncate text-[var(--color-ink-soft)]">
                            {ev.programName}
                          </span>
                          <span className="font-mono font-semibold tabular-nums text-[var(--color-ink)] shrink-0">
                            {ev.rank > 0 ? `#${ev.rank}` : "Gr"} · {ev.grade}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </LiquidGlassPanel>
          )}

          {/* Published Events Grid */}
          {loading && results.length === 0 ? (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {[1, 2, 3, 4].map((idx) => (
                <div
                  key={idx}
                  className="liquid-glass h-48 rounded-3xl opacity-70"
                />
              ))}
            </div>
          ) : filteredResults.length === 0 ? (
            <LiquidGlassPanel className="rounded-3xl p-10 text-center">
              <Award className="mx-auto h-7 w-7 text-[var(--color-sky-700)]" />
              <p className="mt-3 text-sm font-semibold text-[var(--color-ink)]">
                No published results match the current filters.
              </p>
              <p className="mt-1 text-xs text-[var(--color-ink-soft)]">
                Reset filters or switch categories to inspect other results.
              </p>
            </LiquidGlassPanel>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {filteredResults.map((res) => (
                <LiquidGlassPanel
                  as="article"
                  key={res.id}
                  interactive
                  onClick={() => setSpotlightResult(res)}
                  className="cursor-pointer rounded-3xl p-6 flex flex-col justify-between gap-4 min-w-0"
                >
                  <div className="space-y-1.5 min-w-0">
                    <p className="text-xs font-medium text-[var(--color-ink-soft)] truncate">
                      <span className="font-mono text-[var(--color-sky-700)] font-semibold">
                        {res.programCode}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span>{res.categoryName || "General"}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{getResultStageZone(res)}</span>
                      {res.gender && res.gender !== "Mixed" && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span>{res.gender}</span>
                        </>
                      )}
                    </p>
                    <h3 className="font-display text-2xl font-bold text-[var(--color-sky-950)] leading-snug">
                      {res.programName}
                    </h3>
                  </div>

                  <div className="divide-y divide-[var(--color-line)] border-t border-[var(--color-line)]">
                    {(res.winners || []).slice(0, 4).map((w, idx) => (
                      <div
                        key={`${res.id}_${idx}`}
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
                          {w.grade && w.grade !== "None" ? `${w.grade} · ` : ""}
                          {w.points} pts
                        </span>
                      </div>
                    ))}
                  </div>
                </LiquidGlassPanel>
              ))}
            </div>
          )}
        </section>

        {/* 4. Category Breakdown & Stage Schedule Split */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          <div className="lg:col-span-7 space-y-4">
            <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
              Category Breakdown
            </h2>
            {categoryStandings.length === 0 ? (
              <LiquidGlassPanel className="rounded-3xl p-6 text-xs text-[var(--color-ink-soft)]">
                No categories configured yet.
              </LiquidGlassPanel>
            ) : (
              <LiquidGlassPanel className="divide-y divide-[var(--color-line)] rounded-3xl overflow-hidden">
                {categoryStandings.map(
                  ({ category, eventCount, standings, topScorer }) => {
                    const isOpen = !!openCategories[category.id];
                    return (
                      <div key={category.id}>
                        <button
                          type="button"
                          onClick={() => toggleCategoryAccordion(category.id)}
                          className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left hover:bg-[var(--color-surface)] transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[var(--color-ink)]">
                              {category.name}
                            </p>
                            <p className="text-xs text-[var(--color-ink-soft)] truncate">
                              {eventCount} published{" "}
                              {eventCount === 1 ? "event" : "events"}
                              {topScorer
                                ? ` · Leader: ${topScorer.name} (${topScorer.totalPoints} pts)`
                                : ""}
                            </p>
                          </div>
                          <ChevronDown
                            className={`h-4 w-4 text-[var(--color-ink-soft)] transition-transform shrink-0 ${
                              isOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>

                        {isOpen && (
                          <div className="border-t border-[var(--color-line)] bg-[var(--color-surface)] divide-y divide-[var(--color-line)]">
                            {standings.map((t, i) => (
                              <div
                                key={t.id}
                                className="flex items-center justify-between px-6 py-2.5 text-xs"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <span className="font-mono font-bold tabular-nums text-[var(--color-ink-soft)] w-6 shrink-0">
                                    #{i + 1}
                                  </span>
                                  <span
                                    className="h-2.5 w-2.5 rounded-sm shrink-0"
                                    style={{ backgroundColor: t.color }}
                                    aria-hidden="true"
                                  />
                                  <span className="font-semibold text-[var(--color-ink)] truncate">
                                    {t.name}
                                  </span>
                                </div>
                                <span className="font-mono font-bold tabular-nums text-[var(--color-sky-900)] shrink-0">
                                  {t.points} pts
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  },
                )}
              </LiquidGlassPanel>
            )}
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
                Stage Schedule
              </h2>
              <Link
                to="/schedule"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-sky-700)] hover:underline whitespace-nowrap"
              >
                <span>Full Schedule</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <LiquidGlassPanel className="rounded-3xl overflow-hidden divide-y divide-[var(--color-line)]">
              {schedules.length === 0 ? (
                <p className="p-6 text-xs text-[var(--color-ink-soft)]">
                  No stage schedule slots published yet.
                </p>
              ) : (
                schedules.slice(0, 6).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-6 py-3.5 hover:bg-[var(--color-surface)] transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--color-ink)]">
                        {item.programName}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--color-ink-soft)] truncate">
                        {item.dayLabel} · {item.startTime} · {item.stageName}
                      </p>
                    </div>
                    <span
                      className={`font-mono text-[11px] font-bold shrink-0 ${
                        item.status === "live"
                          ? "text-[#16A34A]"
                          : item.status === "completed"
                            ? "text-[var(--color-ink-soft)]"
                            : "text-[var(--color-sky-700)]"
                      }`}
                    >
                      {item.status === "live"
                        ? "On Stage"
                        : item.status === "completed"
                          ? "Completed"
                          : "Scheduled"}
                    </span>
                  </div>
                ))
              )}
            </LiquidGlassPanel>
          </div>
        </section>

        {/* 5. Official Announcements Feed */}
        <section aria-label="Festival announcements" className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)] flex items-center gap-2.5">
              <Megaphone className="h-5 w-5 text-[var(--color-sky-700)] shrink-0" />
              <span>Official Announcements</span>
            </h2>
            <Link
              to="/announcements"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-sky-700)] hover:underline whitespace-nowrap"
            >
              <span>All Notices</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <LiquidGlassPanel className="rounded-3xl overflow-hidden">
            {announcements.length === 0 ? (
              <p className="p-6 text-xs text-[var(--color-ink-soft)]">
                No announcements published yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[var(--color-line)]">
                {announcements.slice(0, 2).map((notice) => (
                  <article
                    key={notice.id}
                    className="p-6 flex flex-col justify-between gap-3 min-w-0"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-ink-soft)]">
                        {notice.pinned && (
                          <span className="inline-flex items-center gap-1 font-semibold text-[var(--color-sky-700)]">
                            <Pin className="h-3 w-3" />
                            <span>Pinned</span>
                          </span>
                        )}
                        <span
                          className={`font-semibold ${
                            notice.category === "Urgent"
                              ? "text-[var(--color-rose-700)]"
                              : "text-[var(--color-ink)]"
                          }`}
                        >
                          {notice.category}
                        </span>
                        {notice.dateLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">{notice.dateLabel}</span>
                          </>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-[var(--color-ink)] truncate">
                        {notice.title}
                      </h3>
                      <p className="text-xs leading-relaxed text-[var(--color-ink-soft)] line-clamp-2 break-words">
                        {notice.body}
                      </p>
                    </div>

                    {safeExternalUrl(notice.attachmentUrl) && (
                      <a
                        href={safeExternalUrl(notice.attachmentUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-sky-700)] hover:underline self-start"
                      >
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                        <span>{notice.attachmentLabel || "Open Attachment"}</span>
                      </a>
                    )}
                  </article>
                ))}
              </div>
            )}
          </LiquidGlassPanel>
        </section>
      </main>

      <PublicFooter settings={settings} />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        mode="public"
        results={results}
        scorers={allScorers}
        schedules={schedules}
        onSelectResult={(r) => setSpotlightResult(r)}
      />

      {/* Public Winner Card Quick-View & Export Modal */}
      {spotlightResult && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-md p-4 overflow-y-auto"
          onClick={() => setSpotlightResult(null)}
        >
          <div
            className="liquid-glass w-full max-w-xl rounded-3xl p-5 sm:p-6 text-[var(--color-ink)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-line)] pb-3 mb-4">
              <h3 className="text-sm font-bold text-[var(--color-sky-950)]">
                Official Event Winner Card
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    exportNodeAsPdf(
                      spotlightCardRef.current,
                      `Result_${spotlightResult.programCode || "Event"}.pdf`,
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-xl liquid-glass-pill-active px-3.5 py-1.5 text-xs font-semibold"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadNodeAsPng(
                      spotlightCardRef.current,
                      `Result_${spotlightResult.programCode || "Event"}.png`,
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-xl liquid-glass-input px-3.5 py-1.5 text-xs font-semibold text-[var(--color-ink)]"
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  <span>PNG</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSpotlightResult(null)}
                  aria-label="Close winner card"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl liquid-glass-input text-[var(--color-ink-soft)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div
              ref={spotlightCardRef}
              className="rounded-2xl border border-sky-200 bg-gradient-to-br from-white via-[#F5FAFF] to-[#E0F2FE] p-6 sm:p-7 text-slate-900"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0284C7]">
                    {settings.instituteName} · {settings.festivalTitle}
                  </p>
                  <h4 className="mt-1 font-display text-2xl sm:text-3xl font-bold leading-tight text-slate-950">
                    {spotlightResult.programName}
                  </h4>
                  <p className="mt-1 text-xs font-semibold text-slate-600">
                    {spotlightResult.programCode} ·{" "}
                    {spotlightResult.categoryName || "General"} ·{" "}
                    {getResultStageZone(spotlightResult)} ·{" "}
                    {spotlightResult.programType === "group"
                      ? "Group Event"
                      : spotlightResult.programType === "general"
                        ? "General"
                        : "Individual"}
                  </p>
                </div>
                <Sparkles className="h-6 w-6 text-[#0284C7] shrink-0" />
              </div>

              <div className="mt-5 divide-y divide-sky-200/80 rounded-xl border border-sky-200 bg-white">
                {(spotlightResult.winners || []).map((w, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono text-xs font-bold text-[#0369A1] w-8 shrink-0">
                        {w.rank === 1
                          ? "1st"
                          : w.rank === 2
                            ? "2nd"
                            : w.rank === 3
                              ? "3rd"
                              : "Gr"}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {w.participantName}
                        </p>
                        <p className="text-xs text-slate-500">
                          {w.teamName}
                          {w.chestNo ? ` · Chest ${w.chestNo}` : ""}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-bold text-[#0369A1] shrink-0">
                      {w.grade && w.grade !== "None" ? `${w.grade} · ` : ""}
                      {w.points} pts
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-5 flex items-center justify-between gap-4 border-t border-sky-200/80 pt-3">
                <div>
                  <p className="text-[11px] font-bold text-slate-800">
                    Official Verified Festival Result
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {FESTIVAL_HOST} · {settings.academicYear}
                  </p>
                </div>
                <div className="rounded-lg bg-white p-1.5 border border-sky-200">
                  <QRCodeSVG
                    value={`${FESTIVAL_DOMAIN}/results?q=${encodeURIComponent(
                      spotlightResult.programCode || spotlightResult.programName,
                    )}`}
                    size={54}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
