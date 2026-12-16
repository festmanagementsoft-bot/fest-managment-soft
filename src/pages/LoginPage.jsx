import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  Clock3,
  Mail,
  Play,
  Send,
  ShieldCheck,
  Sparkles,
  UserPlus,
  XCircle,
} from "lucide-react";
import { LiquidGlassPanel } from "../components/LiquidGlass.jsx";
import { LogoStrip } from "../components/PublicIdentityHeader.jsx";
import { ActionFeedbackBanner } from "../components/UiPrimitives.jsx";
import { useAuth } from "../lib/authContext.jsx";
import { PRIMARY_ADMIN_EMAIL } from "../lib/firebase.js";
import {
  getCachedLogos,
  getCachedSettings,
  getMyAdminRequest,
  notifyPrimaryAdminByEmail,
  subscribeLogos,
  subscribeSettings,
  submitAdminRequest,
} from "../lib/festivalService.js";
import { FESTIVAL_HOST } from "../lib/festivalExports.js";
import {
  dispatchLoadingEffectReplay,
  normalizeLoadingEffectConfig,
  readAdminLoginLoadingMode,
  writeAdminLoginLoadingMode,
} from "../lib/entranceSequence.ts";

export default function LoginPage() {
  const {
    user,
    authReady,
    isAdmin,
    roleLoading,
    activeFestival,
    signInWithGoogle,
    refreshRole,
    signOut,
  } = useAuth();
  const [settings, setSettings] = useState(() =>
    getCachedSettings(activeFestival),
  );
  const [logos, setLogos] = useState(() => getCachedLogos(activeFestival));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [requestOpen, setRequestOpen] = useState(false);
  const [requestMessage, setRequestMessage] = useState("");
  const [requestRecord, setRequestRecord] = useState(null);
  const [requestLoading, setRequestLoading] = useState(false);
  const [requestSubmitting, setRequestSubmitting] = useState(false);
  const [requestSentSuccess, setRequestSentSuccess] = useState(false);
  const [emailDispatchState, setEmailDispatchState] = useState(null);
  const [loginLoadingMode, setLoginLoadingMode] = useState(() =>
    readAdminLoginLoadingMode(),
  );
  const navigate = useNavigate();

  useEffect(() => {
    setSettings(getCachedSettings(activeFestival));
    setLogos(getCachedLogos(activeFestival));
    const u1 = subscribeSettings(activeFestival, setSettings, () => {});
    const u2 = subscribeLogos(activeFestival, setLogos, () => {});
    return () => {
      u1();
      u2();
    };
  }, [activeFestival]);

  useEffect(() => {
    if (authReady && !roleLoading && user && isAdmin) {
      navigate("/admin", { replace: true });
    }
  }, [authReady, roleLoading, user, isAdmin, navigate]);

  const loadExistingRequest = useCallback(async (uid) => {
    if (!uid) {
      setRequestRecord(null);
      return null;
    }
    setRequestLoading(true);
    try {
      const rec = await getMyAdminRequest(uid);
      setRequestRecord(rec);
      if (rec?.message) {
        setRequestMessage(rec.message);
      }
      return rec;
    } catch {
      setRequestRecord(null);
      return null;
    } finally {
      setRequestLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user?.uid && !isAdmin) {
      loadExistingRequest(user.uid);
    } else {
      setRequestRecord(null);
    }
  }, [user?.uid, isAdmin, loadExistingRequest]);

  const dispatchAutoRequestAndEmail = useCallback(
    async ({ customMessage = "", triggerEmailClientIfNeeded = false } = {}) => {
      const note =
        String(customMessage || "").trim() ||
        "Requesting committee admin access via Google Sign-In.";
      await submitAdminRequest({ message: note });
      const notifyResult = await notifyPrimaryAdminByEmail({
        message: note,
        festivalTitle: settings?.festivalTitle,
        instituteName: settings?.instituteName,
      }).catch(() => ({
        ok: true,
        savedToAdminPanel: true,
        emailSent: false,
      }));
      setRequestSentSuccess(true);
      setEmailDispatchState(notifyResult);

      if (
        triggerEmailClientIfNeeded &&
        notifyResult &&
        notifyResult.emailSent === false
      ) {
        return { shouldOpenMailtoFallback: true, notifyResult };
      }
      return { shouldOpenMailtoFallback: false, notifyResult };
    },
    [settings?.festivalTitle, settings?.instituteName],
  );

  const buildMailtoHref = (overrideMessage = "") => {
    const applicantName = user?.displayName || "Admin Applicant";
    const applicantEmail = user?.email || "";
    const note = (overrideMessage || requestMessage || "").trim();
    const subject = `Admin Access Request — ${settings.festivalTitle || "Festival Portal"}`;
    const body = [
      `Assalamu Alaikum Primary Super Admin,`,
      ``,
      `I am requesting Admin access for ${settings.instituteName || "Hidayathussibiyan Madrasa"} (${settings.festivalTitle || "Festival Portal"}).`,
      ``,
      `Applicant Name: ${applicantName}`,
      `Google Email: ${applicantEmail}`,
      `User ID: ${user?.uid || ""}`,
      `Message: ${note || "(No additional note)"}`,
      ``,
      `Please review and accept this request in Primary Super Admin Access inside ${FESTIVAL_HOST}/authorized-by-me/pages/admin.`,
    ].join("\n");
    return `mailto:${PRIMARY_ADMIN_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  const handleGoogleSignIn = async (openRequestAfter = false) => {
    setError("");
    setRequestSentSuccess(false);
    setEmailDispatchState(null);
    setBusy(true);
    try {
      const loggedInUser = await signInWithGoogle();
      if (openRequestAfter) {
        setRequestOpen(true);
      }
      if (loggedInUser?.uid) {
        const existingRec = await loadExistingRequest(loggedInUser.uid);
        const loggedEmail = (loggedInUser.email || "").toLowerCase();
        const isNotApprovedAlready =
          !existingRec ||
          (existingRec.status !== "approved" &&
            (openRequestAfter || existingRec.status !== "pending"));

        if (
          loggedEmail !== PRIMARY_ADMIN_EMAIL &&
          isNotApprovedAlready &&
          (openRequestAfter || !existingRec)
        ) {
          await dispatchAutoRequestAndEmail({
            customMessage: requestMessage,
          });
          await loadExistingRequest(loggedInUser.uid);
        }
      }
    } catch (err) {
      setError(
        err?.message ||
          "Google Sign-In could not be completed. Only verified Google accounts are permitted.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitRequest = async (e) => {
    e.preventDefault();
    setError("");
    setRequestSentSuccess(false);
    setRequestSubmitting(true);
    try {
      await dispatchAutoRequestAndEmail({
        customMessage: requestMessage,
      });
      await loadExistingRequest(user?.uid);
    } catch (err) {
      setError(
        err?.message || "Could not submit your admin request right now.",
      );
    } finally {
      setRequestSubmitting(false);
    }
  };

  const hasCustomLogos = Boolean(settings?.logoUrl) || logos.length > 0;

  return (
    <div className="min-h-screen flex flex-col justify-between px-4 sm:px-6 py-8 text-[var(--color-ink)] overflow-x-clip">
      <div className="mx-auto w-full max-w-4xl">
        <Link
          to="/"
          className="inline-flex min-h-[38px] items-center gap-2 rounded-lg liquid-glass-input px-3.5 py-2 text-xs font-semibold text-[var(--color-ink-soft)] hover:text-[var(--color-sky-900)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Festival Hub</span>
        </Link>
      </div>

      <LiquidGlassPanel className="mx-auto my-8 w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 rounded-2xl overflow-hidden items-stretch">
        <div className="md:col-span-5 relative min-h-[240px] flex flex-col justify-between border-b md:border-b-0 md:border-r border-[var(--color-line)] bg-[var(--color-surface-muted)]/75 p-6 sm:p-8">
          {hasCustomLogos ? (
            <LogoStrip settings={settings} logos={logos} size="sm" />
          ) : (
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--color-line)] bg-[var(--color-surface)] text-[var(--color-sky-700)]">
              <ShieldCheck className="h-5 w-5" />
            </div>
          )}

          <div className="pt-8">
            <p className="font-mono text-[11px] font-medium text-[var(--color-sky-700)]">
              {FESTIVAL_HOST}
            </p>
            <h2 className="mt-1.5 font-display text-2xl font-bold leading-tight text-[var(--color-sky-950)] text-balance">
              {settings.festivalTitle}
            </h2>
            <p className="mt-1.5 text-xs text-[var(--color-ink-soft)]">
              {settings.academicYear}
            </p>
          </div>
        </div>

        <div className="md:col-span-7 p-6 sm:p-10 flex flex-col justify-center">
          <div className="flex items-center gap-2 text-[var(--color-sky-700)]">
            <ShieldCheck className="h-4 w-4" />
            <span className="text-xs font-semibold">
              Verified Google Account Login Only
            </span>
          </div>

          <h1 className="mt-3 font-display text-3xl font-bold text-[var(--color-sky-950)] text-balance">
            {settings.instituteName}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-soft)]">
            Strict Google account access is enforced. Sign in with your verified
            Google account to enter the console or automatically submit an
            admin request to the Website Admin Panel and Primary Super Admin.
          </p>

          <ActionFeedbackBanner
            error={error}
            onDismissError={() => setError("")}
            className="mt-5"
          />

          {!user && (
            <button
              type="button"
              disabled={busy || roleLoading}
              onClick={() => handleGoogleSignIn(false)}
              className="mt-6 flex min-h-[44px] w-full items-center justify-center gap-3 rounded-lg liquid-glass-pill-active px-5 py-3 text-sm font-semibold transition-all hover:brightness-105 disabled:opacity-60 whitespace-nowrap"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                />
              </svg>
              <span>
                {busy || roleLoading
                  ? "Verifying Google Account..."
                  : "Continue with Google"}
              </span>
            </button>
          )}

          {user && !roleLoading && !isAdmin && (
            <div className="mt-5 space-y-4">
              <div className="border-t border-[var(--color-line)] pt-4 text-xs text-[var(--color-ink)] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--color-sky-950)] truncate">
                      Signed in with Google as {user.displayName || user.email}
                    </p>
                    <p className="font-mono text-[11px] text-[var(--color-ink-soft)] truncate">
                      {user.email}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={signOut}
                    className="text-xs font-semibold text-[var(--color-rose-700)] hover:underline whitespace-nowrap shrink-0"
                  >
                    Switch Google Account
                  </button>
                </div>

                {requestLoading ? (
                  <p className="text-[11px] text-[var(--color-ink-soft)]">
                    Checking request status...
                  </p>
                ) : requestRecord?.status === "pending" ? (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-400/40 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-amber-800 dark:text-amber-200">
                    <Clock3 className="h-4 w-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">
                        Request Sent to Website Admin Panel &amp; Primary Account
                      </p>
                      <p className="mt-0.5 opacity-90">
                        Your Google request has been delivered to the Primary
                        Super Admin inbox. Once approved, click refresh below to
                        enter.
                      </p>
                    </div>
                  </div>
                ) : requestRecord?.status === "approved" ? (
                  <div className="flex items-start gap-2 rounded-xl border border-sky-400/40 bg-sky-50/80 dark:bg-sky-950/35 p-3 text-[var(--color-sky-900)]">
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <p className="font-semibold">
                        Your Admin Access Has Been Approved
                      </p>
                      <button
                        type="button"
                        onClick={refreshRole}
                        className="mt-2 inline-flex min-h-[34px] items-center gap-1.5 rounded-lg liquid-glass-pill-active px-3.5 py-1.5 text-[11px] font-semibold"
                      >
                        Enter Admin Panel
                      </button>
                    </div>
                  </div>
                ) : requestRecord?.status === "rejected" ? (
                  <div className="flex items-start gap-2 rounded-xl border border-[var(--color-rose-500)]/30 bg-[var(--color-rose-100)] p-3 text-[var(--color-rose-700)]">
                    <XCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">Previous Request Declined</p>
                      <p className="mt-0.5">
                        You may update your note below and send a fresh request
                        to the Primary Super Admin.
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-[var(--color-ink-soft)]">
                    This Google account is not yet authorized as an admin. Send
                    an access request below to the Primary Super Admin.
                  </p>
                )}
              </div>

              {(requestOpen ||
                !requestRecord ||
                requestRecord.status === "rejected" ||
                requestRecord.status === "pending") && (
                <form
                  onSubmit={handleSubmitRequest}
                  className="border-t border-[var(--color-line)] pt-4 space-y-3"
                >
                  <label className="block text-xs font-semibold text-[var(--color-sky-950)]">
                    Note to Primary Super Admin ({PRIMARY_ADMIN_EMAIL})
                  </label>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={requestMessage}
                    onChange={(e) => setRequestMessage(e.target.value)}
                    placeholder="Write your name, Madrasa role (e.g. Teacher / Convener), and why you need admin access..."
                    className="w-full rounded-lg liquid-glass-input px-3 py-2 text-xs text-[var(--color-ink)]"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      disabled={requestSubmitting}
                      className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg liquid-glass-pill-active px-4 py-2 text-xs font-semibold disabled:opacity-60 whitespace-nowrap"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>
                        {requestSubmitting
                          ? "Sending to Admin Panel & Email..."
                          : requestRecord?.status === "pending"
                            ? "Update Request & Notify"
                            : "Send Request & Notify"}
                      </span>
                    </button>

                    <a
                      href={buildMailtoHref()}
                      className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg liquid-glass-input px-4 py-2 text-xs font-semibold text-[var(--color-sky-900)] hover:border-[var(--color-sky-700)] whitespace-nowrap"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      <span>Open Email Copy</span>
                    </a>
                  </div>

                  {requestSentSuccess && (
                    <p className="text-[11px] font-semibold text-[var(--color-sky-700)]">
                      {emailDispatchState?.emailSent
                        ? `Request automatically delivered to the Website Admin Panel and emailed to ${PRIMARY_ADMIN_EMAIL}.`
                        : `Request automatically delivered to the Website Admin Panel. Use "Open Email Copy" if you also want to email ${PRIMARY_ADMIN_EMAIL} from your device mail client.`}
                    </p>
                  )}
                </form>
              )}
            </div>
          )}

          {!user && (
            <div className="mt-6 border-t border-[var(--color-line)] pt-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[var(--color-ink)]">
                  Want to become an Admin?
                </p>
                <p className="text-[11px] text-[var(--color-ink-soft)]">
                  Sign in with Google to automatically send your request to the
                  Primary Super Admin and Website Admin Panel.
                </p>
              </div>
              <button
                type="button"
                disabled={busy || roleLoading}
                onClick={() => handleGoogleSignIn(true)}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg liquid-glass-input px-4 py-2 text-xs font-semibold text-[var(--color-sky-700)] hover:border-[var(--color-sky-700)] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Request to Become Admin</span>
              </button>
            </div>
          )}

          {(() => {
            const globalCfg = normalizeLoadingEffectConfig(settings);
            const autoLabel =
              globalCfg.enabled && globalCfg.showOnAdminLogin ? "On" : "Off";
            return (
              <div className="mt-6 border-t border-[var(--color-line)] pt-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-[var(--color-sky-700)]" />
                    <span className="text-xs font-semibold text-[var(--color-ink)]">
                      Admin Login Loading Effect
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <div
                      role="group"
                      aria-label="Admin login loading effect mode"
                      className="inline-flex items-center gap-1 rounded-lg liquid-glass-input p-0.5"
                    >
                      {[
                        { id: "auto", label: `Auto (${autoLabel})` },
                        { id: "on", label: "On" },
                        { id: "off", label: "Off" },
                      ].map((opt) => {
                        const active = loginLoadingMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => {
                              const next = writeAdminLoginLoadingMode(opt.id);
                              setLoginLoadingMode(next);
                            }}
                            className={`min-h-[30px] rounded-md px-2.5 py-1 text-[11px] font-semibold transition-all whitespace-nowrap ${
                              active
                                ? "liquid-glass-pill-active"
                                : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => dispatchLoadingEffectReplay(globalCfg)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg liquid-glass-input px-3 py-1 text-[11px] font-semibold text-[var(--color-sky-700)] hover:border-[var(--color-sky-700)] whitespace-nowrap"
                    >
                      <Play className="h-3 w-3" />
                      <span>Preview</span>
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-[var(--color-ink-soft)]">
                  Control whether the blur loading animation plays on this admin login page, or preview it anytime. Global blur and duration can be edited inside Admin Settings after sign-in.
                </p>
              </div>
            );
          })()}

          <p className="mt-4 text-[11px] text-[var(--color-ink-soft)]">
            Protected administration endpoint · Verified Google accounts only
          </p>
        </div>
      </LiquidGlassPanel>

      <p className="text-center text-xs text-[var(--color-ink-soft)]">
        {settings.festivalTitle} · {settings.academicYear}
      </p>
    </div>
  );
}
