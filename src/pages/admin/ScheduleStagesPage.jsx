import { useEffect, useState } from "react";
import { Download, Pencil, Plus, Trash2 } from "lucide-react";
import { LiquidGlassPanel } from "../../components/LiquidGlass.jsx";
import { useAuth } from "../../lib/authContext.jsx";
import {
  deleteScheduleItem,
  getDefaultSettings,
  saveScheduleItem,
  subscribePublicCollection,
  subscribeSettings,
} from "../../lib/festivalService.js";
import { exportStageSlipsPdf } from "../../lib/festivalExports.js";

const EMPTY_SLOT = {
  id: "",
  programId: "",
  programName: "",
  categoryName: "",
  stageName: "Stage 1 — Main Courtyard",
  dayLabel: "Day 1",
  startTime: "09:30 AM",
  endTime: "10:30 AM",
  status: "scheduled",
  sortOrder: 1,
};

export default function ScheduleStagesPage() {
  const { activeFestival } = useAuth();
  const [settings, setSettings] = useState(() =>
    getDefaultSettings(activeFestival),
  );
  const [programs, setPrograms] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [form, setForm] = useState(EMPTY_SLOT);
  const [editing, setEditing] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    setSettings(getDefaultSettings(activeFestival));
    setPrograms([]);
    setSchedules([]);
    setForm(EMPTY_SLOT);
    setEditing(false);
    setStatusMsg("");
    setErrorMsg("");

    const u1 = subscribeSettings(activeFestival, setSettings);
    const u2 = subscribePublicCollection(
      activeFestival,
      "programs",
      setPrograms,
      250,
    );
    const u3 = subscribePublicCollection(
      activeFestival,
      "schedules",
      (rows) =>
        setSchedules(
          [...rows].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
        ),
      200,
    );
    return () => {
      u1();
      u2();
      u3();
    };
  }, [activeFestival]);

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
      stageName: prog.stageName || form.stageName,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setStatusMsg("");
    try {
      await saveScheduleItem(activeFestival, form.id, form, !editing);
      setForm({ ...EMPTY_SLOT, sortOrder: schedules.length + 1 });
      setEditing(false);
      setStatusMsg("Stage slot saved.");
    } catch (err) {
      setErrorMsg(err?.message || "Failed to save stage slot.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
            Schedule &amp; Stage Management
          </h2>
          <p className="text-xs text-[var(--color-ink-soft)]">
            Assign stage slots, update live status, and export printable stage slips.
          </p>
        </div>
        <button
          type="button"
          disabled={schedules.length === 0}
          onClick={async () => {
            setErrorMsg("");
            try {
              await exportStageSlipsPdf(schedules, settings);
            } catch (err) {
              setErrorMsg(err?.message || "Failed to export stage slips PDF.");
            }
          }}
          className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-input px-4 py-2 text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Export Stage Slips PDF</span>
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-sky-400/50 bg-sky-100/80 dark:bg-sky-900/35 px-4 py-2.5 text-xs font-semibold text-[var(--color-sky-950)]">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--color-rose-500)]/40 bg-[var(--color-rose-100)] px-4 py-2.5 text-xs font-semibold text-[var(--color-rose-700)]"
        >
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <LiquidGlassPanel
          as="form"
          onSubmit={handleSubmit}
          className="lg:col-span-4 rounded-3xl p-5 space-y-3.5 self-start"
        >
          <h3 className="text-sm font-bold">
            {editing ? "Edit Schedule Slot" : "Add Stage Slot"}
          </h3>

          <div>
            <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
              Link Program (optional)
            </label>
            <select
              value={form.programId}
              onChange={(e) => handleProgramSelect(e.target.value)}
              className="mt-1 w-full rounded-xl liquid-glass-input px-2.5 py-2 text-xs"
            >
              <option value="">Custom / Ceremony</option>
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
              Event / Program Title
            </label>
            <input
              required
              value={form.programName}
              onChange={(e) =>
                setForm({ ...form, programName: e.target.value })
              }
              placeholder="Qira'at Recitation"
              className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Stage
              </label>
              <input
                required
                value={form.stageName}
                onChange={(e) =>
                  setForm({ ...form, stageName: e.target.value })
                }
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Day
              </label>
              <input
                required
                value={form.dayLabel}
                onChange={(e) => setForm({ ...form, dayLabel: e.target.value })}
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Start Time
              </label>
              <input
                required
                value={form.startTime}
                onChange={(e) =>
                  setForm({ ...form, startTime: e.target.value })
                }
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                End Time
              </label>
              <input
                value={form.endTime}
                onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-xs font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Status
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="mt-1 w-full rounded-xl liquid-glass-input px-2.5 py-2 text-xs font-medium"
              >
                <option value="scheduled">Scheduled</option>
                <option value="live">On Stage Now</option>
                <option value="completed">Completed</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Sort Order
              </label>
              <input
                type="number"
                min={0}
                value={form.sortOrder}
                onChange={(e) =>
                  setForm({ ...form, sortOrder: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-xs font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl liquid-glass-pill-active px-4 py-2.5 text-xs font-semibold hover:brightness-105 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>{editing ? "Update Slot" : "Add Slot"}</span>
            </button>
            {editing && (
              <button
                type="button"
                onClick={() => {
                  setForm(EMPTY_SLOT);
                  setEditing(false);
                }}
                className="rounded-xl liquid-glass-input px-3 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            )}
          </div>
        </LiquidGlassPanel>

        <LiquidGlassPanel className="lg:col-span-8 rounded-3xl overflow-hidden self-start">
          <div className="border-b border-[var(--color-line)] px-5 py-3.5">
            <h3 className="text-sm font-bold">
              Stage Timeline ({schedules.length})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--color-line)] text-xs text-[var(--color-ink-soft)]">
                <tr>
                  <th className="px-4 py-2.5">Day / Time</th>
                  <th className="px-4 py-2.5">Program</th>
                  <th className="px-4 py-2.5">Stage</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-line)]">
                {schedules.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-semibold">{s.dayLabel}</p>
                      <p className="font-mono text-[var(--color-ink-soft)] tabular-nums">
                        {s.startTime}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{s.programName}</p>
                      {s.categoryName && (
                        <p className="text-xs text-[var(--color-ink-soft)]">
                          {s.categoryName}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--color-ink-soft)]">
                      {s.stageName}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={s.status}
                        onChange={async (e) => {
                          setErrorMsg("");
                          try {
                            await saveScheduleItem(
                              activeFestival,
                              s.id,
                              { ...s, status: e.target.value },
                              false,
                            );
                          } catch (err) {
                            setErrorMsg(err?.message || "Failed to update slot status.");
                          }
                        }}
                        className="rounded-xl liquid-glass-input px-2.5 py-1 text-xs font-semibold"
                      >
                        <option value="scheduled">Scheduled</option>
                        <option value="live">Live Now</option>
                        <option value="completed">Completed</option>
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setForm(s);
                            setEditing(true);
                          }}
                          aria-label="Edit slot"
                          className="rounded-lg p-1.5 text-[var(--color-ink-soft)] hover:bg-[var(--color-surface)]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            setErrorMsg("");
                            try {
                              await deleteScheduleItem(activeFestival, s.id);
                              setStatusMsg("Stage slot deleted.");
                            } catch (err) {
                              setErrorMsg(err?.message || "Failed to delete slot.");
                            }
                          }}
                          aria-label="Delete slot"
                          className="rounded-lg p-1.5 text-[var(--color-rose-700)] hover:bg-[var(--color-rose-100)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {schedules.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-8 text-center text-xs text-[var(--color-ink-soft)]"
                    >
                      No schedule slots created yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </LiquidGlassPanel>
      </div>
    </div>
  );
}
