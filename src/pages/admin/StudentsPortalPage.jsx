import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, IdCard, ListOrdered, Pencil, Plus, Search, Trash2, Upload, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import * as XLSX from "xlsx";
import { LiquidGlassPanel } from "../../components/LiquidGlass.jsx";
import { useAuth } from "../../lib/authContext.jsx";
import {
  autoAlignStudentsChestNumbers,
  bulkCreateStudents,
  computeAlignedChestNumber,
  deleteStudent,
  getCategorySeriesBase,
  getDefaultSettings,
  listCollectionOnce,
  saveStudent,
  sortCategoriesZoneFirst,
  subscribePublicCollection,
  subscribeSettings,
} from "../../lib/festivalService.js";
import {
  FESTIVAL_DOMAIN,
  FESTIVAL_HOST,
  exportChestCardsPdf,
  exportChestNumberRosterPdf,
  exportRowsToExcel,
  exportStudentParticipationSummaryPdf,
} from "../../lib/festivalExports.js";

const EMPTY_STUDENT = {
  id: "",
  name: "",
  chestNo: "",
  teamId: "",
  categoryId: "",
  className: "",
  gender: "Boys",
};

export default function StudentsPortalPage() {
  const { activeFestival } = useAuth();
  const [settings, setSettings] = useState(() =>
    getDefaultSettings(activeFestival),
  );
  const [teams, setTeams] = useState([]);
  const [categories, setCategories] = useState([]);
  const [students, setStudents] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [form, setForm] = useState(EMPTY_STUDENT);
  const [editing, setEditing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [teamFilter, setTeamFilter] = useState("all");
  const [catFilter, setCatFilter] = useState("all");
  const [showIdCards, setShowIdCards] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [aligning, setAligning] = useState(false);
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
    if (!showIdCards) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setShowIdCards(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showIdCards]);

  useEffect(() => {
    setSettings(getDefaultSettings(activeFestival));
    setTeams([]);
    setCategories([]);
    setStudents([]);
    setPrograms([]);
    setRegistrations([]);
    setForm(EMPTY_STUDENT);
    setEditing(false);
    setTeamFilter("all");
    setCatFilter("all");
    setStatusMsg("");
    setErrorMsg("");

    const u1 = subscribeSettings(activeFestival, setSettings);
    const u2 = subscribePublicCollection(activeFestival, "teams", setTeams, 50);
    const u3 = subscribePublicCollection(
      activeFestival,
      "categories",
      (rows) => setCategories(sortCategoriesZoneFirst(rows)),
      50,
    );
    const u4 = subscribePublicCollection(
      activeFestival,
      "programs",
      setPrograms,
      250,
    );
    loadStudents();
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, [activeFestival, loadStudents]);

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

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((s) => {
      if (teamFilter !== "all" && s.teamId !== teamFilter) return false;
      if (catFilter !== "all" && s.categoryId !== catFilter) return false;
      if (!q) return true;
      return (
        s.name?.toLowerCase().includes(q) ||
        s.chestNo?.toLowerCase().includes(q) ||
        s.className?.toLowerCase().includes(q)
      );
    });
  }, [students, teamFilter, catFilter, searchQuery]);

  const selectedSeriesBase = useMemo(() => {
    const cid = form.categoryId || categories[0]?.id;
    return cid ? getCategorySeriesBase(cid, categories) : 100;
  }, [form.categoryId, categories]);

  const generateNextChestNo = () => {
    const targetCategoryId = form.categoryId || categories[0]?.id || "";
    const suggested = computeAlignedChestNumber({
      categoryId: targetCategoryId,
      students,
      categories,
      excludeStudentId: editing ? form.id : "",
    });
    setForm((prev) => ({
      ...prev,
      categoryId: prev.categoryId || targetCategoryId,
      chestNo: suggested,
    }));
  };

  const handleAlignAllChestNos = async () => {
    if (students.length === 0 || aligning) return;
    setStatusMsg("");
    setErrorMsg("");
    setAligning(true);
    try {
      const updatedCount = await autoAlignStudentsChestNumbers(
        activeFestival,
        students,
        categories,
      );
      setStatusMsg(
        updatedCount > 0
          ? `Aligned ${updatedCount} chest numbers (Category First -> Class-wise -> Entry order).`
          : "All chest numbers are already aligned (Category First -> Class-wise -> Entry order).",
      );
      await loadStudents();
    } catch (err) {
      setErrorMsg(err?.message || "Failed to align chest numbers.");
    } finally {
      setAligning(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatusMsg("");
    setErrorMsg("");
    try {
      await saveStudent(activeFestival, form.id, form, !editing);
      setForm(EMPTY_STUDENT);
      setEditing(false);
      setStatusMsg("Student record saved.");
      await loadStudents();
    } catch (err) {
      setErrorMsg(err?.message || "Could not save student record.");
    }
  };

  const handleDelete = async (id) => {
    setErrorMsg("");
    setStatusMsg("");
    try {
      await deleteStudent(activeFestival, id);
      setStatusMsg("Student record deleted.");
      await loadStudents();
    } catch (err) {
      setErrorMsg(err?.message || "Failed to delete student record.");
    }
  };

  const handleImportExcel = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg("");
    setStatusMsg("");
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet);

      const defaultTeamId = teams[0]?.id || "";
      const defaultCatId = categories[0]?.id || "";

      const mapped = rows
        .map((r, idx) => {
          const teamMatch = teams.find(
            (t) =>
              t.name.toLowerCase() === String(r.Team || r.team || "").toLowerCase() ||
              t.code.toLowerCase() === String(r.Team || r.team || "").toLowerCase(),
          );
          const catMatch = categories.find(
            (c) =>
              c.name.toLowerCase() === String(r.Category || r.category || "").toLowerCase() ||
              c.code.toLowerCase() === String(r.Category || r.category || "").toLowerCase(),
          );
          return {
            name: String(r.Name || r.name || "").trim(),
            chestNo: String(r.ChestNo || r.chestNo || 200 + idx).trim(),
            teamId: teamMatch?.id || defaultTeamId,
            categoryId: catMatch?.id || defaultCatId,
            className: String(r.Class || r.className || "").trim(),
            gender: ["Boys", "Girls", "Other"].includes(r.Gender || r.gender)
              ? r.Gender || r.gender
              : "Boys",
          };
        })
        .filter((r) => r.name && r.teamId && r.categoryId);

      if (mapped.length > 0) {
        const count = await bulkCreateStudents(activeFestival, mapped);
        setStatusMsg(`Imported ${count} students successfully.`);
        await loadStudents();
      } else {
        setStatusMsg("No valid rows found. Include Name, ChestNo, Team, Category columns.");
      }
    } catch (err) {
      setErrorMsg(err?.message || "Could not parse or import Excel/CSV file.");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
            Students &amp; Chest Numbers
          </h2>
          <p className="text-xs text-[var(--color-ink-soft)]">
            Manage participant roster, Excel bulk imports, and printable QR ID cards.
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
            className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-input px-3.5 py-2 text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Import Excel/CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-input px-3.5 py-2 text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export Roster</span>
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
            className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-input px-3.5 py-2 text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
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
            className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-input px-3.5 py-2 text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Chest List (Cat) PDF</span>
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
            className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-input px-3.5 py-2 text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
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
            className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-input px-3.5 py-2 text-xs font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Student Summary PDF</span>
          </button>
          <button
            type="button"
            disabled={students.length === 0 || aligning}
            onClick={handleAlignAllChestNos}
            className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-input px-3.5 py-2 text-xs font-semibold text-[var(--color-sky-700)] hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <ListOrdered className="h-3.5 w-3.5" />
            <span>{aligning ? "Aligning..." : "Align All Chest Nos"}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowIdCards(true)}
            className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-pill-active px-4 py-2 text-xs font-semibold hover:brightness-105 whitespace-nowrap shrink-0"
          >
            <IdCard className="h-3.5 w-3.5" />
            <span>Preview ID Cards ({filteredStudents.length})</span>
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Form */}
        <LiquidGlassPanel
          as="form"
          onSubmit={handleSubmit}
          className="lg:col-span-4 rounded-3xl p-5 space-y-4 self-start"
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
              className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-[var(--color-ink-soft)]">
                Chest No · <span className="font-mono">{selectedSeriesBase}s · Category/Entry</span>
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
              placeholder="e.g. 101"
              className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm font-mono tabular-nums"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                House / Team
              </label>
              <select
                required
                value={form.teamId}
                onChange={(e) => setForm({ ...form, teamId: e.target.value })}
                className="mt-1 w-full rounded-xl liquid-glass-input px-2.5 py-2 text-xs font-medium"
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
                Category
              </label>
              <select
                required
                value={form.categoryId}
                onChange={(e) =>
                  setForm({ ...form, categoryId: e.target.value })
                }
                className="mt-1 w-full rounded-xl liquid-glass-input px-2.5 py-2 text-xs font-medium"
              >
                <option value="">Select Category</option>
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
                Class
              </label>
              <input
                value={form.className}
                onChange={(e) =>
                  setForm({ ...form, className: e.target.value })
                }
                placeholder="Class 5"
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Gender
              </label>
              <select
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value })}
                className="mt-1 w-full rounded-xl liquid-glass-input px-2.5 py-2 text-xs font-medium"
              >
                <option value="Boys">Boys</option>
                <option value="Girls">Girls</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl liquid-glass-pill-active px-4 py-2.5 text-xs font-semibold hover:brightness-105 whitespace-nowrap shrink-0"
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
                className="rounded-xl liquid-glass-input px-3 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            )}
          </div>
        </LiquidGlassPanel>

        {/* Table */}
        <LiquidGlassPanel className="lg:col-span-8 rounded-3xl overflow-hidden self-start">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-line)] px-5 py-3.5">
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-ink-soft)]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name or chest no..."
                className="w-full rounded-xl liquid-glass-input py-1.5 pl-8 pr-3 text-xs"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={teamFilter}
                onChange={(e) => setTeamFilter(e.target.value)}
                className="rounded-xl liquid-glass-input px-2.5 py-1.5 text-xs"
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
                className="rounded-xl liquid-glass-input px-2.5 py-1.5 text-xs"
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
                {filteredStudents.map((s) => (
                  <tr key={s.id}>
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
                      {s.className || s.gender}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setForm(s);
                            setEditing(true);
                          }}
                          aria-label={`Edit ${s.name}`}
                          className="rounded-lg p-1.5 text-[var(--color-ink-soft)] hover:bg-[var(--color-surface)]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(s.id)}
                          aria-label={`Delete ${s.name}`}
                          className="rounded-lg p-1.5 text-[var(--color-rose-700)] hover:bg-[var(--color-rose-100)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredStudents.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-8 text-center text-xs text-[var(--color-ink-soft)]"
                    >
                      No students found. Register students or import an Excel/CSV sheet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </LiquidGlassPanel>
      </div>

      {/* Printable QR ID Cards Modal */}
      {showIdCards && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowIdCards(false);
          }}
          className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/55 backdrop-blur-sm p-4 sm:p-8"
        >
          <div className="mx-auto max-w-5xl rounded-3xl border border-sky-200 bg-white p-4 sm:p-6 text-[#0F355E] shadow-2xl">
            <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 mb-6">
              <div className="min-w-0">
                <h3 className="text-base sm:text-lg font-bold">
                  Printable Participant ID Cards ({filteredStudents.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Use browser Print (Ctrl/Cmd + P) to print or save as PDF.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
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
                  className="rounded-xl bg-[#0284C7] px-4 py-2 text-xs font-semibold text-white"
                >
                  Download PDF
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700"
                >
                  Print View
                </button>
                <button
                  type="button"
                  onClick={() => setShowIdCards(false)}
                  aria-label="Close ID cards"
                  className="rounded-xl border border-slate-200 p-2 text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
              {filteredStudents.map((s) => {
                const team = teamsMap.get(s.teamId);
                const cat = catsMap.get(s.categoryId);
                return (
                  <div
                    key={s.id}
                    className="break-inside-avoid rounded-xl border border-slate-300 p-4 flex flex-col justify-between bg-white"
                  >
                    <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-2.5">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          {settings.instituteName}
                        </p>
                        <p className="text-xs font-bold text-[#075985]">
                          {settings.festivalTitle}
                        </p>
                      </div>
                      <span
                        className="rounded px-2 py-0.5 font-mono text-xs font-bold text-white"
                        style={{ backgroundColor: team?.color || "#0284C7" }}
                      >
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
                          {s.className || s.gender}
                        </p>
                      </div>
                      <QRCodeSVG
                        value={`${FESTIVAL_DOMAIN}/results?q=${encodeURIComponent(s.chestNo || s.name)}`}
                        size={56}
                      />
                    </div>

                    <p className="border-t border-slate-100 pt-1.5 text-[10px] text-slate-400">
                      Official Pass · {settings.academicYear} · {FESTIVAL_HOST}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
