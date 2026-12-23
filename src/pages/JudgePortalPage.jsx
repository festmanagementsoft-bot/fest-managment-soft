import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Save,
  Search,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { useAuth } from "../lib/authContext.jsx";
import {
  publishProgramResult,
  saveProgramMarksBatch,
  subscribeAdminCollection,
  subscribePublicCollection,
  subscribeSettings,
} from "../lib/festivalService.js";
import {
  computeDenseRanksAndPoints,
  computeGradeFromScore,
} from "../lib/scoringEngine.js";
import { computeJudgePortalQueue } from "../lib/portalStudioLogic.ts";

export default function JudgePortalPage() {
  const { user, authReady, roleLoading, isAdmin, activeFestival, signInWithGoogle } =
    useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const festivalId = searchParams.get("festival") || activeFestival;
  const requestedJudgeId = searchParams.get("judgeId") || "";

  const [settings, setSettings] = useState(null);
  const [judges, setJudges] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [markEntries, setMarkEntries] = useState([]);
  const [results, setResults] = useState([]);
  const [teams, setTeams] = useState([]);

  const [filterTab, setFilterTab] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [scoringProgramId, setScoringProgramId] = useState("");
  const [blindMode, setBlindMode] = useState(true);
  const [draftScores, setDraftScores] = useState({});
  const [busyAction, setBusyAction] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!authReady || roleLoading || !user || !isAdmin) return undefined;
    const u1 = subscribeSettings(festivalId, setSettings);
    const u2 = subscribeAdminCollection(festivalId, "judges", setJudges, 200);
    const u3 = subscribePublicCollection(festivalId, "programs", setPrograms, 500);
    const u4 = subscribeAdminCollection(
      festivalId,
      "registrations",
      setRegistrations,
      2000,
    );
    const u5 = subscribeAdminCollection(
      festivalId,
      "markEntries",
      setMarkEntries,
      2000,
    );
    const u6 = subscribeAdminCollection(festivalId, "results", setResults, 1000);
    const u7 = subscribePublicCollection(festivalId, "teams", setTeams, 200);
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
      u6();
      u7();
    };
  }, [festivalId, authReady, roleLoading, user, isAdmin]);

  const activeJudge = useMemo(() => {
    if (judges.length === 0) return null;
    return judges.find((j) => j.id === requestedJudgeId) || judges[0];
  }, [judges, requestedJudgeId]);

  const queue = useMemo(
    () =>
      computeJudgePortalQueue({
        judge: activeJudge,
        programs,
        registrations,
        markEntries,
        results,
        filterTab,
        searchQuery,
      }),
    [activeJudge, programs, registrations, markEntries, results, filterTab, searchQuery],
  );

  const activeProgram = useMemo(
    () => programs.find((p) => p.id === scoringProgramId) || null,
    [programs, scoringProgramId],
  );

  const teamsMap = useMemo(
    () => new Map(teams.map((t) => [t.id, t])),
    [teams],
  );

  const activeRegs = useMemo(() => {
    if (!scoringProgramId) return [];
    return registrations
      .filter((r) => r.programId === scoringProgramId)
      .sort((a, b) =>
        String(a.codeLetter || a.entryLabel || "").localeCompare(
          String(b.codeLetter || b.entryLabel || ""),
          undefined,
          { numeric: true },
        ),
      );
  }, [registrations, scoringProgramId]);

  useEffect(() => {
    if (!scoringProgramId) return;
    const progMarks = markEntries.filter((m) => m.programId === scoringProgramId);
    const map = {};
    activeRegs.forEach((reg) => {
      const m = progMarks.find((x) => x.registrationId === reg.id);
      map[reg.id] = {
        score: m?.score !== undefined ? String(m.score) : "",
        grade: m?.grade && m.grade !== "None" ? m.grade : "",
        judgeNote: m?.judgeNote || "",
      };
    });
    setDraftScores(map);
  }, [scoringProgramId, activeRegs, markEntries]);

  if (!authReady || roleLoading || !user || !isAdmin) {
    return (
      <div className="min-h-screen bg-[#f8fafc] dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 shadow-xl text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Judge Scoring Portal
          </h1>
          {!authReady || roleLoading ? (
            <p className="text-xs text-slate-500">Verifying judge session...</p>
          ) : !user ? (
            <>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Sign in with an authorized Google account to open your assigned scoring queue.
              </p>
              <button
                type="button"
                onClick={signInWithGoogle}
                className="w-full inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-4 py-2 text-xs font-semibold text-white"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Sign In with Google</span>
              </button>
            </>
          ) : (
            <p className="text-xs text-amber-600">
              Your account ({user.email}) needs coordinator approval before scoring entries.
            </p>
          )}
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Public Festival Hub</span>
          </Link>
        </div>
      </div>
    );
  }

  const maxMarks = Math.max(1, Math.min(100, Number(activeProgram?.maxMarks || 100)));

  const buildRankedEntries = () => {
    if (!activeProgram) return [];
    const raw = activeRegs.map((reg) => {
      const d = draftScores[reg.id] || {};
      const team = teamsMap.get(reg.teamId);
      return {
        registrationId: reg.id,
        programId: activeProgram.id,
        teamId: reg.teamId || "",
        teamName: team?.name || "Team",
        teamColor: team?.color || "#4F46E5",
        codeLetter: reg.codeLetter || "",
        participantName:
          reg.entryLabel || (reg.studentNames || []).join(", ") || "Participant",
        chestNo: (reg.chestNumbers || []).join(", "),
        score: Number(d.score || 0),
        manualGrade: d.grade || "",
        judgeNote: d.judgeNote || "",
      };
    });
    return computeDenseRanksAndPoints(
      raw,
      activeProgram.type || "individual",
      settings || {},
      maxMarks,
    );
  };

  const handleSaveMarks = async (publishNow = false) => {
    if (!activeProgram) return;
    setBusyAction(publishNow ? "publish" : "save");
    setErrorMsg("");
    setStatusMsg("");
    try {
      const ranked = buildRankedEntries();
      await saveProgramMarksBatch(
        festivalId,
        activeProgram.id,
        ranked.map((r) => ({
          registrationId: r.registrationId,
          teamId: r.teamId,
          codeLetter: r.codeLetter,
          score: r.score,
          maxMarks,
          grade: r.grade,
          rank: r.rank,
          points: r.points,
          judgeNote: r.judgeNote,
          enteredBy: activeJudge?.name || user?.email || "Judge",
        })),
      );
      if (publishNow) {
        const winners = ranked
          .filter((r) => r.rank > 0 || (r.grade && r.grade !== "None"))
          .map((r) => ({
            rank: r.rank,
            placeLabel:
              r.rank === 1
                ? "First"
                : r.rank === 2
                  ? "Second"
                  : r.rank === 3
                    ? "Third"
                    : "Grade",
            grade: r.grade,
            registrationId: r.registrationId,
            teamId: r.teamId,
            teamName: r.teamName,
            teamColor: r.teamColor,
            participantName: r.participantName,
            chestNo: r.chestNo,
            score: r.score,
            rawScore: r.score,
            points: r.points,
          }));
        await publishProgramResult(festivalId, {
          program: activeProgram,
          winners,
          published: true,
        });
        setStatusMsg(`Published official result for ${activeProgram.name}.`);
      } else {
        setStatusMsg(`Saved marks draft for ${activeProgram.name}.`);
      }
      setScoringProgramId("");
    } catch (err) {
      setErrorMsg(err?.message || "Failed to save scores.");
    } finally {
      setBusyAction("");
    }
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/admin/judges"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold hover:border-indigo-500 whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Admin Judges</span>
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-indigo-600 shrink-0" />
                <h1 className="font-display text-base sm:text-lg font-bold truncate">
                  {activeJudge ? `${activeJudge.name} · Judge Desk` : "Judge Portal"}
                </h1>
                {activeJudge?.code && (
                  <span className="rounded bg-indigo-50 dark:bg-indigo-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                    {activeJudge.code}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                {activeJudge?.specialty || "Judging Panel"} · {queue.stats.completedCount}/{queue.stats.totalAssigned} Completed
              </p>
            </div>
          </div>

          {judges.length > 1 && (
            <select
              value={activeJudge?.id || ""}
              onChange={(e) => {
                const next = new URLSearchParams(searchParams);
                next.set("judgeId", e.target.value);
                setSearchParams(next);
                setScoringProgramId("");
              }}
              aria-label="Switch judge profile"
              className="min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold"
            >
              {judges.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.name} {j.code ? `(${j.code})` : ""}
                </option>
              ))}
            </select>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 py-6 space-y-5">
        {statusMsg && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
            {errorMsg}
          </div>
        )}

        {activeProgram ? (
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-4">
              <div>
                <p className="font-mono text-xs font-bold text-indigo-600">
                  Scoring Program · Max {maxMarks} Marks
                </p>
                <h2 className="font-display text-lg font-bold">{activeProgram.name}</h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBlindMode((b) => !b)}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold"
                >
                  {blindMode ? (
                    <EyeOff className="h-3.5 w-3.5 text-indigo-600" />
                  ) : (
                    <Eye className="h-3.5 w-3.5 text-amber-600" />
                  )}
                  <span>{blindMode ? "Blind Codes ON" : "Standard View"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScoringProgramId("")}
                  className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold"
                >
                  Back to Queue
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Code / Contestant</th>
                    <th className="px-4 py-3 w-32">Score (/{maxMarks})</th>
                    <th className="px-4 py-3">Grade</th>
                    <th className="px-5 py-3">Judge Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {activeRegs.map((reg) => {
                    const draft = draftScores[reg.id] || { score: "", grade: "", judgeNote: "" };
                    const autoGrade =
                      draft.score !== ""
                        ? computeGradeFromScore(Number(draft.score || 0), maxMarks)
                        : "—";
                    return (
                      <tr key={reg.id}>
                        <td className="px-5 py-3">
                          <span className="inline-flex h-7 min-w-[28px] items-center justify-center rounded-md bg-indigo-50 dark:bg-indigo-500/15 px-2 font-mono font-bold text-indigo-700 dark:text-indigo-300">
                            {reg.codeLetter || "—"}
                          </span>
                          {!blindMode && (
                            <span className="ml-2.5 font-semibold">
                              {reg.entryLabel || (reg.studentNames || []).join(", ")}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="number"
                            min={0}
                            max={maxMarks}
                            step="0.5"
                            value={draft.score}
                            onChange={(e) =>
                              setDraftScores((prev) => ({
                                ...prev,
                                [reg.id]: { ...draft, score: e.target.value },
                              }))
                            }
                            aria-label={`Score for ${reg.codeLetter || reg.id}`}
                            className="w-24 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 font-mono font-bold tabular-nums"
                          />
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-emerald-600">
                          {draft.grade || autoGrade}
                        </td>
                        <td className="px-5 py-3">
                          <input
                            type="text"
                            value={draft.judgeNote}
                            onChange={(e) =>
                              setDraftScores((prev) => ({
                                ...prev,
                                [reg.id]: { ...draft, judgeNote: e.target.value },
                              }))
                            }
                            placeholder="Optional remark..."
                            className="w-full min-w-[160px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5"
                          />
                        </td>
                      </tr>
                    );
                  })}
                  {activeRegs.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-5 py-10 text-center text-slate-500">
                        No participants registered yet for this program.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {activeRegs.length > 0 && (
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 dark:border-slate-800 px-5 py-4">
                <button
                  type="button"
                  disabled={busyAction !== ""}
                  onClick={() => handleSaveMarks(false)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{busyAction === "save" ? "Saving..." : "Save Draft"}</span>
                </button>
                <button
                  type="button"
                  disabled={busyAction !== ""}
                  onClick={() => handleSaveMarks(true)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-4 py-2 text-xs font-semibold text-white"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{busyAction === "publish" ? "Publishing..." : "Save & Publish"}</span>
                </button>
              </div>
            )}
          </section>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1">
                {[
                  { id: "all", label: `All (${queue.stats.totalAssigned})` },
                  { id: "pending", label: `Pending (${queue.stats.pendingCount})` },
                  { id: "completed", label: `Completed (${queue.stats.completedCount})` },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterTab(tab.id)}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
                      filterTab === tab.id
                        ? "bg-indigo-600 text-white"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search assigned program..."
                  className="min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {queue.visiblePrograms.map((prog) => (
                <div
                  key={prog.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4 shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-indigo-600">
                        {prog.numberLabel || "—"}
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                          prog.queueStatus === "published"
                            ? "bg-emerald-50 text-emerald-700"
                            : prog.queueStatus === "draft"
                              ? "bg-indigo-50 text-indigo-700"
                              : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {prog.queueStatus}
                      </span>
                    </div>
                    <h3 className="mt-1 font-display text-base font-bold">
                      {prog.name}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      {prog.categoryName || "General"} · {prog.entryCount} entries ·{" "}
                      {prog.scoredCount} scored
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setScoringProgramId(prog.id)}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-3 py-2 text-xs font-semibold text-white hover:brightness-110"
                  >
                    <Award className="h-3.5 w-3.5" />
                    <span>{prog.isCompleted ? "Review Scores" : "Open Scoring Sheet"}</span>
                  </button>
                </div>
              ))}
              {queue.visiblePrograms.length === 0 && (
                <div className="col-span-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-xs text-slate-500">
                  No assigned programs match your current filter.
                </div>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
