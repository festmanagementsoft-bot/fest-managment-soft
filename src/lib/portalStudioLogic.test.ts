import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  EVENT_POSTER_BACKGROUNDS,
  TEAM_POSTER_BACKGROUNDS,
  applyManualTeamPointOverrides,
  buildCertificateRecipientsFromResults,
  computeJudgePortalQueue,
  computeLeaderPortalSummary,
  suggestNextChestNumber,
} from "./portalStudioLogic.ts";

describe("portalStudioLogic", () => {
  it("exposes all authentic main-soft poster backdrop assets", () => {
    assert.equal(TEAM_POSTER_BACKGROUNDS.length, 4);
    assert.equal(EVENT_POSTER_BACKGROUNDS.length, 12);
    assert.ok(TEAM_POSTER_BACKGROUNDS.every((bg) => bg.src.startsWith("/assets/tema-poster/")));
    assert.ok(EVENT_POSTER_BACKGROUNDS.every((bg) => bg.src.startsWith("/assets/poster-backgrounds/")));
  });

  it("applies manual team point overrides and re-ranks leaderboard deterministically", () => {
    const board = [
      { id: "t1", name: "Al-Ansar", totalPoints: 45, firstCount: 3 },
      { id: "t2", name: "Badr House", totalPoints: 40, firstCount: 2 },
      { id: "t3", name: "Uhud Wings", totalPoints: 30, firstCount: 1 },
    ];
    const adjusted = applyManualTeamPointOverrides(board, { t2: "60", t1: "45" });
    assert.equal(adjusted[0].id, "t2");
    assert.equal(adjusted[0].rank, 1);
    assert.equal(adjusted[0].isOverridden, true);
    assert.equal(adjusted[1].id, "t1");
    assert.equal(adjusted[1].rank, 2);
    assert.equal(adjusted[2].id, "t3");
    assert.equal(adjusted[2].rank, 3);
  });

  it("suggests next chest number and computes Leader Portal program readiness", () => {
    assert.equal(suggestNextChestNumber([]), "101");
    assert.equal(suggestNextChestNumber([{ chestNo: "105" }, { chestNo: "109" }]), "110");

    const summary = computeLeaderPortalSummary({
      teamId: "t1",
      programs: [
        { id: "p1", code: "101", name: "Qiraat", type: "individual", categoryId: "c1", gender: "Boys" },
        { id: "p2", code: "102", name: "Madh Song", type: "individual", categoryId: "c1", gender: "Girls" },
      ],
      students: [
        { id: "s1", name: "Zayd", teamId: "t1", categoryId: "c1", gender: "Boys", chestNo: "101" },
        { id: "s2", name: "Amina", teamId: "t1", categoryId: "c1", gender: "Girls", chestNo: "102" },
        { id: "s3", name: "Bilal", teamId: "t2", categoryId: "c1", gender: "Boys", chestNo: "201" },
      ],
      registrations: [
        { id: "r1", teamId: "t1", programId: "p1", studentIds: ["s1"] },
      ],
    });

    assert.equal(summary.stats.totalStudents, 2);
    assert.equal(summary.stats.coveredPrograms, 1);
    assert.equal(summary.stats.pendingPrograms, 1);
    assert.equal(summary.stats.nextChestSuggestion, "103");
    assert.equal(summary.programCards[0].isCovered, true);
    assert.equal(summary.programCards[0].eligibleStudents.length, 1);
    assert.equal(summary.programCards[1].eligibleStudents[0].id, "s2");
  });

  it("computes Judge Portal queue completion, filtering, and search", () => {
    const queue = computeJudgePortalQueue({
      judge: { id: "j1", assignedProgramIds: ["p1", "p2"] },
      programs: [
        { id: "p1", code: "101", name: "Qiraat", status: "published" },
        { id: "p2", code: "102", name: "Elocution", status: "upcoming" },
        { id: "p3", code: "103", name: "Essay" },
      ],
      registrations: [
        { id: "r1", programId: "p1" },
        { id: "r2", programId: "p2" },
      ],
      markEntries: [{ id: "m1", programId: "p1", score: 92 }],
      results: [{ id: "p1", programId: "p1", published: true }],
      filterTab: "pending",
      searchQuery: "",
    });

    assert.equal(queue.stats.totalAssigned, 2);
    assert.equal(queue.stats.completedCount, 1);
    assert.equal(queue.stats.pendingCount, 1);
    assert.equal(queue.visiblePrograms[0].id, "p2");
  });

  it("extracts certificate recipients cleanly from published results", () => {
    const recipients = buildCertificateRecipientsFromResults(
      [
        {
          id: "p1",
          programId: "p1",
          programCode: "101",
          programName: "Qiraat",
          categoryId: "c1",
          categoryName: "Sub-Junior",
          published: true,
          winners: [
            { rank: 1, participantName: "Zayd", chestNo: "101", teamId: "t1", teamName: "Al-Ansar", grade: "A" },
            { rank: 0, participantName: "Umar", chestNo: "102", teamId: "t2", teamName: "Badr", grade: "B" },
          ],
        },
        {
          id: "p2",
          programId: "p2",
          published: false,
          winners: [{ rank: 1, participantName: "Hidden", chestNo: "999", teamId: "t1" }],
        },
      ],
      { awardMode: "podium", festivalId: "jashne_rabeeh" },
    );

    assert.equal(recipients.length, 1);
    assert.equal(recipients[0].participantName, "Zayd");
    assert.equal(recipients[0].serial, "JRB-101-101");
  });
});
