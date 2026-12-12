import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import {
  auth,
  clampStr,
  db,
  handleFirestoreError,
  OperationType,
  sanitizeId,
} from "./firebase.js";
import {
  enforceClientActionQuota,
  guardPayloadObject,
  safeExternalUrl,
  safeImageSource,
  sanitizeText,
} from "./securityFirewall.js";

export const ZONE_TYPES = ["Zero Ground Zone", "Age Group", "General"];
export const STAGE_ZONES = ["Stage", "Off Stage"];
export const PROGRAM_TYPES = ["individual", "group", "general"];
export const ANNOUNCEMENT_CATEGORIES = ["General", "Schedule", "Results", "Urgent"];

export const FESTIVAL_EDITIONS = {
  jashne_rabeeh: {
    id: "jashne_rabeeh",
    label: "Jashne Rabeeh",
    festivalTitle: "Jashne Rabeeh — Milad-un-Nabi Festival",
    tagline: "Annual Qira'at, Na'at, Speech & Literary Fest",
  },
  prathibothsava: {
    id: "prathibothsava",
    label: "Prathibothsava",
    festivalTitle: "Prathibothsava — Arts & Cultural Festival",
    tagline: "Annual Literary, Stage & Creative Competitions",
  },
};

export const LOGO_SHAPES = [
  { id: "circle", label: "Circle" },
  { id: "square", label: "Square" },
  { id: "rounded", label: "Rounded Square" },
  { id: "rectangle", label: "Rectangle" },
];

export function getDefaultSettings(festivalId = "jashne_rabeeh") {
  const edition =
    FESTIVAL_EDITIONS[festivalId] || FESTIVAL_EDITIONS.jashne_rabeeh;
  return {
    instituteName: "Hidayathussibiyan Madrasa",
    festivalTitle: edition.festivalTitle,
    academicYear: "1448 AH / 2026",
    tagline: edition.tagline,
    location: "Yenmo",
    eventDate: "",
    eventTime: "",
    logoUrl: "",
    logoShape: "circle",
    firstPlacePoints: 5,
    secondPlacePoints: 3,
    thirdPlacePoints: 1,
    groupFirstPoints: 10,
    groupSecondPoints: 6,
    groupThirdPoints: 3,
    gradeAPlusPoints: 5,
    gradeAPoints: 3,
    gradeBPoints: 2,
    gradeCPoints: 1,
    allowPublicResults: true,
    allowPublicSchedule: true,
  };
}

export const DEFAULT_SETTINGS = getDefaultSettings("jashne_rabeeh");

export function makeId(prefix = "id") {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return sanitizeId(`${prefix}_${ts}_${rand}`);
}

function festCollection(festivalId, colName) {
  return collection(db, "festivals", festivalId, colName);
}

function festDoc(festivalId, colName, docId) {
  return doc(db, "festivals", festivalId, colName, docId);
}

// =====================================================
// SCORING & RANKING ENGINE
// =====================================================
export function computeGradeFromScore(score) {
  const num = Number(score);
  if (Number.isNaN(num) || num < 60) return "None";
  if (num >= 90) return "A+";
  if (num >= 80) return "A";
  if (num >= 70) return "B";
  return "C";
}

export function getGradeBonusPoints(grade, settings = DEFAULT_SETTINGS) {
  switch (grade) {
    case "A+":
      return Number(settings.gradeAPlusPoints ?? 5);
    case "A":
      return Number(settings.gradeAPoints ?? 3);
    case "B":
      return Number(settings.gradeBPoints ?? 2);
    case "C":
      return Number(settings.gradeCPoints ?? 1);
    default:
      return 0;
  }
}

export function getPlacementPoints(rank, programType, settings = DEFAULT_SETTINGS) {
  const isGroup = programType === "group";
  if (rank === 1) {
    return Number(
      isGroup
        ? (settings.groupFirstPoints ?? 10)
        : (settings.firstPlacePoints ?? 5),
    );
  }
  if (rank === 2) {
    return Number(
      isGroup
        ? (settings.groupSecondPoints ?? 6)
        : (settings.secondPlacePoints ?? 3),
    );
  }
  if (rank === 3) {
    return Number(
      isGroup
        ? (settings.groupThirdPoints ?? 3)
        : (settings.thirdPlacePoints ?? 1),
    );
  }
  return 0;
}

export function computeDenseRanksAndPoints(
  entries,
  programType = "individual",
  settings = DEFAULT_SETTINGS,
) {
  const scored = [...entries].map((entry) => ({
    ...entry,
    score: Number(entry.score ?? 0),
  }));

  scored.sort((a, b) => b.score - a.score);

  let currentRank = 0;
  let lastScore = null;

  return scored.map((entry) => {
    if (entry.score <= 0) {
      return {
        ...entry,
        rank: 0,
        grade: entry.manualGrade || "None",
        points: 0,
      };
    }

    if (lastScore === null || entry.score < lastScore) {
      currentRank += 1;
      lastScore = entry.score;
    }

    const grade = entry.manualGrade || computeGradeFromScore(entry.score);
    const rank = currentRank <= 3 ? currentRank : 0;
    const placementPts = getPlacementPoints(rank, programType, settings);
    const gradePts = getGradeBonusPoints(grade, settings);

    return {
      ...entry,
      rank,
      grade,
      points: placementPts + gradePts,
    };
  });
}

export function computeTeamLeaderboard(teams, publishedResults) {
  const map = new Map();
  teams.forEach((team) => {
    const bonus = Number(team.bonusPoints || 0);
    const deduction = Number(team.deductionPoints || 0);
    map.set(team.id, {
      ...team,
      programPoints: 0,
      bonusPoints: bonus,
      deductionPoints: deduction,
      totalPoints: bonus - deduction,
      firstCount: 0,
      secondCount: 0,
      thirdCount: 0,
      winnerCount: 0,
    });
  });

  publishedResults.forEach((res) => {
    const winners = Array.isArray(res.winners) ? res.winners : [];
    winners.forEach((w) => {
      const target = map.get(w.teamId);
      if (!target) return;
      const pts = Number(w.points || 0);
      target.programPoints += pts;
      target.totalPoints += pts;
      if (w.rank === 1) target.firstCount += 1;
      else if (w.rank === 2) target.secondCount += 1;
      else if (w.rank === 3) target.thirdCount += 1;
      if (w.rank >= 1 && w.rank <= 3) target.winnerCount += 1;
    });
  });

  return Array.from(map.values()).sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.firstCount !== a.firstCount) return b.firstCount - a.firstCount;
    return a.name.localeCompare(b.name);
  });
}

