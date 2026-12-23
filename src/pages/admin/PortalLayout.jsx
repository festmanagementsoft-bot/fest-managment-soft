import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Award,
  BookOpen,
  Calendar,
  ClipboardCheck,
  Download,
  ExternalLink,
  KeyRound,
  Layers,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Monitor,
  Moon,
  MoreHorizontal,
  RefreshCw,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  Sun,
  Trophy,
  UserCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { LogoStrip } from "../../components/PublicIdentityHeader.jsx";
import { ActionFeedbackBanner } from "../../components/UiPrimitives.jsx";
import {
  EXTRA_PORTAL_SHORTCUTS,
  filterQuickJumpItems,
  getVisibleAdminNavItems,
  LIVE_DISPLAY_SHORTCUT_ITEM,
  MOBILE_BOTTOM_NAV_ITEMS,
  PUBLIC_SHORTCUT_ITEM,
} from "../../lib/adminNavigation.ts";
import { useAuth } from "../../lib/authContext.jsx";
import { auth } from "../../lib/firebase.js";
import {
  FESTIVAL_EDITIONS,
  subscribeAdminRequests,
} from "../../lib/festivalService.js";
import {
  AdminFestivalDataProvider,
  useAdminFestivalData,
} from "../../lib/adminDataContext.jsx";
import { buildUniversalAdminSearchResults } from "../../lib/meladAdminAnalytics.ts";
import { cleanMetadataField } from "../../lib/headerFormatting.ts";
import { setTheme, useTheme } from "../../lib/themeStore.js";

const ROUTE_TITLES = {
  "/admin": "Dashboard",
  "/admin/teams": "Teams & Categories",
  "/admin/students": "Students",
  "/admin/programs": "Programs",
  "/admin/schedule": "Schedule Management",
  "/admin/judges": "Judges",
  "/admin/mark-entry": "Mark Entry",
  "/admin/results": "Results",
  "/admin/top-scorers": "Top Scorers",
  "/admin/exports": "Exports",
  "/admin/finance": "Finance",
  "/admin/settings": "Settings",
  "/admin/announcements": "Notices",
  "/admin/guide": "How It Works",
  "/admin/security": "Security Monitor",
  "/admin/access": "Admin Access",
};

const ICON_BY_ROUTE = {
  "/admin": LayoutDashboard,
  "/admin/teams": Layers,
  "/admin/students": Users,
  "/admin/programs": ClipboardCheck,
  "/admin/schedule": Calendar,
  "/admin/judges": UserCheck,
  "/admin/mark-entry": Award,
  "/admin/results": Trophy,
  "/admin/top-scorers": Trophy,
  "/admin/exports": Download,
  "/admin/finance": Wallet,
  "/admin/settings": Settings,
  "/admin/announcements": Megaphone,
  "/admin/guide": BookOpen,
  "/admin/security": ShieldAlert,
  "/admin/access": Shield,
  "/live-display": Monitor,
  "/team-point-poster": Trophy,
  "/certificate-studio": Award,
  "/leader-portal": Users,
  "/judge-portal": UserCheck,
  "/finance-access": Wallet,
  "/": ExternalLink,
};

function getBadgeCount(badgeKey, securityBlocked, pendingRequestCount) {
  if (badgeKey === "security") return securityBlocked;
  if (badgeKey === "pendingRequests") return pendingRequestCount;
  return 0;
}

export default function PortalLayout() {
  const { activeFestival } = useAuth();
  return (
    <AdminFestivalDataProvider activeFestival={activeFestival}>
      <PortalLayoutShell />
    </AdminFestivalDataProvider>
  );
}

