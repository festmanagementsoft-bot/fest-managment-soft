import { useEffect, useLayoutEffect, useMemo, useState } from "react";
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
  Settings,
  Shield,
  ShieldAlert,
  Sparkles,
  Sun,
  Users,
  Wallet,
  X,
} from "lucide-react";
import AdminAiAssistant from "../../components/AdminAiAssistant.jsx";
import { LiquidGlassPanel } from "../../components/LiquidGlass.jsx";
import { ActionFeedbackBanner } from "../../components/UiPrimitives.jsx";
import { useAuth } from "../../lib/authContext.jsx";
import { auth } from "../../lib/firebase.js";
import {
  FESTIVAL_EDITIONS,
  getDefaultSettings,
  subscribeAdminRequests,
  subscribeSettings,
} from "../../lib/festivalService.js";
import { setTheme, useTheme } from "../../lib/themeStore.js";

const ROUTE_TITLES = {
  "/admin": "Dashboard & Setup Guide",
  "/admin/teams": "1. Teams & Categories",
  "/admin/students": "2. Students & Chest Numbers",
  "/admin/programs": "3. Programs & Entries",
  "/admin/schedule": "4. Stage Schedule",
  "/admin/announcements": "5. Public Notices",
  "/admin/mark-entry": "6. Mark Entry",
  "/admin/results": "7. Results, Certificates & PDFs",
  "/admin/finance": "Finance Ledger",
  "/admin/access": "Admin Access",
  "/admin/security": "Security & Attack Monitor",
  "/admin/settings": "Settings & Logos",
};

