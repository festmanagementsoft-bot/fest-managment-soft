import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Megaphone, Pin, Search } from "lucide-react";
import CommandPalette from "../components/CommandPalette.jsx";
import { LiquidGlassPanel } from "../components/LiquidGlass.jsx";
import PublicHeader, { PublicFooter } from "../components/PublicHeader.jsx";
import PublicIdentityHeader from "../components/PublicIdentityHeader.jsx";
import { useAuth } from "../lib/authContext.jsx";
import {
  ANNOUNCEMENT_CATEGORIES,
  getDefaultSettings,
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
    getDefaultSettings(activeFestival),
  );
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    setLoading(true);
    setLoadError("");
    setSettings(getDefaultSettings(activeFestival));
    setAnnouncements([]);
    setCategoryFilter("all");

    const onSubError = () => {
      setLoadError("Unable to load announcements right now.");
      setLoading(false);
    };

    const u1 = subscribeSettings(activeFestival, setSettings, onSubError);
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
      u2();
    };
  }, [activeFestival]);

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

  return (
    <div className="min-h-screen flex flex-col text-[var(--color-ink)] overflow-x-clip">
      <PublicHeader
        brandTitle={settings.festivalTitle}
        onOpenSearch={() => setPaletteOpen(true)}
      />

      <PublicIdentityHeader
        settings={settings}
        subtitle="Official Public Announcements & Circulars"
        compact
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 pt-4 pb-16 space-y-8">
        {/* Search & Category Controls */}
        <section className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--color-line)] pb-5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryFilter("all")}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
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
                className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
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
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-soft)]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search notices..."
              aria-label="Search announcements"
              className="w-full rounded-xl liquid-glass-input py-2 pl-10 pr-4 text-xs text-[var(--color-ink)] placeholder:text-[var(--color-ink-soft)]"
            />
          </div>
        </section>

        {loadError && (
          <div className="rounded-2xl border border-[var(--color-rose-500)]/40 bg-[var(--color-rose-100)] px-4 py-2.5 text-xs font-semibold text-[var(--color-rose-700)]">
            {loadError}
          </div>
        )}

        {loading && announcements.length === 0 ? (
          <div className="space-y-4">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="liquid-glass h-28 rounded-3xl opacity-70"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <LiquidGlassPanel className="rounded-3xl p-12 text-center">
            <Megaphone className="mx-auto h-6 w-6 text-[var(--color-sky-700)]" />
            <h2 className="mt-3 font-display text-2xl font-bold text-[var(--color-sky-950)]">
              No announcements available.
            </h2>
            <p className="mt-1 text-xs text-[var(--color-ink-soft)]">
              {announcements.length > 0
                ? "Try clearing the search term or switching category."
                : "Official updates, stage changes, and circulars published by the festival committee appear here automatically."}
            </p>
          </LiquidGlassPanel>
        ) : (
          <div className="space-y-8">
            {pinnedItems.length > 0 && (
              <section aria-label="Pinned circulars" className="space-y-4">
                <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
                  Pinned Notices
                </h2>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  {pinnedItems.map((item) => (
                    <LiquidGlassPanel
                      as="article"
                      key={item.id}
                      className="rounded-3xl p-6 flex flex-col justify-between gap-4 min-w-0"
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
                <LiquidGlassPanel className="divide-y divide-[var(--color-line)] rounded-3xl overflow-hidden">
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
                          className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-input px-4 py-2 text-xs font-semibold text-[var(--color-sky-700)] hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0 self-start"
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

      <PublicFooter settings={settings} />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        mode="public"
      />
    </div>
  );
}
