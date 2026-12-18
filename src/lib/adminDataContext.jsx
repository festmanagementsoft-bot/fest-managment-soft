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
  getCachedLogos,
  getCachedPublicCollection,
  getCachedSettings,
  getDefaultSettings,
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

export function AdminFestivalDataProvider({ activeFestival, children }) {
  const [settings, setSettings] = useState(() => getCachedSettings(activeFestival));
  const [logos, setLogos] = useState(() => getCachedLogos(activeFestival, 12));
  const [teams, setTeams] = useState(() =>
    getCachedPublicCollection(activeFestival, "teams", 500),
  );
  const [categories, setCategories] = useState(() =>
    sortCategoriesZoneFirst(
      getCachedPublicCollection(activeFestival, "categories", 500),
      getCachedSettings(activeFestival),
    ),
  );
  const [programs, setPrograms] = useState(() =>
    sortProgramsByCode(getCachedPublicCollection(activeFestival, "programs", 500)),
  );
  const [schedules, setSchedules] = useState(() =>
    sortSchedulesByOrder(getCachedPublicCollection(activeFestival, "schedules", 500)),
  );
  const [students, setStudents] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [markEntries, setMarkEntries] = useState([]);
  const [results, setResults] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [financeRecords, setFinanceRecords] = useState([]);

  const [syncedKeys, setSyncedKeys] = useState(() => ({}));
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

    setSettings(getCachedSettings(activeFestival) || getDefaultSettings(activeFestival));
    setLogos(getCachedLogos(activeFestival, 12));
    setError("");
    setSyncedKeys({});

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
