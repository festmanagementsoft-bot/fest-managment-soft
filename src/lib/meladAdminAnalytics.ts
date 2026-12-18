import {
  computeDenseRanksAndPoints,
  computeGradeFromScore,
  getPlacementPoints,
  roundTwoDecimals,
} from "./scoringEngine.js";

/**
 * Pure Admin Analytics, Coverage, Bulk Student Parsing & Program Triage Helpers.
 * Zero Firebase / DOM dependencies — strictly deterministic and unit-tested.
 */

export const PROGRAM_PRESET_TEMPLATES = Object.freeze([
  {
    key: "qiraat",
    name: "Qira'at Recitation",
    code: "PR-01",
    type: "individual",
    stageZone: "Stage",
    gender: "Mixed",
    maxMarks: 100,
    groupSize: 1,
  },
  {
    key: "hifz",
    name: "Hifz-ul-Qur'an",
    code: "PR-02",
    type: "individual",
    stageZone: "Stage",
    gender: "Mixed",
    maxMarks: 100,
    groupSize: 1,
  },
  {
    key: "madh_song",
    name: "Madh Song (Malayalam / Arabic)",
    code: "PR-03",
    type: "individual",
    stageZone: "Stage",
    gender: "Mixed",
    maxMarks: 100,
    groupSize: 1,
  },
  {
    key: "malayalam_speech",
    name: "Elocution (Malayalam)",
    code: "PR-04",
    type: "individual",
    stageZone: "Stage",
    gender: "Mixed",
    maxMarks: 100,
    groupSize: 1,
  },
  {
    key: "english_speech",
    name: "Elocution (English)",
    code: "PR-05",
    type: "individual",
    stageZone: "Stage",
    gender: "Mixed",
    maxMarks: 100,
    groupSize: 1,
  },
  {
    key: "arabic_calligraphy",
    name: "Arabic Calligraphy",
    code: "PR-06",
    type: "individual",
    stageZone: "Off Stage",
    gender: "Mixed",
    maxMarks: 100,
    groupSize: 1,
  },
  {
    key: "essay",
    name: "Essay Writing",
    code: "PR-07",
    type: "individual",
    stageZone: "Off Stage",
    gender: "Mixed",
    maxMarks: 100,
    groupSize: 1,
  },
  {
    key: "poster_design",
    name: "Poster & Wall Magazine",
    code: "PR-08",
    type: "individual",
    stageZone: "Off Stage",
    gender: "Mixed",
    maxMarks: 100,
    groupSize: 1,
  },
  {
    key: "burda_group",
    name: "Burda & Madh Chorus",
    code: "PR-09",
    type: "group",
    stageZone: "Stage",
    gender: "Mixed",
    maxMarks: 100,
    groupSize: 5,
  },
  {
    key: "seerat_quiz",
    name: "Seerat Open Quiz",
    code: "PR-10",
    type: "general",
    stageZone: "Off Stage",
    gender: "Mixed",
    maxMarks: 50,
    groupSize: 1,
  },
]);

/**
 * Computes per-team student counts, total registrations, covered programs, and pending programs.
 */
