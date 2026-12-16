import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronDown, HelpCircle } from "lucide-react";
import { LiquidGlassPanel } from "./LiquidGlass.jsx";

export default function AdminPageGuide({
  stepLabel,
  summary,
  tips = [],
  nextTo = "",
  nextLabel = "",
}) {
  const [tipsOpen, setTipsOpen] = useState(false);

  return (
    <LiquidGlassPanel className="rounded-xl px-4 py-3 sm:px-5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <HelpCircle className="h-4 w-4 text-[var(--color-sky-700)] shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-bold text-[var(--color-sky-950)]">
              {stepLabel}
            </p>
            {summary && (
              <p className="text-xs text-[var(--color-ink-soft)] truncate sm:whitespace-normal">
                {summary}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {tips.length > 0 && (
            <button
              type="button"
              onClick={() => setTipsOpen((prev) => !prev)}
              aria-expanded={tipsOpen}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold text-[var(--color-ink-soft)] hover:text-[var(--color-ink)] whitespace-nowrap"
            >
              <span>{tipsOpen ? "Hide guide" : "How it works"}</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${
                  tipsOpen ? "rotate-180" : ""
                }`}
              />
            </button>
          )}
          {nextTo && nextLabel && (
            <Link
              to={nextTo}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg liquid-glass-pill-active px-3.5 py-1.5 text-xs font-semibold hover:brightness-105 whitespace-nowrap shrink-0"
            >
              <span>Next: {nextLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>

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
