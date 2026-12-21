import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeA4PrintableHeightPx,
  computeA4PrintableWidthPx,
  computeSafeSlipMaxRows,
  makeCertificateGradientIds,
} from "./pdfLayoutMath.ts";

describe("pdfLayoutMath", () => {
  it("computes exact printable A4 width without right-edge overflow", () => {
    const portrait8 = computeA4PrintableWidthPx("portrait", 8);
    assert.equal(portrait8, 733); // (210 - 16) * (96 / 25.4) = 733.22 -> 733
    assert.ok(portrait8 < 794);

    const portrait4 = computeA4PrintableWidthPx("portrait", 4);
    assert.equal(portrait4, 763); // (210 - 8) * (96 / 25.4) = 763.46 -> 763

    const landscape8 = computeA4PrintableWidthPx("landscape", 8);
    assert.equal(landscape8, 1062); // (297 - 16) * (96 / 25.4) = 1062.04 -> 1062
  });

  it("computes exact printable A4 height for 2x2 cut quadrants", () => {
    const portraitHeight4 = computeA4PrintableHeightPx("portrait", 4);
    assert.equal(portraitHeight4, 1092);
  });

  it("generates distinct SVG gradient IDs for multi-page batch certificates", () => {
    const c0 = makeCertificateGradientIds(0, "r1");
    const c1 = makeCertificateGradientIds(1, "r1");
    assert.notEqual(c0.wave1, c1.wave1);
    assert.notEqual(c0.wave2, c1.wave2);
    assert.notEqual(c0.wave3, c1.wave3);
    assert.equal(c1.wave1, "trWave1_r1_1");
  });

  it("reduces safe 4-up judge slip row capacity when title wraps or venue is shown", () => {
    assert.equal(computeSafeSlipMaxRows("Qira'at", false), 10);
    assert.equal(
      computeSafeSlipMaxRows("Arabic Elocution Senior Championship", true),
      8,
    );
    assert.equal(
      computeSafeSlipMaxRows(
        "Very Long Festival Competition Name That Definitely Wraps To Multiple Lines",
        true,
      ),
      7,
    );
  });
});
