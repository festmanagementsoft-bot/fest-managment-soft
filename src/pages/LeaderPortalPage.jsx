import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { useAuth } from "../lib/authContext.jsx";
import {
  FESTIVAL_EDITIONS,
  deleteRegistration,
  saveRegistration,
  saveStudent,
  sortCategoriesZoneFirst,
  subscribeAdminCollection,
  subscribePublicCollection,
  subscribeSettings,
} from "../lib/festivalService.js";
import {
  computeLeaderPortalSummary,
  suggestNextChestNumber,
} from "../lib/portalStudioLogic.ts";

function PortalAuthCard({ user, isAdmin, authReady, roleLoading, signInWithGoogle, title }) {
  return (
    <div className="min-h-screen bg-[#f8fafc] dark:bg-slate-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 shadow-xl text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          {title}
        </h1>
        {!authReady || roleLoading ? (
          <p className="text-xs text-slate-500">Verifying secure committee session...</p>
        ) : !user ? (
          <>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Sign in with an authorized Google coordinator account to manage team participants and registrations securely.
            </p>
            <button
              type="button"
              onClick={signInWithGoogle}
              className="w-full inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-4 py-2 text-xs font-semibold text-white hover:brightness-110"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Sign In with Google</span>
            </button>
          </>
        ) : !isAdmin ? (
          <p className="text-xs text-amber-600 dark:text-amber-400 leading-relaxed">
            Signed in as <strong>{user.email}</strong>, which does not have coordinator access yet. Ask your Super Admin to approve access in Admin Access.
          </p>
        ) : null}
        <div className="pt-2">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Public Festival Hub</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function LeaderPortalPage() {
  const { user, authReady, roleLoading, isAdmin, activeFestival, signInWithGoogle } =
    useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const festivalId = searchParams.get("festival") || activeFestival;
  const requestedTeamId = searchParams.get("teamId") || "";

  const [settings, setSettings] = useState(null);
  const [teams, setTeams] = useState([]);
  const [rawCategories, setRawCategories] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [students, setStudents] = useState([]);
  const [registrations, setRegistrations] = useState([]);

  const [activeTab, setActiveTab] = useState("programs");
  const [programFilter, setProgramFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [openProgramId, setOpenProgramId] = useState("");
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [groupTitle, setGroupTitle] = useState("");
  const [busyAction, setBusyAction] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const [newStudent, setNewStudent] = useState({
    name: "",
    chestNo: "",
    categoryId: "",
    className: "Class 1",
    gender: "Boys",
  });

  useEffect(() => {
    if (!authReady || roleLoading || !user || !isAdmin) return undefined;
    const u1 = subscribeSettings(festivalId, setSettings);
    const u2 = subscribePublicCollection(festivalId, "teams", setTeams, 200);
    const u3 = subscribePublicCollection(festivalId, "categories", setRawCategories, 200);
    const u4 = subscribePublicCollection(festivalId, "programs", setPrograms, 500);
    const u5 = subscribeAdminCollection(festivalId, "students", setStudents, 2000);
    const u6 = subscribeAdminCollection(
      festivalId,
      "registrations",
      setRegistrations,
      2000,
    );
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
      u6();
    };
  }, [festivalId, authReady, roleLoading, user, isAdmin]);

  const categories = useMemo(
    () => sortCategoriesZoneFirst(rawCategories, settings),
    [rawCategories, settings],
  );

  const selectedTeam = useMemo(() => {
    if (teams.length === 0) return null;
    return teams.find((t) => t.id === requestedTeamId) || teams[0];
  }, [teams, requestedTeamId]);

  const summary = useMemo(
    () =>
      computeLeaderPortalSummary({
        teamId: selectedTeam?.id || "",
        programs,
        students,
        registrations,
        categories,
        participationLimits: settings?.participationLimits,
      }),
    [selectedTeam?.id, programs, students, registrations, categories, settings],
  );

  useEffect(() => {
    setNewStudent((prev) => ({
      ...prev,
      chestNo: prev.chestNo || suggestNextChestNumber(summary.teamStudents),
      categoryId: prev.categoryId || categories[0]?.id || "",
    }));
  }, [summary.teamStudents, categories]);

  const visiblePrograms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return summary.programCards.filter((prog) => {
      if (programFilter === "pending" && prog.isCovered) return false;
      if (programFilter === "covered" && !prog.isCovered) return false;
      if (!q) return true;
      return (
        String(prog.name || "").toLowerCase().includes(q) ||
        String(prog.code || "").toLowerCase().includes(q) ||
        prog.numberLabel.toLowerCase().includes(q) ||
        String(prog.categoryName || "").toLowerCase().includes(q)
      );
    });
  }, [summary.programCards, programFilter, searchQuery]);

  if (!authReady || roleLoading || !user || !isAdmin) {
    return (
      <PortalAuthCard
        user={user}
        isAdmin={isAdmin}
        authReady={authReady}
        roleLoading={roleLoading}
        signInWithGoogle={signInWithGoogle}
        title="Team Leader Access Portal"
      />
    );
  }

  const editionLabel = FESTIVAL_EDITIONS[festivalId]?.label || festivalId;

  const handleAssignEntry = async (prog) => {
    if (!selectedTeam || selectedStudentIds.length === 0) return;
    setBusyAction(prog.id);
    setErrorMsg("");
    setStatusMsg("");
    try {
      const pickedStudents = summary.teamStudents.filter((s) =>
        selectedStudentIds.includes(s.id),
      );
      await saveRegistration(
        festivalId,
        {
          program: prog,
          teamId: selectedTeam.id,
          teamName: selectedTeam.name,
          students: pickedStudents,
          entryLabel:
            prog.type === "group" && groupTitle.trim()
              ? groupTitle.trim()
              : pickedStudents.map((s) => s.name).join(", "),
        },
        {
          existingRegistrations: registrations,
          allPrograms: programs,
          categories,
          settings,
        },
      );
      setSelectedStudentIds([]);
      setGroupTitle("");
      setStatusMsg(`Registered entry for ${prog.name}.`);
    } catch (err) {
      setErrorMsg(err?.message || "Could not register entry.");
    } finally {
      setBusyAction("");
    }
  };

  const handleRemoveEntry = async (regId, progName) => {
    setBusyAction(regId);
    setErrorMsg("");
    setStatusMsg("");
    try {
      await deleteRegistration(festivalId, regId);
      setStatusMsg(`Removed registration from ${progName}.`);
    } catch (err) {
      setErrorMsg(err?.message || "Could not remove registration.");
    } finally {
      setBusyAction("");
    }
  };

  const handleAddTeamStudent = async (e) => {
    e.preventDefault();
    if (!selectedTeam || !newStudent.name.trim()) return;
    setBusyAction("addStudent");
    setErrorMsg("");
    setStatusMsg("");
    try {
      await saveStudent(
        festivalId,
        "",
        {
          name: newStudent.name.trim(),
          chestNo: newStudent.chestNo.trim() || summary.stats.nextChestSuggestion,
          teamId: selectedTeam.id,
          categoryId: newStudent.categoryId || categories[0]?.id || "general",
          className: newStudent.className,
          gender: newStudent.gender,
        },
        true,
      );
      setStatusMsg(`Added ${newStudent.name.trim()} to ${selectedTeam.name}.`);
      setNewStudent((prev) => ({
        ...prev,
        name: "",
        chestNo: "",
      }));
    } catch (err) {
      setErrorMsg(err?.message || "Could not save team student.");
    } finally {
      setBusyAction("");
    }
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Focused Portal Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/admin/teams"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold hover:border-indigo-500 whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Admin Portal</span>
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {selectedTeam && (
                  <span
                    className="h-3 w-3 rounded-sm shrink-0"
                    style={{ backgroundColor: selectedTeam.color || "#4F46E5" }}
                  />
                )}
                <h1 className="font-display text-base sm:text-lg font-bold truncate">
                  {selectedTeam ? `${selectedTeam.name} · Leader Portal` : "Team Leader Portal"}
                </h1>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {settings?.instituteName || editionLabel} · Next Auto Chest: #{summary.stats.nextChestSuggestion}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {teams.length > 1 && (
              <select
                value={selectedTeam?.id || ""}
                onChange={(e) => {
                  const next = new URLSearchParams(searchParams);
                  next.set("teamId", e.target.value);
                  setSearchParams(next);
                  setOpenProgramId("");
                }}
                aria-label="Switch team"
                className="min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold"
              >
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 py-6 space-y-5">
        {/* Captain KPI Strip */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Team Roster
            </p>
            <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums">
              {summary.stats.totalStudents}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Active Entries
            </p>
            <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-indigo-600">
              {summary.stats.totalEntries}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Covered Items
            </p>
            <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-emerald-600">
              {summary.stats.coveredPrograms}/{summary.stats.totalPrograms}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Remaining Items
            </p>
            <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-amber-600">
              {summary.stats.pendingPrograms}
            </p>
          </div>
        </section>

        {statusMsg && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
            {errorMsg}
          </div>
        )}

        {/* Mode Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => setActiveTab("programs")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                activeTab === "programs"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              <span>Assign Programs ({summary.programCards.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("roster")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                activeTab === "roster"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>Team Roster ({summary.stats.totalStudents})</span>
            </button>
          </div>

          {activeTab === "programs" && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search #101 or program..."
                  className="min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 text-xs"
                />
              </div>
              <select
                value={programFilter}
                onChange={(e) => setProgramFilter(e.target.value)}
                aria-label="Filter programs"
                className="min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold"
              >
                <option value="all">All Programs</option>
                <option value="pending">Remaining Only</option>
                <option value="covered">Covered Only</option>
              </select>
            </div>
          )}
        </div>

        {/* Programs Assignment Grid */}
        {activeTab === "programs" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visiblePrograms.map((prog) => {
              const isOpen = openProgramId === prog.id;
              return (
                <div
                  key={prog.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-bold text-indigo-600">
                        {prog.numberLabel || "—"} · {prog.categoryName || "General"} · {prog.stageZone || "Stage"}
                      </p>
                      <h3 className="mt-0.5 font-display text-base font-bold text-slate-900 dark:text-white">
                        {prog.name}
                      </h3>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {prog.type === "group" ? "Group Item" : prog.type === "general" ? "General" : "Individual"} ·{" "}
                        {prog.entryCount} registered
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setOpenProgramId(isOpen ? "" : prog.id);
                        setSelectedStudentIds([]);
                        setGroupTitle("");
                      }}
                      className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                        isOpen
                          ? "bg-slate-900 text-white dark:bg-slate-700"
                          : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-300"
                      }`}
                    >
                      {isOpen ? "Close" : "Assign Participants"}
                    </button>
                  </div>

                  {/* Current Team Entries */}
                  {prog.teamEntries.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {prog.teamEntries.map((reg) => (
                        <span
                          key={reg.id}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          <span>{reg.entryLabel || (reg.studentNames || []).join(", ")}</span>
                          <button
                            type="button"
                            disabled={busyAction === reg.id}
                            onClick={() => handleRemoveEntry(reg.id, prog.name)}
                            aria-label="Remove entry"
                            className="text-rose-600 hover:text-rose-800 ml-0.5"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Expandable Picker Drawer */}
                  {isOpen && (
                    <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2.5">
                      {prog.type === "group" && (
                        <input
                          type="text"
                          value={groupTitle}
                          onChange={(e) => setGroupTitle(e.target.value)}
                          placeholder="Optional squad / group entry label..."
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs"
                        />
                      )}

                      {prog.eligibleStudents.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          No eligible team students found for {prog.categoryName || "this category"}.
                        </p>
                      ) : (
                        <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
                          {prog.eligibleStudents.map((stu) => {
                            const checked = selectedStudentIds.includes(stu.id);
                            return (
                              <label
                                key={stu.id}
                                className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs cursor-pointer ${
                                  checked
                                    ? "border-indigo-500 bg-indigo-50/80 dark:bg-indigo-500/15"
                                    : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <input
                                    type={prog.type === "group" ? "checkbox" : "radio"}
                                    name={`pick_${prog.id}`}
                                    checked={checked}
                                    disabled={stu.limitCheck?.blocked}
                                    onChange={() => {
                                      if (prog.type === "group") {
                                        setSelectedStudentIds((prev) =>
                                          prev.includes(stu.id)
                                            ? prev.filter((id) => id !== stu.id)
                                            : [...prev, stu.id],
                                        );
                                      } else {
                                        setSelectedStudentIds([stu.id]);
                                      }
                                    }}
                                  />
                                  <span className="font-mono font-bold text-indigo-600">
                                    #{stu.chestNo}
                                  </span>
                                  <span className="truncate font-semibold">{stu.name}</span>
                                </div>
                                <span className="font-mono text-[10px] text-slate-500 shrink-0">
                                  {stu.limitCheck?.badge || stu.className}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={selectedStudentIds.length === 0 || busyAction === prog.id}
                        onClick={() => handleAssignEntry(prog)}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>
                          {busyAction === prog.id ? "Registering..." : "Confirm Registration"}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <form
              onSubmit={handleAddTeamStudent}
              className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
            >
              <div className="flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-indigo-600" />
                <h2 className="text-sm font-bold">Register Team Student</h2>
              </div>

              <input
                required
                value={newStudent.name}
                onChange={(e) => setNewStudent({ ...newStudent, name: e.target.value })}
                placeholder="Student Full Name"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={newStudent.chestNo}
                  onChange={(e) => setNewStudent({ ...newStudent, chestNo: e.target.value })}
                  placeholder={`Chest (${summary.stats.nextChestSuggestion})`}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-mono"
                />
                <select
                  value={newStudent.className}
                  onChange={(e) => setNewStudent({ ...newStudent, className: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-xs"
                >
                  {Array.from({ length: 12 }, (_, idx) => `Class ${idx + 1}`).map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newStudent.categoryId}
                  onChange={(e) => setNewStudent({ ...newStudent, categoryId: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-xs"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={newStudent.gender}
                  onChange={(e) => setNewStudent({ ...newStudent, gender: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-xs"
                >
                  <option value="Boys">Boys</option>
                  <option value="Girls">Girls</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={busyAction === "addStudent"}
                className="w-full rounded-lg bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-4 py-2.5 text-xs font-semibold text-white"
              >
                {busyAction === "addStudent" ? "Adding..." : "Add to Team Roster"}
              </button>
            </form>

            <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
                <h3 className="text-sm font-bold">
                  Team Roster ({summary.stats.totalStudents})
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Chest No</th>
                      <th className="px-4 py-2.5">Name</th>
                      <th className="px-4 py-2.5">Class</th>
                      <th className="px-4 py-2.5">Gender</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {summary.teamStudents.map((stu) => (
                      <tr key={stu.id}>
                        <td className="px-4 py-2.5 font-mono font-bold text-indigo-600">
                          {stu.chestNo || "—"}
                        </td>
                        <td className="px-4 py-2.5 font-semibold">{stu.name}</td>
                        <td className="px-4 py-2.5 text-slate-500">{stu.className}</td>
                        <td className="px-4 py-2.5 text-slate-500">{stu.gender}</td>
                      </tr>
                    ))}
                    {summary.teamStudents.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                          No students registered for this team yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
