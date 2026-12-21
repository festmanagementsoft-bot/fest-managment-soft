import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildSequentialProgramNumberUpdates,
  extractProgramNumber,
  formatProgramNumber,
  getNextProgramNumber,
  normalizeProgramNumberInput,
  sortProgramsByNumber,
} from "./programNumbering.ts";

describe("programNumbering", () => {
  it("extracts numeric program numbers from plain numbers, hashes, and legacy prefixed codes", () => {
    assert.equal(extractProgramNumber("101"), 101);
    assert.equal(extractProgramNumber("#105"), 105);
    assert.equal(extractProgramNumber("P-01"), 1);
    assert.equal(extractProgramNumber("JR-03"), 3);
    assert.equal(extractProgramNumber(""), null);
    assert.equal(extractProgramNumber("abc"), null);
  });

  it("normalizes user input to digits only", () => {
    assert.equal(normalizeProgramNumberInput("P-01"), "1");
    assert.equal(normalizeProgramNumberInput("#104"), "104");
    assert.equal(normalizeProgramNumberInput("002"), "2");
    assert.equal(normalizeProgramNumberInput("abc"), "");
    assert.equal(normalizeProgramNumberInput("0"), "");
  });

  it("formats program numbers cleanly like melad-software (#101)", () => {
    assert.equal(formatProgramNumber("101"), "#101");
    assert.equal(formatProgramNumber("#102"), "#102");
    assert.equal(formatProgramNumber("P-01"), "#1");
    assert.equal(formatProgramNumber("JR-02"), "#2");
    assert.equal(formatProgramNumber({ code: "107" }), "#107");
    assert.equal(formatProgramNumber({ programCode: "108" }), "#108");
    assert.equal(formatProgramNumber(""), "");
  });

  it("sorts programs numerically instead of lexicographically", () => {
    const sorted = sortProgramsByNumber([
      { id: "c", code: "110", name: "Quiz" },
      { id: "a", code: "101", name: "Qiraat" },
      { id: "b", code: "102", name: "Speech" },
      { id: "d", code: "9", name: "Story" },
    ]);
    assert.deepEqual(
      sorted.map((p) => p.id),
      ["d", "a", "b", "c"],
    );
  });

  it("computes the next sequential number starting at 101", () => {
    assert.equal(getNextProgramNumber([]), "101");
    assert.equal(getNextProgramNumber([], 201), "201");
    assert.equal(
      getNextProgramNumber([
        { id: "1", code: "101" },
        { id: "2", code: "104" },
      ]),
      "105",
    );
    assert.equal(
      getNextProgramNumber([{ id: "1", code: "P-03" }], 101),
      "101",
    );
  });

  it("builds minimal sequential renumber updates across programs", () => {
    const updates = buildSequentialProgramNumberUpdates(
      [
        { id: "b", code: "P-02", name: "Speech" },
        { id: "a", code: "P-01", name: "Qiraat" },
        { id: "c", code: "103", name: "Quiz" },
      ],
      101,
    );
    assert.deepEqual(updates, [
      { id: "a", code: "101" },
      { id: "b", code: "102" },
    ]);
  });
});
