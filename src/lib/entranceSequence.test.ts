import test from "node:test";
import assert from "node:assert/strict";
import {
  ADMIN_LOGIN_PATH,
  buildTearClipPolygons,
  computeRemainingAssembleMs,
  ENTRANCE_TIMING,
  ENTRANCE_TOTAL_MS,
  getEntrancePhase,
  isAdminLoginRoute,
  normalizeAdminLoginLoadingMode,
  normalizeLoadingEffectConfig,
  SEAM_FRACTURE_POINTS,
  shouldShowLoadingEffect,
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

test("normalizeLoadingEffectConfig clamps blurPx and assembleMs safely", () => {
  const defaults = normalizeLoadingEffectConfig({});
  assert.equal(defaults.blurPx, 42);

  const cfg = normalizeLoadingEffectConfig({
    loadingEffectEnabled: false,
    loadingEffectOnAdminLogin: false,
    loadingEffectBlur: 99,
    loadingEffectDurationMs: 250,
  });
  assert.equal(cfg.enabled, false);
  assert.equal(cfg.showOnAdminLogin, false);
  assert.equal(cfg.blurPx, 64);
  assert.equal(cfg.assembleMs, 1000);
});

test("shouldShowLoadingEffect respects admin login override, global settings, and reducedMotion", () => {
  assert.equal(isAdminLoginRoute(ADMIN_LOGIN_PATH), true);
  assert.equal(isAdminLoginRoute("/results"), false);
  assert.equal(normalizeAdminLoginLoadingMode("unknown"), "auto");

  // Public route follows global enabled flag
  assert.equal(
    shouldShowLoadingEffect({
      pathname: "/",
      config: { enabled: false, showOnAdminLogin: true },
    }),
    false,
  );
  assert.equal(
    shouldShowLoadingEffect({
      pathname: "/",
      search: "?nointro=1",
      config: { enabled: true },
    }),
    false,
  );

  // Admin login route follows showOnAdminLogin in auto mode, or explicit on/off override
  assert.equal(
    shouldShowLoadingEffect({
      pathname: ADMIN_LOGIN_PATH,
      config: { enabled: true, showOnAdminLogin: false },
      localAdminLoginMode: "auto",
    }),
    false,
  );
  assert.equal(
    shouldShowLoadingEffect({
      pathname: ADMIN_LOGIN_PATH,
      config: { enabled: false, showOnAdminLogin: false },
      localAdminLoginMode: "on",
    }),
    true,
  );
  assert.equal(
    shouldShowLoadingEffect({
      pathname: ADMIN_LOGIN_PATH,
      config: { enabled: true, showOnAdminLogin: true },
      localAdminLoginMode: "off",
    }),
    false,
  );
  assert.equal(
    shouldShowLoadingEffect({
      pathname: ADMIN_LOGIN_PATH,
      reducedMotion: true,
      localAdminLoginMode: "on",
    }),
    false,
  );
});

test("computeRemainingAssembleMs subtracts elapsed time safely without resetting wait duration", () => {
  assert.equal(computeRemainingAssembleMs(3600, 900), 2700);
  assert.equal(computeRemainingAssembleMs(2000, 2500), 0);
  assert.equal(computeRemainingAssembleMs(250, -100), 1000);
});
