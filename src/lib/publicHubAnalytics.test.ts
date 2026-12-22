import test from "node:test";
import assert from "node:assert/strict";
import {
  buildLiveDisplaySlides,
  computeCategoryStandings,
  filterCascadingHubResults,
  formatRelativeResultTime,
  normalizeHubCategoryName,
  normalizeHubGender,
} from "./publicHubAnalytics";

const SAMPLE_TEAMS = [
  { id: "t1", name: "Al-Fajr", color: "#4F46E5", bonusPoints: 0, deductionPoints: 0 },
  { id: "t2", name: "An-Noor", color: "#059669", bonusPoints: 0, deductionPoints: 0 },
];

const SAMPLE_CATEGORIES = [
  { id: "c1", name: "Sub Junior", sortOrder: 1 },
  { id: "c2", name: "Junior", sortOrder: 2 },
];

const SAMPLE_RESULTS = [
  {
    id: "r1",
    programCode: "101",
    programName: "Qira'at Recitation",
    categoryId: "c1",
    categoryName: "Sub Junior",
    gender: "Boys",
    winners: [
      { rank: 1, teamId: "t1", teamName: "Al-Fajr", participantName: "Ameen", chestNo: "101", points: 10 },
      { rank: 2, teamId: "t2", teamName: "An-Noor", participantName: "Bilal", chestNo: "201", points: 7 },
    ],
  },
  {
    id: "r2",
    programCode: "102",
    programName: "Arabic Essay",
    categoryId: "c2",
    categoryName: "Junior",
    gender: "Girls",
    winners: [
      { rank: 1, teamId: "t2", teamName: "An-Noor", participantName: "Fathima", chestNo: "202", points: 10 },
    ],
  },
];

test("normalizeHubCategoryName and normalizeHubGender format values cleanly", () => {
  assert.equal(normalizeHubCategoryName("sub_junior"), "Sub Junior");
  assert.equal(normalizeHubCategoryName(""), "General");
  assert.equal(normalizeHubGender("female"), "Girls");
  assert.equal(normalizeHubGender("boy"), "Boys");
  assert.equal(normalizeHubGender("open"), "Mixed");
});

test("computeCategoryStandings ranks teams per category with percentage progress", () => {
  const standings = computeCategoryStandings(SAMPLE_TEAMS, SAMPLE_RESULTS, SAMPLE_CATEGORIES);
  assert.equal(standings.length, 2);
  assert.equal(standings[0].categoryName, "Sub Junior");
  assert.equal(standings[0].teams[0].name, "Al-Fajr");
  assert.equal(standings[0].teams[0].totalPoints, 10);
  assert.equal(standings[0].teams[0].pct, 100);
  assert.equal(standings[0].teams[1].pct, 70);

  assert.equal(standings[1].categoryName, "Junior");
  assert.equal(standings[1].teams[0].name, "An-Noor");
  assert.equal(standings[1].teams[0].totalPoints, 10);
});

test("filterCascadingHubResults cascades category, gender, program, and search query", () => {
  const base = filterCascadingHubResults(SAMPLE_RESULTS, {
    categoryName: "Sub Junior",
  });
  assert.deepEqual(base.availableCategories, ["Junior", "Sub Junior"]);
  assert.deepEqual(base.availableGenders, ["Boys"]);
  assert.equal(base.availablePrograms.length, 1);
  assert.equal(base.availablePrograms[0].programCode, "101");

  const bySearch = filterCascadingHubResults(SAMPLE_RESULTS, {
    searchQuery: "Fathima",
  });
  assert.equal(bySearch.matchingResults.length, 1);
  assert.equal(bySearch.selectedResult?.programCode, "102");

  const prathibothsava = filterCascadingHubResults(SAMPLE_RESULTS, {
    isPrathibothsava: true,
  });
  assert.equal(prathibothsava.availableGenders.includes("Girls"), false);
});

test("buildLiveDisplaySlides produces championship, category leaders, comparison, and stages sequence", () => {
  const standings = computeCategoryStandings(SAMPLE_TEAMS, SAMPLE_RESULTS, SAMPLE_CATEGORIES);
  const slides = buildLiveDisplaySlides(standings, { includeStageSlide: true });
  assert.equal(slides.length, 6);
  assert.equal(slides[0].type, "championship");
  assert.equal(slides[1].type, "catLeaders");
  assert.equal(slides[1].categoryName, "Sub Junior");
  assert.equal(slides[3].type, "catComparison");
  assert.equal(slides[5].type, "stages");
});

test("formatRelativeResultTime handles recent and older timestamps cleanly", () => {
  const now = 1_700_000_000_000;
  assert.equal(formatRelativeResultTime(now - 20_000, now), "Just now");
  assert.equal(formatRelativeResultTime(now - 15 * 60_000, now), "15m ago");
  assert.equal(formatRelativeResultTime({ seconds: Math.floor((now - 3 * 3600_000) / 1000) }, now), "3h ago");
});
