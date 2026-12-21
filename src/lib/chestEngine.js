import { resolveFestivalZones, ZONE_TYPES } from "./scoringEngine.js";

function normalizeZoneAlias(zoneType = "") {
  const clean = String(zoneType || "").trim();
  if (clean === "Zero Ground Zone") return "Zero";
  if (clean === "Age Group") return "Mid";
  if (clean === "General") return "High";
  return clean;
}

export function getCategoryZoneCode(zoneType = "Zero") {
  switch (zoneType) {
    case "Zero":
      return "ZERO";
    case "Ground":
      return "GRND";
    case "Mid":
      return "MID";
    case "High":
      return "HIGH";
    case "General":
      return "GEN";
    default: {
      const cleaned = String(zoneType || "")
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, "")
        .slice(0, 6);
      return cleaned || "CAT";
    }
  }
}

export function sortCategoriesZoneFirst(categories = [], zonesList = ZONE_TYPES) {
  const activeZones = resolveFestivalZones(zonesList);
  const zoneRank = (zt) => {
    const clean = String(zt || "").trim();
    const directIdx = activeZones.indexOf(clean);
    if (directIdx !== -1) return directIdx;
    const aliased = normalizeZoneAlias(clean);
    const aliasIdx = activeZones.indexOf(aliased);
    if (aliasIdx !== -1) return aliasIdx;
    if (clean === "Zero" || clean === "Zero Ground Zone") return 0;
    if (clean === "Ground") return 1;
    if (clean === "Mid" || clean === "Age Group") return 2;
    if (clean === "High" || clean === "General") return 3;
    return activeZones.length + 1;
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

  const parseClassNumber = (val) => {
    const match = val.match(/\d+/);
    if (!match) return Number.MAX_SAFE_INTEGER;
    return parseInt(match[0], 10);
  };

  const na = parseClassNumber(a);
  const nb = parseClassNumber(b);
  if (na !== nb) return na - nb;

  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

export function getZoneSeriesBaseFromZoneType(zoneType = "", zonesList = null) {
  const clean = String(zoneType || "").trim();
  if (Array.isArray(zonesList) && zonesList.length > 0) {
    const activeZones = resolveFestivalZones(zonesList);
    const directIdx = activeZones.indexOf(clean);
    if (directIdx !== -1) return (directIdx + 1) * 100;
    const aliased = normalizeZoneAlias(clean);
    const aliasIdx = activeZones.indexOf(aliased);
    if (aliasIdx !== -1) return (aliasIdx + 1) * 100;
  }
  if (clean === "Zero" || clean === "Zero Ground Zone") return 100;
  if (clean === "Ground") return 200;
  if (clean === "Mid" || clean === "Age Group") return 300;
  if (clean === "High" || clean === "General") return 400;
  return null;
}

export function getZoneSeriesBaseFromCategory(category, zonesList = null) {
  return getZoneSeriesBaseFromZoneType(category?.zoneType || "", zonesList);
}

export function getCategorySeriesBase(categoryId, categories = [], zonesList = null) {
  const cat = categories.find((c) => c.id === categoryId);
  const direct = getZoneSeriesBaseFromZoneType(cat?.zoneType, zonesList);
  if (direct) return direct;
  const ordered = sortCategoriesZoneFirst(categories, zonesList || ZONE_TYPES);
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
  zonesList = null,
}) {
  const base = getCategorySeriesBase(categoryId, categories, zonesList);
  const occupied = new Set(
    students
      .filter((s) => s.id !== excludeStudentId)
      .map((s) => String(s.chestNo || "").trim())
      .filter(Boolean),
  );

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

export function sortStudentsZoneClassOrder(
  students = [],
  categories = [],
  zonesList = ZONE_TYPES,
) {
  const orderedCats = sortCategoriesZoneFirst(categories, zonesList);
  const catRank = (cid) => {
    const idx = orderedCats.findIndex((c) => c.id === cid);
    return idx >= 0 ? idx : 999;
  };
  const getCreatedMs = (s) => {
    if (typeof s.createdAt?.toMillis === "function") return s.createdAt.toMillis();
    if (typeof s.createdAt?.seconds === "number") return s.createdAt.seconds * 1000;
    return Number.MAX_SAFE_INTEGER;
  };

  const indexed = students.map((s, idx) => ({ s, idx }));
  indexed.sort((a, b) => {
    const cd = catRank(a.s.categoryId) - catRank(b.s.categoryId);
    if (cd !== 0) return cd;

    const cld = compareClassNames(a.s.className, b.s.className);
    if (cld !== 0) return cld;

    const sa = Number(a.s.sortOrder);
    const sb = Number(b.s.sortOrder);
    const hasSa = !Number.isNaN(sa) && sa > 0;
    const hasSb = !Number.isNaN(sb) && sb > 0;
    if (hasSa && hasSb && sa !== sb) return sa - sb;
    if (hasSa !== hasSb) return hasSa ? -1 : 1;

    const td = getCreatedMs(a.s) - getCreatedMs(b.s);
    if (td !== 0) return td;

    const chA = parseInt(String(a.s.chestNo || "").replace(/\D/g, ""), 10);
    const chB = parseInt(String(b.s.chestNo || "").replace(/\D/g, ""), 10);
    if (!Number.isNaN(chA) && !Number.isNaN(chB) && chA !== chB) {
      return chA - chB;
    }

    return a.idx - b.idx;
  });

  return indexed.map((item) => item.s);
}

export function buildAutoAlignedChestUpdates(
  students = [],
  categories = [],
  zonesList = null,
) {
  const activeZones = zonesList && zonesList.length > 0 ? zonesList : ZONE_TYPES;
  const orderedCats = sortCategoriesZoneFirst(categories, activeZones);
  const sorted = sortStudentsZoneClassOrder(students, orderedCats, activeZones);

  const usedNumbers = new Set();
  const seriesCounters = new Map();
  const classSortCounters = new Map();
  const updates = [];

  for (const s of sorted) {
    const base = getCategorySeriesBase(s.categoryId, orderedCats, zonesList);
    let nextNum = seriesCounters.get(base) ?? base + 1;
    while (usedNumbers.has(String(nextNum))) {
      nextNum += 1;
    }
    const nextChestNo = String(nextNum);
    usedNumbers.add(nextChestNo);
    seriesCounters.set(base, nextNum + 1);

    const groupKey = `${s.categoryId || ""}__${String(s.className || "").trim().toLowerCase()}`;
    const nextOrder = (classSortCounters.get(groupKey) || 0) + 1;
    classSortCounters.set(groupKey, nextOrder);

    const chestChanged = String(s.chestNo || "").trim() !== nextChestNo;
    const orderChanged = Number(s.sortOrder || 0) !== nextOrder;
    if (chestChanged || orderChanged) {
      updates.push({ id: s.id, chestNo: nextChestNo, sortOrder: nextOrder });
    }
  }

  return updates;
}

export function buildSameClassReorderPlan(
  students = [],
  categories = [],
  studentId,
  direction = "up",
  zonesList = ZONE_TYPES,
) {
  const target = students.find((s) => s.id === studentId);
  if (!target) return null;

  const sortedAll = sortStudentsZoneClassOrder(students, categories, zonesList);
  const sameClassPeers = sortedAll.filter(
    (s) =>
      s.categoryId === target.categoryId &&
      compareClassNames(s.className || "", target.className || "") === 0,
  );
  const scIdx = sameClassPeers.findIndex((s) => s.id === studentId);
  const scSwapIdx = direction === "up" ? scIdx - 1 : scIdx + 1;
  if (scIdx < 0 || scSwapIdx < 0 || scSwapIdx >= sameClassPeers.length) {
    return null;
  }

  const reorderedClassPeers = [...sameClassPeers];
  const [moved] = reorderedClassPeers.splice(scIdx, 1);
  reorderedClassPeers.splice(scSwapIdx, 0, moved);

  const orderMap = new Map();
  reorderedClassPeers.forEach((s, idx) => {
    orderMap.set(s.id, idx + 1);
  });

  const normalizedStudents = students.map((s) =>
    orderMap.has(s.id) ? { ...s, sortOrder: orderMap.get(s.id) } : s,
  );

  return {
    reorderedClassPeers,
    normalizedStudents,
    orderMap,
  };
}

export function getZoneOrderIndex(zoneType = "", zonesList = ZONE_TYPES) {
  const activeZones = resolveFestivalZones(zonesList);
  const idx = activeZones.indexOf(zoneType);
  return idx === -1 ? 99 : idx;
}

/**
 * Automatically detects whether a student's chest number needs to be assigned or
 * moved to a new zone series when their category/zone is selected or changed.
 */
export function resolveChestNumberOnZoneChange({
  nextCategoryId,
  previousCategoryId = "",
  currentChestNo = "",
  studentId = "",
  students = [],
  categories = [],
  zonesList = null,
}) {
  const cleanCurrent = String(currentChestNo || "").trim();
  if (!nextCategoryId) {
    return { chestNo: cleanCurrent, changed: false, seriesBase: 100 };
  }

  const nextBase = getCategorySeriesBase(nextCategoryId, categories, zonesList);
  const prevBase = previousCategoryId
    ? getCategorySeriesBase(previousCategoryId, categories, zonesList)
    : null;

  const numericCurrent = parseInt(cleanCurrent.replace(/\D/g, ""), 10);
  const matchesTargetSeries =
    !Number.isNaN(numericCurrent) &&
    numericCurrent >= nextBase &&
    numericCurrent < nextBase + 100;
  const zoneChanged =
    Boolean(previousCategoryId) &&
    previousCategoryId !== nextCategoryId &&
    prevBase !== nextBase;

  const duplicateConflict =
    Boolean(cleanCurrent) &&
    students.some(
      (s) =>
        s.id !== studentId &&
        String(s.chestNo || "").trim() === cleanCurrent,
    );

  if (!cleanCurrent || zoneChanged || !matchesTargetSeries || duplicateConflict) {
    const nextChest = computeAlignedChestNumber({
      categoryId: nextCategoryId,
      students,
      categories,
      excludeStudentId: studentId,
      zonesList,
    });
    return {
      chestNo: nextChest,
      changed: nextChest !== cleanCurrent,
      seriesBase: nextBase,
    };
  }

  return {
    chestNo: cleanCurrent,
    changed: false,
    seriesBase: nextBase,
  };
}

/**
 * Plans sequential zone-aligned chest number updates when a batch of students
 * is moved to a new zone/category.
 */
export function buildBatchZoneChestUpdates({
  studentIds = [],
  nextCategoryId = "",
  students = [],
  categories = [],
  zonesList = null,
}) {
  const idSet = new Set(studentIds.filter(Boolean));
  if (!nextCategoryId || idSet.size === 0) {
    return new Map();
  }

  const remainingStudents = students.filter((s) => !idSet.has(s.id));
  const movedStudents = sortStudentsZoneClassOrder(
    students
      .filter((s) => idSet.has(s.id))
      .map((s) => ({ ...s, categoryId: nextCategoryId })),
    categories,
    zonesList || ZONE_TYPES,
  );

  const workingPool = [...remainingStudents];
  const assignments = new Map();

  for (const stu of movedStudents) {
    const nextChest = computeAlignedChestNumber({
      categoryId: nextCategoryId,
      students: workingPool,
      categories,
      excludeStudentId: stu.id,
      zonesList,
    });
    assignments.set(stu.id, nextChest);
    workingPool.push({
      ...stu,
      categoryId: nextCategoryId,
      chestNo: nextChest,
    });
  }

  return assignments;
}
