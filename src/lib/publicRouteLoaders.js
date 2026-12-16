export const loadPublicResults = () => import("../pages/PublicResultsPage.jsx");
export const loadPublicSchedule = () => import("../pages/PublicSchedulePage.jsx");
export const loadPublicAnnouncements = () =>
  import("../pages/PublicAnnouncementsPage.jsx");

export function prefetchPublicRoute(path) {
  if (path === "/results") return loadPublicResults().catch(() => {});
  if (path === "/schedule") return loadPublicSchedule().catch(() => {});
  if (path === "/announcements") return loadPublicAnnouncements().catch(() => {});
  return Promise.resolve();
}

export function prefetchAllPublicRoutes() {
  loadPublicResults().catch(() => {});
  loadPublicSchedule().catch(() => {});
  loadPublicAnnouncements().catch(() => {});
}
