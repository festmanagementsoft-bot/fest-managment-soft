import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  IdCard,
  ListOrdered,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import * as XLSX from "xlsx";
import IdCardsPreviewModal from "../../components/IdCardsPreviewModal.jsx";
import { LiquidGlassPanel } from "../../components/LiquidGlass.jsx";
import {
  ActionFeedbackBanner,
  ConfirmModal,
  EmptyState,
} from "../../components/UiPrimitives.jsx";
import { useAdminFestivalData } from "../../lib/adminDataContext.jsx";
import {
  CLASS_OPTIONS,
  autoAlignStudentsChestNumbers,
  bulkCreateStudents,
  bulkDeleteStudents,
  bulkUpdateStudentsGroup,
  computeAlignedChestNumber,
  deleteStudent,
  formatProgramNumber,
  getCategorySeriesBase,
  reorderStudentInGroup,
  resolveChestNumberOnZoneChange,
  saveStudent,
  sortStudentsZoneClassOrder,
  syncAllStudentReferencesAcrossFestival,
} from "../../lib/festivalService.js";
import {
  buildStudentParticipationIndex,
  computeStudentRegisteredPrograms,
  parseBulkStudentsPaste,
} from "../../lib/meladAdminAnalytics.ts";
import {
  exportChestCardsPdf,
  exportChestNumberRosterPdf,
  exportGenderParticipationExcel,
  exportGenderParticipationPdf,
  exportRowsToExcel,
  exportStudentParticipationSummaryPdf,
  exportTeamZoneClassRosterPdf,
} from "../../lib/festivalExports.js";

const EMPTY_STUDENT = {
  id: "",
  name: "",
  chestNo: "",
  teamId: "",
  categoryId: "",
  className: "Class 1",
  gender: "Boys",
};

