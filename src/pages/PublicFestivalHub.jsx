import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock, Layers, Trophy } from "lucide-react";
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
import { useAuth } from "../lib/authContext.jsx";
import {
  computeTeamLeaderboard,
  formatPoints,
  getCachedLogos,
  getCachedPublicCollection,
  getCachedPublishedResults,
  getCachedSettings,
  subscribeLogos,
  subscribePublicCollection,
  subscribePublishedResults,
  subscribeSettings,
} from "../lib/festivalService.js";

export default function PublicFestivalHub() {
  const { activeFestival } = useAuth();
  const [settings, setSettings] = useState(() =>
    getCachedSettings(activeFestival),
  );
  const [logos, setLogos] = useState(() => getCachedLogos(activeFestival));
  const [teams, setTeams] = useState(() =>
    getCachedPublicCollection(activeFestival, "teams", 50),
  );
  const [programs, setPrograms] = useState(() =>
    getCachedPublicCollection(activeFestival, "programs", 250),
  );
  const [results, setResults] = useState(
    () => getCachedPublishedResults(activeFestival, 250).items,
  );
  const [loadError, setLoadError] = useState("");
  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    setLoadError("");
    setSettings(getCachedSettings(activeFestival));
    setLogos(getCachedLogos(activeFestival));
    setTeams(getCachedPublicCollection(activeFestival, "teams", 50));
    setPrograms(getCachedPublicCollection(activeFestival, "programs", 250));
    setResults(getCachedPublishedResults(activeFestival, 250).items);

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
      unsubPrograms();
      unsubResults();
    };
  }, [activeFestival, retryToken]);

  const leaderboard = useMemo(
    () => computeTeamLeaderboard(teams, results),
    [teams, results],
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
    ...leaderboard.map((t) => t.totalPoints || 0),
  );

  return (
    <>
      <PublicIdentityHeader
        settings={settings}
        logos={logos}
        publishedCount={publishedCount}
        totalProgramsCount={totalProgramsCount}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 pt-4 pb-16 space-y-10">
        <ActionFeedbackBanner
          error={loadError}
          onDismissError={() => setLoadError("")}
          onRetry={() => setRetryToken((t) => t + 1)}
        />

        {/* Live Status & Publication Telemetry */}
        <section aria-label="Live festival status" className="space-y-3">
          <LiquidGlassPanel interactive className="rounded-[24px] overflow-hidden">
            <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--color-line)]">
              <div className="p-5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[var(--color-ink-soft)]">
                    Total Events
                  </p>
                  <p className="mt-1.5 font-mono text-3xl font-bold tabular-nums text-[var(--color-sky-950)]">
                    {totalProgramsCount}
                  </p>
                </div>
                <GlassIcon icon={Layers} tone="sky" size="md" />
              </div>

              <div className="p-5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[var(--color-ink-soft)]">
                    Results Published
                  </p>
                  <p className="mt-1.5 font-mono text-3xl font-bold tabular-nums text-[var(--color-sky-700)]">
                    {publishedCount}
                  </p>
                </div>
                <GlassIcon icon={CheckCircle2} tone="emerald" size="md" />
              </div>

              <div className="p-5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[var(--color-ink-soft)]">
                    Remaining
                  </p>
                  <p className="mt-1.5 font-mono text-3xl font-bold tabular-nums text-[var(--color-ink)]">
                    {pendingCount}
                  </p>
                </div>
                <GlassIcon icon={Clock} tone="indigo" size="md" />
              </div>

              <div className="p-5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[var(--color-ink-soft)]">
                    Completion Rate
                  </p>
                  <p className="mt-1.5 font-mono text-3xl font-bold tabular-nums text-[var(--color-sky-900)]">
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
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-300/60 dark:bg-white/15 border border-[var(--color-line)]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[var(--color-sky-700)] to-blue-500 transition-[width] duration-300"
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

        {/* Team Standings Leaderboard */}
        <section aria-label="Team standings">
          <LiquidGlassPanel className="rounded-[24px] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-line)] px-6 py-5">
              <div>
                <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
                  Team Standings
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
                      <th className="px-6 py-3.5 w-14">Rank</th>
                      <th className="px-4 py-3.5">House / Team</th>
                      <th className="px-3 py-3.5 text-right">1st</th>
                      <th className="px-3 py-3.5 text-right">2nd</th>
                      <th className="px-3 py-3.5 text-right">3rd</th>
                      <th className="px-4 py-3.5 text-right">Points</th>
                      <th className="px-6 py-3.5 hidden sm:table-cell w-44">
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
                          className="hover:bg-[var(--color-surface-muted)]/60 transition-colors"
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
                            {formatPoints(team.totalPoints)}
                          </td>
                          <td className="px-6 py-3.5 hidden sm:table-cell w-44">
                            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-300/60 dark:bg-white/15 border border-[var(--color-line)]">
                              <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{
                                  width: `${pct}%`,
                                  backgroundColor:
                                    team.color || "var(--color-sky-700)",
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
        </section>
      </main>
    </>
  );
}
