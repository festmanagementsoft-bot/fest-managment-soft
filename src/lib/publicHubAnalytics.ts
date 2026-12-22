import { computeTeamLeaderboard } from "./festivalService.js";

/**
 * Pure Public Hub, Category Standings, Cascading Result Filter & Live Broadcast Display Helpers.
 * Zero DOM / Firebase imports — fully deterministic and unit-tested.
 */

export function normalizeHubCategoryName(raw = "") {
  const cleaned = String(raw || "")
    .replace(/[_-]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
  if (!cleaned) return "General";
  return cleaned
    .split(" ")
    .map((word) =>
      word ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase() : "",
    )
    .join(" ");
}

export function normalizeHubGender(raw = "") {
  const tg = String(raw || "").trim().toLowerCase();
  if (tg === "boys" || tg === "boy" || tg === "male") return "Boys";
  if (tg === "girls" || tg === "girl" || tg === "female") return "Girls";
  return "Mixed";
}

/**
 * Computes per-category / zone team standings ordered by category sortOrder / name,
 * and teams sorted descending by points within each category.
 */
export function computeCategoryStandings(
  teams = [],
  results = [],
  categories = [],
) {
  const safeTeams = Array.isArray(teams) ? teams : [];
  const safeResults = Array.isArray(results) ? results : [];
  const safeCats = Array.isArray(categories) ? categories : [];

  const catMetaById = new Map();
  const catMetaByNorm = new Map();
  safeCats.forEach((cat, idx) => {
    const label = normalizeHubCategoryName(cat?.name || cat?.zoneType || "");
    const meta = {
      id: cat?.id || label,
      name: cat?.name || label,
      normName: label,
      sortOrder: Number.isFinite(Number(cat?.sortOrder))
        ? Number(cat.sortOrder)
        : idx + 1,
    };
    if (cat?.id) catMetaById.set(cat.id, meta);
    if (!catMetaByNorm.has(label.toLowerCase())) {
      catMetaByNorm.set(label.toLowerCase(), meta);
    }
  });

  const bucketResults = new Map();
  safeResults.forEach((res) => {
    if (!res) return;
    const catMeta =
      (res.categoryId && catMetaById.get(res.categoryId)) ||
      catMetaByNorm.get(
        normalizeHubCategoryName(
          res.categoryName || res.zoneType || "General",
        ).toLowerCase(),
      );
    const label = catMeta
      ? catMeta.name
      : normalizeHubCategoryName(res.categoryName || res.zoneType || "General");
    const key = label.toLowerCase();
    if (!bucketResults.has(key)) {
      bucketResults.set(key, {
        key,
        categoryName: label,
        sortOrder: catMeta?.sortOrder ?? 999,
        results: [],
      });
    }
    bucketResults.get(key).results.push(res);
  });

  // Also include configured categories that have 0 results yet if teams exist?
  // Only include categories that have results OR appear in categories when results exist,
  // preserving clean UI without empty clutter when no results exist yet.
  const entries = Array.from(bucketResults.values())
    .map((bucket) => {
      const ranked = computeTeamLeaderboard(safeTeams, bucket.results);
      const activeTeams = ranked.filter(
        (t) => Number(t.totalPoints || 0) > 0 || safeTeams.length > 0,
      );
      const maxPoints = Math.max(
        1,
        ...activeTeams.map((t) => Number(t.totalPoints || 0)),
      );
      const teamsWithPct = activeTeams.map((t, idx) => ({
        ...t,
        rank: idx + 1,
        pct:
          Number(t.totalPoints || 0) > 0
            ? Math.min(
                100,
                Math.max(4, Math.round((Number(t.totalPoints || 0) / maxPoints) * 100)),
              )
            : 0,
      }));
      return {
        key: bucket.key,
        categoryName: bucket.categoryName,
        sortOrder: bucket.sortOrder,
        resultCount: bucket.results.length,
        teams: teamsWithPct,
      };
    })
    .filter((cat) => cat.teams.length > 0);

  entries.sort(
    (a, b) =>
      a.sortOrder - b.sortOrder ||
      a.categoryName.localeCompare(b.categoryName),
  );

  return entries;
}

/**
 * Cascading Category -> Gender -> Program selector + Search filter for the Public Hub.
 */
export function filterCascadingHubResults(
  results = [],
  {
    categoryName = "",
    gender = "",
    programId = "",
    searchQuery = "",
    isPrathibothsava = false,
  } = {},
) {
  const safeResults = Array.isArray(results) ? results : [];
  const normSelectedCat = categoryName
    ? normalizeHubCategoryName(categoryName).toLowerCase()
    : "";
  const normSelectedGender = gender ? normalizeHubGender(gender) : "";
  const q = String(searchQuery || "").trim().toLowerCase();

  // 1. Available categories
  const catSet = new Map();
  safeResults.forEach((r) => {
    const label = normalizeHubCategoryName(r?.categoryName || r?.zoneType || "General");
    if (!catSet.has(label.toLowerCase())) {
      catSet.set(label.toLowerCase(), label);
    }
  });
  const availableCategories = Array.from(catSet.values()).sort((a, b) =>
    a.localeCompare(b),
  );

  // 2. Results scoped by selected category
  const byCategory = normSelectedCat
    ? safeResults.filter(
        (r) =>
          normalizeHubCategoryName(
            r?.categoryName || r?.zoneType || "General",
          ).toLowerCase() === normSelectedCat,
      )
    : safeResults;

  // 3. Available genders in selected scope
  const genderSet = new Set();
  byCategory.forEach((r) => {
    const g = normalizeHubGender(r?.gender || r?.genderCategory);
    if (isPrathibothsava && g === "Girls") return;
    genderSet.add(g);
  });
  const availableGenders = Array.from(genderSet).sort((a, b) =>
    a.localeCompare(b),
  );

  // 4. Results scoped by category + gender
  const byGender = normSelectedGender
    ? byCategory.filter(
        (r) =>
          normalizeHubGender(r?.gender || r?.genderCategory) ===
          normSelectedGender,
      )
    : byCategory;

  // 5. Final matching programs including text query
  const matchingResults = q
    ? byGender.filter((r) => {
        const progHit =
          String(r?.programName || "").toLowerCase().includes(q) ||
          String(r?.programCode || "").toLowerCase().includes(q) ||
          String(r?.categoryName || "").toLowerCase().includes(q);
        if (progHit) return true;
        return (Array.isArray(r?.winners) ? r.winners : []).some(
          (w) =>
            String(w?.participantName || "").toLowerCase().includes(q) ||
            String(w?.chestNo || "").toLowerCase().includes(q) ||
            String(w?.teamName || "").toLowerCase().includes(q),
        );
      })
    : byGender;

  const availablePrograms = byGender.map((r) => ({
    id: r.id,
    programCode: r.programCode || "",
    programName: r.programName || "Program",
    categoryName: r.categoryName || r.zoneType || "General",
  }));

  const selectedResult = programId
    ? matchingResults.find((r) => r.id === programId) ||
      byGender.find((r) => r.id === programId) ||
      null
    : q && matchingResults.length > 0
      ? matchingResults[0]
      : null;

  return {
    availableCategories,
    availableGenders,
    availablePrograms,
    matchingResults,
    selectedResult,
  };
}

/**
 * Builds the deterministic rotating slide sequence for Live Championship Display,
 * mirroring festmanagementsoft-bot/main-soft-project-hp's 3 core presentation screens
 * plus optional Live & Upcoming Stages view when schedule slots exist.
 */
export function buildLiveDisplaySlides(
  categoryStandings = [],
  { includeStageSlide = false } = {},
) {
  const safeCats = Array.isArray(categoryStandings) ? categoryStandings : [];
  const slides = [
    {
      id: "championship",
      type: "championship",
      title: "Team Championship",
      categoryName: null,
    },
  ];

  safeCats.forEach((cat) => {
    if (!cat?.categoryName) return;
    slides.push({
      id: `leaders:${cat.key}`,
      type: "catLeaders",
      title: "Category Leaders",
      categoryName: cat.categoryName,
      categoryKey: cat.key,
    });
  });

  safeCats.forEach((cat) => {
    if (!cat?.categoryName) return;
    slides.push({
      id: `comparison:${cat.key}`,
      type: "catComparison",
      title: "Category Comparison",
      categoryName: cat.categoryName,
      categoryKey: cat.key,
    });
  });

  if (includeStageSlide) {
    slides.push({
      id: "stages",
      type: "stages",
      title: "Live & Upcoming Stages",
      categoryName: null,
    });
  }

  return slides;
}

/**
 * Formats Firestore timestamp / ms into a clean relative label for the Live Broadcast Ribbon.
 */
export function formatRelativeResultTime(publishedAt, nowMs = Date.now()) {
  if (!publishedAt) return "Just now";
  const tsMs =
    typeof publishedAt?.toMillis === "function"
      ? publishedAt.toMillis()
      : typeof publishedAt?.seconds === "number"
        ? publishedAt.seconds * 1000
        : Number(publishedAt) || 0;
  if (!tsMs || !Number.isFinite(tsMs)) return "Just now";

  const diffMs = Math.max(0, nowMs - tsMs);
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  return new Date(tsMs).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}
