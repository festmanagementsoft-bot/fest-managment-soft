import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { LiquidGlassPanel } from "./LiquidGlass.jsx";
import { ConfirmModal, EmptyState } from "./UiPrimitives.jsx";
import { auth } from "../lib/firebase.js";

const CATEGORY_LABELS = {
  all: "All Events",
  probe_attempt: "Restricted Probes",
  malicious_payload: "Payload Attacks",
  rate_limit: "Rate Limits",
  auth_failure: "Auth Probes",
  method_blocked: "Blocked Methods",
  malformed_request: "Malformed URIs",
};

function formatEventTime(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString([], {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return iso;
  }
}

export default function SecurityMonitorPanel({ compact = false, onSummaryChange }) {
  const [data, setData] = useState({
    totalBlocked: 0,
    lastAttackAt: null,
    recentHighCount: 0,
    counts: {},
    events: [],
  });
  const [loading, setLoading] = useState(true);
  const [clearing, setClearing] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [errorMsg, setErrorMsg] = useState("");

  const fetchSecurityEvents = useCallback(async () => {
    setErrorMsg("");
    try {
      const token = await auth.currentUser?.getIdToken?.();
      if (!token) return;
      const resp = await fetch("/api/security/events", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(payload?.error || "Could not load security feed.");
      }
      setData(payload);
      onSummaryChange?.(payload);
    } catch (err) {
      setErrorMsg(err?.message || "Unable to load security events.");
    } finally {
      setLoading(false);
    }
  }, [onSummaryChange]);

  useEffect(() => {
    fetchSecurityEvents();
    const timer = setInterval(fetchSecurityEvents, 30_000);
    return () => clearInterval(timer);
  }, [fetchSecurityEvents]);

  const handleConfirmClear = async () => {
    setClearing(true);
    setErrorMsg("");
    try {
      const token = await auth.currentUser?.getIdToken?.();
      if (!token) throw new Error("Admin session expired.");
      const resp = await fetch("/api/security/clear", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) {
        const errPayload = await resp.json().catch(() => ({}));
        throw new Error(errPayload?.error || "Failed to clear security log.");
      }
      setConfirmClear(false);
      await fetchSecurityEvents();
    } catch (err) {
      setErrorMsg(err?.message || "Could not clear security log.");
    } finally {
      setClearing(false);
    }
  };

  const filteredEvents = useMemo(() => {
    const list = Array.isArray(data.events) ? data.events : [];
    const matched =
      categoryFilter === "all"
        ? list
        : list.filter((ev) => ev.category === categoryFilter);
    return compact ? matched.slice(0, 6) : matched.slice(0, 40);
  }, [data.events, categoryFilter, compact]);

  const hasAlerts = Number(data.totalBlocked || 0) > 0;

  return (
    <LiquidGlassPanel as="section" className="rounded-2xl overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-line)] px-5 py-4">
        <div className="flex items-center gap-2.5 min-w-0">
          {hasAlerts ? (
            <ShieldAlert className="h-4 w-4 text-amber-500 shrink-0" />
          ) : (
            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          )}
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[var(--color-sky-950)]">
              Website Attack &amp; Firewall Monitor
            </h3>
            <p className="text-xs text-[var(--color-ink-soft)] truncate">
              {hasAlerts
                ? `${data.totalBlocked} blocked attempt${data.totalBlocked === 1 ? "" : "s"} recorded · Last alert ${formatEventTime(data.lastAttackAt)}`
                : "No hostile probes, injection attempts, or rate-limit triggers detected."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={fetchSecurityEvents}
            disabled={loading}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold hover:border-[var(--color-sky-700)]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
          {hasAlerts && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold text-[var(--color-rose-700)] hover:border-[var(--color-rose-500)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear Log</span>
            </button>
          )}
        </div>
      </div>

      {/* Category Totals Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-[var(--color-line)] border-b border-[var(--color-line)] bg-[var(--color-surface-muted)]/50">
        {[
          { key: "probe_attempt", label: "Path Probes" },
          { key: "malicious_payload", label: "XSS / SQLi" },
          { key: "rate_limit", label: "Rate Limits" },
          { key: "auth_failure", label: "Auth Fails" },
          { key: "method_blocked", label: "Bad Methods" },
          { key: "malformed_request", label: "Malformed URI" },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() =>
              setCategoryFilter((prev) => (prev === item.key ? "all" : item.key))
            }
            className={`px-4 py-3 text-left transition-colors ${
              categoryFilter === item.key
                ? "bg-[var(--color-surface)]"
                : "hover:bg-[var(--color-surface)]/70"
            }`}
          >
            <p className="text-[11px] font-medium text-[var(--color-ink-soft)] truncate">
              {item.label}
            </p>
            <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-[var(--color-sky-950)]">
              {Number(data.counts?.[item.key] || 0)}
            </p>
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="border-b border-[var(--color-line)] bg-rose-500/10 px-5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {categoryFilter !== "all" && (
        <div className="flex items-center justify-between border-b border-[var(--color-line)] px-5 py-2 text-xs bg-[var(--color-surface-muted)]/40">
          <span className="font-medium text-[var(--color-ink-soft)]">
            Showing: <strong className="text-[var(--color-ink)]">{CATEGORY_LABELS[categoryFilter]}</strong>
          </span>
          <button
            type="button"
            onClick={() => setCategoryFilter("all")}
            className="font-semibold text-[var(--color-sky-700)] hover:underline"
          >
            Show All
          </button>
        </div>
      )}

      {filteredEvents.length === 0 ? (
        <EmptyState
          icon={Activity}
          title={hasAlerts ? "No matching security events" : "All clear — no attacks logged"}
          description={
            hasAlerts
              ? "Try switching the filter above to inspect other blocked categories."
              : "The application firewall is actively blocking path scans, XSS/SQLi payloads, and burst traffic."
          }
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--color-line)] text-[var(--color-ink-soft)]">
              <tr>
                <th className="px-5 py-2.5 font-semibold">Time</th>
                <th className="px-4 py-2.5 font-semibold">Type</th>
                <th className="px-4 py-2.5 font-semibold">Target</th>
                <th className="px-4 py-2.5 font-semibold">Source</th>
                <th className="px-5 py-2.5 font-semibold text-right">HTTP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-line)]">
              {filteredEvents.map((ev) => (
                <tr
                  key={ev.id}
                  className="hover:bg-[var(--color-surface-muted)]/60 transition-colors"
                >
                  <td className="px-5 py-2.5 font-mono text-[11px] text-[var(--color-ink-soft)] whitespace-nowrap">
                    {formatEventTime(ev.timestamp)}
                  </td>
                  <td className="px-4 py-2.5">
                    <p className="font-semibold text-[var(--color-ink)]">
                      {CATEGORY_LABELS[ev.category] || ev.category}
                    </p>
                    <p className="text-[11px] text-[var(--color-ink-soft)] truncate max-w-xs">
                      {ev.reason}
                    </p>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-[var(--color-ink)]">
                    <span className="font-bold mr-1.5 text-[var(--color-sky-700)]">
                      {ev.method}
                    </span>
                    <span className="break-all">{ev.path}</span>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-[var(--color-ink-soft)] whitespace-nowrap">
                    {ev.maskedIp}
                  </td>
                  <td className="px-5 py-2.5 text-right font-mono font-bold tabular-nums">
                    <span
                      className={
                        ev.severity === "high"
                          ? "text-[var(--color-rose-700)]"
                          : "text-amber-600 dark:text-amber-400"
                      }
                    >
                      {ev.statusCode}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmModal
        open={confirmClear}
        title="Clear Firewall Alert Log"
        message="Reset the in-memory attack counters and clear all recorded firewall alerts?"
        confirmLabel="Clear Alerts"
        busy={clearing}
        onCancel={() => setConfirmClear(false)}
        onConfirm={handleConfirmClear}
      />
    </LiquidGlassPanel>
  );
}
