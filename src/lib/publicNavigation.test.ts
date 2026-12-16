import test from "node:test";
import assert from "node:assert/strict";
import {
  getPublicRouteIndex,
  getSwipeDirection,
  PUBLIC_NAV_ROUTES,
  resolveSwipeTarget,
} from "./publicNavigation";

test("PUBLIC_NAV_ROUTES lists Overview, Results, Schedule, and Notices in order", () => {
  assert.deepEqual(
    PUBLIC_NAV_ROUTES.map((r) => r.to),
    ["/", "/results", "/schedule", "/announcements"],
  );
});

test("getPublicRouteIndex normalizes trailing slashes and unknown paths", () => {
  assert.equal(getPublicRouteIndex("/"), 0);
  assert.equal(getPublicRouteIndex("/results/"), 1);
  assert.equal(getPublicRouteIndex("/schedule"), 2);
  assert.equal(getPublicRouteIndex("/announcements"), 3);
  assert.equal(getPublicRouteIndex("/admin"), -1);
});

test("getSwipeDirection detects forward and backward page transitions", () => {
  assert.equal(getSwipeDirection("/", "/results"), 1);
  assert.equal(getSwipeDirection("/results", "/announcements"), 1);
  assert.equal(getSwipeDirection("/schedule", "/"), -1);
  assert.equal(getSwipeDirection("/results", "/results"), 0);
});

test("resolveSwipeTarget advances on leftward swipe and retreats on rightward swipe", () => {
  assert.deepEqual(
    resolveSwipeTarget({
      currentPath: "/",
      deltaX: -90,
      deltaY: 12,
      durationMs: 320,
    }),
    { targetPath: "/results", direction: 1 },
  );

  assert.deepEqual(
    resolveSwipeTarget({
      currentPath: "/results",
      deltaX: 85,
      deltaY: -10,
      durationMs: 300,
    }),
    { targetPath: "/", direction: -1 },
  );
});

test("resolveSwipeTarget supports quick horizontal flicks and ignores vertical scrolls or boundary swipes", () => {
  assert.deepEqual(
    resolveSwipeTarget({
      currentPath: "/schedule",
      deltaX: -38,
      deltaY: 6,
      durationMs: 160,
    }),
    { targetPath: "/announcements", direction: 1 },
  );

  // Vertical scroll dominates -> null
  assert.equal(
    resolveSwipeTarget({
      currentPath: "/results",
      deltaX: -70,
      deltaY: 80,
      durationMs: 200,
    }),
    null,
  );

  // Out of bounds at first/last tab -> null
  assert.equal(
    resolveSwipeTarget({
      currentPath: "/",
      deltaX: 110,
      deltaY: 4,
      durationMs: 250,
    }),
    null,
  );
  assert.equal(
    resolveSwipeTarget({
      currentPath: "/announcements",
      deltaX: -110,
      deltaY: 4,
      durationMs: 250,
    }),
    null,
  );
});
