import { useEffect, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { LiquidGlassPanel } from "../../components/LiquidGlass.jsx";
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
  leaderName: "",
  bonusPoints: 0,
  deductionPoints: 0,
};

const EMPTY_CAT = {
  id: "",
  name: "",
  code: "",
  zoneType: "Age Group",
  classes: "",
  maxIndividualPrograms: 3,
  maxGroupPrograms: 2,
  sortOrder: 1,
};

export default function TeamsCategoriesPage() {
  const { activeFestival } = useAuth();
  const [teams, setTeams] = useState([]);
  const [categories, setCategories] = useState([]);
  const [teamForm, setTeamForm] = useState(EMPTY_TEAM);
  const [catForm, setCatForm] = useState(EMPTY_CAT);
  const [editingTeam, setEditingTeam] = useState(false);
  const [editingCat, setEditingCat] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    setTeams([]);
    setCategories([]);
    setTeamForm(EMPTY_TEAM);
    setCatForm(EMPTY_CAT);
    setEditingTeam(false);
    setEditingCat(false);
    setStatusMsg("");
    setErrorMsg("");

    const u1 = subscribePublicCollection(activeFestival, "teams", setTeams, 50);
    const u2 = subscribePublicCollection(
      activeFestival,
      "categories",
      (rows) => setCategories(sortCategoriesZoneFirst(rows)),
      50,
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
      await saveTeam(activeFestival, teamForm.id, teamForm, !editingTeam);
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
      await saveCategory(activeFestival, catForm.id, catForm, !editingCat);
      setCatForm({ ...EMPTY_CAT, sortOrder: categories.length + 1 });
      setEditingCat(false);
      setStatusMsg("Category saved.");
    } catch (err) {
      setErrorMsg(err?.message || "Failed to save category.");
    }
  };

  const handleQuickPresetCategory = async (preset) => {
    setStatusMsg("");
    setErrorMsg("");
    try {
      await saveCategory(
        activeFestival,
        preset.id,
        preset,
        !categories.some((c) => c.id === preset.id),
      );
      setStatusMsg(`${preset.name} saved.`);
    } catch (err) {
      setErrorMsg(err?.message || "Failed to create category.");
    }
  };

  const handleDeleteTeam = async (id) => {
    setStatusMsg("");
    setErrorMsg("");
    try {
      await deleteTeam(activeFestival, id);
      setStatusMsg("Team removed.");
    } catch (err) {
      setErrorMsg(err?.message || "Failed to delete team.");
    }
  };

  const handleDeleteCategory = async (id) => {
    setStatusMsg("");
    setErrorMsg("");
    try {
      await deleteCategory(activeFestival, id);
      setStatusMsg("Category removed.");
    } catch (err) {
      setErrorMsg(err?.message || "Failed to delete category.");
    }
  };

  return (
    <div className="space-y-8">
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

      {/* TEAMS SECTION */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <LiquidGlassPanel
          as="form"
          onSubmit={handleSaveTeam}
          className="lg:col-span-4 rounded-3xl p-5 space-y-4 self-start"
        >
          <h2 className="text-base font-bold">
            {editingTeam ? "Edit House / Team" : "Add House / Team"}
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
              className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Code
              </label>
              <input
                required
                value={teamForm.code}
                onChange={(e) =>
                  setTeamForm({
                    ...teamForm,
                    code: e.target.value.toUpperCase(),
                  })
                }
                placeholder="ANS"
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm font-mono"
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
                className="mt-1 h-9 w-full rounded-xl liquid-glass-input p-1"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
              House Captain / Coordinator
            </label>
            <input
              value={teamForm.leaderName}
              onChange={(e) =>
                setTeamForm({ ...teamForm, leaderName: e.target.value })
              }
              placeholder="Ustad Name"
              className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm"
            />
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
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm font-mono tabular-nums"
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
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl liquid-glass-pill-active px-4 py-2.5 text-xs font-semibold hover:brightness-105 whitespace-nowrap shrink-0"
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
                className="rounded-xl liquid-glass-input px-3 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            )}
          </div>
        </LiquidGlassPanel>

        <LiquidGlassPanel className="lg:col-span-8 rounded-3xl overflow-hidden self-start">
          <div className="border-b border-[var(--color-line)] px-5 py-3.5">
            <h3 className="text-sm font-bold">Teams ({teams.length})</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--color-line)] text-xs text-[var(--color-ink-soft)]">
                <tr>
                  <th className="px-4 py-2.5">Team</th>
                  <th className="px-4 py-2.5">Code</th>
                  <th className="px-4 py-2.5">Coordinator</th>
                  <th className="px-4 py-2.5 text-right">Bonus / Ded</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-line)]">
                {teams.map((t) => (
                  <tr key={t.id}>
                    <td className="px-4 py-3 font-semibold">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-3 w-3 rounded-sm shrink-0"
                          style={{ backgroundColor: t.color }}
                        />
                        <span>{t.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{t.code}</td>
                    <td className="px-4 py-3 text-xs text-[var(--color-ink-soft)]">
                      {t.leaderName || "—"}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                      +{t.bonusPoints || 0} / -{t.deductionPoints || 0}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setTeamForm(t);
                            setEditingTeam(true);
                          }}
                          aria-label={`Edit ${t.name}`}
                          className="rounded-lg p-1.5 text-[var(--color-ink-soft)] hover:bg-[var(--color-surface)]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTeam(t.id)}
                          aria-label={`Delete ${t.name}`}
                          className="rounded-lg p-1.5 text-[var(--color-rose-700)] hover:bg-[var(--color-rose-100)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {teams.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-6 text-center text-xs text-[var(--color-ink-soft)]"
                    >
                      No teams added yet.
                    </td>
                  </tr>
                )}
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
          className="lg:col-span-4 rounded-3xl p-5 space-y-4 self-start"
        >
          <h2 className="text-base font-bold">
            {editingCat ? "Edit Category" : "Add Age / Class Category"}
          </h2>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Category Name
              </label>
              <input
                required
                value={catForm.name}
                onChange={(e) =>
                  setCatForm({ ...catForm, name: e.target.value })
                }
                placeholder="Sub Junior"
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Code
              </label>
              <input
                required
                value={catForm.code}
                onChange={(e) =>
                  setCatForm({
                    ...catForm,
                    code: e.target.value.toUpperCase(),
                  })
                }
                placeholder="SJ"
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Category Tier
              </label>
              <select
                value={catForm.zoneType || "Age Group"}
                onChange={(e) =>
                  setCatForm({ ...catForm, zoneType: e.target.value })
                }
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-xs font-semibold text-[var(--color-ink)]"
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
                placeholder="Classes 1 – 3"
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Max Indiv
              </label>
              <input
                type="number"
                min={0}
                value={catForm.maxIndividualPrograms}
                onChange={(e) =>
                  setCatForm({
                    ...catForm,
                    maxIndividualPrograms: Number(e.target.value),
                  })
                }
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Max Group
              </label>
              <input
                type="number"
                min={0}
                value={catForm.maxGroupPrograms}
                onChange={(e) =>
                  setCatForm({
                    ...catForm,
                    maxGroupPrograms: Number(e.target.value),
                  })
                }
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Order
              </label>
              <input
                type="number"
                min={0}
                value={catForm.sortOrder}
                onChange={(e) =>
                  setCatForm({
                    ...catForm,
                    sortOrder: Number(e.target.value),
                  })
                }
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl liquid-glass-pill-active px-4 py-2.5 text-xs font-semibold hover:brightness-105 whitespace-nowrap shrink-0"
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
                className="rounded-xl liquid-glass-input px-3 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            )}
          </div>
        </LiquidGlassPanel>

        <LiquidGlassPanel className="lg:col-span-8 rounded-3xl overflow-hidden self-start">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-line)] px-5 py-3.5">
            <h3 className="text-sm font-bold">
              Categories ({categories.length})
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              {!categories.some((c) => c.zoneType === "Zero Ground Zone") && (
                <button
                  type="button"
                  onClick={() =>
                    handleQuickPresetCategory({
                      id: "cat_zeroground",
                      name: "Zero Ground Zone",
                      code: "ZG",
                      zoneType: "Zero Ground Zone",
                      classes: "KG & Pre-Primary",
                      maxIndividualPrograms: 2,
                      maxGroupPrograms: 1,
                      sortOrder: 0,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-xl liquid-glass-input px-3 py-1.5 text-[11px] font-semibold text-[var(--color-sky-700)] hover:border-[var(--color-sky-700)] whitespace-nowrap"
                >
                  <Plus className="h-3 w-3" />
                  <span>Add Zero Ground</span>
                </button>
              )}
              {!categories.some((c) => c.zoneType === "General") && (
                <button
                  type="button"
                  onClick={() =>
                    handleQuickPresetCategory({
                      id: "cat_general",
                      name: "General",
                      code: "GEN",
                      zoneType: "General",
                      classes: "All Classes (Open)",
                      maxIndividualPrograms: 3,
                      maxGroupPrograms: 2,
                      sortOrder: categories.length + 1,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-xl liquid-glass-input px-3 py-1.5 text-[11px] font-semibold text-[var(--color-sky-700)] hover:border-[var(--color-sky-700)] whitespace-nowrap"
                >
                  <Plus className="h-3 w-3" />
                  <span>Add General Category</span>
                </button>
              )}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--color-line)] text-xs text-[var(--color-ink-soft)]">
                <tr>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5">Tier</th>
                  <th className="px-4 py-2.5">Code</th>
                  <th className="px-4 py-2.5">Classes</th>
                  <th className="px-4 py-2.5 text-right">Limits (Ind / Grp)</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-line)]">
                {categories.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-semibold">{c.name}</td>
                    <td className="px-4 py-3 text-xs font-semibold text-[var(--color-sky-700)]">
                      {c.zoneType || "Age Group"}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{c.code}</td>
                    <td className="px-4 py-3 text-xs text-[var(--color-ink-soft)]">
                      {c.classes || "—"}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                      {c.maxIndividualPrograms} / {c.maxGroupPrograms}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setCatForm({
                              ...c,
                              zoneType: c.zoneType || "Age Group",
                            });
                            setEditingCat(true);
                          }}
                          aria-label={`Edit ${c.name}`}
                          className="rounded-lg p-1.5 text-[var(--color-ink-soft)] hover:bg-[var(--color-surface)]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCategory(c.id)}
                          aria-label={`Delete ${c.name}`}
                          className="rounded-lg p-1.5 text-[var(--color-rose-700)] hover:bg-[var(--color-rose-100)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {categories.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-6 text-center text-xs text-[var(--color-ink-soft)]"
                    >
                      No categories added yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </LiquidGlassPanel>
      </section>
    </div>
  );
}
