import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Award,
  CheckSquare,
  ClipboardList,
  Download,
  EyeOff,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Image,
  Printer,
  Trophy,
  Users,
} from "lucide-react";
import {
  GlassIcon,
  LiquidGlassPanel,
} from "../../components/LiquidGlass.jsx";
import {
  CertificateWavePreview,
  ChampionPosterModal,
  TeamStandingsPosterModal,
} from "../../components/PosterModals.jsx";
import { ActionFeedbackBanner } from "../../components/UiPrimitives.jsx";
import { useAdminFestivalData } from "../../lib/adminDataContext.jsx";
import {
  computeStarAndPenAwards,
  formatProgramNumber,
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
  exportProgramCallSheetPdf,
  exportProgramParticipationRegisterPdf,
  exportResultsSummaryPdf,
  exportRowsToExcel,
  exportStageSlipsPdf,
  exportStudentParticipationSummaryPdf,
  exportStudentPrizeDistributionPdf,
  exportTeamWiseResultsPdf,
  exportTeamZoneClassRosterPdf,
} from "../../lib/festivalExports.js";

function ExportButton({
  icon: Icon = FileText,
  label,
  hint = "",
  disabled = false,
  highlight = false,
  onClick,
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`group flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left transition-all disabled:opacity-45 disabled:pointer-events-none ${
        highlight
          ? "liquid-glass-pill-active hover:brightness-105"
          : "liquid-glass-input hover:border-[var(--color-sky-700)]"
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <Icon
          className={`h-4 w-4 shrink-0 ${
            highlight ? "text-current" : "text-[var(--color-sky-700)]"
          }`}
        />
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold">{label}</p>
          {hint && (
            <p
              className={`truncate text-[11px] ${
                highlight ? "opacity-80" : "text-[var(--color-ink-soft)]"
              }`}
            >
              {hint}
            </p>
          )}
        </div>
      </div>
      <Download
        className={`h-3.5 w-3.5 shrink-0 opacity-70 group-hover:opacity-100 ${
          highlight ? "text-current" : "text-[var(--color-ink-soft)]"
        }`}
      />
    </button>
  );
}

export default function ExportsHubPage() {
  const {
    activeFestival,
    settings,
    teams,
    categories,
    programs,
    students,
    registrations,
    schedules,
    publishedResults,
    leaderboard,
    allScorers: topScorers,
    zonesList,
    teamsMap,
    catsMap,
    programsMap,
    refresh,
  } = useAdminFestivalData();

  const isPrathibothsava = activeFestival === "prathibothsava";

  const [scopeCategory, setScopeCategory] = useState("all");
  const [scopeStageZone, setScopeStageZone] = useState("all");
  const [scopeGender, setScopeGender] = useState("all");
  const [scopeTeam, setScopeTeam] = useState("all");
  const [scopeProgram, setScopeProgram] = useState("all");

  const [batchCertItem, setBatchCertItem] = useState(null);
  const [zipProgress, setZipProgress] = useState(false);
  const [pdfProgress, setPdfProgress] = useState(false);
  const [showStandingsPoster, setShowStandingsPoster] = useState(false);
  const [showChampionPoster, setShowChampionPoster] = useState(false);
  const [posterTheme, setPosterTheme] = useState("light");
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const batchCertRef = useRef(null);

  useEffect(() => {
    setScopeCategory("all");
    setScopeStageZone("all");
    setScopeGender("all");
    setScopeTeam("all");
    setScopeProgram("all");
    setBatchCertItem(null);
    setShowStandingsPoster(false);
    setShowChampionPoster(false);
    setStatusMsg("");
    setErrorMsg("");
  }, [activeFestival]);

  const scopedPrograms = useMemo(() => {
    return programs.filter((p) => {
      if (scopeCategory !== "all" && p.categoryId !== scopeCategory) return false;
      const pStage =
        p.stageZone || (p.isStageItem === false ? "Off Stage" : "Stage");
      if (scopeStageZone !== "all" && pStage !== scopeStageZone) return false;
      if (scopeGender !== "all" && (p.gender || "Mixed") !== scopeGender) {
        return false;
      }
      if (scopeProgram !== "all" && p.id !== scopeProgram) return false;
      return true;
    });
  }, [programs, scopeCategory, scopeStageZone, scopeGender, scopeProgram]);

  const scopedStudents = useMemo(() => {
    return students.filter((s) => {
      if (scopeCategory !== "all" && s.categoryId !== scopeCategory) return false;
      if (scopeTeam !== "all" && s.teamId !== scopeTeam) return false;
      if (
        scopeGender !== "all" &&
        scopeGender !== "Mixed" &&
        s.gender !== scopeGender
      ) {
        return false;
      }
      return true;
    });
  }, [students, scopeCategory, scopeTeam, scopeGender]);

  const scopedRegistrations = useMemo(() => {
    const allowedProgramIds = new Set(scopedPrograms.map((p) => p.id));
    return registrations.filter((reg) => {
      if (scopeTeam !== "all" && reg.teamId !== scopeTeam) return false;
      if (scopeProgram !== "all" && reg.programId !== scopeProgram) return false;
      if (
        (scopeCategory !== "all" ||
          scopeStageZone !== "all" ||
          scopeGender !== "all") &&
        !allowedProgramIds.has(reg.programId)
      ) {
        return false;
      }
      return true;
    });
  }, [
    registrations,
    scopedPrograms,
    scopeTeam,
    scopeProgram,
    scopeCategory,
    scopeStageZone,
    scopeGender,
  ]);

  const scopedResults = useMemo(() => {
    return publishedResults.filter((r) => {
      if (scopeCategory !== "all" && r.categoryId !== scopeCategory) return false;
      if (
        scopeStageZone !== "all" &&
        (r.stageZone || "Stage") !== scopeStageZone
      ) {
        return false;
      }
      if (scopeGender !== "all" && (r.gender || "Mixed") !== scopeGender) {
        return false;
      }
      if (scopeProgram !== "all" && r.programId !== scopeProgram) return false;
      return true;
    });
  }, [
    publishedResults,
    scopeCategory,
    scopeStageZone,
    scopeGender,
    scopeProgram,
  ]);

  const allWinnerEntries = useMemo(() => {
    const items = [];
    scopedResults.forEach((res) => {
      (res.winners || []).forEach((w) => {
        if (scopeTeam !== "all" && w.teamId !== scopeTeam) return;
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
  }, [scopedResults, scopeTeam]);

  const selectedCallSheetProgram = useMemo(() => {
    if (scopeProgram !== "all") {
      return programsMap.get(scopeProgram) || scopedPrograms[0] || null;
    }
    return scopedPrograms[0] || null;
  }, [scopeProgram, programsMap, scopedPrograms]);

  const starAndPen = useMemo(
    () =>
      computeStarAndPenAwards(topScorers, {
        festivalId: activeFestival,
        scopeMode: settings?.awardScopeMode || "all",
        selectedZones:
          Array.isArray(settings?.awardSelectedZones) &&
          settings.awardSelectedZones.length > 0
            ? settings.awardSelectedZones
            : zonesList,
        availableZones: zonesList,
      }),
    [topScorers, activeFestival, settings, zonesList],
  );

  const runSafeExport = async (fn, label = "export") => {
    setErrorMsg("");
    setStatusMsg("");
    try {
      await fn();
      setStatusMsg(`Generated ${label}.`);
    } catch (err) {
      setErrorMsg(err?.message || `Failed to generate ${label}.`);
    }
  };

  const handleBulkCertificatesPdf = async () => {
    if (allWinnerEntries.length === 0) return;
    setErrorMsg("");
    setStatusMsg("");
    setPdfProgress(true);
    try {
      await exportBatchCertificatesPdf(allWinnerEntries.slice(0, 40), settings);
      setStatusMsg(
        `Generated Bulk Certificates PDF (${Math.min(40, allWinnerEntries.length)} awards).`,
      );
    } catch (err) {
      setErrorMsg(err?.message || "Failed to build bulk certificates PDF.");
    } finally {
      setPdfProgress(false);
    }
  };

  const handleBulkCertificatesZip = async () => {
    if (allWinnerEntries.length === 0) return;
    setErrorMsg("");
    setStatusMsg("");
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
      setStatusMsg(`Generated Certificate PNG ZIP (${batch.length} PNGs).`);
    } catch (err) {
      setErrorMsg(err?.message || "Failed to generate certificate PNG ZIP.");
    } finally {
      setBatchCertItem(null);
      setZipProgress(false);
    }
  };

  const handleFullStudentsExcel = () => {
    runSafeExport(() => {
      const rows = scopedStudents.map((s) => ({
        ChestNo: s.chestNo || "",
        Name: s.name || "",
        Team: teamsMap.get(s.teamId)?.name || s.teamId || "",
        Category: catsMap.get(s.categoryId)?.name || s.categoryId || "",
        Class: s.className || "",
        Gender: s.gender || "",
      }));
      exportRowsToExcel(rows, "Festival_Students_Roster.xlsx", "Students");
    }, "Students Roster Excel");
  };

  const handleFullResultsExcel = () => {
    runSafeExport(() => {
      const rows = allWinnerEntries.map((w) => ({
        ProgramCode: w.programCode || "",
        Program: w.programName || "",
        Category: w.categoryName || "General",
        Rank: w.rank || "Grade",
        Participant: w.participantName || "",
        ChestNo: w.chestNo || "",
        Team: w.teamName || "",
        Grade: w.grade || "",
        Points: w.points || 0,
      }));
      exportRowsToExcel(rows, "Official_Festival_Results.xlsx", "Results");
    }, "Published Results Excel");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
            Melad Print &amp; Export Center
          </h2>
          <p className="text-xs text-[var(--color-ink-soft)]">
            A4 QR-verified reports, green room sheets, chest cards, 4-up judge slips, certificates, and Excel registers ({FESTIVAL_HOST}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowStandingsPoster(true)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap"
          >
            <Image className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
            <span>Team Standings Poster</span>
          </button>

          <button
            type="button"
            disabled={topScorers.length === 0}
            onClick={() => setShowChampionPoster(true)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap"
          >
            <Trophy className="h-3.5 w-3.5 text-amber-500" />
            <span>Champion Poster</span>
          </button>

          <Link
            to="/team-point-poster"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap"
          >
            <Image className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
            <span>Poster Studio</span>
          </Link>

          <Link
            to="/certificate-studio"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap"
          >
            <Award className="h-3.5 w-3.5 text-amber-500" />
            <span>Certificate Studio</span>
          </Link>

          <Link
            to="/live-display"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg liquid-glass-pill-active px-3.5 py-1.5 text-xs font-semibold hover:brightness-105 whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Open Live Display</span>
          </Link>
        </div>
      </div>

      <ActionFeedbackBanner
        status={statusMsg}
        error={errorMsg}
        onDismissStatus={() => setStatusMsg("")}
        onDismissError={() => setErrorMsg("")}
        onRetry={errorMsg ? refresh : undefined}
      />

      {/* Global Export Scope Bar */}
      <LiquidGlassPanel className="rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GlassIcon icon={Printer} tone="sky" size="sm" />
            <div>
              <h3 className="text-sm font-bold text-[var(--color-sky-950)]">
                Export Scope Filter
              </h3>
              <p className="font-mono text-[11px] text-[var(--color-ink-soft)] tabular-nums">
                Active scope: {scopedStudents.length} Students ·{" "}
                {scopedPrograms.length} Programs · {scopedRegistrations.length}{" "}
                Entries · {scopedResults.length} Results
              </p>
            </div>
          </div>

          {(scopeCategory !== "all" ||
            scopeStageZone !== "all" ||
            scopeGender !== "all" ||
            scopeTeam !== "all" ||
            scopeProgram !== "all") && (
            <button
              type="button"
              onClick={() => {
                setScopeCategory("all");
                setScopeStageZone("all");
                setScopeGender("all");
                setScopeTeam("all");
                setScopeProgram("all");
              }}
              className="rounded-lg liquid-glass-input px-3 py-1 text-xs font-semibold text-[var(--color-sky-700)] hover:border-[var(--color-sky-700)]"
            >
              Reset All Filters
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <select
            value={scopeCategory}
            onChange={(e) => {
              setScopeCategory(e.target.value);
              setScopeProgram("all");
            }}
            aria-label="Export category filter"
            className="min-h-[38px] rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={scopeStageZone}
            onChange={(e) => setScopeStageZone(e.target.value)}
            aria-label="Export stage zone filter"
            className="min-h-[38px] rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold"
          >
            <option value="all">Stage &amp; Off Stage</option>
            <option value="Stage">Stage Only</option>
            <option value="Off Stage">Off Stage Only</option>
          </select>

          <select
            value={
              isPrathibothsava && scopeGender === "Girls" ? "all" : scopeGender
            }
            onChange={(e) => setScopeGender(e.target.value)}
            aria-label="Export wing filter"
            className="min-h-[38px] rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold"
          >
            <option value="all">All Wings</option>
            <option value="Boys">Boys</option>
            {!isPrathibothsava && <option value="Girls">Girls</option>}
            <option value="Mixed">Mixed</option>
          </select>

          <select
            value={scopeTeam}
            onChange={(e) => setScopeTeam(e.target.value)}
            aria-label="Export team filter"
            className="min-h-[38px] rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold"
          >
            <option value="all">All Teams</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          <select
            value={scopeProgram}
            onChange={(e) => setScopeProgram(e.target.value)}
            aria-label="Export program filter"
            className="min-h-[38px] rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold"
          >
            <option value="all">All Programs</option>
            {programs
              .filter(
                (p) => scopeCategory === "all" || p.categoryId === scopeCategory,
              )
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {formatProgramNumber(p.code)} · {p.name}
                </option>
              ))}
          </select>
        </div>
      </LiquidGlassPanel>

      {/* 3 Melad Export Kits */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3 items-start">
        {/* Kit 1: Pre-Event & Identity Kit */}
        <LiquidGlassPanel className="rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2.5 border-b border-[var(--color-line)] pb-3">
            <GlassIcon icon={Users} tone="sky" size="sm" />
            <div>
              <h3 className="text-sm font-bold text-[var(--color-sky-950)]">
                1. Pre-Event &amp; Identity Kit
              </h3>
              <p className="text-[11px] text-[var(--color-ink-soft)]">
                Chest badges, team rosters, and class registers
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <ExportButton
              icon={FileText}
              label="Chest & Program Cards PDF"
              hint={`${scopedStudents.length} participant badges`}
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
            />

            <ExportButton
              icon={FileText}
              label="Team Zone & Class Roster PDF"
              hint={
                scopeTeam === "all"
                  ? "All teams grouped by zone & class"
                  : `Scoped to ${teamsMap.get(scopeTeam)?.name || "selected team"}`
              }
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
                      scopeTeam,
                      activeFestival,
                    ),
                  "Team Zone & Class Roster PDF",
                )
              }
            />

            <ExportButton
              icon={FileText}
              label="Chest List (Category Wise) PDF"
              hint="Official chest number index by zone/category"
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
            />

            <ExportButton
              icon={FileText}
              label="Chest List (Class Wise) PDF"
              hint="Classroom distribution & verification list"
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
            />

            <ExportButton
              icon={FileText}
              label="Student Participation Summary PDF"
              hint="Every participant with enrolled item codes"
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
                  "Student Participation Summary PDF",
                )
              }
            />

            <ExportButton
              icon={FileSpreadsheet}
              label="Students Roster Excel (.xlsx)"
              hint={`${scopedStudents.length} filtered students`}
              disabled={scopedStudents.length === 0}
              onClick={handleFullStudentsExcel}
            />

            <div className="grid grid-cols-2 gap-2 pt-1">
              <ExportButton
                icon={FileText}
                label="Boys PDF"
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
              />
              <ExportButton
                icon={FileSpreadsheet}
                label="Boys Excel"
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
              />
              {!isPrathibothsava && (
                <>
                  <ExportButton
                    icon={FileText}
                    label="Girls PDF"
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
                  />
                  <ExportButton
                    icon={FileSpreadsheet}
                    label="Girls Excel"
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
                  />
                </>
              )}
            </div>
          </div>
        </LiquidGlassPanel>

        {/* Kit 2: Stage, Green Room & Judging Kit */}
        <LiquidGlassPanel className="rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2.5 border-b border-[var(--color-line)] pb-3">
            <GlassIcon icon={CheckSquare} tone="emerald" size="sm" />
            <div>
              <h3 className="text-sm font-bold text-[var(--color-sky-950)]">
                2. Stage, Green Room &amp; Judging Kit
              </h3>
              <p className="text-[11px] text-[var(--color-ink-soft)]">
                Blind sheets, call slips, and stage desk registers
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <ExportButton
              icon={EyeOff}
              label="4-Up Blind Judge Slips PDF (2×2 Cut)"
              hint="Hides student & team names; shows blind codes A/B/C"
              highlight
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
            />

            <ExportButton
              icon={FileText}
              label="4-Up Standard Judge Slips PDF"
              hint="Includes chest numbers & contestant labels"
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
                  "4-Up Standard Judge Sheets PDF",
                )
              }
            />

            <ExportButton
              icon={ClipboardList}
              label="Master Call List PDF"
              hint={`${scopedPrograms.length} programs · stage desk sheet`}
              disabled={scopedPrograms.length === 0}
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
            />

            <ExportButton
              icon={FileText}
              label="Green Room Sign Sheets PDF"
              hint="Signature & reporting verification sheets"
              disabled={scopedPrograms.length === 0}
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
            />

            <ExportButton
              icon={FileText}
              label={
                selectedCallSheetProgram
                  ? `Call Sheet: ${formatProgramNumber(selectedCallSheetProgram.code) || selectedCallSheetProgram.name}`
                  : "Single-Program Call Sheet PDF"
              }
              hint={
                scopeProgram === "all"
                  ? "Filter a specific program above to target it"
                  : "Attendance call sheet for selected program"
              }
              disabled={!selectedCallSheetProgram}
              onClick={() =>
                runSafeExport(() => {
                  const targetRegs = scopedRegistrations.filter(
                    (r) => r.programId === selectedCallSheetProgram.id,
                  );
                  return exportProgramCallSheetPdf(
                    selectedCallSheetProgram,
                    targetRegs,
                    teamsMap,
                    settings,
                  );
                }, "Program Call Sheet PDF")
              }
            />

            <ExportButton
              icon={FileText}
              label="Program Participation Register PDF"
              hint="Item-wise roster grouped by category"
              disabled={scopedPrograms.length === 0}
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
            />

            <ExportButton
              icon={FileText}
              label="Stage Schedule & Time Slips PDF"
              hint={`${schedules.length} scheduled stage slots`}
              disabled={schedules.length === 0}
              onClick={() =>
                runSafeExport(
                  () => exportStageSlipsPdf(schedules, settings, activeFestival),
                  "Stage Schedule PDF",
                )
              }
            />
          </div>
        </LiquidGlassPanel>

        {/* Kit 3: Results, Leaderboard & Certificates Kit */}
        <LiquidGlassPanel className="rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2.5 border-b border-[var(--color-line)] pb-3">
            <GlassIcon icon={Award} tone="amber" size="sm" />
            <div>
              <h3 className="text-sm font-bold text-[var(--color-sky-950)]">
                3. Results &amp; Certificates Kit
              </h3>
              <p className="text-[11px] text-[var(--color-ink-soft)]">
                Official A4 scorebooks, prize lists, and wave certificates
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <ExportButton
              icon={Award}
              label={
                pdfProgress
                  ? "Building Certificates PDF..."
                  : `Bulk Certificates PDF (${allWinnerEntries.length})`
              }
              hint="Up to 40 QR-verified certificates per batch"
              highlight
              disabled={pdfProgress || allWinnerEntries.length === 0}
              onClick={handleBulkCertificatesPdf}
            />

            <ExportButton
              icon={FileArchive}
              label={
                zipProgress
                  ? "Packaging PNG ZIP..."
                  : `Certificates PNG ZIP (${allWinnerEntries.length})`
              }
              hint="Individual PNGs bundled in ZIP"
              disabled={zipProgress || allWinnerEntries.length === 0}
              onClick={handleBulkCertificatesZip}
            />

            <ExportButton
              icon={FileText}
              label="Official Results Summary PDF"
              hint={`${scopedResults.length} published programs + standings`}
              disabled={scopedResults.length === 0}
              onClick={() =>
                runSafeExport(
                  () =>
                    exportResultsSummaryPdf(
                      scopedResults,
                      leaderboard,
                      settings,
                    ),
                  "Official Results Summary PDF",
                )
              }
            />

            <ExportButton
              icon={FileText}
              label="Team-Wise Results PDF"
              hint="Points & placements grouped per house"
              disabled={teams.length === 0 || scopedResults.length === 0}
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
            />

            <ExportButton
              icon={Trophy}
              label="Category & Top Scorers PDF"
              hint="Includes Star & Pen standings"
              disabled={topScorers.length === 0}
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
                        scopeMode: settings?.awardScopeMode || "all",
                        selectedZones:
                          Array.isArray(settings?.awardSelectedZones) &&
                          settings.awardSelectedZones.length > 0
                            ? settings.awardSelectedZones
                            : zonesList,
                        availableZones: zonesList,
                      },
                    ),
                  "Category & Top Scorers PDF",
                )
              }
            />

            <ExportButton
              icon={FileText}
              label="Prize Ceremony Register PDF"
              hint="Stage trophy handover announcement book"
              disabled={scopedResults.length === 0}
              onClick={() =>
                runSafeExport(
                  () =>
                    exportPrizeDistributionRegisterPdf(scopedResults, settings),
                  "Prize Ceremony Register PDF",
                )
              }
            />

            <ExportButton
              icon={FileText}
              label="Student Prize Tally PDF"
              hint="Multi-win consolidated trophy list"
              disabled={scopedResults.length === 0}
              onClick={() =>
                runSafeExport(
                  () =>
                    exportStudentPrizeDistributionPdf(
                      scopedResults,
                      teamsMap,
                      settings,
                    ),
                  "Student Prize Tally PDF",
                )
              }
            />

            <ExportButton
              icon={FileText}
              label="Participants Without Major Prizes PDF"
              hint="Consolation / participation certificate list"
              disabled={scopedStudents.length === 0}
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
            />

            <ExportButton
              icon={FileSpreadsheet}
              label="Published Results Excel (.xlsx)"
              hint={`${allWinnerEntries.length} winner rows`}
              disabled={allWinnerEntries.length === 0}
              onClick={handleFullResultsExcel}
            />
          </div>
        </LiquidGlassPanel>
      </div>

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

      <TeamStandingsPosterModal
        open={showStandingsPoster}
        settings={settings}
        leaderboard={leaderboard}
        publishedCount={publishedResults.length}
        posterTheme={posterTheme}
        onToggleTheme={() =>
          setPosterTheme((t) => (t === "light" ? "dark" : "light"))
        }
        runSafeExport={runSafeExport}
        onClose={() => setShowStandingsPoster(false)}
      />

      <ChampionPosterModal
        open={showChampionPoster}
        settings={settings}
        starAndPen={starAndPen}
        topScorers={topScorers}
        posterTheme={posterTheme}
        onToggleTheme={() =>
          setPosterTheme((t) => (t === "light" ? "dark" : "light"))
        }
        runSafeExport={runSafeExport}
        onClose={() => setShowChampionPoster(false)}
      />
    </div>
  );
}
