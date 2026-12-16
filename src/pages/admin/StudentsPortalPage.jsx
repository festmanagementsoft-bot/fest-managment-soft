import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  IdCard,
  ListOrdered,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import * as XLSX from "xlsx";
import AdminPageGuide from "../../components/AdminPageGuide.jsx";
import IdCardsPreviewModal from "../../components/IdCardsPreviewModal.jsx";
import { LiquidGlassPanel } from "../../components/LiquidGlass.jsx";
import {
  ActionFeedbackBanner,
  ConfirmModal,
  EmptyState,
} from "../../components/UiPrimitives.jsx";
import { useAuth } from "../../lib/authContext.jsx";
import {
  CLASS_OPTIONS,
  autoAlignStudentsChestNumbers,
  bulkCreateStudents,
  computeAlignedChestNumber,
  deleteStudent,
  getCategorySeriesBase,
  getDefaultSettings,
  listCollectionOnce,
  reorderStudentInGroup,
  resolveFestivalZones,
  saveStudent,
  sortCategoriesZoneFirst,
  sortStudentsZoneClassOrder,
  subscribePublicCollection,
  subscribeSettings,
} from "../../lib/festivalService.js";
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
  const { activeFestival } = useAuth();
  const isPrathibothsava = activeFestival === "prathibothsava";
  const [settings, setSettings] = useState(() =>
    getDefaultSettings(activeFestival),
  );
  const [teams, setTeams] = useState([]);
  const [rawCategories, setRawCategories] = useState([]);
  const [students, setStudents] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [form, setForm] = useState(EMPTY_STUDENT);
  const [editing, setEditing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [teamFilter, setTeamFilter] = useState("all");
  const [catFilter, setCatFilter] = useState("all");
  const [exportTeamId, setExportTeamId] = useState("all");
  const [showIdCards, setShowIdCards] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [aligning, setAligning] = useState(false);
  const [reorderingId, setReorderingId] = useState("");
  const [pendingImport, setPendingImport] = useState(null);
  const [importing, setImporting] = useState(false);
  const [confirmState, setConfirmState] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const fileInputRef = useRef(null);

  const loadStudents = useCallback(async () => {
    try {
      const [rows, regRows] = await Promise.all([
        listCollectionOnce(activeFestival, "students", [], 500),
        listCollectionOnce(activeFestival, "registrations", [], 500),
      ]);
      rows.sort((a, b) =>
        String(a.chestNo || "").localeCompare(String(b.chestNo || ""), undefined, {
          numeric: true,
        }),
      );
      setStudents(rows);
      setRegistrations(regRows);
    } catch (err) {
      setErrorMsg(err?.message || "Failed to load student records.");
    }
  }, [activeFestival]);

  useEffect(() => {
    setSettings(getDefaultSettings(activeFestival));
    setTeams([]);
    setRawCategories([]);
    setStudents([]);
    setPrograms([]);
    setRegistrations([]);
    setForm(EMPTY_STUDENT);
    setEditing(false);
    setTeamFilter("all");
    setCatFilter("all");
    setPendingImport(null);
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
    loadStudents();
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, [activeFestival, loadStudents]);

  const zonesList = useMemo(() => resolveFestivalZones(settings), [settings]);

  const categories = useMemo(
    () => sortCategoriesZoneFirst(rawCategories, zonesList),
    [rawCategories, zonesList],
  );

  const seriesSummary = useMemo(
    () => zonesList.map((z, i) => `${z}: ${(i + 1) * 100}s`).join(" · "),
    [zonesList],
  );

  const seriesSummaryCompact = useMemo(
    () => zonesList.map((z, i) => `${z} (${(i + 1) * 100}s)`).join(", "),
    [zonesList],
  );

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

  const orderedStudents = useMemo(
    () => sortStudentsZoneClassOrder(students, categories, zonesList),
    [students, categories, zonesList],
  );

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orderedStudents.filter((s) => {
      if (teamFilter !== "all" && s.teamId !== teamFilter) return false;
      if (catFilter !== "all" && s.categoryId !== catFilter) return false;
      if (!q) return true;
      return (
        s.name?.toLowerCase().includes(q) ||
        s.chestNo?.toLowerCase().includes(q) ||
        s.className?.toLowerCase().includes(q)
      );
    });
  }, [orderedStudents, teamFilter, catFilter, searchQuery]);

  const groupIndexLookup = useMemo(() => {
    const groups = new Map();
    orderedStudents.forEach((s) => {
      const key = `${s.categoryId || ""}__${String(s.className || "").trim().toLowerCase()}`;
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

  const generateNextChestNo = () => {
    const targetCategoryId = form.categoryId || categories[0]?.id || "";
    const suggested = computeAlignedChestNumber({
      categoryId: targetCategoryId,
      students,
      categories,
      excludeStudentId: editing ? form.id : "",
      zonesList,
    });
    setForm((prev) => ({
      ...prev,
      categoryId: prev.categoryId || targetCategoryId,
      chestNo: suggested,
    }));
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
        await loadStudents();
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
      const payload =
        isPrathibothsava && form.gender === "Girls"
          ? { ...form, gender: "Boys" }
          : form;
      await saveStudent(activeFestival, form.id, payload, !editing);
      setForm(EMPTY_STUDENT);
      setEditing(false);
      setStatusMsg("Student record saved.");
      await loadStudents();
    } catch (err) {
      setErrorMsg(err?.message || "Could not save student record.");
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
        setStatusMsg(`Deleted student "${confirmState.name}".`);
        await loadStudents();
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
            ? `Aligned ${updatedCount} chest numbers (${seriesSummary}, class-wise).`
            : "All chest numbers are already aligned by Zone & Class.",
        );
        await loadStudents();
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
      let skipped = 0;

      rows.forEach((r, idx) => {
        const cleanName = String(r.Name || r.name || "").trim();
        const teamMatch = teams.find(
          (t) =>
            t.name.toLowerCase() === String(r.Team || r.team || "").toLowerCase() ||
            (t.code && t.code.toLowerCase() === String(r.Team || r.team || "").toLowerCase()),
        );
        const catMatch = categories.find(
          (c) =>
            c.name.toLowerCase() === String(r.Category || r.category || "").toLowerCase() ||
            (c.code && c.code.toLowerCase() === String(r.Category || r.category || "").toLowerCase()),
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
        mapped.push({
          name: cleanName,
          chestNo: String(r.ChestNo || r.chestNo || 101 + idx).trim(),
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
      await loadStudents();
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
    }));
    exportRowsToExcel(rows, "Students_Roster.xlsx", "Students");
  };

  const hasFilters = Boolean(searchQuery || teamFilter !== "all" || catFilter !== "all");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
            Students &amp; Chest Numbers
          </h2>
          <p className="text-xs text-[var(--color-ink-soft)]">
            Add students (Class 1–12), preview Excel/CSV imports safely, align Zone chest numbers, and print B&amp;W rosters.
          </p>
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
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3.5 py-2 min-h-[40px] text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Import Excel/CSV</span>
          </button>
          <button
            type="button"
            disabled={students.length === 0 || aligning}
            onClick={() =>
              setConfirmState({
                type: "alignAll",
                title: "Align All Chest Numbers by Zone & Class?",
                message: `This renumbers all students sequentially inside ${seriesSummaryCompact} ordered by Class 1–12. Already-aligned numbers remain unchanged.`,
                confirmLabel: "Align Chest Numbers",
                variant: "primary",
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3.5 py-2 min-h-[40px] text-xs font-semibold text-[var(--color-sky-700)] hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <ListOrdered className="h-3.5 w-3.5" />
            <span>{aligning ? "Aligning..." : "Align All Chest Nos"}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowIdCards(true)}
            className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-pill-active px-4 py-2 min-h-[40px] text-xs font-semibold hover:brightness-105 whitespace-nowrap shrink-0"
          >
            <IdCard className="h-3.5 w-3.5" />
            <span>Preview Chest Cards ({filteredStudents.length})</span>
          </button>
        </div>
      </div>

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
                  {pendingImport.rows.length > 100
                    ? " · First 100 rows will be saved per batch"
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
                    : `Confirm Import (${Math.min(100, pendingImport.rows.length)})`}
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

      {/* Tier 2: Roster, Team Zone-Class & Gender PDF/Excel Exports */}
      <LiquidGlassPanel className="rounded-xl px-4 py-3 space-y-2.5">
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
              <span>Export Roster Excel</span>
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

      <AdminPageGuide
        stepLabel="Step 2 · Students & Chest Numbers"
        summary={`Every participant needs a student record (Class 1 – Class 12) and Zone-aligned chest number (${seriesSummaryCompact}).`}
        tips={[
          "Select Class 1–12 and tap Auto-assign or Align All Chest Nos to assign Zone chest numbers sequentially.",
          "Use the Up / Down arrows on any row to reorder students inside the same Zone & Class if there is a misalignment.",
          isPrathibothsava
            ? "Print monochrome black-and-white Team Zone & Class PDFs (1 PDF per team) and Boys Program lists."
            : "Print monochrome black-and-white Team Zone & Class PDFs (1 PDF per team) and separate Boys / Girls Program lists.",
        ]}
        nextTo="/admin/programs"
        nextLabel="3. Programs & Entries"
      />

      <ActionFeedbackBanner
        status={statusMsg}
        error={errorMsg}
        onDismissStatus={() => setStatusMsg("")}
        onDismissError={() => setErrorMsg("")}
        onRetry={loadStudents}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Form */}
        <LiquidGlassPanel
          as="form"
          onSubmit={handleSubmit}
          className="lg:col-span-4 rounded-2xl p-5 space-y-4 self-start"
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
              <button
                type="button"
                onClick={generateNextChestNo}
                className="text-[11px] font-semibold text-[var(--color-sky-700)] hover:underline whitespace-nowrap shrink-0"
              >
                Auto-assign
              </button>
            </div>
            <input
              required
              value={form.chestNo}
              onChange={(e) => setForm({ ...form, chestNo: e.target.value })}
              placeholder={`e.g. ${selectedSeriesBase + 1}`}
              className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-sm font-mono tabular-nums"
            />
            <p className="mt-1 text-[10px] text-[var(--color-ink-soft)]">
              {seriesSummary}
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
                onChange={(e) =>
                  setForm({ ...form, categoryId: e.target.value })
                }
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
                value={isPrathibothsava && form.gender === "Girls" ? "Boys" : form.gender}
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
                  setForm(EMPTY_STUDENT);
                  setEditing(false);
                }}
                className="rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            )}
          </div>
        </LiquidGlassPanel>

        {/* Table */}
        <LiquidGlassPanel className="lg:col-span-8 rounded-2xl overflow-hidden self-start">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-line)] px-5 py-3.5">
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-ink-soft)]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name or chest no..."
                className="w-full rounded-lg liquid-glass-input py-1.5 pl-8 pr-3 min-h-[36px] text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={teamFilter}
                onChange={(e) => setTeamFilter(e.target.value)}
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
                className="rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[36px] text-xs"
              >
                <option value="all">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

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
                  ? "Try clearing your search or category filter."
                  : "Register students using the form on the left or import an Excel/CSV sheet."
              }
              actionLabel={hasFilters ? "Clear Filters" : ""}
              onAction={
                hasFilters
                  ? () => {
                      setSearchQuery("");
                      setTeamFilter("all");
                      setCatFilter("all");
                    }
                  : undefined
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--color-line)] text-xs text-[var(--color-ink-soft)]">
                  <tr>
                    <th className="px-4 py-2.5">Chest No</th>
                    <th className="px-4 py-2.5">Name</th>
                    <th className="px-4 py-2.5">Team</th>
                    <th className="px-4 py-2.5">Category</th>
                    <th className="px-4 py-2.5">Class</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-line)]">
                  {filteredStudents.map((s) => {
                    const pos = groupIndexLookup.get(s.id) || {
                      canUp: false,
                      canDown: false,
                    };
                    return (
                      <tr
                        key={s.id}
                        className="hover:bg-[var(--color-surface-muted)]/60 transition-colors"
                      >
                        <td className="px-4 py-2.5 font-mono text-xs font-bold tabular-nums">
                          {s.chestNo}
                        </td>
                        <td className="px-4 py-2.5 font-medium">{s.name}</td>
                        <td className="px-4 py-2.5 text-xs text-[var(--color-ink-soft)]">
                          {teamsMap.get(s.teamId)?.name || "—"}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-[var(--color-ink-soft)]">
                          {catsMap.get(s.categoryId)?.name || "—"}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-[var(--color-ink-soft)]">
                          {s.className || "Class 1"} · {s.gender}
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
                                  message: `Chest No ${s.chestNo} will be permanently deleted from this festival edition.`,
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
