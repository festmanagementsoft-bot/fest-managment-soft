import { Suspense, lazy, useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import { AmbientLiquidCanvas } from "./components/LiquidGlass.jsx";
import LiquidGlassEntrance from "./components/LiquidGlassEntrance.jsx";
import PortalGuard from "./components/PortalGuard.jsx";
import PublicLayout from "./components/PublicLayout.jsx";
import PublicFestivalHub from "./pages/PublicFestivalHub.jsx";

import {
  loadPublicAnnouncements,
  loadPublicResults,
  loadPublicSchedule,
  prefetchAllPublicRoutes,
} from "./lib/publicRouteLoaders.js";

const PublicResultsPage = lazy(loadPublicResults);
const PublicSchedulePage = lazy(loadPublicSchedule);
const PublicAnnouncementsPage = lazy(loadPublicAnnouncements);
const LoginPage = lazy(() => import("./pages/LoginPage.jsx"));
const PortalLayout = lazy(() => import("./pages/admin/PortalLayout.jsx"));
const OverviewPage = lazy(() => import("./pages/admin/OverviewPage.jsx"));
const TeamsCategoriesPage = lazy(() =>
  import("./pages/admin/TeamsCategoriesPage.jsx"),
);
const StudentsPortalPage = lazy(() =>
  import("./pages/admin/StudentsPortalPage.jsx"),
);
const ProgramsEntriesPage = lazy(() =>
  import("./pages/admin/ProgramsEntriesPage.jsx"),
);
const ScheduleStagesPage = lazy(() =>
  import("./pages/admin/ScheduleStagesPage.jsx"),
);
const AnnouncementsAdminPage = lazy(() =>
  import("./pages/admin/AnnouncementsAdminPage.jsx"),
);
const MarkEntryPage = lazy(() => import("./pages/admin/MarkEntryPage.jsx"));
const ResultsCertificatesPage = lazy(() =>
  import("./pages/admin/ResultsCertificatesPage.jsx"),
);
const FinanceLedgerPage = lazy(() =>
  import("./pages/admin/FinanceLedgerPage.jsx"),
);
const CommitteeAccessPage = lazy(() =>
  import("./pages/admin/CommitteeAccessPage.jsx"),
);
const SecurityMonitorPage = lazy(() =>
  import("./pages/admin/SecurityMonitorPage.jsx"),
);
const InstitutionSettingsPage = lazy(() =>
  import("./pages/admin/InstitutionSettingsPage.jsx"),
);

function RouteLoadingFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="liquid-glass rounded-2xl px-6 py-3 text-xs font-semibold text-[var(--color-ink-soft)]">
        Loading portal view...
      </div>
    </div>
  );
}

function AdminBoundary({ children }) {
  const location = useLocation();
  return (
    <ErrorBoundary scope="festival portal" resetKey={location.pathname}>
      {children}
    </ErrorBoundary>
  );
}

export default function App() {
  const [entrancePhase, setEntrancePhase] = useState("assemble");

  useEffect(() => {
    const timer = setTimeout(() => {
      prefetchAllPublicRoutes();
    }, 50);
    return () => clearTimeout(timer);
  }, []);

  const appRevealStyle =
    entrancePhase === "assemble"
      ? {
          opacity: 0.88,
          transition: "opacity 680ms cubic-bezier(0.22, 1, 0.36, 1)",
        }
      : entrancePhase === "tear"
        ? {
            opacity: 1,
            transition: "opacity 680ms cubic-bezier(0.22, 1, 0.36, 1)",
          }
        : undefined;

  return (
    <ErrorBoundary scope="app">
      <AmbientLiquidCanvas />
      <LiquidGlassEntrance onPhaseChange={setEntrancePhase} />
      <div style={appRevealStyle}>
        <Suspense fallback={<RouteLoadingFallback />}>
          <Routes>
            <Route element={<PublicLayout />}>
              <Route path="/" element={<PublicFestivalHub />} />
              <Route path="/results" element={<PublicResultsPage />} />
              <Route path="/schedule" element={<PublicSchedulePage />} />
              <Route path="/announcements" element={<PublicAnnouncementsPage />} />
            </Route>

            {/* Dedicated secret URL for Super Admin Login */}
            <Route path="/authorized-by-me/pages/admin" element={<LoginPage />} />

            <Route
              path="/admin"
              element={
                <PortalGuard>
                  <AdminBoundary>
                    <PortalLayout />
                  </AdminBoundary>
                </PortalGuard>
              }
            >
              <Route index element={<OverviewPage />} />
              <Route path="teams" element={<TeamsCategoriesPage />} />
              <Route path="students" element={<StudentsPortalPage />} />
              <Route path="programs" element={<ProgramsEntriesPage />} />
              <Route path="schedule" element={<ScheduleStagesPage />} />
              <Route path="announcements" element={<AnnouncementsAdminPage />} />
              <Route path="mark-entry" element={<MarkEntryPage />} />
              <Route path="results" element={<ResultsCertificatesPage />} />
              <Route path="finance" element={<FinanceLedgerPage />} />
              <Route path="access" element={<CommitteeAccessPage />} />
              <Route path="security" element={<SecurityMonitorPage />} />
              <Route path="settings" element={<InstitutionSettingsPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </div>
    </ErrorBoundary>
  );
}
