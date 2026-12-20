import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Award,
  Calendar,
  Clock,
  ImagePlus,
  KeyRound,
  Lock,
  MapPin,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Unlock,
  Users,
} from "lucide-react";
import AdminPageGuide from "../../components/AdminPageGuide.jsx";
import { LiquidGlassPanel } from "../../components/LiquidGlass.jsx";
import { getLogoFrameClasses } from "../../components/PublicIdentityHeader.jsx";
import { ActionFeedbackBanner, ConfirmModal } from "../../components/UiPrimitives.jsx";
import { useAdminFestivalData } from "../../lib/adminDataContext.jsx";
import { useAuth } from "../../lib/authContext.jsx";
import {
  AWARD_SCOPE_MODES,
  FESTIVAL_EDITIONS,
  LOGO_SHAPES,
  deleteLogo,
  formatAwardScopeLabel,
  getDefaultSettings,
  recalculateAllFestivalResults,
  resolveFestivalZones,
  saveLogo,
  saveSettings,
  syncAllStudentReferencesAcrossFestival,
} from "../../lib/festivalService.js";
import { safeImageSource } from "../../lib/securityFirewall.js";
import { dispatchLoadingEffectReplay } from "../../lib/entranceSequence.ts";

function resizeLogoToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file."));
      img.onload = () => {
        const maxDim = 320;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        let dataUrl = canvas.toDataURL("image/webp", 0.88);
        if (dataUrl.length > 135000) {
          dataUrl = canvas.toDataURL("image/jpeg", 0.8);
        }
        if (dataUrl.length > 140000) {
          reject(
            new Error(
              "Image is still too large after compression. Please use a smaller file or image URL.",
            ),
          );
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

export default function InstitutionSettingsPage() {
  const { activeFestival, isPrimarySuperAdmin, switchActiveFestival } = useAuth();
  const {
    settings: liveSettings,
    logos,
    programs,
    markEntries,
    results,
    teams,
    students,
    registrations,
  } = useAdminFestivalData();

  const [form, setFormState] = useState(() => liveSettings || getDefaultSettings(activeFestival));
  const [isDirty, setIsDirty] = useState(false);
  const dirtyRef = useRef(false);
  const lastEditionRef = useRef(activeFestival);

  const [extraLogoUrl, setExtraLogoUrl] = useState("");
  const [extraLogoShape, setExtraLogoShape] = useState("circle");
  const [extraLogoLabel, setExtraLogoLabel] = useState("");
  const [extraLogoBusy, setExtraLogoBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [syncingRefs, setSyncingRefs] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [logoError, setLogoError] = useState("");
  const [orgLogoError, setOrgLogoError] = useState("");
  const [extraLogoError, setExtraLogoError] = useState("");
  const [confirmState, setConfirmState] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const setForm = (updater) => {
    dirtyRef.current = true;
    setIsDirty(true);
    setFormState(updater);
  };

  useEffect(() => {
    lastEditionRef.current = activeFestival;
    dirtyRef.current = false;
    setIsDirty(false);
    setFormState(liveSettings || getDefaultSettings(activeFestival));
    setExtraLogoUrl("");
    setExtraLogoLabel("");
    setExtraLogoShape("circle");
    setSavedMsg("");
    setErrorMsg("");
    setLogoError("");
    setOrgLogoError("");
    setExtraLogoError("");
  }, [activeFestival]);

  // Only hydrate live Firestore settings updates when user has no unsaved local edits
  useEffect(() => {
    if (lastEditionRef.current !== activeFestival) return;
    if (!dirtyRef.current && liveSettings) {
      setFormState(liveSettings);
    }
  }, [activeFestival, liveSettings]);

  const pointRuleChanged = useMemo(() => {
    if (!liveSettings) return false;
    return (
      Number(form.firstPlacePoints ?? 10) !== Number(liveSettings.firstPlacePoints ?? 10) ||
      Number(form.secondPlacePoints ?? 7) !== Number(liveSettings.secondPlacePoints ?? 7) ||
      Number(form.thirdPlacePoints ?? 4) !== Number(liveSettings.thirdPlacePoints ?? 4) ||
      Number(form.groupFirstPoints ?? 10) !== Number(liveSettings.groupFirstPoints ?? 10) ||
      Number(form.groupSecondPoints ?? 7) !== Number(liveSettings.groupSecondPoints ?? 7) ||
      Number(form.groupThirdPoints ?? 4) !== Number(liveSettings.groupThirdPoints ?? 4)
    );
  }, [form, liveSettings]);

  const handleLogoFileChange = async (e, targetField = "logoUrl") => {
    const file = e.target.files?.[0];
    if (!file) return;
    const setErr = targetField === "organizationLogoUrl" ? setOrgLogoError : setLogoError;
    setErr("");
    if (file.type === "image/svg+xml" || !file.type.startsWith("image/")) {
      setErr("Blocked by firewall: Please choose a PNG, JPG, or WebP raster image.");
      e.target.value = "";
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErr("Image file must be smaller than 10 MB.");
      e.target.value = "";
      return;
    }
    try {
      const dataUrl = await resizeLogoToDataUrl(file);
      setForm((prev) => ({ ...prev, [targetField]: dataUrl }));
    } catch (err) {
      setErr(err?.message || "Failed to load logo image.");
    } finally {
      e.target.value = "";
    }
  };

  const handleExtraLogoFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setExtraLogoError("");
    if (file.type === "image/svg+xml" || !file.type.startsWith("image/")) {
      setExtraLogoError("Blocked by firewall: Please choose a PNG, JPG, or WebP raster image.");
      e.target.value = "";
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setExtraLogoError("Image file must be smaller than 10 MB.");
      e.target.value = "";
      return;
    }
    try {
      const dataUrl = await resizeLogoToDataUrl(file);
      setExtraLogoUrl(dataUrl);
    } catch (err) {
      setExtraLogoError(err?.message || "Failed to load logo image.");
    } finally {
      e.target.value = "";
    }
  };

  const handleAddExtraLogo = async () => {
    if (logos.length >= 8) {
      setExtraLogoError("You can add up to 8 additional logos per festival.");
      return;
    }
    setExtraLogoError("");
    setSavedMsg("");
    setExtraLogoBusy(true);
    try {
      await saveLogo(
        activeFestival,
        "",
        {
          url: extraLogoUrl,
          shape: extraLogoShape,
          label: extraLogoLabel,
          sortOrder: logos.length,
        },
        true,
      );
      setExtraLogoUrl("");
      setExtraLogoLabel("");
      setExtraLogoShape("circle");
      setSavedMsg("Additional logo added and synced to public header.");
    } catch (err) {
      setExtraLogoError(err?.message || "Failed to add logo.");
    } finally {
      setExtraLogoBusy(false);
    }
  };

  const handleUpdateExtraLogoShape = async (logo, newShape) => {
    setExtraLogoError("");
    try {
      await saveLogo(activeFestival, logo.id, { ...logo, shape: newShape }, false);
    } catch (err) {
      setExtraLogoError(err?.message || "Failed to update logo frame.");
    }
  };

  const handleMoveExtraLogo = async (index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= logos.length) return;
    setExtraLogoError("");
    try {
      const a = logos[index];
      const b = logos[target];
      await Promise.all([
        saveLogo(activeFestival, a.id, { ...a, sortOrder: target }, false),
        saveLogo(activeFestival, b.id, { ...b, sortOrder: index }, false),
      ]);
    } catch (err) {
      setExtraLogoError(err?.message || "Failed to reorder logos.");
    }
  };

  const handleDiscardChanges = () => {
    dirtyRef.current = false;
    setIsDirty(false);
    setFormState(liveSettings || getDefaultSettings(activeFestival));
    setSavedMsg("Reverted unsaved settings changes.");
    setErrorMsg("");
  };

  const handleSaveSettingsOnly = async (e, andRecalculate = false) => {
    if (e?.preventDefault) e.preventDefault();
    setSaving(true);
    if (andRecalculate) setRecalculating(true);
    setSavedMsg("");
    setErrorMsg("");
    try {
      await saveSettings(activeFestival, form);
      dirtyRef.current = false;
      setIsDirty(false);

      if (andRecalculate) {
        const stats = await recalculateAllFestivalResults(activeFestival, {
          programs,
          markEntries,
          results,
          settings: form,
          teams,
          students,
          registrations,
        });
        setSavedMsg(
          `Settings saved and recalculated ${stats.updatedResults} result${stats.updatedResults === 1 ? "" : "s"} & ${stats.updatedMarks} mark entr${stats.updatedMarks === 1 ? "y" : "ies"}.`,
        );
      } else {
        setSavedMsg(
          `Settings saved for ${FESTIVAL_EDITIONS[activeFestival]?.label || activeFestival}. Public Results Hub updated automatically.`,
        );
      }
    } catch (err) {
      setErrorMsg(err?.message || "Failed to save settings.");
    } finally {
      setSaving(false);
      setRecalculating(false);
    }
  };

  const handleSubmit = (e) => handleSaveSettingsOnly(e, false);

  const handleSyncReferences = async () => {
    if (syncingRefs) return;
    setSyncingRefs(true);
    setSavedMsg("");
    setErrorMsg("");
    try {
      const stats = await syncAllStudentReferencesAcrossFestival(activeFestival);
      setSavedMsg(
        `Synced ${stats.updatedRegistrations} registration${
          stats.updatedRegistrations === 1 ? "" : "s"
        } and ${stats.updatedResults} result${
          stats.updatedResults === 1 ? "" : "s"
        } from the live Students & Teams directory.`,
      );
    } catch (err) {
      setErrorMsg(err?.message || "Failed to sync student & result references.");
    } finally {
      setSyncingRefs(false);
    }
  };

  const runConfirmedAction = async () => {
    if (!confirmState) return;
    setConfirmBusy(true);
    try {
      if (confirmState.type === "switchEdition") {
        setSwitching(true);
        setSavedMsg("");
        setErrorMsg("");
        await switchActiveFestival(confirmState.targetId);
        setSavedMsg(
          `Active edition switched to ${FESTIVAL_EDITIONS[confirmState.targetId]?.label}. Zero data carried over; public portal updated automatically.`,
        );
      } else if (confirmState.type === "deleteLogo") {
        setExtraLogoError("");
        await deleteLogo(activeFestival, confirmState.logoId);
        setSavedMsg("Additional logo removed.");
      }
      setConfirmState(null);
    } catch (err) {
      if (confirmState.type === "deleteLogo") {
        setExtraLogoError(err?.message || "Failed to remove logo.");
      } else {
        setErrorMsg(err?.message || "Action failed.");
      }
      setConfirmState(null);
    } finally {
      setSwitching(false);
      setConfirmBusy(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
          Settings &amp; Logos
        </h2>
        <p className="text-xs text-[var(--color-ink-soft)]">
          Each festival edition maintains its own independent configuration, logos, teams, participants, results, and ledger.
        </p>
      </div>

      <AdminPageGuide
        stepLabel="Settings · Name, Logos & Point Rules"
        summary="Customize what visitors see on the public website and how placement points are awarded when you enter marks."
        tips={[
          "Update your display name, festival title, year, venue, and dates.",
          "Upload your primary logo and add multiple partner/host logos below (Circle, Square, Rounded Square, Rectangle, or Rounded Rectangle).",
          "Individual and Group placements default to 10 / 7 / 4 points; grades (A+ to C) are displayed for recognition with 0 bonus points.",
        ]}
        nextTo="/admin/teams"
        nextLabel="1. Teams & Categories"
      />

      <ActionFeedbackBanner
        status={savedMsg}
        error={errorMsg}
        warning={
          isDirty
            ? pointRuleChanged
              ? "You have unsaved point-rule edits. Save & Recalculate to update existing results & team standings."
              : "You have unsaved settings changes."
            : ""
        }
        onDismissStatus={() => setSavedMsg("")}
        onDismissError={() => setErrorMsg("")}
      />

      {/* Edition Switcher Vault (Strictly Primary Super Admin Only) */}
      {isPrimarySuperAdmin && (
        <LiquidGlassPanel as="section" className="rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <KeyRound className="h-4 w-4 text-[var(--color-sky-700)]" />
              <div>
                <h3 className="text-sm font-bold text-[var(--color-ink)]">
                  Switch Active Festival (Jashne Rabeeh / Prathibothsava)
                </h3>
                <p className="text-xs text-[var(--color-ink-soft)]">
                  Currently broadcasting:{" "}
                  <span className="font-semibold text-[var(--color-sky-900)]">
                    {FESTIVAL_EDITIONS[activeFestival]?.label}
                  </span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setVaultUnlocked((v) => !v)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg liquid-glass-input px-3.5 py-2 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
            >
              {vaultUnlocked ? (
                <>
                  <Unlock className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                  <span>Lock Switcher</span>
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                  <span>Unlock Switcher</span>
                </>
              )}
            </button>
          </div>

          {vaultUnlocked && (
            <div className="border-t border-[var(--color-line)] pt-4 space-y-3">
              <p className="text-xs text-[var(--color-ink-soft)]">
                Switching editions isolates 100% of records in separate Firestore branches. No teams, students, programs, marks, or results carry over between Jashne Rabeeh and Prathibothsava, and switching back restores the prior edition cleanly.
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {Object.values(FESTIVAL_EDITIONS).map((ed) => {
                  const isCurrent = activeFestival === ed.id;
                  return (
                    <button
                      key={ed.id}
                      type="button"
                      disabled={switching || isCurrent}
                      onClick={() =>
                        setConfirmState({
                          type: "switchEdition",
                          targetId: ed.id,
                          title: `Switch to ${ed.label}?`,
                          message: `This will switch both the Admin Workspace and Public Website to ${ed.label}. All records remain safely separated per edition.`,
                          confirmLabel: `Switch to ${ed.label}`,
                          variant: "primary",
                        })
                      }
                      className={`rounded-xl p-4 text-left transition-all border ${
                        isCurrent
                          ? "liquid-glass-pill-active border-transparent shadow-sm"
                          : "liquid-glass-input hover:border-[var(--color-sky-700)] text-[var(--color-ink)]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-lg font-bold">
                          {ed.label}
                        </span>
                        <span className="font-mono text-[11px] font-semibold">
                          {isCurrent ? "Active Publicly" : switching ? "Switching..." : "Switch"}
                        </span>
                      </div>
                      <p
                        className={`mt-1 text-xs ${
                          isCurrent
                            ? "text-white/90 dark:text-slate-900"
                            : "text-[var(--color-ink-soft)]"
                        }`}
                      >
                        {ed.tagline}
                      </p>
                    </button>
                  );
                })}
              </div>
              {switching && (
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-sky-700)]">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  <span>Updating active festival edition across public portal...</span>
                </p>
              )}
            </div>
          )}
        </LiquidGlassPanel>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <LiquidGlassPanel className="rounded-2xl p-6 space-y-4">
          <h3 className="text-sm font-bold border-b border-[var(--color-line)] pb-2">
            Header &amp; Identity ({FESTIVAL_EDITIONS[activeFestival]?.label})
          </h3>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Display Name
              </label>
              <input
                required
                value={form.instituteName}
                onChange={(e) =>
                  setForm({ ...form, instituteName: e.target.value })
                }
                className="mt-1 min-h-[40px] w-full rounded-lg liquid-glass-input px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Festival Title
              </label>
              <input
                required
                value={form.festivalTitle}
                onChange={(e) =>
                  setForm({ ...form, festivalTitle: e.target.value })
                }
                className="mt-1 min-h-[40px] w-full rounded-lg liquid-glass-input px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Academic / Hijri Year
              </label>
              <input
                required
                value={form.academicYear}
                onChange={(e) =>
                  setForm({ ...form, academicYear: e.target.value })
                }
                className="mt-1 min-h-[40px] w-full rounded-lg liquid-glass-input px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-ink-soft)]">
                <MapPin className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                <span>Location</span>
              </label>
              <input
                value={form.location || ""}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="e.g. Yenmo, Dakshina Kannada"
                className="mt-1 min-h-[40px] w-full rounded-lg liquid-glass-input px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-ink-soft)]">
                <Calendar className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                <span>Festival Date</span>
              </label>
              <input
                value={form.eventDate || ""}
                onChange={(e) =>
                  setForm({ ...form, eventDate: e.target.value })
                }
                placeholder="e.g. 18 – 20 October 2026"
                className="mt-1 min-h-[40px] w-full rounded-lg liquid-glass-input px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-ink-soft)]">
                <Clock className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                <span>Festival Time</span>
              </label>
              <input
                value={form.eventTime || ""}
                onChange={(e) =>
                  setForm({ ...form, eventTime: e.target.value })
                }
                placeholder="e.g. 09:00 AM – 09:30 PM"
                className="mt-1 min-h-[40px] w-full rounded-lg liquid-glass-input px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
              Festival Tagline
            </label>
            <input
              value={form.tagline}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className="mt-1 min-h-[40px] w-full rounded-lg liquid-glass-input px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="festival-about-input"
                  className="block text-xs font-semibold text-[var(--color-ink-soft)]"
                >
                  About Festival (Optional)
                </label>
                <span className="font-mono text-[11px] tabular-nums text-[var(--color-ink-soft)]">
                  {(form.festivalAbout || "").length}/400
                </span>
              </div>
              <textarea
                id="festival-about-input"
                rows={3}
                maxLength={400}
                value={form.festivalAbout || ""}
                onChange={(e) =>
                  setForm({ ...form, festivalAbout: e.target.value })
                }
                placeholder="Optional note about this festival edition (shown on the public Festival card when filled)"
                className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 text-sm resize-y"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="organization-about-input"
                  className="block text-xs font-semibold text-[var(--color-ink-soft)]"
                >
                  About Organization (Optional)
                </label>
                <span className="font-mono text-[11px] tabular-nums text-[var(--color-ink-soft)]">
                  {(form.organizationAbout || "").length}/400
                </span>
              </div>
              <textarea
                id="organization-about-input"
                rows={3}
                maxLength={400}
                value={form.organizationAbout || ""}
                onChange={(e) =>
                  setForm({ ...form, organizationAbout: e.target.value })
                }
                placeholder="Optional note about your organization (shown on the public Organization card when filled)"
                className="mt-1 w-full rounded-lg liquid-glass-input px-3 py-2 text-sm resize-y"
              />
            </div>
          </div>

          {/* Primary Festival Logo & Shape Selector */}
          <div className="border-t border-[var(--color-line)] pt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-semibold text-[var(--color-sky-900)]">
                  Festival Primary Logo &amp; Framing
                </h4>
                <p className="text-[11px] text-[var(--color-ink-soft)]">
                  Upload any PNG/JPG/WebP logo or paste an image URL, and pick Circle, Square, Rounded Square, Rectangle, or Rounded Rectangle framing.
                </p>
              </div>
              {form.logoUrl && (
                <button
                  type="button"
                  onClick={() => setForm({ ...form, logoUrl: "" })}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold text-[var(--color-rose-700)] hover:border-[var(--color-rose-500)] whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove Logo</span>
                </button>
              )}
            </div>

            {logoError && (
              <ActionFeedbackBanner
                error={logoError}
                onDismissError={() => setLogoError("")}
              />
            )}

            <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
              {/* Live Shape Preview */}
              <div className="flex flex-col items-center justify-center rounded-xl border border-[var(--color-line)] bg-[var(--color-surface-muted)]/60 p-4 min-w-[160px]">
                <div
                  className={`liquid-glass flex items-center justify-center overflow-hidden border border-sky-400/45 ${getLogoFrameClasses(
                    form.logoShape || "circle",
                    "lg",
                  )}`}
                >
                  {safeImageSource(form.logoUrl) ? (
                    <img
                      src={safeImageSource(form.logoUrl)}
                      alt="Festival logo shape preview"
                      className="h-full w-full"
                      style={{
                        objectFit:
                          form.logoShape === "rectangle" ||
                          form.logoShape === "rounded_rectangle"
                            ? "contain"
                            : "cover",
                      }}
                    />
                  ) : (
                    <Award className="h-8 w-8 text-[var(--color-sky-700)]" />
                  )}
                </div>
                <span className="mt-2 text-[11px] font-medium text-[var(--color-ink-soft)]">
                  Live Preview ({form.logoShape || "circle"})
                </span>
              </div>

              <div className="flex-1 space-y-3">
                <div>
                  <span className="block text-xs font-semibold text-[var(--color-ink-soft)] mb-1.5">
                    Choose Logo Shape
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {LOGO_SHAPES.map((shape) => {
                      const active = (form.logoShape || "circle") === shape.id;
                      return (
                        <button
                          key={shape.id}
                          type="button"
                          onClick={() =>
                            setForm({ ...form, logoShape: shape.id })
                          }
                          className={`min-h-[36px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
                            active
                              ? "liquid-glass-pill-active"
                              : "liquid-glass-input text-[var(--color-ink)] hover:border-[var(--color-sky-700)]"
                          }`}
                        >
                          {shape.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 items-end">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-ink-soft)] mb-1">
                      Upload Festival Logo
                    </label>
                    <label className="inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg liquid-glass-input px-3 py-2 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-sky-700)]">
                      <ImagePlus className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                      <span>Choose Image File...</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleLogoFileChange(e, "logoUrl")}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-ink-soft)] mb-1">
                      Or Paste Festival Logo URL
                    </label>
                    <input
                      type="url"
                      value={
                        form.logoUrl?.startsWith("data:") ? "" : form.logoUrl || ""
                      }
                      onChange={(e) =>
                        setForm({ ...form, logoUrl: e.target.value })
                      }
                      placeholder="https://example.com/festival-logo.png"
                      className="min-h-[40px] w-full rounded-lg liquid-glass-input px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Dedicated Organization Logo & Shape Selector (Optional) */}
          <div className="border-t border-[var(--color-line)] pt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-semibold text-[var(--color-sky-900)]">
                  Organization Logo &amp; Framing (Optional)
                </h4>
                <p className="text-[11px] text-[var(--color-ink-soft)]">
                  Displayed inside the dedicated Organization card on the public portal.
                </p>
              </div>
              {form.organizationLogoUrl && (
                <button
                  type="button"
                  onClick={() => setForm({ ...form, organizationLogoUrl: "" })}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg liquid-glass-input px-3 py-1.5 text-xs font-semibold text-[var(--color-rose-700)] hover:border-[var(--color-rose-500)] whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove Organization Logo</span>
                </button>
              )}
            </div>

            {orgLogoError && (
              <ActionFeedbackBanner
                error={orgLogoError}
                onDismissError={() => setOrgLogoError("")}
              />
            )}

            <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
              <div className="flex flex-col items-center justify-center rounded-xl border border-[var(--color-line)] bg-[var(--color-surface-muted)]/60 p-4 min-w-[160px]">
                <div
                  className={`liquid-glass flex items-center justify-center overflow-hidden border border-sky-400/45 ${getLogoFrameClasses(
                    form.organizationLogoShape || "circle",
                    "lg",
                  )}`}
                >
                  {safeImageSource(form.organizationLogoUrl) ? (
                    <img
                      src={safeImageSource(form.organizationLogoUrl)}
                      alt="Organization logo preview"
                      className="h-full w-full"
                      style={{
                        objectFit:
                          form.organizationLogoShape === "rectangle" ||
                          form.organizationLogoShape === "rounded_rectangle"
                            ? "contain"
                            : "cover",
                      }}
                    />
                  ) : (
                    <Award className="h-8 w-8 text-[var(--color-sky-700)]" />
                  )}
                </div>
                <span className="mt-2 text-[11px] font-medium text-[var(--color-ink-soft)]">
                  Org Preview ({form.organizationLogoShape || "circle"})
                </span>
              </div>

              <div className="flex-1 space-y-3">
                <div>
                  <span className="block text-xs font-semibold text-[var(--color-ink-soft)] mb-1.5">
                    Choose Organization Logo Shape
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {LOGO_SHAPES.map((shape) => {
                      const active =
                        (form.organizationLogoShape || "circle") === shape.id;
                      return (
                        <button
                          key={shape.id}
                          type="button"
                          onClick={() =>
                            setForm({
                              ...form,
                              organizationLogoShape: shape.id,
                            })
                          }
                          className={`min-h-[36px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
                            active
                              ? "liquid-glass-pill-active"
                              : "liquid-glass-input text-[var(--color-ink)] hover:border-[var(--color-sky-700)]"
                          }`}
                        >
                          {shape.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 items-end">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-ink-soft)] mb-1">
                      Upload Organization Logo
                    </label>
                    <label className="inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg liquid-glass-input px-3 py-2 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-sky-700)]">
                      <ImagePlus className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                      <span>Choose Image File...</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) =>
                          handleLogoFileChange(e, "organizationLogoUrl")
                        }
                        className="sr-only"
                      />
                    </label>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-ink-soft)] mb-1">
                      Or Paste Organization Logo URL
                    </label>
                    <input
                      type="url"
                      value={
                        form.organizationLogoUrl?.startsWith("data:")
                          ? ""
                          : form.organizationLogoUrl || ""
                      }
                      onChange={(e) =>
                        setForm({
                          ...form,
                          organizationLogoUrl: e.target.value,
                        })
                      }
                      placeholder="https://example.com/organization-logo.png"
                      className="min-h-[40px] w-full rounded-lg liquid-glass-input px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </LiquidGlassPanel>

        <LiquidGlassPanel className="rounded-2xl p-6 space-y-4">
          <div className="border-b border-[var(--color-line)] pb-2">
            <h3 className="text-sm font-bold">
              Point Rules (Placement Points Only · Grades = 0 Bonus)
            </h3>
            <p className="text-[11px] text-[var(--color-ink-soft)] mt-0.5">
              Individual and Group events share the same placement points (default 10 / 7 / 4). Group event points are divided equally across group members for individual Star / Pen standings.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Indiv. 1st Pts
              </label>
              <input
                type="number"
                min={0}
                value={form.firstPlacePoints}
                onChange={(e) =>
                  setForm({ ...form, firstPlacePoints: Number(e.target.value) })
                }
                className="mt-1 min-h-[40px] w-full rounded-lg liquid-glass-input px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Indiv. 2nd Pts
              </label>
              <input
                type="number"
                min={0}
                value={form.secondPlacePoints}
                onChange={(e) =>
                  setForm({
                    ...form,
                    secondPlacePoints: Number(e.target.value),
                  })
                }
                className="mt-1 min-h-[40px] w-full rounded-lg liquid-glass-input px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Indiv. 3rd Pts
              </label>
              <input
                type="number"
                min={0}
                value={form.thirdPlacePoints}
                onChange={(e) =>
                  setForm({ ...form, thirdPlacePoints: Number(e.target.value) })
                }
                className="mt-1 min-h-[40px] w-full rounded-lg liquid-glass-input px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Group 1st Pts
              </label>
              <input
                type="number"
                min={0}
                value={form.groupFirstPoints}
                onChange={(e) =>
                  setForm({ ...form, groupFirstPoints: Number(e.target.value) })
                }
                className="mt-1 min-h-[40px] w-full rounded-lg liquid-glass-input px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Group 2nd Pts
              </label>
              <input
                type="number"
                min={0}
                value={form.groupSecondPoints}
                onChange={(e) =>
                  setForm({
                    ...form,
                    groupSecondPoints: Number(e.target.value),
                  })
                }
                className="mt-1 min-h-[40px] w-full rounded-lg liquid-glass-input px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Group 3rd Pts
              </label>
              <input
                type="number"
                min={0}
                value={form.groupThirdPoints}
                onChange={(e) =>
                  setForm({ ...form, groupThirdPoints: Number(e.target.value) })
                }
                className="mt-1 min-h-[40px] w-full rounded-lg liquid-glass-input px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="border-t border-[var(--color-line)] pt-4 space-y-3">
            <div>
              <h4 className="text-xs font-semibold text-[var(--color-sky-900)]">
                Star &amp; Pen of the Fest Scope &amp; Edition Rule
              </h4>
              <p className="text-[11px] text-[var(--color-ink-soft)] mt-0.5">
                {activeFestival === "prathibothsava"
                  ? "Prathibothsava (Boys Only): Star of the Fest goes to highest Stage marks; Pen of the Fest goes to highest Off Stage marks."
                  : "Jashne Rabeeh: Star of the Fest goes to top Boys performer; Pen of the Fest goes to top Girls performer."}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {AWARD_SCOPE_MODES.map((mode) => {
                const active = (form.awardScopeMode || "all") === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() =>
                      setForm({ ...form, awardScopeMode: mode.id })
                    }
                    className={`min-h-[38px] rounded-lg px-3 py-2 text-left text-xs font-semibold transition-all ${
                      active
                        ? "liquid-glass-pill-active"
                        : "liquid-glass-input text-[var(--color-ink)] hover:border-[var(--color-sky-700)]"
                    }`}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>

            {(form.awardScopeMode === "zone" ||
              form.awardScopeMode === "selected_zone_general") && (() => {
              const availableZones = resolveFestivalZones(form);
              return (
                <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-surface-muted)]/60 p-3.5 space-y-2">
                  <p className="text-xs font-semibold text-[var(--color-sky-900)]">
                    Select Zone(s) Included in Award Calculation
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {availableZones.map((zone) => {
                      const selected = Array.isArray(form.awardSelectedZones)
                        ? form.awardSelectedZones
                        : availableZones;
                      const checked = selected.includes(zone);
                      return (
                        <label
                          key={zone}
                          className="inline-flex items-center gap-2 text-xs font-medium text-[var(--color-ink)] cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const curr = Array.isArray(form.awardSelectedZones)
                                ? form.awardSelectedZones
                                : [...availableZones];
                              const next = e.target.checked
                                ? Array.from(new Set([...curr, zone]))
                                : curr.filter((item) => item !== zone);
                              setForm({
                                ...form,
                                awardSelectedZones:
                                  next.length > 0 ? next : [zone],
                              });
                            }}
                            className="h-4 w-4 rounded border-[var(--color-line)] accent-[var(--color-sky-700)]"
                          />
                          <span>{zone} Zone</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            <p className="text-[11px] font-medium text-[var(--color-sky-700)]">
              Active Award Scope:{" "}
              <span className="font-semibold">
                {formatAwardScopeLabel(
                  form.awardScopeMode || "all",
                  form.awardSelectedZones || resolveFestivalZones(form),
                  resolveFestivalZones(form),
                )}
              </span>
            </p>
          </div>

          <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-surface-muted)]/60 px-4 py-3 text-xs text-[var(--color-ink-soft)]">
            <span className="font-semibold text-[var(--color-ink)]">Grade Display Rule:</span>{" "}
            Grades are computed from each program&apos;s Max Marks (A+ ≥ 90%, A ≥ 80%, B ≥ 70%, C ≥ 60%) and shown on results and certificates with <span className="font-mono font-semibold">0</span> extra bonus points.
          </div>
        </LiquidGlassPanel>

        <LiquidGlassPanel className="rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-line)] pb-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold">
                <SlidersHorizontal className="h-4 w-4 text-[var(--color-sky-700)]" />
                <span>Student Participation Limits Engine</span>
              </h3>
              <p className="mt-0.5 text-[11px] text-[var(--color-ink-soft)]">
                Set per-student maximum entry limits across Stage Individual, Off-Stage Individual, General, and Group events (0 = Unlimited).
              </p>
            </div>
          </div>

          {(() => {
            const pLimits = form.participationLimits || {
              enabled: false,
              defaults: {
                stageIndividual: 0,
                offStageIndividual: 0,
                generalPrograms: 0,
                groupPrograms: 0,
              },
            };
            const defaults = pLimits.defaults || {};
            const updateLimitField = (field, raw) => {
              const val = Math.max(0, Math.min(50, Math.floor(Number(raw || 0))));
              setForm({
                ...form,
                participationLimits: {
                  enabled: Boolean(pLimits.enabled),
                  defaults: {
                    stageIndividual: Number(defaults.stageIndividual || 0),
                    offStageIndividual: Number(defaults.offStageIndividual || 0),
                    generalPrograms: Number(defaults.generalPrograms || 0),
                    groupPrograms: Number(defaults.groupPrograms || 0),
                    [field]: val,
                  },
                },
              });
            };
            return (
              <>
                <label className="flex items-start gap-2.5 rounded-xl border border-[var(--color-line)] bg-[var(--color-surface-muted)]/55 p-3.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(pLimits.enabled)}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        participationLimits: {
                          enabled: e.target.checked,
                          defaults: {
                            stageIndividual: Number(defaults.stageIndividual || 0),
                            offStageIndividual: Number(defaults.offStageIndividual || 0),
                            generalPrograms: Number(defaults.generalPrograms || 0),
                            groupPrograms: Number(defaults.groupPrograms || 0),
                          },
                        },
                      })
                    }
                    className="mt-0.5 h-4 w-4 rounded border-[var(--color-line)] accent-[var(--color-sky-700)]"
                  />
                  <div>
                    <span className="block text-xs font-semibold text-[var(--color-ink)]">
                      Enforce Student Participation Limits during Entry Registration
                    </span>
                    <span className="mt-0.5 block text-[11px] text-[var(--color-ink-soft)]">
                      When enabled, Programs &amp; Entries shows live student quota pills (e.g. Stg 2/2) and blocks excess registrations unless Admin Override is toggled.
                    </span>
                  </div>
                </label>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label
                      htmlFor="limit-stage-ind"
                      className="block text-xs font-semibold text-[var(--color-ink-soft)]"
                    >
                      Stage Individual
                    </label>
                    <input
                      id="limit-stage-ind"
                      type="number"
                      min={0}
                      max={50}
                      value={Number(defaults.stageIndividual ?? 0)}
                      onChange={(e) =>
                        updateLimitField("stageIndividual", e.target.value)
                      }
                      className="mt-1 min-h-[40px] w-full rounded-lg liquid-glass-input px-3 py-2 text-sm font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="limit-offstage-ind"
                      className="block text-xs font-semibold text-[var(--color-ink-soft)]"
                    >
                      Off-Stage Indiv.
                    </label>
                    <input
                      id="limit-offstage-ind"
                      type="number"
                      min={0}
                      max={50}
                      value={Number(defaults.offStageIndividual ?? 0)}
                      onChange={(e) =>
                        updateLimitField("offStageIndividual", e.target.value)
                      }
                      className="mt-1 min-h-[40px] w-full rounded-lg liquid-glass-input px-3 py-2 text-sm font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="limit-general-prog"
                      className="block text-xs font-semibold text-[var(--color-ink-soft)]"
                    >
                      General Items
                    </label>
                    <input
                      id="limit-general-prog"
                      type="number"
                      min={0}
                      max={50}
                      value={Number(defaults.generalPrograms ?? 0)}
                      onChange={(e) =>
                        updateLimitField("generalPrograms", e.target.value)
                      }
                      className="mt-1 min-h-[40px] w-full rounded-lg liquid-glass-input px-3 py-2 text-sm font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="limit-group-prog"
                      className="block text-xs font-semibold text-[var(--color-ink-soft)]"
                    >
                      Group Items
                    </label>
                    <input
                      id="limit-group-prog"
                      type="number"
                      min={0}
                      max={50}
                      value={Number(defaults.groupPrograms ?? 0)}
                      onChange={(e) =>
                        updateLimitField("groupPrograms", e.target.value)
                      }
                      className="mt-1 min-h-[40px] w-full rounded-lg liquid-glass-input px-3 py-2 text-sm font-mono tabular-nums"
                    />
                  </div>
                </div>
              </>
            );
          })()}
        </LiquidGlassPanel>

        <LiquidGlassPanel className="rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-line)] pb-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold">
                <Sparkles className="h-4 w-4 text-[var(--color-sky-700)]" />
                <span>Loading Effect &amp; Admin Login Entrance</span>
              </h3>
              <p className="mt-0.5 text-[11px] text-[var(--color-ink-soft)]">
                Configure the optical Liquid Glass entrance screen across public pages and the Admin Login page.
              </p>
            </div>
            <button
              type="button"
              onClick={() => dispatchLoadingEffectReplay(form)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg liquid-glass-input px-3.5 py-1.5 text-xs font-semibold text-[var(--color-sky-700)] hover:border-[var(--color-sky-700)] whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Preview Effect</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex items-start gap-2.5 rounded-xl border border-[var(--color-line)] bg-[var(--color-surface-muted)]/55 p-3.5 cursor-pointer">
              <input
                type="checkbox"
                checked={form.loadingEffectEnabled !== false}
                onChange={(e) =>
                  setForm({ ...form, loadingEffectEnabled: e.target.checked })
                }
                className="mt-0.5 h-4 w-4 rounded border-[var(--color-line)] accent-[var(--color-sky-700)]"
              />
              <div>
                <span className="block text-xs font-semibold text-[var(--color-ink)]">
                  Enable Website Loading Effect
                </span>
                <span className="mt-0.5 block text-[11px] text-[var(--color-ink-soft)]">
                  Show the optical Liquid Glass FMS entrance screen when visitors open the portal.
                </span>
              </div>
            </label>

            <label className="flex items-start gap-2.5 rounded-xl border border-[var(--color-line)] bg-[var(--color-surface-muted)]/55 p-3.5 cursor-pointer">
              <input
                type="checkbox"
                checked={form.loadingEffectOnAdminLogin !== false}
                onChange={(e) =>
                  setForm({
                    ...form,
                    loadingEffectOnAdminLogin: e.target.checked,
                  })
                }
                className="mt-0.5 h-4 w-4 rounded border-[var(--color-line)] accent-[var(--color-sky-700)]"
              />
              <div>
                <span className="block text-xs font-semibold text-[var(--color-ink)]">
                  Show on Admin Login Page
                </span>
                <span className="mt-0.5 block text-[11px] text-[var(--color-ink-soft)]">
                  Default behavior for /authorized-by-me/pages/admin when set to Auto.
                </span>
              </div>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-surface-muted)]/55 px-3.5 py-2.5">
              <p className="text-xs font-semibold text-[var(--color-ink)]">
                Optical Light Bending Engine
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--color-ink-soft)]">
                Pure SVG refractive glass lens with crystalline split-curtain reveal and zero backdrop blur.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--color-ink-soft)]">
                <label htmlFor="loading-duration-range">Loading Duration</label>
                <span className="font-mono tabular-nums text-[var(--color-sky-900)]">
                  {(Number(form.loadingEffectDurationMs ?? 3600) / 1000).toFixed(1)}s
                </span>
              </div>
              <input
                id="loading-duration-range"
                type="range"
                min={1000}
                max={6000}
                step={200}
                value={Number(form.loadingEffectDurationMs ?? 3600)}
                onChange={(e) =>
                  setForm({
                    ...form,
                    loadingEffectDurationMs: Number(e.target.value),
                  })
                }
                className="mt-2 w-full accent-[var(--color-sky-700)]"
              />
            </div>
          </div>
        </LiquidGlassPanel>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="submit"
            disabled={saving || recalculating}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg liquid-glass-pill-active px-5 py-2.5 text-sm font-semibold hover:brightness-105 disabled:opacity-60 whitespace-nowrap"
          >
            <Save className="h-4 w-4" />
            <span>{saving && !recalculating ? "Saving Settings..." : "Save Edition Settings"}</span>
          </button>

          {(results.length > 0 || markEntries.length > 0) && (
            <button
              type="button"
              disabled={saving || recalculating}
              onClick={() => handleSaveSettingsOnly(null, true)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg liquid-glass-input px-4 py-2.5 text-sm font-semibold text-[var(--color-sky-700)] hover:border-[var(--color-sky-700)] disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw className={`h-4 w-4 ${recalculating ? "animate-spin" : ""}`} />
              <span>
                {recalculating
                  ? "Recalculating..."
                  : "Save & Recalculate All Results"}
              </span>
            </button>
          )}

          <button
            type="button"
            disabled={saving || recalculating || syncingRefs}
            onClick={handleSyncReferences}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg liquid-glass-input px-4 py-2.5 text-sm font-semibold hover:border-[var(--color-sky-700)] disabled:opacity-60 whitespace-nowrap"
          >
            <Users className={`h-4 w-4 text-[var(--color-sky-700)] ${syncingRefs ? "animate-pulse" : ""}`} />
            <span>
              {syncingRefs ? "Syncing Directory..." : "Sync Student & Result References"}
            </span>
          </button>

          {isDirty && (
            <button
              type="button"
              disabled={saving || recalculating}
              onClick={handleDiscardChanges}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg liquid-glass-input px-4 py-2.5 text-sm font-semibold text-amber-700 dark:text-amber-300 hover:border-amber-500 disabled:opacity-60 whitespace-nowrap"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Discard Unsaved</span>
            </button>
          )}
        </div>
      </form>

      {/* Multi-Logo Gallery (Instant Save) */}
      <LiquidGlassPanel as="section" className="rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-line)] pb-3">
          <div>
            <h3 className="text-sm font-bold text-[var(--color-ink)]">
              Additional Logos ({logos.length}/8)
            </h3>
            <p className="text-xs text-[var(--color-ink-soft)]">
              Add extra logos to display beside the primary logo in the public header and sign-in banner. Changes save immediately.
            </p>
          </div>
        </div>

        <ActionFeedbackBanner
          error={extraLogoError}
          onDismissError={() => setExtraLogoError("")}
        />

        <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-surface-muted)]/60 p-4 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)] mb-1">
                Upload Logo Image
              </label>
              <label className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg liquid-glass-input px-3 py-2 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-sky-700)]">
                <ImagePlus className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                <span>{extraLogoUrl.startsWith("data:") ? "Image Ready — Choose Another" : "Choose Image File..."}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleExtraLogoFileChange}
                  className="sr-only"
                />
              </label>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)] mb-1">
                Or Paste Logo URL
              </label>
              <input
                type="url"
                value={extraLogoUrl.startsWith("data:") ? "" : extraLogoUrl}
                onChange={(e) => setExtraLogoUrl(e.target.value)}
                placeholder="https://example.com/logo.png"
                className="min-h-[44px] w-full rounded-lg liquid-glass-input px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 items-end">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)] mb-1">
                Caption / Alt Label (Optional)
              </label>
              <input
                value={extraLogoLabel}
                onChange={(e) => setExtraLogoLabel(e.target.value)}
                placeholder="e.g. Host Emblem"
                maxLength={80}
                className="min-h-[44px] w-full rounded-lg liquid-glass-input px-3 py-2 text-xs"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-[var(--color-ink-soft)] mb-1">
                Logo Shape
              </span>
              <div className="flex flex-wrap gap-1.5">
                {LOGO_SHAPES.map((shape) => {
                  const active = extraLogoShape === shape.id;
                  return (
                    <button
                      key={shape.id}
                      type="button"
                      onClick={() => setExtraLogoShape(shape.id)}
                      className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                        active
                          ? "liquid-glass-pill-active"
                          : "liquid-glass-input text-[var(--color-ink)] hover:border-[var(--color-sky-700)]"
                      }`}
                    >
                      {shape.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-3">
              {safeImageSource(extraLogoUrl) && (
                <div
                  className={`liquid-glass overflow-hidden border border-sky-400/45 ${getLogoFrameClasses(
                    extraLogoShape,
                    "sm",
                  )}`}
                >
                  <img
                    src={safeImageSource(extraLogoUrl)}
                    alt={extraLogoLabel || "New logo preview"}
                    className="h-full w-full"
                    style={{
                      objectFit:
                        extraLogoShape === "rectangle" ||
                        extraLogoShape === "rounded_rectangle"
                          ? "contain"
                          : "cover",
                    }}
                  />
                </div>
              )}
              <span className="text-[11px] text-[var(--color-ink-soft)]">
                {safeImageSource(extraLogoUrl)
                  ? "Ready to add"
                  : "Upload a PNG/JPG/WebP file or paste a URL above"}
              </span>
            </div>

            <button
              type="button"
              disabled={extraLogoBusy || !safeImageSource(extraLogoUrl) || logos.length >= 8}
              onClick={handleAddExtraLogo}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg liquid-glass-pill-active px-4 py-2 text-xs font-semibold hover:brightness-105 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>{extraLogoBusy ? "Adding Logo..." : "Add Logo"}</span>
            </button>
          </div>
        </div>

        {logos.length > 0 && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {logos.map((logo, idx) => {
              const safeSrc = safeImageSource(logo.url);
              return (
                <div
                  key={logo.id}
                  className="rounded-xl border border-[var(--color-line)] bg-[var(--color-surface)] p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {safeSrc && (
                      <div
                        className={`shrink-0 overflow-hidden border border-[var(--color-line)] bg-white/80 dark:bg-sky-950/50 ${getLogoFrameClasses(
                          logo.shape || "circle",
                          "sm",
                        )}`}
                      >
                        <img
                          src={safeSrc}
                          alt={logo.label || `Logo ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full"
                          style={{
                            objectFit:
                              logo.shape === "rectangle" ||
                              logo.shape === "rounded_rectangle"
                                ? "contain"
                                : "cover",
                          }}
                        />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[var(--color-ink)]">
                        {logo.label || `Logo ${idx + 1}`}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {LOGO_SHAPES.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => handleUpdateExtraLogoShape(logo, s.id)}
                            className={`rounded-md px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap ${
                              (logo.shape || "circle") === s.id
                                ? "liquid-glass-pill-active"
                                : "liquid-glass-input text-[var(--color-ink-soft)]"
                            }`}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveExtraLogo(idx, -1)}
                      aria-label="Move logo earlier"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)] disabled:opacity-35"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === logos.length - 1}
                      onClick={() => handleMoveExtraLogo(idx, 1)}
                      aria-label="Move logo later"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)] disabled:opacity-35"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({
                          type: "deleteLogo",
                          logoId: logo.id,
                          title: `Remove "${logo.label || `Logo ${idx + 1}`}"?`,
                          message: "This additional logo will be removed from the public header and sign-in card immediately.",
                          confirmLabel: "Remove Logo",
                          variant: "danger",
                        })
                      }
                      aria-label={`Remove ${logo.label || `Logo ${idx + 1}`}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-rose-700)] hover:bg-[var(--color-rose-100)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </LiquidGlassPanel>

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
