import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildStudentParticipationIndex,
  computeFestivalActionQueue,
  computeMarkEntryOverview,
  computeTeamProgramCoverage,
  computeUnsavedMarkChanges,
  filterAndSortAdminPrograms,
  filterMarkEntryRegistrations,
  parseBulkStudentsPaste,
  recomputeProgramMarksAndWinners,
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
  it("filters by category, stageZone, type, status, and numeric code sort", () => {
    const programs = [
      { id: "1", code: "P-10", name: "Essay", categoryId: "c1", stageZone: "Off Stage", type: "individual", status: "upcoming" },
      { id: "2", code: "P-2", name: "Qira'at", categoryId: "c1", stageZone: "Stage", type: "individual", status: "published" },
      { id: "3", code: "P-1", name: "Burda", categoryId: "c2", stageZone: "Stage", type: "group", status: "upcoming" },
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
      ["P-2", "P-10"],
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
