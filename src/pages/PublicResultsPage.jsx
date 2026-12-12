import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Download,
  Image as ImageIcon,
  RotateCcw,
  Search,
  Sparkles,
  Trophy,
  X,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import CommandPalette from "../components/CommandPalette.jsx";
import { LiquidGlassPanel } from "../components/LiquidGlass.jsx";
import PublicHeader, { PublicFooter } from "../components/PublicHeader.jsx";
import PublicIdentityHeader from "../components/PublicIdentityHeader.jsx";
import { useAuth } from "../lib/authContext.jsx";
import {
  computeTeamLeaderboard,
  computeTopScorers,
  getDefaultSettings,
  sortCategoriesZoneFirst,
  subscribePublicCollection,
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

export default function PublicResultsPage() {
  const { activeFestival } = useAuth();
  const [searchParams] = useSearchParams();
  const [settings, setSettings] = useState(() =>
    getDefaultSettings(activeFestival),
  );
  const [teams, setTeams] = useState([]);
  const [categories, setCategories] = useState([]);
  const [results, setResults] = useState([]);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [stageZoneFilter, setStageZoneFilter] = useState("all");
  const [genderFilter, setGenderFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState(
    () => searchParams.get("q") || "",
  );
  const [activeTab, setActiveTab] = useState("programs");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [spotlightResult, setSpotlightResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const spotlightCardRef = useRef(null);

  useEffect(() => {
    const qParam = searchParams.get("q");
    if (qParam !== null) {
      setSearchQuery(qParam);
    }
  }, [searchParams]);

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
    setResults([]);
    setCategoryFilter("all");
    setStageZoneFilter("all");
    setGenderFilter("all");
    setSpotlightResult(null);

    const onSubError = () => {
      setLoadError("Live data connection interrupted. Showing available records.");
      setLoading(false);
    };

    const u1 = subscribeSettings(activeFestival, setSettings, onSubError);
    const u2 = subscribePublicCollection(activeFestival, "teams", setTeams, 50, onSubError);
    const u3 = subscribePublicCollection(
      activeFestival,
      "categories",
      (rows) => setCategories(sortCategoriesZoneFirst(rows)),
      50,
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
      u2();
      u3();
      u4();
    };
  }, [activeFestival]);

  const leaderboard = useMemo(
    () => computeTeamLeaderboard(teams, results),
    [teams, results],
  );

  const allScorers = useMemo(() => computeTopScorers(results), [results]);

  const topScorers = useMemo(() => {
    return allScorers.filter((s) => {
      if (categoryFilter !== "all" && s.categoryId !== categoryFilter) {
        return false;
      }
      if (
        genderFilter !== "all" &&
        (s.gender || "Mixed").toLowerCase() !== genderFilter.toLowerCase()
      ) {
        return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        s.name.toLowerCase().includes(q) ||
        s.chestNo.toLowerCase().includes(q) ||
        s.teamName.toLowerCase().includes(q)
      );
    });
  }, [allScorers, categoryFilter, genderFilter, searchQuery]);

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

  return (
    <div className="min-h-screen flex flex-col text-[var(--color-ink)] overflow-x-clip">
      <PublicHeader
        brandTitle={settings.festivalTitle}
        onOpenSearch={() => setPaletteOpen(true)}
      />

      <PublicIdentityHeader
        settings={settings}
        subtitle="Official Results Archive & Individual Standings"
        compact
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 pt-4 pb-16 space-y-8">
        {/* Action Header */}
        <LiquidGlassPanel className="rounded-3xl p-5 sm:p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5 min-w-0">
            <Trophy className="h-5 w-5 text-[var(--color-sky-700)] shrink-0" />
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
            className="inline-flex items-center gap-2 rounded-xl liquid-glass-pill-active px-4 py-2.5 text-xs font-semibold hover:brightness-105 disabled:opacity-50 whitespace-nowrap self-start sm:self-auto shrink-0"
          >
            <Download className="h-4 w-4" />
            <span>Official Results PDF</span>
          </button>
        </LiquidGlassPanel>

        {loadError && (
          <div className="rounded-2xl border border-[var(--color-rose-500)]/40 bg-[var(--color-rose-100)] px-4 py-2.5 text-xs font-semibold text-[var(--color-rose-700)]">
            {loadError}
          </div>
        )}

        {/* Category Quick-Select + Archive View Switcher */}
        <section className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-line)] pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCategoryFilter("all")}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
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
                className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  categoryFilter === cat.id
                    ? "liquid-glass-pill-active"
                    : "liquid-glass-input text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap sm:inline-flex items-center gap-1 rounded-xl liquid-glass-input p-1 max-w-full">
            <button
              type="button"
              onClick={() => setActiveTab("programs")}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === "programs"
                  ? "liquid-glass-pill-active"
                  : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
              }`}
            >
              Programs ({filteredPrograms.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("scorers")}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === "scorers"
                  ? "liquid-glass-pill-active"
                  : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
              }`}
            >
              Top Scorers ({topScorers.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("teams")}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === "teams"
                  ? "liquid-glass-pill-active"
                  : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
              }`}
            >
              Houses ({leaderboard.length})
            </button>
          </div>
        </section>

        {/* Detailed Filters */}
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-soft)]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search student, chest no, program, or team..."
              aria-label="Search results"
              className="w-full rounded-xl liquid-glass-input py-2.5 pl-10 pr-4 text-xs text-[var(--color-ink)] placeholder:text-[var(--color-ink-soft)]"
            />
          </div>

          <select
            value={stageZoneFilter}
            onChange={(e) => setStageZoneFilter(e.target.value)}
            aria-label="Filter by stage format"
            className="rounded-xl liquid-glass-input px-4 py-2.5 text-xs font-medium text-[var(--color-ink)]"
          >
            <option value="all">Stage &amp; Off Stage</option>
            <option value="Stage">On Stage</option>
            <option value="Off Stage">Off Stage</option>
          </select>

          <div className="flex items-center gap-2">
            <select
              value={genderFilter}
              onChange={(e) => setGenderFilter(e.target.value)}
              aria-label="Filter by wing"
              className="flex-1 rounded-xl liquid-glass-input px-4 py-2.5 text-xs font-medium text-[var(--color-ink)]"
            >
              <option value="all">All Wings</option>
              <option value="Boys">Boys Wing</option>
              <option value="Girls">Girls Wing</option>
              <option value="Mixed">Mixed / Open</option>
            </select>
            {(categoryFilter !== "all" ||
              stageZoneFilter !== "all" ||
              genderFilter !== "all" ||
              searchQuery.trim() !== "") && (
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter("all");
                  setStageZoneFilter("all");
                  setGenderFilter("all");
                  setSearchQuery("");
                }}
                aria-label="Reset filters"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl liquid-glass-input text-[var(--color-ink-soft)] hover:text-[var(--color-ink)] shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </section>

        {/* Active View Content */}
        {activeTab === "programs" && (
          <section>
            {loading && results.length === 0 ? (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {[1, 2].map((idx) => (
                  <div key={idx} className="liquid-glass h-44 rounded-3xl opacity-70" />
                ))}
              </div>
            ) : filteredPrograms.length === 0 ? (
              <LiquidGlassPanel className="rounded-3xl p-10 text-center text-xs text-[var(--color-ink-soft)]">
                No published program results match your filters.
              </LiquidGlassPanel>
            ) : (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {filteredPrograms.map((res) => (
                  <LiquidGlassPanel
                    as="article"
                    key={res.id}
                    interactive
                    onClick={() => setSpotlightResult(res)}
                    className="cursor-pointer rounded-3xl p-6 flex flex-col justify-between gap-4 min-w-0"
                  >
                    <div className="space-y-1 min-w-0">
                      <p className="text-xs font-medium text-[var(--color-ink-soft)] truncate">
                        <span className="font-mono font-semibold text-[var(--color-sky-700)]">
                          {res.programCode}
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
        )}

        {activeTab === "scorers" && (
          <LiquidGlassPanel className="rounded-3xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--color-line)] text-xs font-semibold text-[var(--color-ink-soft)]">
                  <tr>
                    <th className="px-5 py-3.5 w-16">Rank</th>
                    <th className="px-5 py-3.5">Chest No</th>
                    <th className="px-5 py-3.5">Participant</th>
                    <th className="px-5 py-3.5">Category</th>
                    <th className="px-5 py-3.5">House</th>
                    <th className="px-5 py-3.5 text-right">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-line)]">
                  {topScorers.map((s, idx) => (
                    <tr
                      key={s.key}
                      className="hover:bg-[var(--color-surface)] transition-colors"
                    >
                      <td className="px-5 py-3.5 font-mono text-xs font-bold tabular-nums text-[var(--color-sky-700)]">
                        #{idx + 1}
                      </td>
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
                        {s.totalPoints}
                      </td>
                    </tr>
                  ))}
                  {topScorers.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-5 py-10 text-center text-xs text-[var(--color-ink-soft)]"
                      >
                        No individual scorers found for the current filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </LiquidGlassPanel>
        )}

        {activeTab === "teams" && (
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {leaderboard.map((t, idx) => (
              <LiquidGlassPanel
                key={t.id}
                interactive
                className="rounded-3xl p-6 flex items-center justify-between gap-4 min-w-0"
              >
                <div className="min-w-0 space-y-1.5">
                  <p className="font-mono text-xs font-bold text-[var(--color-sky-700)]">
                    Rank #{idx + 1}
                  </p>
                  <p className="font-display text-2xl font-bold text-[var(--color-sky-950)] truncate flex items-center gap-2">
                    <span
                      className="h-3 w-3 rounded-sm shrink-0"
                      style={{ backgroundColor: t.color || "#0284C7" }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{t.name}</span>
                  </p>
                  <p className="text-xs text-[var(--color-ink-soft)] tabular-nums">
                    {t.firstCount} First · {t.secondCount} Second ·{" "}
                    {t.thirdCount} Third
                  </p>
                </div>
                <p className="font-mono text-3xl font-extrabold tabular-nums text-[var(--color-sky-900)] shrink-0">
                  {t.totalPoints}
                </p>
              </LiquidGlassPanel>
            ))}
          </section>
        )}
      </main>

      <PublicFooter settings={settings} />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        mode="public"
        results={results}
        scorers={allScorers}
        onSelectResult={(r) => setSpotlightResult(r)}
      />

      {/* Winner Card Modal */}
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
                    {spotlightResult.stageZone || "Stage"}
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
