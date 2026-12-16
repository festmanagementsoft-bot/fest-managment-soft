import test from "node:test";
import assert from "node:assert/strict";
import {
  buildTearClipPolygons,
  ENTRANCE_TIMING,
  ENTRANCE_TOTAL_MS,
  getEntrancePhase,
  SEAM_FRACTURE_POINTS,
} from "./entranceSequence";

test("SEAM_FRACTURE_POINTS spans top (0) to bottom (100) cleanly around center x=50", () => {
  assert.equal(SEAM_FRACTURE_POINTS[0][1], 0);
  assert.equal(SEAM_FRACTURE_POINTS[SEAM_FRACTURE_POINTS.length - 1][1], 100);
  for (const [x, y] of SEAM_FRACTURE_POINTS) {
    assert.ok(x >= 45 && x <= 55, `x=${x} stays near center seam`);
    assert.ok(y >= 0 && y <= 100, `y=${y} stays within viewport bounds`);
  }
});

test("buildTearClipPolygons produces complementary left/right CSS polygons and SVG seam points", () => {
  const geo = buildTearClipPolygons();
  assert.ok(geo.leftPolygon.startsWith("polygon(0% 0%, 50% 0%"));
  assert.ok(geo.leftPolygon.endsWith("0% 100%)"));
  assert.ok(geo.rightPolygon.startsWith("polygon(100% 0%, 100% 100%"));
  assert.ok(geo.rightPolygon.endsWith("50% 0%)"));
  assert.ok(geo.svgPolylinePoints.startsWith("50,0 "));
  assert.ok(geo.svgPolylinePoints.endsWith(" 50,100"));
});

test("getEntrancePhase transitions assemble -> tear -> done and respects reduced motion", () => {
  assert.ok(ENTRANCE_TIMING.assembleMs >= 3600);
  assert.ok(ENTRANCE_TIMING.tearMs >= 950);
  assert.equal(getEntrancePhase(0), "assemble");
  assert.equal(getEntrancePhase(ENTRANCE_TIMING.assembleMs - 1), "assemble");
  assert.equal(getEntrancePhase(ENTRANCE_TIMING.assembleMs), "tear");
  assert.equal(getEntrancePhase(ENTRANCE_TOTAL_MS - 1), "tear");
  assert.equal(getEntrancePhase(ENTRANCE_TOTAL_MS), "done");
  assert.equal(getEntrancePhase(100, true), "done");
});
