import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  ClipboardCheck,
  Download,
  Lock,
  Pencil,
  Plus,
  Search,
  Shuffle,
  Trash2,
  Users,
} from "lucide-react";
import AdminPageGuide from "../../components/AdminPageGuide.jsx";
import { LiquidGlassPanel } from "../../components/LiquidGlass.jsx";
import {
  ActionFeedbackBanner,
  ConfirmModal,
  EmptyState,
} from "../../components/UiPrimitives.jsx";
import { useAuth } from "../../lib/authContext.jsx";
import {
  STAGE_ZONES,
  deleteProgram,
  deleteRegistration,
  generateShuffledCodeLetters,
  getDefaultSettings,
  getEditionRegistrationPolicy,
  getEligibleStudentsForProgram,
  getNextAvailableCodeLetter,
  listCollectionOnce,
  normalizeProgramMaxParticipantsPerTeam,
  resolveFestivalZones,
  resolveTeamEntryCap,
  saveProgram,
  saveRegistration,
  sortCategoriesZoneFirst,
  subscribePublicCollection,
  subscribeSettings,
  validateTeamRegistration,
} from "../../lib/festivalService.js";
import {
  exportBatchCallListPdf,
  exportFourUpJudgeSheetsPdf,
  exportGreenRoomSignSheetPdf,
  exportProgramCallSheetPdf,
  exportProgramParticipationRegisterPdf,
} from "../../lib/festivalExports.js";

function makeEmptyProgram(festivalId = "jashne_rabeeh", zonesList = null) {
  const activeZones = resolveFestivalZones(zonesList);
  return {
    id: "",
    name: "",
    code: "",
    type: "individual",
    categoryId: "",
    zoneType: activeZones[1] || activeZones[0] || "Ground",
    stageZone: "Stage",
    gender: "Mixed",
    stageName: "",
    scheduledTime: "",
    maxMarks: 100,
    eligibleZones: [...activeZones],
    maxParticipantsPerTeam: normalizeProgramMaxParticipantsPerTeam(
      undefined,
      festivalId,
    ),
    groupSize: 1,
    isStageItem: true,
    status: "upcoming",
  };
}

