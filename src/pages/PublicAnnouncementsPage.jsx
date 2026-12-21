import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Megaphone, Pin, Search } from "lucide-react";
import { GlassIcon, LiquidGlassPanel } from "../components/LiquidGlass.jsx";
import PublicIdentityHeader from "../components/PublicIdentityHeader.jsx";
import { ActionFeedbackBanner, EmptyState } from "../components/UiPrimitives.jsx";
import { useAuth } from "../lib/authContext.jsx";
import {
  ANNOUNCEMENT_CATEGORIES,
  getCachedLogos,
  getCachedPublishedAnnouncements,
  getCachedSettings,
  subscribeLogos,
  subscribePublishedAnnouncements,
  subscribeSettings,
} from "../lib/festivalService.js";
import { safeExternalUrl } from "../lib/securityFirewall.js";

function formatAnnouncementTime(item) {
  if (item.dateLabel) return item.dateLabel;
  const ts = item.updatedAt?.toDate?.() || item.createdAt?.toDate?.();
  if (!ts) return "Published notice";
  return ts.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function PublicAnnouncementsPage() {
  const { activeFestival } = useAuth();
  const [settings, setSettings] = useState(() =>
    getCachedSettings(activeFestival),
  );
  const [logos, setLogos] = useState(() => getCachedLogos(activeFestival));
  const [announcements, setAnnouncements] = useState(
    () => getCachedPublishedAnnouncements(activeFestival, 100).items,
  );
  const [loading, setLoading] = useState(
    () => !getCachedPublishedAnnouncements(activeFestival, 100).hasCached,
  );
  const [loadError, setLoadError] = useState("");
  const [retryToken, setRetryToken] = useState(0);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    const cachedAnn = getCachedPublishedAnnouncements(activeFestival, 100);
    setLoading(!cachedAnn.hasCached);
    setLoadError("");
    setSettings(getCachedSettings(activeFestival));
    setLogos(getCachedLogos(activeFestival));
    setAnnouncements(cachedAnn.items);
    setCategoryFilter("all");

    const onSubError = () => {
      setLoadError("Unable to load announcements right now.");
      setLoading(false);
    };

    const u1 = subscribeSettings(activeFestival, setSettings, onSubError);
    const uLogos = subscribeLogos(activeFestival, setLogos, onSubError);
    const u2 = subscribePublishedAnnouncements(
      activeFestival,
      (rows) => {
        setAnnouncements(rows);
        setLoading(false);
      },
      100,
      onSubError,
    );
    const timer = setTimeout(() => setLoading(false), 1000);
    return () => {
      clearTimeout(timer);
      u1();
      uLogos();
      u2();
    };
  }, [activeFestival, retryToken]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return announcements.filter((a) => {
      if (categoryFilter !== "all" && a.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        a.title?.toLowerCase().includes(q) ||
        a.body?.toLowerCase().includes(q) ||
        a.category?.toLowerCase().includes(q)
      );
    });
  }, [announcements, categoryFilter, searchQuery]);

  const pinnedItems = useMemo(
    () => filtered.filter((a) => a.pinned),
    [filtered],
  );
  const regularItems = useMemo(
    () => filtered.filter((a) => !a.pinned),
    [filtered],
  );

  const hasFilters = categoryFilter !== "all" || searchQuery.trim() !== "";

  return (
    <>
      <PublicIdentityHeader
        settings={settings}
        logos={logos}
        subtitle="Official Public Announcements & Circulars"
        compact
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 pt-4 pb-16 space-y-8">
        <section className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--color-line)] pb-5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryFilter("all")}
              className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                categoryFilter === "all"
                  ? "liquid-glass-pill-active"
                  : "liquid-glass-input text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
              }`}
            >
              All ({announcements.length})
            </button>
            {ANNOUNCEMENT_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  categoryFilter === cat
                    ? "liquid-glass-pill-active"
                    : "liquid-glass-input text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72 shrink-0">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-[var(--color-sky-700)]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search notices..."
              aria-label="Search announcements"
              className="min-h-[42px] w-full rounded-xl liquid-glass-input py-2 pl-10 pr-4 text-xs font-medium text-[var(--color-ink)] placeholder:text-slate-600 dark:placeholder:text-slate-300"
            />
          </div>
        </section>

        <ActionFeedbackBanner
          error={loadError}
          onDismissError={() => setLoadError("")}
          onRetry={() => setRetryToken((t) => t + 1)}
        />

        {loading && announcements.length === 0 ? (
          <div className="space-y-4">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="liquid-glass h-28 rounded-2xl opacity-70"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <LiquidGlassPanel className="rounded-2xl">
            <EmptyState
              icon={Megaphone}
              title="No announcements available."
              description={
                announcements.length > 0
                  ? "Try clearing the search term or switching category."
                  : "Official updates, stage changes, and circulars published by the festival committee appear here automatically."
              }
              actionLabel={hasFilters ? "Clear filters" : ""}
              onAction={
                hasFilters
                  ? () => {
                      setCategoryFilter("all");
                      setSearchQuery("");
                    }
                  : undefined
              }
            />
          </LiquidGlassPanel>
        ) : (
          <div className="space-y-8">
            {pinnedItems.length > 0 && (
              <section aria-label="Pinned circulars" className="space-y-4">
                <div className="flex items-center gap-3">
                  <GlassIcon icon={Pin} tone="sky" size="sm" />
                  <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
                    Pinned Notices
                  </h2>
                </div>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  {pinnedItems.map((item) => (
                    <LiquidGlassPanel
                      as="article"
                      interactive
                      key={item.id}
                      className="rounded-[24px] p-6 flex flex-col justify-between gap-4 min-w-0"
                    >
                      <div className="space-y-2.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-ink-soft)]">
                          <Pin className="h-3.5 w-3.5 text-[var(--color-sky-700)] shrink-0" />
                          <span
                            className={`font-semibold ${
                              item.category === "Urgent"
                                ? "text-[var(--color-rose-700)]"
                                : "text-[var(--color-ink)]"
                            }`}
                          >
                            {item.category}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatAnnouncementTime(item)}
                          </span>
                        </div>

                        <h3 className="font-display text-2xl font-bold leading-snug text-[var(--color-sky-950)] text-balance">
                          {item.title}
                        </h3>

                        <p className="text-sm leading-relaxed text-[var(--color-ink-soft)] whitespace-pre-line break-words max-w-prose">
                          {item.body}
                        </p>
                      </div>

                      {safeExternalUrl(item.attachmentUrl) && (
                        <div className="pt-3 border-t border-[var(--color-line)]">
                          <a
                            href={safeExternalUrl(item.attachmentUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-sky-700)] hover:underline"
                          >
                            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                            <span>{item.attachmentLabel || "Open Attachment"}</span>
                          </a>
                        </div>
                      )}
                    </LiquidGlassPanel>
                  ))}
                </div>
              </section>
            )}

            {regularItems.length > 0 && (
              <section aria-label="Latest notices" className="space-y-4">
                {pinnedItems.length > 0 && (
                  <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
                    Recent Updates
                  </h2>
                )}
                <LiquidGlassPanel className="divide-y divide-[var(--color-line)] rounded-[24px] overflow-hidden">
                  {regularItems.map((item) => (
                    <article
                      key={item.id}
                      className="p-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="min-w-0 max-w-prose space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-ink-soft)]">
                          <span
                            className={`font-semibold ${
                              item.category === "Urgent"
                                ? "text-[var(--color-rose-700)]"
                                : "text-[var(--color-sky-700)]"
                            }`}
                          >
                            {item.category}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatAnnouncementTime(item)}
                          </span>
                        </div>
                        <h3 className="font-display text-xl sm:text-2xl font-bold text-[var(--color-sky-950)]">
                          {item.title}
                        </h3>
                        <p className="text-sm leading-relaxed text-[var(--color-ink-soft)] whitespace-pre-line break-words">
                          {item.body}
                        </p>
                      </div>

                      {safeExternalUrl(item.attachmentUrl) && (
                        <a
                          href={safeExternalUrl(item.attachmentUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg liquid-glass-input px-4 py-2 text-xs font-semibold text-[var(--color-sky-700)] hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0 self-start"
                        >
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                          <span>{item.attachmentLabel || "Open Document"}</span>
                        </a>
                      )}
                    </article>
                  ))}
                </LiquidGlassPanel>
              </section>
            )}
          </div>
        )}
      </main>
    </>
  );
}
