import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  compareClassNames,
  computeTeamLeaderboard,
  computeTopScorers,
  getCachedAdminCollection,
  getCachedLogos,
  getCachedPublicCollection,
  getCachedSettings,
  getDefaultSettings,
  hasCachedAdminCollection,
  hasCachedPublicCollection,
  resolveFestivalZones,
  sortCategoriesZoneFirst,
  subscribeAdminCollection,
  subscribeLogos,
  subscribePublicCollection,
  subscribeSettings,
} from "./festivalService.js";

const AdminFestivalDataContext = createContext(null);

function sortProgramsByCode(rows = []) {
  return [...rows].sort((a, b) =>
    String(a.code || "").localeCompare(String(b.code || ""), undefined, {
      numeric: true,
    }),
  );
}

function sortSchedulesByOrder(rows = []) {
  return [...rows].sort((a, b) => {
    const ao = Number(a.orderNumber ?? a.sortOrder ?? 0);
    const bo = Number(b.orderNumber ?? b.sortOrder ?? 0);
    if (ao !== bo) return ao - bo;
    return String(a.timeSlot || "").localeCompare(String(b.timeSlot || ""));
  });
}

function sortResultsNewestFirst(rows = []) {
  return [...rows].sort((a, b) => {
    const ta = a.updatedAt?.toMillis?.() ?? 0;
    const tb = b.updatedAt?.toMillis?.() ?? 0;
    return tb - ta;
  });
}

function sortAnnouncementsNewestFirst(rows = []) {
  return [...rows].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    const ta =
      a.publishedAt?.toMillis?.() ??
      a.updatedAt?.toMillis?.() ??
      a.createdAt?.toMillis?.() ??
      0;
    const tb =
      b.publishedAt?.toMillis?.() ??
      b.updatedAt?.toMillis?.() ??
      b.createdAt?.toMillis?.() ??
      0;
    return tb - ta;
  });
}

function sortFinanceNewestFirst(rows = []) {
  return [...rows].sort((a, b) => {
    const da = String(a.date || "");
    const db = String(b.date || "");
    if (da !== db) return db.localeCompare(da);
    const ta = a.createdAt?.toMillis?.() ?? 0;
    const tb = b.createdAt?.toMillis?.() ?? 0;
    return tb - ta;
  });
}

function sortStudentsClean(rows = []) {
  return [...rows].sort((a, b) => {
    const c = compareClassNames(a.className || "", b.className || "");
    if (c !== 0) return c;
    return String(a.chestNo || "").localeCompare(String(b.chestNo || ""), undefined, {
      numeric: true,
    });
  });
}

function readCachedSyncState(festivalId) {
  return {
    teams: hasCachedPublicCollection(festivalId, "teams", 200),
    categories: hasCachedPublicCollection(festivalId, "categories", 200),
    programs: hasCachedPublicCollection(festivalId, "programs", 500),
    schedules: hasCachedPublicCollection(festivalId, "schedules", 500),
    students: hasCachedAdminCollection(festivalId, "students", 2000),
    registrations: hasCachedAdminCollection(festivalId, "registrations", 2000),
    markEntries: hasCachedAdminCollection(festivalId, "markEntries", 2000),
    results: hasCachedAdminCollection(festivalId, "results", 1000),
    announcements: hasCachedAdminCollection(festivalId, "announcements", 250),
    financeRecords: hasCachedAdminCollection(festivalId, "financeRecords", 600),
    judges: hasCachedAdminCollection(festivalId, "judges", 200),
  };
}

