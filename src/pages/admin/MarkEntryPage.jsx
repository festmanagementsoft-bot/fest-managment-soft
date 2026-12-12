import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Download, Eye, EyeOff, Save, Trash2 } from "lucide-react";
import { where } from "firebase/firestore";
import { LiquidGlassPanel } from "../../components/LiquidGlass.jsx";
import { useAuth } from "../../lib/authContext.jsx";
import {
  computeDenseRanksAndPoints,
  deleteMarkEntry,
  getDefaultSettings,
  listCollectionOnce,
  publishProgramResult,
  saveMarkEntry,
  subscribePublicCollection,
  subscribeSettings,
} from "../../lib/festivalService.js";
import {
  exportGreenRoomSignSheetPdf,
  exportJudgeScoreSheetPdf,
  exportValuationGridPdf,
} from "../../lib/festivalExports.js";

export default function MarkEntryPage() {
  const { activeFestival } = useAuth();
  const [settings, setSettings] = useState(() =>
    getDefaultSettings(activeFestival),
  );
  const [programs, setPrograms] = useState([]);
  const [teams, setTeams] = useState([]);
  const [selectedProgramId, setSelectedProgramId] = useState("");
  const [registrations, setRegistrations] = useState([]);
  const [draftScores, setDraftScores] = useState({});
  const [blindMode, setBlindMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    setSettings(getDefaultSettings(activeFestival));
    setPrograms([]);
    setTeams([]);
    setSelectedProgramId("");
    setRegistrations([]);
    setDraftScores({});
    setStatusMsg("");
    setErrorMsg("");

    const u1 = subscribeSettings(activeFestival, setSettings);
    const u2 = subscribePublicCollection(activeFestival, "teams", setTeams, 50);
    const u3 = subscribePublicCollection(activeFestival, "programs", (rows) => {
      const sorted = [...rows].sort((a, b) =>
        String(a.code || "").localeCompare(String(b.code || ""), undefined, {
          numeric: true,
        }),
      );
      setPrograms(sorted);
      setSelectedProgramId((prev) =>
        sorted.some((p) => p.id === prev) ? prev : sorted[0]?.id || "",
      );
    });
    return () => {
      u1();
      u2();
      u3();
    };
  }, [activeFestival]);

  const teamsMap = useMemo(
    () => new Map(teams.map((t) => [t.id, t])),
    [teams],
  );

  const selectedProgram = useMemo(
    () => programs.find((p) => p.id === selectedProgramId) || null,
    [programs, selectedProgramId],
  );

  const loadProgramMarks = useCallback(async () => {
    if (!selectedProgramId) {
      setRegistrations([]);
      setDraftScores({});
      return;
    }
    setErrorMsg("");
    try {
      const [regs, marks] = await Promise.all([
        listCollectionOnce(
          activeFestival,
          "registrations",
          [where("programId", "==", selectedProgramId)],
          200,
        ),
        listCollectionOnce(
          activeFestival,
          "markEntries",
          [where("programId", "==", selectedProgramId)],
          200,
        ),
      ]);

      regs.sort((a, b) =>
        String(a.codeLetter || "").localeCompare(String(b.codeLetter || "")),
      );
      setRegistrations(regs);

      const markMap = new Map(marks.map((m) => [m.registrationId, m]));
      const initialDraft = {};
      regs.forEach((r) => {
        const existing = markMap.get(r.id);
        initialDraft[r.id] = {
          score: existing?.score ?? "",
          manualGrade:
            existing?.grade && existing.grade !== "None" ? existing.grade : "",
          judgeNote: existing?.judgeNote ?? "",
        };
      });
      setDraftScores(initialDraft);
    } catch (err) {
      setErrorMsg(err?.message || "Failed to load program marks.");
    }
  }, [activeFestival, selectedProgramId]);

  useEffect(() => {
    loadProgramMarks();
  }, [loadProgramMarks]);

  const handleClearMark = async (regId) => {
    if (!selectedProgram) return;
    setStatusMsg("");
    setErrorMsg("");
    try {
      await deleteMarkEntry(activeFestival, `${selectedProgram.id}_${regId}`);
      setDraftScores((prev) => ({
        ...prev,
        [regId]: { score: "", manualGrade: "", judgeNote: "" },
      }));
      setStatusMsg("Mark entry cleared.");
    } catch (err) {
      setErrorMsg(err?.message || "Failed to clear mark entry.");
    }
  };

  const computedPreview = useMemo(() => {
    if (!selectedProgram) return [];
    const raw = registrations.map((reg) => {
      const draft = draftScores[reg.id] || {};
      return {
        registrationId: reg.id,
        programId: selectedProgram.id,
        teamId: reg.teamId,
        codeLetter: reg.codeLetter || "",
        participantName:
          reg.entryLabel || (reg.studentNames || []).join(", "),
        chestNo: (reg.chestNumbers || []).join(", "),
        score: draft.score === "" ? 0 : Number(draft.score),
        manualGrade: draft.manualGrade || "",
        judgeNote: draft.judgeNote || "",
      };
    });
    return computeDenseRanksAndPoints(raw, selectedProgram.type, settings);
  }, [registrations, draftScores, selectedProgram, settings]);

  const computedMap = useMemo(
    () => new Map(computedPreview.map((item) => [item.registrationId, item])),
    [computedPreview],
  );

  const handleSaveMarks = async (andPublish = false) => {
    if (!selectedProgram) return;
    setSaving(true);
    setStatusMsg("");
    setErrorMsg("");
    try {
      await Promise.all(
        computedPreview.map((item) =>
          saveMarkEntry(activeFestival, {
            programId: selectedProgram.id,
            registrationId: item.registrationId,
            teamId: item.teamId,
            codeLetter: item.codeLetter,
            score: item.score,
            grade: item.grade,
            rank: item.rank,
            points: item.points,
            judgeNote: item.judgeNote,
          }),
        ),
      );

      if (andPublish) {
        const winners = computedPreview
          .filter(
            (item) => item.rank > 0 || (item.grade && item.grade !== "None"),
          )
          .map((item) => {
            const team = teamsMap.get(item.teamId);
            return {
              ...item,
              teamName: team?.name || "House",
              teamColor: team?.color || "#0284C7",
            };
          });

        await publishProgramResult(activeFestival, {
          program: selectedProgram,
          winners,
          published: true,
        });
        setStatusMsg(
          "Marks saved and official result published to Public Results Hub.",
        );
      } else {
        setStatusMsg("Evaluation marks saved to Firestore.");
      }
    } catch (err) {
      setErrorMsg(err?.message || "Failed to save marks.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
            Mark Entry &amp; Evaluation
          </h2>
          <p className="text-xs text-[var(--color-ink-soft)]">
            Enter scores out of 100. Dense ranks (1st/2nd/3rd), grades, and points compute automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setBlindMode((b) => !b)}
            className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-input px-3.5 py-2 text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
          >
            {blindMode ? (
              <Eye className="h-3.5 w-3.5" />
            ) : (
              <EyeOff className="h-3.5 w-3.5" />
            )}
            <span>{blindMode ? "Reveal Names" : "Blind Code Mode"}</span>
          </button>

          {selectedProgram && (
            <>
              <button
                type="button"
                onClick={async () => {
                  setErrorMsg("");
                  try {
                    await exportJudgeScoreSheetPdf(
                      selectedProgram,
                      registrations,
                      settings,
                    );
                  } catch (err) {
                    setErrorMsg(
                      err?.message || "Could not export Judge Sheet PDF.",
                    );
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-input px-3.5 py-2 text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Judge Sheet PDF</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  setErrorMsg("");
                  try {
                    await exportGreenRoomSignSheetPdf(
                      selectedProgram,
                      registrations,
                      teamsMap,
                      settings,
                    );
                  } catch (err) {
                    setErrorMsg(
                      err?.message || "Could not export Green Room Sign PDF.",
                    );
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-input px-3.5 py-2 text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Green Room Sign PDF</span>
              </button>
            </>
          )}

          {programs.length > 0 && (
            <button
              type="button"
              onClick={async () => {
                setErrorMsg("");
                try {
                  const allRegs = await listCollectionOnce(
                    activeFestival,
                    "registrations",
                    [],
                    500,
                  );
                  await exportValuationGridPdf(programs, allRegs, settings);
                } catch (err) {
                  setErrorMsg(
                    err?.message || "Could not export 2x2 Valuation Grid PDF.",
                  );
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-input px-3.5 py-2 text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              <span>2x2 Valuation Grid PDF</span>
            </button>
          )}
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-sky-400/50 bg-sky-100/80 dark:bg-sky-900/35 px-4 py-2.5 text-xs font-semibold text-[var(--color-sky-950)]">
          {statusMsg}
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--color-rose-500)]/40 bg-[var(--color-rose-100)] px-4 py-2.5 text-xs font-semibold text-[var(--color-rose-700)]"
        >
          {errorMsg}
        </div>
      )}

      <LiquidGlassPanel className="rounded-3xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-line)] pb-4">
          <div className="w-full sm:w-96">
            <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
              Select Program
            </label>
            <select
              value={selectedProgramId}
              onChange={(e) => setSelectedProgramId(e.target.value)}
              className="mt-1 w-full rounded-xl liquid-glass-input px-3.5 py-2 text-sm font-medium"
            >
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.name} ({p.categoryName || "General"} — {p.status})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving || registrations.length === 0}
              onClick={() => handleSaveMarks(false)}
              className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-input px-4 py-2 text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? "Saving..." : "Save Marks"}</span>
            </button>
            <button
              type="button"
              disabled={saving || registrations.length === 0}
              onClick={() => handleSaveMarks(true)}
              className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-pill-active px-4 py-2 text-xs font-semibold hover:brightness-105 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Save &amp; Publish Result</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--color-line)] text-xs text-[var(--color-ink-soft)]">
              <tr>
                <th className="px-4 py-2.5">Code</th>
                <th className="px-4 py-2.5">Participant</th>
                <th className="px-4 py-2.5">Team</th>
                <th className="px-4 py-2.5 w-32">Score (0–100)</th>
                <th className="px-4 py-2.5 w-28">Grade</th>
                <th className="px-4 py-2.5 text-right">Rank</th>
                <th className="px-4 py-2.5 text-right">Points</th>
                <th className="px-4 py-2.5 text-right">Delete</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-line)]">
              {registrations.map((reg) => {
                const draft = draftScores[reg.id] || {
                  score: "",
                  manualGrade: "",
                  judgeNote: "",
                };
                const calc = computedMap.get(reg.id);
                const team = teamsMap.get(reg.teamId);

                return (
                  <tr key={reg.id}>
                    <td className="px-4 py-3 font-mono text-sm font-bold text-[var(--color-gold-700)]">
                      {reg.codeLetter || "—"}
                    </td>
                    <td className="px-4 py-3">
                      {blindMode ? (
                        <span className="text-xs italic text-[var(--color-ink-soft)]">
                          Hidden (Code {reg.codeLetter || "—"})
                        </span>
                      ) : (
                        <div>
                          <p className="font-semibold">
                            {reg.entryLabel ||
                              (reg.studentNames || []).join(", ")}
                          </p>
                          <p className="font-mono text-xs text-[var(--color-ink-soft)]">
                            Chest: {(reg.chestNumbers || []).join(", ")}
                          </p>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {blindMode ? "Hidden" : team?.name || reg.teamId}
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.5"
                        value={draft.score}
                        onChange={(e) =>
                          setDraftScores((prev) => ({
                            ...prev,
                            [reg.id]: { ...draft, score: e.target.value },
                          }))
                        }
                        placeholder="0"
                        className="w-24 rounded-xl liquid-glass-input px-2.5 py-1.5 font-mono text-sm tabular-nums"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={draft.manualGrade}
                        onChange={(e) =>
                          setDraftScores((prev) => ({
                            ...prev,
                            [reg.id]: {
                              ...draft,
                              manualGrade: e.target.value,
                            },
                          }))
                        }
                        className="rounded-xl liquid-glass-input px-2 py-1.5 text-xs font-mono"
                      >
                        <option value="">
                          Auto ({calc?.grade || "None"})
                        </option>
                        <option value="A+">A+</option>
                        <option value="A">A</option>
                        <option value="B">B</option>
                        <option value="C">C</option>
                        <option value="None">None</option>
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold tabular-nums">
                      {calc?.rank ? `#${calc.rank}` : "—"}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-[var(--color-sky-900)]">
                      {calc?.points ?? 0}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleClearMark(reg.id)}
                        aria-label={`Delete mark for ${reg.entryLabel || reg.codeLetter || reg.id}`}
                        className="rounded-lg p-1.5 text-[var(--color-rose-700)] hover:bg-[var(--color-rose-100)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {registrations.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-8 text-center text-xs text-[var(--color-ink-soft)]"
                  >
                    No participants registered for this program yet. Register participants under Programs &amp; Entries first.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </LiquidGlassPanel>
    </div>
  );
}
