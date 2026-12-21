import { useEffect, useRef, useState } from "react";
import { Download, Image as ImageIcon, Sparkles, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { formatProgramNumber } from "../lib/programNumbering.ts";
import {
  FESTIVAL_DOMAIN,
  FESTIVAL_HOST,
  downloadNodeAsPng,
  exportNodeAsPdf,
} from "../lib/festivalExports.js";
import { formatPoints } from "../lib/festivalService.js";

function resolveStageZone(item) {
  if (!item) return "Stage";
  return item.stageZone || (item.isStageItem === false ? "Off Stage" : "Stage");
}

export default function WinnerSpotlightModal({ result, settings, onClose }) {
  const cardRef = useRef(null);
  const [busy, setBusy] = useState("");
  const [exportError, setExportError] = useState("");

  useEffect(() => {
    if (!result) return;
    setExportError("");
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [result, onClose]);

  if (!result) return null;

  const runExport = async (type) => {
    setBusy(type);
    setExportError("");
    try {
      const code = result.programCode || "Event";
      if (type === "pdf") {
        await exportNodeAsPdf(cardRef.current, `Result_${code}.pdf`);
      } else {
        await downloadNodeAsPng(cardRef.current, `Result_${code}.png`);
      }
    } catch (err) {
      setExportError(err?.message || "Could not export result card.");
    } finally {
      setBusy("");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Official Event Winner Card"
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="liquid-glass animate-surface-in w-full max-w-xl rounded-[26px] p-5 sm:p-6 text-[var(--color-ink)] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-line)] pb-3 mb-4">
          <h3 className="text-sm font-bold text-[var(--color-sky-950)]">
            Official Event Winner Card
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => runExport("pdf")}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg liquid-glass-pill-active px-3.5 py-1.5 text-xs font-semibold disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{busy === "pdf" ? "Saving..." : "PDF"}</span>
            </button>
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => runExport("png")}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg liquid-glass-input px-3.5 py-1.5 text-xs font-semibold text-[var(--color-ink)] disabled:opacity-60"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              <span>{busy === "png" ? "Saving..." : "PNG"}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close winner card"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg liquid-glass-input text-[var(--color-ink-soft)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {exportError && (
          <p
            role="alert"
            className="mb-3 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-[var(--color-rose-700)]"
          >
            {exportError}
          </p>
        )}

        <div
          ref={cardRef}
          className="rounded-2xl border border-sky-200 bg-gradient-to-br from-white via-[#F5FAFF] to-[#E0F2FE] p-6 sm:p-7 text-slate-900"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0284C7]">
                {settings?.instituteName} · {settings?.festivalTitle}
              </p>
              <h4 className="mt-1 font-display text-2xl sm:text-3xl font-bold leading-tight text-slate-950">
                {result.programName}
              </h4>
              <p className="mt-1 text-xs font-semibold text-slate-600">
                {formatProgramNumber(result.programCode)} · {result.categoryName || "General"} ·{" "}
                {resolveStageZone(result)} ·{" "}
                {result.programType === "group"
                  ? "Group Event"
                  : result.programType === "general"
                    ? "General"
                    : "Individual"}
              </p>
            </div>
            <Sparkles className="h-6 w-6 text-[#0284C7] shrink-0" />
          </div>

          <div className="mt-5 divide-y divide-sky-200/80 rounded-xl border border-sky-200/80 bg-white/75">
            {(result.winners || []).map((w, i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-3 px-4 py-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-xs font-bold text-[#0284C7] w-8 shrink-0">
                    {w.rank === 1
                      ? "1st"
                      : w.rank === 2
                        ? "2nd"
                        : w.rank === 3
                          ? "3rd"
                          : "Gr"}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">
                      {w.participantName}
                    </p>
                    <p className="text-xs text-slate-600">
                      {w.teamName}
                      {w.chestNo ? ` · Chest ${w.chestNo}` : ""}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-xs font-bold text-[#0284C7] shrink-0">
                  {w.grade && w.grade !== "None" ? `${w.grade} · ` : ""}
                  {formatPoints(w.points)} pts
                </span>
              </div>
            ))}
          </div>

          <div className="mt-5 flex items-center justify-between gap-4 border-t border-sky-200/80 pt-3">
            <div>
              <p className="text-[11px] font-bold text-slate-900">
                Official Verified Festival Result
              </p>
              <p className="text-[10px] text-slate-600">
                {FESTIVAL_HOST} · {settings?.academicYear}
              </p>
            </div>
            <div className="rounded-lg bg-white p-1.5 border border-sky-200/80 shadow-xs">
              <QRCodeSVG
                value={`${FESTIVAL_DOMAIN}/results?q=${encodeURIComponent(
                  result.programCode || result.programName,
                )}`}
                size={54}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