export function computeTeamProgramCoverage(
  teams = [],
  programs = [],
  registrations = [],
  students = [],
) {
  const safeTeams = Array.isArray(teams) ? teams : [];
  const safePrograms = Array.isArray(programs) ? programs : [];
  const safeRegs = Array.isArray(registrations) ? registrations : [];
  const safeStudents = Array.isArray(students) ? students : [];

  const totalPrograms = safePrograms.length;
  const studentCountByTeam = new Map();
  safeStudents.forEach((s) => {
    if (!s?.teamId) return;
    studentCountByTeam.set(s.teamId, (studentCountByTeam.get(s.teamId) || 0) + 1);
  });

  const regCountByTeam = new Map();
  const programIdsByTeam = new Map();
  safeRegs.forEach((r) => {
    if (!r?.teamId) return;
    regCountByTeam.set(r.teamId, (regCountByTeam.get(r.teamId) || 0) + 1);
    if (r.programId) {
      if (!programIdsByTeam.has(r.teamId)) {
        programIdsByTeam.set(r.teamId, new Set());
      }
      programIdsByTeam.get(r.teamId).add(r.programId);
    }
  });

  return safeTeams.map((t) => {
    const stuCount = studentCountByTeam.get(t.id) || 0;
    const entryCount = regCountByTeam.get(t.id) || 0;
    const coveredSet = programIdsByTeam.get(t.id) || new Set();
    const coveredPrograms = safePrograms.filter((p) => coveredSet.has(p.id)).length;
    const pendingList = safePrograms.filter((p) => !coveredSet.has(p.id));
    const pendingPrograms = Math.max(0, totalPrograms - coveredPrograms);
    const coveragePct =
      totalPrograms > 0 ? Math.round((coveredPrograms / totalPrograms) * 100) : 0;
    const nextPending = pendingList[0] || null;

    return {
      teamId: t.id,
      teamName: t.name || t.id,
      teamCode: t.code || "",
      color: t.color || "#0284C7",
      studentCount: stuCount,
      entryCount,
      coveredPrograms,
      pendingPrograms,
      totalPrograms,
      coveragePct,
      nextPendingProgramId: nextPending?.id || "",
      nextPendingProgramCode: nextPending?.code || "",
    };
  });
}

/**
 * Indexes how many programs each student is currently entered in (total / individual / group / general).
 */
export function buildStudentParticipationIndex(
  registrations = [],
  programs = [],
) {
  const progMap = new Map(
    (Array.isArray(programs) ? programs : []).map((p) => [p.id, p]),
  );
  const index = new Map();

  (Array.isArray(registrations) ? registrations : []).forEach((reg) => {
    const prog = progMap.get(reg?.programId);
    const pType = prog?.type || "individual";
    const studentIds = Array.isArray(reg?.studentIds) ? reg.studentIds : [];

    studentIds.forEach((sid) => {
      if (!sid) return;
      if (!index.has(sid)) {
        index.set(sid, {
          totalCount: 0,
          individualCount: 0,
          groupCount: 0,
          generalCount: 0,
          programIds: [],
          programCodes: [],
        });
      }
      const item = index.get(sid);
      if (!item.programIds.includes(reg.programId)) {
        item.programIds.push(reg.programId);
        if (prog?.code) item.programCodes.push(prog.code);
        item.totalCount += 1;
        if (pType === "group") item.groupCount += 1;
        else if (pType === "general") item.generalCount += 1;
        else item.individualCount += 1;
      }
    });
  });

  return index;
}

/**
 * Parses Melad-style line-by-line bulk student text:
 * Supports:
 *  - "Student Name"
 *  - "Student Name, Class 5"
 *  - "Student Name, Class 5, Girls"
 *  - "205 | Student Name | Class 4 | Boys"
 */