function PortalLayoutShell() {
  const {
    user,
    isSuperAdmin,
    isPrimarySuperAdmin,
    activeFestival,
    switchActiveFestival,
    signOut,
  } = useAuth();
  const {
    settings,
    logos,
    teams,
    students,
    programs,
    results,
    error: dataError,
    clearError: clearDataError,
  } = useAdminFestivalData();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [editionMenuOpen, setEditionMenuOpen] = useState(false);
  const [switchingEdition, setSwitchingEdition] = useState(false);
  const [pendingRequests, setPendingRequests] = useState([]);
  const [quickJumpOpen, setQuickJumpOpen] = useState(false);
  const [quickJumpQuery, setQuickJumpQuery] = useState("");
  const [quickJumpIndex, setQuickJumpIndex] = useState(0);
  const quickJumpInputRef = useRef(null);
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
    setLayoutError("");
  }, [activeFestival]);

  // Prefetch admin workspace chunks smoothly once mounted so route transitions feel instant
  useEffect(() => {
    const timer = setTimeout(() => {
      void import("./OverviewPage.jsx");
      void import("./TeamsCategoriesPage.jsx");
      void import("./StudentsPortalPage.jsx");
      void import("./ProgramsEntriesPage.jsx");
      void import("./ScheduleStagesPage.jsx");
      void import("./JudgesAdminPage.jsx");
      void import("./MarkEntryPage.jsx");
      void import("./ResultsCertificatesPage.jsx");
      void import("./TopScorersPage.jsx");
      void import("./ExportsHubPage.jsx");
    }, 150);
    return () => clearTimeout(timer);
  }, []);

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
        // Ignore offline/network pause
      }
    };
    pollSecurity();
    const timer = setInterval(pollSecurity, 60_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!isPrimarySuperAdmin) {
      setPendingRequests([]);
      return undefined;
    }
    return subscribeAdminRequests((rows) => {
      setPendingRequests(rows.filter((r) => r.status === "pending"));
    });
  }, [isPrimarySuperAdmin]);

  const visibleNavItems = useMemo(
    () => getVisibleAdminNavItems(isSuperAdmin),
    [isSuperAdmin],
  );

  const quickJumpAllItems = useMemo(
    () => [
      ...visibleNavItems,
      ...EXTRA_PORTAL_SHORTCUTS,
      LIVE_DISPLAY_SHORTCUT_ITEM,
      PUBLIC_SHORTCUT_ITEM,
    ],
    [visibleNavItems],
  );

  const quickJumpUnifiedList = useMemo(() => {
    const pageMatches = filterQuickJumpItems(quickJumpAllItems, quickJumpQuery).map(
      (item) => ({
        id: `nav:${item.to}`,
        kind: "Module",
        title: item.label,
        subtitle: item.group,
        to: item.to,
        badgeKey: item.badgeKey,
      }),
    );

    const trimmed = quickJumpQuery.trim();
    if (!trimmed) {
      return pageMatches;
    }

    const entityHits = buildUniversalAdminSearchResults(trimmed, {
      programs,
      students,
      teams,
      results,
    }).map((hit) => ({
      id: hit.id,
      kind: hit.kind,
      title: hit.title,
      subtitle: hit.subtitle,
      to: hit.to,
      secondaryTo: hit.secondaryTo,
      secondaryLabel: hit.secondaryLabel,
    }));

    return [...entityHits, ...pageMatches].slice(0, 24);
  }, [quickJumpAllItems, quickJumpQuery, programs, students, teams, results]);

  useEffect(() => {
    setQuickJumpIndex(0);
  }, [quickJumpQuery, quickJumpOpen]);

  useEffect(() => {
    if (!quickJumpOpen) return;
    const id = requestAnimationFrame(() => {
      quickJumpInputRef.current?.focus();
    });
    return () => cancelAnimationFrame(id);
  }, [quickJumpOpen]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQuickJumpQuery("");
        setQuickJumpOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        if (quickJumpOpen) setQuickJumpOpen(false);
        if (mobileOpen) setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen, quickJumpOpen]);

  const navGroups = useMemo(() => {
    const groupOrder = ["Workspace", "Tools & Governance"];
    return groupOrder
      .map((heading) => ({
        heading,
        items: visibleNavItems
          .filter((item) => item.group === heading)
          .map((item) => ({
            ...item,
            icon: ICON_BY_ROUTE[item.to] || LayoutDashboard,
            badge: getBadgeCount(
              item.badgeKey,
              securityAlert.totalBlocked,
              pendingRequests.length,
            ),
          })),
      }))
      .filter((g) => g.items.length > 0);
  }, [visibleNavItems, securityAlert.totalBlocked, pendingRequests.length]);

  const currentTitle = ROUTE_TITLES[location.pathname] || "Admin Dashboard";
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

  const handleQuickJumpSelect = (item, targetRoute) => {
    if (!item) return;
    setQuickJumpOpen(false);
    setQuickJumpQuery("");
    navigate(targetRoute || item.to);
  };

  const handleQuickJumpKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setQuickJumpIndex((prev) =>
        quickJumpUnifiedList.length > 0
          ? (prev + 1) % quickJumpUnifiedList.length
          : 0,
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setQuickJumpIndex((prev) =>
        quickJumpUnifiedList.length > 0
          ? (prev - 1 + quickJumpUnifiedList.length) % quickJumpUnifiedList.length
          : 0,
      );
    } else if (e.key === "Enter" && quickJumpUnifiedList[quickJumpIndex]) {
      e.preventDefault();
      handleQuickJumpSelect(quickJumpUnifiedList[quickJumpIndex]);
    }
  };

  const renderSidebar = () => (
    <div className="flex h-full flex-col justify-between melad-admin-sidebar">
      <div className="flex flex-col flex-1 min-h-0">
        {/* Brand Header (Matches melad-software #0f172a sidebar-brand) */}
        <div className="h-[72px] px-5 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <Link to="/" className="flex items-center gap-3 min-w-0 group">
            <LogoStrip
              settings={settings}
              logos={logos}
              size="xs"
              showFallbackEmblem
              maxLogos={1}
            />
            <div className="min-w-0">
              <p className="font-display text-[15px] font-extrabold text-white truncate group-hover:text-violet-300 transition-colors">
                {cleanMetadataField(settings.instituteName, 140) || "Admin Portal"}
              </p>
              <p className="text-[11px] font-medium text-slate-400 truncate">
                {currentEdition.label}
              </p>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close sidebar menu"
            className="md:hidden inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Links (Official melad-software grouped dark list) */}
        <nav
          aria-label="Admin workspace navigation"
          className="flex-1 overflow-y-auto px-3 py-4 space-y-5"
        >
          {navGroups.map((group) => (
            <div key={group.heading}>
              <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {group.heading}
              </p>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        `melad-admin-nav-item gap-2.5 px-3 min-h-[40px] whitespace-nowrap ${
                          isActive ? "active" : ""
                        }`
                      }
                    >
                      <Icon className="h-[18px] w-[18px] shrink-0" />
                      <span className="truncate flex-1">{item.label}</span>
                      {item.badge > 0 && (
                        <span className="rounded-full bg-rose-500 px-2 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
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

      {/* Sidebar Bottom Desk & Edition Control */}
      <div className="border-t border-white/10 bg-slate-950/40 shrink-0">
        {isPrimarySuperAdmin && (
          <div className="px-4 py-3 border-b border-white/10">
            <button
              type="button"
              onClick={() => setEditionMenuOpen((prev) => !prev)}
              className="flex w-full items-center justify-between text-xs font-semibold text-slate-300 hover:text-white"
            >
              <span className="inline-flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5 text-violet-400" />
                <span>Edition</span>
              </span>
              <span className="font-mono text-[11px] text-violet-300">
                {editionMenuOpen ? "Close" : currentEdition.label}
              </span>
            </button>

            {editionMenuOpen && (
              <div className="mt-2.5 space-y-2">
                <div className="grid grid-cols-2 gap-1.5">
                  {Object.values(FESTIVAL_EDITIONS).map((ed) => {
                    const selected = activeFestival === ed.id;
                    return (
                      <button
                        key={ed.id}
                        type="button"
                        disabled={switchingEdition}
                        onClick={() => handleSwitchEdition(ed.id)}
                        className={`rounded-md px-2 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          selected
                            ? "bg-violet-600 text-white"
                            : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                        }`}
                      >
                        {ed.label}
                      </button>
                    );
                  })}
                </div>
                {switchingEdition && (
                  <p className="flex items-center gap-1.5 text-[11px] text-violet-300">
                    <RefreshCw className="h-3 w-3 animate-spin" />
                    <span>Switching edition...</span>
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <div className="px-4 py-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <Link
              to="/"
              className="inline-flex items-center gap-1 font-medium text-slate-400 hover:text-white"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Public Portal</span>
            </Link>
            <Link
              to="/live-display"
              className="inline-flex items-center gap-1 font-medium text-slate-400 hover:text-white"
            >
              <Monitor className="h-3.5 w-3.5" />
              <span>Live Screen</span>
            </Link>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-white">
                {user?.displayName || (isSuperAdmin ? "Super Admin" : "Admin")}
              </p>
              <p className="truncate font-mono text-[10px] text-slate-400">
                {user?.email}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign Out"
              aria-label="Sign Out"
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-rose-500/35 bg-rose-500/15 px-2.5 text-xs font-semibold text-rose-300 hover:bg-rose-500 hover:text-white transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Exit</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="melad-admin-shell min-h-screen flex overflow-x-clip">
      {/* Persistent Desktop Sidebar — Always open on desktop (270px) */}
      <aside className="hidden md:block w-[270px] shrink-0 sticky top-0 h-screen">
        {renderSidebar()}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-[268px] max-w-[86vw] h-full shadow-2xl">
            {renderSidebar()}
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Clean White SaaS Topbar (Matches melad-software .topbar) */}
        <header className="melad-admin-topbar sticky top-0 z-20 flex h-[64px] items-center justify-between gap-4 px-4 sm:px-7">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 md:hidden shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <h1 className="font-display text-lg sm:text-xl font-extrabold text-[var(--color-ink)] truncate">
                  {currentTitle}
                </h1>
                <span className="hidden sm:inline-flex items-center rounded-md bg-violet-50 dark:bg-violet-500/15 border border-violet-200 dark:border-violet-500/30 px-2 py-0.5 font-mono text-[11px] font-bold text-violet-700 dark:text-violet-300 whitespace-nowrap shrink-0">
                  {currentEdition.label}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isPrimarySuperAdmin && pendingRequests.length > 0 && (
              <Link
                to="/admin/access"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-500/15 dark:border-amber-500/35 px-2.5 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 whitespace-nowrap"
              >
                <Shield className="h-3.5 w-3.5" />
                <span>{pendingRequests.length} Pending</span>
              </Link>
            )}

            <button
              type="button"
              onClick={() => {
                setQuickJumpQuery("");
                setQuickJumpOpen(true);
              }}
              aria-label="Search workspace"
              title="Search programs, students, teams (⌘K)"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 min-h-[36px] text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-violet-400 transition-colors whitespace-nowrap"
            >
              <Search className="h-3.5 w-3.5 text-slate-400" />
              <span className="hidden sm:inline">Search...</span>
              <kbd className="hidden md:inline rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              aria-label={theme === "dark" ? "Switch to Light theme" : "Switch to Dark theme"}
              title={theme === "dark" ? "Light mode" : "Dark mode"}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-violet-400 transition-colors"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>
        </header>

        {/* Workspace Container */}
        <main className="flex-1 p-4 pb-6 sm:p-6 max-w-[1440px] w-full mx-auto space-y-5">
          <ActionFeedbackBanner
            error={layoutError || dataError}
            onDismissError={() => {
              setLayoutError("");
              clearDataError();
            }}
          />
          <Outlet />
        </main>

        <footer className="melad-dashboard-footer px-6 py-4 pb-24 md:pb-5 text-center text-xs font-medium">
          © JK HIMAMI. All Rights Reserved.
        </footer>
      </div>

      {/* Mobile Bottom Nav Bar (5 items: Home, Teams, Students, Programs, More) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 melad-admin-topbar border-t px-2 py-1 grid grid-cols-5 items-center gap-1"
      >
        {MOBILE_BOTTOM_NAV_ITEMS.map((item) => {
          const Icon = ICON_BY_ROUTE[item.to] || LayoutDashboard;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center rounded-lg px-1.5 py-1 min-h-[44px] text-[10px] font-semibold transition-colors ${
                  isActive
                    ? "bg-violet-600 text-white"
                    : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`
              }
            >
              <Icon className="h-4 w-4 mb-0.5 shrink-0" />
              <span className="truncate max-w-full">{item.label}</span>
            </NavLink>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="More workspace modules"
          className="flex flex-col items-center justify-center rounded-lg px-1.5 py-1 min-h-[44px] text-[10px] font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400"
        >
          <MoreHorizontal className="h-4 w-4 mb-0.5 shrink-0" />
          <span>More</span>
        </button>
      </nav>

      {/* Quick Search Dialog (⌘K) */}
      {quickJumpOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Search Programs, Students, Teams or Pages"
          onClick={(e) => {
            if (e.target === e.currentTarget) setQuickJumpOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 p-4 pt-16 sm:pt-24 overflow-y-auto"
        >
          <div className="liquid-glass w-full max-w-xl rounded-xl overflow-hidden text-[var(--color-ink)] shadow-2xl">
            <div className="flex items-center gap-2.5 border-b border-[var(--color-line)] px-4 py-3">
              <Search className="h-4 w-4 text-violet-600 shrink-0" />
              <input
                ref={quickJumpInputRef}
                type="text"
                value={quickJumpQuery}
                onChange={(e) => setQuickJumpQuery(e.target.value)}
                onKeyDown={handleQuickJumpKeyDown}
                placeholder="Search #101 program, chest no, student, team, or module..."
                className="w-full bg-transparent text-sm text-[var(--color-ink)] placeholder:text-[var(--color-ink-soft)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setQuickJumpOpen(false)}
                aria-label="Close Search"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-96 overflow-y-auto p-2 space-y-1">
              {quickJumpUnifiedList.length === 0 ? (
                <p className="px-3 py-6 text-center text-xs text-[var(--color-ink-soft)]">
                  No matching program, student, team, or module for "{quickJumpQuery}".
                </p>
              ) : (
                quickJumpUnifiedList.map((item, idx) => {
                  const Icon = ICON_BY_ROUTE[item.to.split("?")[0]] || Search;
                  const active = idx === quickJumpIndex;
                  const badge = getBadgeCount(
                    item.badgeKey,
                    securityAlert.totalBlocked,
                    pendingRequests.length,
                  );
                  return (
                    <div
                      key={item.id}
                      onMouseEnter={() => setQuickJumpIndex(idx)}
                      className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs transition-colors ${
                        active
                          ? "bg-violet-600 text-white font-semibold"
                          : "hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleQuickJumpSelect(item)}
                        className="flex flex-1 items-center gap-2.5 min-w-0 text-left"
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold">{item.title}</p>
                          <p
                            className={`truncate text-[11px] ${
                              active ? "text-violet-100" : "text-[var(--color-ink-soft)]"
                            }`}
                          >
                            {item.subtitle}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {item.secondaryTo && item.secondaryLabel && (
                          <button
                            type="button"
                            onClick={() =>
                              handleQuickJumpSelect(item, item.secondaryTo)
                            }
                            className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                              active
                                ? "bg-white/20 hover:bg-white/30 text-white"
                                : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                            }`}
                          >
                            {item.secondaryLabel} →
                          </button>
                        )}
                        {badge > 0 && (
                          <span className="font-mono text-[11px] font-bold text-amber-500">
                            {badge}
                          </span>
                        )}
                        <span
                          className={`text-[10px] font-mono ${
                            active ? "text-violet-100" : "text-[var(--color-ink-soft)]"
                          }`}
                        >
                          {item.kind}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
