import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Award, Database, ExternalLink, FileText, Trophy } from "lucide-react";
import liquidGlassPavilion from "../../assets/images/liquid_glass_pavilion_1797052021969.jpg";
import prismCrestSculpture from "../../assets/images/prism_crest_sculpture_1797052020177.jpg";
import { LiquidGlassPanel, ProgressRing } from "../../components/LiquidGlass.jsx";
import { useAuth } from "../../lib/authContext.jsx";
import {
  computeTeamLeaderboard,
  computeTopScorers,
  FESTIVAL_EDITIONS,
  getDefaultSettings,
  listCollectionOnce,
  seedSampleFestivalData,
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
  const [programs, setPrograms] = useState([]);
  const [results, setResults] = useState([]);
  const [studentCount, setStudentCount] = useState(0);
  const [seeding, setSeeding] = useState(false);
  const [seedMessage, setSeedMessage] = useState("");
  const [crestFailed, setCrestFailed] = useState(false);

  useEffect(() => {
    setSettings(getDefaultSettings(activeFestival));
    setTeams([]);
    setPrograms([]);
    setResults([]);
    setStudentCount(0);
    setSeedMessage("");

    const onSubErr = () => {};
    const u0 = subscribeSettings(activeFestival, setSettings, onSubErr);
    const u1 = subscribePublicCollection(activeFestival, "teams", setTeams, 50, onSubErr);
    const u2 = subscribePublicCollection(
      activeFestival,
      "programs",
      setPrograms,
      250,
      onSubErr,
    );
    const u3 = subscribePublishedResults(activeFestival, setResults, 250, onSubErr);

    let cancelled = false;
    listCollectionOnce(activeFestival, "students", [], 500)
      .then((rows) => {
        if (!cancelled) setStudentCount(rows.length);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      u0();
      u1();
      u2();
      u3();
    };
  }, [activeFestival]);

  const leaderboard = useMemo(
    () => computeTeamLeaderboard(teams, results),
    [teams, results],
  );

  const topScorers = useMemo(
    () => computeTopScorers(results).slice(0, 6),
    [results],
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

  const handleSeedSample = async () => {
    setSeeding(true);
    setSeedMessage("");
    try {
      await seedSampleFestivalData(activeFestival);
      setSeedMessage(`Sample ${editionLabel} data loaded into Firestore.`);
      const rows = await listCollectionOnce(activeFestival, "students", [], 500);
      setStudentCount(rows.length);
    } catch (err) {
      setSeedMessage(err?.message || "Failed to seed sample data.");
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          {!crestFailed && (
            <>
              <img
                src={liquidGlassPavilion}
                alt={`${editionLabel} pavilion`}
                referrerPolicy="no-referrer"
                onError={() => setCrestFailed(true)}
                className="hidden sm:block dark:hidden h-12 w-12 rounded-2xl object-cover border border-[var(--color-line)] shrink-0"
              />
              <img
                src={prismCrestSculpture}
                alt={`${editionLabel} emblem`}
                referrerPolicy="no-referrer"
                onError={() => setCrestFailed(true)}
                className="hidden sm:dark:block h-12 w-12 rounded-2xl object-cover border border-[var(--color-line)] shrink-0"
              />
            </>
          )}
          <div>
            <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
              {editionLabel} · Command Overview
            </h2>
            <p className="mt-0.5 text-xs text-[var(--color-ink-soft)]">
              Live telemetry of houses, registered students, competition programs, and published results.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {teams.length === 0 && (
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeedSample}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300 disabled:opacity-60 whitespace-nowrap"
            >
              <Database className="h-3.5 w-3.5" />
              <span>
                {seeding ? "Loading Sample..." : `Load ${editionLabel} Sample`}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={async () => {
              try {
                await exportResultsSummaryPdf(results, leaderboard, settings);
              } catch (err) {
                setSeedMessage(err?.message || "Failed to generate Official PDF.");
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-input px-3.5 py-2 text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Official PDF</span>
          </button>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-input px-3.5 py-2 text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Public Hub</span>
          </Link>
          <Link
            to="/admin/mark-entry"
            className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-pill-active px-3.5 py-2 text-xs font-semibold hover:brightness-105 whitespace-nowrap"
          >
            <Award className="h-3.5 w-3.5" />
            <span>Enter Marks</span>
          </Link>
        </div>
      </div>

      {seedMessage && (
        <div className="rounded-xl border border-sky-400/50 bg-sky-100/70 dark:bg-sky-900/35 px-4 py-2.5 text-xs font-semibold text-[var(--color-sky-950)]">
          {seedMessage}
        </div>
      )}

      {/* Executive KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <LiquidGlassPanel interactive className="rounded-3xl p-5">
          <p className="text-xs font-medium text-[var(--color-ink-soft)]">
            Houses / Teams
          </p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[var(--color-sky-950)]">
            {teams.length}
          </p>
        </LiquidGlassPanel>
        <LiquidGlassPanel interactive className="rounded-3xl p-5">
          <p className="text-xs font-medium text-[var(--color-ink-soft)]">
            Registered Students
          </p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[var(--color-sky-950)]">
            {studentCount}
          </p>
        </LiquidGlassPanel>
        <LiquidGlassPanel interactive className="rounded-3xl p-5">
          <p className="text-xs font-medium text-[var(--color-ink-soft)]">
            Programs
          </p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[var(--color-sky-950)]">
            {programs.length}
          </p>
        </LiquidGlassPanel>
        <LiquidGlassPanel
          interactive
          className="rounded-3xl p-5 flex items-center justify-between gap-3"
        >
          <div>
            <p className="text-xs font-medium text-[var(--color-ink-soft)]">
              Published Results
            </p>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[var(--color-sky-700)]">
              {results.length}
            </p>
          </div>
          <ProgressRing value={completionPct} size={52} strokeWidth={4.5} />
        </LiquidGlassPanel>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Standings & Momentum Bars */}
        <LiquidGlassPanel className="lg:col-span-8 rounded-3xl overflow-hidden self-start">
          <div className="flex items-center justify-between border-b border-[var(--color-line)] px-5 py-4">
            <h3 className="text-sm font-bold text-[var(--color-ink)]">
              Live Championship Standings · {editionLabel}
            </h3>
            <Link
              to="/admin/results"
              className="text-xs font-semibold text-[var(--color-sky-700)] hover:underline"
            >
              Results &amp; PDFs →
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--color-line)] text-xs font-semibold text-[var(--color-ink-soft)]">
                <tr>
                  <th className="px-5 py-3 w-14">Rank</th>
                  <th className="px-5 py-3">Team</th>
                  <th className="px-5 py-3 w-32 hidden sm:table-cell">Momentum</th>
                  <th className="px-5 py-3 text-right">1st</th>
                  <th className="px-5 py-3 text-right">2nd</th>
                  <th className="px-5 py-3 text-right">3rd</th>
                  <th className="px-5 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-line)]">
                {leaderboard.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-5 py-8 text-center text-xs text-[var(--color-ink-soft)]"
                    >
                      No teams configured for {editionLabel} yet. Add teams or load sample data to begin.
                    </td>
                  </tr>
                ) : (
                  leaderboard.map((t, i) => {
                    const widthPct = Math.round(
                      (Number(t.totalPoints || 0) / maxPoints) * 100,
                    );
                    return (
                      <tr key={t.id}>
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
                            <span className="font-mono text-xs text-[var(--color-ink-soft)]">
                              {t.code}
                            </span>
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
                          {t.totalPoints}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </LiquidGlassPanel>

        {/* Top Scorers */}
        <LiquidGlassPanel className="lg:col-span-4 rounded-3xl overflow-hidden self-start">
          <div className="flex items-center justify-between border-b border-[var(--color-line)] px-5 py-4">
            <h3 className="text-sm font-bold text-[var(--color-ink)] flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-500" />
              <span>Top Individual Scorers</span>
            </h3>
          </div>
          <div className="divide-y divide-[var(--color-line)]">
            {topScorers.length === 0 ? (
              <p className="p-5 text-xs text-[var(--color-ink-soft)]">
                Top individual performers will appear once individual results are published.
              </p>
            ) : (
              topScorers.map((s, idx) => (
                <div
                  key={s.key}
                  className="flex items-center justify-between gap-3 px-5 py-3"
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
                    {s.totalPoints} pts
                  </span>
                </div>
              ))
            )}
          </div>
        </LiquidGlassPanel>
      </div>
    </div>
  );
}