export function parseBulkStudentsPaste(
  rawText = "",
  {
    defaultTeamId = "",
    defaultCategoryId = "",
    defaultClassName = "Class 1",
    defaultGender = "Boys",
    isPrathibothsava = false,
    existingStudents = [],
    startingChestNo = 101,
  } = {},
) {
  const lines = String(rawText || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const usedChests = new Set(
    (Array.isArray(existingStudents) ? existingStudents : [])
      .map((s) => String(s?.chestNo || "").trim())
      .filter(Boolean),
  );
  const existingNames = new Set(
    (Array.isArray(existingStudents) ? existingStudents : [])
      .map((s) => `${s.teamId || ""}::${String(s?.name || "").trim().toLowerCase()}`)
      .filter(Boolean),
  );

  let nextNumericChest = Math.max(100, Number(startingChestNo) || 101);
  const pickNextChest = () => {
    while (usedChests.has(String(nextNumericChest))) {
      nextNumericChest += 1;
    }
    const chosen = String(nextNumericChest);
    usedChests.add(chosen);
    nextNumericChest += 1;
    return chosen;
  };

  const rows = [];
  const duplicates = [];

  lines.forEach((line, idx) => {
    const parts = line
      .split(/\s*(?:\||,|\t)\s*/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length === 0) return;

    let explicitChest = "";
    let name = parts[0];
    let classRaw = defaultClassName;
    let genderRaw = defaultGender;

    // Detect if first token is purely a chest number like "201"
    if (parts.length >= 2 && /^\d{2,5}$/.test(parts[0])) {
      explicitChest = parts[0];
      name = parts[1];
      classRaw = parts[2] || defaultClassName;
      genderRaw = parts[3] || defaultGender;
    } else {
      classRaw = parts[1] || defaultClassName;
      genderRaw = parts[2] || defaultGender;
    }

    const cleanName = String(name || "").trim().slice(0, 120);
    if (!cleanName) return;

    const numMatch = String(classRaw).match(/\d+/);
    const classNum = numMatch
      ? Math.max(1, Math.min(12, parseInt(numMatch[0], 10)))
      : 1;
    const className = `Class ${classNum}`;

    const lowerGender = String(genderRaw || "").toLowerCase();
    let gender = defaultGender;
    if (lowerGender.startsWith("g") || lowerGender === "female") {
      gender = "Girls";
    } else if (lowerGender.startsWith("b") || lowerGender === "male") {
      gender = "Boys";
    } else if (lowerGender.startsWith("o")) {
      gender = "Other";
    }
    if (isPrathibothsava && gender === "Girls") {
      gender = "Boys";
    }

    const chestNo =
      explicitChest && !usedChests.has(explicitChest)
        ? (() => {
            usedChests.add(explicitChest);
            return explicitChest;
          })()
        : pickNextChest();

    const nameKey = `${defaultTeamId}::${cleanName.toLowerCase()}`;
    const isDuplicateName = existingNames.has(nameKey);
    if (isDuplicateName) {
      duplicates.push(cleanName);
    }
    existingNames.add(nameKey);

    rows.push({
      name: cleanName,
      chestNo,
      teamId: defaultTeamId,
      categoryId: defaultCategoryId,
      className,
      gender,
      sortOrder: idx + 1,
      isDuplicateName,
    });
  });

  return {
    rows,
    duplicates,
  };
}

/**
 * Computes evaluation progress across all festival programs for Mark Entry triage.
 */
export function computeMarkEntryOverview(
  programs = [],
  markEntries = [],
  results = [],
) {
  const safePrograms = Array.isArray(programs) ? programs : [];
  const safeMarks = Array.isArray(markEntries) ? markEntries : [];
  const safeResults = Array.isArray(results) ? results : [];

  const scoredProgramIds = new Set();
  safeMarks.forEach((m) => {
    if (m?.programId && Number(m.score ?? 0) > 0) {
      scoredProgramIds.add(m.programId);
    }
  });

  const resultMap = new Map(safeResults.map((r) => [r.programId || r.id, r]));

  let pendingCount = 0;
  let ongoingCount = 0;
  let draftCount = 0;
  let publishedCount = 0;
  const programStates = new Map();

  safePrograms.forEach((p) => {
    const res = resultMap.get(p.id);
    if (res?.published || p.status === "published") {
      publishedCount += 1;
      programStates.set(p.id, "published");
    } else if (res && !res.published) {
      draftCount += 1;
      programStates.set(p.id, "draft");
    } else if (scoredProgramIds.has(p.id)) {
      draftCount += 1;
      programStates.set(p.id, "draft");
    } else if (p.status === "ongoing") {
      ongoingCount += 1;
      programStates.set(p.id, "ongoing");
    } else {
      pendingCount += 1;
      programStates.set(p.id, "pending");
    }
  });

  return {
    totalPrograms: safePrograms.length,
    pendingCount,
    ongoingCount,
    draftCount,
    publishedCount,
    scoredProgramIds,
    programStates,
  };
}

/**
 * Filters & sorts Admin programs catalog uniformly.
 */
export function filterAndSortAdminPrograms(
  programs = [],
  {
    search = "",
    categoryId = "all",
    stageZone = "all",
    type = "all",
    status = "all",
  } = {},
) {
  const q = String(search || "").trim().toLowerCase();
  return (Array.isArray(programs) ? programs : [])
    .filter((p) => {
      if (categoryId !== "all" && p.categoryId !== categoryId) return false;
      const pStageZone =
        p.stageZone || (p.isStageItem === false ? "Off Stage" : "Stage");
      if (stageZone !== "all" && pStageZone !== stageZone) return false;
      if (type !== "all" && p.type !== type) return false;
      if (status !== "all" && (p.status || "upcoming") !== status) return false;
      if (q) {
        const hit =
          String(p.name || "").toLowerCase().includes(q) ||
          String(p.code || "").toLowerCase().includes(q) ||
          String(p.categoryName || "").toLowerCase().includes(q) ||
          String(p.stageName || "").toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    })
    .sort((a, b) =>
      String(a.code || "").localeCompare(String(b.code || ""), undefined, {
        numeric: true,
      }),
    );
}

/**
 * Compares Mark Entry drafts against saved Firestore markEntries without false positives
 * on untouched zero/empty rows. Returns count + Set of modified registration IDs.
 */
export function computeUnsavedMarkChanges(
  registrations = [],
  savedMarks = [],
  draftScores = {},
) {
  const safeRegs = Array.isArray(registrations) ? registrations : [];
  const savedMap = new Map(
    (Array.isArray(savedMarks) ? savedMarks : [])
      .filter((m) => m?.registrationId)
      .map((m) => [m.registrationId, m]),
  );
  const dirtyIds = new Set();

  const normalizeScoreToken = (val) => {
    if (val === "" || val === undefined || val === null) return "";
    const n = Number(val);
    return Number.isNaN(n) ? String(val).trim() : String(n);
  };

  const normalizeGradeToken = (val) => {
    const clean = String(val || "").trim();
    return clean === "None" ? "" : clean;
  };

  safeRegs.forEach((reg) => {
    if (!reg?.id) return;
    const saved = savedMap.get(reg.id);
    const draft = draftScores?.[reg.id] || {};
    const draftScoreTok = normalizeScoreToken(draft.score);
    const draftGradeTok = normalizeGradeToken(draft.manualGrade);
    const draftNote = String(draft.judgeNote || "").trim();

    if (!saved) {
      if (draftScoreTok !== "" || draftGradeTok !== "" || draftNote !== "") {
        dirtyIds.add(reg.id);
      }
      return;
    }

    const savedScoreTok = normalizeScoreToken(saved.score);
    const savedGradeTok = normalizeGradeToken(saved.grade);
    const savedNote = String(saved.judgeNote || "").trim();

    if (
      draftScoreTok !== savedScoreTok ||
      draftGradeTok !== savedGradeTok ||
      draftNote !== savedNote
    ) {
      dirtyIds.add(reg.id);
    }
  });

  return {
    count: dirtyIds.size,
    dirtyIds,
  };
}

/**
 * Filters Mark Entry registrations by codeLetter, participant name, chest number, or team name.
 * When blindMode is true, only matches codeLetter so participant identities remain hidden.
 */
export function filterMarkEntryRegistrations(
  registrations = [],
  teamsMapOrList = new Map(),
  searchQuery = "",
  blindMode = false,
) {
  const safeRegs = Array.isArray(registrations) ? registrations : [];
  const q = String(searchQuery || "").trim().toLowerCase();
  if (!q) return safeRegs;

  const teamsMap =
    teamsMapOrList instanceof Map
      ? teamsMapOrList
      : new Map(
          (Array.isArray(teamsMapOrList) ? teamsMapOrList : []).map((t) => [
            t.id,
            t,
          ]),
        );

  return safeRegs.filter((reg) => {
    const code = String(reg?.codeLetter || "").toLowerCase();
    if (code.includes(q)) return true;
    if (blindMode) return false;

    const team = teamsMap.get(reg?.teamId);
    const label = String(reg?.entryLabel || "").toLowerCase();
    const names = Array.isArray(reg?.studentNames)
      ? reg.studentNames.join(" ").toLowerCase()
      : "";
    const chests = Array.isArray(reg?.chestNumbers)
      ? reg.chestNumbers.join(" ").toLowerCase()
      : "";
    const teamName = String(team?.name || "").toLowerCase();
    const teamCode = String(team?.code || "").toLowerCase();

    return (
      label.includes(q) ||
      names.includes(q) ||
      chests.includes(q) ||
      teamName.includes(q) ||
      teamCode.includes(q)
    );
  });
}

/**
 * Recomputes mark updates and winner rows for a program when Settings point rules or Team names/colors change.
 * Works both from live markEntries and from seeded/legacy result documents that only store winners.
 */
export function recomputeProgramMarksAndWinners({
  program = null,
  programMarks = [],
  existingResult = null,
  registrations = [],
  students = [],
  settings = {},
  teams = [],
} = {}) {
  const programType =
    program?.type || existingResult?.programType || "individual";
  const maxMarks = Math.max(
    1,
    Math.min(
      100,
      Number(program?.maxMarks ?? existingResult?.maxMarks ?? 100),
    ),
  );
  const teamsMap =
    teams instanceof Map
      ? teams
      : new Map((Array.isArray(teams) ? teams : []).map((t) => [t.id, t]));
  const studentsById = new Map(
    (Array.isArray(students) ? students : []).map((s) => [s.id, s]),
  );
  const studentsByChest = new Map(
    (Array.isArray(students) ? students : [])
      .filter((s) => s?.chestNo)
      .map((s) => [String(s.chestNo).trim(), s]),
  );
  const regMap = new Map(
    (Array.isArray(registrations) ? registrations : []).map((r) => [r.id, r]),
  );

  const safeMarks = Array.isArray(programMarks) ? programMarks : [];

  if (safeMarks.length > 0) {
    const rawEntries = safeMarks.map((m) => {
      const reg = regMap.get(m.registrationId);
      return {
        markId: m.id,
        registrationId: m.registrationId,
        programId: m.programId || program?.id || existingResult?.programId,
        teamId: m.teamId || reg?.teamId || "",
        codeLetter: m.codeLetter || reg?.codeLetter || "",
        participantName:
          reg?.entryLabel ||
          (Array.isArray(reg?.studentNames) ? reg.studentNames.join(", ") : "") ||
          "Participant",
        chestNo: Array.isArray(reg?.chestNumbers)
          ? reg.chestNumbers.join(", ")
          : "",
        score: Number(m.score ?? 0),
        manualGrade:
          m.grade && m.grade !== "None"
            ? computeGradeFromScore(Number(m.score ?? 0), maxMarks) === m.grade
              ? ""
              : m.grade
            : "",
        judgeNote: m.judgeNote || "",
      };
    });

    const ranked = computeDenseRanksAndPoints(
      rawEntries,
      programType,
      settings,
      maxMarks,
    );

    const markUpdates = ranked.map((item) => ({
      id: item.markId || `${item.programId}_${item.registrationId}`,
      programId: item.programId,
      registrationId: item.registrationId,
      teamId: item.teamId,
      score: item.score,
      maxMarks,
      grade: item.grade || "None",
      rank: item.rank || 0,
      points: item.points || 0,
    }));

    const winners = ranked
      .filter((item) => item.rank > 0 || (item.grade && item.grade !== "None"))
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
            name:
              stu?.name ||
              names[idx] ||
              item.participantName ||
              "Participant",
            chestNo: stu?.chestNo || chest || "",
            gender: stu?.gender || program?.gender || "Mixed",
          };
        });

        const participantCount = Math.max(1, members.length || 1);
        const totalPts = Number(item.points ?? 0);
        const individualPoints =
          programType === "group"
            ? roundTwoDecimals(totalPts / participantCount)
            : roundTwoDecimals(totalPts);

        const uniqueGenders = Array.from(
          new Set(
            members.map((m) => m.gender).filter((g) => g && g !== "Mixed"),
          ),
        );
        const resolvedGender =
          uniqueGenders.length === 1
            ? uniqueGenders[0]
            : program?.gender || existingResult?.gender || "Mixed";

        return {
          rank: Number(item.rank ?? 0),
          placeLabel:
            item.rank === 1
              ? "First"
              : item.rank === 2
                ? "Second"
                : item.rank === 3
                  ? "Third"
                  : "Grade",
          grade: item.grade || "None",
          registrationId: item.registrationId || "",
          teamId: item.teamId || "",
          teamName: team?.name || "Team",
          teamColor: team?.color || "#0284C7",
          participantName: item.participantName || "Participant",
          chestNo: item.chestNo || "",
          gender: resolvedGender,
          members,
          participantCount,
          individualPoints,
          rawScore: Number(item.score ?? 0),
          score: Number(item.score ?? 0),
          points: totalPts,
        };
      });

    return { markUpdates, winners };
  }

  // Fallback for seeded/legacy results that have winner snapshots without markEntries
  const prevWinners = Array.isArray(existingResult?.winners)
    ? existingResult.winners
    : [];
  const winners = prevWinners.map((w) => {
    const team = teamsMap.get(w.teamId);
    const rank = Number(w.rank ?? 0);
    const placementPts = getPlacementPoints(rank, programType, settings);
    const participantCount = Math.max(
      1,
      Number(
        w.participantCount ??
          (Array.isArray(w.members) ? w.members.length : 1),
      ),
    );
    const individualPoints =
      programType === "group"
        ? roundTwoDecimals(placementPts / participantCount)
        : roundTwoDecimals(placementPts);

    return {
      ...w,
      teamName: team?.name || w.teamName || "Team",
      teamColor: team?.color || w.teamColor || "#0284C7",
      participantCount,
      individualPoints,
      points: placementPts,
    };
  });

  return { markUpdates: [], winners };
}

