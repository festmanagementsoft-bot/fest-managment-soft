import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  Lock,
  Send,
  ShieldCheck,
  Sparkles,
  WifiOff,
  X,
} from "lucide-react";
import { auth } from "../lib/firebase.js";

const QUICK_PROMPTS = [
  {
    id: "stage_call",
    label: "Stage Reporting Notice",
    prompt:
      "Draft a short, polite notice asking upcoming stage participants and team leaders to report to the green room 15 minutes early with chest numbers.",
  },
  {
    id: "ceremony_mc",
    label: "Prize Ceremony Script",
    prompt:
      "Write a brief opening announcement for the festival prize distribution ceremony welcoming students, teachers, and visitors.",
  },
  {
    id: "scoring_rules",
    label: "Explain Scoring & Ties",
    prompt:
      "Summarize the exact scoring points, grade policy, group point division, and tie-breaker rule for our festival edition.",
  },
  {
    id: "schedule_update",
    label: "Schedule Update Notice",
    prompt:
      "Write a crisp notice informing teams about a stage venue or time update and reminding them to check the live schedule page.",
  },
];

function stripPiiLocally(text) {
  return String(text || "")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[removed-email]")
    .replace(/\b(?:\+?\d[\s-]?){8,14}\d\b/g, "[removed-phone]")
    .trim()
    .slice(0, 1000);
}

function generateLocalPrivacyReply(prompt, activeFestival, festivalTitle) {
  const lower = String(prompt || "").toLowerCase();
  const isPrathibothsava = activeFestival === "prathibothsava";
  const title =
    festivalTitle ||
    (isPrathibothsava ? "Prathibothsava" : "Jashne Rabeeh");

  if (
    lower.includes("score") ||
    lower.includes("point") ||
    lower.includes("tie") ||
    lower.includes("star") ||
    lower.includes("pen")
  ) {
    return [
      `${title} Official Scoring Rules:`,
      "• Placement Points: 1st = 10 pts, 2nd = 7 pts, 3rd = 4 pts (both Individual and Group events).",
      "• Grade Bonus: 0 bonus points. Grades appear as recognition badges (A+ >= 90%, A >= 80%, B >= 70%, C >= 60%).",
      "• Group Division for Individual Awards: Each group member receives (Program Points / Member Count) toward Star & Pen of the Fest.",
      isPrathibothsava
        ? "• Champion Awards (Boys-Only): Star of the Fest goes to highest Stage marks/points; Pen of the Fest goes to highest Off-Stage marks/points."
        : "• Champion Awards: Star of the Fest goes to top Boys scorer; Pen of the Fest goes to top Girls scorer.",
      "• Tie-Breaker: Higher total raw marks across qualifying events wins; if still equal, displayed as Tie.",
    ].join("\n");
  }

  if (lower.includes("ceremony") || lower.includes("prize") || lower.includes("mc")) {
    return [
      `Assalamu Alaikum and warm welcome to the ${title} Prize Distribution Ceremony.`,
      "",
      "We thank our Principal, committee members, teachers, team leaders, and participants for making this festival memorable.",
      "Winners are kindly requested to assemble near the main stage according to their category and zone order with their chest cards.",
      "Certificates and award standings are also live on the public festival portal.",
    ].join("\n");
  }

  if (lower.includes("schedule") || lower.includes("venue") || lower.includes("time")) {
    return [
      `Schedule Update — ${title}`,
      "",
      isPrathibothsava
        ? "Team leaders and participants are informed that stage timings and break intervals have been updated on the live timetable. Please check your Stage 1 / Stage 2 / Stage 3 / Off-Stage slot before reporting."
        : "Team leaders and participants are informed that today's Madrasa stage sequence and between-class Off-Stage updates are live on the Schedule page. Please follow the 1st / 2nd / 3rd call order.",
    ].join("\n");
  }

  return [
    `Official Notice — ${title}`,
    "",
    "All participants scheduled for upcoming programs are requested to report to the green room 15 minutes before their turn.",
    "Please wear your official chest card clearly and coordinate with your team leader or assistant leader for confirmation.",
    "",
    "(Generated 100% locally in-browser — zero data transmitted.)",
  ].join("\n");
}

