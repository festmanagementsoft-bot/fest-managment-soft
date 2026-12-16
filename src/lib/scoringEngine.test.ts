import test from "node:test";
import assert from "node:assert/strict";
import {
  computeDenseRanksAndPoints,
  computeGradeFromScore,
  computeStarAndPenAwards,
  computeTeamLeaderboard,
  computeTopScorers,
  formatAwardScopeLabel,
  resolveFestivalZones,
} from "./scoringEngine.js";

test("computeGradeFromScore applies percentage thresholds correctly", () => {
  assert.equal(computeGradeFromScore(90, 100), "A+");
  assert.equal(computeGradeFromScore(45, 50), "A+");
  assert.equal(computeGradeFromScore(80, 100), "A");
  assert.equal(computeGradeFromScore(70, 100), "B");
  assert.equal(computeGradeFromScore(60, 100), "C");
  assert.equal(computeGradeFromScore(59, 100), "None");
  assert.equal(computeGradeFromScore(0, 100), "None");
});

test("computeDenseRanksAndPoints assigns 10/7/4 points with 0 grade bonus and handles ties", () => {
  const ranked = computeDenseRanksAndPoints(
    [
      { registrationId: "a", score: 92 },
      { registrationId: "b", score: 92 },
      { registrationId: "c", score: 85 },
      { registrationId: "d", score: 75 },
      { registrationId: "e", score: 65 },
    ],
    "individual",
    undefined,
    100,
  );
  assert.deepEqual(
    ranked.map((r) => [r.registrationId, r.rank, r.grade, r.points]),
    [
      ["a", 1, "A+", 10],
      ["b", 1, "A+", 10],
      ["c", 2, "A", 7],
      ["d", 3, "B", 4],
      ["e", 0, "C", 0],
    ],
  );
});

test("Group points divide evenly across squad members in computeTopScorers", () => {
  const results = [
    {
      programId: "g1",
      programName: "Burda Chorus",
      programCode: "JR-02",
      programType: "group",
      categoryId: "cat_mid",
      categoryName: "Mid",
      stageZone: "Stage",
      winners: [
        {
          rank: 1,
          points: 10,
          rawScore: 95,
          grade: "A+",
          teamId: "t1",
          teamName: "Al-Ansar",
          participantCount: 4,
          members: [
            { id: "m1", name: "Zayd", chestNo: "301", gender: "Boys" },
            { id: "m2", name: "Rayyan", chestNo: "302", gender: "Boys" },
            { id: "m3", name: "Hisham", chestNo: "303", gender: "Boys" },
            { id: "m4", name: "Ameen", chestNo: "304", gender: "Boys" },
          ],
        },
      ],
    },
  ];

  const scorers = computeTopScorers(results, [], [], []);
  assert.equal(scorers.length, 4);
  assert.equal(scorers[0].totalPoints, 2.5);
  assert.equal(scorers[0].totalRawMarks, 95);
});

