import { useEffect, useMemo, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Award,
  Calendar,
  ChevronRight,
  ClipboardCheck,
  ExternalLink,
  KeyRound,
  Layers,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Sun,
  Users,
  Wallet,
  X,
} from "lucide-react";
import CommandPalette from "../../components/CommandPalette.jsx";
import { LiquidGlassPanel } from "../../components/LiquidGlass.jsx";
import { useAuth } from "../../lib/authContext.jsx";
import {
  FESTIVAL_EDITIONS,
  computeTopScorers,
  getDefaultSettings,
  subscribeAdminRequests,
  subscribePublicCollection,
  subscribePublishedResults,
  subscribeSettings,
} from "../../lib/festivalService.js";
import { setTheme, useTheme } from "../../lib/themeStore.js";

const ROUTE_TITLES = {
  "/admin": "Command Overview",
  "/admin/teams": "Teams & Categories",
  "/admin/students": "Students & ID Cards",
  "/admin/programs": "Programs & Entries",
  "/admin/schedule": "Schedule & Stages",
  "/admin/announcements": "Announcements",
  "/admin/mark-entry": "Mark Entry",
  "/admin/results": "Results & Certificates",
  "/admin/finance": "Finance Ledger",
  "/admin/access": "Super Admin Access",
  "/admin/settings": "Institution Settings",
};

