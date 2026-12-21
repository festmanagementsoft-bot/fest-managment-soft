import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildAdminEntityLink,
  buildGroupClonePresets,
  buildJudgeQueueWhatsAppInvite,
  buildStudentParticipationBreakdownIndex,
  buildStudentParticipationIndex,
  buildTeamLeaderBrief,
  buildUniversalAdminSearchResults,
  computeFestivalActionQueue,
  computeFinanceCategoryBreakdown,
  computeMarkEntryOverview,
  computeMultiJudgeAverage,
  computeStudentRegisteredPrograms,
  computeTeamProgramCoverage,
  computeTimeCascadeSlots,
  computeUnsavedMarkChanges,
  detectScheduleStudentConflicts,
  evaluateStudentParticipationLimit,
  extractUniqueStudentClasses,
  filterAndSortAdminPrograms,
  filterEntriesDeskStudents,
  filterMarkEntryRegistrations,
  formatCertificateSerial,
  formatProgramResultWhatsAppText,
  parseBulkStudentsPaste,
  recomputeProgramMarksAndWinners,
  resolvePosterThemePreset,
} from "./meladAdminAnalytics.ts";

describe("computeTeamProgramCoverage", () => {
  it("computes student counts, entries, and coverage % accurately", () => {
    const teams = [
      { id: "t1", name: "Al-Ansar", code: "ANS", color: "#0284C7" },
      { id: "t2", name: "Badr Wing", code: "BDR", color: "#0EA5E9" },
    ];
    const programs = [
      { id: "p1", name: "Qira'at" },
      { id: "p2", name: "Elocution" },
      { id: "p3", name: "Essay" },
      { id: "p4", name: "Quiz" },
    ];
    const students = [
      { id: "s1", teamId: "t1" },
      { id: "s2", teamId: "t1" },
      { id: "s3", teamId: "t2" },
    ];
    const regs = [
      { id: "r1", teamId: "t1", programId: "p1" },
      { id: "r2", teamId: "t1", programId: "p1" }, // 2 entries in same program = still 1 covered program
      { id: "r3", teamId: "t1", programId: "p2" },
      { id: "r4", teamId: "t2", programId: "p3" },
    ];

    const cov = computeTeamProgramCoverage(teams, programs, regs, students);
    assert.equal(cov[0].studentCount, 2);
    assert.equal(cov[0].entryCount, 3);
    assert.equal(cov[0].coveredPrograms, 2);
    assert.equal(cov[0].pendingPrograms, 2);
    assert.equal(cov[0].coveragePct, 50);
    assert.equal(cov[0].nextPendingProgramId, "p3");

    assert.equal(cov[1].studentCount, 1);
    assert.equal(cov[1].entryCount, 1);
    assert.equal(cov[1].coveredPrograms, 1);
    assert.equal(cov[1].coveragePct, 25);
    assert.equal(cov[1].nextPendingProgramId, "p1");
  });
});

describe("buildStudentParticipationIndex", () => {
  it("counts distinct programs per student segmented by individual, group, and general", () => {
    const programs = [
      { id: "p1", code: "PR-01", type: "individual" },
      { id: "p2", code: "PR-02", type: "group" },
      { id: "p3", code: "PR-03", type: "general" },
    ];
    const regs = [
      { id: "r1", programId: "p1", studentIds: ["s1"] },
      { id: "r2", programId: "p2", studentIds: ["s1", "s2"] },
      { id: "r3", programId: "p3", studentIds: ["s1"] },
    ];

    const idx = buildStudentParticipationIndex(regs, programs);
    assert.deepEqual(idx.get("s1"), {
      totalCount: 3,
      individualCount: 1,
      groupCount: 1,
      generalCount: 1,
      programIds: ["p1", "p2", "p3"],
      programCodes: ["PR-01", "PR-02", "PR-03"],
    });
    assert.equal(idx.get("s2")?.totalCount, 1);
    assert.equal(idx.get("s2")?.groupCount, 1);
  });
});

