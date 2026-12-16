import { useEffect } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  Radio,
  RefreshCw,
  RotateCcw,
  X,
} from "lucide-react";

/**
 * Nielsen #1 & #9: Clear inline feedback banner with optional retry/dismiss actions.
 */
export function ActionFeedbackBanner({
  error = "",
  status = "",
  warning = "",
  onDismissError,
  onDismissStatus,
  onDismissWarning,
  onRetry,
  className = "",
}) {
  if (!error && !status && !warning) return null;

  return (
    <div className={`space-y-2 ${className}`}>
      {error && (
        <div
          role="alert"
          className="animate-surface-in flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-[var(--color-rose-700)]"
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span className="break-words">{error}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-[var(--color-surface)] px-2.5 py-1 text-[11px] font-bold hover:brightness-95"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Retry</span>
              </button>
            )}
            {onDismissError && (
              <button
                type="button"
                onClick={onDismissError}
                aria-label="Dismiss error"
                className="inline-flex h-6 w-6 items-center justify-center rounded-md hover:bg-rose-500/15"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {warning && (
        <div
          role="status"
          className="animate-surface-in flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs font-semibold text-amber-800 dark:text-amber-300"
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Info className="h-4 w-4 shrink-0" />
            <span className="break-words">{warning}</span>
          </div>
          {onDismissWarning && (
            <button
              type="button"
              onClick={onDismissWarning}
              aria-label="Dismiss notice"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md hover:bg-amber-500/15 shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {status && (
        <div
          role="status"
          className="animate-surface-in flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span className="break-words">{status}</span>
          </div>
          {onDismissStatus && (
            <button
              type="button"
              onClick={onDismissStatus}
              aria-label="Dismiss message"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md hover:bg-emerald-500/15 shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Nielsen #5: Accessible confirmation modal preventing accidental destructive actions
 * without using window.confirm.
 */
export function ConfirmModal({
  open = false,
  title = "Confirm Action",
  message = "",
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "danger",
  busy = false,
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape" && !busy) {
        onCancel?.();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  const isDanger = variant === "danger";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4"
      onClick={() => {
        if (!busy) onCancel?.();
      }}
    >
      <div
        className="liquid-glass animate-surface-in w-full max-w-md rounded-2xl p-6 text-[var(--color-ink)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <div
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              isDanger
                ? "bg-rose-500/15 text-[var(--color-rose-700)]"
                : "bg-[var(--color-surface-muted)] text-[var(--color-sky-700)]"
            }`}
          >
            <AlertTriangle className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3
              id="confirm-modal-title"
              className="font-display text-lg font-bold text-[var(--color-sky-950)]"
            >
              {title}
            </h3>
            {message && (
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-ink-soft)]">
                {message}
              </p>
            )}
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-[var(--color-line)] pt-4">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-[38px] rounded-lg liquid-glass-input px-4 py-2 text-xs font-semibold text-[var(--color-ink-soft)] hover:text-[var(--color-ink)] disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`min-h-[38px] rounded-lg px-4 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-60 ${
              isDanger
                ? "bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500"
                : "liquid-glass-pill-active hover:brightness-105"
            }`}
          >
            {busy ? "Working..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Clean editorial empty state with optional clear-filter recovery action.
 */
export function EmptyState({
  icon: Icon,
  title = "No records found",
  description = "",
  actionLabel = "",
  onAction,
  className = "",
}) {
  return (
    <div className={`px-6 py-10 text-center space-y-2.5 ${className}`}>
      {Icon && (
        <div className="liquid-glass-icon mx-auto h-11 w-11 rounded-2xl bg-gradient-to-br from-sky-400/24 via-blue-500/14 to-indigo-500/18 text-[var(--color-sky-700)]">
          <Icon className="h-5 w-5 shrink-0" strokeWidth={2.1} />
        </div>
      )}
      <p className="text-sm font-semibold text-[var(--color-sky-950)]">{title}</p>
      {description && (
        <p className="mx-auto max-w-md text-xs leading-relaxed text-[var(--color-ink-soft)]">
          {description}
        </p>
      )}
      {actionLabel && onAction && (
        <div className="pt-1">
          <button
            type="button"
            onClick={onAction}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg liquid-glass-input px-3.5 py-1.5 text-xs font-semibold text-[var(--color-sky-700)] hover:border-[var(--color-sky-700)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{actionLabel}</span>
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Semantic status indicator pairing icon + text cleanly.
 */
export function StatusTag({ status = "upcoming", className = "" }) {
  const norm = String(status || "").toLowerCase();
  if (norm === "live" || norm === "ongoing") {
    return (
      <span
        className={`inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#16A34A] dark:text-emerald-400 ${className}`}
      >
        <Radio className="h-3 w-3 shrink-0" />
        <span>Ongoing</span>
      </span>
    );
  }
  if (norm === "completed" || norm === "published" || norm === "approved") {
    return (
      <span
        className={`inline-flex items-center gap-1 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-400 ${className}`}
      >
        <CheckCircle2 className="h-3 w-3 shrink-0" />
        <span>
          {norm === "published"
            ? "Published"
            : norm === "approved"
              ? "Approved"
              : "Completed"}
        </span>
      </span>
    );
  }
  if (norm === "pending" || norm === "draft") {
    return (
      <span
        className={`inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-300 ${className}`}
      >
        <Clock className="h-3 w-3 shrink-0" />
        <span>{norm === "draft" ? "Draft" : "Pending"}</span>
      </span>
    );
  }
  if (norm === "revoked" || norm === "rejected") {
    return (
      <span
        className={`inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[var(--color-rose-700)] ${className}`}
      >
        <AlertTriangle className="h-3 w-3 shrink-0" />
        <span>{norm === "rejected" ? "Rejected" : "Revoked"}</span>
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[var(--color-sky-700)] ${className}`}
    >
      <Clock className="h-3 w-3 shrink-0" />
      <span>Upcoming</span>
    </span>
  );
}