export default function ProgramsEntriesPage() {
  const { activeFestival } = useAuth();
  const editionPolicy = useMemo(
    () => getEditionRegistrationPolicy(activeFestival),
    [activeFestival],
  );
  const isPrathibothsava = activeFestival === "prathibothsava";

  const [settings, setSettings] = useState(() =>
    getDefaultSettings(activeFestival),
  );
  const [programs, setPrograms] = useState([]);
  const [rawCategories, setRawCategories] = useState([]);
  const [teams, setTeams] = useState([]);
  const [students, setStudents] = useState([]);
  const [registrations, setRegistrations] = useState([]);

  const [programForm, setProgramForm] = useState(() =>
    makeEmptyProgram(activeFestival),
  );
  const [editingProg, setEditingProg] = useState(false);

  const [selectedProgramId, setSelectedProgramId] = useState("");
  const [regTeamId, setRegTeamId] = useState("");
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [studentSearch, setStudentSearch] = useState("");
  const [entryLabel, setEntryLabel] = useState("");
  const [submittingReg, setSubmittingReg] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const loadProtectedData = useCallback(async () => {
    try {
      const [stuRows, regRows] = await Promise.all([
        listCollectionOnce(activeFestival, "students", [], 500),
        listCollectionOnce(activeFestival, "registrations", [], 500),
      ]);
      setStudents(stuRows);
      setRegistrations(regRows);
    } catch (err) {
      setErrorMsg(err?.message || "Failed to load students and registrations.");
    }
  }, [activeFestival]);

  useEffect(() => {
    setSettings(getDefaultSettings(activeFestival));
    setPrograms([]);
    setRawCategories([]);
    setTeams([]);
    setStudents([]);
    setRegistrations([]);
    setSelectedProgramId("");
    setRegTeamId("");
    setSelectedStudentIds([]);
    setStudentSearch("");
    setEntryLabel("");
    setStatusMsg("");
    setErrorMsg("");
    setEditingProg(false);
    setProgramForm(makeEmptyProgram(activeFestival));

    const onSubErr = (err) => {
      if (err?.message) setErrorMsg(err.message);
    };
    const u0 = subscribeSettings(activeFestival, setSettings, onSubErr);
    const u1 = subscribePublicCollection(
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
    const u2 = subscribePublicCollection(
      activeFestival,
      "categories",
      setRawCategories,
      50,
      onSubErr,
    );
    const u3 = subscribePublicCollection(
      activeFestival,
      "teams",
      setTeams,
      50,
      onSubErr,
    );
    loadProtectedData();
    return () => {
      u0();
      u1();
      u2();
      u3();
    };
  }, [activeFestival, loadProtectedData]);

  useEffect(() => {
    if (teams.length > 0 && !teams.some((t) => t.id === regTeamId)) {
      setRegTeamId(teams[0].id);
    }
  }, [teams, regTeamId]);

  const zonesList = useMemo(() => resolveFestivalZones(settings), [settings]);

  const categories = useMemo(
    () => sortCategoriesZoneFirst(rawCategories, zonesList),
    [rawCategories, zonesList],
  );

  const catsMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );
  const teamsMap = useMemo(
    () => new Map(teams.map((t) => [t.id, t])),
    [teams],
  );

  const selectedProgram = useMemo(
    () => programs.find((p) => p.id === selectedProgramId) || null,
    [programs, selectedProgramId],
  );

  const programRegistrations = useMemo(
    () =>
      registrations
        .filter((r) => r.programId === selectedProgramId)
        .sort((a, b) =>
          String(a.codeLetter || "").localeCompare(String(b.codeLetter || "")),
        ),
    [registrations, selectedProgramId],
  );

  const capInfo = useMemo(
    () => resolveTeamEntryCap(selectedProgram, activeFestival),
    [selectedProgram, activeFestival],
  );

  const teamEntryCount = useMemo(
    () => programRegistrations.filter((r) => r.teamId === regTeamId).length,
    [programRegistrations, regTeamId],
  );

  const eligibleStudents = useMemo(
    () =>
      getEligibleStudentsForProgram({
        festivalId: activeFestival,
        program: selectedProgram,
        students,
        categoriesMap: catsMap,
        teamId: regTeamId,
        existingRegistrations: programRegistrations,
      }),
    [
      activeFestival,
      selectedProgram,
      students,
      catsMap,
      regTeamId,
      programRegistrations,
    ],
  );

  const filteredEligibleStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return eligibleStudents;
    return eligibleStudents.filter(
      (s) =>
        s.name?.toLowerCase().includes(q) ||
        String(s.chestNo || "")
          .toLowerCase()
          .includes(q) ||
        String(s.className || "")
          .toLowerCase()
          .includes(q),
    );
  }, [eligibleStudents, studentSearch]);

  const allowMultiStudentBatch =
    selectedProgram &&
    selectedProgram.type !== "group" &&
    !capInfo.locked &&
    (capInfo.unlimited || capInfo.cap - teamEntryCount > 1);

  const isGroupProgram = selectedProgram?.type === "group";
  const allowMultiCheck = isGroupProgram || allowMultiStudentBatch;

  const registrationCheck = useMemo(
    () =>
      validateTeamRegistration({
        festivalId: activeFestival,
        program: selectedProgram,
        existingRegistrations: programRegistrations,
        teamId: regTeamId,
        selectedStudentIds,
        students,
        categoriesMap: catsMap,
        batchIndividualEntries:
          !isGroupProgram && selectedStudentIds.length > 1,
      }),
    [
      activeFestival,
      selectedProgram,
      programRegistrations,
      regTeamId,
      selectedStudentIds,
      students,
      catsMap,
      isGroupProgram,
    ],
  );

  const toggleStudentSelection = (student) => {
    if (student.alreadyEnrolled) return;
    setSelectedStudentIds((prev) => {
      const exists = prev.includes(student.id);
      if (allowMultiCheck) {
        return exists
          ? prev.filter((id) => id !== student.id)
          : [...prev, student.id];
      }
      return exists ? [] : [student.id];
    });
  };

  const handleSelectAllAvailable = () => {
    const available = filteredEligibleStudents
      .filter((s) => !s.alreadyEnrolled)
      .map((s) => s.id);
    if (!capInfo.unlimited && !isGroupProgram) {
      const remaining = Math.max(0, capInfo.cap - teamEntryCount);
      setSelectedStudentIds(available.slice(0, remaining));
      return;
    }
    setSelectedStudentIds(available);
  };

  const handleSaveProgram = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setStatusMsg("");
    try {
      const selectedCat = catsMap.get(programForm.categoryId);
      const catName =
        programForm.categoryId === "general"
          ? "General"
          : selectedCat?.name || "";
      const derivedZoneType =
        programForm.categoryId === "general" || programForm.type === "general"
          ? "General"
          : selectedCat?.zoneType || programForm.zoneType || "Ground";
      const normalizedMaxPerTeam = normalizeProgramMaxParticipantsPerTeam(
        programForm.maxParticipantsPerTeam,
        activeFestival,
      );

      const id = await saveProgram(
        activeFestival,
        programForm.id,
        {
          ...programForm,
          categoryName: catName,
          zoneType: derivedZoneType,
          availableZones: zonesList,
          maxParticipantsPerTeam: normalizedMaxPerTeam,
          stageZone:
            programForm.stageZone ||
            (programForm.isStageItem === false ? "Off Stage" : "Stage"),
        },
        !editingProg,
      );
      setProgramForm(makeEmptyProgram(activeFestival, zonesList));
      setEditingProg(false);
      setSelectedProgramId(id);
      setStatusMsg("Program saved.");
    } catch (err) {
      setErrorMsg(err?.message || "Failed to save program.");
    }
  };

  const handleAddRegistration = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setStatusMsg("");

    if (!registrationCheck.ok) {
      setErrorMsg(
        registrationCheck.errors[0] ||
          "Please fix registration selection errors before submitting.",
      );
      return;
    }

    setSubmittingReg(true);
    try {
      const studentLookup = new Map(students.map((s) => [s.id, s]));
      const chosenStudents = selectedStudentIds
        .map((id) => studentLookup.get(id))
        .filter(Boolean);

      if (isGroupProgram || chosenStudents.length === 1) {
        const nextLetter = getNextAvailableCodeLetter(programRegistrations);
        await saveRegistration(
          activeFestival,
          null,
          {
            programId: selectedProgram.id,
            teamId: regTeamId,
            categoryId: selectedProgram.categoryId,
            studentIds: chosenStudents.map((s) => s.id),
            studentNames: chosenStudents.map((s) => s.name),
            chestNumbers: chosenStudents.map((s) => s.chestNo),
            entryLabel:
              entryLabel.trim() ||
              chosenStudents.map((s) => s.name).join(", "),
            codeLetter: nextLetter,
          },
          true,
        );
        setStatusMsg(
          `Registered ${chosenStudents.map((s) => s.name).join(", ")} (Code ${nextLetter}).`,
        );
      } else {
        // Jashne Rabeeh batch multi-student individual/general registration
        const runningPool = [...programRegistrations];
        for (const stu of chosenStudents) {
          const nextLetter = getNextAvailableCodeLetter(runningPool);
          const payload = {
            programId: selectedProgram.id,
            teamId: regTeamId,
            categoryId: selectedProgram.categoryId,
            studentIds: [stu.id],
            studentNames: [stu.name],
            chestNumbers: [stu.chestNo],
            entryLabel: stu.name,
            codeLetter: nextLetter,
          };
          await saveRegistration(activeFestival, null, payload, true);
          runningPool.push(payload);
        }
        setStatusMsg(
          `Registered ${chosenStudents.length} individual entries for ${teamsMap.get(regTeamId)?.name || "team"}.`,
        );
      }

      setSelectedStudentIds([]);
      setEntryLabel("");
      await loadProtectedData();
    } catch (err) {
      setErrorMsg(err?.message || "Failed to register participant entry.");
    } finally {
      setSubmittingReg(false);
    }
  };

  const handleShuffleCodeLetters = async () => {
    if (programRegistrations.length === 0) return;
    setErrorMsg("");
    setStatusMsg("");
    try {
      const letters = generateShuffledCodeLetters(programRegistrations.length);
      await Promise.all(
        programRegistrations.map((reg, idx) =>
          saveRegistration(
            activeFestival,
            reg.id,
            { ...reg, codeLetter: letters[idx] },
            false,
          ),
        ),
      );
      setStatusMsg(
        `Randomized ${letters.length} collision-free blind code letters (${letters[0]}..).`,
      );
      await loadProtectedData();
    } catch (err) {
      setErrorMsg(err?.message || "Failed to shuffle code letters.");
    }
  };

  const runConfirmedDelete = async () => {
    if (!confirmTarget) return;
    setConfirmBusy(true);
    setErrorMsg("");
    setStatusMsg("");
    try {
      if (confirmTarget.kind === "program") {
        await deleteProgram(activeFestival, confirmTarget.id);
        if (editingProg && programForm.id === confirmTarget.id) {
          setProgramForm(makeEmptyProgram(activeFestival, zonesList));
          setEditingProg(false);
        }
        setStatusMsg(`Program "${confirmTarget.label}" deleted.`);
      } else if (confirmTarget.kind === "registration") {
        await deleteRegistration(activeFestival, confirmTarget.id);
        setStatusMsg(`Removed registration for "${confirmTarget.label}".`);
        await loadProtectedData();
      }
      setConfirmTarget(null);
    } catch (err) {
      setErrorMsg(err?.message || "Failed to delete item.");
      setConfirmTarget(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleSafePdfExport = async (fn, fallbackMsg) => {
    setErrorMsg("");
    try {
      await fn();
    } catch (err) {
      setErrorMsg(err?.message || fallbackMsg);
    }
  };

  const isUnlimitedForm =
    !isPrathibothsava && Number(programForm.maxParticipantsPerTeam ?? 0) <= 0;

  const teamQuotaBlocked =
    Boolean(selectedProgram) && !capInfo.unlimited && teamEntryCount >= capInfo.cap;

  return (
    <div className="space-y-8">
      <AdminPageGuide
        stepLabel="Step 3 · Programs & Participant Entries"
        summary={editionPolicy.policySummary}
        tips={[
          isPrathibothsava
            ? "Prathibothsava locks every program strictly to 1 entry per team (Boys-only)."
            : "Jashne Rabeeh allows unlimited entries per team by default — select one or batch-select multiple eligible students.",
          "Tap Shuffle Code Letters to generate collision-free blind judging codes (A..Z, AA..) before printing 4-Up Judge PDFs.",
          "Print 4-Up Judge PDF (2×2 Cut) for two programs × two judges per A4 sheet with dashed horizontal and vertical cutting lines.",
        ]}
        nextTo="/admin/schedule"
        nextLabel="4. Stage Schedule"
      />

      <ActionFeedbackBanner
        status={statusMsg}
        error={errorMsg}
        onDismissStatus={() => setStatusMsg("")}
        onDismissError={() => setErrorMsg("")}
        onRetry={loadProtectedData}
      />

      {/* Program Builder + Catalog */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <LiquidGlassPanel
          as="form"
          onSubmit={handleSaveProgram}
          className="lg:col-span-4 rounded-2xl p-5 space-y-3.5 self-start"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold">
              {editingProg ? "Edit Program" : "Add Competition Program"}
            </h2>
            <span className="font-mono text-[11px] font-semibold text-[var(--color-sky-700)]">
              {editionPolicy.label}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Program Name
              </label>
              <input
                required
                value={programForm.name}
                onChange={(e) =>
                  setProgramForm({ ...programForm, name: e.target.value })
                }
                placeholder="Qira'at Recitation"
                className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Code
              </label>
              <input
                required
                value={programForm.code}
                onChange={(e) =>
                  setProgramForm({
                    ...programForm,
                    code: e.target.value.toUpperCase(),
                  })
                }
                placeholder="P-01"
                className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-sm font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Entry Level / Type
              </label>
              <select
                value={programForm.type}
                onChange={(e) => {
                  const nextType = e.target.value;
                  setProgramForm({
                    ...programForm,
                    type: nextType,
                    eligibleZones:
                      nextType === "general"
                        ? programForm.eligibleZones?.length
                          ? programForm.eligibleZones
                          : [...zonesList]
                        : [],
                  });
                }}
                className="mt-1 w-full rounded-lg liquid-glass-input px-2.5 py-2 min-h-[40px] text-xs font-medium"
              >
                <option value="individual">Individual</option>
                <option value="group">Group</option>
                <option value="general">General (Open)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Category / Zone
              </label>
              <select
                required
                value={programForm.categoryId}
                onChange={(e) => {
                  const cid = e.target.value;
                  const catObj = catsMap.get(cid);
                  setProgramForm({
                    ...programForm,
                    categoryId: cid,
                    zoneType:
                      cid === "general"
                        ? "General"
                        : catObj?.zoneType || zonesList[1] || zonesList[0] || "Ground",
                    eligibleZones:
                      cid === "general" || programForm.type === "general"
                        ? programForm.eligibleZones?.length
                          ? programForm.eligibleZones
                          : [...zonesList]
                        : [],
                  });
                }}
                className="mt-1 w-full rounded-lg liquid-glass-input px-2.5 py-2 min-h-[40px] text-xs font-medium"
              >
                <option value="">Select Category</option>
                <option value="general">General (Selected Zones)</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {(programForm.type === "general" ||
            programForm.categoryId === "general") && (
            <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-surface-muted)]/60 p-3 space-y-2">
              <p className="text-xs font-semibold text-[var(--color-sky-900)]">
                Eligible Zones for this General Program
              </p>
              <div className="grid grid-cols-2 gap-2">
                {Array.from(
                  new Set([
                    ...zonesList,
                    ...(editingProg && Array.isArray(programForm.eligibleZones)
                      ? programForm.eligibleZones
                      : []),
                  ]),
                ).map((z) => {
                  const checked = (programForm.eligibleZones || []).includes(z);
                  return (
                    <label
                      key={z}
                      className="inline-flex items-center gap-2 text-xs font-medium text-[var(--color-ink)] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const curr = Array.isArray(programForm.eligibleZones)
                            ? programForm.eligibleZones
                            : [...zonesList];
                          const next = e.target.checked
                            ? Array.from(new Set([...curr, z]))
                            : curr.filter((item) => item !== z);
                          setProgramForm({
                            ...programForm,
                            eligibleZones: next,
                          });
                        }}
                        className="h-4 w-4 rounded border-[var(--color-line)] accent-[var(--color-sky-700)]"
                      />
                      <span>{z} Zone</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Stage Format
              </label>
              <select
                value={programForm.stageZone || "Stage"}
                onChange={(e) =>
                  setProgramForm({
                    ...programForm,
                    stageZone: e.target.value,
                    isStageItem: e.target.value === "Stage",
                  })
                }
                className="mt-1 w-full rounded-lg liquid-glass-input px-2.5 py-2 min-h-[40px] text-xs font-medium"
              >
                {STAGE_ZONES.map((sz) => (
                  <option key={sz} value={sz}>
                    {sz}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Gender / Wing
              </label>
              <select
                value={
                  isPrathibothsava && programForm.gender === "Girls"
                    ? "Boys"
                    : programForm.gender
                }
                onChange={(e) =>
                  setProgramForm({ ...programForm, gender: e.target.value })
                }
                className="mt-1 w-full rounded-lg liquid-glass-input px-2.5 py-2 min-h-[40px] text-xs font-medium"
              >
                <option value="Mixed">Mixed</option>
                <option value="Boys">Boys</option>
                {!isPrathibothsava && <option value="Girls">Girls</option>}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Max Marks (1–100)
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={programForm.maxMarks ?? 100}
                onChange={(e) =>
                  setProgramForm({
                    ...programForm,
                    maxMarks: Math.max(
                      1,
                      Math.min(100, Number(e.target.value || 100)),
                    ),
                  })
                }
                className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Entries Allowed / Team
              </label>
              {isPrathibothsava ? (
                <div className="mt-1 flex min-h-[40px] items-center justify-between gap-2 rounded-lg border border-[var(--color-line)] bg-[var(--color-surface-muted)]/60 px-3 py-2 text-xs">
                  <span className="font-mono font-bold text-[var(--color-ink)]">
                    1 Entry / Team
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-[var(--color-ink-soft)]">
                    <Lock className="h-3 w-3" />
                    <span>Fixed</span>
                  </span>
                </div>
              ) : (
                <div className="mt-1 flex items-center gap-2">
                  <div className="inline-flex flex-1 items-center gap-1 rounded-lg liquid-glass-input p-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        setProgramForm({
                          ...programForm,
                          maxParticipantsPerTeam: 0,
                        })
                      }
                      className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        isUnlimitedForm
                          ? "liquid-glass-pill-active"
                          : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                      }`}
                    >
                      Unlimited
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setProgramForm({
                          ...programForm,
                          maxParticipantsPerTeam: isUnlimitedForm
                            ? 2
                            : Math.max(
                                1,
                                Number(programForm.maxParticipantsPerTeam || 2),
                              ),
                        })
                      }
                      className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        !isUnlimitedForm
                          ? "liquid-glass-pill-active"
                          : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                      }`}
                    >
                      Custom Cap
                    </button>
                  </div>
                  {!isUnlimitedForm && (
                    <input
                      type="number"
                      min={1}
                      max={500}
                      aria-label="Custom entries per team cap"
                      value={programForm.maxParticipantsPerTeam}
                      onChange={(e) =>
                        setProgramForm({
                          ...programForm,
                          maxParticipantsPerTeam: Math.max(
                            1,
                            Math.min(500, Number(e.target.value || 1)),
                          ),
                        })
                      }
                      className="w-20 rounded-lg liquid-glass-input px-2.5 py-2 min-h-[40px] text-xs font-mono tabular-nums"
                    />
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Group Size
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={programForm.groupSize}
                onChange={(e) =>
                  setProgramForm({
                    ...programForm,
                    groupSize: Math.max(1, Number(e.target.value || 1)),
                  })
                }
                className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
              Stage / Venue
            </label>
            <input
              value={programForm.stageName}
              onChange={(e) =>
                setProgramForm({ ...programForm, stageName: e.target.value })
              }
              placeholder="Stage 1 — Courtyard"
              className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-sm"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg liquid-glass-pill-active px-4 py-2 min-h-[40px] text-xs font-semibold hover:brightness-105 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>{editingProg ? "Update Program" : "Add Program"}</span>
            </button>
            {editingProg && (
              <button
                type="button"
                onClick={() => {
                  setProgramForm(makeEmptyProgram(activeFestival, zonesList));
                  setEditingProg(false);
                }}
                className="rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            )}
          </div>
        </LiquidGlassPanel>

        <LiquidGlassPanel className="lg:col-span-8 rounded-2xl overflow-hidden self-start">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-line)] px-5 py-3.5">
            <h3 className="text-sm font-bold">
              Programs Catalog ({programs.length})
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={programs.length === 0}
                onClick={() =>
                  handleSafePdfExport(
                    () =>
                      exportFourUpJudgeSheetsPdf(
                        programs,
                        registrations,
                        settings,
                        { blindMode: false },
                      ),
                    "Could not generate 4-Up Judge PDF.",
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg liquid-glass-pill-active px-2.5 py-1.5 min-h-[34px] text-[11px] font-semibold hover:brightness-105 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3 w-3" />
                <span>4-Up Judge PDF (2×2 Cut)</span>
              </button>
              <button
                type="button"
                disabled={programs.length === 0}
                onClick={() =>
                  handleSafePdfExport(
                    () =>
                      exportBatchCallListPdf(
                        programs,
                        registrations,
                        teamsMap,
                        settings,
                      ),
                    "Could not generate Master Call List PDF.",
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[34px] text-[11px] font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3 w-3" />
                <span>Master Call List PDF</span>
              </button>
              <button
                type="button"
                disabled={programs.length === 0}
                onClick={() =>
                  handleSafePdfExport(
                    () =>
                      exportProgramParticipationRegisterPdf(
                        programs,
                        registrations,
                        teamsMap,
                        catsMap,
                        settings,
                      ),
                    "Could not generate Participation Register PDF.",
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[34px] text-[11px] font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3 w-3" />
                <span>Participation Register PDF</span>
              </button>
            </div>
          </div>

          {programs.length === 0 ? (
            <EmptyState
              icon={ClipboardCheck}
              title="No programs added yet"
              description="Add competition events on the left with Individual, Group, or General entry rules."
            />
          ) : (
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--color-line)] text-xs text-[var(--color-ink-soft)]">
                  <tr>
                    <th className="px-4 py-2.5">Code</th>
                    <th className="px-4 py-2.5">Program</th>
                    <th className="px-4 py-2.5">Category</th>
                    <th className="px-4 py-2.5">Rules &amp; Quota</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-line)]">
                  {programs.map((p) => {
                    const pCap = resolveTeamEntryCap(p, activeFestival);
                    return (
                      <tr
                        key={p.id}
                        onClick={() => {
                          setSelectedProgramId(p.id);
                          setSelectedStudentIds([]);
                        }}
                        className={`cursor-pointer transition-colors ${
                          selectedProgramId === p.id
                            ? "bg-[var(--color-surface-muted)]"
                            : "hover:bg-[var(--color-surface-muted)]/60"
                        }`}
                      >
                        <td className="px-4 py-2.5 font-mono text-xs font-bold">
                          {p.code}
                        </td>
                        <td className="px-4 py-2.5 font-medium">
                          <div>{p.name}</div>
                          {p.type === "general" &&
                            Array.isArray(p.eligibleZones) &&
                            p.eligibleZones.length > 0 && (
                              <div className="text-[11px] text-[var(--color-ink-soft)]">
                                Zones: {p.eligibleZones.join(", ")}
                              </div>
                            )}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-[var(--color-ink-soft)]">
                          {p.categoryName || "General"} ·{" "}
                          <span className="text-[var(--color-sky-700)] font-semibold">
                            {p.stageZone ||
                              (p.isStageItem === false ? "Off Stage" : "Stage")}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-xs capitalize">
                          <span>{p.type}</span>
                          <span className="text-[var(--color-ink-soft)]"> · </span>
                          <span className="font-mono tabular-nums">
                            Max {p.maxMarks || 100}
                          </span>
                          <span className="text-[var(--color-ink-soft)]"> · </span>
                          <span className="font-mono text-[var(--color-sky-700)] font-semibold">
                            {pCap.shortLabel}
                          </span>
                        </td>
                        <td
                          className="px-4 py-2.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <select
                            value={p.status || "upcoming"}
                            onChange={async (e) => {
                              setErrorMsg("");
                              try {
                                await saveProgram(
                                  activeFestival,
                                  p.id,
                                  { ...p, status: e.target.value },
                                  false,
                                );
                              } catch (err) {
                                setErrorMsg(
                                  err?.message ||
                                    "Failed to update program status.",
                                );
                              }
                            }}
                            aria-label={`Status for ${p.name}`}
                            className="rounded-lg liquid-glass-input px-2 py-1 min-h-[32px] font-mono text-[11px] font-semibold text-[var(--color-sky-700)]"
                          >
                            <option value="upcoming">Upcoming</option>
                            <option value="ongoing">Ongoing</option>
                            <option value="completed">Completed</option>
                          </select>
                        </td>
                        <td
                          className="px-4 py-2.5 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setProgramForm({
                                  ...makeEmptyProgram(activeFestival, zonesList),
                                  ...p,
                                  maxMarks: Number(p.maxMarks || 100),
                                  maxParticipantsPerTeam:
                                    normalizeProgramMaxParticipantsPerTeam(
                                      p.maxParticipantsPerTeam,
                                      activeFestival,
                                    ),
                                  eligibleZones:
                                    Array.isArray(p.eligibleZones) &&
                                    p.eligibleZones.length > 0
                                      ? p.eligibleZones
                                      : [...zonesList],
                                  stageZone:
                                    p.stageZone ||
                                    (p.isStageItem === false
                                      ? "Off Stage"
                                      : "Stage"),
                                  zoneType:
                                    p.zoneType ||
                                    zonesList[1] ||
                                    zonesList[0] ||
                                    "Ground",
                                });
                                setEditingProg(true);
                              }}
                              aria-label={`Edit ${p.name}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmTarget({
                                  kind: "program",
                                  id: p.id,
                                  label: p.name,
                                })
                              }
                              aria-label={`Delete ${p.name}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-rose-700)] hover:bg-[var(--color-rose-100)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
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

      {/* Participant Registrations & Blind Code Letters */}
      <LiquidGlassPanel as="section" className="rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--color-line)] pb-4">
          <div className="space-y-0.5">
            <h2 className="text-base font-bold flex items-center gap-2">
              <Users className="h-4 w-4 text-[var(--color-sky-700)]" />
              <span>Participant Registration &amp; Blind Code Letters</span>
            </h2>
            <p className="text-xs text-[var(--color-ink-soft)]">
              {selectedProgram && regTeamId ? (
                <span>
                  {teamsMap.get(regTeamId)?.name || "Team"}:{" "}
                  <strong className="font-mono text-[var(--color-sky-700)] tabular-nums">
                    {capInfo.unlimited
                      ? `${teamEntryCount} registered · Unlimited`
                      : `${teamEntryCount} / ${capInfo.cap} registered${
                          capInfo.locked ? " · Fixed 1/team" : ""
                        }`}
                  </strong>
                </span>
              ) : (
                "Select a program and team to assign participants."
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedProgramId}
              onChange={(e) => {
                setSelectedProgramId(e.target.value);
                setSelectedStudentIds([]);
              }}
              aria-label="Select program"
              className="rounded-lg liquid-glass-input px-3 py-2 min-h-[38px] text-xs font-semibold max-w-full"
            >
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.name} ({p.categoryName || "General"})
                </option>
              ))}
            </select>

            {programRegistrations.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    handleSafePdfExport(
                      () =>
                        exportProgramCallSheetPdf(
                          selectedProgram,
                          programRegistrations,
                          teamsMap,
                          settings,
                        ),
                      "Could not generate Call Sheet PDF.",
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-2 min-h-[38px] text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Call Sheet PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleSafePdfExport(
                      () =>
                        exportGreenRoomSignSheetPdf(
                          selectedProgram,
                          programRegistrations,
                          teamsMap,
                          settings,
                        ),
                      "Could not generate Green Room Sign PDF.",
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-2 min-h-[38px] text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Green Room Sign PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleShuffleCodeLetters}
                  className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-2 min-h-[38px] text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  <span>Shuffle Code Letters</span>
                </button>
              </>
            )}
          </div>
        </div>

        <form onSubmit={handleAddRegistration} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12 items-end">
            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Team
              </label>
              <select
                value={regTeamId}
                onChange={(e) => {
                  setRegTeamId(e.target.value);
                  setSelectedStudentIds([]);
                }}
                className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-xs font-medium"
              >
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Filter Eligible Students ({eligibleStudents.length})
              </label>
              <div className="relative mt-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-ink-soft)]" />
                <input
                  type="search"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Search chest no, name, or class..."
                  aria-label="Filter eligible students"
                  className="w-full rounded-lg liquid-glass-input pl-8 pr-3 py-2 min-h-[40px] text-xs"
                />
              </div>
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Group / Entry Label (optional)
              </label>
              <input
                value={entryLabel}
                onChange={(e) => setEntryLabel(e.target.value)}
                disabled={!isGroupProgram && selectedStudentIds.length > 1}
                placeholder={
                  isGroupProgram
                    ? "e.g. Al-Ansar Squad A"
                    : selectedStudentIds.length > 1
                      ? "Auto per participant"
                      : "Auto from student"
                }
                className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-xs disabled:opacity-60"
              />
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={
                  submittingReg ||
                  !selectedProgram ||
                  teamQuotaBlocked ||
                  selectedStudentIds.length === 0 ||
                  !registrationCheck.ok
                }
                className="w-full rounded-lg liquid-glass-pill-active px-4 py-2 min-h-[40px] text-xs font-semibold hover:brightness-105 disabled:opacity-50 whitespace-nowrap"
              >
                {submittingReg
                  ? "Saving..."
                  : !isGroupProgram && selectedStudentIds.length > 1
                    ? `Register ${selectedStudentIds.length} Entries`
                    : "Register Entry"}
              </button>
            </div>
          </div>

          {/* Searchable Multi-Select / Single-Select Checklist */}
          <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-surface-muted)]/35 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-line)] px-4 py-2.5 text-xs">
              <span className="font-medium text-[var(--color-ink-soft)]">
                {isGroupProgram
                  ? `Select squad members${
                      selectedProgram?.groupSize > 1
                        ? ` (max ${selectedProgram.groupSize})`
                        : ""
                    }`
                  : allowMultiStudentBatch
                    ? "Jashne Rabeeh Batch Mode: select one or multiple students to register at once"
                    : isPrathibothsava
                      ? "Prathibothsava Single-Entry Mode: select 1 student for this team"
                      : "Select participant"}
                {selectedStudentIds.length > 0 && (
                  <strong className="ml-2 font-mono text-[var(--color-sky-700)] tabular-nums">
                    ({selectedStudentIds.length} selected)
                  </strong>
                )}
              </span>

              <div className="flex items-center gap-2">
                {allowMultiCheck && eligibleStudents.length > 0 && (
                  <button
                    type="button"
                    onClick={handleSelectAllAvailable}
                    className="text-xs font-semibold text-[var(--color-sky-700)] hover:underline whitespace-nowrap"
                  >
                    Select Available
                  </button>
                )}
                {selectedStudentIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedStudentIds([])}
                    className="text-xs font-semibold text-[var(--color-ink-soft)] hover:text-[var(--color-ink)] whitespace-nowrap"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {filteredEligibleStudents.length === 0 ? (
              <p className="px-4 py-5 text-center text-xs text-[var(--color-ink-soft)]">
                {eligibleStudents.length === 0
                  ? "No eligible students found in this team for the selected program category/wing."
                  : "No students match your search query."}
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 sm:gap-px bg-[var(--color-line)] max-h-56 overflow-y-auto">
                {filteredEligibleStudents.map((s) => {
                  const checked = selectedStudentIds.includes(s.id);
                  const disabled = s.alreadyEnrolled || teamQuotaBlocked;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => toggleStudentSelection(s)}
                      aria-pressed={checked}
                      className={`flex items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs transition-colors min-h-[44px] ${
                        checked
                          ? "bg-[var(--color-sky-700)]/10 text-[var(--color-sky-950)]"
                          : "bg-[var(--color-surface)] hover:bg-[var(--color-surface-muted)]/60"
                      } disabled:opacity-55 disabled:cursor-not-allowed`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`inline-flex h-4 w-4 items-center justify-center rounded border shrink-0 ${
                            checked
                              ? "border-[var(--color-sky-700)] bg-[var(--color-sky-700)] text-white"
                              : "border-[var(--color-line)] bg-[var(--color-surface)]"
                          }`}
                        >
                          {checked && <Check className="h-3 w-3" />}
                        </span>
                        <div className="min-w-0">
                          <p className="font-semibold truncate">{s.name}</p>
                          <p className="font-mono text-[11px] text-[var(--color-ink-soft)] tabular-nums truncate">
                            {s.chestNo} · {s.className || "Class 1"}
                          </p>
                        </div>
                      </div>
                      {s.alreadyEnrolled && (
                        <span className="font-mono text-[10px] font-semibold text-[var(--color-sky-700)] shrink-0">
                          Enrolled
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {(teamQuotaBlocked ||
            (selectedStudentIds.length > 0 && !registrationCheck.ok)) && (
            <p className="text-xs font-semibold text-[var(--color-rose-700)]">
              {teamQuotaBlocked
                ? isPrathibothsava
                  ? `Prathibothsava limit reached: ${teamsMap.get(regTeamId)?.name || "This team"} already registered its 1 allowed entry for ${selectedProgram?.name}.`
                  : `Team quota reached (${teamEntryCount}/${capInfo.cap}).`
                : registrationCheck.errors[0]}
            </p>
          )}
        </form>

        <div className="overflow-x-auto border-t border-[var(--color-line)] pt-4">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--color-line)] text-xs text-[var(--color-ink-soft)]">
              <tr>
                <th className="px-4 py-2.5">Code Letter</th>
                <th className="px-4 py-2.5">Participant / Group</th>
                <th className="px-4 py-2.5">Chest No(s)</th>
                <th className="px-4 py-2.5">Team</th>
                <th className="px-4 py-2.5 text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-line)]">
              {programRegistrations.map((reg) => (
                <tr
                  key={reg.id}
                  className="hover:bg-[var(--color-surface-muted)]/60 transition-colors"
                >
                  <td className="px-4 py-2.5 font-mono text-xs font-bold text-[var(--color-gold-700)]">
                    {reg.codeLetter || "—"}
                  </td>
                  <td className="px-4 py-2.5 font-medium">
                    {reg.entryLabel || (reg.studentNames || []).join(", ")}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-[var(--color-ink-soft)]">
                    {(reg.chestNumbers || []).join(", ")}
                  </td>
                  <td className="px-4 py-2.5 text-xs">
                    {teamsMap.get(reg.teamId)?.name || reg.teamId}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmTarget({
                          kind: "registration",
                          id: reg.id,
                          label:
                            reg.entryLabel ||
                            (reg.studentNames || []).join(", ") ||
                            reg.codeLetter ||
                            "entry",
                        })
                      }
                      aria-label={`Remove registration ${
                        reg.entryLabel || reg.codeLetter || "entry"
                      }`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-rose-700)] hover:bg-[var(--color-rose-100)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
              {programRegistrations.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-6 text-center text-xs text-[var(--color-ink-soft)]"
                  >
                    No entries registered for this program yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </LiquidGlassPanel>

      <ConfirmModal
        open={Boolean(confirmTarget)}
        title={
          confirmTarget?.kind === "program"
            ? `Delete Program "${confirmTarget?.label || ""}"?`
            : `Remove Registration "${confirmTarget?.label || ""}"?`
        }
        message={
          confirmTarget?.kind === "program"
            ? "This removes the program from the catalog and future mark entry."
            : "This participant entry and its code letter will be removed from this program."
        }
        confirmLabel="Delete"
        variant="danger"
        busy={confirmBusy}
        onCancel={() => setConfirmTarget(null)}
        onConfirm={runConfirmedDelete}
      />
    </div>
  );
}
