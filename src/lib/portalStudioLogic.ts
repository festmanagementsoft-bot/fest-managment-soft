import { formatCertificateSerial } from "./meladAdminAnalytics.ts";
import { formatProgramNumber, sortProgramsByNumber } from "./programNumbering.ts";
import {
  buildStudentParticipationBreakdownIndex,
  evaluateStudentParticipationLimit,
} from "./meladAdminAnalytics.ts";

/**
 * Pure Logic Helpers for Team Point Poster Studio, Official Certificate Studio,
 * Standalone Team Leader Portal, and Standalone Judge Scoring Portal.
 * Zero Firebase / DOM dependencies — strictly deterministic and unit-tested.
 */

export interface PosterBackdropAsset {
  id: string;
  label: string;
  src: string;
  tone: "light" | "dark";
}

export const TEAM_POSTER_BACKGROUNDS: readonly PosterBackdropAsset[] = Object.freeze([
  { id: "team1", label: "Emerald Crest", src: "/assets/tema-poster/team1.jfif", tone: "dark" },
  { id: "team2", label: "Royal Gold", src: "/assets/tema-poster/team2.jfif", tone: "dark" },
  { id: "team3", label: "Ivory Parchment", src: "/assets/tema-poster/team3.jfif", tone: "light" },
  { id: "team4", label: "Deep Indigo", src: "/assets/tema-poster/team4.jfif", tone: "dark" },
]);

export const EVENT_POSTER_BACKGROUNDS: readonly PosterBackdropAsset[] = Object.freeze([
  { id: "bg1", label: "Style 01", src: "/assets/poster-backgrounds/bg1.jpg", tone: "dark" },
  { id: "bg2", label: "Style 02", src: "/assets/poster-backgrounds/bg2.jpg", tone: "dark" },
  { id: "bg3", label: "Style 03", src: "/assets/poster-backgrounds/bg3.jpg", tone: "light" },
  { id: "bg4", label: "Style 04", src: "/assets/poster-backgrounds/bg4.jpg", tone: "dark" },
  { id: "bg5", label: "Style 05", src: "/assets/poster-backgrounds/bg5.jpg", tone: "light" },
  { id: "bg6", label: "Style 06", src: "/assets/poster-backgrounds/bg6.jpg", tone: "light" },
  { id: "bg7", label: "Style 07", src: "/assets/poster-backgrounds/bg7.jpg", tone: "dark" },
  { id: "bg8", label: "Style 08", src: "/assets/poster-backgrounds/bg8.jpg", tone: "dark" },
  { id: "bg9", label: "Style 09", src: "/assets/poster-backgrounds/bg9.jpg", tone: "light" },
  { id: "bg10", label: "Style 10", src: "/assets/poster-backgrounds/bg10.jpg", tone: "dark" },
  { id: "background2", label: "Classic A", src: "/assets/poster-backgrounds/background2.jpg", tone: "light" },
  { id: "background3", label: "Classic B", src: "/assets/poster-backgrounds/background3.jpg", tone: "dark" },
]);

export interface TeamStandingRow {
  id: string;
  name: string;
  code?: string;
  color?: string;
  totalPoints?: number;
  firstCount?: number;
  secondCount?: number;
  thirdCount?: number;
}

export interface AdjustedTeamStanding extends TeamStandingRow {
  displayPoints: number;
  rank: number;
  isOverridden: boolean;
}

/**
 * Applies session-local manual point overrides (e.g., tie-break or preview adjustments)
 * and re-ranks teams deterministically without mutating Firestore records.
 */
export function applyManualTeamPointOverrides(
  leaderboard: readonly TeamStandingRow[] = [],
  overrides: Record<string, string | number | undefined> = {},
): AdjustedTeamStanding[] {
  const safeBoard = Array.isArray(leaderboard) ? leaderboard : [];
  const rows = safeBoard.map((team) => {
    const rawOverride = overrides?.[team.id];
    const hasOverride =
      rawOverride !== undefined &&
      rawOverride !== null &&
      String(rawOverride).trim() !== "" &&
      Number.isFinite(Number(rawOverride));
    const displayPoints = hasOverride
      ? Math.max(0, Number(rawOverride))
      : Math.max(0, Number(team.totalPoints || 0));
    return {
      ...team,
      displayPoints,
      rank: 0,
      isOverridden: hasOverride,
    };
  });

  rows.sort((a, b) => {
    if (b.displayPoints !== a.displayPoints) {
      return b.displayPoints - a.displayPoints;
    }
    const fa = Number(a.firstCount || 0);
    const fb = Number(b.firstCount || 0);
    if (fb !== fa) return fb - fa;
    return String(a.name || "").localeCompare(String(b.name || ""));
  });

  let currentRank = 1;
  return rows.map((row, idx) => {
    if (idx > 0 && row.displayPoints < rows[idx - 1].displayPoints) {
      currentRank = idx + 1;
    }
    return {
      ...row,
      rank: currentRank,
    };
  });
}