describe("parseBulkStudentsPaste", () => {
  it("parses name-only and comma/pipe lines with auto chest increments and collision avoidance", () => {
    const result = parseBulkStudentsPaste(
      "Zayd Abdulla\nAyisha Fathima, Class 9, Girls\n205 | Salman Faris | Class 4 | Boys",
      {
        defaultTeamId: "team_ansar",
        defaultCategoryId: "cat_ground",
        defaultClassName: "Class 3",
        defaultGender: "Boys",
        isPrathibothsava: false,
        existingStudents: [{ chestNo: "201", teamId: "team_ansar", name: "Zayd Abdulla" }],
        startingChestNo: 201,
      },
    );

    assert.equal(result.rows.length, 3);
    assert.equal(result.rows[0].chestNo, "202"); // skipped existing 201
    assert.equal(result.rows[0].isDuplicateName, true);
    assert.equal(result.rows[1].className, "Class 9");
    assert.equal(result.rows[1].gender, "Girls");
    assert.equal(result.rows[1].chestNo, "203");
    assert.equal(result.rows[2].chestNo, "205");
    assert.equal(result.rows[2].className, "Class 4");
  });

  it("forces Girls to Boys in Boys-only Prathibothsava edition", () => {
    const result = parseBulkStudentsPaste("Amina, Class 5, Girls", {
      defaultTeamId: "t1",
      defaultCategoryId: "c1",
      isPrathibothsava: true,
      startingChestNo: 301,
    });
    assert.equal(result.rows[0].gender, "Boys");
  });
});

describe("computeMarkEntryOverview", () => {
  it("accurately classifies pending, ongoing, draft, and published programs", () => {
    const programs = [
      { id: "p1", status: "published" },
      { id: "p2", status: "completed" },
      { id: "p3", status: "ongoing" },
      { id: "p4", status: "upcoming" },
      { id: "p5", status: "upcoming" },
    ];
    const markEntries = [{ programId: "p4", score: 85 }];
    const results = [
      { programId: "p1", published: true },
      { programId: "p2", published: false },
    ];

    const summary = computeMarkEntryOverview(programs, markEntries, results);
    assert.equal(summary.publishedCount, 1);
    assert.equal(summary.draftCount, 2); // p2 unpublished result + p4 scored draft
    assert.equal(summary.ongoingCount, 1); // p3
    assert.equal(summary.pendingCount, 1); // p5
  });
});

describe("filterAndSortAdminPrograms", () => {
  it("filters by category, stageZone, type, status, and pure numeric order (#99 < #101)", () => {
    const programs = [
      { id: "1", code: "102", name: "Essay", categoryId: "c1", stageZone: "Off Stage", type: "individual", status: "upcoming" },
      { id: "2", code: "99", name: "Qira'at", categoryId: "c1", stageZone: "Stage", type: "individual", status: "published" },
      { id: "3", code: "101", name: "Elocution", categoryId: "c1", stageZone: "Stage", type: "individual", status: "upcoming" },
      { id: "4", code: "103", name: "Burda", categoryId: "c2", stageZone: "Stage", type: "group", status: "upcoming" },
    ];
    const filtered = filterAndSortAdminPrograms(programs, {
      categoryId: "c1",
      stageZone: "all",
      type: "individual",
      status: "all",
      search: "",
    });
    assert.deepEqual(
      filtered.map((p) => p.code),
      ["99", "101", "102"],
    );
  });
});

describe("computeUnsavedMarkChanges", () => {
  it("avoids false positives on untouched empty/saved rows and flags modified scores/grades/notes", () => {
    const regs = [{ id: "r1" }, { id: "r2" }, { id: "r3" }];
    const saved = [
      { registrationId: "r1", score: 88, grade: "A", judgeNote: "" },
      { registrationId: "r2", score: 0, grade: "None", judgeNote: "" },
    ];
    const cleanDrafts = {
      r1: { score: 88, manualGrade: "A", judgeNote: "" },
      r2: { score: 0, manualGrade: "", judgeNote: "" },
      r3: { score: "", manualGrade: "", judgeNote: "" },
    };
    const cleanResult = computeUnsavedMarkChanges(regs, saved, cleanDrafts);
    assert.equal(cleanResult.count, 0);

    const editedDrafts = {
      ...cleanDrafts,
      r1: { score: "91", manualGrade: "A+", judgeNote: "" },
      r3: { score: "75", manualGrade: "", judgeNote: "" },
    };
    const dirtyResult = computeUnsavedMarkChanges(regs, saved, editedDrafts);
    assert.equal(dirtyResult.count, 2);
    assert.equal(dirtyResult.dirtyIds.has("r1"), true);
    assert.equal(dirtyResult.dirtyIds.has("r3"), true);
  });
});

