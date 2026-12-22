import { Suspense, lazy, useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import { AmbientLiquidCanvas } from "./components/LiquidGlass.jsx";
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
const LiveDisplayPage = lazy(() => import("./pages/LiveDisplayPage.jsx"));
const LoginPage = lazy(() => import("./pages/LoginPage.jsx"));
const PortalLayout = lazy(() => import("./pages/admin/PortalLayout.jsx"));
const OverviewPage = lazy(() => import("./pages/admin/OverviewPage.jsx"));
const GuideHowItWorksPage = lazy(() =>
  import("./pages/admin/GuideHowItWorksPage.jsx"),
);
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
const JudgesAdminPage = lazy(() =>
  import("./pages/admin/JudgesAdminPage.jsx"),
);
const MarkEntryPage = lazy(() => import("./pages/admin/MarkEntryPage.jsx"));
const ResultsCertificatesPage = lazy(() =>
  import("./pages/admin/ResultsCertificatesPage.jsx"),
);
const TopScorersPage = lazy(() =>
  import("./pages/admin/TopScorersPage.jsx"),
);
const ExportsHubPage = lazy(() =>
  import("./pages/admin/ExportsHubPage.jsx"),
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
  return <div className="min-h-screen" aria-busy="true" />;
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
  useEffect(() => {
    const timer = setTimeout(() => {
      prefetchAllPublicRoutes();
    }, 50);
    return () => clearTimeout(timer);
  }, []);

  return (
    <ErrorBoundary scope="app">
      <AmbientLiquidCanvas />
      <div>
        <Suspense fallback={<RouteLoadingFallback />}>
          <Routes>
            <Route element={<PublicLayout />}>
              <Route path="/" element={<PublicFestivalHub />} />
              <Route path="/results" element={<PublicResultsPage />} />
              <Route path="/schedule" element={<PublicSchedulePage />} />
              <Route path="/announcements" element={<PublicAnnouncementsPage />} />
            </Route>

            {/* Fullscreen auditorium projector live display */}
            <Route path="/live-display" element={<LiveDisplayPage />} />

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
              <Route path="guide" element={<GuideHowItWorksPage />} />
              <Route path="teams" element={<TeamsCategoriesPage />} />
              <Route path="students" element={<StudentsPortalPage />} />
              <Route path="programs" element={<ProgramsEntriesPage />} />
              <Route path="schedule" element={<ScheduleStagesPage />} />
              <Route path="announcements" element={<AnnouncementsAdminPage />} />
              <Route path="judges" element={<JudgesAdminPage />} />
              <Route path="mark-entry" element={<MarkEntryPage />} />
              <Route path="results" element={<ResultsCertificatesPage />} />
              <Route path="top-scorers" element={<TopScorersPage />} />
              <Route path="exports" element={<ExportsHubPage />} />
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
