import { forwardRef, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Award, Download, Eye, EyeOff, FileArchive, FileText, Image, Printer, Sparkles, Trash2, Trophy, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { LiquidGlassPanel } from "../../components/LiquidGlass.jsx";
import { useAuth } from "../../lib/authContext.jsx";
import {
  computeTeamLeaderboard,
  computeTopScorers,
  deleteResult,
  getDefaultSettings,
  listCollectionOnce,
  publishProgramResult,
  subscribePublicCollection,
  subscribeSettings,
} from "../../lib/festivalService.js";
import {
  FESTIVAL_DOMAIN,
  FESTIVAL_HOST,
  downloadBatchNodesZip,
  downloadNodeAsPng,
  exportBatchCallListPdf,
  exportBatchCertificatesPdf,
  exportCategoryAndScorersPdf,
  exportCertificatePdf,
  exportChestCardsPdf,
  exportChestNumberRosterPdf,
  exportGreenRoomSignSheetPdf,
  exportNodeAsPdf,
  exportParticipantsWithoutMajorPrizesPdf,
  exportPrizeDistributionRegisterPdf,
  exportProgramParticipationRegisterPdf,
  exportResultsSummaryPdf,
  exportRowsToExcel,
  exportStageSlipsPdf,
  exportStudentParticipationSummaryPdf,
  exportStudentPrizeDistributionPdf,
  exportTeamWiseResultsPdf,
  exportValuationGridPdf,
} from "../../lib/festivalExports.js";

const CertificateWavePreview = forwardRef(function CertificateWavePreview(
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

export default function ResultsCertificatesPage() {
  const { activeFestival } = useAuth();
  const [settings, setSettings] = useState(() =>
    getDefaultSettings(activeFestival),
  );
  const [teams, setTeams] = useState([]);
  const [categories, setCategories] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [students, setStudents] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [results, setResults] = useState([]);

  // Scope filters for Melad Print & PDF Center
  const [pdfCategory, setPdfCategory] = useState("all");
  const [pdfStageZone, setPdfStageZone] = useState("all");
  const [pdfGender, setPdfGender] = useState("all");
  const [pdfProgram, setPdfProgram] = useState("all");
  const [pdfTeam, setPdfTeam] = useState("all");

  const [certPreviewItem, setCertPreviewItem] = useState(null);
  const [eventPosterResult, setEventPosterResult] = useState(null);
  const [showPosterModal, setShowPosterModal] = useState(false);
  const [showChampionModal, setShowChampionModal] = useState(false);
  const [posterTheme, setPosterTheme] = useState("light");
  const [zipProgress, setZipProgress] = useState(false);
  const [pdfProgress, setPdfProgress] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const certRef = useRef(null);
  const posterRef = useRef(null);
  const eventPosterRef = useRef(null);
  const championPosterRef = useRef(null);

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
    setCategories([]);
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
    setEventPosterResult(null);
    setShowPosterModal(false);
    setShowChampionModal(false);
    setStatusMsg("");
    setErrorMsg("");

    const u1 = subscribeSettings(activeFestival, setSettings);
    const u2 = subscribePublicCollection(activeFestival, "teams", setTeams, 50);
    const u3 = subscribePublicCollection(
      activeFestival,
      "categories",
      (rows) =>
        setCategories(
          [...rows].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
        ),
      50,
    );
    const u4 = subscribePublicCollection(
      activeFestival,
      "programs",
      setPrograms,
      250,
    );
    const u5 = subscribePublicCollection(
      activeFestival,
      "schedules",
      (rows) =>
        setSchedules(
          [...rows].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
        ),
      200,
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

  useEffect(() => {
    if (
      !certPreviewItem &&
      !eventPosterResult &&
      !showPosterModal &&
      !showChampionModal
    ) {
      return undefined;
    }
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setCertPreviewItem(null);
        setEventPosterResult(null);
        setShowPosterModal(false);
        setShowChampionModal(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [certPreviewItem, eventPosterResult, showPosterModal, showChampionModal]);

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
    () => computeTopScorers(publishedResults),
    [publishedResults],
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
      await downloadBatchNodesZip(
        allWinnerEntries.slice(0, 40),
        certRef,
        setCertPreviewItem,
        "Winner_Certificates.zip",
      );
    } catch (err) {
      setErrorMsg(err?.message || "Failed to generate certificate PNG ZIP.");
    } finally {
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

  const posterDark = posterTheme === "dark";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
            Results, Certificates &amp; Melad PDF Suite
          </h2>
          <p className="text-xs text-[var(--color-ink-soft)]">
            Publish results, generate all 19 official Melad-Software A4 PDFs, Landscape certificates, and social winner posters.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-input px-3 py-2 text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={() => setShowPosterModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-input px-3 py-2 text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
          >
            <Image className="h-3.5 w-3.5" />
            <span>Team Poster</span>
          </button>
          <button
            type="button"
            disabled={topScorers.length === 0}
            onClick={() => setShowChampionModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-input px-3 py-2 text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Trophy className="h-3.5 w-3.5 text-amber-500" />
            <span>Champion Poster</span>
          </button>
          <button
            type="button"
            disabled={pdfProgress || allWinnerEntries.length === 0}
            onClick={handleDownloadAllCertificatesPdf}
            className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-pill-active px-3.5 py-2 text-xs font-semibold hover:brightness-105 disabled:opacity-50 whitespace-nowrap shrink-0"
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
            className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-input px-3 py-2 text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <FileArchive className="h-3.5 w-3.5" />
            <span>{zipProgress ? "Zipping..." : "PNG ZIP"}</span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-sky-400/50 bg-sky-100/80 dark:bg-sky-900/35 px-4 py-2.5 text-xs font-semibold text-[var(--color-sky-950)]">
          {statusMsg}
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--color-rose-500)]/40 bg-[var(--color-rose-100)] px-4 py-2.5 text-xs font-semibold text-[var(--color-rose-700)]"
        >
          {errorMsg}
        </div>
      )}

      {/* Melad Print & PDF Center — Single Liquid Glass Surface with Hairline Dividers */}
      <LiquidGlassPanel as="section" className="rounded-3xl overflow-hidden">
        <div className="p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-line)] pb-3.5">
            <div>
              <h3 className="text-base font-bold text-[var(--color-sky-950)] flex items-center gap-2">
                <Printer className="h-4 w-4 text-[var(--color-sky-700)]" />
                <span>Melad Print &amp; PDF Generator Suite</span>
              </h3>
              <p className="text-xs text-[var(--color-ink-soft)]">
                Filter scope below or leave on All to generate complete A4 PDFs with {FESTIVAL_HOST} QR verification.
              </p>
            </div>
            <span className="font-mono text-[11px] font-semibold text-[var(--color-sky-700)] tabular-nums">
              {scopedPrograms.length} Programs · {scopedStudents.length} Students ·{" "}
              {scopedResults.length} Results
            </span>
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
              className="rounded-xl liquid-glass-input px-3 py-2 text-xs font-semibold"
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
              className="rounded-xl liquid-glass-input px-3 py-2 text-xs font-semibold"
            >
              <option value="all">Stage &amp; Off Stage</option>
              <option value="Stage">Stage Only</option>
              <option value="Off Stage">Off Stage Only</option>
            </select>

            <select
              value={pdfGender}
              onChange={(e) => setPdfGender(e.target.value)}
              aria-label="Scope by wing"
              className="rounded-xl liquid-glass-input px-3 py-2 text-xs font-semibold"
            >
              <option value="all">All Wings</option>
              <option value="Boys">Boys</option>
              <option value="Girls">Girls</option>
              <option value="Mixed">Mixed</option>
            </select>

            <select
              value={pdfTeam}
              onChange={(e) => setPdfTeam(e.target.value)}
              aria-label="Scope by team"
              className="rounded-xl liquid-glass-input px-3 py-2 text-xs font-semibold"
            >
              <option value="all">All Houses / Teams</option>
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
              className="rounded-xl liquid-glass-input px-3 py-2 text-xs font-semibold"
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
          <div className="p-5 space-y-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-sky-700)]">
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
                className="inline-flex items-center gap-1 rounded-xl liquid-glass-input px-2.5 py-1.5 text-[11px] font-semibold hover:border-[var(--color-sky-700)]"
              >
                <FileText className="h-3 w-3" />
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
                className="inline-flex items-center gap-1 rounded-xl liquid-glass-input px-2.5 py-1.5 text-[11px] font-semibold hover:border-[var(--color-sky-700)]"
              >
                <FileText className="h-3 w-3" />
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
                      ),
                    "Category & Scorers PDF",
                  )
                }
                className="inline-flex items-center gap-1 rounded-xl liquid-glass-input px-2.5 py-1.5 text-[11px] font-semibold hover:border-[var(--color-sky-700)]"
              >
                <FileText className="h-3 w-3" />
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
                className="inline-flex items-center gap-1 rounded-xl liquid-glass-input px-2.5 py-1.5 text-[11px] font-semibold hover:border-[var(--color-sky-700)]"
              >
                <FileText className="h-3 w-3" />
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
                className="inline-flex items-center gap-1 rounded-xl liquid-glass-input px-2.5 py-1.5 text-[11px] font-semibold hover:border-[var(--color-sky-700)]"
              >
                <FileText className="h-3 w-3" />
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
                className="inline-flex items-center gap-1 rounded-xl liquid-glass-input px-2.5 py-1.5 text-[11px] font-semibold hover:border-[var(--color-sky-700)]"
              >
                <FileText className="h-3 w-3" />
                <span>Without Major Prizes</span>
              </button>
            </div>
          </div>

          {/* Group 2: Stage, Green Room & Evaluation */}
          <div className="p-5 space-y-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-sky-700)]">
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
                className="inline-flex items-center gap-1 rounded-xl liquid-glass-input px-2.5 py-1.5 text-[11px] font-semibold hover:border-[var(--color-sky-700)]"
              >
                <FileText className="h-3 w-3" />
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
                className="inline-flex items-center gap-1 rounded-xl liquid-glass-input px-2.5 py-1.5 text-[11px] font-semibold hover:border-[var(--color-sky-700)]"
              >
                <FileText className="h-3 w-3" />
                <span>Green Room Sign Sheets</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  runSafeExport(
                    () =>
                      exportValuationGridPdf(
                        scopedPrograms,
                        scopedRegistrations,
                        settings,
                      ),
                    "2x2 Valuation Grid PDF",
                  )
                }
                className="inline-flex items-center gap-1 rounded-xl liquid-glass-input px-2.5 py-1.5 text-[11px] font-semibold hover:border-[var(--color-sky-700)]"
              >
                <FileText className="h-3 w-3" />
                <span>2x2 Valuation Grid</span>
              </button>
              <button
                type="button"
                disabled={schedules.length === 0}
                onClick={() =>
                  runSafeExport(
                    () => exportStageSlipsPdf(schedules, settings),
                    "Stage Schedule PDF",
                  )
                }
                className="inline-flex items-center gap-1 rounded-xl liquid-glass-input px-2.5 py-1.5 text-[11px] font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50"
              >
                <FileText className="h-3 w-3" />
                <span>Stage Schedule PDF</span>
              </button>
            </div>
          </div>

          {/* Group 3: Participants & Registration Registers */}
          <div className="p-5 space-y-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-sky-700)]">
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
                className="inline-flex items-center gap-1 rounded-xl liquid-glass-input px-2.5 py-1.5 text-[11px] font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50"
              >
                <FileText className="h-3 w-3" />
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
                className="inline-flex items-center gap-1 rounded-xl liquid-glass-input px-2.5 py-1.5 text-[11px] font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50"
              >
                <FileText className="h-3 w-3" />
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
                className="inline-flex items-center gap-1 rounded-xl liquid-glass-input px-2.5 py-1.5 text-[11px] font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50"
              >
                <FileText className="h-3 w-3" />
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
                className="inline-flex items-center gap-1 rounded-xl liquid-glass-input px-2.5 py-1.5 text-[11px] font-semibold hover:border-[var(--color-sky-700)]"
              >
                <FileText className="h-3 w-3" />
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
                className="inline-flex items-center gap-1 rounded-xl liquid-glass-input px-2.5 py-1.5 text-[11px] font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50"
              >
                <FileText className="h-3 w-3" />
                <span>Student Summary</span>
              </button>
            </div>
          </div>
        </div>
      </LiquidGlassPanel>

      {/* Results List */}
      <LiquidGlassPanel className="rounded-3xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--color-line)] text-xs text-[var(--color-ink-soft)]">
              <tr>
                <th className="px-5 py-3.5">Program</th>
                <th className="px-5 py-3.5">Category</th>
                <th className="px-5 py-3.5">Top Winners</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-line)]">
              {results.map((res) => (
                <tr key={res.id}>
                  <td className="px-5 py-3.5">
                    <p className="font-semibold">{res.programName}</p>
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
                          <span className="font-mono font-bold text-[var(--color-gold-700)]">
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
                  <td className="px-5 py-3.5 font-mono text-xs font-semibold">
                    {res.published ? (
                      <span className="text-[#16A34A]">Published</span>
                    ) : (
                      <span className="text-[var(--color-ink-soft)]">Draft</span>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEventPosterResult(res)}
                        className="inline-flex items-center gap-1 rounded-xl liquid-glass-input px-2.5 py-1 text-xs font-semibold hover:border-[var(--color-sky-700)]"
                      >
                        <Sparkles className="h-3 w-3 text-[var(--color-sky-700)]" />
                        <span>Poster</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => togglePublish(res)}
                        title={res.published ? "Unpublish" : "Publish"}
                        className="inline-flex items-center gap-1 rounded-xl liquid-glass-input px-2.5 py-1 text-xs font-semibold hover:border-[var(--color-sky-700)]"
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
                        onClick={async () => {
                          setStatusMsg("");
                          setErrorMsg("");
                          try {
                            await deleteResult(activeFestival, res.id);
                            setStatusMsg(`Deleted result for ${res.programName}.`);
                            await loadProtectedPrintData();
                          } catch (err) {
                            setErrorMsg(
                              err?.message || "Could not delete result.",
                            );
                          }
                        }}
                        aria-label="Delete result"
                        className="rounded-xl p-1.5 text-[var(--color-rose-700)] hover:bg-[var(--color-rose-100)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {results.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-8 text-center text-xs text-[var(--color-ink-soft)]"
                  >
                    No results published yet. Score a program in Mark Entry and click Save &amp; Publish Result.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </LiquidGlassPanel>

      {/* Modern Blue Wave Certificate Preview Modal */}
      {certPreviewItem && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setCertPreviewItem(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-sm p-4 overflow-y-auto"
        >
          <div className="w-full max-w-4xl rounded-3xl bg-white p-6 text-slate-900 shadow-2xl">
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
                      () => exportCertificatePdf(certPreviewItem, settings),
                      "Certificate PDF",
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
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
                          `Certificate_${certPreviewItem.participantName.replace(/\s+/g, "_")}.png`,
                        ),
                      "Certificate PNG",
                    )
                  }
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Download PNG
                </button>
                <button
                  type="button"
                  onClick={() => setCertPreviewItem(null)}
                  aria-label="Close certificate preview"
                  className="rounded-xl border border-slate-200 p-1.5"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <CertificateWavePreview
              ref={certRef}
              item={certPreviewItem}
              settings={settings}
            />
          </div>
        </div>
      )}

      {/* Per-Program Event Result Poster Modal */}
      {eventPosterResult && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setEventPosterResult(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-sm p-4 overflow-y-auto"
        >
          <div className="w-full max-w-xl rounded-3xl bg-white p-6 text-slate-900 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 mb-4">
              <h3 className="text-base font-bold">Event Winner Poster</h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setPosterTheme((t) => (t === "light" ? "dark" : "light"))
                  }
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  {posterDark ? "Light Crystal Glass" : "Dark Obsidian"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    runSafeExport(
                      () =>
                        exportNodeAsPdf(
                          eventPosterRef.current,
                          `Poster_${eventPosterResult.programCode || "Event"}.pdf`,
                        ),
                      "Event Poster PDF",
                    )
                  }
                  className="rounded-xl bg-[#0284C7] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  PDF
                </button>
                <button
                  type="button"
                  onClick={() =>
                    runSafeExport(
                      () =>
                        downloadNodeAsPng(
                          eventPosterRef.current,
                          `Poster_${eventPosterResult.programCode || "Event"}.png`,
                        ),
                      "Event Poster PNG",
                    )
                  }
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  PNG
                </button>
                <button
                  type="button"
                  onClick={() => setEventPosterResult(null)}
                  aria-label="Close event poster"
                  className="rounded-xl border border-slate-200 p-1.5"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div
              ref={eventPosterRef}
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
                    {settings.instituteName} · {settings.festivalTitle}
                  </p>
                  <h4 className="mt-1 font-display text-3xl font-bold leading-tight">
                    {eventPosterResult.programName}
                  </h4>
                  <p
                    className={`mt-1 text-xs font-semibold ${
                      posterDark ? "text-sky-100/70" : "text-slate-600"
                    }`}
                  >
                    {eventPosterResult.programCode} ·{" "}
                    {eventPosterResult.categoryName || "General"} ·{" "}
                    {eventPosterResult.stageZone || "Stage"} ·{" "}
                    {eventPosterResult.programType === "group"
                      ? "Group Event"
                      : eventPosterResult.programType === "general"
                        ? "General"
                        : "Individual"}
                  </p>
                </div>
                <div className="bg-white p-1.5 rounded-xl border border-sky-200 shrink-0">
                  <QRCodeSVG
                    value={`${FESTIVAL_DOMAIN}/results?q=${encodeURIComponent(
                      eventPosterResult.programCode || eventPosterResult.programName,
                    )}`}
                    size={52}
                  />
                </div>
              </div>

              <div className="mt-6 space-y-2.5">
                {(eventPosterResult.winners || []).slice(0, 5).map((w, idx) => (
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
                        <p className="truncate font-bold text-sm">
                          {w.participantName}
                        </p>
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
                        {w.points} pts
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
                <span>{settings.academicYear}</span>
                <span className="font-mono font-semibold">{FESTIVAL_HOST}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Team Standings Poster Modal */}
      {showPosterModal && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowPosterModal(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-sm p-4 overflow-y-auto"
        >
          <div className="w-full max-w-xl rounded-3xl bg-white p-6 text-slate-900 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 mb-4">
              <h3 className="text-base font-bold">Team Standings Poster</h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setPosterTheme((t) => (t === "light" ? "dark" : "light"))
                  }
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  {posterDark ? "Light Crystal Glass" : "Dark Obsidian"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    runSafeExport(
                      () =>
                        exportNodeAsPdf(
                          posterRef.current,
                          "Team_Standings_Poster.pdf",
                        ),
                      "Standings Poster PDF",
                    )
                  }
                  className="rounded-xl bg-[#0284C7] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  PDF
                </button>
                <button
                  type="button"
                  onClick={() =>
                    runSafeExport(
                      () =>
                        downloadNodeAsPng(
                          posterRef.current,
                          "Team_Standings_Poster.png",
                        ),
                      "Standings Poster PNG",
                    )
                  }
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  PNG
                </button>
                <button
                  type="button"
                  onClick={() => setShowPosterModal(false)}
                  aria-label="Close standings poster"
                  className="rounded-xl border border-slate-200 p-1.5"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div
              ref={posterRef}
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
                {settings.instituteName}
              </p>
              <h4 className="mt-1 font-display text-3xl font-bold">
                {settings.festivalTitle}
              </h4>
              <p
                className={`text-xs ${
                  posterDark ? "text-sky-100/70" : "text-slate-600"
                }`}
              >
                Official Championship Standings · {publishedResults.length} Events
                Published · {FESTIVAL_HOST}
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
                      {t.totalPoints}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Top Individual Scorers / Champion Poster Modal */}
      {showChampionModal && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowChampionModal(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-sm p-4 overflow-y-auto"
        >
          <div className="w-full max-w-xl rounded-3xl bg-white p-6 text-slate-900 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 mb-4">
              <h3 className="text-base font-bold">Top Scorers Champion Poster</h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setPosterTheme((t) => (t === "light" ? "dark" : "light"))
                  }
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  {posterDark ? "Light Crystal Glass" : "Dark Obsidian"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    runSafeExport(
                      () =>
                        exportNodeAsPdf(
                          championPosterRef.current,
                          "Top_Scorers_Champion_Poster.pdf",
                        ),
                      "Champion Poster PDF",
                    )
                  }
                  className="rounded-xl bg-[#0284C7] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  PDF
                </button>
                <button
                  type="button"
                  onClick={() =>
                    runSafeExport(
                      () =>
                        downloadNodeAsPng(
                          championPosterRef.current,
                          "Top_Scorers_Champion_Poster.png",
                        ),
                      "Champion Poster PNG",
                    )
                  }
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  PNG
                </button>
                <button
                  type="button"
                  onClick={() => setShowChampionModal(false)}
                  aria-label="Close champion poster"
                  className="rounded-xl border border-slate-200 p-1.5"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div
              ref={championPosterRef}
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
                {settings.instituteName} · {settings.festivalTitle}
              </p>
              <h4 className="mt-1 font-display text-3xl font-bold">
                Star Performers &amp; Champions
              </h4>
              <p
                className={`text-xs ${
                  posterDark ? "text-sky-100/70" : "text-slate-600"
                }`}
              >
                Individual Point Leaders · {FESTIVAL_HOST}
              </p>

              <div className="mt-6 space-y-2.5">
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
                      {s.totalPoints} pts
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
