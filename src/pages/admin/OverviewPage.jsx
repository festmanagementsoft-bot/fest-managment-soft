import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Award,
  BarChart3,
  Check,
  ClipboardCheck,
  Copy,
  Database,
  ExternalLink,
  FileText,
  Layers,
  Monitor,
  PieChart,
  Share2,
  Sparkles,
  Trophy,
  UserCheck,
  Users,
} from "lucide-react";
import { LiquidGlassPanel, ProgressRing } from "../../components/LiquidGlass.jsx";
import StarPenAwardsCard from "../../components/StarPenAwardsCard.jsx";
import { ActionFeedbackBanner, EmptyState } from "../../components/UiPrimitives.jsx";
import { useAdminFestivalData } from "../../lib/adminDataContext.jsx";
import {
  computeStarAndPenAwards,
  FESTIVAL_EDITIONS,
  formatPoints,
  formatProgramNumber,
  seedSampleFestivalData,
} from "../../lib/festivalService.js";
import {
  computeFestivalActionQueue,
  computeTeamProgramCoverage,
} from "../../lib/meladAdminAnalytics.ts";
import { exportResultsSummaryPdf } from "../../lib/festivalExports.js";

const ZONE_PALETTE = [
  "#0284C7",
  "#7C3AED",
  "#059669",
  "#D97706",
  "#E11D48",
  "#0891B2",
  "#4F46E5",
  "#65A30D",
];

