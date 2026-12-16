import test from "node:test";
import assert from "node:assert/strict";
import {
  compareClassNames,
  computeAlignedChestNumber,
  getCategoryZoneCode,
  getZoneSeriesBaseFromZoneType,
  buildAutoAlignedChestUpdates,
  sortCategoriesZoneFirst,
  sortStudentsZoneClassOrder,
} from "./chestEngine.js";

test("Zone series base maps Zero->100, Ground->200, Mid->300, High->400", () => {
  assert.equal(getZoneSeriesBaseFromZoneType("Zero"), 100);
  assert.equal(getZoneSeriesBaseFromZoneType("Ground"), 200);
  assert.equal(getZoneSeriesBaseFromZoneType("Mid"), 300);
  assert.equal(getZoneSeriesBaseFromZoneType("High"), 400);
});

test("compareClassNames sorts Class 1..12 numerically", () => {
  const classes = ["Class 10", "Class 2", "Class 1", "Class 12"];
  assert.deepEqual([...classes].sort(compareClassNames), [
    "Class 1",
    "Class 2",
    "Class 10",
    "Class 12",
  ]);
});

test("planChestNumberAlignment orders students Zero->Ground->Mid->High and Class 1..12", () => {
  const cats = [
    { id: "c_high", name: "High", zoneType: "High" },
    { id: "c_zero", name: "Zero", zoneType: "Zero" },
    { id: "c_mid", name: "Mid", zoneType: "Mid" },
  ];
  const sortedCats = sortCategoriesZoneFirst(cats);
  assert.deepEqual(
    sortedCats.map((c) => c.zoneType),
    ["Zero", "Mid", "High"],
  );

  const students = [
    { id: "s1", name: "Salman", categoryId: "c_high", className: "Class 10", chestNo: "499" },
    { id: "s2", name: "Zayd", categoryId: "c_zero", className: "Class 1", chestNo: "900" },
    { id: "s3", name: "Ameen", categoryId: "c_high", className: "Class 9", chestNo: "400" },
  ];
  const ordered = sortStudentsZoneClassOrder(students, cats);
  assert.deepEqual(
    ordered.map((s) => s.id),
    ["s2", "s3", "s1"],
  );

  const updates = buildAutoAlignedChestUpdates(students, cats);
  const byId = new Map(updates.map((u) => [u.id, u.chestNo]));
  assert.equal(byId.get("s2"), "101");
  assert.equal(byId.get("s3"), "401");
  assert.equal(byId.get("s1"), "402");
});

test("computeAlignedChestNumber avoids duplicate chest numbers when gaps exist", () => {
  const cats = [{ id: "c_high", name: "High", zoneType: "High" }];
  const students = [
    { id: "s1", categoryId: "c_high", chestNo: "401" },
    { id: "s2", categoryId: "c_high", chestNo: "403" },
  ];
  assert.equal(
    computeAlignedChestNumber({ categoryId: "c_high", students, categories: cats }),
    "404",
  );
});

test("Custom zones support dynamic 5-zone chest series, sorting, and zone codes", () => {
  const customZones = ["Kids", "Junior", "Senior", "Super", "Masters"];
  assert.equal(getZoneSeriesBaseFromZoneType("Kids", customZones), 100);
  assert.equal(getZoneSeriesBaseFromZoneType("Masters", customZones), 500);
  assert.equal(getCategoryZoneCode("Masters"), "MASTER");
  assert.equal(getCategoryZoneCode("Super-A"), "SUPERA");

  const cats = [
    { id: "c_masters", name: "Masters Cat", zoneType: "Masters" },
    { id: "c_kids", name: "Kids Cat", zoneType: "Kids" },
    { id: "c_senior", name: "Senior Cat", zoneType: "Senior" },
  ];
  const sortedCats = sortCategoriesZoneFirst(cats, customZones);
  assert.deepEqual(
    sortedCats.map((c) => c.zoneType),
    ["Kids", "Senior", "Masters"],
  );

  const students = [
    { id: "s1", name: "Tariq", categoryId: "c_masters", className: "Class 12", chestNo: "" },
    { id: "s2", name: "Nabil", categoryId: "c_kids", className: "Class 1", chestNo: "" },
  ];
  const updates = buildAutoAlignedChestUpdates(students, cats, customZones);
  const byId = new Map(updates.map((u) => [u.id, u.chestNo]));
  assert.equal(byId.get("s2"), "101");
  assert.equal(byId.get("s1"), "501");

  const nextMastersChest = computeAlignedChestNumber({
    categoryId: "c_masters",
    students: [{ id: "s1", categoryId: "c_masters", chestNo: "501" }],
    categories: cats,
    zonesList: customZones,
  });
  assert.equal(nextMastersChest, "502");
});