export default function StudentsPortalPage() {
  const {
    activeFestival,
    settings,
    teams,
    categories,
    students,
    programs,
    registrations,
    zonesList,
    teamsMap,
    catsMap,
    programsMap,
    refresh,
  } = useAdminFestivalData();

  const [searchParams] = useSearchParams();
  const isPrathibothsava = activeFestival === "prathibothsava";
  const [form, setForm] = useState(EMPTY_STUDENT);
  const [editing, setEditing] = useState(false);
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get("q") || "");
  const [teamFilter, setTeamFilter] = useState(() => searchParams.get("teamId") || "all");
  const [catFilter, setCatFilter] = useState(() => searchParams.get("categoryId") || "all");
  const [classFilter, setClassFilter] = useState("all");
  const [genderFilter, setGenderFilter] = useState("all");
  const [exportTeamId, setExportTeamId] = useState("all");
  const [exportsOpen, setExportsOpen] = useState(false);
  const [showIdCards, setShowIdCards] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [aligning, setAligning] = useState(false);
  const [reorderingId, setReorderingId] = useState("");
  const [pendingImport, setPendingImport] = useState(null);
  const [importing, setImporting] = useState(false);
  const [confirmState, setConfirmState] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [batchTeamId, setBatchTeamId] = useState("");
  const [batchCategoryId, setBatchCategoryId] = useState("");
  const [batchBusy, setBatchBusy] = useState(false);
  const [syncingRefs, setSyncingRefs] = useState(false);
  const fileInputRef = useRef(null);

  // Quick Paste Enroll modal state
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteTeamId, setPasteTeamId] = useState("");
  const [pasteCategoryId, setPasteCategoryId] = useState("");
  const [pasteClass, setPasteClass] = useState("Class 1");
  const [pasteGender, setPasteGender] = useState("Boys");
  const [pasteText, setPasteText] = useState("");
  const [pasteBusy, setPasteBusy] = useState(false);
  const [zoneAutoHint, setZoneAutoHint] = useState("");
  const [programsModalStudent, setProgramsModalStudent] = useState(null);

  useEffect(() => {
    const q = searchParams.get("q");
    const tid = searchParams.get("teamId");
    const cid = searchParams.get("categoryId");
    if (q !== null) setSearchQuery(q);
    if (tid) setTeamFilter(tid);
    if (cid) setCatFilter(cid);
  }, [searchParams]);

  useEffect(() => {
    setForm(EMPTY_STUDENT);
    setEditing(false);
    setZoneAutoHint("");
    setProgramsModalStudent(null);
    setSearchQuery(searchParams.get("q") || "");
    setTeamFilter(searchParams.get("teamId") || "all");
    setCatFilter(searchParams.get("categoryId") || "all");
    setClassFilter("all");
    setGenderFilter("all");
    setExportTeamId("all");
    setExportsOpen(false);
    setShowIdCards(false);
    setPendingImport(null);
    setConfirmState(null);
    setPasteOpen(false);
    setPasteTeamId("");
    setPasteCategoryId("");
    setPasteClass("Class 1");
    setPasteGender(activeFestival === "prathibothsava" ? "Boys" : "Boys");
    setPasteText("");
    setSelectedIds([]);
    setBatchTeamId("");
    setBatchCategoryId("");
    setStatusMsg("");
    setErrorMsg("");
  }, [activeFestival, searchParams]);

  // Automatically initialize default Team, Zone & sequential Chest No for fast registration
  useEffect(() => {
    if (editing || categories.length === 0) return;
    setForm((prev) => {
      const nextTeamId = prev.teamId || teams[0]?.id || "";
      const nextCategoryId = prev.categoryId || categories[0]?.id || "";
      const needsChest = !prev.chestNo.trim() && Boolean(nextCategoryId);
      if (
        nextTeamId === prev.teamId &&
        nextCategoryId === prev.categoryId &&
        !needsChest
      ) {
        return prev;
      }
      const resolved = needsChest
        ? resolveChestNumberOnZoneChange({
            nextCategoryId,
            previousCategoryId: prev.categoryId,
            currentChestNo: prev.chestNo,
            studentId: "",
            students,
            categories,
            zonesList,
          })
        : { chestNo: prev.chestNo };
      return {
        ...prev,
        teamId: nextTeamId,
        categoryId: nextCategoryId,
        chestNo: resolved.chestNo || prev.chestNo,
      };
    });
  }, [editing, teams, categories, students, zonesList]);

  const seriesSummary = useMemo(
    () => zonesList.map((z, i) => `${z}: ${(i + 1) * 100}s`).join(" · "),
    [zonesList],
  );

  const seriesSummaryCompact = useMemo(
    () => zonesList.map((z, i) => `${z} (${(i + 1) * 100}s)`).join(", "),
    [zonesList],
  );

  const orderedStudents = useMemo(
    () => sortStudentsZoneClassOrder(students, categories, zonesList),
    [students, categories, zonesList],
  );

  const participationIndex = useMemo(
    () => buildStudentParticipationIndex(registrations, programs),
    [registrations, programs],
  );

  const genderBreakdown = useMemo(() => {
    let boys = 0;
    let girls = 0;
    students.forEach((s) => {
      if (s.gender === "Girls") girls += 1;
      else boys += 1;
    });
    return { boys, girls };
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orderedStudents.filter((s) => {
      if (teamFilter !== "all" && s.teamId !== teamFilter) return false;
      if (catFilter !== "all" && s.categoryId !== catFilter) return false;
      if (classFilter !== "all" && (s.className || "Class 1") !== classFilter) {
        return false;
      }
      if (genderFilter !== "all" && (s.gender || "Boys") !== genderFilter) {
        return false;
      }
      if (!q) return true;
      return (
        s.name?.toLowerCase().includes(q) ||
        s.chestNo?.toLowerCase().includes(q) ||
        s.className?.toLowerCase().includes(q)
      );
    });
  }, [
    orderedStudents,
    teamFilter,
    catFilter,
    classFilter,
    genderFilter,
    searchQuery,
  ]);

  const groupIndexLookup = useMemo(() => {
    const groups = new Map();
    orderedStudents.forEach((s) => {
      const key = `${s.categoryId || ""}__${String(s.className || "")
        .trim()
        .toLowerCase()}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(s.id);
    });
    const info = new Map();
    groups.forEach((ids) => {
      ids.forEach((id, idx) => {
        info.set(id, { canUp: idx > 0, canDown: idx < ids.length - 1 });
      });
    });
    return info;
  }, [orderedStudents]);

  const selectedSeriesBase = useMemo(() => {
    const cid = form.categoryId || categories[0]?.id;
    return cid ? getCategorySeriesBase(cid, categories, zonesList) : 100;
  }, [form.categoryId, categories, zonesList]);

  const resolvedPasteTeamId = pasteTeamId || teams[0]?.id || "";
  const resolvedPasteCategoryId = pasteCategoryId || categories[0]?.id || "";

  const parsedPastePreview = useMemo(() => {
    if (!pasteOpen || !pasteText.trim()) {
      return { rows: [], duplicates: [] };
    }
    const seriesBase = resolvedPasteCategoryId
      ? getCategorySeriesBase(resolvedPasteCategoryId, categories, zonesList)
      : 100;
    return parseBulkStudentsPaste(pasteText, {
      defaultTeamId: resolvedPasteTeamId,
      defaultCategoryId: resolvedPasteCategoryId,
      defaultClassName: pasteClass,
      defaultGender: isPrathibothsava ? "Boys" : pasteGender,
      isPrathibothsava,
      existingStudents: students,
      startingChestNo: seriesBase + 1,
    });
  }, [
    pasteOpen,
    pasteText,
    resolvedPasteTeamId,
    resolvedPasteCategoryId,
    pasteClass,
    pasteGender,
    isPrathibothsava,
    students,
    categories,
    zonesList,
  ]);

  const handleZoneCategoryChange = (nextCategoryId) => {
    if (!nextCategoryId) {
      setZoneAutoHint("");
      setForm((prev) => ({ ...prev, categoryId: "" }));
      return;
    }
    const resolution = resolveChestNumberOnZoneChange({
      nextCategoryId,
      previousCategoryId: form.categoryId,
      currentChestNo: form.chestNo,
      studentId: editing ? form.id : "",
      students,
      categories,
      zonesList,
    });
    const zoneLabel = catsMap.get(nextCategoryId)?.name || "selected zone";
    setForm((prev) => ({
      ...prev,
      categoryId: nextCategoryId,
      chestNo: resolution.chestNo,
    }));
    setZoneAutoHint(
      resolution.changed
        ? `Zone changed → Chest No auto-assigned to ${resolution.chestNo} (${zoneLabel})`
        : "",
    );
  };

  const handleReorderStudent = async (studentId, direction) => {
    if (reorderingId) return;
    setStatusMsg("");
    setErrorMsg("");
    setReorderingId(studentId);
    try {
      const moved = await reorderStudentInGroup(
        activeFestival,
        students,
        categories,
        studentId,
        direction,
        zonesList,
      );
      if (moved) {
        setStatusMsg(`Student moved ${direction} within the same Zone & Class.`);
      }
    } catch (err) {
      setErrorMsg(err?.message || "Failed to reorder student.");
    } finally {
      setReorderingId("");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatusMsg("");
    setErrorMsg("");
    try {
      const resolvedChest = form.chestNo.trim()
        ? form.chestNo.trim()
        : resolveChestNumberOnZoneChange({
            nextCategoryId: form.categoryId,
            previousCategoryId: "",
            currentChestNo: "",
            studentId: editing ? form.id : "",
            students,
            categories,
            zonesList,
          }).chestNo;
      const payload = {
        ...form,
        chestNo: resolvedChest,
        gender:
          isPrathibothsava && form.gender === "Girls" ? "Boys" : form.gender,
      };
      const savedId = await saveStudent(
        activeFestival,
        form.id,
        payload,
        !editing,
      );
      setZoneAutoHint("");
      if (editing) {
        setForm({
          ...EMPTY_STUDENT,
          teamId: teams[0]?.id || "",
          categoryId: categories[0]?.id || "",
        });
        setEditing(false);
        setStatusMsg("Student updated (and synced to program entries).");
      } else {
        const nextPool = [
          ...students,
          { id: savedId || "new_stu", categoryId: payload.categoryId, chestNo: resolvedChest },
        ];
        const nextChest = payload.categoryId
          ? computeAlignedChestNumber({
              categoryId: payload.categoryId,
              students: nextPool,
              categories,
              zonesList,
            })
          : "";
        setForm({
          ...EMPTY_STUDENT,
          teamId: payload.teamId,
          categoryId: payload.categoryId,
          className: payload.className,
          gender: payload.gender,
          chestNo: nextChest,
        });
        setStatusMsg("Student record saved.");
      }
    } catch (err) {
      setErrorMsg(err?.message || "Could not save student record.");
    }
  };

  const handleConfirmQuickPaste = async (e) => {
    e.preventDefault();
    if (
      pasteBusy ||
      !resolvedPasteTeamId ||
      !resolvedPasteCategoryId ||
      parsedPastePreview.rows.length === 0
    ) {
      return;
    }
    setPasteBusy(true);
    setErrorMsg("");
    setStatusMsg("");
    try {
      const savedCount = await bulkCreateStudents(
        activeFestival,
        parsedPastePreview.rows,
      );
      setStatusMsg(
        `Enrolled ${savedCount} students cleanly into ${
          teamsMap.get(resolvedPasteTeamId)?.name || "team"
        } (${catsMap.get(resolvedPasteCategoryId)?.name || "Zone"}).`,
      );
      setPasteText("");
      setPasteOpen(false);
    } catch (err) {
      setErrorMsg(err?.message || "Failed to enroll pasted students.");
    } finally {
      setPasteBusy(false);
    }
  };

  const runConfirmedAction = async () => {
    if (!confirmState) return;
    setConfirmBusy(true);
    setStatusMsg("");
    setErrorMsg("");
    try {
      if (confirmState.type === "deleteStudent") {
        await deleteStudent(activeFestival, confirmState.id);
        if (editing && form.id === confirmState.id) {
          setForm(EMPTY_STUDENT);
          setEditing(false);
        }
        setStatusMsg(
          `Deleted student "${confirmState.name}" and cleaned linked entries.`,
        );
      } else if (confirmState.type === "bulkDelete") {
        const count = await bulkDeleteStudents(activeFestival, confirmState.ids || []);
        setSelectedIds([]);
        if (editing && (confirmState.ids || []).includes(form.id)) {
          setForm(EMPTY_STUDENT);
          setEditing(false);
        }
        setStatusMsg(
          `Deleted ${count} selected student${count === 1 ? "" : "s"} and cleaned linked registrations & draft marks.`,
        );
      } else if (confirmState.type === "alignAll") {
        setAligning(true);
        const updatedCount = await autoAlignStudentsChestNumbers(
          activeFestival,
          students,
          categories,
          zonesList,
        );
        setStatusMsg(
          updatedCount > 0
            ? `Aligned ${updatedCount} chest numbers (${seriesSummary}, class-wise) and synced registrations.`
            : "All chest numbers are already aligned by Zone & Class.",
        );
      }
      setConfirmState(null);
    } catch (err) {
      setErrorMsg(err?.message || "Action failed.");
      setConfirmState(null);
    } finally {
      setAligning(false);
      setConfirmBusy(false);
    }
  };

  const handleBatchUpdateGroup = async () => {
    if (batchBusy || selectedIds.length === 0 || (!batchTeamId && !batchCategoryId)) {
      return;
    }
    setBatchBusy(true);
    setStatusMsg("");
    setErrorMsg("");
    try {
      const updated = await bulkUpdateStudentsGroup(activeFestival, selectedIds, {
        teamId: batchTeamId,
        categoryId: batchCategoryId,
      });
      setSelectedIds([]);
      const hadZoneChange = Boolean(batchCategoryId);
      setBatchTeamId("");
      setBatchCategoryId("");
      setStatusMsg(
        hadZoneChange
          ? `Moved ${updated} student${updated === 1 ? "" : "s"} to new Zone, auto-assigned Chest Nos, and synced entries.`
          : `Updated Team for ${updated} student${updated === 1 ? "" : "s"}.`,
      );
    } catch (err) {
      setErrorMsg(err?.message || "Failed to batch update selected students.");
    } finally {
      setBatchBusy(false);
    }
  };

  const handleSyncReferences = async () => {
    if (syncingRefs) return;
    setSyncingRefs(true);
    setStatusMsg("");
    setErrorMsg("");
    try {
      const stats = await syncAllStudentReferencesAcrossFestival(activeFestival);
      setStatusMsg(
        `Synced ${stats.updatedRegistrations} registration${
          stats.updatedRegistrations === 1 ? "" : "s"
        } and ${stats.updatedResults} result${
          stats.updatedResults === 1 ? "" : "s"
        } across this edition.`,
      );
    } catch (err) {
      setErrorMsg(err?.message || "Failed to sync references.");
    } finally {
      setSyncingRefs(false);
    }
  };

  const handleImportExcel = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg("");
    setStatusMsg("");
    setPendingImport(null);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet);

      const defaultTeamId = teams[0]?.id || "";
      const defaultCatId = categories[0]?.id || "";

      const mapped = [];
      const workingPool = [...students];
      let skipped = 0;

      rows.forEach((r, idx) => {
        const cleanName = String(r.Name || r.name || "").trim();
        const teamMatch = teams.find(
          (t) =>
            t.name.toLowerCase() ===
              String(r.Team || r.team || "").toLowerCase() ||
            (t.code &&
              t.code.toLowerCase() ===
                String(r.Team || r.team || "").toLowerCase()),
        );
        const catMatch = categories.find(
          (c) =>
            c.name.toLowerCase() ===
              String(r.Category || r.category || "").toLowerCase() ||
            (c.code &&
              c.code.toLowerCase() ===
                String(r.Category || r.category || "").toLowerCase()),
        );
        const targetTeamId = teamMatch?.id || defaultTeamId;
        const targetCatId = catMatch?.id || defaultCatId;
        if (!cleanName || !targetTeamId || !targetCatId) {
          skipped += 1;
          return;
        }
        const rawClass = String(r.Class || r.className || "").trim();
        const numMatch = rawClass.match(/\d+/);
        const classNum = numMatch
          ? Math.max(1, Math.min(12, parseInt(numMatch[0], 10)))
          : 1;
        const rawGender = r.Gender || r.gender;
        const cleanGender = isPrathibothsava
          ? rawGender === "Other"
            ? "Other"
            : "Boys"
          : ["Boys", "Girls", "Other"].includes(rawGender)
            ? rawGender
            : "Boys";
        const rawChest = String(r.ChestNo || r.chestNo || "").trim();
        const resolvedChest =
          rawChest ||
          computeAlignedChestNumber({
            categoryId: targetCatId,
            students: workingPool,
            categories,
            zonesList,
          });
        workingPool.push({
          id: `imp_${idx}`,
          categoryId: targetCatId,
          chestNo: resolvedChest,
        });
        mapped.push({
          name: cleanName,
          chestNo: resolvedChest,
          teamId: targetTeamId,
          categoryId: targetCatId,
          className: `Class ${classNum}`,
          gender: cleanGender,
          sortOrder: idx + 1,
        });
      });

      if (mapped.length === 0) {
        setErrorMsg(
          "No valid rows found in spreadsheet. Include Name, ChestNo, Team, and Category columns (and ensure teams/categories exist first).",
        );
      } else {
        setPendingImport({
          fileName: file.name,
          rows: mapped,
          skipped,
        });
      }
    } catch (err) {
      setErrorMsg(err?.message || "Could not parse Excel/CSV file.");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingImport || pendingImport.rows.length === 0 || importing) return;
    setImporting(true);
    setErrorMsg("");
    setStatusMsg("");
    try {
      const count = await bulkCreateStudents(activeFestival, pendingImport.rows);
      setStatusMsg(`Imported ${count} students from ${pendingImport.fileName}.`);
      setPendingImport(null);
    } catch (err) {
      setErrorMsg(err?.message || "Failed to import students.");
    } finally {
      setImporting(false);
    }
  };

  const handleExportExcel = () => {
    const rows = filteredStudents.map((s) => ({
      ChestNo: s.chestNo,
      Name: s.name,
      Team: teamsMap.get(s.teamId)?.name || s.teamId,
      Category: catsMap.get(s.categoryId)?.name || s.categoryId,
      Class: s.className || "",
      Gender: s.gender,
      Programs: participationIndex.get(s.id)?.totalCount || 0,
    }));
    exportRowsToExcel(rows, "Students_Roster.xlsx", "Students");
  };

  const hasFilters = Boolean(
    searchQuery ||
      teamFilter !== "all" ||
      catFilter !== "all" ||
      classFilter !== "all" ||
      genderFilter !== "all",
  );

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
          Students &amp; Chest Numbers
        </h2>
        <p className="text-xs text-[var(--color-ink-soft)]">
          Enroll participants, batch-paste lists, align Zone &amp; Class chest numbers ({seriesSummaryCompact}), and print ID cards.
        </p>
      </div>

      {/* Compact Action + KPI Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs">
          <span className="font-mono font-bold text-sm tabular-nums text-[var(--color-sky-950)]">
            {students.length} Students
          </span>
          <span className="text-[var(--color-ink-soft)] font-mono tabular-nums">
            Boys: {genderBreakdown.boys}
            {!isPrathibothsava ? ` · Girls: ${genderBreakdown.girls}` : ""} ·{" "}
            {zonesList.length} Zones
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleImportExcel}
            className="hidden"
          />
          <button
            type="button"
            disabled={teams.length === 0 || categories.length === 0}
            onClick={() => {
              setPasteTeamId((prev) => prev || teams[0]?.id || "");
              setPasteCategoryId((prev) => prev || categories[0]?.id || "");
              setPasteOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3.5 py-2 min-h-[38px] text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <ClipboardPaste className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
            <span>Quick Paste Enroll</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3.5 py-2 min-h-[38px] text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Import Excel</span>
          </button>
          <button
            type="button"
            disabled={students.length === 0 || syncingRefs}
            onClick={handleSyncReferences}
            className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3.5 py-2 min-h-[38px] text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[var(--color-sky-700)] ${syncingRefs ? "animate-spin" : ""}`} />
            <span>{syncingRefs ? "Syncing..." : "Sync Entries & Results"}</span>
          </button>
          <button
            type="button"
            disabled={students.length === 0 || aligning}
            onClick={() =>
              setConfirmState({
                type: "alignAll",
                title: "Align All Chest Numbers by Zone & Class?",
                message: `This renumbers all students sequentially inside ${seriesSummaryCompact} ordered by Class 1–12 and syncs linked registrations.`,
                confirmLabel: "Align Chest Numbers",
                variant: "primary",
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3.5 py-2 min-h-[38px] text-xs font-semibold text-[var(--color-sky-700)] hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <ListOrdered className="h-3.5 w-3.5" />
            <span>{aligning ? "Aligning..." : "Align Chest Nos"}</span>
          </button>
          <button
            type="button"
            onClick={() => setExportsOpen((prev) => !prev)}
            aria-expanded={exportsOpen}
            className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3.5 py-2 min-h-[38px] text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print &amp; Exports</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${
                exportsOpen ? "rotate-180" : ""
              }`}
            />
          </button>
          <button
            type="button"
            onClick={() => setShowIdCards(true)}
            className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-pill-active px-4 py-2 min-h-[38px] text-xs font-semibold hover:brightness-105 whitespace-nowrap shrink-0"
          >
            <IdCard className="h-3.5 w-3.5" />
            <span>Chest Cards ({filteredStudents.length})</span>
          </button>
        </div>
      </div>

      {/* Collapsible Print & Roster Exports Drawer */}
      {exportsOpen && (
        <LiquidGlassPanel className="animate-surface-in rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <span className="text-xs font-semibold text-[var(--color-ink-soft)]">
              Monochrome Print PDFs &amp; Excel Exports
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 min-h-[34px] text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Roster Excel</span>
              </button>
              <button
                type="button"
                disabled={filteredStudents.length === 0}
                onClick={() =>
                  exportChestCardsPdf(
                    filteredStudents,
                    teamsMap,
                    catsMap,
                    settings,
                    registrations,
                    programsMap,
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 min-h-[34px] text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Chest Cards PDF</span>
              </button>
              <button
                type="button"
                disabled={filteredStudents.length === 0}
                onClick={() =>
                  exportChestNumberRosterPdf(
                    filteredStudents,
                    teamsMap,
                    catsMap,
                    settings,
                    "category",
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 min-h-[34px] text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Chest List (Zone) PDF</span>
              </button>
              <button
                type="button"
                disabled={filteredStudents.length === 0}
                onClick={() =>
                  exportChestNumberRosterPdf(
                    filteredStudents,
                    teamsMap,
                    catsMap,
                    settings,
                    "class",
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 min-h-[34px] text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Chest List (Class) PDF</span>
              </button>
              <button
                type="button"
                disabled={filteredStudents.length === 0}
                onClick={() =>
                  exportStudentParticipationSummaryPdf(
                    filteredStudents,
                    registrations,
                    programsMap,
                    teamsMap,
                    catsMap,
                    settings,
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 min-h-[34px] text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Student Summary PDF</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-line)] pt-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                value={exportTeamId}
                onChange={(e) => setExportTeamId(e.target.value)}
                aria-label="Choose team for Zone-Class Roster PDF"
                className="rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[34px] text-xs font-semibold"
              >
                <option value="all">All Teams (1 PDF Each)</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={orderedStudents.length === 0 || teams.length === 0}
                onClick={() =>
                  exportTeamZoneClassRosterPdf(
                    orderedStudents,
                    categories,
                    teams,
                    registrations,
                    programsMap,
                    settings,
                    exportTeamId,
                    activeFestival,
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 min-h-[34px] text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Team Zone &amp; Class PDF</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={orderedStudents.length === 0}
                onClick={() =>
                  exportGenderParticipationPdf(
                    "Boys",
                    orderedStudents,
                    registrations,
                    programsMap,
                    teamsMap,
                    catsMap,
                    settings,
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 min-h-[34px] text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Boys Programs PDF</span>
              </button>
              <button
                type="button"
                disabled={orderedStudents.length === 0}
                onClick={() =>
                  exportGenderParticipationExcel(
                    "Boys",
                    orderedStudents,
                    registrations,
                    programsMap,
                    teamsMap,
                    catsMap,
                    settings,
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 min-h-[34px] text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Boys Excel</span>
              </button>
              {!isPrathibothsava && (
                <>
                  <button
                    type="button"
                    disabled={orderedStudents.length === 0}
                    onClick={() =>
                      exportGenderParticipationPdf(
                        "Girls",
                        orderedStudents,
                        registrations,
                        programsMap,
                        teamsMap,
                        catsMap,
                        settings,
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 min-h-[34px] text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Girls Programs PDF</span>
                  </button>
                  <button
                    type="button"
                    disabled={orderedStudents.length === 0}
                    onClick={() =>
                      exportGenderParticipationExcel(
                        "Girls",
                        orderedStudents,
                        registrations,
                        programsMap,
                        teamsMap,
                        catsMap,
                        settings,
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3 py-1.5 min-h-[34px] text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Girls Excel</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </LiquidGlassPanel>
      )}

      {/* Excel/CSV Safe Import Preview Drawer */}
      {pendingImport && (
        <LiquidGlassPanel className="animate-surface-in rounded-2xl p-5 space-y-4 border-sky-400/50">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-line)] pb-3">
            <div className="flex items-center gap-2.5">
              <FileSpreadsheet className="h-4.5 w-4.5 text-[var(--color-sky-700)]" />
              <div>
                <h3 className="text-sm font-bold text-[var(--color-sky-950)]">
                  Import Preview · {pendingImport.fileName}
                </h3>
                <p className="text-xs text-[var(--color-ink-soft)]">
                  Ready to import{" "}
                  <strong className="font-mono text-[var(--color-ink)]">
                    {pendingImport.rows.length}
                  </strong>{" "}
                  students
                  {pendingImport.skipped > 0
                    ? ` · ${pendingImport.skipped} row(s) skipped due to missing Name/Team/Category`
                    : ""}
                  .
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={importing}
                onClick={() => setPendingImport(null)}
                className="rounded-lg liquid-glass-input px-3 py-1.5 min-h-[36px] text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={importing}
                onClick={handleConfirmImport}
                className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-pill-active px-4 py-1.5 min-h-[36px] text-xs font-semibold hover:brightness-105 disabled:opacity-60"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>
                  {importing
                    ? "Importing..."
                    : `Confirm Import (${pendingImport.rows.length})`}
                </span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--color-line)] text-[var(--color-ink-soft)]">
                <tr>
                  <th className="px-3 py-2">Chest No</th>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Team</th>
                  <th className="px-3 py-2">Zone</th>
                  <th className="px-3 py-2">Class &amp; Wing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-line)]">
                {pendingImport.rows.slice(0, 5).map((r, i) => (
                  <tr key={i}>
                    <td className="px-3 py-2 font-mono font-bold tabular-nums">
                      {r.chestNo}
                    </td>
                    <td className="px-3 py-2 font-medium">{r.name}</td>
                    <td className="px-3 py-2 text-[var(--color-ink-soft)]">
                      {teamsMap.get(r.teamId)?.name || r.teamId}
                    </td>
                    <td className="px-3 py-2 text-[var(--color-ink-soft)]">
                      {catsMap.get(r.categoryId)?.name || r.categoryId}
                    </td>
                    <td className="px-3 py-2 text-[var(--color-ink-soft)]">
                      {r.className} · {r.gender}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {pendingImport.rows.length > 5 && (
              <p className="mt-2 px-3 text-[11px] text-[var(--color-ink-soft)]">
                + {pendingImport.rows.length - 5} more rows ready to import.
              </p>
            )}
          </div>
        </LiquidGlassPanel>
      )}

      <ActionFeedbackBanner
        status={statusMsg}
        error={errorMsg}
        onDismissStatus={() => setStatusMsg("")}
        onDismissError={() => setErrorMsg("")}
        onRetry={refresh}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Form */}
        <LiquidGlassPanel
          as="form"
          onSubmit={handleSubmit}
          className="lg:col-span-4 rounded-2xl p-5 space-y-4 self-start lg:sticky lg:top-20"
        >
          <h3 className="text-sm font-bold">
            {editing ? "Edit Student" : "Register Student"}
          </h3>

          <div>
            <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
              Student Name
            </label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Full Name"
              className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-sm"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-[var(--color-ink-soft)]">
                Chest No · <span className="font-mono">{selectedSeriesBase}s Series</span>
              </label>
              <span className="text-[10px] font-mono text-[var(--color-sky-700)]">
                Auto by Zone
              </span>
            </div>
            <input
              required
              value={form.chestNo}
              onChange={(e) => {
                setZoneAutoHint("");
                setForm({ ...form, chestNo: e.target.value });
              }}
              placeholder={`e.g. ${selectedSeriesBase + 1}`}
              className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-sm font-mono tabular-nums"
            />
            <p className="mt-1 text-[10px] text-[var(--color-ink-soft)]">
              {zoneAutoHint ? (
                <span className="font-semibold text-[var(--color-sky-700)]">
                  {zoneAutoHint}
                </span>
              ) : (
                seriesSummary
              )}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Team
              </label>
              <select
                required
                value={form.teamId}
                onChange={(e) => setForm({ ...form, teamId: e.target.value })}
                className="mt-1 w-full rounded-lg liquid-glass-input px-2.5 py-2 min-h-[40px] text-xs font-medium"
              >
                <option value="">Select Team</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Zone / Category
              </label>
              <select
                required
                value={form.categoryId}
                onChange={(e) => handleZoneCategoryChange(e.target.value)}
                className="mt-1 w-full rounded-lg liquid-glass-input px-2.5 py-2 min-h-[40px] text-xs font-medium"
              >
                <option value="">Select Zone</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Class (1 – 12)
              </label>
              <select
                required
                value={
                  CLASS_OPTIONS.includes(form.className)
                    ? form.className
                    : "Class 1"
                }
                onChange={(e) =>
                  setForm({ ...form, className: e.target.value })
                }
                className="mt-1 w-full rounded-lg liquid-glass-input px-2.5 py-2 min-h-[40px] text-xs font-medium"
              >
                {CLASS_OPTIONS.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Gender
              </label>
              <select
                value={
                  isPrathibothsava && form.gender === "Girls"
                    ? "Boys"
                    : form.gender
                }
                onChange={(e) => setForm({ ...form, gender: e.target.value })}
                className="mt-1 w-full rounded-lg liquid-glass-input px-2.5 py-2 min-h-[40px] text-xs font-medium"
              >
                <option value="Boys">Boys</option>
                {!isPrathibothsava && <option value="Girls">Girls</option>}
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg liquid-glass-pill-active px-4 py-2 min-h-[40px] text-xs font-semibold hover:brightness-105 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>{editing ? "Update Student" : "Add Student"}</span>
            </button>
            {editing && (
              <button
                type="button"
                onClick={() => {
                  setZoneAutoHint("");
                  setForm({
                    ...EMPTY_STUDENT,
                    teamId: teams[0]?.id || "",
                    categoryId: categories[0]?.id || "",
                  });
                  setEditing(false);
                }}
                className="rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            )}
          </div>
        </LiquidGlassPanel>

        {/* Roster Table */}
        <LiquidGlassPanel className="lg:col-span-8 rounded-2xl overflow-hidden self-start">
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--color-line)] px-5 py-3.5">
            <div className="relative w-full sm:w-52">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-ink-soft)]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name or chest no..."
                className="w-full rounded-lg liquid-glass-input py-1.5 pl-8 pr-3 min-h-[36px] text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <select
                value={teamFilter}
                onChange={(e) => setTeamFilter(e.target.value)}
                aria-label="Filter by team"
                className="rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[36px] text-xs"
              >
                <option value="all">All Teams</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <select
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                aria-label="Filter by category"
                className="rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[36px] text-xs"
              >
                <option value="all">All Zones</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                aria-label="Filter by class"
                className="rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[36px] text-xs"
              >
                <option value="all">All Classes</option>
                {CLASS_OPTIONS.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
              {!isPrathibothsava && (
                <select
                  value={genderFilter}
                  onChange={(e) => setGenderFilter(e.target.value)}
                  aria-label="Filter by wing"
                  className="rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[36px] text-xs"
                >
                  <option value="all">All Wings</option>
                  <option value="Boys">Boys</option>
                  <option value="Girls">Girls</option>
                  <option value="Other">Other</option>
                </select>
              )}
            </div>
          </div>

          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--color-line)] bg-[var(--color-sky-700)]/10 px-5 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-[var(--color-sky-900)] tabular-nums">
                  {selectedIds.length} Selected
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="font-semibold text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                >
                  Clear
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={batchTeamId}
                  onChange={(e) => setBatchTeamId(e.target.value)}
                  aria-label="Batch assign team"
                  className="rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[32px] text-xs"
                >
                  <option value="">Change Team (Keep)</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <select
                  value={batchCategoryId}
                  onChange={(e) => setBatchCategoryId(e.target.value)}
                  aria-label="Batch assign zone"
                  className="rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[32px] text-xs"
                >
                  <option value="">Change Zone (Keep)</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={batchBusy || (!batchTeamId && !batchCategoryId)}
                  onClick={handleBatchUpdateGroup}
                  className="rounded-lg liquid-glass-pill-active px-3 py-1.5 min-h-[32px] text-xs font-semibold hover:brightness-105 disabled:opacity-50 whitespace-nowrap"
                >
                  {batchBusy ? "Applying..." : "Apply Group"}
                </button>
                <button
                  type="button"
                  disabled={batchBusy}
                  onClick={() =>
                    setConfirmState({
                      type: "bulkDelete",
                      ids: selectedIds,
                      title: `Delete ${selectedIds.length} Selected Students?`,
                      message: `All ${selectedIds.length} selected students and their linked program entries & draft marks will be permanently removed from this edition.`,
                      confirmLabel: `Delete ${selectedIds.length} Students`,
                      variant: "danger",
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-3 py-1.5 min-h-[32px] text-xs font-semibold text-[var(--color-rose-700)] hover:border-[var(--color-rose-500)] disabled:opacity-50 whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete Selected</span>
                </button>
              </div>
            </div>
          )}

          {filteredStudents.length === 0 ? (
            <EmptyState
              icon={Users}
              title={
                hasFilters
                  ? "No students match your filters"
                  : "No students registered yet"
              }
              description={
                hasFilters
                  ? "Try clearing your search or filters."
                  : "Register students using the form on the left, Quick Paste Enroll, or import an Excel sheet."
              }
              actionLabel={hasFilters ? "Clear Filters" : ""}
              onAction={
                hasFilters
                  ? () => {
                      setSearchQuery("");
                      setTeamFilter("all");
                      setCatFilter("all");
                      setClassFilter("all");
                      setGenderFilter("all");
                    }
                  : undefined
              }
            />
          ) : (
            <div className="overflow-x-auto max-h-[540px]">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--color-line)] text-xs text-[var(--color-ink-soft)]">
                  <tr>
                    <th className="w-10 pl-4 pr-2 py-2.5">
                      <input
                        type="checkbox"
                        aria-label="Select all filtered students"
                        checked={
                          filteredStudents.length > 0 &&
                          filteredStudents.every((s) => selectedIds.includes(s.id))
                        }
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedIds((prev) =>
                              Array.from(
                                new Set([...prev, ...filteredStudents.map((s) => s.id)]),
                              ),
                            );
                          } else {
                            const visibleSet = new Set(filteredStudents.map((s) => s.id));
                            setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
                          }
                        }}
                        className="h-4 w-4 rounded border-[var(--color-line)] accent-[var(--color-sky-700)]"
                      />
                    </th>
                    <th className="px-4 py-2.5">Chest No</th>
                    <th className="px-4 py-2.5">Name</th>
                    <th className="px-4 py-2.5">Team</th>
                    <th className="px-4 py-2.5">Zone</th>
                    <th className="px-4 py-2.5">Class</th>
                    <th className="px-4 py-2.5 text-right">Entries</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-line)]">
                  {filteredStudents.map((s) => {
                    const pos = groupIndexLookup.get(s.id) || {
                      canUp: false,
                      canDown: false,
                    };
                    const loadCount = participationIndex.get(s.id)?.totalCount || 0;
                    const isSelected = selectedIds.includes(s.id);
                    return (
                      <tr
                        key={s.id}
                        className={`transition-colors ${
                          isSelected
                            ? "bg-[var(--color-sky-700)]/[0.08]"
                            : "hover:bg-[var(--color-surface-muted)]/60"
                        }`}
                      >
                        <td className="pl-4 pr-2 py-2.5">
                          <input
                            type="checkbox"
                            aria-label={`Select ${s.name}`}
                            checked={isSelected}
                            onChange={(e) => {
                              setSelectedIds((prev) =>
                                e.target.checked
                                  ? [...prev, s.id]
                                  : prev.filter((id) => id !== s.id),
                              );
                            }}
                            className="h-4 w-4 rounded border-[var(--color-line)] accent-[var(--color-sky-700)]"
                          />
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs font-bold tabular-nums">
                          {s.chestNo}
                        </td>
                        <td className="px-4 py-2.5 font-medium">{s.name}</td>
                        <td className="px-4 py-2.5 text-xs text-[var(--color-ink-soft)]">
                          {s.teamId ? (
                            <Link
                              to={`/admin/teams?teamId=${encodeURIComponent(s.teamId)}`}
                              className="font-medium hover:text-[var(--color-sky-700)] hover:underline"
                            >
                              {teamsMap.get(s.teamId)?.name || "—"}
                            </Link>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-[var(--color-ink-soft)]">
                          {s.categoryId ? (
                            <Link
                              to={`/admin/teams?categoryId=${encodeURIComponent(s.categoryId)}`}
                              className="hover:text-[var(--color-sky-700)] hover:underline"
                            >
                              {catsMap.get(s.categoryId)?.name || "—"}
                            </Link>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-[var(--color-ink-soft)]">
                          {s.className || "Class 1"} · {s.gender}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => setProgramsModalStudent(s)}
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums transition-colors ${
                              loadCount > 0
                                ? "border-[#7c3aed]/25 bg-[#7c3aed]/10 text-[#6d28d9] hover:bg-[#7c3aed]/15"
                                : "border-[var(--color-line)] bg-[var(--color-surface-muted)]/60 text-[var(--color-ink-soft)] hover:text-[var(--color-sky-700)]"
                            }`}
                          >
                            <span>{loadCount} {loadCount === 1 ? "Program" : "Programs"}</span>
                          </button>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <div className="inline-flex items-center gap-0.5">
                            <button
                              type="button"
                              disabled={!pos.canUp || Boolean(reorderingId)}
                              onClick={() => handleReorderStudent(s.id, "up")}
                              title="Move up in same Zone & Class"
                              aria-label={`Move ${s.name} up`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)] disabled:opacity-30"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={!pos.canDown || Boolean(reorderingId)}
                              onClick={() => handleReorderStudent(s.id, "down")}
                              title="Move down in same Zone & Class"
                              aria-label={`Move ${s.name} down`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)] disabled:opacity-30"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setZoneAutoHint("");
                                setForm({
                                  ...EMPTY_STUDENT,
                                  ...s,
                                  className: CLASS_OPTIONS.includes(s.className)
                                    ? s.className
                                    : "Class 1",
                                });
                                setEditing(true);
                              }}
                              aria-label={`Edit ${s.name}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmState({
                                  type: "deleteStudent",
                                  id: s.id,
                                  name: s.name,
                                  title: `Delete Student "${s.name}"?`,
                                  message: `Chest No ${s.chestNo} and any linked program registrations will be removed from this festival edition.`,
                                  confirmLabel: "Delete Student",
                                  variant: "danger",
                                })
                              }
                              aria-label={`Delete ${s.name}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-rose-700)] hover:bg-[var(--color-rose-100)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </LiquidGlassPanel>
      </div>

      {/* Quick Paste Enroll Modal */}
      {pasteOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Quick Paste Enroll Students"
          onClick={(e) => {
            if (e.target === e.currentTarget && !pasteBusy) setPasteOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto"
        >
          <form
            onSubmit={handleConfirmQuickPaste}
            className="liquid-glass animate-surface-in w-full max-w-2xl rounded-2xl p-6 space-y-4 text-[var(--color-ink)] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--color-line)] pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[var(--color-sky-950)]">
                  Quick Paste Enroll Students
                </h3>
                <p className="mt-0.5 text-xs text-[var(--color-ink-soft)]">
                  Paste student names one per line (or{" "}
                  <span className="font-mono">Name, Class 4, Girls</span> or{" "}
                  <span className="font-mono">Chest | Name | Class | Gender</span>).
                  Chest numbers assign automatically.
                </p>
              </div>
              <button
                type="button"
                disabled={pasteBusy}
                onClick={() => setPasteOpen(false)}
                aria-label="Close Quick Paste modal"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                  Team
                </label>
                <select
                  required
                  value={resolvedPasteTeamId}
                  onChange={(e) => setPasteTeamId(e.target.value)}
                  className="mt-1 w-full rounded-lg liquid-glass-input px-2.5 py-2 min-h-[38px] text-xs font-semibold"
                >
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                  Zone / Category
                </label>
                <select
                  required
                  value={resolvedPasteCategoryId}
                  onChange={(e) => setPasteCategoryId(e.target.value)}
                  className="mt-1 w-full rounded-lg liquid-glass-input px-2.5 py-2 min-h-[38px] text-xs font-semibold"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                  Default Class
                </label>
                <select
                  value={pasteClass}
                  onChange={(e) => setPasteClass(e.target.value)}
                  className="mt-1 w-full rounded-lg liquid-glass-input px-2.5 py-2 min-h-[38px] text-xs font-semibold"
                >
                  {CLASS_OPTIONS.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                  Default Wing
                </label>
                <select
                  value={isPrathibothsava ? "Boys" : pasteGender}
                  onChange={(e) => setPasteGender(e.target.value)}
                  className="mt-1 w-full rounded-lg liquid-glass-input px-2.5 py-2 min-h-[38px] text-xs font-semibold"
                >
                  <option value="Boys">Boys</option>
                  {!isPrathibothsava && <option value="Girls">Girls</option>}
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="quick-paste-students-textarea"
                className="block text-xs font-semibold text-[var(--color-ink-soft)]"
              >
                Student List (1 per line)
              </label>
              <textarea
                id="quick-paste-students-textarea"
                rows={6}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={"Muhammed Ali\nFathima Z, Class 4, Girls\n205 | Rashid K | Class 5 | Boys"}
                className="mt-1 w-full rounded-xl liquid-glass-input p-3 font-mono text-xs leading-relaxed"
              />
            </div>

            {pasteText.trim() && (
              <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-surface-muted)]/40 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[var(--color-sky-900)]">
                    Preview: {parsedPastePreview.rows.length} ready to enroll
                  </span>
                  {parsedPastePreview.duplicates.length > 0 && (
                    <span className="font-mono text-[11px] text-amber-600">
                      Skipped duplicates: {parsedPastePreview.duplicates.join(", ")}
                    </span>
                  )}
                </div>

                {parsedPastePreview.rows.length > 0 && (
                  <div className="max-h-36 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[var(--color-line)] text-[var(--color-ink-soft)]">
                        <tr>
                          <th className="py-1.5 pr-3">Chest No</th>
                          <th className="py-1.5 pr-3">Name</th>
                          <th className="py-1.5 pr-3">Class</th>
                          <th className="py-1.5">Wing</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--color-line)]">
                        {parsedPastePreview.rows.slice(0, 8).map((r, i) => (
                          <tr key={i}>
                            <td className="py-1 pr-3 font-mono font-bold tabular-nums">
                              {r.chestNo}
                            </td>
                            <td className="py-1 pr-3 font-medium">{r.name}</td>
                            <td className="py-1 pr-3">{r.className}</td>
                            <td className="py-1">{r.gender}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {parsedPastePreview.rows.length > 8 && (
                      <p className="mt-1 text-[11px] text-[var(--color-ink-soft)]">
                        + {parsedPastePreview.rows.length - 8} more students
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={pasteBusy}
                onClick={() => setPasteOpen(false)}
                className="rounded-lg liquid-glass-input px-4 py-2 min-h-[38px] text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={pasteBusy || parsedPastePreview.rows.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-pill-active px-4 py-2 min-h-[38px] text-xs font-semibold hover:brightness-105 disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>
                  {pasteBusy
                    ? "Enrolling..."
                    : `Enroll ${parsedPastePreview.rows.length} Student${
                        parsedPastePreview.rows.length === 1 ? "" : "s"
                      }`}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {programsModalStudent && (() => {
        const studentPrograms = computeStudentRegisteredPrograms(
          programsModalStudent.id,
          registrations,
          programs,
        );
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Programs for ${programsModalStudent.name}`}
            onClick={(e) => {
              if (e.target === e.currentTarget) setProgramsModalStudent(null);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto"
          >
            <div className="liquid-glass animate-surface-in w-full max-w-xl rounded-2xl p-6 space-y-4 text-[var(--color-ink)] shadow-2xl">
              <div className="flex items-start justify-between gap-3 border-b border-[var(--color-line)] pb-3">
                <div>
                  <h3 className="font-display text-lg font-bold text-[var(--color-sky-950)]">
                    {programsModalStudent.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--color-ink-soft)]">
                    Chest <span className="font-mono font-semibold text-[#7c3aed]">{programsModalStudent.chestNo}</span> ·{" "}
                    {teamsMap.get(programsModalStudent.teamId)?.name || "Team"} ·{" "}
                    {catsMap.get(programsModalStudent.categoryId)?.name || "Zone"} ·{" "}
                    {programsModalStudent.className || "Class 1"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setProgramsModalStudent(null)}
                  aria-label="Close registered programs dialog"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {studentPrograms.length === 0 ? (
                <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-surface-muted)]/40 p-5 text-center space-y-2">
                  <p className="text-xs font-semibold text-[var(--color-ink)]">
                    No programs registered yet for {programsModalStudent.name}.
                  </p>
                  <Link
                    to={`/admin/programs?view=participants&teamId=${encodeURIComponent(programsModalStudent.teamId || "")}`}
                    onClick={() => setProgramsModalStudent(null)}
                    className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-pill-active px-3.5 py-2 text-xs font-semibold"
                  >
                    <span>Assign in Participants Workflow</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-[var(--color-line)] max-h-80 overflow-y-auto rounded-xl border border-[var(--color-line)]">
                  {studentPrograms.map((item) => (
                    <div
                      key={item.registrationId}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs hover:bg-[var(--color-surface-muted)]/40"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[var(--color-ink)] flex items-center gap-1.5">
                          <span className="font-mono text-[#7c3aed] tabular-nums">
                            {formatProgramNumber(item.programCode)}
                          </span>
                          <span className="truncate">{item.programName}</span>
                        </p>
                        <p className="text-[11px] text-[var(--color-ink-soft)] mt-0.5 capitalize">
                          {item.programType} · {item.stageZone} · Code{" "}
                          <span className="font-mono font-bold text-[var(--color-gold-700)]">
                            {item.codeLetter || "—"}
                          </span>{" "}
                          · {item.greenRoomStatus || "registered"}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Link
                          to={`/admin/programs?view=participants&programId=${encodeURIComponent(item.programId)}&teamId=${encodeURIComponent(programsModalStudent.teamId || "")}`}
                          onClick={() => setProgramsModalStudent(null)}
                          className="rounded-md liquid-glass-input px-2.5 py-1 text-[11px] font-semibold text-[#7c3aed] hover:border-[#7c3aed]"
                        >
                          Participants
                        </Link>
                        <Link
                          to={`/admin/mark-entry?programId=${encodeURIComponent(item.programId)}`}
                          onClick={() => setProgramsModalStudent(null)}
                          className="rounded-md liquid-glass-input px-2.5 py-1 text-[11px] font-semibold hover:border-[#7c3aed]"
                        >
                          Marks
                        </Link>
                        <Link
                          to={`/admin/results?programId=${encodeURIComponent(item.programId)}`}
                          onClick={() => setProgramsModalStudent(null)}
                          className="rounded-md liquid-glass-input px-2.5 py-1 text-[11px] font-semibold hover:border-[#7c3aed]"
                        >
                          Result
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--color-line)]">
                <Link
                  to={`/admin/programs?view=participants&teamId=${encodeURIComponent(programsModalStudent.teamId || "")}`}
                  onClick={() => setProgramsModalStudent(null)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#7c3aed] hover:underline"
                >
                  <span>Open Team Participants Desk</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <button
                  type="button"
                  onClick={() => setProgramsModalStudent(null)}
                  className="rounded-lg liquid-glass-input px-4 py-1.5 min-h-[34px] text-xs font-semibold"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      <IdCardsPreviewModal
        open={showIdCards}
        onClose={() => setShowIdCards(false)}
        students={filteredStudents}
        teamsMap={teamsMap}
        catsMap={catsMap}
        settings={settings}
        registrations={registrations}
        programsMap={programsMap}
      />

      <ConfirmModal
        open={Boolean(confirmState)}
        title={confirmState?.title || ""}
        message={confirmState?.message || ""}
        confirmLabel={confirmState?.confirmLabel || "Confirm"}
        variant={confirmState?.variant || "danger"}
        busy={confirmBusy}
        onCancel={() => setConfirmState(null)}
        onConfirm={runConfirmedAction}
      />
    </div>
  );
}