export function computeTopScorers(publishedResults) {
  const map = new Map();

  publishedResults.forEach((res) => {
    if (res.programType === "group") return;
    const winners = Array.isArray(res.winners) ? res.winners : [];
    winners.forEach((w) => {
      const key = w.chestNo || w.participantName;
      if (!key) return;
      const existing = map.get(key) || {
        key,
        name: w.participantName,
        chestNo: w.chestNo || "—",
        teamId: w.teamId,
        teamName: w.teamName,
        teamColor: w.teamColor,
        categoryId: res.categoryId,
        categoryName: res.categoryName || "General",
        zoneType: res.zoneType || "Age Group",
        gender: w.gender || res.gender || "Mixed",
        totalPoints: 0,
        wins: 0,
        firsts: 0,
        programs: [],
      };
      if (
        existing.gender === "Mixed" &&
        (w.gender || (res.gender && res.gender !== "Mixed"))
      ) {
        existing.gender = w.gender || res.gender;
      }
      existing.totalPoints += Number(w.points || 0);
      if (w.rank >= 1 && w.rank <= 3) existing.wins += 1;
      if (w.rank === 1) existing.firsts += 1;
      existing.programs.push({
        programName: res.programName,
        programCode: res.programCode || "",
        categoryName: res.categoryName || "General",
        rank: w.rank,
        grade: w.grade,
        points: w.points,
      });
      map.set(key, existing);
    });
  });

  return Array.from(map.values()).sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.firsts !== a.firsts) return b.firsts - a.firsts;
    return a.name.localeCompare(b.name);
  });
}

// =====================================================
// SETTINGS (ISOLATED PER FESTIVAL EDITION)
// =====================================================
export function subscribeSettings(festivalId, onData, onError) {
  const path = `festivals/${festivalId}/settings/institution`;
  const defaults = getDefaultSettings(festivalId);
  return onSnapshot(
    festDoc(festivalId, "settings", "institution"),
    (snap) => {
      if (!snap.exists()) {
        onData(defaults);
      } else {
        onData({ ...defaults, ...snap.data() });
      }
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.GET, path);
    },
  );
}

export async function saveSettings(festivalId, input) {
  const path = `festivals/${festivalId}/settings/institution`;
  const defaults = getDefaultSettings(festivalId);
  const payload = guardPayloadObject({
    instituteName: clampStr(input.instituteName || defaults.instituteName, 120),
    festivalTitle: clampStr(input.festivalTitle || defaults.festivalTitle, 120),
    academicYear: clampStr(input.academicYear || defaults.academicYear, 40),
    tagline: clampStr(input.tagline || "", 200),
    location: clampStr(input.location || "", 120),
    eventDate: clampStr(input.eventDate || "", 80),
    eventTime: clampStr(input.eventTime || "", 80),
    logoUrl: safeImageSource(input.logoUrl || "", 145000),
    logoShape: ["circle", "square", "rectangle", "rounded"].includes(input.logoShape)
      ? input.logoShape
      : "circle",
    firstPlacePoints: Number(input.firstPlacePoints ?? 5),
    secondPlacePoints: Number(input.secondPlacePoints ?? 3),
    thirdPlacePoints: Number(input.thirdPlacePoints ?? 1),
    groupFirstPoints: Number(input.groupFirstPoints ?? 10),
    groupSecondPoints: Number(input.groupSecondPoints ?? 6),
    groupThirdPoints: Number(input.groupThirdPoints ?? 3),
    gradeAPlusPoints: Number(input.gradeAPlusPoints ?? 5),
    gradeAPoints: Number(input.gradeAPoints ?? 3),
    gradeBPoints: Number(input.gradeBPoints ?? 2),
    gradeCPoints: Number(input.gradeCPoints ?? 1),
    allowPublicResults: Boolean(input.allowPublicResults ?? true),
    allowPublicSchedule: Boolean(input.allowPublicSchedule ?? true),
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(festDoc(festivalId, "settings", "institution"), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// =====================================================
// ISOLATED COLLECTION SUBSCRIPTIONS & QUERIES
// =====================================================
export function subscribePublicCollection(
  festivalId,
  colName,
  onData,
  maxItems = 200,
  onError,
) {
  const path = `festivals/${festivalId}/${colName}`;
  const q = query(festCollection(festivalId, colName), limit(maxItems));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, path);
    },
  );
}

export function subscribePublishedResults(
  festivalId,
  onData,
  maxItems = 250,
  onError,
) {
  const path = `festivals/${festivalId}/results`;
  const q = query(
    festCollection(festivalId, "results"),
    where("published", "==", true),
    limit(maxItems),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      items.sort((a, b) => {
        const ta = a.updatedAt?.toMillis?.() ?? 0;
        const tb = b.updatedAt?.toMillis?.() ?? 0;
        return tb - ta;
      });
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, path);
    },
  );
}

