/**
 * Pure Festival Registration, Code-Letter & Edition Rule Engine.
 * Zero Firebase / DOM dependencies — strictly deterministic and unit-tested.
 */

export const EDITION_REGISTRATION_POLICIES = Object.freeze({
  prathibothsava: Object.freeze({
    festivalId: "prathibothsava",
    label: "Prathibothsava",
    lockedPerTeamCap: 1,
    defaultMaxParticipantsPerTeam: 1,
    allowUnlimitedPerTeam: false,
    boysOnly: true,
    policySummary: "Fixed 1 participant/entry per team per program (Boys edition).",
  }),
  jashne_rabeeh: Object.freeze({
    festivalId: "jashne_rabeeh",
    label: "Jashne Rabeeh",
    lockedPerTeamCap: null,
    defaultMaxParticipantsPerTeam: 0, // 0 denotes Unlimited
    allowUnlimitedPerTeam: true,
    boysOnly: false,
    policySummary: "Teams can register unlimited participants per program.",
  }),
});

export const ZONE_TYPE_VALUES = Object.freeze(["Zero", "Ground", "Mid", "High"]);

/**
 * Returns the canonical edition registration policy.
 */
export function getEditionRegistrationPolicy(festivalId = "jashne_rabeeh") {
  return (
    EDITION_REGISTRATION_POLICIES[festivalId] ||
    EDITION_REGISTRATION_POLICIES.jashne_rabeeh
  );
}

/**
 * Normalizes legacy/display zone aliases into canonical zone types.
 */
export function normalizeZoneValue(rawZone = "") {
  const val = String(rawZone || "").trim();
  if (val === "Zero Ground Zone" || val === "Zero Ground") return "Zero";
  if (val === "Age Group") return "Mid";
  if (val === "General") return "General";
  if (ZONE_TYPE_VALUES.includes(val)) return val;
  return val;
}

/**
 * Resolves the effective team entry cap for a program under an edition.
 * - Prathibothsava: STRICTLY locked to 1 entry per team per program (overrides any stale value).
 * - Jashne Rabeeh: Defaults to 0 (Unlimited); positive integers remain supported only if explicitly configured (> 0).
 */
export function resolveTeamEntryCap(program = null, festivalId = "jashne_rabeeh") {
  const policy = getEditionRegistrationPolicy(festivalId);

  if (policy.lockedPerTeamCap !== null) {
    const fixed = policy.lockedPerTeamCap;
    return {
      unlimited: false,
      cap: fixed,
      locked: true,
      rawValue: fixed,
      label: `${fixed} / Team (Fixed)`,
      shortLabel: `${fixed} / team`,
    };
  }

  const rawInput = program?.maxParticipantsPerTeam;
  if (rawInput === undefined || rawInput === null || rawInput === "") {
    return {
      unlimited: true,
      cap: Infinity,
      locked: false,
      rawValue: 0,
      label: "Unlimited / Team",
      shortLabel: "Unlimited",
    };
  }

  const numeric = Number(rawInput);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return {
      unlimited: true,
      cap: Infinity,
      locked: false,
      rawValue: 0,
      label: "Unlimited / Team",
      shortLabel: "Unlimited",
    };
  }

  const bounded = Math.max(1, Math.min(500, Math.floor(numeric)));
  return {
    unlimited: false,
    cap: bounded,
    locked: false,
    rawValue: bounded,
    label: `${bounded} / Team`,
    shortLabel: `${bounded} / team`,
  };
}

/**
 * Sanitizes maxParticipantsPerTeam prior to saving a program.
 */
export function normalizeProgramMaxParticipantsPerTeam(
  rawValue,
  festivalId = "jashne_rabeeh",
) {
  const policy = getEditionRegistrationPolicy(festivalId);
  if (policy.lockedPerTeamCap !== null) {
    return policy.lockedPerTeamCap;
  }
  if (rawValue === undefined || rawValue === null || rawValue === "") {
    return 0;
  }
  const num = Number(rawValue);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.max(1, Math.min(500, Math.floor(num)));
}

/**
 * Bijective base-26 code letter encoder (0 -> "A", 25 -> "Z", 26 -> "AA", ...).
 * Eliminates collisions when a Jashne Rabeeh event exceeds 26 entries.
 */
