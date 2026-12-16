import test from "node:test";
import assert from "node:assert/strict";
import {
  generateShuffledCodeLetters,
  getEligibleStudentsForProgram,
  getNextAvailableCodeLetter,
  indexToCodeLetter,
  normalizeProgramMaxParticipantsPerTeam,
  resolveStudentZone,
  resolveTeamEntryCap,
  validateTeamRegistration,
} from "./registrationRules.js";

const CATS_MAP = new Map([
  ["cat_high", { id: "cat_high", name: "High", zoneType: "High" }],
  ["cat_mid", { id: "cat_mid", name: "Mid", zoneType: "Mid" }],
  ["cat_ground", { id: "cat_ground", name: "Ground", zoneType: "Ground" }],
]);

const SAMPLE_STUDENTS = [
  { id: "s1", name: "Ameen", chestNo: "401", teamId: "t1", categoryId: "cat_high", gender: "Boys" },
  { id: "s2", name: "Bilal", chestNo: "402", teamId: "t1", categoryId: "cat_high", gender: "Boys" },
  { id: "s3", name: "Zayd", chestNo: "403", teamId: "t1", categoryId: "cat_high", gender: "Boys" },
  { id: "s4", name: "Ayisha", chestNo: "404", teamId: "t1", categoryId: "cat_high", gender: "Girls" },
  { id: "s5", name: "Salman", chestNo: "405", teamId: "t2", categoryId: "cat_high", gender: "Boys" },
  { id: "s6", name: "Ibrahim", chestNo: "301", teamId: "t1", categoryId: "cat_mid", gender: "Boys" },
];

test("Prathibothsava enforces strict 1 entry per team regardless of stored value", () => {
  const staleProg = { id: "p1", name: "Elocution", maxParticipantsPerTeam: 10 };
  const cap = resolveTeamEntryCap(staleProg, "prathibothsava");
  assert.equal(cap.cap, 1);
  assert.equal(cap.unlimited, false);
  assert.equal(cap.locked, true);
  assert.equal(normalizeProgramMaxParticipantsPerTeam(25, "prathibothsava"), 1);
});

test("Jashne Rabeeh defaults to unlimited (0 / Infinity) per team per program", () => {
  const defaultProg = { id: "p2", name: "Qiraat", maxParticipantsPerTeam: 0 };
  const cap = resolveTeamEntryCap(defaultProg, "jashne_rabeeh");
  assert.equal(cap.unlimited, true);
  assert.equal(cap.cap, Infinity);
  assert.equal(cap.locked, false);
  assert.equal(cap.shortLabel, "Unlimited");
  assert.equal(normalizeProgramMaxParticipantsPerTeam(0, "jashne_rabeeh"), 0);
  assert.equal(normalizeProgramMaxParticipantsPerTeam(undefined, "jashne_rabeeh"), 0);
});

test("Prathibothsava blocks second entry from same team, allows other team", () => {
  const prog = {
    id: "p_pr",
    name: "Speech",
    type: "individual",
    categoryId: "cat_high",
    gender: "Boys",
    maxParticipantsPerTeam: 10, // stale value should still lock to 1
  };
  const existing = [{ id: "r1", programId: "p_pr", teamId: "t1", studentIds: ["s1"] }];

  const blocked = validateTeamRegistration({
    festivalId: "prathibothsava",
    program: prog,
    existingRegistrations: existing,
    teamId: "t1",
    selectedStudentIds: ["s2"],
    students: SAMPLE_STUDENTS,
    categoriesMap: CATS_MAP,
  });
  assert.equal(blocked.ok, false);
  assert.match(blocked.errors[0], /only register 1 entry per program/i);

  const allowedOtherTeam = validateTeamRegistration({
    festivalId: "prathibothsava",
    program: prog,
    existingRegistrations: existing,
    teamId: "t2",
    selectedStudentIds: ["s5"],
    students: SAMPLE_STUDENTS,
    categoriesMap: CATS_MAP,
  });
  assert.equal(allowedOtherTeam.ok, true);
});

