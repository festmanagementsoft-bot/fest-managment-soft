import { useEffect, useState } from "react";
import { Layers, Pencil, Plus, Trash2, Users } from "lucide-react";
import AdminPageGuide from "../../components/AdminPageGuide.jsx";
import { LiquidGlassPanel } from "../../components/LiquidGlass.jsx";
import {
  ActionFeedbackBanner,
  ConfirmModal,
  EmptyState,
} from "../../components/UiPrimitives.jsx";
import { useAuth } from "../../lib/authContext.jsx";
import {
  ZONE_TYPES,
  deleteCategory,
  deleteTeam,
  saveCategory,
  saveTeam,
  sortCategoriesZoneFirst,
  subscribePublicCollection,
} from "../../lib/festivalService.js";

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
  zoneType: "Zero",
  classes: "",
};

export default function TeamsCategoriesPage() {
  const { activeFestival } = useAuth();
  const isPrathibothsava = activeFestival === "prathibothsava";
  const [teams, setTeams] = useState([]);
  const [categories, setCategories] = useState([]);
  const [teamForm, setTeamForm] = useState(EMPTY_TEAM);
  const [catForm, setCatForm] = useState(EMPTY_CAT);
  const [editingTeam, setEditingTeam] = useState(false);
  const [editingCat, setEditingCat] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  useEffect(() => {
    setTeams([]);
    setCategories([]);
    setTeamForm(EMPTY_TEAM);
    setCatForm(EMPTY_CAT);
    setEditingTeam(false);
    setEditingCat(false);
    setStatusMsg("");
    setErrorMsg("");

    const onSubErr = (err) => {
      if (err?.message) setErrorMsg(err.message);
    };
    const u1 = subscribePublicCollection(activeFestival, "teams", setTeams, 50, onSubErr);
    const u2 = subscribePublicCollection(
      activeFestival,
      "categories",
      (rows) => setCategories(sortCategoriesZoneFirst(rows)),
      50,
      onSubErr,
    );
    return () => {
      u1();
      u2();
    };
  }, [activeFestival]);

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
      const zone = ZONE_TYPES.includes(catForm.zoneType)
        ? catForm.zoneType
        : "Zero";
      await saveCategory(
        activeFestival,
        catForm.id,
        {
          ...catForm,
          zoneType: zone,
          name: zone,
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
        setStatusMsg(`Team "${confirmTarget.label}" removed.`);
      } else if (confirmTarget.kind === "category") {
        await deleteCategory(activeFestival, confirmTarget.id);
        if (editingCat && catForm.id === confirmTarget.id) {
          setCatForm(EMPTY_CAT);
          setEditingCat(false);
        }
        setStatusMsg(`Category "${confirmTarget.label}" removed.`);
      }
      setConfirmTarget(null);
    } catch (err) {
      setErrorMsg(err?.message || "Delete failed.");
      setConfirmTarget(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <AdminPageGuide
        stepLabel="Step 1 · Teams & Categories"
        summary="Create competing teams with student leaders and Zone categories (Zero, Ground, Mid, High) first. Every student and program connects to these."
        tips={[
          isPrathibothsava
            ? "Add each team with its color and student leadership (Boys Team Leader and Boys Asst. Team Leader)."
            : "Add each team with its color and student leadership (Boys & Girls Team Leaders and Asst. Team Leaders).",
          "Under Categories, select Zone Type (Zero, Ground, Mid, or High) and enter Classes Included.",
          "When at least one team and category are saved, tap Next: 2. Students & ID Cards.",
        ]}
        nextTo="/admin/students"
        nextLabel="2. Students & ID Cards"
      />

      <ActionFeedbackBanner
        status={statusMsg}
        error={errorMsg}
        onDismissStatus={() => setStatusMsg("")}
        onDismissError={() => setErrorMsg("")}
      />

      {/* TEAMS SECTION */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <LiquidGlassPanel
          as="form"
          onSubmit={handleSaveTeam}
          className="lg:col-span-4 rounded-2xl p-5 space-y-4 self-start"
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
                    <th className="px-4 py-2.5 text-right">Bonus / Ded</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-line)]">
                  {teams.map((t) => (
                    <tr
                      key={t.id}
                      className="hover:bg-[var(--color-surface-muted)]/60 transition-colors"
                    >
                      <td className="px-4 py-3 font-semibold">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-3 w-3 rounded-sm shrink-0"
                            style={{ backgroundColor: t.color }}
                          />
                          <span>{t.name}</span>
                        </div>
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
                        +{t.bonusPoints || 0} / -{t.deductionPoints || 0}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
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
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </LiquidGlassPanel>
      </section>

      {/* CATEGORIES SECTION */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12 border-t border-[var(--color-line)] pt-8">
        <LiquidGlassPanel
          as="form"
          onSubmit={handleSaveCategory}
          className="lg:col-span-4 rounded-2xl p-5 space-y-4 self-start"
        >
          <h2 className="text-base font-bold">
            {editingCat ? "Edit Category" : "Add Category"}
          </h2>

          <div>
            <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
              Zone Type
            </label>
            <select
              required
              value={catForm.zoneType || "Zero"}
              onChange={(e) =>
                setCatForm({ ...catForm, zoneType: e.target.value })
              }
              className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 min-h-[40px] text-sm font-semibold text-[var(--color-ink)]"
            >
              {ZONE_TYPES.map((zt) => (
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
              description="Create Zero, Ground, Mid, and High zone categories on the left."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--color-line)] text-xs text-[var(--color-ink-soft)]">
                  <tr>
                    <th className="px-4 py-2.5">Zone Type</th>
                    <th className="px-4 py-2.5">Classes</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-line)]">
                  {categories.map((c) => {
                    const zoneDisplay = ZONE_TYPES.includes(c.zoneType)
                      ? c.zoneType
                      : c.name || c.zoneType || "Zero";
                    const editZone = ZONE_TYPES.includes(c.zoneType)
                      ? c.zoneType
                      : c.zoneType === "Zero Ground Zone"
                        ? "Zero"
                        : c.zoneType === "General"
                          ? "High"
                          : "Ground";
                    return (
                      <tr
                        key={c.id}
                        className="hover:bg-[var(--color-surface-muted)]/60 transition-colors"
                      >
                        <td className="px-4 py-3 font-semibold text-[var(--color-sky-900)]">
                          {zoneDisplay}
                        </td>
                        <td className="px-4 py-3 text-xs text-[var(--color-ink-soft)]">
                          {c.classes || "—"}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setCatForm({
                                  id: c.id,
                                  zoneType: editZone,
                                  classes: c.classes || "",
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
                              onClick={() =>
                                setConfirmTarget({
                                  kind: "category",
                                  id: c.id,
                                  label: zoneDisplay,
                                })
                              }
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
        title={`Delete ${confirmTarget?.kind === "team" ? "Team" : "Category"} "${confirmTarget?.label || ""}"?`}
        message="Existing student or program references to this record may need updating afterward. This cannot be undone."
        confirmLabel="Delete"
        variant="danger"
        busy={confirmBusy}
        onCancel={() => setConfirmTarget(null)}
        onConfirm={runConfirmedDelete}
      />
    </div>
  );
}