/**
 * Suggests the next numeric chest number for a team roster.
 */
export function suggestNextChestNumber(
  students: readonly { chestNo?: string }[] = [],
  fallbackStart = 101,
): string {
  const numericValues = (Array.isArray(students) ? students : [])
    .map((s) => Number.parseInt(String(s?.chestNo || "").replace(/\D+/g, ""), 10))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (numericValues.length === 0) {
    return String(fallbackStart);
  }
  return String(Math.max(...numericValues) + 1);
}

/**
 * Computes Leader Portal summary + per-program participation readiness for a specific team.
 */
export function computeLeaderPortalSummary({
  teamId = "",
  programs = [],
  students = [],
  registrations = [],
  categories = [],
  participationLimits = null,
}: {
  teamId?: string;
  programs?: readonly any[];
  students?: readonly any[];
  registrations?: readonly any[];
  categories?: readonly any[];
  participationLimits?: any;
} = {}) {
  const safePrograms = sortProgramsByNumber(Array.isArray(programs) ? programs : []);
  const teamStudents = (Array.isArray(students) ? students : []).filter(
    (s) => s?.teamId === teamId,
  );
  const teamRegs = (Array.isArray(registrations) ? registrations : []).filter(
    (r) => r?.teamId === teamId,
  );
  const breakdownIndex = buildStudentParticipationBreakdownIndex(
    Array.isArray(registrations) ? registrations : [],
    safePrograms,
  );
  const catMap = new Map(
    (Array.isArray(categories) ? categories : []).map((c) => [c.id, c]),
  );

  const regsByProgram = new Map<string, any[]>();
  teamRegs.forEach((reg) => {
    if (!reg?.programId) return;
    if (!regsByProgram.has(reg.programId)) regsByProgram.set(reg.programId, []);
    regsByProgram.get(reg.programId)!.push(reg);
  });

  const programCards = safePrograms.map((prog) => {
    const entries = regsByProgram.get(prog.id) || [];
    const maxEntries = Math.max(
      1,
      Number(prog.maxParticipantsPerTeam ?? (prog.type === "general" ? 3 : 2)),
    );
    const eligibleStudents = teamStudents.filter((s) => {
      if (
        prog.categoryId &&
        prog.categoryId !== "general" &&
        s.categoryId &&
        s.categoryId !== prog.categoryId
      ) {
        return false;
      }
      if (prog.gender && prog.gender !== "Mixed" && s.gender && s.gender !== prog.gender) {
        return false;
      }
      return true;
    });

    const eligibleWithLimit = eligibleStudents.map((stu) => {
      const limitCheck = evaluateStudentParticipationLimit({
        student: stu,
        program: prog,
        breakdown: breakdownIndex.get(stu.id),
        participationLimits,
        category: catMap.get(stu.categoryId),
      });
      return {
        ...stu,
        limitCheck,
      };
    });

    return {
      ...prog,
      numberLabel: formatProgramNumber(prog.code),
      teamEntries: entries,
      entryCount: entries.length,
      maxEntries,
      remainingSlots: Math.max(0, maxEntries - entries.length),
      isCovered: entries.length > 0,
      eligibleStudents: eligibleWithLimit,
    };
  });

  const coveredCount = programCards.filter((p) => p.isCovered).length;
  return {
    teamStudents,
    teamRegs,
    programCards,
    stats: {
      totalStudents: teamStudents.length,
      totalEntries: teamRegs.length,
      coveredPrograms: coveredCount,
      totalPrograms: programCards.length,
      pendingPrograms: Math.max(0, programCards.length - coveredCount),
      nextChestSuggestion: suggestNextChestNumber(teamStudents),
    },
  };
}

/**
 * Computes assigned queue & scoring completion metrics for a standalone Judge Portal view.
 */