export default function PortalLayout() {
  const {
    user,
    isSuperAdmin,
    isPrimarySuperAdmin,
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
  const [aiOpen, setAiOpen] = useState(false);
  const [securityAlert, setSecurityAlert] = useState({
    totalBlocked: 0,
    recentHighCount: 0,
    lastAttackAt: null,
  });
  const [layoutError, setLayoutError] = useState("");
  const theme = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [location.pathname]);

  useEffect(() => {
    setSettings(getDefaultSettings(activeFestival));
    setLayoutError("");
    const onSubErr = (err) => {
      if (err?.message) {
        setLayoutError(err.message);
      }
    };
    const u0 = subscribeSettings(activeFestival, setSettings, onSubErr);
    return () => {
      u0();
    };
  }, [activeFestival]);

  useEffect(() => {
    let cancelled = false;
    const pollSecurity = async () => {
      try {
        const token = await auth.currentUser?.getIdToken?.();
        if (!token) return;
        const resp = await fetch("/api/security/events", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!resp.ok) return;
        const payload = await resp.json();
        if (!cancelled) {
          setSecurityAlert({
            totalBlocked: Number(payload?.totalBlocked || 0),
            recentHighCount: Number(payload?.recentHighCount || 0),
            lastAttackAt: payload?.lastAttackAt || null,
          });
        }
      } catch {
        // Ignore transient offline error
      }
    };
    pollSecurity();
    const timer = setInterval(pollSecurity, 45_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [location.pathname]);

  useEffect(() => {
    if (!isPrimarySuperAdmin) {
      setPendingRequests([]);
      return undefined;
    }
    return subscribeAdminRequests((rows) => {
      setPendingRequests(rows.filter((r) => r.status === "pending"));
    });
  }, [isPrimarySuperAdmin]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setAiOpen((prev) => !prev);
      } else if (e.key === "Escape" && mobileOpen) {
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const navGroups = [
    {
      heading: "Start Here",
      items: [
        { to: "/admin", label: "Dashboard & Guide", icon: LayoutDashboard, end: true },
        { to: "/admin/settings", label: "Settings & Logos", icon: Settings },
      ],
    },
    {
      heading: "Festival Setup (Steps 1–5)",
      items: [
        { to: "/admin/teams", label: "1. Teams & Categories", icon: Layers },
        { to: "/admin/students", label: "2. Students & ID Cards", icon: Users },
        { to: "/admin/programs", label: "3. Programs & Entries", icon: ClipboardCheck },
        { to: "/admin/schedule", label: "4. Stage Schedule", icon: Calendar },
        { to: "/admin/announcements", label: "5. Public Notices", icon: Megaphone },
      ],
    },
    {
      heading: "Judging & Output (Steps 6–7)",
      items: [
        { to: "/admin/mark-entry", label: "6. Enter Marks", icon: Award },
        { to: "/admin/results", label: "7. Results & PDFs", icon: Award },
      ],
    },
    {
      heading: "Management",
      items: [
        { to: "/admin/finance", label: "Finance Ledger", icon: Wallet },
        {
          to: "/admin/security",
          label: "Security Monitor",
          icon: ShieldAlert,
          badge: securityAlert.totalBlocked,
        },
        ...(isSuperAdmin
          ? [
              {
                to: "/admin/access",
                label: "Admin Access",
                icon: Shield,
                badge: pendingRequests.length,
              },
            ]
          : []),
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
            {isPrimarySuperAdmin
              ? "Primary Super Admin"
              : isSuperAdmin
                ? "Super Admin"
                : "Admin"}{" "}
            · {currentEdition.label}
          </p>
        </div>

        <nav aria-label="Workspace navigation" className="px-3 py-4 space-y-5">
          {navGroups.map((group) => (
            <div key={group.heading}>
              <p className="px-3 text-xs font-semibold text-[var(--color-ink-soft)]">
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
                        `flex items-center gap-2.5 rounded-lg px-3 py-2 min-h-[38px] text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                          isActive
                            ? "liquid-glass-pill-active font-semibold"
                            : "text-[var(--color-ink)] hover:bg-[var(--color-surface-muted)]"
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
        {/* Switch Active Festival (Strictly Primary Super Admin Only) */}
        {isPrimarySuperAdmin && (
          <div className="px-4 py-3">
            <button
              type="button"
              onClick={() => setSecretPanelOpen((prev) => !prev)}
              className="flex w-full items-center justify-between text-xs font-semibold text-[var(--color-ink-soft)] hover:text-[var(--color-sky-900)]"
            >
              <span className="inline-flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                <span>Active Festival</span>
              </span>
              <span className="font-mono text-[11px] text-[var(--color-sky-700)]">
                {secretPanelOpen ? "Hide" : currentEdition.label}
              </span>
            </button>

            {secretPanelOpen && (
              <div className="mt-3 space-y-2">
                <p className="text-[11px] leading-snug text-[var(--color-ink-soft)]">
                  Switch which festival the admin panel and public site show. Each festival keeps completely separate data.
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
                        className={`rounded-lg px-2.5 py-2 min-h-[34px] text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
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
        )}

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
              className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg liquid-glass-input px-3 py-2 min-h-[38px] text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-rose-500)] hover:text-[var(--color-rose-700)] whitespace-nowrap"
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
      <aside className="hidden lg:block w-[264px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-[264px] max-w-[85vw] h-full shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="absolute right-2.5 top-2.5 z-20 inline-flex h-10 w-10 items-center justify-center rounded-lg text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)]"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 liquid-glass-nav border-x-0 border-t-0 px-4 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[var(--color-ink)] hover:bg-[var(--color-surface-muted)] lg:hidden shrink-0"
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
              onClick={() => setAiOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 min-h-[36px] text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-sky-700)] whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
              <span className="hidden sm:inline">Gemini AI</span>
              <kbd className="kbd-chip hidden md:inline">⌘J</kbd>
            </button>

            <div
              role="group"
              aria-label="Display mode"
              className="inline-flex items-center gap-1 rounded-lg liquid-glass-input p-0.5 shrink-0"
            >
              <button
                type="button"
                onClick={() => setTheme("light")}
                aria-pressed={theme !== "dark"}
                aria-label="Switch to Light mode"
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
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
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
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
          <ActionFeedbackBanner
            error={layoutError}
            onDismissError={() => setLayoutError("")}
          />
          {securityAlert.totalBlocked > 0 &&
            location.pathname !== "/admin/security" && (
              <LiquidGlassPanel className="rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 border-amber-500/35">
                <div className="flex items-center gap-2.5 text-xs">
                  <ShieldAlert className="h-4 w-4 text-amber-500 shrink-0" />
                  <span>
                    <strong className="font-semibold text-[var(--color-sky-950)]">
                      {securityAlert.totalBlocked} website security{" "}
                      {securityAlert.totalBlocked === 1 ? "event" : "events"} blocked
                    </strong>{" "}
                    by the application firewall
                    {securityAlert.recentHighCount > 0
                      ? ` (${securityAlert.recentHighCount} high-severity probe/payload blocks)`
                      : ""}
                    .
                  </span>
                </div>
                <Link
                  to="/admin/security"
                  className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3.5 py-2 min-h-[36px] text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
                >
                  Inspect Attack Log
                </Link>
              </LiquidGlassPanel>
            )}
          {isPrimarySuperAdmin &&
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
                  className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-pill-active px-3.5 py-2 min-h-[36px] text-xs font-semibold hover:brightness-105 whitespace-nowrap shrink-0"
                >
                  Review &amp; Decide
                </Link>
              </LiquidGlassPanel>
            )}
          <div key={location.pathname} className="liquid-page-enter-fade">
            <Outlet />
          </div>
        </main>
      </div>

      <AdminAiAssistant
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        activeFestival={activeFestival}
        festivalTitle={settings.festivalTitle}
      />
    </div>
  );
}
