import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Award,
  Check,
  Copy,
  Download,
  ExternalLink,
  Focus,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import AdminPageGuide from "../../components/AdminPageGuide.jsx";
import { LiquidGlassPanel } from "../../components/LiquidGlass.jsx";
import {
  ActionFeedbackBanner,
  ConfirmModal,
  EmptyState,
} from "../../components/UiPrimitives.jsx";
import { useAdminFestivalData } from "../../lib/adminDataContext.jsx";
import {
  deleteJudge,
  saveJudge,
} from "../../lib/festivalService.js";
import {
  buildJudgeQueueWhatsAppInvite,
  filterAndSortAdminPrograms,
} from "../../lib/meladAdminAnalytics.ts";
import { exportFourUpJudgeSheetsPdf } from "../../lib/festivalExports.js";

const EMPTY_JUDGE = {
  id: "",
  name: "",
  code: "",
  specialty: "",
  assignedProgramIds: [],
  status: "active",
};

export default function JudgesAdminPage() {
  const {
    activeFestival,
    settings,
    judges,
    programs,
    registrations,
    refresh,
  } = useAdminFestivalData();

  const [form, setForm] = useState(EMPTY_JUDGE);
  const [editing, setEditing] = useState(false);
  const [progSearch, setProgSearch] = useState("");
  const [judgeSearch, setJudgeSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    setForm(EMPTY_JUDGE);
    setEditing(false);
    setProgSearch("");
    setJudgeSearch("");
    setConfirmTarget(null);
    setStatusMsg("");
    setErrorMsg("");
  }, [activeFestival]);

  const sortedPrograms = useMemo(
    () => filterAndSortAdminPrograms(programs, { search: progSearch }),
    [programs, progSearch],
  );

  const programsById = useMemo(
    () => new Map(programs.map((p) => [p.id, p])),
    [programs],
  );

  const filteredJudges = useMemo(() => {
    const q = judgeSearch.trim().toLowerCase();
    if (!q) return judges;
    return judges.filter(
      (j) =>
        j.name?.toLowerCase().includes(q) ||
        j.specialty?.toLowerCase().includes(q) ||
        j.code?.toLowerCase().includes(q),
    );
  }, [judges, judgeSearch]);

  const toggleProgramAssignment = (programId) => {
    setForm((prev) => {
      const current = Array.isArray(prev.assignedProgramIds)
        ? prev.assignedProgramIds
        : [];
      const exists = current.includes(programId);
      return {
        ...prev,
        assignedProgramIds: exists
          ? current.filter((id) => id !== programId)
          : [...current, programId],
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setStatusMsg("");
    setSaving(true);
    try {
      await saveJudge(activeFestival, form.id, form, !editing);
      setStatusMsg(
        editing
          ? `Updated judge "${form.name}".`
          : `Added judge "${form.name}" to panel.`,
      );
      setForm(EMPTY_JUDGE);
      setEditing(false);
    } catch (err) {
      setErrorMsg(err?.message || "Could not save judge profile.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (judge) => {
    setErrorMsg("");
    const nextStatus = judge.status === "disabled" ? "active" : "disabled";
    try {
      await saveJudge(
        activeFestival,
        judge.id,
        { ...judge, status: nextStatus },
        false,
      );
      setStatusMsg(
        `${judge.name} is now ${nextStatus === "active" ? "active" : "paused"}.`,
      );
    } catch (err) {
      setErrorMsg(err?.message || "Failed to update judge status.");
    }
  };

  const handleCopyQueueLink = async (judge) => {
    setErrorMsg("");
    const url = `${window.location.origin}/admin/mark-entry?judgeId=${encodeURIComponent(judge.id)}&focus=judge`;
    try {
      await navigator.clipboard.writeText(url);
      setStatusMsg(`Copied Judge Focus Mode link for ${judge.name}.`);
    } catch {
      setStatusMsg(`Focus path: /admin/mark-entry?judgeId=${judge.id}&focus=judge`);
    }
  };

  const handleCopyWhatsAppInvite = async (judge, assignedList) => {
    setErrorMsg("");
    const portalUrl = `${window.location.origin}/admin/mark-entry?judgeId=${encodeURIComponent(judge.id)}&focus=judge`;
    const text = buildJudgeQueueWhatsAppInvite({
      judge,
      portalUrl,
      festivalTitle: settings?.festivalTitle || "Festival Portal",
      instituteName: settings?.instituteName || "",
      assignedPrograms: assignedList,
    });
    try {
      await navigator.clipboard.writeText(text);
      setStatusMsg(`Copied WhatsApp scoring invite for ${judge.name}.`);
    } catch {
      setStatusMsg(`Prepared invite for ${judge.name}: ${portalUrl}`);
    }
  };

  const handlePrintJudgePacket = async (judge) => {
    setErrorMsg("");
    const assigned = (judge.assignedProgramIds || [])
      .map((id) => programsById.get(id))
      .filter(Boolean);
    const targetPrograms = assigned.length > 0 ? assigned : programs;
    if (targetPrograms.length === 0) {
      setErrorMsg("No assigned programs available to print.");
      return;
    }
    try {
      await exportFourUpJudgeSheetsPdf(
        targetPrograms,
        registrations,
        settings,
        { blindMode: true },
      );
      setStatusMsg(
        `Exported blind judge packet (${targetPrograms.length} competition sheet${
          targetPrograms.length === 1 ? "" : "s"
        }) for ${judge.name}.`,
      );
    } catch (err) {
      setErrorMsg(err?.message || "Could not export judge sheet packet.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmTarget) return;
    setConfirmBusy(true);
    setErrorMsg("");
    setStatusMsg("");
    try {
      await deleteJudge(activeFestival, confirmTarget.id);
      if (editing && form.id === confirmTarget.id) {
        setForm(EMPTY_JUDGE);
        setEditing(false);
      }
      setStatusMsg(`Removed judge "${confirmTarget.name}".`);
      setConfirmTarget(null);
    } catch (err) {
      setErrorMsg(err?.message || "Could not delete judge.");
    } finally {
      setConfirmBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <AdminPageGuide
        stepLabel="Step 6 · Judges Roster & Assignments"
        summary="Register panel judges, assign competitions, and print blind judge score-sheet packets."
        tips={[
          "Assign specific competitions to each judge so they immediately see their queue and print packet.",
          "Print Blind Score Packets sends anonymized A, B, C code sheets without student or team names.",
          "Mark Entry supports both single judge total and Multi-Judge (J1 / J2 / J3 Auto-Average) mode.",
        ]}
        prevTo="/admin/announcements"
        prevLabel="5. Notices"
        nextTo="/admin/mark-entry"
        nextLabel="7. Mark Entry"
      />

      <ActionFeedbackBanner
        status={statusMsg}
        error={errorMsg}
        onDismissStatus={() => setStatusMsg("")}
        onDismissError={() => setErrorMsg("")}
        onRetry={refresh}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Judge Editor Form */}
        <LiquidGlassPanel
          as="form"
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-2xl p-5 space-y-3.5 self-start lg:sticky lg:top-20"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[var(--color-sky-950)]">
              {editing ? "Edit Judge Profile" : "Add Panel Judge"}
            </h2>
            <span className="font-mono text-xs text-[var(--color-ink-soft)] tabular-nums">
              {judges.length} registered
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Judge Full Name
              </label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Usthad Abdul Karim"
                className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[38px] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Judge Code / Passcode
              </label>
              <input
                value={form.code}
                onChange={(e) =>
                  setForm({ ...form, code: e.target.value.toUpperCase() })
                }
                placeholder="JDG-01"
                maxLength={24}
                className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[38px] text-sm font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Specialty / Wing
              </label>
              <input
                value={form.specialty}
                onChange={(e) => setForm({ ...form, specialty: e.target.value })}
                placeholder="Qira'at, Arabic Speech, Fine Arts"
                className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[38px] text-xs"
              />
            </div>
            <label className="flex items-center gap-2 rounded-lg border border-[var(--color-line)] bg-[var(--color-surface-muted)]/55 px-3 py-2 min-h-[38px] text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={form.status !== "disabled"}
                onChange={(e) =>
                  setForm({
                    ...form,
                    status: e.target.checked ? "active" : "disabled",
                  })
                }
                className="h-4 w-4 accent-[var(--color-sky-700)]"
              />
              <span>Active Duty</span>
            </label>
          </div>

          {/* Assigned Programs Checklist */}
          <div className="space-y-2 border-t border-[var(--color-line)] pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--color-ink-soft)]">
                Assigned Competitions ({form.assignedProgramIds?.length || 0})
              </span>
              {form.assignedProgramIds?.length > 0 && (
                <button
                  type="button"
                  onClick={() => setForm({ ...form, assignedProgramIds: [] })}
                  className="text-[11px] font-semibold text-[var(--color-sky-700)] hover:underline"
                >
                  Clear All
                </button>
              )}
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-ink-soft)]" />
              <input
                type="search"
                value={progSearch}
                onChange={(e) => setProgSearch(e.target.value)}
                placeholder="Filter competitions to assign..."
                className="w-full rounded-lg liquid-glass-input py-1.5 pl-8 pr-3 min-h-[34px] text-xs"
              />
            </div>

            <div className="max-h-52 overflow-y-auto space-y-1 rounded-xl border border-[var(--color-line)] bg-[var(--color-surface-muted)]/30 p-2">
              {sortedPrograms.length === 0 ? (
                <p className="py-4 text-center text-xs text-[var(--color-ink-soft)]">
                  No programs found. Add programs in Step 3 first.
                </p>
              ) : (
                sortedPrograms.map((p) => {
                  const checked = (form.assignedProgramIds || []).includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleProgramAssignment(p.id)}
                      aria-pressed={checked}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                        checked
                          ? "bg-[var(--color-sky-700)]/12 text-[var(--color-sky-950)] font-semibold"
                          : "hover:bg-[var(--color-surface)] text-[var(--color-ink)]"
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className={`inline-flex h-4 w-4 items-center justify-center rounded border shrink-0 ${
                            checked
                              ? "border-[var(--color-sky-700)] bg-[var(--color-sky-700)] text-white"
                              : "border-[var(--color-line)] bg-[var(--color-surface)]"
                          }`}
                        >
                          {checked && <Check className="h-3 w-3" />}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--color-sky-700)] shrink-0">
                          {p.code}
                        </span>
                        <span className="truncate">{p.name}</span>
                      </span>
                      <span className="text-[10px] text-[var(--color-ink-soft)] shrink-0">
                        {p.stageZone || "Stage"}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg liquid-glass-pill-active px-4 py-2 min-h-[40px] text-xs font-semibold hover:brightness-105 disabled:opacity-50 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>
                {saving
                  ? "Saving..."
                  : editing
                    ? "Update Judge"
                    : "Save Judge"}
              </span>
            </button>
            {editing && (
              <button
                type="button"
                onClick={() => {
                  setForm(EMPTY_JUDGE);
                  setEditing(false);
                }}
                className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-xs font-semibold"
              >
                <X className="h-3.5 w-3.5" />
                <span>Cancel</span>
              </button>
            )}
          </div>
        </LiquidGlassPanel>

        {/* Judges Roster Table */}
        <LiquidGlassPanel className="lg:col-span-7 rounded-2xl overflow-hidden self-start">
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--color-line)] px-5 py-3.5">
            <h3 className="text-sm font-bold text-[var(--color-sky-950)]">
              Judges Panel Roster ({filteredJudges.length})
            </h3>
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-ink-soft)]" />
              <input
                type="search"
                value={judgeSearch}
                onChange={(e) => setJudgeSearch(e.target.value)}
                placeholder="Search judge or specialty..."
                className="w-full rounded-lg liquid-glass-input py-1.5 pl-8 pr-3 min-h-[34px] text-xs"
              />
            </div>
          </div>

          {filteredJudges.length === 0 ? (
            <EmptyState
              icon={UserCheck}
              title={
                judges.length === 0
                  ? "No judges registered yet"
                  : "No judges match your search"
              }
              description="Add panel judges on the left, assign their Stage or Off-Stage competitions, and export their anonymized judging packets."
            />
          ) : (
            <div className="divide-y divide-[var(--color-line)]">
              {filteredJudges.map((judge) => {
                const assignedList = (judge.assignedProgramIds || [])
                  .map((id) => programsById.get(id))
                  .filter(Boolean);
                const isActive = judge.status !== "disabled";
                return (
                  <div
                    key={judge.id}
                    className="p-4 sm:p-5 flex flex-col gap-3 hover:bg-[var(--color-surface-muted)]/45 transition-colors"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="font-display text-sm font-bold text-[var(--color-sky-950)] truncate">
                            {judge.name}
                          </h4>
                          <button
                            type="button"
                            onClick={() => handleToggleActive(judge)}
                            className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-bold transition-colors ${
                              isActive
                                ? "bg-emerald-500/15 text-[#16A34A]"
                                : "bg-[var(--color-surface-muted)] text-[var(--color-ink-soft)]"
                            }`}
                          >
                            {isActive ? "ACTIVE" : "PAUSED"}
                          </button>
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--color-ink-soft)]">
                          {judge.specialty || "General Panel"}
                          {judge.code ? ` · Code: ${judge.code}` : ""}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyQueueLink(judge)}
                          title={`Copy Focus Mode scoring link for ${judge.name}`}
                          className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[32px] text-[11px] font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copy Link</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyWhatsAppInvite(judge, assignedList)}
                          title={`Copy WhatsApp invite for ${judge.name}`}
                          className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[32px] text-[11px] font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          <span>Copy Invite</span>
                        </button>
                        <Link
                          to={`/admin/mark-entry?judgeId=${encodeURIComponent(judge.id)}&focus=judge`}
                          className="inline-flex items-center gap-1 rounded-lg liquid-glass-pill-active px-2.5 py-1.5 min-h-[32px] text-[11px] font-semibold hover:brightness-105 whitespace-nowrap"
                        >
                          <Focus className="h-3.5 w-3.5" />
                          <span>Focus Desk</span>
                        </Link>
                        <Link
                          to={`/admin/mark-entry?judgeId=${encodeURIComponent(judge.id)}`}
                          className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[32px] text-[11px] font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Queue</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => handlePrintJudgePacket(judge)}
                          className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[32px] text-[11px] font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Blind Packet PDF</span>
                        </button>
                        {assignedList[0] && (
                          <Link
                            to={`/admin/mark-entry?programId=${encodeURIComponent(
                              assignedList[0].id,
                            )}`}
                            className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[32px] text-[11px] font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap"
                          >
                            <Award className="h-3.5 w-3.5" />
                            <span>Score</span>
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setForm({
                              ...EMPTY_JUDGE,
                              ...judge,
                              code: judge.code || "",
                              status:
                                judge.status === "disabled" ? "disabled" : "active",
                              assignedProgramIds: Array.isArray(
                                judge.assignedProgramIds,
                              )
                                ? judge.assignedProgramIds
                                : [],
                            });
                            setEditing(true);
                          }}
                          aria-label={`Edit ${judge.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmTarget(judge)}
                          aria-label={`Delete ${judge.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-rose-700)] hover:bg-[var(--color-rose-100)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {assignedList.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {assignedList.map((p) => (
                          <Link
                            key={p.id}
                            to={`/admin/mark-entry?programId=${encodeURIComponent(p.id)}`}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--color-line)] bg-[var(--color-surface)]/80 px-2 py-1 text-[11px] hover:border-[var(--color-sky-700)]"
                          >
                            <span className="font-mono font-bold text-[var(--color-sky-700)]">
                              {p.code}
                            </span>
                            <span className="truncate max-w-[160px]">{p.name}</span>
                          </Link>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-[var(--color-ink-soft)]">
                        No specific programs assigned yet — Blind Packet exports all active events.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </LiquidGlassPanel>
      </div>

      <ConfirmModal
        open={Boolean(confirmTarget)}
        title={`Remove Judge "${confirmTarget?.name || ""}"?`}
        message="Removes this judge from the panel roster. Existing entered marks remain safely saved."
        confirmLabel="Remove"
        variant="danger"
        busy={confirmBusy}
        onCancel={() => setConfirmTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
