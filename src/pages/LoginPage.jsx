import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  Clock3,
  Mail,
  Moon,
  Send,
  ShieldCheck,
  Sun,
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
import { cleanMetadataField } from "../lib/headerFormatting.ts";
import { setTheme, useTheme } from "../lib/themeStore.js";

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
  const theme = useTheme();
  const [settings, setSettings] = useState(() =>
    getCachedSettings(activeFestival),
  );
  const [logos, setLogos] = useState(() => getCachedLogos(activeFestival));
  const [authTab, setAuthTab] = useState("admin");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [requestMessage, setRequestMessage] = useState("");
  const [requestRecord, setRequestRecord] = useState(null);
  const [requestLoading, setRequestLoading] = useState(false);
  const [requestSubmitting, setRequestSubmitting] = useState(false);
  const [requestSentSuccess, setRequestSentSuccess] = useState(false);
  const [emailDispatchState, setEmailDispatchState] = useState(null);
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
    async ({ customMessage = "" } = {}) => {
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
      return notifyResult;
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
        setAuthTab("request");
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

  const festivalTitle =
    cleanMetadataField(settings.festivalTitle, 140) || "Festival Portal";
  const instituteName =
    cleanMetadataField(settings.instituteName, 140) ||
    "Hidayathussibiyan Madrasa";

  return (
    <div className="min-h-screen flex flex-col justify-between px-4 sm:px-6 py-5 text-[var(--color-ink)] overflow-x-clip">
      {/* Top Bar matching main-soft-project-hp auth portal */}
      <header className="mx-auto w-full max-w-5xl flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2 rounded-full border border-[var(--color-line)] bg-[var(--color-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--color-ink)] shadow-xs">
          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>Institute Event Portal</span>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl liquid-glass-input px-3.5 py-2 text-xs font-semibold text-[var(--color-ink-soft)] hover:text-[var(--color-ink)] whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Festival Hub</span>
          </Link>
          <button
            type="button"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            aria-label={
              theme === "dark"
                ? "Switch to light mode"
                : "Switch to dark mode"
            }
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl liquid-glass-input text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
        </div>
      </header>

      {/* Centered 460px Auth Card */}
      <main className="my-8 flex flex-1 items-center justify-center">
        <LiquidGlassPanel
          interactive
          className="w-full max-w-[460px] rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6"
        >
          {/* Portal Header Emblem */}
          <div className="text-center space-y-3">
            <div className="flex justify-center">
              {settings?.logoUrl || logos?.length > 0 ? (
                <LogoStrip
                  settings={settings}
                  logos={logos}
                  size="sm"
                  showFallbackEmblem
                  maxLogos={1}
                />
              ) : (
                <div className="flex h-[60px] w-[60px] items-center justify-center overflow-hidden rounded-2xl bg-[#06130F] ring-1 ring-emerald-500/35 shadow-lg shadow-emerald-950/25">
                  <img
                    src="/assets/fms-logo.svg"
                    alt="FMS"
                    width="60"
                    height="60"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
              )}
            </div>

            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--color-sky-950)]">
                Event Portal
              </h1>
              <p className="mt-1 text-xs font-medium text-[var(--color-ink-soft)]">
                {instituteName} · {festivalTitle}
              </p>
            </div>
          </div>

          {/* Segmented Dual Tabs (Admin Login vs Teacher / Request Access) */}
          {!user && (
            <div
              role="tablist"
              aria-label="Portal sign-in mode"
              className="grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--color-line)] bg-[var(--color-surface-muted)] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={authTab === "admin"}
                onClick={() => setAuthTab("admin")}
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
                  authTab === "admin"
                    ? "bg-[var(--color-surface)] text-[var(--color-ink)] shadow-xs border border-[var(--color-line)]"
                    : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                }`}
              >
                Admin Login
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authTab === "request"}
                onClick={() => setAuthTab("request")}
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
                  authTab === "request"
                    ? "bg-[var(--color-surface)] text-[var(--color-ink)] shadow-xs border border-[var(--color-line)]"
                    : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                }`}
              >
                Teacher / Request
              </button>
            </div>
          )}

          <ActionFeedbackBanner
            error={error}
            onDismissError={() => setError("")}
          />

          {/* Unauthenticated Views */}
          {!user && authTab === "admin" && (
            <div className="space-y-4">
              <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/10 px-4 py-3 text-xs leading-relaxed text-indigo-900 dark:text-indigo-200">
                Sign in with your authorized Google account to access the Festival Control Center, Mark Entry, and Official Certificates.
              </div>

              <button
                type="button"
                disabled={busy || roleLoading}
                onClick={() => handleGoogleSignIn(false)}
                className="flex min-h-[48px] w-full items-center justify-center gap-3 rounded-xl liquid-glass-pill-active px-5 py-3 text-sm font-bold transition-all hover:brightness-105 disabled:opacity-60"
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
            </div>
          )}

          {!user && authTab === "request" && (
            <div className="space-y-4">
              <div className="rounded-xl border border-violet-500/25 bg-violet-500/10 px-4 py-3 text-xs leading-relaxed text-violet-900 dark:text-violet-200">
                Teachers or committee members can sign in with Google to automatically send an admin access request to the Primary Super Admin.
              </div>

              <div>
                <label
                  htmlFor="login-pre-request-note"
                  className="mb-1.5 block text-xs font-semibold text-[var(--color-ink)]"
                >
                  Your Role &amp; Note (optional)
                </label>
                <textarea
                  id="login-pre-request-note"
                  rows={2}
                  maxLength={500}
                  value={requestMessage}
                  onChange={(e) => setRequestMessage(e.target.value)}
                  placeholder="Write your name and Madrasa role (e.g. Teacher / Stage Convener)..."
                  className="w-full rounded-xl liquid-glass-input px-3 py-2 text-xs text-[var(--color-ink)]"
                />
              </div>

              <button
                type="button"
                disabled={busy || roleLoading}
                onClick={() => handleGoogleSignIn(true)}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl liquid-glass-pill-active px-5 py-3 text-sm font-bold transition-all hover:brightness-105 disabled:opacity-60"
              >
                <UserPlus className="h-4 w-4" />
                <span>
                  {busy || roleLoading
                    ? "Submitting Google Request..."
                    : "Sign In with Google & Request Access"}
                </span>
              </button>
            </div>
          )}

          {/* Authenticated Non-Admin Request Status & Update Form */}
          {user && !roleLoading && !isAdmin && (
            <div className="space-y-4">
              <div className="border-t border-[var(--color-line)] pt-4 text-xs text-[var(--color-ink)] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--color-sky-950)] truncate">
                      {user.displayName || user.email}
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
                    Switch Account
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
                        Your request has been delivered to the Primary Super Admin inbox.
                      </p>
                    </div>
                  </div>
                ) : requestRecord?.status === "approved" ? (
                  <div className="flex items-start gap-2 rounded-xl border border-violet-400/40 bg-violet-50/80 dark:bg-violet-950/35 p-3 text-[var(--color-sky-900)]">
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
                        Update your note below and send a fresh request to the Primary Super Admin.
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-[var(--color-ink-soft)]">
                    This Google account is not yet authorized as an admin. Send an access request below.
                  </p>
                )}
              </div>

              {(!requestRecord ||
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
                    className="w-full rounded-xl liquid-glass-input px-3 py-2 text-xs text-[var(--color-ink)]"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      disabled={requestSubmitting}
                      className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl liquid-glass-pill-active px-4 py-2 text-xs font-semibold disabled:opacity-60 whitespace-nowrap"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>
                        {requestSubmitting
                          ? "Sending..."
                          : requestRecord?.status === "pending"
                            ? "Update Request"
                            : "Send Request"}
                      </span>
                    </button>

                    <a
                      href={buildMailtoHref()}
                      className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl liquid-glass-input px-3.5 py-2 text-xs font-semibold text-[var(--color-sky-900)] hover:border-[var(--color-sky-700)] whitespace-nowrap"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      <span>Open Email Copy</span>
                    </a>
                  </div>

                  {requestSentSuccess && (
                    <p className="text-[11px] font-semibold text-[var(--color-sky-700)]">
                      {emailDispatchState?.emailSent
                        ? `Request delivered to Admin Panel and emailed to ${PRIMARY_ADMIN_EMAIL}.`
                        : `Request saved to the Website Admin Panel. Use "Open Email Copy" if you also want to send a mail client copy.`}
                    </p>
                  )}
                </form>
              )}
            </div>
          )}

          <div className="border-t border-[var(--color-line)] pt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--color-ink-soft)]">
            <span>Verified Google Auth only</span>
            <span className="font-mono font-semibold text-[var(--color-sky-900)]">
              {FESTIVAL_HOST}
            </span>
          </div>
        </LiquidGlassPanel>
      </main>

      <footer className="text-center text-xs text-[var(--color-ink-soft)]">
        {[festivalTitle, cleanMetadataField(settings.academicYear, 40)]
          .filter(Boolean)
          .join(" · ")}
      </footer>
    </div>
  );
}