export function AdminFestivalDataProvider({ activeFestival, children }) {
  const [settings, setSettings] = useState(() => getCachedSettings(activeFestival));
  const [logos, setLogos] = useState(() => getCachedLogos(activeFestival, 12));
  const [teams, setTeams] = useState(() =>
    getCachedPublicCollection(activeFestival, "teams", 200),
  );
  const [categories, setCategories] = useState(() =>
    sortCategoriesZoneFirst(
      getCachedPublicCollection(activeFestival, "categories", 200),
      getCachedSettings(activeFestival),
    ),
  );
  const [programs, setPrograms] = useState(() =>
    sortProgramsByCode(getCachedPublicCollection(activeFestival, "programs", 500)),
  );
  const [schedules, setSchedules] = useState(() =>
    sortSchedulesByOrder(getCachedPublicCollection(activeFestival, "schedules", 500)),
  );
  const [students, setStudents] = useState(() =>
    sortStudentsClean(getCachedAdminCollection(activeFestival, "students", 2000)),
  );
  const [registrations, setRegistrations] = useState(() =>
    getCachedAdminCollection(activeFestival, "registrations", 2000),
  );
  const [markEntries, setMarkEntries] = useState(() =>
    getCachedAdminCollection(activeFestival, "markEntries", 2000),
  );
  const [results, setResults] = useState(() =>
    sortResultsNewestFirst(getCachedAdminCollection(activeFestival, "results", 1000)),
  );
  const [announcements, setAnnouncements] = useState(() =>
    sortAnnouncementsNewestFirst(
      getCachedAdminCollection(activeFestival, "announcements", 250),
    ),
  );
  const [financeRecords, setFinanceRecords] = useState(() =>
    sortFinanceNewestFirst(
      getCachedAdminCollection(activeFestival, "financeRecords", 600),
    ),
  );
  const [judges, setJudges] = useState(() =>
    getCachedAdminCollection(activeFestival, "judges", 200),
  );

  const [syncedKeys, setSyncedKeys] = useState(() =>
    readCachedSyncState(activeFestival),
  );
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [error, setError] = useState("");
  const [resyncNonce, setResyncNonce] = useState(0);

  const markSynced = useCallback((key) => {
    setSyncedKeys((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
    setLastSyncedAt(Date.now());
  }, []);

  const refresh = useCallback(() => {
    setResyncNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!activeFestival) return undefined;

    const cachedSettings =
      getCachedSettings(activeFestival) || getDefaultSettings(activeFestival);
    setSettings(cachedSettings);
    setLogos(getCachedLogos(activeFestival, 12));
    setTeams(getCachedPublicCollection(activeFestival, "teams", 200));
    setCategories(
      sortCategoriesZoneFirst(
        getCachedPublicCollection(activeFestival, "categories", 200),
        cachedSettings,
      ),
    );
    setPrograms(
      sortProgramsByCode(getCachedPublicCollection(activeFestival, "programs", 500)),
    );
    setSchedules(
      sortSchedulesByOrder(
        getCachedPublicCollection(activeFestival, "schedules", 500),
      ),
    );
    setStudents(
      sortStudentsClean(getCachedAdminCollection(activeFestival, "students", 2000)),
    );
    setRegistrations(getCachedAdminCollection(activeFestival, "registrations", 2000));
    setMarkEntries(getCachedAdminCollection(activeFestival, "markEntries", 2000));
    setResults(
      sortResultsNewestFirst(getCachedAdminCollection(activeFestival, "results", 1000)),
    );
    setAnnouncements(
      sortAnnouncementsNewestFirst(
        getCachedAdminCollection(activeFestival, "announcements", 250),
      ),
    );
    setFinanceRecords(
      sortFinanceNewestFirst(
        getCachedAdminCollection(activeFestival, "financeRecords", 600),
      ),
    );
    setJudges(getCachedAdminCollection(activeFestival, "judges", 200));
    setError("");
    setSyncedKeys(readCachedSyncState(activeFestival));

    const onSubErr = (err) => {
      if (err?.message) {
        setError(err.message);
      }
    };

    const unsubs = [
      subscribeSettings(
        activeFestival,
        (data) => {
          setSettings(data);
          markSynced("settings");
        },
        onSubErr,
      ),
      subscribeLogos(
        activeFestival,
        (rows) => {
          setLogos(rows);
          markSynced("logos");
        },
        onSubErr,
        12,
      ),
      subscribePublicCollection(
        activeFestival,
        "teams",
        (rows) => {
          setTeams(
            [...rows].sort((a, b) =>
              String(a.name || "").localeCompare(String(b.name || "")),
            ),
          );
          markSynced("teams");
        },
        200,
        onSubErr,
      ),
      subscribePublicCollection(
        activeFestival,
        "categories",
        (rows) => {
          setCategories(rows);
          markSynced("categories");
        },
        200,
        onSubErr,
      ),
      subscribePublicCollection(
        activeFestival,
        "programs",
        (rows) => {
          setPrograms(sortProgramsByCode(rows));
          markSynced("programs");
        },
        500,
        onSubErr,
      ),
      subscribePublicCollection(
        activeFestival,
        "schedules",
        (rows) => {
          setSchedules(sortSchedulesByOrder(rows));
          markSynced("schedules");
        },
        500,
        onSubErr,
      ),
      subscribeAdminCollection(
        activeFestival,
        "students",
        (rows) => {
          setStudents(sortStudentsClean(rows));
          markSynced("students");
        },
        2000,
        onSubErr,
      ),
      subscribeAdminCollection(
        activeFestival,
        "registrations",
        (rows) => {
          setRegistrations(rows);
          markSynced("registrations");
        },
        2000,
        onSubErr,
      ),
      subscribeAdminCollection(
        activeFestival,
        "markEntries",
        (rows) => {
          setMarkEntries(rows);
          markSynced("markEntries");
        },
        2000,
        onSubErr,
      ),
      subscribeAdminCollection(
        activeFestival,
        "results",
        (rows) => {
          setResults(sortResultsNewestFirst(rows));
          markSynced("results");
        },
        1000,
        onSubErr,
      ),
      subscribeAdminCollection(
        activeFestival,
        "announcements",
        (rows) => {
          setAnnouncements(sortAnnouncementsNewestFirst(rows));
          markSynced("announcements");
        },
        250,
        onSubErr,
      ),
      subscribeAdminCollection(
        activeFestival,
        "financeRecords",
        (rows) => {
          setFinanceRecords(sortFinanceNewestFirst(rows));
          markSynced("financeRecords");
        },
        600,
        onSubErr,
      ),
      subscribeAdminCollection(
        activeFestival,
        "judges",
        (rows) => {
          setJudges(
            [...rows].sort((a, b) =>
              String(a.name || "").localeCompare(String(b.name || "")),
            ),
          );
          markSynced("judges");
        },
        200,
        onSubErr,
      ),
    ];

    return () => {
      unsubs.forEach((unsub) => {
        try {
          unsub?.();
        } catch {
          // Ignore cleanup errors
        }
      });
    };
  }, [activeFestival, markSynced, resyncNonce]);

  const sortedCategories = useMemo(
    () => sortCategoriesZoneFirst(categories, settings),
    [categories, settings],
  );

  const zonesList = useMemo(() => resolveFestivalZones(settings), [settings]);

  const teamsMap = useMemo(
    () => new Map(teams.map((t) => [t.id, t])),
    [teams],
  );
  const catsMap = useMemo(
    () => new Map(sortedCategories.map((c) => [c.id, c])),
    [sortedCategories],
  );
  const programsMap = useMemo(
    () => new Map(programs.map((p) => [p.id, p])),
    [programs],
  );

  const publishedResults = useMemo(
    () => results.filter((r) => r.published !== false),
    [results],
  );

  const leaderboard = useMemo(
    () => computeTeamLeaderboard(teams, publishedResults, settings),
    [teams, publishedResults, settings],
  );

  const allScorers = useMemo(
    () =>
      computeTopScorers(
        publishedResults,
        students,
        programs,
        sortedCategories,
      ),
    [publishedResults, students, programs, sortedCategories],
  );

  const initialSynced = Boolean(
    syncedKeys.settings &&
      syncedKeys.teams &&
      syncedKeys.categories &&
      syncedKeys.programs &&
      syncedKeys.students,
  );

  const loading = !initialSynced;

  const value = useMemo(
    () => ({
      activeFestival,
      settings,
      logos,
      teams,
      categories: sortedCategories,
      programs,
      schedules,
      students,
      registrations,
      markEntries,
      results,
      publishedResults,
      announcements,
      financeRecords,
      judges,
      zonesList,
      teamsMap,
      catsMap,
      programsMap,
      leaderboard,
      allScorers,
      loading,
      initialSynced,
      lastSyncedAt,
      error,
      clearError: () => setError(""),
      refresh,
    }),
    [
      activeFestival,
      settings,
      logos,
      teams,
      sortedCategories,
      programs,
      schedules,
      students,
      registrations,
      markEntries,
      results,
      publishedResults,
      announcements,
      financeRecords,
      judges,
      zonesList,
      teamsMap,
      catsMap,
      programsMap,
      leaderboard,
      allScorers,
      loading,
      initialSynced,
      lastSyncedAt,
      error,
      refresh,
    ],
  );

  return (
    <AdminFestivalDataContext.Provider value={value}>
      {children}
    </AdminFestivalDataContext.Provider>
  );
}

export function useAdminFestivalData() {
  const ctx = useContext(AdminFestivalDataContext);
  if (!ctx) {
    throw new Error(
      "useAdminFestivalData must be used inside AdminFestivalDataProvider.",
    );
  }
  return ctx;
}
