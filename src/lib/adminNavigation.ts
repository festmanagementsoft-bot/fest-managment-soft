export interface AdminNavItem {
  to: string;
  label: string;
  shortLabel?: string;
  group:
    | "Start Here"
    | "Festival Setup (Steps 1–5)"
    | "Judging & Output (Steps 6–8)"
    | "Management"
    | "Public";
  keywords: string;
  end?: boolean;
  superAdminOnly?: boolean;
  badgeKey?: "security" | "pendingRequests";
}

export const ADMIN_WORKFLOW_ITEMS: readonly AdminNavItem[] = [
  {
    to: "/admin",
    label: "Dashboard & Live Hub",
    shortLabel: "Dashboard",
    group: "Start Here",
    keywords: "overview home summary guide steps analytics",
    end: true,
  },
  {
    to: "/admin/settings",
    label: "Settings & Logos",
    shortLabel: "Settings",
    group: "Start Here",
    keywords: "logos theme festival title dates rules loading blur edition",
  },
  {
    to: "/admin/teams",
    label: "1. Teams & Categories",
    shortLabel: "Teams",
    group: "Festival Setup (Steps 1–5)",
    keywords: "teams zones categories leaders colors",
  },
  {
    to: "/admin/students",
    label: "2. Students & Chest Nos",
    shortLabel: "Students",
    group: "Festival Setup (Steps 1–5)",
    keywords: "students chest numbers participants id cards excel import",
  },
  {
    to: "/admin/programs",
    label: "3. Programs & Entries",
    shortLabel: "Programs",
    group: "Festival Setup (Steps 1–5)",
    keywords: "programs events registrations entries blind codes green room",
  },
  {
    to: "/admin/schedule",
    label: "4. Stage Schedule",
    shortLabel: "Schedule",
    group: "Festival Setup (Steps 1–5)",
    keywords: "stage offstage timetable timeslots breaks conflicts",
  },
  {
    to: "/admin/announcements",
    label: "5. Public Notices",
    shortLabel: "Notices",
    group: "Festival Setup (Steps 1–5)",
    keywords: "notices announcements alerts bulletins",
  },
  {
    to: "/admin/judges",
    label: "6. Judges Roster",
    shortLabel: "Judges",
    group: "Judging & Output (Steps 6–8)",
    keywords: "judges panel assignments marksheets scoring",
  },
  {
    to: "/admin/mark-entry",
    label: "7. Mark Entry & Queue",
    shortLabel: "Marks",
    group: "Judging & Output (Steps 6–8)",
    keywords: "marks judging scores publish ranks grades multi judge",
  },
  {
    to: "/admin/results",
    label: "8. Results & Certificates",
    shortLabel: "Results",
    group: "Judging & Output (Steps 6–8)",
    keywords: "results certificates posters whatsapp publish archive",
  },
  {
    to: "/admin/top-scorers",
    label: "Top Scorers & Star/Pen",
    shortLabel: "Top Scorers",
    group: "Judging & Output (Steps 6–8)",
    keywords: "top scorers star pen vocal individual champions awards",
  },
  {
    to: "/admin/exports",
    label: "Exports & Print Center",
    shortLabel: "Exports",
    group: "Judging & Output (Steps 6–8)",
    keywords: "export pdf excel print chest cards marksheets certificates",
  },
  {
    to: "/admin/finance",
    label: "Finance Ledger",
    shortLabel: "Finance",
    group: "Management",
    keywords: "budget income expense ledger balance",
  },
  {
    to: "/admin/security",
    label: "Security Monitor",
    shortLabel: "Security",
    group: "Management",
    keywords: "firewall blocked attacks events security",
    badgeKey: "security",
  },
  {
    to: "/admin/access",
    label: "Admin Access",
    shortLabel: "Access",
    group: "Management",
    keywords: "permissions super admin approvals requests",
    superAdminOnly: true,
    badgeKey: "pendingRequests",
  },
];

export const PUBLIC_SHORTCUT_ITEM: AdminNavItem = {
  to: "/",
  label: "Open Public Festival Hub",
  shortLabel: "Public Hub",
  group: "Public",
  keywords: "public site website scoreboard live standings",
};

export const LIVE_DISPLAY_SHORTCUT_ITEM: AdminNavItem = {
  to: "/live-display",
  label: "Open Live Auditorium Display",
  shortLabel: "Live Display",
  group: "Public",
  keywords: "projector auditorium tv live display stage screen",
};

export const MOBILE_BOTTOM_NAV_ITEMS: readonly {
  to: string;
  label: string;
  end?: boolean;
}[] = [
  { to: "/admin", label: "Home", end: true },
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
