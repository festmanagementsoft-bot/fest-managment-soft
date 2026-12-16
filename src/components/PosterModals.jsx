import { forwardRef, useEffect, useRef } from "react";
import { Award, FileText, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import {
  FESTIVAL_DOMAIN,
  FESTIVAL_HOST,
  downloadNodeAsPng,
  exportCertificatePdf,
  exportNodeAsPdf,
} from "../lib/festivalExports.js";
import { formatPoints } from "../lib/festivalService.js";

export const CertificateWavePreview = forwardRef(function CertificateWavePreview(
  { item, settings },
  ref,
) {
  if (!item) return null;

  const institute = settings?.instituteName || "Hidayathussibiyan Madrasa";
  const festival = settings?.festivalTitle || "Melad Festival";
  const academicYear = settings?.academicYear || "1448 AH / 2026";
  const location = settings?.location || "";
  const name = item.participantName || "Participant Name";
  const placeText = item.rank
    ? item.placeLabel ||
      (item.rank === 1
        ? "1st"
        : item.rank === 2
          ? "2nd"
          : item.rank === 3
            ? "3rd"
            : `#${item.rank}`)
    : "";

  const badgeTop = item.rank
    ? item.rank === 1
      ? "1ST"
      : item.rank === 2
        ? "2ND"
        : item.rank === 3
          ? "3RD"
          : `#${item.rank}`
    : item.grade && item.grade !== "None"
      ? String(item.grade).toUpperCase()
      : "BEST";
  const badgeBottom = item.rank ? "PLACE" : "AWARD";

  const badgeColor =
    item.rank === 2 ? "#475569" : item.rank === 3 ? "#B45309" : "#1D4ED8";
  const ribbonColor =
    item.rank === 2 ? "#334155" : item.rank === 3 ? "#92400E" : "#1E40AF";

  return (
    <article
      ref={ref}
      className="relative w-full aspect-[297/210] overflow-hidden bg-white text-[#0F172A] flex flex-col justify-between p-7 sm:p-11 border border-sky-200 rounded-2xl"
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <svg
          viewBox="0 0 297 210"
          className="h-full w-full block"
          preserveAspectRatio="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id="prevWave1" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#93C5FD" stopOpacity="0.38" />
              <stop offset="100%" stopColor="#60A5FA" stopOpacity="0.22" />
            </linearGradient>
            <linearGradient id="prevWave2" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#60A5FA" stopOpacity="0.52" />
              <stop offset="100%" stopColor="#2563EB" stopOpacity="0.32" />
            </linearGradient>
            <linearGradient id="prevWave3" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#2563EB" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0.96" />
            </linearGradient>
          </defs>
          <path d="M 165 0 C 205 22, 245 40, 297 48 L 297 0 Z" fill="url(#prevWave1)" />
          <path
            d="M 195 0 C 230 25, 260 45, 297 80 L 297 25 C 270 12, 235 4, 195 0 Z"
            fill="url(#prevWave2)"
          />
          <path d="M 245 0 C 265 18, 280 32, 297 50 L 297 0 Z" fill="url(#prevWave3)" />
          <path d="M 0 135 C 25 155, 50 180, 75 210 L 0 210 Z" fill="#93C5FD" fillOpacity="0.35" />
          <path d="M 0 158 C 18 170, 36 190, 50 210 L 0 210 Z" fill="#2563EB" fillOpacity="0.75" />
          <path d="M 0 182 C 10 190, 18 200, 28 210 L 0 210 Z" fill="#1D4ED8" />
        </svg>
      </div>

      <div className="pointer-events-none absolute top-14 right-10 sm:top-20 sm:right-20 z-10 w-20 h-24 sm:w-24 sm:h-28">
        <svg viewBox="0 0 100 125" className="h-full w-full drop-shadow-md">
          <path d="M 32 60 L 22 115 L 35 105 L 48 115 L 44 60 Z" fill={ribbonColor} />
          <path d="M 56 60 L 52 115 L 65 105 L 78 115 L 68 60 Z" fill={ribbonColor} />
          <path
            d="M50 7 C53 7 55 9 58 10 C61 11 64 10 67 12 C70 14 71 16 74 19 C77 22 79 23 81 26 C83 29 82 32 84 35 C86 38 88 40 88 43 C88 46 86 49 85 52 C84 55 85 58 83 61 C81 64 78 66 76 68 C74 70 73 73 70 75 C67 77 64 77 61 78 C58 79 56 81 53 82 C50 83 47 83 44 82 C41 81 39 79 36 78 C33 77 30 77 27 75 C24 73 23 70 21 68 C19 66 16 64 14 61 C12 58 13 55 12 52 C11 49 9 46 9 43 C9 40 11 38 13 35 C15 32 14 29 16 26 C18 23 20 22 23 19 C26 16 27 14 30 12 C33 10 36 11 39 10 C42 9 44 7 47 7 Z"
            fill={badgeColor}
          />
          <circle cx="50" cy="45" r="30" fill="#FFFFFF" />
          <circle cx="50" cy="45" r="27" fill="none" stroke={badgeColor} strokeWidth="1.2" />
          <circle
            cx="50"
            cy="45"
            r="24.5"
            fill="none"
            stroke={badgeColor}
            strokeWidth="0.8"
            strokeDasharray="1.5, 1.2"
          />
          <text
            x="50"
            y="44"
            fontSize="8"
            fontWeight="900"
            fill={badgeColor}
            textAnchor="middle"
          >
            {badgeTop}
          </text>
          <text
            x="50"
            y="52"
            fontSize="7"
            fontWeight="900"
            fill={badgeColor}
            textAnchor="middle"
          >
            {badgeBottom}
          </text>
        </svg>
      </div>

      <div className="relative z-10 text-left">
        <div className="flex items-center gap-3 mb-5">
          <div className="h-9 w-9 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] flex items-center justify-center text-xs font-black text-[#1D4ED8]">
            HM
          </div>
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
              {institute}
            </p>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              {festival} · {academicYear}
              {location ? ` · ${location}` : ""}
            </p>
          </div>
        </div>

        <p className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1D4ED8] leading-none">
          Certificate
        </p>
        <p className="mt-1.5 text-xs font-extrabold tracking-[0.14em] uppercase text-slate-900">
          OF ACHIEVEMENT
        </p>
        <p className="mt-1 text-[10px] font-bold tracking-[0.12em] uppercase text-slate-500">
          THIS CERTIFICATE IS PROUDLY PRESENTED TO
        </p>

        <p
          className={`mt-3 font-extrabold text-[#1D4ED8] leading-tight max-w-lg ${
            name.length > 26
              ? "text-xl sm:text-2xl"
              : "text-2xl sm:text-3xl"
          }`}
        >
          {name}
        </p>
        <p className="mt-1 text-xs font-semibold text-slate-700">
          {item.teamName}
          {item.chestNo ? ` · Chest No. ${item.chestNo}` : ""}
        </p>

        <p className="mt-4 max-w-md text-xs leading-relaxed text-slate-600">
          For securing{" "}
          <strong className="text-slate-900">
            {placeText ? `${placeText} Place` : `Grade ${item.grade}`}
          </strong>{" "}
          in <strong className="text-slate-900">{item.programName}</strong> (
          {item.categoryName}) during {festival}.
        </p>
      </div>

      <div className="relative z-10 flex items-end justify-between gap-4 pt-4">
        <div>
          <p className="text-[11px] font-extrabold text-slate-900">{academicYear}</p>
          <div className="mt-1 h-[1.5px] w-28 bg-slate-400" />
          <p className="mt-1 text-[9px] font-bold uppercase tracking-wider text-slate-500">
            {FESTIVAL_HOST}
          </p>
        </div>

        <div className="hidden sm:flex items-center gap-2">
          <div className="border border-slate-200 bg-white p-1 rounded">
            <QRCodeSVG
              value={`${FESTIVAL_DOMAIN}/results?q=${encodeURIComponent(
                item.chestNo || name,
              )}`}
              size={40}
            />
          </div>
        </div>

        <div className="flex gap-6 text-center text-[9px] font-bold uppercase tracking-wider text-slate-600">
          <div>
            <div className="h-5" />
            <div className="h-[1.5px] w-24 bg-slate-400 mb-1" />
            <span>General Convener</span>
          </div>
          <div>
            <div className="h-5" />
            <div className="h-[1.5px] w-24 bg-slate-400 mb-1" />
            <span>Principal</span>
          </div>
        </div>
      </div>
    </article>
  );
});

