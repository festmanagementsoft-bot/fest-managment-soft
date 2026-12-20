import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Award,
  Calendar,
  ChevronRight,
  ClipboardCheck,
  Command,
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
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  Sparkles,
  Sun,
  Trophy,
  UserCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import AdminAiAssistant from "../../components/AdminAiAssistant.jsx";
import { LiquidGlassPanel } from "../../components/LiquidGlass.jsx";
import { LogoStrip } from "../../components/PublicIdentityHeader.jsx";
import { ActionFeedbackBanner } from "../../components/UiPrimitives.jsx";
import {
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
import { setTheme, useTheme } from "../../lib/themeStore.js";

const SIDEBAR_COLLAPSED_KEY = "fms:admin-sidebar-collapsed";

const ROUTE_TITLES = {
  "/admin": "Dashboard & Control Center",
  "/admin/teams": "1. Teams & Categories",
  "/admin/students": "2. Students & Chest Nos",
  "/admin/programs": "3. Programs & Entries",
  "/admin/schedule": "4. Stage Schedule",
  "/admin/announcements": "5. Public Notices",
  "/admin/judges": "6. Judges Roster & Packets",
  "/admin/mark-entry": "7. Mark Entry & Queue",
  "/admin/results": "8. Results & Certificates",
  "/admin/top-scorers": "Top Scorers & Star/Pen",
  "/admin/exports": "Exports & Print Center",
  "/admin/finance": "Finance Ledger",
  "/admin/access": "Admin Access",
  "/admin/security": "Security & Attack Monitor",
  "/admin/settings": "Settings & Logos",
};

const ICON_BY_ROUTE = {
  "/admin": LayoutDashboard,
  "/admin/settings": Settings,
  "/admin/teams": Layers,
  "/admin/students": Users,
  "/admin/programs": ClipboardCheck,
  "/admin/schedule": Calendar,
  "/admin/announcements": Megaphone,
  "/admin/judges": UserCheck,
  "/admin/mark-entry": Award,
  "/admin/results": Award,
  "/admin/top-scorers": Trophy,
  "/admin/exports": Download,
  "/admin/finance": Wallet,
  "/admin/security": ShieldAlert,
  "/admin/access": Shield,
  "/live-display": Monitor,
  "/": ExternalLink,
};

function readCollapsedPreference() {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage?.getItem(SIDEBAR_COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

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
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() =>
    readCollapsedPreference(),
  );
  const [secretPanelOpen, setSecretPanelOpen] = useState(false);
  const [switchingEdition, setSwitchingEdition] = useState(false);
  const [pendingRequests, setPendingRequests] = useState([]);
  const [aiOpen, setAiOpen] = useState(false);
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

  const visibleNavItems = useMemo(
    () => getVisibleAdminNavItems(isSuperAdmin),
    [isSuperAdmin],
  );

  const quickJumpAllItems = useMemo(
    () => [...visibleNavItems, LIVE_DISPLAY_SHORTCUT_ITEM, PUBLIC_SHORTCUT_ITEM],
    [visibleNavItems],
  );

  const quickJumpUnifiedList = useMemo(() => {
    const pageMatches = filterQuickJumpItems(quickJumpAllItems, quickJumpQuery).map(
      (item) => ({
        id: `nav:${item.to}`,
        kind: "Page",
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
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setAiOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        if (quickJumpOpen) setQuickJumpOpen(false);
        if (mobileOpen) setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen, quickJumpOpen]);

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage?.setItem(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const navGroups = useMemo(() => {
    const groupOrder = [
      "Start Here",
      "Festival Setup (Steps 1–5)",
      "Judging & Output (Steps 6–8)",
      "Management",
    ];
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

  const renderSidebar = (compact = false) => (
    <div className="flex h-full flex-col justify-between liquid-glass-sidebar">
      <div className="overflow-y-auto overflow-x-hidden">
        <div
          className={`border-b border-[var(--color-line)] ${
            compact ? "px-2.5 py-3.5 flex flex-col items-center gap-2" : "px-4 pr-12 lg:pr-4 py-4"
          }`}
        >
          {compact ? (
            <Link
              to="/"
              title={`${settings.instituteName} · ${currentEdition.label}`}
              className="flex flex-col items-center"
            >
              <LogoStrip
                settings={settings}
                logos={logos}
                size="xs"
                showFallbackEmblem
                maxLogos={1}
              />
            </Link>
          ) : (
            <div className="flex items-center gap-3 min-w-0">
              <LogoStrip
                settings={settings}
                logos={logos}
                size="xs"
                showFallbackEmblem
                maxLogos={1}
              />
              <div className="min-w-0 flex-1">
                <Link
                  to="/"
                  className="font-display text-sm font-bold text-[var(--color-sky-950)] block truncate hover:text-[var(--color-sky-700)] transition-colors"
                >
                  {settings.instituteName}
                </Link>
                <p className="mt-0.5 font-mono text-[11px] text-[var(--color-ink-soft)] truncate">
                  {isPrimarySuperAdmin
                    ? "Primary Super Admin"
                    : isSuperAdmin
                      ? "Super Admin"
                      : "Admin"}
                </p>
              </div>
            </div>
          )}
        </div>

        <nav
          aria-label="Workspace navigation"
          className={compact ? "px-2 py-3 space-y-4" : "px-3 py-4 space-y-5"}
        >
          {navGroups.map((group) => (
            <div key={group.heading}>
              {!compact && (
                <p className="px-3 text-[11px] font-semibold tracking-wide text-[var(--color-ink-soft)]">
                  {group.heading}
                </p>
              )}
              <div className={compact ? "space-y-1" : "mt-1.5 space-y-0.5"}>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      title={item.label}
                      aria-label={item.label}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        `relative flex items-center ${
                          compact ? "justify-center px-0 py-2.5" : "gap-2.5 px-3 py-2"
                        } rounded-xl min-h-[38px] text-[13px] font-medium transition-all whitespace-nowrap shrink-0 ${
                          isActive
                            ? "liquid-glass-pill-active font-semibold"
                            : "text-[var(--color-ink)] hover:bg-[var(--color-surface-muted)]/75"
                        }`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {!compact && (
                        <>
                          <span className="truncate flex-1">{item.label}</span>
                          {item.badge > 0 && (
                            <span className="font-mono text-xs font-bold tabular-nums text-amber-500">
                              {item.badge}
                            </span>
                          )}
                        </>
                      )}
                      {compact && item.badge > 0 && (
                        <span
                          aria-hidden="true"
                          className="absolute right-2 top-1.5 h-2 w-2 rounded-full bg-amber-500"
                        />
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
        {isPrimarySuperAdmin && !compact && (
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
        <div className={compact ? "px-2 py-3 space-y-2" : "px-4 py-3 space-y-3"}>
          {compact ? (
            <div className="flex flex-col items-center gap-1.5">
              <Link
                to="/"
                title="Open Public Hub"
                aria-label="Open Public Hub"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-sky-700)]"
              >
                <ExternalLink className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                title={`Sign Out (${user?.email || "Admin"})`}
                aria-label="Sign Out"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg liquid-glass-input text-[var(--color-ink)] hover:border-[var(--color-rose-500)] hover:text-[var(--color-rose-700)]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 text-xs">
                <Link
                  to="/"
                  className="inline-flex items-center gap-1 font-medium text-[var(--color-ink-soft)] hover:text-[var(--color-sky-700)]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Public</span>
                </Link>
                <Link
                  to="/live-display"
                  className="inline-flex items-center gap-1 font-medium text-[var(--color-ink-soft)] hover:text-[var(--color-sky-700)]"
                >
                  <Monitor className="h-3.5 w-3.5" />
                  <span>Live Screen</span>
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
            </>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex text-[var(--color-ink)] overflow-x-clip">
      {/* Persistent Desktop Sidebar (Collapsible Rail) */}
      <aside
        className={`hidden lg:block shrink-0 sticky top-0 h-screen transition-[width] duration-200 ease-out ${
          sidebarCollapsed ? "w-[74px]" : "w-[264px]"
        }`}
      >
        {renderSidebar(sidebarCollapsed)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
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
            {renderSidebar(false)}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 liquid-glass-topbar px-4 sm:px-6">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[var(--color-ink)] hover:bg-[var(--color-surface-muted)] lg:hidden shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar for more table space"}
              className="hidden lg:inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-ink)] shrink-0 transition-colors"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>

            <div className="flex items-center gap-1.5 text-sm min-w-0">
              <span className="hidden md:inline text-[var(--color-ink-soft)] truncate">
                {settings.festivalTitle}
              </span>
              <ChevronRight className="hidden md:inline h-3.5 w-3.5 text-[var(--color-ink-soft)] shrink-0" />
              <h1 className="font-semibold text-[var(--color-ink)] truncate">
                {currentTitle}
              </h1>
              <span className="hidden xl:inline font-mono text-[11px] font-semibold text-[var(--color-sky-700)] ml-1 whitespace-nowrap shrink-0">
                · {currentEdition.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setQuickJumpQuery("");
                setQuickJumpOpen(true);
              }}
              aria-label="Universal Search & Quick Jump"
              title="Search programs, students, teams, or pages (⌘K)"
              className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 min-h-[36px] text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
            >
              <Command className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
              <span className="hidden sm:inline">Search</span>
              <kbd className="kbd-chip hidden md:inline">⌘K</kbd>
            </button>

            <button
              type="button"
              onClick={() => setAiOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 min-h-[36px] text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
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

        <main className="flex-1 p-4 pb-24 sm:p-6 lg:pb-6 max-w-[1380px] w-full mx-auto space-y-5">
          <ActionFeedbackBanner
            error={layoutError || dataError}
            onDismissError={() => {
              setLayoutError("");
              clearDataError();
            }}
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

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile quick workspace bar"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 liquid-glass-topbar border-t border-[var(--color-line)] px-1.5 py-1.5 flex items-center justify-around gap-1"
      >
        {MOBILE_BOTTOM_NAV_ITEMS.map((item) => {
          const Icon = ICON_BY_ROUTE[item.to] || LayoutDashboard;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center rounded-xl px-2 py-1 min-w-[54px] min-h-[44px] text-[10px] font-semibold transition-colors ${
                  isActive
                    ? "liquid-glass-pill-active"
                    : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                }`
              }
            >
              <Icon className="h-4 w-4 mb-0.5 shrink-0" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="More workspace screens"
          className="flex flex-col items-center justify-center rounded-xl px-2 py-1 min-w-[54px] min-h-[44px] text-[10px] font-semibold text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
        >
          <MoreHorizontal className="h-4 w-4 mb-0.5 shrink-0" />
          <span>More</span>
        </button>
      </nav>

      {/* Universal Admin Search & Quick Jump (⌘K) */}
      {quickJumpOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Universal Search & Workspace Jump"
          onClick={(e) => {
            if (e.target === e.currentTarget) setQuickJumpOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 p-4 pt-16 sm:pt-24 overflow-y-auto"
        >
          <div className="liquid-glass animate-surface-in w-full max-w-xl rounded-2xl overflow-hidden text-[var(--color-ink)] shadow-2xl">
            <div className="flex items-center gap-2.5 border-b border-[var(--color-line)] px-4 py-3">
              <Search className="h-4 w-4 text-[var(--color-sky-700)] shrink-0" />
              <input
                ref={quickJumpInputRef}
                type="text"
                value={quickJumpQuery}
                onChange={(e) => setQuickJumpQuery(e.target.value)}
                onKeyDown={handleQuickJumpKeyDown}
                placeholder="Search any program, chest no, student, team, result, or page..."
                className="w-full bg-transparent text-sm text-[var(--color-ink)] placeholder:text-[var(--color-ink-soft)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setQuickJumpOpen(false)}
                aria-label="Close Universal Search"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-96 overflow-y-auto p-2 space-y-1">
              {quickJumpUnifiedList.length === 0 ? (
                <p className="px-3 py-6 text-center text-xs text-[var(--color-ink-soft)]">
                  No program, student, team, or page matches "{quickJumpQuery}".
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
                      className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs transition-colors ${
                        active
                          ? "liquid-glass-pill-active font-semibold"
                          : "hover:bg-[var(--color-surface-muted)]/70"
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
                              active ? "opacity-85" : "text-[var(--color-ink-soft)]"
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
                            className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                              active
                                ? "bg-white/20 hover:bg-white/30"
                                : "liquid-glass-input hover:border-[var(--color-sky-700)]"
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
                            active ? "opacity-85" : "text-[var(--color-ink-soft)]"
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

            <div className="border-t border-[var(--color-line)] px-4 py-2 flex items-center justify-between text-[11px] text-[var(--color-ink-soft)]">
              <span>Search programs, #chestNo, students, or pages · ↑↓ Enter</span>
              <span className="font-mono">Esc to close</span>
            </div>
          </div>
        </div>
      )}

      <AdminAiAssistant
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        activeFestival={activeFestival}
        festivalTitle={settings.festivalTitle}
      />
    </div>
  );
}
