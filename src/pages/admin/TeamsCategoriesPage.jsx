import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  Layers,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { LiquidGlassPanel } from "../../components/LiquidGlass.jsx";
import {
  ActionFeedbackBanner,
  ConfirmModal,
  EmptyState,
} from "../../components/UiPrimitives.jsx";
import { useAdminFestivalData } from "../../lib/adminDataContext.jsx";
import {
  addFestivalZone,
  deleteCategory,
  deleteFestivalZone,
  deleteTeam,
  formatProgramNumber,
  renameFestivalZone,
  reorderFestivalZone,
  saveCategory,
  saveTeam,
} from "../../lib/festivalService.js";
import {
  buildTeamLeaderBrief,
  computeTeamProgramCoverage,
} from "../../lib/meladAdminAnalytics.ts";

const EMPTY_TEAM = {
  id: "",
  name: "",
  code: "",
  color: "#0284C7",
  boysLeader: "",
  girlsLeader: "",
  boysAsstLeader: "",
  girlsAsstLeader: "",
  bonusPoints: 0,
  deductionPoints: 0,
};

const EMPTY_CAT = {
  id: "",
  zoneType: "",
  classes: "",
  maxIndividualPrograms: 0,
  maxGroupPrograms: 0,
};

export default function TeamsCategoriesPage() {
  const {
    activeFestival,
    settings,
    teams,
    categories,
    programs,
    registrations,
    students,
    zonesList,
  } = useAdminFestivalData();

  const [searchParams] = useSearchParams();
  const focusTeamId = searchParams.get("teamId") || "";
  const focusCategoryId = searchParams.get("categoryId") || "";

  const isPrathibothsava = activeFestival === "prathibothsava";
  const [teamForm, setTeamForm] = useState(EMPTY_TEAM);
  const [catForm, setCatForm] = useState(EMPTY_CAT);
  const [editingTeam, setEditingTeam] = useState(false);
  const [editingCat, setEditingCat] = useState(false);

  const [newZoneName, setNewZoneName] = useState("");
  const [renamingZone, setRenamingZone] = useState("");
  const [renameValue, setRenameValue] = useState("");
  const [zoneBusy, setZoneBusy] = useState(false);

  const [copiedTeamId, setCopiedTeamId] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  useEffect(() => {
    setTeamForm(EMPTY_TEAM);
    setCatForm(EMPTY_CAT);
    setEditingTeam(false);
    setEditingCat(false);
    setNewZoneName("");
    setRenamingZone("");
    setRenameValue("");
    setCopiedTeamId("");
    setConfirmTarget(null);
    setStatusMsg("");
    setErrorMsg("");
  }, [activeFestival]);

  const teamCoverageMap = useMemo(() => {
    const rows = computeTeamProgramCoverage(teams, programs, registrations, students);
    return new Map(rows.map((r) => [r.teamId, r]));
  }, [teams, programs, registrations, students]);

  const handleCopyTeamBrief = async (team, cov) => {
    setErrorMsg("");
    const enteredIds = new Set(
      registrations
        .filter((r) => r.teamId === team.id)
        .map((r) => r.programId),
    );
    const nextPending = programs.find((p) => !enteredIds.has(p.id));
    const entriesUrl = `${window.location.origin}/admin/programs?teamId=${encodeURIComponent(team.id)}`;
    const brief = buildTeamLeaderBrief({
      team,
      coverageRow: {
        ...(cov || {}),
        nextPendingProgramCode: nextPending
          ? `${nextPending.code ? `${formatProgramNumber(nextPending.code)} · ` : ""}${nextPending.name}`
          : "",
      },
      entriesUrl,
      festivalTitle: settings?.festivalTitle || "Festival Portal",
      isPrathibothsava,
    });
    try {
      await navigator.clipboard.writeText(brief);
      setCopiedTeamId(team.id);
      setStatusMsg(`Copied Captain Brief for ${team.name}.`);
      setTimeout(() => {
        setCopiedTeamId((prev) => (prev === team.id ? "" : prev));
      }, 2500);
    } catch {
      setStatusMsg(`Entries link for ${team.name}: /admin/programs?teamId=${team.id}`);
    }
  };

  const categoryZoneOptions = useMemo(() => {
    const base = [...zonesList];
    if (
      editingCat &&
      catForm.zoneType &&
      catForm.zoneType.toLowerCase() !== "general" &&
      !base.includes(catForm.zoneType)
    ) {
      base.push(catForm.zoneType);
    }
    return base;
  }, [zonesList, editingCat, catForm.zoneType]);

  const effectiveCatZone = catForm.zoneType || zonesList[0] || "Zero";

  const handleAddZone = async (e) => {
    e.preventDefault();
    if (zoneBusy) return;
    setStatusMsg("");
    setErrorMsg("");
    setZoneBusy(true);
    try {
      const added = await addFestivalZone(activeFestival, newZoneName, settings);
      setNewZoneName("");
      setStatusMsg(`Zone "${added}" added.`);
    } catch (err) {
      setErrorMsg(err?.message || "Failed to add zone.");
    } finally {
      setZoneBusy(false);
    }
  };

  const handleConfirmRenameZone = async (e, oldName) => {
    e.preventDefault();
    if (zoneBusy) return;
    setStatusMsg("");
    setErrorMsg("");
    setZoneBusy(true);
    try {
      const { newName, updatedCount } = await renameFestivalZone(
        activeFestival,
        oldName,
        renameValue,
        settings,
      );
      if (catForm.zoneType === oldName) {
        setCatForm((prev) => ({ ...prev, zoneType: newName }));
      }
      setRenamingZone("");
      setRenameValue("");
      setStatusMsg(
        updatedCount > 0
          ? `Renamed zone "${oldName}" to "${newName}" and updated ${updatedCount} linked record${updatedCount === 1 ? "" : "s"}.`
          : `Renamed zone "${oldName}" to "${newName}".`,
      );
    } catch (err) {
      setErrorMsg(err?.message || "Failed to rename zone.");
    } finally {
      setZoneBusy(false);
    }
  };

  const handleMoveZone = async (zoneName, direction) => {
    if (zoneBusy) return;
    setStatusMsg("");
    setErrorMsg("");
    setZoneBusy(true);
    try {
      await reorderFestivalZone(activeFestival, zoneName, direction, settings);
      setStatusMsg(`Moved zone "${zoneName}" ${direction} and synced Zone chest numbers automatically.`);
    } catch (err) {
      setErrorMsg(err?.message || "Failed to reorder zone.");
    } finally {
      setZoneBusy(false);
    }
  };

  const handleSaveTeam = async (e) => {
    e.preventDefault();
    setStatusMsg("");
    setErrorMsg("");
    try {
      const payload = isPrathibothsava
        ? { ...teamForm, girlsLeader: "", girlsAsstLeader: "" }
        : teamForm;
      await saveTeam(activeFestival, teamForm.id, payload, !editingTeam);
      setTeamForm(EMPTY_TEAM);
      setEditingTeam(false);
      setStatusMsg("Team saved.");
    } catch (err) {
      setErrorMsg(err?.message || "Failed to save team.");
    }
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    setStatusMsg("");
    setErrorMsg("");
    try {
      const zone = (catForm.zoneType || zonesList[0] || "Zero").trim();
      await saveCategory(
        activeFestival,
        catForm.id,
        {
          ...catForm,
          zoneType: zone,
          name: zone,
          zones: zonesList,
        },
        !editingCat,
      );
      setCatForm(EMPTY_CAT);
      setEditingCat(false);
      setStatusMsg("Category saved.");
    } catch (err) {
      setErrorMsg(err?.message || "Failed to save category.");
    }
  };

  const runConfirmedDelete = async () => {
    if (!confirmTarget) return;
    setConfirmBusy(true);
    setStatusMsg("");
    setErrorMsg("");
    try {
      if (confirmTarget.kind === "team") {
        await deleteTeam(activeFestival, confirmTarget.id);
        if (editingTeam && teamForm.id === confirmTarget.id) {
          setTeamForm(EMPTY_TEAM);
          setEditingTeam(false);
        }
        setStatusMsg(
          `Team "${confirmTarget.label}" and its linked students, entries, and mark drafts were removed.`,
        );
      } else if (confirmTarget.kind === "category") {
        await deleteCategory(activeFestival, confirmTarget.id);
        if (editingCat && catForm.id === confirmTarget.id) {
          setCatForm(EMPTY_CAT);
          setEditingCat(false);
        }
        setStatusMsg(`Category "${confirmTarget.label}" removed.`);
      } else if (confirmTarget.kind === "zone") {
        await deleteFestivalZone(activeFestival, confirmTarget.id, settings);
        if (renamingZone === confirmTarget.id) {
          setRenamingZone("");
          setRenameValue("");
        }
        if (catForm.zoneType === confirmTarget.id) {
          setCatForm((prev) => ({ ...prev, zoneType: "" }));
        }
        setStatusMsg(`Zone "${confirmTarget.label}" removed.`);
      }
      setConfirmTarget(null);
    } catch (err) {
      setErrorMsg(err?.message || "Delete failed.");
      setConfirmTarget(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const confirmKindLabel =
    confirmTarget?.kind === "team"
      ? "Team"
      : confirmTarget?.kind === "zone"
        ? "Zone"
        : "Category";

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
          Teams, Zones &amp; Categories
        </h2>
        <p className="text-xs text-[var(--color-ink-soft)]">
          Configure competing houses, student leaders, chest series zones, and class groupings.
        </p>
      </div>

      <ActionFeedbackBanner
        status={statusMsg}
        error={errorMsg}
        onDismissStatus={() => setStatusMsg("")}
        onDismissError={() => setErrorMsg("")}
      />

      {/* Team Readiness & Program Coverage Strip */}
      {teams.length > 0 && (
        <LiquidGlassPanel className="rounded-2xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-line)] px-5 py-3">
            <h3 className="text-xs font-bold text-[var(--color-ink)]">
              Team Readiness &amp; Program Coverage
            </h3>
            <Link
              to="/admin/programs"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-sky-700)] hover:underline whitespace-nowrap"
            >
              <span>Manage Program Entries</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--color-line)]">
            {teams.map((t) => {
              const cov = teamCoverageMap.get(t.id) || {
                studentCount: 0,
                entryCount: 0,
                coveredPrograms: 0,
                totalPrograms: programs.length,
                coveragePct: 0,
              };
              return (
                <Link
                  key={t.id}
                  to={`/admin/programs?view=participants&teamId=${encodeURIComponent(t.id)}`}
                  className={`block p-4 space-y-2 hover:bg-[var(--color-surface-muted)]/60 transition-colors ${
                    focusTeamId === t.id ? "bg-[#7c3aed]/10 ring-1 ring-inset ring-[#7c3aed]/40" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-semibold text-sm truncate">
                      <span
                        className="h-2.5 w-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: t.color || "#0284C7" }}
                      />
                      <span className="truncate">{t.name}</span>
                    </span>
                    <span className="font-mono text-xs font-bold tabular-nums text-[var(--color-sky-700)] shrink-0">
                      {cov.coveragePct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-sm bg-[var(--color-line)] overflow-hidden">
                    <div
                      className="h-full rounded-sm transition-all duration-300"
                      style={{
                        width: `${cov.coveragePct}%`,
                        backgroundColor: t.color || "var(--color-sky-700)",
                      }}
                    />
                  </div>
                  <p className="font-mono text-[11px] tabular-nums text-[var(--color-ink-soft)]">
                    {cov.studentCount} students · {cov.entryCount} entries ·{" "}
                    {cov.coveredPrograms}/{cov.totalPrograms} items
                  </p>
                </Link>
              );
            })}
          </div>
        </LiquidGlassPanel>
      )}

      {/* TEAMS SECTION */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <LiquidGlassPanel
          as="form"
          onSubmit={handleSaveTeam}
          className="lg:col-span-4 rounded-2xl p-5 space-y-4 self-start lg:sticky lg:top-20"
        >
          <h2 className="text-base font-bold">
            {editingTeam ? "Edit Team" : "Add Team"}
          </h2>

          <div>
            <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
              Team Name
            </label>
            <input
              required
              value={teamForm.name}
              onChange={(e) =>
                setTeamForm({ ...teamForm, name: e.target.value })
              }
              placeholder="e.g. Al-Ansar"
              className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Code (Optional)
              </label>
              <input
                value={teamForm.code}
                onChange={(e) =>
                  setTeamForm({
                    ...teamForm,
                    code: e.target.value.toUpperCase(),
                  })
                }
                placeholder="Optional (e.g. ANS)"
                className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Color
              </label>
              <input
                type="color"
                value={teamForm.color}
                onChange={(e) =>
                  setTeamForm({ ...teamForm, color: e.target.value })
                }
                className="mt-1 h-10 w-full rounded-lg liquid-glass-input p-1"
              />
            </div>
          </div>

          <div className="space-y-2.5 border-t border-[var(--color-line)] pt-3">
            <p className="text-xs font-semibold text-[var(--color-sky-900)]">
              Student Team Leaders
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--color-ink-soft)]">
                  Boys Team Leader
                </label>
                <input
                  value={teamForm.boysLeader || ""}
                  onChange={(e) =>
                    setTeamForm({ ...teamForm, boysLeader: e.target.value })
                  }
                  placeholder="Student name"
                  className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[38px] text-xs"
                />
              </div>
              {!isPrathibothsava && (
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--color-ink-soft)]">
                    Girls Team Leader
                  </label>
                  <input
                    value={teamForm.girlsLeader || ""}
                    onChange={(e) =>
                      setTeamForm({ ...teamForm, girlsLeader: e.target.value })
                    }
                    placeholder="Student name"
                    className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[38px] text-xs"
                  />
                </div>
              )}
              <div>
                <label className="block text-[11px] font-semibold text-[var(--color-ink-soft)]">
                  Boys Asst. Team Leader
                </label>
                <input
                  value={teamForm.boysAsstLeader || ""}
                  onChange={(e) =>
                    setTeamForm({
                      ...teamForm,
                      boysAsstLeader: e.target.value,
                    })
                  }
                  placeholder="Student name"
                  className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[38px] text-xs"
                />
              </div>
              {!isPrathibothsava && (
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--color-ink-soft)]">
                    Girls Asst. Team Leader
                  </label>
                  <input
                    value={teamForm.girlsAsstLeader || ""}
                    onChange={(e) =>
                      setTeamForm({
                        ...teamForm,
                        girlsAsstLeader: e.target.value,
                      })
                    }
                    placeholder="Student name"
                    className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[38px] text-xs"
                  />
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Bonus Points
              </label>
              <input
                type="number"
                min={0}
                value={teamForm.bonusPoints}
                onChange={(e) =>
                  setTeamForm({
                    ...teamForm,
                    bonusPoints: Number(e.target.value),
                  })
                }
                className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Deductions
              </label>
              <input
                type="number"
                min={0}
                value={teamForm.deductionPoints}
                onChange={(e) =>
                  setTeamForm({
                    ...teamForm,
                    deductionPoints: Number(e.target.value),
                  })
                }
                className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg liquid-glass-pill-active px-4 py-2 min-h-[40px] text-xs font-semibold hover:brightness-105 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>{editingTeam ? "Update Team" : "Add Team"}</span>
            </button>
            {editingTeam && (
              <button
                type="button"
                onClick={() => {
                  setTeamForm(EMPTY_TEAM);
                  setEditingTeam(false);
                }}
                className="rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            )}
          </div>
        </LiquidGlassPanel>

        <LiquidGlassPanel className="lg:col-span-8 rounded-2xl overflow-hidden self-start">
          <div className="border-b border-[var(--color-line)] px-5 py-3.5">
            <h3 className="text-sm font-bold">Teams ({teams.length})</h3>
          </div>
          {teams.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No teams added yet"
              description="Add competing teams on the left with color badges and student team leaders."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--color-line)] text-xs text-[var(--color-ink-soft)]">
                  <tr>
                    <th className="px-4 py-2.5">Team</th>
                    <th className="px-4 py-2.5">Code</th>
                    <th className="px-4 py-2.5">Student Team Leaders</th>
                    <th className="px-4 py-2.5 text-right">Students</th>
                    <th className="px-4 py-2.5 text-right">Bonus / Ded</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-line)]">
                  {teams.map((t) => {
                    const cov = teamCoverageMap.get(t.id);
                    return (
                      <tr
                        key={t.id}
                        className={`transition-colors ${
                          focusTeamId === t.id
                            ? "bg-[#7c3aed]/8"
                            : "hover:bg-[var(--color-surface-muted)]/60"
                        }`}
                      >
                        <td className="px-4 py-3 font-semibold">
                          <Link
                            to={`/admin/programs?view=participants&teamId=${encodeURIComponent(t.id)}`}
                            className="flex items-center gap-2 hover:text-[#7c3aed] transition-colors"
                          >
                            <span
                              className="h-3 w-3 rounded-sm shrink-0"
                              style={{ backgroundColor: t.color }}
                            />
                            <span>{t.name}</span>
                          </Link>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">{t.code || "—"}</td>
                        <td className="px-4 py-3 text-xs text-[var(--color-ink-soft)] space-y-0.5">
                          <div>
                            <span className="font-semibold text-[var(--color-ink)]">Boys:</span>{" "}
                            {t.boysLeader || "—"}
                            {t.boysAsstLeader ? ` (Asst: ${t.boysAsstLeader})` : ""}
                          </div>
                          {!isPrathibothsava && (
                            <div>
                              <span className="font-semibold text-[var(--color-ink)]">Girls:</span>{" "}
                              {t.girlsLeader || "—"}
                              {t.girlsAsstLeader ? ` (Asst: ${t.girlsAsstLeader})` : ""}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                          <Link
                            to={`/admin/students?teamId=${encodeURIComponent(t.id)}`}
                            className="font-semibold text-[#7c3aed] hover:underline"
                          >
                            {cov?.studentCount || 0}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                          +{t.bonusPoints || 0} / -{t.deductionPoints || 0}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => handleCopyTeamBrief(t, cov)}
                              title={`Copy WhatsApp Captain Brief for ${t.name}`}
                              className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-2.5 py-1 min-h-[30px] text-[11px] font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap"
                            >
                              {copiedTeamId === t.id ? (
                                <Check className="h-3 w-3 text-[#16A34A]" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                              <span>{copiedTeamId === t.id ? "Copied" : "Copy Brief"}</span>
                            </button>
                            <Link
                              to={`/admin/students?teamId=${encodeURIComponent(t.id)}`}
                              title={`View students in ${t.name}`}
                              className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-2.5 py-1 min-h-[30px] text-[11px] font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap"
                            >
                              <Users className="h-3 w-3" />
                              <span>Students</span>
                            </Link>
                            <Link
                              to={`/leader-portal?teamId=${encodeURIComponent(t.id)}`}
                              title={`Open Team Leader Portal for ${t.name}`}
                              className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-2.5 py-1 min-h-[30px] text-[11px] font-semibold text-[#4F46E5] hover:border-[#4F46E5] whitespace-nowrap"
                            >
                              <span>Leader Portal</span>
                            </Link>
                            <Link
                              to={`/admin/programs?view=participants&teamId=${encodeURIComponent(t.id)}`}
                              title={`Manage entries for ${t.name}`}
                              className="inline-flex items-center gap-1 rounded-lg liquid-glass-input px-2.5 py-1 min-h-[30px] text-[11px] font-semibold text-[var(--color-sky-700)] hover:border-[var(--color-sky-700)] whitespace-nowrap"
                            >
                              <span>Manage entries</span>
                              <ArrowRight className="h-3 w-3" />
                            </Link>
                            <button
                              type="button"
                              onClick={() => {
                                setTeamForm({
                                  ...EMPTY_TEAM,
                                  ...t,
                                  boysLeader: t.boysLeader || "",
                                  girlsLeader: t.girlsLeader || "",
                                  boysAsstLeader: t.boysAsstLeader || "",
                                  girlsAsstLeader: t.girlsAsstLeader || "",
                                });
                                setEditingTeam(true);
                              }}
                              aria-label={`Edit ${t.name}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmTarget({
                                  kind: "team",
                                  id: t.id,
                                  label: t.name,
                                })
                              }
                              aria-label={`Delete ${t.name}`}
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
      </section>

      {/* ZONES MANAGEMENT SECTION */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12 border-t border-[var(--color-line)] pt-8">
        <LiquidGlassPanel
          as="form"
          onSubmit={handleAddZone}
          className="lg:col-span-4 rounded-2xl p-5 space-y-4 self-start lg:sticky lg:top-20"
        >
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-[var(--color-sky-700)]" />
            <h2 className="text-base font-bold">Add Zone</h2>
          </div>

          <div>
            <label
              htmlFor="new-zone-name-input"
              className="block text-xs font-semibold text-[var(--color-ink-soft)]"
            >
              New Zone Name
            </label>
            <input
              id="new-zone-name-input"
              required
              maxLength={40}
              value={newZoneName}
              onChange={(e) => setNewZoneName(e.target.value)}
              placeholder="e.g. Sub-Junior, Senior..."
              className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-sm"
            />
            <p className="mt-1.5 text-[11px] text-[var(--color-ink-soft)] leading-relaxed">
              Zones determine chest number series (100s, 200s, 300s...) in order. Rename, reorder, or delete zones on the right.
            </p>
          </div>

          <button
            type="submit"
            disabled={zoneBusy}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg liquid-glass-pill-active px-4 py-2 min-h-[40px] text-xs font-semibold hover:brightness-105 disabled:opacity-60 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>{zoneBusy ? "Saving..." : "Add Zone"}</span>
          </button>
        </LiquidGlassPanel>

        <LiquidGlassPanel className="lg:col-span-8 rounded-2xl overflow-hidden self-start">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--color-line)] px-5 py-3.5">
            <h3 className="text-sm font-bold">
              Festival Zones ({zonesList.length})
            </h3>
            <span className="text-[11px] font-medium text-[var(--color-ink-soft)]">
              Add, rename, reorder, or remove zones
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--color-line)] text-xs text-[var(--color-ink-soft)]">
                <tr>
                  <th className="px-4 py-2.5">Chest Series</th>
                  <th className="px-4 py-2.5">Zone Name</th>
                  <th className="px-4 py-2.5">Linked Categories</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-line)]">
                {zonesList.map((zone, idx) => {
                  const isRenaming = renamingZone === zone;
                  const linkedCount = categories.filter(
                    (c) => c.zoneType === zone || c.name === zone,
                  ).length;
                  return (
                    <tr
                      key={zone}
                      className="hover:bg-[var(--color-surface-muted)]/60 transition-colors"
                    >
                      <td className="px-4 py-3 font-mono text-xs font-semibold tabular-nums text-[var(--color-ink-soft)]">
                        {(idx + 1) * 100}s
                      </td>
                      <td className="px-4 py-3 font-semibold text-[var(--color-sky-900)]">
                        {isRenaming ? (
                          <form
                            onSubmit={(e) => handleConfirmRenameZone(e, zone)}
                            className="flex items-center gap-1.5"
                          >
                            <input
                              autoFocus
                              required
                              maxLength={40}
                              aria-label={`New name for ${zone}`}
                              value={renameValue}
                              onChange={(e) => setRenameValue(e.target.value)}
                              className="w-full max-w-[200px] rounded-lg liquid-glass-input px-2.5 py-1.5 min-h-[34px] text-xs font-semibold text-[var(--color-ink)]"
                            />
                            <button
                              type="submit"
                              disabled={zoneBusy}
                              aria-label={`Save rename for ${zone}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg liquid-glass-pill-active shrink-0"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={zoneBusy}
                              onClick={() => {
                                setRenamingZone("");
                                setRenameValue("");
                              }}
                              aria-label="Cancel rename"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg liquid-glass-input text-[var(--color-ink-soft)] shrink-0"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </form>
                        ) : (
                          zone
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--color-ink-soft)]">
                        {linkedCount > 0
                          ? `${linkedCount} categor${linkedCount === 1 ? "y" : "ies"}`
                          : "Unassigned"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0 || zoneBusy}
                            onClick={() => handleMoveZone(zone, "up")}
                            aria-label={`Move ${zone} up`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)] disabled:opacity-35"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === zonesList.length - 1 || zoneBusy}
                            onClick={() => handleMoveZone(zone, "down")}
                            aria-label={`Move ${zone} down`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)] disabled:opacity-35"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={zoneBusy}
                            onClick={() => {
                              setRenamingZone(zone);
                              setRenameValue(zone);
                            }}
                            aria-label={`Rename ${zone}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)] disabled:opacity-40"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={zonesList.length <= 1 || zoneBusy}
                            onClick={() =>
                              setConfirmTarget({
                                kind: "zone",
                                id: zone,
                                label: zone,
                                linkedCount,
                              })
                            }
                            aria-label={`Delete ${zone}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-rose-700)] hover:bg-[var(--color-rose-100)] disabled:opacity-35"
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
        </LiquidGlassPanel>
      </section>

      {/* CATEGORIES SECTION */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12 border-t border-[var(--color-line)] pt-8">
        <LiquidGlassPanel
          as="form"
          onSubmit={handleSaveCategory}
          className="lg:col-span-4 rounded-2xl p-5 space-y-4 self-start lg:sticky lg:top-20"
        >
          <h2 className="text-base font-bold">
            {editingCat ? "Edit Category" : "Add Category"}
          </h2>

          <div>
            <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
              Zone Name
            </label>
            <select
              required
              value={effectiveCatZone}
              onChange={(e) =>
                setCatForm({ ...catForm, zoneType: e.target.value })
              }
              className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-sm font-semibold text-[var(--color-ink)]"
            >
              {categoryZoneOptions.map((zt) => (
                <option key={zt} value={zt}>
                  {zt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
              Classes Included
            </label>
            <input
              value={catForm.classes}
              onChange={(e) =>
                setCatForm({ ...catForm, classes: e.target.value })
              }
              placeholder="e.g. Classes 1 – 3"
              className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Max Indiv. (0=∞)
              </label>
              <input
                type="number"
                min={0}
                max={50}
                value={catForm.maxIndividualPrograms ?? 0}
                onChange={(e) =>
                  setCatForm({
                    ...catForm,
                    maxIndividualPrograms: Math.max(
                      0,
                      Math.min(50, Math.floor(Number(e.target.value || 0))),
                    ),
                  })
                }
                className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Max Group (0=∞)
              </label>
              <input
                type="number"
                min={0}
                max={50}
                value={catForm.maxGroupPrograms ?? 0}
                onChange={(e) =>
                  setCatForm({
                    ...catForm,
                    maxGroupPrograms: Math.max(
                      0,
                      Math.min(50, Math.floor(Number(e.target.value || 0))),
                    ),
                  })
                }
                className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg liquid-glass-pill-active px-4 py-2 min-h-[40px] text-xs font-semibold hover:brightness-105 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>{editingCat ? "Update Category" : "Add Category"}</span>
            </button>
            {editingCat && (
              <button
                type="button"
                onClick={() => {
                  setCatForm(EMPTY_CAT);
                  setEditingCat(false);
                }}
                className="rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            )}
          </div>
        </LiquidGlassPanel>

        <LiquidGlassPanel className="lg:col-span-8 rounded-2xl overflow-hidden self-start">
          <div className="border-b border-[var(--color-line)] px-5 py-3.5">
            <h3 className="text-sm font-bold">
              Categories ({categories.length})
            </h3>
          </div>
          {categories.length === 0 ? (
            <EmptyState
              icon={Layers}
              title="No zone categories added yet"
              description="Link your Zones to classes on the left."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--color-line)] text-xs text-[var(--color-ink-soft)]">
                  <tr>
                    <th className="px-4 py-2.5">Zone</th>
                    <th className="px-4 py-2.5">Classes</th>
                    <th className="px-4 py-2.5">Linked Entities</th>
                    <th className="px-4 py-2.5 text-right">Indiv / Group Cap</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-line)]">
                  {categories.map((c) => {
                    const zoneDisplay =
                      c.zoneType || c.name || zonesList[0] || "Zero";
                    const maxInd = Number(c.maxIndividualPrograms || 0);
                    const maxGrp = Number(c.maxGroupPrograms || 0);
                    const stuCount = students.filter((s) => s.categoryId === c.id).length;
                    const progCount = programs.filter((p) => p.categoryId === c.id).length;
                    return (
                      <tr
                        key={c.id}
                        className={`transition-colors ${
                          focusCategoryId === c.id
                            ? "bg-[#7c3aed]/8"
                            : "hover:bg-[var(--color-surface-muted)]/60"
                        }`}
                      >
                        <td className="px-4 py-3 font-semibold text-[var(--color-sky-900)]">
                          {zoneDisplay}
                        </td>
                        <td className="px-4 py-3 text-xs text-[var(--color-ink-soft)]">
                          {c.classes || "—"}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <div className="inline-flex flex-wrap items-center gap-1.5">
                            <Link
                              to={`/admin/students?categoryId=${encodeURIComponent(c.id)}`}
                              className="rounded-md border border-[var(--color-line)] bg-[var(--color-surface-muted)]/60 px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--color-ink)] hover:border-[#7c3aed] hover:text-[#7c3aed]"
                            >
                              {stuCount} Students
                            </Link>
                            <Link
                              to={`/admin/programs?categoryId=${encodeURIComponent(c.id)}`}
                              className="rounded-md border border-[var(--color-line)] bg-[var(--color-surface-muted)]/60 px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--color-ink)] hover:border-[#7c3aed] hover:text-[#7c3aed]"
                            >
                              {progCount} Programs
                            </Link>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[var(--color-ink-soft)]">
                          {maxInd > 0 ? maxInd : "∞"} / {maxGrp > 0 ? maxGrp : "∞"}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setCatForm({
                                  id: c.id,
                                  zoneType: zoneDisplay,
                                  classes: c.classes || "",
                                  maxIndividualPrograms: maxInd,
                                  maxGroupPrograms: maxGrp,
                                });
                                setEditingCat(true);
                              }}
                              aria-label={`Edit ${zoneDisplay}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const linkedStudents = students.filter(
                                  (s) => s.categoryId === c.id,
                                ).length;
                                const linkedPrograms = programs.filter(
                                  (p) => p.categoryId === c.id,
                                ).length;
                                setConfirmTarget({
                                  kind: "category",
                                  id: c.id,
                                  label: zoneDisplay,
                                  linkedStudents,
                                  linkedPrograms,
                                });
                              }}
                              aria-label={`Delete ${zoneDisplay}`}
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
      </section>

      <ConfirmModal
        open={Boolean(confirmTarget)}
        title={`Delete ${confirmKindLabel} "${confirmTarget?.label || ""}"?`}
        message={
          confirmTarget?.kind === "team"
            ? "Deleting this team cascades cleanup to its students, registrations, and draft mark entries. This cannot be undone."
            : confirmTarget?.kind === "zone" && confirmTarget?.linkedCount > 0
              ? `${confirmTarget.linkedCount} existing categor${confirmTarget.linkedCount === 1 ? "y references" : "ies reference"} this zone. Deleting the zone removes it from dropdowns, while existing category records remain until edited or deleted.`
              : confirmTarget?.kind === "category" &&
                  ((confirmTarget?.linkedStudents || 0) > 0 ||
                    (confirmTarget?.linkedPrograms || 0) > 0)
                ? `Warning: ${confirmTarget.linkedStudents || 0} student${
                    confirmTarget.linkedStudents === 1 ? "" : "s"
                  } and ${confirmTarget.linkedPrograms || 0} program${
                    confirmTarget.linkedPrograms === 1 ? "" : "s"
                  } are linked to this category and will need reassignment.`
                : "Existing student or program references to this record may need updating afterward. This cannot be undone."
        }
        confirmLabel="Delete"
        variant="danger"
        busy={confirmBusy}
        onCancel={() => setConfirmTarget(null)}
        onConfirm={runConfirmedDelete}
      />
    </div>
  );
}