test("Jashne Rabeeh allows unlimited entries from the same team (single or batch)", () => {
  const prog = {
    id: "p_jr",
    name: "Madh Song",
    type: "individual",
    categoryId: "cat_high",
    gender: "Mixed",
    maxParticipantsPerTeam: 0,
  };
  const existing = [{ id: "r1", programId: "p_jr", teamId: "t1", studentIds: ["s1"] }];

  const batchResult = validateTeamRegistration({
    festivalId: "jashne_rabeeh",
    program: prog,
    existingRegistrations: existing,
    teamId: "t1",
    selectedStudentIds: ["s2", "s3", "s4"],
    students: SAMPLE_STUDENTS,
    categoriesMap: CATS_MAP,
    batchIndividualEntries: true,
  });
  assert.equal(batchResult.ok, true);
  assert.equal(batchResult.incomingEntryCount, 3);
  assert.equal(batchResult.capInfo.unlimited, true);
});

test("Duplicate student registration in the same program is rejected", () => {
  const prog = {
    id: "p_jr",
    name: "Madh Song",
    type: "individual",
    categoryId: "cat_high",
    gender: "Mixed",
    maxParticipantsPerTeam: 0,
  };
  const existing = [{ id: "r1", programId: "p_jr", teamId: "t1", studentIds: ["s1"] }];

  const dup = validateTeamRegistration({
    festivalId: "jashne_rabeeh",
    program: prog,
    existingRegistrations: existing,
    teamId: "t1",
    selectedStudentIds: ["s1"],
    students: SAMPLE_STUDENTS,
    categoriesMap: CATS_MAP,
  });
  assert.equal(dup.ok, false);
  assert.match(dup.errors[0], /Already registered/i);
});

test("Bijective base-26 code letters handle > 26 entries without collisions", () => {
  assert.equal(indexToCodeLetter(0), "A");
  assert.equal(indexToCodeLetter(25), "Z");
  assert.equal(indexToCodeLetter(26), "AA");
  assert.equal(indexToCodeLetter(27), "AB");

  const existing = Array.from({ length: 26 }, (_, i) => ({
    codeLetter: indexToCodeLetter(i),
  }));
  assert.equal(getNextAvailableCodeLetter(existing), "AA");

  const shuffled = generateShuffledCodeLetters(32, () => 0.42);
  assert.equal(shuffled.length, 32);
  assert.equal(new Set(shuffled).size, 32);
});

test("Eligible students respect Boys-only Prathibothsava & General eligibleZones", () => {
  const prEligible = getEligibleStudentsForProgram({
    festivalId: "prathibothsava",
    program: { id: "p_gen", type: "general", categoryId: "general", eligibleZones: ["High"], gender: "Mixed" },
    students: SAMPLE_STUDENTS,
    categoriesMap: CATS_MAP,
    teamId: "t1",
    existingRegistrations: [{ programId: "p_gen", studentIds: ["s1"] }],
  });
  // s4 (Girls) excluded, s6 (Mid) excluded; s1/s2/s3 kept with s1 marked alreadyEnrolled
  assert.deepEqual(
    prEligible.map((s) => [s.id, s.alreadyEnrolled]),
    [
      ["s1", true],
      ["s2", false],
      ["s3", false],
    ],
  );
});

test("resolveStudentZone & getEligibleStudentsForProgram support custom zone names", () => {
  const customCats = new Map([
    ["cat_super", { id: "cat_super", name: "Super Boys", zoneType: "Super" }],
    ["cat_sub", { id: "cat_sub", name: "Sub Junior", zoneType: "Sub Junior" }],
  ]);
  assert.equal(resolveStudentZone(customCats.get("cat_super")), "Super");
  assert.equal(resolveStudentZone(customCats.get("cat_sub")), "Sub Junior");

  const customStudents = [
    { id: "c1", name: "Tariq", chestNo: "501", teamId: "t1", categoryId: "cat_super", gender: "Boys" },
    { id: "c2", name: "Rizwan", chestNo: "101", teamId: "t1", categoryId: "cat_sub", gender: "Boys" },
  ];
  const eligible = getEligibleStudentsForProgram({
    festivalId: "jashne_rabeeh",
    program: { id: "p_cust", type: "general", categoryId: "general", eligibleZones: ["Super"], gender: "Mixed" },
    students: customStudents,
    categoriesMap: customCats,
    teamId: "t1",
    existingRegistrations: [],
  });
  assert.deepEqual(
    eligible.map((s) => s.id),
    ["c1"],
  );
});
