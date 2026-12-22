export const ZONE_TYPES = ["Zero", "Ground", "Mid", "High"];
export const STAGE_ZONES = ["Stage", "Off Stage"];
export const PROGRAM_TYPES = ["individual", "group", "general"];
export const ANNOUNCEMENT_CATEGORIES = ["General", "Schedule", "Results", "Urgent"];
export const CLASS_OPTIONS = Array.from({ length: 12 }, (_, idx) => `Class ${idx + 1}`);

export const AWARD_SCOPE_MODES = [
  { id: "all", label: "All Zones (Zones + General)" },
  { id: "zone", label: "Zone Only" },
  { id: "general", label: "General Only" },
  { id: "selected_zone_general", label: "Selected Zone + General" },
];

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
  { id: "rounded_rectangle", label: "Rounded Rectangle" },
];

export function roundTwoDecimals(value = 0) {
  const num = Number(value || 0);
  if (Number.isNaN(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function formatPoints(value = 0) {
  const num = roundTwoDecimals(value);
  return Number.isInteger(num) ? String(num) : String(num);
}

export function formatOrdinal(num = 1) {
  const n = Math.max(0, Math.floor(Number(num) || 0));
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

export function resolveFestivalZones(settingsOrList = null) {
  const raw = Array.isArray(settingsOrList)
    ? settingsOrList
    : Array.isArray(settingsOrList?.zones)
      ? settingsOrList.zones
      : null;
  if (!raw || raw.length === 0) return [...ZONE_TYPES];
  const seen = new Set();
  const cleaned = [];
  for (const item of raw) {
    const val = String(item || "").trim().replace(/\s+/g, " ").slice(0, 40);
    if (!val || val.toLowerCase() === "general") continue;
    const key = val.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(val);
    if (cleaned.length >= 20) break;
  }
  return cleaned.length > 0 ? cleaned : [...ZONE_TYPES];
}

export function formatAwardScopeLabel(
  scopeMode = "all",
  selectedZones = ZONE_TYPES,
  availableZones = ZONE_TYPES,
) {
  const baseZones = resolveFestivalZones(availableZones);
  const validZones = Array.isArray(selectedZones)
    ? Array.from(
        new Set(
          selectedZones
            .map((z) => String(z || "").trim())
            .filter(Boolean),
        ),
      )
    : [];
  const activeZones = validZones.length > 0 ? validZones : baseZones;
  if (scopeMode === "zone") {
    return activeZones.length >= baseZones.length &&
      baseZones.every((z) => activeZones.includes(z))
      ? "All Zones Only (No General)"
      : `${activeZones.join(" / ")} Zone Only`;
  }
  if (scopeMode === "general") {
    return "General Programs Only";
  }
  if (scopeMode === "selected_zone_general") {
    return activeZones.length >= baseZones.length &&
      baseZones.every((z) => activeZones.includes(z))
      ? "All Zones + General"
      : `${activeZones.join(" / ")} + General`;
  }
  return "All Zones + General";
}

export const DEFAULT_PARTICIPATION_LIMITS = Object.freeze({
  enabled: false,
  defaults: {
    stageIndividual: 0,
    offStageIndividual: 0,
    generalPrograms: 0,
    groupPrograms: 0,
  },
});

export function getDefaultSettings(festivalId = "jashne_rabeeh") {
  const edition =
    FESTIVAL_EDITIONS[festivalId] || FESTIVAL_EDITIONS.jashne_rabeeh;
  return {
    instituteName: "Hidayathussibiyan Madrasa",
    organizationAbout: "",
    festivalAbout: "",
    festivalTitle: edition.festivalTitle,
    academicYear: "1448 AH / 2026",
    tagline: edition.tagline,
    location: "Yenmo",
    eventDate: "",
    eventTime: "",
    logoUrl: "",
    logoShape: "circle",
    organizationLogoUrl: "",
    organizationLogoShape: "circle",
    firstPlacePoints: 10,
    secondPlacePoints: 7,
    thirdPlacePoints: 4,
    groupFirstPoints: 10,
    groupSecondPoints: 7,
    groupThirdPoints: 4,
    gradeAPlusPoints: 0,
    gradeAPoints: 0,
    gradeBPoints: 0,
    gradeCPoints: 0,
    allowPublicResults: true,
    allowPublicSchedule: true,
    zones: [...ZONE_TYPES],
    awardScopeMode: "all",
    awardSelectedZones: [...ZONE_TYPES],
    loadingEffectEnabled: false,
    loadingEffectOnAdminLogin: false,
    loadingEffectBlur: 42,
    loadingEffectDurationMs: 3600,
    participationLimits: {
      enabled: false,
      defaults: { ...DEFAULT_PARTICIPATION_LIMITS.defaults },
    },
  };
}

export const DEFAULT_SETTINGS = getDefaultSettings("jashne_rabeeh");

export function computeGradeFromScore(score, maxMarks = 100) {
  const num = Number(score);
  const safeMax = Math.max(1, Number(maxMarks || 100));
  if (Number.isNaN(num) || num <= 0) return "None";
  const pct = (num / safeMax) * 100;
  if (pct < 60) return "None";
  if (pct >= 90) return "A+";
  if (pct >= 80) return "A";
  if (pct >= 70) return "B";
  return "C";
}

export function getGradeBonusPoints() {
  // Grades are awarded and displayed for excellence only; zero bonus points added.
  return 0;
}

export function getPlacementPoints(rank, programType, settings = DEFAULT_SETTINGS) {
  const isGroup = programType === "group";
  if (rank === 1) {
    return Number(
      isGroup
        ? (settings.groupFirstPoints ?? 10)
        : (settings.firstPlacePoints ?? 10),
    );
  }
  if (rank === 2) {
    return Number(
      isGroup
        ? (settings.groupSecondPoints ?? 7)
        : (settings.secondPlacePoints ?? 7),
    );
  }
  if (rank === 3) {
    return Number(
      isGroup
        ? (settings.groupThirdPoints ?? 4)
        : (settings.thirdPlacePoints ?? 4),
    );
  }
  return 0;
}

export function computeDenseRanksAndPoints(
  entries,
  programType = "individual",
  settings = DEFAULT_SETTINGS,
  maxMarks = 100,
) {
  const safeMax = Math.max(1, Number(maxMarks || 100));
  const scored = [...entries].map((entry) => ({
    ...entry,
    score: Math.max(0, Math.min(safeMax, Number(entry.score ?? 0))),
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

    const grade = entry.manualGrade || computeGradeFromScore(entry.score, safeMax);
    const rank = currentRank <= 3 ? currentRank : 0;
    const placementPts = getPlacementPoints(rank, programType, settings);
    const gradePts = getGradeBonusPoints();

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
      target.programPoints = roundTwoDecimals(target.programPoints + pts);
      target.totalPoints = roundTwoDecimals(target.totalPoints + pts);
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

export function computeTopScorers(
  publishedResults,
  students = [],
  programs = [],
  categories = [],
) {
  const map = new Map();
  const studentByChest = new Map();
  const studentById = new Map();
  const programsMap = new Map(
    (Array.isArray(programs) ? programs : []).map((p) => [p.id, p]),
  );
  const catsMap = new Map(
    (Array.isArray(categories) ? categories : []).map((c) => [c.id, c]),
  );

  const normalizeZoneLabel = (val = "") => {
    const clean = String(val || "").trim();
    if (!clean) return "";
    if (clean === "Zero Ground Zone") return "Zero";
    if (clean === "Age Group") return "Mid";
    if (clean === "General") return "General";
    return clean;
  };

  (Array.isArray(students) ? students : []).forEach((stu) => {
    if (stu.chestNo) studentByChest.set(String(stu.chestNo).trim(), stu);
    if (stu.id) studentById.set(stu.id, stu);
  });

  const upsertEntry = ({
    key,
    name,
    chestNo,
    teamId,
    teamName,
    teamColor,
    categoryId,
    categoryName,
    zoneType,
    stageZone,
    programType,
    eligibleZones,
    gender,
    pts,
    rawScore,
    rank,
    grade,
    programName,
    programCode,
    isGroup,
    participantCount,
  }) => {
    if (!key) return;
    const matchedStudent =
      studentByChest.get(String(chestNo || "").trim()) || null;
    const resolvedGender =
      gender && gender !== "Mixed"
        ? gender
        : matchedStudent?.gender || "Mixed";
    const existing = map.get(key) || {
      key,
      name: name || matchedStudent?.name || "Participant",
      chestNo: chestNo || "—",
      teamId,
      teamName,
      teamColor,
      categoryId,
      categoryName: categoryName || "General",
      zoneType: zoneType || "Mid",
      gender: resolvedGender,
      totalPoints: 0,
      totalRawMarks: 0,
      wins: 0,
      firsts: 0,
      programs: [],
    };
    if (existing.gender === "Mixed" && resolvedGender !== "Mixed") {
      existing.gender = resolvedGender;
    }
    existing.totalPoints = roundTwoDecimals(existing.totalPoints + Number(pts || 0));
    existing.totalRawMarks = roundTwoDecimals(
      existing.totalRawMarks + Number(rawScore || 0),
    );
    if (rank >= 1 && rank <= 3) existing.wins += 1;
    if (rank === 1) existing.firsts += 1;
    existing.programs.push({
      programName,
      programCode: programCode || "",
      categoryId: categoryId || "",
      categoryName: categoryName || "General",
      zoneType: zoneType || "Mid",
      stageZone: stageZone || "Stage",
      programType: programType || "individual",
      eligibleZones: Array.isArray(eligibleZones) ? eligibleZones : [],
      rank,
      grade,
      points: roundTwoDecimals(pts),
      rawScore: Number(rawScore || 0),
      isGroup: Boolean(isGroup),
      participantCount: Number(participantCount || 1),
    });
    map.set(key, existing);
  };

  publishedResults.forEach((res) => {
    const winners = Array.isArray(res.winners) ? res.winners : [];
    const prog = programsMap.get(res.programId);
    const cat = catsMap.get(res.categoryId);
    const resolvedProgramType = res.programType || prog?.type || "individual";
    const isGroupProgram = resolvedProgramType === "group";
    const resolvedCategoryId = res.categoryId || prog?.categoryId || "";
    const resolvedStageZone =
      res.stageZone ||
      prog?.stageZone ||
      (prog?.isStageItem === false ? "Off Stage" : "Stage");
    const rawZone =
      res.zoneType || prog?.zoneType || cat?.zoneType || res.categoryName || "";
    const resolvedZoneType =
      normalizeZoneLabel(rawZone) ||
      (resolvedProgramType === "general" || resolvedCategoryId === "general"
        ? "General"
        : "Mid");
    const rawEligible =
      Array.isArray(prog?.eligibleZones) && prog.eligibleZones.length > 0
        ? prog.eligibleZones
        : Array.isArray(res.eligibleZones)
          ? res.eligibleZones
          : [];
    const resolvedEligibleZones = rawEligible
      .map(normalizeZoneLabel)
      .filter((z) => Boolean(z) && z !== "General");

    winners.forEach((w) => {
      const rawScore = Number(w.rawScore ?? w.score ?? 0);
      const teamPts = Number(w.points || 0);

      if (isGroupProgram) {
        let members = Array.isArray(w.members) ? w.members.filter(Boolean) : [];
        if (members.length === 0 && w.chestNo && String(w.chestNo).includes(",")) {
          const chestTokens = String(w.chestNo)
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean);
          members = chestTokens
            .map((ch) => studentByChest.get(ch))
            .filter(Boolean)
            .map((stu) => ({
              id: stu.id,
              name: stu.name,
              chestNo: stu.chestNo,
              gender: stu.gender,
            }));
        }
        if (members.length === 0) return;

        const memberCount = Math.max(
          1,
          Number(w.participantCount || members.length),
        );
        const dividedPts = roundTwoDecimals(
          w.individualPoints !== undefined
            ? Number(w.individualPoints)
            : teamPts / memberCount,
        );

        members.forEach((m) => {
          const stuObj =
            (m.id && studentById.get(m.id)) ||
            (m.chestNo && studentByChest.get(String(m.chestNo).trim())) ||
            null;
          const mChest = m.chestNo || stuObj?.chestNo || "";
          const mName = m.name || stuObj?.name || "";
          const mGender =
            m.gender || stuObj?.gender || w.gender || res.gender || "Mixed";
          const key = mChest || mName;
          upsertEntry({
            key,
            name: mName,
            chestNo: mChest,
            teamId: w.teamId,
            teamName: w.teamName,
            teamColor: w.teamColor,
            categoryId: resolvedCategoryId,
            categoryName: res.categoryName,
            zoneType: resolvedZoneType,
            stageZone: resolvedStageZone,
            programType: resolvedProgramType,
            eligibleZones: resolvedEligibleZones,
            gender: mGender,
            pts: dividedPts,
            rawScore,
            rank: w.rank,
            grade: w.grade,
            programName: res.programName,
            programCode: res.programCode,
            isGroup: true,
            participantCount: memberCount,
          });
        });
        return;
      }

      const firstMember =
        Array.isArray(w.members) && w.members[0] ? w.members[0] : null;
      const key = w.chestNo || firstMember?.chestNo || w.participantName;
      upsertEntry({
        key,
        name: w.participantName || firstMember?.name,
        chestNo: w.chestNo || firstMember?.chestNo || "—",
        teamId: w.teamId,
        teamName: w.teamName,
        teamColor: w.teamColor,
        categoryId: resolvedCategoryId,
        categoryName: res.categoryName,
        zoneType: resolvedZoneType,
        stageZone: resolvedStageZone,
        programType: resolvedProgramType,
        eligibleZones: resolvedEligibleZones,
        gender: w.gender || firstMember?.gender || res.gender || "Mixed",
        pts: teamPts,
        rawScore,
        rank: w.rank,
        grade: w.grade,
        programName: res.programName,
        programCode: res.programCode,
        isGroup: false,
        participantCount: 1,
      });
    });
  });

  return Array.from(map.values()).sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if ((b.totalRawMarks || 0) !== (a.totalRawMarks || 0)) {
      return (b.totalRawMarks || 0) - (a.totalRawMarks || 0);
    }
    if (b.firsts !== a.firsts) return b.firsts - a.firsts;
    return a.name.localeCompare(b.name);
  });
}

export function computeStarAndPenAwards(scorers = [], options = {}) {
  const {
    festivalId = "jashne_rabeeh",
    scopeMode = "all",
    selectedZones = ZONE_TYPES,
    availableZones = ZONE_TYPES,
  } = options || {};

  const baseZones = resolveFestivalZones(availableZones);
  const validScopeMode = AWARD_SCOPE_MODES.some((m) => m.id === scopeMode)
    ? scopeMode
    : "all";
  const cleanedZones = Array.isArray(selectedZones)
    ? Array.from(
        new Set(
          selectedZones
            .map((z) => String(z || "").trim())
            .filter((z) => Boolean(z) && z !== "General"),
        ),
      )
    : [];
  const activeZones = cleanedZones.length > 0 ? cleanedZones : [...baseZones];
  const isPrathibothsava = festivalId === "prathibothsava";

  const matchesProgramScope = (p) => {
    const zone = p.zoneType || "Mid";
    const isGeneral =
      p.programType === "general" ||
      p.categoryId === "general" ||
      zone === "General";
    if (validScopeMode === "all") return true;
    if (validScopeMode === "zone") {
      return !isGeneral && activeZones.includes(zone);
    }
    if (validScopeMode === "general") {
      return isGeneral;
    }
    if (!isGeneral) {
      return activeZones.includes(zone);
    }
    if (Array.isArray(p.eligibleZones) && p.eligibleZones.length > 0) {
      return p.eligibleZones.some((z) => activeZones.includes(z));
    }
    return true;
  };

  const resolveAward = ({
    genderTarget = null,
    stageTarget = null,
    title = "",
    emptyHint = "",
    ruleSummary = "",
  }) => {
    const candidates = (Array.isArray(scorers) ? scorers : [])
      .map((s) => {
        if (genderTarget && s.gender !== genderTarget) return null;
        if (isPrathibothsava && s.gender === "Girls") return null;

        const matchingPrograms = (
          Array.isArray(s.programs) ? s.programs : []
        ).filter((p) => {
          if (!matchesProgramScope(p)) return false;
          if (stageTarget && (p.stageZone || "Stage") !== stageTarget) {
            return false;
          }
          return true;
        });

        if (matchingPrograms.length === 0) return null;

        const scopedPoints = roundTwoDecimals(
          matchingPrograms.reduce((sum, p) => sum + Number(p.points || 0), 0),
        );
        const scopedRawMarks = roundTwoDecimals(
          matchingPrograms.reduce((sum, p) => sum + Number(p.rawScore || 0), 0),
        );

        if (scopedPoints <= 0 && scopedRawMarks <= 0) return null;

        return {
          ...s,
          scopedPoints,
          scopedRawMarks,
          matchingPrograms,
          totalPoints: scopedPoints,
          totalRawMarks: scopedRawMarks,
        };
      })
      .filter(Boolean)
      .sort((a, b) => {
        if (b.scopedPoints !== a.scopedPoints) {
          return b.scopedPoints - a.scopedPoints;
        }
        if (b.scopedRawMarks !== a.scopedRawMarks) {
          return b.scopedRawMarks - a.scopedRawMarks;
        }
        return a.name.localeCompare(b.name);
      });

    if (candidates.length === 0) {
      return {
        title,
        emptyHint,
        ruleSummary,
        winner: null,
        contenders: [],
        topThree: [],
        runnerUp: null,
        isTie: false,
        tieResolvedByRawMarks: false,
        topPoints: 0,
        topRawMarks: 0,
      };
    }

    const top = candidates[0];
    const pointsTied = candidates.filter(
      (s) =>
        Math.abs(Number(s.scopedPoints || 0) - Number(top.scopedPoints || 0)) <
        0.001,
    );
    const tied = pointsTied.filter(
      (s) =>
        Math.abs(
          Number(s.scopedRawMarks || 0) - Number(top.scopedRawMarks || 0),
        ) < 0.001,
    );

    const tieResolvedByRawMarks = pointsTied.length > 1 && tied.length === 1;
    const runnerUp =
      candidates.find((c) => !tied.some((t) => t.key === c.key)) || null;

    return {
      title,
      emptyHint,
      ruleSummary,
      winner: tied.length === 1 ? top : null,
      contenders: tied,
      topThree: candidates.slice(0, 3),
      runnerUp,
      isTie: tied.length > 1,
      tieResolvedByRawMarks,
      topPoints: roundTwoDecimals(top.scopedPoints),
      topRawMarks: roundTwoDecimals(top.scopedRawMarks || 0),
    };
  };

  const scopeLabel = formatAwardScopeLabel(validScopeMode, activeZones, baseZones);

  return {
    festivalId,
    isPrathibothsava,
    scopeMode: validScopeMode,
    selectedZones: activeZones,
    scopeLabel,
    star: isPrathibothsava
      ? resolveAward({
          stageTarget: "Stage",
          title: "Star of the Fest (Stage)",
          emptyHint: "No published Stage winners in this scope yet",
          ruleSummary: `Highest Stage points in ${scopeLabel} (group pts ÷ members). Ties broken by total raw marks.`,
        })
      : resolveAward({
          genderTarget: "Boys",
          title: "Star of the Fest (Boys)",
          emptyHint: "No published Boys winners in this scope yet",
          ruleSummary: `Highest Boys points in ${scopeLabel} (group pts ÷ members). Ties broken by total raw marks.`,
        }),
    pen: isPrathibothsava
      ? resolveAward({
          stageTarget: "Off Stage",
          title: "Pen of the Fest (Off Stage)",
          emptyHint: "No published Off Stage winners in this scope yet",
          ruleSummary: `Highest Off-Stage points in ${scopeLabel} (group pts ÷ members). Ties broken by total raw marks.`,
        })
      : resolveAward({
          genderTarget: "Girls",
          title: "Pen of the Fest (Girls)",
          emptyHint: "No published Girls winners in this scope yet",
          ruleSummary: `Highest Girls points in ${scopeLabel} (group pts ÷ members). Ties broken by total raw marks.`,
        }),
  };
}