describe("filterMarkEntryRegistrations", () => {
  it("filters by blind code letter, participant name, chest number, or team name and respects blindMode", () => {
    const regs = [
      { id: "r1", codeLetter: "A", entryLabel: "Zayd Abdulla", chestNumbers: ["101"], teamId: "t1" },
      { id: "r2", codeLetter: "K", entryLabel: "Salman Faris", chestNumbers: ["202"], teamId: "t2" },
    ];
    const teamsMap = new Map([
      ["t1", { id: "t1", name: "Al-Ansar" }],
      ["t2", { id: "t2", name: "Badr Wing" }],
    ]);
    assert.equal(filterMarkEntryRegistrations(regs, teamsMap, "badr").length, 1);
    assert.equal(filterMarkEntryRegistrations(regs, teamsMap, "101")[0].id, "r1");
    assert.equal(filterMarkEntryRegistrations(regs, teamsMap, "K")[0].id, "r2");
    assert.equal(filterMarkEntryRegistrations(regs, teamsMap, "badr", true).length, 0);
    assert.equal(filterMarkEntryRegistrations(regs, teamsMap, "K", true)[0].id, "r2");
  });
});

describe("recomputeProgramMarksAndWinners", () => {
  it("recalculates ranks, group-divided points, and refreshed team metadata from markEntries", () => {
    const program = {
      id: "p_grp",
      name: "Burda Chorus",
      code: "PR-09",
      type: "group",
      maxMarks: 100,
      gender: "Mixed",
    };
    const regs = [
      {
        id: "r1",
        teamId: "t1",
        studentIds: ["s1", "s2"],
        studentNames: ["Ali", "Umar"],
        chestNumbers: ["201", "202"],
        entryLabel: "Squad Alpha",
      },
      {
        id: "r2",
        teamId: "t2",
        studentIds: ["s3", "s4"],
        studentNames: ["Zayd", "Bilal"],
        chestNumbers: ["203", "204"],
        entryLabel: "Squad Beta",
      },
    ];
    const markEntries = [
      { id: "p_grp_r1", programId: "p_grp", registrationId: "r1", teamId: "t1", score: 92, grade: "A+" },
      { id: "p_grp_r2", programId: "p_grp", registrationId: "r2", teamId: "t2", score: 85, grade: "A" },
    ];
    const settings = {
      firstPlacePoints: 10,
      secondPlacePoints: 7,
      thirdPlacePoints: 4,
      groupFirstPoints: 20,
      groupSecondPoints: 14,
      groupThirdPoints: 8,
    };
    const teams = [
      { id: "t1", name: "Al-Ansar Renamed", color: "#111111" },
      { id: "t2", name: "Badr Wing", color: "#222222" },
    ];

    const res = recomputeProgramMarksAndWinners({
      program,
      programMarks: markEntries,
      registrations: regs,
      students: [
        { id: "s1", name: "Ali", chestNo: "201", gender: "Boys" },
        { id: "s2", name: "Umar", chestNo: "202", gender: "Boys" },
      ],
      settings,
      teams,
    });

    assert.equal(res.markUpdates.length, 2);
    assert.equal(res.winners.length, 2);
    assert.equal(res.winners[0].teamName, "Al-Ansar Renamed");
    assert.equal(res.winners[0].teamColor, "#111111");
    assert.equal(res.winners[0].points, 20);
    assert.equal(res.winners[0].individualPoints, 10);
    assert.equal(res.winners[1].points, 14);
    assert.equal(res.winners[1].individualPoints, 7);
  });

  it("recalculates seeded/legacy result winners without markEntries using new placement rules and team names", () => {
    const existingResult = {
      programId: "p1",
      programType: "individual",
      maxMarks: 100,
      gender: "Boys",
      winners: [
        {
          rank: 1,
          grade: "A+",
          registrationId: "seed_1",
          teamId: "t1",
          teamName: "Old Name",
          teamColor: "#000000",
          participantName: "Salman",
          chestNo: "401",
          rawScore: 95,
          score: 95,
          points: 10,
          participantCount: 1,
        },
      ],
    };
    const res = recomputeProgramMarksAndWinners({
      program: { id: "p1", type: "individual", maxMarks: 100, gender: "Boys" },
      programMarks: [],
      existingResult,
      settings: { firstPlacePoints: 15, secondPlacePoints: 10, thirdPlacePoints: 5 },
      teams: [{ id: "t1", name: "New House Name", color: "#0284C7" }],
    });

    assert.equal(res.winners[0].points, 15);
    assert.equal(res.winners[0].individualPoints, 15);
    assert.equal(res.winners[0].teamName, "New House Name");
    assert.equal(res.winners[0].teamColor, "#0284C7");
  });
});

