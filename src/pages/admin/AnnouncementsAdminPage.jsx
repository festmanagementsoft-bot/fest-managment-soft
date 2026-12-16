import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ExternalLink,
  Eye,
  EyeOff,
  Megaphone,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { Link } from "react-router-dom";
import AdminPageGuide from "../../components/AdminPageGuide.jsx";
import { LiquidGlassPanel } from "../../components/LiquidGlass.jsx";
import {
  ActionFeedbackBanner,
  ConfirmModal,
  EmptyState,
  StatusTag,
} from "../../components/UiPrimitives.jsx";
import { useAuth } from "../../lib/authContext.jsx";
import {
  ANNOUNCEMENT_CATEGORIES,
  deleteAnnouncement,
  listCollectionOnce,
  saveAnnouncement,
} from "../../lib/festivalService.js";
import { safeExternalUrl } from "../../lib/securityFirewall.js";

const EMPTY_ANNOUNCEMENT = {
  id: "",
  title: "",
  body: "",
  category: "General",
  dateLabel: "",
  attachmentLabel: "",
  attachmentUrl: "",
  pinned: false,
  published: true,
};

export default function AnnouncementsAdminPage() {
  const { activeFestival } = useAuth();
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(EMPTY_ANNOUNCEMENT);
  const [editing, setEditing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const loadAnnouncements = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const rows = await listCollectionOnce(
        activeFestival,
        "announcements",
        [],
        120,
      );
      rows.sort((a, b) => {
        if (Boolean(b.pinned) !== Boolean(a.pinned)) {
          return b.pinned ? 1 : -1;
        }
        const ta = a.updatedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0;
        const tb = b.updatedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0;
        return tb - ta;
      });
      setAnnouncements(rows);
    } catch (err) {
      setErrorMsg(err?.message || "Failed to load announcements.");
    } finally {
      setLoading(false);
    }
  }, [activeFestival]);

  useEffect(() => {
    setForm(EMPTY_ANNOUNCEMENT);
    setEditing(false);
    setSearchQuery("");
    setCatFilter("all");
    setConfirmTarget(null);
    setStatusMsg("");
    setErrorMsg("");
    loadAnnouncements();
  }, [activeFestival, loadAnnouncements]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return announcements.filter((item) => {
      if (catFilter !== "all" && item.category !== catFilter) return false;
      if (!q) return true;
      return (
        item.title?.toLowerCase().includes(q) ||
        item.body?.toLowerCase().includes(q) ||
        item.dateLabel?.toLowerCase().includes(q)
      );
    });
  }, [announcements, catFilter, searchQuery]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatusMsg("");
    setErrorMsg("");
    setSaving(true);
    try {
      await saveAnnouncement(activeFestival, form.id, form, !editing);
      setStatusMsg(
        editing
          ? "Announcement updated."
          : form.published
            ? "Announcement published to the public notice board."
            : "Draft announcement saved.",
      );
      setForm(EMPTY_ANNOUNCEMENT);
      setEditing(false);
      await loadAnnouncements();
    } catch (err) {
      setErrorMsg(err?.message || "Unable to save announcement.");
    } finally {
      setSaving(false);
    }
  };

  const handleQuickToggle = async (item, field) => {
    setStatusMsg("");
    setErrorMsg("");
    try {
      const nextVal = !Boolean(item[field]);
      await saveAnnouncement(
        activeFestival,
        item.id,
        { ...item, [field]: nextVal },
        false,
      );
      setStatusMsg(
        field === "pinned"
          ? nextVal
            ? "Pinned announcement to top."
            : "Unpinned announcement."
          : nextVal
            ? "Announcement is now live on public notice board."
            : "Announcement moved to drafts.",
      );
      await loadAnnouncements();
    } catch (err) {
      setErrorMsg(err?.message || "Could not update announcement.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmTarget) return;
    setDeleting(true);
    setStatusMsg("");
    setErrorMsg("");
    try {
      await deleteAnnouncement(activeFestival, confirmTarget.id);
      if (editing && form.id === confirmTarget.id) {
        setForm(EMPTY_ANNOUNCEMENT);
        setEditing(false);
      }
      setStatusMsg(`Deleted announcement "${confirmTarget.title}".`);
      setConfirmTarget(null);
      await loadAnnouncements();
    } catch (err) {
      setErrorMsg(err?.message || "Could not delete announcement.");
    } finally {
      setDeleting(false);
    }
  };

  const publishedCount = announcements.filter((a) => a.published).length;
  const pinnedCount = announcements.filter((a) => a.pinned).length;
  const hasFilters = Boolean(searchQuery.trim() || catFilter !== "all");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
            Official Announcements
          </h2>
          <p className="text-xs text-[var(--color-ink-soft)]">
            Publish stage notices, schedule changes, result bulletins, and urgent alerts to the public portal.
          </p>
        </div>

        <Link
          to="/announcements"
          className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3.5 py-2 min-h-[40px] text-xs font-semibold text-[var(--color-sky-700)] hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          <span>View Public Board</span>
        </Link>
      </div>

      <AdminPageGuide
        stepLabel="Step 5 · Public Notices (Optional)"
        summary="Post announcements, stage reporting calls, or urgent updates straight to the public Notices page."
        tips={[
          "Write a headline and clear details, and optionally pin urgent notices to the top.",
          "Keep Publish Live checked to show it publicly, or uncheck to save as a private draft.",
        ]}
        nextTo="/admin/mark-entry"
        nextLabel="6. Enter Marks"
      />

      <ActionFeedbackBanner
        status={statusMsg}
        error={errorMsg}
        onDismissStatus={() => setStatusMsg("")}
        onDismissError={() => setErrorMsg("")}
        onRetry={errorMsg ? loadAnnouncements : undefined}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <LiquidGlassPanel
          as="form"
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-2xl p-5 space-y-4 self-start"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-[var(--color-sky-700)]" />
              <span>{editing ? "Edit Announcement" : "New Announcement"}</span>
            </h3>
            <span className="font-mono text-[11px] text-[var(--color-ink-soft)] tabular-nums">
              {publishedCount} Live · {pinnedCount} Pinned
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
              Headline
            </label>
            <input
              required
              maxLength={160}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Reporting time updated for Stage 2"
              className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Category
              </label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="mt-1 w-full rounded-lg liquid-glass-input px-2.5 py-2 min-h-[40px] text-xs font-semibold"
              >
                {ANNOUNCEMENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Date / Time Stamp
              </label>
              <input
                maxLength={60}
                value={form.dateLabel}
                onChange={(e) =>
                  setForm({ ...form, dateLabel: e.target.value })
                }
                placeholder="e.g. Day 1 · 10:30 AM"
                className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
              Details
            </label>
            <textarea
              required
              rows={4}
              maxLength={2000}
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              placeholder="Write clear instructions for participants, team leaders, or visitors..."
              className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 text-sm leading-relaxed"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Attachment Label (Optional)
              </label>
              <input
                maxLength={80}
                value={form.attachmentLabel}
                onChange={(e) =>
                  setForm({ ...form, attachmentLabel: e.target.value })
                }
                placeholder="Circular PDF / Rules"
                className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Attachment Link (Optional)
              </label>
              <input
                type="url"
                maxLength={500}
                value={form.attachmentUrl}
                onChange={(e) =>
                  setForm({ ...form, attachmentUrl: e.target.value })
                }
                placeholder="https://..."
                className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--color-ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.published)}
                onChange={(e) =>
                  setForm({ ...form, published: e.target.checked })
                }
                className="h-4 w-4 rounded accent-[var(--color-sky-700)]"
              />
              <span>Publish Live</span>
            </label>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--color-ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.pinned)}
                onChange={(e) => setForm({ ...form, pinned: e.target.checked })}
                className="h-4 w-4 rounded accent-[var(--color-sky-700)]"
              />
              <span>Pin to Top</span>
            </label>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg liquid-glass-pill-active px-4 py-2 min-h-[40px] text-xs font-semibold hover:brightness-105 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>
                {saving
                  ? "Saving..."
                  : editing
                    ? "Update Announcement"
                    : "Post Announcement"}
              </span>
            </button>
            {editing && (
              <button
                type="button"
                onClick={() => {
                  setForm(EMPTY_ANNOUNCEMENT);
                  setEditing(false);
                }}
                className="rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            )}
          </div>
        </LiquidGlassPanel>

        <LiquidGlassPanel className="lg:col-span-7 rounded-2xl overflow-hidden self-start">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-line)] px-5 py-3.5">
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-ink-soft)]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search notices..."
                className="w-full rounded-lg liquid-glass-input py-1.5 pl-8 pr-3 min-h-[36px] text-xs"
              />
            </div>

            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              aria-label="Filter notices by category"
              className="rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[36px] text-xs font-medium"
            >
              <option value="all">All Categories</option>
              {ANNOUNCEMENT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="divide-y divide-[var(--color-line)]">
            {loading ? (
              <div className="px-5 py-10 text-center text-xs text-[var(--color-ink-soft)]">
                Loading announcements...
              </div>
            ) : filtered.length === 0 ? (
              <EmptyState
                icon={Megaphone}
                title={
                  hasFilters
                    ? "No notices match your filter"
                    : "No announcements posted yet"
                }
                description={
                  hasFilters
                    ? "Clear search or category filters to view all notices."
                    : "Post an announcement on the left to notify participants and visitors."
                }
                actionLabel={hasFilters ? "Clear Filters" : ""}
                onAction={
                  hasFilters
                    ? () => {
                        setSearchQuery("");
                        setCatFilter("all");
                      }
                    : undefined
                }
              />
            ) : (
              filtered.map((item) => (
                <div
                  key={item.id}
                  className="px-5 py-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 hover:bg-[var(--color-surface-muted)]/50 transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs">
                      <span
                        className={`font-semibold ${
                          item.category === "Urgent"
                            ? "text-[var(--color-rose-700)]"
                            : "text-[var(--color-sky-700)]"
                        }`}
                      >
                        {item.category || "General"}
                      </span>
                      {item.dateLabel && (
                        <>
                          <span className="text-[var(--color-ink-soft)]">·</span>
                          <span className="text-[var(--color-ink-soft)]">
                            {item.dateLabel}
                          </span>
                        </>
                      )}
                      {item.pinned && (
                        <>
                          <span className="text-[var(--color-ink-soft)]">·</span>
                          <span className="font-semibold text-[var(--color-gold-700)]">
                            Pinned
                          </span>
                        </>
                      )}
                      <span className="text-[var(--color-ink-soft)]">·</span>
                      <StatusTag status={item.published ? "published" : "draft"} />
                    </div>

                    <h4 className="font-display text-lg font-bold text-[var(--color-sky-950)] leading-snug">
                      {item.title}
                    </h4>

                    <p className="text-xs leading-relaxed text-[var(--color-ink-soft)] whitespace-pre-line">
                      {item.body}
                    </p>

                    {safeExternalUrl(item.attachmentUrl) && (
                      <a
                        href={safeExternalUrl(item.attachmentUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 pt-0.5 text-[11px] font-semibold text-[var(--color-sky-700)] hover:underline"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>{item.attachmentLabel || "Open Attachment"}</span>
                      </a>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0 self-start">
                    <button
                      type="button"
                      onClick={() => handleQuickToggle(item, "pinned")}
                      title={item.pinned ? "Unpin" : "Pin to top"}
                      aria-label={
                        item.pinned ? "Unpin announcement" : "Pin announcement"
                      }
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)]"
                    >
                      {item.pinned ? (
                        <PinOff className="h-3.5 w-3.5 text-[var(--color-gold-700)]" />
                      ) : (
                        <Pin className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickToggle(item, "published")}
                      title={item.published ? "Unpublish" : "Publish live"}
                      aria-label={
                        item.published
                          ? "Unpublish announcement"
                          : "Publish announcement"
                      }
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)]"
                    >
                      {item.published ? (
                        <Eye className="h-3.5 w-3.5 text-[#15803D] dark:text-[#4ADE80]" />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setForm({
                          id: item.id,
                          title: item.title || "",
                          body: item.body || "",
                          category: item.category || "General",
                          dateLabel: item.dateLabel || "",
                          attachmentLabel: item.attachmentLabel || "",
                          attachmentUrl: item.attachmentUrl || "",
                          pinned: Boolean(item.pinned),
                          published: Boolean(item.published),
                        });
                        setEditing(true);
                        setStatusMsg("");
                        setErrorMsg("");
                      }}
                      aria-label={`Edit ${item.title}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmTarget(item)}
                      aria-label={`Delete ${item.title}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-rose-700)] hover:bg-[var(--color-rose-100)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </LiquidGlassPanel>
      </div>

      <ConfirmModal
        open={Boolean(confirmTarget)}
        title="Delete Announcement"
        message={
          confirmTarget
            ? `Permanently delete announcement "${confirmTarget.title}"?`
            : ""
        }
        confirmLabel="Delete Notice"
        busy={deleting}
        onCancel={() => setConfirmTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
