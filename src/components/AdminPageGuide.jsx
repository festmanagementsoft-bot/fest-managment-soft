import { useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { ArrowLeft, ArrowRight, ChevronDown, HelpCircle } from "lucide-react";
import { LiquidGlassPanel } from "./LiquidGlass.jsx";

const MELAD_WORKFLOW_STEPS = [
  { to: "/admin/teams", num: "1", label: "Teams" },
  { to: "/admin/students", num: "2", label: "Students" },
  { to: "/admin/programs", num: "3", label: "Programs" },
  { to: "/admin/schedule", num: "4", label: "Schedule" },
  { to: "/admin/announcements", num: "5", label: "Notices" },
  { to: "/admin/mark-entry", num: "6", label: "Marks" },
  { to: "/admin/results", num: "7", label: "Results" },
];

export default function AdminPageGuide({
  stepLabel,
  summary,
  tips = [],
  prevTo = "",
  prevLabel = "",
  nextTo = "",
  nextLabel = "",
}) {
  const [tipsOpen, setTipsOpen] = useState(false);
  const { pathname } = useLocation();
  const isWorkflowRoute = MELAD_WORKFLOW_STEPS.some((s) => s.to === pathname);

  return (
    <LiquidGlassPanel className="rounded-xl px-4 py-3 sm:px-5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <HelpCircle className="h-4 w-4 text-[var(--color-sky-700)] shrink-0" />
          <div className="min-w-0 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <p className="text-xs font-bold text-[var(--color-sky-950)] whitespace-nowrap">
              {stepLabel}
            </p>
            {summary && (
              <p className="text-xs text-[var(--color-ink-soft)] truncate sm:whitespace-normal">
                {summary}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {tips.length > 0 && (
            <button
              type="button"
              onClick={() => setTipsOpen((prev) => !prev)}
              aria-expanded={tipsOpen}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg liquid-glass-input px-2.5 py-1 text-xs font-semibold text-[var(--color-ink-soft)] hover:text-[var(--color-ink)] whitespace-nowrap shrink-0"
            >
              <span>{tipsOpen ? "Hide Tips" : "How it works"}</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${
                  tipsOpen ? "rotate-180" : ""
                }`}
              />
            </button>
          )}
          {prevTo && prevLabel && (
            <Link
              to={prevTo}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg liquid-glass-input px-2.5 py-1 text-xs font-semibold text-[var(--color-ink-soft)] hover:text-[var(--color-ink)] whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{prevLabel}</span>
            </Link>
          )}
          {nextTo && nextLabel && (
            <Link
              to={nextTo}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg liquid-glass-pill-active px-3 py-1 text-xs font-semibold hover:brightness-105 whitespace-nowrap shrink-0"
            >
              <span>Next: {nextLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>

      {isWorkflowRoute && (
        <nav
          aria-label="Festival setup steps 1 to 7"
          className="flex items-center gap-1 overflow-x-auto border-t border-[var(--color-line)] pt-2"
        >
          {MELAD_WORKFLOW_STEPS.map((step) => (
            <NavLink
              key={step.to}
              to={step.to}
              className={({ isActive }) =>
                `inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 min-h-[30px] text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                  isActive
                    ? "liquid-glass-pill-active"
                    : "text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)]/80 hover:text-[var(--color-ink)]"
                }`
              }
            >
              <span className="font-mono text-[11px] opacity-80 tabular-nums">
                {step.num}.
              </span>
              <span>{step.label}</span>
            </NavLink>
          ))}
        </nav>
      )}

      {tipsOpen && tips.length > 0 && (
        <ol className="animate-surface-in border-t border-[var(--color-line)] pt-2.5 grid grid-cols-1 sm:grid-cols-3 gap-x-5 gap-y-1.5 text-xs text-[var(--color-ink)]">
          {tips.map((tip, idx) => (
            <li key={idx} className="leading-relaxed">
              <span className="font-mono font-bold text-[var(--color-sky-700)] mr-1.5 tabular-nums">
                {idx + 1}.
              </span>
              {tip}
            </li>
          ))}
        </ol>
      )}
    </LiquidGlassPanel>
  );
}
