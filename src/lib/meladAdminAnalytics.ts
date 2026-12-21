import {
  computeDenseRanksAndPoints,
  computeGradeFromScore,
  getPlacementPoints,
  roundTwoDecimals,
} from "./scoringEngine.js";
import {
  formatProgramNumber,
  sortProgramsByNumber,
} from "./programNumbering.ts";

/**
 * Pure Admin Analytics, Coverage, Bulk Student Parsing & Program Triage Helpers.
 * Zero Firebase / DOM dependencies — strictly deterministic and unit-tested.
 */

export const PROGRAM_PRESET_TEMPLATES = Object.freeze([
  {
    key: "qiraat",
    name: "Qira'at Recitation",
    code: "101",
    type: "individual",
    stageZone: "Stage",
    gender: "Mixed",
    maxMarks: 100,
    groupSize: 1,
  },
  {
    key: "hifz",
    name: "Hifz-ul-Qur'an",
    code: "102",
    type: "individual",
    stageZone: "Stage",
    gender: "Mixed",
    maxMarks: 100,
    groupSize: 1,
  },
  {
    key: "madh_song",
    name: "Madh Song (Malayalam / Arabic)",
    code: "103",
    type: "individual",
    stageZone: "Stage",
    gender: "Mixed",
    maxMarks: 100,
    groupSize: 1,
  },
  {
    key: "malayalam_speech",
    name: "Elocution (Malayalam)",
    code: "104",
    type: "individual",
    stageZone: "Stage",
    gender: "Mixed",
    maxMarks: 100,
    groupSize: 1,
  },
  {
    key: "english_speech",
    name: "Elocution (English)",
    code: "105",
    type: "individual",
    stageZone: "Stage",
    gender: "Mixed",
    maxMarks: 100,
    groupSize: 1,
  },
  {
    key: "arabic_calligraphy",
    name: "Arabic Calligraphy",
    code: "106",
    type: "individual",
    stageZone: "Off Stage",
    gender: "Mixed",
    maxMarks: 100,
    groupSize: 1,
  },
  {
    key: "essay",
    name: "Essay Writing",
    code: "107",
    type: "individual",
    stageZone: "Off Stage",
    gender: "Mixed",
    maxMarks: 100,
    groupSize: 1,
  },
  {
    key: "poster_design",
    name: "Poster & Wall Magazine",
    code: "108",
    type: "individual",
    stageZone: "Off Stage",
    gender: "Mixed",
    maxMarks: 100,
    groupSize: 1,
  },
  {
    key: "burda_group",
    name: "Burda & Madh Chorus",
    code: "109",
    type: "group",
    stageZone: "Stage",
    gender: "Mixed",
    maxMarks: 100,
    groupSize: 5,
  },
  {
    key: "seerat_quiz",
    name: "Seerat Open Quiz",
    code: "110",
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
        const numFormatted = formatProgramNumber(p.code).toLowerCase();
        const hit =
          String(p.name || "").toLowerCase().includes(q) ||
          String(p.code || "").toLowerCase().includes(q) ||
          numFormatted.includes(q) ||
          String(p.categoryName || "").toLowerCase().includes(q) ||
          String(p.stageName || "").toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    })
    .sort((a, b) => sortProgramsByNumber([a, b])[0] === a ? -1 : 1);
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

/**
 * Averages up to 5 judge score inputs into a clean score clamped within [0, maxMarks].
 */
export function computeMultiJudgeAverage(rawScores = [], maxMarks = 100) {
  const safeMax = Math.max(1, Math.min(100, Number(maxMarks || 100)));
  const cleaned = (Array.isArray(rawScores) ? rawScores : [])
    .slice(0, 5)
    .map((val) => {
      if (val === "" || val === null || val === undefined) return null;
      const n = Number(val);
      if (!Number.isFinite(n)) return null;
      return Math.max(0, Math.min(safeMax, roundTwoDecimals(n)));
    })
    .filter((v) => v !== null);

  if (cleaned.length === 0) {
    return {
      finalScore: "",
      judgeScores: [],
      enteredCount: 0,
    };
  }

  const sum = cleaned.reduce((acc, n) => acc + n, 0);
  const avg = roundTwoDecimals(sum / cleaned.length);
  return {
    finalScore: Math.max(0, Math.min(safeMax, avg)),
    judgeScores: cleaned,
    enteredCount: cleaned.length,
  };
}

/**
 * Parses "09:30 AM" or "14:15" strings into minutes since midnight for stage conflict checks.
 */
function parseClockTimeMinutes(rawTime = "") {
  const str = String(rawTime || "").trim().toUpperCase();
  if (!str) return null;
  const match = str.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/);
  if (!match) return null;
  let hours = Number(match[1]);
  const mins = Number(match[2]);
  const meridiem = match[3] || "";
  if (mins < 0 || mins > 59) return null;
  if (meridiem === "PM" && hours < 12) hours += 12;
  if (meridiem === "AM" && hours === 12) hours = 0;
  if (hours < 0 || hours > 23) return null;
  return hours * 60 + mins;
}

