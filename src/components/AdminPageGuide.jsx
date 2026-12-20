import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, ChevronDown, HelpCircle } from "lucide-react";
import { LiquidGlassPanel } from "./LiquidGlass.jsx";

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

  return (
    <LiquidGlassPanel className="rounded-xl px-3.5 py-2 sm:px-4 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className="font-mono text-[11px] font-bold text-[var(--color-sky-700)] whitespace-nowrap shrink-0">
            {stepLabel}
          </span>
          {summary && (
            <p className="text-xs text-[var(--color-ink-soft)] truncate hidden sm:block">
              · {summary}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {tips.length > 0 && (
            <button
              type="button"
              onClick={() => setTipsOpen((prev) => !prev)}
              aria-expanded={tipsOpen}
              className="inline-flex min-h-[28px] items-center gap-1 rounded-lg liquid-glass-input px-2 py-1 text-[11px] font-semibold text-[var(--color-ink-soft)] hover:text-[var(--color-ink)] whitespace-nowrap shrink-0"
            >
              <HelpCircle className="h-3 w-3 text-[var(--color-sky-700)]" />
              <span>{tipsOpen ? "Hide Tips" : "Tips"}</span>
              <ChevronDown
                className={`h-3 w-3 transition-transform ${
                  tipsOpen ? "rotate-180" : ""
                }`}
              />
            </button>
          )}
          {prevTo && prevLabel && (
            <Link
              to={prevTo}
              className="inline-flex min-h-[28px] items-center gap-1 rounded-lg liquid-glass-input px-2 py-1 text-[11px] font-semibold text-[var(--color-ink-soft)] hover:text-[var(--color-ink)] whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3 w-3" />
              <span className="hidden xs:inline">{prevLabel}</span>
            </Link>
          )}
          {nextTo && nextLabel && (
            <Link
              to={nextTo}
              className="inline-flex min-h-[28px] items-center gap-1 rounded-lg liquid-glass-pill-active px-2.5 py-1 text-[11px] font-semibold hover:brightness-105 whitespace-nowrap shrink-0"
            >
              <span>Next: {nextLabel}</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          )}
        </div>
      </div>

      {tipsOpen && tips.length > 0 && (
        <ol className="animate-surface-in border-t border-[var(--color-line)] pt-2 grid grid-cols-1 sm:grid-cols-3 gap-x-5 gap-y-1.5 text-xs text-[var(--color-ink)]">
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