describe("computeFestivalActionQueue", () => {
  it("categorizes unassigned, unscheduled, ready-to-score, and draft-result programs cleanly", () => {
    const programs = [
      { id: "p1", code: "P-01", name: "Qira'at", status: "upcoming" }, // has entry, no schedule, no marks
      { id: "p2", code: "P-02", name: "Elocution", status: "upcoming" }, // no entries, scheduled
      { id: "p3", code: "P-03", name: "Essay", status: "completed" }, // draft result
      { id: "p4", code: "P-04", name: "Quiz", status: "published" }, // fully published
    ];
    const registrations = [{ id: "r1", programId: "p1" }, { id: "r2", programId: "p3" }];
    const schedules = [{ id: "s1", programId: "p2", isBreak: false }];
    const markEntries = [{ id: "m1", programId: "p3", score: 80 }];
    const results = [
      { id: "p3", programId: "p3", published: false },
      { id: "p4", programId: "p4", published: true },
    ];

    const queue = computeFestivalActionQueue({
      programs,
      registrations,
      schedules,
      markEntries,
      results,
    });

    assert.deepEqual(queue.counts, {
      unassigned: 1,
      unscheduled: 2,
      readyToScore: 1,
      draftResults: 1,
    });
    assert.equal(queue.unassignedPrograms[0].id, "p2");
    assert.equal(queue.readyToScorePrograms[0].id, "p1");
    assert.equal(queue.draftResultPrograms[0].id, "p3");
  });
});

describe("computeMultiJudgeAverage", () => {
  it("averages up to 5 judge scores and clamps to [0, maxMarks]", () => {
    const avg3 = computeMultiJudgeAverage([88, 92, 90], 100);
    assert.equal(avg3.finalScore, 90);
    assert.equal(avg3.enteredCount, 3);
    assert.deepEqual(avg3.judgeScores, [88, 92, 90]);

    const partial = computeMultiJudgeAverage(["45", "", "55"], 50);
    assert.equal(partial.finalScore, 47.5);
    assert.deepEqual(partial.judgeScores, [45, 50]);

    const empty = computeMultiJudgeAverage(["", null], 100);
    assert.equal(empty.finalScore, "");
    assert.equal(empty.enteredCount, 0);
  });
});

describe("detectScheduleStudentConflicts", () => {
  it("flags overlapping slots on the same day when a student is enrolled in both programs", () => {
    const schedules = [
      { id: "s1", programId: "p1", programName: "Qira'at", stageName: "Stage 1", eventDate: "15/08/2026", startTime: "09:30 AM", endTime: "10:15 AM" },
      { id: "s2", programId: "p2", programName: "Speech", stageName: "Stage 2", eventDate: "15/08/2026", startTime: "10:00 AM", endTime: "10:45 AM" },
      { id: "s3", programId: "p3", programName: "Essay", stageName: "Off Stage", eventDate: "15/08/2026", startTime: "11:00 AM", endTime: "12:00 PM" },
    ];
    const registrations = [
      { id: "r1", programId: "p1", studentIds: ["stu_1"], studentNames: ["Ahmed"], chestNumbers: ["101"] },
      { id: "r2", programId: "p2", studentIds: ["stu_1"], studentNames: ["Ahmed"], chestNumbers: ["101"] },
      { id: "r3", programId: "p3", studentIds: ["stu_1"], studentNames: ["Ahmed"], chestNumbers: ["101"] },
    ];
    const conflicts = detectScheduleStudentConflicts(schedules, registrations);
    assert.equal(conflicts.length, 1);
    assert.equal(conflicts[0].sharedStudents[0].name, "Ahmed");
  });
});

