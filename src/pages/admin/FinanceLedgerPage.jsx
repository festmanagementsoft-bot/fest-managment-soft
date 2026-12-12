import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, Pencil, Plus, Trash2 } from "lucide-react";
import { LiquidGlassPanel } from "../../components/LiquidGlass.jsx";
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
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const loadRecords = useCallback(async () => {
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
    setStatusMsg("");
    setErrorMsg("");
    const unsub = subscribeSettings(activeFestival, setSettings);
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatusMsg("");
    setErrorMsg("");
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
            className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-pill-active px-4 py-2 text-xs font-semibold hover:brightness-105 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Finance Statement PDF</span>
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-input px-4 py-2 text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export Excel</span>
          </button>
        </div>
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

      {/* KPI Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <LiquidGlassPanel interactive className="rounded-3xl p-5">
          <p className="text-xs font-medium text-[var(--color-ink-soft)]">
            Total Income
          </p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#16A34A]">
            {summary.income.toLocaleString()}
          </p>
        </LiquidGlassPanel>
        <LiquidGlassPanel interactive className="rounded-3xl p-5">
          <p className="text-xs font-medium text-[var(--color-ink-soft)]">
            Total Expenses
          </p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[var(--color-rose-700)]">
            {summary.expense.toLocaleString()}
          </p>
        </LiquidGlassPanel>
        <LiquidGlassPanel interactive className="rounded-3xl p-5">
          <p className="text-xs font-medium text-[var(--color-ink-soft)]">
            Net Balance
          </p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
            {summary.balance.toLocaleString()}
          </p>
        </LiquidGlassPanel>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <LiquidGlassPanel
          as="form"
          onSubmit={handleSubmit}
          className="lg:col-span-4 rounded-3xl p-5 space-y-3.5 self-start"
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
                className="mt-1 w-full rounded-xl liquid-glass-input px-2.5 py-2 text-xs font-medium"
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
                className="mt-1 w-full rounded-xl liquid-glass-input px-2.5 py-2 text-xs font-mono"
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
              className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm"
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
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-xs"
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
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm font-mono tabular-nums"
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
              className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-xs"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl liquid-glass-pill-active px-4 py-2.5 text-xs font-semibold hover:brightness-105 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>{editing ? "Update" : "Add Entry"}</span>
            </button>
            {editing && (
              <button
                type="button"
                onClick={() => {
                  setForm(EMPTY_RECORD);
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
                {records.map((r) => (
                  <tr key={r.id}>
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
                          className="rounded-lg p-1.5 text-[var(--color-ink-soft)] hover:bg-[var(--color-surface)]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            setStatusMsg("");
                            setErrorMsg("");
                            try {
                              await deleteFinanceRecord(activeFestival, r.id);
                              setStatusMsg("Finance entry deleted.");
                              await loadRecords();
                            } catch (err) {
                              setErrorMsg(
                                err?.message || "Could not delete finance entry.",
                              );
                            }
                          }}
                          aria-label={`Delete ${r.title}`}
                          className="rounded-lg p-1.5 text-[var(--color-rose-700)] hover:bg-[var(--color-rose-100)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {records.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-8 text-center text-xs text-[var(--color-ink-soft)]"
                    >
                      No financial entries logged yet.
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