/**
 * Detects overlapping scheduled time slots on the same date that share enrolled students.
 */
export function detectScheduleStudentConflicts(
  schedules = [],
  registrations = [],
) {
  const safeSchedules = Array.isArray(schedules) ? schedules : [];
  const safeRegs = Array.isArray(registrations) ? registrations : [];

  const studentsByProg = new Map();
  safeRegs.forEach((r) => {
    if (!r?.programId) return;
    if (!studentsByProg.has(r.programId)) studentsByProg.set(r.programId, new Map());
    const map = studentsByProg.get(r.programId);
    const ids = Array.isArray(r.studentIds) ? r.studentIds : [];
    const names = Array.isArray(r.studentNames) ? r.studentNames : [];
    const chests = Array.isArray(r.chestNumbers) ? r.chestNumbers : [];
    ids.forEach((sid, idx) => {
      if (!sid) return;
      map.set(sid, {
        id: sid,
        name: names[idx] || r.entryLabel || sid,
        chestNo: chests[idx] || "",
      });
    });
  });

  const activeSlots = safeSchedules
    .filter((s) => s && !s.isBreak && s.programId && s.programId !== "break")
    .map((s) => {
      const startMin = parseClockTimeMinutes(s.startTime);
      const endMin = parseClockTimeMinutes(s.endTime);
      if (startMin === null) return null;
      return {
        ...s,
        dayKey: String(s.eventDate || s.dayLabel || "").trim() || "Day 1",
        startMin,
        endMin: endMin !== null && endMin > startMin ? endMin : startMin + 30,
      };
    })
    .filter(Boolean);

  const conflicts = [];
  for (let i = 0; i < activeSlots.length; i++) {
    for (let j = i + 1; j < activeSlots.length; j++) {
      const a = activeSlots[i];
      const b = activeSlots[j];
      if (a.dayKey !== b.dayKey) continue;
      if (a.programId === b.programId) continue;
      const overlaps = a.startMin < b.endMin && b.startMin < a.endMin;
      if (!overlaps) continue;

      const studsA = studentsByProg.get(a.programId);
      const studsB = studentsByProg.get(b.programId);
      if (!studsA || !studsB) continue;

      const shared = [];
      studsA.forEach((stu, sid) => {
        if (studsB.has(sid)) shared.push(stu);
      });
      if (shared.length > 0) {
        conflicts.push({
          id: `${a.id}__${b.id}`,
          dayLabel: a.dayKey,
          timeWindow: `${a.startTime || ""}${b.startTime ? ` vs ${b.startTime}` : ""}`,
          programA: a,
          programB: b,
          sharedStudents: shared,
        });
      }
    }
  }
  return conflicts;
}

/**
 * Formats a clean WhatsApp-ready winner announcement block for any program result.
 */
export function formatProgramResultWhatsAppText(result, settings = {}) {
  if (!result) return "";
  const lines = [];
  const header = [settings.festivalTitle, settings.instituteName]
    .filter(Boolean)
    .join(" · ");
  if (header) lines.push(`*${header}*`);
  lines.push(
    `*Result: ${result.programCode ? `${formatProgramNumber(result.programCode)} — ` : ""}${result.programName || "Competition"}*`,
  );
  if (result.categoryName || result.zoneType) {
    lines.push(
      `Category: ${result.categoryName || result.zoneType} (${result.stageZone || "Stage"})`,
    );
  }
  lines.push("");

  const winners = (Array.isArray(result.winners) ? result.winners : [])
    .slice()
    .sort((a, b) => {
      const ra = a.rank > 0 ? a.rank : 99;
      const rb = b.rank > 0 ? b.rank : 99;
      return ra - rb;
    });

  if (winners.length === 0) {
    lines.push("No placements recorded.");
  } else {
    winners.forEach((w) => {
      const badge =
        w.rank === 1
          ? "1st"
          : w.rank === 2
            ? "2nd"
            : w.rank === 3
              ? "3rd"
              : w.grade && w.grade !== "None"
                ? `Grade ${w.grade}`
                : "Participant";
      const chest = w.chestNo ? ` (#${w.chestNo})` : "";
      const gradeTag = w.rank > 0 && w.grade && w.grade !== "None" ? ` [${w.grade}]` : "";
      lines.push(
        `• *${badge}*: ${w.participantName || "Participant"}${chest} — ${w.teamName || "Team"}${gradeTag}`,
      );
    });
  }

  return lines.join("\n");
}

