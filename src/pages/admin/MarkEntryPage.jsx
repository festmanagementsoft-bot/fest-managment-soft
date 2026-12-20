import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  EyeOff,
  Focus,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import AdminPageGuide from "../../components/AdminPageGuide.jsx";
import { LiquidGlassPanel } from "../../components/LiquidGlass.jsx";
import {
  ActionFeedbackBanner,
  ConfirmModal,
  EmptyState,
  StatusTag,
} from "../../components/UiPrimitives.jsx";
import { useAdminFestivalData } from "../../lib/adminDataContext.jsx";
import { auth } from "../../lib/firebase.js";
import {
  batchUpdateRegistrationCodes,
  computeDenseRanksAndPoints,
  deleteMarkEntry,
  formatPoints,
  generateShuffledCodeLetters,
  publishProgramResult,
  saveJudge,
  saveProgramMarksBatch,
} from "../../lib/festivalService.js";
import {
  computeMarkEntryOverview,
  computeMultiJudgeAverage,
  computeUnsavedMarkChanges,
  filterAndSortAdminPrograms,
  filterMarkEntryRegistrations,
} from "../../lib/meladAdminAnalytics.ts";
import {
  exportFourUpJudgeSheetsPdf,
  exportGreenRoomSignSheetPdf,
  exportJudgeScoreSheetPdf,
} from "../../lib/festivalExports.js";

function toThreeJudgeStrings(existing) {
  if (Array.isArray(existing?.judgeScores) && existing.judgeScores.length > 0) {
    return [
      existing.judgeScores[0] ?? "",
      existing.judgeScores[1] ?? "",
      existing.judgeScores[2] ?? "",
    ].map((v) => (v === "" || v === undefined || v === null ? "" : String(v)));
  }
  return ["", "", ""];
}

