import test from "node:test";
import assert from "node:assert/strict";
import {
  buildFourUpJudgeSheets,
  buildProgramSlipChunks,
  formatJudgeSlipRow,
} from "./judgePdfLayout.js";

test("buildFourUpJudgeSheets pairs 2 programs per A4 page with 2 judge slips each (4 pieces total)", () => {
  const programs = [
    { id: "p1", code: "PR-01", name: "Elocution", maxMarks: 100, categoryName: "High", stageZone: "Stage" },
    { id: "p2", code: "PR-02", name: "Essay Writing", maxMarks: 50, categoryName: "Mid", stageZone: "Off Stage" },
  ];
  const registrations = [
    { id: "r1", programId: "p1", codeLetter: "A", chestNumbers: ["401"] },
    { id: "r2", programId: "p1", codeLetter: "B", chestNumbers: ["402"] },
    { id: "r3", programId: "p2", codeLetter: "A", chestNumbers: ["301"] },
  ];

  const pages = buildFourUpJudgeSheets(programs, registrations, { blindMode: false });
  assert.equal(pages.length, 1);
  assert.equal(pages[0].slips.length, 4);
  assert.equal(pages[0].distinctProgramsOnPage, 2);

  // Row 1: Program 1 Judge 1 & Judge 2
  assert.equal(pages[0].slips[0].program.code, "PR-01");
  assert.equal(pages[0].slips[0].judgeNumber, 1);
  assert.equal(pages[0].slips[0].entries.length, 2);
  assert.equal(pages[0].slips[1].program.code, "PR-01");
  assert.equal(pages[0].slips[1].judgeNumber, 2);

  // Row 2: Program 2 Judge 1 & Judge 2
  assert.equal(pages[0].slips[2].program.code, "PR-02");
  assert.equal(pages[0].slips[2].judgeNumber, 1);
  assert.equal(pages[0].slips[2].program.maxMarks, 50);
  assert.equal(pages[0].slips[3].program.code, "PR-02");
  assert.equal(pages[0].slips[3].judgeNumber, 2);
});

test("Odd number of programs yields clean reserve bottom slots so 4-piece cut geometry stays intact", () => {
  const programs = [
    { id: "p1", code: "JR-01", name: "Qiraat" },
    { id: "p2", code: "JR-02", name: "Naat" },
    { id: "p3", code: "JR-03", name: "Quiz" },
  ];
  const pages = buildFourUpJudgeSheets(programs, []);
  assert.equal(pages.length, 2);
  assert.equal(pages[1].slips[0].emptySlot, false);
  assert.equal(pages[1].slips[0].program.code, "JR-03");
  assert.equal(pages[1].slips[1].emptySlot, false);
  assert.equal(pages[1].slips[2].emptySlot, true);
  assert.equal(pages[1].slips[3].emptySlot, true);
});

test("Programs exceeding maxRowsPerSlip split into continuation chunks without clipping", () => {
  const prog = { id: "p_big", code: "JR-10", name: "Open Speech", maxMarks: 100 };
  const regs = Array.from({ length: 15 }, (_, idx) => ({
    id: `r_${idx}`,
    programId: "p_big",
    codeLetter: String.fromCharCode(65 + idx),
    chestNumbers: [String(201 + idx)],
  }));

  const chunks = buildProgramSlipChunks(prog, regs, { maxRowsPerSlip: 12 });
  assert.equal(chunks.length, 2);
  assert.equal(chunks[0].entries.length, 12);
  assert.equal(chunks[0].partIndex, 1);
  assert.equal(chunks[0].totalParts, 2);
  assert.equal(chunks[0].startSerial, 1);

  assert.equal(chunks[1].entries.length, 3);
  assert.equal(chunks[1].partIndex, 2);
  assert.equal(chunks[1].startSerial, 13);
});

test("formatJudgeSlipRow hides chest numbers in blindMode", () => {
  const reg = { codeLetter: "C", chestNumbers: ["405", "406"] };
  assert.deepEqual(formatJudgeSlipRow(reg, 3, { blindMode: false }), {
    serial: 3,
    codeLetter: "C",
    chestDisplay: "405, 406",
    blindMode: false,
  });
  assert.deepEqual(formatJudgeSlipRow(reg, 3, { blindMode: true }), {
    serial: 3,
    codeLetter: "C",
    chestDisplay: "BLIND",
    blindMode: true,
  });
});
