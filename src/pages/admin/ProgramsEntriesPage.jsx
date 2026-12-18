import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Award,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Lock,
  Pencil,
  Plus,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import AdminPageGuide from "../../components/AdminPageGuide.jsx";
import { LiquidGlassPanel } from "../../components/LiquidGlass.jsx";
import {
  ActionFeedbackBanner,
  ConfirmModal,
  EmptyState,
} from "../../components/UiPrimitives.jsx";
import { useAdminFestivalData } from "../../lib/adminDataContext.jsx";
import {
  STAGE_ZONES,
  batchUpdateRegistrationCodes,
  bulkCreatePrograms,
  bulkSaveRegistrations,
  deleteProgram,
  deleteRegistration,
  generateShuffledCodeLetters,
  getEditionRegistrationPolicy,
  getEligibleStudentsForProgram,
  getNextAvailableCodeLetter,
  normalizeProgramMaxParticipantsPerTeam,
  resolveFestivalZones,
  resolveTeamEntryCap,
  saveProgram,
  saveRegistration,
  validateTeamRegistration,
} from "../../lib/festivalService.js";
import {
  PROGRAM_PRESET_TEMPLATES,
  buildStudentParticipationIndex,
  filterAndSortAdminPrograms,
} from "../../lib/meladAdminAnalytics.ts";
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
  const {
    activeFestival,
    settings,
    programs,
    categories,
    teams,
    students,
    registrations,
    zonesList,
    catsMap,
    teamsMap,
    refresh,
  } = useAdminFestivalData();

  const [searchParams] = useSearchParams();
  const requestedProgramId = searchParams.get("programId") || "";
  const requestedTeamId = searchParams.get("teamId") || "";
  const regSectionRef = useRef(null);

  const editionPolicy = useMemo(
    () => getEditionRegistrationPolicy(activeFestival),
    [activeFestival],
  );
  const isPrathibothsava = activeFestival === "prathibothsava";

  const [programForm, setProgramForm] = useState(() =>
    makeEmptyProgram(activeFestival, zonesList),
  );
  const [editingProg, setEditingProg] = useState(false);

  // Unified Program Catalog Filters
  const [catSearch, setCatSearch] = useState("");
  const [catCategoryFilter, setCatCategoryFilter] = useState("all");
  const [catStageFilter, setCatStageFilter] = useState("all");
  const [catTypeFilter, setCatTypeFilter] = useState("all");
  const [catStatusFilter, setCatStatusFilter] = useState("all");

  // Quick Program Presets modal
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [presetCatId, setPresetCatId] = useState("");
  const [selectedPresetKeys, setSelectedPresetKeys] = useState(() =>
    PROGRAM_PRESET_TEMPLATES.map((t) => t.name),
  );
  const [presetBusy, setPresetBusy] = useState(false);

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

  const [entrySearch, setEntrySearch] = useState("");
  const [editingCodeRegId, setEditingCodeRegId] = useState("");
  const [editingCodeVal, setEditingCodeVal] = useState("");
  const [savingCode, setSavingCode] = useState(false);

  useEffect(() => {
    setProgramForm(makeEmptyProgram(activeFestival, zonesList));
    setEditingProg(false);
    setSelectedStudentIds([]);
    setStudentSearch("");
    setEntrySearch("");
    setEditingCodeRegId("");
    setEditingCodeVal("");
    setEntryLabel("");
    setStatusMsg("");
    setErrorMsg("");
  }, [activeFestival]);

  // Keep empty untouched program form zone aligned when settings zones load/change
  useEffect(() => {
    if (editingProg || programForm.id || programForm.name || programForm.code) {
      return;
    }
    const activeZones = resolveFestivalZones(zonesList);
    setProgramForm((prev) => ({
      ...prev,
      zoneType: activeZones.includes(prev.zoneType)
        ? prev.zoneType
        : activeZones[1] || activeZones[0] || "Ground",
      eligibleZones: [...activeZones],
    }));
  }, [
    zonesList,
    editingProg,
    programForm.id,
    programForm.name,
    programForm.code,
  ]);

  useEffect(() => {
    if (
      requestedProgramId &&
      programs.some((p) => p.id === requestedProgramId) &&
      selectedProgramId !== requestedProgramId
    ) {
      setSelectedProgramId(requestedProgramId);
      setSelectedStudentIds([]);
      return;
    }
    if (programs.length > 0 && !programs.some((p) => p.id === selectedProgramId)) {
      setSelectedProgramId(programs[0].id);
    } else if (programs.length === 0 && selectedProgramId) {
      setSelectedProgramId("");
    }
  }, [programs, selectedProgramId, requestedProgramId]);

  useEffect(() => {
    if (
      requestedTeamId &&
      teams.some((t) => t.id === requestedTeamId) &&
      regTeamId !== requestedTeamId
    ) {
      setRegTeamId(requestedTeamId);
      setSelectedStudentIds([]);
      return;
    }
    if (teams.length > 0 && !teams.some((t) => t.id === regTeamId)) {
      setRegTeamId(teams[0].id);
    }
  }, [teams, regTeamId, requestedTeamId]);

  useEffect(() => {
    if ((requestedProgramId || requestedTeamId) && regSectionRef.current) {
      regSectionRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [requestedProgramId, requestedTeamId]);

  const filteredPrograms = useMemo(
    () =>
      filterAndSortAdminPrograms(programs, {
        search: catSearch,
        categoryId: catCategoryFilter,
        stageZone: catStageFilter,
        type: catTypeFilter,
        status: catStatusFilter,
      }),
    [
      programs,
      catSearch,
      catCategoryFilter,
      catStageFilter,
      catTypeFilter,
      catStatusFilter,
    ],
  );

  const participationIndex = useMemo(
    () => buildStudentParticipationIndex(registrations, programs),
    [registrations, programs],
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

  const handleCreateFromPresets = async (e) => {
    e.preventDefault();
    if (presetBusy || selectedPresetKeys.length === 0) return;
    const targetCatId = presetCatId || categories[0]?.id || "general";
    const isGenCat = targetCatId === "general";
    const catObj = catsMap.get(targetCatId);
    const zoneLabel = isGenCat
      ? "General"
      : catObj?.zoneType || catObj?.name || zonesList[0] || "Zero";
    const prefix = isGenCat
      ? "G"
      : String(catObj?.code || zoneLabel.slice(0, 2)).toUpperCase();

    setPresetBusy(true);
    setErrorMsg("");
    setStatusMsg("");
    try {
      const chosenTemplates = PROGRAM_PRESET_TEMPLATES.filter((t) =>
        selectedPresetKeys.includes(t.name),
      );
      const startIndex = programs.length + 1;
      const payloads = chosenTemplates.map((tpl, idx) => ({
        name: tpl.name,
        code: `${prefix}-${String(startIndex + idx).padStart(2, "0")}`,
        type: isGenCat ? "general" : tpl.type,
        categoryId: targetCatId,
        categoryName: isGenCat ? "General" : catObj?.name || zoneLabel,
        zoneType: zoneLabel,
        availableZones: zonesList,
        eligibleZones: isGenCat ? [...zonesList] : [],
        stageZone: tpl.stageZone,
        isStageItem: tpl.stageZone === "Stage",
        gender: isPrathibothsava ? "Boys" : "Mixed",
        maxMarks: tpl.maxMarks,
        groupSize: tpl.groupSize,
        maxParticipantsPerTeam: normalizeProgramMaxParticipantsPerTeam(
          tpl.type === "group" ? 1 : 0,
          activeFestival,
        ),
        status: "upcoming",
      }));
      const created = await bulkCreatePrograms(activeFestival, payloads);
      setStatusMsg(
        `Created ${created.length} programs in ${
          isGenCat ? "General" : catObj?.name || zoneLabel
        }.`,
      );
      setPresetsOpen(false);
    } catch (err) {
      setErrorMsg(err?.message || "Failed to create preset programs.");
    } finally {
      setPresetBusy(false);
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
        // Atomic batch registration for Jashne Rabeeh multi-student individual entries
        const runningPool = [...programRegistrations];
        const batchPayloads = chosenStudents.map((stu) => {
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
          runningPool.push(payload);
          return payload;
        });
        await bulkSaveRegistrations(activeFestival, batchPayloads);
        setStatusMsg(
          `Batch registered ${chosenStudents.length} individual entries for ${
            teamsMap.get(regTeamId)?.name || "team"
          }.`,
        );
      }

      setSelectedStudentIds([]);
      setEntryLabel("");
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
      await batchUpdateRegistrationCodes(
        activeFestival,
        programRegistrations.map((reg, idx) => ({
          id: reg.id,
          codeLetter: letters[idx],
        })),
      );
      setStatusMsg(
        `Randomized ${letters.length} collision-free blind code letters (${letters[0]}..).`,
      );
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
        setStatusMsg(
          `Program "${confirmTarget.label}" and its linked entries, marks, schedules, and result were deleted.`,
        );
      } else if (confirmTarget.kind === "registration") {
        await deleteRegistration(activeFestival, confirmTarget.id);
        setStatusMsg(
          `Removed registration "${confirmTarget.label}" and its draft mark entry.`,
        );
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

  const quotaPct =
    selectedProgram && !capInfo.unlimited && capInfo.cap > 0
      ? Math.min(100, Math.round((teamEntryCount / capInfo.cap) * 100))
      : 0;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
          Programs &amp; Participant Entries
        </h2>
        <p className="text-xs text-[var(--color-ink-soft)]">
          Configure competition items, enroll team participants, and assign shuffled blind code letters (A, B, C).
        </p>
      </div>

      <AdminPageGuide
        stepLabel="Step 3 · Programs & Participant Entries"
        summary={editionPolicy.policySummary}
        tips={[
          isPrathibothsava
            ? "Prathibothsava locks every program strictly to 1 entry per team (Boys-only)."
            : "Jashne Rabeeh allows batch registration of multiple eligible students in one click via batch write.",
          "Tap + Quick Program Presets to add standard Qira'at, Azan, Speech, Mappilappattu, and Quiz items in seconds.",
          "Each student card displays their cross-program load so coordinators balance Stage & Off-Stage participation.",
        ]}
        prevTo="/admin/students"
        prevLabel="2. Students"
        nextTo="/admin/schedule"
        nextLabel="4. Stage Schedule"
      />

      <ActionFeedbackBanner
        status={statusMsg}
        error={errorMsg}
        onDismissStatus={() => setStatusMsg("")}
        onDismissError={() => setErrorMsg("")}
        onRetry={refresh}
      />

      {/* Program Builder + Catalog */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <LiquidGlassPanel
          as="form"
          onSubmit={handleSaveProgram}
          className="lg:col-span-4 rounded-2xl p-5 space-y-3.5 self-start lg:sticky lg:top-20"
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
                        : catObj?.zoneType ||
                          zonesList[1] ||
                          zonesList[0] ||
                          "Ground",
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
                Max Marks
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
              Programs Catalog ({filteredPrograms.length}
              {filteredPrograms.length !== programs.length
                ? ` / ${programs.length}`
                : ""}
              )
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setPresetCatId((prev) => prev || categories[0]?.id || "general");
                  setPresetsOpen(true);
                }}
                className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[34px] text-[11px] font-semibold text-[var(--color-sky-700)] hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-3 w-3" />
                <span>Quick Presets</span>
              </button>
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
                <span>4-Up Judge PDF</span>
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
                <span>Call List PDF</span>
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
                <span>Register PDF</span>
              </button>
            </div>
          </div>

          {/* Unified Program Catalog Filter Bar */}
          {programs.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-b border-[var(--color-line)] px-4 py-2.5 bg-[var(--color-surface-muted)]/30">
              <div className="relative flex-1 min-w-[160px]">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-ink-soft)]" />
                <input
                  type="search"
                  value={catSearch}
                  onChange={(e) => setCatSearch(e.target.value)}
                  placeholder="Filter programs by name or code..."
                  className="w-full rounded-lg liquid-glass-input py-1.5 pl-8 pr-3 min-h-[34px] text-xs"
                />
              </div>
              <select
                value={catCategoryFilter}
                onChange={(e) => setCatCategoryFilter(e.target.value)}
                aria-label="Filter catalog by category"
                className="rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[34px] text-xs"
              >
                <option value="all">All Categories</option>
                <option value="general">General</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={catStageFilter}
                onChange={(e) => setCatStageFilter(e.target.value)}
                aria-label="Filter catalog by stage format"
                className="rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[34px] text-xs"
              >
                <option value="all">Stage &amp; Off-Stage</option>
                <option value="Stage">Stage</option>
                <option value="Off Stage">Off Stage</option>
              </select>
              <select
                value={catTypeFilter}
                onChange={(e) => setCatTypeFilter(e.target.value)}
                aria-label="Filter catalog by type"
                className="rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[34px] text-xs"
              >
                <option value="all">All Types</option>
                <option value="individual">Individual</option>
                <option value="group">Group</option>
                <option value="general">General</option>
              </select>
              <select
                value={catStatusFilter}
                onChange={(e) => setCatStatusFilter(e.target.value)}
                aria-label="Filter catalog by status"
                className="rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[34px] text-xs"
              >
                <option value="all">All Statuses</option>
                <option value="upcoming">Upcoming</option>
                <option value="ongoing">Ongoing</option>
                <option value="completed">Completed</option>
                <option value="published">Published</option>
              </select>
            </div>
          )}

          {filteredPrograms.length === 0 ? (
            <EmptyState
              icon={ClipboardCheck}
              title={
                programs.length === 0
                  ? "No programs added yet"
                  : "No programs match your filter"
              }
              description={
                programs.length === 0
                  ? "Add competition events on the left or click Quick Presets above."
                  : "Try resetting one of your catalog filters."
              }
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
                  {filteredPrograms.map((p) => {
                    const pCap = resolveTeamEntryCap(p, activeFestival);
                    const pEntriesCount = registrations.filter(
                      (r) => r.programId === p.id,
                    ).length;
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
                          <div className="flex items-center gap-2">
                            <span>{p.name}</span>
                            {pEntriesCount > 0 && (
                              <span className="font-mono text-[10px] text-[var(--color-ink-soft)] tabular-nums">
                                ({pEntriesCount})
                              </span>
                            )}
                          </div>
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
                            {p.status === "published" && (
                              <option value="published">Published</option>
                            )}
                          </select>
                        </td>
                        <td
                          className="px-4 py-2.5 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1">
                            <Link
                              to={`/admin/schedule?programId=${encodeURIComponent(p.id)}`}
                              title={`Schedule ${p.name}`}
                              aria-label={`Schedule ${p.name}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-ink-soft)] hover:text-[var(--color-sky-700)] hover:bg-[var(--color-surface-muted)]"
                            >
                              <Calendar className="h-3.5 w-3.5" />
                            </Link>
                            <Link
                              to={`/admin/mark-entry?programId=${encodeURIComponent(p.id)}`}
                              title={`Enter Marks for ${p.name}`}
                              aria-label={`Enter marks for ${p.name}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-ink-soft)] hover:text-[var(--color-sky-700)] hover:bg-[var(--color-surface-muted)]"
                            >
                              <Award className="h-3.5 w-3.5" />
                            </Link>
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
      <LiquidGlassPanel
        ref={regSectionRef}
        as="section"
        className="rounded-2xl p-5 sm:p-6 space-y-5 scroll-mt-24"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--color-line)] pb-4">
          <div className="space-y-1.5 min-w-0">
            <h2 className="text-base font-bold flex items-center gap-2">
              <Users className="h-4 w-4 text-[var(--color-sky-700)]" />
              <span>Participant Registration &amp; Blind Code Letters</span>
            </h2>
            <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--color-ink-soft)]">
              {selectedProgram && regTeamId ? (
                <>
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
                  {!capInfo.unlimited && capInfo.cap > 0 && (
                    <div className="h-1.5 w-28 rounded-sm bg-[var(--color-line)] overflow-hidden">
                      <div
                        className="h-full rounded-sm transition-all duration-300"
                        style={{
                          width: `${quotaPct}%`,
                          backgroundColor:
                            teamQuotaBlocked
                              ? "#E11D48"
                              : "var(--color-sky-700)",
                        }}
                      />
                    </div>
                  )}
                </>
              ) : (
                <span>Select a program and team to assign participants.</span>
              )}
            </div>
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
                    ? "Batch Mode: select one or multiple eligible students to assign together"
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
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 p-3 max-h-60 overflow-y-auto">
                {filteredEligibleStudents.map((s) => {
                  const checked = selectedStudentIds.includes(s.id);
                  const disabled = s.alreadyEnrolled || teamQuotaBlocked;
                  const loadInfo = participationIndex.get(s.id);
                  const loadTotal = loadInfo?.totalCount || 0;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => toggleStudentSelection(s)}
                      aria-pressed={checked}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs transition-colors min-h-[46px] ${
                        checked
                          ? "border-[var(--color-sky-700)]/55 bg-[var(--color-sky-700)]/10 text-[var(--color-sky-950)]"
                          : "border-[var(--color-line)] bg-[var(--color-surface-muted)]/40 hover:bg-[var(--color-surface)]"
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
                      <span
                        className={`font-mono text-[10px] font-semibold tabular-nums shrink-0 ${
                          s.alreadyEnrolled
                            ? "text-[#16A34A]"
                            : loadTotal > 0
                              ? "text-[var(--color-sky-700)]"
                              : "text-[var(--color-ink-soft)]"
                        }`}
                      >
                        {s.alreadyEnrolled
                          ? "Enrolled"
                          : loadTotal > 0
                            ? `${loadTotal} item${loadTotal === 1 ? "" : "s"}`
                            : "Free"}
                      </span>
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
                  ? `Prathibothsava limit reached: ${
                      teamsMap.get(regTeamId)?.name || "This team"
                    } already registered its 1 allowed entry for ${selectedProgram?.name}.`
                  : `Team quota reached (${teamEntryCount}/${capInfo.cap}).`
                : registrationCheck.errors[0]}
            </p>
          )}
        </form>

        <div className="space-y-3 border-t border-[var(--color-line)] pt-4">
          {programRegistrations.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-xs text-[var(--color-ink-soft)] tabular-nums">
                {programRegistrations.length} registered{" "}
                {programRegistrations.length === 1 ? "entry" : "entries"} · Click any Code Letter to adjust manually
              </p>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-ink-soft)]" />
                <input
                  type="search"
                  value={entrySearch}
                  onChange={(e) => setEntrySearch(e.target.value)}
                  placeholder="Filter entries, chest, code..."
                  aria-label="Filter registered entries"
                  className="w-full rounded-lg liquid-glass-input pl-8 pr-3 py-1.5 min-h-[36px] text-xs"
                />
              </div>
            </div>
          )}

          <div className="overflow-x-auto">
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
                {programRegistrations
                  .filter((reg) => {
                    const q = entrySearch.trim().toLowerCase();
                    if (!q) return true;
                    const teamName = String(
                      teamsMap.get(reg.teamId)?.name || reg.teamId || "",
                    ).toLowerCase();
                    return (
                      String(reg.codeLetter || "").toLowerCase().includes(q) ||
                      String(reg.entryLabel || "").toLowerCase().includes(q) ||
                      (reg.studentNames || []).join(" ").toLowerCase().includes(q) ||
                      (reg.chestNumbers || []).join(" ").toLowerCase().includes(q) ||
                      teamName.includes(q)
                    );
                  })
                  .map((reg) => {
                    const isEditingCode = editingCodeRegId === reg.id;
                    return (
                      <tr
                        key={reg.id}
                        className="hover:bg-[var(--color-surface-muted)]/60 transition-colors"
                      >
                        <td className="px-4 py-2.5 font-mono text-xs font-bold text-[var(--color-gold-700)]">
                          {isEditingCode ? (
                            <div className="inline-flex items-center gap-1">
                              <input
                                value={editingCodeVal}
                                maxLength={8}
                                onChange={(e) =>
                                  setEditingCodeVal(e.target.value.toUpperCase())
                                }
                                onKeyDown={async (e) => {
                                  if (e.key === "Escape") {
                                    setEditingCodeRegId("");
                                    setEditingCodeVal("");
                                  } else if (e.key === "Enter") {
                                    e.preventDefault();
                                    const clean = editingCodeVal.trim().toUpperCase();
                                    if (!clean) {
                                      setErrorMsg("Code letter cannot be empty.");
                                      return;
                                    }
                                    const dup = programRegistrations.find(
                                      (other) =>
                                        other.id !== reg.id &&
                                        String(other.codeLetter || "").toUpperCase() === clean,
                                    );
                                    if (dup) {
                                      setErrorMsg(
                                        `Code "${clean}" is already used by ${
                                          dup.entryLabel ||
                                          (dup.studentNames || []).join(", ") ||
                                          "another entry"
                                        }.`,
                                      );
                                      return;
                                    }
                                    setSavingCode(true);
                                    setErrorMsg("");
                                    try {
                                      await batchUpdateRegistrationCodes(activeFestival, [
                                        { id: reg.id, codeLetter: clean },
                                      ]);
                                      setEditingCodeRegId("");
                                      setEditingCodeVal("");
                                      setStatusMsg(`Updated code letter to ${clean}.`);
                                    } catch (err) {
                                      setErrorMsg(
                                        err?.message || "Failed to update code letter.",
                                      );
                                    } finally {
                                      setSavingCode(false);
                                    }
                                  }
                                }}
                                aria-label="Edit code letter"
                                autoFocus
                                className="w-16 rounded-md liquid-glass-input px-2 py-1 text-xs font-mono uppercase"
                              />
                              <button
                                type="button"
                                disabled={savingCode}
                                onClick={async () => {
                                  const clean = editingCodeVal.trim().toUpperCase();
                                  if (!clean) {
                                    setErrorMsg("Code letter cannot be empty.");
                                    return;
                                  }
                                  const dup = programRegistrations.find(
                                    (other) =>
                                      other.id !== reg.id &&
                                      String(other.codeLetter || "").toUpperCase() === clean,
                                  );
                                  if (dup) {
                                    setErrorMsg(
                                      `Code "${clean}" is already used by ${
                                        dup.entryLabel ||
                                        (dup.studentNames || []).join(", ") ||
                                        "another entry"
                                      }.`,
                                    );
                                    return;
                                  }
                                  setSavingCode(true);
                                  setErrorMsg("");
                                  try {
                                    await batchUpdateRegistrationCodes(activeFestival, [
                                      { id: reg.id, codeLetter: clean },
                                    ]);
                                    setEditingCodeRegId("");
                                    setEditingCodeVal("");
                                    setStatusMsg(`Updated code letter to ${clean}.`);
                                  } catch (err) {
                                    setErrorMsg(
                                      err?.message || "Failed to update code letter.",
                                    );
                                  } finally {
                                    setSavingCode(false);
                                  }
                                }}
                                aria-label="Save code letter"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md liquid-glass-pill-active"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={savingCode}
                                onClick={() => {
                                  setEditingCodeRegId("");
                                  setEditingCodeVal("");
                                }}
                                aria-label="Cancel code edit"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md liquid-glass-input"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCodeRegId(reg.id);
                                setEditingCodeVal(reg.codeLetter || "");
                              }}
                              title="Click to edit code letter"
                              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 hover:bg-[var(--color-surface-muted)]"
                            >
                              <span>{reg.codeLetter || "—"}</span>
                              <Pencil className="h-3 w-3 opacity-60" />
                            </button>
                          )}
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
                    );
                  })}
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
        </div>
      </LiquidGlassPanel>

      {/* Quick Program Presets Modal */}
      {presetsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Quick Program Presets"
          onClick={(e) => {
            if (e.target === e.currentTarget && !presetBusy) {
              setPresetsOpen(false);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto"
        >
          <form
            onSubmit={handleCreateFromPresets}
            className="liquid-glass animate-surface-in w-full max-w-xl rounded-2xl p-6 space-y-4 text-[var(--color-ink)] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--color-line)] pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[var(--color-sky-950)]">
                  Quick Program Presets
                </h3>
                <p className="mt-0.5 text-xs text-[var(--color-ink-soft)]">
                  Batch-add standard Madrasa / Cultural fest events for a Zone or General open category.
                </p>
              </div>
              <button
                type="button"
                disabled={presetBusy}
                onClick={() => setPresetsOpen(false)}
                aria-label="Close Presets modal"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Target Zone / Category
              </label>
              <select
                value={presetCatId || categories[0]?.id || "general"}
                onChange={(e) => setPresetCatId(e.target.value)}
                className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[38px] text-xs font-semibold"
              >
                <option value="general">General (Open Across Zones)</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.classes || "All Classes"})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto">
              {PROGRAM_PRESET_TEMPLATES.map((tpl) => {
                const checked = selectedPresetKeys.includes(tpl.name);
                return (
                  <label
                    key={tpl.name}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs cursor-pointer transition-colors ${
                      checked
                        ? "border-[var(--color-sky-700)]/55 bg-[var(--color-sky-700)]/10"
                        : "border-[var(--color-line)] bg-[var(--color-surface-muted)]/40"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setSelectedPresetKeys((prev) =>
                            e.target.checked
                              ? Array.from(new Set([...prev, tpl.name]))
                              : prev.filter((k) => k !== tpl.name),
                          )
                        }
                        className="h-4 w-4 rounded border-[var(--color-line)] accent-[var(--color-sky-700)]"
                      />
                      <span className="font-semibold truncate">{tpl.name}</span>
                    </span>
                    <span className="font-mono text-[10px] text-[var(--color-ink-soft)] shrink-0">
                      {tpl.stageZone} · {tpl.type}
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 pt-2">
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedPresetKeys(
                      PROGRAM_PRESET_TEMPLATES.map((t) => t.name),
                    )
                  }
                  className="font-semibold text-[var(--color-sky-700)] hover:underline"
                >
                  Select All
                </button>
                <span className="text-[var(--color-line)]">·</span>
                <button
                  type="button"
                  onClick={() => setSelectedPresetKeys([])}
                  className="font-semibold text-[var(--color-ink-soft)] hover:underline"
                >
                  Clear
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={presetBusy}
                  onClick={() => setPresetsOpen(false)}
                  className="rounded-lg liquid-glass-input px-4 py-2 min-h-[38px] text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={presetBusy || selectedPresetKeys.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-pill-active px-4 py-2 min-h-[38px] text-xs font-semibold hover:brightness-105 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>
                    {presetBusy
                      ? "Adding..."
                      : `Create ${selectedPresetKeys.length} Programs`}
                  </span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmTarget)}
        title={
          confirmTarget?.kind === "program"
            ? `Delete Program "${confirmTarget?.label || ""}"?`
            : `Remove Registration "${confirmTarget?.label || ""}"?`
        }
        message={
          confirmTarget?.kind === "program"
            ? "Deletes this program AND cascades cleanup to its registrations, mark entries, schedule slots, and result record."
            : "Removes this participant entry, its blind code letter, and any draft mark entry."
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
