import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Circle,
  Database,
  ExternalLink,
  FileText,
  Layers,
  Trophy,
} from "lucide-react";
import { LiquidGlassPanel, ProgressRing } from "../../components/LiquidGlass.jsx";
import { LogoStrip } from "../../components/PublicIdentityHeader.jsx";
import SecurityMonitorPanel from "../../components/SecurityMonitorPanel.jsx";
import StarPenAwardsCard from "../../components/StarPenAwardsCard.jsx";
import { ActionFeedbackBanner, EmptyState } from "../../components/UiPrimitives.jsx";
import { useAuth } from "../../lib/authContext.jsx";
import {
  computeStarAndPenAwards,
  computeTeamLeaderboard,
  computeTopScorers,
  FESTIVAL_EDITIONS,
  formatPoints,
  getDefaultSettings,
  listCollectionOnce,
  resolveFestivalZones,
  seedSampleFestivalData,
  subscribeLogos,
  subscribePublicCollection,
  subscribePublishedResults,
  subscribeSettings,
} from "../../lib/festivalService.js";
import { exportResultsSummaryPdf } from "../../lib/festivalExports.js";

export default function OverviewPage() {
  const { activeFestival } = useAuth();
  const [settings, setSettings] = useState(() =>
    getDefaultSettings(activeFestival),
  );
  const [teams, setTeams] = useState([]);
  const [categories, setCategories] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [results, setResults] = useState([]);
  const [studentsList, setStudentsList] = useState([]);
  const [studentCount, setStudentCount] = useState(0);
  const [registrationCount, setRegistrationCount] = useState(0);
  const [logos, setLogos] = useState([]);
  const [seeding, setSeeding] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const zonesList = useMemo(() => resolveFestivalZones(settings), [settings]);
  const [awardScopeMode, setAwardScopeMode] = useState("all");
  const [awardSelectedZones, setAwardSelectedZones] = useState(() =>
    resolveFestivalZones(settings),
  );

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

  const loadProtectedCounts = useCallback(async () => {
    setErrorMsg("");
    try {
      const [stuRows, regRows] = await Promise.all([
        listCollectionOnce(activeFestival, "students", [], 500),
        listCollectionOnce(activeFestival, "registrations", [], 500),
      ]);
      setStudentsList(stuRows);
      setStudentCount(stuRows.length);
      setRegistrationCount(regRows.length);
    } catch (err) {
      setErrorMsg(err?.message || "Failed to load student and registration counts.");
    }
  }, [activeFestival]);

  useEffect(() => {
    setSettings(getDefaultSettings(activeFestival));
    setLogos([]);
    setTeams([]);
    setCategories([]);
    setPrograms([]);
    setSchedules([]);
    setResults([]);
    setStudentsList([]);
    setStudentCount(0);
    setRegistrationCount(0);
    setStatusMsg("");
    setErrorMsg("");

    const onSubErr = (err) => {
      if (err?.message) setErrorMsg(err.message);
    };
    const u0 = subscribeSettings(activeFestival, setSettings, onSubErr);
    const uLogos = subscribeLogos(activeFestival, setLogos, onSubErr);
    const u1 = subscribePublicCollection(activeFestival, "teams", setTeams, 50, onSubErr);
    const u2 = subscribePublicCollection(activeFestival, "categories", setCategories, 50, onSubErr);
    const u3 = subscribePublicCollection(
      activeFestival,
      "programs",
      setPrograms,
      250,
      onSubErr,
    );
    const u4 = subscribePublicCollection(activeFestival, "schedules", setSchedules, 200, onSubErr);
    const u5 = subscribePublishedResults(activeFestival, setResults, 250, onSubErr);

    loadProtectedCounts();

    return () => {
      u0();
      uLogos();
      u1();
      u2();
      u3();
      u4();
      u5();
    };
  }, [activeFestival, loadProtectedCounts]);

  const leaderboard = useMemo(
    () => computeTeamLeaderboard(teams, results),
    [teams, results],
  );

  const allScorers = useMemo(
    () => computeTopScorers(results, studentsList, programs, categories),
    [results, studentsList, programs, categories],
  );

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

  const maxPoints = useMemo(
    () => Math.max(1, ...leaderboard.map((t) => Number(t.totalPoints || 0))),
    [leaderboard],
  );

  const completionPct = useMemo(() => {
    if (!programs.length) return 0;
    return Math.min(100, Math.round((results.length / programs.length) * 100));
  }, [programs.length, results.length]);

  const editionLabel =
    FESTIVAL_EDITIONS[activeFestival]?.label || activeFestival;

  const workflowSteps = [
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
      desc: "Add students (Class 1–12), import Excel/CSV, assign Zone chest numbers, and print chest cards.",
      status: studentCount > 0 ? `${studentCount} students added` : "No students yet",
      done: studentCount > 0,
      to: "/admin/students",
      cta: "Add Students",
    },
    {
      step: "Step 3",
      title: "Programs & Entries",
      desc: "Add competition items, assign students to each event, and shuffle blind judging letters (A, B, C).",
      status:
        programs.length > 0
          ? `${programs.length} programs · ${registrationCount} entries`
          : "No programs yet",
      done: programs.length > 0 && registrationCount > 0,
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
      status: schedules.length > 0 ? `${schedules.length} time slots` : "Optional — no slots yet",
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
        results.length > 0
          ? `${results.length} of ${programs.length} published`
          : "Waiting for marks",
      done: results.length > 0,
      to: "/admin/mark-entry",
      cta: "Enter Marks",
    },
    {
      step: "Step 7",
      title: "Certificates, Posters & PDFs",
      desc: "Manage draft/published results, run AI audit, and download A4 PDFs & certificates.",
      status:
        results.length > 0
          ? "Ready to download"
          : "Available after publishing results",
      done: results.length > 0,
      to: "/admin/results",
      cta: "Open Results & PDFs",
    },
  ];

  const handleSeedSample = async () => {
    setSeeding(true);
    setStatusMsg("");
    setErrorMsg("");
    try {
      await seedSampleFestivalData(activeFestival);
      setStatusMsg(
        `Sample ${editionLabel} data loaded. Explore every step below or edit any record.`,
      );
      await loadProtectedCounts();
    } catch (err) {
      setErrorMsg(err?.message || "Failed to load sample data.");
    } finally {
      setSeeding(false);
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
            className="hidden sm:flex"
          />
          <div className="min-w-0">
            <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
              {editionLabel} · Festival Dashboard
            </h2>
            <p className="mt-0.5 text-xs text-[var(--color-ink-soft)]">
              Follow Steps 1 to 7 below to run your festival. Changes publish live to visitors immediately.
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
            onClick={async () => {
              setErrorMsg("");
              try {
                await exportResultsSummaryPdf(results, leaderboard, settings);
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
            <span>View Public Site</span>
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
        onRetry={loadProtectedCounts}
      />

      {/* Unified Executive Telemetry Strip */}
      <LiquidGlassPanel className="rounded-2xl overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--color-line)]">
          <div className="p-5">
            <p className="text-xs font-medium text-[var(--color-ink-soft)]">
              Competing Teams
            </p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[var(--color-sky-950)]">
              {teams.length}
            </p>
          </div>
          <div className="p-5 border-l border-[var(--color-line)] lg:border-l-0">
            <p className="text-xs font-medium text-[var(--color-ink-soft)]">
              Students
            </p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[var(--color-sky-950)]">
              {studentCount}
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-[var(--color-ink-soft)]">
              Programs
            </p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[var(--color-sky-950)]">
              {programs.length}
            </p>
          </div>
          <div className="p-5 border-l border-[var(--color-line)] lg:border-l-0 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[var(--color-ink-soft)]">
                Published Results
              </p>
              <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[var(--color-sky-700)]">
                {results.length}
              </p>
            </div>
            <ProgressRing value={completionPct} size={50} strokeWidth={4.5} />
          </div>
        </div>
      </LiquidGlassPanel>

      {/* Step-by-Step Festival Guide */}
      <LiquidGlassPanel as="section" className="rounded-2xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-line)] px-5 py-4">
          <div>
            <h3 className="text-sm font-bold text-[var(--color-ink)]">
              How It Works · Step-by-Step Setup
            </h3>
            <p className="text-xs text-[var(--color-ink-soft)]">
              Tap any step below to open that screen. You can also customize your festival name, date, logo, and point rules in{" "}
              <Link
                to="/admin/settings"
                className="font-semibold text-[var(--color-sky-700)] hover:underline"
              >
                Settings &amp; Logos
              </Link>
              .
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-px bg-[var(--color-line)]">
          {workflowSteps.map((item) => (
            <div
              key={item.step}
              className="bg-[var(--color-surface)] p-5 flex flex-col justify-between gap-3"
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
                <h4 className="font-display text-base font-bold text-[var(--color-sky-950)]">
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
      </LiquidGlassPanel>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Standings & Momentum Bars */}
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

        {/* Star & Pen Explainability + Top Scorers */}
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