describe("formatProgramResultWhatsAppText", () => {
  it("formats festival, program title, and ranked podium lines cleanly", () => {
    const text = formatProgramResultWhatsAppText(
      {
        programCode: "101",
        programName: "Qira'at Recitation",
        categoryName: "Mid",
        stageZone: "Stage",
        winners: [
          { rank: 1, grade: "A+", participantName: "Ahmed", chestNo: "301", teamName: "Al-Ansar" },
          { rank: 2, grade: "A", participantName: "Bilal", chestNo: "302", teamName: "Badr Wing" },
        ],
      },
      { festivalTitle: "Jashne Rabeeh", instituteName: "Hidayathussibiyan" },
    );
    assert.ok(text.includes("*Jashne Rabeeh · Hidayathussibiyan*"));
    assert.ok(text.includes("#101 — Qira'at Recitation"));
    assert.ok(text.includes("• *1st*: Ahmed (#301) — Al-Ansar [A+]"));
  });
});

describe("buildUniversalAdminSearchResults", () => {
  it("matches programs, students, teams, and results cleanly", () => {
    const hits = buildUniversalAdminSearchResults("qira", {
      navItems: [{ to: "/admin", label: "Dashboard", group: "Overview", keywords: "home" }],
      programs: [{ id: "p1", code: "PR-01", name: "Qira'at", categoryName: "Mid", status: "upcoming" }],
      students: [{ id: "s1", chestNo: "301", name: "Qirath Ali", teamId: "t1", className: "Class 5", gender: "Boys" }],
      teams: [{ id: "t1", name: "Al-Ansar", code: "ANS" }],
      results: [{ programId: "p1", programCode: "PR-01", programName: "Qira'at", published: true }],
    });
    assert.ok(hits.some((h) => h.kind === "program"));
    assert.ok(hits.some((h) => h.kind === "mark"));
    assert.ok(hits.some((h) => h.kind === "student"));
    assert.ok(hits.some((h) => h.kind === "result"));
  });
});

describe("buildStudentParticipationBreakdownIndex & evaluateStudentParticipationLimit", () => {
  it("tracks Stage Individual vs Off-Stage Individual vs Group vs General and enforces limits cleanly", () => {
    const programs = [
      { id: "p_stg1", type: "individual", stageZone: "Stage", categoryId: "c1" },
      { id: "p_stg2", type: "individual", stageZone: "Stage", categoryId: "c1" },
      { id: "p_stg3", type: "individual", stageZone: "Stage", categoryId: "c1" },
      { id: "p_off1", type: "individual", stageZone: "Off Stage", categoryId: "c1" },
      { id: "p_grp1", type: "group", stageZone: "Stage", categoryId: "c1" },
      { id: "p_gen1", type: "general", stageZone: "Off Stage", categoryId: "general" },
    ];
    const registrations = [
      { id: "r1", programId: "p_stg1", studentIds: ["s1"] },
      { id: "r2", programId: "p_stg2", studentIds: ["s1"] },
      { id: "r3", programId: "p_off1", studentIds: ["s1"] },
    ];

    const breakdownMap = buildStudentParticipationBreakdownIndex(registrations, programs);
    const s1 = breakdownMap.get("s1");
    assert.equal(s1?.stageIndividualCount, 2);
    assert.equal(s1?.offStageIndividualCount, 1);
    assert.equal(s1?.individualCount, 3);

    const limits = {
      enabled: true,
      defaults: {
        stageIndividual: 2,
        offStageIndividual: 2,
        generalPrograms: 1,
        groupPrograms: 1,
      },
    };

    const stgCheck = evaluateStudentParticipationLimit({
      student: { id: "s1", name: "Ahmed" },
      program: programs[2], // p_stg3
      breakdown: s1,
      participationLimits: limits,
    });
    assert.equal(stgCheck.blocked, true);
    assert.equal(stgCheck.badge, "Stg 2/2");

    const offCheck = evaluateStudentParticipationLimit({
      student: { id: "s1", name: "Ahmed" },
      program: programs[3], // off-stage still has room (1/2)
      breakdown: s1,
      participationLimits: limits,
    });
    assert.equal(offCheck.blocked, false);
    assert.equal(offCheck.badge, "Off 1/2");

    // Category cap applies even if global participationLimits is off
    const catCapCheck = evaluateStudentParticipationLimit({
      student: { id: "s1", name: "Ahmed" },
      program: programs[2],
      breakdown: s1,
      participationLimits: { enabled: false },
      category: { id: "c1", maxIndividualPrograms: 3, maxGroupPrograms: 0 },
    });
    assert.equal(catCapCheck.blocked, true);
    assert.equal(catCapCheck.badge, "Stg 3/3");
  });
});