export default function MarkEntryPage() {
  const {
    activeFestival,
    settings,
    programs,
    students,
    judges,
    registrations: allRegistrations,
    markEntries: allMarkEntries,
    results,
    teamsMap,
    refresh,
  } = useAdminFestivalData();

  const [searchParams, setSearchParams] = useSearchParams();
  const requestedProgramId = searchParams.get("programId") || "";
  const requestedJudgeId = searchParams.get("judgeId") || "";
  const requestedFocusParam = searchParams.get("focus") === "judge";

  const [judgeFocusMode, setJudgeFocusMode] = useState(
    () => requestedFocusParam,
  );
  const [viewMode, setViewMode] = useState(() =>
    requestedProgramId ? "score" : "queue",
  );
  const [selectedProgramId, setSelectedProgramId] = useState("");
  const [programTriageFilter, setProgramTriageFilter] = useState("all");
  const [programSearch, setProgramSearch] = useState("");
  const [entrySearch, setEntrySearch] = useState("");
  const [draftScores, setDraftScores] = useState({});
  const [multiJudgeMode, setMultiJudgeMode] = useState(false);
  const [blindMode, setBlindMode] = useState(() => requestedFocusParam);
  const [sortBy, setSortBy] = useState("code");
  const [saving, setSaving] = useState(false);
  const [confirmClearTarget, setConfirmClearTarget] = useState(null);
  const [confirmShuffleOpen, setConfirmShuffleOpen] = useState(false);
  const [shufflingCodes, setShufflingCodes] = useState(false);
  const [judgeAssignOpen, setJudgeAssignOpen] = useState(false);
  const [judgeBusyId, setJudgeBusyId] = useState("");
  const [clearing, setClearing] = useState(false);
  const [pendingSwitchProgramId, setPendingSwitchProgramId] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [aiAuditing, setAiAuditing] = useState(false);
  const [aiAuditResult, setAiAuditResult] = useState(null);

  useEffect(() => {
    if (requestedFocusParam) {
      setJudgeFocusMode(true);
    }
  }, [requestedFocusParam]);

  const toggleJudgeFocusMode = () => {
    setJudgeFocusMode((prev) => {
      const next = !prev;
      const nextParams = new URLSearchParams(searchParams);
      if (next) {
        nextParams.set("focus", "judge");
      } else {
        nextParams.delete("focus");
      }
      setSearchParams(nextParams, { replace: true });
      return next;
    });
  };

  const hydratedContextKeyRef = useRef("");
  const dirtyIdsRef = useRef(new Set());

  useEffect(() => {
    hydratedContextKeyRef.current = "";
    dirtyIdsRef.current = new Set();
    setDraftScores({});
    setConfirmClearTarget(null);
    setConfirmShuffleOpen(false);
    setJudgeAssignOpen(false);
    setPendingSwitchProgramId("");
    setEntrySearch("");
    setAiAuditResult(null);
    setStatusMsg("");
    setErrorMsg("");
  }, [activeFestival]);

  const markOverview = useMemo(
    () => computeMarkEntryOverview(programs, allMarkEntries, results),
    [programs, allMarkEntries, results],
  );

  const sortedCatalogPrograms = useMemo(
    () => filterAndSortAdminPrograms(programs, {}),
    [programs],
  );

  const activeJudgeFilter = useMemo(
    () =>
      requestedJudgeId
        ? judges.find((j) => j.id === requestedJudgeId) || null
        : null,
    [judges, requestedJudgeId],
  );

  const filteredProgramsList = useMemo(() => {
    const q = programSearch.trim().toLowerCase();
    const judgeProgramSet = activeJudgeFilter
      ? new Set(activeJudgeFilter.assignedProgramIds || [])
      : null;

    return sortedCatalogPrograms.filter((p) => {
      if (judgeProgramSet && !judgeProgramSet.has(p.id)) {
        return false;
      }
      const state = markOverview.programStates.get(p.id) || "pending";
      if (
        programTriageFilter === "pending" &&
        state !== "pending" &&
        state !== "ongoing"
      ) {
        return false;
      }
      if (programTriageFilter === "draft" && state !== "draft") return false;
      if (programTriageFilter === "published" && state !== "published") {
        return false;
      }
      if (!q) return true;
      return (
        p.name?.toLowerCase().includes(q) ||
        p.code?.toLowerCase().includes(q) ||
        p.categoryName?.toLowerCase().includes(q)
      );
    });
  }, [
    sortedCatalogPrograms,
    markOverview,
    programTriageFilter,
    programSearch,
    activeJudgeFilter,
  ]);

  const entriesCountByProgram = useMemo(() => {
    const counts = new Map();
    allRegistrations.forEach((r) => {
      counts.set(r.programId, (counts.get(r.programId) || 0) + 1);
    });
    return counts;
  }, [allRegistrations]);

  const judgesByProgramId = useMemo(() => {
    const map = new Map();
    judges.forEach((j) => {
      (j.assignedProgramIds || []).forEach((pid) => {
        if (!map.has(pid)) map.set(pid, []);
        map.get(pid).push(j.name);
      });
    });
    return map;
  }, [judges]);

  useEffect(() => {
    if (programs.length === 0) {
      if (selectedProgramId) setSelectedProgramId("");
      return;
    }
    if (
      requestedProgramId &&
      programs.some((p) => p.id === requestedProgramId) &&
      selectedProgramId !== requestedProgramId &&
      dirtyIdsRef.current.size === 0
    ) {
      setSelectedProgramId(requestedProgramId);
      setViewMode("score");
      return;
    }
    if (!programs.some((p) => p.id === selectedProgramId)) {
      const firstPending =
        sortedCatalogPrograms.find((p) => {
          const st = markOverview.programStates.get(p.id);
          return st === "pending" || st === "ongoing";
        }) || sortedCatalogPrograms[0];
      setSelectedProgramId(firstPending?.id || "");
    }
  }, [
    programs,
    sortedCatalogPrograms,
    selectedProgramId,
    requestedProgramId,
    markOverview,
  ]);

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

  const registrations = useMemo(() => {
    if (!selectedProgramId) return [];
    return allRegistrations
      .filter((r) => r.programId === selectedProgramId)
      .sort((a, b) =>
        String(a.codeLetter || "").localeCompare(String(b.codeLetter || "")),
      );
  }, [allRegistrations, selectedProgramId]);

  const savedMarksForProgram = useMemo(() => {
    if (!selectedProgramId) return [];
    return allMarkEntries.filter((m) => m.programId === selectedProgramId);
  }, [allMarkEntries, selectedProgramId]);

  useEffect(() => {
    const contextKey = `${activeFestival}::${selectedProgramId}`;
    const isNewContext = hydratedContextKeyRef.current !== contextKey;
    if (isNewContext) {
      setAiAuditResult(null);
      setEntrySearch("");
      hydratedContextKeyRef.current = contextKey;
      const hasMulti = savedMarksForProgram.some(
        (m) => Array.isArray(m.judgeScores) && m.judgeScores.length > 0,
      );
      if (hasMulti) setMultiJudgeMode(true);
    }
    if (!selectedProgramId) {
      setDraftScores({});
      return;
    }
    const markMap = new Map(
      savedMarksForProgram.map((m) => [m.registrationId, m]),
    );
    setDraftScores((prev) => {
      const nextDraft = {};
      registrations.forEach((r) => {
        const existing = markMap.get(r.id);
        const serverRow = {
          score: existing?.score ?? "",
          judgeScores: toThreeJudgeStrings(existing),
          manualGrade:
            existing?.grade && existing.grade !== "None" ? existing.grade : "",
          judgeNote: existing?.judgeNote ?? "",
        };
        if (!isNewContext && dirtyIdsRef.current.has(r.id) && prev[r.id]) {
          nextDraft[r.id] = prev[r.id];
        } else {
          nextDraft[r.id] = serverRow;
        }
      });
      return nextDraft;
    });
  }, [activeFestival, selectedProgramId, registrations, savedMarksForProgram]);

  const unsavedChanges = useMemo(
    () =>
      computeUnsavedMarkChanges(
        registrations,
        savedMarksForProgram,
        draftScores,
      ),
    [registrations, savedMarksForProgram, draftScores],
  );

  useEffect(() => {
    dirtyIdsRef.current = unsavedChanges.dirtyIds;
  }, [unsavedChanges]);

  const nextPendingProgram = useMemo(() => {
    const candidates = sortedCatalogPrograms.filter((p) => {
      const st = markOverview.programStates.get(p.id);
      return (
        p.id !== selectedProgramId && (st === "pending" || st === "ongoing")
      );
    });
    return candidates[0] || null;
  }, [sortedCatalogPrograms, markOverview, selectedProgramId]);

  const invalidScoreIds = useMemo(() => {
    const invalid = new Set();
    registrations.forEach((reg) => {
      const draft = draftScores[reg.id];
      const raw = draft?.score;
      if (raw !== "" && raw !== undefined && raw !== null) {
        const num = Number(raw);
        if (Number.isNaN(num) || num < 0 || num > progMaxMarks) {
          invalid.add(reg.id);
        }
      }
      if (multiJudgeMode && Array.isArray(draft?.judgeScores)) {
        const badJudge = draft.judgeScores.some((val) => {
          if (val === "" || val === undefined || val === null) return false;
          const n = Number(val);
          return Number.isNaN(n) || n < 0 || n > progMaxMarks;
        });
        if (badJudge) invalid.add(reg.id);
      }
    });
    return invalid;
  }, [registrations, draftScores, progMaxMarks, multiJudgeMode]);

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
        [confirmClearTarget.id]: {
          score: "",
          judgeScores: ["", "", ""],
          manualGrade: "",
          judgeNote: "",
        },
      }));
      setStatusMsg(
        `Cleared mark entry for ${
          confirmClearTarget.entryLabel ||
          confirmClearTarget.codeLetter ||
          "participant"
        }.`,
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
      const numericJudgeScores = Array.isArray(draft.judgeScores)
        ? draft.judgeScores
            .filter((v) => v !== "" && v !== undefined && v !== null)
            .map((v) => Number(v))
            .filter((n) => Number.isFinite(n) && n >= 0)
        : [];
      return {
        registrationId: reg.id,
        programId: selectedProgram.id,
        teamId: reg.teamId,
        codeLetter: reg.codeLetter || "",
        participantName:
          reg.entryLabel || (reg.studentNames || []).join(", "),
        chestNo: (reg.chestNumbers || []).join(", "),
        score: Number.isNaN(parsed)
          ? 0
          : Math.max(0, Math.min(progMaxMarks, parsed)),
        judgeScores: numericJudgeScores,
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

  const searchedRegistrations = useMemo(
    () =>
      filterMarkEntryRegistrations(
        registrations,
        teamsMap,
        entrySearch,
        blindMode,
      ),
    [registrations, teamsMap, entrySearch, blindMode],
  );

  const displayedRegistrations = useMemo(() => {
    if (sortBy !== "rank") return searchedRegistrations;
    return [...searchedRegistrations].sort((a, b) => {
      const ca = computedMap.get(a.id);
      const cb = computedMap.get(b.id);
      const scoreDiff = Number(cb?.score || 0) - Number(ca?.score || 0);
      if (scoreDiff !== 0) return scoreDiff;
      return String(a.codeLetter || "").localeCompare(String(b.codeLetter || ""));
    });
  }, [searchedRegistrations, sortBy, computedMap]);

  const commitSwitchProgram = (nextId) => {
    dirtyIdsRef.current = new Set();
    setSelectedProgramId(nextId);
    setViewMode("score");
    if (nextId) {
      const nextParams = { programId: nextId };
      if (requestedJudgeId) nextParams.judgeId = requestedJudgeId;
      setSearchParams(nextParams, { replace: true });
    }
  };

  const handleRequestSelectProgram = (nextId) => {
    if (!nextId) return;
    if (nextId === selectedProgramId && viewMode === "score") return;
    if (viewMode === "score" && unsavedChanges.count > 0 && nextId !== selectedProgramId) {
      setPendingSwitchProgramId(nextId);
      return;
    }
    commitSwitchProgram(nextId);
  };

  const handleRequestReturnQueue = () => {
    if (unsavedChanges.count > 0) {
      setPendingSwitchProgramId("__QUEUE__");
      return;
    }
    setViewMode("queue");
    if (requestedJudgeId) {
      setSearchParams({ judgeId: requestedJudgeId }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  const handleDiscardUnsavedMarks = () => {
    const markMap = new Map(
      savedMarksForProgram.map((m) => [m.registrationId, m]),
    );
    const resetDraft = {};
    registrations.forEach((r) => {
      const existing = markMap.get(r.id);
      resetDraft[r.id] = {
        score: existing?.score ?? "",
        judgeScores: toThreeJudgeStrings(existing),
        manualGrade:
          existing?.grade && existing.grade !== "None" ? existing.grade : "",
        judgeNote: existing?.judgeNote ?? "",
      };
    });
    dirtyIdsRef.current = new Set();
    setDraftScores(resetDraft);
    setStatusMsg("Discarded unsaved draft changes.");
    setErrorMsg("");
  };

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

  const handleScoreKeyDown = (e, idx, jIdx = null) => {
    if (
      e.key !== "Enter" &&
      e.key !== "ArrowDown" &&
      e.key !== "ArrowUp" &&
      e.key !== "ArrowLeft" &&
      e.key !== "ArrowRight"
    ) {
      return;
    }

    if (jIdx !== null) {
      if (e.key === "ArrowLeft" && jIdx > 0) {
        e.preventDefault();
        document.getElementById(`mark-score-${idx}-j${jIdx - 1}`)?.focus();
      } else if (e.key === "ArrowRight" && jIdx < 2) {
        e.preventDefault();
        document.getElementById(`mark-score-${idx}-j${jIdx + 1}`)?.focus();
      } else if (e.key === "ArrowUp" && idx > 0) {
        e.preventDefault();
        document.getElementById(`mark-score-${idx - 1}-j${jIdx}`)?.focus();
      } else if (e.key === "ArrowDown" && idx < displayedRegistrations.length - 1) {
        e.preventDefault();
        document.getElementById(`mark-score-${idx + 1}-j${jIdx}`)?.focus();
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (jIdx < 2) {
          document.getElementById(`mark-score-${idx}-j${jIdx + 1}`)?.focus();
        } else if (idx < displayedRegistrations.length - 1) {
          document.getElementById(`mark-score-${idx + 1}-j0`)?.focus();
        }
      }
      return;
    }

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

  const executeShuffleCodes = async () => {
    if (!selectedProgram || registrations.length === 0 || shufflingCodes) return;
    setShufflingCodes(true);
    setStatusMsg("");
    setErrorMsg("");
    try {
      const letters = generateShuffledCodeLetters(registrations.length);
      await batchUpdateRegistrationCodes(
        activeFestival,
        registrations.map((r, i) => ({ id: r.id, codeLetter: letters[i] })),
      );
      setConfirmShuffleOpen(false);
      setStatusMsg(
        `Shuffled blind code letters (Lucky Draw) for ${registrations.length} entries (${letters[0]}..).`,
      );
    } catch (err) {
      setErrorMsg(err?.message || "Failed to shuffle code letters.");
      setConfirmShuffleOpen(false);
    } finally {
      setShufflingCodes(false);
    }
  };

  const handleToggleProgramJudge = async (judge) => {
    if (!selectedProgram || judgeBusyId) return;
    setJudgeBusyId(judge.id);
    setErrorMsg("");
    try {
      const current = Array.isArray(judge.assignedProgramIds)
        ? judge.assignedProgramIds
        : [];
      const exists = current.includes(selectedProgram.id);
      const nextIds = exists
        ? current.filter((pid) => pid !== selectedProgram.id)
        : [...current, selectedProgram.id];
      await saveJudge(
        activeFestival,
        judge.id,
        { ...judge, assignedProgramIds: nextIds },
        false,
      );
    } catch (err) {
      setErrorMsg(err?.message || "Failed to update judge assignment.");
    } finally {
      setJudgeBusyId("");
    }
  };

  const handleSaveMarks = async (andPublish = false, andAdvanceNext = false) => {
    if (!selectedProgram) return false;
    setStatusMsg("");
    setErrorMsg("");

    if (invalidScoreIds.size > 0) {
      setErrorMsg(
        `Please fix ${invalidScoreIds.size} out-of-range score${
          invalidScoreIds.size > 1 ? "s" : ""
        } (must be between 0 and ${progMaxMarks}).`,
      );
      return false;
    }

    setSaving(true);
    try {
      const marksPayload = computedPreview.map((item) => ({
        registrationId: item.registrationId,
        teamId: item.teamId,
        codeLetter: item.codeLetter,
        score: item.score,
        judgeScores: item.judgeScores,
        grade: item.grade,
        rank: item.rank,
        points: item.points,
        judgeNote: item.judgeNote,
      }));

      const savePromise = saveProgramMarksBatch(
        activeFestival,
        selectedProgram.id,
        marksPayload,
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

        await Promise.all([
          savePromise,
          publishProgramResult(activeFestival, {
            program: { ...selectedProgram, maxMarks: progMaxMarks },
            winners,
            published: true,
          }),
        ]);
        setStatusMsg(
          `Saved ${computedPreview.length} marks and published "${selectedProgram.name}".`,
        );
      } else {
        await savePromise;
        setStatusMsg(
          `Saved ${computedPreview.length} mark entries as draft.`,
        );
      }
      dirtyIdsRef.current = new Set();

      if (andAdvanceNext) {
        if (nextPendingProgram) {
          commitSwitchProgram(nextPendingProgram.id);
        } else {
          setViewMode("queue");
          setSearchParams({}, { replace: true });
        }
      }
      return true;
    } catch (err) {
      setErrorMsg(err?.message || "Failed to save marks.");
      return false;
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        if (viewMode !== "score" || !selectedProgram || saving || registrations.length === 0) {
          return;
        }
        e.preventDefault();
        handleSaveMarks(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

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

  const selectOptions = useMemo(() => {
    if (!selectedProgram) return filteredProgramsList;
    if (filteredProgramsList.some((p) => p.id === selectedProgram.id)) {
      return filteredProgramsList;
    }
    return [selectedProgram, ...filteredProgramsList];
  }, [filteredProgramsList, selectedProgram]);

  return (
    <div className="space-y-4">
      {!judgeFocusMode && (
        <AdminPageGuide
          stepLabel="Step 7 · Judge Mark Entry & Publishing"
          summary={`Score out of ${progMaxMarks}. Pick any competition from the Queue Table or switch Multi-Judge (J1/J2/J3 Avg) mode.`}
          tips={[
            "Switch Blind Code Mode to grade purely by randomized letters (A, B, C).",
            "Toggle Multi-Judge Panel (J1/J2/J3) to type 3 separate judge marks and auto-average them live.",
            "Publish & Next saves results live and advances cleanly to the next pending competition.",
          ]}
          prevTo="/admin/judges"
          prevLabel="6. Judges"
          nextTo="/admin/results"
          nextLabel="8. Results"
        />
      )}

      {judgeFocusMode ? (
        <LiquidGlassPanel className="rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl liquid-glass-pill-active shrink-0">
              <Focus className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[var(--color-sky-950)] truncate">
                {activeJudgeFilter
                  ? `Judge Focus Desk · ${activeJudgeFilter.name}${
                      activeJudgeFilter.code ? ` (${activeJudgeFilter.code})` : ""
                    }`
                  : "Judge Focus Scoring Mode"}
              </p>
              <p className="text-xs text-[var(--color-ink-soft)] tabular-nums">
                {filteredProgramsList.length} competition
                {filteredProgramsList.length === 1 ? "" : "s"} in queue ·{" "}
                {markOverview.pendingCount + markOverview.ongoingCount} pending ·{" "}
                {markOverview.publishedCount} completed
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setBlindMode((b) => !b)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 min-h-[34px] text-xs font-semibold whitespace-nowrap transition-colors ${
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
              <span>{blindMode ? "Blind Codes Active" : "Reveal Names"}</span>
            </button>
            <button
              type="button"
              onClick={toggleJudgeFocusMode}
              className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 min-h-[34px] text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap"
            >
              <X className="h-3.5 w-3.5" />
              <span>Exit Focus Mode</span>
            </button>
          </div>
        </LiquidGlassPanel>
      ) : (
        /* Festival-Wide Evaluation Progress Telemetry Strip */
        <LiquidGlassPanel className="rounded-2xl overflow-hidden">
          <div className="grid grid-cols-2 sm:grid-cols-5">
            <div className="px-4 py-3 border-b border-r border-[var(--color-line)] sm:border-b-0">
              <p className="text-[11px] font-medium text-[var(--color-ink-soft)]">
                Total Programs
              </p>
              <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-[var(--color-sky-950)]">
                {markOverview.totalPrograms}
              </p>
            </div>
            <div className="px-4 py-3 border-b border-[var(--color-line)] sm:border-b-0 sm:border-r">
              <p className="text-[11px] font-medium text-[var(--color-ink-soft)]">
                Pending Scoring
              </p>
              <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
                {markOverview.pendingCount}
              </p>
            </div>
            <div className="px-4 py-3 border-b border-r border-[var(--color-line)] sm:border-b-0">
              <p className="text-[11px] font-medium text-[var(--color-ink-soft)]">
                Ongoing Stage
              </p>
              <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-[var(--color-sky-700)]">
                {markOverview.ongoingCount}
              </p>
            </div>
            <div className="px-4 py-3 border-b border-[var(--color-line)] sm:border-b-0 sm:border-r">
              <p className="text-[11px] font-medium text-[var(--color-ink-soft)]">
                Draft Scored
              </p>
              <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                {markOverview.draftCount}
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1 px-4 py-3 flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-medium text-[var(--color-ink-soft)]">
                  Published
                </p>
                <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-[#16A34A]">
                  {markOverview.publishedCount}
                </p>
              </div>
              {nextPendingProgram && (
                <button
                  type="button"
                  onClick={() => handleRequestSelectProgram(nextPendingProgram.id)}
                  className="inline-flex items-center gap-1 rounded-lg liquid-glass-pill-active px-2.5 py-1.5 min-h-[32px] text-[11px] font-semibold hover:brightness-105 whitespace-nowrap shrink-0"
                >
                  <span>Score Next</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
        </LiquidGlassPanel>
      )}

      <ActionFeedbackBanner
        status={statusMsg}
        error={errorMsg}
        warning={
          invalidScoreIds.size > 0
            ? `${invalidScoreIds.size} score input${
                invalidScoreIds.size > 1 ? "s exceed" : " exceeds"
              } valid range 0–${progMaxMarks}.`
            : ""
        }
        onDismissStatus={() => setStatusMsg("")}
        onDismissError={() => setErrorMsg("")}
        onRetry={refresh}
      />

      {/* MODE 1: MELAD COMPETITION SCORING QUEUE TABLE */}
      {viewMode === "queue" && (
        <LiquidGlassPanel className="rounded-2xl overflow-hidden">
          {activeJudgeFilter && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-line)] bg-[var(--color-sky-700)]/10 px-5 py-2.5 text-xs">
              <div className="flex items-center gap-2 font-semibold text-[var(--color-sky-900)]">
                <UserCheck className="h-4 w-4 text-[var(--color-sky-700)] shrink-0" />
                <span>
                  Judge Queue: {activeJudgeFilter.name}
                  {activeJudgeFilter.code ? ` (${activeJudgeFilter.code})` : ""} ·{" "}
                  {filteredProgramsList.length} assigned program
                  {filteredProgramsList.length === 1 ? "" : "s"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSearchParams({}, { replace: true })}
                className="rounded-lg liquid-glass-input px-3 py-1 min-h-[30px] text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap"
              >
                Show All Programs
              </button>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--color-line)] px-5 py-3.5 bg-[var(--color-surface-muted)]/30">
            <div className="inline-flex flex-wrap items-center gap-1 rounded-lg liquid-glass-input p-0.5">
              {[
                { id: "all", label: `All (${programs.length})` },
                {
                  id: "pending",
                  label: `Pending (${markOverview.pendingCount + markOverview.ongoingCount})`,
                },
                { id: "draft", label: `Draft (${markOverview.draftCount})` },
                { id: "published", label: `Published (${markOverview.publishedCount})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setProgramTriageFilter(tab.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                    programTriageFilter === tab.id
                      ? "liquid-glass-pill-active"
                      : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-ink-soft)]" />
                <input
                  type="search"
                  value={programSearch}
                  onChange={(e) => setProgramSearch(e.target.value)}
                  placeholder="Filter queue by code, name, or zone..."
                  className="w-full rounded-lg liquid-glass-input py-1.5 pl-8 pr-3 min-h-[34px] text-xs"
                />
              </div>

              {!judgeFocusMode && (
                <button
                  type="button"
                  onClick={toggleJudgeFocusMode}
                  className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-3 py-1.5 min-h-[34px] text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap"
                >
                  <Focus className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                  <span>Focus Mode</span>
                </button>
              )}

              {programs.length > 0 && !judgeFocusMode && (
                <button
                  type="button"
                  onClick={async () => {
                    setErrorMsg("");
                    try {
                      await exportFourUpJudgeSheetsPdf(
                        programs,
                        allRegistrations,
                        settings,
                        { blindMode },
                      );
                    } catch (err) {
                      setErrorMsg(
                        err?.message || "Could not export 4-Up Judge PDF.",
                      );
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-3 py-1.5 min-h-[34px] text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>4-Up Judge PDF</span>
                </button>
              )}
            </div>
          </div>

          {filteredProgramsList.length === 0 ? (
            <EmptyState
              icon={Award}
              title={
                programs.length === 0
                  ? "No programs available to score"
                  : "No competitions in this queue filter"
              }
              description="Add programs & participants first, or switch back to All."
            />
          ) : (
            <div className="overflow-x-auto max-h-[620px]">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--color-line)] text-xs text-[var(--color-ink-soft)] sticky top-0 bg-[var(--color-surface)]/95">
                  <tr>
                    <th className="px-4 py-2.5 w-14">Sl.</th>
                    <th className="px-4 py-2.5">Code</th>
                    <th className="px-4 py-2.5">Program</th>
                    <th className="px-4 py-2.5">Category &amp; Format</th>
                    <th className="px-4 py-2.5 text-right">Entries</th>
                    <th className="px-4 py-2.5">Panel Judges</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-line)]">
                  {filteredProgramsList.map((p, idx) => {
                    const derived = markOverview.programStates.get(p.id) || "pending";
                    const statusKey = derived === "pending" ? "upcoming" : derived;
                    const entryCount = entriesCountByProgram.get(p.id) || 0;
                    const assignedJudges = judgesByProgramId.get(p.id) || [];
                    return (
                      <tr
                        key={p.id}
                        onClick={() => handleRequestSelectProgram(p.id)}
                        className="cursor-pointer hover:bg-[var(--color-surface-muted)]/65 transition-colors"
                      >
                        <td className="px-4 py-3 font-mono text-xs text-[var(--color-ink-soft)] tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-bold text-[var(--color-sky-700)]">
                          {p.code}
                        </td>
                        <td className="px-4 py-3 font-semibold">{p.name}</td>
                        <td className="px-4 py-3 text-xs text-[var(--color-ink-soft)]">
                          {p.categoryName || "General"} ·{" "}
                          {p.stageZone || "Stage"} · Max {p.maxMarks || 100}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-bold tabular-nums">
                          {entryCount}
                        </td>
                        <td className="px-4 py-3 text-xs text-[var(--color-ink-soft)]">
                          {assignedJudges.length > 0
                            ? assignedJudges.join(", ")
                            : "Unassigned"}
                        </td>
                        <td className="px-4 py-3">
                          <StatusTag status={statusKey} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRequestSelectProgram(p.id);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg liquid-glass-pill-active px-3 py-1.5 min-h-[32px] text-[11px] font-semibold hover:brightness-105 whitespace-nowrap"
                          >
                            <span>
                              {derived === "published" ? "Edit Scores" : "Score"}
                            </span>
                            <ArrowRight className="h-3 w-3" />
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
      )}

      {/* MODE 2: FOCUSED SCORING SHEET */}
      {viewMode === "score" && (
        <LiquidGlassPanel className="rounded-2xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-line)] px-5 py-3.5 bg-[var(--color-surface-muted)]/30">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={handleRequestReturnQueue}
                className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 min-h-[36px] text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Queue Table</span>
              </button>

              <select
                value={selectedProgramId}
                onChange={(e) => handleRequestSelectProgram(e.target.value)}
                aria-label="Select program to score"
                className="rounded-lg liquid-glass-input px-3 py-1.5 min-h-[36px] text-xs font-semibold max-w-[280px]"
              >
                {selectOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.name} ({markOverview.programStates.get(p.id) || p.status})
                  </option>
                ))}
              </select>

              {unsavedChanges.count > 0 && (
                <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                  <Clock className="h-3 w-3" />
                  <span>{unsavedChanges.count} unsaved</span>
                </span>
              )}
              {selectedProgram && (
                <StatusTag
                  status={(() => {
                    const derived = markOverview.programStates.get(selectedProgramId);
                    if (derived === "pending") return "upcoming";
                    return derived || selectedProgram.status || "upcoming";
                  })()}
                />
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {/* Single Score vs Multi-Judge Panel Switch */}
              <div
                role="group"
                aria-label="Scoring mode"
                className="inline-flex items-center gap-1 rounded-lg liquid-glass-input p-0.5"
              >
                <button
                  type="button"
                  onClick={() => setMultiJudgeMode(false)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    !multiJudgeMode
                      ? "liquid-glass-pill-active"
                      : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                  }`}
                >
                  Single Total
                </button>
                <button
                  type="button"
                  onClick={() => setMultiJudgeMode(true)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    multiJudgeMode
                      ? "liquid-glass-pill-active"
                      : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                  }`}
                >
                  Multi-Judge (J1/J2/J3)
                </button>
              </div>

              <button
                type="button"
                onClick={() => setBlindMode((b) => !b)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 min-h-[34px] text-xs font-semibold whitespace-nowrap transition-colors ${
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
                <span>{blindMode ? "Reveal Names" : "Blind Mode"}</span>
              </button>

              {selectedProgram && (
                <>
                  <button
                    type="button"
                    disabled={registrations.length === 0 || shufflingCodes}
                    onClick={() => {
                      if (scoredCount > 0) setConfirmShuffleOpen(true);
                      else executeShuffleCodes();
                    }}
                    title="Randomize blind code letters (Lucky Draw)"
                    className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[34px] text-[11px] font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap"
                  >
                    <Shuffle className="h-3.5 w-3.5" />
                    <span>{shufflingCodes ? "Shuffling..." : "Shuffle Codes"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setJudgeAssignOpen((prev) => !prev)}
                    aria-expanded={judgeAssignOpen}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 min-h-[34px] text-[11px] font-semibold whitespace-nowrap transition-colors ${
                      judgeAssignOpen
                        ? "liquid-glass-pill-active"
                        : "liquid-glass-input hover:border-[var(--color-sky-700)]"
                    }`}
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    <span>
                      Judges ({(judgesByProgramId.get(selectedProgram.id) || []).length})
                    </span>
                  </button>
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
                    className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[34px] text-[11px] font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Judge PDF</span>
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
                    className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[34px] text-[11px] font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Green Room</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {judgeAssignOpen && selectedProgram && (
            <div className="border-b border-[var(--color-line)] bg-[var(--color-surface-muted)]/45 px-5 py-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--color-sky-900)]">
                  Assign Judges to {selectedProgram.code} · {selectedProgram.name}
                </span>
                <Link
                  to="/admin/judges"
                  className="font-semibold text-[var(--color-sky-700)] hover:underline"
                >
                  Manage Judges Directory →
                </Link>
              </div>
              {judges.filter((j) => j.status !== "disabled").length === 0 ? (
                <p className="text-xs text-[var(--color-ink-soft)]">
                  No active judges configured yet. Add judges under Judges Panel.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {judges
                    .filter((j) => j.status !== "disabled")
                    .map((j) => {
                      const assigned = (j.assignedProgramIds || []).includes(
                        selectedProgram.id,
                      );
                      return (
                        <button
                          key={j.id}
                          type="button"
                          disabled={Boolean(judgeBusyId)}
                          onClick={() => handleToggleProgramJudge(j)}
                          aria-pressed={assigned}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 min-h-[32px] text-xs font-semibold transition-colors whitespace-nowrap ${
                            assigned
                              ? "liquid-glass-pill-active"
                              : "liquid-glass-input text-[var(--color-ink)] hover:border-[var(--color-sky-700)]"
                          }`}
                        >
                          <span>{j.name}</span>
                          {j.code && (
                            <span className="font-mono text-[10px] opacity-80">
                              ({j.code})
                            </span>
                          )}
                        </button>
                      );
                    })}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-line)] px-5 py-3.5">
            {selectedProgram && (
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <p className="font-mono text-[var(--color-ink-soft)] tabular-nums">
                  {registrations.length} Entries · {scoredCount} Scored · Max{" "}
                  {progMaxMarks} Marks ·{" "}
                  {selectedProgram.type === "group" ? "Group (Divided)" : "Individual"}{" "}
                  · ⌘S Save
                </p>
                {!judgeFocusMode && (
                  <Link
                    to={`/admin/programs?programId=${encodeURIComponent(selectedProgram.id)}`}
                    className="inline-flex items-center gap-1 font-semibold text-[var(--color-sky-700)] hover:underline whitespace-nowrap"
                  >
                    <Users className="h-3 w-3" />
                    <span>Edit Entries</span>
                  </Link>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {registrations.length > 0 && (
                <div className="relative w-full sm:w-44">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-ink-soft)]" />
                  <input
                    type="search"
                    value={entrySearch}
                    onChange={(e) => setEntrySearch(e.target.value)}
                    placeholder={blindMode ? "Filter code..." : "Filter chest/team..."}
                    aria-label="Filter participants in score sheet"
                    className="w-full rounded-lg liquid-glass-input py-1.5 pl-8 pr-3 min-h-[36px] text-xs"
                  />
                </div>
              )}
              <div className="inline-flex items-center gap-1 rounded-lg liquid-glass-input p-0.5">
                <button
                  type="button"
                  onClick={() => setSortBy("code")}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                    sortBy === "code"
                      ? "liquid-glass-pill-active"
                      : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                  }`}
                >
                  Code
                </button>
                <button
                  type="button"
                  onClick={() => setSortBy("rank")}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                    sortBy === "rank"
                      ? "liquid-glass-pill-active"
                      : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                  }`}
                >
                  Rank
                </button>
              </div>
              {unsavedChanges.count > 0 && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleDiscardUnsavedMarks}
                  className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[36px] text-xs font-semibold text-amber-700 dark:text-amber-300"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Discard</span>
                </button>
              )}
              {!judgeFocusMode && (
                <button
                  type="button"
                  disabled={aiAuditing || registrations.length === 0}
                  onClick={handleRunAiScoreAudit}
                  className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 min-h-[36px] text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                  <span>{aiAuditing ? "Checking..." : "AI Audit"}</span>
                </button>
              )}
              <button
                type="button"
                disabled={saving || registrations.length === 0}
                onClick={() => handleSaveMarks(false, false)}
                className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3.5 py-1.5 min-h-[36px] text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{saving ? "Saving..." : "Save Draft"}</span>
              </button>
              <button
                type="button"
                disabled={saving || registrations.length === 0}
                onClick={() => handleSaveMarks(true, false)}
                className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-pill-active px-3.5 py-1.5 min-h-[36px] text-xs font-semibold hover:brightness-105 disabled:opacity-50 whitespace-nowrap"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Save &amp; Publish</span>
              </button>
              {nextPendingProgram && (
                <button
                  type="button"
                  disabled={saving || registrations.length === 0}
                  onClick={() => handleSaveMarks(true, true)}
                  className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-3 py-1.5 min-h-[36px] text-xs font-semibold text-[#16A34A] hover:border-[#16A34A] disabled:opacity-50 whitespace-nowrap"
                >
                  <span>Publish &amp; Next</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {registrations.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-[var(--color-line)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--color-line)] bg-[var(--color-surface-muted)]/35">
              <div className="px-5 py-2.5">
                <p className="text-[11px] font-medium text-[var(--color-ink-soft)]">
                  Scored
                </p>
                <p className="font-mono text-base font-bold tabular-nums text-[var(--color-sky-950)]">
                  {scoredCount}/{registrations.length}
                </p>
              </div>
              <div className="px-5 py-2.5 border-l border-[var(--color-line)] sm:border-l-0">
                <p className="text-[11px] font-medium text-[var(--color-ink-soft)]">
                  Highest Mark
                </p>
                <p className="font-mono text-base font-bold tabular-nums text-[var(--color-sky-700)]">
                  {markStats.highest} / {progMaxMarks}
                </p>
              </div>
              <div className="px-5 py-2.5">
                <p className="text-[11px] font-medium text-[var(--color-ink-soft)]">
                  Average Mark
                </p>
                <p className="font-mono text-base font-bold tabular-nums text-[var(--color-ink)]">
                  {markStats.avg}
                </p>
              </div>
              <div className="px-5 py-2.5 border-l border-[var(--color-line)] sm:border-l-0">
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
                    <span>
                      {aiAuditResult.modelLabel || "Gemini 3.5 Flash-Lite"} · Calculation &amp; Tie Check
                    </span>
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
                    {multiJudgeMode ? (
                      <>
                        <th className="px-3 py-2.5">Judge 1 / 2 / 3</th>
                        <th className="px-3 py-2.5 text-right">Avg (0–{progMaxMarks})</th>
                      </>
                    ) : (
                      <th className="px-4 py-2.5 w-32">Score (0–{progMaxMarks})</th>
                    )}
                    <th className="px-4 py-2.5 w-32">Grade</th>
                    <th className="px-4 py-2.5 text-right">Rank</th>
                    <th className="px-4 py-2.5 text-right">Points</th>
                    <th className="px-4 py-2.5 text-right">Clear</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-line)]">
                  {displayedRegistrations.map((reg, rowIdx) => {
                    const draft = draftScores[reg.id] || {
                      score: "",
                      judgeScores: ["", "", ""],
                      manualGrade: "",
                      judgeNote: "",
                    };
                    const calc = computedMap.get(reg.id);
                    const team = teamsMap.get(reg.teamId);
                    const memberCount = Array.isArray(reg.studentIds)
                      ? Math.max(1, reg.studentIds.length)
                      : 1;
                    const isInvalid = invalidScoreIds.has(reg.id);
                    const isDirty = unsavedChanges.dirtyIds.has(reg.id);
                    const isLeader = calc?.rank === 1;
                    const jScores = Array.isArray(draft.judgeScores)
                      ? draft.judgeScores
                      : ["", "", ""];

                    return (
                      <tr
                        key={reg.id}
                        className={`transition-colors ${
                          isDirty
                            ? "bg-amber-500/[0.06] hover:bg-amber-500/[0.1]"
                            : isLeader
                              ? "bg-sky-500/[0.05] hover:bg-sky-500/[0.09]"
                              : "hover:bg-[var(--color-surface-muted)]/60"
                        }`}
                      >
                        <td className="px-4 py-3 font-mono text-sm font-bold text-[var(--color-gold-700)]">
                          <span className="inline-flex items-center gap-1.5">
                            <span>{reg.codeLetter || "—"}</span>
                            {isDirty && (
                              <span
                                title="Unsaved score change"
                                className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0"
                              />
                            )}
                          </span>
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

                        {multiJudgeMode ? (
                          <>
                            <td className="px-3 py-3">
                              <div className="inline-flex items-center gap-1.5">
                                {[0, 1, 2].map((jIdx) => (
                                  <input
                                    key={jIdx}
                                    id={`mark-score-${rowIdx}-j${jIdx}`}
                                    type="number"
                                    min={0}
                                    max={progMaxMarks}
                                    step="0.5"
                                    value={jScores[jIdx] ?? ""}
                                    onKeyDown={(e) =>
                                      handleScoreKeyDown(e, rowIdx, jIdx)
                                    }
                                    onChange={(e) => {
                                      const nextJ = [...jScores];
                                      nextJ[jIdx] = e.target.value;
                                      const hasAny = nextJ.some(
                                        (v) => v !== "" && v !== undefined && v !== null,
                                      );
                                      const avgVal = hasAny
                                        ? String(
                                            computeMultiJudgeAverage(nextJ, progMaxMarks),
                                          )
                                        : "";
                                      setDraftScores((prev) => ({
                                        ...prev,
                                        [reg.id]: {
                                          ...draft,
                                          judgeScores: nextJ,
                                          score: avgVal,
                                        },
                                      }));
                                    }}
                                    placeholder={`J${jIdx + 1}`}
                                    aria-label={`Judge ${jIdx + 1} score for ${
                                      blindMode
                                        ? reg.codeLetter
                                        : reg.entryLabel || reg.codeLetter
                                    }`}
                                    className={`w-16 rounded-lg liquid-glass-input px-2 py-1.5 min-h-[34px] font-mono text-xs tabular-nums ${
                                      isInvalid
                                        ? "!border-rose-500 ring-1 ring-rose-500/40"
                                        : ""
                                    }`}
                                  />
                                ))}
                              </div>
                            </td>
                            <td className="px-3 py-3 text-right font-mono font-bold tabular-nums text-[var(--color-sky-700)]">
                              {draft.score === "" ? "—" : draft.score}
                            </td>
                          </>
                        ) : (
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
                                aria-label={`Score for ${
                                  blindMode
                                    ? reg.codeLetter
                                    : reg.entryLabel || reg.codeLetter
                                }`}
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
                        )}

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
      )}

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

      <ConfirmModal
        open={confirmShuffleOpen}
        title="Shuffle Blind Codes (Lucky Draw)?"
        message={`This randomizes all ${registrations.length} blind code letters (A, B, C...) for "${selectedProgram?.name || "this program"}". Existing judge scores stay attached to each participant entry.`}
        confirmLabel="Shuffle Codes"
        variant="primary"
        busy={shufflingCodes}
        onCancel={() => setConfirmShuffleOpen(false)}
        onConfirm={executeShuffleCodes}
      />

      {/* Unsaved Marks Switch Guard Modal */}
      {Boolean(pendingSwitchProgramId) && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Unsaved mark changes"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) {
              setPendingSwitchProgramId("");
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        >
          <div className="liquid-glass animate-surface-in w-full max-w-md rounded-2xl p-6 space-y-4 text-[var(--color-ink)] shadow-2xl">
            <h3 className="font-display text-lg font-bold text-[var(--color-sky-950)]">
              Unsaved Score Changes
            </h3>
            <p className="text-xs leading-relaxed text-[var(--color-ink-soft)]">
              You have{" "}
              <strong className="font-mono text-[var(--color-ink)] tabular-nums">
                {unsavedChanges.count}
              </strong>{" "}
              unsaved score/grade edit{unsavedChanges.count === 1 ? "" : "s"} in{" "}
              <strong className="text-[var(--color-ink)]">
                {selectedProgram?.name || "this program"}
              </strong>
              . Save them as a draft or discard before switching.
            </p>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={saving}
                onClick={() => setPendingSwitchProgramId("")}
                className="rounded-lg liquid-glass-input px-3.5 py-2 min-h-[38px] text-xs font-semibold whitespace-nowrap"
              >
                Stay
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  const target = pendingSwitchProgramId;
                  setPendingSwitchProgramId("");
                  dirtyIdsRef.current = new Set();
                  if (target === "__QUEUE__") {
                    setViewMode("queue");
                    if (requestedJudgeId) {
                      setSearchParams({ judgeId: requestedJudgeId }, { replace: true });
                    } else {
                      setSearchParams({}, { replace: true });
                    }
                  } else {
                    commitSwitchProgram(target);
                  }
                }}
                className="rounded-lg liquid-glass-input px-3.5 py-2 min-h-[38px] text-xs font-semibold text-[var(--color-rose-700)] hover:border-[var(--color-rose-500)] whitespace-nowrap"
              >
                Discard &amp; Switch
              </button>
              <button
                type="button"
                disabled={saving || invalidScoreIds.size > 0}
                onClick={async () => {
                  const target = pendingSwitchProgramId;
                  const ok = await handleSaveMarks(false, false);
                  if (ok) {
                    setPendingSwitchProgramId("");
                    if (target === "__QUEUE__") {
                      setViewMode("queue");
                      if (requestedJudgeId) {
                        setSearchParams({ judgeId: requestedJudgeId }, { replace: true });
                      } else {
                        setSearchParams({}, { replace: true });
                      }
                    } else {
                      commitSwitchProgram(target);
                    }
                  }
                }}
                className="rounded-lg liquid-glass-pill-active px-4 py-2 min-h-[38px] text-xs font-semibold hover:brightness-105 disabled:opacity-50 whitespace-nowrap"
              >
                {saving ? "Saving..." : "Save Draft & Switch"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