export function CertificateWaveModal({ item, settings, runSafeExport, onClose }) {
  const certRef = useRef(null);

  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [item, onClose]);

  if (!item) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Official Certificate Preview"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-sm p-4 overflow-y-auto"
    >
      <div className="animate-surface-in w-full max-w-4xl rounded-2xl bg-white p-5 sm:p-6 text-slate-900 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 mb-5">
          <h3 className="text-base font-bold flex items-center gap-2">
            <Award className="h-4 w-4 text-[#1D4ED8]" />
            <span>Official Certificate (A4 Landscape)</span>
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                runSafeExport(
                  () => exportCertificatePdf(item, settings),
                  "Certificate PDF",
                )
              }
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={() =>
                runSafeExport(
                  () =>
                    downloadNodeAsPng(
                      certRef.current,
                      `Certificate_${(item.participantName || "Winner").replace(/\s+/g, "_")}.png`,
                    ),
                  "Certificate PNG",
                )
              }
              className="min-h-[34px] rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Download PNG
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close certificate preview"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <CertificateWavePreview ref={certRef} item={item} settings={settings} />
      </div>
    </div>
  );
}

export function EventPosterModal({
  result,
  settings,
  posterTheme = "light",
  onToggleTheme,
  runSafeExport,
  onClose,
}) {
  const ref = useRef(null);
  const posterDark = posterTheme === "dark";

  useEffect(() => {
    if (!result) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [result, onClose]);

  if (!result) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Event Winner Poster"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-sm p-4 overflow-y-auto"
    >
      <div className="animate-surface-in w-full max-w-xl rounded-2xl bg-white p-5 sm:p-6 text-slate-900 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 mb-4">
          <h3 className="text-base font-bold">Event Winner Poster</h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleTheme}
              className="min-h-[34px] rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {posterDark ? "Light Print Paper" : "Dark Obsidian"}
            </button>
            <button
              type="button"
              onClick={() =>
                runSafeExport(
                  () =>
                    exportNodeAsPdf(
                      ref.current,
                      `Poster_${result.programCode || "Event"}.pdf`,
                    ),
                  "Event Poster PDF",
                )
              }
              className="min-h-[34px] rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
            >
              PDF
            </button>
            <button
              type="button"
              onClick={() =>
                runSafeExport(
                  () =>
                    downloadNodeAsPng(
                      ref.current,
                      `Poster_${result.programCode || "Event"}.png`,
                    ),
                  "Event Poster PNG",
                )
              }
              className="min-h-[34px] rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              PNG
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close event poster"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div
          ref={ref}
          className={`rounded-3xl p-7 border ${
            posterDark
              ? "bg-gradient-to-br from-[#060E1C] via-[#0B1B34] to-[#0A2544] border-sky-400/25 text-white"
              : "bg-gradient-to-br from-white via-[#F0F7FF] to-[#E0F2FE] border-sky-200 text-slate-900"
          }`}
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <p
                className={`text-[11px] font-bold uppercase tracking-[0.16em] ${
                  posterDark ? "text-sky-300" : "text-[#0284C7]"
                }`}
              >
                {settings?.instituteName} · {settings?.festivalTitle}
              </p>
              <h4 className="mt-1 font-display text-3xl font-bold leading-tight">
                {result.programName}
              </h4>
              <p
                className={`mt-1 text-xs font-semibold ${
                  posterDark ? "text-sky-100/70" : "text-slate-600"
                }`}
              >
                {result.programCode} · {result.categoryName || "General"} ·{" "}
                {result.stageZone || "Stage"} ·{" "}
                {result.programType === "group"
                  ? "Group Event"
                  : result.programType === "general"
                    ? "General"
                    : "Individual"}
              </p>
            </div>
            <div className="bg-white p-1.5 rounded-xl border border-sky-200 shrink-0">
              <QRCodeSVG
                value={`${FESTIVAL_DOMAIN}/results?q=${encodeURIComponent(
                  result.programCode || result.programName,
                )}`}
                size={52}
              />
            </div>
          </div>

          <div className="mt-6 space-y-2.5">
            {(result.winners || []).slice(0, 5).map((w, idx) => (
              <div
                key={idx}
                className={`flex items-center justify-between gap-3 rounded-2xl px-4 py-3 border ${
                  posterDark
                    ? "bg-white/8 border-sky-200/15"
                    : "bg-white/85 border-sky-200/80 shadow-xs"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`h-8 w-8 rounded-xl font-mono text-xs font-extrabold flex items-center justify-center shrink-0 ${
                      w.rank === 1
                        ? "bg-amber-400 text-slate-950"
                        : w.rank === 2
                          ? "bg-sky-200 text-slate-900"
                          : w.rank === 3
                            ? "bg-orange-300 text-slate-950"
                            : "bg-sky-100 text-sky-900"
                    }`}
                  >
                    {w.rank ? `#${w.rank}` : w.grade}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-bold text-sm">{w.participantName}</p>
                    <p
                      className={`truncate text-xs ${
                        posterDark ? "text-sky-100/70" : "text-slate-500"
                      }`}
                    >
                      {w.teamName}
                      {w.chestNo ? ` · Chest ${w.chestNo}` : ""}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  {w.grade && w.grade !== "None" && (
                    <span
                      className={`font-mono text-xs font-bold mr-2 ${
                        posterDark ? "text-emerald-300" : "text-emerald-700"
                      }`}
                    >
                      {w.grade}
                    </span>
                  )}
                  <span className="font-mono text-sm font-extrabold tabular-nums">
                    {formatPoints(w.points)} pts
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div
            className={`mt-5 pt-3 border-t flex items-center justify-between text-[11px] ${
              posterDark
                ? "border-sky-200/15 text-sky-200/70"
                : "border-sky-200 text-slate-500"
            }`}
          >
            <span>{settings?.academicYear}</span>
            <span className="font-mono font-semibold">{FESTIVAL_HOST}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TeamStandingsPosterModal({
  open,
  settings,
  leaderboard = [],
  publishedCount = 0,
  posterTheme = "light",
  onToggleTheme,
  runSafeExport,
  onClose,
}) {
  const ref = useRef(null);
  const posterDark = posterTheme === "dark";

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
      aria-label="Team Standings Poster"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-sm p-4 overflow-y-auto"
    >
      <div className="animate-surface-in w-full max-w-xl rounded-2xl bg-white p-5 sm:p-6 text-slate-900 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 mb-4">
          <h3 className="text-base font-bold">Team Standings Poster</h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleTheme}
              className="min-h-[34px] rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {posterDark ? "Light Print Paper" : "Dark Obsidian"}
            </button>
            <button
              type="button"
              onClick={() =>
                runSafeExport(
                  () => exportNodeAsPdf(ref.current, "Team_Standings_Poster.pdf"),
                  "Standings Poster PDF",
                )
              }
              className="min-h-[34px] rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
            >
              PDF
            </button>
            <button
              type="button"
              onClick={() =>
                runSafeExport(
                  () => downloadNodeAsPng(ref.current, "Team_Standings_Poster.png"),
                  "Standings Poster PNG",
                )
              }
              className="min-h-[34px] rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              PNG
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close standings poster"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div
          ref={ref}
          className={`rounded-3xl p-8 border ${
            posterDark
              ? "bg-gradient-to-br from-[#071526] via-[#0B2038] to-[#0E3156] border-sky-400/25 text-white"
              : "bg-gradient-to-br from-white via-[#F0F7FF] to-[#E0F2FE] border-sky-200 text-slate-900"
          }`}
        >
          <p
            className={`text-xs font-semibold uppercase tracking-widest ${
              posterDark ? "text-sky-300" : "text-[#0284C7]"
            }`}
          >
            {settings?.instituteName}
          </p>
          <h4 className="mt-1 font-display text-3xl font-bold">
            {settings?.festivalTitle}
          </h4>
          <p
            className={`text-xs ${
              posterDark ? "text-sky-100/70" : "text-slate-600"
            }`}
          >
            Official Championship Standings · {publishedCount} Events Published ·{" "}
            {FESTIVAL_HOST}
          </p>

          <div className="mt-6 space-y-3">
            {leaderboard.map((t, i) => (
              <div
                key={t.id}
                className={`flex items-center justify-between rounded-2xl border px-4 py-3 ${
                  posterDark
                    ? "border-sky-200/20 bg-white/10"
                    : "border-sky-200/80 bg-white/85"
                }`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`font-mono text-base font-bold ${
                      posterDark ? "text-amber-300" : "text-[#0284C7]"
                    }`}
                  >
                    #{i + 1}
                  </span>
                  <div>
                    <p className="font-bold">{t.name}</p>
                    <p
                      className={`text-[11px] ${
                        posterDark ? "text-sky-100/65" : "text-slate-500"
                      }`}
                    >
                      {t.firstCount}×1st · {t.secondCount}×2nd · {t.thirdCount}×3rd
                    </p>
                  </div>
                </div>
                <span
                  className={`font-mono text-xl font-bold tabular-nums ${
                    posterDark ? "text-sky-300" : "text-[#0369A1]"
                  }`}
                >
                  {formatPoints(t.totalPoints)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ChampionPosterModal({
  open,
  settings,
  starAndPen,
  topScorers = [],
  posterTheme = "light",
  onToggleTheme,
  runSafeExport,
  onClose,
}) {
  const ref = useRef(null);
  const posterDark = posterTheme === "dark";

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !starAndPen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Top Scorers Champion Poster"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-sm p-4 overflow-y-auto"
    >
      <div className="animate-surface-in w-full max-w-xl rounded-2xl bg-white p-5 sm:p-6 text-slate-900 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 mb-4">
          <h3 className="text-base font-bold">Top Scorers Champion Poster</h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleTheme}
              className="min-h-[34px] rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {posterDark ? "Light Print Paper" : "Dark Obsidian"}
            </button>
            <button
              type="button"
              onClick={() =>
                runSafeExport(
                  () =>
                    exportNodeAsPdf(ref.current, "Top_Scorers_Champion_Poster.pdf"),
                  "Champion Poster PDF",
                )
              }
              className="min-h-[34px] rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
            >
              PDF
            </button>
            <button
              type="button"
              onClick={() =>
                runSafeExport(
                  () =>
                    downloadNodeAsPng(
                      ref.current,
                      "Top_Scorers_Champion_Poster.png",
                    ),
                  "Champion Poster PNG",
                )
              }
              className="min-h-[34px] rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              PNG
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close champion poster"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div
          ref={ref}
          className={`rounded-3xl p-8 border ${
            posterDark
              ? "bg-gradient-to-br from-[#071526] via-[#0B2038] to-[#0E3156] border-sky-400/25 text-white"
              : "bg-gradient-to-br from-white via-[#F0F7FF] to-[#E0F2FE] border-sky-200 text-slate-900"
          }`}
        >
          <p
            className={`text-xs font-semibold uppercase tracking-widest ${
              posterDark ? "text-sky-300" : "text-[#0284C7]"
            }`}
          >
            {settings?.instituteName} · {settings?.festivalTitle}
          </p>
          <h4 className="mt-1 font-display text-3xl font-bold">
            Star &amp; Pen of the Fest Champions
          </h4>
          <p
            className={`text-xs ${
              posterDark ? "text-sky-100/70" : "text-slate-600"
            }`}
          >
            Individual Point Leaders · {starAndPen.scopeLabel} · {FESTIVAL_HOST}
          </p>

          {(starAndPen.star.contenders.length > 0 ||
            starAndPen.pen.contenders.length > 0) && (
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <div
                className={`rounded-xl border p-3 ${
                  posterDark
                    ? "border-sky-200/20 bg-white/10"
                    : "border-sky-200 bg-white/90"
                }`}
              >
                <p
                  className={`text-[10px] font-bold uppercase ${
                    posterDark ? "text-amber-300" : "text-[#0284C7]"
                  }`}
                >
                  {starAndPen.star.title}
                </p>
                <p className="mt-0.5 text-sm font-bold truncate">
                  {starAndPen.star.isTie
                    ? `Tie: ${starAndPen.star.contenders.map((c) => c.name).join(", ")}`
                    : starAndPen.star.winner?.name || starAndPen.star.emptyHint}
                </p>
              </div>
              <div
                className={`rounded-xl border p-3 ${
                  posterDark
                    ? "border-sky-200/20 bg-white/10"
                    : "border-sky-200 bg-white/90"
                }`}
              >
                <p
                  className={`text-[10px] font-bold uppercase ${
                    posterDark ? "text-amber-300" : "text-[#0284C7]"
                  }`}
                >
                  {starAndPen.pen.title}
                </p>
                <p className="mt-0.5 text-sm font-bold truncate">
                  {starAndPen.pen.isTie
                    ? `Tie: ${starAndPen.pen.contenders.map((c) => c.name).join(", ")}`
                    : starAndPen.pen.winner?.name || starAndPen.pen.emptyHint}
                </p>
              </div>
            </div>
          )}

          <div className="mt-5 space-y-2.5">
            {topScorers.slice(0, 6).map((s, idx) => (
              <div
                key={s.key}
                className={`flex items-center justify-between rounded-2xl border px-4 py-3 ${
                  posterDark
                    ? "border-sky-200/20 bg-white/10"
                    : "border-sky-200/80 bg-white/85"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`h-8 w-8 rounded-xl font-mono text-xs font-extrabold flex items-center justify-center shrink-0 ${
                      idx === 0
                        ? "bg-amber-400 text-slate-950"
                        : "bg-sky-500/20 text-sky-600 dark:text-sky-300"
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-bold text-sm">{s.name}</p>
                    <p
                      className={`truncate text-[11px] ${
                        posterDark ? "text-sky-100/65" : "text-slate-500"
                      }`}
                    >
                      Chest {s.chestNo} · {s.teamName}
                    </p>
                  </div>
                </div>
                <span
                  className={`font-mono text-base font-bold tabular-nums shrink-0 ${
                    posterDark ? "text-sky-300" : "text-[#0369A1]"
                  }`}
                >
                  {formatPoints(s.totalPoints)} pts
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