/**
 * Computes a live Melad-style operational action queue connecting Programs, Schedules, Marks, and Results.
 */
export function computeFestivalActionQueue({
  programs = [],
  registrations = [],
  schedules = [],
  markEntries = [],
  results = [],
} = {}) {
  const safePrograms = Array.isArray(programs) ? programs : [];
  const regCounts = new Map();
  (Array.isArray(registrations) ? registrations : []).forEach((r) => {
    if (!r?.programId) return;
    regCounts.set(r.programId, (regCounts.get(r.programId) || 0) + 1);
  });

  const scheduledProgramIds = new Set(
    (Array.isArray(schedules) ? schedules : [])
      .filter((s) => !s?.isBreak && s?.programId)
      .map((s) => s.programId),
  );

  const scoredProgramIds = new Set(
    (Array.isArray(markEntries) ? markEntries : [])
      .filter((m) => m?.programId)
      .map((m) => m.programId),
  );

  const resultByProgramId = new Map(
    (Array.isArray(results) ? results : [])
      .filter((r) => r?.programId || r?.id)
      .map((r) => [r.programId || r.id, r]),
  );

  const unassignedPrograms = [];
  const unscheduledPrograms = [];
  const readyToScorePrograms = [];
  const draftResultPrograms = [];

  safePrograms.forEach((p) => {
    if (!p?.id) return;
    const entryCount = regCounts.get(p.id) || 0;
    const res = resultByProgramId.get(p.id);
    const isPublished = p.status === "published" || res?.published === true;

    if (entryCount === 0 && !isPublished) {
      unassignedPrograms.push({ ...p, entryCount });
    }
    if (!scheduledProgramIds.has(p.id) && !isPublished) {
      unscheduledPrograms.push({ ...p, entryCount });
    }
    if (entryCount > 0 && !isPublished && !res && !scoredProgramIds.has(p.id)) {
      readyToScorePrograms.push({ ...p, entryCount });
    }
    if (res && res.published === false) {
      draftResultPrograms.push({ ...p, entryCount });
    }
  });

  return {
    unassignedPrograms,
    unscheduledPrograms,
    readyToScorePrograms,
    draftResultPrograms,
    counts: {
      unassigned: unassignedPrograms.length,
      unscheduled: unscheduledPrograms.length,
      readyToScore: readyToScorePrograms.length,
      draftResults: draftResultPrograms.length,
    },
  };
}