describe("computeTimeCascadeSlots", () => {
  it("sequentially cascades startTime and endTime with configurable duration and break gap", () => {
    const slots = [
      { id: "s1", isBreak: false },
      { id: "s2", isBreak: true, startTime: "10:00 AM", endTime: "10:15 AM" },
      { id: "s3", isBreak: false },
    ];
    const updated = computeTimeCascadeSlots(slots, {
      startTime: "09:00 AM",
      durationMinutes: 40,
      breakMinutes: 5,
    });

    assert.equal(updated[0].startTime, "09:00 AM");
    assert.equal(updated[0].endTime, "09:40 AM");
    assert.equal(updated[1].startTime, "09:45 AM");
    assert.equal(updated[1].endTime, "10:00 AM");
    assert.equal(updated[2].startTime, "10:05 AM");
    assert.equal(updated[2].endTime, "10:45 AM");
  });
});

describe("computeFinanceCategoryBreakdown", () => {
  it("groups income and expenses by category with percentages and net margin", () => {
    const res = computeFinanceCategoryBreakdown([
      { id: "1", type: "income", category: "Sponsorship", amount: 6000 },
      { id: "2", type: "income", category: "Donation", amount: 4000 },
      { id: "3", type: "expense", category: "Stage & Sound", amount: 3000 },
      { id: "4", type: "expense", category: "Prizes", amount: 1500 },
      { id: "5", type: "expense", category: "Stage & Sound", amount: 500 },
    ]);

    assert.equal(res.totalIncome, 10000);
    assert.equal(res.totalExpense, 5000);
    assert.equal(res.balance, 5000);
    assert.equal(res.netMarginPct, 50);
    assert.equal(res.expenseCategories[0].category, "Stage & Sound");
    assert.equal(res.expenseCategories[0].amount, 3500);
    assert.equal(res.expenseCategories[0].pct, 70);
    assert.equal(res.expenseCategories[0].count, 2);
    assert.equal(res.incomeCategories[0].category, "Sponsorship");
    assert.equal(res.incomeCategories[0].pct, 60);
  });
});