export default function PortalLayout() {
  const {
    user,
    isSuperAdmin,
    activeFestival,
    switchActiveFestival,
    signOut,
  } = useAuth();
  const [settings, setSettings] = useState(() =>
    getDefaultSettings(activeFestival),
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const [secretPanelOpen, setSecretPanelOpen] = useState(false);
  const [switchingEdition, setSwitchingEdition] = useState(false);
  const [pendingRequests, setPendingRequests] = useState([]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [results, setResults] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [layoutError, setLayoutError] = useState("");
  const theme = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setSettings(getDefaultSettings(activeFestival));
    const onSubErr = () => {};
    const u0 = subscribeSettings(activeFestival, setSettings, onSubErr);
    const u1 = subscribePublishedResults(activeFestival, setResults, 180, onSubErr);
    const u2 = subscribePublicCollection(activeFestival, "schedules", setSchedules, 120, onSubErr);
    return () => {
      u0();
      u1();
      u2();
    };
  }, [activeFestival]);

  useEffect(() => {
    if (!isSuperAdmin) {
      setPendingRequests([]);
      return undefined;
    }
    return subscribeAdminRequests((rows) => {
      setPendingRequests(rows.filter((r) => r.status === "pending"));
    });
  }, [isSuperAdmin]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (e.key === "Escape" && mobileOpen) {
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const topScorers = useMemo(() => computeTopScorers(results), [results]);

  const navGroups = [
    {
      heading: "Festival",
      items: [
        { to: "/admin", label: "Overview", icon: LayoutDashboard, end: true },
        { to: "/admin/teams", label: "Teams & Categories", icon: Layers },
        { to: "/admin/students", label: "Students & ID Cards", icon: Users },
        { to: "/admin/programs", label: "Programs & Entries", icon: ClipboardCheck },
        { to: "/admin/schedule", label: "Schedule & Stages", icon: Calendar },
        { to: "/admin/announcements", label: "Announcements", icon: Megaphone },
      ],
    },
    {
      heading: "Evaluation & Results",
      items: [
        { to: "/admin/mark-entry", label: "Mark Entry", icon: Award },
        { to: "/admin/results", label: "Results & Certificates", icon: Award },
      ],
    },
    {
      heading: "Administration",
      items: [
        { to: "/admin/finance", label: "Finance Ledger", icon: Wallet },
        ...(isSuperAdmin
          ? [
              {
                to: "/admin/access",
                label: "Super Admin Access",
                icon: Shield,
                badge: pendingRequests.length,
              },
            ]
          : []),
        { to: "/admin/settings", label: "Institution Settings", icon: Settings },
      ],
    },
  ];

  const currentTitle = ROUTE_TITLES[location.pathname] || "Workspace";
  const currentEdition =
    FESTIVAL_EDITIONS[activeFestival] || FESTIVAL_EDITIONS.jashne_rabeeh;

  const handleLogout = async () => {
    await signOut();
    navigate("/", { replace: true });
  };

  const handleSwitchEdition = async (targetId) => {
    if (targetId === activeFestival || switchingEdition) return;
    setSwitchingEdition(true);
    setLayoutError("");
    try {
      await switchActiveFestival(targetId);
    } catch (err) {
      setLayoutError(err?.message || "Could not switch festival edition.");
    } finally {
      setSwitchingEdition(false);
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between liquid-glass rounded-none border-y-0 border-l-0">
      <div className="overflow-y-auto">
        <div className="border-b border-[var(--color-line)] px-5 pr-12 lg:pr-5 py-4">
          <Link
            to="/"
            className="font-display text-lg font-bold text-[var(--color-sky-950)] block truncate"
          >
            {settings.instituteName}
          </Link>
          <p className="mt-0.5 font-mono text-[11px] text-[var(--color-ink-soft)] truncate">
            {isSuperAdmin ? "Super Admin" : "Admin"} · {currentEdition.label}
          </p>
        </div>

        <nav aria-label="Workspace navigation" className="px-3 py-4 space-y-5">
          {navGroups.map((group) => (
            <div key={group.heading}>
              <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-ink-soft)]">
                {group.heading}
              </p>
              <div className="mt-1.5 space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                          isActive
                            ? "liquid-glass-pill-active font-semibold"
                            : "text-[var(--color-ink)] hover:bg-[var(--color-surface)]"
                        }`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate flex-1">{item.label}</span>
                      {item.badge > 0 && (
                        <span className="font-mono text-xs font-bold tabular-nums text-amber-500">
                          {item.badge}
                        </span>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      <div className="border-t border-[var(--color-line)] divide-y divide-[var(--color-line)]">
        {/* Edition Vault */}
        <div className="px-4 py-3">
          <button
            type="button"
            onClick={() => setSecretPanelOpen((prev) => !prev)}
            className="flex w-full items-center justify-between text-xs font-semibold text-[var(--color-ink-soft)] hover:text-[var(--color-sky-900)]"
          >
            <span className="inline-flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
              <span>Edition Vault</span>
            </span>
            <span className="font-mono text-[11px] text-[var(--color-sky-700)]">
              {secretPanelOpen ? "Hide" : currentEdition.label}
            </span>
          </button>

          {secretPanelOpen && (
            <div className="mt-3 space-y-2">
              <p className="text-[11px] leading-snug text-[var(--color-ink-soft)]">
                Switch active edition. Public views sync automatically with full data isolation.
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {Object.values(FESTIVAL_EDITIONS).map((ed) => {
                  const selected = activeFestival === ed.id;
                  return (
                    <button
                      key={ed.id}
                      type="button"
                      disabled={switchingEdition}
                      onClick={() => handleSwitchEdition(ed.id)}
                      className={`rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        selected
                          ? "liquid-glass-pill-active"
                          : "liquid-glass-input text-[var(--color-ink)] hover:border-[var(--color-sky-700)]"
                      }`}
                    >
                      {ed.label}
                    </button>
                  );
                })}
              </div>
              {switchingEdition && (
                <p className="flex items-center gap-1.5 text-[11px] text-[var(--color-sky-700)]">
                  <RefreshCw className="h-3 w-3 animate-spin" />
                  <span>Switching festival edition...</span>
                </p>
              )}
            </div>
          )}
        </div>

        {/* Public Shortcuts + Account */}
        <div className="px-4 py-3 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <Link
              to="/"
              className="inline-flex items-center gap-1 font-medium text-[var(--color-ink-soft)] hover:text-[var(--color-sky-700)]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Public Hub</span>
            </Link>
            <Link
              to="/announcements"
              className="inline-flex items-center gap-1 font-medium text-[var(--color-ink-soft)] hover:text-[var(--color-sky-700)]"
            >
              <Megaphone className="h-3.5 w-3.5" />
              <span>Notices</span>
            </Link>
          </div>

          <div className="pt-1">
            <p className="truncate text-xs font-semibold text-[var(--color-ink)]">
              {user?.displayName || (isSuperAdmin ? "Super Administrator" : "Festival Admin")}
            </p>
            <p className="truncate font-mono text-[11px] text-[var(--color-ink-soft)]">
              {user?.email}
            </p>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl liquid-glass-input px-3 py-2 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-rose-500)] hover:text-[var(--color-rose-700)] whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex text-[var(--color-ink)] overflow-x-clip">
      {/* Persistent Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[82vw] h-full shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="absolute right-3 top-3 z-20 rounded-lg p-1.5 text-[var(--color-ink-soft)] hover:bg-[var(--color-surface)]"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 liquid-glass-nav px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-1.5 text-[var(--color-ink)] hover:bg-[var(--color-surface)] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-1.5 text-sm min-w-0">
              <span className="hidden sm:inline text-[var(--color-ink-soft)] truncate">
                {settings.festivalTitle}
              </span>
              <ChevronRight className="hidden sm:inline h-3.5 w-3.5 text-[var(--color-ink-soft)] shrink-0" />
              <h1 className="font-semibold text-[var(--color-ink)] truncate">
                {currentTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl liquid-glass-input px-3 py-1.5 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-sky-700)] whitespace-nowrap"
            >
              <Search className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
              <span className="hidden sm:inline">Quick Search</span>
              <kbd className="hidden md:inline font-mono text-[10px] text-[var(--color-ink-soft)]">
                Ctrl K
              </kbd>
            </button>

            <div
              role="group"
              aria-label="Display mode"
              className="inline-flex items-center gap-1 rounded-xl liquid-glass-input p-0.5 shrink-0"
            >
              <button
                type="button"
                onClick={() => setTheme("light")}
                aria-pressed={theme !== "dark"}
                aria-label="Switch to Light mode"
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                  theme !== "dark"
                    ? "liquid-glass-pill-active"
                    : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Light</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme("dark")}
                aria-pressed={theme === "dark"}
                aria-label="Switch to Dark mode"
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                  theme === "dark"
                    ? "liquid-glass-pill-active"
                    : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Dark</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {layoutError && (
            <div
              role="alert"
              className="rounded-xl border border-[var(--color-rose-500)]/40 bg-[var(--color-rose-100)] px-4 py-2.5 text-xs font-semibold text-[var(--color-rose-700)]"
            >
              {layoutError}
            </div>
          )}
          {isSuperAdmin &&
            pendingRequests.length > 0 &&
            location.pathname !== "/admin/access" && (
              <LiquidGlassPanel className="rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs">
                  <Shield className="h-4 w-4 text-amber-500 shrink-0" />
                  <span>
                    <strong className="font-semibold text-[var(--color-sky-950)]">
                      {pendingRequests.length} pending admin access{" "}
                      {pendingRequests.length === 1 ? "request" : "requests"}
                    </strong>{" "}
                    from{" "}
                    <span className="font-mono">{pendingRequests[0].email}</span>
                    {pendingRequests.length > 1
                      ? ` and ${pendingRequests.length - 1} more`
                      : ""}
                    .
                  </span>
                </div>
                <Link
                  to="/admin/access"
                  className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-pill-active px-3.5 py-1.5 text-xs font-semibold hover:brightness-105 whitespace-nowrap shrink-0"
                >
                  Review &amp; Decide
                </Link>
              </LiquidGlassPanel>
            )}
          <Outlet />
        </main>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        mode="admin"
        isSuperAdmin={isSuperAdmin}
        results={results}
        scorers={topScorers}
        schedules={schedules}
      />
    </div>
  );
}
