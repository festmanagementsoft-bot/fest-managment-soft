import test from "node:test";
import assert from "node:assert/strict";
import {
  filterQuickJumpItems,
  getVisibleAdminNavItems,
  PUBLIC_SHORTCUT_ITEM,
} from "./adminNavigation";

test("getVisibleAdminNavItems hides super-admin routes for standard admins and exposes /admin/guide", () => {
  const standard = getVisibleAdminNavItems(false);
  const superAdmin = getVisibleAdminNavItems(true);

  assert.equal(standard.some((i) => i.to === "/admin/access"), false);
  assert.equal(superAdmin.some((i) => i.to === "/admin/access"), true);
  assert.equal(standard.some((i) => i.to === "/admin/guide"), true);
});

test("filterQuickJumpItems matches guide, marks, zones, and keywords", () => {
  const all = [...getVisibleAdminNavItems(true), PUBLIC_SHORTCUT_ITEM];

  assert.equal(filterQuickJumpItems(all, "").length, all.length);
  const markMatches = filterQuickJumpItems(all, "marks");
  assert.ok(markMatches.some((i) => i.to === "/admin/mark-entry"));

  const zoneMatches = filterQuickJumpItems(all, "zones");
  assert.ok(zoneMatches.some((i) => i.to === "/admin/teams"));

  const guideMatches = filterQuickJumpItems(all, "guide");
  assert.ok(guideMatches.some((i) => i.to === "/admin/guide"));

  assert.equal(filterQuickJumpItems(all, "nonexistent-route-xyz").length, 0);
});
