import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Award, Calendar, Coffee, Download, Pencil, Plus, Trash2, Users } from "lucide-react";
import AdminPageGuide from "../../components/AdminPageGuide.jsx";
import { LiquidGlassPanel } from "../../components/LiquidGlass.jsx";
import {
  ActionFeedbackBanner,
  ConfirmModal,
  EmptyState,
  StatusTag,
} from "../../components/UiPrimitives.jsx";
import { useAdminFestivalData } from "../../lib/adminDataContext.jsx";
import {
  STAGE_ZONES,
  deleteScheduleItem,
  formatOrdinal,
  saveScheduleItem,
} from "../../lib/festivalService.js";
import { exportStageSlipsPdf } from "../../lib/festivalExports.js";

function getTodayDdMmYyyy() {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const yyyy = now.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function makeEmptySlot(festivalId, nextOrder = 1, zonesList = null) {
  const isPrathibothsava = festivalId === "prathibothsava";
  const today = getTodayDdMmYyyy();
  const defaultZone =
    Array.isArray(zonesList) && zonesList.length > 0 ? zonesList[0] : "Mid";
  return {
    id: "",
    programId: "",
    programName: "",
    categoryName: "",
    zoneType: defaultZone,
    stageZone: "Stage",
    stageName: isPrathibothsava ? "Stage 1" : "Main Stage",
    eventDate: today,
    dayLabel: today,
    startTime: isPrathibothsava ? "09:30 AM" : "",
    endTime: isPrathibothsava ? "10:30 AM" : "",
    orderNumber: nextOrder,
    isBreak: false,
    status: "scheduled",
    sortOrder: nextOrder,
  };
}

export default function ScheduleStagesPage() {
  const {
    activeFestival,
    settings,
    programs,
    schedules,
    registrations,
    zonesList,
    refresh,
  } = useAdminFestivalData();

  const [searchParams] = useSearchParams();
  const requestedProgramId = searchParams.get("programId") || "";

  const isPrathibothsava = activeFestival === "prathibothsava";
  const [form, setForm] = useState(() =>
    makeEmptySlot(activeFestival, 1, zonesList),
  );
  const [editing, setEditing] = useState(false);
  const [stageFilter, setStageFilter] = useState("all");
  const [venueFilter, setVenueFilter] = useState("all");
  const [saving, setSaving] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    setForm(makeEmptySlot(activeFestival, schedules.length + 1, zonesList));
    setEditing(false);
    setStageFilter("all");
    setVenueFilter("all");
    setConfirmTarget(null);
    setStatusMsg("");
    setErrorMsg("");
  }, [activeFestival]);

  useEffect(() => {
    if (editing || form.id || form.programName) return;
    const defaultZone = zonesList[0] || "Mid";
    setForm((prev) => ({
      ...prev,
      zoneType: zonesList.includes(prev.zoneType) ? prev.zoneType : defaultZone,
      orderNumber: schedules.length + 1,
      sortOrder: schedules.length + 1,
    }));
  }, [schedules.length, zonesList, editing, form.id, form.programName]);

  const zoneSelectOptions = useMemo(() => {
    const base = [...zonesList];
    if (
      form.zoneType &&
      form.zoneType !== "General" &&
      !base.includes(form.zoneType)
    ) {
      base.push(form.zoneType);
    }
    return base;
  }, [zonesList, form.zoneType]);

  const uniqueVenues = useMemo(() => {
    const seen = new Set();
    schedules.forEach((s) => {
      const name = String(s.stageName || "").trim();
      if (name) seen.add(name);
    });
    return Array.from(seen).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true }),
    );
  }, [schedules]);

  const filteredSchedules = useMemo(() => {
    return schedules.filter((s) => {
      if (stageFilter !== "all" && (s.stageZone || "Stage") !== stageFilter) {
        return false;
      }
      if (
        venueFilter !== "all" &&
        String(s.stageName || "").trim() !== venueFilter
      ) {
        return false;
      }
      return true;
    });
  }, [schedules, stageFilter, venueFilter]);

  const liveCount = useMemo(
    () => schedules.filter((s) => s.status === "live").length,
    [schedules],
  );

  const regCountByProgram = useMemo(() => {
    const map = new Map();
    registrations.forEach((r) => {
      if (!r?.programId) return;
      map.set(r.programId, (map.get(r.programId) || 0) + 1);
    });
    return map;
  }, [registrations]);

  useEffect(() => {
    if (!requestedProgramId || programs.length === 0 || editing) return;
    const prog = programs.find((p) => p.id === requestedProgramId);
    if (!prog) return;
    setForm((prev) => ({
      ...prev,
      isBreak: false,
      programId: prog.id,
      programName: prog.name,
      categoryName: prog.categoryName || "General",
      zoneType: prog.zoneType || prog.categoryName || zonesList[0] || "Mid",
      stageZone:
        prog.stageZone || (prog.isStageItem === false ? "Off Stage" : "Stage"),
      stageName: prog.stageName || prev.stageName,
    }));
  }, [requestedProgramId, programs, zonesList, editing]);

  const handleProgramSelect = (progId) => {
    const prog = programs.find((p) => p.id === progId);
    if (!prog) {
      setForm({ ...form, programId: progId });
      return;
    }
    setForm({
      ...form,
      programId: prog.id,
      programName: prog.name,
      categoryName: prog.categoryName || "General",
      zoneType: prog.zoneType || prog.categoryName || zonesList[0] || "Mid",
      stageZone:
        prog.stageZone || (prog.isStageItem === false ? "Off Stage" : "Stage"),
      stageName: prog.stageName || form.stageName,
    });
  };

  const handleToggleBreak = (checked) => {
    setForm((prev) => ({
      ...prev,
      isBreak: checked,
      programId: checked ? "break" : prev.programId,
      programName: checked
        ? prev.programName || "Break Time"
        : prev.programName === "Break Time"
          ? ""
          : prev.programName,
    }));
  };

  const handleQuickInsertBreak = () => {
    const nextOrder = schedules.length + 1;
    setEditing(false);
    setForm({
      ...makeEmptySlot(activeFestival, nextOrder, zonesList),
      isBreak: true,
      programId: "break",
      programName: "Lunch / Refreshment Break",
      startTime: isPrathibothsava ? "01:00 PM" : "",
      endTime: isPrathibothsava ? "01:45 PM" : "",
      orderNumber: nextOrder,
      sortOrder: nextOrder,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setStatusMsg("");
    setSaving(true);
    try {
      const payload = {
        ...form,
        dayLabel: form.eventDate || form.dayLabel || "00/00/0000",
        startTime: isPrathibothsava ? form.startTime : "",
        endTime: isPrathibothsava ? form.endTime : "",
        sortOrder: Number(form.orderNumber ?? form.sortOrder ?? 1),
      };
      await saveScheduleItem(activeFestival, form.id, payload, !editing);
      setForm(makeEmptySlot(activeFestival, schedules.length + 2, zonesList));
      setEditing(false);
      setStatusMsg(editing ? "Schedule slot updated." : "Schedule slot added.");
    } catch (err) {
      setErrorMsg(err?.message || "Failed to save schedule slot.");
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmTarget) return;
    setDeleting(true);
    setErrorMsg("");
    setStatusMsg("");
    try {
      await deleteScheduleItem(activeFestival, confirmTarget.id);
      if (editing && form.id === confirmTarget.id) {
        setForm(makeEmptySlot(activeFestival, schedules.length, zonesList));
        setEditing(false);
      }
      setStatusMsg(`Deleted schedule slot "${confirmTarget.programName}".`);
      setConfirmTarget(null);
    } catch (err) {
      setErrorMsg(err?.message || "Failed to delete slot.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
            {isPrathibothsava
              ? "Prathibothsava Multi-Stage Schedule"
              : "Jashne Rabeeh Madrasa Schedule"}
          </h2>
          <p className="text-xs text-[var(--color-ink-soft)]">
            {isPrathibothsava
              ? "One-day multi-stage schedule (Stage 1, Stage 2, Stage 3, Off Stage) with times, simultaneous slots, break intervals, and live status."
              : "Self-hosted Madrasa format: date (DD/MM/YYYY), Zone, Off-Stage between classes, and sequential Stage order (1st, 2nd, 3rd)."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleQuickInsertBreak}
            className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3.5 py-2 min-h-[40px] text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
          >
            <Coffee className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
            <span>+ Insert Break</span>
          </button>
          <button
            type="button"
            disabled={schedules.length === 0}
            onClick={async () => {
              setErrorMsg("");
              try {
                await exportStageSlipsPdf(schedules, settings, activeFestival);
              } catch (err) {
                setErrorMsg(err?.message || "Failed to export stage slips PDF.");
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-4 py-2 min-h-[40px] text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export Stage Slips PDF (B&amp;W)</span>
          </button>
        </div>
      </div>

      <AdminPageGuide
        stepLabel="Step 4 · Stage & Off-Stage Schedule"
        summary={
          isPrathibothsava
            ? "Manage Stage 1/2/3 and Off-Stage slots, set exact times (including simultaneous items and breaks), and filter by stage venue."
            : "Add events with date (DD/MM/YYYY), Zone, Stage vs Off-Stage, and stage sequence (1st, 2nd, 3rd)."
        }
        tips={[
          "Filter by Stage / Off-Stage or individual venue tabs to inspect parallel rooms cleanly.",
          "Switch status between Upcoming, Ongoing, and Completed to update the live visitor portal.",
        ]}
        prevTo="/admin/programs"
        prevLabel="3. Programs"
        nextTo="/admin/announcements"
        nextLabel="5. Public Notices"
      />

      <ActionFeedbackBanner
        status={statusMsg}
        error={errorMsg}
        onDismissStatus={() => setStatusMsg("")}
        onDismissError={() => setErrorMsg("")}
        onRetry={refresh}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <LiquidGlassPanel
          as="form"
          onSubmit={handleSubmit}
          className="lg:col-span-4 rounded-2xl p-5 space-y-3.5 self-start lg:sticky lg:top-20"
        >
          <h3 className="text-sm font-bold">
            {editing ? "Edit Schedule Slot" : "Add Schedule Slot"}
          </h3>

          <label className="flex items-center gap-2 rounded-xl border border-[var(--color-line)] bg-[var(--color-surface-muted)]/60 px-3 py-2 text-xs font-semibold text-[var(--color-ink)] cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(form.isBreak)}
              onChange={(e) => handleToggleBreak(e.target.checked)}
              className="h-4 w-4 accent-[var(--color-sky-700)]"
            />
            <Coffee className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
            <span>Mark as Break / Interval</span>
          </label>

          {!form.isBreak && (
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Link Program (optional)
              </label>
              <select
                value={form.programId}
                onChange={(e) => handleProgramSelect(e.target.value)}
                className="mt-1 w-full rounded-lg liquid-glass-input px-2.5 py-2 min-h-[40px] text-xs"
              >
                <option value="">Custom / Ceremony</option>
                {programs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.name} ({p.zoneType || p.categoryName || "General"})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
              {form.isBreak ? "Break Label" : "Event / Program Title"}
            </label>
            <input
              required
              value={form.programName}
              onChange={(e) =>
                setForm({ ...form, programName: e.target.value })
              }
              placeholder={form.isBreak ? "Lunch / Tea Break" : "Qira'at Recitation"}
              className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Date (DD/MM/YYYY)
              </label>
              <input
                required
                value={form.eventDate}
                onChange={(e) =>
                  setForm({
                    ...form,
                    eventDate: e.target.value,
                    dayLabel: e.target.value,
                  })
                }
                placeholder="00/00/0000"
                className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Zone
              </label>
              <select
                value={form.zoneType || zonesList[0] || "Mid"}
                onChange={(e) =>
                  setForm({
                    ...form,
                    zoneType: e.target.value,
                    categoryName: e.target.value,
                  })
                }
                className="mt-1 w-full rounded-lg liquid-glass-input px-2.5 py-2 min-h-[40px] text-xs font-medium"
              >
                {zoneSelectOptions.map((z) => (
                  <option key={z} value={z}>
                    {z} Zone
                  </option>
                ))}
                <option value="General">General</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Stage Classification
              </label>
              <select
                value={form.stageZone || "Stage"}
                onChange={(e) =>
                  setForm({ ...form, stageZone: e.target.value })
                }
                className="mt-1 w-full rounded-lg liquid-glass-input px-2.5 py-2 min-h-[40px] text-xs font-medium"
              >
                {STAGE_ZONES.map((sz) => (
                  <option key={sz} value={sz}>
                    {sz}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                {isPrathibothsava ? "Stage (1, 2, 3... / Hall)" : "Venue / Stage"}
              </label>
              <input
                required
                value={form.stageName}
                onChange={(e) =>
                  setForm({ ...form, stageName: e.target.value })
                }
                placeholder={isPrathibothsava ? "Stage 1" : "Main Stage / Classroom"}
                className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-xs"
              />
            </div>
          </div>

          {isPrathibothsava && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                  Start Time
                </label>
                <input
                  value={form.startTime}
                  onChange={(e) =>
                    setForm({ ...form, startTime: e.target.value })
                  }
                  placeholder="09:30 AM"
                  className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                  End Time
                </label>
                <input
                  value={form.endTime}
                  onChange={(e) =>
                    setForm({ ...form, endTime: e.target.value })
                  }
                  placeholder="10:30 AM"
                  className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-xs font-mono"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Status
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="mt-1 w-full rounded-lg liquid-glass-input px-2.5 py-2 min-h-[40px] text-xs font-medium"
              >
                <option value="scheduled">Upcoming</option>
                <option value="live">Ongoing</option>
                <option value="completed">Completed</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                {isPrathibothsava ? "Sort Order" : "Stage Order # (1st, 2nd...)"}
              </label>
              <input
                type="number"
                min={1}
                value={form.orderNumber ?? form.sortOrder ?? 1}
                onChange={(e) =>
                  setForm({
                    ...form,
                    orderNumber: Number(e.target.value),
                    sortOrder: Number(e.target.value),
                  })
                }
                className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-xs font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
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
                    ? "Update Slot"
                    : "Add Slot"}
              </span>
            </button>
            {editing && (
              <button
                type="button"
                onClick={() => {
                  setForm(makeEmptySlot(activeFestival, schedules.length + 1));
                  setEditing(false);
                }}
                className="rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            )}
          </div>
        </LiquidGlassPanel>

        <LiquidGlassPanel className="lg:col-span-8 rounded-2xl overflow-hidden self-start">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-line)] px-5 py-3.5">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold">
                {isPrathibothsava
                  ? `Prathibothsava Timeline (${filteredSchedules.length})`
                  : `Madrasa Stage & Off-Stage Sequence (${filteredSchedules.length})`}
              </h3>
              {liveCount > 0 && (
                <span className="font-mono text-[11px] font-bold text-[#16A34A] dark:text-emerald-400">
                  · {liveCount} Live
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {["all", ...STAGE_ZONES].map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setStageFilter(sz)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                    stageFilter === sz
                      ? "liquid-glass-pill-active"
                      : "liquid-glass-input text-[var(--color-ink-soft)]"
                  }`}
                >
                  {sz === "all" ? "All" : sz}
                </button>
              ))}
            </div>
          </div>

          {/* Dynamic Stage Venue Filter Pills */}
          {uniqueVenues.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--color-line)] px-5 py-2.5 bg-[var(--color-surface-muted)]/30">
              <span className="text-[11px] font-semibold text-[var(--color-ink-soft)] mr-1">
                Venues:
              </span>
              <button
                type="button"
                onClick={() => setVenueFilter("all")}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  venueFilter === "all"
                    ? "liquid-glass-pill-active"
                    : "liquid-glass-input text-[var(--color-ink-soft)]"
                }`}
              >
                All Venues
              </button>
              {uniqueVenues.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVenueFilter(v)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    venueFilter === v
                      ? "liquid-glass-pill-active"
                      : "liquid-glass-input text-[var(--color-ink-soft)]"
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          )}

          {filteredSchedules.length === 0 ? (
            <EmptyState
              icon={Calendar}
              title={
                schedules.length === 0
                  ? "No schedule slots created yet"
                  : "No slots in this classification or venue"
              }
              description={
                schedules.length === 0
                  ? "Add your first Stage or Off-Stage slot on the left to build the festival timetable."
                  : "Try switching back to All slots and All Venues."
              }
              actionLabel={
                stageFilter !== "all" || venueFilter !== "all"
                  ? "Show All Slots"
                  : ""
              }
              onAction={
                stageFilter !== "all" || venueFilter !== "all"
                  ? () => {
                      setStageFilter("all");
                      setVenueFilter("all");
                    }
                  : undefined
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--color-line)] text-xs text-[var(--color-ink-soft)]">
                  <tr>
                    <th className="px-4 py-2.5">
                      {isPrathibothsava ? "Date / Time" : "Date / Sequence"}
                    </th>
                    <th className="px-4 py-2.5">Program &amp; Zone</th>
                    <th className="px-4 py-2.5">Stage</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-line)]">
                  {filteredSchedules.map((s) => {
                    const zoneLabel = s.zoneType || s.categoryName || "General";
                    const stageTypeLabel = s.stageZone || "Stage";
                    const orderLabel = formatOrdinal(
                      s.orderNumber ?? s.sortOrder ?? 1,
                    );
                    return (
                      <tr
                        key={s.id}
                        className="hover:bg-[var(--color-surface-muted)]/60 transition-colors"
                      >
                        <td className="px-4 py-3 text-xs">
                          <p className="font-mono font-semibold">
                            {s.eventDate || s.dayLabel || "00/00/0000"}
                          </p>
                          {isPrathibothsava ? (
                            <p className="font-mono text-[var(--color-ink-soft)] tabular-nums">
                              {s.startTime || "—"}
                              {s.endTime ? ` – ${s.endTime}` : ""}
                            </p>
                          ) : (
                            <p className="font-mono font-bold text-[var(--color-sky-700)]">
                              {stageTypeLabel === "Stage"
                                ? `${orderLabel} on Stage`
                                : "Between Classes"}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium">
                            {s.isBreak
                              ? `Break · ${s.programName}`
                              : s.programName}
                          </p>
                          <p className="text-xs text-[var(--color-ink-soft)]">
                            {zoneLabel} Zone · {stageTypeLabel}
                            {!s.isBreak && s.programId && s.programId !== "break"
                              ? ` · ${regCountByProgram.get(s.programId) || 0} entries`
                              : ""}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs text-[var(--color-ink-soft)]">
                          {s.stageName}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col gap-1 items-start">
                            <StatusTag status={s.status} />
                            <select
                              value={s.status}
                              aria-label={`Change status for ${s.programName}`}
                              onChange={async (e) => {
                                setErrorMsg("");
                                setStatusMsg("");
                                try {
                                  await saveScheduleItem(
                                    activeFestival,
                                    s.id,
                                    { ...s, status: e.target.value },
                                    false,
                                  );
                                  setStatusMsg(`Updated status for "${s.programName}".`);
                                } catch (err) {
                                  setErrorMsg(
                                    err?.message ||
                                      "Failed to update slot status.",
                                  );
                                }
                              }}
                              className="rounded-lg liquid-glass-input px-2 py-1 min-h-[30px] text-xs font-semibold"
                            >
                              <option value="scheduled">Upcoming</option>
                              <option value="live">Ongoing</option>
                              <option value="completed">Completed</option>
                            </select>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            {!s.isBreak && s.programId && s.programId !== "break" && (
                              <>
                                <Link
                                  to={`/admin/programs?programId=${encodeURIComponent(s.programId)}`}
                                  title={`View entries for ${s.programName}`}
                                  aria-label={`View entries for ${s.programName}`}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-ink-soft)] hover:text-[var(--color-sky-700)] hover:bg-[var(--color-surface-muted)]"
                                >
                                  <Users className="h-3.5 w-3.5" />
                                </Link>
                                <Link
                                  to={`/admin/mark-entry?programId=${encodeURIComponent(s.programId)}`}
                                  title={`Enter marks for ${s.programName}`}
                                  aria-label={`Enter marks for ${s.programName}`}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-ink-soft)] hover:text-[var(--color-sky-700)] hover:bg-[var(--color-surface-muted)]"
                                >
                                  <Award className="h-3.5 w-3.5" />
                                </Link>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setForm({
                                  ...makeEmptySlot(activeFestival, 1, zonesList),
                                  ...s,
                                  eventDate:
                                    s.eventDate || s.dayLabel || "00/00/0000",
                                  zoneType:
                                    s.zoneType ||
                                    s.categoryName ||
                                    zonesList[0] ||
                                    "Mid",
                                  stageZone: s.stageZone || "Stage",
                                  orderNumber: s.orderNumber ?? s.sortOrder ?? 1,
                                  isBreak: Boolean(s.isBreak),
                                });
                                setEditing(true);
                              }}
                              aria-label={`Edit ${s.programName}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmTarget(s)}
                              aria-label={`Delete ${s.programName}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-rose-700)] hover:bg-[var(--color-rose-100)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </LiquidGlassPanel>
      </div>

      <ConfirmModal
        open={Boolean(confirmTarget)}
        title="Delete Schedule Slot"
        message={
          confirmTarget
            ? `Remove "${confirmTarget.programName}" (${confirmTarget.stageName}) from the timetable?`
            : ""
        }
        confirmLabel="Delete Slot"
        busy={deleting}
        onCancel={() => setConfirmTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
