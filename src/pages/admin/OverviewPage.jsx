import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Award,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  Copy,
  Database,
  ExternalLink,
  FileText,
  Layers,
  Monitor,
  PieChart,
  Trophy,
  UserCheck,
} from "lucide-react";
import { LiquidGlassPanel, ProgressRing } from "../../components/LiquidGlass.jsx";
import { LogoStrip } from "../../components/PublicIdentityHeader.jsx";
import SecurityMonitorPanel from "../../components/SecurityMonitorPanel.jsx";
import StarPenAwardsCard from "../../components/StarPenAwardsCard.jsx";
import { ActionFeedbackBanner, EmptyState } from "../../components/UiPrimitives.jsx";
import { useAdminFestivalData } from "../../lib/adminDataContext.jsx";
import {
  computeStarAndPenAwards,
  FESTIVAL_EDITIONS,
  formatPoints,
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
    logos,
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
  const [copiedPublicLink, setCopiedPublicLink] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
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

  useEffect(() => {
    if (teams.length === 0 || programs.length === 0) {
      setGuideOpen(true);
    }
  }, [teams.length, programs.length]);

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

  const workflowSteps = useMemo(
    () => [
      {
        step: "Step 1",
        title: "Teams, Zones & Categories",
        desc: "Create competing teams, customize Zone names, and link classes to each Zone.",
        status:
          teams.length > 0 && categories.length > 0
            ? `${teams.length} teams · ${categories.length} categories`
            : "Not set up yet",
        done: teams.length > 0 && categories.length > 0,
        to: "/admin/teams",
        cta: "Set up Teams",
      },
      {
        step: "Step 2",
        title: "Students & Chest Numbers",
        desc: "Quick paste enroll, import Excel/CSV, assign Zone chest numbers, and print chest cards.",
        status:
          students.length > 0
            ? `${students.length} students added`
            : "No students yet",
        done: students.length > 0,
        to: "/admin/students",
        cta: "Add Students",
      },
      {
        step: "Step 3",
        title: "Programs & Entries",
        desc: "Use quick presets or add custom programs, assign entries, and shuffle blind codes (A, B, C).",
        status:
          programs.length > 0
            ? `${programs.length} programs · ${registrations.length} entries`
            : "No programs yet",
        done: programs.length > 0 && registrations.length > 0,
        to: "/admin/programs",
        cta: "Manage Programs",
      },
      {
        step: "Step 4",
        title: "Stage Schedule",
        desc:
          activeFestival === "prathibothsava"
            ? "Set Stage 1/2/3 & Off-Stage times, break slots, and live stage status."
            : "Set DD/MM/YYYY date, Zone, Off-Stage between classes, and sequential stage order.",
        status:
          schedules.length > 0
            ? `${schedules.length} time slots`
            : "Optional — no slots yet",
        done: schedules.length > 0,
        to: "/admin/schedule",
        cta: "Open Schedule",
      },
      {
        step: "Step 5",
        title: "Public Notices",
        desc: "Publish urgent green-room calls, schedule updates, or pinned announcements.",
        status: "Live announcements",
        done: true,
        to: "/admin/announcements",
        cta: "Manage Notices",
      },
      {
        step: "Step 6",
        title: "Enter Marks & Publish",
        desc: "Type scores up to Max Marks, run AI Score Check, and publish results live.",
        status:
          publishedResults.length > 0
            ? `${publishedResults.length} of ${programs.length} published`
            : "Waiting for marks",
        done: publishedResults.length > 0,
        to: "/admin/mark-entry",
        cta: "Enter Marks",
      },
      {
        step: "Step 7",
        title: "Certificates, Posters & PDFs",
        desc: "Manage draft/published results, Top Scorers, Star & Pen, and bulk A4 PDFs.",
        status:
          publishedResults.length > 0
            ? "Ready to download"
            : "Available after publishing results",
        done: publishedResults.length > 0,
        to: "/admin/results",
        cta: "Open Results & PDFs",
      },
    ],
    [
      activeFestival,
      categories.length,
      programs.length,
      publishedResults.length,
      registrations.length,
      schedules.length,
      students.length,
      teams.length,
    ],
  );

  const completedStepCount = workflowSteps.filter((s) => s.done).length;

  const handleSeedSample = async () => {
    setSeeding(true);
    setStatusMsg("");
    setErrorMsg("");
    try {
      await seedSampleFestivalData(activeFestival);
      setStatusMsg(
        `Sample ${editionLabel} data loaded. Explore every step below or edit any record.`,
      );
      refresh();
    } catch (err) {
      setErrorMsg(err?.message || "Failed to load sample data.");
    } finally {
      setSeeding(false);
    }
  };

  const handleCopyPublicLink = async () => {
    try {
      const publicUrl = `${window.location.origin}/`;
      await navigator.clipboard.writeText(publicUrl);
      setCopiedPublicLink(true);
      setStatusMsg(`Public Results Hub link copied: ${publicUrl}`);
      setTimeout(() => setCopiedPublicLink(false), 2500);
    } catch {
      setErrorMsg("Could not copy public link to clipboard.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4 min-w-0">
          <LogoStrip
            settings={settings}
            logos={logos}
            size="sm"
            showFallbackEmblem
            className="hidden sm:flex"
          />
          <div className="min-w-0">
            <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
              {editionLabel} · Control Center
            </h2>
            <p className="mt-0.5 text-xs text-[var(--color-ink-soft)]">
              Unified real-time festival analytics, team coverage, and live publishing hub.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {teams.length === 0 && (
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeedSample}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 min-h-[38px] text-xs font-semibold text-white hover:bg-amber-700 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300 disabled:opacity-60 whitespace-nowrap"
            >
              <Database className="h-3.5 w-3.5" />
              <span>{seeding ? "Loading Demo..." : "Try Demo Data"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopyPublicLink}
            className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3.5 py-2 min-h-[38px] text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap"
          >
            {copiedPublicLink ? (
              <Check className="h-3.5 w-3.5 text-[#16A34A]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>{copiedPublicLink ? "Copied Link" : "Copy Public Link"}</span>
          </button>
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
            className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3.5 py-2 min-h-[38px] text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Official PDF</span>
          </button>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3.5 py-2 min-h-[38px] text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Public Site</span>
          </Link>
          <Link
            to="/admin/mark-entry"
            className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-pill-active px-3.5 py-2 min-h-[38px] text-xs font-semibold hover:brightness-105 whitespace-nowrap"
          >
            <Award className="h-3.5 w-3.5" />
            <span>Enter Marks</span>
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

      {/* Unified Executive Telemetry Strip (6 KPI columns matching Melad + Splits) */}
      <LiquidGlassPanel className="rounded-2xl overflow-hidden">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
          <div className="p-4 sm:p-5 border-b border-r border-[var(--color-line)] lg:border-b-0">
            <p className="text-xs font-medium text-[var(--color-ink-soft)]">
              Competing Teams
            </p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[var(--color-sky-950)]">
              {teams.length}
            </p>
            <p className="mt-0.5 text-[11px] font-mono text-[var(--color-ink-soft)] tabular-nums">
              {zonesList.length} zones
            </p>
          </div>
          <div className="p-4 sm:p-5 border-b border-[var(--color-line)] sm:border-r lg:border-b-0">
            <p className="text-xs font-medium text-[var(--color-ink-soft)]">
              Students
            </p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[var(--color-sky-950)]">
              {students.length}
            </p>
            <p className="mt-0.5 text-[11px] font-mono text-[var(--color-ink-soft)] tabular-nums">
              B: {telemetrySplits.boys}
              {activeFestival !== "prathibothsava"
                ? ` · G: ${telemetrySplits.girls}`
                : ""}
            </p>
          </div>
          <div className="p-4 sm:p-5 border-b border-r border-[var(--color-line)] sm:border-r-0 lg:border-b-0 lg:border-r">
            <p className="text-xs font-medium text-[var(--color-ink-soft)]">
              Programs
            </p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[var(--color-sky-950)]">
              {programs.length}
            </p>
            <p className="mt-0.5 text-[11px] font-mono text-[var(--color-ink-soft)] tabular-nums">
              Stg {telemetrySplits.stagePrograms} · Off {telemetrySplits.offStagePrograms}
            </p>
          </div>
          <div className="p-4 sm:p-5 border-b border-[var(--color-line)] sm:border-b-0 sm:border-r">
            <p className="text-xs font-medium text-[var(--color-ink-soft)]">
              Event Entries
            </p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[var(--color-sky-950)]">
              {registrations.length}
            </p>
            <p className="mt-0.5 text-[11px] font-mono text-[var(--color-ink-soft)] tabular-nums">
              {schedules.length} timed slots
            </p>
          </div>
          <Link
            to="/admin/judges"
            className="p-4 sm:p-5 border-b border-r border-[var(--color-line)] sm:border-b-0 lg:border-r hover:bg-[var(--color-surface-muted)]/60 transition-colors"
          >
            <p className="text-xs font-medium text-[var(--color-ink-soft)] flex items-center gap-1">
              <UserCheck className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
              <span>Judges</span>
            </p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[var(--color-sky-950)]">
              {telemetrySplits.activeJudges}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--color-sky-700)] font-semibold">
              Manage Panel →
            </p>
          </Link>
          <div className="p-4 sm:p-5 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[var(--color-ink-soft)]">
                Published
              </p>
              <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[var(--color-sky-700)]">
                {publishedResults.length}
              </p>
              <p className="mt-0.5 text-[11px] font-mono text-[var(--color-ink-soft)] tabular-nums">
                of {programs.length}
              </p>
            </div>
            <ProgressRing value={completionPct} size={46} strokeWidth={4.5} />
          </div>
        </div>
      </LiquidGlassPanel>

      {/* Melad Portal Launchers Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Link
          to="/live-display"
          className="liquid-glass rounded-xl px-4 py-3 flex items-center justify-between gap-3 hover:border-[var(--color-sky-700)] transition-colors"
        >
          <div className="min-w-0">
            <p className="text-xs font-bold text-[var(--color-sky-950)] flex items-center gap-1.5">
              <Monitor className="h-3.5 w-3.5 text-[#16A34A]" />
              <span>Live Auditorium Display</span>
            </p>
            <p className="text-[11px] text-[var(--color-ink-soft)] truncate">
              Auto-cycling projector leaderboard &amp; live stage screen
            </p>
          </div>
          <ArrowRight className="h-4 w-4 text-[var(--color-sky-700)] shrink-0" />
        </Link>

        <Link
          to="/admin/top-scorers"
          className="liquid-glass rounded-xl px-4 py-3 flex items-center justify-between gap-3 hover:border-[var(--color-sky-700)] transition-colors"
        >
          <div className="min-w-0">
            <p className="text-xs font-bold text-[var(--color-sky-950)] flex items-center gap-1.5">
              <Trophy className="h-3.5 w-3.5 text-amber-500" />
              <span>Top Scorers &amp; Star/Pen</span>
            </p>
            <p className="text-[11px] text-[var(--color-ink-soft)] truncate">
              Individual champions, Vocal &amp; Pen awards, Boy/Girl leaders
            </p>
          </div>
          <ArrowRight className="h-4 w-4 text-[var(--color-sky-700)] shrink-0" />
        </Link>

        <Link
          to="/admin/exports"
          className="liquid-glass rounded-xl px-4 py-3 flex items-center justify-between gap-3 hover:border-[var(--color-sky-700)] transition-colors"
        >
          <div className="min-w-0">
            <p className="text-xs font-bold text-[var(--color-sky-950)] flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
              <span>Exports &amp; Print Center</span>
            </p>
            <p className="text-[11px] text-[var(--color-ink-soft)] truncate">
              Chest cards, call sheets, judge packets, certificates &amp; Excel
            </p>
          </div>
          <ArrowRight className="h-4 w-4 text-[var(--color-sky-700)] shrink-0" />
        </Link>

        <Link
          to="/results"
          className="liquid-glass rounded-xl px-4 py-3 flex items-center justify-between gap-3 hover:border-[var(--color-sky-700)] transition-colors"
        >
          <div className="min-w-0">
            <p className="text-xs font-bold text-[var(--color-sky-950)] flex items-center gap-1.5">
              <ExternalLink className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
              <span>Public Results Portal</span>
            </p>
            <p className="text-[11px] text-[var(--color-ink-soft)] truncate">
              Verify live results as parents, students &amp; teams see them
            </p>
          </div>
          <ArrowRight className="h-4 w-4 text-[var(--color-sky-700)] shrink-0" />
        </Link>
      </div>

      {/* Connected Melad Operational Action Queue */}
      {programs.length > 0 && (
        <LiquidGlassPanel className="rounded-2xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-line)] px-5 py-3">
            <h3 className="text-xs font-bold text-[var(--color-ink)]">
              Live Action Queue · Next Workspaces
            </h3>
            <span className="font-mono text-[11px] text-[var(--color-ink-soft)] tabular-nums">
              Jump directly to any pending item
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--color-line)]">
            <Link
              to={`/admin/programs${
                actionQueue.unassignedPrograms[0]
                  ? `?programId=${encodeURIComponent(actionQueue.unassignedPrograms[0].id)}`
                  : ""
              }`}
              className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-[var(--color-surface-muted)]/60 transition-colors"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--color-ink)] truncate">
                  Needs Entries
                </p>
                <p className="text-[11px] text-[var(--color-ink-soft)] truncate">
                  {actionQueue.unassignedPrograms[0]
                    ? `Next: ${actionQueue.unassignedPrograms[0].code} ${actionQueue.unassignedPrograms[0].name}`
                    : "All programs have entries"}
                </p>
              </div>
              <span className="font-mono text-sm font-bold tabular-nums text-[var(--color-sky-700)] shrink-0">
                {actionQueue.counts.unassigned} →
              </span>
            </Link>

            <Link
              to={`/admin/schedule${
                actionQueue.unscheduledPrograms[0]
                  ? `?programId=${encodeURIComponent(actionQueue.unscheduledPrograms[0].id)}`
                  : ""
              }`}
              className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-[var(--color-surface-muted)]/60 transition-colors"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--color-ink)] truncate">
                  Needs Schedule
                </p>
                <p className="text-[11px] text-[var(--color-ink-soft)] truncate">
                  {actionQueue.unscheduledPrograms[0]
                    ? `Next: ${actionQueue.unscheduledPrograms[0].code} ${actionQueue.unscheduledPrograms[0].name}`
                    : "All active items scheduled"}
                </p>
              </div>
              <span className="font-mono text-sm font-bold tabular-nums text-[var(--color-sky-700)] shrink-0">
                {actionQueue.counts.unscheduled} →
              </span>
            </Link>

            <Link
              to={`/admin/mark-entry${
                actionQueue.readyToScorePrograms[0]
                  ? `?programId=${encodeURIComponent(actionQueue.readyToScorePrograms[0].id)}`
                  : ""
              }`}
              className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-[var(--color-surface-muted)]/60 transition-colors"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--color-ink)] truncate">
                  Ready to Score
                </p>
                <p className="text-[11px] text-[var(--color-ink-soft)] truncate">
                  {actionQueue.readyToScorePrograms[0]
                    ? `Next: ${actionQueue.readyToScorePrograms[0].code} ${actionQueue.readyToScorePrograms[0].name}`
                    : "No unscored active programs"}
                </p>
              </div>
              <span className="font-mono text-sm font-bold tabular-nums text-amber-600 dark:text-amber-400 shrink-0">
                {actionQueue.counts.readyToScore} →
              </span>
            </Link>

            <Link
              to="/admin/results?status=draft"
              className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-[var(--color-surface-muted)]/60 transition-colors"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--color-ink)] truncate">
                  Drafts to Publish
                </p>
                <p className="text-[11px] text-[var(--color-ink-soft)] truncate">
                  {actionQueue.draftResultPrograms[0]
                    ? `Ready: ${actionQueue.draftResultPrograms[0].code} ${actionQueue.draftResultPrograms[0].name}`
                    : "No unpublished drafts"}
                </p>
              </div>
              <span className="font-mono text-sm font-bold tabular-nums text-[#16A34A] shrink-0">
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
                          style={{ backgroundColor: row.color || "#0284C7" }}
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
                  <div
                    key={z.zone}
                    className="flex items-center justify-between gap-3 py-2 text-xs"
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
                  </div>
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
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: row.color || "#0284C7" }}
                        />
                        <span>{row.teamName}</span>
                        {row.teamCode && (
                          <span className="font-mono text-[11px] text-[var(--color-ink-soft)]">
                            {row.teamCode}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {row.studentCount}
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
                        to={`/admin/programs?teamId=${encodeURIComponent(row.teamId)}${
                          row.nextPendingProgramId
                            ? `&programId=${encodeURIComponent(row.nextPendingProgramId)}`
                            : ""
                        }`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-sky-700)] hover:underline whitespace-nowrap"
                      >
                        <span>
                          {row.nextPendingProgramCode
                            ? `Assign ${row.nextPendingProgramCode}`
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

      {/* Collapsible Step-by-Step Setup Guide */}
      <LiquidGlassPanel as="section" className="rounded-2xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-mono text-xs font-bold tabular-nums text-[var(--color-sky-700)]">
              {completedStepCount} / {workflowSteps.length}
            </span>
            <div>
              <h3 className="text-sm font-bold text-[var(--color-ink)]">
                Festival Setup Workflow · Steps 1–7
              </h3>
              <p className="text-xs text-[var(--color-ink-soft)]">
                Quick-launch checklist across Teams, Students, Programs, Stage Schedule, Marks, and PDFs.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setGuideOpen((prev) => !prev)}
            aria-expanded={guideOpen}
            className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 min-h-[34px] text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <span>{guideOpen ? "Hide Workflow" : "Open Steps 1–7"}</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${
                guideOpen ? "rotate-180" : ""
              }`}
            />
          </button>
        </div>

        {guideOpen && (
          <div className="border-t border-[var(--color-line)] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 p-4 sm:p-5">
            {workflowSteps.map((item) => (
              <div
                key={item.step}
                className="rounded-xl border border-[var(--color-line)] bg-[var(--color-surface-muted)]/45 hover:bg-[var(--color-surface)] hover:border-[var(--color-sky-700)]/45 transition-all p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[var(--color-sky-700)]">
                      {item.step}
                    </span>
                    {item.done ? (
                      <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0" />
                    ) : (
                      <Circle className="h-4 w-4 text-[var(--color-ink-soft)] opacity-50 shrink-0" />
                    )}
                  </div>
                  <h4 className="font-display text-sm font-bold text-[var(--color-sky-950)]">
                    {item.title}
                  </h4>
                  <p className="text-xs leading-relaxed text-[var(--color-ink-soft)]">
                    {item.desc}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[var(--color-line)]">
                  <span className="font-mono text-[11px] text-[var(--color-ink-soft)] truncate">
                    {item.status}
                  </span>
                  <Link
                    to={item.to}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-sky-700)] hover:underline whitespace-nowrap shrink-0"
                  >
                    <span>{item.cta}</span>
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </LiquidGlassPanel>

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
                          <div className="flex items-center gap-2.5">
                            <span
                              className="h-3 w-3 rounded-sm shrink-0"
                              style={{ backgroundColor: t.color || "#0284C7" }}
                            />
                            <span className="font-semibold">{t.name}</span>
                            {t.code && (
                              <span className="font-mono text-xs text-[var(--color-ink-soft)]">
                                {t.code}
                              </span>
                            )}
                          </div>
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
                <div
                  key={s.key}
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
                </div>
              ))
            )}
          </div>
        </LiquidGlassPanel>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-semibold text-[var(--color-ink-soft)]">
            Live Protection Feed
          </span>
          <Link
            to="/admin/security"
            className="text-xs font-semibold text-[var(--color-sky-700)] hover:underline"
          >
            Full Security Monitor →
          </Link>
        </div>
        <SecurityMonitorPanel compact />
      </div>
    </div>
  );
}
