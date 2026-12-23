export interface AdminNavItem {
  to: string;
  label: string;
  shortLabel?: string;
  group: "Workspace" | "Tools & Governance";
  keywords: string;
  end?: boolean;
  superAdminOnly?: boolean;
  badgeKey?: "security" | "pendingRequests";
}

export const ADMIN_WORKFLOW_ITEMS: readonly AdminNavItem[] = [
  {
    to: "/admin",
    label: "Dashboard",
    shortLabel: "Home",
    group: "Workspace",
    keywords: "overview home summary analytics dashboard",
    end: true,
  },
  {
    to: "/admin/teams",
    label: "Teams & Categories",
    shortLabel: "Teams",
    group: "Workspace",
    keywords: "teams zones categories classes chest prefix leaders colors",
  },
  {
    to: "/admin/students",
    label: "Students",
    shortLabel: "Students",
    group: "Workspace",
    keywords: "students chest numbers participants id cards excel import",
  },
  {
    to: "/admin/programs",
    label: "Programs",
    shortLabel: "Programs",
    group: "Workspace",
    keywords: "programs events registrations participants workflow blind codes green room",
  },
  {
    to: "/admin/mark-entry",
    label: "Mark Entry",
    shortLabel: "Marks",
    group: "Workspace",
    keywords: "marks judging scores publish ranks grades multi judge",
  },
  {
    to: "/admin/results",
    label: "Results",
    shortLabel: "Results",
    group: "Workspace",
    keywords: "results certificates posters whatsapp publish archive",
  },
  {
    to: "/admin/exports",
    label: "Exports",
    shortLabel: "Exports",
    group: "Workspace",
    keywords: "export pdf excel print chest cards marksheets certificates",
  },
  {
    to: "/admin/schedule",
    label: "Schedule Management",
    shortLabel: "Schedule",
    group: "Workspace",
    keywords: "stage offstage timetable timeslots breaks conflicts",
  },
  {
    to: "/admin/settings",
    label: "Settings",
    shortLabel: "Settings",
    group: "Workspace",
    keywords: "logos theme festival title dates points rules limits",
  },
  {
    to: "/admin/judges",
    label: "Judges",
    shortLabel: "Judges",
    group: "Tools & Governance",
    keywords: "judges panel assignments marksheets scoring",
  },
  {
    to: "/admin/top-scorers",
    label: "Top Scorers",
    shortLabel: "Top Scorers",
    group: "Tools & Governance",
    keywords: "top scorers star pen vocal individual champions awards",
  },
  {
    to: "/admin/announcements",
    label: "Notices",
    shortLabel: "Notices",
    group: "Tools & Governance",
    keywords: "notices announcements alerts bulletins",
  },
  {
    to: "/admin/finance",
    label: "Finance",
    shortLabel: "Finance",
    group: "Tools & Governance",
    keywords: "budget income expense ledger balance",
  },
  {
    to: "/admin/guide",
    label: "How It Works",
    shortLabel: "Guide",
    group: "Tools & Governance",
    keywords: "guide how it works tutorial workflow steps setup automatic",
  },
  {
    to: "/admin/security",
    label: "Security Monitor",
    shortLabel: "Security",
    group: "Tools & Governance",
    keywords: "firewall blocked attacks events security",
    badgeKey: "security",
  },
  {
    to: "/admin/access",
    label: "Admin Access",
    shortLabel: "Access",
    group: "Tools & Governance",
    keywords: "permissions super admin approvals requests",
    superAdminOnly: true,
    badgeKey: "pendingRequests",
  },
];

export const PUBLIC_SHORTCUT_ITEM: AdminNavItem = {
  to: "/",
  label: "Open Public Portal",
  shortLabel: "Public",
  group: "Tools & Governance",
  keywords: "public site website scoreboard live standings",
};

export const LIVE_DISPLAY_SHORTCUT_ITEM: AdminNavItem = {
  to: "/live-display",
  label: "Open Live Screen",
  shortLabel: "Live Display",
  group: "Tools & Governance",
  keywords: "projector auditorium tv live display stage screen",
};

export const EXTRA_PORTAL_SHORTCUTS: readonly AdminNavItem[] = [
  {
    to: "/team-point-poster",
    label: "Team Point Poster Studio",
    shortLabel: "Team Poster",
    group: "Tools & Governance",
    keywords: "poster standings team points canvas png pdf backgrounds",
  },
  {
    to: "/certificate-studio",
    label: "Official Certificate Studio",
    shortLabel: "Certificates",
    group: "Tools & Governance",
    keywords: "certificates batch pdf png studio signature serial",
  },
  {
    to: "/leader-portal",
    label: "Team Leader Portal",
    shortLabel: "Leader Portal",
    group: "Tools & Governance",
    keywords: "captain leader team portal assign entries students",
  },
  {
    to: "/judge-portal",
    label: "Judge Scoring Portal",
    shortLabel: "Judge Portal",
    group: "Tools & Governance",
    keywords: "judge standalone scoring marksheet queue",
  },
  {
    to: "/finance-access",
    label: "Committee Finance View",
    shortLabel: "Finance View",
    group: "Tools & Governance",
    keywords: "finance treasurer public access statement ledger",
  },
];

export const MOBILE_BOTTOM_NAV_ITEMS: readonly {
  to: string;
  label: string;
  end?: boolean;
}[] = [
  { to: "/admin", label: "Home", end: true },
  { to: "/admin/teams", label: "Teams" },
  { to: "/admin/students", label: "Students" },
  { to: "/admin/programs", label: "Programs" },
];

export function getVisibleAdminNavItems(isSuperAdmin: boolean): AdminNavItem[] {
  return ADMIN_WORKFLOW_ITEMS.filter(
    (item) => !item.superAdminOnly || isSuperAdmin,
  );
}

export function filterQuickJumpItems(
  items: readonly AdminNavItem[],
  rawQuery = "",
): AdminNavItem[] {
  const q = String(rawQuery || "").trim().toLowerCase();
  if (!q) return [...items];
  return items.filter(
    (item) =>
      item.label.toLowerCase().includes(q) ||
      item.group.toLowerCase().includes(q) ||
      item.keywords.toLowerCase().includes(q) ||
      item.to.toLowerCase().includes(q),
  );
}
