import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileArchive,
  FileText,
  Image,
  Printer,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import AdminPageGuide from "../../components/AdminPageGuide.jsx";
import { LiquidGlassPanel } from "../../components/LiquidGlass.jsx";
import {
  CertificateWaveModal,
  CertificateWavePreview,
  ChampionPosterModal,
  EventPosterModal,
  TeamStandingsPosterModal,
} from "../../components/PosterModals.jsx";
import StarPenAwardsCard from "../../components/StarPenAwardsCard.jsx";
import {
  ActionFeedbackBanner,
  ConfirmModal,
  EmptyState,
  StatusTag,
} from "../../components/UiPrimitives.jsx";
import { useAuth } from "../../lib/authContext.jsx";
import { auth } from "../../lib/firebase.js";
import {
  computeStarAndPenAwards,
  computeTeamLeaderboard,
  computeTopScorers,
  deleteResult,
  getDefaultSettings,
  listCollectionOnce,
  publishProgramResult,
  resolveFestivalZones,
  sortCategoriesZoneFirst,
  subscribePublicCollection,
  subscribeSettings,
} from "../../lib/festivalService.js";
import {
  FESTIVAL_HOST,
  downloadBatchNodesZip,
  exportBatchCallListPdf,
  exportBatchCertificatesPdf,
  exportCategoryAndScorersPdf,
  exportChestCardsPdf,
  exportChestNumberRosterPdf,
  exportFourUpJudgeSheetsPdf,
  exportGenderParticipationExcel,
  exportGenderParticipationPdf,
  exportGreenRoomSignSheetPdf,
  exportParticipantsWithoutMajorPrizesPdf,
  exportPrizeDistributionRegisterPdf,
  exportProgramParticipationRegisterPdf,
  exportResultsSummaryPdf,
  exportRowsToExcel,
  exportStageSlipsPdf,
  exportStudentParticipationSummaryPdf,
  exportStudentPrizeDistributionPdf,
  exportTeamWiseResultsPdf,
  exportTeamZoneClassRosterPdf,
} from "../../lib/festivalExports.js";

