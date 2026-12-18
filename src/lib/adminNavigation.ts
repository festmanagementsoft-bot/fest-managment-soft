export interface AdminNavItem {
  to: string;
  label: string;
  shortLabel?: string;
  group: "Start Here" | "Festival Setup (Steps 1–5)" | "Judging & Output (Steps 6–7)" | "Management" | "Public";
  keywords: string;
  end?: boolean;
  superAdminOnly?: boolean;
  badgeKey?: "security" | "pendingRequests";
}

export const ADMIN_WORKFLOW_ITEMS: readonly AdminNavItem[] = [
  {
    to: "/admin",
    label: "Dashboard & Guide",
    shortLabel: "Dashboard",
    group: "Start Here",
    keywords: "overview home summary guide steps",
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
    shortLabel: "1. Teams",
    group: "Festival Setup (Steps 1–5)",
    keywords: "teams zones categories leaders colors",
  },
  {
    to: "/admin/students",
    label: "2. Students & ID Cards",
    shortLabel: "2. Students",
    group: "Festival Setup (Steps 1–5)",
    keywords: "students chest numbers participants id cards excel import",
  },
  {
    to: "/admin/programs",
    label: "3. Programs & Entries",
    shortLabel: "3. Programs",
    group: "Festival Setup (Steps 1–5)",
    keywords: "programs events registrations entries blind codes judge sheets",
  },
  {
    to: "/admin/schedule",
    label: "4. Stage Schedule",
    shortLabel: "4. Schedule",
    group: "Festival Setup (Steps 1–5)",
    keywords: "stage offstage timetable timeslots breaks",
  },
  {
    to: "/admin/announcements",
    label: "5. Public Notices",
    shortLabel: "5. Notices",
    group: "Festival Setup (Steps 1–5)",
    keywords: "notices announcements alerts bulletins",
  },
  {
    to: "/admin/mark-entry",
    label: "6. Enter Marks",
    shortLabel: "6. Marks",
    group: "Judging & Output (Steps 6–7)",
    keywords: "marks judging scores publish ranks grades",
  },
  {
    to: "/admin/results",
    label: "7. Results & PDFs",
    shortLabel: "7. Results",
    group: "Judging & Output (Steps 6–7)",
    keywords: "results certificates posters pdf archive",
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
