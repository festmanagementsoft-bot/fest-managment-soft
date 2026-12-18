import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildSquircleDisplacementField,
  computeSnellDisplacementLut,
  encodeRgbaPngDataUrl,
  evaluateBezelHeight,
  getLiquidGlassDisplacementMapDataUrl,
} from "./liquidGlassOptics.ts";

describe("liquidGlassOptics", () => {
  it("evaluates normalized bezel profiles smoothly from outer edge to flat center", () => {
    assert.equal(evaluateBezelHeight(0, "convexSquircle"), 0);
    assert.equal(evaluateBezelHeight(1, "convexSquircle"), 1);
    assert.equal(evaluateBezelHeight(0, "concave"), 1);
    assert.equal(evaluateBezelHeight(1, "concave"), 0);
    assert.equal(evaluateBezelHeight(0, "lip"), 0);
    assert.equal(evaluateBezelHeight(1, "lip"), 0);
    assert.ok(evaluateBezelHeight(0.25, "convexSquircle") > evaluateBezelHeight(0.25, "convexCircle"));
  });

  it("computes Snell displacement LUT with positive outer bezel refraction and zero interior seam", () => {
    const { lut, maxDisplacement } = computeSnellDisplacementLut({
      samples: 64,
      profile: "convexSquircle",
      ior: 1.5,
      thickness: 0.65,
    });
    assert.equal(lut.length, 64);
    assert.ok(maxDisplacement > 0);
    assert.ok(lut[1] > 0.4, "outer bezel bends incoming rays inward");
    assert.equal(lut[lut.length - 1], 0, "flat interior has zero optical distortion");
  });

  it("keeps the flat interior completely neutral (rgb 128,128,128) while refracting rounded edges", () => {
    const size = 64;
    const field = buildSquircleDisplacementField(size, {
      profile: "convexSquircle",
      bezelRatio: 0.2,
      cornerRadiusRatio: 0.2,
    });
    assert.equal(field.length, size * size * 4);

    // Center pixel must have exact zero displacement
    const centerIdx = ((size / 2) * size + size / 2) * 4;
    assert.equal(field[centerIdx], 128);
    assert.equal(field[centerIdx + 1], 128);
    assert.equal(field[centerIdx + 2], 128);
    assert.equal(field[centerIdx + 3], 255);

    // Left bezel pixel must pull rightward (R > 128, G === 128)
    const leftBezelIdx = ((size / 2) * size + 2) * 4;
    assert.ok(field[leftBezelIdx] > 140, `Expected R > 140 on left bezel, got ${field[leftBezelIdx]}`);
    assert.equal(field[leftBezelIdx + 1], 128);

    // Right bezel pixel must pull leftward (R < 128, G === 128)
    const rightBezelIdx = ((size / 2) * size + (size - 3)) * 4;
    assert.ok(field[rightBezelIdx] < 116, `Expected R < 116 on right bezel, got ${field[rightBezelIdx]}`);
    assert.equal(field[rightBezelIdx + 1], 128);
  });

  it("encodes valid PNG data URLs and caches presets deterministically", () => {
    const rgba = buildSquircleDisplacementField(32);
    const dataUrl = encodeRgbaPngDataUrl(32, 32, rgba);
    assert.ok(dataUrl.startsWith("data:image/png;base64,"));

    const raw = Buffer.from(dataUrl.split(",")[1], "base64");
    assert.deepEqual(
      [...raw.subarray(0, 8)],
      [137, 80, 78, 71, 13, 10, 26, 10],
      "must start with standard PNG magic header",
    );

    const a = getLiquidGlassDisplacementMapDataUrl("standard");
    const b = getLiquidGlassDisplacementMapDataUrl("standard");
    const strong = getLiquidGlassDisplacementMapDataUrl("strong");
    assert.equal(a, b);
    assert.notEqual(a, strong);
  });
});