export function indexToCodeLetter(index = 0) {
  let n = Math.max(0, Math.floor(Number(index) || 0));
  let result = "";
  while (n >= 0) {
    result = String.fromCharCode(65 + (n % 26)) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

/**
 * Picks the lowest unused code letter ("A", "B", ..., "AA", ...) among existing registrations.
 */
export function getNextAvailableCodeLetter(existingRegistrations = []) {
  const used = new Set(
    (Array.isArray(existingRegistrations) ? existingRegistrations : [])
      .map((r) => String(r?.codeLetter || "").trim().toUpperCase())
      .filter(Boolean),
  );
  let idx = 0;
  while (idx < 2000) {
    const candidate = indexToCodeLetter(idx);
    if (!used.has(candidate)) return candidate;
    idx += 1;
  }
  return indexToCodeLetter(used.size);
}

/**
 * Generates a Fisher-Yates shuffled list of unique code letters for `count` entries.
 */
export function generateShuffledCodeLetters(
  count = 0,
  rng = Math.random,
) {
  const safeCount = Math.max(0, Math.floor(Number(count) || 0));
  const letters = Array.from({ length: safeCount }, (_, i) =>
    indexToCodeLetter(i),
  );
  for (let i = letters.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [letters[i], letters[j]] = [letters[j], letters[i]];
  }
  return letters;
}

/**
 * Determines whether a program is General/Open across zones.
 */
export function isGeneralProgram(program, programCategory = null) {
  if (!program) return false;
  return (
    program.categoryId === "general" ||
    program.type === "general" ||
    program.zoneType === "General" ||
    programCategory?.zoneType === "General"
  );
}

/**
 * Resolves the canonical zone string of a student's category.
 */
export function resolveStudentZone(category) {
  if (!category) return "";
  const normalized = normalizeZoneValue(category.zoneType);
  if (ZONE_TYPE_VALUES.includes(normalized)) return normalized;
  if (normalized === "General") return "High";
  return normalizeZoneValue(category.name || "");
}

/**
 * Filters students eligible for a program (with team & edition policies applied)
 * and marks whether each student is already enrolled in the program.
 */
export function getEligibleStudentsForProgram({
  festivalId = "jashne_rabeeh",
  program = null,
  students = [],
  categoriesMap = new Map(),
  teamId = "",
  existingRegistrations = [],
} = {}) {
  if (!program) return [];
  const policy = getEditionRegistrationPolicy(festivalId);
  const progCat =
    categoriesMap instanceof Map ? categoriesMap.get(program.categoryId) : null;
  const openGeneral = isGeneralProgram(program, progCat);
  const allowedZones =
    Array.isArray(program.eligibleZones) && program.eligibleZones.length > 0
      ? program.eligibleZones.map(normalizeZoneValue)
      : null;

  const enrolledStudentIds = new Set();
  (Array.isArray(existingRegistrations) ? existingRegistrations : []).forEach(
    (reg) => {
      if (reg.programId && reg.programId !== program.id) return;
      (Array.isArray(reg.studentIds) ? reg.studentIds : []).forEach((sid) => {
        if (sid) enrolledStudentIds.add(sid);
      });
    },
  );

  return (Array.isArray(students) ? students : [])
    .filter((s) => {
      if (teamId && s.teamId !== teamId) return false;
      if (policy.boysOnly && s.gender === "Girls") return false;

      if (openGeneral) {
        if (allowedZones) {
          const stuCat =
            categoriesMap instanceof Map ? categoriesMap.get(s.categoryId) : null;
          const stuZone = resolveStudentZone(stuCat);
          if (!allowedZones.includes(stuZone)) return false;
        }
      } else if (s.categoryId !== program.categoryId) {
        return false;
      }

      if (
        program.gender &&
        program.gender !== "Mixed" &&
        s.gender !== program.gender
      ) {
        return false;
      }
      return true;
    })
    .map((s) => ({
      ...s,
      alreadyEnrolled: enrolledStudentIds.has(s.id),
    }));
}

/**
 * Validates whether a proposed team registration batch/entry is permitted under edition and program rules.
 * Supports:
 *  - Single entry (individual / general or group squad)
 *  - Multi-student batch entries for Individual/General programs in Jashne Rabeeh (where batchCount = selectedStudentIds.length)
 */
export function validateTeamRegistration({
  festivalId = "jashne_rabeeh",
  program = null,
  existingRegistrations = [],
  teamId = "",
  selectedStudentIds = [],
  students = [],
  categoriesMap = new Map(),
  batchIndividualEntries = false,
} = {}) {
  const errors = [];
  const capInfo = resolveTeamEntryCap(program, festivalId);
  const policy = getEditionRegistrationPolicy(festivalId);

  if (!program) {
    errors.push("Select a competition program first.");
    return {
      ok: false,
      errors,
      capInfo,
      teamEntryCount: 0,
      remainingSlots: 0,
      incomingEntryCount: 0,
    };
  }

  if (!teamId) {
    errors.push("Select a team before registering.");
  }

  const uniqueSelectedIds = Array.from(
    new Set((Array.isArray(selectedStudentIds) ? selectedStudentIds : []).filter(Boolean)),
  );
  if (uniqueSelectedIds.length === 0) {
    errors.push("Select at least one participant.");
  }

  const progRegistrations = (
    Array.isArray(existingRegistrations) ? existingRegistrations : []
  ).filter((r) => r.programId === program.id);

  const teamRegistrations = progRegistrations.filter((r) => r.teamId === teamId);
  const teamEntryCount = teamRegistrations.length;
  const isGroup = program.type === "group";
  const incomingEntryCount =
    !isGroup && batchIndividualEntries ? uniqueSelectedIds.length : 1;

  const remainingSlots = capInfo.unlimited
    ? Infinity
    : Math.max(0, capInfo.cap - teamEntryCount);

  if (!capInfo.unlimited && teamEntryCount + incomingEntryCount > capInfo.cap) {
    if (policy.lockedPerTeamCap === 1) {
      errors.push(
        `Prathibothsava rule: each team can only register 1 entry per program (${program.name}).`,
      );
    } else {
      errors.push(
        `Team quota exceeded: ${teamEntryCount}/${capInfo.cap} already registered (cannot add ${incomingEntryCount}).`,
      );
    }
  }

  if (!isGroup && !batchIndividualEntries && uniqueSelectedIds.length > 1) {
    errors.push(
      "Select one student for an individual/general entry, or enable batch multi-registration.",
    );
  }

  if (isGroup && program.groupSize && Number(program.groupSize) > 1) {
    const maxGroup = Math.max(1, Number(program.groupSize));
    if (uniqueSelectedIds.length > maxGroup) {
      errors.push(
        `Group size exceeded: maximum ${maxGroup} members allowed for ${program.name}.`,
      );
    }
  }

  // Check duplicate participant enrollment and student eligibility
  const studentMap = new Map(
    (Array.isArray(students) ? students : []).map((s) => [s.id, s]),
  );
  const enrolledIds = new Set();
  progRegistrations.forEach((r) => {
    (Array.isArray(r.studentIds) ? r.studentIds : []).forEach((sid) => {
      if (sid) enrolledIds.add(sid);
    });
  });

  const duplicateNames = [];
  const boysOnlyViolations = [];
  const wrongTeamNames = [];
  const openGeneral = isGeneralProgram(
    program,
    categoriesMap instanceof Map ? categoriesMap.get(program.categoryId) : null,
  );
  const allowedZones =
    Array.isArray(program.eligibleZones) && program.eligibleZones.length > 0
      ? program.eligibleZones.map(normalizeZoneValue)
      : null;
  const wrongZoneNames = [];

  uniqueSelectedIds.forEach((sid) => {
    const stu = studentMap.get(sid);
    if (!stu) return;
    if (enrolledIds.has(sid)) {
      duplicateNames.push(`${stu.name} (${stu.chestNo || "—"})`);
    }
    if (policy.boysOnly && stu.gender === "Girls") {
      boysOnlyViolations.push(stu.name);
    }
    if (teamId && stu.teamId !== teamId) {
      wrongTeamNames.push(stu.name);
    }
    if (openGeneral && allowedZones) {
      const stuZone = resolveStudentZone(
        categoriesMap instanceof Map ? categoriesMap.get(stu.categoryId) : null,
      );
      if (!allowedZones.includes(stuZone)) {
        wrongZoneNames.push(stu.name);
      }
    } else if (!openGeneral && stu.categoryId !== program.categoryId) {
      wrongZoneNames.push(stu.name);
    }
  });

  if (duplicateNames.length > 0) {
    errors.push(
      `Already registered in ${program.name}: ${duplicateNames.slice(0, 3).join(", ")}${duplicateNames.length > 3 ? ` (+${duplicateNames.length - 3} more)` : ""}.`,
    );
  }
  if (boysOnlyViolations.length > 0) {
    errors.push(
      `Prathibothsava is Boys-only: cannot enroll ${boysOnlyViolations.join(", ")}.`,
    );
  }
  if (wrongTeamNames.length > 0) {
    errors.push(
      `Selected student(s) belong to a different team: ${wrongTeamNames.join(", ")}.`,
    );
  }
  if (wrongZoneNames.length > 0) {
    errors.push(
      `Zone/Category mismatch for ${program.name}: ${wrongZoneNames.slice(0, 3).join(", ")}.`,
    );
  }

  return {
    ok: errors.length === 0,
    errors,
    capInfo,
    teamEntryCount,
    remainingSlots,
    incomingEntryCount,
  };
}
