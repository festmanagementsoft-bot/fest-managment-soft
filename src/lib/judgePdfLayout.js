/**
 * Pure 4-Up A4 Cuttable Judge Mark Entry Layout Engine.
 *
 * Geometry contract:
 *  - Each A4 Portrait sheet is partitioned into a strict 2x2 grid (4 equal pieces/slips)
 *    separated by full-span horizontal and vertical dashed cutting lines.
 *  - Each sheet introduces up to 2 different programs:
 *      Row 1 (Top):    [Program A — Judge 1]  |  [Program A — Judge 2]
 *      Row 2 (Bottom): [Program B — Judge 1]  |  [Program B — Judge 2]
 *    Cutting along the center lines yields 4 physical slips: 2 Judge slips per program.
 *  - Programs whose participant list exceeds `maxRowsPerSlip` automatically split into
 *    sequential continuation blocks (Part 1/N, Part 2/N) so no table overflows its quadrant.
 */

import { computeSafeSlipMaxRows } from "./pdfLayoutMath.ts";

export const DEFAULT_MAX_ROWS_PER_SLIP = 10;
export const JUDGES_PER_PROGRAM = 2;

/**
 * Splits a program's sorted registrations into chunked Judge Slip blocks
 * so dense programs (e.g., unlimited Jashne Rabeeh events) never clip past the cut line.
 */
export function buildProgramSlipChunks(
  program,
  registrations = [],
  { maxRowsPerSlip = DEFAULT_MAX_ROWS_PER_SLIP } = {},
) {
  const safeMaxRows = Math.max(4, Math.min(20, Number(maxRowsPerSlip) || DEFAULT_MAX_ROWS_PER_SLIP));
  const progRegs = (Array.isArray(registrations) ? registrations : [])
    .filter((r) => r.programId === program?.id)
    .sort((a, b) =>
      String(a.codeLetter || "").localeCompare(String(b.codeLetter || ""), undefined, {
        numeric: true,
      }),
    );

  const safeMaxMarks = Math.max(
    1,
    Math.min(100, Number(program?.maxMarks ?? 100)),
  );
  const baseProgramMeta = {
    id: program?.id || "",
    code: program?.code || "",
    name: program?.name || "Competition Program",
    categoryName: program?.categoryName || "General",
    stageZone:
      program?.stageZone ||
      (program?.isStageItem === false ? "Off Stage" : "Stage"),
    stageName: program?.stageName || "",
    type: program?.type || "individual",
    gender: program?.gender || "Mixed",
    maxMarks: safeMaxMarks,
  };

  if (progRegs.length <= safeMaxRows) {
    return [
      {
        program: baseProgramMeta,
        entries: progRegs,
        totalEntries: progRegs.length,
        partIndex: 1,
        totalParts: 1,
        startSerial: 1,
      },
    ];
  }

  const totalParts = Math.ceil(progRegs.length / safeMaxRows);
  const chunks = [];
  for (let i = 0; i < totalParts; i += 1) {
    const slice = progRegs.slice(i * safeMaxRows, (i + 1) * safeMaxRows);
    chunks.push({
      program: baseProgramMeta,
      entries: slice,
      totalEntries: progRegs.length,
      partIndex: i + 1,
      totalParts,
      startSerial: i * safeMaxRows + 1,
    });
  }
  return chunks;
}

/**
 * Builds A4 pages where each page holds 4 cuttable quadrants:
 *   Top-Left:     Program Block A — Judge 1
 *   Top-Right:    Program Block A — Judge 2
 *   Bottom-Left:  Program Block B — Judge 1 (or Spare Cuttable Reserve if odd count)
 *   Bottom-Right: Program Block B — Judge 2 (or Spare Cuttable Reserve if odd count)
 */
export function buildFourUpJudgeSheets(
  programs = [],
  registrations = [],
  options = {},
) {
  const {
    maxRowsPerSlip = null,
    blindMode = false,
    judgesPerProgram = JUDGES_PER_PROGRAM,
    includeEmptyPrograms = true,
  } = options || {};

  const safeJudges = Math.max(1, Math.min(2, Number(judgesPerProgram) || 2));
  const programList = Array.isArray(programs) ? programs.filter(Boolean) : [];

  const blocks = [];
  programList.forEach((prog) => {
    const resolvedMaxRows =
      maxRowsPerSlip != null
        ? Number(maxRowsPerSlip)
        : computeSafeSlipMaxRows(prog?.name || "", Boolean(prog?.stageName));
    const chunks = buildProgramSlipChunks(prog, registrations, {
      maxRowsPerSlip: resolvedMaxRows,
    });
    chunks.forEach((chunk) => {
      if (!includeEmptyPrograms && chunk.totalEntries === 0) return;
      blocks.push(chunk);
    });
  });

  const pages = [];
  for (let i = 0; i < blocks.length; i += 2) {
    const topBlock = blocks[i];
    const bottomBlock = blocks[i + 1] || null;

    const createJudgeSlips = (block, rowLabel) => {
      if (!block) {
        return Array.from({ length: safeJudges }, (_, jIdx) => ({
          emptySlot: true,
          judgeNumber: jIdx + 1,
          rowLabel,
          blindMode,
          program: null,
          entries: [],
          totalEntries: 0,
          partIndex: 1,
          totalParts: 1,
          startSerial: 1,
        }));
      }
      return Array.from({ length: safeJudges }, (_, jIdx) => ({
        emptySlot: false,
        judgeNumber: jIdx + 1,
        rowLabel,
        blindMode,
        ...block,
      }));
    };

    const topSlips = createJudgeSlips(topBlock, "top");
    const bottomSlips = createJudgeSlips(bottomBlock, "bottom");

    pages.push({
      pageNumber: pages.length + 1,
      topProgram: topBlock?.program || null,
      bottomProgram: bottomBlock?.program || null,
      distinctProgramsOnPage: bottomBlock
        ? bottomBlock.program.id === topBlock.program.id
          ? 1
          : 2
        : 1,
      slipsPerPage: 4,
      slips: [topSlips[0], topSlips[1], bottomSlips[0], bottomSlips[1]],
    });
  }

  return pages;
}

/**
 * Formats an individual slip row according to Blind Code vs Standard Chest mode.
 */
export function formatJudgeSlipRow(reg, serialIndex, { blindMode = false } = {}) {
  const codeLetter =
    String(reg?.codeLetter || "").trim() || `C-${serialIndex}`;
  const chestList = Array.isArray(reg?.chestNumbers)
    ? reg.chestNumbers.filter(Boolean).join(", ")
    : "";
  return {
    serial: serialIndex,
    codeLetter,
    chestDisplay: blindMode ? "BLIND" : chestList || "—",
    blindMode,
  };
}
