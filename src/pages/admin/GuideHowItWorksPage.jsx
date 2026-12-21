import { useMemo } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Circle,
  Command,
  FileText,
  Layers,
  Megaphone,
  Monitor,
  Settings,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  Wand2,
} from "lucide-react";
import { LiquidGlassPanel } from "../../components/LiquidGlass.jsx";
import { useAdminFestivalData } from "../../lib/adminDataContext.jsx";
import { FESTIVAL_EDITIONS } from "../../lib/festivalService.js";

export default function GuideHowItWorksPage() {
  const {
    activeFestival,
    teams,
    categories,
    students,
    programs,
    registrations,
    schedules,
    judges,
    publishedResults,
    zonesList,
  } = useAdminFestivalData();

  const editionLabel =
    FESTIVAL_EDITIONS[activeFestival]?.label || activeFestival;
  const isPrathibothsava = activeFestival === "prathibothsava";

  const seriesFormula = useMemo(
    () => zonesList.map((z, i) => `${z} (${(i + 1) * 100}s)`).join(" · "),
    [zonesList],
  );

  const workflowSteps = useMemo(
    () => [
      {
        step: "01",
        title: "Teams, Zones & Categories",
        desc: "Create competing teams, set Zone order, and link classes or max entry caps to each category.",
        status:
          teams.length > 0 && categories.length > 0
            ? `${teams.length} teams · ${categories.length} categories`
            : "Needs setup",
        done: teams.length > 0 && categories.length > 0,
        to: "/admin/teams",
        cta: "Open Teams & Zones",
        icon: Layers,
      },
      {
        step: "02",
        title: "Students & Automatic Chest Numbers",
        desc: "Add individually, Quick Paste lists, or import Excel. Chest numbers follow each Zone automatically.",
        status:
          students.length > 0
            ? `${students.length} students enrolled`
            : "No students yet",
        done: students.length > 0,
        to: "/admin/students",
        cta: "Open Students",
        icon: Users,
      },
      {
        step: "03",
        title: "Programs & Blind Codes",
        desc: "Load presets or add events, enroll eligible students, and shuffle anonymous A, B, C judge codes.",
        status:
          programs.length > 0
            ? `${programs.length} programs · ${registrations.length} entries`
            : "No programs yet",
        done: programs.length > 0 && registrations.length > 0,
        to: "/admin/programs",
        cta: "Open Programs",
        icon: Sparkles,
      },
      {
        step: "04",
        title: "Stage & Off-Stage Schedule",
        desc: isPrathibothsava
          ? "Organize Stage 1/2/3 & Off-Stage timelines, break slots, and live stage status badges."
          : "Assign event dates, venues, Off-Stage buffers between classes, and live stage progress.",
        status:
          schedules.length > 0
            ? `${schedules.length} timed slots`
            : "Optional — no slots yet",
        done: schedules.length > 0,
        to: "/admin/schedule",
        cta: "Open Schedule",
        icon: Calendar,
      },
      {
        step: "05",
        title: "Public Notices",
        desc: "Pin green-room call notices, schedule revisions, or announcements straight to the public portal.",
        status: "Ready anytime",
        done: true,
        to: "/admin/announcements",
        cta: "Open Notices",
        icon: Megaphone,
      },
      {
        step: "06",
        title: "Judges & Mark Entry",
        desc: "Assign panel judges, enter marks out of Max Marks, verify blind codes, and publish results live.",
        status:
          publishedResults.length > 0
            ? `${publishedResults.length} / ${programs.length} published`
            : `${judges.filter((j) => j.status !== "disabled").length} active judges`,
        done: publishedResults.length > 0,
        to: "/admin/mark-entry",
        cta: "Enter Marks",
        icon: Award,
      },
      {
        step: "07",
        title: "Results, Posters & Print Packs",
        desc: "Export chest cards, call sheets, individual Top Scorers, Star & Pen awards, and monochrome PDFs.",
        status:
          publishedResults.length > 0
            ? "Ready for export"
            : "Unlocks as marks publish",
        done: publishedResults.length > 0,
        to: "/admin/results",
        cta: "Open Results & PDFs",
        icon: FileText,
      },
    ],
    [
      isPrathibothsava,
      teams.length,
      categories.length,
      students.length,
      programs.length,
      registrations.length,
      schedules.length,
      judges,
      publishedResults.length,
    ],
  );

  const completedCount = workflowSteps.filter((s) => s.done).length;

  const automationFeatures = [
    {
      icon: Wand2,
      title: "Automatic Zone Chest Assignment",
      body: `Every Zone maps to an automatic hundred series (${seriesFormula}). Choosing or switching a student's Zone, moving selected students via Apply Group, importing Excel without ChestNo, editing a Category's Zone, or reordering Zones automatically updates chest numbers and syncs linked program registrations.`,
    },
    {
      icon: UserCheck,
      title: "Blind Judging & Auto Ranking",
      body: "Entries can be shuffled into anonymous letters (A, B, C...) so judges score without knowing student or team names. Dense ranks (1st, 2nd, 3rd), A+/A/B/C grades, and team totals recalculate cleanly across single or multi-judge panels.",
    },
    {
      icon: ShieldCheck,
      title: "Edition Guardrails & Live Propagation",
      body: isPrathibothsava
        ? "Prathibothsava enforces Boys-only roster rules, Stage 1/2/3 venues, and Top Scorer / Star & Pen rules cleanly isolated from Jashne Rabeeh. Renaming a student, team, or zone updates linked entries and scoreboards automatically."
        : "Jashne Rabeeh supports Boys & Girls wings, separate Star/Pen champions, and zone-scoped awards isolated from Prathibothsava. Updating a student, team, or zone cascades automatically to linked registrations and published results.",
    },
    {
      icon: Command,
      title: "Fast Desktop Navigation & Shortcuts",
      body: "Keep the sidebar open on desktop to jump between workspaces immediately. Press Cmd/Ctrl + K anywhere to jump to any page or search a student, chest number, or program directly; press Cmd/Ctrl + J for the built-in Festival Assistant.",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
            How {editionLabel} Works
          </h2>
          <p className="mt-0.5 text-xs text-[var(--color-ink-soft)]">
            Complete setup workflow, automatic chest numbering rules, and keyboard shortcuts in one reference place.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/admin"
            className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3.5 py-2 min-h-[38px] text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
          >
            <span>Back to Overview</span>
          </Link>
          <Link
            to="/admin/settings"
            className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-input px-3.5 py-2 min-h-[38px] text-xs font-semibold hover:border-[var(--color-sky-700)] whitespace-nowrap shrink-0"
          >
            <Settings className="h-3.5 w-3.5" />
            <span>Festival Settings</span>
          </Link>
          <Link
            to="/live-display"
            className="inline-flex items-center gap-1.5 rounded-lg liquid-glass-pill-active px-3.5 py-2 min-h-[38px] text-xs font-semibold hover:brightness-105 whitespace-nowrap shrink-0"
          >
            <Monitor className="h-3.5 w-3.5" />
            <span>Projector Display</span>
          </Link>
        </div>
      </div>

      {/* Automation & Rules */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {automationFeatures.map((item) => {
          const Icon = item.icon;
          return (
            <LiquidGlassPanel
              key={item.title}
              className="rounded-2xl p-5 space-y-2"
            >
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-sky-700)]/12 text-[var(--color-sky-700)] shrink-0">
                  <Icon className="h-4 w-4" />
                </span>
                <h3 className="font-display text-sm font-bold text-[var(--color-sky-950)]">
                  {item.title}
                </h3>
              </div>
              <p className="text-xs leading-relaxed text-[var(--color-ink-soft)]">
                {item.body}
              </p>
            </LiquidGlassPanel>
          );
        })}
      </div>

      {/* Interactive Setup Checklist */}
      <LiquidGlassPanel as="section" className="rounded-2xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-line)] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-4 w-4 text-[var(--color-sky-700)] shrink-0" />
            <div>
              <h3 className="text-sm font-bold text-[var(--color-ink)]">
                Festival Setup Roadmap
              </h3>
              <p className="text-xs text-[var(--color-ink-soft)]">
                Follow these seven stages in order, or jump straight to any incomplete step.
              </p>
            </div>
          </div>
          <span className="font-mono text-xs font-bold tabular-nums text-[var(--color-sky-700)]">
            {completedCount} / {workflowSteps.length} Complete
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 p-4 sm:p-5">
          {workflowSteps.map((item) => {
            const StepIcon = item.icon;
            return (
              <div
                key={item.step}
                className="rounded-xl border border-[var(--color-line)] bg-[var(--color-surface-muted)]/40 p-4 flex flex-col justify-between gap-3 hover:border-[var(--color-sky-700)]/45 transition-colors"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-[var(--color-sky-700)]">
                      <StepIcon className="h-3.5 w-3.5" />
                      <span>Stage {item.step}</span>
                    </span>
                    {item.done ? (
                      <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0" />
                    ) : (
                      <Circle className="h-4 w-4 text-[var(--color-ink-soft)] opacity-50 shrink-0" />
                    )}
                  </div>
                  <h4 className="font-display text-sm font-bold text-[var(--color-sky-950)]">
                    {item.title}
                  </h4>
                  <p className="text-xs leading-relaxed text-[var(--color-ink-soft)]">
                    {item.desc}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[var(--color-line)] pt-2.5">
                  <span className="font-mono text-[11px] text-[var(--color-ink-soft)] truncate">
                    {item.status}
                  </span>
                  <Link
                    to={item.to}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-sky-700)] hover:underline whitespace-nowrap shrink-0"
                  >
                    <span>{item.cta}</span>
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </LiquidGlassPanel>
    </div>
  );
}
