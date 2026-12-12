import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, Pencil, Plus, Shuffle, Trash2, Users } from "lucide-react";
import { LiquidGlassPanel } from "../../components/LiquidGlass.jsx";
import { useAuth } from "../../lib/authContext.jsx";
import {
  STAGE_ZONES,
  deleteProgram,
  deleteRegistration,
  getDefaultSettings,
  listCollectionOnce,
  saveProgram,
  saveRegistration,
  subscribePublicCollection,
  subscribeSettings,
} from "../../lib/festivalService.js";
import {
  exportBatchCallListPdf,
  exportGreenRoomSignSheetPdf,
  exportProgramCallSheetPdf,
  exportProgramParticipationRegisterPdf,
} from "../../lib/festivalExports.js";

const EMPTY_PROGRAM = {
  id: "",
  name: "",
  code: "",
  type: "individual",
  categoryId: "",
  zoneType: "Age Group",
  stageZone: "Stage",
  gender: "Mixed",
  stageName: "",
  scheduledTime: "",
  maxParticipantsPerTeam: 2,
  groupSize: 1,
  isStageItem: true,
  status: "upcoming",
};

const CODE_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

export default function ProgramsEntriesPage() {
  const { activeFestival } = useAuth();
  const [settings, setSettings] = useState(() =>
    getDefaultSettings(activeFestival),
  );
  const [programs, setPrograms] = useState([]);
  const [categories, setCategories] = useState([]);
  const [teams, setTeams] = useState([]);
  const [students, setStudents] = useState([]);
  const [registrations, setRegistrations] = useState([]);

  const [programForm, setProgramForm] = useState(EMPTY_PROGRAM);
  const [editingProg, setEditingProg] = useState(false);

  const [selectedProgramId, setSelectedProgramId] = useState("");
  const [regTeamId, setRegTeamId] = useState("");
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [entryLabel, setEntryLabel] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const loadProtectedData = useCallback(async () => {
    try {
      const [stuRows, regRows] = await Promise.all([
        listCollectionOnce(activeFestival, "students", [], 500),
        listCollectionOnce(activeFestival, "registrations", [], 500),
      ]);
      setStudents(stuRows);
      setRegistrations(regRows);
    } catch (err) {
      setErrorMsg(err?.message || "Failed to load students and registrations.");
    }
  }, [activeFestival]);

  useEffect(() => {
    setPrograms([]);
    setCategories([]);
    setTeams([]);
    setStudents([]);
    setRegistrations([]);
    setSelectedProgramId("");
    setRegTeamId("");
    setSelectedStudentIds([]);
    setStatusMsg("");
    setErrorMsg("");

    const u0 = subscribeSettings(activeFestival, setSettings);
    const u1 = subscribePublicCollection(activeFestival, "programs", (rows) => {
      const sorted = [...rows].sort((a, b) =>
        String(a.code || "").localeCompare(String(b.code || ""), undefined, {
          numeric: true,
        }),
      );
      setPrograms(sorted);
      setSelectedProgramId((prev) =>
        sorted.some((p) => p.id === prev) ? prev : sorted[0]?.id || "",
      );
    });
    const u2 = subscribePublicCollection(activeFestival, "categories", (rows) =>
      setCategories(
        [...rows].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
      ),
    );
    const u3 = subscribePublicCollection(activeFestival, "teams", setTeams);
    loadProtectedData();
    return () => {
      u0();
      u1();
      u2();
      u3();
    };
  }, [activeFestival, loadProtectedData]);

  useEffect(() => {
    if (teams.length > 0 && !teams.some((t) => t.id === regTeamId)) {
      setRegTeamId(teams[0].id);
    }
  }, [teams, regTeamId]);

  const catsMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );
  const teamsMap = useMemo(
    () => new Map(teams.map((t) => [t.id, t])),
    [teams],
  );

  const selectedProgram = useMemo(
    () => programs.find((p) => p.id === selectedProgramId) || null,
    [programs, selectedProgramId],
  );

  const programRegistrations = useMemo(
    () => registrations.filter((r) => r.programId === selectedProgramId),
    [registrations, selectedProgramId],
  );

  const eligibleStudents = useMemo(() => {
    if (!selectedProgram) return [];
    const progCategory = catsMap.get(selectedProgram.categoryId);
    const isOpenGeneral =
      selectedProgram.categoryId === "general" ||
      selectedProgram.type === "general" ||
      selectedProgram.zoneType === "General" ||
      progCategory?.zoneType === "General";
    return students.filter((s) => {
      if (regTeamId && s.teamId !== regTeamId) return false;
      if (!isOpenGeneral && s.categoryId !== selectedProgram.categoryId) {
        return false;
      }
      if (
        selectedProgram.gender &&
        selectedProgram.gender !== "Mixed" &&
        s.gender !== selectedProgram.gender
      ) {
        return false;
      }
      return true;
    });
  }, [students, regTeamId, selectedProgram, catsMap]);

  const handleSaveProgram = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setStatusMsg("");
    try {
      const selectedCat = catsMap.get(programForm.categoryId);
      const catName =
        programForm.categoryId === "general"
          ? "General"
          : selectedCat?.name || "";
      const derivedZoneType =
        programForm.categoryId === "general" || programForm.type === "general"
          ? "General"
          : selectedCat?.zoneType || programForm.zoneType || "Age Group";
      const id = await saveProgram(
        activeFestival,
        programForm.id,
        {
          ...programForm,
          categoryName: catName,
          zoneType: derivedZoneType,
          stageZone:
            programForm.stageZone ||
            (programForm.isStageItem === false ? "Off Stage" : "Stage"),
        },
        !editingProg,
      );
      setProgramForm(EMPTY_PROGRAM);
      setEditingProg(false);
      setSelectedProgramId(id);
      setStatusMsg("Program saved.");
    } catch (err) {
      setErrorMsg(err?.message || "Failed to save program.");
    }
  };

  const handleAddRegistration = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setStatusMsg("");
    if (!selectedProgram || !regTeamId || selectedStudentIds.length === 0) {
      setErrorMsg("Select a program, team, and at least one student.");
      return;
    }

    const existingTeamEntries = programRegistrations.filter(
      (r) => r.teamId === regTeamId,
    );
    if (
      existingTeamEntries.length >=
      (selectedProgram.maxParticipantsPerTeam || 2)
    ) {
      setErrorMsg(
        `Team limit reached: max ${selectedProgram.maxParticipantsPerTeam} entries per team for this event.`,
      );
      return;
    }

    try {
      const chosenStudents = students.filter((s) =>
        selectedStudentIds.includes(s.id),
      );
      const nextLetter =
        CODE_LETTERS[programRegistrations.length % CODE_LETTERS.length] || "A";

      await saveRegistration(
        activeFestival,
        null,
        {
          programId: selectedProgram.id,
          teamId: regTeamId,
          categoryId: selectedProgram.categoryId,
          studentIds: chosenStudents.map((s) => s.id),
          studentNames: chosenStudents.map((s) => s.name),
          chestNumbers: chosenStudents.map((s) => s.chestNo),
          entryLabel:
            entryLabel.trim() ||
            chosenStudents.map((s) => s.name).join(", "),
          codeLetter: nextLetter,
        },
        true,
      );

      setSelectedStudentIds([]);
      setEntryLabel("");
      setStatusMsg("Participant entry registered.");
      await loadProtectedData();
    } catch (err) {
      setErrorMsg(err?.message || "Failed to register participant entry.");
    }
  };

  const handleShuffleCodeLetters = async () => {
    if (programRegistrations.length === 0) return;
    setErrorMsg("");
    setStatusMsg("");
    try {
      const letters = programRegistrations.map(
        (_, i) => CODE_LETTERS[i] || `C${i + 1}`,
      );
      for (let i = letters.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [letters[i], letters[j]] = [letters[j], letters[i]];
      }
      await Promise.all(
        programRegistrations.map((reg, idx) =>
          saveRegistration(
            activeFestival,
            reg.id,
            { ...reg, codeLetter: letters[idx] },
            false,
          ),
        ),
      );
      setStatusMsg("Blind judging code letters randomized.");
      await loadProtectedData();
    } catch (err) {
      setErrorMsg(err?.message || "Failed to shuffle code letters.");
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
        <div className="rounded-xl border border-[var(--color-rose-500)]/40 bg-[var(--color-rose-100)] px-4 py-2.5 text-xs font-semibold text-[var(--color-rose-700)]">
          {errorMsg}
        </div>
      )}

      {/* Program Builder */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <LiquidGlassPanel
          as="form"
          onSubmit={handleSaveProgram}
          className="lg:col-span-4 rounded-3xl p-5 space-y-3.5 self-start"
        >
          <h2 className="text-base font-bold">
            {editingProg ? "Edit Program" : "Add Competition Program"}
          </h2>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Program Name
              </label>
              <input
                required
                value={programForm.name}
                onChange={(e) =>
                  setProgramForm({ ...programForm, name: e.target.value })
                }
                placeholder="Qira'at Recitation"
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Code
              </label>
              <input
                required
                value={programForm.code}
                onChange={(e) =>
                  setProgramForm({
                    ...programForm,
                    code: e.target.value.toUpperCase(),
                  })
                }
                placeholder="P-01"
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Program Type
              </label>
              <select
                value={programForm.type}
                onChange={(e) =>
                  setProgramForm({ ...programForm, type: e.target.value })
                }
                className="mt-1 w-full rounded-xl liquid-glass-input px-2.5 py-2 text-xs font-medium"
              >
                <option value="individual">Individual</option>
                <option value="group">Group</option>
                <option value="general">General (Open)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Category
              </label>
              <select
                required
                value={programForm.categoryId}
                onChange={(e) => {
                  const cid = e.target.value;
                  const catObj = catsMap.get(cid);
                  setProgramForm({
                    ...programForm,
                    categoryId: cid,
                    zoneType:
                      cid === "general"
                        ? "General"
                        : catObj?.zoneType || "Age Group",
                  });
                }}
                className="mt-1 w-full rounded-xl liquid-glass-input px-2.5 py-2 text-xs font-medium"
              >
                <option value="">Select Category</option>
                <option value="general">General (Open All Ages)</option>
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
                Stage Format
              </label>
              <select
                value={programForm.stageZone || "Stage"}
                onChange={(e) =>
                  setProgramForm({
                    ...programForm,
                    stageZone: e.target.value,
                    isStageItem: e.target.value === "Stage",
                  })
                }
                className="mt-1 w-full rounded-xl liquid-glass-input px-2.5 py-2 text-xs font-medium"
              >
                {STAGE_ZONES.map((sz) => (
                  <option key={sz} value={sz}>
                    {sz}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Gender / Wing
              </label>
              <select
                value={programForm.gender}
                onChange={(e) =>
                  setProgramForm({ ...programForm, gender: e.target.value })
                }
                className="mt-1 w-full rounded-xl liquid-glass-input px-2.5 py-2 text-xs font-medium"
              >
                <option value="Mixed">Mixed</option>
                <option value="Boys">Boys</option>
                <option value="Girls">Girls</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Max / Team
              </label>
              <input
                type="number"
                min={1}
                max={50}
                value={programForm.maxParticipantsPerTeam}
                onChange={(e) =>
                  setProgramForm({
                    ...programForm,
                    maxParticipantsPerTeam: Number(e.target.value),
                  })
                }
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Group Size
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={programForm.groupSize}
                onChange={(e) =>
                  setProgramForm({
                    ...programForm,
                    groupSize: Number(e.target.value),
                  })
                }
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
              Stage / Venue
            </label>
            <input
              value={programForm.stageName}
              onChange={(e) =>
                setProgramForm({ ...programForm, stageName: e.target.value })
              }
              placeholder="Stage 1 — Courtyard"
              className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl liquid-glass-pill-active px-4 py-2 text-xs font-semibold hover:brightness-105"
            >
              <Plus className="h-4 w-4" />
              <span>{editingProg ? "Update Program" : "Add Program"}</span>
            </button>
            {editingProg && (
              <button
                type="button"
                onClick={() => {
                  setProgramForm(EMPTY_PROGRAM);
                  setEditingProg(false);
                }}
                className="rounded-xl liquid-glass-input px-3 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
            )}
          </div>
        </LiquidGlassPanel>

        <LiquidGlassPanel className="lg:col-span-8 rounded-3xl overflow-hidden self-start">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-line)] px-5 py-3.5">
            <h3 className="text-sm font-bold">
              Programs Catalog ({programs.length})
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={programs.length === 0}
                onClick={() =>
                  exportBatchCallListPdf(
                    programs,
                    registrations,
                    teamsMap,
                    settings,
                  )
                }
                className="inline-flex items-center gap-1 rounded-xl liquid-glass-input px-2.5 py-1.5 text-[11px] font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap"
              >
                <Download className="h-3 w-3" />
                <span>Master Call List PDF</span>
              </button>
              <button
                type="button"
                disabled={programs.length === 0}
                onClick={() =>
                  exportProgramParticipationRegisterPdf(
                    programs,
                    registrations,
                    teamsMap,
                    catsMap,
                    settings,
                  )
                }
                className="inline-flex items-center gap-1 rounded-xl liquid-glass-input px-2.5 py-1.5 text-[11px] font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-50 whitespace-nowrap"
              >
                <Download className="h-3 w-3" />
                <span>Participation Register PDF</span>
              </button>
            </div>
          </div>
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--color-line)] text-xs text-[var(--color-ink-soft)]">
                <tr>
                  <th className="px-4 py-2.5">Code</th>
                  <th className="px-4 py-2.5">Program</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-line)]">
                {programs.map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => setSelectedProgramId(p.id)}
                    className={`cursor-pointer transition-colors ${
                      selectedProgramId === p.id
                        ? "bg-sky-100/70 dark:bg-sky-900/35"
                        : "hover:bg-[var(--color-surface)]"
                    }`}
                  >
                    <td className="px-4 py-2.5 font-mono text-xs font-bold">
                      {p.code}
                    </td>
                    <td className="px-4 py-2.5 font-medium">{p.name}</td>
                    <td className="px-4 py-2.5 text-xs text-[var(--color-ink-soft)]">
                      {p.categoryName || "General"} ·{" "}
                      <span className="text-[var(--color-sky-700)] font-semibold">
                        {p.stageZone ||
                          (p.isStageItem === false ? "Off Stage" : "Stage")}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-xs capitalize">{p.type}</td>
                    <td
                      className="px-4 py-2.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <select
                        value={p.status || "upcoming"}
                        onChange={async (e) => {
                          setErrorMsg("");
                          try {
                            await saveProgram(
                              activeFestival,
                              p.id,
                              { ...p, status: e.target.value },
                              false,
                            );
                          } catch (err) {
                            setErrorMsg(err?.message || "Failed to update program status.");
                          }
                        }}
                        aria-label={`Status for ${p.name}`}
                        className="rounded-xl liquid-glass-input px-2 py-1 font-mono text-[11px] font-semibold text-[var(--color-sky-700)]"
                      >
                        <option value="upcoming">Upcoming</option>
                        <option value="ongoing">Ongoing</option>
                        <option value="completed">Completed</option>
                      </select>
                    </td>
                    <td
                      className="px-4 py-2.5 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setProgramForm({
                              ...p,
                              stageZone:
                                p.stageZone ||
                                (p.isStageItem === false ? "Off Stage" : "Stage"),
                              zoneType: p.zoneType || "Age Group",
                            });
                            setEditingProg(true);
                          }}
                          aria-label={`Edit ${p.name}`}
                          className="rounded-lg p-1 text-[var(--color-ink-soft)] hover:bg-[var(--color-surface)]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            setErrorMsg("");
                            try {
                              await deleteProgram(activeFestival, p.id);
                              setStatusMsg("Program deleted.");
                            } catch (err) {
                              setErrorMsg(err?.message || "Failed to delete program.");
                            }
                          }}
                          aria-label={`Delete ${p.name}`}
                          className="rounded-lg p-1 text-[var(--color-rose-700)] hover:bg-[var(--color-rose-100)]"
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
        </LiquidGlassPanel>
      </section>

      {/* Participant Registrations & Code Letters */}
      <LiquidGlassPanel as="section" className="rounded-3xl p-6 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--color-line)] pb-4">
          <div>
            <h2 className="text-base font-bold flex items-center gap-2">
              <Users className="h-4 w-4 text-[var(--color-sky-700)]" />
              <span>Participant Registration &amp; Blind Code Letters</span>
            </h2>
            <p className="text-xs text-[var(--color-ink-soft)]">
              Assign students to events and randomize blind judging code letters.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedProgramId}
              onChange={(e) => {
                setSelectedProgramId(e.target.value);
                setSelectedStudentIds([]);
              }}
              aria-label="Select program"
              className="rounded-xl liquid-glass-input px-3 py-2 text-xs font-semibold"
            >
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.name} ({p.categoryName || "General"})
                </option>
              ))}
            </select>

            {programRegistrations.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    exportProgramCallSheetPdf(
                      selectedProgram,
                      programRegistrations,
                      teamsMap,
                      settings,
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-input px-3 py-2 text-xs font-semibold hover:border-[var(--color-sky-700)]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Call Sheet PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportGreenRoomSignSheetPdf(
                      selectedProgram,
                      programRegistrations,
                      teamsMap,
                      settings,
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-input px-3 py-2 text-xs font-semibold hover:border-[var(--color-sky-700)]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Green Room Sign PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleShuffleCodeLetters}
                  className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-input px-3 py-2 text-xs font-semibold hover:border-[var(--color-sky-700)]"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  <span>Shuffle Code Letters</span>
                </button>
              </>
            )}
          </div>
        </div>

        <form
          onSubmit={handleAddRegistration}
          className="grid grid-cols-1 gap-4 md:grid-cols-12 items-end"
        >
          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
              Team
            </label>
            <select
              value={regTeamId}
              onChange={(e) => {
                setRegTeamId(e.target.value);
                setSelectedStudentIds([]);
              }}
              className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-xs font-medium"
            >
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4">
            <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
              Eligible Students ({eligibleStudents.length})
            </label>
            <select
              multiple={selectedProgram?.type === "group"}
              value={
                selectedProgram?.type === "group"
                  ? selectedStudentIds
                  : selectedStudentIds[0] || ""
              }
              onChange={(e) => {
                if (selectedProgram?.type === "group") {
                  const vals = Array.from(e.target.selectedOptions).map(
                    (o) => o.value,
                  );
                  setSelectedStudentIds(vals);
                } else {
                  setSelectedStudentIds(e.target.value ? [e.target.value] : []);
                }
              }}
              className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-xs"
            >
              {selectedProgram?.type !== "group" && (
                <option value="">Select Student</option>
              )}
              {eligibleStudents.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.chestNo} — {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
              Group / Entry Label (optional)
            </label>
            <input
              value={entryLabel}
              onChange={(e) => setEntryLabel(e.target.value)}
              placeholder={
                selectedProgram?.type === "group"
                  ? "e.g. Al-Ansar Team A"
                  : "Auto from student"
              }
              className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-xs"
            />
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              className="w-full rounded-xl liquid-glass-pill-active px-4 py-2 text-xs font-semibold hover:brightness-105"
            >
              Register Entry
            </button>
          </div>
        </form>

        <div className="overflow-x-auto border-t border-[var(--color-line)] pt-4">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--color-line)] text-xs text-[var(--color-ink-soft)]">
              <tr>
                <th className="px-4 py-2.5">Code Letter</th>
                <th className="px-4 py-2.5">Participant / Group</th>
                <th className="px-4 py-2.5">Chest No(s)</th>
                <th className="px-4 py-2.5">Team</th>
                <th className="px-4 py-2.5 text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-line)]">
              {programRegistrations.map((reg) => (
                <tr key={reg.id}>
                  <td className="px-4 py-2.5 font-mono text-xs font-bold text-[var(--color-gold-700)]">
                    {reg.codeLetter || "—"}
                  </td>
                  <td className="px-4 py-2.5 font-medium">
                    {reg.entryLabel || (reg.studentNames || []).join(", ")}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-[var(--color-ink-soft)]">
                    {(reg.chestNumbers || []).join(", ")}
                  </td>
                  <td className="px-4 py-2.5 text-xs">
                    {teamsMap.get(reg.teamId)?.name || reg.teamId}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={async () => {
                        setErrorMsg("");
                        try {
                          await deleteRegistration(activeFestival, reg.id);
                          await loadProtectedData();
                        } catch (err) {
                          setErrorMsg(err?.message || "Failed to remove entry.");
                        }
                      }}
                      aria-label="Delete registration"
                      className="rounded-lg p-1.5 text-[var(--color-rose-700)] hover:bg-[var(--color-rose-100)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
              {programRegistrations.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-6 text-center text-xs text-[var(--color-ink-soft)]"
                  >
                    No entries registered for this program yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </LiquidGlassPanel>
    </div>
  );
}
