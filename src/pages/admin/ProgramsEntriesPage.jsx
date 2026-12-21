import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  Lock,
  Pencil,
  Plus,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
  Unlock,
  Users,
  X,
} from "lucide-react";
import { LiquidGlassPanel } from "../../components/LiquidGlass.jsx";
import {
  ActionFeedbackBanner,
  ConfirmModal,
  EmptyState,
} from "../../components/UiPrimitives.jsx";
import { useAdminFestivalData } from "../../lib/adminDataContext.jsx";
import {
  DEFAULT_PROGRAM_START_NUMBER,
  STAGE_ZONES,
  batchUpdateRegistrationCodes,
  bulkCreatePrograms,
  bulkSaveRegistrations,
  deleteProgram,
  deleteRegistration,
  formatProgramNumber,
  generateShuffledCodeLetters,
  getEditionRegistrationPolicy,
  getEligibleStudentsForProgram,
  getNextAvailableCodeLetter,
  getNextProgramNumber,
  normalizeProgramMaxParticipantsPerTeam,
  normalizeProgramNumberInput,
  renumberFestivalPrograms,
  resolveFestivalZones,
  resolveTeamEntryCap,
  saveProgram,
  saveRegistration,
  updateRegistrationGreenRoomStatus,
  validateTeamRegistration,
} from "../../lib/festivalService.js";
import {
  PROGRAM_PRESET_TEMPLATES,
  buildGroupClonePresets,
  buildStudentParticipationBreakdownIndex,
  buildStudentParticipationIndex,
  evaluateStudentParticipationLimit,
  extractUniqueStudentClasses,
  filterAndSortAdminPrograms,
  filterEntriesDeskStudents,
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

const GREEN_ROOM_OPTIONS = [
  { value: "registered", label: "Registered", activeClass: "liquid-glass-pill-active" },
  {
    value: "reported",
    label: "Reported",
    activeClass: "bg-emerald-600 text-white border-emerald-600",
  },
  {
    value: "absent",
    label: "Absent",
    activeClass: "bg-rose-600 text-white border-rose-600",
  },
];

export default function ProgramsEntriesPage() {
  const {
    activeFestival,
    settings,
    programs,
    categories,
    teams,
    students,
    registrations,
    results,
    zonesList,
    catsMap,
    teamsMap,
    refresh,
  } = useAdminFestivalData();

  const [searchParams, setSearchParams] = useSearchParams();
  const requestedView = searchParams.get("view") || "";
  const requestedProgramId = searchParams.get("programId") || "";
  const requestedTeamId = searchParams.get("teamId") || "";
  const requestedCategoryId = searchParams.get("categoryId") || "";
  const requestedSearch = searchParams.get("q") || "";

  const editionPolicy = useMemo(
    () => getEditionRegistrationPolicy(activeFestival),
    [activeFestival],
  );
  const isPrathibothsava = activeFestival === "prathibothsava";

  const [viewMode, setViewMode] = useState(() =>
    requestedView === "participants" || requestedProgramId || requestedTeamId
      ? "entries"
      : "catalog",
  );
  const [programModalOpen, setProgramModalOpen] = useState(false);
  const [programForm, setProgramForm] = useState(() =>
    makeEmptyProgram(activeFestival, zonesList),
  );
  const [editingProg, setEditingProg] = useState(false);

  // Unified Program Catalog Filters
  const [catSearch, setCatSearch] = useState(() => requestedSearch);
  const [catCategoryFilter, setCatCategoryFilter] = useState(
    () => requestedCategoryId || "all",
  );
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

  // Number-only sequential renumbering control
  const [renumberStart, setRenumberStart] = useState(
    String(DEFAULT_PROGRAM_START_NUMBER),
  );
  const [renumberBusy, setRenumberBusy] = useState(false);

  const resultsByProgramId = useMemo(
    () => new Map((results || []).map((r) => [r.programId || r.id, r])),
    [results],
  );

  const [selectedProgramId, setSelectedProgramId] = useState("");
  const [regTeamId, setRegTeamId] = useState("");
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [studentSearch, setStudentSearch] = useState("");
  const [studentAvailFilter, setStudentAvailFilter] = useState("all");
  const [studentClassFilter, setStudentClassFilter] = useState("all");
  const [selectedCloneGroupId, setSelectedCloneGroupId] = useState("");
  const [entryLabel, setEntryLabel] = useState("");
  const [submittingReg, setSubmittingReg] = useState(false);
  const [greenRoomBusyId, setGreenRoomBusyId] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const [entrySearch, setEntrySearch] = useState("");
  const [editingCodeRegId, setEditingCodeRegId] = useState("");
  const [editingCodeVal, setEditingCodeVal] = useState("");
  const [savingCode, setSavingCode] = useState(false);
  const [editingRegId, setEditingRegId] = useState("");
  const [editingRegLabel, setEditingRegLabel] = useState("");
  const [editingRegSaving, setEditingRegSaving] = useState(false);
  const [overrideLimits, setOverrideLimits] = useState(false);

  useEffect(() => {
    setProgramForm(makeEmptyProgram(activeFestival, zonesList));
    setEditingProg(false);
    setProgramModalOpen(false);
    setSelectedStudentIds([]);
    setStudentSearch("");
    setStudentAvailFilter("all");
    setStudentClassFilter("all");
    setSelectedCloneGroupId("");
    setEntrySearch("");
    setEditingCodeRegId("");
    setEditingCodeVal("");
    setEditingRegId("");
    setEditingRegLabel("");
    setEntryLabel("");
    setOverrideLimits(false);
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
    if (requestedCategoryId) {
      setCatCategoryFilter(requestedCategoryId);
    }
    if (requestedSearch) {
      setCatSearch(requestedSearch);
    }
  }, [requestedCategoryId, requestedSearch]);

  useEffect(() => {
    if (
      requestedProgramId &&
      programs.some((p) => p.id === requestedProgramId)
    ) {
      setSelectedProgramId(requestedProgramId);
      setViewMode("entries");
      setSelectedStudentIds([]);
      return;
    }
    if (requestedView === "participants") {
      setViewMode("entries");
    }
    if (programs.length > 0 && !programs.some((p) => p.id === selectedProgramId)) {
      setSelectedProgramId(programs[0].id);
    } else if (programs.length === 0 && selectedProgramId) {
      setSelectedProgramId("");
    }
  }, [programs, selectedProgramId, requestedProgramId, requestedView]);

  useEffect(() => {
    if (
      requestedTeamId &&
      teams.some((t) => t.id === requestedTeamId)
    ) {
      setRegTeamId(requestedTeamId);
      setSelectedStudentIds([]);
      return;
    }
    if (teams.length > 0 && !teams.some((t) => t.id === regTeamId)) {
      setRegTeamId(teams[0].id);
    }
  }, [teams, regTeamId, requestedTeamId]);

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

  const stepperPrograms =
    filteredPrograms.some((p) => p.id === selectedProgramId)
      ? filteredPrograms
      : programs;
  const activeStepIndex = stepperPrograms.findIndex(
    (p) => p.id === selectedProgramId,
  );
  const prevProgram =
    activeStepIndex > 0 ? stepperPrograms[activeStepIndex - 1] : null;
  const nextProgram =
    activeStepIndex >= 0 && activeStepIndex < stepperPrograms.length - 1
      ? stepperPrograms[activeStepIndex + 1]
      : null;

  const participationIndex = useMemo(
    () => buildStudentParticipationIndex(registrations, programs),
    [registrations, programs],
  );

  const participationBreakdownIndex = useMemo(
    () => buildStudentParticipationBreakdownIndex(registrations, programs),
    [registrations, programs],
  );

  const entriesByProgramId = useMemo(() => {
    const map = new Map();
    registrations.forEach((r) => {
      map.set(r.programId, (map.get(r.programId) || 0) + 1);
    });
    return map;
  }, [registrations]);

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

  const greenRoomCounts = useMemo(() => {
    let registered = 0;
    let reported = 0;
    let absent = 0;
    programRegistrations.forEach((r) => {
      if (r.greenRoomStatus === "reported") reported += 1;
      else if (r.greenRoomStatus === "absent") absent += 1;
      else registered += 1;
    });
    return { registered, reported, absent };
  }, [programRegistrations]);

  const capInfo = useMemo(
    () => resolveTeamEntryCap(selectedProgram, activeFestival),
    [selectedProgram, activeFestival],
  );

  const teamEntryCountsMap = useMemo(() => {
    const counts = new Map();
    programRegistrations.forEach((r) => {
      counts.set(r.teamId, (counts.get(r.teamId) || 0) + 1);
    });
    return counts;
  }, [programRegistrations]);

  const teamEntryCount = teamEntryCountsMap.get(regTeamId) || 0;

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

  const eligibleClassOptions = useMemo(
    () => extractUniqueStudentClasses(eligibleStudents),
    [eligibleStudents],
  );

  const filteredEligibleStudents = useMemo(
    () =>
      filterEntriesDeskStudents(eligibleStudents, selectedStudentIds, {
        availability: studentAvailFilter,
        className: studentClassFilter,
        search: studentSearch,
      }),
    [
      eligibleStudents,
      selectedStudentIds,
      studentAvailFilter,
      studentClassFilter,
      studentSearch,
    ],
  );

  const groupClonePresets = useMemo(
    () =>
      buildGroupClonePresets(
        registrations,
        programs,
        regTeamId,
        selectedProgramId,
      ),
    [registrations, programs, regTeamId, selectedProgramId],
  );

  const allowMultiStudentBatch =
    selectedProgram &&
    selectedProgram.type !== "group" &&
    !capInfo.locked &&
    (capInfo.unlimited || capInfo.cap - teamEntryCount > 1);

  const isGroupProgram = selectedProgram?.type === "group";
  const allowMultiCheck = isGroupProgram || allowMultiStudentBatch;

  const studentLimitMap = useMemo(() => {
    const map = new Map();
    const progCategory = selectedProgram
      ? catsMap.get(selectedProgram.categoryId) || null
      : null;
    eligibleStudents.forEach((s) => {
      const cat = progCategory || catsMap.get(s.categoryId) || null;
      map.set(
        s.id,
        evaluateStudentParticipationLimit({
          student: s,
          program: selectedProgram,
          breakdown: participationBreakdownIndex.get(s.id),
          participationLimits: settings?.participationLimits,
          category: cat,
        }),
      );
    });
    return map;
  }, [
    eligibleStudents,
    selectedProgram,
    catsMap,
    participationBreakdownIndex,
    settings?.participationLimits,
  ]);

  const registrationCheck = useMemo(() => {
    const base = validateTeamRegistration({
      festivalId: activeFestival,
      program: selectedProgram,
      existingRegistrations: programRegistrations,
      teamId: regTeamId,
      selectedStudentIds,
      students,
      categoriesMap: catsMap,
      batchIndividualEntries:
        !isGroupProgram && selectedStudentIds.length > 1,
    });
    if (overrideLimits || selectedStudentIds.length === 0) return base;

    const limitErrors = [];
    selectedStudentIds.forEach((sid) => {
      const limitInfo = studentLimitMap.get(sid);
      if (limitInfo?.blocked && limitInfo.reason) {
        limitErrors.push(limitInfo.reason);
      }
    });
    if (limitErrors.length === 0) return base;
    return {
      ok: false,
      errors: [...(base.errors || []), ...limitErrors],
    };
  }, [
    activeFestival,
    selectedProgram,
    programRegistrations,
    regTeamId,
    selectedStudentIds,
    students,
    catsMap,
    isGroupProgram,
    overrideLimits,
    studentLimitMap,
  ]);

  const openAddProgramModal = () => {
    const startNum =
      Number(normalizeProgramNumberInput(renumberStart)) ||
      DEFAULT_PROGRAM_START_NUMBER;
    setProgramForm({
      ...makeEmptyProgram(activeFestival, zonesList),
      code: getNextProgramNumber(programs, startNum),
    });
    setEditingProg(false);
    setProgramModalOpen(true);
  };

  const openEditProgramModal = (p) => {
    setProgramForm({
      ...makeEmptyProgram(activeFestival, zonesList),
      ...p,
      maxMarks: Number(p.maxMarks || 100),
      maxParticipantsPerTeam: normalizeProgramMaxParticipantsPerTeam(
        p.maxParticipantsPerTeam,
        activeFestival,
      ),
      eligibleZones:
        Array.isArray(p.eligibleZones) && p.eligibleZones.length > 0
          ? p.eligibleZones
          : [...zonesList],
      stageZone:
        p.stageZone || (p.isStageItem === false ? "Off Stage" : "Stage"),
      zoneType: p.zoneType || zonesList[1] || zonesList[0] || "Ground",
    });
    setEditingProg(true);
    setProgramModalOpen(true);
  };

  const openEntriesWorkspace = (programId, nextTeamId = "") => {
    setSelectedProgramId(programId);
    if (nextTeamId) {
      setRegTeamId(nextTeamId);
    }
    setSelectedStudentIds([]);
    setStudentSearch("");
    setStudentAvailFilter("all");
    setStudentClassFilter("all");
    setSelectedCloneGroupId("");
    setEditingRegId("");
    setEditingRegLabel("");
    setEntrySearch("");
    setViewMode("entries");
    const nextParams = new URLSearchParams();
    nextParams.set("view", "participants");
    if (programId) nextParams.set("programId", programId);
    if (nextTeamId || regTeamId) {
      nextParams.set("teamId", nextTeamId || regTeamId);
    }
    setSearchParams(nextParams, { replace: true });
  };

  const closeEntriesWorkspace = () => {
    setViewMode("catalog");
    const nextParams = new URLSearchParams();
    if (catCategoryFilter && catCategoryFilter !== "all") {
      nextParams.set("categoryId", catCategoryFilter);
    }
    if (catSearch.trim()) {
      nextParams.set("q", catSearch.trim());
    }
    setSearchParams(nextParams, { replace: true });
  };

  const toggleStudentSelection = (student) => {
    if (student.alreadyEnrolled) return;
    const limitInfo = studentLimitMap.get(student.id);
    if (limitInfo?.blocked && !overrideLimits) return;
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
      .filter(
        (s) =>
          !s.alreadyEnrolled &&
          (overrideLimits || !studentLimitMap.get(s.id)?.blocked),
      )
      .map((s) => s.id);
    if (!capInfo.unlimited && !isGroupProgram) {
      const remaining = Math.max(0, capInfo.cap - teamEntryCount);
      setSelectedStudentIds(available.slice(0, remaining));
      return;
    }
    setSelectedStudentIds(available);
  };

  const handleApplyClonePreset = (presetId) => {
    setSelectedCloneGroupId(presetId);
    if (!presetId) return;
    const preset = groupClonePresets.find((g) => g.id === presetId);
    if (!preset) return;
    const eligibleMap = new Map(eligibleStudents.map((s) => [s.id, s]));
    const pickedIds = [];
    let skippedCount = 0;

    preset.studentIds.forEach((sid) => {
      const match = eligibleMap.get(sid);
      const limitInfo = studentLimitMap.get(sid);
      if (
        match &&
        !match.alreadyEnrolled &&
        (overrideLimits || !limitInfo?.blocked)
      ) {
        pickedIds.push(sid);
      } else {
        skippedCount += 1;
      }
    });

    const maxGroup =
      selectedProgram?.groupSize > 1 ? Number(selectedProgram.groupSize) : 0;
    const finalIds = maxGroup > 0 ? pickedIds.slice(0, maxGroup) : pickedIds;
    setSelectedStudentIds(finalIds);
    setEntryLabel(preset.label);
    setStatusMsg(
      skippedCount > 0 || finalIds.length < pickedIds.length
        ? `Cloned ${finalIds.length} eligible member(s) from "${preset.label}" (skipped ineligible/enrolled or excess members).`
        : `Loaded ${finalIds.length} members from "${preset.label}". Review and click Register Entry.`,
    );
  };

  const handleSaveEditedRegLabel = async (reg) => {
    if (editingRegSaving) return;
    const cleanLabel =
      editingRegLabel.trim() || (reg.studentNames || []).join(", ");
    setEditingRegSaving(true);
    setErrorMsg("");
    try {
      await saveRegistration(
        activeFestival,
        reg.id,
        { ...reg, entryLabel: cleanLabel },
        false,
      );
      setEditingRegId("");
      setEditingRegLabel("");
      setStatusMsg(`Updated entry label to "${cleanLabel}".`);
    } catch (err) {
      setErrorMsg(err?.message || "Could not update entry label.");
    } finally {
      setEditingRegSaving(false);
    }
  };

  const handleRemoveMemberFromReg = async (reg, removeStudentId) => {
    if (editingRegSaving) return;
    const ids = Array.isArray(reg.studentIds) ? reg.studentIds : [];
    if (ids.length <= 1) {
      setErrorMsg("At least one participant must stay in an entry. Use Delete to remove the entry.");
      return;
    }
    const idx = ids.indexOf(removeStudentId);
    if (idx === -1) return;
    const nextIds = ids.filter((_, i) => i !== idx);
    const nextNames = (reg.studentNames || []).filter((_, i) => i !== idx);
    const nextChests = (reg.chestNumbers || []).filter((_, i) => i !== idx);
    setEditingRegSaving(true);
    setErrorMsg("");
    try {
      await saveRegistration(
        activeFestival,
        reg.id,
        {
          ...reg,
          studentIds: nextIds,
          studentNames: nextNames,
          chestNumbers: nextChests,
        },
        false,
      );
      setStatusMsg("Removed member from squad entry.");
    } catch (err) {
      setErrorMsg(err?.message || "Could not update squad members.");
    } finally {
      setEditingRegSaving(false);
    }
  };

  const handleAppendSelectedToReg = async (reg) => {
    if (editingRegSaving || selectedStudentIds.length === 0) return;
    const studentLookup = new Map(students.map((s) => [s.id, s]));
    const existingIds = new Set(reg.studentIds || []);
    const additions = selectedStudentIds
      .map((id) => studentLookup.get(id))
      .filter((s) => s && s.teamId === reg.teamId && !existingIds.has(s.id));

    if (additions.length === 0) {
      setErrorMsg(
        `Check eligible students from ${teamsMap.get(reg.teamId)?.name || "this team"} above to add them to this squad.`,
      );
      return;
    }
    const maxGroup =
      selectedProgram?.groupSize > 1 ? Number(selectedProgram.groupSize) : 0;
    const nextIds = [
      ...(reg.studentIds || []),
      ...additions.map((s) => s.id),
    ];
    if (maxGroup > 0 && nextIds.length > maxGroup) {
      setErrorMsg(`Squad size limit is ${maxGroup} members for this program.`);
      return;
    }

    setEditingRegSaving(true);
    setErrorMsg("");
    try {
      await saveRegistration(
        activeFestival,
        reg.id,
        {
          ...reg,
          studentIds: nextIds,
          studentNames: [
            ...(reg.studentNames || []),
            ...additions.map((s) => s.name),
          ],
          chestNumbers: [
            ...(reg.chestNumbers || []),
            ...additions.map((s) => s.chestNo),
          ],
        },
        false,
      );
      setSelectedStudentIds([]);
      setStatusMsg(
        `Added ${additions.length} member${additions.length === 1 ? "" : "s"} to "${
          reg.entryLabel || "squad"
        }".`,
      );
    } catch (err) {
      setErrorMsg(err?.message || "Failed to add members to squad.");
    } finally {
      setEditingRegSaving(false);
    }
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
      setProgramModalOpen(false);
      setSelectedProgramId(id);
      setStatusMsg(editingProg ? "Program updated." : "Program added to catalog.");
    } catch (err) {
      setErrorMsg(err?.message || "Failed to save program.");
    }
  };

  const handleRenumberPrograms = async () => {
    if (renumberBusy || programs.length === 0) return;
    const startNum =
      Number(normalizeProgramNumberInput(renumberStart)) ||
      DEFAULT_PROGRAM_START_NUMBER;
    setRenumberBusy(true);
    setErrorMsg("");
    setStatusMsg("");
    try {
      const updatedCount = await renumberFestivalPrograms(
        activeFestival,
        programs,
        startNum,
      );
      setRenumberStart(String(startNum));
      setStatusMsg(
        updatedCount > 0
          ? `Renumbered ${updatedCount} programs sequentially starting at #${startNum} and synced linked results.`
          : `Programs are already numbered sequentially from #${startNum}.`,
      );
    } catch (err) {
      setErrorMsg(err?.message || "Failed to renumber programs.");
    } finally {
      setRenumberBusy(false);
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

    setPresetBusy(true);
    setErrorMsg("");
    setStatusMsg("");
    try {
      const chosenTemplates = PROGRAM_PRESET_TEMPLATES.filter((t) =>
        selectedPresetKeys.includes(t.name),
      );
      const payloads = chosenTemplates.map((tpl) => ({
        name: tpl.name,
        code: "",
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
      const createdCount = await bulkCreatePrograms(activeFestival, payloads);
      setStatusMsg(
        `Created ${createdCount} programs in ${
          isGenCat ? "General" : catObj?.name || zoneLabel
        } with sequential numbers.`,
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
            greenRoomStatus: "registered",
          },
          true,
        );
        setStatusMsg(
          `Registered ${chosenStudents.map((s) => s.name).join(", ")} (Code ${nextLetter}).`,
        );
      } else {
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
            greenRoomStatus: "registered",
          };
          runningPool.push(payload);
          return payload;
        });
        await bulkSaveRegistrations(activeFestival, batchPayloads);
        setStatusMsg(
          `Batch registered ${chosenStudents.length} entries for ${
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

  const handleGreenRoomChange = async (regId, nextStatus) => {
    if (greenRoomBusyId) return;
    setGreenRoomBusyId(regId);
    setErrorMsg("");
    try {
      await updateRegistrationGreenRoomStatus(activeFestival, regId, nextStatus);
    } catch (err) {
      setErrorMsg(err?.message || "Could not update Green Room check-in.");
    } finally {
      setGreenRoomBusyId("");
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
          setProgramModalOpen(false);
        }
        setStatusMsg(
          `Program "${confirmTarget.label}" and linked entries/marks/schedules deleted.`,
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
    <div className="space-y-4">
      <ActionFeedbackBanner
        status={statusMsg}
        error={errorMsg}
        onDismissStatus={() => setStatusMsg("")}
        onDismissError={() => setErrorMsg("")}
        onRetry={refresh}
      />

      {/* MODE 1: FULL-WIDTH PROGRAMS CATALOG */}
      {viewMode === "catalog" && (
        <LiquidGlassPanel className="rounded-2xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-line)] px-5 py-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--color-sky-950)]">
                Programs Catalog ({filteredPrograms.length}
                {filteredPrograms.length !== programs.length
                  ? ` / ${programs.length}`
                  : ""}
                )
              </h2>
              <p className="text-xs text-[var(--color-ink-soft)]">
                Configure competitions or click Manage Entries on any row for Participant Registration &amp; Green Room Check-in.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openAddProgramModal}
                className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-pill-active px-3.5 py-2 min-h-[36px] text-xs font-semibold hover:brightness-105 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Program</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPresetCatId((prev) => prev || categories[0]?.id || "general");
                  setPresetsOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-2 min-h-[36px] text-xs font-semibold text-[var(--color-sky-700)] hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Quick Presets</span>
              </button>
              {programs.length > 0 && (
                <div className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-2 py-1 min-h-[36px] shrink-0">
                  <label
                    htmlFor="program-renumber-start"
                    className="text-[11px] font-semibold text-[var(--color-ink-soft)] whitespace-nowrap"
                  >
                    No. from
                  </label>
                  <input
                    id="program-renumber-start"
                    type="number"
                    min={1}
                    max={99999}
                    value={renumberStart}
                    onChange={(e) =>
                      setRenumberStart(e.target.value.replace(/\D+/g, "").slice(0, 5))
                    }
                    className="w-16 rounded-md bg-transparent px-1.5 py-0.5 font-mono text-xs font-bold tabular-nums text-[var(--color-ink)] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={renumberBusy}
                    onClick={handleRenumberPrograms}
                    className="rounded-md px-2 py-1 text-[11px] font-semibold text-[var(--color-sky-700)] hover:bg-[var(--color-surface-muted)] disabled:opacity-50 whitespace-nowrap"
                  >
                    {renumberBusy ? "Syncing..." : "Renumber"}
                  </button>
                </div>
              )}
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
                className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-2.5 py-2 min-h-[36px] text-[11px] font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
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
                className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-2.5 py-2 min-h-[36px] text-[11px] font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Call List</span>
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
                className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-2.5 py-2 min-h-[36px] text-[11px] font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Register PDF</span>
              </button>
            </div>
          </div>

          {programs.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-b border-[var(--color-line)] px-4 py-2.5 bg-[var(--color-surface-muted)]/30">
              <div className="relative flex-1 min-w-[180px]">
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
                  ? "Add a competition event or load Quick Program Presets above."
                  : "Try resetting one of your catalog filters."
              }
              actionLabel={programs.length === 0 ? "Add First Program" : ""}
              onAction={programs.length === 0 ? openAddProgramModal : undefined}
            />
          ) : (
            <div className="overflow-x-auto max-h-[640px]">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--color-line)] text-xs text-[var(--color-ink-soft)] sticky top-0 bg-[var(--color-surface)]/95 z-10">
                  <tr>
                    <th className="px-3.5 py-2.5 w-12">Sl.</th>
                    <th className="px-3.5 py-2.5 w-20">No.</th>
                    <th className="px-4 py-2.5">Program</th>
                    <th className="px-4 py-2.5">Category &amp; Stage</th>
                    <th className="px-4 py-2.5">Type &amp; Rules</th>
                    <th className="px-4 py-2.5">Participants</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-line)]">
                  {filteredPrograms.map((p, idx) => {
                    const pCap = resolveTeamEntryCap(p, activeFestival);
                    const pEntriesCount = entriesByProgramId.get(p.id) || 0;
                    const linkedResult = resultsByProgramId.get(p.id);
                    return (
                      <tr
                        key={p.id}
                        className="hover:bg-[var(--color-surface-muted)]/60 transition-colors"
                      >
                        <td className="px-3.5 py-2.5 font-mono text-xs text-[var(--color-ink-soft)] tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <button
                            type="button"
                            onClick={() => openEntriesWorkspace(p.id)}
                            title={`Open participants for ${p.name}`}
                            className="font-mono text-xs font-bold tabular-nums text-[var(--color-sky-700)] hover:underline"
                          >
                            {formatProgramNumber(p.code) || "—"}
                          </button>
                        </td>
                        <td className="px-4 py-2.5 font-medium">
                          <button
                            type="button"
                            onClick={() => openEntriesWorkspace(p.id)}
                            className="text-left font-semibold text-[var(--color-ink)] hover:text-[var(--color-sky-700)] transition-colors"
                          >
                            {p.name}
                          </button>
                          {p.type === "general" &&
                            Array.isArray(p.eligibleZones) &&
                            p.eligibleZones.length > 0 && (
                              <div className="text-[11px] text-[var(--color-ink-soft)]">
                                Zones: {p.eligibleZones.join(", ")}
                              </div>
                            )}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-[var(--color-ink-soft)]">
                          {p.categoryId && p.categoryId !== "general" ? (
                            <Link
                              to={`/admin/teams?categoryId=${encodeURIComponent(p.categoryId)}`}
                              className="font-medium hover:text-[var(--color-sky-700)] hover:underline"
                            >
                              {p.categoryName || "Category"}
                            </Link>
                          ) : (
                            <span>{p.categoryName || "General"}</span>
                          )}
                          <span> · </span>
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
                        <td className="px-4 py-2.5">
                          <button
                            type="button"
                            onClick={() => openEntriesWorkspace(p.id)}
                            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                              pEntriesCount > 0
                                ? "border-[#7c3aed]/25 bg-[#7c3aed]/10 text-[#6d28d9] hover:bg-[#7c3aed]/15"
                                : "border-[var(--color-line)] bg-[var(--color-surface-muted)]/60 text-[var(--color-ink-soft)] hover:text-[var(--color-sky-700)]"
                            }`}
                          >
                            <Users className="h-3 w-3" />
                            <span className="font-mono tabular-nums">{pEntriesCount}</span>
                          </button>
                        </td>
                        <td className="px-4 py-2.5">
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
                            className="rounded-lg liquid-glass-input px-2 py-1 min-h-[30px] font-mono text-[11px] font-semibold text-[var(--color-sky-700)]"
                          >
                            <option value="upcoming">Upcoming</option>
                            <option value="ongoing">Ongoing</option>
                            <option value="completed">Completed</option>
                            {p.status === "published" && (
                              <option value="published">Published</option>
                            )}
                          </select>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEntriesWorkspace(p.id)}
                              className="inline-flex items-center gap-1 rounded-lg liquid-glass-pill-active px-2.5 py-1.5 min-h-[32px] text-[11px] font-semibold hover:brightness-105 whitespace-nowrap"
                            >
                              <Users className="h-3 w-3" />
                              <span>Participants</span>
                            </button>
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
                            {linkedResult && (
                              <Link
                                to={`/admin/results?programId=${encodeURIComponent(p.id)}`}
                                title={`View Result for ${p.name}`}
                                aria-label={`View result for ${p.name}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#16A34A] hover:bg-[var(--color-surface-muted)]"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              </Link>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditProgramModal(p)}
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
      )}

      {/* MODE 2: OFFICIAL MELAD 3-COLUMN PARTICIPANTS WORKFLOW */}
      {viewMode === "entries" && (
        <div className="space-y-4">
          {/* Top Navigation Bar: Back to Catalog + Program Switcher + Quick Links */}
          <LiquidGlassPanel className="rounded-xl px-4 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={closeEntriesWorkspace}
                  className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 min-h-[34px] text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Programs</span>
                </button>

                {selectedProgram && (
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center rounded-md bg-[#7c3aed]/12 px-2 py-0.5 font-mono text-xs font-bold tabular-nums text-[#6d28d9]">
                        {formatProgramNumber(selectedProgram.code)}
                      </span>
                      <h2 className="font-display text-base sm:text-lg font-bold text-[var(--color-ink)] truncate">
                        {selectedProgram.name}
                      </h2>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--color-ink-soft)]">
                      {selectedProgram.categoryName || "General"} ·{" "}
                      {selectedProgram.stageZone || "Stage"} ·{" "}
                      <span className="font-mono">{capInfo.shortLabel}</span> ·{" "}
                      Green Room Reported{" "}
                      <strong className="text-[#16A34A]">
                        {greenRoomCounts.reported}
                      </strong>{" "}
                      / {programRegistrations.length}
                      {greenRoomCounts.absent > 0
                        ? ` (${greenRoomCounts.absent} Absent)`
                        : ""}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <select
                  value={selectedProgramId}
                  onChange={(e) => openEntriesWorkspace(e.target.value)}
                  aria-label="Switch program"
                  className="rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[34px] text-xs font-semibold max-w-[230px]"
                >
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {formatProgramNumber(p.code)} · {p.name}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  disabled={!prevProgram}
                  onClick={() => prevProgram && openEntriesWorkspace(prevProgram.id)}
                  className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[34px] text-xs font-semibold disabled:opacity-45"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Prev</span>
                </button>
                <button
                  type="button"
                  disabled={!nextProgram}
                  onClick={() => nextProgram && openEntriesWorkspace(nextProgram.id)}
                  className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[34px] text-xs font-semibold disabled:opacity-45"
                >
                  <span>Next</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>

                {selectedProgram && (
                  <>
                    <Link
                      to={`/admin/schedule?programId=${encodeURIComponent(selectedProgram.id)}`}
                      className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[34px] text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap"
                    >
                      <Calendar className="h-3.5 w-3.5" />
                      <span>Schedule</span>
                    </Link>
                    <Link
                      to={`/admin/mark-entry?programId=${encodeURIComponent(selectedProgram.id)}`}
                      className="inline-flex items-center gap-1 rounded-lg liquid-glass-pill-active px-3 py-1.5 min-h-[34px] text-xs font-semibold hover:brightness-105 whitespace-nowrap"
                    >
                      <Award className="h-3.5 w-3.5" />
                      <span>Mark Entry</span>
                    </Link>
                    {resultsByProgramId.has(selectedProgram.id) && (
                      <Link
                        to={`/admin/results?programId=${encodeURIComponent(selectedProgram.id)}`}
                        className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[34px] text-xs font-semibold text-[#16A34A] hover:border-[#16A34A] whitespace-nowrap"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Results</span>
                      </Link>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Team Switcher Strip */}
            <div className="mt-3 pt-3 border-t border-[var(--color-line)] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {teams.map((t) => {
                  const selected = regTeamId === t.id;
                  const count = teamEntryCountsMap.get(t.id) || 0;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setRegTeamId(t.id);
                        setSelectedStudentIds([]);
                        setSelectedCloneGroupId("");
                        setStudentClassFilter("all");
                        setEditingRegId("");
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 min-h-[32px] text-xs font-semibold transition-all whitespace-nowrap ${
                        selected
                          ? "liquid-glass-pill-active"
                          : "liquid-glass-input text-[var(--color-ink)] hover:border-[var(--color-sky-700)]"
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: t.color || "#7c3aed" }}
                      />
                      <span>{t.name}</span>
                      <span className="font-mono text-[11px] opacity-85 tabular-nums">
                        {capInfo.unlimited ? `${count}` : `${count}/${capInfo.cap}`}
                      </span>
                    </button>
                  );
                })}
              </div>

              {selectedProgram && regTeamId && (
                <div className="flex items-center gap-2 text-xs shrink-0">
                  <span className="font-mono font-semibold text-[var(--color-sky-700)] tabular-nums">
                    {capInfo.unlimited
                      ? `${teamEntryCount} registered`
                      : `${teamEntryCount} / ${capInfo.cap} slots`}
                  </span>
                  {!capInfo.unlimited && capInfo.cap > 0 && (
                    <div className="h-1.5 w-20 rounded-sm bg-[var(--color-line)] overflow-hidden">
                      <div
                        className="h-full rounded-sm transition-all duration-300"
                        style={{
                          width: `${quotaPct}%`,
                          backgroundColor: teamQuotaBlocked ? "#E11D48" : "#7c3aed",
                        }}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          </LiquidGlassPanel>

          {/* 3-Column Melad Participants Workflow */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
            {/* COLUMN 1 (Left): Eligible Students Checklist */}
            <LiquidGlassPanel className="lg:col-span-4 rounded-xl overflow-hidden">
              <div className="border-b border-[var(--color-line)] px-4 py-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-ink-soft)]">
                    Eligible Students ({eligibleStudents.length})
                  </h3>
                  <label
                    className="inline-flex items-center gap-1 cursor-pointer text-[11px] font-semibold text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                    title="Allow registering students who reached global or category participation caps"
                  >
                    <input
                      type="checkbox"
                      checked={overrideLimits}
                      onChange={(e) => setOverrideLimits(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-[var(--color-line)] accent-[#7c3aed]"
                    />
                    <Unlock className="h-3 w-3 text-[#7c3aed]" />
                    <span>Override Limits</span>
                  </label>
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-ink-soft)]" />
                  <input
                    type="search"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Search chest no, name, or class..."
                    aria-label="Filter eligible students"
                    className="w-full rounded-lg liquid-glass-input pl-8 pr-3 py-1.5 min-h-[34px] text-xs"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div
                    role="group"
                    aria-label="Student availability filter"
                    className="inline-flex items-center gap-0.5 rounded-lg liquid-glass-input p-0.5"
                  >
                    {[
                      { id: "all", label: "All" },
                      { id: "available", label: "Free" },
                      { id: "selected", label: `Picked (${selectedStudentIds.length})` },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setStudentAvailFilter(tab.id)}
                        className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          studentAvailFilter === tab.id
                            ? "liquid-glass-pill-active"
                            : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    {eligibleClassOptions.length > 1 && (
                      <select
                        value={studentClassFilter}
                        onChange={(e) => setStudentClassFilter(e.target.value)}
                        aria-label="Filter students by class"
                        className="rounded-lg liquid-glass-input px-2 py-1 min-h-[28px] text-[11px] font-semibold"
                      >
                        <option value="all">All Classes</option>
                        {eligibleClassOptions.map((cls) => (
                          <option key={cls} value={cls}>
                            {cls}
                          </option>
                        ))}
                      </select>
                    )}
                    {allowMultiCheck && eligibleStudents.length > 0 && (
                      <button
                        type="button"
                        onClick={handleSelectAllAvailable}
                        className="text-[11px] font-semibold text-[#7c3aed] hover:underline whitespace-nowrap"
                      >
                        Select Free
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {filteredEligibleStudents.length === 0 ? (
                <p className="px-4 py-8 text-center text-xs text-[var(--color-ink-soft)]">
                  {eligibleStudents.length === 0
                    ? "No eligible students found in this team for this category/wing."
                    : "No students match your current search or filter."}
                </p>
              ) : (
                <div className="divide-y divide-[var(--color-line)] max-h-[470px] overflow-y-auto">
                  {filteredEligibleStudents.map((s) => {
                    const checked = selectedStudentIds.includes(s.id);
                    const limitInfo = studentLimitMap.get(s.id);
                    const loadInfo = participationIndex.get(s.id);
                    const loadTotal = loadInfo?.totalCount || 0;
                    const quotaBlocked = Boolean(limitInfo?.blocked && !overrideLimits);
                    const disabled = s.alreadyEnrolled || teamQuotaBlocked || quotaBlocked;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => toggleStudentSelection(s)}
                        aria-pressed={checked}
                        title={quotaBlocked ? limitInfo?.reason : undefined}
                        className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 text-left text-xs transition-colors ${
                          checked
                            ? "bg-[#7c3aed]/10 text-[var(--color-ink)]"
                            : "hover:bg-[var(--color-surface-muted)]/60"
                        } disabled:opacity-55 disabled:cursor-not-allowed`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`inline-flex h-4 w-4 items-center justify-center rounded border shrink-0 ${
                              checked
                                ? "border-[#7c3aed] bg-[#7c3aed] text-white"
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
                              : quotaBlocked
                                ? "text-[var(--color-rose-700)]"
                                : limitInfo?.cap > 0 || loadTotal > 0
                                  ? "text-[#7c3aed]"
                                  : "text-[var(--color-ink-soft)]"
                          }`}
                        >
                          {s.alreadyEnrolled
                            ? "Enrolled"
                            : limitInfo?.badge ||
                              (loadTotal > 0
                                ? `${loadTotal} item${loadTotal === 1 ? "" : "s"}`
                                : "Free")}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </LiquidGlassPanel>

            {/* COLUMN 2 (Center): Selection Buffer & Register Action */}
            <LiquidGlassPanel className="lg:col-span-3 rounded-xl p-4 space-y-3.5">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--color-line)] pb-2.5">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-ink-soft)]">
                    Enrollment Desk
                  </h3>
                  <p className="text-[11px] text-[var(--color-ink-soft)] mt-0.5">
                    {isGroupProgram
                      ? `Group squad${selectedProgram?.groupSize > 1 ? ` (max ${selectedProgram.groupSize})` : ""}`
                      : allowMultiStudentBatch
                        ? "Multi-select batch enrollment"
                        : "Single-entry registration"}
                  </p>
                </div>
                <span className="font-mono text-xs font-bold text-[#7c3aed] tabular-nums">
                  {selectedStudentIds.length} picked
                </span>
              </div>

              <form onSubmit={handleAddRegistration} className="space-y-3">
                {isGroupProgram && groupClonePresets.length > 0 && (
                  <div className="rounded-lg border border-[var(--color-line)] bg-[var(--color-surface-muted)]/50 p-2.5 space-y-1.5">
                    <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--color-ink)]">
                      <Copy className="h-3 w-3 text-[#7c3aed]" />
                      <span>Clone Existing Squad</span>
                    </label>
                    <select
                      value={selectedCloneGroupId}
                      onChange={(e) => handleApplyClonePreset(e.target.value)}
                      aria-label="Clone existing group squad"
                      className="w-full rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[32px] text-xs font-medium"
                    >
                      <option value="">Choose squad to copy...</option>
                      {groupClonePresets.map((preset) => (
                        <option key={preset.id} value={preset.id}>
                          {preset.label} ({preset.studentIds.length} · {preset.programCode ? `${formatProgramNumber(preset.programCode)} ` : ""}{preset.programName})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Selected Students Staging List */}
                <div className="rounded-lg border border-[var(--color-line)] bg-[var(--color-surface-muted)]/35 p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[var(--color-ink-soft)]">
                      Selected Buffer
                    </span>
                    {selectedStudentIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedStudentIds([])}
                        className="font-semibold text-rose-600 hover:underline"
                      >
                        Clear all
                      </button>
                    )}
                  </div>
                  {selectedStudentIds.length === 0 ? (
                    <p className="py-3 text-center text-[11px] text-[var(--color-ink-soft)]">
                      Pick students from the left column to stage enrollment.
                    </p>
                  ) : (
                    <div className="space-y-1 max-h-40 overflow-y-auto">
                      {selectedStudentIds.map((sid) => {
                        const stu = students.find((s) => s.id === sid);
                        if (!stu) return null;
                        return (
                          <div
                            key={sid}
                            className="flex items-center justify-between gap-2 rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2 py-1 text-xs"
                          >
                            <span className="truncate font-medium">
                              <span className="font-mono text-[11px] text-[#7c3aed] mr-1">
                                {stu.chestNo}
                              </span>
                              {stu.name}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedStudentIds((prev) =>
                                  prev.filter((id) => id !== sid),
                                )
                              }
                              aria-label={`Deselect ${stu.name}`}
                              className="text-[var(--color-ink-soft)] hover:text-rose-600 shrink-0"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[var(--color-ink-soft)]">
                    Group / Entry Label (optional)
                  </label>
                  <input
                    value={entryLabel}
                    onChange={(e) => setEntryLabel(e.target.value)}
                    disabled={!isGroupProgram && selectedStudentIds.length > 1}
                    placeholder={
                      isGroupProgram
                        ? "e.g. Squad A"
                        : selectedStudentIds.length > 1
                          ? "Auto per participant"
                          : "Auto from student"
                    }
                    className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[36px] text-xs disabled:opacity-60"
                  />
                </div>

                {(teamQuotaBlocked ||
                  (selectedStudentIds.length > 0 && !registrationCheck.ok)) && (
                  <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-2 text-[11px] font-semibold text-[var(--color-rose-700)]">
                    {teamQuotaBlocked
                      ? isPrathibothsava
                        ? `Limit reached: ${
                            teamsMap.get(regTeamId)?.name || "This team"
                          } already used its 1 allowed entry.`
                        : `Team quota reached (${teamEntryCount}/${capInfo.cap}).`
                      : registrationCheck.errors[0]}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={
                    submittingReg ||
                    !selectedProgram ||
                    teamQuotaBlocked ||
                    selectedStudentIds.length === 0 ||
                    !registrationCheck.ok
                  }
                  className="w-full rounded-lg liquid-glass-pill-active px-4 py-2.5 min-h-[38px] text-xs font-semibold hover:brightness-105 disabled:opacity-50"
                >
                  {submittingReg
                    ? "Enrolling..."
                    : !isGroupProgram && selectedStudentIds.length > 1
                      ? `Register ${selectedStudentIds.length} Entries`
                      : "Register Entry"}
                </button>
              </form>
            </LiquidGlassPanel>

            {/* COLUMN 3 (Right): Assigned Participants & Green Room Desk */}
            <LiquidGlassPanel className="lg:col-span-5 rounded-xl overflow-hidden">
              <div className="border-b border-[var(--color-line)] px-4 py-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-ink-soft)]">
                    Assigned Participants ({programRegistrations.length})
                  </h3>
                  {programRegistrations.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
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
                        className="inline-flex items-center gap-1 rounded-md liquid-glass-input px-2 py-1 min-h-[28px] text-[11px] font-semibold hover:border-[#7c3aed]"
                      >
                        <Download className="h-3 w-3" />
                        <span>Call PDF</span>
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
                        className="inline-flex items-center gap-1 rounded-md liquid-glass-input px-2 py-1 min-h-[28px] text-[11px] font-semibold hover:border-[#7c3aed]"
                      >
                        <Download className="h-3 w-3" />
                        <span>Green Room</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleShuffleCodeLetters}
                        className="inline-flex items-center gap-1 rounded-md liquid-glass-input px-2 py-1 min-h-[28px] text-[11px] font-semibold hover:border-[#7c3aed]"
                      >
                        <Shuffle className="h-3 w-3" />
                        <span>Shuffle</span>
                      </button>
                    </div>
                  )}
                </div>

                {programRegistrations.length > 0 && (
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-ink-soft)]" />
                    <input
                      type="search"
                      value={entrySearch}
                      onChange={(e) => setEntrySearch(e.target.value)}
                      placeholder="Filter entries, chest no, code letter..."
                      aria-label="Filter registered entries"
                      className="w-full rounded-lg liquid-glass-input pl-8 pr-3 py-1.5 min-h-[34px] text-xs"
                    />
                  </div>
                )}
              </div>

              <div className="overflow-x-auto max-h-[520px]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--color-line)] text-[11px] text-[var(--color-ink-soft)] sticky top-0 bg-[var(--color-surface)]/95 z-10">
                    <tr>
                      <th className="px-3 py-2">Code</th>
                      <th className="px-3 py-2">Participant / Squad</th>
                      <th className="px-3 py-2">Green Room</th>
                      <th className="px-3 py-2 text-right">Actions</th>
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
                        const currentGreenRoom = reg.greenRoomStatus || "registered";
                        return (
                          <tr
                            key={reg.id}
                            className="hover:bg-[var(--color-surface-muted)]/60 transition-colors"
                          >
                            <td className="px-3 py-2.5 font-mono font-bold text-[var(--color-gold-700)] align-top">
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
                                            String(other.codeLetter || "").toUpperCase() ===
                                              clean,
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
                                          await batchUpdateRegistrationCodes(
                                            activeFestival,
                                            [{ id: reg.id, codeLetter: clean }],
                                          );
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
                                    className="w-14 rounded-md liquid-glass-input px-1.5 py-0.5 text-xs font-mono uppercase"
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
                                          String(other.codeLetter || "").toUpperCase() ===
                                            clean,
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
                                    className="inline-flex h-6 w-6 items-center justify-center rounded-md liquid-glass-pill-active"
                                  >
                                    <Check className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={savingCode}
                                    onClick={() => {
                                      setEditingCodeRegId("");
                                      setEditingCodeVal("");
                                    }}
                                    aria-label="Cancel code edit"
                                    className="inline-flex h-6 w-6 items-center justify-center rounded-md liquid-glass-input"
                                  >
                                    <X className="h-3 w-3" />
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
                                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-[var(--color-surface-muted)]"
                                >
                                  <span>{reg.codeLetter || "—"}</span>
                                  <Pencil className="h-2.5 w-2.5 opacity-60" />
                                </button>
                              )}
                            </td>

                            <td className="px-3 py-2.5 align-top">
                              {editingRegId === reg.id ? (
                                <div className="space-y-2 py-0.5">
                                  <div className="flex flex-wrap items-center gap-1">
                                    <input
                                      value={editingRegLabel}
                                      onChange={(e) => setEditingRegLabel(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === "Escape") {
                                          setEditingRegId("");
                                          setEditingRegLabel("");
                                        } else if (e.key === "Enter") {
                                          e.preventDefault();
                                          handleSaveEditedRegLabel(reg);
                                        }
                                      }}
                                      aria-label="Edit entry or squad label"
                                      placeholder="Entry or squad label"
                                      className="w-36 rounded-md liquid-glass-input px-2 py-1 min-h-[28px] text-xs"
                                    />
                                    <button
                                      type="button"
                                      disabled={editingRegSaving}
                                      onClick={() => handleSaveEditedRegLabel(reg)}
                                      aria-label="Save entry label"
                                      className="inline-flex h-7 w-7 items-center justify-center rounded-md liquid-glass-pill-active"
                                    >
                                      <Check className="h-3 w-3" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={editingRegSaving}
                                      onClick={() => {
                                        setEditingRegId("");
                                        setEditingRegLabel("");
                                      }}
                                      aria-label="Cancel squad edit"
                                      className="inline-flex h-7 w-7 items-center justify-center rounded-md liquid-glass-input"
                                    >
                                      <X className="h-3 w-3" />
                                    </button>
                                  </div>

                                  {(reg.studentIds || []).length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1">
                                      {(reg.studentIds || []).map((sid, sIdx) => {
                                        const sName =
                                          (reg.studentNames || [])[sIdx] || sid;
                                        const sChest = (reg.chestNumbers || [])[sIdx];
                                        return (
                                          <span
                                            key={sid}
                                            className="inline-flex items-center gap-1 rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-1.5 py-0.5 text-[10px]"
                                          >
                                            <span className="truncate max-w-[110px]">
                                              {sName}
                                              {sChest ? ` (${sChest})` : ""}
                                            </span>
                                            {(reg.studentIds || []).length > 1 && (
                                              <button
                                                type="button"
                                                disabled={editingRegSaving}
                                                onClick={() =>
                                                  handleRemoveMemberFromReg(reg, sid)
                                                }
                                                aria-label={`Remove ${sName} from squad`}
                                                className="text-[var(--color-rose-700)] hover:opacity-80"
                                              >
                                                <X className="h-2.5 w-2.5" />
                                              </button>
                                            )}
                                          </span>
                                        );
                                      })}
                                      {isGroupProgram && selectedStudentIds.length > 0 && (
                                        <button
                                          type="button"
                                          disabled={editingRegSaving}
                                          onClick={() => handleAppendSelectedToReg(reg)}
                                          className="inline-flex items-center gap-1 rounded-md liquid-glass-pill-active px-2 py-0.5 text-[10px] font-semibold"
                                        >
                                          <Plus className="h-2.5 w-2.5" />
                                          <span>Add ({selectedStudentIds.length})</span>
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div className="space-y-0.5">
                                  <div className="font-semibold text-[var(--color-ink)]">
                                    {reg.entryLabel || (reg.studentNames || []).join(", ")}
                                  </div>
                                  {(reg.studentIds || []).length > 1 &&
                                    reg.entryLabel &&
                                    reg.entryLabel !==
                                      (reg.studentNames || []).join(", ") && (
                                      <p className="text-[11px] text-[var(--color-ink-soft)]">
                                        {(reg.studentNames || []).join(", ")}
                                      </p>
                                    )}
                                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--color-ink-soft)]">
                                    <span className="font-mono tabular-nums">
                                      {(reg.chestNumbers || []).join(", ") || "—"}
                                    </span>
                                    <span>·</span>
                                    <button
                                      type="button"
                                      onClick={() => setRegTeamId(reg.teamId)}
                                      className="font-medium text-[#7c3aed] hover:underline"
                                    >
                                      {teamsMap.get(reg.teamId)?.name || reg.teamId}
                                    </button>
                                  </div>
                                </div>
                              )}
                            </td>

                            <td className="px-3 py-2.5 align-top">
                              <div
                                role="group"
                                aria-label={`Green room status for ${
                                  reg.entryLabel || reg.codeLetter || "entry"
                                }`}
                                className="inline-flex items-center gap-0.5 rounded-md liquid-glass-input p-0.5"
                              >
                                {GREEN_ROOM_OPTIONS.map((opt) => {
                                  const isCurrent = currentGreenRoom === opt.value;
                                  return (
                                    <button
                                      key={opt.value}
                                      type="button"
                                      disabled={greenRoomBusyId === reg.id}
                                      onClick={() =>
                                        handleGreenRoomChange(reg.id, opt.value)
                                      }
                                      aria-pressed={isCurrent}
                                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors whitespace-nowrap ${
                                        isCurrent
                                          ? opt.activeClass
                                          : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                                      }`}
                                    >
                                      {opt.label === "Registered"
                                        ? "Reg"
                                        : opt.label === "Reported"
                                          ? "Rep"
                                          : "Abs"}
                                    </button>
                                  );
                                })}
                              </div>
                            </td>

                            <td className="px-3 py-2.5 text-right align-top">
                              <div className="inline-flex items-center gap-0.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (editingRegId === reg.id) {
                                      setEditingRegId("");
                                      setEditingRegLabel("");
                                    } else {
                                      setEditingRegId(reg.id);
                                      setEditingRegLabel(
                                        reg.entryLabel ||
                                          (reg.studentNames || []).join(", "),
                                      );
                                    }
                                  }}
                                  aria-label={`Edit squad or label for ${
                                    reg.entryLabel || reg.codeLetter || "entry"
                                  }`}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)]"
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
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
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--color-rose-700)] hover:bg-[var(--color-rose-100)]"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    {programRegistrations.length === 0 && (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-4 py-8 text-center text-xs text-[var(--color-ink-soft)]"
                        >
                          No entries enrolled for this program yet. Check eligible students on the left and click Register Entry.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </LiquidGlassPanel>
          </div>
        </div>
      )}

      {/* ADD / EDIT PROGRAM MODAL */}
      {programModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingProg ? "Edit Program" : "Add Competition Program"}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setProgramModalOpen(false);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto"
        >
          <form
            onSubmit={handleSaveProgram}
            className="liquid-glass animate-surface-in w-full max-w-xl rounded-2xl p-6 space-y-4 text-[var(--color-ink)] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--color-line)] pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[var(--color-sky-950)]">
                  {editingProg ? "Edit Competition Program" : "Add Competition Program"}
                </h3>
                <p className="mt-0.5 text-xs text-[var(--color-ink-soft)]">
                  {editionPolicy.label} · Configure rules, max marks, and team entry limits.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProgramModalOpen(false)}
                aria-label="Close program dialog"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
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
                  Program No. (#)
                </label>
                <input
                  type="number"
                  min={1}
                  max={99999}
                  value={normalizeProgramNumberInput(programForm.code)}
                  onChange={(e) =>
                    setProgramForm({
                      ...programForm,
                      code: normalizeProgramNumberInput(e.target.value),
                    })
                  }
                  placeholder={getNextProgramNumber(programs, DEFAULT_PROGRAM_START_NUMBER)}
                  className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-sm font-mono tabular-nums"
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

            <div className={`grid gap-3 ${programForm.type === "group" ? "grid-cols-3" : "grid-cols-2"}`}>
              <div>
                <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                  Location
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
                  Gender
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
              {programForm.type === "group" && (
                <div>
                  <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                    Group Size
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={30}
                    value={Math.max(2, Number(programForm.groupSize || 2))}
                    onChange={(e) =>
                      setProgramForm({
                        ...programForm,
                        groupSize: Math.max(2, Math.min(30, Number(e.target.value || 2))),
                      })
                    }
                    className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-sm font-mono tabular-nums"
                  />
                </div>
              )}
            </div>

            <details className="rounded-xl border border-[var(--color-line)] bg-[var(--color-surface-muted)]/40 px-3.5 py-2.5">
              <summary className="cursor-pointer select-none text-xs font-semibold text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]">
                Advanced options (Max marks, Team limit, Stage)
              </summary>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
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
                    className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[38px] text-sm font-mono tabular-nums"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                    Entries Allowed / Team
                  </label>
                  {isPrathibothsava ? (
                    <div className="mt-1 flex min-h-[38px] items-center justify-between gap-2 rounded-lg border border-[var(--color-line)] bg-[var(--color-surface-muted)]/60 px-3 py-2 text-xs">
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
                          className="w-20 rounded-lg liquid-glass-input px-2.5 py-2 min-h-[38px] text-xs font-mono tabular-nums"
                        />
                      )}
                    </div>
                  )}
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                    Stage / Venue (optional)
                  </label>
                  <input
                    value={programForm.stageName}
                    onChange={(e) =>
                      setProgramForm({ ...programForm, stageName: e.target.value })
                    }
                    placeholder="Stage 1 — Courtyard"
                    className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[38px] text-sm"
                  />
                </div>
              </div>
            </details>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--color-line)]">
              <button
                type="button"
                onClick={() => setProgramModalOpen(false)}
                className="rounded-lg liquid-glass-input px-4 py-2 min-h-[38px] text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-pill-active px-5 py-2 min-h-[38px] text-xs font-semibold hover:brightness-105 whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                <span>{editingProg ? "Update Program" : "Save Program"}</span>
              </button>
            </div>
          </form>
        </div>
      )}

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
