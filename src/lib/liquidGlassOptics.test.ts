import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildRectangularDisplacementField,
  buildSquircleDisplacementField,
  computeFresnelFactor,
  computeInteractiveOpticsVars,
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

  it("keeps wide pill capsules optically flat across interior horizontal reading spans without vertical notch seams", () => {
    const width = 288;
    const height = 48;
    const field = buildRectangularDisplacementField(width, height, {
      profile: "convexSquircle",
      bezelRatio: 0.24,
      cornerRadiusRatio: 0.48,
    });
    assert.equal(field.length, width * height * 4);

    const midY = Math.floor(height / 2);
    // At 15%, 50%, and 85% across the capsule width, the interior centerline must stay flat neutral (128,128,128)
    for (const frac of [0.15, 0.5, 0.85]) {
      const px = Math.floor(width * frac);
      const idx = (midY * width + px) * 4;
      assert.equal(field[idx], 128, `Expected neutral R at x=${px}`);
      assert.equal(field[idx + 1], 128, `Expected neutral G at x=${px}`);
    }

    // Outer left end-cap bezel bends inward horizontally (R > 140)
    const leftCapIdx = (midY * width + 1) * 4;
    assert.ok(field[leftCapIdx] > 140, `Expected outer left cap refraction, got ${field[leftCapIdx]}`);

    // Top horizontal lip above center bends downward vertically (G > 140, R === 128)
    const topLipIdx = (1 * width + Math.floor(width / 2)) * 4;
    assert.equal(field[topLipIdx], 128);
    assert.ok(field[topLipIdx + 1] > 140, `Expected top lip refraction, got ${field[topLipIdx + 1]}`);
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
    const capsule = getLiquidGlassDisplacementMapDataUrl("capsule");
    assert.equal(a, b);
    assert.notEqual(a, strong);
    assert.notEqual(strong, capsule);
  });

  it("computes Schlick Fresnel grazing reflectance and clamped interactive optics CSS variables", () => {
    const normal = computeFresnelFactor(1, 1.5);
    const grazing = computeFresnelFactor(0, 1.5);
    assert.ok(Math.abs(normal - 0.04) < 1e-6);
    assert.equal(grazing, 1);

    const topCenter = computeInteractiveOpticsVars(150, 100, {
      left: 100,
      top: 100,
      width: 100,
      height: 100,
    });
    assert.equal(topCenter.mxPct, "50.0%");
    assert.equal(topCenter.myPct, "0.0%");
    assert.equal(topCenter.angleDeg, "0.0deg");

    const clampedOutside = computeInteractiveOpticsVars(999, -50, {
      left: 100,
      top: 100,
      width: 200,
      height: 100,
    });
    assert.equal(clampedOutside.mxPct, "100.0%");
    assert.equal(clampedOutside.myPct, "0.0%");
  });
});