export default function AdminAiAssistant({
  open = false,
  onClose,
  activeFestival = "jashne_rabeeh",
  festivalTitle = "",
}) {
  const [prompt, setPrompt] = useState("");
  const [localOnly, setLocalOnly] = useState(true);
  const [serverConfigured, setServerConfigured] = useState(false);
  const [modelLabel, setModelLabel] = useState("Gemini 3.5 Flash-Lite");
  const [checkingServer, setCheckingServer] = useState(false);
  const [loading, setLoading] = useState(false);
  const [reply, setReply] = useState("");
  const [notice, setNotice] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setCheckingServer(true);
    (async () => {
      try {
        const token = await auth.currentUser?.getIdToken?.();
        if (!token) return;
        const resp = await fetch("/api/ai/status", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!resp.ok) return;
        const data = await resp.json();
        if (!cancelled) {
          const configured = Boolean(data?.configured);
          setServerConfigured(configured);
          if (data?.modelLabel) setModelLabel(data.modelLabel);
          if (configured) setLocalOnly(false);
        }
      } catch {
        // Stay cleanly in Local Only mode if offline
      } finally {
        if (!cancelled) setCheckingServer(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open]);

  if (!open) return null;

  const handleGenerate = async (overridePrompt) => {
    const raw = (overridePrompt ?? prompt).trim();
    setErrorMsg("");
    setNotice("");
    if (raw.length < 3) {
      setNotice("Please enter a short instruction or choose a template below.");
      return;
    }

    const sanitized = stripPiiLocally(raw);
    if (sanitized !== raw) {
      setNotice("Privacy shield removed email/phone text before processing.");
    }
    setCopied(false);

    if (localOnly) {
      const localText = generateLocalPrivacyReply(
        sanitized,
        activeFestival,
        festivalTitle,
      );
      setReply(localText);
      return;
    }

    setLoading(true);
    try {
      const token = await auth.currentUser?.getIdToken?.();
      if (!token) {
        throw new Error("Admin session expired. Please sign in again.");
      }
      const resp = await fetch("/api/ai/assist", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          prompt: sanitized,
          edition: activeFestival,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setErrorMsg(
          data?.error ||
            `${modelLabel} request failed (${resp.status}). Check Settings > Secrets or switch to Local Only mode.`,
        );
        return;
      }
      setReply(data.reply || "");
    } catch (err) {
      setErrorMsg(
        err?.message ||
          `Unable to reach ${modelLabel}. You can switch to Local Only mode for offline templates.`,
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!reply) return;
    try {
      await navigator.clipboard.writeText(reply);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Committee Writing & Rules Assistant"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="liquid-glass animate-surface-in w-full max-w-2xl rounded-2xl overflow-hidden text-[var(--color-ink)] shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--color-line)] px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-surface-muted)] text-[var(--color-sky-700)] shrink-0">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[var(--color-sky-950)] truncate">
                {modelLabel} · Committee Assistant
              </h3>
              <p className="text-[11px] text-[var(--color-ink-soft)] truncate">
                Stateless drafting &amp; rules check — personal student or finance data are never sent.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close helper"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg liquid-glass-input text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Privacy & Provider Mode Selector */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-line)] bg-[var(--color-surface-muted)]/60 px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-xs">
              {localOnly ? (
                <WifiOff className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-sky-700)] shrink-0" />
              )}
              <span className="font-semibold text-[var(--color-ink)]">
                {localOnly
                  ? "Local Privacy Mode (0 bytes sent to any server)"
                  : `${modelLabel} (Stateless · PII stripped)`}
              </span>
            </div>

            <div className="inline-flex items-center gap-1 rounded-lg liquid-glass-input p-0.5">
              <button
                type="button"
                onClick={() => {
                  setLocalOnly(true);
                  setErrorMsg("");
                }}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  localOnly
                    ? "liquid-glass-pill-active"
                    : "text-[var(--color-ink-soft)]"
                }`}
              >
                Local Only
              </button>
              <button
                type="button"
                disabled={checkingServer}
                onClick={() => {
                  setLocalOnly(false);
                  setErrorMsg("");
                }}
                title={
                  serverConfigured
                    ? `Use ${modelLabel} server-side`
                    : "Configure GEMINI_API_KEY in Settings > Secrets to use Gemini"
                }
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                  !localOnly
                    ? "liquid-glass-pill-active"
                    : "text-[var(--color-ink-soft)]"
                }`}
              >
                {!serverConfigured && <Lock className="h-2.5 w-2.5" />}
                <span>Gemini Flash-Lite</span>
              </button>
            </div>
          </div>

          {/* Quick Templates */}
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  setPrompt(tpl.prompt);
                  handleGenerate(tpl.prompt);
                }}
                className="rounded-lg liquid-glass-input px-2.5 py-1.5 text-xs font-medium hover:border-[var(--color-sky-700)]"
              >
                {tpl.label}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            <textarea
              rows={3}
              maxLength={1000}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ask to draft an announcement, stage update, or verify scoring & tie-breaker rules..."
              className="w-full rounded-xl liquid-glass-input px-3.5 py-2.5 text-sm leading-relaxed"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-[var(--color-ink-soft)]">
                Emails &amp; phone numbers are stripped automatically. Use &ldquo;AI Score &amp; Tie Check&rdquo; in Mark Entry &amp; Results for live math verification.
              </span>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleGenerate()}
                className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-pill-active px-4 py-2 min-h-[38px] text-xs font-semibold hover:brightness-105 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{loading ? "Generating..." : "Generate"}</span>
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {notice && (
            <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-800 dark:text-amber-300">
              {notice}
            </p>
          )}

          {reply && (
            <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-surface)] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--color-line)] pb-2">
                <span className="font-mono text-[11px] font-semibold text-[var(--color-sky-700)]">
                  Generated Output · {localOnly ? "Local Privacy Mode" : modelLabel}
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 rounded-md liquid-glass-input px-2.5 py-1 text-[11px] font-semibold hover:border-[var(--color-sky-700)]"
                >
                  {copied ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>Copy Text</span>
                    </>
                  )}
                </button>
              </div>
              <p className="text-xs leading-relaxed whitespace-pre-line text-[var(--color-ink)]">
                {reply}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
