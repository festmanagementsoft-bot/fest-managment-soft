import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  Clock3,
  Mail,
  Send,
  ShieldCheck,
  UserPlus,
  XCircle,
} from "lucide-react";
import { LiquidGlassPanel } from "../components/LiquidGlass.jsx";
import { useAuth } from "../lib/authContext.jsx";
import { PRIMARY_ADMIN_EMAIL } from "../lib/firebase.js";
import {
  getDefaultSettings,
  getMyAdminRequest,
  subscribeSettings,
  submitAdminRequest,
} from "../lib/festivalService.js";
import { FESTIVAL_HOST } from "../lib/festivalExports.js";
import { safeImageSource } from "../lib/securityFirewall.js";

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
    getDefaultSettings(activeFestival),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [logoFailed, setLogoFailed] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const [requestMessage, setRequestMessage] = useState("");
  const [requestRecord, setRequestRecord] = useState(null);
  const [requestLoading, setRequestLoading] = useState(false);
  const [requestSubmitting, setRequestSubmitting] = useState(false);
  const [requestSentSuccess, setRequestSentSuccess] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    setLogoFailed(false);
    return subscribeSettings(activeFestival, setSettings);
  }, [activeFestival]);

  const customLogo = !logoFailed ? safeImageSource(settings?.logoUrl) : "";

  useEffect(() => {
    if (authReady && !roleLoading && user && isAdmin) {
      navigate("/admin", { replace: true });
    }
  }, [authReady, roleLoading, user, isAdmin, navigate]);

  const loadExistingRequest = useCallback(async (uid) => {
    if (!uid) {
      setRequestRecord(null);
      return;
    }
    setRequestLoading(true);
    try {
      const rec = await getMyAdminRequest(uid);
      setRequestRecord(rec);
      if (rec?.message) {
        setRequestMessage(rec.message);
      }
    } catch {
      setRequestRecord(null);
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

  const handleGoogleSignIn = async (openRequestAfter = false) => {
    setError("");
    setRequestSentSuccess(false);
    setBusy(true);
    try {
      const loggedInUser = await signInWithGoogle();
      if (openRequestAfter) {
        setRequestOpen(true);
      }
      if (loggedInUser?.uid) {
        await loadExistingRequest(loggedInUser.uid);
      }
    } catch (err) {
      setError(
        err?.message ||
          "Google Sign-In could not be completed. Please try again.",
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
      await submitAdminRequest({ message: requestMessage });
      await loadExistingRequest(user?.uid);
      setRequestSentSuccess(true);
    } catch (err) {
      setError(
        err?.message || "Could not submit your admin request right now.",
      );
    } finally {
      setRequestSubmitting(false);
    }
  };

  const buildMailtoHref = () => {
    const applicantName = user?.displayName || "Admin Applicant";
    const applicantEmail = user?.email || "";
    const subject = `Admin Access Request — ${settings.festivalTitle || "Festival Portal"}`;
    const body = [
      `Assalamu Alaikum Super Admin,`,
      ``,
      `I am requesting Admin access for ${settings.instituteName || "Hidayathussibiyan Madrasa"} (${settings.festivalTitle || "Festival Portal"}).`,
      ``,
      `Applicant Name: ${applicantName}`,
      `Google Email: ${applicantEmail}`,
      `User ID: ${user?.uid || ""}`,
      `Message: ${requestMessage.trim() || "(No additional note)"}`,
      ``,
      `Please review and accept or promote this request in Super Admin Access inside ${FESTIVAL_HOST}/authorized-by-me/pages/admin.`,
    ].join("\n");
    return `mailto:${PRIMARY_ADMIN_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  return (
    <div className="min-h-screen flex flex-col justify-between px-4 sm:px-6 py-8 text-[var(--color-ink)] overflow-x-clip">
      <div className="mx-auto w-full max-w-4xl">
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-xl liquid-glass-input px-4 py-2 text-xs font-semibold text-[var(--color-ink-soft)] hover:text-[var(--color-sky-900)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Festival Hub</span>
        </Link>
      </div>

      <LiquidGlassPanel className="mx-auto my-8 w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 rounded-3xl overflow-hidden items-stretch">
        <div className="md:col-span-5 relative min-h-[240px] flex flex-col justify-between border-b md:border-b-0 md:border-r border-[var(--color-line)] bg-gradient-to-br from-sky-100/80 via-white/50 to-sky-50/70 dark:from-[#081931] dark:via-[#0B2242] dark:to-[#103664] p-7">
          {customLogo ? (
            <img
              src={customLogo}
              alt={`${settings.instituteName} logo`}
              referrerPolicy="no-referrer"
              onError={() => setLogoFailed(true)}
              className="h-14 w-14 rounded-2xl object-cover border border-[var(--color-line)] bg-white/80 dark:bg-sky-950/60"
            />
          ) : (
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl liquid-glass-input text-[var(--color-sky-700)]">
              <ShieldCheck className="h-5 w-5" />
            </div>
          )}

          <div>
            <p className="font-mono text-[11px] font-medium text-[var(--color-sky-700)]">
              {FESTIVAL_HOST}
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold leading-tight text-[var(--color-sky-950)] text-balance">
              {settings.festivalTitle}
            </h2>
            <p className="mt-1 text-xs text-[var(--color-ink-soft)]">
              {settings.academicYear}
            </p>
          </div>
        </div>

        <div className="md:col-span-7 p-7 sm:p-10 flex flex-col justify-center">
          <div className="flex items-center gap-2 text-[var(--color-sky-700)]">
            <ShieldCheck className="h-5 w-5" />
            <span className="text-xs font-semibold">
              Authorized Admin & Super Admin Access
            </span>
          </div>

          <h1 className="mt-3 font-display text-3xl font-bold text-[var(--color-sky-950)] text-balance">
            {settings.instituteName}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-soft)]">
            Sign in with your authorized Google account to manage teams,
            participants, judging marks, PDF reports, and festival editions.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-5 rounded-2xl border border-[var(--color-rose-500)]/30 bg-[var(--color-rose-100)] px-4 py-3 text-xs font-medium text-[var(--color-rose-700)]"
            >
              {error}
            </div>
          )}

          {!user && (
            <button
              type="button"
              disabled={busy || roleLoading}
              onClick={() => handleGoogleSignIn(false)}
              className="mt-6 flex w-full items-center justify-center gap-3 rounded-xl liquid-glass-pill-active px-5 py-3 text-sm font-semibold transition-all hover:brightness-105 disabled:opacity-60 whitespace-nowrap"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                />
              </svg>
              <span>
                {busy || roleLoading
                  ? "Verifying Account..."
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
                      Signed in as {user.displayName || user.email}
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
                        Request Pending Super Admin Approval
                      </p>
                      <p className="mt-0.5 opacity-90">
                        Your message has been delivered to the Super Admin
                        Console. Once approved, click refresh below to enter.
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
                        className="mt-2 inline-flex items-center gap-1.5 rounded-xl liquid-glass-pill-active px-3.5 py-1.5 text-[11px] font-semibold"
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
                        to the Super Admin.
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-[var(--color-ink-soft)]">
                    This Google account is not yet authorized as an admin. Send
                    an access request below for the Super Admin to review.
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
                    Message to Super Admin ({PRIMARY_ADMIN_EMAIL})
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
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl liquid-glass-pill-active px-4 py-2 text-xs font-semibold disabled:opacity-60 whitespace-nowrap"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>
                        {requestSubmitting
                          ? "Sending Request..."
                          : requestRecord?.status === "pending"
                            ? "Update Request Message"
                            : "Send Request to Super Admin"}
                      </span>
                    </button>

                    <a
                      href={buildMailtoHref()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl liquid-glass-input px-4 py-2 text-xs font-semibold text-[var(--color-sky-900)] hover:border-[var(--color-sky-700)] whitespace-nowrap"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      <span>Send Email Copy</span>
                    </a>
                  </div>

                  {requestSentSuccess && (
                    <p className="text-[11px] font-semibold text-[var(--color-sky-700)]">
                      Request saved in the Super Admin inbox. Use &ldquo;Send
                      Email Copy&rdquo; if you also want to notify{" "}
                      {PRIMARY_ADMIN_EMAIL} via your mail app.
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
                  Need coordinator or admin access?
                </p>
                <p className="text-[11px] text-[var(--color-ink-soft)]">
                  Sign in with Google to message the Super Admin for approval.
                </p>
              </div>
              <button
                type="button"
                disabled={busy || roleLoading}
                onClick={() => handleGoogleSignIn(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl liquid-glass-input px-4 py-2 text-xs font-semibold text-[var(--color-sky-700)] hover:border-[var(--color-sky-700)] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Request to Become Admin</span>
              </button>
            </div>
          )}

          <p className="mt-5 text-[11px] text-[var(--color-ink-soft)]">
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