export default function OverviewPage() {
  const {
    activeFestival,
    settings,
    teams,
    categories,
    programs,
    schedules,
    students,
    registrations,
    markEntries,
    results,
    publishedResults,
    judges,
    leaderboard,
    allScorers,
    zonesList,
    refresh,
  } = useAdminFestivalData();

  const [seeding, setSeeding] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [copiedHubLink, setCopiedHubLink] = useState("");
  const [awardScopeMode, setAwardScopeMode] = useState("all");
  const [awardSelectedZones, setAwardSelectedZones] = useState(() => zonesList);

  useEffect(() => {
    setAwardScopeMode(settings?.awardScopeMode || "all");
    const zones =
      Array.isArray(settings?.awardSelectedZones) &&
      settings.awardSelectedZones.length > 0
        ? settings.awardSelectedZones.filter((z) => zonesList.includes(z))
        : zonesList;
    setAwardSelectedZones(zones.length > 0 ? zones : zonesList);
  }, [settings?.awardScopeMode, settings?.awardSelectedZones, zonesList]);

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

  const topScorers = useMemo(() => allScorers.slice(0, 6), [allScorers]);

  const starAndPen = useMemo(
    () =>
      computeStarAndPenAwards(allScorers, {
        festivalId: activeFestival,
        scopeMode: awardScopeMode,
        selectedZones: awardSelectedZones,
        availableZones: zonesList,
      }),
    [allScorers, activeFestival, awardScopeMode, awardSelectedZones, zonesList],
  );

  const teamCoverage = useMemo(
    () => computeTeamProgramCoverage(teams, programs, registrations, students),
    [teams, programs, registrations, students],
  );

  const actionQueue = useMemo(
    () =>
      computeFestivalActionQueue({
        programs,
        registrations,
        schedules,
        markEntries,
        results,
      }),
    [programs, registrations, schedules, markEntries, results],
  );

  const maxChartTeamCount = useMemo(
    () =>
      Math.max(
        1,
        ...teamCoverage.map((row) => Math.max(row.studentCount, row.entryCount)),
      ),
    [teamCoverage],
  );

  const zoneDistribution = useMemo(() => {
    const catById = new Map(categories.map((c) => [c.id, c]));
    const studentMap = new Map();
    const programMap = new Map();

    zonesList.forEach((z) => {
      studentMap.set(z, 0);
      programMap.set(z, 0);
    });

    students.forEach((s) => {
      const cat = catById.get(s.categoryId);
      const zone = cat?.zoneType || cat?.name || s.zoneType || zonesList[0] || "Other";
      studentMap.set(zone, (studentMap.get(zone) || 0) + 1);
    });

    programs.forEach((p) => {
      const cat = catById.get(p.categoryId);
      const zone = p.zoneType || cat?.zoneType || cat?.name || "General";
      programMap.set(zone, (programMap.get(zone) || 0) + 1);
    });

    const keys = Array.from(
      new Set([...zonesList, ...studentMap.keys(), ...programMap.keys()]),
    );
    const totalStudents = Math.max(1, students.length);
    return keys
      .map((zone, idx) => {
        const stuCount = studentMap.get(zone) || 0;
        const progCount = programMap.get(zone) || 0;
        return {
          zone,
          stuCount,
          progCount,
          pct: students.length > 0 ? Math.round((stuCount / totalStudents) * 100) : 0,
          color: ZONE_PALETTE[idx % ZONE_PALETTE.length],
        };
      })
      .filter((item) => item.stuCount > 0 || item.progCount > 0 || zonesList.includes(item.zone));
  }, [categories, programs, students, zonesList]);

  const maxPoints = useMemo(
    () => Math.max(1, ...leaderboard.map((t) => Number(t.totalPoints || 0))),
    [leaderboard],
  );

  const completionPct = useMemo(() => {
    if (!programs.length) return 0;
    return Math.min(100, Math.round((publishedResults.length / programs.length) * 100));
  }, [programs.length, publishedResults.length]);

  const telemetrySplits = useMemo(() => {
    const boys = students.filter((s) => s.gender !== "Girls").length;
    const girls = students.filter((s) => s.gender === "Girls").length;
    const getStageZone = (p) =>
      p.stageZone || (p.isStageItem === false ? "Off Stage" : "Stage");
    const stagePrograms = programs.filter((p) => getStageZone(p) !== "Off Stage").length;
    const offStagePrograms = programs.filter((p) => getStageZone(p) === "Off Stage").length;
    const activeJudges = judges.filter((j) => j.status !== "disabled").length;
    return { boys, girls, stagePrograms, offStagePrograms, activeJudges };
  }, [students, programs, judges]);

  const editionLabel =
    FESTIVAL_EDITIONS[activeFestival]?.label || activeFestival;

  const handleSeedSample = async () => {
    setSeeding(true);
    setStatusMsg("");
    setErrorMsg("");
    try {
      await seedSampleFestivalData(activeFestival);
      setStatusMsg(
        `Sample ${editionLabel} data loaded cleanly across teams, students, programs, and results.`,
      );
      refresh();
    } catch (err) {
      setErrorMsg(err?.message || "Failed to load sample data.");
    } finally {
      setSeeding(false);
    }
  };

  const buildPublicPathUrl = (routePath) => {
    if (typeof window !== "undefined" && window.location?.origin) {
      return `${window.location.origin}${routePath}`;
    }
    return routePath;
  };

  const handleCopyPortalLink = async (key, routePath, label) => {
    setErrorMsg("");
    try {
      const fullUrl = buildPublicPathUrl(routePath);
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(fullUrl);
        setCopiedHubLink(key);
        setStatusMsg(`${label} copied: ${fullUrl}`);
        setTimeout(() => {
          setCopiedHubLink((prev) => (prev === key ? "" : prev));
        }, 2200);
      } else {
        throw new Error("Clipboard permission unavailable.");
      }
    } catch (err) {
      setErrorMsg(err?.message || `Could not copy ${label}.`);
    }
  };

  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(
    `*${settings?.festivalTitle || editionLabel} — Live Results*\nView published results and team standings:\n${buildPublicPathUrl("/results")}`,
  )}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="font-display text-2xl font-extrabold text-[var(--color-sky-950)]">
            {editionLabel}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--color-ink-soft)]">
            Connected festival control center — click any team, pending queue, or program to jump straight in.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {teams.length === 0 && (
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeedSample}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 min-h-[38px] text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Database className="h-3.5 w-3.5" />
              <span>{seeding ? "Loading Demo..." : "Load Demo Data"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={async () => {
              setErrorMsg("");
              try {
                await exportResultsSummaryPdf(
                  publishedResults,
                  leaderboard,
                  settings,
                );
              } catch (err) {
                setErrorMsg(err?.message || "Failed to generate Official PDF.");
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3.5 py-2 min-h-[38px] text-xs font-semibold hover:border-violet-500 whitespace-nowrap shrink-0"
          >
            <FileText className="h-3.5 w-3.5 text-violet-600" />
            <span>Official PDF</span>
          </button>
          <Link
            to="/admin/programs"
            className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3.5 py-2 min-h-[38px] text-xs font-semibold hover:border-violet-500 whitespace-nowrap shrink-0"
          >
            <Layers className="h-3.5 w-3.5 text-indigo-600" />
            <span>Programs</span>
          </Link>
          <Link
            to="/admin/mark-entry"
            className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-pill-active px-3.5 py-2 min-h-[38px] text-xs font-semibold hover:brightness-105 whitespace-nowrap shrink-0"
          >
            <Award className="h-3.5 w-3.5" />
            <span>Mark Entry</span>
          </Link>
        </div>
      </div>

      <ActionFeedbackBanner
        status={statusMsg}
        error={errorMsg}
        onDismissStatus={() => setStatusMsg("")}
        onDismissError={() => setErrorMsg("")}
        onRetry={refresh}
      />

      {/* Official Melad KPI Card Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <Link
          to="/admin/teams"
          className="melad-stat-card p-4 flex items-start justify-between gap-2.5"
        >
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-ink-soft)]">
              Teams
            </p>
            <p className="mt-1.5 font-mono text-2xl font-extrabold tabular-nums text-[var(--color-sky-950)]">
              {teams.length}
            </p>
            <p className="mt-1 text-[11px] font-mono text-[var(--color-ink-soft)] tabular-nums">
              {zonesList.length} zones →
            </p>
          </div>
          <span className="h-9 w-9 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
            <Layers className="h-4 w-4" />
          </span>
        </Link>

        <Link
          to="/admin/students"
          className="melad-stat-card p-4 flex items-start justify-between gap-2.5"
        >
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-ink-soft)]">
              Students
            </p>
            <p className="mt-1.5 font-mono text-2xl font-extrabold tabular-nums text-[var(--color-sky-950)]">
              {students.length}
            </p>
            <p className="mt-1 text-[11px] font-mono text-[var(--color-ink-soft)] tabular-nums">
              B: {telemetrySplits.boys}
              {activeFestival !== "prathibothsava"
                ? ` · G: ${telemetrySplits.girls}`
                : ""}
            </p>
          </div>
          <span className="h-9 w-9 rounded-lg bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-300 flex items-center justify-center shrink-0">
            <Users className="h-4 w-4" />
          </span>
        </Link>

        <Link
          to="/admin/programs"
          className="melad-stat-card p-4 flex items-start justify-between gap-2.5"
        >
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-ink-soft)]">
              Programs
            </p>
            <p className="mt-1.5 font-mono text-2xl font-extrabold tabular-nums text-[var(--color-sky-950)]">
              {programs.length}
            </p>
            <p className="mt-1 text-[11px] font-mono text-[var(--color-ink-soft)] tabular-nums">
              Stg {telemetrySplits.stagePrograms} · Off {telemetrySplits.offStagePrograms}
            </p>
          </div>
          <span className="h-9 w-9 rounded-lg bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-300 flex items-center justify-center shrink-0">
            <ClipboardCheck className="h-4 w-4" />
          </span>
        </Link>

        <Link
          to="/admin/programs"
          className="melad-stat-card p-4 flex items-start justify-between gap-2.5"
        >
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-ink-soft)]">
              Entries
            </p>
            <p className="mt-1.5 font-mono text-2xl font-extrabold tabular-nums text-[var(--color-sky-950)]">
              {registrations.length}
            </p>
            <p className="mt-1 text-[11px] font-mono text-[var(--color-ink-soft)] tabular-nums">
              {schedules.length} scheduled
            </p>
          </div>
          <span className="h-9 w-9 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0">
            <BarChart3 className="h-4 w-4" />
          </span>
        </Link>

        <Link
          to="/admin/judges"
          className="melad-stat-card p-4 flex items-start justify-between gap-2.5"
        >
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-ink-soft)]">
              Judges
            </p>
            <p className="mt-1.5 font-mono text-2xl font-extrabold tabular-nums text-[var(--color-sky-950)]">
              {telemetrySplits.activeJudges}
            </p>
            <p className="mt-1 text-[11px] text-violet-700 dark:text-violet-300 font-semibold">
              Manage Panel →
            </p>
          </div>
          <span className="h-9 w-9 rounded-lg bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
            <UserCheck className="h-4 w-4" />
          </span>
        </Link>

        <Link
          to="/admin/results"
          className="melad-stat-card p-4 flex items-center justify-between gap-2"
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-ink-soft)]">
              Published
            </p>
            <p className="mt-1.5 font-mono text-2xl font-extrabold tabular-nums text-violet-700 dark:text-violet-300">
              {publishedResults.length}
            </p>
            <p className="mt-1 text-[11px] font-mono text-[var(--color-ink-soft)] tabular-nums">
              of {programs.length}
            </p>
          </div>
          <ProgressRing value={completionPct} size={46} strokeWidth={4.5} />
        </Link>
      </div>

      {/* Connected Operational Action Queue */}
      {programs.length > 0 && (
        <LiquidGlassPanel className="rounded-xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-line)] px-5 py-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-ink)]">
              Pending Workflow Queue
            </h3>
            <span className="font-mono text-[11px] text-[var(--color-ink-soft)] tabular-nums">
              Select any stage to continue directly
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--color-line)]">
            <Link
              to={`/admin/programs${
                actionQueue.unassignedPrograms[0]
                  ? `?view=participants&programId=${encodeURIComponent(actionQueue.unassignedPrograms[0].id)}`
                  : ""
              }`}
              className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--color-ink)] truncate">
                  Needs Entries
                </p>
                <p className="text-[11px] text-[var(--color-ink-soft)] truncate">
                  {actionQueue.unassignedPrograms[0]
                    ? `Next: ${formatProgramNumber(actionQueue.unassignedPrograms[0].code)} ${actionQueue.unassignedPrograms[0].name}`
                    : "All programs have entries"}
                </p>
              </div>
              <span className="font-mono text-sm font-bold tabular-nums text-violet-700 dark:text-violet-300 shrink-0">
                {actionQueue.counts.unassigned} →
              </span>
            </Link>

            <Link
              to={`/admin/schedule${
                actionQueue.unscheduledPrograms[0]
                  ? `?programId=${encodeURIComponent(actionQueue.unscheduledPrograms[0].id)}`
                  : ""
              }`}
              className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--color-ink)] truncate">
                  Needs Schedule
                </p>
                <p className="text-[11px] text-[var(--color-ink-soft)] truncate">
                  {actionQueue.unscheduledPrograms[0]
                    ? `Next: ${formatProgramNumber(actionQueue.unscheduledPrograms[0].code)} ${actionQueue.unscheduledPrograms[0].name}`
                    : "All active items scheduled"}
                </p>
              </div>
              <span className="font-mono text-sm font-bold tabular-nums text-indigo-600 dark:text-indigo-300 shrink-0">
                {actionQueue.counts.unscheduled} →
              </span>
            </Link>

            <Link
              to={`/admin/mark-entry${
                actionQueue.readyToScorePrograms[0]
                  ? `?programId=${encodeURIComponent(actionQueue.readyToScorePrograms[0].id)}`
                  : ""
              }`}
              className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--color-ink)] truncate">
                  Ready to Score
                </p>
                <p className="text-[11px] text-[var(--color-ink-soft)] truncate">
                  {actionQueue.readyToScorePrograms[0]
                    ? `Next: ${formatProgramNumber(actionQueue.readyToScorePrograms[0].code)} ${actionQueue.readyToScorePrograms[0].name}`
                    : "No unscored active programs"}
                </p>
              </div>
              <span className="font-mono text-sm font-bold tabular-nums text-amber-600 dark:text-amber-400 shrink-0">
                {actionQueue.counts.readyToScore} →
              </span>
            </Link>

            <Link
              to="/admin/results?status=draft"
              className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--color-ink)] truncate">
                  Drafts to Publish
                </p>
                <p className="text-[11px] text-[var(--color-ink-soft)] truncate">
                  {actionQueue.draftResultPrograms[0]
                    ? `Ready: ${formatProgramNumber(actionQueue.draftResultPrograms[0].code)} ${actionQueue.draftResultPrograms[0].name}`
                    : "No unpublished drafts"}
                </p>
              </div>
              <span className="font-mono text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400 shrink-0">
                {actionQueue.counts.draftResults} →
              </span>
            </Link>
          </div>
        </LiquidGlassPanel>
      )}

      {/* Melad-Style Visual Analytics Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Participants & Entries by Team Chart */}
        <LiquidGlassPanel className="lg:col-span-7 rounded-2xl overflow-hidden self-start">
          <div className="flex items-center justify-between gap-3 border-b border-[var(--color-line)] px-5 py-3.5">
            <div className="flex items-center gap-2 min-w-0">
              <BarChart3 className="h-4 w-4 text-[var(--color-sky-700)] shrink-0" />
              <h3 className="text-sm font-bold text-[var(--color-ink)] truncate">
                Participants &amp; Entries by Team
              </h3>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-medium text-[var(--color-ink-soft)] shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[var(--color-sky-700)]" />
                Students
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#10B981]" />
                Entries
              </span>
            </div>
          </div>

          {teamCoverage.length === 0 ? (
            <EmptyState
              icon={BarChart3}
              title="No teams to chart yet"
              description="Create competing teams in Step 1 to see student and program entry volume per team."
            />
          ) : (
            <div className="p-5 space-y-4">
              {teamCoverage.map((row) => {
                const stuPct = Math.round(
                  (row.studentCount / maxChartTeamCount) * 100,
                );
                const entPct = Math.round(
                  (row.entryCount / maxChartTeamCount) * 100,
                );
                return (
                  <div key={row.teamId} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: row.color || "#4F46E5" }}
                        />
                        <span className="font-semibold text-[var(--color-ink)] truncate">
                          {row.teamName}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] tabular-nums text-[var(--color-ink-soft)] shrink-0">
                        {row.studentCount} students · {row.entryCount} entries
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="h-2 w-full rounded-sm bg-[var(--color-line)] overflow-hidden">
                        <div
                          className="h-full rounded-sm transition-all duration-300"
                          style={{
                            width: `${stuPct}%`,
                            backgroundColor: row.color || "var(--color-sky-700)",
                          }}
                        />
                      </div>
                      <div className="h-2 w-full rounded-sm bg-[var(--color-line)] overflow-hidden">
                        <div
                          className="h-full rounded-sm bg-[#10B981] transition-all duration-300"
                          style={{ width: `${entPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </LiquidGlassPanel>

        {/* Zone Distribution */}
        <LiquidGlassPanel className="lg:col-span-5 rounded-2xl overflow-hidden self-start">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--color-line)] px-5 py-3.5">
            <div className="flex items-center gap-2">
              <PieChart className="h-4 w-4 text-[var(--color-sky-700)] shrink-0" />
              <h3 className="text-sm font-bold text-[var(--color-ink)]">
                Students &amp; Programs by Zone
              </h3>
            </div>
            <Link
              to="/admin/teams"
              className="text-xs font-semibold text-[var(--color-sky-700)] hover:underline"
            >
              Manage Zones
            </Link>
          </div>

          {zoneDistribution.length === 0 ? (
            <EmptyState
              icon={PieChart}
              title="No zones configured"
              description="Configure festival zones and categories in Step 1."
            />
          ) : (
            <div className="p-5 space-y-3">
              {/* Segmented SVG proportion bar */}
              {students.length > 0 && (
                <div className="h-3 w-full rounded-full overflow-hidden flex bg-[var(--color-line)]">
                  {zoneDistribution
                    .filter((z) => z.stuCount > 0)
                    .map((z) => (
                      <div
                        key={z.zone}
                        title={`${z.zone}: ${z.stuCount} students (${z.pct}%)`}
                        style={{
                          width: `${Math.max(4, z.pct)}%`,
                          backgroundColor: z.color,
                        }}
                        className="h-full transition-all duration-300"
                      />
                    ))}
                </div>
              )}

              <div className="divide-y divide-[var(--color-line)]">
                {zoneDistribution.map((z) => (
                  <Link
                    key={z.zone}
                    to={`/admin/students?q=${encodeURIComponent(z.zone)}`}
                    className="flex items-center justify-between gap-3 py-2 text-xs hover:text-[var(--color-sky-700)] transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: z.color }}
                      />
                      <span className="font-semibold text-[var(--color-ink)] truncate">
                        {z.zone}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums text-[var(--color-ink-soft)] shrink-0">
                      <span>{z.stuCount} students</span>
                      <span>·</span>
                      <span>{z.progCount} items</span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </LiquidGlassPanel>
      </div>

      {/* Team Program Coverage Matrix (Melad-style operational readiness tracker) */}
      {teams.length > 0 && programs.length > 0 && (
        <LiquidGlassPanel className="rounded-2xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-line)] px-5 py-3.5">
            <div>
              <h3 className="text-sm font-bold text-[var(--color-ink)]">
                Team Program Coverage Matrix
              </h3>
              <p className="text-xs text-[var(--color-ink-soft)]">
                Spot immediately which teams have filled their program entries and how many events still remain.
              </p>
            </div>
            <Link
              to="/admin/programs"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-sky-700)] hover:underline whitespace-nowrap"
            >
              <span>Assign Entries</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--color-line)] text-xs text-[var(--color-ink-soft)]">
                <tr>
                  <th className="px-5 py-2.5">Team</th>
                  <th className="px-4 py-2.5 text-right">Students</th>
                  <th className="px-4 py-2.5 text-right">Entries</th>
                  <th className="px-4 py-2.5 text-right">Covered Items</th>
                  <th className="px-4 py-2.5 text-right">Pending Items</th>
                  <th className="px-5 py-2.5 w-44">Program Coverage</th>
                  <th className="px-5 py-2.5 text-right">Next Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-line)]">
                {teamCoverage.map((row) => (
                  <tr
                    key={row.teamId}
                    className="hover:bg-[var(--color-surface-muted)]/60 transition-colors"
                  >
                    <td className="px-5 py-3 font-semibold">
                      <Link
                        to={`/admin/teams?teamId=${encodeURIComponent(row.teamId)}`}
                        className="flex items-center gap-2 hover:text-[var(--color-sky-700)] transition-colors"
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: row.color || "#4F46E5" }}
                        />
                        <span>{row.teamName}</span>
                        {row.teamCode && (
                          <span className="font-mono text-[11px] text-[var(--color-ink-soft)]">
                            {row.teamCode}
                          </span>
                        )}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      <Link
                        to={`/admin/students?teamId=${encodeURIComponent(row.teamId)}`}
                        className="hover:text-[var(--color-sky-700)] hover:underline"
                      >
                        {row.studentCount}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {row.entryCount}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#16A34A] font-semibold">
                      {row.coveredPrograms} / {row.totalPrograms}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[var(--color-ink-soft)]">
                      {row.pendingPrograms}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="h-2 flex-1 rounded-sm bg-[var(--color-line)] overflow-hidden">
                          <div
                            className="h-full rounded-sm transition-all duration-300"
                            style={{
                              width: `${row.coveragePct}%`,
                              backgroundColor:
                                row.coveragePct >= 80
                                  ? "#16A34A"
                                  : row.color || "var(--color-sky-700)",
                            }}
                          />
                        </div>
                        <span className="font-mono text-xs font-semibold tabular-nums w-9 text-right">
                          {row.coveragePct}%
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Link
                        to={`/admin/programs?view=participants&teamId=${encodeURIComponent(row.teamId)}${
                          row.nextPendingProgramId
                            ? `&programId=${encodeURIComponent(row.nextPendingProgramId)}`
                            : ""
                        }`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-sky-700)] hover:underline whitespace-nowrap"
                      >
                        <span>
                          {row.nextPendingProgramCode
                            ? `Assign ${formatProgramNumber(row.nextPendingProgramCode)}`
                            : "View Entries"}
                        </span>
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </LiquidGlassPanel>
      )}

      {/* Live Team Standings + Star/Pen & Top Scorers */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <LiquidGlassPanel className="lg:col-span-7 rounded-2xl overflow-hidden self-start">
          <div className="flex items-center justify-between border-b border-[var(--color-line)] px-5 py-4">
            <h3 className="text-sm font-bold text-[var(--color-ink)]">
              Live Team Standings · {editionLabel}
            </h3>
            <Link
              to="/admin/results"
              className="text-xs font-semibold text-[var(--color-sky-700)] hover:underline"
            >
              Results &amp; PDFs →
            </Link>
          </div>

          {leaderboard.length === 0 ? (
            <EmptyState
              icon={Layers}
              title="No teams created yet"
              description="Start with Step 1 (Teams & Categories) or load sample festival records above."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--color-line)] text-xs text-[var(--color-ink-soft)]">
                  <tr>
                    <th className="px-5 py-3 w-14">Rank</th>
                    <th className="px-5 py-3">Team</th>
                    <th className="px-5 py-3 w-32 hidden sm:table-cell">Progress</th>
                    <th className="px-5 py-3 text-right">1st</th>
                    <th className="px-5 py-3 text-right">2nd</th>
                    <th className="px-5 py-3 text-right">3rd</th>
                    <th className="px-5 py-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-line)]">
                  {leaderboard.map((t, i) => {
                    const widthPct = Math.round(
                      (Number(t.totalPoints || 0) / maxPoints) * 100,
                    );
                    return (
                      <tr
                        key={t.id}
                        className="hover:bg-[var(--color-surface-muted)]/60 transition-colors"
                      >
                        <td className="px-5 py-3 font-mono font-semibold tabular-nums">
                          #{i + 1}
                        </td>
                        <td className="px-5 py-3">
                          <Link
                            to={`/admin/teams?teamId=${encodeURIComponent(t.id)}`}
                            className="flex items-center gap-2.5 hover:text-[var(--color-sky-700)] transition-colors"
                          >
                            <span
                              className="h-3 w-3 rounded-sm shrink-0"
                              style={{ backgroundColor: t.color || "#4F46E5" }}
                            />
                            <span className="font-semibold">{t.name}</span>
                            {t.code && (
                              <span className="font-mono text-xs text-[var(--color-ink-soft)]">
                                {t.code}
                              </span>
                            )}
                          </Link>
                        </td>
                        <td className="px-5 py-3 hidden sm:table-cell">
                          <div className="h-2 w-full rounded-sm bg-[var(--color-line)] overflow-hidden">
                            <div
                              className="h-full rounded-sm transition-all duration-300"
                              style={{
                                width: `${widthPct}%`,
                                backgroundColor: t.color || "var(--color-sky-700)",
                              }}
                            />
                          </div>
                        </td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums">
                          {t.firstCount}
                        </td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums">
                          {t.secondCount}
                        </td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums">
                          {t.thirdCount}
                        </td>
                        <td className="px-5 py-3 text-right font-mono font-bold tabular-nums text-[var(--color-sky-900)]">
                          {formatPoints(t.totalPoints)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </LiquidGlassPanel>

        <LiquidGlassPanel className="lg:col-span-5 rounded-2xl overflow-hidden self-start">
          <StarPenAwardsCard
            compact
            starAndPen={starAndPen}
            awardScopeMode={awardScopeMode}
            onScopeModeChange={setAwardScopeMode}
            awardSelectedZones={awardSelectedZones}
            availableZones={zonesList}
            onToggleZone={toggleAwardZone}
            showResetButton
            onResetDefault={resetAwardScope}
          />

          <div className="divide-y divide-[var(--color-line)]">
            {topScorers.length === 0 ? (
              <EmptyState
                icon={Trophy}
                title="Awaiting published scores"
                description="Top individual performers and Star/Pen calculations appear automatically after publishing marks."
              />
            ) : (
              topScorers.map((s, idx) => (
                <Link
                  key={s.key}
                  to={`/admin/students?q=${encodeURIComponent(s.chestNo || s.name)}`}
                  className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-[var(--color-surface-muted)]/60 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      <span className="font-mono text-xs text-[var(--color-sky-700)] mr-1.5 tabular-nums">
                        #{idx + 1}
                      </span>
                      {s.name}
                    </p>
                    <p className="truncate text-xs text-[var(--color-ink-soft)]">
                      Chest {s.chestNo} · {s.teamName}
                    </p>
                  </div>
                  <span className="font-mono text-sm font-bold tabular-nums text-[var(--color-sky-900)] shrink-0">
                    {formatPoints(s.totalPoints)} pts
                  </span>
                </Link>
              ))
            )}
          </div>
        </LiquidGlassPanel>
      </div>

      {/* Official Melad-Software Portal Showcase Action Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="melad-stat-card p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <span className="h-11 w-11 rounded-xl bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-300 flex items-center justify-center shrink-0">
              <Sparkles className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[var(--color-sky-950)]">
                Result Poster Portal
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--color-ink-soft)]">
                Download high-resolution event posters, team standing boards, and winner certificates.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Link
              to="/admin/results"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg liquid-glass-pill-active px-3.5 py-1.5 text-xs font-semibold hover:brightness-105"
            >
              <Trophy className="h-3.5 w-3.5" />
              <span>Results &amp; Posters</span>
            </Link>
            <Link
              to="/team-point-poster"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold"
            >
              <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
              <span>Team Point Poster</span>
            </Link>
            <Link
              to="/certificate-studio"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold"
            >
              <Award className="h-3.5 w-3.5 text-violet-600" />
              <span>Certificate Studio</span>
            </Link>
          </div>
        </div>

        <div className="melad-stat-card p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <span className="h-11 w-11 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <ExternalLink className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[var(--color-sky-950)]">
                Public &amp; Role Portals
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--color-ink-soft)]">
                Share the verified public results hub or launch standalone Team Leader and Judge scoring portals.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => handleCopyPortalLink("public", "/results", "Public Results link")}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold"
            >
              {copiedHubLink === "public" ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-emerald-600" />
              )}
              <span>{copiedHubLink === "public" ? "Copied" : "Copy Link"}</span>
            </button>
            <Link
              to="/leader-portal"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold"
            >
              <Users className="h-3.5 w-3.5 text-indigo-600" />
              <span>Leader Portal</span>
            </Link>
            <Link
              to="/judge-portal"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold"
            >
              <UserCheck className="h-3.5 w-3.5 text-violet-600" />
              <span>Judge Portal</span>
            </Link>
            <a
              href={whatsappShareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold"
            >
              <Share2 className="h-3.5 w-3.5 text-emerald-600" />
              <span>WhatsApp</span>
            </a>
            <Link
              to="/results"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Public Results</span>
            </Link>
          </div>
        </div>

        <div className="melad-stat-card p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <span className="h-11 w-11 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
              <Monitor className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[var(--color-sky-950)]">
                Live Championship Display
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--color-ink-soft)]">
                Project real-time team scores, published podium cards, and ticker updates on stage screens.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => handleCopyPortalLink("display", "/live-display", "Live Display link")}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold"
            >
              {copiedHubLink === "display" ? (
                <Check className="h-3.5 w-3.5 text-amber-600" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-amber-600" />
              )}
              <span>{copiedHubLink === "display" ? "Copied" : "Copy Display Link"}</span>
            </button>
            <Link
              to="/live-display"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
            >
              <Monitor className="h-3.5 w-3.5" />
              <span>Open Live Display</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