/**
 * Builds instant cross-entity universal search hits for the Admin ⌘K Command Palette.
 */
export function buildUniversalAdminSearchResults(
  rawQuery = "",
  {
    navItems = [],
    programs = [],
    students = [],
    teams = [],
    results = [],
  } = {},
) {
  const q = String(rawQuery || "").trim().toLowerCase();
  const safeNav = Array.isArray(navItems) ? navItems : [];
  if (!q) {
    return safeNav.map((item) => ({
      id: `nav:${item.to}`,
      kind: "page",
      title: item.label,
      subtitle: item.group,
      to: item.to,
      badgeKey: item.badgeKey,
      group: item.group,
    }));
  }

  const hits = [];
  safeNav.forEach((item) => {
    if (
      item.label?.toLowerCase().includes(q) ||
      item.group?.toLowerCase().includes(q) ||
      item.keywords?.toLowerCase().includes(q) ||
      item.to?.toLowerCase().includes(q)
    ) {
      hits.push({
        id: `nav:${item.to}`,
        kind: "page",
        title: item.label,
        subtitle: item.group,
        to: item.to,
        badgeKey: item.badgeKey,
        group: "Page",
      });
    }
  });

  const teamMap = new Map(
    (Array.isArray(teams) ? teams : []).map((t) => [t.id, t]),
  );

  (Array.isArray(programs) ? programs : []).forEach((p) => {
    if (
      p.name?.toLowerCase().includes(q) ||
      p.code?.toLowerCase().includes(q) ||
      p.categoryName?.toLowerCase().includes(q) ||
      p.zoneType?.toLowerCase().includes(q)
    ) {
      hits.push({
        id: `prog-entries:${p.id}`,
        kind: "program",
        title: `${p.code ? `${p.code} · ` : ""}${p.name}`,
        subtitle: `${p.categoryName || p.zoneType || "General"} · Manage Entries & Codes`,
        to: `/admin/programs?programId=${encodeURIComponent(p.id)}&view=entries`,
        group: "Entries",
      });
      hits.push({
        id: `prog-marks:${p.id}`,
        kind: "mark",
        title: `Score: ${p.code ? `${p.code} · ` : ""}${p.name}`,
        subtitle: `Open Mark Entry Sheet (${p.status || "upcoming"})`,
        to: `/admin/mark-entry?programId=${encodeURIComponent(p.id)}`,
        group: "Marks",
      });
    }
  });

  (Array.isArray(students) ? students : []).forEach((s) => {
    if (
      s.name?.toLowerCase().includes(q) ||
      String(s.chestNo || "").toLowerCase().includes(q) ||
      s.className?.toLowerCase().includes(q)
    ) {
      const team = teamMap.get(s.teamId);
      hits.push({
        id: `stu:${s.id}`,
        kind: "student",
        title: `#${s.chestNo || "—"} · ${s.name}`,
        subtitle: `${team?.name || "Team"} · ${s.className || ""} (${s.gender || "Boys"})`,
        to: `/admin/students?q=${encodeURIComponent(s.chestNo || s.name)}`,
        group: "Student",
      });
    }
  });

  (Array.isArray(teams) ? teams : []).forEach((t) => {
    if (
      t.name?.toLowerCase().includes(q) ||
      t.code?.toLowerCase().includes(q)
    ) {
      hits.push({
        id: `team:${t.id}`,
        kind: "team",
        title: `${t.name}${t.code ? ` (${t.code})` : ""}`,
        subtitle: "View team profile, coverage & entries",
        to: `/admin/programs?teamId=${encodeURIComponent(t.id)}`,
        group: "Team",
      });
    }
  });

  (Array.isArray(results) ? results : []).forEach((r) => {
    if (
      r.programName?.toLowerCase().includes(q) ||
      r.programCode?.toLowerCase().includes(q)
    ) {
      hits.push({
        id: `res:${r.programId || r.id}`,
        kind: "result",
        title: `Result: ${r.programCode ? `${formatProgramNumber(r.programCode)} · ` : ""}${r.programName}`,
        subtitle: r.published === false ? "Draft Result" : "Published Result",
        to: `/admin/results?programId=${encodeURIComponent(r.programId || r.id)}`,
        group: "Result",
      });
    }
  });

  return hits.slice(0, 18);
}

