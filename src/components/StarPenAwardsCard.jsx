import { useState } from "react";
import { ChevronDown, Info, RotateCcw, Trophy } from "lucide-react";
import { GlassIcon } from "./LiquidGlass.jsx";
import {
  AWARD_SCOPE_MODES,
  formatPoints,
  ZONE_TYPES,
} from "../lib/festivalService.js";

/**
 * Unified Star & Pen of the Fest panel.
 * Supports Admin explainability + scope filtering, as well as the clean
 * Public Top-3 Boys/Girls mode (no rank numbers, only points, no "All" selector).
 */
export default function StarPenAwardsCard({
  starAndPen,
  awardScopeMode = "all",
  onScopeModeChange,
  awardSelectedZones = ZONE_TYPES,
  availableZones = ZONE_TYPES,
  onToggleZone,
  onResetDefault,
  showResetButton = false,
  showExplainability = true,
  showScopeControls = true,
  publicTopThreeMode = false,
  compact = false,
  className = "",
}) {
  const [explainOpen, setExplainOpen] = useState(false);

  if (!starAndPen) return null;

  const displayZones =
    Array.isArray(availableZones) && availableZones.length > 0
      ? availableZones
      : ZONE_TYPES;

  const renderPublicTopThreeColumn = (award) => {
    const entries = Array.isArray(award?.topThree)
      ? award.topThree.slice(0, 3)
      : award?.contenders?.slice(0, 3) || [];

    return (
      <div className="px-5 py-4 min-w-0">
        <p className="text-xs font-bold text-[var(--color-sky-700)]">
          {award.title}
        </p>

        {entries.length === 0 ? (
          <p className="mt-2 text-xs text-[var(--color-ink-soft)]">
            {award.emptyHint}
          </p>
        ) : (
          <div className="mt-3 divide-y divide-[var(--color-line)]">
            {entries.map((person) => (
              <div
                key={person.key || `${person.chestNo}_${person.name}`}
                className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 min-w-0"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--color-ink)] truncate">
                    {person.name}
                  </p>
                  <p className="text-xs text-[var(--color-ink-soft)] truncate">
                    {person.teamName}
                    {person.chestNo ? ` · Chest ${person.chestNo}` : ""}
                  </p>
                </div>
                <span className="font-mono text-xs font-bold tabular-nums text-[var(--color-sky-900)] shrink-0">
                  {formatPoints(person.scopedPoints ?? person.totalPoints)} pts
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderAwardColumn = (award) => {
    if (publicTopThreeMode) {
      return renderPublicTopThreeColumn(award);
    }

    const programs =
      award.winner?.matchingPrograms ||
      award.contenders[0]?.matchingPrograms ||
      [];
    return (
      <div className={compact ? "px-5 py-3 min-w-0" : "px-5 py-4 min-w-0"}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-sky-700)]">
              {award.title}
            </p>
            {award.isTie ? (
              <p className="mt-0.5 text-sm font-bold text-amber-700 dark:text-amber-300 break-words">
                Tie:{" "}
                {award.contenders
                  .map((c) => `${c.name} (${c.teamName})`)
                  .join(", ")}
              </p>
            ) : award.winner ? (
              <p className="mt-0.5 text-sm sm:text-base font-bold text-[var(--color-ink)] truncate">
                {award.winner.name}{" "}
                <span className="font-normal text-xs text-[var(--color-ink-soft)]">
                  ({award.winner.teamName}
                  {award.winner.chestNo ? ` · #${award.winner.chestNo}` : ""})
                </span>
              </p>
            ) : (
              <p className="mt-0.5 text-xs text-[var(--color-ink-soft)]">
                {award.emptyHint}
              </p>
            )}
          </div>

          {award.contenders.length > 0 && (
            <div className="text-right shrink-0">
              <p className="font-mono text-sm font-bold tabular-nums text-[var(--color-sky-900)]">
                {formatPoints(award.topPoints)} pts
              </p>
              {showExplainability && (
                <p className="font-mono text-[11px] tabular-nums text-[var(--color-ink-soft)]">
                  Raw {formatPoints(award.topRawMarks)}
                </p>
              )}
            </div>
          )}
        </div>

        {showExplainability && award.tieResolvedByRawMarks && (
          <p className="mt-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
            Points tie resolved by higher total raw marks.
          </p>
        )}

        {showExplainability && explainOpen && (
          <div className="mt-3 rounded-xl border border-[var(--color-line)] bg-[var(--color-surface)] p-3 text-xs space-y-2">
            {award.ruleSummary && (
              <p className="text-[11px] text-[var(--color-ink-soft)] leading-relaxed">
                {award.ruleSummary}
              </p>
            )}

            {programs.length > 0 && (
              <div className="space-y-1 border-t border-[var(--color-line)] pt-2">
                <p className="text-[11px] font-semibold text-[var(--color-ink)]">
                  Qualifying events ({programs.length}):
                </p>
                <div className="space-y-1">
                  {programs.map((p, idx) => (
                    <div
                      key={`${p.programCode || p.programName}-${idx}`}
                      className="flex items-center justify-between gap-2 text-[11px]"
                    >
                      <span className="truncate text-[var(--color-ink-soft)]">
                        {p.programName}
                        {p.isGroup && p.participantCount > 1
                          ? ` (Group ÷ ${p.participantCount})`
                          : ""}
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-[var(--color-sky-900)] shrink-0">
                        {p.rank ? `#${p.rank}` : p.grade} ·{" "}
                        {formatPoints(p.points)} pts · Raw{" "}
                        {formatPoints(p.rawScore)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {award.runnerUp && (
              <p className="border-t border-[var(--color-line)] pt-1.5 text-[11px] text-[var(--color-ink-soft)] tabular-nums">
                Runner-up:{" "}
                <strong className="text-[var(--color-ink)]">
                  {award.runnerUp.name}
                </strong>{" "}
                ({formatPoints(award.runnerUp.scopedPoints)} pts · Raw{" "}
                {formatPoints(award.runnerUp.scopedRawMarks)})
              </p>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className={`border-b border-[var(--color-line)] bg-[var(--color-surface-muted)] ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-line)] px-5 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <GlassIcon icon={Trophy} tone="amber" size="sm" />
          <span className="text-xs font-bold text-[var(--color-sky-900)] truncate">
            {publicTopThreeMode
              ? "Star & Pen Leaders · Boys & Girls"
              : `Star & Pen of the Fest · ${starAndPen.scopeLabel}`}
          </span>
        </div>

        {(showScopeControls || showExplainability) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {showScopeControls && (
              <>
                <select
                  value={awardScopeMode}
                  onChange={(e) => onScopeModeChange?.(e.target.value)}
                  aria-label="Star and Pen award scope"
                  className="min-h-[32px] rounded-lg liquid-glass-input px-2.5 py-1 text-xs font-semibold"
                >
                  {AWARD_SCOPE_MODES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>

                {(awardScopeMode === "zone" ||
                  awardScopeMode === "selected_zone_general") && (
                  <div className="flex flex-wrap items-center gap-1">
                    {displayZones.map((z) => {
                      const active = awardSelectedZones.includes(z);
                      return (
                        <button
                          key={z}
                          type="button"
                          onClick={() => onToggleZone?.(z)}
                          className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                            active
                              ? "liquid-glass-pill-active"
                              : "liquid-glass-input text-[var(--color-ink-soft)]"
                          }`}
                        >
                          {z}
                        </button>
                      );
                    })}
                  </div>
                )}

                {showResetButton && onResetDefault && (
                  <button
                    type="button"
                    onClick={onResetDefault}
                    title="Reset filter to Settings default"
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg liquid-glass-input px-2.5 py-1 text-xs font-semibold text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Default</span>
                  </button>
                )}
              </>
            )}

            {showExplainability && (
              <button
                type="button"
                aria-expanded={explainOpen}
                onClick={() => setExplainOpen((prev) => !prev)}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg liquid-glass-input px-2.5 py-1 text-xs font-semibold text-[var(--color-sky-700)] hover:border-[var(--color-sky-700)]"
              >
                <Info className="h-3 w-3 shrink-0" />
                <span>
                  {explainOpen ? "Hide breakdown" : "How it's scored"}
                </span>
                <ChevronDown
                  className={`h-3 w-3 transition-transform ${
                    explainOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[var(--color-line)]">
        {renderAwardColumn(starAndPen.star)}
        {renderAwardColumn(starAndPen.pen)}
      </div>
    </div>
  );
}
