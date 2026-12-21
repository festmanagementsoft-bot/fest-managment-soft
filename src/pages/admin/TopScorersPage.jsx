import { Fragment, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Award,
  ChevronDown,
  Download,
  FileText,
  Printer,
  Search,
  Trophy,
} from "lucide-react";
import { LiquidGlassPanel } from "../../components/LiquidGlass.jsx";
import { ChampionPosterModal } from "../../components/PosterModals.jsx";
import StarPenAwardsCard from "../../components/StarPenAwardsCard.jsx";
import {
  ActionFeedbackBanner,
  EmptyState,
} from "../../components/UiPrimitives.jsx";
import { useAdminFestivalData } from "../../lib/adminDataContext.jsx";
import {
  computeStarAndPenAwards,
  formatPoints,
  formatProgramNumber,
} from "../../lib/festivalService.js";
import {
  exportCategoryAndScorersPdf,
  exportRowsToExcel,
} from "../../lib/festivalExports.js";

export default function TopScorersPage() {
  const {
    activeFestival,
    settings,
    teams,
    categories,
    students,
    publishedResults,
    allScorers: topScorers,
    zonesList,
    refresh,
  } = useAdminFestivalData();

  const isPrathibothsava = activeFestival === "prathibothsava";

  const [awardScopeMode, setAwardScopeMode] = useState("all");
  const [awardSelectedZones, setAwardSelectedZones] = useState(() => zonesList);

  const [search, setSearch] = useState("");
  const [genderFilter, setGenderFilter] = useState("all");
  const [stageFilter, setStageFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [zoneFilter, setZoneFilter] = useState("all");
  const [teamFilter, setTeamFilter] = useState("all");
  const [expandedKey, setExpandedKey] = useState("");
  const [showChampionModal, setShowChampionModal] = useState(false);
  const [posterTheme, setPosterTheme] = useState("light");
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    setAwardScopeMode(settings?.awardScopeMode || "all");
    const zones =
      Array.isArray(settings?.awardSelectedZones) &&
      settings.awardSelectedZones.length > 0
        ? settings.awardSelectedZones.filter((z) => zonesList.includes(z))
        : zonesList;
    setAwardSelectedZones(zones.length > 0 ? zones : zonesList);
  }, [settings?.awardScopeMode, settings?.awardSelectedZones, zonesList]);

  useEffect(() => {
    setSearch("");
    setGenderFilter("all");
    setStageFilter("all");
    setCategoryFilter("all");
    setZoneFilter("all");
    setTeamFilter("all");
    setExpandedKey("");
    setShowChampionModal(false);
    setStatusMsg("");
    setErrorMsg("");
  }, [activeFestival]);

  const toggleAwardZone = (zone) => {
    setAwardSelectedZones((prev) => {
      if (prev.includes(zone)) {
        const next = prev.filter((z) => z !== zone);
        return next.length > 0 ? next : [zone];
      }
      return zonesList.filter((z) => prev.includes(z) || z === zone);
    });
  };

  const resetAwardScope = () => {
    setAwardScopeMode(settings?.awardScopeMode || "all");
    const zones =
      Array.isArray(settings?.awardSelectedZones) &&
      settings.awardSelectedZones.length > 0
        ? settings.awardSelectedZones.filter((z) => zonesList.includes(z))
        : zonesList;
    setAwardSelectedZones(zones.length > 0 ? zones : zonesList);
  };

  const defaultScopeMode = settings?.awardScopeMode || "all";
  const isCustomScope = awardScopeMode !== defaultScopeMode;

  const starAndPen = useMemo(
    () =>
      computeStarAndPenAwards(topScorers, {
        festivalId: activeFestival,
        scopeMode: awardScopeMode,
        selectedZones: awardSelectedZones,
        availableZones: zonesList,
      }),
    [topScorers, activeFestival, awardScopeMode, awardSelectedZones, zonesList],
  );

  const studentClassByChest = useMemo(() => {
    const map = new Map();
    students.forEach((s) => {
      if (s?.chestNo) map.set(String(s.chestNo).trim(), s);
    });
    return map;
  }, [students]);

  const enrichedScorers = useMemo(() => {
    const q = search.trim().toLowerCase();

    return topScorers
      .map((s) => {
        let individualPts = 0;
        let groupSharePts = 0;
        let stagePts = 0;
        let offStagePts = 0;

        (s.programs || []).forEach((p) => {
          const pts = Number(p.points || 0);
          if (p.isGroup || p.programType === "group") {
            groupSharePts += pts;
          } else {
            individualPts += pts;
          }
          if ((p.stageZone || "Stage") === "Off Stage") {
            offStagePts += pts;
          } else {
            stagePts += pts;
          }
        });

        const matchedStu = studentClassByChest.get(String(s.chestNo || "").trim());
        const scopedTotal =
          stageFilter === "Stage"
            ? stagePts
            : stageFilter === "Off Stage"
              ? offStagePts
              : Number(s.totalPoints || 0);

        return {
          ...s,
          className: matchedStu?.className || "",
          individualPts: Math.round(individualPts * 100) / 100,
          groupSharePts: Math.round(groupSharePts * 100) / 100,
          stagePts: Math.round(stagePts * 100) / 100,
          offStagePts: Math.round(offStagePts * 100) / 100,
          scopedTotal: Math.round(scopedTotal * 100) / 100,
        };
      })
      .filter((s) => {
        if (stageFilter !== "all" && s.scopedTotal <= 0) return false;
        if (genderFilter !== "all" && (s.gender || "Mixed") !== genderFilter) {
          return false;
        }
        if (categoryFilter !== "all" && s.categoryId !== categoryFilter) {
          return false;
        }
        if (
          zoneFilter !== "all" &&
          (s.zoneType || "General") !== zoneFilter
        ) {
          return false;
        }
        if (teamFilter !== "all" && s.teamId !== teamFilter) {
          return false;
        }
        if (q) {
          const hit =
            s.name?.toLowerCase().includes(q) ||
            String(s.chestNo || "").toLowerCase().includes(q) ||
            s.teamName?.toLowerCase().includes(q) ||
            s.categoryName?.toLowerCase().includes(q) ||
            s.className?.toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (b.scopedTotal !== a.scopedTotal) return b.scopedTotal - a.scopedTotal;
        if ((b.firsts || 0) !== (a.firsts || 0)) {
          return (b.firsts || 0) - (a.firsts || 0);
        }
        return (b.totalRawMarks || 0) - (a.totalRawMarks || 0);
      });
  }, [
    topScorers,
    studentClassByChest,
    search,
    genderFilter,
    stageFilter,
    categoryFilter,
    zoneFilter,
    teamFilter,
  ]);

  const runSafeExport = async (fn, label = "export") => {
    setErrorMsg("");
    setStatusMsg("");
    try {
      await fn();
      setStatusMsg(`Generated ${label}.`);
    } catch (err) {
      setErrorMsg(err?.message || `Failed to generate ${label}.`);
    }
  };

  const handleExportExcel = () => {
    runSafeExport(() => {
      const rows = enrichedScorers.map((s, idx) => ({
        Rank: idx + 1,
        ChestNo: s.chestNo || "",
        Name: s.name || "",
        Gender: s.gender || "",
        Team: s.teamName || "",
        Zone: s.zoneType || "General",
        Category: s.categoryName || "",
        Class: s.className || "",
        IndividualPoints: s.individualPts,
        GroupSharePoints: s.groupSharePts,
        StagePoints: s.stagePts,
        OffStagePoints: s.offStagePts,
        TotalPoints: s.scopedTotal,
        FirstPlaces: s.firsts || 0,
        TotalWins: s.wins || 0,
      }));
      exportRowsToExcel(rows, "Top_Scorers_Champions.xlsx", "TopScorers");
    }, "Top Scorers Excel");
  };

  const handleExportPdf = () => {
    runSafeExport(
      () =>
        exportCategoryAndScorersPdf(
          categories,
          teams,
          publishedResults,
          topScorers,
          settings,
          {
            festivalId: activeFestival,
            scopeMode: awardScopeMode,
            selectedZones: awardSelectedZones,
            availableZones: zonesList,
          },
        ),
      "Top Scorers & Category PDF",
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
            Top Scorers &amp; Star / Pen Champions
          </h2>
          <p className="text-xs text-[var(--color-ink-soft)]">
            Individual champion tracking, raw-mark tie-break verification, and Boys &amp; Girls Star / Pen boards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={enrichedScorers.length === 0}
            onClick={handleExportExcel}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
            <span>Excel</span>
          </button>

          <button
            type="button"
            disabled={topScorers.length === 0}
            onClick={handleExportPdf}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
            <span>Champions PDF</span>
          </button>

          <button
            type="button"
            disabled={topScorers.length === 0}
            onClick={() => setShowChampionModal(true)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg liquid-glass-pill-active px-3.5 py-1.5 text-xs font-semibold hover:brightness-105 disabled:opacity-50 whitespace-nowrap"
          >
            <Trophy className="h-3.5 w-3.5" />
            <span>Champion Poster</span>
          </button>

          <Link
            to="/admin/exports"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
            <span>Exports Hub</span>
          </Link>
        </div>
      </div>

      <ActionFeedbackBanner
        status={statusMsg}
        error={errorMsg}
        onDismissStatus={() => setStatusMsg("")}
        onDismissError={() => setErrorMsg("")}
        onRetry={errorMsg ? refresh : undefined}
      />

      {/* Star & Pen of the Fest Master Card */}
      <LiquidGlassPanel className="rounded-2xl overflow-hidden">
        <StarPenAwardsCard
          starAndPen={starAndPen}
          awardScopeMode={awardScopeMode}
          onScopeModeChange={setAwardScopeMode}
          awardSelectedZones={awardSelectedZones}
          availableZones={zonesList}
          onToggleZone={toggleAwardZone}
          showResetButton={isCustomScope}
          onResetDefault={resetAwardScope}
          className="border-b-0"
        />
      </LiquidGlassPanel>

      {/* Main Filterable Individual Leaderboard */}
      <LiquidGlassPanel className="rounded-2xl overflow-hidden">
        <div className="border-b border-[var(--color-line)] p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[var(--color-sky-950)]">
                Individual Point Standings
              </h3>
              <p className="font-mono text-[11px] text-[var(--color-ink-soft)] tabular-nums">
                {enrichedScorers.length} of {topScorers.length} scoring participant
                {topScorers.length === 1 ? "" : "s"} · Click any row to inspect event breakdown
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Gender Wing Filter */}
              <div className="inline-flex items-center gap-1 rounded-lg liquid-glass-input p-0.5">
                {[
                  { id: "all", label: "All Wings" },
                  { id: "Boys", label: "Boys" },
                  ...(!isPrathibothsava ? [{ id: "Girls", label: "Girls" }] : []),
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setGenderFilter(opt.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                      genderFilter === opt.id
                        ? "liquid-glass-pill-active"
                        : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Stage / Off-Stage Filter */}
              <div className="inline-flex items-center gap-1 rounded-lg liquid-glass-input p-0.5">
                {[
                  { id: "all", label: "Stage + Off-Stage" },
                  { id: "Stage", label: "Stage Only" },
                  { id: "Off Stage", label: "Off Stage Only" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStageFilter(opt.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                      stageFilter === opt.id
                        ? "liquid-glass-pill-active"
                        : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-ink-soft)]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search chest, student, class..."
                className="w-full min-h-[38px] rounded-lg liquid-glass-input pl-8 pr-3 py-1.5 text-xs"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="min-h-[38px] rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold"
            >
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value)}
              aria-label="Filter by zone"
              className="min-h-[38px] rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold"
            >
              <option value="all">All Zones</option>
              {zonesList.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>

            <select
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value)}
              aria-label="Filter by team"
              className="min-h-[38px] rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold"
            >
              <option value="all">All Teams</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {enrichedScorers.length === 0 ? (
          <EmptyState
            icon={Award}
            title={
              topScorers.length === 0
                ? "No published top scorers yet"
                : "No scorers match the current filters"
            }
            description={
              topScorers.length === 0
                ? "Publish competition results in Mark Entry or Results Control to build individual point leaderboards."
                : "Clear or broaden the category, wing, or search filter above."
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--color-line)] bg-[var(--color-surface-muted)]/60 text-xs text-[var(--color-ink-soft)]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Rank</th>
                  <th className="px-4 py-3 font-semibold">Chest No</th>
                  <th className="px-4 py-3 font-semibold">Student</th>
                  <th className="px-4 py-3 font-semibold">Team</th>
                  <th className="px-4 py-3 font-semibold">Category / Class</th>
                  <th className="px-4 py-3 text-right font-semibold">Individual</th>
                  <th className="px-4 py-3 text-right font-semibold">Group Share</th>
                  <th className="px-4 py-3 text-right font-semibold">
                    {stageFilter === "Stage"
                      ? "Stage Pts"
                      : stageFilter === "Off Stage"
                        ? "Off-Stage Pts"
                        : "Total Points"}
                  </th>
                  <th className="px-4 py-3 text-right font-semibold">Wins</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-line)]">
                {enrichedScorers.map((s, idx) => {
                  const rowKey = s.key || `${s.chestNo}_${s.name}_${idx}`;
                  const isExpanded = expandedKey === rowKey;
                  return (
                    <Fragment key={rowKey}>
                      <tr
                        onClick={() =>
                          setExpandedKey(isExpanded ? "" : rowKey)
                        }
                        className="cursor-pointer hover:bg-[var(--color-surface-muted)]/60 transition-colors"
                      >
                        <td className="px-4 py-3 font-mono text-xs font-bold text-[var(--color-gold-700)] tabular-nums">
                          #{idx + 1}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-[var(--color-sky-950)] tabular-nums">
                          <Link
                            to={`/admin/students?q=${encodeURIComponent(s.chestNo || s.name || "")}`}
                            onClick={(e) => e.stopPropagation()}
                            className="hover:text-[#7c3aed] hover:underline"
                          >
                            {s.chestNo || "—"}
                          </Link>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-[var(--color-sky-950)]">
                              {s.name}
                            </span>
                            <ChevronDown
                              className={`h-3.5 w-3.5 text-[var(--color-ink-soft)] transition-transform ${
                                isExpanded ? "rotate-180" : ""
                              }`}
                            />
                          </div>
                          <p className="text-[11px] text-[var(--color-ink-soft)]">
                            {s.gender || "Mixed"} · Stage {formatPoints(s.stagePts)} / Off {formatPoints(s.offStagePts)}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {s.teamId ? (
                            <Link
                              to={`/admin/teams?teamId=${encodeURIComponent(s.teamId)}`}
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1.5 font-medium text-[var(--color-ink)] hover:text-[#7c3aed] hover:underline"
                            >
                              <span
                                className="h-2 w-2 rounded-full shrink-0"
                                style={{
                                  backgroundColor:
                                    s.teamColor || "var(--color-sky-700)",
                                }}
                              />
                              <span>{s.teamName || "—"}</span>
                            </Link>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--color-ink)]">
                              <span
                                className="h-2 w-2 rounded-full shrink-0"
                                style={{
                                  backgroundColor:
                                    s.teamColor || "var(--color-sky-700)",
                                }}
                              />
                              <span>{s.teamName || "—"}</span>
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-[var(--color-ink-soft)]">
                          <span>{s.categoryName || s.zoneType || "General"}</span>
                          {s.className && (
                            <span className="ml-1.5 font-mono text-[11px]">
                              · {s.className}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-[var(--color-ink)] tabular-nums">
                          {formatPoints(s.individualPts)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-[var(--color-ink-soft)] tabular-nums">
                          {formatPoints(s.groupSharePts)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-sm font-bold text-[var(--color-sky-700)] tabular-nums">
                          {formatPoints(s.scopedTotal)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-[var(--color-ink)] tabular-nums">
                          <span className="font-semibold">{s.wins || 0}</span>
                          <span className="text-[var(--color-ink-soft)]">
                            {" "}
                            ({s.firsts || 0}×1st)
                          </span>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-[var(--color-surface-muted)]/40">
                          <td colSpan={9} className="px-6 py-3">
                            <div className="space-y-1.5">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-sky-700)]">
                                Qualifying Event Breakdown ({(s.programs || []).length} events · Raw Total {formatPoints(s.totalRawMarks)})
                              </p>
                              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                                {(s.programs || []).map((ev, eIdx) => (
                                  <Link
                                    key={`${ev.programCode || ev.programName}-${eIdx}`}
                                    to={`/admin/results?q=${encodeURIComponent(ev.programName || "")}`}
                                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--color-line)] bg-[var(--color-surface)] px-3 py-2 text-xs hover:border-[#7c3aed] transition-colors"
                                  >
                                    <div className="min-w-0">
                                      <p className="truncate font-semibold text-[var(--color-ink)]">
                                        {ev.programCode ? `${formatProgramNumber(ev.programCode)} · ` : ""}
                                        {ev.programName}
                                      </p>
                                      <p className="text-[11px] text-[var(--color-ink-soft)]">
                                        {ev.stageZone || "Stage"} ·{" "}
                                        {ev.isGroup
                                          ? `Group ÷ ${ev.participantCount || 1}`
                                          : "Individual"}
                                      </p>
                                    </div>
                                    <div className="text-right shrink-0 font-mono tabular-nums">
                                      <p className="font-bold text-[var(--color-sky-700)]">
                                        {ev.rank ? `#${ev.rank}` : ev.grade || "—"} ·{" "}
                                        {formatPoints(ev.points)} pts
                                      </p>
                                      <p className="text-[10px] text-[var(--color-ink-soft)]">
                                        Raw {formatPoints(ev.rawScore)}
                                      </p>
                                    </div>
                                  </Link>
                                ))}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </LiquidGlassPanel>

      <ChampionPosterModal
        open={showChampionModal}
        settings={settings}
        starAndPen={starAndPen}
        topScorers={topScorers}
        posterTheme={posterTheme}
        onToggleTheme={() =>
          setPosterTheme((t) => (t === "light" ? "dark" : "light"))
        }
        runSafeExport={runSafeExport}
        onClose={() => setShowChampionModal(false)}
      />
    </div>
  );
}