export function computeJudgePortalQueue({
  judge = null,
  programs = [],
  registrations = [],
  markEntries = [],
  results = [],
  filterTab = "all",
  searchQuery = "",
}: {
  judge?: any;
  programs?: readonly any[];
  registrations?: readonly any[];
  markEntries?: readonly any[];
  results?: readonly any[];
  filterTab?: "all" | "pending" | "completed";
  searchQuery?: string;
} = {}) {
  const safePrograms = sortProgramsByNumber(Array.isArray(programs) ? programs : []);
  const assignedIds = new Set(
    Array.isArray(judge?.assignedProgramIds) ? judge.assignedProgramIds : [],
  );
  const judgePrograms =
    judge && assignedIds.size > 0
      ? safePrograms.filter((p) => assignedIds.has(p.id))
      : safePrograms;

  const regCounts = new Map<string, number>();
  (Array.isArray(registrations) ? registrations : []).forEach((r) => {
    if (!r?.programId) return;
    regCounts.set(r.programId, (regCounts.get(r.programId) || 0) + 1);
  });

  const markCounts = new Map<string, number>();
  (Array.isArray(markEntries) ? markEntries : []).forEach((m) => {
    if (!m?.programId) return;
    if (Number(m.score ?? 0) > 0 || (m.grade && m.grade !== "None")) {
      markCounts.set(m.programId, (markCounts.get(m.programId) || 0) + 1);
    }
  });

  const resultMap = new Map(
    (Array.isArray(results) ? results : []).map((r) => [r.programId || r.id, r]),
  );

  const enriched = judgePrograms.map((prog) => {
    const entryCount = regCounts.get(prog.id) || 0;
    const scoredCount = markCounts.get(prog.id) || 0;
    const res = resultMap.get(prog.id);
    const status: "published" | "draft" | "scoring" | "pending" =
      res?.published === true || prog.status === "published"
        ? "published"
        : res || (entryCount > 0 && scoredCount >= entryCount)
          ? "draft"
          : scoredCount > 0
            ? "scoring"
            : "pending";
    const isCompleted = status === "published" || status === "draft";
    return {
      ...prog,
      numberLabel: formatProgramNumber(prog.code),
      entryCount,
      scoredCount,
      queueStatus: status,
      isCompleted,
    };
  });

  const completedCount = enriched.filter((p) => p.isCompleted).length;
  const pendingCount = enriched.length - completedCount;

  const q = String(searchQuery || "").trim().toLowerCase();
  const visiblePrograms = enriched.filter((item) => {
    if (filterTab === "pending" && item.isCompleted) return false;
    if (filterTab === "completed" && !item.isCompleted) return false;
    if (!q) return true;
    return (
      String(item.name || "").toLowerCase().includes(q) ||
      String(item.code || "").toLowerCase().includes(q) ||
      item.numberLabel.toLowerCase().includes(q) ||
      String(item.categoryName || "").toLowerCase().includes(q)
    );
  });

  return {
    allAssigned: enriched,
    visiblePrograms,
    stats: {
      totalAssigned: enriched.length,
      completedCount,
      pendingCount,
    },
  };
}

/**
 * Extracts flat recipient list for Official Certificate Studio from published results.
 */
export function buildCertificateRecipientsFromResults(
  results: readonly any[] = [],
  {
    programId = "all",
    teamId = "all",
    categoryId = "all",
    awardMode = "all",
    search = "",
    festivalId = "",
  }: {
    programId?: string;
    teamId?: string;
    categoryId?: string;
    awardMode?: "all" | "podium" | "grade";
    search?: string;
    festivalId?: string;
  } = {},
) {
  const safeResults = Array.isArray(results) ? results : [];
  const q = String(search || "").trim().toLowerCase();
  const items: any[] = [];

  safeResults.forEach((res) => {
    if (res?.published === false) return;
    if (programId !== "all" && res?.programId !== programId && res?.id !== programId) return;
    if (categoryId !== "all" && res?.categoryId !== categoryId) return;

    (Array.isArray(res?.winners) ? res.winners : []).forEach((w: any, idx: number) => {
      if (teamId !== "all" && w?.teamId !== teamId) return;
      const hasRank = Number(w?.rank || 0) > 0;
      const hasGrade = Boolean(w?.grade && w.grade !== "None");
      if (!hasRank && !hasGrade) return;
      if (awardMode === "podium" && !hasRank) return;
      if (awardMode === "grade" && hasRank) return;

      const entry = {
        ...w,
        uid: `${res.id || res.programId}_${w.chestNo || idx}_${w.rank || w.grade || idx}`,
        programId: res.programId || res.id,
        programName: res.programName || "Competition",
        programCode: res.programCode || "",
        categoryName: res.categoryName || "General",
        serial: formatCertificateSerial(
          { ...w, programCode: res.programCode },
          festivalId,
        ),
      };

      if (q) {
        const hit =
          String(entry.participantName || "").toLowerCase().includes(q) ||
          String(entry.chestNo || "").toLowerCase().includes(q) ||
          String(entry.teamName || "").toLowerCase().includes(q) ||
          String(entry.programName || "").toLowerCase().includes(q) ||
          String(entry.programCode || "").toLowerCase().includes(q);
        if (!hit) return;
      }

      items.push(entry);
    });
  });

  return items;
}
