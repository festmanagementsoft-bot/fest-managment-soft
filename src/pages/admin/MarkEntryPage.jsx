import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Award,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { where } from "firebase/firestore";
import AdminPageGuide from "../../components/AdminPageGuide.jsx";
import { LiquidGlassPanel } from "../../components/LiquidGlass.jsx";
import {
  ActionFeedbackBanner,
  ConfirmModal,
  EmptyState,
  StatusTag,
} from "../../components/UiPrimitives.jsx";
import { useAuth } from "../../lib/authContext.jsx";
import { auth } from "../../lib/firebase.js";
import {
  computeDenseRanksAndPoints,
  deleteMarkEntry,
  formatPoints,
  getDefaultSettings,
  listCollectionOnce,
  publishProgramResult,
  saveProgramMarksBatch,
  subscribePublicCollection,
  subscribeSettings,
} from "../../lib/festivalService.js";
import {
  exportFourUpJudgeSheetsPdf,
  exportGreenRoomSignSheetPdf,
  exportJudgeScoreSheetPdf,
} from "../../lib/festivalExports.js";

export default function MarkEntryPage() {
  const { activeFestival } = useAuth();
  const [settings, setSettings] = useState(() =>
    getDefaultSettings(activeFestival),
  );
  const [programs, setPrograms] = useState([]);
  const [teams, setTeams] = useState([]);
  const [students, setStudents] = useState([]);
  const [selectedProgramId, setSelectedProgramId] = useState("");
  const [registrations, setRegistrations] = useState([]);
  const [draftScores, setDraftScores] = useState({});
  const [blindMode, setBlindMode] = useState(false);
  const [sortBy, setSortBy] = useState("code");
  const [saving, setSaving] = useState(false);
  const [confirmClearTarget, setConfirmClearTarget] = useState(null);
  const [clearing, setClearing] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [aiAuditing, setAiAuditing] = useState(false);
  const [aiAuditResult, setAiAuditResult] = useState(null);

  useEffect(() => {
    setSettings(getDefaultSettings(activeFestival));
    setPrograms([]);
    setTeams([]);
    setStudents([]);
    setSelectedProgramId("");
    setRegistrations([]);
    setDraftScores({});
    setConfirmClearTarget(null);
    setAiAuditResult(null);
    setStatusMsg("");
    setErrorMsg("");

    const onSubErr = (err) => {
      if (err?.message) setErrorMsg(err.message);
    };

    const u1 = subscribeSettings(activeFestival, setSettings, onSubErr);
    const u2 = subscribePublicCollection(
      activeFestival,
      "teams",
      setTeams,
      50,
      onSubErr,
    );
    const u3 = subscribePublicCollection(
      activeFestival,
      "programs",
      (rows) => {
        const sorted = [...rows].sort((a, b) =>
          String(a.code || "").localeCompare(String(b.code || ""), undefined, {
            numeric: true,
          }),
        );
        setPrograms(sorted);
        setSelectedProgramId((prev) =>
          sorted.some((p) => p.id === prev) ? prev : sorted[0]?.id || "",
        );
      },
      250,
      onSubErr,
    );
    let cancelled = false;
    listCollectionOnce(activeFestival, "students", [], 500)
      .then((rows) => {
        if (!cancelled) setStudents(rows);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      u1();
      u2();
      u3();
    };
  }, [activeFestival]);

  const teamsMap = useMemo(
    () => new Map(teams.map((t) => [t.id, t])),
    [teams],
  );

  const studentsById = useMemo(
    () => new Map(students.map((s) => [s.id, s])),
    [students],
  );

  const studentsByChest = useMemo(
    () =>
      new Map(
        students
          .filter((s) => s.chestNo)
          .map((s) => [String(s.chestNo).trim(), s]),
      ),
    [students],
  );

  const selectedProgram = useMemo(
    () => programs.find((p) => p.id === selectedProgramId) || null,
    [programs, selectedProgramId],
  );

  const progMaxMarks = useMemo(
    () => Math.max(1, Math.min(100, Number(selectedProgram?.maxMarks ?? 100))),
    [selectedProgram],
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
    setAiAuditResult(null);
    loadProgramMarks();
  }, [loadProgramMarks]);

  const invalidScoreIds = useMemo(() => {
    const invalid = new Set();
    registrations.forEach((reg) => {
      const raw = draftScores[reg.id]?.score;
      if (raw === "" || raw === undefined || raw === null) return;
      const num = Number(raw);
      if (Number.isNaN(num) || num < 0 || num > progMaxMarks) {
        invalid.add(reg.id);
      }
    });
    return invalid;
  }, [registrations, draftScores, progMaxMarks]);

  const scoredCount = useMemo(
    () =>
      registrations.filter((r) => {
        const val = draftScores[r.id]?.score;
        return val !== "" && val !== undefined && val !== null && Number(val) > 0;
      }).length,
    [registrations, draftScores],
  );

  const handleConfirmClearMark = async () => {
    if (!selectedProgram || !confirmClearTarget) return;
    setClearing(true);
    setStatusMsg("");
    setErrorMsg("");
    try {
      await deleteMarkEntry(
        activeFestival,
        `${selectedProgram.id}_${confirmClearTarget.id}`,
      );
      setDraftScores((prev) => ({
        ...prev,
        [confirmClearTarget.id]: { score: "", manualGrade: "", judgeNote: "" },
      }));
      setStatusMsg(
        `Cleared mark entry for ${confirmClearTarget.entryLabel || confirmClearTarget.codeLetter || "participant"}.`,
      );
      setConfirmClearTarget(null);
    } catch (err) {
      setErrorMsg(err?.message || "Failed to clear mark entry.");
    } finally {
      setClearing(false);
    }
  };

  const computedPreview = useMemo(() => {
    if (!selectedProgram) return [];
    const raw = registrations.map((reg) => {
      const draft = draftScores[reg.id] || {};
      const parsed = draft.score === "" ? 0 : Number(draft.score);
      return {
        registrationId: reg.id,
        programId: selectedProgram.id,
        teamId: reg.teamId,
        codeLetter: reg.codeLetter || "",
        participantName:
          reg.entryLabel || (reg.studentNames || []).join(", "),
        chestNo: (reg.chestNumbers || []).join(", "),
        score: Number.isNaN(parsed) ? 0 : Math.max(0, Math.min(progMaxMarks, parsed)),
        manualGrade: draft.manualGrade || "",
        judgeNote: draft.judgeNote || "",
      };
    });
    return computeDenseRanksAndPoints(
      raw,
      selectedProgram.type,
      settings,
      progMaxMarks,
    );
  }, [registrations, draftScores, selectedProgram, settings, progMaxMarks]);

  const computedMap = useMemo(
    () => new Map(computedPreview.map((item) => [item.registrationId, item])),
    [computedPreview],
  );

  const regMap = useMemo(
    () => new Map(registrations.map((r) => [r.id, r])),
    [registrations],
  );

  const displayedRegistrations = useMemo(() => {
    if (sortBy !== "rank") return registrations;
    return [...registrations].sort((a, b) => {
      const ca = computedMap.get(a.id);
      const cb = computedMap.get(b.id);
      const scoreDiff = Number(cb?.score || 0) - Number(ca?.score || 0);
      if (scoreDiff !== 0) return scoreDiff;
      return String(a.codeLetter || "").localeCompare(String(b.codeLetter || ""));
    });
  }, [registrations, sortBy, computedMap]);

  const markStats = useMemo(() => {
    const validScores = registrations
      .map((r) => {
        const raw = draftScores[r.id]?.score;
        if (raw === "" || raw === undefined || raw === null) return null;
        const n = Number(raw);
        return Number.isFinite(n) && n >= 0 && n <= progMaxMarks ? n : null;
      })
      .filter((v) => v !== null);
    const highest = validScores.length > 0 ? Math.max(...validScores) : 0;
    const avg =
      validScores.length > 0
        ? validScores.reduce((acc, n) => acc + n, 0) / validScores.length
        : 0;
    const freq = new Map();
    validScores.forEach((n) => {
      if (n > 0) freq.set(n, (freq.get(n) || 0) + 1);
    });
    const tieGroups = Array.from(freq.values()).filter((c) => c > 1).length;
    return {
      entered: validScores.length,
      highest,
      avg: Math.round(avg * 100) / 100,
      tieGroups,
    };
  }, [registrations, draftScores, progMaxMarks]);

  const handleScoreKeyDown = (e, idx) => {
    if (e.key !== "Enter" && e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    if (e.key === "ArrowUp" && idx > 0) {
      e.preventDefault();
      document.getElementById(`mark-score-${idx - 1}`)?.focus();
    } else if (
      (e.key === "Enter" || e.key === "ArrowDown") &&
      idx < displayedRegistrations.length - 1
    ) {
      e.preventDefault();
      document.getElementById(`mark-score-${idx + 1}`)?.focus();
    }
  };

  const handleSaveMarks = async (andPublish = false) => {
    if (!selectedProgram) return;
    setStatusMsg("");
    setErrorMsg("");

    if (invalidScoreIds.size > 0) {
      setErrorMsg(
        `Please fix ${invalidScoreIds.size} out-of-range score${invalidScoreIds.size > 1 ? "s" : ""} (must be between 0 and ${progMaxMarks}).`,
      );
      return;
    }

    setSaving(true);
    try {
      await saveProgramMarksBatch(
        activeFestival,
        selectedProgram.id,
        computedPreview.map((item) => ({
          registrationId: item.registrationId,
          teamId: item.teamId,
          codeLetter: item.codeLetter,
          score: item.score,
          grade: item.grade,
          rank: item.rank,
          points: item.points,
          judgeNote: item.judgeNote,
        })),
        progMaxMarks,
      );

      if (andPublish) {
        const winners = computedPreview
          .filter(
            (item) => item.rank > 0 || (item.grade && item.grade !== "None"),
          )
          .map((item) => {
            const team = teamsMap.get(item.teamId);
            const reg = regMap.get(item.registrationId);
            const ids = Array.isArray(reg?.studentIds) ? reg.studentIds : [];
            const names = Array.isArray(reg?.studentNames) ? reg.studentNames : [];
            const chests = Array.isArray(reg?.chestNumbers) ? reg.chestNumbers : [];

            const members = ids.map((sid, idx) => {
              const chest = String(chests[idx] || "").trim();
              const stu = studentsById.get(sid) || studentsByChest.get(chest) || null;
              return {
                id: sid || stu?.id || "",
                name: stu?.name || names[idx] || item.participantName || "Participant",
                chestNo: stu?.chestNo || chest || "",
                gender: stu?.gender || selectedProgram.gender || "Mixed",
              };
            });

            const uniqueGenders = Array.from(
              new Set(members.map((m) => m.gender).filter((g) => g && g !== "Mixed")),
            );
            const resolvedGender =
              uniqueGenders.length === 1
                ? uniqueGenders[0]
                : selectedProgram.gender || "Mixed";

            return {
              ...item,
              rawScore: item.score,
              members,
              participantCount: members.length || 1,
              gender: resolvedGender,
              teamName: team?.name || "Team",
              teamColor: team?.color || "#0284C7",
            };
          });

        await publishProgramResult(activeFestival, {
          program: { ...selectedProgram, maxMarks: progMaxMarks },
          winners,
          published: true,
        });
        setStatusMsg(
          `Saved ${computedPreview.length} mark entries and published "${selectedProgram.name}" to Public Results Hub.`,
        );
      } else {
        setStatusMsg(
          `Saved ${computedPreview.length} evaluation mark entries as draft.`,
        );
      }
    } catch (err) {
      setErrorMsg(err?.message || "Failed to save marks.");
    } finally {
      setSaving(false);
    }
  };

  const handleRunAiScoreAudit = async () => {
    if (!selectedProgram || registrations.length === 0) return;
    setErrorMsg("");
    setAiAuditing(true);
    try {
      const token = await auth.currentUser?.getIdToken?.();
      if (!token) throw new Error("Admin session expired. Please sign in again.");

      const anonymizedEntries = registrations.map((reg, idx) => {
        const draft = draftScores[reg.id] || {};
        const parsed = draft.score === "" ? 0 : Number(draft.score);
        const memberCount = Array.isArray(reg.studentIds)
          ? Math.max(1, reg.studentIds.length)
          : 1;
        return {
          slotCode: reg.codeLetter || `Slot-${idx + 1}`,
          score: Number.isNaN(parsed) ? 0 : parsed,
          manualGrade: draft.manualGrade || "",
          memberCount,
        };
      });

      const resp = await fetch("/api/ai/calculate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          mode: "program_marks",
          edition: activeFestival,
          maxMarks: progMaxMarks,
          programType: selectedProgram.type || "individual",
          stageZone: selectedProgram.stageZone || "Stage",
          entries: anonymizedEntries,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.error || "Gemini score verification failed.");
      }
      setAiAuditResult(data);
    } catch (err) {
      setErrorMsg(err?.message || "Could not run AI calculation audit.");
    } finally {
      setAiAuditing(false);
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
            Enter scores out of {progMaxMarks}. Dense ranks (10 / 7 / 4), percentage grades (0 grade bonus), and divided group awards compute automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setBlindMode((b) => !b)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 min-h-[38px] text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              blindMode
                ? "liquid-glass-pill-active"
                : "liquid-glass-input hover:border-[var(--color-sky-700)]"
            }`}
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
                      { blindMode },
                    );
                  } catch (err) {
                    setErrorMsg(
                      err?.message || "Could not export Judge Sheet PDF.",
                    );
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3.5 py-2 min-h-[38px] text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{blindMode ? "Blind Judge PDF" : "Judge Sheet PDF"}</span>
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
                className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3.5 py-2 min-h-[38px] text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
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
                  await exportFourUpJudgeSheetsPdf(programs, allRegs, settings, {
                    blindMode,
                  });
                } catch (err) {
                  setErrorMsg(
                    err?.message || "Could not export 4-Up Judge PDF.",
                  );
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3.5 py-2 min-h-[38px] text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              <span>
                {blindMode ? "4-Up Blind Judge PDF" : "4-Up Judge PDF (2×2 Cut)"}
              </span>
            </button>
          )}
        </div>
      </div>

      <AdminPageGuide
        stepLabel="Step 6 · Judge Mark Entry & Publishing"
        summary={`Score each participant out of ${progMaxMarks}. Ranks (10/7/4), percentage grades (0 bonus), and divided group awards calculate automatically.`}
        tips={[
          "Turn on Blind Code Mode to hide student names and teams so judges only see letters (A, B, C).",
          "Save Marks keeps scores private as a draft; Save & Publish Result updates the public leaderboard immediately.",
        ]}
        nextTo="/admin/results"
        nextLabel="7. Results & PDFs"
      />

      <ActionFeedbackBanner
        status={statusMsg}
        error={errorMsg}
        warning={
          invalidScoreIds.size > 0
            ? `${invalidScoreIds.size} score input${invalidScoreIds.size > 1 ? "s exceed" : " exceeds"} the valid range 0–${progMaxMarks}.`
            : ""
        }
        onDismissStatus={() => setStatusMsg("")}
        onDismissError={() => setErrorMsg("")}
        onRetry={errorMsg ? loadProgramMarks : undefined}
      />

      <LiquidGlassPanel className="rounded-2xl overflow-hidden">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-line)] p-5">
          <div className="w-full sm:w-[26rem] space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Select Program
              </label>
              {selectedProgram && (
                <StatusTag status={selectedProgram.status || "upcoming"} />
              )}
            </div>
            <select
              value={selectedProgramId}
              onChange={(e) => setSelectedProgramId(e.target.value)}
              className="w-full rounded-lg liquid-glass-input px-3.5 py-2 min-h-[40px] text-sm font-medium"
            >
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.name} ({p.categoryName || "General"} — {p.status})
                </option>
              ))}
            </select>
            {selectedProgram && (
              <p className="font-mono text-[11px] text-[var(--color-ink-soft)] tabular-nums">
                {registrations.length} Entries · {scoredCount} Scored · Max{" "}
                {progMaxMarks} Marks ·{" "}
                {selectedProgram.type === "group" ? "Group (Divided)" : "Individual"}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 rounded-lg liquid-glass-input p-0.5">
              <button
                type="button"
                onClick={() => setSortBy("code")}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  sortBy === "code"
                    ? "liquid-glass-pill-active"
                    : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                }`}
              >
                Code Order
              </button>
              <button
                type="button"
                onClick={() => setSortBy("rank")}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  sortBy === "rank"
                    ? "liquid-glass-pill-active"
                    : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                }`}
              >
                Live Rank
              </button>
            </div>
            <button
              type="button"
              disabled={aiAuditing || registrations.length === 0}
              onClick={handleRunAiScoreAudit}
              className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3.5 py-2 min-h-[40px] text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
              <span>{aiAuditing ? "Checking..." : "AI Score Check"}</span>
            </button>
            <button
              type="button"
              disabled={saving || registrations.length === 0}
              onClick={() => handleSaveMarks(false)}
              className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-4 py-2 min-h-[40px] text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? "Saving..." : "Save Marks"}</span>
            </button>
            <button
              type="button"
              disabled={saving || registrations.length === 0}
              onClick={() => handleSaveMarks(true)}
              className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-pill-active px-4 py-2 min-h-[40px] text-xs font-semibold hover:brightness-105 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Save &amp; Publish Result</span>
            </button>
          </div>
        </div>

        {registrations.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-[var(--color-line)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--color-line)] bg-[var(--color-surface-muted)]/35">
            <div className="px-5 py-3">
              <p className="text-[11px] font-medium text-[var(--color-ink-soft)]">
                Scored
              </p>
              <p className="font-mono text-base font-bold tabular-nums text-[var(--color-sky-950)]">
                {scoredCount}/{registrations.length}
              </p>
            </div>
            <div className="px-5 py-3 border-l border-[var(--color-line)] sm:border-l-0">
              <p className="text-[11px] font-medium text-[var(--color-ink-soft)]">
                Highest Mark
              </p>
              <p className="font-mono text-base font-bold tabular-nums text-[var(--color-sky-700)]">
                {markStats.highest} / {progMaxMarks}
              </p>
            </div>
            <div className="px-5 py-3">
              <p className="text-[11px] font-medium text-[var(--color-ink-soft)]">
                Average Mark
              </p>
              <p className="font-mono text-base font-bold tabular-nums text-[var(--color-ink)]">
                {markStats.avg}
              </p>
            </div>
            <div className="px-5 py-3 border-l border-[var(--color-line)] sm:border-l-0">
              <p className="text-[11px] font-medium text-[var(--color-ink-soft)]">
                Active Tie Groups
              </p>
              <p className="font-mono text-base font-bold tabular-nums text-[var(--color-ink)]">
                {markStats.tieGroups}
              </p>
            </div>
          </div>
        )}

        {aiAuditResult && (
          <div className="border-b border-[var(--color-line)] bg-[var(--color-surface-muted)]/60 p-5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-sky-950)]">
                  <ShieldCheck className="h-4 w-4 text-[var(--color-sky-700)]" />
                  <span>{aiAuditResult.modelLabel || "Gemini 3.5 Flash-Lite"} · Calculation &amp; Tie Check</span>
                </p>
                <p className="text-[11px] text-[var(--color-ink-soft)]">
                  Analyzed anonymized slot codes &amp; marks only — zero student names or chest numbers transmitted.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAiAuditResult(null)}
                aria-label="Close AI calculation check"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg liquid-glass-input text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <p className="text-xs leading-relaxed text-[var(--color-ink)]">
              {aiAuditResult.aiInsights?.summary}
            </p>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 text-xs">
              <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-surface)] p-3.5 space-y-1.5">
                <p className="font-semibold text-[var(--color-sky-700)]">
                  Tie &amp; Margin Analysis
                </p>
                <p className="text-[var(--color-ink)] leading-relaxed">
                  {aiAuditResult.aiInsights?.tieAnalysis}
                </p>
                {aiAuditResult.metrics?.tieGroups?.length > 0 && (
                  <p className="font-mono text-[11px] text-amber-600 dark:text-amber-400">
                    Tied Slots:{" "}
                    {aiAuditResult.metrics.tieGroups
                      .map((g) => `${g.score} pts (${g.slots.join(", ")})`)
                      .join(" · ")}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-surface)] p-3.5 space-y-1.5">
                <p className="font-semibold text-[var(--color-sky-700)]">
                  Checks &amp; Recommendations
                </p>
                <ul className="space-y-1 text-[var(--color-ink)] list-disc pl-4">
                  {[
                    ...(aiAuditResult.aiInsights?.anomalies || []),
                    ...(aiAuditResult.aiInsights?.recommendations || []),
                  ]
                    .slice(0, 4)
                    .map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {registrations.length === 0 ? (
          <EmptyState
            icon={Award}
            title="No participants registered for this program"
            description="Enroll participants under Programs & Entries first, then return here to enter judge marks."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--color-line)] text-xs text-[var(--color-ink-soft)]">
                <tr>
                  <th className="px-4 py-2.5">Code</th>
                  <th className="px-4 py-2.5">Participant</th>
                  <th className="px-4 py-2.5">Team</th>
                  <th className="px-4 py-2.5 w-36">Score (0–{progMaxMarks})</th>
                  <th className="px-4 py-2.5 w-32">Grade</th>
                  <th className="px-4 py-2.5 text-right">Rank</th>
                  <th className="px-4 py-2.5 text-right">Points</th>
                  <th className="px-4 py-2.5 text-right">Delete</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-line)]">
                {displayedRegistrations.map((reg, rowIdx) => {
                  const draft = draftScores[reg.id] || {
                    score: "",
                    manualGrade: "",
                    judgeNote: "",
                  };
                  const calc = computedMap.get(reg.id);
                  const team = teamsMap.get(reg.teamId);
                  const memberCount = Array.isArray(reg.studentIds)
                    ? Math.max(1, reg.studentIds.length)
                    : 1;
                  const isInvalid = invalidScoreIds.has(reg.id);

                  return (
                    <tr
                      key={reg.id}
                      className="hover:bg-[var(--color-surface-muted)]/60 transition-colors"
                    >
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
                        <div>
                          <input
                            id={`mark-score-${rowIdx}`}
                            type="number"
                            min={0}
                            max={progMaxMarks}
                            step="0.5"
                            value={draft.score}
                            onKeyDown={(e) => handleScoreKeyDown(e, rowIdx)}
                            onChange={(e) =>
                              setDraftScores((prev) => ({
                                ...prev,
                                [reg.id]: { ...draft, score: e.target.value },
                              }))
                            }
                            placeholder="0"
                            aria-label={`Score for ${blindMode ? reg.codeLetter : reg.entryLabel || reg.codeLetter}`}
                            aria-invalid={isInvalid}
                            className={`w-24 rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[36px] font-mono text-sm tabular-nums ${
                              isInvalid
                                ? "!border-rose-500 ring-1 ring-rose-500/40"
                                : ""
                            }`}
                          />
                          {isInvalid && (
                            <p className="mt-0.5 text-[10px] font-semibold text-[var(--color-rose-700)]">
                              0 – {progMaxMarks} only
                            </p>
                          )}
                        </div>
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
                          className="rounded-lg liquid-glass-input px-2 py-1.5 min-h-[36px] text-xs font-mono"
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
                        <div>{formatPoints(calc?.points ?? 0)}</div>
                        {selectedProgram?.type === "group" &&
                          (calc?.points ?? 0) > 0 && (
                            <div className="text-[10px] font-normal text-[var(--color-ink-soft)]">
                              {formatPoints(calc.points / memberCount)} ea
                            </div>
                          )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setConfirmClearTarget(reg)}
                          aria-label={`Delete mark for ${
                            reg.entryLabel || reg.codeLetter || reg.id
                          }`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-rose-700)] hover:bg-[var(--color-rose-100)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </LiquidGlassPanel>

      <ConfirmModal
        open={Boolean(confirmClearTarget)}
        title="Clear Mark Entry"
        message={
          confirmClearTarget
            ? `Clear the saved mark for ${
                blindMode
                  ? `Code ${confirmClearTarget.codeLetter || "—"}`
                  : confirmClearTarget.entryLabel ||
                    (confirmClearTarget.studentNames || []).join(", ")
              }?`
            : ""
        }
        confirmLabel="Clear Mark"
        busy={clearing}
        onCancel={() => setConfirmClearTarget(null)}
        onConfirm={handleConfirmClearMark}
      />
    </div>
  );
}
