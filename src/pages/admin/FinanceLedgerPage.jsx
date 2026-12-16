import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, Pencil, Plus, Trash2, Wallet } from "lucide-react";
import AdminPageGuide from "../../components/AdminPageGuide.jsx";
import { LiquidGlassPanel } from "../../components/LiquidGlass.jsx";
import {
  ActionFeedbackBanner,
  ConfirmModal,
  EmptyState,
} from "../../components/UiPrimitives.jsx";
import { useAuth } from "../../lib/authContext.jsx";
import {
  deleteFinanceRecord,
  getDefaultSettings,
  listCollectionOnce,
  saveFinanceRecord,
  subscribeSettings,
} from "../../lib/festivalService.js";
import {
  exportFinanceLedgerPdf,
  exportRowsToExcel,
} from "../../lib/festivalExports.js";

const EMPTY_RECORD = {
  id: "",
  type: "expense",
  title: "",
  category: "Stage & Sound",
  amount: "",
  date: new Date().toISOString().slice(0, 10),
  notes: "",
};

export default function FinanceLedgerPage() {
  const { activeFestival } = useAuth();
  const [settings, setSettings] = useState(() =>
    getDefaultSettings(activeFestival),
  );
  const [records, setRecords] = useState([]);
  const [form, setForm] = useState(EMPTY_RECORD);
  const [editing, setEditing] = useState(false);
  const [typeFilter, setTypeFilter] = useState("all");
  const [saving, setSaving] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const loadRecords = useCallback(async () => {
    setErrorMsg("");
    try {
      const rows = await listCollectionOnce(
        activeFestival,
        "financeRecords",
        [],
        300,
      );
      rows.sort((a, b) =>
        String(b.date || "").localeCompare(String(a.date || "")),
      );
      setRecords(rows);
    } catch (err) {
      setErrorMsg(err?.message || "Failed to load finance ledger records.");
    }
  }, [activeFestival]);

  useEffect(() => {
    setSettings(getDefaultSettings(activeFestival));
    setRecords([]);
    setForm(EMPTY_RECORD);
    setEditing(false);
    setTypeFilter("all");
    setConfirmTarget(null);
    setStatusMsg("");
    setErrorMsg("");

    const onSubErr = (err) => {
      if (err?.message) setErrorMsg(err.message);
    };
    const unsub = subscribeSettings(activeFestival, setSettings, onSubErr);
    loadRecords();
    return () => unsub();
  }, [activeFestival, loadRecords]);

  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    records.forEach((r) => {
      const amt = Number(r.amount || 0);
      if (r.type === "income") income += amt;
      else expense += amt;
    });
    return { income, expense, balance: income - expense };
  }, [records]);

  const filteredRecords = useMemo(() => {
    if (typeFilter === "all") return records;
    return records.filter((r) => r.type === typeFilter);
  }, [records, typeFilter]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatusMsg("");
    setErrorMsg("");
    setSaving(true);
    try {
      await saveFinanceRecord(
        activeFestival,
        form.id,
        { ...form, amount: Number(form.amount || 0) },
        !editing,
      );
      setStatusMsg(editing ? "Finance entry updated." : "Finance entry added.");
      setForm(EMPTY_RECORD);
      setEditing(false);
      await loadRecords();
    } catch (err) {
      setErrorMsg(err?.message || "Could not save finance entry.");
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmTarget) return;
    setDeleting(true);
    setStatusMsg("");
    setErrorMsg("");
    try {
      await deleteFinanceRecord(activeFestival, confirmTarget.id);
      if (editing && form.id === confirmTarget.id) {
        setForm(EMPTY_RECORD);
        setEditing(false);
      }
      setStatusMsg(`Deleted finance entry "${confirmTarget.title}".`);
      setConfirmTarget(null);
      await loadRecords();
    } catch (err) {
      setErrorMsg(err?.message || "Could not delete finance entry.");
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = () => {
    setErrorMsg("");
    try {
      const rows = records.map((r) => ({
        Date: r.date,
        Type: r.type.toUpperCase(),
        Title: r.title,
        Category: r.category,
        Amount: r.amount,
        Notes: r.notes || "",
      }));
      exportRowsToExcel(rows, "Festival_Finance_Ledger.xlsx", "Finance");
    } catch (err) {
      setErrorMsg(err?.message || "Could not export Excel ledger.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
            Festival Finance Ledger
          </h2>
          <p className="text-xs text-[var(--color-ink-soft)]">
            Track sponsorships, committee contributions, stage expenses, and prizes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={records.length === 0}
            onClick={async () => {
              setErrorMsg("");
              try {
                await exportFinanceLedgerPdf(records, summary, settings);
              } catch (err) {
                setErrorMsg(
                  err?.message || "Could not export Finance Statement PDF.",
                );
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-pill-active px-4 py-2 min-h-[40px] text-xs font-semibold hover:brightness-105 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Finance Statement PDF</span>
          </button>
          <button
            type="button"
            disabled={records.length === 0}
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-4 py-2 min-h-[40px] text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export Excel</span>
          </button>
        </div>
      </div>

      <AdminPageGuide
        stepLabel="Management · Festival Finance Ledger"
        summary="Private income and expense tracker for committee treasurers (never shown on the public website)."
        tips={[
          "Choose Income (sponsorships, donations) or Expense (stage, prizes, food) and enter the amount.",
          "Tap Finance Statement PDF or Export Excel anytime for an instant committee balance sheet.",
        ]}
      />

      <ActionFeedbackBanner
        status={statusMsg}
        error={errorMsg}
        onDismissStatus={() => setStatusMsg("")}
        onDismissError={() => setErrorMsg("")}
        onRetry={errorMsg ? loadRecords : undefined}
      />

      {/* Unified Financial Telemetry Strip */}
      <LiquidGlassPanel className="rounded-2xl overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--color-line)]">
          <div className="p-5">
            <p className="text-xs font-medium text-[var(--color-ink-soft)]">
              Total Income
            </p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#16A34A]">
              {summary.income.toLocaleString()}
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-[var(--color-ink-soft)]">
              Total Expenses
            </p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[var(--color-rose-700)]">
              {summary.expense.toLocaleString()}
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-[var(--color-ink-soft)]">
              Net Balance
            </p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums">
              {summary.balance.toLocaleString()}
            </p>
          </div>
        </div>
      </LiquidGlassPanel>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <LiquidGlassPanel
          as="form"
          onSubmit={handleSubmit}
          className="lg:col-span-4 rounded-2xl p-5 space-y-3.5 self-start"
        >
          <h3 className="text-sm font-bold">
            {editing ? "Edit Entry" : "Record Transaction"}
          </h3>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Type
              </label>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value })}
                className="mt-1 w-full rounded-lg liquid-glass-input px-2.5 py-2 min-h-[40px] text-xs font-medium"
              >
                <option value="expense">Expense</option>
                <option value="income">Income</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Date
              </label>
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="mt-1 w-full rounded-lg liquid-glass-input px-2.5 py-2 min-h-[40px] text-xs font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
              Description
            </label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Stage audio & lighting"
              className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Category
              </label>
              <input
                required
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Amount
              </label>
              <input
                type="number"
                min={0}
                required
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
              Notes (optional)
            </label>
            <input
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-xs"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg liquid-glass-pill-active px-4 py-2 min-h-[40px] text-xs font-semibold hover:brightness-105 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>
                {saving ? "Saving..." : editing ? "Update" : "Add Entry"}
              </span>
            </button>
            {editing && (
              <button
                type="button"
                onClick={() => {
                  setForm(EMPTY_RECORD);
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
            <h3 className="text-sm font-bold">
              Transactions ({filteredRecords.length})
            </h3>
            <div className="flex items-center gap-1">
              {[
                { id: "all", label: "All" },
                { id: "income", label: "Income" },
                { id: "expense", label: "Expenses" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTypeFilter(tab.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    typeFilter === tab.id
                      ? "liquid-glass-pill-active"
                      : "liquid-glass-input text-[var(--color-ink-soft)]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredRecords.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title={
                records.length === 0
                  ? "No financial entries logged yet"
                  : `No ${typeFilter} transactions logged`
              }
              description={
                records.length === 0
                  ? "Record an income or expense entry on the left to start tracking the festival budget."
                  : "Switch back to All transactions to see the complete ledger."
              }
              actionLabel={typeFilter !== "all" ? "Show All Transactions" : ""}
              onAction={
                typeFilter !== "all" ? () => setTypeFilter("all") : undefined
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--color-line)] text-xs text-[var(--color-ink-soft)]">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Description</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-line)]">
                  {filteredRecords.map((r) => (
                    <tr
                      key={r.id}
                      className="hover:bg-[var(--color-surface-muted)]/60 transition-colors"
                    >
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-[var(--color-ink-soft)]">
                        {r.date}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium">{r.title}</p>
                        {r.notes && (
                          <p className="text-xs text-[var(--color-ink-soft)]">
                            {r.notes}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--color-ink-soft)]">
                        {r.category}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono font-bold tabular-nums ${
                          r.type === "income"
                            ? "text-[#16A34A]"
                            : "text-[var(--color-rose-700)]"
                        }`}
                      >
                        {r.type === "income" ? "+" : "-"}
                        {Number(r.amount || 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setForm(r);
                              setEditing(true);
                            }}
                            aria-label={`Edit ${r.title}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmTarget(r)}
                            aria-label={`Delete ${r.title}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-rose-700)] hover:bg-[var(--color-rose-100)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </LiquidGlassPanel>
      </div>

      <ConfirmModal
        open={Boolean(confirmTarget)}
        title="Delete Finance Entry"
        message={
          confirmTarget
            ? `Permanently delete "${confirmTarget.title}" (${Number(confirmTarget.amount || 0).toLocaleString()}) from the finance ledger?`
            : ""
        }
        confirmLabel="Delete Entry"
        busy={deleting}
        onCancel={() => setConfirmTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
