import { useEffect } from "react";
import { X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import {
  FESTIVAL_DOMAIN,
  FESTIVAL_HOST,
  exportChestCardsPdf,
} from "../lib/festivalExports.js";

export default function IdCardsPreviewModal({
  open,
  onClose,
  students = [],
  teamsMap,
  catsMap,
  settings,
  registrations = [],
  programsMap,
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Printable Participant Chest Cards"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/55 backdrop-blur-sm p-4 sm:p-8"
    >
      <div className="animate-surface-in mx-auto max-w-5xl rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 text-[#0F355E] shadow-2xl">
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 mb-6">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold">
              Printable Participant Chest Cards ({students.length})
            </h3>
            <p className="text-xs text-slate-500">
              Downloads B&amp;W print-safe PDF or uses browser print preview.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                exportChestCardsPdf(
                  students,
                  teamsMap,
                  catsMap,
                  settings,
                  registrations,
                  programsMap,
                )
              }
              className="rounded-lg bg-[#1D4ED8] px-4 py-2 min-h-[38px] text-xs font-semibold text-white hover:bg-[#1E40AF]"
            >
              Download PDF
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-lg border border-slate-200 px-3 py-2 min-h-[38px] text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Print View
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close ID cards"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
          {students.map((s) => {
            const team = teamsMap?.get(s.teamId);
            const cat = catsMap?.get(s.categoryId);
            return (
              <div
                key={s.id}
                className="break-inside-avoid rounded-xl border border-slate-300 p-4 flex flex-col justify-between bg-white"
              >
                <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-2.5">
                  <div>
                    <p className="text-[11px] font-semibold text-slate-500">
                      {settings?.instituteName}
                    </p>
                    <p className="text-xs font-bold text-[#0F172A]">
                      {settings?.festivalTitle}
                    </p>
                  </div>
                  <span className="rounded border border-slate-900 bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold text-white">
                    {s.chestNo}
                  </span>
                </div>

                <div className="my-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">
                      {s.name}
                    </p>
                    <p className="text-xs text-slate-600">
                      {team?.name || "House"} · {cat?.name || "Division"}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {s.className || s.gender} · {s.gender}
                    </p>
                  </div>
                  <QRCodeSVG
                    value={`${FESTIVAL_DOMAIN}/results?q=${encodeURIComponent(
                      s.chestNo || s.name,
                    )}`}
                    size={56}
                  />
                </div>

                <p className="border-t border-slate-100 pt-1.5 text-[10px] text-slate-400">
                  Official Pass · {settings?.academicYear} · {FESTIVAL_HOST}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
