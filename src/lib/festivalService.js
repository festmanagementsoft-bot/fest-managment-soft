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
  isGoogleSignInUser,
  isPrimarySuperAdminEmail,
  isPrimarySuperAdminUser,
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
import {
  normalizeLoadingEffectConfig,
  writeCachedLoadingEffectConfig,
} from "./entranceSequence.ts";
import {
  buildSequentialProgramNumberUpdates,
  DEFAULT_PROGRAM_START_NUMBER,
  extractProgramNumber,
  formatProgramNumber,
  getNextProgramNumber,
  normalizeProgramNumberInput,
  sortProgramsByNumber,
} from "./programNumbering.ts";

export {
  DEFAULT_PROGRAM_START_NUMBER,
  extractProgramNumber,
  formatProgramNumber,
  getNextProgramNumber,
  normalizeProgramNumberInput,
  sortProgramsByNumber,
};
import {
  ANNOUNCEMENT_CATEGORIES,
  AWARD_SCOPE_MODES,
  CLASS_OPTIONS,
  DEFAULT_PARTICIPATION_LIMITS,
  DEFAULT_SETTINGS,
  FESTIVAL_EDITIONS,
  LOGO_SHAPES,
  PROGRAM_TYPES,
  STAGE_ZONES,
  ZONE_TYPES,
  computeDenseRanksAndPoints,
  computeGradeFromScore,
  computeStarAndPenAwards,
  computeTeamLeaderboard,
  computeTopScorers,
  formatAwardScopeLabel,
  formatOrdinal,
  formatPoints,
  getDefaultSettings,
  getGradeBonusPoints,
  getPlacementPoints,
  resolveFestivalZones,
  roundTwoDecimals,
} from "./scoringEngine.js";
import {
  EDITION_REGISTRATION_POLICIES,
  generateShuffledCodeLetters,
  getEditionRegistrationPolicy,
  getEligibleStudentsForProgram,
  getNextAvailableCodeLetter,
  indexToCodeLetter,
  normalizeProgramMaxParticipantsPerTeam,
  resolveTeamEntryCap,
  validateTeamRegistration,
} from "./registrationRules.js";
import {
  buildAutoAlignedChestUpdates,
  buildBatchZoneChestUpdates,
  buildSameClassReorderPlan,
  compareClassNames,
  computeAlignedChestNumber,
  getCategorySeriesBase,
  getCategoryZoneCode,
  getZoneSeriesBaseFromCategory,
  getZoneSeriesBaseFromZoneType,
  resolveChestNumberOnZoneChange,
  sortCategoriesZoneFirst,
  sortStudentsZoneClassOrder,
} from "./chestEngine.js";
import { recomputeProgramMarksAndWinners } from "./meladAdminAnalytics.ts";

export {
  ANNOUNCEMENT_CATEGORIES,
  AWARD_SCOPE_MODES,
  CLASS_OPTIONS,
  DEFAULT_SETTINGS,
  EDITION_REGISTRATION_POLICIES,
  FESTIVAL_EDITIONS,
  LOGO_SHAPES,
  PROGRAM_TYPES,
  STAGE_ZONES,
  ZONE_TYPES,
  buildBatchZoneChestUpdates,
  compareClassNames,
  computeAlignedChestNumber,
  computeDenseRanksAndPoints,
  computeGradeFromScore,
  computeStarAndPenAwards,
  computeTeamLeaderboard,
  computeTopScorers,
  formatAwardScopeLabel,
  formatOrdinal,
  formatPoints,
  generateShuffledCodeLetters,
  getCategorySeriesBase,
  getCategoryZoneCode,
  getDefaultSettings,
  getEditionRegistrationPolicy,
  getEligibleStudentsForProgram,
  getGradeBonusPoints,
  getNextAvailableCodeLetter,
  getPlacementPoints,
  getZoneSeriesBaseFromCategory,
  getZoneSeriesBaseFromZoneType,
  indexToCodeLetter,
  normalizeProgramMaxParticipantsPerTeam,
  resolveChestNumberOnZoneChange,
  resolveFestivalZones,
  resolveTeamEntryCap,
  roundTwoDecimals,
  sortCategoriesZoneFirst,
  sortStudentsZoneClassOrder,
  validateTeamRegistration,
};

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

function assertAuthed(message = "Authentication required") {
  const user = auth.currentUser;
  if (!user?.uid || !isGoogleSignInUser(user)) {
    throw new Error(message || "Verified Google Sign-In is required.");
  }
  return user.uid;
}

function assertPrimarySuperAdmin(
  message = "Only the Primary Super Admin can add, update, or remove administrators.",
) {
  if (!isPrimarySuperAdminUser(auth.currentUser)) {
    throw new Error(message);
  }
  return auth.currentUser.uid;
}

// =====================================================
// SETTINGS (ISOLATED PER FESTIVAL EDITION)
// =====================================================
function normalizeParticipationLimits(raw = null) {
  const src = raw && typeof raw === "object" ? raw : {};
  const d = src.defaults && typeof src.defaults === "object" ? src.defaults : {};
  const clampLimit = (v) => {
    const n = Math.floor(Number(v ?? 0));
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(50, n));
  };
  return {
    enabled: Boolean(src.enabled ?? DEFAULT_PARTICIPATION_LIMITS.enabled),
    defaults: {
      stageIndividual: clampLimit(d.stageIndividual),
      offStageIndividual: clampLimit(d.offStageIndividual),
      generalPrograms: clampLimit(d.generalPrograms),
      groupPrograms: clampLimit(d.groupPrograms),
    },
  };
}

function normalizeLegacySettings(defaults, rawData) {
  const merged = { ...defaults, ...rawData };
  const isLegacyIndiv =
    Number(merged.firstPlacePoints) === 5 &&
    Number(merged.secondPlacePoints) === 3 &&
    Number(merged.thirdPlacePoints) === 1;
  const isLegacyGroup =
    Number(merged.groupFirstPoints) === 10 &&
    Number(merged.groupSecondPoints) === 6 &&
    Number(merged.groupThirdPoints) === 3;
  const zones = resolveFestivalZones(merged);
  const validZones = Array.isArray(merged.awardSelectedZones)
    ? Array.from(
        new Set(
          merged.awardSelectedZones
            .map((z) => String(z || "").trim())
            .filter((z) => zones.includes(z)),
        ),
      ).slice(0, 20)
    : [];

  const loadingCfg = normalizeLoadingEffectConfig(merged);

  return {
    ...merged,
    zones,
    firstPlacePoints: isLegacyIndiv ? 10 : Number(merged.firstPlacePoints ?? 10),
    secondPlacePoints: isLegacyIndiv ? 7 : Number(merged.secondPlacePoints ?? 7),
    thirdPlacePoints: isLegacyIndiv ? 4 : Number(merged.thirdPlacePoints ?? 4),
    groupFirstPoints: isLegacyGroup ? 10 : Number(merged.groupFirstPoints ?? 10),
    groupSecondPoints: isLegacyGroup ? 7 : Number(merged.groupSecondPoints ?? 7),
    groupThirdPoints: isLegacyGroup ? 4 : Number(merged.groupThirdPoints ?? 4),
    gradeAPlusPoints: 0,
    gradeAPoints: 0,
    gradeBPoints: 0,
    gradeCPoints: 0,
    awardScopeMode: AWARD_SCOPE_MODES.some((m) => m.id === merged.awardScopeMode)
      ? merged.awardScopeMode
      : "all",
    awardSelectedZones: validZones.length > 0 ? validZones : [...zones],
    loadingEffectEnabled: loadingCfg.enabled,
    loadingEffectOnAdminLogin: loadingCfg.showOnAdminLogin,
    loadingEffectBlur: loadingCfg.blurPx,
    loadingEffectDurationMs: loadingCfg.assembleMs,
    participationLimits: normalizeParticipationLimits(merged.participationLimits),
  };
}

const publicSnapshotCache = new Map();

export function getCachedSettings(festivalId) {
  return publicSnapshotCache.get(`settings:${festivalId}`) || getDefaultSettings(festivalId);
}

export function getCachedLogos(festivalId, maxItems = 12) {
  return publicSnapshotCache.get(`logos:${festivalId}:${maxItems}`) || [];
}

export function getCachedPublicCollection(festivalId, colName, maxItems = 200) {
  return publicSnapshotCache.get(`pub:${festivalId}:${colName}:${maxItems}`) || [];
}

export function hasCachedPublicCollection(festivalId, colName, maxItems = 200) {
  return publicSnapshotCache.has(`pub:${festivalId}:${colName}:${maxItems}`);
}

export function getCachedAdminCollection(festivalId, colName, maxItems = 2000) {
  return publicSnapshotCache.get(`admin:${festivalId}:${colName}:${maxItems}`) || [];
}

export function hasCachedAdminCollection(festivalId, colName, maxItems = 2000) {
  return publicSnapshotCache.has(`admin:${festivalId}:${colName}:${maxItems}`);
}

export function getCachedPublishedResults(festivalId, maxItems = 250) {
  const key = `results:${festivalId}:${maxItems}`;
  return {
    hasCached: publicSnapshotCache.has(key),
    items: publicSnapshotCache.get(key) || [],
  };
}

export function getCachedPublishedAnnouncements(festivalId, maxItems = 50) {
  const key = `ann:${festivalId}:${maxItems}`;
  return {
    hasCached: publicSnapshotCache.has(key),
    items: publicSnapshotCache.get(key) || [],
  };
}

export function subscribeSettings(festivalId, onData, onError) {
  const path = `festivals/${festivalId}/settings/institution`;
  const cacheKey = `settings:${festivalId}`;
  const defaults = getDefaultSettings(festivalId);
  if (publicSnapshotCache.has(cacheKey)) {
    onData(publicSnapshotCache.get(cacheKey));
  }
  return onSnapshot(
    festDoc(festivalId, "settings", "institution"),
    (snap) => {
      const value = !snap.exists()
        ? defaults
        : normalizeLegacySettings(defaults, snap.data());
      publicSnapshotCache.set(cacheKey, value);
      writeCachedLoadingEffectConfig(value);
      onData(value);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.GET, path);
    },
  );
}

function buildSettingsPayload(festivalId, input = {}) {
  const defaults = getDefaultSettings(festivalId);
  const cached = getCachedSettings(festivalId);
  const zones = resolveFestivalZones(
    Array.isArray(input.zones) && input.zones.length > 0
      ? input.zones
      : cached?.zones,
  );
  const validAwardScopeMode = AWARD_SCOPE_MODES.some(
    (m) => m.id === input.awardScopeMode,
  )
    ? input.awardScopeMode
    : "all";
  const validAwardZones = Array.isArray(input.awardSelectedZones)
    ? Array.from(
        new Set(
          input.awardSelectedZones
            .map((z) => String(z || "").trim())
            .filter((z) => zones.includes(z)),
        ),
      ).slice(0, 20)
    : [...zones];

  const loadingCfg = normalizeLoadingEffectConfig(input);

  return guardPayloadObject({
    instituteName: clampStr(input.instituteName || defaults.instituteName, 120),
    organizationAbout: clampStr(sanitizeText(input.organizationAbout || "", 400, true), 400),
    festivalAbout: clampStr(sanitizeText(input.festivalAbout || "", 400, true), 400),
    festivalTitle: clampStr(input.festivalTitle || defaults.festivalTitle, 120),
    academicYear: clampStr(input.academicYear || defaults.academicYear, 40),
    tagline: clampStr(input.tagline || "", 200),
    location: clampStr(input.location || "", 120),
    eventDate: clampStr(input.eventDate || "", 80),
    eventTime: clampStr(input.eventTime || "", 80),
    logoUrl: safeImageSource(input.logoUrl || "", 145000),
    logoShape: LOGO_SHAPES.some((s) => s.id === input.logoShape)
      ? input.logoShape
      : "circle",
    organizationLogoUrl: safeImageSource(input.organizationLogoUrl || "", 145000),
    organizationLogoShape: LOGO_SHAPES.some((s) => s.id === input.organizationLogoShape)
      ? input.organizationLogoShape
      : "circle",
    firstPlacePoints: Math.max(0, Math.min(100, Number(input.firstPlacePoints ?? 10))),
    secondPlacePoints: Math.max(0, Math.min(100, Number(input.secondPlacePoints ?? 7))),
    thirdPlacePoints: Math.max(0, Math.min(100, Number(input.thirdPlacePoints ?? 4))),
    groupFirstPoints: Math.max(0, Math.min(100, Number(input.groupFirstPoints ?? 10))),
    groupSecondPoints: Math.max(0, Math.min(100, Number(input.groupSecondPoints ?? 7))),
    groupThirdPoints: Math.max(0, Math.min(100, Number(input.groupThirdPoints ?? 4))),
    gradeAPlusPoints: 0,
    gradeAPoints: 0,
    gradeBPoints: 0,
    gradeCPoints: 0,
    allowPublicResults: Boolean(input.allowPublicResults ?? true),
    allowPublicSchedule: Boolean(input.allowPublicSchedule ?? true),
    zones,
    awardScopeMode: validAwardScopeMode,
    awardSelectedZones:
      validAwardZones.length > 0 ? validAwardZones : [...zones],
    loadingEffectEnabled: loadingCfg.enabled,
    loadingEffectOnAdminLogin: loadingCfg.showOnAdminLogin,
    loadingEffectBlur: loadingCfg.blurPx,
    loadingEffectDurationMs: loadingCfg.assembleMs,
    participationLimits: normalizeParticipationLimits(input.participationLimits),
    updatedAt: serverTimestamp(),
  });
}