test("Star and Pen resolve Boys/Girls in Jashne Rabeeh and Stage/Off-Stage in Prathibothsava with raw marks tie-break", () => {
  const scorers = [
    {
      key: "401",
      name: "Salman",
      chestNo: "401",
      teamName: "Badr",
      gender: "Boys",
      programs: [
        { programName: "Elocution", zoneType: "High", stageZone: "Stage", points: 10, rawScore: 94 },
      ],
    },
    {
      key: "402",
      name: "Hisham",
      chestNo: "402",
      teamName: "Ansar",
      gender: "Boys",
      programs: [
        { programName: "Qiraat", zoneType: "High", stageZone: "Stage", points: 10, rawScore: 90 },
      ],
    },
    {
      key: "301",
      name: "Ibrahim",
      chestNo: "301",
      teamName: "Uhud",
      gender: "Boys",
      programs: [
        { programName: "Calligraphy", zoneType: "Mid", stageZone: "Off Stage", points: 10, rawScore: 96 },
      ],
    },
    {
      key: "405",
      name: "Ayisha",
      chestNo: "405",
      teamName: "Badr",
      gender: "Girls",
      programs: [
        { programName: "Essay", zoneType: "High", stageZone: "Off Stage", points: 10, rawScore: 95 },
      ],
    },
  ];

  const prAwards = computeStarAndPenAwards(scorers, {
    festivalId: "prathibothsava",
    scopeMode: "all",
  });
  assert.equal(prAwards.star.winner.name, "Salman");
  assert.equal(prAwards.star.tieResolvedByRawMarks, true);
  assert.equal(prAwards.pen.winner.name, "Ibrahim");

  const jrAwards = computeStarAndPenAwards(scorers, {
    festivalId: "jashne_rabeeh",
    scopeMode: "all",
  });
  // Across all Boys events (Stage + Off Stage), Ibrahim has 10 pts + 96 raw marks > Salman (10 pts + 94 raw)
  assert.equal(jrAwards.star.winner.name, "Ibrahim");
  assert.equal(jrAwards.pen.winner.name, "Ayisha");
  assert.deepEqual(
    jrAwards.star.topThree.map((p) => p.name),
    ["Ibrahim", "Salman", "Hisham"],
  );
  assert.deepEqual(
    jrAwards.pen.topThree.map((p) => p.name),
    ["Ayisha"],
  );
});

test("computeTeamLeaderboard aggregates bonus/deduction points and sorts by points then 1sts", () => {
  const teams = [
    { id: "t1", name: "Ansar", bonusPoints: 2, deductionPoints: 0 },
    { id: "t2", name: "Badr", bonusPoints: 0, deductionPoints: 1 },
  ];
  const results = [
    { winners: [{ teamId: "t1", rank: 2, points: 7 }, { teamId: "t2", rank: 1, points: 10 }] },
  ];
  const board = computeTeamLeaderboard(teams, results);
  // Both have 9 net points; Badr (t2) wins tiebreak with 1 first-place count vs 0
  assert.equal(board[0].id, "t2");
  assert.equal(board[0].totalPoints, 9);
  assert.equal(board[1].id, "t1");
  assert.equal(board[1].totalPoints, 9);
});

test("resolveFestivalZones deduplicates, strips General, and falls back when empty", () => {
  assert.deepEqual(resolveFestivalZones(null), ["Zero", "Ground", "Mid", "High"]);
  assert.deepEqual(resolveFestivalZones({ zones: [] }), ["Zero", "Ground", "Mid", "High"]);
  assert.deepEqual(
    resolveFestivalZones({
      zones: ["  Kids  ", "kids", "General", "Junior", "Super"],
    }),
    ["Kids", "Junior", "Super"],
  );
});

test("computeStarAndPenAwards and formatAwardScopeLabel respect custom zones", () => {
  const customZones = ["Sub Junior", "Junior", "Senior", "Super"];
  assert.equal(
    formatAwardScopeLabel("zone", ["Sub Junior", "Senior"], customZones),
    "Sub Junior / Senior Zone Only",
  );
  assert.equal(
    formatAwardScopeLabel("zone", customZones, customZones),
    "All Zones Only (No General)",
  );

  const scorers = [
    {
      key: "401",
      name: "Yusuf",
      chestNo: "401",
      teamName: "Badr",
      gender: "Boys",
      programs: [
        { programName: "Speech", zoneType: "Super", stageZone: "Stage", points: 10, rawScore: 93 },
      ],
    },
    {
      key: "201",
      name: "Adil",
      chestNo: "201",
      teamName: "Uhud",
      gender: "Boys",
      programs: [
        { programName: "Song", zoneType: "Junior", stageZone: "Stage", points: 15, rawScore: 95 },
      ],
    },
  ];

  const scoped = computeStarAndPenAwards(scorers, {
    festivalId: "jashne_rabeeh",
    scopeMode: "zone",
    selectedZones: ["Super"],
    availableZones: customZones,
  });
  assert.equal(scoped.star.winner.name, "Yusuf");
  assert.equal(scoped.scopeLabel, "Super Zone Only");
});
