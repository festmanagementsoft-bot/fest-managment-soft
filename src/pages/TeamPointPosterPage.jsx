import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  FileText,
  ImagePlus,
  RotateCcw,
  Sparkles,
  Trash2,
  Trophy,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useAuth } from "../lib/authContext.jsx";
import {
  FESTIVAL_DOMAIN,
  FESTIVAL_HOST,
  downloadNodeAsPng,
  exportNodeAsPdf,
} from "../lib/festivalExports.js";
import {
  computeTeamLeaderboard,
  formatPoints,
  getCachedLogos,
  getCachedPublicCollection,
  getCachedPublishedResults,
  getCachedSettings,
  subscribeLogos,
  subscribePublicCollection,
  subscribePublishedResults,
  subscribeSettings,
} from "../lib/festivalService.js";
import {
  TEAM_POSTER_BACKGROUNDS,
  applyManualTeamPointOverrides,
} from "../lib/portalStudioLogic.ts";

function readImageDataUrl(file, onLoad) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === "string") onLoad(reader.result);
  };
  reader.readAsDataURL(file);
}

export default function TeamPointPosterPage() {
  const { activeFestival, isAdmin } = useAuth();
  const [settings, setSettings] = useState(() => getCachedSettings(activeFestival));
  const [logos, setLogos] = useState(() => getCachedLogos(activeFestival, 6));
  const [teams, setTeams] = useState(() =>
    getCachedPublicCollection(activeFestival, "teams", 50),
  );
  const [results, setResults] = useState(
    () => getCachedPublishedResults(activeFestival, 250).items,
  );

  const [selectedBgId, setSelectedBgId] = useState("team1");
  const [customBgUrl, setCustomBgUrl] = useState("");
  const [headingOverride, setHeadingOverride] = useState("");
  const [taglineOverride, setTaglineOverride] = useState("");
  const [manualDrafts, setManualDrafts] = useState({});
  const [appliedOverrides, setAppliedOverrides] = useState({});
  const [busyExport, setBusyExport] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const posterRef = useRef(null);

  useEffect(() => {
    const u1 = subscribeSettings(activeFestival, setSettings);
    const u2 = subscribeLogos(activeFestival, setLogos, undefined, 6);
    const u3 = subscribePublicCollection(activeFestival, "teams", setTeams, 50);
    const u4 = subscribePublishedResults(activeFestival, setResults, 250);
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, [activeFestival]);

  const liveLeaderboard = useMemo(
    () => computeTeamLeaderboard(teams, results, settings),
    [teams, results, settings],
  );

  const adjustedStandings = useMemo(
    () => applyManualTeamPointOverrides(liveLeaderboard, appliedOverrides),
    [liveLeaderboard, appliedOverrides],
  );

  const activePreset = useMemo(
    () =>
      TEAM_POSTER_BACKGROUNDS.find((bg) => bg.id === selectedBgId) ||
      TEAM_POSTER_BACKGROUNDS[0],
    [selectedBgId],
  );

  const effectiveBgSrc = customBgUrl || activePreset.src;
  const isLightBackdrop = !customBgUrl && activePreset.tone === "light";
  const primaryLogo = settings?.logoUrl || logos?.[0]?.dataUrl || "";

  const handleApplyOverrides = () => {
    setAppliedOverrides({ ...manualDrafts });
  };

  const handleResetOverrides = () => {
    setManualDrafts({});
    setAppliedOverrides({});
  };

  const handleDownloadPng = async () => {
    if (!posterRef.current) return;
    setErrorMsg("");
    setBusyExport("png");
    try {
      await downloadNodeAsPng(
        posterRef.current,
        `${(settings?.festivalTitle || "Team_Standings").replace(/\s+/g, "_")}_Poster.png`,
      );
    } catch (err) {
      setErrorMsg(err?.message || "Failed to export poster PNG.");
    } finally {
      setBusyExport("");
    }
  };

  const handleDownloadPdf = async () => {
    if (!posterRef.current) return;
    setErrorMsg("");
    setBusyExport("pdf");
    try {
      await exportNodeAsPdf(
        posterRef.current,
        `${(settings?.festivalTitle || "Team_Standings").replace(/\s+/g, "_")}_Poster.pdf`,
      );
    } catch (err) {
      setErrorMsg(err?.message || "Failed to export poster PDF.");
    } finally {
      setBusyExport("");
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore clipboard failures cleanly
    }
  };

  return (
    <div className="min-h-screen bg-[#f1f5f9] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Top Studio Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md">
        <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap sm:flex-nowrap items-center justify-between gap-2 px-3 py-2 sm:px-6 sm:py-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              to={isAdmin ? "/admin/results" : "/results"}
              className="inline-flex shrink-0 min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-500 whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="sm:hidden">Back</span>
              <span className="hidden sm:inline">
                {isAdmin ? "Back to Results Admin" : "Back to Results"}
              </span>
            </Link>
            <div className="min-w-0 hidden sm:block">
              <h1 className="font-display text-base font-bold truncate">
                Team Point Poster Studio
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {settings?.festivalTitle || "Festival"} · Instant PNG &amp; Print Poster Builder
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyLink}
              aria-label={copiedLink ? "Link copied" : "Copy share link"}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 sm:px-3 py-1.5 text-xs font-semibold hover:border-indigo-500 whitespace-nowrap"
            >
              {copiedLink ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-indigo-600" />
              )}
              <span className="hidden sm:inline">{copiedLink ? "Copied" : "Share Link"}</span>
            </button>

            <button
              type="button"
              disabled={busyExport !== ""}
              onClick={handleDownloadPdf}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 sm:px-3 py-1.5 text-xs font-semibold hover:border-indigo-500 disabled:opacity-50 whitespace-nowrap"
            >
              <FileText className="h-3.5 w-3.5 text-indigo-600" />
              <span>
                {busyExport === "pdf" ? "PDF..." : (
                  <>
                    <span className="sm:hidden">PDF</span>
                    <span className="hidden sm:inline">Download PDF</span>
                  </>
                )}
              </span>
            </button>

            <button
              type="button"
              disabled={busyExport !== ""}
              onClick={handleDownloadPng}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-3 sm:px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:brightness-110 disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>
                {busyExport === "png" ? "Saving..." : (
                  <>
                    <span className="sm:hidden">PNG</span>
                    <span className="hidden sm:inline">Download PNG</span>
                  </>
                )}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Studio Controls (matches main-soft team-point-poster control-panel) */}
        <aside className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5 lg:sticky lg:top-20 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-bold">Poster Controls</h2>
            </div>
            <span className="font-mono text-[11px] text-slate-500">
              {results.length} Published
            </span>
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {errorMsg}
            </div>
          )}

          {/* 1. Background Template Picker */}
          <div className="space-y-2.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Select Background
            </label>
            <div className="grid grid-cols-4 gap-2">
              {TEAM_POSTER_BACKGROUNDS.map((bg) => {
                const isSelected = !customBgUrl && selectedBgId === bg.id;
                return (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => {
                      setCustomBgUrl("");
                      setSelectedBgId(bg.id);
                    }}
                    title={bg.label}
                    aria-label={`Select ${bg.label} background`}
                    className={`group relative aspect-square overflow-hidden rounded-xl border-2 transition-all ${
                      isSelected
                        ? "border-amber-500 ring-2 ring-amber-400/40 scale-[1.03]"
                        : "border-slate-200 dark:border-slate-700 hover:border-indigo-400"
                    }`}
                  >
                    <img
                      src={bg.src}
                      alt={bg.label}
                      className="h-full w-full object-cover"
                    />
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <label className="flex-1 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-2 text-xs font-semibold hover:border-indigo-500">
                <ImagePlus className="h-3.5 w-3.5 text-indigo-600" />
                <span>{customBgUrl ? "Replace Custom BG" : "Upload Custom Background"}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    readImageDataUrl(file, setCustomBgUrl);
                    e.target.value = "";
                  }}
                />
              </label>
              {customBgUrl && (
                <button
                  type="button"
                  onClick={() => setCustomBgUrl("")}
                  aria-label="Clear custom background"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* 2. Title & Tagline Overrides */}
          <div className="space-y-2.5 border-t border-slate-200 dark:border-slate-800 pt-4">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Poster Heading &amp; Subtitle
            </label>
            <input
              type="text"
              value={headingOverride}
              onChange={(e) => setHeadingOverride(e.target.value)}
              placeholder={settings?.festivalTitle || "TEAM POINTS"}
              aria-label="Poster heading"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-medium"
            />
            <input
              type="text"
              value={taglineOverride}
              onChange={(e) => setTaglineOverride(e.target.value)}
              placeholder="CHAMPIONSHIP STANDINGS"
              aria-label="Poster subtitle"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-medium"
            />
          </div>

          {/* 3. Manual Edit Points (Session Preview Override) */}
          <div className="space-y-2.5 border-t border-slate-200 dark:border-slate-800 pt-4">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Manual Edit Points
              </label>
              {Object.keys(appliedOverrides).length > 0 && (
                <button
                  type="button"
                  onClick={handleResetOverrides}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset to Live</span>
                </button>
              )}
            </div>

            {liveLeaderboard.length === 0 ? (
              <p className="text-xs text-slate-500">
                No teams loaded yet for this festival.
              </p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {liveLeaderboard.map((team) => (
                  <div
                    key={team.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 px-2.5 py-1.5"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: team.color || "#4F46E5" }}
                      />
                      <span className="truncate text-xs font-semibold">
                        {team.name}
                      </span>
                    </div>
                    <input
                      type="number"
                      min={0}
                      step="0.5"
                      value={
                        manualDrafts[team.id] !== undefined
                          ? manualDrafts[team.id]
                          : String(team.totalPoints || 0)
                      }
                      onChange={(e) =>
                        setManualDrafts((prev) => ({
                          ...prev,
                          [team.id]: e.target.value,
                        }))
                      }
                      aria-label={`Points for ${team.name}`}
                      className="w-20 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-right font-mono text-xs font-bold tabular-nums"
                    />
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={handleApplyOverrides}
              className="w-full rounded-lg bg-slate-900 dark:bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:opacity-95"
            >
              Apply Preview Points
            </button>
          </div>
        </aside>

        {/* Right Poster Preview Stage */}
        <section className="lg:col-span-8 flex justify-center">
          <div
            ref={posterRef}
            id="teamPointPosterCanvas"
            className="relative w-full max-w-[680px] overflow-hidden rounded-[28px] shadow-2xl border border-slate-200/40"
          >
            {/* Background Artwork */}
            <img
              src={effectiveBgSrc}
              alt="Team poster backdrop"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover"
            />
            <div
              className={`pointer-events-none absolute inset-0 ${
                isLightBackdrop
                  ? "bg-gradient-to-b from-white/85 via-white/78 to-slate-100/90"
                  : "bg-gradient-to-b from-slate-950/75 via-slate-950/65 to-slate-950/88"
              }`}
            />

            <div
              className={`relative z-10 flex flex-col justify-between p-7 sm:p-10 min-h-[720px] ${
                isLightBackdrop ? "text-slate-900" : "text-white"
              }`}
            >
              {/* Header */}
              <div className="text-center space-y-2.5">
                {primaryLogo && (
                  <img
                    src={primaryLogo}
                    alt="Institute Logo"
                    className="mx-auto h-14 w-auto object-contain drop-shadow"
                  />
                )}
                <p
                  className={`text-[11px] font-bold uppercase tracking-[0.22em] ${
                    isLightBackdrop ? "text-indigo-700" : "text-amber-300"
                  }`}
                >
                  {settings?.instituteName || "Hidayathussibiyan Madrasa"}
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-black tracking-tight uppercase">
                  {headingOverride.trim() ||
                    settings?.festivalTitle ||
                    "TEAM POINTS"}
                </h2>
                <div className="inline-flex items-center gap-2 rounded-full border px-4 py-1 text-[11px] font-extrabold uppercase tracking-[0.18em] border-amber-400/50 bg-amber-400/15 text-amber-500 dark:text-amber-300">
                  <Trophy className="h-3.5 w-3.5" />
                  <span>
                    {taglineOverride.trim() || "CHAMPIONSHIP STANDINGS"}
                  </span>
                </div>
              </div>

              {/* Standings Cards */}
              <div className="my-7 space-y-3">
                {adjustedStandings.length === 0 ? (
                  <div
                    className={`rounded-2xl border p-8 text-center text-sm ${
                      isLightBackdrop
                        ? "border-slate-300 bg-white/80 text-slate-600"
                        : "border-white/15 bg-white/10 text-slate-200"
                    }`}
                  >
                    No teams configured yet. Add teams in the Admin Portal to display standings.
                  </div>
                ) : (
                  adjustedStandings.map((team) => {
                    const isFirst = team.rank === 1;
                    return (
                      <div
                        key={team.id}
                        className={`flex items-center justify-between gap-4 rounded-2xl border px-5 py-4 backdrop-blur-md transition-all ${
                          isLightBackdrop
                            ? isFirst
                              ? "border-amber-400 bg-amber-50/90 shadow-md"
                              : "border-slate-200 bg-white/85"
                            : isFirst
                              ? "border-amber-400/70 bg-amber-400/15 shadow-lg"
                              : "border-white/15 bg-white/10"
                        }`}
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <span
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-mono text-sm font-black ${
                              team.rank === 1
                                ? "bg-amber-400 text-slate-950"
                                : team.rank === 2
                                  ? "bg-slate-200 text-slate-900"
                                  : team.rank === 3
                                    ? "bg-orange-400 text-slate-950"
                                    : isLightBackdrop
                                      ? "bg-indigo-100 text-indigo-900"
                                      : "bg-white/15 text-white"
                            }`}
                          >
                            #{team.rank}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className="h-3 w-3 rounded-sm shrink-0 border border-white/40"
                                style={{ backgroundColor: team.color || "#4F46E5" }}
                              />
                              <p className="truncate font-display text-lg font-extrabold">
                                {team.name}
                              </p>
                            </div>
                            <p
                              className={`mt-0.5 text-xs font-medium ${
                                isLightBackdrop ? "text-slate-600" : "text-slate-300"
                              }`}
                            >
                              {team.firstCount || 0}×1st · {team.secondCount || 0}×2nd ·{" "}
                              {team.thirdCount || 0}×3rd
                              {team.isOverridden ? " · Adjusted" : ""}
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p
                            className={`font-mono text-2xl sm:text-3xl font-black tabular-nums leading-none ${
                              isFirst
                                ? isLightBackdrop
                                  ? "text-amber-700"
                                  : "text-amber-300"
                                : ""
                            }`}
                          >
                            {formatPoints(team.displayPoints)}
                          </p>
                          <p
                            className={`mt-1 text-[10px] font-bold uppercase tracking-wider ${
                              isLightBackdrop ? "text-slate-500" : "text-slate-300"
                            }`}
                          >
                            POINTS
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Footer */}
              <div
                className={`flex items-center justify-between gap-4 border-t pt-4 ${
                  isLightBackdrop ? "border-slate-300/80" : "border-white/15"
                }`}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">
                    {settings?.instituteName || "Hidayathussibiyan Madrasa"}
                  </p>
                  <p
                    className={`truncate text-xs ${
                      isLightBackdrop ? "text-slate-600" : "text-slate-300"
                    }`}
                  >
                    {settings?.location || FESTIVAL_HOST} · {results.length} Published Events
                  </p>
                </div>
                <div className="rounded-xl bg-white p-1.5 shadow-sm shrink-0">
                  <QRCodeSVG value={`${FESTIVAL_DOMAIN}/results`} size={46} />
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