export async function listCollectionOnce(
  festivalId,
  colName,
  constraints = [],
  maxItems = 300,
) {
  const path = `festivals/${festivalId}/${colName}`;
  try {
    const q = query(
      festCollection(festivalId, colName),
      ...constraints,
      limit(maxItems),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

// =====================================================
// TEAMS CRUD
// =====================================================
export async function saveTeam(festivalId, teamId, input, isNew = false) {
  const id = sanitizeId(teamId || makeId("team"));
  const path = `festivals/${festivalId}/teams/${id}`;
  try {
    if (isNew) {
      await setDoc(festDoc(festivalId, "teams", id), {
        name: clampStr(input.name, 100),
        code: clampStr(input.code, 20),
        color: clampStr(input.color || "#0284C7", 20),
        leaderName: clampStr(input.leaderName || "", 100),
        bonusPoints: Number(input.bonusPoints ?? 0),
        deductionPoints: Number(input.deductionPoints ?? 0),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(festDoc(festivalId, "teams", id), {
        name: clampStr(input.name, 100),
        code: clampStr(input.code, 20),
        color: clampStr(input.color || "#0284C7", 20),
        leaderName: clampStr(input.leaderName || "", 100),
        bonusPoints: Number(input.bonusPoints ?? 0),
        deductionPoints: Number(input.deductionPoints ?? 0),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(
      err,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      path,
    );
  }
}

export async function deleteTeam(festivalId, teamId) {
  const id = sanitizeId(teamId);
  try {
    await deleteDoc(festDoc(festivalId, "teams", id));
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `festivals/${festivalId}/teams/${id}`,
    );
  }
}

// =====================================================
// CATEGORIES CRUD
// =====================================================
export async function saveCategory(festivalId, categoryId, input, isNew = false) {
  const id = sanitizeId(categoryId || makeId("cat"));
  const path = `festivals/${festivalId}/categories/${id}`;
  const zoneType = ZONE_TYPES.includes(input.zoneType)
    ? input.zoneType
    : "Age Group";
  try {
    if (isNew) {
      await setDoc(festDoc(festivalId, "categories", id), {
        name: clampStr(input.name, 80),
        code: clampStr(input.code, 20),
        zoneType,
        classes: clampStr(input.classes || "", 120),
        maxIndividualPrograms: Number(input.maxIndividualPrograms ?? 3),
        maxGroupPrograms: Number(input.maxGroupPrograms ?? 2),
        sortOrder: Number(input.sortOrder ?? 1),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(festDoc(festivalId, "categories", id), {
        name: clampStr(input.name, 80),
        code: clampStr(input.code, 20),
        zoneType,
        classes: clampStr(input.classes || "", 120),
        maxIndividualPrograms: Number(input.maxIndividualPrograms ?? 3),
        maxGroupPrograms: Number(input.maxGroupPrograms ?? 2),
        sortOrder: Number(input.sortOrder ?? 1),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(
      err,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      path,
    );
  }
}

export async function deleteCategory(festivalId, categoryId) {
  const id = sanitizeId(categoryId);
  try {
    await deleteDoc(festDoc(festivalId, "categories", id));
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `festivals/${festivalId}/categories/${id}`,
    );
  }
}

// =====================================================
// MELAD ZONE-ALIGNED CHEST NUMBER ENGINE
// =====================================================
export function sortCategoriesZoneFirst(categories = []) {
  const zoneRank = (zt) => {
    if (zt === "Zero Ground Zone") return 0;
    if (zt === "General") return 2;
    return 1;
  };
  return [...categories].sort((a, b) => {
    const zr = zoneRank(a?.zoneType) - zoneRank(b?.zoneType);
    if (zr !== 0) return zr;
    const so = (a?.sortOrder ?? 999) - (b?.sortOrder ?? 999);
    if (so !== 0) return so;
    return String(a?.name || "").localeCompare(String(b?.name || ""));
  });
}

export function compareClassNames(classA = "", classB = "") {
  const a = String(classA || "").trim();
  const b = String(classB || "").trim();
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;

  const isPrePrimary = (val) =>
    /\b(kg|lkg|ukg|nursery|pre|zero)\b/i.test(val);
  const pa = isPrePrimary(a) ? 0 : 1;
  const pb = isPrePrimary(b) ? 0 : 1;
  if (pa !== pb) return pa - pb;

  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

export function getCategorySeriesBase(categoryId, categories = []) {
  const ordered = sortCategoriesZoneFirst(categories);
  const idx = ordered.findIndex((c) => c.id === categoryId);
  if (idx >= 0) {
    return (idx + 1) * 100;
  }
  return 100;
}

export function computeAlignedChestNumber({
  categoryId,
  students = [],
  categories = [],
  excludeStudentId = "",
}) {
  const base = getCategorySeriesBase(categoryId, categories);
  const occupied = new Set(
    students
      .filter((s) => s.id !== excludeStudentId)
      .map((s) => String(s.chestNo || "").trim())
      .filter(Boolean),
  );

  // Follow entry order sequentially within the zone/category block (no Boys-first split)
  const inSeries = students.filter((s) => {
    if (s.id === excludeStudentId || s.categoryId !== categoryId) return false;
    const n = parseInt(String(s.chestNo || "").replace(/\D/g, ""), 10);
    return !Number.isNaN(n) && n >= base && n < base + 100;
  });

  const maxInSeries = inSeries.reduce((max, s) => {
    const n = parseInt(String(s.chestNo || "").replace(/\D/g, ""), 10);
    return !Number.isNaN(n) && n > max ? n : max;
  }, base);

  let candidate = maxInSeries + 1;
  while (occupied.has(String(candidate))) {
    candidate += 1;
  }
  return String(candidate);
}

export async function autoAlignStudentsChestNumbers(
  festivalId,
  students = [],
  categories = [],
) {
  const orderedCats = sortCategoriesZoneFirst(categories);
  const catRank = (cid) => {
    const idx = orderedCats.findIndex((c) => c.id === cid);
    return idx >= 0 ? idx : 999;
  };
  const getCreatedMs = (s) => {
    if (typeof s.createdAt?.toMillis === "function") return s.createdAt.toMillis();
    if (typeof s.createdAt?.seconds === "number") return s.createdAt.seconds * 1000;
    return Number.MAX_SAFE_INTEGER;
  };

  // Preserve original array index as final tie-breaker for entry order
  const indexed = students.map((s, idx) => ({ s, idx }));
  indexed.sort((a, b) => {
    // 1. Zone First (Zero Ground Zone first -> Age Groups -> General)
    const cd = catRank(a.s.categoryId) - catRank(b.s.categoryId);
    if (cd !== 0) return cd;

    // 2. Class-wise grouping within the zone so classes don't mix up
    const cld = compareClassNames(a.s.className, b.s.className);
    if (cld !== 0) return cld;

    // 3. Entry order (how participants were entered; no Boys-first or name-mix shuffle)
    const td = getCreatedMs(a.s) - getCreatedMs(b.s);
    if (td !== 0) return td;

    const chA = parseInt(String(a.s.chestNo || "").replace(/\D/g, ""), 10);
    const chB = parseInt(String(b.s.chestNo || "").replace(/\D/g, ""), 10);
    if (!Number.isNaN(chA) && !Number.isNaN(chB) && chA !== chB) {
      return chA - chB;
    }

    return a.idx - b.idx;
  });

  const usedNumbers = new Set();
  const seriesCounters = new Map();
  const updates = [];

  for (const { s } of indexed) {
    const base = getCategorySeriesBase(s.categoryId, orderedCats);
    let nextNum = seriesCounters.get(base) ?? base + 1;
    while (usedNumbers.has(String(nextNum))) {
      nextNum += 1;
    }
    const nextChestNo = String(nextNum);
    usedNumbers.add(nextChestNo);
    seriesCounters.set(base, nextNum + 1);
    if (String(s.chestNo || "").trim() !== nextChestNo) {
      updates.push({ id: s.id, chestNo: nextChestNo });
    }
  }

  for (let i = 0; i < updates.length; i += 200) {
    const batch = writeBatch(db);
    updates.slice(i, i + 200).forEach((u) => {
      batch.update(festDoc(festivalId, "students", u.id), {
        chestNo: u.chestNo,
        updatedAt: serverTimestamp(),
      });
    });
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `festivals/${festivalId}/students`,
      );
    }
  }

  return updates.length;
}

// =====================================================
// STUDENTS CRUD
// =====================================================
export async function saveStudent(festivalId, studentId, input, isNew = false) {
  const id = sanitizeId(studentId || makeId("stu"));
  const path = `festivals/${festivalId}/students/${id}`;
  const cleanChestNo = clampStr(input.chestNo, 30);
  if (!cleanChestNo) {
    throw new Error("Chest number is required.");
  }

  const dupSnap = await getDocs(
    query(
      festCollection(festivalId, "students"),
      where("chestNo", "==", cleanChestNo),
      limit(2),
    ),
  );
  const conflict = dupSnap.docs.find((d) => d.id !== id);
  if (conflict) {
    throw new Error(
      `Chest number ${cleanChestNo} is already assigned to ${conflict.data()?.name || "another student"}.`,
    );
  }

  try {
    if (isNew) {
      await setDoc(festDoc(festivalId, "students", id), {
        name: clampStr(input.name, 120),
        chestNo: cleanChestNo,
        teamId: sanitizeId(input.teamId),
        categoryId: sanitizeId(input.categoryId),
        className: clampStr(input.className || "", 60),
        gender: ["Boys", "Girls", "Other"].includes(input.gender)
          ? input.gender
          : "Boys",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(festDoc(festivalId, "students", id), {
        name: clampStr(input.name, 120),
        chestNo: cleanChestNo,
        teamId: sanitizeId(input.teamId),
        categoryId: sanitizeId(input.categoryId),
        className: clampStr(input.className || "", 60),
        gender: ["Boys", "Girls", "Other"].includes(input.gender)
          ? input.gender
          : "Boys",
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(
      err,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      path,
    );
  }
}

export async function bulkCreateStudents(festivalId, rows) {
  const batch = writeBatch(db);
  const limited = rows.slice(0, 100);
  limited.forEach((row) => {
    const id = makeId("stu");
    batch.set(festDoc(festivalId, "students", id), {
      name: clampStr(row.name, 120),
      chestNo: clampStr(row.chestNo, 30),
      teamId: sanitizeId(row.teamId),
      categoryId: sanitizeId(row.categoryId),
      className: clampStr(row.className || "", 60),
      gender: ["Boys", "Girls", "Other"].includes(row.gender)
        ? row.gender
        : "Boys",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
  try {
    await batch.commit();
    return limited.length;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `festivals/${festivalId}/students`,
    );
  }
}

export async function deleteStudent(festivalId, studentId) {
  const id = sanitizeId(studentId);
  try {
    await deleteDoc(festDoc(festivalId, "students", id));
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `festivals/${festivalId}/students/${id}`,
    );
  }
}

// =====================================================
// PROGRAMS CRUD
// =====================================================
export async function saveProgram(festivalId, programId, input, isNew = false) {
  const id = sanitizeId(programId || makeId("prog"));
  const path = `festivals/${festivalId}/programs/${id}`;
  const programType = PROGRAM_TYPES.includes(input.type)
    ? input.type
    : "individual";
  const stageZone = STAGE_ZONES.includes(input.stageZone)
    ? input.stageZone
    : input.isStageItem === false
      ? "Off Stage"
      : "Stage";
  const zoneType = ZONE_TYPES.includes(input.zoneType)
    ? input.zoneType
    : programType === "general" || input.categoryId === "general"
      ? "General"
      : "Age Group";
  const basePayload = {
    name: clampStr(input.name, 140),
    code: clampStr(input.code, 30),
    type: programType,
    categoryId: clampStr(input.categoryId, 128),
    categoryName: clampStr(input.categoryName || "", 80),
    zoneType,
    stageZone,
    gender: ["Boys", "Girls", "Mixed"].includes(input.gender)
      ? input.gender
      : "Mixed",
    stageName: clampStr(input.stageName || "", 80),
    scheduledTime: clampStr(input.scheduledTime || "", 80),
    maxParticipantsPerTeam: Math.max(
      1,
      Math.min(50, Number(input.maxParticipantsPerTeam ?? 2)),
    ),
    groupSize: Math.max(1, Math.min(30, Number(input.groupSize ?? 1))),
    isStageItem: stageZone === "Stage",
    status: ["upcoming", "ongoing", "completed", "published"].includes(
      input.status,
    )
      ? input.status
      : "upcoming",
    updatedAt: serverTimestamp(),
  };

  try {
    if (isNew) {
      await setDoc(festDoc(festivalId, "programs", id), {
        ...basePayload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(festDoc(festivalId, "programs", id), basePayload);
    }
    return id;
  } catch (err) {
    handleFirestoreError(
      err,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      path,
    );
  }
}

export async function deleteProgram(festivalId, programId) {
  const id = sanitizeId(programId);
  try {
    await deleteDoc(festDoc(festivalId, "programs", id));
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `festivals/${festivalId}/programs/${id}`,
    );
  }
}

// =====================================================
// REGISTRATIONS CRUD
// =====================================================
export async function saveRegistration(
  festivalId,
  registrationId,
  input,
  isNew = false,
) {
  const id = sanitizeId(registrationId || makeId("reg"));
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error("Authentication required");
  const path = `festivals/${festivalId}/registrations/${id}`;

  const studentIds = (input.studentIds || [])
    .slice(0, 20)
    .map((s) => sanitizeId(s));
  const studentNames = (input.studentNames || [])
    .slice(0, 20)
    .map((s) => clampStr(s, 100));
  const chestNumbers = (input.chestNumbers || [])
    .slice(0, 20)
    .map((s) => clampStr(s, 30));

  try {
    if (isNew) {
      await setDoc(festDoc(festivalId, "registrations", id), {
        programId: sanitizeId(input.programId),
        teamId: sanitizeId(input.teamId),
        categoryId: clampStr(input.categoryId, 128),
        studentIds,
        studentNames,
        chestNumbers,
        entryLabel: clampStr(input.entryLabel || studentNames.join(", "), 140),
        codeLetter: clampStr(input.codeLetter || "", 16),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(festDoc(festivalId, "registrations", id), {
        studentIds,
        studentNames,
        chestNumbers,
        entryLabel: clampStr(input.entryLabel || studentNames.join(", "), 140),
        codeLetter: clampStr(input.codeLetter || "", 16),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(
      err,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      path,
    );
  }
}

export async function deleteRegistration(festivalId, registrationId) {
  const id = sanitizeId(registrationId);
  try {
    await deleteDoc(festDoc(festivalId, "registrations", id));
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `festivals/${festivalId}/registrations/${id}`,
    );
  }
}

// =====================================================
// MARK ENTRIES & RESULT PUBLISHING
// =====================================================
export async function saveMarkEntry(festivalId, entry) {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error("Authentication required");
  const id = sanitizeId(`${entry.programId}_${entry.registrationId}`);
  const path = `festivals/${festivalId}/markEntries/${id}`;

  try {
    const existing = await getDoc(festDoc(festivalId, "markEntries", id));
    if (existing.exists()) {
      await updateDoc(festDoc(festivalId, "markEntries", id), {
        codeLetter: clampStr(entry.codeLetter || "", 16),
        score: Math.max(0, Math.min(100, Number(entry.score ?? 0))),
        grade: ["A+", "A", "B", "C", "None"].includes(entry.grade)
          ? entry.grade
          : "None",
        rank: Math.max(0, Math.min(500, Number(entry.rank ?? 0))),
        points: Math.max(0, Math.min(500, Number(entry.points ?? 0))),
        judgeNote: clampStr(entry.judgeNote || "", 240),
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(festDoc(festivalId, "markEntries", id), {
        programId: sanitizeId(entry.programId),
        registrationId: sanitizeId(entry.registrationId),
        teamId: sanitizeId(entry.teamId),
        codeLetter: clampStr(entry.codeLetter || "", 16),
        score: Math.max(0, Math.min(100, Number(entry.score ?? 0))),
        grade: ["A+", "A", "B", "C", "None"].includes(entry.grade)
          ? entry.grade
          : "None",
        rank: Math.max(0, Math.min(500, Number(entry.rank ?? 0))),
        points: Math.max(0, Math.min(500, Number(entry.points ?? 0))),
        judgeNote: clampStr(entry.judgeNote || "", 240),
        updatedBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteMarkEntry(festivalId, entryId) {
  const id = sanitizeId(entryId);
  try {
    await deleteDoc(festDoc(festivalId, "markEntries", id));
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `festivals/${festivalId}/markEntries/${id}`,
    );
  }
}

export async function publishProgramResult(
  festivalId,
  { program, winners, published = true },
) {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error("Authentication required");
  const progId = sanitizeId(program.id);
  const path = `festivals/${festivalId}/results/${progId}`;

  const cleanWinners = winners.slice(0, 20).map((w) => ({
    rank: Number(w.rank ?? 0),
    placeLabel:
      w.rank === 1
        ? "First"
        : w.rank === 2
          ? "Second"
          : w.rank === 3
            ? "Third"
            : "Grade",
    grade: clampStr(w.grade || "None", 10),
    registrationId: clampStr(w.registrationId || "", 128),
    teamId: clampStr(w.teamId || "", 128),
    teamName: clampStr(w.teamName || "", 100),
    teamColor: clampStr(w.teamColor || "#0284C7", 20),
    participantName: clampStr(w.participantName || "", 140),
    chestNo: clampStr(w.chestNo || "", 30),
    score: Number(w.score ?? 0),
    points: Number(w.points ?? 0),
  }));

  const programType = PROGRAM_TYPES.includes(program.type)
    ? program.type
    : "individual";
  const stageZone = STAGE_ZONES.includes(program.stageZone)
    ? program.stageZone
    : program.isStageItem === false
      ? "Off Stage"
      : "Stage";
  const zoneType = ZONE_TYPES.includes(program.zoneType)
    ? program.zoneType
    : programType === "general" || program.categoryId === "general"
      ? "General"
      : "Age Group";

  try {
    const existing = await getDoc(festDoc(festivalId, "results", progId));
    if (existing.exists()) {
      await updateDoc(festDoc(festivalId, "results", progId), {
        programName: clampStr(program.name, 140),
        programCode: clampStr(program.code, 30),
        programType,
        categoryId: clampStr(program.categoryId, 128),
        categoryName: clampStr(program.categoryName || "", 80),
        zoneType,
        stageZone,
        gender: ["Boys", "Girls", "Mixed"].includes(program.gender)
          ? program.gender
          : "Mixed",
        published: Boolean(published),
        winners: cleanWinners,
        publishedBy: uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(festDoc(festivalId, "results", progId), {
        programId: progId,
        programName: clampStr(program.name, 140),
        programCode: clampStr(program.code, 30),
        programType,
        categoryId: clampStr(program.categoryId, 128),
        categoryName: clampStr(program.categoryName || "", 80),
        zoneType,
        stageZone,
        gender: ["Boys", "Girls", "Mixed"].includes(program.gender)
          ? program.gender
          : "Mixed",
        published: Boolean(published),
        winners: cleanWinners,
        publishedBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await updateDoc(festDoc(festivalId, "programs", progId), {
      status: published ? "published" : "completed",
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteResult(festivalId, programId) {
  const id = sanitizeId(programId);
  try {
    await deleteDoc(festDoc(festivalId, "results", id));
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `festivals/${festivalId}/results/${id}`,
    );
  }
}

// =====================================================
// SCHEDULES CRUD
// =====================================================
export async function saveScheduleItem(
  festivalId,
  scheduleId,
  input,
  isNew = false,
) {
  const id = sanitizeId(scheduleId || makeId("sch"));
  const path = `festivals/${festivalId}/schedules/${id}`;
  const payload = {
    programId: clampStr(input.programId || "custom", 128),
    programName: clampStr(input.programName, 140),
    categoryName: clampStr(input.categoryName || "", 80),
    stageName: clampStr(input.stageName, 80),
    dayLabel: clampStr(input.dayLabel, 60),
    startTime: clampStr(input.startTime, 30),
    endTime: clampStr(input.endTime || "", 30),
    status: ["scheduled", "live", "completed"].includes(input.status)
      ? input.status
      : "scheduled",
    sortOrder: Number(input.sortOrder ?? 1),
    updatedAt: serverTimestamp(),
  };
  try {
    if (isNew) {
      await setDoc(festDoc(festivalId, "schedules", id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(festDoc(festivalId, "schedules", id), payload);
    }
    return id;
  } catch (err) {
    handleFirestoreError(
      err,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      path,
    );
  }
}

export async function deleteScheduleItem(festivalId, scheduleId) {
  const id = sanitizeId(scheduleId);
  try {
    await deleteDoc(festDoc(festivalId, "schedules", id));
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `festivals/${festivalId}/schedules/${id}`,
    );
  }
}

// =====================================================
// FINANCE RECORDS CRUD
// =====================================================
export async function saveFinanceRecord(
  festivalId,
  recordId,
  input,
  isNew = false,
) {
  const id = sanitizeId(recordId || makeId("fin"));
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error("Authentication required");
  const path = `festivals/${festivalId}/financeRecords/${id}`;

  try {
    if (isNew) {
      await setDoc(festDoc(festivalId, "financeRecords", id), {
        type: input.type === "income" ? "income" : "expense",
        title: clampStr(input.title, 140),
        category: clampStr(input.category, 60),
        amount: Math.max(0, Number(input.amount ?? 0)),
        date: clampStr(input.date, 30),
        notes: clampStr(input.notes || "", 300),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(festDoc(festivalId, "financeRecords", id), {
        type: input.type === "income" ? "income" : "expense",
        title: clampStr(input.title, 140),
        category: clampStr(input.category, 60),
        amount: Math.max(0, Number(input.amount ?? 0)),
        date: clampStr(input.date, 30),
        notes: clampStr(input.notes || "", 300),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(
      err,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      path,
    );
  }
}

export async function deleteFinanceRecord(festivalId, recordId) {
  const id = sanitizeId(recordId);
  try {
    await deleteDoc(festDoc(festivalId, "financeRecords", id));
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `festivals/${festivalId}/financeRecords/${id}`,
    );
  }
}

// =====================================================
// PUBLIC ANNOUNCEMENTS CRUD & SUBSCRIPTION
// =====================================================
export function subscribePublishedAnnouncements(
  festivalId,
  onData,
  maxItems = 50,
  onError,
) {
  const path = `festivals/${festivalId}/announcements`;
  const q = query(
    festCollection(festivalId, "announcements"),
    where("published", "==", true),
    limit(maxItems),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      items.sort((a, b) => {
        if (Boolean(b.pinned) !== Boolean(a.pinned)) {
          return b.pinned ? 1 : -1;
        }
        const ta = a.updatedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0;
        const tb = b.updatedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0;
        return tb - ta;
      });
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, path);
    },
  );
}

export async function saveAnnouncement(
  festivalId,
  announcementId,
  input,
  isNew = false,
) {
  const id = sanitizeId(announcementId || makeId("ann"));
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error("Super Admin authentication required");
  const path = `festivals/${festivalId}/announcements/${id}`;
  const category = ANNOUNCEMENT_CATEGORIES.includes(input.category)
    ? input.category
    : "General";

  const safeAttachmentUrl = safeExternalUrl(input.attachmentUrl || "", 500);
  if (input.attachmentUrl && String(input.attachmentUrl).trim() && !safeAttachmentUrl) {
    throw new Error("Blocked by firewall: Attachment URL must be a valid public http(s) address.");
  }

  try {
    if (isNew) {
      await setDoc(festDoc(festivalId, "announcements", id), guardPayloadObject({
        title: sanitizeText(input.title, 160),
        body: sanitizeText(input.body, 2000, true),
        category,
        dateLabel: sanitizeText(input.dateLabel || "", 60),
        attachmentUrl: safeAttachmentUrl,
        attachmentLabel: sanitizeText(input.attachmentLabel || "", 80),
        pinned: Boolean(input.pinned),
        published: Boolean(input.published ?? true),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }));
    } else {
      await updateDoc(festDoc(festivalId, "announcements", id), guardPayloadObject({
        title: sanitizeText(input.title, 160),
        body: sanitizeText(input.body, 2000, true),
        category,
        dateLabel: sanitizeText(input.dateLabel || "", 60),
        attachmentUrl: safeAttachmentUrl,
        attachmentLabel: sanitizeText(input.attachmentLabel || "", 80),
        pinned: Boolean(input.pinned),
        published: Boolean(input.published ?? true),
        updatedAt: serverTimestamp(),
      }));
    }
    return id;
  } catch (err) {
    handleFirestoreError(
      err,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      path,
    );
  }
}

export async function deleteAnnouncement(festivalId, announcementId) {
  const id = sanitizeId(announcementId);
  try {
    await deleteDoc(festDoc(festivalId, "announcements", id));
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `festivals/${festivalId}/announcements/${id}`,
    );
  }
}

// =====================================================
// ADMIN LIST & ACCESS REQUEST MANAGEMENT
// =====================================================
export async function listAdmins() {
  try {
    const snap = await getDocs(query(collection(db, "admins"), limit(50)));
    return snap.docs.map((d) => ({
      id: d.id,
      role: "admin",
      ...d.data(),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, "admins");
  }
}

export async function saveAdmin({
  uid,
  email,
  displayName = "",
  role = "admin",
}) {
  const cleanUid = sanitizeId(uid);
  const currentUid = auth.currentUser?.uid;
  if (!currentUid) throw new Error("Super Admin authentication required");
  if (!cleanUid) throw new Error("Valid Firebase User UID is required");
  const safeRole = role === "super_admin" ? "super_admin" : "admin";

  try {
    await setDoc(doc(db, "admins", cleanUid), {
      uid: cleanUid,
      email: clampStr(email, 160).toLowerCase(),
      displayName: clampStr(displayName, 120),
      role: safeRole,
      createdBy: currentUid,
      createdAt: serverTimestamp(),
    });
    return cleanUid;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `admins/${cleanUid}`);
  }
}

export async function updateAdminRole(uid, nextRole, displayName = undefined) {
  const id = sanitizeId(uid);
  const safeRole = nextRole === "super_admin" ? "super_admin" : "admin";
  try {
    const payload = { role: safeRole };
    if (typeof displayName === "string") {
      payload.displayName = clampStr(displayName, 120);
    }
    await updateDoc(doc(db, "admins", id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `admins/${id}`);
  }
}

export async function deleteAdmin(uid) {
  const id = sanitizeId(uid);
  try {
    await deleteDoc(doc(db, "admins", id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `admins/${id}`);
  }
}

export async function getMyAdminRequest(uid) {
  const id = sanitizeId(uid);
  if (!id) return null;
  try {
    const snap = await getDoc(doc(db, "adminRequests", id));
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `adminRequests/${id}`);
  }
}

export async function submitAdminRequest({ message = "" } = {}) {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error("Please sign in with a verified Google account first.");
  }
  enforceClientActionQuota("admin_request_submit", 4, 60000);
  const uid = sanitizeId(user.uid);
  const path = `adminRequests/${uid}`;
  const cleanMessage = sanitizeText(message, 500, true);
  const cleanName = sanitizeText(user.displayName || "", 120);
  const verifiedEmail = sanitizeText(user.email || "", 160);

  try {
    const existing = await getDoc(doc(db, "adminRequests", uid));
    if (existing.exists()) {
      await updateDoc(doc(db, "adminRequests", uid), {
        displayName: cleanName,
        message: cleanMessage,
        status: "pending",
        assignedRole: "none",
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, "adminRequests", uid), {
        uid,
        email: verifiedEmail,
        displayName: cleanName,
        message: cleanMessage,
        status: "pending",
        assignedRole: "none",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return uid;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeAdminRequests(onData, maxItems = 50) {
  const path = "adminRequests";
  const q = query(collection(db, "adminRequests"), limit(maxItems));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      const rank = (s) => (s === "pending" ? 0 : s === "approved" ? 1 : 2);
      rows.sort((a, b) => {
        const rd = rank(a.status) - rank(b.status);
        if (rd !== 0) return rd;
        const ta = a.updatedAt?.toMillis?.() ?? 0;
        const tb = b.updatedAt?.toMillis?.() ?? 0;
        return tb - ta;
      });
      onData(rows);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    },
  );
}

export async function approveAdminRequest(requestDoc, role = "admin") {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid) throw new Error("Super Admin authentication required");
  const targetUid = sanitizeId(requestDoc?.uid || requestDoc?.id);
  if (!targetUid) throw new Error("Invalid applicant UID");
  const safeRole = role === "super_admin" ? "super_admin" : "admin";

  try {
    const batch = writeBatch(db);
    const existingAdmin = await getDoc(doc(db, "admins", targetUid));
    if (existingAdmin.exists()) {
      batch.update(doc(db, "admins", targetUid), {
        role: safeRole,
        displayName: clampStr(requestDoc.displayName || "", 120),
      });
    } else {
      batch.set(doc(db, "admins", targetUid), {
        uid: targetUid,
        email: clampStr(requestDoc.email || "", 160).toLowerCase(),
        displayName: clampStr(requestDoc.displayName || "", 120),
        role: safeRole,
        createdBy: currentUid,
        createdAt: serverTimestamp(),
      });
    }

    batch.update(doc(db, "adminRequests", targetUid), {
      status: "approved",
      assignedRole: safeRole,
      reviewedBy: currentUid,
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `adminRequests/${targetUid}`,
    );
  }
}

export async function rejectAdminRequest(requestDoc) {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid) throw new Error("Super Admin authentication required");
  const targetUid = sanitizeId(requestDoc?.uid || requestDoc?.id);
  if (!targetUid) throw new Error("Invalid applicant UID");

  try {
    await updateDoc(doc(db, "adminRequests", targetUid), {
      status: "rejected",
      assignedRole: "none",
      reviewedBy: currentUid,
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `adminRequests/${targetUid}`,
    );
  }
}

export async function deleteAdminRequest(uid) {
  const id = sanitizeId(uid);
  try {
    await deleteDoc(doc(db, "adminRequests", id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `adminRequests/${id}`);
  }
}

// =====================================================
// ISOLATED SAMPLE SEEDER PER FESTIVAL EDITION
// =====================================================
export async function seedSampleFestivalData(festivalId = "jashne_rabeeh") {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error("Super Admin authentication required");

  const batch = writeBatch(db);
  const now = serverTimestamp();
  const defaults = getDefaultSettings(festivalId);

  batch.set(festDoc(festivalId, "settings", "institution"), {
    ...defaults,
    updatedAt: now,
  });

  const teams = [
    {
      id: "team_ansar",
      name: "Al-Ansar",
      code: "ANS",
      color: "#0284C7",
      leaderName: "Ustad Rashid",
      bonusPoints: 0,
      deductionPoints: 0,
    },
    {
      id: "team_badr",
      name: "Badr Wing",
      code: "BDR",
      color: "#0EA5E9",
      leaderName: "Ustad Salman",
      bonusPoints: 0,
      deductionPoints: 0,
    },
    {
      id: "team_uhud",
      name: "Uhud House",
      code: "UHD",
      color: "#2563EB",
      leaderName: "Ustad Fayiz",
      bonusPoints: 0,
      deductionPoints: 0,
    },
  ];
  teams.forEach((t) => {
    batch.set(festDoc(festivalId, "teams", t.id), {
      name: t.name,
      code: t.code,
      color: t.color,
      leaderName: t.leaderName,
      bonusPoints: t.bonusPoints,
      deductionPoints: t.deductionPoints,
      createdAt: now,
      updatedAt: now,
    });
  });

  const categories = [
    {
      id: "cat_zeroground",
      name: "Zero Ground Zone",
      code: "ZG",
      zoneType: "Zero Ground Zone",
      classes: "KG & Pre-Primary",
      maxIndividualPrograms: 2,
      maxGroupPrograms: 1,
      sortOrder: 0,
    },
    {
      id: "cat_subjunior",
      name: "Sub Junior",
      code: "SJ",
      zoneType: "Age Group",
      classes: "Classes 1 – 3",
      maxIndividualPrograms: 3,
      maxGroupPrograms: 2,
      sortOrder: 1,
    },
    {
      id: "cat_junior",
      name: "Junior",
      code: "JR",
      zoneType: "Age Group",
      classes: "Classes 4 – 6",
      maxIndividualPrograms: 4,
      maxGroupPrograms: 2,
      sortOrder: 2,
    },
    {
      id: "cat_senior",
      name: "Senior",
      code: "SR",
      zoneType: "Age Group",
      classes: "Classes 7 – 10",
      maxIndividualPrograms: 4,
      maxGroupPrograms: 3,
      sortOrder: 3,
    },
    {
      id: "cat_general",
      name: "General",
      code: "GEN",
      zoneType: "General",
      classes: "All Classes (Open)",
      maxIndividualPrograms: 3,
      maxGroupPrograms: 2,
      sortOrder: 4,
    },
  ];
  categories.forEach((c) => {
    batch.set(festDoc(festivalId, "categories", c.id), {
      name: c.name,
      code: c.code,
      zoneType: c.zoneType,
      classes: c.classes,
      maxIndividualPrograms: c.maxIndividualPrograms,
      maxGroupPrograms: c.maxGroupPrograms,
      sortOrder: c.sortOrder,
      createdAt: now,
      updatedAt: now,
    });
  });

  const students = [
    { id: "stu_100", name: "Zayd Abdulla", chestNo: "100", teamId: "team_ansar", categoryId: "cat_zeroground", className: "KG Prep", gender: "Boys" },
    { id: "stu_101", name: "Muhammed Rayyan", chestNo: "101", teamId: "team_ansar", categoryId: "cat_subjunior", className: "Class 3", gender: "Boys" },
    { id: "stu_102", name: "Ayisha Fathima", chestNo: "102", teamId: "team_badr", categoryId: "cat_senior", className: "Class 8", gender: "Girls" },
    { id: "stu_103", name: "Ibrahim Sadiq", chestNo: "103", teamId: "team_uhud", categoryId: "cat_junior", className: "Class 5", gender: "Boys" },
    { id: "stu_104", name: "Fathima Zahra", chestNo: "104", teamId: "team_ansar", categoryId: "cat_senior", className: "Class 9", gender: "Girls" },
  ];
  students.forEach((s) => {
    batch.set(festDoc(festivalId, "students", s.id), {
      name: s.name,
      chestNo: s.chestNo,
      teamId: s.teamId,
      categoryId: s.categoryId,
      className: s.className,
      gender: s.gender,
      createdAt: now,
      updatedAt: now,
    });
  });

  const isPrathibothsava = festivalId === "prathibothsava";
  const programs = isPrathibothsava
    ? [
        {
          id: "prog_elocution_sr",
          name: "English Elocution",
          code: "PR-01",
          type: "individual",
          categoryId: "cat_senior",
          categoryName: "Senior",
          zoneType: "Age Group",
          stageZone: "Stage",
          gender: "Mixed",
          stageName: "Stage 1 — Auditorium",
          scheduledTime: "09:30 AM",
          maxParticipantsPerTeam: 2,
          groupSize: 1,
          isStageItem: true,
          status: "published",
        },
        {
          id: "prog_poster_jr",
          name: "Calligraphy & Poster Design",
          code: "PR-02",
          type: "individual",
          categoryId: "cat_junior",
          categoryName: "Junior",
          zoneType: "Age Group",
          stageZone: "Off Stage",
          gender: "Mixed",
          stageName: "Hall B",
          scheduledTime: "11:00 AM",
          maxParticipantsPerTeam: 2,
          groupSize: 1,
          isStageItem: false,
          status: "upcoming",
        },
        {
          id: "prog_story_zg",
          name: "Action Rhyme & Story Telling",
          code: "PR-03",
          type: "individual",
          categoryId: "cat_zeroground",
          categoryName: "Zero Ground Zone",
          zoneType: "Zero Ground Zone",
          stageZone: "Stage",
          gender: "Mixed",
          stageName: "Stage 2 — Mini Hall",
          scheduledTime: "12:15 PM",
          maxParticipantsPerTeam: 2,
          groupSize: 1,
          isStageItem: true,
          status: "upcoming",
        },
      ]
    : [
        {
          id: "prog_qiraat_sr",
          name: "Qira'at Recitation",
          code: "JR-01",
          type: "individual",
          categoryId: "cat_senior",
          categoryName: "Senior",
          zoneType: "Age Group",
          stageZone: "Stage",
          gender: "Mixed",
          stageName: "Stage 1 — Courtyard",
          scheduledTime: "09:30 AM",
          maxParticipantsPerTeam: 2,
          groupSize: 1,
          isStageItem: true,
          status: "published",
        },
        {
          id: "prog_burda_grp",
          name: "Burda & Madh Chorus",
          code: "JR-02",
          type: "group",
          categoryId: "cat_junior",
          categoryName: "Junior",
          zoneType: "Age Group",
          stageZone: "Stage",
          gender: "Mixed",
          stageName: "Stage 1 — Courtyard",
          scheduledTime: "11:30 AM",
          maxParticipantsPerTeam: 1,
          groupSize: 5,
          isStageItem: true,
          status: "ongoing",
        },
        {
          id: "prog_quiz_gen",
          name: "Seerat-un-Nabi Open Quiz",
          code: "JR-03",
          type: "general",
          categoryId: "cat_general",
          categoryName: "General",
          zoneType: "General",
          stageZone: "Off Stage",
          gender: "Mixed",
          stageName: "Hall A — Reading Room",
          scheduledTime: "02:00 PM",
          maxParticipantsPerTeam: 2,
          groupSize: 1,
          isStageItem: false,
          status: "upcoming",
        },
      ];

  programs.forEach((p) => {
    batch.set(festDoc(festivalId, "programs", p.id), {
      ...p,
      createdAt: now,
      updatedAt: now,
    });
  });

  const firstProg = programs[0];
  batch.set(festDoc(festivalId, "schedules", "sch_1"), {
    programId: firstProg.id,
    programName: firstProg.name,
    categoryName: firstProg.categoryName,
    stageName: firstProg.stageName,
    dayLabel: "Day 1",
    startTime: "09:30 AM",
    endTime: "10:30 AM",
    status: "completed",
    sortOrder: 1,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(festDoc(festivalId, "results", firstProg.id), {
    programId: firstProg.id,
    programName: firstProg.name,
    programCode: firstProg.code,
    programType: firstProg.type,
    categoryId: firstProg.categoryId,
    categoryName: firstProg.categoryName,
    zoneType: firstProg.zoneType,
    stageZone: firstProg.stageZone,
    gender: "Mixed",
    published: true,
    publishedBy: uid,
    winners: [
      { rank: 1, placeLabel: "First", grade: "A+", registrationId: "seed_1", teamId: "team_badr", teamName: "Badr Wing", teamColor: "#0EA5E9", participantName: "Ayisha Fathima", chestNo: "102", score: 94, points: 10 },
      { rank: 2, placeLabel: "Second", grade: "A", registrationId: "seed_2", teamId: "team_ansar", teamName: "Al-Ansar", teamColor: "#0284C7", participantName: "Fathima Zahra", chestNo: "104", score: 88, points: 6 },
    ],
    createdAt: now,
    updatedAt: now,
  });

  batch.set(festDoc(festivalId, "announcements", "ann_welcome"), {
    title: `${defaults.festivalTitle} Official Portal Open`,
    body: `Live team standings, stage schedules, participant chest number verification, and official results are updated in real time for ${defaults.instituteName}.`,
    category: "General",
    dateLabel: defaults.academicYear,
    attachmentUrl: "",
    attachmentLabel: "",
    pinned: true,
    published: true,
    createdBy: uid,
    createdAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `festivals/${festivalId}/seed`,
    );
  }
}