export async function saveSettings(festivalId, input) {
  const path = `festivals/${festivalId}/settings/institution`;
  const payload = buildSettingsPayload(festivalId, input);

  try {
    await setDoc(festDoc(festivalId, "settings", "institution"), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

async function getLatestMergedSettings(festivalId, fallbackSettings = null) {
  const defaults = getDefaultSettings(festivalId);
  const cached = getCachedSettings(festivalId);
  const path = `festivals/${festivalId}/settings/institution`;
  try {
    const snap = await getDoc(festDoc(festivalId, "settings", "institution"));
    if (snap.exists()) {
      return normalizeLegacySettings(defaults, snap.data());
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
  return normalizeLegacySettings(defaults, fallbackSettings || cached || {});
}

function cleanZoneInputName(rawName = "") {
  return clampStr(sanitizeText(rawName || "", 40), 40)
    .trim()
    .replace(/\s+/g, " ");
}

export async function saveFestivalZonesList(
  festivalId,
  nextZones,
  currentSettings = null,
  nextSelectedAwardZones = null,
) {
  assertAuthed();
  const path = `festivals/${festivalId}/settings/institution`;
  const base = await getLatestMergedSettings(festivalId, currentSettings);
  const resolvedZones = resolveFestivalZones(nextZones);
  const selectedSource = Array.isArray(nextSelectedAwardZones)
    ? nextSelectedAwardZones
    : base.awardSelectedZones;
  const filteredAwardZones = Array.isArray(selectedSource)
    ? Array.from(
        new Set(
          selectedSource
            .map((z) => String(z || "").trim())
            .filter((z) => resolvedZones.includes(z)),
        ),
      ).slice(0, 20)
    : [...resolvedZones];

  const payload = buildSettingsPayload(festivalId, {
    ...base,
    zones: resolvedZones,
    awardSelectedZones:
      filteredAwardZones.length > 0 ? filteredAwardZones : [...resolvedZones],
  });

  try {
    await setDoc(festDoc(festivalId, "settings", "institution"), payload);
    return resolvedZones;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function addFestivalZone(
  festivalId,
  rawZoneName,
  currentSettings = null,
) {
  assertAuthed();
  const name = cleanZoneInputName(rawZoneName);
  if (!name) {
    throw new Error("Please enter a zone name.");
  }
  if (name.toLowerCase() === "general") {
    throw new Error('"General" is reserved for cross-zone open programs.');
  }
  const latest = await getLatestMergedSettings(festivalId, currentSettings);
  const currentZones = resolveFestivalZones(latest);
  if (currentZones.length >= 20) {
    throw new Error("Maximum of 20 zones allowed per festival.");
  }
  if (currentZones.some((z) => z.toLowerCase() === name.toLowerCase())) {
    throw new Error(`Zone "${name}" already exists.`);
  }
  const nextZones = [...currentZones, name];
  const prevSelected = Array.isArray(latest.awardSelectedZones)
    ? latest.awardSelectedZones
    : currentZones;
  const allWereSelected = currentZones.every((z) => prevSelected.includes(z));
  const nextSelected = allWereSelected ? [...nextZones] : prevSelected;
  await saveFestivalZonesList(festivalId, nextZones, latest, nextSelected);
  return name;
}

export async function renameFestivalZone(
  festivalId,
  oldName,
  rawNewName,
  currentSettings = null,
) {
  const uid = assertAuthed();
  const oldClean = String(oldName || "").trim();
  const newName = cleanZoneInputName(rawNewName);
  if (!oldClean) {
    throw new Error("Original zone name is required.");
  }
  if (!newName) {
    throw new Error("Please enter a new zone name.");
  }
  if (newName.toLowerCase() === "general") {
    throw new Error('"General" is reserved for cross-zone open programs.');
  }
  if (newName === oldClean) {
    return { newName, updatedCount: 0 };
  }

  const latest = await getLatestMergedSettings(festivalId, currentSettings);
  const currentZones = resolveFestivalZones(latest);
  const duplicateOther = currentZones.find(
    (z) => z !== oldClean && z.toLowerCase() === newName.toLowerCase(),
  );
  if (duplicateOther) {
    throw new Error(`Zone "${duplicateOther}" already exists.`);
  }

  const nextZones = currentZones.map((z) => (z === oldClean ? newName : z));
  const prevSelected = Array.isArray(latest.awardSelectedZones)
    ? latest.awardSelectedZones
    : currentZones;
  const nextSelected = prevSelected.map((z) => (z === oldClean ? newName : z));

  await saveFestivalZonesList(festivalId, nextZones, latest, nextSelected);

  const ops = [];
  const nextCode = clampStr(getCategoryZoneCode(newName), 20);

  const [catSnap, progSnap, schSnap, resSnap] = await Promise.all([
    getDocs(query(festCollection(festivalId, "categories"), limit(300))),
    getDocs(query(festCollection(festivalId, "programs"), limit(500))),
    getDocs(query(festCollection(festivalId, "schedules"), limit(500))),
    getDocs(query(festCollection(festivalId, "results"), limit(500))),
  ]);

  catSnap.docs.forEach((d) => {
    const c = d.data();
    if (c.zoneType === oldClean || c.name === oldClean) {
      ops.push({
        ref: festDoc(festivalId, "categories", d.id),
        data: {
          zoneType: newName,
          name: clampStr(newName, 80),
          code: nextCode,
          updatedAt: serverTimestamp(),
        },
      });
    }
  });

  progSnap.docs.forEach((d) => {
    const p = d.data();
    const hasZone = p.zoneType === oldClean;
    const hasCatName = p.categoryName === oldClean;
    const hasEligible =
      Array.isArray(p.eligibleZones) && p.eligibleZones.includes(oldClean);
    if (hasZone || hasCatName || hasEligible) {
      const patch = { updatedAt: serverTimestamp() };
      if (hasZone) patch.zoneType = newName;
      if (hasCatName) patch.categoryName = clampStr(newName, 80);
      if (hasEligible) {
        patch.eligibleZones = Array.from(
          new Set(p.eligibleZones.map((z) => (z === oldClean ? newName : z))),
        ).slice(0, 20);
      }
      ops.push({
        ref: festDoc(festivalId, "programs", d.id),
        data: patch,
      });
    }
  });

  schSnap.docs.forEach((d) => {
    const s = d.data();
    const hasZone = s.zoneType === oldClean;
    const hasCatName = s.categoryName === oldClean;
    if (hasZone || hasCatName) {
      const patch = { updatedAt: serverTimestamp() };
      if (hasZone) patch.zoneType = newName;
      if (hasCatName) patch.categoryName = clampStr(newName, 80);
      ops.push({
        ref: festDoc(festivalId, "schedules", d.id),
        data: patch,
      });
    }
  });

  resSnap.docs.forEach((d) => {
    const r = d.data();
    const hasZone = r.zoneType === oldClean;
    const hasCatName = r.categoryName === oldClean;
    if (hasZone || hasCatName) {
      const patch = {
        publishedBy: uid,
        updatedAt: serverTimestamp(),
      };
      if (hasZone) patch.zoneType = newName;
      if (hasCatName) patch.categoryName = clampStr(newName, 80);
      ops.push({
        ref: festDoc(festivalId, "results", d.id),
        data: patch,
      });
    }
  });

  for (let i = 0; i < ops.length; i += 200) {
    const batch = writeBatch(db);
    ops.slice(i, i + 200).forEach((op) => {
      batch.update(op.ref, op.data);
    });
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `festivals/${festivalId}/zones-rename`,
      );
    }
  }

  return { newName, updatedCount: ops.length };
}

export async function deleteFestivalZone(
  festivalId,
  zoneName,
  currentSettings = null,
) {
  assertAuthed();
  const latest = await getLatestMergedSettings(festivalId, currentSettings);
  const currentZones = resolveFestivalZones(latest);
  if (currentZones.length <= 1) {
    throw new Error("At least one zone must remain in the festival.");
  }
  const nextZones = currentZones.filter((z) => z !== zoneName);
  if (nextZones.length === currentZones.length) return false;
  const prevSelected = Array.isArray(latest.awardSelectedZones)
    ? latest.awardSelectedZones
    : currentZones;
  const filteredSelected = prevSelected.filter((z) => z !== zoneName);
  const nextSelected =
    filteredSelected.length > 0 ? filteredSelected : [...nextZones];
  await saveFestivalZonesList(festivalId, nextZones, latest, nextSelected);
  return true;
}

export async function reorderFestivalZone(
  festivalId,
  zoneName,
  direction = "up",
  currentSettings = null,
) {
  assertAuthed();
  const latest = await getLatestMergedSettings(festivalId, currentSettings);
  const currentZones = resolveFestivalZones(latest);
  const idx = currentZones.indexOf(zoneName);
  const swapIdx = direction === "up" ? idx - 1 : idx + 1;
  if (idx < 0 || swapIdx < 0 || swapIdx >= currentZones.length) return false;
  const nextZones = [...currentZones];
  const [moved] = nextZones.splice(idx, 1);
  nextZones.splice(swapIdx, 0, moved);
  await saveFestivalZonesList(festivalId, nextZones, latest);
  await realignFestivalChestNumbersFromDb(festivalId, nextZones);
  return true;
}

// =====================================================
// ADDITIONAL LOGOS CRUD (ISOLATED PER FESTIVAL EDITION)
// =====================================================
export function subscribeLogos(festivalId, onData, onError, maxItems = 12) {
  const path = `festivals/${festivalId}/logos`;
  const cacheKey = `logos:${festivalId}:${maxItems}`;
  if (publicSnapshotCache.has(cacheKey)) {
    onData(publicSnapshotCache.get(cacheKey));
  }
  const q = query(festCollection(festivalId, "logos"), limit(maxItems));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      rows.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      publicSnapshotCache.set(cacheKey, rows);
      onData(rows);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, path);
    },
  );
}

export async function saveLogo(festivalId, logoId, input, isNew = false) {
  enforceClientActionQuota(`saveLogo:${festivalId}`, 15, 30000);
  const id = sanitizeId(logoId || makeId("logo"));
  const path = `festivals/${festivalId}/logos/${id}`;
  const cleanUrl = safeImageSource(input.url || "", 145000);
  if (!cleanUrl) {
    throw new Error(
      "Please choose a valid PNG, JPG, or WebP image or paste an HTTPS image URL.",
    );
  }
  const shape = LOGO_SHAPES.some((s) => s.id === input.shape)
    ? input.shape
    : "circle";
  const label = clampStr(sanitizeText(input.label || "", 80), 80);
  const sortOrder = Math.max(0, Math.min(100, Number(input.sortOrder ?? 0)));

  try {
    if (isNew) {
      await setDoc(festDoc(festivalId, "logos", id), {
        url: cleanUrl,
        shape,
        label,
        sortOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(festDoc(festivalId, "logos", id), {
        url: cleanUrl,
        shape,
        label,
        sortOrder,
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

export async function deleteLogo(festivalId, logoId) {
  const id = sanitizeId(logoId);
  try {
    await deleteDoc(festDoc(festivalId, "logos", id));
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `festivals/${festivalId}/logos/${id}`,
    );
  }
}

// =====================================================
// ISOLATED COLLECTION SUBSCRIPTIONS & QUERIES
// =====================================================
async function commitChunkedOps(ops = [], errorPath = "festivals/batch") {
  if (!Array.isArray(ops) || ops.length === 0) return;
  for (let i = 0; i < ops.length; i += 200) {
    const batch = writeBatch(db);
    ops.slice(i, i + 200).forEach((op) => {
      if (op.type === "set") {
        batch.set(op.ref, op.data, op.options || {});
      } else if (op.type === "update") {
        batch.update(op.ref, op.data);
      } else if (op.type === "delete") {
        batch.delete(op.ref);
      }
    });
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, errorPath);
    }
  }
}

export function subscribePublicCollection(
  festivalId,
  colName,
  onData,
  maxItems = 500,
  onError,
) {
  const path = `festivals/${festivalId}/${colName}`;
  const cacheKey = `pub:${festivalId}:${colName}:${maxItems}`;
  if (publicSnapshotCache.has(cacheKey)) {
    onData(publicSnapshotCache.get(cacheKey));
  }
  const q = query(festCollection(festivalId, colName), limit(maxItems));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      publicSnapshotCache.set(cacheKey, rows);
      onData(rows);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, path);
    },
  );
}

export function subscribeAdminCollection(
  festivalId,
  colName,
  onData,
  maxItems = 2000,
  onError,
) {
  const path = `festivals/${festivalId}/${colName}`;
  const cacheKey = `admin:${festivalId}:${colName}:${maxItems}`;
  if (publicSnapshotCache.has(cacheKey)) {
    onData(publicSnapshotCache.get(cacheKey));
  }
  const q = query(festCollection(festivalId, colName), limit(maxItems));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      publicSnapshotCache.set(cacheKey, rows);
      onData(rows);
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
  const cacheKey = `results:${festivalId}:${maxItems}`;
  if (publicSnapshotCache.has(cacheKey)) {
    onData(publicSnapshotCache.get(cacheKey));
  }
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
      publicSnapshotCache.set(cacheKey, items);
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
  maxItems = 1000,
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
  const uid = assertAuthed();
  const id = sanitizeId(teamId || makeId("team"));
  const path = `festivals/${festivalId}/teams/${id}`;
  const isPrathibothsava = festivalId === "prathibothsava";
  const nextName = clampStr(input.name, 100);
  const nextColor = clampStr(input.color || "#0284C7", 20);
  const payload = guardPayloadObject({
    name: nextName,
    code: clampStr(input.code || "", 20),
    color: nextColor,
    boysLeader: clampStr(input.boysLeader || "", 100),
    girlsLeader: isPrathibothsava ? "" : clampStr(input.girlsLeader || "", 100),
    boysAsstLeader: clampStr(input.boysAsstLeader || "", 100),
    girlsAsstLeader: isPrathibothsava
      ? ""
      : clampStr(input.girlsAsstLeader || "", 100),
    bonusPoints: Math.max(0, Math.min(500, Number(input.bonusPoints ?? 0))),
    deductionPoints: Math.max(0, Math.min(500, Number(input.deductionPoints ?? 0))),
    updatedAt: serverTimestamp(),
  });

  try {
    if (isNew) {
      await setDoc(festDoc(festivalId, "teams", id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      const cachedTeams = publicSnapshotCache.get(`pub:${festivalId}:teams:200`) || [];
      const prevTeam = cachedTeams.find((t) => t.id === id);
      const identityUnchanged =
        prevTeam &&
        String(prevTeam.name || "") === nextName &&
        String(prevTeam.color || "#0284C7") === nextColor;

      if (identityUnchanged) {
        await updateDoc(festDoc(festivalId, "teams", id), payload);
      } else {
        const ops = [
          {
            type: "update",
            ref: festDoc(festivalId, "teams", id),
            data: payload,
          },
        ];
        // Cascade updated team name & color into any saved result winner cards
        const resSnap = await getDocs(
          query(festCollection(festivalId, "results"), limit(300)),
        );
        resSnap.docs.forEach((d) => {
          const res = d.data();
          const winners = Array.isArray(res?.winners) ? res.winners : [];
          let touched = false;
          const nextWinners = winners.map((w) => {
            if (w?.teamId === id && (w.teamName !== nextName || w.teamColor !== nextColor)) {
              touched = true;
              return {
                ...w,
                teamName: nextName,
                teamColor: nextColor,
              };
            }
            return w;
          });
          if (touched) {
            ops.push({
              type: "update",
              ref: festDoc(festivalId, "results", d.id),
              data: {
                winners: nextWinners,
                publishedBy: uid,
                updatedAt: serverTimestamp(),
              },
            });
          }
        });
        await commitChunkedOps(ops, path);
      }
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
  assertAuthed();
  const id = sanitizeId(teamId);
  try {
    const [stuSnap, regSnap, markSnap] = await Promise.all([
      getDocs(query(festCollection(festivalId, "students"), where("teamId", "==", id), limit(2000))),
      getDocs(query(festCollection(festivalId, "registrations"), where("teamId", "==", id), limit(2000))),
      getDocs(query(festCollection(festivalId, "markEntries"), where("teamId", "==", id), limit(2000))),
    ]);
    const ops = [
      ...markSnap.docs.map((d) => ({ type: "delete", ref: festDoc(festivalId, "markEntries", d.id) })),
      ...regSnap.docs.map((d) => ({ type: "delete", ref: festDoc(festivalId, "registrations", d.id) })),
      ...stuSnap.docs.map((d) => ({ type: "delete", ref: festDoc(festivalId, "students", d.id) })),
      { type: "delete", ref: festDoc(festivalId, "teams", id) },
    ];
    await commitChunkedOps(ops, `festivals/${festivalId}/teams/${id}`);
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
  const rawZone = cleanZoneInputName(input.zoneType || input.name || "");
  const activeZones = resolveFestivalZones(
    Array.isArray(input.zones) && input.zones.length > 0
      ? input.zones
      : getCachedSettings(festivalId)?.zones,
  );
  const zoneType =
    rawZone && rawZone.toLowerCase() !== "general"
      ? rawZone
      : activeZones[0] || "Zero";
  const categoryName = clampStr(zoneType, 80);
  const categoryCode = clampStr(getCategoryZoneCode(zoneType), 20);
  const zoneIdx = activeZones.indexOf(zoneType);
  const defaultOrder = zoneIdx >= 0 ? zoneIdx : activeZones.length;
  const payload = guardPayloadObject({
    name: categoryName,
    code: categoryCode,
    zoneType,
    classes: clampStr(input.classes || "", 120),
    maxIndividualPrograms: Math.max(
      0,
      Math.min(50, Math.floor(Number(input.maxIndividualPrograms ?? 0) || 0)),
    ),
    maxGroupPrograms: Math.max(
      0,
      Math.min(50, Math.floor(Number(input.maxGroupPrograms ?? 0) || 0)),
    ),
    sortOrder: Math.max(0, Math.min(100, Number(input.sortOrder ?? defaultOrder))),
    updatedAt: serverTimestamp(),
  });

  try {
    if (isNew) {
      await setDoc(festDoc(festivalId, "categories", id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      const prevSnap = await getDoc(festDoc(festivalId, "categories", id));
      const prevZoneType = prevSnap.exists() ? prevSnap.data()?.zoneType : "";
      await updateDoc(festDoc(festivalId, "categories", id), payload);
      if (prevZoneType && prevZoneType !== zoneType) {
        const [progSnap, resSnap] = await Promise.all([
          getDocs(query(festCollection(festivalId, "programs"), where("categoryId", "==", id), limit(500))),
          getDocs(query(festCollection(festivalId, "results"), where("categoryId", "==", id), limit(500))),
        ]);
        const uid = assertAuthed();
        const syncOps = [];
        const syncedProgIds = new Set();
        progSnap.docs.forEach((d) => {
          syncedProgIds.add(d.id);
          syncOps.push({
            type: "update",
            ref: festDoc(festivalId, "programs", d.id),
            data: guardPayloadObject({
              categoryName,
              zoneType,
              updatedAt: serverTimestamp(),
            }),
          });
        });
        resSnap.docs.forEach((d) => {
          syncOps.push({
            type: "update",
            ref: festDoc(festivalId, "results", d.id),
            data: guardPayloadObject({
              categoryName,
              zoneType,
              publishedBy: uid,
              updatedAt: serverTimestamp(),
            }),
          });
        });
        if (syncedProgIds.size > 0) {
          const schSnap = await getDocs(query(festCollection(festivalId, "schedules"), limit(500)));
          schSnap.docs.forEach((d) => {
            if (syncedProgIds.has(d.data()?.programId)) {
              syncOps.push({
                type: "update",
                ref: festDoc(festivalId, "schedules", d.id),
                data: guardPayloadObject({
                  categoryName,
                  zoneType,
                  updatedAt: serverTimestamp(),
                }),
              });
            }
          });
        }
        if (syncOps.length > 0) {
          await commitChunkedOps(syncOps, `festivals/${festivalId}/categories/${id}`);
        }
        await realignFestivalChestNumbersFromDb(festivalId, activeZones);
      }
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
// ZONE-ALIGNED CHEST NUMBER ENGINE PERSISTENCE
// =====================================================
export async function autoAlignStudentsChestNumbers(
  festivalId,
  students = [],
  categories = [],
  zonesList = null,
) {
  assertAuthed();
  const resolvedZones =
    Array.isArray(zonesList) && zonesList.length > 0
      ? zonesList
      : resolveFestivalZones(getCachedSettings(festivalId));
  const updates = buildAutoAlignedChestUpdates(
    students,
    categories,
    resolvedZones,
  );
  if (updates.length === 0) return 0;

  const chestByStudentId = new Map(updates.map((u) => [u.id, u.chestNo]));
  const ops = updates.map((u) => ({
    type: "update",
    ref: festDoc(festivalId, "students", u.id),
    data: {
      chestNo: u.chestNo,
      sortOrder: u.sortOrder,
      updatedAt: serverTimestamp(),
    },
  }));

  // Cascade updated chest numbers into linked registrations
  const regSnap = await getDocs(query(festCollection(festivalId, "registrations"), limit(2000)));
  regSnap.docs.forEach((d) => {
    const reg = d.data();
    const sIds = Array.isArray(reg.studentIds) ? reg.studentIds : [];
    const oldChests = Array.isArray(reg.chestNumbers) ? reg.chestNumbers : [];
    let changed = false;
    const nextChests = sIds.map((sid, idx) => {
      const updatedChest = chestByStudentId.get(sid);
      if (updatedChest && updatedChest !== oldChests[idx]) {
        changed = true;
        return updatedChest;
      }
      return clampStr(oldChests[idx] || "", 30);
    });
    if (changed && sIds.length > 0) {
      ops.push({
        type: "update",
        ref: festDoc(festivalId, "registrations", d.id),
        data: {
          chestNumbers: nextChests,
          updatedAt: serverTimestamp(),
        },
      });
    }
  });

  await commitChunkedOps(ops, `festivals/${festivalId}/students`);
  return updates.length;
}

async function realignFestivalChestNumbersFromDb(
  festivalId,
  overrideZones = null,
) {
  const [stuSnap, catSnap, latestSettings] = await Promise.all([
    getDocs(query(festCollection(festivalId, "students"), limit(2000))),
    getDocs(query(festCollection(festivalId, "categories"), limit(100))),
    overrideZones
      ? Promise.resolve(null)
      : getLatestMergedSettings(festivalId, getCachedSettings(festivalId)),
  ]);
  const allStudents = stuSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  if (allStudents.length === 0) return 0;
  const allCategories = catSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const zonesList =
    Array.isArray(overrideZones) && overrideZones.length > 0
      ? overrideZones
      : resolveFestivalZones(latestSettings);
  return autoAlignStudentsChestNumbers(
    festivalId,
    allStudents,
    allCategories,
    zonesList,
  );
}

export async function reorderStudentInGroup(
  festivalId,
  students = [],
  categories = [],
  studentId,
  direction = "up",
  zonesList = null,
) {
  const resolvedZones =
    Array.isArray(zonesList) && zonesList.length > 0
      ? zonesList
      : resolveFestivalZones(getCachedSettings(festivalId));
  const plan = buildSameClassReorderPlan(
    students,
    categories,
    studentId,
    direction,
    resolvedZones,
  );
  if (!plan) return false;

  const batch = writeBatch(db);
  plan.reorderedClassPeers.forEach((s, orderIdx) => {
    batch.update(festDoc(festivalId, "students", s.id), {
      sortOrder: orderIdx + 1,
      updatedAt: serverTimestamp(),
    });
  });

  try {
    await batch.commit();
    await autoAlignStudentsChestNumbers(
      festivalId,
      plan.normalizedStudents,
      categories,
      resolvedZones,
    );
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `festivals/${festivalId}/students`,
    );
  }
}

// =====================================================
// STUDENTS CRUD
// =====================================================
export async function saveStudent(festivalId, studentId, input, isNew = false) {
  assertAuthed();
  const id = sanitizeId(studentId || makeId("stu"));
  const path = `festivals/${festivalId}/students/${id}`;
  const isPrathibothsava = festivalId === "prathibothsava";
  const cleanCategoryId = sanitizeId(input.categoryId);
  let cleanChestNo = clampStr(input.chestNo || "", 30);
  if (!cleanChestNo && cleanCategoryId) {
    const [stuSnap, catSnap, latestSettings] = await Promise.all([
      getDocs(query(festCollection(festivalId, "students"), limit(2000))),
      getDocs(query(festCollection(festivalId, "categories"), limit(100))),
      getLatestMergedSettings(festivalId, getCachedSettings(festivalId)),
    ]);
    const resolved = resolveChestNumberOnZoneChange({
      nextCategoryId: cleanCategoryId,
      previousCategoryId: "",
      currentChestNo: "",
      studentId: isNew ? "" : id,
      students: stuSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      categories: catSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      zonesList: resolveFestivalZones(latestSettings),
    });
    cleanChestNo = clampStr(resolved.chestNo, 30);
  }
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

  const cleanGender = isPrathibothsava
    ? "Boys"
    : ["Boys", "Girls", "Other"].includes(input.gender)
      ? input.gender
      : "Boys";
  const sortOrder = Math.max(0, Math.min(5000, Number(input.sortOrder ?? 0)));
  const cleanName = clampStr(input.name, 120);

  const payload = guardPayloadObject({
    name: cleanName,
    chestNo: cleanChestNo,
    teamId: sanitizeId(input.teamId),
    categoryId: sanitizeId(input.categoryId),
    className: clampStr(input.className || "Class 1", 60),
    gender: cleanGender,
    sortOrder,
    updatedAt: serverTimestamp(),
  });

  try {
    if (isNew) {
      await setDoc(festDoc(festivalId, "students", id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      const ops = [
        {
          type: "update",
          ref: festDoc(festivalId, "students", id),
          data: payload,
        },
      ];
      // Propagate updated student name & chestNo to linked registrations
      const regSnap = await getDocs(
        query(
          festCollection(festivalId, "registrations"),
          where("studentIds", "array-contains", id),
          limit(500),
        ),
      );
      regSnap.docs.forEach((d) => {
        const reg = d.data();
        const sIds = Array.isArray(reg.studentIds) ? reg.studentIds : [];
        const sNames = Array.isArray(reg.studentNames) ? [...reg.studentNames] : [];
        const sChests = Array.isArray(reg.chestNumbers) ? [...reg.chestNumbers] : [];
        const idx = sIds.indexOf(id);
        if (idx >= 0) {
          sNames[idx] = clampStr(cleanName, 100);
          sChests[idx] = cleanChestNo;
          const nextEntryLabel =
            sIds.length === 1
              ? clampStr(cleanName, 140)
              : clampStr(reg.entryLabel || sNames.join(", "), 140);
          ops.push({
            type: "update",
            ref: festDoc(festivalId, "registrations", d.id),
            data: {
              studentNames: sNames.map((n) => clampStr(n, 100)),
              chestNumbers: sChests.map((c) => clampStr(c, 30)),
              entryLabel: nextEntryLabel,
              updatedAt: serverTimestamp(),
            },
          });
        }
      });
      await commitChunkedOps(ops, path);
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
  assertAuthed();
  const isPrathibothsava = festivalId === "prathibothsava";
  const limited = rows.slice(0, 200);
  const ops = limited.map((row, idx) => {
    const id = makeId("stu");
    const cleanGender = isPrathibothsava
      ? "Boys"
      : ["Boys", "Girls", "Other"].includes(row.gender)
        ? row.gender
        : "Boys";
    return {
      type: "set",
      ref: festDoc(festivalId, "students", id),
      data: guardPayloadObject({
        name: clampStr(row.name, 120),
        chestNo: clampStr(row.chestNo, 30),
        teamId: sanitizeId(row.teamId),
        categoryId: sanitizeId(row.categoryId),
        className: clampStr(row.className || "Class 1", 60),
        gender: cleanGender,
        sortOrder: Math.max(0, Math.min(5000, Number(row.sortOrder ?? idx + 1))),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    };
  });
  await commitChunkedOps(ops, `festivals/${festivalId}/students`);
  return limited.length;
}

export async function deleteStudent(festivalId, studentId) {
  assertAuthed();
  const id = sanitizeId(studentId);
  try {
    const regSnap = await getDocs(
      query(
        festCollection(festivalId, "registrations"),
        where("studentIds", "array-contains", id),
        limit(500),
      ),
    );
    const ops = [];
    for (const d of regSnap.docs) {
      const reg = d.data();
      const sIds = Array.isArray(reg.studentIds) ? reg.studentIds : [];
      const sNames = Array.isArray(reg.studentNames) ? reg.studentNames : [];
      const sChests = Array.isArray(reg.chestNumbers) ? reg.chestNumbers : [];
      const keepIndices = [];
      sIds.forEach((sid, idx) => {
        if (sid !== id) keepIndices.push(idx);
      });

      if (keepIndices.length === 0) {
        ops.push({
          type: "delete",
          ref: festDoc(festivalId, "registrations", d.id),
        });
        if (reg.programId) {
          ops.push({
            type: "delete",
            ref: festDoc(
              festivalId,
              "markEntries",
              sanitizeId(`${reg.programId}_${d.id}`),
            ),
          });
        }
      } else {
        const nextIds = keepIndices.map((idx) => sanitizeId(sIds[idx]));
        const nextNames = keepIndices.map((idx) => clampStr(sNames[idx] || "", 100));
        const nextChests = keepIndices.map((idx) => clampStr(sChests[idx] || "", 30));
        ops.push({
          type: "update",
          ref: festDoc(festivalId, "registrations", d.id),
          data: {
            studentIds: nextIds,
            studentNames: nextNames,
            chestNumbers: nextChests,
            entryLabel: clampStr(nextNames.join(", "), 140),
            updatedAt: serverTimestamp(),
          },
        });
      }
    }
    ops.push({
      type: "delete",
      ref: festDoc(festivalId, "students", id),
    });
    await commitChunkedOps(ops, `festivals/${festivalId}/students/${id}`);
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `festivals/${festivalId}/students/${id}`,
    );
  }
}

export async function bulkUpdateStudentsGroup(
  festivalId,
  studentIds = [],
  { teamId = "", categoryId = "" } = {},
) {
  assertAuthed();
  const ids = Array.from(
    new Set((Array.isArray(studentIds) ? studentIds : []).map(sanitizeId).filter(Boolean)),
  ).slice(0, 500);
  const cleanTeamId = teamId ? sanitizeId(teamId) : "";
  const cleanCategoryId = categoryId ? sanitizeId(categoryId) : "";
  if (ids.length === 0 || (!cleanTeamId && !cleanCategoryId)) return 0;

  let chestByStudentId = new Map();
  let regDocs = [];

  if (cleanCategoryId) {
    const [stuSnap, catSnap, regSnap, latestSettings] = await Promise.all([
      getDocs(query(festCollection(festivalId, "students"), limit(2000))),
      getDocs(query(festCollection(festivalId, "categories"), limit(100))),
      getDocs(query(festCollection(festivalId, "registrations"), limit(2000))),
      getLatestMergedSettings(festivalId, getCachedSettings(festivalId)),
    ]);
    chestByStudentId = buildBatchZoneChestUpdates({
      studentIds: ids,
      nextCategoryId: cleanCategoryId,
      students: stuSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      categories: catSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      zonesList: resolveFestivalZones(latestSettings),
    });
    regDocs = regSnap.docs;
  }

  const ops = ids.map((id) => {
    const patch = { updatedAt: serverTimestamp() };
    if (cleanTeamId) patch.teamId = cleanTeamId;
    if (cleanCategoryId) patch.categoryId = cleanCategoryId;
    if (chestByStudentId.has(id)) {
      patch.chestNo = clampStr(chestByStudentId.get(id), 30);
    }
    return {
      type: "update",
      ref: festDoc(festivalId, "students", id),
      data: patch,
    };
  });

  if (chestByStudentId.size > 0 && regDocs.length > 0) {
    regDocs.forEach((d) => {
      const reg = d.data();
      const sIds = Array.isArray(reg.studentIds) ? reg.studentIds : [];
      const oldChests = Array.isArray(reg.chestNumbers) ? reg.chestNumbers : [];
      let changed = false;
      const nextChests = sIds.map((sid, idx) => {
        const updatedChest = chestByStudentId.get(sid);
        if (updatedChest && updatedChest !== oldChests[idx]) {
          changed = true;
          return updatedChest;
        }
        return clampStr(oldChests[idx] || "", 30);
      });
      if (changed && sIds.length > 0) {
        ops.push({
          type: "update",
          ref: festDoc(festivalId, "registrations", d.id),
          data: {
            chestNumbers: nextChests,
            updatedAt: serverTimestamp(),
          },
        });
      }
    });
  }

  await commitChunkedOps(ops, `festivals/${festivalId}/students`);
  return ids.length;
}

export async function bulkDeleteStudents(festivalId, studentIds = []) {
  assertAuthed();
  const idSet = new Set(
    (Array.isArray(studentIds) ? studentIds : []).map(sanitizeId).filter(Boolean),
  );
  if (idSet.size === 0) return 0;

  try {
    const regSnap = await getDocs(query(festCollection(festivalId, "registrations"), limit(2000)));
    const ops = [];
    for (const d of regSnap.docs) {
      const reg = d.data();
      const sIds = Array.isArray(reg.studentIds) ? reg.studentIds : [];
      if (!sIds.some((sid) => idSet.has(sid))) continue;
      const sNames = Array.isArray(reg.studentNames) ? reg.studentNames : [];
      const sChests = Array.isArray(reg.chestNumbers) ? reg.chestNumbers : [];
      const keepIndices = [];
      sIds.forEach((sid, idx) => {
        if (!idSet.has(sid)) keepIndices.push(idx);
      });
      if (keepIndices.length === 0) {
        ops.push({ type: "delete", ref: festDoc(festivalId, "registrations", d.id) });
        if (reg.programId) {
          ops.push({
            type: "delete",
            ref: festDoc(festivalId, "markEntries", sanitizeId(`${reg.programId}_${d.id}`)),
          });
        }
      } else {
        const nextIds = keepIndices.map((idx) => sanitizeId(sIds[idx]));
        const nextNames = keepIndices.map((idx) => clampStr(sNames[idx] || "", 100));
        const nextChests = keepIndices.map((idx) => clampStr(sChests[idx] || "", 30));
        ops.push({
          type: "update",
          ref: festDoc(festivalId, "registrations", d.id),
          data: {
            studentIds: nextIds,
            studentNames: nextNames,
            chestNumbers: nextChests,
            entryLabel: clampStr(nextNames.join(", "), 140),
            updatedAt: serverTimestamp(),
          },
        });
      }
    }
    idSet.forEach((id) => {
      ops.push({ type: "delete", ref: festDoc(festivalId, "students", id) });
    });
    await commitChunkedOps(ops, `festivals/${festivalId}/students`);
    return idSet.size;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `festivals/${festivalId}/students`);
  }
}

export async function syncAllStudentReferencesAcrossFestival(festivalId) {
  const uid = assertAuthed();
  try {
    const [stuSnap, teamSnap, regSnap, resSnap] = await Promise.all([
      getDocs(query(festCollection(festivalId, "students"), limit(2000))),
      getDocs(query(festCollection(festivalId, "teams"), limit(200))),
      getDocs(query(festCollection(festivalId, "registrations"), limit(2000))),
      getDocs(query(festCollection(festivalId, "results"), limit(500))),
    ]);

    const studentsById = new Map();
    const studentsByChest = new Map();
    stuSnap.docs.forEach((d) => {
      const stu = { id: d.id, ...d.data() };
      studentsById.set(d.id, stu);
      const chest = String(stu.chestNo || "").trim();
      if (chest) studentsByChest.set(chest, stu);
    });

    const teamsById = new Map();
    teamSnap.docs.forEach((d) => {
      teamsById.set(d.id, { id: d.id, ...d.data() });
    });

    const regOps = [];
    const updatedRegById = new Map();
    regSnap.docs.forEach((d) => {
      const reg = { id: d.id, ...d.data() };
      const sIds = Array.isArray(reg.studentIds) ? reg.studentIds : [];
      const sNames = Array.isArray(reg.studentNames) ? reg.studentNames : [];
      const sChests = Array.isArray(reg.chestNumbers) ? reg.chestNumbers : [];

      let changed = false;
      const nextNames = sIds.map((sid, idx) => {
        const stu = studentsById.get(sid);
        const liveName = stu?.name ? clampStr(stu.name, 100) : clampStr(sNames[idx] || "", 100);
        if (liveName !== String(sNames[idx] || "")) changed = true;
        return liveName;
      });
      const nextChests = sIds.map((sid, idx) => {
        const stu = studentsById.get(sid);
        const liveChest = stu?.chestNo ? clampStr(stu.chestNo, 30) : clampStr(sChests[idx] || "", 30);
        if (liveChest !== String(sChests[idx] || "")) changed = true;
        return liveChest;
      });
      const nextLabel = clampStr(nextNames.join(", "), 140);
      if (nextLabel !== String(reg.entryLabel || "")) changed = true;

      if (changed && sIds.length > 0) {
        regOps.push({
          type: "update",
          ref: festDoc(festivalId, "registrations", d.id),
          data: {
            studentNames: nextNames,
            chestNumbers: nextChests,
            entryLabel: nextLabel,
            updatedAt: serverTimestamp(),
          },
        });
      }
      updatedRegById.set(d.id, {
        ...reg,
        studentNames: nextNames,
        chestNumbers: nextChests,
        entryLabel: nextLabel,
      });
    });

    const resOps = [];
    resSnap.docs.forEach((d) => {
      const res = d.data();
      const winners = Array.isArray(res.winners) ? res.winners : [];
      let changed = false;
      const nextWinners = winners.map((w) => {
        const team = teamsById.get(w.teamId);
        const nextTeamName = team?.name ? clampStr(team.name, 100) : w.teamName;
        const nextTeamColor = team?.color || w.teamColor;
        if (nextTeamName !== w.teamName || nextTeamColor !== w.teamColor) {
          changed = true;
        }
        const reg = w.registrationId ? updatedRegById.get(w.registrationId) : null;
        const rawMembers = Array.isArray(w.members) ? w.members : [];
        let nextMembers = rawMembers.map((m) => {
          const stu =
            (m?.id && studentsById.get(m.id)) ||
            (m?.chestNo && studentsByChest.get(String(m.chestNo).trim())) ||
            null;
          if (!stu) return m;
          const nm = stu.name || m.name;
          const ch = stu.chestNo || m.chestNo;
          const gd = stu.gender || m.gender;
          if (nm !== m.name || ch !== m.chestNo || gd !== m.gender) {
            changed = true;
          }
          return { ...m, id: stu.id, name: nm, chestNo: ch, gender: gd };
        });

        let nextParticipantName = w.participantName;
        let nextChestNo = w.chestNo;
        if (reg && Array.isArray(reg.studentNames) && reg.studentNames.length > 0) {
          nextParticipantName = clampStr(reg.studentNames.join(", "), 140);
          nextChestNo = clampStr((reg.chestNumbers || []).join(", "), 60);
          if (
            nextParticipantName !== w.participantName ||
            nextChestNo !== w.chestNo
          ) {
            changed = true;
          }
        } else if (nextMembers.length === 1 && nextMembers[0]) {
          const solo = nextMembers[0];
          if (solo.name && solo.name !== nextParticipantName) {
            nextParticipantName = clampStr(solo.name, 140);
            changed = true;
          }
          if (solo.chestNo && solo.chestNo !== nextChestNo) {
            nextChestNo = clampStr(solo.chestNo, 60);
            changed = true;
          }
        }

        return {
          ...w,
          teamName: nextTeamName,
          teamColor: nextTeamColor,
          participantName: nextParticipantName,
          chestNo: nextChestNo,
          members: nextMembers,
        };
      });

      if (changed) {
        resOps.push({
          type: "update",
          ref: festDoc(festivalId, "results", d.id),
          data: {
            winners: nextWinners,
            publishedBy: uid,
            updatedAt: serverTimestamp(),
          },
        });
      }
    });

    await commitChunkedOps([...regOps, ...resOps], `festivals/${festivalId}/sync`);
    return {
      updatedRegistrations: regOps.length,
      updatedResults: resOps.length,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `festivals/${festivalId}/sync`);
  }
}

// =====================================================
// PROGRAMS CRUD
// =====================================================
export async function saveProgram(festivalId, programId, input, isNew = false) {
  const uid = assertAuthed();
  const id = sanitizeId(programId || makeId("prog"));
  const path = `festivals/${festivalId}/programs/${id}`;
  const isPrathibothsava = festivalId === "prathibothsava";
  const programType = PROGRAM_TYPES.includes(input.type)
    ? input.type
    : "individual";
  const stageZone = STAGE_ZONES.includes(input.stageZone)
    ? input.stageZone
    : input.isStageItem === false
      ? "Off Stage"
      : "Stage";
  const isGeneralProg =
    programType === "general" || input.categoryId === "general";
  const rawZone = cleanZoneInputName(input.zoneType || "");
  const availableZones = resolveFestivalZones(
    Array.isArray(input.availableZones) && input.availableZones.length > 0
      ? input.availableZones
      : getCachedSettings(festivalId)?.zones,
  );
  const zoneType = isGeneralProg
    ? "General"
    : rawZone || availableZones[0] || "Ground";
  const maxMarks = Math.max(1, Math.min(100, Number(input.maxMarks ?? 100)));
  const rawEligibleZones = Array.isArray(input.eligibleZones)
    ? Array.from(
        new Set(
          input.eligibleZones
            .map((z) => cleanZoneInputName(z))
            .filter((z) => Boolean(z) && z.toLowerCase() !== "general"),
        ),
      ).slice(0, 20)
    : [];
  const eligibleZones = isGeneralProg
    ? rawEligibleZones.length > 0
      ? rawEligibleZones
      : availableZones
    : [];

  const cleanGender = isPrathibothsava
    ? input.gender === "Mixed"
      ? "Mixed"
      : "Boys"
    : ["Boys", "Girls", "Mixed"].includes(input.gender)
      ? input.gender
      : "Mixed";

  let resolvedCode = normalizeProgramNumberInput(input.code);
  if (isNew) {
    const existingSnap = await getDocs(
      query(festCollection(festivalId, "programs"), limit(500)),
    );
    const existingPrograms = existingSnap.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    }));
    const usedNumbers = new Set(
      existingPrograms
        .map((p) => extractProgramNumber(p?.code))
        .filter((n) => n !== null),
    );
    const requestedNum = resolvedCode ? extractProgramNumber(resolvedCode) : null;
    if (!requestedNum || usedNumbers.has(requestedNum)) {
      resolvedCode = getNextProgramNumber(
        existingPrograms,
        DEFAULT_PROGRAM_START_NUMBER,
      );
    }
  }
  const cleanName = clampStr(input.name, 140);
  const cleanCategoryName = clampStr(input.categoryName || "", 80);

  try {
    if (isNew) {
      const createPayload = guardPayloadObject({
        name: cleanName,
        code: clampStr(resolvedCode || String(DEFAULT_PROGRAM_START_NUMBER), 30),
        type: programType,
        categoryId: clampStr(input.categoryId, 128),
        categoryName: cleanCategoryName,
        zoneType,
        stageZone,
        gender: cleanGender,
        stageName: clampStr(input.stageName || "", 80),
        scheduledTime: clampStr(input.scheduledTime || "", 80),
        maxMarks,
        eligibleZones,
        maxParticipantsPerTeam: normalizeProgramMaxParticipantsPerTeam(
          input.maxParticipantsPerTeam,
          festivalId,
        ),
        groupSize: Math.max(1, Math.min(30, Number(input.groupSize ?? 1))),
        isStageItem: stageZone === "Stage",
        status: ["upcoming", "ongoing", "completed", "published"].includes(
          input.status,
        )
          ? input.status
          : "upcoming",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(festDoc(festivalId, "programs", id), createPayload);
      return id;
    }

    const prevSnap = await getDoc(festDoc(festivalId, "programs", id));
    const prev = prevSnap.exists() ? prevSnap.data() : null;
    const finalCode = clampStr(
      resolvedCode || prev?.code || String(DEFAULT_PROGRAM_START_NUMBER),
      30,
    );
    const updatePayload = guardPayloadObject({
      name: cleanName,
      code: finalCode,
      type: programType,
      categoryId: clampStr(input.categoryId, 128),
      categoryName: cleanCategoryName,
      zoneType,
      stageZone,
      gender: cleanGender,
      stageName: clampStr(input.stageName || "", 80),
      scheduledTime: clampStr(input.scheduledTime || "", 80),
      maxMarks,
      eligibleZones,
      maxParticipantsPerTeam: normalizeProgramMaxParticipantsPerTeam(
        input.maxParticipantsPerTeam,
        festivalId,
      ),
      groupSize: Math.max(1, Math.min(30, Number(input.groupSize ?? 1))),
      isStageItem: stageZone === "Stage",
      status: ["upcoming", "ongoing", "completed", "published"].includes(
        input.status,
      )
        ? input.status
        : "upcoming",
      updatedAt: serverTimestamp(),
    });

    const ops = [
      {
        type: "update",
        ref: festDoc(festivalId, "programs", id),
        data: updatePayload,
      },
    ];

    // Deep cross-module sync to linked schedules & results when core metadata changed
    const coreChanged =
      !prev ||
      prev.name !== cleanName ||
      prev.code !== finalCode ||
      prev.type !== programType ||
      prev.categoryId !== updatePayload.categoryId ||
      prev.categoryName !== cleanCategoryName ||
      prev.zoneType !== zoneType ||
      prev.stageZone !== stageZone ||
      prev.gender !== cleanGender ||
      Number(prev.maxMarks ?? 100) !== maxMarks;

    if (coreChanged) {
      const [schSnap, resSnap] = await Promise.all([
        getDocs(
          query(
            festCollection(festivalId, "schedules"),
            where("programId", "==", id),
            limit(200),
          ),
        ),
        getDoc(festDoc(festivalId, "results", id)),
      ]);
      schSnap.docs.forEach((d) => {
        ops.push({
          type: "update",
          ref: festDoc(festivalId, "schedules", d.id),
          data: guardPayloadObject({
            programName: cleanName,
            categoryName: cleanCategoryName,
            zoneType,
            stageZone,
            updatedAt: serverTimestamp(),
          }),
        });
      });
      if (resSnap.exists()) {
        ops.push({
          type: "update",
          ref: festDoc(festivalId, "results", id),
          data: guardPayloadObject({
            programName: cleanName,
            programCode: finalCode,
            programType,
            categoryId: updatePayload.categoryId,
            categoryName: cleanCategoryName,
            zoneType,
            stageZone,
            gender: cleanGender,
            maxMarks,
            publishedBy: uid,
            updatedAt: serverTimestamp(),
          }),
        });
      }
    }

    await commitChunkedOps(ops, path);
    return id;
  } catch (err) {
    handleFirestoreError(
      err,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      path,
    );
  }
}

export async function renumberFestivalPrograms(
  festivalId,
  programs = [],
  startAt = DEFAULT_PROGRAM_START_NUMBER,
) {
  const uid = assertAuthed();
  const safeStart = Math.max(
    1,
    Math.min(99999, Math.floor(Number(startAt) || DEFAULT_PROGRAM_START_NUMBER)),
  );
  let sourcePrograms = Array.isArray(programs) ? programs : [];
  if (sourcePrograms.length === 0) {
    const snap = await getDocs(
      query(festCollection(festivalId, "programs"), limit(500)),
    );
    sourcePrograms = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }
  const updates = buildSequentialProgramNumberUpdates(sourcePrograms, safeStart);
  if (updates.length === 0) return 0;

  try {
    const resSnap = await getDocs(
      query(festCollection(festivalId, "results"), limit(1000)),
    );
    const resultIds = new Set(resSnap.docs.map((d) => d.id));
    const ops = [];
    updates.forEach(({ id, code }) => {
      ops.push({
        type: "update",
        ref: festDoc(festivalId, "programs", id),
        data: guardPayloadObject({
          code,
          updatedAt: serverTimestamp(),
        }),
      });
      if (resultIds.has(id)) {
        ops.push({
          type: "update",
          ref: festDoc(festivalId, "results", id),
          data: guardPayloadObject({
            programCode: code,
            publishedBy: uid,
            updatedAt: serverTimestamp(),
          }),
        });
      }
    });
    await commitChunkedOps(ops, `festivals/${festivalId}/programs`);
    return updates.length;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `festivals/${festivalId}/programs`,
    );
  }
}

export async function bulkCreatePrograms(festivalId, inputs = []) {
  assertAuthed();
  const isPrathibothsava = festivalId === "prathibothsava";
  const availableZones = resolveFestivalZones(getCachedSettings(festivalId)?.zones);
  const existingSnap = await getDocs(
    query(festCollection(festivalId, "programs"), limit(500)),
  );
  let nextNum = Number(
    getNextProgramNumber(
      existingSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      DEFAULT_PROGRAM_START_NUMBER,
    ),
  );
  const ops = inputs.slice(0, 100).map((input) => {
    const id = makeId("prog");
    const explicitNum = normalizeProgramNumberInput(input.code);
    const assignedCode = explicitNum || String(nextNum++);
    if (explicitNum) {
      const n = extractProgramNumber(explicitNum);
      if (n !== null && n >= nextNum) nextNum = n + 1;
    }
    const programType = PROGRAM_TYPES.includes(input.type) ? input.type : "individual";
    const stageZone = STAGE_ZONES.includes(input.stageZone)
      ? input.stageZone
      : input.isStageItem === false
        ? "Off Stage"
        : "Stage";
    const isGeneralProg = programType === "general" || input.categoryId === "general";
    const rawZone = cleanZoneInputName(input.zoneType || "");
    const zoneType = isGeneralProg ? "General" : rawZone || availableZones[0] || "Ground";
    const eligibleZones = isGeneralProg
      ? Array.isArray(input.eligibleZones) && input.eligibleZones.length > 0
        ? input.eligibleZones
        : availableZones
      : [];
    const cleanGender = isPrathibothsava
      ? input.gender === "Mixed"
        ? "Mixed"
        : "Boys"
      : ["Boys", "Girls", "Mixed"].includes(input.gender)
        ? input.gender
        : "Mixed";

    return {
      type: "set",
      ref: festDoc(festivalId, "programs", id),
      data: guardPayloadObject({
        name: clampStr(input.name, 140),
        code: clampStr(assignedCode, 30),
        type: programType,
        categoryId: clampStr(input.categoryId, 128),
        categoryName: clampStr(input.categoryName || "", 80),
        zoneType,
        stageZone,
        gender: cleanGender,
        stageName: clampStr(input.stageName || "", 80),
        scheduledTime: clampStr(input.scheduledTime || "", 80),
        maxMarks: Math.max(1, Math.min(100, Number(input.maxMarks ?? 100))),
        eligibleZones,
        maxParticipantsPerTeam: normalizeProgramMaxParticipantsPerTeam(
          input.maxParticipantsPerTeam,
          festivalId,
        ),
        groupSize: Math.max(1, Math.min(30, Number(input.groupSize ?? 1))),
        isStageItem: stageZone === "Stage",
        status: "upcoming",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    };
  });
  await commitChunkedOps(ops, `festivals/${festivalId}/programs`);
  return ops.length;
}

export async function deleteProgram(festivalId, programId) {
  assertAuthed();
  const id = sanitizeId(programId);
  try {
    const [regSnap, markSnap, schSnap, resSnap, judgeSnap] = await Promise.all([
      getDocs(query(festCollection(festivalId, "registrations"), where("programId", "==", id), limit(1000))),
      getDocs(query(festCollection(festivalId, "markEntries"), where("programId", "==", id), limit(1000))),
      getDocs(query(festCollection(festivalId, "schedules"), where("programId", "==", id), limit(200))),
      getDoc(festDoc(festivalId, "results", id)),
      getDocs(query(festCollection(festivalId, "judges"), limit(200))),
    ]);
    const judgeCleanupOps = judgeSnap.docs
      .filter((d) => {
        const list = d.data()?.assignedProgramIds;
        return Array.isArray(list) && list.includes(id);
      })
      .map((d) => ({
        type: "update",
        ref: festDoc(festivalId, "judges", d.id),
        data: guardPayloadObject({
          assignedProgramIds: d
            .data()
            .assignedProgramIds.filter((pid) => pid !== id),
          updatedAt: serverTimestamp(),
        }),
      }));
    const ops = [
      ...markSnap.docs.map((d) => ({ type: "delete", ref: festDoc(festivalId, "markEntries", d.id) })),
      ...regSnap.docs.map((d) => ({ type: "delete", ref: festDoc(festivalId, "registrations", d.id) })),
      ...schSnap.docs.map((d) => ({ type: "delete", ref: festDoc(festivalId, "schedules", d.id) })),
      ...judgeCleanupOps,
      ...(resSnap.exists() ? [{ type: "delete", ref: festDoc(festivalId, "results", id) }] : []),
      { type: "delete", ref: festDoc(festivalId, "programs", id) },
    ];
    await commitChunkedOps(ops, `festivals/${festivalId}/programs/${id}`);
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
  const uid = assertAuthed();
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

  const greenRoomStatus = ["registered", "reported", "absent"].includes(
    input.greenRoomStatus,
  )
    ? input.greenRoomStatus
    : "registered";

  try {
    if (isNew) {
      await setDoc(
        festDoc(festivalId, "registrations", id),
        guardPayloadObject({
          programId: sanitizeId(input.programId),
          teamId: sanitizeId(input.teamId),
          categoryId: clampStr(input.categoryId, 128),
          studentIds,
          studentNames,
          chestNumbers,
          entryLabel: clampStr(input.entryLabel || studentNames.join(", "), 140),
          codeLetter: clampStr(input.codeLetter || "", 16),
          greenRoomStatus,
          createdBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    } else {
      await updateDoc(
        festDoc(festivalId, "registrations", id),
        guardPayloadObject({
          studentIds,
          studentNames,
          chestNumbers,
          entryLabel: clampStr(input.entryLabel || studentNames.join(", "), 140),
          codeLetter: clampStr(input.codeLetter || "", 16),
          ...(input.greenRoomStatus ? { greenRoomStatus } : {}),
          updatedAt: serverTimestamp(),
        }),
      );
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

export async function bulkSaveRegistrations(festivalId, payloads = []) {
  const uid = assertAuthed();
  const ops = payloads.slice(0, 200).map((input) => {
    const id = makeId("reg");
    const studentIds = (input.studentIds || []).slice(0, 20).map((s) => sanitizeId(s));
    const studentNames = (input.studentNames || []).slice(0, 20).map((s) => clampStr(s, 100));
    const chestNumbers = (input.chestNumbers || []).slice(0, 20).map((s) => clampStr(s, 30));
    const greenRoomStatus = ["registered", "reported", "absent"].includes(
      input.greenRoomStatus,
    )
      ? input.greenRoomStatus
      : "registered";
    return {
      type: "set",
      ref: festDoc(festivalId, "registrations", id),
      data: guardPayloadObject({
        programId: sanitizeId(input.programId),
        teamId: sanitizeId(input.teamId),
        categoryId: clampStr(input.categoryId, 128),
        studentIds,
        studentNames,
        chestNumbers,
        entryLabel: clampStr(input.entryLabel || studentNames.join(", "), 140),
        codeLetter: clampStr(input.codeLetter || "", 16),
        greenRoomStatus,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    };
  });
  await commitChunkedOps(ops, `festivals/${festivalId}/registrations`);
  return ops.length;
}

export async function updateRegistrationGreenRoomStatus(
  festivalId,
  registrationId,
  nextStatus = "registered",
) {
  assertAuthed();
  const id = sanitizeId(registrationId);
  const path = `festivals/${festivalId}/registrations/${id}`;
  const normalized = ["registered", "reported", "absent"].includes(nextStatus)
    ? nextStatus
    : "registered";
  try {
    await updateDoc(
      festDoc(festivalId, "registrations", id),
      guardPayloadObject({
        greenRoomStatus: normalized,
        updatedAt: serverTimestamp(),
      }),
    );
    return normalized;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function batchUpdateRegistrationCodes(festivalId, updates = []) {
  assertAuthed();
  const ops = updates.map((u) => ({
    type: "update",
    ref: festDoc(festivalId, "registrations", sanitizeId(u.id)),
    data: {
      codeLetter: clampStr(u.codeLetter || "", 16),
      updatedAt: serverTimestamp(),
    },
  }));
  await commitChunkedOps(ops, `festivals/${festivalId}/registrations`);
}

export async function deleteRegistration(festivalId, registrationId) {
  assertAuthed();
  const id = sanitizeId(registrationId);
  try {
    const regSnap = await getDoc(festDoc(festivalId, "registrations", id));
    const ops = [];
    if (regSnap.exists()) {
      const reg = regSnap.data();
      if (reg?.programId) {
        ops.push({
          type: "delete",
          ref: festDoc(festivalId, "markEntries", sanitizeId(`${reg.programId}_${id}`)),
        });
      }
    }
    ops.push({
      type: "delete",
      ref: festDoc(festivalId, "registrations", id),
    });
    await commitChunkedOps(ops, `festivals/${festivalId}/registrations/${id}`);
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
function normalizeMarkEntryPayload(uid, entry, safeMax) {
  const cleanScore = Math.max(0, Math.min(safeMax, Number(entry.score ?? 0)));
  const rawJudgeScores = Array.isArray(entry.judgeScores)
    ? entry.judgeScores
        .slice(0, 5)
        .map((n) => Number(n))
        .filter((n) => Number.isFinite(n) && n >= 0)
        .map((n) => Math.max(0, Math.min(safeMax, Math.round(n * 100) / 100)))
    : [];
  return guardPayloadObject({
    programId: sanitizeId(entry.programId),
    registrationId: sanitizeId(entry.registrationId),
    teamId: sanitizeId(entry.teamId),
    codeLetter: clampStr(entry.codeLetter || "", 16),
    score: cleanScore,
    ...(rawJudgeScores.length > 0 ? { judgeScores: rawJudgeScores } : {}),
    maxMarks: safeMax,
    grade: ["A+", "A", "B", "C", "None"].includes(entry.grade)
      ? entry.grade
      : "None",
    rank: Math.max(0, Math.min(500, Number(entry.rank ?? 0))),
    points: Math.max(0, Math.min(500, Number(entry.points ?? 0))),
    judgeNote: clampStr(entry.judgeNote || "", 240),
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  });
}

export async function saveMarkEntry(festivalId, entry) {
  const uid = assertAuthed();
  const id = sanitizeId(`${entry.programId}_${entry.registrationId}`);
  const path = `festivals/${festivalId}/markEntries/${id}`;
  const safeMax = Math.max(1, Math.min(100, Number(entry.maxMarks ?? 100)));
  const payload = normalizeMarkEntryPayload(uid, entry, safeMax);

  try {
    await setDoc(
      festDoc(festivalId, "markEntries", id),
      { ...payload, createdAt: serverTimestamp() },
      { merge: true },
    );
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveProgramMarksBatch(
  festivalId,
  programId,
  entries = [],
  maxMarks = 100,
) {
  const uid = assertAuthed();
  const safeMax = Math.max(1, Math.min(100, Number(maxMarks ?? 100)));
  const cleanProgramId = sanitizeId(programId);

  for (let i = 0; i < entries.length; i += 200) {
    const batch = writeBatch(db);
    entries.slice(i, i + 200).forEach((entry) => {
      const id = sanitizeId(`${cleanProgramId}_${entry.registrationId}`);
      const payload = normalizeMarkEntryPayload(
        uid,
        { ...entry, programId: cleanProgramId },
        safeMax,
      );
      batch.set(
        festDoc(festivalId, "markEntries", id),
        { ...payload, createdAt: serverTimestamp() },
        { merge: true },
      );
    });
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `festivals/${festivalId}/markEntries`,
      );
    }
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
  const uid = assertAuthed();
  const progId = sanitizeId(program.id);
  const path = `festivals/${festivalId}/results/${progId}`;
  const isPrathibothsava = festivalId === "prathibothsava";

  const programType = PROGRAM_TYPES.includes(program.type)
    ? program.type
    : "individual";
  const maxMarks = Math.max(1, Math.min(100, Number(program.maxMarks ?? 100)));

  const cleanWinners = winners.slice(0, 20).map((w) => {
    const cleanMembers = Array.isArray(w.members)
      ? w.members.slice(0, 20).map((m) => ({
          id: clampStr(m.id || "", 128),
          name: clampStr(m.name || "", 140),
          chestNo: clampStr(m.chestNo || "", 30),
          gender: isPrathibothsava
            ? "Boys"
            : ["Boys", "Girls", "Other", "Mixed"].includes(m.gender)
              ? m.gender
              : "Mixed",
        }))
      : [];
    const participantCount = Math.max(
      1,
      Number(w.participantCount ?? (cleanMembers.length || 1)),
    );
    const totalPts = Number(w.points ?? 0);
    const individualPoints =
      programType === "group"
        ? roundTwoDecimals(totalPts / participantCount)
        : roundTwoDecimals(totalPts);
    const rawScore = Number(w.rawScore ?? w.score ?? 0);

    return {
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
      gender: isPrathibothsava
        ? "Boys"
        : ["Boys", "Girls", "Other", "Mixed"].includes(w.gender)
          ? w.gender
          : program.gender || "Mixed",
      members: cleanMembers,
      participantCount,
      individualPoints,
      rawScore,
      score: Number(w.score ?? 0),
      points: totalPts,
    };
  });

  const stageZone = STAGE_ZONES.includes(program.stageZone)
    ? program.stageZone
    : program.isStageItem === false
      ? "Off Stage"
      : "Stage";
  const isGeneralProg =
    programType === "general" || program.categoryId === "general";
  const rawZone = cleanZoneInputName(program.zoneType || "");
  const zoneType = isGeneralProg
    ? "General"
    : rawZone || "Ground";

  const docData = guardPayloadObject({
    programId: progId,
    programName: clampStr(program.name, 140),
    programCode: clampStr(program.code, 30),
    programType,
    categoryId: clampStr(program.categoryId, 128),
    categoryName: clampStr(program.categoryName || "", 80),
    zoneType,
    stageZone,
    maxMarks,
    gender: isPrathibothsava
      ? "Boys"
      : ["Boys", "Girls", "Mixed"].includes(program.gender)
        ? program.gender
        : "Mixed",
    published: Boolean(published),
    winners: cleanWinners,
    publishedBy: uid,
    updatedAt: serverTimestamp(),
  });

  try {
    const batch = writeBatch(db);
    batch.set(
      festDoc(festivalId, "results", progId),
      { ...docData, createdAt: serverTimestamp() },
      { merge: true },
    );
    batch.update(festDoc(festivalId, "programs", progId), {
      status: published ? "published" : "completed",
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function bulkSetResultsPublished(
  festivalId,
  items = [],
  published = true,
) {
  const uid = assertAuthed();
  const ops = [];
  items.forEach((res) => {
    const progId = sanitizeId(res.programId || res.id);
    if (!progId) return;
    ops.push({
      type: "update",
      ref: festDoc(festivalId, "results", progId),
      data: {
        published: Boolean(published),
        publishedBy: uid,
        updatedAt: serverTimestamp(),
      },
    });
    ops.push({
      type: "update",
      ref: festDoc(festivalId, "programs", progId),
      data: {
        status: published ? "published" : "completed",
        updatedAt: serverTimestamp(),
      },
    });
  });
  await commitChunkedOps(ops, `festivals/${festivalId}/results`);
}

export async function recalculateAllFestivalResults(
  festivalId,
  {
    programs = [],
    markEntries = [],
    results = [],
    settings = null,
    teams = [],
    students = [],
    registrations = [],
  } = {},
) {
  const uid = assertAuthed();
  const resolvedSettings =
    settings || (await getLatestMergedSettings(festivalId, null));
  const safePrograms =
    programs.length > 0
      ? programs
      : await listCollectionOnce(festivalId, "programs", [], 500);
  const safeMarks =
    markEntries.length > 0
      ? markEntries
      : await listCollectionOnce(festivalId, "markEntries", [], 2000);
  const safeResults =
    results.length > 0
      ? results
      : await listCollectionOnce(festivalId, "results", [], 500);
  const safeTeams =
    teams.length > 0
      ? teams
      : await listCollectionOnce(festivalId, "teams", [], 100);
  const safeStudents =
    students.length > 0
      ? students
      : await listCollectionOnce(festivalId, "students", [], 2000);
  const safeRegs =
    registrations.length > 0
      ? registrations
      : await listCollectionOnce(festivalId, "registrations", [], 2000);

  const marksByProgram = new Map();
  safeMarks.forEach((m) => {
    if (!m?.programId) return;
    if (!marksByProgram.has(m.programId)) marksByProgram.set(m.programId, []);
    marksByProgram.get(m.programId).push(m);
  });

  const regsByProgram = new Map();
  safeRegs.forEach((r) => {
    if (!r?.programId) return;
    if (!regsByProgram.has(r.programId)) regsByProgram.set(r.programId, []);
    regsByProgram.get(r.programId).push(r);
  });

  const resultMap = new Map(
    safeResults.map((r) => [r.programId || r.id, r]),
  );
  const programMap = new Map(safePrograms.map((p) => [p.id, p]));
  const targetProgramIds = Array.from(
    new Set([...resultMap.keys(), ...marksByProgram.keys()]),
  ).filter(Boolean);

  const ops = [];
  let updatedMarks = 0;
  let updatedResults = 0;

  targetProgramIds.forEach((programId) => {
    const prog = programMap.get(programId) || null;
    const existingResult = resultMap.get(programId) || null;
    const progMarks = marksByProgram.get(programId) || [];
    const progRegs = regsByProgram.get(programId) || [];

    const { markUpdates, winners } = recomputeProgramMarksAndWinners({
      program: prog,
      programMarks: progMarks,
      existingResult,
      registrations: progRegs,
      students: safeStudents,
      settings: resolvedSettings,
      teams: safeTeams,
    });

    markUpdates.forEach((mu) => {
      const cleanId = sanitizeId(mu.id);
      if (!cleanId) return;
      ops.push({
        type: "update",
        ref: festDoc(festivalId, "markEntries", cleanId),
        data: {
          grade: ["A+", "A", "B", "C", "None"].includes(mu.grade)
            ? mu.grade
            : "None",
          rank: Math.max(0, Math.min(500, Number(mu.rank ?? 0))),
          points: Math.max(0, Math.min(500, Number(mu.points ?? 0))),
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        },
      });
      updatedMarks += 1;
    });

    if (existingResult) {
      ops.push({
        type: "update",
        ref: festDoc(festivalId, "results", sanitizeId(programId)),
        data: {
          winners: winners.slice(0, 20),
          publishedBy: uid,
          updatedAt: serverTimestamp(),
        },
      });
      updatedResults += 1;
    }
  });

  if (ops.length > 0) {
    await commitChunkedOps(ops, `festivals/${festivalId}/results-sync`);
  }

  return { updatedMarks, updatedResults };
}

export async function deleteResult(festivalId, programId) {
  assertAuthed();
  const id = sanitizeId(programId);
  try {
    const [markSnap, progSnap] = await Promise.all([
      getDocs(query(festCollection(festivalId, "markEntries"), where("programId", "==", id), limit(5))),
      getDoc(festDoc(festivalId, "programs", id)),
    ]);
    const ops = [
      {
        type: "delete",
        ref: festDoc(festivalId, "results", id),
      },
    ];
    if (progSnap.exists()) {
      ops.push({
        type: "update",
        ref: festDoc(festivalId, "programs", id),
        data: {
          status: markSnap.empty ? "upcoming" : "completed",
          updatedAt: serverTimestamp(),
        },
      });
    }
    await commitChunkedOps(ops, `festivals/${festivalId}/results/${id}`);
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
  const stageZone = STAGE_ZONES.includes(input.stageZone)
    ? input.stageZone
    : "Stage";
  const orderNum = Math.max(
    0,
    Math.min(500, Number(input.orderNumber ?? input.sortOrder ?? 1)),
  );
  const payload = guardPayloadObject({
    programId: clampStr(input.programId || "custom", 128),
    programName: clampStr(input.programName, 140),
    categoryName: clampStr(input.categoryName || "", 80),
    zoneType: clampStr(input.zoneType || "", 40),
    stageZone,
    stageName: clampStr(input.stageName || "Main Stage", 80),
    eventDate: clampStr(input.eventDate || "", 20),
    dayLabel: clampStr(input.dayLabel || input.eventDate || "00/00/0000", 60),
    startTime: clampStr(input.startTime || "", 30),
    endTime: clampStr(input.endTime || "", 30),
    orderNumber: orderNum,
    isBreak: Boolean(input.isBreak),
    status: ["scheduled", "live", "completed"].includes(input.status)
      ? input.status
      : "scheduled",
    sortOrder: Number(input.sortOrder ?? orderNum),
    updatedAt: serverTimestamp(),
  });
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

export async function batchSaveScheduleTimes(festivalId, updates = []) {
  assertAuthed();
  const safeUpdates = Array.isArray(updates) ? updates.slice(0, 300) : [];
  if (safeUpdates.length === 0) return 0;

  const ops = safeUpdates
    .map((u) => {
      const id = sanitizeId(u?.id);
      if (!id) return null;
      return {
        type: "update",
        ref: festDoc(festivalId, "schedules", id),
        data: {
          startTime: clampStr(u.startTime || "", 30),
          endTime: clampStr(u.endTime || "", 30),
          updatedAt: serverTimestamp(),
        },
      };
    })
    .filter(Boolean);

  await commitChunkedOps(ops, `festivals/${festivalId}/schedules`);
  return ops.length;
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
  const uid = assertAuthed();
  const path = `festivals/${festivalId}/financeRecords/${id}`;
  const payload = guardPayloadObject({
    type: input.type === "income" ? "income" : "expense",
    title: clampStr(input.title, 140),
    category: clampStr(input.category, 60),
    amount: Math.max(0, Number(input.amount ?? 0)),
    date: clampStr(input.date, 30),
    notes: clampStr(input.notes || "", 300),
    updatedAt: serverTimestamp(),
  });

  try {
    if (isNew) {
      await setDoc(festDoc(festivalId, "financeRecords", id), {
        ...payload,
        createdBy: uid,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(festDoc(festivalId, "financeRecords", id), payload);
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
  const cacheKey = `ann:${festivalId}:${maxItems}`;
  if (publicSnapshotCache.has(cacheKey)) {
    onData(publicSnapshotCache.get(cacheKey));
  }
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
      publicSnapshotCache.set(cacheKey, items);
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
  const uid = assertAuthed("Super Admin authentication required");
  const path = `festivals/${festivalId}/announcements/${id}`;
  const category = ANNOUNCEMENT_CATEGORIES.includes(input.category)
    ? input.category
    : "General";

  const safeAttachmentUrl = safeExternalUrl(input.attachmentUrl || "", 500);
  if (
    input.attachmentUrl &&
    String(input.attachmentUrl).trim() &&
    !safeAttachmentUrl
  ) {
    throw new Error(
      "Blocked by firewall: Attachment URL must be a valid public http(s) address.",
    );
  }

  const payload = guardPayloadObject({
    title: sanitizeText(input.title, 160),
    body: sanitizeText(input.body, 2000, true),
    category,
    dateLabel: sanitizeText(input.dateLabel || "", 60),
    attachmentUrl: safeAttachmentUrl,
    attachmentLabel: sanitizeText(input.attachmentLabel || "", 80),
    pinned: Boolean(input.pinned),
    published: Boolean(input.published ?? true),
    updatedAt: serverTimestamp(),
  });

  try {
    if (isNew) {
      await setDoc(festDoc(festivalId, "announcements", id), {
        ...payload,
        createdBy: uid,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(festDoc(festivalId, "announcements", id), payload);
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
// JUDGES ROSTER & PROGRAM ASSIGNMENTS CRUD
// =====================================================
export async function saveJudge(
  festivalId,
  judgeId,
  input,
  isNew = false,
) {
  assertAuthed();
  const id = sanitizeId(judgeId || makeId("jdg"));
  const path = `festivals/${festivalId}/judges/${id}`;
  const cleanIds = Array.isArray(input.assignedProgramIds)
    ? Array.from(
        new Set(
          input.assignedProgramIds
            .map((pid) => sanitizeId(pid))
            .filter(Boolean),
        ),
      ).slice(0, 250)
    : [];
  const payload = guardPayloadObject({
    name: sanitizeText(input.name, 120),
    code: clampStr(input.code || "", 24),
    specialty: sanitizeText(input.specialty || "", 160),
    assignedProgramIds: cleanIds,
    status: input.status === "disabled" ? "disabled" : "active",
    updatedAt: serverTimestamp(),
  });
  try {
    if (isNew) {
      await setDoc(festDoc(festivalId, "judges", id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(festDoc(festivalId, "judges", id), payload);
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

export async function deleteJudge(festivalId, judgeId) {
  assertAuthed();
  const id = sanitizeId(judgeId);
  try {
    await deleteDoc(festDoc(festivalId, "judges", id));
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `festivals/${festivalId}/judges/${id}`,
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
  const currentUid = assertPrimarySuperAdmin();
  if (!cleanUid) throw new Error("Valid Firebase User UID is required");
  const cleanEmail = clampStr(email, 160).toLowerCase();
  if (isPrimarySuperAdminEmail(cleanEmail)) {
    throw new Error("The Primary Super Admin account cannot be overwritten.");
  }
  const safeRole = role === "super_admin" ? "super_admin" : "admin";

  try {
    await setDoc(doc(db, "admins", cleanUid), {
      uid: cleanUid,
      email: cleanEmail,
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
  const currentUid = assertPrimarySuperAdmin();
  if (id === currentUid) {
    throw new Error("Primary Super Admin role cannot be modified.");
  }
  const safeRole = nextRole === "super_admin" ? "super_admin" : "admin";
  try {
    const existingSnap = await getDoc(doc(db, "admins", id));
    if (existingSnap.exists() && isPrimarySuperAdminEmail(existingSnap.data()?.email)) {
      throw new Error("Primary Super Admin is permanently protected.");
    }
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
  const currentUid = assertPrimarySuperAdmin();
  if (id === currentUid) {
    throw new Error("Primary Super Admin cannot be deleted.");
  }
  try {
    const existingSnap = await getDoc(doc(db, "admins", id));
    if (existingSnap.exists() && isPrimarySuperAdminEmail(existingSnap.data()?.email)) {
      throw new Error("Primary Super Admin is permanently protected and cannot be removed.");
    }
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
  if (!isGoogleSignInUser(user)) {
    throw new Error("Strict policy: Please sign in with a verified Google account first.");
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

export async function notifyPrimaryAdminByEmail({
  message = "",
  festivalTitle = "",
  instituteName = "",
} = {}) {
  const user = auth.currentUser;
  if (!isGoogleSignInUser(user)) {
    throw new Error("Strict policy: Please sign in with a verified Google account first.");
  }
  const idToken = await user.getIdToken();
  const resp = await fetch("/api/admin-requests/notify", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${idToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message: clampStr(sanitizeText(message, 500, true), 500),
      festivalTitle: clampStr(sanitizeText(festivalTitle, 120), 120),
      instituteName: clampStr(sanitizeText(instituteName, 120), 120),
    }),
  });
  const payload = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(payload?.error || "Could not dispatch admin request email.");
  }
  return payload;
}

export function subscribeAdminRequests(onData, maxItems = 50, onError) {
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
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, path);
    },
  );
}

export async function approveAdminRequest(requestDoc, role = "admin") {
  const currentUid = assertPrimarySuperAdmin();
  const targetUid = sanitizeId(requestDoc?.uid || requestDoc?.id);
  if (!targetUid) throw new Error("Invalid applicant UID");
  const safeRole = role === "super_admin" ? "super_admin" : "admin";

  try {
    const batch = writeBatch(db);
    const existingAdmin = await getDoc(doc(db, "admins", targetUid));
    if (existingAdmin.exists()) {
      if (isPrimarySuperAdminEmail(existingAdmin.data()?.email)) {
        throw new Error("Primary Super Admin cannot be modified.");
      }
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
  const currentUid = assertPrimarySuperAdmin();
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
  if (auth.currentUser?.uid !== id) {
    assertPrimarySuperAdmin();
  }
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
  const uid = assertAuthed("Super Admin authentication required");
  const batch = writeBatch(db);
  const now = serverTimestamp();
  const defaults = getDefaultSettings(festivalId);

  batch.set(festDoc(festivalId, "settings", "institution"), {
    ...defaults,
    updatedAt: now,
  });

  const isPrathibothsava = festivalId === "prathibothsava";

  const teams = [
    {
      id: "team_ansar",
      name: "Al-Ansar",
      code: "ANS",
      color: "#0284C7",
      boysLeader: "Muhammed Rayyan",
      girlsLeader: isPrathibothsava ? "" : "Fathima Zahra",
      boysAsstLeader: "Zayd Abdulla",
      girlsAsstLeader: isPrathibothsava ? "" : "Mariyam Safa",
      bonusPoints: 0,
      deductionPoints: 0,
    },
    {
      id: "team_badr",
      name: "Badr Wing",
      code: "BDR",
      color: "#0EA5E9",
      boysLeader: "Sinan Ahmed",
      girlsLeader: isPrathibothsava ? "" : "Ayisha Fathima",
      boysAsstLeader: "Adil Hameed",
      girlsAsstLeader: isPrathibothsava ? "" : "Hiba Nasreen",
      bonusPoints: 0,
      deductionPoints: 0,
    },
    {
      id: "team_uhud",
      name: "Uhud House",
      code: "UHD",
      color: "#2563EB",
      boysLeader: "Ibrahim Sadiq",
      girlsLeader: isPrathibothsava ? "" : "Nafeesa Raniya",
      boysAsstLeader: "Riyan Kareem",
      girlsAsstLeader: isPrathibothsava ? "" : "Amina Shifa",
      bonusPoints: 0,
      deductionPoints: 0,
    },
  ];
  teams.forEach((t) => {
    batch.set(festDoc(festivalId, "teams", t.id), {
      name: t.name,
      code: t.code,
      color: t.color,
      boysLeader: t.boysLeader,
      girlsLeader: t.girlsLeader,
      boysAsstLeader: t.boysAsstLeader,
      girlsAsstLeader: t.girlsAsstLeader,
      bonusPoints: t.bonusPoints,
      deductionPoints: t.deductionPoints,
      createdAt: now,
      updatedAt: now,
    });
  });

  const categories = [
    {
      id: "cat_zeroground",
      name: "Zero",
      code: "ZERO",
      zoneType: "Zero",
      classes: "Classes 1 – 2",
      maxIndividualPrograms: 2,
      maxGroupPrograms: 1,
      sortOrder: 0,
    },
    {
      id: "cat_subjunior",
      name: "Ground",
      code: "GRND",
      zoneType: "Ground",
      classes: "Classes 3 – 5",
      maxIndividualPrograms: 3,
      maxGroupPrograms: 2,
      sortOrder: 1,
    },
    {
      id: "cat_junior",
      name: "Mid",
      code: "MID",
      zoneType: "Mid",
      classes: "Classes 6 – 8",
      maxIndividualPrograms: 4,
      maxGroupPrograms: 2,
      sortOrder: 2,
    },
    {
      id: "cat_senior",
      name: "High",
      code: "HIGH",
      zoneType: "High",
      classes: "Classes 9 – 12",
      maxIndividualPrograms: 4,
      maxGroupPrograms: 3,
      sortOrder: 3,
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

  const students = isPrathibothsava
    ? [
        { id: "stu_101", name: "Zayd Abdulla", chestNo: "101", teamId: "team_ansar", categoryId: "cat_zeroground", className: "Class 1", gender: "Boys", sortOrder: 1 },
        { id: "stu_201", name: "Muhammed Rayyan", chestNo: "201", teamId: "team_ansar", categoryId: "cat_subjunior", className: "Class 3", gender: "Boys", sortOrder: 1 },
        { id: "stu_301", name: "Ibrahim Sadiq", chestNo: "301", teamId: "team_uhud", categoryId: "cat_junior", className: "Class 6", gender: "Boys", sortOrder: 1 },
        { id: "stu_401", name: "Salman Faris", chestNo: "401", teamId: "team_badr", categoryId: "cat_senior", className: "Class 9", gender: "Boys", sortOrder: 1 },
        { id: "stu_402", name: "Hisham Ali", chestNo: "402", teamId: "team_ansar", categoryId: "cat_senior", className: "Class 10", gender: "Boys", sortOrder: 2 },
      ]
    : [
        { id: "stu_101", name: "Zayd Abdulla", chestNo: "101", teamId: "team_ansar", categoryId: "cat_zeroground", className: "Class 1", gender: "Boys", sortOrder: 1 },
        { id: "stu_201", name: "Muhammed Rayyan", chestNo: "201", teamId: "team_ansar", categoryId: "cat_subjunior", className: "Class 3", gender: "Boys", sortOrder: 1 },
        { id: "stu_301", name: "Ibrahim Sadiq", chestNo: "301", teamId: "team_uhud", categoryId: "cat_junior", className: "Class 6", gender: "Boys", sortOrder: 1 },
        { id: "stu_401", name: "Ayisha Fathima", chestNo: "401", teamId: "team_badr", categoryId: "cat_senior", className: "Class 9", gender: "Girls", sortOrder: 1 },
        { id: "stu_402", name: "Fathima Zahra", chestNo: "402", teamId: "team_ansar", categoryId: "cat_senior", className: "Class 10", gender: "Girls", sortOrder: 2 },
      ];
  students.forEach((s) => {
    batch.set(festDoc(festivalId, "students", s.id), {
      name: s.name,
      chestNo: s.chestNo,
      teamId: s.teamId,
      categoryId: s.categoryId,
      className: s.className,
      gender: s.gender,
      sortOrder: s.sortOrder,
      createdAt: now,
      updatedAt: now,
    });
  });

  const programs = isPrathibothsava
    ? [
        {
          id: "prog_elocution_sr",
          name: "English Elocution",
          code: "101",
          type: "individual",
          categoryId: "cat_senior",
          categoryName: "High",
          zoneType: "High",
          stageZone: "Stage",
          gender: "Boys",
          stageName: "Stage 1",
          scheduledTime: "09:30 AM",
          maxMarks: 100,
          eligibleZones: [],
          maxParticipantsPerTeam: 1,
          groupSize: 1,
          isStageItem: true,
          status: "published",
        },
        {
          id: "prog_poster_jr",
          name: "Calligraphy & Poster Design",
          code: "102",
          type: "individual",
          categoryId: "cat_junior",
          categoryName: "Mid",
          zoneType: "Mid",
          stageZone: "Off Stage",
          gender: "Boys",
          stageName: "Stage 3 — Hall B",
          scheduledTime: "11:00 AM",
          maxMarks: 100,
          eligibleZones: [],
          maxParticipantsPerTeam: 1,
          groupSize: 1,
          isStageItem: false,
          status: "published",
        },
        {
          id: "prog_story_zg",
          name: "Action Rhyme & Story Telling",
          code: "103",
          type: "individual",
          categoryId: "cat_zeroground",
          categoryName: "Zero",
          zoneType: "Zero",
          stageZone: "Stage",
          gender: "Boys",
          stageName: "Stage 2",
          scheduledTime: "12:15 PM",
          maxMarks: 50,
          eligibleZones: [],
          maxParticipantsPerTeam: 1,
          groupSize: 1,
          isStageItem: true,
          status: "upcoming",
        },
      ]
    : [
        {
          id: "prog_qiraat_sr",
          name: "Qira'at Recitation",
          code: "101",
          type: "individual",
          categoryId: "cat_senior",
          categoryName: "High",
          zoneType: "High",
          stageZone: "Stage",
          gender: "Mixed",
          stageName: "Main Stage",
          scheduledTime: "",
          maxMarks: 100,
          eligibleZones: [],
          maxParticipantsPerTeam: 0,
          groupSize: 1,
          isStageItem: true,
          status: "published",
        },
        {
          id: "prog_burda_grp",
          name: "Burda & Madh Chorus",
          code: "102",
          type: "group",
          categoryId: "cat_junior",
          categoryName: "Mid",
          zoneType: "Mid",
          stageZone: "Stage",
          gender: "Mixed",
          stageName: "Main Stage",
          scheduledTime: "",
          maxMarks: 100,
          eligibleZones: [],
          maxParticipantsPerTeam: 0,
          groupSize: 5,
          isStageItem: true,
          status: "ongoing",
        },
        {
          id: "prog_quiz_gen",
          name: "Seerat-un-Nabi Open Quiz",
          code: "103",
          type: "general",
          categoryId: "general",
          categoryName: "General",
          zoneType: "General",
          stageZone: "Off Stage",
          gender: "Mixed",
          stageName: "Classroom Wing",
          scheduledTime: "",
          maxMarks: 50,
          eligibleZones: ["Mid", "High"],
          maxParticipantsPerTeam: 0,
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
    zoneType: firstProg.zoneType,
    stageZone: firstProg.stageZone,
    stageName: firstProg.stageName,
    eventDate: "15/09/2026",
    dayLabel: "15/09/2026",
    startTime: isPrathibothsava ? "09:30 AM" : "",
    endTime: isPrathibothsava ? "10:30 AM" : "",
    orderNumber: 1,
    isBreak: false,
    status: "completed",
    sortOrder: 1,
    createdAt: now,
    updatedAt: now,
  });

  if (isPrathibothsava) {
    batch.set(festDoc(festivalId, "results", firstProg.id), {
      programId: firstProg.id,
      programName: firstProg.name,
      programCode: firstProg.code,
      programType: firstProg.type,
      categoryId: firstProg.categoryId,
      categoryName: firstProg.categoryName,
      zoneType: firstProg.zoneType,
      stageZone: firstProg.stageZone,
      maxMarks: firstProg.maxMarks,
      gender: "Boys",
      published: true,
      publishedBy: uid,
      winners: [
        {
          rank: 1,
          placeLabel: "First",
          grade: "A+",
          registrationId: "seed_1",
          teamId: "team_badr",
          teamName: "Badr Wing",
          teamColor: "#0EA5E9",
          participantName: "Salman Faris",
          chestNo: "401",
          gender: "Boys",
          members: [{ id: "stu_401", name: "Salman Faris", chestNo: "401", gender: "Boys" }],
          participantCount: 1,
          individualPoints: 10,
          rawScore: 94,
          score: 94,
          points: 10,
        },
        {
          rank: 2,
          placeLabel: "Second",
          grade: "A",
          registrationId: "seed_2",
          teamId: "team_ansar",
          teamName: "Al-Ansar",
          teamColor: "#0284C7",
          participantName: "Hisham Ali",
          chestNo: "402",
          gender: "Boys",
          members: [{ id: "stu_402", name: "Hisham Ali", chestNo: "402", gender: "Boys" }],
          participantCount: 1,
          individualPoints: 7,
          rawScore: 88,
          score: 88,
          points: 7,
        },
      ],
      createdAt: now,
      updatedAt: now,
    });

    const offStageProg = programs[1];
    batch.set(festDoc(festivalId, "results", offStageProg.id), {
      programId: offStageProg.id,
      programName: offStageProg.name,
      programCode: offStageProg.code,
      programType: offStageProg.type,
      categoryId: offStageProg.categoryId,
      categoryName: offStageProg.categoryName,
      zoneType: offStageProg.zoneType,
      stageZone: offStageProg.stageZone,
      maxMarks: offStageProg.maxMarks,
      gender: "Boys",
      published: true,
      publishedBy: uid,
      winners: [
        {
          rank: 1,
          placeLabel: "First",
          grade: "A+",
          registrationId: "seed_3",
          teamId: "team_uhud",
          teamName: "Uhud House",
          teamColor: "#2563EB",
          participantName: "Ibrahim Sadiq",
          chestNo: "301",
          gender: "Boys",
          members: [{ id: "stu_301", name: "Ibrahim Sadiq", chestNo: "301", gender: "Boys" }],
          participantCount: 1,
          individualPoints: 10,
          rawScore: 92,
          score: 92,
          points: 10,
        },
        {
          rank: 2,
          placeLabel: "Second",
          grade: "A",
          registrationId: "seed_4",
          teamId: "team_ansar",
          teamName: "Al-Ansar",
          teamColor: "#0284C7",
          participantName: "Muhammed Rayyan",
          chestNo: "201",
          gender: "Boys",
          members: [{ id: "stu_201", name: "Muhammed Rayyan", chestNo: "201", gender: "Boys" }],
          participantCount: 1,
          individualPoints: 7,
          rawScore: 85,
          score: 85,
          points: 7,
        },
      ],
      createdAt: now,
      updatedAt: now,
    });
  } else {
    batch.set(festDoc(festivalId, "results", firstProg.id), {
      programId: firstProg.id,
      programName: firstProg.name,
      programCode: firstProg.code,
      programType: firstProg.type,
      categoryId: firstProg.categoryId,
      categoryName: firstProg.categoryName,
      zoneType: firstProg.zoneType,
      stageZone: firstProg.stageZone,
      maxMarks: firstProg.maxMarks,
      gender: "Mixed",
      published: true,
      publishedBy: uid,
      winners: [
        {
          rank: 1,
          placeLabel: "First",
          grade: "A+",
          registrationId: "seed_1",
          teamId: "team_badr",
          teamName: "Badr Wing",
          teamColor: "#0EA5E9",
          participantName: "Ayisha Fathima",
          chestNo: "401",
          gender: "Girls",
          members: [{ id: "stu_401", name: "Ayisha Fathima", chestNo: "401", gender: "Girls" }],
          participantCount: 1,
          individualPoints: 10,
          rawScore: 94,
          score: 94,
          points: 10,
        },
        {
          rank: 2,
          placeLabel: "Second",
          grade: "A",
          registrationId: "seed_2",
          teamId: "team_ansar",
          teamName: "Al-Ansar",
          teamColor: "#0284C7",
          participantName: "Fathima Zahra",
          chestNo: "402",
          gender: "Girls",
          members: [{ id: "stu_402", name: "Fathima Zahra", chestNo: "402", gender: "Girls" }],
          participantCount: 1,
          individualPoints: 7,
          rawScore: 88,
          score: 88,
          points: 7,
        },
      ],
      createdAt: now,
      updatedAt: now,
    });
  }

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