/**
 * Formats minutes since midnight cleanly as "09:30 AM" / "02:15 PM".
 */
export function formatClockTimeMinutes(totalMinutes = 540) {
  const safeMins = ((Math.round(Number(totalMinutes) || 0) % 1440) + 1440) % 1440;
  const h24 = Math.floor(safeMins / 60);
  const mins = safeMins % 60;
  const meridiem = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, "0")}:${String(mins).padStart(2, "0")} ${meridiem}`;
}

/**
 * Indexes per-student participation segmented into Stage Individual, Off-Stage Individual,
 * General, and Group buckets (preserving stage vs off-stage split for Melad quota rules).
 */
export function buildStudentParticipationBreakdownIndex(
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
    const isGeneral =
      pType === "general" ||
      prog?.categoryId === "general" ||
      prog?.zoneType === "General";
    const isStage =
      (prog?.stageZone || (prog?.isStageItem === false ? "Off Stage" : "Stage")) !==
      "Off Stage";
    const studentIds = Array.isArray(reg?.studentIds) ? reg.studentIds : [];

    studentIds.forEach((sid) => {
      if (!sid) return;
      if (!index.has(sid)) {
        index.set(sid, {
          totalCount: 0,
          individualCount: 0,
          stageIndividualCount: 0,
          offStageIndividualCount: 0,
          groupCount: 0,
          generalCount: 0,
          programIds: [],
        });
      }
      const item = index.get(sid);
      if (!item.programIds.includes(reg.programId)) {
        item.programIds.push(reg.programId);
        item.totalCount += 1;
        if (isGeneral) {
          item.generalCount += 1;
        } else if (pType === "group") {
          item.groupCount += 1;
        } else {
          item.individualCount += 1;
          if (isStage) item.stageIndividualCount += 1;
          else item.offStageIndividualCount += 1;
        }
      }
    });
  });

  return index;
}

/**
 * Evaluates whether a student can enter a given program under Settings Participation Limits
 * and optional Category individual/group caps (0 = Unlimited).
 */
export function evaluateStudentParticipationLimit({
  student = null,
  program = null,
  breakdown = null,
  participationLimits = null,
  category = null,
} = {}) {
  const counts = breakdown || {
    totalCount: 0,
    individualCount: 0,
    stageIndividualCount: 0,
    offStageIndividualCount: 0,
    groupCount: 0,
    generalCount: 0,
  };

  if (!program) {
    return {
      allowed: true,
      blocked: false,
      bucket: "individual",
      bucketLabel: "Item",
      current: 0,
      cap: 0,
      unlimited: true,
      badge: counts.totalCount > 0 ? `${counts.totalCount} items` : "Free",
      reason: "",
    };
  }

  const pType = program.type || "individual";
  const isGeneral =
    pType === "general" ||
    program.categoryId === "general" ||
    program.zoneType === "General";
  const isStage =
    (program.stageZone ||
      (program.isStageItem === false ? "Off Stage" : "Stage")) !== "Off Stage";

  let bucket = "stageIndividual";
  let bucketLabel = "Stg";
  let current = counts.stageIndividualCount || 0;
  let globalCap = 0;

  const limitsEnabled = Boolean(participationLimits?.enabled);
  const defaults = participationLimits?.defaults || {};

  if (isGeneral) {
    bucket = "generalPrograms";
    bucketLabel = "Gen";
    current = counts.generalCount || 0;
    globalCap = limitsEnabled ? Number(defaults.generalPrograms || 0) : 0;
  } else if (pType === "group") {
    bucket = "groupPrograms";
    bucketLabel = "Grp";
    current = counts.groupCount || 0;
    globalCap = limitsEnabled ? Number(defaults.groupPrograms || 0) : 0;
  } else if (!isStage) {
    bucket = "offStageIndividual";
    bucketLabel = "Off";
    current = counts.offStageIndividualCount || 0;
    globalCap = limitsEnabled ? Number(defaults.offStageIndividual || 0) : 0;
  } else {
    bucket = "stageIndividual";
    bucketLabel = "Stg";
    current = counts.stageIndividualCount || 0;
    globalCap = limitsEnabled ? Number(defaults.stageIndividual || 0) : 0;
  }

  const cleanGlobalCap =
    Number.isFinite(globalCap) && globalCap > 0 ? Math.floor(globalCap) : 0;

  // Optional category-level caps (maxIndividualPrograms / maxGroupPrograms)
  let catCap = 0;
  let catCurrent = 0;
  let catLabel = "";
  if (!isGeneral && pType === "group" && Number(category?.maxGroupPrograms || 0) > 0) {
    catCap = Math.floor(Number(category.maxGroupPrograms));
    catCurrent = counts.groupCount || 0;
    catLabel = "Category Group";
  } else if (
    !isGeneral &&
    pType !== "group" &&
    Number(category?.maxIndividualPrograms || 0) > 0
  ) {
    catCap = Math.floor(Number(category.maxIndividualPrograms));
    catCurrent = counts.individualCount || 0;
    catLabel = "Category Individual";
  }

  const globalBlocked = cleanGlobalCap > 0 && current >= cleanGlobalCap;
  const catBlocked = catCap > 0 && catCurrent >= catCap;
  const blocked = globalBlocked || catBlocked;

  const effectiveCap =
    cleanGlobalCap > 0 ? cleanGlobalCap : catCap > 0 ? catCap : 0;
  const effectiveCurrent =
    cleanGlobalCap > 0 ? current : catCap > 0 ? catCurrent : counts.totalCount || 0;

  const stuName = student?.name || "Student";
  let reason = "";
  if (globalBlocked) {
    const bucketFullName =
      bucket === "generalPrograms"
        ? "General"
        : bucket === "groupPrograms"
          ? "Group"
          : bucket === "offStageIndividual"
            ? "Off-Stage Individual"
            : "Stage Individual";
    reason = `${stuName} reached the ${bucketFullName} limit (${current}/${cleanGlobalCap}).`;
  } else if (catBlocked) {
    reason = `${stuName} reached the ${catLabel} limit (${catCurrent}/${catCap}).`;
  }

  const badge =
    effectiveCap > 0
      ? `${bucketLabel} ${effectiveCurrent}/${effectiveCap}`
      : counts.totalCount > 0
        ? `${counts.totalCount} item${counts.totalCount === 1 ? "" : "s"}`
        : "Free";

  return {
    allowed: !blocked,
    blocked,
    bucket,
    bucketLabel,
    current: effectiveCurrent,
    cap: effectiveCap,
    unlimited: effectiveCap === 0,
    badge,
    reason,
  };
}

/**
 * Computes sequential startTime / endTime values for an ordered list of stage schedule slots.
 */
export function computeTimeCascadeSlots(
  slots = [],
  {
    startTime = "09:00 AM",
    durationMinutes = 30,
    breakMinutes = 5,
  } = {},
) {
  const safeSlots = Array.isArray(slots) ? slots : [];
  const startMinInitial = parseClockTimeMinutes(startTime);
  let cursor = startMinInitial !== null ? startMinInitial : 540; // 09:00 AM fallback
  const safeDuration = Math.max(5, Math.min(240, Number(durationMinutes) || 30));
  const safeGap = Math.max(0, Math.min(120, Number(breakMinutes) || 0));

  return safeSlots.map((slot) => {
    const existingSpan =
      slot?.isBreak
        ? (() => {
            const s = parseClockTimeMinutes(slot.startTime);
            const e = parseClockTimeMinutes(slot.endTime);
            return s !== null && e !== null && e > s ? e - s : 15;
          })()
        : safeDuration;
    const slotStart = cursor;
    const slotEnd = cursor + existingSpan;
    cursor = slotEnd + safeGap;
    const startStr = formatClockTimeMinutes(slotStart);
    const endStr = formatClockTimeMinutes(slotEnd);
    return {
      id: slot.id,
      startTime: startStr,
      endTime: endStr,
      scheduledTime: `${startStr} – ${endStr}`,
    };
  });
}

/**
 * Computes Income & Expense breakdowns by category, percentages, and net balance margin.
 */
export function computeFinanceCategoryBreakdown(records = []) {
  const safeRecords = Array.isArray(records) ? records : [];
  let totalIncome = 0;
  let totalExpense = 0;
  const incomeMap = new Map();
  const expenseMap = new Map();
  const categoriesSet = new Set();

  safeRecords.forEach((rec) => {
    const amount = Math.max(0, Number(rec?.amount || 0));
    const category = String(rec?.category || "Other").trim() || "Other";
    categoriesSet.add(category);
    if (rec?.type === "income") {
      totalIncome += amount;
      const prev = incomeMap.get(category) || { category, amount: 0, count: 0 };
      incomeMap.set(category, {
        category,
        amount: prev.amount + amount,
        count: prev.count + 1,
      });
    } else {
      totalExpense += amount;
      const prev = expenseMap.get(category) || { category, amount: 0, count: 0 };
      expenseMap.set(category, {
        category,
        amount: prev.amount + amount,
        count: prev.count + 1,
      });
    }
  });

  const toSortedRows = (map, total) =>
    Array.from(map.values())
      .map((item) => ({
        ...item,
        pct: total > 0 ? Math.round((item.amount / total) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category));

  const balance = totalIncome - totalExpense;
  const netMarginPct =
    totalIncome > 0 ? Math.round((balance / totalIncome) * 100) : 0;

  return {
    totalIncome,
    totalExpense,
    balance,
    netMarginPct,
    incomeCategories: toSortedRows(incomeMap, totalIncome),
    expenseCategories: toSortedRows(expenseMap, totalExpense),
    allCategories: Array.from(categoriesSet).sort((a, b) => a.localeCompare(b)),
  };
}

/**
 * Extracts existing group squads for a team across other group competitions
 * so admins can clone a squad into a new competition with one click.
 */
export function buildGroupClonePresets(
  allRegistrations = [],
  programs = [],
  teamId = "",
  excludeProgramId = "",
) {
  if (!teamId) return [];
  const progMap = new Map(
    (Array.isArray(programs) ? programs : []).map((p) => [p.id, p]),
  );
  const seenSignatures = new Set();
  const presets = [];

  (Array.isArray(allRegistrations) ? allRegistrations : []).forEach((reg) => {
    if (reg?.teamId !== teamId) return;
    if (excludeProgramId && reg?.programId === excludeProgramId) return;
    const ids = Array.isArray(reg?.studentIds) ? reg.studentIds.filter(Boolean) : [];
    if (ids.length === 0) return;

    const prog = progMap.get(reg?.programId);
    const isGroup = prog?.type === "group" || ids.length > 1;
    if (!isGroup) return;

    const label =
      String(reg?.entryLabel || "").trim() ||
      (Array.isArray(reg?.studentNames) ? reg.studentNames.join(", ") : "Group Squad");
    const sig = `${[...ids].sort().join(",")}::${label.toLowerCase()}`;
    if (seenSignatures.has(sig)) return;
    seenSignatures.add(sig);

    presets.push({
      id: reg.id,
      label,
      programId: reg.programId,
      programCode: prog?.code || "",
      programName: prog?.name || "Group Program",
      studentIds: ids,
      studentNames: Array.isArray(reg?.studentNames) ? reg.studentNames : [],
      chestNumbers: Array.isArray(reg?.chestNumbers) ? reg.chestNumbers : [],
    });
  });

  return presets;
}

/**
 * Filters eligible students inside the Participants Entry Workbench by availability pill,
 * class dropdown, and search term (name, chest no, or class).
 */
export function filterEntriesDeskStudents(
  students = [],
  selectedIds = [],
  { availability = "all", className = "all", search = "" } = {},
) {
  const safeStudents = Array.isArray(students) ? students : [];
  const selectedSet = new Set(Array.isArray(selectedIds) ? selectedIds : []);
  const q = String(search || "").trim().toLowerCase();

  return safeStudents.filter((s) => {
    if (availability === "available" && s?.alreadyEnrolled) return false;
    if (availability === "selected" && !selectedSet.has(s?.id)) return false;
    if (className !== "all" && (s?.className || "Class 1") !== className) {
      return false;
    }
    if (!q) return true;
    return (
      String(s?.name || "").toLowerCase().includes(q) ||
      String(s?.chestNo || "").toLowerCase().includes(q) ||
      String(s?.className || "").toLowerCase().includes(q)
    );
  });
}

/**
 * Returns sorted unique class names present in a student list.
 */
export function extractUniqueStudentClasses(students = []) {
  const set = new Set();
  (Array.isArray(students) ? students : []).forEach((s) => {
    if (s?.className) set.add(String(s.className).trim());
  });
  return Array.from(set).sort((a, b) => {
    const na = parseInt(a.replace(/\D+/g, ""), 10);
    const nb = parseInt(b.replace(/\D+/g, ""), 10);
    if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
    return a.localeCompare(b);
  });
}

/**
 * Formats deterministic official certificate serial codes.
 */
export function formatCertificateSerial(item = {}, festivalId = "") {
  const prefix = festivalId === "prathibothsava" ? "PRT" : "JRB";
  const prog = String(item?.programCode || "GEN")
    .replace(/[^A-Z0-9]/gi, "")
    .toUpperCase()
    .slice(0, 8) || "GEN";
  const chest = String(item?.chestNo || item?.rank || "01")
    .replace(/[^A-Z0-9]/gi, "")
    .toUpperCase()
    .slice(0, 6) || "01";
  return `${prefix}-${prog}-${chest}`;
}

export const POSTER_THEME_PRESETS = [
  {
    id: "light",
    label: "Crystal Light",
    dark: false,
    containerClass:
      "bg-gradient-to-br from-white via-[#F0F7FF] to-[#E0F2FE] border-sky-200 text-slate-900",
    eyebrowClass: "text-[#0284C7]",
    mutedClass: "text-slate-600",
    cardClass: "border-sky-200/80 bg-white/85",
    accentScoreClass: "text-[#0369A1]",
    rankClass: "text-[#0284C7]",
    footerClass: "border-sky-200 text-slate-500",
  },
  {
    id: "dark",
    label: "Obsidian Sky",
    dark: true,
    containerClass:
      "bg-gradient-to-br from-[#071526] via-[#0B2038] to-[#0E3156] border-sky-400/25 text-white",
    eyebrowClass: "text-sky-300",
    mutedClass: "text-sky-100/75",
    cardClass: "border-sky-200/20 bg-white/10",
    accentScoreClass: "text-sky-300",
    rankClass: "text-amber-300",
    footerClass: "border-sky-200/15 text-sky-200/75",
  },
  {
    id: "emerald",
    label: "Royal Emerald",
    dark: true,
    containerClass:
      "bg-gradient-to-br from-[#052E24] via-[#064E3B] to-[#047857] border-emerald-300/25 text-white",
    eyebrowClass: "text-emerald-200",
    mutedClass: "text-emerald-100/75",
    cardClass: "border-emerald-200/20 bg-white/10",
    accentScoreClass: "text-emerald-200",
    rankClass: "text-amber-300",
    footerClass: "border-emerald-200/15 text-emerald-100/75",
  },
  {
    id: "gold",
    label: "Imperial Gold",
    dark: false,
    containerClass:
      "bg-gradient-to-br from-[#FFFDF7] via-[#FEF3C7]/65 to-[#FDE68A]/55 border-amber-300 text-slate-900",
    eyebrowClass: "text-[#B45309]",
    mutedClass: "text-slate-700",
    cardClass: "border-amber-300/70 bg-white/90",
    accentScoreClass: "text-[#92400E]",
    rankClass: "text-[#B45309]",
    footerClass: "border-amber-300/70 text-slate-600",
  },
];

export function resolvePosterThemePreset(themeId = "light") {
  return (
    POSTER_THEME_PRESETS.find((t) => t.id === themeId) || POSTER_THEME_PRESETS[0]
  );
}

/**
 * Formats a concise WhatsApp scoring invite for a panel judge with direct Focus Mode link.
 */
export function buildJudgeQueueWhatsAppInvite({
  judge = {},
  portalUrl = "",
  festivalTitle = "Festival Portal",
  instituteName = "",
  assignedPrograms = [],
} = {}) {
  const safeJudge = judge?.name || "Hon. Judge";
  const header = `*${festivalTitle}${instituteName ? ` · ${instituteName}` : ""}*`;
  const lines = [
    header,
    `Judge Scoring Desk for *${safeJudge}*${judge?.code ? ` (${judge.code})` : ""}`,
  ];
  if (Array.isArray(assignedPrograms) && assignedPrograms.length > 0) {
    lines.push(
      `Assigned Competitions (${assignedPrograms.length}): ${assignedPrograms
        .slice(0, 6)
        .map((p) => `${p.code ? `${p.code} ` : ""}${p.name}`)
        .join(", ")}${assignedPrograms.length > 6 ? "…" : ""}`,
    );
  }
  if (portalUrl) {
    lines.push(`Open Judge Scoring Queue: ${portalUrl}`);
  }
  return lines.join("\n");
}

/**
 * Formats a concise WhatsApp captain briefing for team leaders with coverage stats and link.
 */
export function buildTeamLeaderBrief({
  team = {},
  coverageRow = null,
  entriesUrl = "",
  festivalTitle = "Festival Portal",
  isPrathibothsava = false,
} = {}) {
  const lines = [
    `*${team?.name || "Team"}${team?.code ? ` (${team.code})` : ""} — ${festivalTitle}*`,
  ];
  const leaders = [];
  if (team?.boysLeader) leaders.push(`Boys Leader: ${team.boysLeader}`);
  if (!isPrathibothsava && team?.girlsLeader) {
    leaders.push(`Girls Leader: ${team.girlsLeader}`);
  }
  if (leaders.length > 0) lines.push(leaders.join(" | "));
  if (coverageRow) {
    lines.push(
      `Roster: ${coverageRow.studentCount || 0} students · ${coverageRow.entryCount || 0} entries · ${coverageRow.coveredPrograms || 0}/${coverageRow.totalPrograms || 0} items covered (${coverageRow.coveragePct || 0}%)`,
    );
    if (coverageRow.nextPendingProgramCode) {
      lines.push(`Next Pending Item: ${coverageRow.nextPendingProgramCode}`);
    }
  }
  if (entriesUrl) {
    lines.push(`Entries Desk: ${entriesUrl}`);
  }
  return lines.join("\n");
}

/**
 * Resolves all unique competition programs a student is enrolled in, sorted numerically
 * by program number (#101, #102...) along with entry code letter and team context.
 */
export function computeStudentRegisteredPrograms(
  studentId,
  registrations = [],
  programs = [],
) {
  const sid = String(studentId || "").trim();
  if (!sid) return [];
  const programsMap = new Map(
    (Array.isArray(programs) ? programs : [])
      .filter((p) => p?.id)
      .map((p) => [p.id, p]),
  );
  const seen = new Map();
  (Array.isArray(registrations) ? registrations : []).forEach((reg) => {
    const ids = Array.isArray(reg?.studentIds) ? reg.studentIds : [];
    if (!ids.includes(sid) || !reg?.programId) return;
    const prog = programsMap.get(reg.programId);
    if (!prog) return;
    if (!seen.has(prog.id)) {
      seen.set(prog.id, {
        programId: prog.id,
        code: prog.code || "",
        numberLabel: formatProgramNumber(prog.code) || "#—",
        name: prog.name || "Program",
        type: prog.type || "individual",
        categoryName: prog.categoryName || "General",
        stageZone:
          prog.stageZone || (prog.isStageItem === false ? "Off Stage" : "Stage"),
        registrationId: reg.id,
        codeLetter: reg.codeLetter || "",
        greenRoomStatus: reg.greenRoomStatus || "pending",
        entryLabel: reg.entryLabel || "",
      });
    }
  });
  return sortProgramsByNumber(
    Array.from(seen.values()).map((row) => ({ ...row, id: row.programId })),
  ).map(({ id: _ignored, ...rest }) => rest);
}

/**
 * Builds canonical deep-linked admin routes so every clickable entity (Program, Team,
 * Category, Judge, Student) navigates directly to its pre-filtered destination.
 */
export function buildAdminEntityLink(target, params = {}) {
  const baseMap = {
    participants: "/admin/programs",
    programs: "/admin/programs",
    students: "/admin/students",
    "mark-entry": "/admin/mark-entry",
    results: "/admin/results",
    schedule: "/admin/schedule",
    "top-scorers": "/admin/top-scorers",
    judges: "/admin/judges",
    teams: "/admin/teams",
  };
  const base = baseMap[target] || "/admin";
  const usp = new URLSearchParams();
  if (target === "participants" && !params.view) {
    usp.set("view", "participants");
  }
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== "") {
      usp.set(k, String(v).trim());
    }
  });
  const qs = usp.toString();
  return qs ? `${base}?${qs}` : base;
}