export default function ResultsCertificatesPage() {
  const { activeFestival } = useAuth();
  const [settings, setSettings] = useState(() =>
    getDefaultSettings(activeFestival),
  );
  const [teams, setTeams] = useState([]);
  const [rawCategories, setRawCategories] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [students, setStudents] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [results, setResults] = useState([]);

  const isPrathibothsava = activeFestival === "prathibothsava";
  const zonesList = useMemo(() => resolveFestivalZones(settings), [settings]);
  const categories = useMemo(
    () => sortCategoriesZoneFirst(rawCategories, zonesList),
    [rawCategories, zonesList],
  );

  const [pdfCategory, setPdfCategory] = useState("all");
  const [pdfStageZone, setPdfStageZone] = useState("all");
  const [pdfGender, setPdfGender] = useState("all");
  const [pdfProgram, setPdfProgram] = useState("all");
  const [pdfTeam, setPdfTeam] = useState("all");
  const [awardScopeMode, setAwardScopeMode] = useState("all");
  const [awardSelectedZones, setAwardSelectedZones] = useState(() =>
    resolveFestivalZones(settings),
  );

  useEffect(() => {
    setAwardScopeMode(settings?.awardScopeMode || "all");
    const zones =
      Array.isArray(settings?.awardSelectedZones) &&
      settings.awardSelectedZones.length > 0
        ? settings.awardSelectedZones.filter((z) => zonesList.includes(z))
        : zonesList;
    setAwardSelectedZones(zones.length > 0 ? zones : zonesList);
  }, [settings?.awardScopeMode, settings?.awardSelectedZones, zonesList]);

  const toggleAwardZone = (zone) => {
    setAwardSelectedZones((prev) => {
      if (prev.includes(zone)) {
        const next = prev.filter((z) => z !== zone);
        return next.length > 0 ? next : [zone];
      }
      return zonesList.filter((z) => prev.includes(z) || z === zone);
    });
  };

  const resetAwardScope = () => {
    setAwardScopeMode(settings?.awardScopeMode || "all");
    const zones =
      Array.isArray(settings?.awardSelectedZones) &&
      settings.awardSelectedZones.length > 0
        ? settings.awardSelectedZones.filter((z) => zonesList.includes(z))
        : zonesList;
    setAwardSelectedZones(zones.length > 0 ? zones : zonesList);
  };

  const [certPreviewItem, setCertPreviewItem] = useState(null);
  const [batchCertItem, setBatchCertItem] = useState(null);
  const [eventPosterResult, setEventPosterResult] = useState(null);
  const [showPosterModal, setShowPosterModal] = useState(false);
  const [showChampionModal, setShowChampionModal] = useState(false);
  const [posterTheme, setPosterTheme] = useState("light");
  const [zipProgress, setZipProgress] = useState(false);
  const [pdfProgress, setPdfProgress] = useState(false);
  const [confirmDeleteResult, setConfirmDeleteResult] = useState(null);
  const [deletingResult, setDeletingResult] = useState(false);
  const [resultStatusFilter, setResultStatusFilter] = useState("all");
  const [resultSearch, setResultSearch] = useState("");
  const [resultSort, setResultSort] = useState("code");
  const [bulkConfirmAction, setBulkConfirmAction] = useState(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [aiAuditBusy, setAiAuditBusy] = useState(false);
  const [aiAuditReport, setAiAuditReport] = useState(null);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const batchCertRef = useRef(null);

  const loadProtectedPrintData = useCallback(async () => {
    try {
      const [resRows, stuRows, regRows] = await Promise.all([
        listCollectionOnce(activeFestival, "results", [], 250),
        listCollectionOnce(activeFestival, "students", [], 500),
        listCollectionOnce(activeFestival, "registrations", [], 500),
      ]);
      stuRows.sort((a, b) =>
        String(a.chestNo || "").localeCompare(String(b.chestNo || ""), undefined, {
          numeric: true,
        }),
      );
      setResults(resRows);
      setStudents(stuRows);
      setRegistrations(regRows);
    } catch (err) {
      setErrorMsg(err?.message || "Failed to load festival results and records.");
    }
  }, [activeFestival]);

  useEffect(() => {
    setSettings(getDefaultSettings(activeFestival));
    setTeams([]);
    setRawCategories([]);
    setPrograms([]);
    setStudents([]);
    setRegistrations([]);
    setSchedules([]);
    setResults([]);
    setPdfCategory("all");
    setPdfStageZone("all");
    setPdfGender("all");
    setPdfProgram("all");
    setPdfTeam("all");
    setCertPreviewItem(null);
    setBatchCertItem(null);
    setEventPosterResult(null);
    setShowPosterModal(false);
    setShowChampionModal(false);
    setConfirmDeleteResult(null);
    setResultStatusFilter("all");
    setResultSearch("");
    setResultSort("code");
    setBulkConfirmAction(null);
    setAiAuditReport(null);
    setStatusMsg("");
    setErrorMsg("");

    const onSubErr = (err) => {
      if (err?.message) setErrorMsg(err.message);
    };

    const u1 = subscribeSettings(activeFestival, setSettings, onSubErr);
    const u2 = subscribePublicCollection(activeFestival, "teams", setTeams, 50, onSubErr);
    const u3 = subscribePublicCollection(
      activeFestival,
      "categories",
      setRawCategories,
      50,
      onSubErr,
    );
    const u4 = subscribePublicCollection(
      activeFestival,
      "programs",
      setPrograms,
      250,
      onSubErr,
    );
    const u5 = subscribePublicCollection(
      activeFestival,
      "schedules",
      (rows) =>
        setSchedules(
          [...rows].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
        ),
      200,
      onSubErr,
    );
    loadProtectedPrintData();
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
    };
  }, [activeFestival, loadProtectedPrintData]);

  const teamsMap = useMemo(
    () => new Map(teams.map((t) => [t.id, t])),
    [teams],
  );
  const catsMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );
  const programsMap = useMemo(
    () => new Map(programs.map((p) => [p.id, p])),
    [programs],
  );

  const publishedResults = useMemo(
    () => results.filter((r) => r.published),
    [results],
  );

  const leaderboard = useMemo(
    () => computeTeamLeaderboard(teams, publishedResults),
    [teams, publishedResults],
  );

  const topScorers = useMemo(
    () => computeTopScorers(publishedResults, students, programs, categories),
    [publishedResults, students, programs, categories],
  );

  const starAndPen = useMemo(
    () =>
      computeStarAndPenAwards(topScorers, {
        festivalId: activeFestival,
        scopeMode: awardScopeMode,
        selectedZones: awardSelectedZones,
        availableZones: zonesList,
      }),
    [topScorers, activeFestival, awardScopeMode, awardSelectedZones, zonesList],
  );

  const scopedPrograms = useMemo(() => {
    return programs.filter((p) => {
      if (pdfCategory !== "all" && p.categoryId !== pdfCategory) return false;
      if (
        pdfStageZone !== "all" &&
        (p.stageZone || (p.isStageItem === false ? "Off Stage" : "Stage")) !==
          pdfStageZone
      ) {
        return false;
      }
      if (pdfGender !== "all" && (p.gender || "Mixed") !== pdfGender) {
        return false;
      }
      if (pdfProgram !== "all" && p.id !== pdfProgram) return false;
      return true;
    });
  }, [programs, pdfCategory, pdfStageZone, pdfGender, pdfProgram]);

  const scopedStudents = useMemo(() => {
    return students.filter((s) => {
      if (pdfCategory !== "all" && s.categoryId !== pdfCategory) return false;
      if (pdfTeam !== "all" && s.teamId !== pdfTeam) return false;
      if (
        pdfGender !== "all" &&
        pdfGender !== "Mixed" &&
        s.gender !== pdfGender
      ) {
        return false;
      }
      return true;
    });
  }, [students, pdfCategory, pdfTeam, pdfGender]);

  const scopedResults = useMemo(() => {
    return publishedResults.filter((r) => {
      if (pdfCategory !== "all" && r.categoryId !== pdfCategory) return false;
      if (
        pdfStageZone !== "all" &&
        (r.stageZone || "Stage") !== pdfStageZone
      ) {
        return false;
      }
      if (pdfGender !== "all" && (r.gender || "Mixed") !== pdfGender) {
        return false;
      }
      if (pdfProgram !== "all" && r.programId !== pdfProgram) return false;
      return true;
    });
  }, [publishedResults, pdfCategory, pdfStageZone, pdfGender, pdfProgram]);

  const scopedRegistrations = useMemo(() => {
    return registrations.filter((reg) => {
      if (pdfTeam !== "all" && reg.teamId !== pdfTeam) return false;
      if (pdfProgram !== "all" && reg.programId !== pdfProgram) return false;
      return true;
    });
  }, [registrations, pdfTeam, pdfProgram]);

  const allWinnerEntries = useMemo(() => {
    const items = [];
    scopedResults.forEach((res) => {
      (res.winners || []).forEach((w) => {
        if (pdfTeam !== "all" && w.teamId !== pdfTeam) return;
        if (w.rank > 0 || (w.grade && w.grade !== "None")) {
          items.push({
            ...w,
            programName: res.programName,
            programCode: res.programCode,
            categoryName: res.categoryName || "General",
          });
        }
      });
    });
    return items;
  }, [scopedResults, pdfTeam]);

  const runSafeExport = async (fn, label = "export") => {
    setErrorMsg("");
    try {
      await fn();
    } catch (err) {
      setErrorMsg(err?.message || `Failed to generate ${label}.`);
    }
  };

  const togglePublish = async (res) => {
    setStatusMsg("");
    setErrorMsg("");
    try {
      const prog = programs.find((p) => p.id === res.programId) || {
        id: res.programId,
        name: res.programName,
        code: res.programCode,
        type: res.programType,
        categoryId: res.categoryId,
        categoryName: res.categoryName,
        zoneType: res.zoneType,
        stageZone: res.stageZone,
        gender: res.gender,
      };
      await publishProgramResult(activeFestival, {
        program: prog,
        winners: res.winners || [],
        published: !res.published,
      });
      setStatusMsg(
        !res.published
          ? `${res.programName} published to Public Results Hub.`
          : `${res.programName} unpublished to draft.`,
      );
      await loadProtectedPrintData();
    } catch (err) {
      setErrorMsg(err?.message || "Could not update publish status.");
    }
  };

  const handleConfirmDeleteResult = async () => {
    if (!confirmDeleteResult) return;
    setDeletingResult(true);
    setStatusMsg("");
    setErrorMsg("");
    try {
      await deleteResult(activeFestival, confirmDeleteResult.id);
      setStatusMsg(`Deleted result for ${confirmDeleteResult.programName}.`);
      setConfirmDeleteResult(null);
      await loadProtectedPrintData();
    } catch (err) {
      setErrorMsg(err?.message || "Could not delete result.");
    } finally {
      setDeletingResult(false);
    }
  };

  const handleExportExcel = () => {
    runSafeExport(() => {
      const rows = allWinnerEntries.map((w) => ({
        ProgramCode: w.programCode,
        Program: w.programName,
        Category: w.categoryName,
        Rank: w.rank || "Grade",
        Participant: w.participantName,
        ChestNo: w.chestNo,
        Team: w.teamName,
        Grade: w.grade,
        Points: w.points,
      }));
      exportRowsToExcel(rows, "Official_Festival_Results.xlsx", "Results");
    }, "Excel export");
  };

  const handleDownloadAllCertificatesZip = async () => {
    if (allWinnerEntries.length === 0) return;
    setErrorMsg("");
    setZipProgress(true);
    try {
      const batch = allWinnerEntries.slice(0, 40);
      setBatchCertItem(batch[0]);
      await new Promise((r) => setTimeout(r, 80));
      await downloadBatchNodesZip(
        batch,
        batchCertRef,
        setBatchCertItem,
        "Winner_Certificates.zip",
      );
    } catch (err) {
      setErrorMsg(err?.message || "Failed to generate certificate PNG ZIP.");
    } finally {
      setBatchCertItem(null);
      setZipProgress(false);
    }
  };

  const handleDownloadAllCertificatesPdf = async () => {
    if (allWinnerEntries.length === 0) return;
    setErrorMsg("");
    setPdfProgress(true);
    try {
      await exportBatchCertificatesPdf(allWinnerEntries.slice(0, 40), settings);
    } catch (err) {
      setErrorMsg(err?.message || "Failed to build bulk certificates PDF.");
    } finally {
      setPdfProgress(false);
    }
  };

  const defaultScopeMode = settings?.awardScopeMode || "all";
  const isCustomScope = awardScopeMode !== defaultScopeMode;

  const draftResultsCount = useMemo(
    () => results.filter((r) => !r.published).length,
    [results],
  );

  const controlledResults = useMemo(() => {
    const q = resultSearch.trim().toLowerCase();
    const list = results.filter((res) => {
      if (resultStatusFilter === "published" && !res.published) return false;
      if (resultStatusFilter === "draft" && res.published) return false;
      if (pdfCategory !== "all" && res.categoryId !== pdfCategory) return false;
      if (pdfStageZone !== "all" && (res.stageZone || "Stage") !== pdfStageZone) {
        return false;
      }
      if (pdfGender !== "all" && (res.gender || "Mixed") !== pdfGender) {
        return false;
      }
      if (pdfProgram !== "all" && res.programId !== pdfProgram) return false;
      if (q) {
        const hitProg =
          res.programName?.toLowerCase().includes(q) ||
          res.programCode?.toLowerCase().includes(q) ||
          res.categoryName?.toLowerCase().includes(q);
        const hitWinner = (res.winners || []).some(
          (w) =>
            w.participantName?.toLowerCase().includes(q) ||
            w.teamName?.toLowerCase().includes(q) ||
            w.chestNo?.toLowerCase().includes(q),
        );
        if (!hitProg && !hitWinner) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (resultSort === "name") {
        return String(a.programName || "").localeCompare(String(b.programName || ""));
      }
      if (resultSort === "published_first") {
        if (Boolean(b.published) !== Boolean(a.published)) {
          return b.published ? 1 : -1;
        }
      } else if (resultSort === "drafts_first") {
        if (Boolean(a.published) !== Boolean(b.published)) {
          return a.published ? 1 : -1;
        }
      } else if (resultSort === "winners") {
        const diff = (b.winners?.length || 0) - (a.winners?.length || 0);
        if (diff !== 0) return diff;
      }
      return String(a.programCode || "").localeCompare(
        String(b.programCode || ""),
        undefined,
        { numeric: true },
      );
    });
    return list;
  }, [
    results,
    resultStatusFilter,
    resultSearch,
    resultSort,
    pdfCategory,
    pdfStageZone,
    pdfGender,
    pdfProgram,
  ]);

  const filteredDraftTargets = useMemo(
    () => controlledResults.filter((r) => !r.published),
    [controlledResults],
  );
  const filteredPublishedTargets = useMemo(
    () => controlledResults.filter((r) => r.published),
    [controlledResults],
  );

  const handleBulkTogglePublish = async () => {
    if (!bulkConfirmAction) return;
    const publishTarget = bulkConfirmAction === "publish";
    const targets = publishTarget ? filteredDraftTargets : filteredPublishedTargets;
    if (targets.length === 0) {
      setBulkConfirmAction(null);
      return;
    }

    setBulkBusy(true);
    setStatusMsg("");
    setErrorMsg("");
    try {
      for (const res of targets) {
        const prog = programs.find((p) => p.id === res.programId) || {
          id: res.programId,
          name: res.programName,
          code: res.programCode,
          type: res.programType,
          categoryId: res.categoryId,
          categoryName: res.categoryName,
          zoneType: res.zoneType,
          stageZone: res.stageZone,
          gender: res.gender,
        };
        await publishProgramResult(activeFestival, {
          program: prog,
          winners: res.winners || [],
          published: publishTarget,
        });
      }
      setStatusMsg(
        publishTarget
          ? `Published ${targets.length} draft result${targets.length === 1 ? "" : "s"} to the Public Hub.`
          : `Moved ${targets.length} published result${targets.length === 1 ? "" : "s"} back to draft.`,
      );
      setBulkConfirmAction(null);
      await loadProtectedPrintData();
    } catch (err) {
      setErrorMsg(err?.message || "Bulk publish update failed.");
    } finally {
      setBulkBusy(false);
    }
  };

  const handleRunResultsAiAudit = async () => {
    setErrorMsg("");
    setAiAuditBusy(true);
    try {
      const token = await auth.currentUser?.getIdToken?.();
      if (!token) throw new Error("Admin session expired. Please sign in again.");

      const resp = await fetch("/api/ai/calculate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          mode: "results_audit",
          edition: activeFestival,
          standingsSummary: {
            publishedCount: publishedResults.length,
            draftCount: draftResultsCount,
            totalPrograms: programs.length,
            teamTotals: leaderboard.map((t) => ({
              totalPoints: t.totalPoints,
              firsts: t.firstCount,
              seconds: t.secondCount,
              thirds: t.thirdCount,
            })),
            starStatus: {
              isTie: starAndPen?.star?.isTie,
              tieResolvedByRawMarks: starAndPen?.star?.tieResolvedByRawMarks,
              topPoints: starAndPen?.star?.topPoints,
              runnerUpPoints: starAndPen?.star?.runnerUp?.scopedPoints || 0,
              topRawMarks: starAndPen?.star?.topRawMarks,
            },
            penStatus: {
              isTie: starAndPen?.pen?.isTie,
              tieResolvedByRawMarks: starAndPen?.pen?.tieResolvedByRawMarks,
              topPoints: starAndPen?.pen?.topPoints,
              runnerUpPoints: starAndPen?.pen?.runnerUp?.scopedPoints || 0,
              topRawMarks: starAndPen?.pen?.topRawMarks,
            },
          },
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.error || "Gemini results audit failed.");
      }
      setAiAuditReport(data);
    } catch (err) {
      setErrorMsg(err?.message || "Could not run AI results audit.");
    } finally {
      setAiAuditBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
            Results, Certificates &amp; PDF Center
          </h2>
          <p className="text-xs text-[var(--color-ink-soft)]">
            Download official A4 PDF reports, winner certificates, Excel sheets, and shareable posters.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={() => setShowPosterModal(true)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
          >
            <Image className="h-3.5 w-3.5" />
            <span>Team Poster</span>
          </button>
          <button
            type="button"
            disabled={topScorers.length === 0}
            onClick={() => setShowChampionModal(true)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Trophy className="h-3.5 w-3.5 text-amber-500" />
            <span>Champion Poster</span>
          </button>
          <button
            type="button"
            disabled={pdfProgress || allWinnerEntries.length === 0}
            onClick={handleDownloadAllCertificatesPdf}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg liquid-glass-pill-active px-3.5 py-1.5 text-xs font-semibold hover:brightness-105 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Award className="h-3.5 w-3.5" />
            <span>
              {pdfProgress
                ? "Building PDF..."
                : `Bulk Certificates PDF (${allWinnerEntries.length})`}
            </span>
          </button>
          <button
            type="button"
            disabled={zipProgress || allWinnerEntries.length === 0}
            onClick={handleDownloadAllCertificatesZip}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <FileArchive className="h-3.5 w-3.5" />
            <span>{zipProgress ? "Zipping..." : "PNG ZIP"}</span>
          </button>
        </div>
      </div>

      <AdminPageGuide
        stepLabel="Step 7 · Certificates, Posters & Official PDFs"
        summary="Once results are published in Step 6, filter by category, stage, team, or event below to download reports and winner graphics."
        tips={[
          "Use the 5 dropdown filters to print everything or just one category/team.",
          "Tap Certificate next to any winner (or Bulk Certificates PDF) to download printable A4 certificates.",
          "Tap Poster next to a program, or Team Poster / Champion Poster at the top, for ready-to-share images.",
        ]}
      />

      <ActionFeedbackBanner
        status={statusMsg}
        error={errorMsg}
        onDismissStatus={() => setStatusMsg("")}
        onDismissError={() => setErrorMsg("")}
        onRetry={errorMsg ? loadProtectedPrintData : undefined}
      />

      {/* Print & PDF Center — Single Surface with Hairline Dividers */}
      <LiquidGlassPanel as="section" className="rounded-2xl overflow-hidden">
        <div className="p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-line)] pb-3.5">
            <div>
              <h3 className="text-base font-bold text-[var(--color-sky-950)] flex items-center gap-2">
                <Printer className="h-4 w-4 text-[var(--color-sky-700)]" />
                <span>Print &amp; PDF Generator Suite</span>
              </h3>
              <p className="text-xs text-[var(--color-ink-soft)]">
                Filter below or leave on All to generate complete A4 PDFs with {FESTIVAL_HOST} QR verification.
              </p>
            </div>
            <span className="font-mono text-[11px] font-semibold text-[var(--color-sky-700)] tabular-nums">
              {scopedPrograms.length} Programs · {scopedStudents.length} Students ·{" "}
              {scopedResults.length} Results
            </span>
          </div>

          <div className="rounded-xl border border-[var(--color-line)] overflow-hidden">
            <StarPenAwardsCard
              starAndPen={starAndPen}
              awardScopeMode={awardScopeMode}
              onScopeModeChange={setAwardScopeMode}
              awardSelectedZones={awardSelectedZones}
              availableZones={zonesList}
              onToggleZone={toggleAwardZone}
              showResetButton={isCustomScope}
              onResetDefault={resetAwardScope}
              compact
              className="border-b-0"
            />
          </div>

          {/* Scope Filters */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            <select
              value={pdfCategory}
              onChange={(e) => {
                setPdfCategory(e.target.value);
                setPdfProgram("all");
              }}
              aria-label="Scope by category"
              className="min-h-[38px] rounded-lg liquid-glass-input px-3 py-2 text-xs font-semibold"
            >
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={pdfStageZone}
              onChange={(e) => setPdfStageZone(e.target.value)}
              aria-label="Scope by stage format"
              className="min-h-[38px] rounded-lg liquid-glass-input px-3 py-2 text-xs font-semibold"
            >
              <option value="all">Stage &amp; Off Stage</option>
              <option value="Stage">Stage Only</option>
              <option value="Off Stage">Off Stage Only</option>
            </select>

            <select
              value={isPrathibothsava && pdfGender === "Girls" ? "all" : pdfGender}
              onChange={(e) => setPdfGender(e.target.value)}
              aria-label="Scope by wing"
              className="min-h-[38px] rounded-lg liquid-glass-input px-3 py-2 text-xs font-semibold"
            >
              <option value="all">All Wings</option>
              <option value="Boys">Boys</option>
              {!isPrathibothsava && <option value="Girls">Girls</option>}
              <option value="Mixed">Mixed</option>
            </select>

            <select
              value={pdfTeam}
              onChange={(e) => setPdfTeam(e.target.value)}
              aria-label="Scope by team"
              className="min-h-[38px] rounded-lg liquid-glass-input px-3 py-2 text-xs font-semibold"
            >
              <option value="all">All Teams</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>

            <select
              value={pdfProgram}
              onChange={(e) => setPdfProgram(e.target.value)}
              aria-label="Scope by program"
              className="min-h-[38px] rounded-lg liquid-glass-input px-3 py-2 text-xs font-semibold"
            >
              <option value="all">All Programs</option>
              {programs
                .filter((p) => pdfCategory === "all" || p.categoryId === pdfCategory)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.name}
                  </option>
                ))}
            </select>
          </div>
        </div>

        {/* Hairline-divided Report Matrix (zero nested boxed cards) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 border-t border-[var(--color-line)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--color-line)]">
          {/* Group 1: Results & Prize Ceremony */}
          <div className="p-5 space-y-3">
            <p className="text-xs font-semibold text-[var(--color-sky-700)]">
              Results &amp; Prize Reports
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() =>
                  runSafeExport(
                    () => exportResultsSummaryPdf(scopedResults, leaderboard, settings),
                    "Results Summary PDF",
                  )
                }
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg liquid-glass-input px-2.5 py-1.5 text-xs font-medium hover:border-[var(--color-sky-700)]"
              >
                <FileText className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                <span>Results Summary</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  runSafeExport(
                    () =>
                      exportTeamWiseResultsPdf(
                        teams,
                        scopedResults,
                        leaderboard,
                        settings,
                      ),
                    "Team-Wise Results PDF",
                  )
                }
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg liquid-glass-input px-2.5 py-1.5 text-xs font-medium hover:border-[var(--color-sky-700)]"
              >
                <FileText className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                <span>Team-Wise Results</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  runSafeExport(
                    () =>
                      exportCategoryAndScorersPdf(
                        categories,
                        teams,
                        scopedResults,
                        topScorers,
                        settings,
                        {
                          festivalId: activeFestival,
                          scopeMode: awardScopeMode,
                          selectedZones: awardSelectedZones,
                          availableZones: zonesList,
                        },
                      ),
                    "Category & Scorers PDF",
                  )
                }
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg liquid-glass-input px-2.5 py-1.5 text-xs font-medium hover:border-[var(--color-sky-700)]"
              >
                <FileText className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                <span>Category &amp; Scorers</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  runSafeExport(
                    () =>
                      exportStudentPrizeDistributionPdf(
                        scopedResults,
                        teamsMap,
                        settings,
                      ),
                    "Prize Distribution Tally PDF",
                  )
                }
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg liquid-glass-input px-2.5 py-1.5 text-xs font-medium hover:border-[var(--color-sky-700)]"
              >
                <FileText className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                <span>Prize Distribution Tally</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  runSafeExport(
                    () => exportPrizeDistributionRegisterPdf(scopedResults, settings),
                    "Prize Ceremony Register PDF",
                  )
                }
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg liquid-glass-input px-2.5 py-1.5 text-xs font-medium hover:border-[var(--color-sky-700)]"
              >
                <FileText className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                <span>Prize Ceremony Register</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  runSafeExport(
                    () =>
                      exportParticipantsWithoutMajorPrizesPdf(
                        scopedStudents,
                        scopedRegistrations,
                        publishedResults,
                        teamsMap,
                        catsMap,
                        settings,
                      ),
                    "Without Major Prizes PDF",
                  )
                }
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg liquid-glass-input px-2.5 py-1.5 text-xs font-medium hover:border-[var(--color-sky-700)]"
              >
                <FileText className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                <span>Without Major Prizes</span>
              </button>
            </div>
          </div>

          {/* Group 2: Stage, Green Room & Evaluation */}
          <div className="p-5 space-y-3">
            <p className="text-xs font-semibold text-[var(--color-sky-700)]">
              Stage &amp; Evaluation Sheets
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() =>
                  runSafeExport(
                    () =>
                      exportBatchCallListPdf(
                        scopedPrograms,
                        scopedRegistrations,
                        teamsMap,
                        settings,
                      ),
                    "Master Call List PDF",
                  )
                }
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg liquid-glass-input px-2.5 py-1.5 text-xs font-medium hover:border-[var(--color-sky-700)]"
              >
                <FileText className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                <span>Master Call List</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  runSafeExport(
                    () =>
                      exportGreenRoomSignSheetPdf(
                        scopedPrograms,
                        scopedRegistrations,
                        teamsMap,
                        settings,
                      ),
                    "Green Room Sign Sheets PDF",
                  )
                }
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg liquid-glass-input px-2.5 py-1.5 text-xs font-medium hover:border-[var(--color-sky-700)]"
              >
                <FileText className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                <span>Green Room Sign Sheets</span>
              </button>
              <button
                type="button"
                disabled={scopedPrograms.length === 0}
                onClick={() =>
                  runSafeExport(
                    () =>
                      exportFourUpJudgeSheetsPdf(
                        scopedPrograms,
                        scopedRegistrations,
                        settings,
                        { blindMode: false },
                      ),
                    "4-Up Judge Sheets PDF",
                  )
                }
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg liquid-glass-input px-2.5 py-1.5 text-xs font-medium hover:border-[var(--color-sky-700)] disabled:opacity-50"
              >
                <FileText className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                <span>4-Up Judge Sheets (2×2 Cut)</span>
              </button>
              <button
                type="button"
                disabled={scopedPrograms.length === 0}
                onClick={() =>
                  runSafeExport(
                    () =>
                      exportFourUpJudgeSheetsPdf(
                        scopedPrograms,
                        scopedRegistrations,
                        settings,
                        { blindMode: true },
                      ),
                    "4-Up Blind Judge Sheets PDF",
                  )
                }
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg liquid-glass-input px-2.5 py-1.5 text-xs font-medium hover:border-[var(--color-sky-700)] disabled:opacity-50"
              >
                <EyeOff className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                <span>4-Up Blind Judge Sheets</span>
              </button>
              <button
                type="button"
                disabled={schedules.length === 0}
                onClick={() =>
                  runSafeExport(
                    () => exportStageSlipsPdf(schedules, settings, activeFestival),
                    "Stage Schedule PDF",
                  )
                }
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg liquid-glass-input px-2.5 py-1.5 text-xs font-medium hover:border-[var(--color-sky-700)] disabled:opacity-50"
              >
                <FileText className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                <span>Stage Schedule PDF</span>
              </button>
            </div>
          </div>

          {/* Group 3: Participants & Registration Registers */}
          <div className="p-5 space-y-3">
            <p className="text-xs font-semibold text-[var(--color-sky-700)]">
              Participant &amp; Register Lists
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                disabled={scopedStudents.length === 0}
                onClick={() =>
                  runSafeExport(
                    () =>
                      exportChestCardsPdf(
                        scopedStudents,
                        teamsMap,
                        catsMap,
                        settings,
                        scopedRegistrations,
                        programsMap,
                      ),
                    "Chest & Program Cards PDF",
                  )
                }
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg liquid-glass-input px-2.5 py-1.5 text-xs font-medium hover:border-[var(--color-sky-700)] disabled:opacity-50"
              >
                <FileText className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                <span>Chest &amp; Program Cards</span>
              </button>
              <button
                type="button"
                disabled={scopedStudents.length === 0}
                onClick={() =>
                  runSafeExport(
                    () =>
                      exportChestNumberRosterPdf(
                        scopedStudents,
                        teamsMap,
                        catsMap,
                        settings,
                        "category",
                      ),
                    "Chest List (Category) PDF",
                  )
                }
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg liquid-glass-input px-2.5 py-1.5 text-xs font-medium hover:border-[var(--color-sky-700)] disabled:opacity-50"
              >
                <FileText className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                <span>Chest List (Category)</span>
              </button>
              <button
                type="button"
                disabled={scopedStudents.length === 0}
                onClick={() =>
                  runSafeExport(
                    () =>
                      exportChestNumberRosterPdf(
                        scopedStudents,
                        teamsMap,
                        catsMap,
                        settings,
                        "class",
                      ),
                    "Chest List (Class) PDF",
                  )
                }
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg liquid-glass-input px-2.5 py-1.5 text-xs font-medium hover:border-[var(--color-sky-700)] disabled:opacity-50"
              >
                <FileText className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                <span>Chest List (Class)</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  runSafeExport(
                    () =>
                      exportProgramParticipationRegisterPdf(
                        scopedPrograms,
                        scopedRegistrations,
                        teamsMap,
                        catsMap,
                        settings,
                      ),
                    "Program Participation Register PDF",
                  )
                }
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg liquid-glass-input px-2.5 py-1.5 text-xs font-medium hover:border-[var(--color-sky-700)]"
              >
                <FileText className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                <span>Program Participation Register</span>
              </button>
              <button
                type="button"
                disabled={scopedStudents.length === 0}
                onClick={() =>
                  runSafeExport(
                    () =>
                      exportStudentParticipationSummaryPdf(
                        scopedStudents,
                        scopedRegistrations,
                        programsMap,
                        teamsMap,
                        catsMap,
                        settings,
                      ),
                    "Student Summary PDF",
                  )
                }
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg liquid-glass-input px-2.5 py-1.5 text-xs font-medium hover:border-[var(--color-sky-700)] disabled:opacity-50"
              >
                <FileText className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                <span>Student Summary</span>
              </button>
              <button
                type="button"
                disabled={students.length === 0 || teams.length === 0}
                onClick={() =>
                  runSafeExport(
                    () =>
                      exportTeamZoneClassRosterPdf(
                        students,
                        categories,
                        teams,
                        registrations,
                        programsMap,
                        settings,
                        pdfTeam,
                        activeFestival,
                      ),
                    "Team Zone & Class Roster PDF",
                  )
                }
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg liquid-glass-input px-2.5 py-1.5 text-xs font-medium hover:border-[var(--color-sky-700)] disabled:opacity-50"
              >
                <FileText className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                <span>Team Zone &amp; Class PDF</span>
              </button>
              <button
                type="button"
                disabled={students.length === 0}
                onClick={() =>
                  runSafeExport(
                    () =>
                      exportGenderParticipationPdf(
                        "Boys",
                        students,
                        registrations,
                        programsMap,
                        teamsMap,
                        catsMap,
                        settings,
                      ),
                    "Boys Programs PDF",
                  )
                }
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg liquid-glass-input px-2.5 py-1.5 text-xs font-medium hover:border-[var(--color-sky-700)] disabled:opacity-50"
              >
                <FileText className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                <span>Boys Programs PDF</span>
              </button>
              <button
                type="button"
                disabled={students.length === 0}
                onClick={() =>
                  runSafeExport(
                    () =>
                      exportGenderParticipationExcel(
                        "Boys",
                        students,
                        registrations,
                        programsMap,
                        teamsMap,
                        catsMap,
                        settings,
                      ),
                    "Boys Programs Excel",
                  )
                }
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg liquid-glass-input px-2.5 py-1.5 text-xs font-medium hover:border-[var(--color-sky-700)] disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                <span>Boys Excel</span>
              </button>
              {!isPrathibothsava && (
                <>
                  <button
                    type="button"
                    disabled={students.length === 0}
                    onClick={() =>
                      runSafeExport(
                        () =>
                          exportGenderParticipationPdf(
                            "Girls",
                            students,
                            registrations,
                            programsMap,
                            teamsMap,
                            catsMap,
                            settings,
                          ),
                        "Girls Programs PDF",
                      )
                    }
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg liquid-glass-input px-2.5 py-1.5 text-xs font-medium hover:border-[var(--color-sky-700)] disabled:opacity-50"
                  >
                    <FileText className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                    <span>Girls Programs PDF</span>
                  </button>
                  <button
                    type="button"
                    disabled={students.length === 0}
                    onClick={() =>
                      runSafeExport(
                        () =>
                          exportGenderParticipationExcel(
                            "Girls",
                            students,
                            registrations,
                            programsMap,
                            teamsMap,
                            catsMap,
                            settings,
                          ),
                        "Girls Programs Excel",
                      )
                    }
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg liquid-glass-input px-2.5 py-1.5 text-xs font-medium hover:border-[var(--color-sky-700)] disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                    <span>Girls Excel</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </LiquidGlassPanel>

      {/* Results List & Admin Results Controls */}
      <LiquidGlassPanel className="rounded-2xl overflow-hidden">
        <div className="border-b border-[var(--color-line)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[var(--color-sky-950)]">
                Published &amp; Draft Results Control
              </h3>
              <p className="font-mono text-[11px] text-[var(--color-ink-soft)] tabular-nums">
                {results.length} Recorded · {publishedResults.length} Live ·{" "}
                {draftResultsCount} Draft
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={aiAuditBusy || results.length === 0}
                onClick={handleRunResultsAiAudit}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                <span>{aiAuditBusy ? "Auditing..." : "AI Results Audit"}</span>
              </button>

              {filteredDraftTargets.length > 0 && (
                <button
                  type="button"
                  onClick={() => setBulkConfirmAction("publish")}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg liquid-glass-pill-active px-3 py-1.5 text-xs font-semibold hover:brightness-105 whitespace-nowrap"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Publish Drafts ({filteredDraftTargets.length})</span>
                </button>
              )}

              {filteredPublishedTargets.length > 0 && (
                <button
                  type="button"
                  onClick={() => setBulkConfirmAction("unpublish")}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold hover:border-[var(--color-rose-500)] hover:text-[var(--color-rose-700)] whitespace-nowrap"
                >
                  <EyeOff className="h-3.5 w-3.5" />
                  <span>Unpublish ({filteredPublishedTargets.length})</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="inline-flex items-center gap-1 rounded-lg liquid-glass-input p-0.5">
              {[
                { id: "all", label: `All (${results.length})` },
                { id: "published", label: `Published (${publishedResults.length})` },
                { id: "draft", label: `Drafts (${draftResultsCount})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setResultStatusFilter(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    resultStatusFilter === tab.id
                      ? "liquid-glass-pill-active"
                      : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-1 flex-wrap items-center justify-end gap-2 min-w-[220px]">
              <div className="relative flex-1 max-w-xs min-w-[180px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-ink-soft)]" />
                <input
                  type="search"
                  value={resultSearch}
                  onChange={(e) => setResultSearch(e.target.value)}
                  placeholder="Search program, chest, team..."
                  className="w-full min-h-[36px] rounded-lg liquid-glass-input pl-8 pr-3 py-1.5 text-xs"
                />
              </div>

              <select
                value={resultSort}
                onChange={(e) => setResultSort(e.target.value)}
                aria-label="Sort results"
                className="min-h-[36px] rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold"
              >
                <option value="code">Sort: Program Code</option>
                <option value="name">Sort: Program Name</option>
                <option value="published_first">Sort: Published First</option>
                <option value="drafts_first">Sort: Drafts First</option>
                <option value="winners">Sort: Most Winners</option>
              </select>
            </div>
          </div>

          {aiAuditReport && (
            <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-surface-muted)]/60 p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-sky-950)]">
                    <ShieldCheck className="h-4 w-4 text-[var(--color-sky-700)]" />
                    <span>
                      {aiAuditReport.modelLabel || "Gemini 3.5 Flash-Lite"} · Standings &amp; Tie Audit
                    </span>
                  </p>
                  <p className="text-[11px] text-[var(--color-ink-soft)]">
                    Audited anonymized team totals &amp; champion point margins only (zero student PII transmitted).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAiAuditReport(null)}
                  aria-label="Close AI results audit"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg liquid-glass-input text-[var(--color-ink-soft)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="text-xs leading-relaxed text-[var(--color-ink)]">
                {aiAuditReport.aiInsights?.summary}
              </p>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 text-xs">
                <div className="rounded-lg border border-[var(--color-line)] bg-[var(--color-surface)] p-3 space-y-1">
                  <p className="font-semibold text-[var(--color-sky-700)]">
                    Star &amp; Pen Tie Status
                  </p>
                  <p className="text-[var(--color-ink)] leading-relaxed">
                    {aiAuditReport.aiInsights?.tieAnalysis}
                  </p>
                </div>
                <div className="rounded-lg border border-[var(--color-line)] bg-[var(--color-surface)] p-3 space-y-1">
                  <p className="font-semibold text-[var(--color-sky-700)]">
                    Quality Checks &amp; Next Actions
                  </p>
                  <ul className="list-disc pl-4 space-y-0.5 text-[var(--color-ink)]">
                    {[
                      ...(aiAuditReport.aiInsights?.anomalies || []),
                      ...(aiAuditReport.aiInsights?.recommendations || []),
                    ]
                      .slice(0, 4)
                      .map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>

        {controlledResults.length === 0 ? (
          <EmptyState
            icon={Trophy}
            title={
              results.length === 0
                ? "No results recorded yet"
                : "No results match your current filter"
            }
            description={
              results.length === 0
                ? "Score a program in Mark Entry and click Save & Publish Result to generate certificates and official scorecards."
                : "Clear the search or status filter above to see other recorded results."
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--color-line)] bg-[var(--color-surface-muted)]/60 text-xs text-[var(--color-ink-soft)]">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Program</th>
                  <th className="px-5 py-3.5 font-semibold">Category</th>
                  <th className="px-5 py-3.5 font-semibold">Top Winners</th>
                  <th className="px-5 py-3.5 font-semibold">Status</th>
                  <th className="px-5 py-3.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-line)]">
                {controlledResults.map((res) => (
                  <tr
                    key={res.id}
                    className="hover:bg-[var(--color-surface-muted)]/60 transition-colors"
                  >
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-[var(--color-sky-950)]">
                        {res.programName}
                      </p>
                      <p className="font-mono text-xs text-[var(--color-ink-soft)]">
                        {res.programCode} · {res.stageZone || "Stage"} ·{" "}
                        {res.programType}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[var(--color-ink-soft)]">
                      {res.categoryName || "General"}
                    </td>
                    <td className="px-5 py-3.5 text-xs">
                      <div className="space-y-1">
                        {(res.winners || []).slice(0, 3).map((w, i) => (
                          <div key={i} className="flex items-center gap-2">
                            <span className="font-mono font-bold text-[var(--color-gold-700)] tabular-nums">
                              {w.rank ? `#${w.rank}` : w.grade}
                            </span>
                            <span>{w.participantName}</span>
                            <span className="text-[var(--color-ink-soft)]">
                              ({w.teamName})
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setCertPreviewItem({
                                  ...w,
                                  programName: res.programName,
                                  programCode: res.programCode,
                                  categoryName: res.categoryName || "General",
                                })
                              }
                              className="text-[11px] font-semibold text-[var(--color-sky-700)] hover:underline"
                            >
                              Certificate
                            </button>
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusTag status={res.published ? "published" : "draft"} />
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEventPosterResult(res)}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg liquid-glass-input px-2.5 py-1 text-xs font-semibold hover:border-[var(--color-sky-700)]"
                        >
                          <Sparkles className="h-3 w-3 text-[var(--color-sky-700)]" />
                          <span>Poster</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => togglePublish(res)}
                          title={res.published ? "Unpublish" : "Publish"}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg liquid-glass-input px-2.5 py-1 text-xs font-semibold hover:border-[var(--color-sky-700)]"
                        >
                          {res.published ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                          <span>{res.published ? "Unpublish" : "Publish"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteResult(res)}
                          aria-label={`Delete result for ${res.programName}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-rose-700)] hover:bg-[var(--color-rose-100)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </LiquidGlassPanel>

      {/* Offscreen stage node for batch PNG ZIP capture */}
      {batchCertItem && (
        <div
          className="fixed -left-[9999px] top-0 w-[900px] pointer-events-none"
          aria-hidden="true"
        >
          <CertificateWavePreview
            ref={batchCertRef}
            item={batchCertItem}
            settings={settings}
          />
        </div>
      )}

      <CertificateWaveModal
        item={certPreviewItem}
        settings={settings}
        runSafeExport={runSafeExport}
        onClose={() => setCertPreviewItem(null)}
      />

      <EventPosterModal
        result={eventPosterResult}
        settings={settings}
        posterTheme={posterTheme}
        onToggleTheme={() =>
          setPosterTheme((t) => (t === "light" ? "dark" : "light"))
        }
        runSafeExport={runSafeExport}
        onClose={() => setEventPosterResult(null)}
      />

      <TeamStandingsPosterModal
        open={showPosterModal}
        settings={settings}
        leaderboard={leaderboard}
        publishedCount={publishedResults.length}
        posterTheme={posterTheme}
        onToggleTheme={() =>
          setPosterTheme((t) => (t === "light" ? "dark" : "light"))
        }
        runSafeExport={runSafeExport}
        onClose={() => setShowPosterModal(false)}
      />

      <ChampionPosterModal
        open={showChampionModal}
        settings={settings}
        starAndPen={starAndPen}
        topScorers={topScorers}
        posterTheme={posterTheme}
        onToggleTheme={() =>
          setPosterTheme((t) => (t === "light" ? "dark" : "light"))
        }
        runSafeExport={runSafeExport}
        onClose={() => setShowChampionModal(false)}
      />

      <ConfirmModal
        open={Boolean(confirmDeleteResult)}
        title="Delete Published Result"
        message={
          confirmDeleteResult
            ? `Permanently delete the published result for "${confirmDeleteResult.programName}"? Saved mark entries in Mark Entry remain intact.`
            : ""
        }
        confirmLabel="Delete Result"
        busy={deletingResult}
        onCancel={() => setConfirmDeleteResult(null)}
        onConfirm={handleConfirmDeleteResult}
      />

      <ConfirmModal
        open={Boolean(bulkConfirmAction)}
        title={
          bulkConfirmAction === "publish"
            ? "Publish Filtered Draft Results"
            : "Unpublish Filtered Results"
        }
        message={
          bulkConfirmAction === "publish"
            ? `Publish ${filteredDraftTargets.length} filtered draft result${filteredDraftTargets.length === 1 ? "" : "s"} to the Public Hub and update live standings?`
            : `Move ${filteredPublishedTargets.length} filtered published result${filteredPublishedTargets.length === 1 ? "" : "s"} back to private draft?`
        }
        confirmLabel={
          bulkConfirmAction === "publish" ? "Publish All Drafts" : "Unpublish All"
        }
        busy={bulkBusy}
        onCancel={() => setBulkConfirmAction(null)}
        onConfirm={handleBulkTogglePublish}
      />
    </div>
  );
}
