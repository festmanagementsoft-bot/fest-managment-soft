export interface AdminNavItem {
  to: string;
  label: string;
  shortLabel?: string;
  group: "Core" | "Competition" | "Reports & Tools" | "Governance";
  keywords: string;
  end?: boolean;
  superAdminOnly?: boolean;
  badgeKey?: "security" | "pendingRequests";
}

export const ADMIN_WORKFLOW_ITEMS: readonly AdminNavItem[] = [
  {
    to: "/admin",
    label: "Dashboard Overview",
    shortLabel: "Overview",
    group: "Core",
    keywords: "overview home summary analytics dashboard",
    end: true,
  },
  {
    to: "/admin/teams",
    label: "Teams & Categories",
    shortLabel: "Teams",
    group: "Core",
    keywords: "teams zones categories classes chest prefix leaders colors",
  },
  {
    to: "/admin/students",
    label: "Students",
    shortLabel: "Students",
    group: "Core",
    keywords: "students chest numbers participants id cards excel import",
  },
  {
    to: "/admin/programs",
    label: "Programs",
    shortLabel: "Programs",
    group: "Core",
    keywords: "programs events registrations participants workflow blind codes green room",
  },
  {
    to: "/admin/schedule",
    label: "Schedule Management",
    shortLabel: "Schedule",
    group: "Competition",
    keywords: "stage offstage timetable timeslots breaks conflicts",
  },
  {
    to: "/admin/judges",
    label: "Judges",
    shortLabel: "Judges",
    group: "Competition",
    keywords: "judges panel assignments marksheets scoring",
  },
  {
    to: "/admin/mark-entry",
    label: "Mark Entry",
    shortLabel: "Marks",
    group: "Competition",
    keywords: "marks judging scores publish ranks grades multi judge",
  },
  {
    to: "/admin/results",
    label: "Results",
    shortLabel: "Results",
    group: "Competition",
    keywords: "results certificates posters whatsapp publish archive",
  },
  {
    to: "/admin/top-scorers",
    label: "Top Scorers",
    shortLabel: "Top Scorers",
    group: "Competition",
    keywords: "top scorers star pen vocal individual champions awards",
  },
  {
    to: "/admin/exports",
    label: "Exports",
    shortLabel: "Exports",
    group: "Reports & Tools",
    keywords: "export pdf excel print chest cards marksheets certificates",
  },
  {
    to: "/admin/finance",
    label: "Finance",
    shortLabel: "Finance",
    group: "Reports & Tools",
    keywords: "budget income expense ledger balance",
  },
  {
    to: "/admin/settings",
    label: "Settings",
    shortLabel: "Settings",
    group: "Reports & Tools",
    keywords: "logos theme festival title dates points rules limits",
  },
  {
    to: "/admin/announcements",
    label: "Notices",
    shortLabel: "Notices",
    group: "Governance",
    keywords: "notices announcements alerts bulletins",
  },
  {
    to: "/admin/guide",
    label: "How It Works",
    shortLabel: "Guide",
    group: "Governance",
    keywords: "guide how it works tutorial workflow steps setup automatic",
  },
  {
    to: "/admin/security",
    label: "Security Monitor",
    shortLabel: "Security",
    group: "Governance",
    keywords: "firewall blocked attacks events security",
    badgeKey: "security",
  },
  {
    to: "/admin/access",
    label: "Admin Access",
    shortLabel: "Access",
    group: "Governance",
    keywords: "permissions super admin approvals requests",
    superAdminOnly: true,
    badgeKey: "pendingRequests",
  },
];

export const PUBLIC_SHORTCUT_ITEM: AdminNavItem = {
  to: "/",
  label: "Open Public Portal",
  shortLabel: "Public",
  group: "Reports & Tools",
  keywords: "public site website scoreboard live standings",
};

export const LIVE_DISPLAY_SHORTCUT_ITEM: AdminNavItem = {
  to: "/live-display",
  label: "Open Live Screen",
  shortLabel: "Live Display",
  group: "Reports & Tools",
  keywords: "projector auditorium tv live display stage screen",
};

export const MOBILE_BOTTOM_NAV_ITEMS: readonly {
  to: string;
  label: string;
  end?: boolean;
}[] = [
  { to: "/admin", label: "Dashboard", end: true },
  { to: "/admin/teams", label: "Teams" },
  { to: "/admin/students", label: "Students" },
  { to: "/admin/programs", label: "Programs" },
  { to: "/admin/mark-entry", label: "Marks" },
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
