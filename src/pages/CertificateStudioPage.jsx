import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  Award,
  FileArchive,
  FileText,
  ImagePlus,
  Printer,
  Search,
  SlidersHorizontal,
  Trash2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { CertificateWavePreview } from "../components/PosterModals.jsx";
import { useAuth } from "../lib/authContext.jsx";
import {
  downloadBatchNodesZip,
  downloadNodeAsPng,
  exportBatchCertificatesPdf,
  exportCertificatePdf,
  exportNodeAsPdf,
} from "../lib/festivalExports.js";
import {
  getCachedPublicCollection,
  getCachedPublishedResults,
  getCachedSettings,
  sortCategoriesZoneFirst,
  subscribePublicCollection,
  subscribePublishedResults,
  subscribeSettings,
} from "../lib/festivalService.js";
import { formatCertificateSerial } from "../lib/meladAdminAnalytics.ts";
import { formatProgramNumber } from "../lib/programNumbering.ts";
import {
  EVENT_POSTER_BACKGROUNDS,
  buildCertificateRecipientsFromResults,
} from "../lib/portalStudioLogic.ts";

function readImageFile(file, onLoad) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === "string") onLoad(reader.result);
  };
  reader.readAsDataURL(file);
}

export default function CertificateStudioPage() {
  const { activeFestival, isAdmin } = useAuth();
  const [settings, setSettings] = useState(() => getCachedSettings(activeFestival));
  const [teams, setTeams] = useState(() =>
    getCachedPublicCollection(activeFestival, "teams", 50),
  );
  const [rawCategories, setRawCategories] = useState(() =>
    getCachedPublicCollection(activeFestival, "categories", 50),
  );
  const [results, setResults] = useState(
    () => getCachedPublishedResults(activeFestival, 250).items,
  );

  const [categoryFilter, setCategoryFilter] = useState("all");
  const [programFilter, setProgramFilter] = useState("all");
  const [teamFilter, setTeamFilter] = useState("all");
  const [awardMode, setAwardMode] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedUid, setSelectedUid] = useState("");
  const [compactZoom, setCompactZoom] = useState(false);
  const [activeControlTab, setActiveControlTab] = useState("recipients");
  const [busyAction, setBusyAction] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const [customState, setCustomState] = useState({
    serial: "",
    issueDate: "",
    customNote: "",
    signatoryLeft: "General Convener",
    signatoryRight: "Principal",
    leftSigUrl: "",
    rightSigUrl: "",
    backdropUrl: "",
  });

  const certRef = useRef(null);
  const batchRef = useRef(null);
  const [batchItem, setBatchItem] = useState(null);

  useEffect(() => {
    const u1 = subscribeSettings(activeFestival, setSettings);
    const u2 = subscribePublicCollection(activeFestival, "teams", setTeams, 50);
    const u3 = subscribePublicCollection(
      activeFestival,
      "categories",
      setRawCategories,
      50,
    );
    const u4 = subscribePublishedResults(activeFestival, setResults, 250);
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, [activeFestival]);

  const categories = useMemo(
    () => sortCategoriesZoneFirst(rawCategories, settings),
    [rawCategories, settings],
  );

  const recipients = useMemo(
    () =>
      buildCertificateRecipientsFromResults(results, {
        categoryId: categoryFilter,
        programId: programFilter,
        teamId: teamFilter,
        awardMode,
        search: searchQuery,
        festivalId: activeFestival,
      }),
    [
      results,
      categoryFilter,
      programFilter,
      teamFilter,
      awardMode,
      searchQuery,
      activeFestival,
    ],
  );

  const selectedRecipient = useMemo(() => {
    if (recipients.length === 0) return null;
    return recipients.find((r) => r.uid === selectedUid) || recipients[0];
  }, [recipients, selectedUid]);

  useEffect(() => {
    if (!selectedRecipient) return;
    setCustomState((prev) => ({
      ...prev,
      serial: formatCertificateSerial(selectedRecipient, activeFestival),
      issueDate: prev.issueDate || settings?.academicYear || "1448 AH / 2026",
    }));
  }, [selectedRecipient, activeFestival, settings?.academicYear]);

  const hasCustomVisuals = Boolean(
    customState.customNote.trim() ||
      customState.leftSigUrl ||
      customState.rightSigUrl ||
      customState.backdropUrl ||
      customState.signatoryLeft !== "General Convener" ||
      customState.signatoryRight !== "Principal",
  );

  const handleDownloadSinglePdf = async () => {
    if (!selectedRecipient) return;
    setErrorMsg("");
    setStatusMsg("");
    setBusyAction("pdf");
    try {
      if (hasCustomVisuals && certRef.current) {
        await exportNodeAsPdf(
          certRef.current,
          `Certificate_${selectedRecipient.participantName.replace(/\s+/g, "_")}.pdf`,
          "landscape",
        );
      } else {
        await exportCertificatePdf(selectedRecipient, settings);
      }
      setStatusMsg(`Downloaded certificate PDF for ${selectedRecipient.participantName}.`);
    } catch (err) {
      setErrorMsg(err?.message || "Failed to generate certificate PDF.");
    } finally {
      setBusyAction("");
    }
  };

  const handleDownloadSinglePng = async () => {
    if (!selectedRecipient || !certRef.current) return;
    setErrorMsg("");
    setStatusMsg("");
    setBusyAction("png");
    try {
      await downloadNodeAsPng(
        certRef.current,
        `Certificate_${selectedRecipient.participantName.replace(/\s+/g, "_")}.png`,
      );
      setStatusMsg(`Downloaded certificate PNG for ${selectedRecipient.participantName}.`);
    } catch (err) {
      setErrorMsg(err?.message || "Failed to generate certificate PNG.");
    } finally {
      setBusyAction("");
    }
  };

  const handleBatchPdf = async () => {
    if (recipients.length === 0) return;
    setErrorMsg("");
    setStatusMsg("");
    setBusyAction("batchPdf");
    try {
      await exportBatchCertificatesPdf(recipients.slice(0, 40), settings);
      setStatusMsg(
        `Exported ${Math.min(40, recipients.length)} certificates into A4 Landscape PDF.`,
      );
    } catch (err) {
      setErrorMsg(err?.message || "Batch certificate PDF failed.");
    } finally {
      setBusyAction("");
    }
  };

  const handleBatchZip = async () => {
    if (recipients.length === 0) return;
    setErrorMsg("");
    setStatusMsg("");
    setBusyAction("batchZip");
    try {
      const batch = recipients.slice(0, 40);
      setBatchItem(batch[0]);
      await new Promise((r) => setTimeout(r, 80));
      await downloadBatchNodesZip(
        batch,
        batchRef,
        setBatchItem,
        "Official_Certificates.zip",
      );
      setStatusMsg(`Packaged ${batch.length} certificates into PNG ZIP.`);
    } catch (err) {
      setErrorMsg(err?.message || "Batch PNG ZIP failed.");
    } finally {
      setBatchItem(null);
      setBusyAction("");
    }
  };

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-200 flex flex-col">
      {/* Studio Navbar matching main-soft certificate-generator.html */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-slate-900/90 backdrop-blur-md">
        <div className="mx-auto flex min-h-16 max-w-[1480px] flex-wrap sm:flex-nowrap items-center justify-between gap-2 px-3 py-2 sm:px-6 sm:py-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              to={isAdmin ? "/admin/results" : "/results"}
              className="inline-flex shrink-0 min-h-[36px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-white/10 hover:text-white whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="sm:hidden">Back</span>
              <span className="hidden sm:inline">
                {isAdmin ? "Results Admin" : "Public Results"}
              </span>
            </Link>
            <div className="flex items-center gap-2 min-w-0">
              <span className="hidden sm:inline-flex rounded-md bg-gradient-to-r from-[#C5A059] to-[#8A651E] px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-slate-950">
                STUDIO
              </span>
              <h1 className="font-display text-sm sm:text-base font-bold text-white truncate">
                Official Certificate Studio
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              disabled={busyAction !== "" || recipients.length === 0}
              onClick={handleBatchZip}
              className="hidden md:inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10 disabled:opacity-45 whitespace-nowrap"
            >
              <FileArchive className="h-3.5 w-3.5 text-amber-400" />
              <span>{busyAction === "batchZip" ? "Zipping..." : `PNG ZIP (${Math.min(40, recipients.length)})`}</span>
            </button>

            <button
              type="button"
              disabled={busyAction !== "" || recipients.length === 0}
              onClick={handleBatchPdf}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10 disabled:opacity-45 whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5 text-violet-300" />
              <span>
                {busyAction === "batchPdf" ? "Building..." : (
                  <>
                    <span className="sm:hidden">Batch ({Math.min(40, recipients.length)})</span>
                    <span className="hidden sm:inline">{`Batch PDF (${Math.min(40, recipients.length)})`}</span>
                  </>
                )}
              </span>
            </button>

            <button
              type="button"
              disabled={!selectedRecipient || busyAction !== ""}
              onClick={handleDownloadSinglePng}
              className="hidden sm:inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10 disabled:opacity-45 whitespace-nowrap"
            >
              <Award className="h-3.5 w-3.5 text-indigo-300" />
              <span>{busyAction === "png" ? "Saving..." : "PNG"}</span>
            </button>

            <button
              type="button"
              disabled={!selectedRecipient || busyAction !== ""}
              onClick={handleDownloadSinglePdf}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-3 sm:px-4 py-1.5 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-45 whitespace-nowrap"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>
                {busyAction === "pdf" ? "Exporting..." : (
                  <>
                    <span className="sm:hidden">PDF</span>
                    <span className="hidden sm:inline">Download PDF</span>
                  </>
                )}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1480px] flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5 p-4 sm:p-6">
        {/* Left Control & Recipient Rail */}
        <aside className="lg:col-span-4 rounded-2xl border border-white/10 bg-slate-900/90 p-4 flex flex-col gap-4 max-h-[calc(100vh-110px)]">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-950/70 p-1 border border-white/10">
            <button
              type="button"
              onClick={() => setActiveControlTab("recipients")}
              className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                activeControlTab === "recipients"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Recipients ({recipients.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveControlTab("design")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                activeControlTab === "design"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Template &amp; Sign</span>
            </button>
          </div>

          {statusMsg && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
              {statusMsg}
            </div>
          )}
          {errorMsg && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {errorMsg}
            </div>
          )}

          {activeControlTab === "recipients" ? (
            <div className="flex flex-col gap-3 min-h-0 flex-1">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search winner, chest no, program..."
                  className="w-full rounded-lg border border-white/10 bg-slate-950/70 pl-8 pr-3 py-2 text-xs text-white placeholder:text-slate-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setProgramFilter("all");
                  }}
                  aria-label="Filter recipients by category"
                  className="rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-2 text-xs text-slate-200"
                >
                  <option value="all">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>

                <select
                  value={teamFilter}
                  onChange={(e) => setTeamFilter(e.target.value)}
                  aria-label="Filter recipients by team"
                  className="rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-2 text-xs text-slate-200"
                >
                  <option value="all">All Teams</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={programFilter}
                  onChange={(e) => setProgramFilter(e.target.value)}
                  aria-label="Filter recipients by program"
                  className="rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-2 text-xs text-slate-200"
                >
                  <option value="all">All Programs</option>
                  {results
                    .filter((r) => categoryFilter === "all" || r.categoryId === categoryFilter)
                    .map((r) => (
                      <option key={r.programId || r.id} value={r.programId || r.id}>
                        {formatProgramNumber(r.programCode)} · {r.programName}
                      </option>
                    ))}
                </select>

                <select
                  value={awardMode}
                  onChange={(e) => setAwardMode(e.target.value)}
                  aria-label="Filter by award type"
                  className="rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-2 text-xs text-slate-200"
                >
                  <option value="all">All Awards</option>
                  <option value="podium">1st / 2nd / 3rd Only</option>
                  <option value="grade">Grade Only</option>
                </select>
              </div>

              <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                {recipients.length === 0 ? (
                  <div className="rounded-xl border border-white/10 bg-slate-950/50 p-6 text-center text-xs text-slate-400">
                    No published winners match your current filters.
                  </div>
                ) : (
                  recipients.map((rec) => {
                    const active = selectedRecipient?.uid === rec.uid;
                    return (
                      <button
                        key={rec.uid}
                        type="button"
                        onClick={() => setSelectedUid(rec.uid)}
                        className={`w-full rounded-xl border p-3 text-left transition-all ${
                          active
                            ? "border-indigo-500 bg-indigo-600/20"
                            : "border-white/10 bg-slate-950/50 hover:border-white/25"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-bold text-white">
                            {rec.participantName}
                          </span>
                          <span className="rounded bg-amber-400/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300 shrink-0">
                            {rec.rank ? `#${rec.rank}` : rec.grade}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-[11px] text-slate-400">
                          {formatProgramNumber(rec.programCode)} · {rec.programName}
                        </p>
                        <p className="mt-0.5 truncate font-mono text-[10px] text-slate-500">
                          {rec.teamName}
                          {rec.chestNo ? ` · Chest ${rec.chestNo}` : ""} · {rec.serial}
                        </p>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto space-y-3.5 pr-1 text-xs">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Certificate Serial
                </label>
                <input
                  value={customState.serial}
                  onChange={(e) =>
                    setCustomState((p) => ({ ...p, serial: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950/70 px-3 py-2 font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Issue Date / Academic Session
                </label>
                <input
                  value={customState.issueDate}
                  onChange={(e) =>
                    setCustomState((p) => ({ ...p, issueDate: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950/70 px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Custom Achievement Citation
                </label>
                <textarea
                  rows={2}
                  value={customState.customNote}
                  onChange={(e) =>
                    setCustomState((p) => ({ ...p, customNote: e.target.value }))
                  }
                  placeholder="Optional override for achievement text..."
                  className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950/70 px-3 py-2 text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-400">
                    Signatory 1
                  </label>
                  <input
                    value={customState.signatoryLeft}
                    onChange={(e) =>
                      setCustomState((p) => ({
                        ...p,
                        signatoryLeft: e.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400">
                    Signatory 2
                  </label>
                  <input
                    value={customState.signatoryRight}
                    onChange={(e) =>
                      setCustomState((p) => ({
                        ...p,
                        signatoryRight: e.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-2 text-white"
                  />
                </div>
              </div>

              {/* Signature & Backdrop Uploads */}
              <div className="space-y-2 border-t border-white/10 pt-3">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Signatures &amp; Template Image
                </span>
                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-1.5 font-semibold hover:border-indigo-400">
                    <ImagePlus className="h-3.5 w-3.5 text-indigo-400" />
                    <span>{customState.leftSigUrl ? "Sig 1 Loaded" : "Sig 1 PNG"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        readImageFile(e.target.files?.[0], (url) =>
                          setCustomState((p) => ({ ...p, leftSigUrl: url })),
                        );
                        e.target.value = "";
                      }}
                    />
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-1.5 font-semibold hover:border-indigo-400">
                    <ImagePlus className="h-3.5 w-3.5 text-indigo-400" />
                    <span>{customState.rightSigUrl ? "Sig 2 Loaded" : "Sig 2 PNG"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        readImageFile(e.target.files?.[0], (url) =>
                          setCustomState((p) => ({ ...p, rightSigUrl: url })),
                        );
                        e.target.value = "";
                      }}
                    />
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-1.5 font-semibold hover:border-indigo-400">
                    <ImagePlus className="h-3.5 w-3.5 text-amber-400" />
                    <span>{customState.backdropUrl ? "Template Loaded" : "Upload Template"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        readImageFile(e.target.files?.[0], (url) =>
                          setCustomState((p) => ({ ...p, backdropUrl: url })),
                        );
                        e.target.value = "";
                      }}
                    />
                  </label>
                  {(customState.leftSigUrl ||
                    customState.rightSigUrl ||
                    customState.backdropUrl) && (
                    <button
                      type="button"
                      onClick={() =>
                        setCustomState((p) => ({
                          ...p,
                          leftSigUrl: "",
                          rightSigUrl: "",
                          backdropUrl: "",
                        }))
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/15 px-2.5 py-1.5 text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Event Background Texture Strip */}
              <div className="space-y-2 border-t border-white/10 pt-3">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Preset Certificate Backdrops
                </span>
                <div className="grid grid-cols-4 gap-1.5">
                  {EVENT_POSTER_BACKGROUNDS.slice(0, 8).map((bg) => (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() =>
                        setCustomState((p) => ({ ...p, backdropUrl: bg.src }))
                      }
                      className={`aspect-video overflow-hidden rounded-lg border-2 ${
                        customState.backdropUrl === bg.src
                          ? "border-amber-400"
                          : "border-white/10 hover:border-white/40"
                      }`}
                    >
                      <img src={bg.src} alt={bg.label} className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </aside>

        {/* Right Live A4 Canvas Stage */}
        <section className="lg:col-span-8 flex flex-col gap-3">
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-900/70 px-4 py-2.5">
            <span className="text-xs text-slate-400">
              {selectedRecipient
                ? `Previewing: ${selectedRecipient.participantName} · ${formatProgramNumber(selectedRecipient.programCode)} ${selectedRecipient.programName}`
                : "Select a recipient on the left to inspect certificate layout"}
            </span>
            <button
              type="button"
              onClick={() => setCompactZoom((z) => !z)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-semibold text-slate-200 hover:bg-white/10"
            >
              {compactZoom ? (
                <ZoomIn className="h-3.5 w-3.5" />
              ) : (
                <ZoomOut className="h-3.5 w-3.5" />
              )}
              <span>{compactZoom ? "Full Size" : "Fit View"}</span>
            </button>
          </div>

          <div className="flex flex-1 items-center justify-center rounded-2xl border border-white/10 bg-slate-950/70 p-4 sm:p-6">
            {selectedRecipient ? (
              <div className={compactZoom ? "w-full max-w-2xl" : "w-full"}>
                <CertificateWavePreview
                  ref={certRef}
                  item={selectedRecipient}
                  settings={settings}
                  festivalId={activeFestival}
                  customization={customState}
                />
              </div>
            ) : (
              <div className="py-16 text-center space-y-2">
                <Award className="mx-auto h-10 w-10 text-indigo-400 opacity-70" />
                <p className="text-sm font-semibold text-white">
                  No published winner certificates available yet
                </p>
                <p className="text-xs text-slate-400">
                  Publish program results first to preview, customize, and export A4 certificates.
                </p>
              </div>
            )}
          </div>
        </section>
      </main>

      {batchItem && (
        <div
          className="fixed -left-[9999px] top-0 w-[900px] pointer-events-none"
          aria-hidden="true"
        >
          <CertificateWavePreview
            ref={batchRef}
            item={batchItem}
            settings={settings}
            festivalId={activeFestival}
            customization={customState}
          />
        </div>
      )}
    </div>
  );
}
