import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Download,
  Lock,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { useAuth } from "../lib/authContext.jsx";
import {
  FESTIVAL_EDITIONS,
  subscribeAdminCollection,
  subscribeSettings,
} from "../lib/festivalService.js";
import {
  exportFinanceLedgerPdf,
  exportRowsToExcel,
} from "../lib/festivalExports.js";
import { computeFinanceCategoryBreakdown } from "../lib/meladAdminAnalytics.ts";

export default function FinanceAccessPage() {
  const { user, authReady, roleLoading, isAdmin, activeFestival, signInWithGoogle } =
    useAuth();
  const [searchParams] = useSearchParams();
  const festivalId = searchParams.get("festival") || activeFestival;

  const [settings, setSettings] = useState(null);
  const [records, setRecords] = useState([]);
  const [typeFilter, setTypeFilter] = useState("all");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!authReady || roleLoading || !user || !isAdmin) return undefined;
    const u1 = subscribeSettings(festivalId, setSettings);
    const u2 = subscribeAdminCollection(
      festivalId,
      "financeRecords",
      (rows) =>
        setRecords(
          [...rows].sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))),
        ),
      600,
    );
    return () => {
      u1();
      u2();
    };
  }, [festivalId, authReady, roleLoading, user, isAdmin]);

  const breakdown = useMemo(
    () => computeFinanceCategoryBreakdown(records),
    [records],
  );

  const visibleRecords = useMemo(() => {
    if (typeFilter === "all") return records;
    return records.filter((r) => r.type === typeFilter);
  }, [records, typeFilter]);

  if (!authReady || roleLoading || !user || !isAdmin) {
    return (
      <div className="min-h-screen bg-[#f1f5f9] dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 shadow-xl text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Committee Finance Access
          </h1>
          {!authReady || roleLoading ? (
            <p className="text-xs text-slate-500">Verifying committee access...</p>
          ) : !user ? (
            <>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Sign in with an authorized Google committee account to inspect the official income &amp; expense ledger.
              </p>
              <button
                type="button"
                onClick={signInWithGoogle}
                className="w-full inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-4 py-2 text-xs font-semibold text-white"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Sign In with Google</span>
              </button>
            </>
          ) : (
            <p className="text-xs text-amber-600">
              Account {user.email} is not listed as a committee treasurer/admin.
            </p>
          )}
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Public Festival Hub</span>
          </Link>
        </div>
      </div>
    );
  }

  const editionLabel = FESTIVAL_EDITIONS[festivalId]?.label || festivalId;

  return (
    <div className="min-h-screen bg-[#f1f5f9] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/admin/finance"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold hover:border-indigo-500 whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Admin Finance</span>
            </Link>
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-bold truncate">
                {settings?.instituteName || "Finance Management"}
              </h1>
              <p className="text-[11px] text-slate-500">
                Committee Treasurer Ledger · {editionLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={records.length === 0}
              onClick={() =>
                exportRowsToExcel(
                  records.map((r) => ({
                    Date: r.date,
                    Type: r.type,
                    Title: r.title,
                    Category: r.category,
                    Amount: r.amount,
                    Notes: r.notes || "",
                  })),
                  "Committee_Finance_Statement.xlsx",
                  "Finance",
                )
              }
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 text-indigo-600" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              disabled={records.length === 0}
              onClick={async () => {
                setErrorMsg("");
                try {
                  await exportFinanceLedgerPdf(
                    records,
                    {
                      income: breakdown.totalIncome,
                      expense: breakdown.totalExpense,
                      balance: breakdown.balance,
                    },
                    settings,
                  );
                } catch (err) {
                  setErrorMsg(err?.message || "Failed to generate Finance PDF.");
                }
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
            >
              <Wallet className="h-3.5 w-3.5" />
              <span>Statement PDF</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 py-6 space-y-5">
        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
            {errorMsg}
          </div>
        )}

        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Total Income
            </p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-emerald-600 tabular-nums">
              ₹{breakdown.totalIncome.toLocaleString("en-IN")}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Total Expense
            </p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-rose-600 tabular-nums">
              ₹{breakdown.totalExpense.toLocaleString("en-IN")}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Net Balance
            </p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-indigo-600 tabular-nums">
              ₹{breakdown.balance.toLocaleString("en-IN")}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Net Margin
            </p>
            <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums">
              {breakdown.netMarginPct}%
            </p>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
            <h2 className="text-sm font-bold">
              Official Ledger Entries ({visibleRecords.length})
            </h2>
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 text-xs font-semibold">
              {["all", "income", "expense"].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`rounded-md px-3 py-1 capitalize ${
                    typeFilter === t ? "bg-indigo-600 text-white" : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-5 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {visibleRecords.map((rec) => (
                  <tr key={rec.id}>
                    <td className="px-5 py-3 font-mono text-slate-500">{rec.date || "—"}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                          rec.type === "income"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {rec.type}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold">{rec.title}</td>
                    <td className="px-4 py-3 text-slate-500">{rec.category || "Other"}</td>
                    <td
                      className={`px-5 py-3 text-right font-mono font-bold tabular-nums ${
                        rec.type === "income" ? "text-emerald-600" : "text-rose-600"
                      }`}
                    >
                      {rec.type === "income" ? "+" : "-"}₹
                      {Number(rec.amount || 0).toLocaleString("en-IN")}
                    </td>
                  </tr>
                ))}
                {visibleRecords.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-slate-500">
                      No finance ledger entries recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
