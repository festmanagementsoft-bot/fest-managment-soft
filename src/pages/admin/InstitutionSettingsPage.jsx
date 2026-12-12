import { useEffect, useState } from "react";
import {
  Award,
  Calendar,
  Clock,
  ImagePlus,
  KeyRound,
  Lock,
  MapPin,
  RefreshCw,
  Save,
  Trash2,
  Unlock,
} from "lucide-react";
import { LiquidGlassPanel } from "../../components/LiquidGlass.jsx";
import { getLogoFrameClasses } from "../../components/PublicIdentityHeader.jsx";
import { useAuth } from "../../lib/authContext.jsx";
import {
  FESTIVAL_EDITIONS,
  LOGO_SHAPES,
  getDefaultSettings,
  saveSettings,
  subscribeSettings,
} from "../../lib/festivalService.js";
import { safeImageSource } from "../../lib/securityFirewall.js";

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
  const { activeFestival, switchActiveFestival } = useAuth();
  const [form, setForm] = useState(() => getDefaultSettings(activeFestival));
  const [saving, setSaving] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [logoError, setLogoError] = useState("");

  useEffect(() => {
    setForm(getDefaultSettings(activeFestival));
    setSavedMsg("");
    setErrorMsg("");
    setLogoError("");
    return subscribeSettings(activeFestival, (data) => setForm(data));
  }, [activeFestival]);

  const handleLogoFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoError("");
    if (file.type === "image/svg+xml" || !file.type.startsWith("image/")) {
      setLogoError("Blocked by firewall: Please choose a PNG, JPG, or WebP raster image.");
      e.target.value = "";
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setLogoError("Image file must be smaller than 10 MB.");
      e.target.value = "";
      return;
    }
    try {
      const dataUrl = await resizeLogoToDataUrl(file);
      setForm((prev) => ({ ...prev, logoUrl: dataUrl }));
    } catch (err) {
      setLogoError(err?.message || "Failed to load logo image.");
    } finally {
      e.target.value = "";
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg("");
    setErrorMsg("");
    try {
      await saveSettings(activeFestival, form);
      setSavedMsg(
        `Settings saved for ${FESTIVAL_EDITIONS[activeFestival]?.label || activeFestival}. Public Results Hub updated automatically.`,
      );
    } catch (err) {
      setErrorMsg(err?.message || "Failed to save institution settings.");
    } finally {
      setSaving(false);
    }
  };

  const handleSwitchEdition = async (targetId) => {
    if (targetId === activeFestival || switching) return;
    setSwitching(true);
    setSavedMsg("");
    setErrorMsg("");
    try {
      await switchActiveFestival(targetId);
      setSavedMsg(
        `Active edition switched to ${FESTIVAL_EDITIONS[targetId]?.label}. Zero data carried over; public website switched automatically.`,
      );
    } catch (err) {
      setErrorMsg(err?.message || "Failed to switch festival edition.");
    } finally {
      setSwitching(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
          Institution &amp; Scoring Settings
        </h2>
        <p className="text-xs text-[var(--color-ink-soft)]">
          Each festival edition maintains its own independent configuration, teams, participants, results, and ledger.
        </p>
      </div>

      {savedMsg && (
        <div className="rounded-xl border border-sky-400/50 bg-sky-100/80 dark:bg-sky-900/35 px-4 py-2.5 text-xs font-semibold text-[var(--color-sky-950)]">
          {savedMsg}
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

      {/* Secret Edition Switcher Vault */}
      <LiquidGlassPanel as="section" className="rounded-3xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-4 w-4 text-[var(--color-sky-700)]" />
            <div>
              <h3 className="text-sm font-bold text-[var(--color-ink)]">
                Secret Festival Edition Switcher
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
            className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-input px-3.5 py-2 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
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
                    onClick={() => handleSwitchEdition(ed.id)}
                    className={`rounded-2xl p-4 text-left transition-all border ${
                      isCurrent
                        ? "liquid-glass-pill-active border-transparent shadow-md"
                        : "liquid-glass-input hover:border-[var(--color-sky-700)] text-[var(--color-ink)]"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-lg font-bold">
                        {ed.label}
                      </span>
                      <span className="font-mono text-[11px] uppercase">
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

      <form onSubmit={handleSubmit} className="space-y-6">
        <LiquidGlassPanel className="rounded-3xl p-6 space-y-4">
          <h3 className="text-sm font-bold border-b border-[var(--color-line)] pb-2">
            Institution Identity ({FESTIVAL_EDITIONS[activeFestival]?.label})
          </h3>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                Institution Name
              </label>
              <input
                required
                value={form.instituteName}
                onChange={(e) =>
                  setForm({ ...form, instituteName: e.target.value })
                }
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm"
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
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm"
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
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm"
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
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm"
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
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm"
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
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm"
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
              className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm"
            />
          </div>

          {/* Custom Logo & Shape Selector */}
          <div className="border-t border-[var(--color-line)] pt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-sky-900)]">
                  Institution / Festival Logo &amp; Shape
                </h4>
                <p className="text-[11px] text-[var(--color-ink-soft)]">
                  Upload any PNG/JPG/WebP logo or paste an image URL, and pick Circle, Square, Rounded, or Rectangle framing.
                </p>
              </div>
              {form.logoUrl && (
                <button
                  type="button"
                  onClick={() => setForm({ ...form, logoUrl: "" })}
                  className="inline-flex items-center gap-1 rounded-xl liquid-glass-input px-3 py-1.5 text-xs font-semibold text-[var(--color-rose-700)] hover:border-[var(--color-rose-500)] whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove Logo</span>
                </button>
              )}
            </div>

            {logoError && (
              <p className="text-xs font-semibold text-[var(--color-rose-700)]">
                {logoError}
              </p>
            )}

            <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
              {/* Live Shape Preview */}
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-sky-300/70 p-4 min-w-[160px]">
                <div
                  className={`liquid-glass flex items-center justify-center overflow-hidden border border-sky-400/45 ${getLogoFrameClasses(
                    form.logoShape || "circle",
                    "lg",
                  )}`}
                >
                  {safeImageSource(form.logoUrl) ? (
                    <img
                      src={safeImageSource(form.logoUrl)}
                      alt="Logo shape preview"
                      className="h-full w-full"
                      style={{
                        objectFit:
                          form.logoShape === "rectangle" ? "contain" : "cover",
                      }}
                    />
                  ) : (
                    <Award className="h-8 w-8 text-[var(--color-sky-700)]" />
                  )}
                </div>
                <span className="mt-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-ink-soft)]">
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
                          className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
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
                      Upload Logo Image
                    </label>
                    <label className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl liquid-glass-input px-3 py-2 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-sky-700)]">
                      <ImagePlus className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                      <span>Choose Image File...</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleLogoFileChange}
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
                      value={
                        form.logoUrl?.startsWith("data:") ? "" : form.logoUrl || ""
                      }
                      onChange={(e) =>
                        setForm({ ...form, logoUrl: e.target.value })
                      }
                      placeholder="https://example.com/logo.png"
                      className="w-full rounded-xl liquid-glass-input px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </LiquidGlassPanel>

        <LiquidGlassPanel className="rounded-3xl p-6 space-y-4">
          <h3 className="text-sm font-bold border-b border-[var(--color-line)] pb-2">
            Point Rules (Placement + Grade)
          </h3>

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
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm font-mono tabular-nums"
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
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm font-mono tabular-nums"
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
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm font-mono tabular-nums"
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
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm font-mono tabular-nums"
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
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm font-mono tabular-nums"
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
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                A+ Bonus
              </label>
              <input
                type="number"
                min={0}
                value={form.gradeAPlusPoints}
                onChange={(e) =>
                  setForm({ ...form, gradeAPlusPoints: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                A Bonus
              </label>
              <input
                type="number"
                min={0}
                value={form.gradeAPoints}
                onChange={(e) =>
                  setForm({ ...form, gradeAPoints: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                B Bonus
              </label>
              <input
                type="number"
                min={0}
                value={form.gradeBPoints}
                onChange={(e) =>
                  setForm({ ...form, gradeBPoints: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
                C Bonus
              </label>
              <input
                type="number"
                min={0}
                value={form.gradeCPoints}
                onChange={(e) =>
                  setForm({ ...form, gradeCPoints: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
          </div>
        </LiquidGlassPanel>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl liquid-glass-pill-active px-5 py-2.5 text-sm font-semibold hover:brightness-105 disabled:opacity-60 whitespace-nowrap"
        >
          <Save className="h-4 w-4" />
          <span>{saving ? "Saving Settings..." : "Save Edition Settings"}</span>
        </button>
      </form>
    </div>
  );
}