describe("buildGroupClonePresets & filterEntriesDeskStudents", () => {
  it("extracts unique group squads for a team excluding current program", () => {
    const programs = [
      { id: "p1", code: "GR-01", name: "Burda", type: "group" },
      { id: "p2", code: "GR-02", name: "Madh Song", type: "group" },
      { id: "p3", code: "IN-01", name: "Qira'at", type: "individual" },
    ];
    const regs = [
      {
        id: "r1",
        programId: "p1",
        teamId: "t1",
        entryLabel: "Ansar Nasheed",
        studentIds: ["s1", "s2"],
        studentNames: ["Ali", "Zayd"],
        chestNumbers: ["101", "102"],
      },
      {
        id: "r2",
        programId: "p2",
        teamId: "t1",
        entryLabel: "Ansar Nasheed",
        studentIds: ["s2", "s1"], // identical members & label should dedupe
        studentNames: ["Zayd", "Ali"],
        chestNumbers: ["102", "101"],
      },
      {
        id: "r3",
        programId: "p3",
        teamId: "t1",
        entryLabel: "Ali",
        studentIds: ["s1"],
      },
    ];

    const presets = buildGroupClonePresets(regs, programs, "t1", "p2");
    assert.equal(presets.length, 1);
    assert.equal(presets[0].label, "Ansar Nasheed");
    assert.deepEqual(presets[0].studentIds, ["s1", "s2"]);
  });

  it("filters desk students by availability, className, and search", () => {
    const students = [
      { id: "s1", name: "Ahmed", chestNo: "101", className: "Class 5", alreadyEnrolled: false },
      { id: "s2", name: "Bilal", chestNo: "102", className: "Class 6", alreadyEnrolled: true },
      { id: "s3", name: "Umar", chestNo: "103", className: "Class 5", alreadyEnrolled: false },
    ];

    assert.deepEqual(extractUniqueStudentClasses(students), ["Class 5", "Class 6"]);
    assert.equal(
      filterEntriesDeskStudents(students, ["s3"], { availability: "selected" }).length,
      1,
    );
    assert.equal(
      filterEntriesDeskStudents(students, [], { availability: "available", className: "Class 5" }).length,
      2,
    );
    assert.equal(
      filterEntriesDeskStudents(students, [], { search: "102" })[0].id,
      "s2",
    );
  });
});

describe("certificate serials, poster themes, judge invites & team briefs", () => {
  it("formats serials and poster theme presets cleanly", () => {
    assert.equal(
      formatCertificateSerial({ programCode: "PR-04", chestNo: "305" }, "jashne_rabeeh"),
      "JRB-PR04-305",
    );
    assert.equal(
      formatCertificateSerial({ programCode: "Stage-1", rank: 1 }, "prathibothsava"),
      "PRT-STAGE1-1",
    );
    assert.equal(resolvePosterThemePreset("emerald").dark, true);
    assert.equal(resolvePosterThemePreset("unknown").id, "light");
  });

  it("builds WhatsApp messages for Judge Focus Mode and Team Leaders", () => {
    const judgeInvite = buildJudgeQueueWhatsAppInvite({
      judge: { name: "Usthad Kareem", code: "JDG-01" },
      portalUrl: "https://example.com/admin/mark-entry?judgeId=j1&focus=judge",
      festivalTitle: "Jashne Rabeeh",
      assignedPrograms: [{ code: "P1", name: "Qira'at" }],
    });
    assert.ok(judgeInvite.includes("Usthad Kareem"));
    assert.ok(judgeInvite.includes("focus=judge"));

    const brief = buildTeamLeaderBrief({
      team: { name: "Al-Ansar", code: "ANS", boysLeader: "Salman" },
      coverageRow: { studentCount: 18, entryCount: 24, coveredPrograms: 10, totalPrograms: 12, coveragePct: 83, nextPendingProgramCode: "111" },
      festivalTitle: "Prathibothsava",
      isPrathibothsava: true,
    });
    assert.ok(brief.includes("Al-Ansar (ANS)"));
    assert.ok(brief.includes("83%"));
    assert.ok(brief.includes("111"));
  });

  it("computes student registered programs sorted by number and builds cross-module deep links", () => {
    const programs = [
      { id: "p2", code: "105", name: "Speech", type: "individual", stageZone: "Stage" },
      { id: "p1", code: "101", name: "Qira'at", type: "individual", stageZone: "Stage" },
    ];
    const regs = [
      { id: "r2", programId: "p2", studentIds: ["s1"], codeLetter: "B" },
      { id: "r1", programId: "p1", studentIds: ["s1"], codeLetter: "A" },
    ];
    const list = computeStudentRegisteredPrograms("s1", regs, programs);
    assert.deepEqual(
      list.map((r) => r.numberLabel),
      ["#101", "#105"],
    );

    assert.equal(
      buildAdminEntityLink("participants", { programId: "p1", teamId: "t2" }),
      "/admin/programs?view=participants&programId=p1&teamId=t2",
    );
    assert.equal(
      buildAdminEntityLink("mark-entry", { programId: "p1" }),
      "/admin/mark-entry?programId=p1",
    );
  });
});
