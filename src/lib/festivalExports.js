import { createElement } from "react";
import {
  compareClassNames,
  computeStarAndPenAwards,
  formatOrdinal,
  formatPoints,
  getZoneSeriesBaseFromZoneType,
  resolveFestivalZones,
  sortCategoriesZoneFirst,
  sortStudentsZoneClassOrder,
} from "./festivalService.js";
import {
  buildFourUpJudgeSheets,
  formatJudgeSlipRow,
} from "./judgePdfLayout.js";
import {
  computeA4PrintableHeightPx,
  computeA4PrintableWidthPx,
  makeCertificateGradientIds,
} from "./pdfLayoutMath.ts";
import { formatProgramNumber } from "./programNumbering.ts";

export const FESTIVAL_DOMAIN = "https://fest-management-soft.web.app";
export const FESTIVAL_HOST = "fest-management-soft.web.app";

let qrDepsPromise = null;
function loadQrDeps() {
  if (!qrDepsPromise) {
    qrDepsPromise = Promise.all([
      import("react-dom/server"),
      import("qrcode.react"),
    ]).then(([rds, qr]) => ({
      renderToStaticMarkup: rds.renderToStaticMarkup,
      QRCodeSVG: qr.QRCodeSVG,
    }));
  }
  return qrDepsPromise;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getSettingsMeta(settings) {
  return {
    institute: settings?.instituteName || "Hidayathussibiyan Madrasa",
    festival: settings?.festivalTitle || "Melad Festival",
    academicYear: settings?.academicYear || "1448 AH / 2026",
    location: settings?.location || "",
  };
}

function buildProgramsByStudentMap(registrations = [], programsMap = new Map()) {
  const progsByStudent = new Map();
  registrations.forEach((reg) => {
    const p = programsMap.get(reg.programId);
    const numLabel = p?.code ? `${formatProgramNumber(p.code)} ` : "";
    const label = p ? `${numLabel}${p.name}` : reg.programId;
    (reg.studentIds || []).forEach((sid) => {
      const list = progsByStudent.get(sid) || [];
      if (!list.includes(label)) list.push(label);
      progsByStudent.set(sid, list);
    });
  });
  return progsByStudent;
}

function buildPdfBannerHtml({
  institute,
  academicYear,
  title,
  subtitle = "",
  metaRight = "",
  qrMarkup = "",
  compact = false,
  monochrome = true,
}) {
  const qrBorder = monochrome ? "#111827" : "#BAE6FD";
  return `
    <div class="pdf-header-banner" ${compact ? 'style="padding:10px 16px;margin-bottom:12px;"' : ""}>
      <div>
        <p class="pdf-kicker">${escapeHtml(institute)} · ${escapeHtml(academicYear)}</p>
        <h1 class="pdf-title" ${compact ? 'style="font-size:16px;"' : ""}>${escapeHtml(title)}</h1>
        ${subtitle ? `<p class="pdf-subtitle">${escapeHtml(subtitle)}</p>` : ""}
      </div>
      <div style="display:flex;align-items:center;gap:10px;">
        <div class="pdf-domain-chip">
          <div class="pdf-domain-url">${FESTIVAL_HOST}</div>
          ${metaRight ? `<div class="pdf-meta-date">${escapeHtml(metaRight)}</div>` : ""}
        </div>
        ${qrMarkup ? `<div style="background:#fff;padding:3px;border-radius:6px;border:1px solid ${qrBorder};">${qrMarkup}</div>` : ""}
      </div>
    </div>
  `;
}

async function makeQrSvgMarkup(value, size = 56, monochrome = false) {
  try {
    const { renderToStaticMarkup, QRCodeSVG } = await loadQrDeps();
    return renderToStaticMarkup(
      createElement(QRCodeSVG, {
        value: String(value || FESTIVAL_DOMAIN),
        size,
        level: "M",
        bgColor: "#ffffff",
        fgColor: monochrome ? "#000000" : "#0F172A",
      }),
    );
  } catch {
    return "";
  }
}

/**
 * HTML-to-PDF engine (html2pdf.js -> html2canvas + jsPDF)
 * Renders crisp A4 documents with synchronized Apple San Francisco (SF Pro + SF Mono) stacks.
 */
async function renderHtmlToPdf(
  bodyHtml,
  {
    filename = "document.pdf",
    orientation = "portrait",
    margin = 8,
    footerLabel = FESTIVAL_HOST,
    customCss = "",
    monochrome = false,
  } = {},
) {
  const pageWidthPx = computeA4PrintableWidthPx(orientation, margin);

  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.position = "fixed";
  host.style.left = "-12000px";
  host.style.top = "0";
  host.style.width = `${pageWidthPx}px`;
  host.style.background = "#ffffff";
  host.style.color = "#0F172A";
  host.style.zIndex = "-1";
  host.style.pointerEvents = "none";

  host.innerHTML = `
    <style>
      .melad-pdf-root {
        width: ${pageWidthPx}px;
        background: #ffffff;
        color: #0F172A;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text', 'Helvetica Neue', system-ui, sans-serif;
        font-size: 12px;
        line-height: 1.45;
        padding: ${margin > 0 ? "0 2px" : "0"};
        box-sizing: border-box;
      }
      .melad-pdf-root * {
        box-sizing: border-box;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .pdf-mono {
        font-family: 'SF Mono', ui-monospace, Menlo, Monaco, monospace;
      }
      .pdf-header-banner {
        border: 1px solid #BAE6FD;
        border-radius: 14px;
        background: linear-gradient(135deg, #F0F7FF 0%, #E0F2FE 100%);
        padding: 16px 20px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 16px;
        margin-bottom: 16px;
      }
      .pdf-kicker {
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: #0369A1;
        margin: 0 0 4px 0;
      }
      .pdf-title {
        font-size: 20px;
        font-weight: 800;
        color: #0C2642;
        margin: 0;
        line-height: 1.15;
      }
      .pdf-subtitle {
        font-size: 11px;
        color: #475569;
        margin: 4px 0 0 0;
      }
      .pdf-domain-chip {
        text-align: right;
        flex-shrink: 0;
      }
      .pdf-domain-url {
        font-family: 'SF Mono', ui-monospace, Menlo, monospace;
        font-size: 10px;
        font-weight: 700;
        color: #0284C7;
      }
      .pdf-meta-date {
        font-size: 9.5px;
        color: #64748B;
        margin-top: 2px;
      }
      .pdf-kpi-grid {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 10px;
        margin-bottom: 16px;
      }
      .pdf-kpi-card {
        border: 1px solid #E2E8F0;
        border-radius: 10px;
        padding: 10px 12px;
        background: #F8FBFF;
        page-break-inside: avoid;
        break-inside: avoid;
      }
      .pdf-kpi-lbl {
        font-size: 9.5px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: #64748B;
      }
      .pdf-kpi-val {
        font-size: 17px;
        font-weight: 800;
        color: #0F172A;
        margin-top: 2px;
      }
      .pdf-section-title {
        font-size: 13px;
        font-weight: 800;
        color: #0C2642;
        margin: 14px 0 8px 0;
        padding-bottom: 5px;
        border-bottom: 2px solid #E0F2FE;
        display: flex;
        justify-content: space-between;
        align-items: center;
        page-break-after: avoid;
        break-after: avoid;
      }
      table.pdf-table {
        width: 100%;
        border-collapse: collapse;
        margin-bottom: 14px;
        font-size: 11px;
      }
      table.pdf-table thead {
        display: table-header-group;
      }
      table.pdf-table tr {
        page-break-inside: avoid;
        break-inside: avoid;
      }
      table.pdf-table th {
        background: #075985;
        color: #FFFFFF;
        font-weight: 700;
        font-size: 10px;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        padding: 8px 9px;
        text-align: left;
      }
      table.pdf-table td {
        padding: 7px 9px;
        border-bottom: 1px solid #E2E8F0;
        color: #0F172A;
        vertical-align: middle;
      }
      table.pdf-table tr:nth-child(even) td {
        background: #F8FAFC;
      }
      .pdf-prog-card {
        border: 1px solid #CBD5E1;
        border-radius: 10px;
        margin-bottom: 12px;
        overflow: visible;
      }
      .pdf-prog-head {
        background: #F0F7FF;
        border-bottom: 1px solid #BAE6FD;
        border-radius: 9px 9px 0 0;
        padding: 8px 12px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        page-break-after: avoid;
        break-after: avoid;
      }
      .pdf-prog-name {
        font-size: 12.5px;
        font-weight: 800;
        color: #0C2642;
      }
      .pdf-prog-meta {
        font-size: 10px;
        font-weight: 600;
        color: #0369A1;
      }
      .pdf-winner-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 6px 12px;
        border-bottom: 1px solid #F1F5F9;
        font-size: 11px;
        page-break-inside: avoid;
        break-inside: avoid;
      }
      .pdf-winner-row:last-child {
        border-bottom: none;
      }
      .pdf-rank-box {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 26px;
        height: 22px;
        border-radius: 6px;
        font-weight: 800;
        font-size: 10px;
        margin-right: 8px;
      }
      .pdf-rank-1 { background: #FEF3C7; color: #B45309; border: 1px solid #FDE68A; }
      .pdf-rank-2 { background: #F1F5F9; color: #475569; border: 1px solid #CBD5E1; }
      .pdf-rank-3 { background: #FFEDD5; color: #C2410C; border: 1px solid #FED7AA; }
      .pdf-rank-g { background: #E0F2FE; color: #0369A1; border: 1px solid #BAE6FD; }
      .pdf-track {
        width: 110px;
        height: 7px;
        background: #E2E8F0;
        border-radius: 99px;
        overflow: hidden;
        display: inline-block;
        vertical-align: middle;
        margin-right: 6px;
      }
      .pdf-fill {
        height: 100%;
        background: linear-gradient(90deg, #0284C7, #1D4ED8);
        border-radius: 99px;
      }
      .page-break-after {
        page-break-after: always;
        break-after: page;
      }
      .melad-pdf-bw {
        color: #111827;
      }
      .melad-pdf-bw .pdf-header-banner {
        border: 1.5px solid #111827;
        border-radius: 10px;
        background: #F3F4F6;
      }
      .melad-pdf-bw .pdf-kicker { color: #374151; }
      .melad-pdf-bw .pdf-title { color: #000000; }
      .melad-pdf-bw .pdf-subtitle { color: #4B5563; }
      .melad-pdf-bw .pdf-domain-url { color: #111827; }
      .melad-pdf-bw .pdf-meta-date { color: #4B5563; }
      .melad-pdf-bw .pdf-kpi-card {
        border: 1px solid #9CA3AF;
        background: #FFFFFF;
      }
      .melad-pdf-bw .pdf-kpi-lbl { color: #4B5563; }
      .melad-pdf-bw .pdf-kpi-val { color: #000000; }
      .melad-pdf-bw .pdf-section-title {
        color: #000000;
        border-bottom: 2px solid #111827;
      }
      .melad-pdf-bw table.pdf-table th {
        background: #111827;
        color: #FFFFFF;
        border-bottom: 1.5px solid #000000;
      }
      .melad-pdf-bw table.pdf-table td {
        border-bottom: 1px solid #D1D5DB;
        color: #111827;
      }
      .melad-pdf-bw table.pdf-table tr:nth-child(even) td {
        background: #F9FAFB;
      }
      .melad-pdf-bw .pdf-prog-card {
        border: 1px solid #4B5563;
      }
      .melad-pdf-bw .pdf-prog-head {
        background: #E5E7EB;
        border-bottom: 1.5px solid #111827;
      }
      .melad-pdf-bw .pdf-prog-name { color: #000000; }
      .melad-pdf-bw .pdf-prog-meta { color: #374151; }
      .melad-pdf-bw .pdf-winner-row {
        border-bottom: 1px solid #E5E7EB;
      }
      .melad-pdf-bw .pdf-rank-1 { background: #111827; color: #FFFFFF; border: 1px solid #000000; }
      .melad-pdf-bw .pdf-rank-2 { background: #E5E7EB; color: #111827; border: 1px solid #6B7280; }
      .melad-pdf-bw .pdf-rank-3 { background: #F3F4F6; color: #374151; border: 1px solid #9CA3AF; }
      .melad-pdf-bw .pdf-rank-g { background: #FFFFFF; color: #111827; border: 1px solid #9CA3AF; }
      .melad-pdf-bw .pdf-track {
        background: #E5E7EB;
        border: 1px solid #9CA3AF;
      }
      .melad-pdf-bw .pdf-fill {
        background: #111827;
      }
      ${customCss}
    </style>
    <div class="melad-pdf-root${monochrome ? " melad-pdf-bw" : ""}">${bodyHtml}</div>
  `;

  document.body.appendChild(host);

  try {
    await new Promise((r) => setTimeout(r, 80));
    const targetEl = host.querySelector(".melad-pdf-root");
    const opt = {
      margin,
      filename,
      image: { type: "jpeg", quality: 0.98 },
      html2canvas: {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: "#ffffff",
        scrollX: 0,
        scrollY: 0,
        windowWidth: pageWidthPx,
      },
      jsPDF: { unit: "mm", format: "a4", orientation },
      pagebreak: { mode: ["css", "legacy"] },
    };

    const { default: html2pdf } = await import("html2pdf.js");
    const worker = html2pdf().set(opt).from(targetEl).toPdf();
    if (footerLabel) {
      await worker
        .get("pdf")
        .then((pdf) => {
          const totalPages = pdf.internal.getNumberOfPages();
          const pageW = pdf.internal.pageSize.getWidth();
          const pageH = pdf.internal.pageSize.getHeight();
          for (let i = 1; i <= totalPages; i += 1) {
            pdf.setPage(i);
            pdf.setFontSize(8);
            pdf.setTextColor(monochrome ? 75 : 100, monochrome ? 85 : 116, monochrome ? 99 : 139);
            pdf.text(`Official Portal: ${FESTIVAL_DOMAIN}`, 10, pageH - 4);
            pdf.text(
              `Page ${i} of ${totalPages}`,
              pageW - 10,
              pageH - 4,
              { align: "right" },
            );
          }
        })
        .save();
    } else {
      await worker.save();
    }
  } finally {
    document.body.removeChild(host);
  }
}

export async function exportRowsToExcel(
  rows,
  filename = "export.xlsx",
  sheetName = "Sheet1",
) {
  const XLSX = await import("xlsx");
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
  XLSX.writeFile(workbook, filename);
}

/**
 * Official Judge Evaluation Score Sheet (A4 Portrait HTML-to-PDF)
 * Preserved untouched schema/layout semantics
 */
export async function exportJudgeScoreSheetPdf(
  program,
  registrations,
  settings,
  options = {},
) {
  const { institute, festival, academicYear } = getSettingsMeta(settings);
  const safeMaxMarks = Math.max(1, Math.min(100, Number(program?.maxMarks ?? 100)));
  const blindMode = Boolean(options?.blindMode);
  const qrMarkup = await makeQrSvgMarkup(
    `${FESTIVAL_DOMAIN}/results?q=${encodeURIComponent(program.code || program.name || "")}`,
    54,
    true,
  );

  const rowsHtml =
    registrations.length === 0
      ? `<tr><td colspan="7" style="text-align:center;padding:18px;color:#4B5563;">No participants registered for this program yet.</td></tr>`
      : registrations
          .map(
            (reg, idx) => `
        <tr>
          <td style="font-weight:700;width:28px;">${idx + 1}</td>
          <td class="pdf-mono" style="font-weight:800;font-size:13px;color:#000000;width:72px;">${escapeHtml(reg.codeLetter || `C-${idx + 1}`)}</td>
          <td class="pdf-mono" style="width:80px;">${blindMode ? "BLIND" : escapeHtml((reg.chestNumbers || []).join(", ") || "—")}</td>
          <td style="font-weight:600;">${blindMode ? `Hidden Participant (Code ${escapeHtml(reg.codeLetter || `C-${idx + 1}`)})` : escapeHtml(reg.entryLabel || (reg.studentNames || []).join(", ") || "Participant")}</td>
          <td style="width:78px;border-left:1px solid #9CA3AF;height:28px;"></td>
          <td style="width:54px;border-left:1px solid #9CA3AF;"></td>
          <td style="width:120px;border-left:1px solid #9CA3AF;"></td>
        </tr>`,
          )
          .join("");

  const html = `
    <div style="padding: 8px 4px;">
      ${buildPdfBannerHtml({
        institute,
        academicYear,
        title: `${festival} — Official Judge Evaluation Sheet`,
        subtitle: `${blindMode ? "Blind Code Judging Mode · " : ""}Verify published standings at ${FESTIVAL_HOST}`,
        metaRight: `Program: ${formatProgramNumber(program.code) || "—"} · Max ${safeMaxMarks}`,
        qrMarkup,
        monochrome: true,
      })}

      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:14px;">
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">Program</div><div style="font-weight:800;font-size:12px;margin-top:2px;">${escapeHtml(program.name)}</div></div>
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">No. & Stage</div><div style="font-weight:800;font-size:12px;margin-top:2px;">${escapeHtml(formatProgramNumber(program.code) || "—")} · ${escapeHtml(program.stageZone || (program.isStageItem === false ? "Off Stage" : "Stage"))} · ${escapeHtml(program.type || "individual")}</div></div>
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">Category</div><div style="font-weight:800;font-size:12px;margin-top:2px;">${escapeHtml(program.categoryName || "General")}</div></div>
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">Max Marks / Venue</div><div style="font-weight:800;font-size:12px;margin-top:2px;">${safeMaxMarks} Marks · ${escapeHtml(program.stageName || "TBA")}</div></div>
      </div>

      <table class="pdf-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Code Letter</th>
            <th>Chest No</th>
            <th>${blindMode ? "Blind Slot" : "Participant (Office Ref)"}</th>
            <th>Marks / ${safeMaxMarks}</th>
            <th>Grade</th>
            <th>Judge Remarks</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>

      <div style="margin-top:28px;display:grid;grid-template-columns:repeat(3,1fr);gap:24px;padding-top:14px;">
        <div style="border-top:1px solid #94A3B8;padding-top:6px;font-size:10.5px;font-weight:700;color:#475569;">Judge 1 Name & Signature</div>
        <div style="border-top:1px solid #94A3B8;padding-top:6px;font-size:10.5px;font-weight:700;color:#475569;">Judge 2 Name & Signature</div>
        <div style="border-top:1px solid #94A3B8;padding-top:6px;font-size:10.5px;font-weight:700;color:#475569;text-align:right;">Chief Controller / Seal</div>
      </div>
    </div>
  `;

  await renderHtmlToPdf(html, {
    filename: `Judge_Sheet_${(program.code || program.id || "Program").replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`,
    orientation: "portrait",
    monochrome: true,
  });
}

/**
 * Official Stage Schedule & Call Slips Report (A4 Portrait HTML-to-PDF — Monochrome B&W)
 */
export async function exportStageSlipsPdf(
  schedules,
  settings,
  festivalId = "jashne_rabeeh",
) {
  const { institute, festival, academicYear } = getSettingsMeta(settings);
  const isPrathibothsava = festivalId === "prathibothsava";
  const qrMarkup = await makeQrSvgMarkup(`${FESTIVAL_DOMAIN}/schedule`, 54, true);

  const rowsHtml =
    schedules.length === 0
      ? `<tr><td colspan="7" style="text-align:center;padding:18px;color:#4B5563;">No stage schedule slots published yet.</td></tr>`
      : schedules
          .map((item, idx) => {
            const statusText =
              item.status === "live"
                ? "ONGOING"
                : item.status === "completed"
                  ? "COMPLETED"
                  : "UPCOMING";
            const statusBadgeStyle =
              item.status === "live"
                ? "background:#111827;color:#FFFFFF;border:1px solid #000000;"
                : item.status === "completed"
                  ? "background:#F3F4F6;color:#4B5563;border:1px solid #9CA3AF;"
                  : "background:#FFFFFF;color:#111827;border:1px solid #111827;";
            const dateStr = item.eventDate || item.dayLabel || "00/00/0000";
            const zoneStr = item.zoneType || item.categoryName || "General";
            const stageZoneStr = item.stageZone || "Stage";

            if (isPrathibothsava) {
              const timeStr = item.startTime
                ? `${item.startTime}${item.endTime ? ` – ${item.endTime}` : ""}`
                : "Flexible";
              return `
          <tr>
            <td style="font-weight:700;width:28px;">${idx + 1}</td>
            <td class="pdf-mono" style="font-weight:700;width:82px;">${escapeHtml(dateStr)}</td>
            <td class="pdf-mono" style="width:118px;">${escapeHtml(timeStr)}</td>
            <td style="font-weight:600;">${escapeHtml(item.stageName)} · ${escapeHtml(stageZoneStr)}</td>
            <td style="font-weight:700;color:#000000;">${item.isBreak ? "[BREAK] " : ""}${escapeHtml(item.programName)}</td>
            <td>${escapeHtml(zoneStr)}</td>
            <td><span style="display:inline-block;padding:2px 6px;border-radius:4px;font-weight:800;font-size:9.5px;${statusBadgeStyle}">${statusText}</span></td>
          </tr>`;
            }

            const seqLabel =
              stageZoneStr === "Stage"
                ? `Stage (${formatOrdinal(item.orderNumber ?? idx + 1)})`
                : "Off Stage (Between Classes)";

            return `
          <tr>
            <td style="font-weight:700;width:28px;">${idx + 1}</td>
            <td class="pdf-mono" style="font-weight:700;width:82px;">${escapeHtml(dateStr)}</td>
            <td style="font-weight:700;">${escapeHtml(zoneStr)}</td>
            <td style="font-weight:600;">${escapeHtml(seqLabel)}</td>
            <td>${escapeHtml(item.stageName)}</td>
            <td style="font-weight:700;color:#000000;">${escapeHtml(item.programName)}</td>
            <td><span style="display:inline-block;padding:2px 6px;border-radius:4px;font-weight:800;font-size:9.5px;${statusBadgeStyle}">${statusText}</span></td>
          </tr>`;
          })
          .join("");

  const theadCols = isPrathibothsava
    ? `<tr><th>#</th><th>Date</th><th>Time Window</th><th>Stage & Format</th><th>Program / Break</th><th>Zone</th><th>Status</th></tr>`
    : `<tr><th>#</th><th>Date</th><th>Zone</th><th>Format & Sequence</th><th>Stage / Hall</th><th>Program / Event</th><th>Status</th></tr>`;

  const html = `
    <div style="padding: 8px 4px;">
      ${buildPdfBannerHtml({
        institute,
        academicYear,
        title: `${festival} — Stage Schedule & Call Slips`,
        subtitle: `${isPrathibothsava ? "One-Day Multi-Stage Schedule" : "Madrasa Stage Sequence & Off-Stage Schedule"} · ${FESTIVAL_DOMAIN}/schedule`,
        metaRight: `Total Slots: ${schedules.length}`,
        qrMarkup,
      })}
      <table class="pdf-table">
        <thead>${theadCols}</thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;

  await renderHtmlToPdf(html, {
    filename: "Festival_Stage_Schedule.pdf",
    orientation: "portrait",
    monochrome: true,
  });
}

/**
 * Official Results & Championship Standings Report (A4 Portrait — Monochrome B&W)
 */
export async function exportResultsSummaryPdf(results, leaderboard, settings) {
  const { institute, festival, academicYear } = getSettingsMeta(settings);
  const leading = leaderboard[0];
  const maxPts = Math.max(1, ...leaderboard.map((t) => t.totalPoints || 0));
  const totalWinners = results.reduce(
    (sum, r) => sum + (r.winners?.length || 0),
    0,
  );
  const qrMarkup = await makeQrSvgMarkup(`${FESTIVAL_DOMAIN}/results`, 54, true);

  const standingsRows =
    leaderboard.length === 0
      ? `<tr><td colspan="8" style="text-align:center;padding:16px;color:#4B5563;">No house standings recorded yet.</td></tr>`
      : leaderboard
          .map((t, idx) => {
            const pct = Math.max(
              4,
              Math.round(((t.totalPoints || 0) / maxPts) * 100),
            );
            const bonusNet = (t.bonusPoints || 0) - (t.deductionPoints || 0);
            return `
          <tr>
            <td style="font-weight:800;color:#000000;">#${idx + 1}</td>
            <td>
              <span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${idx === 0 ? "#000000" : idx === 1 ? "#4B5563" : "#9CA3AF"};border:1px solid #111827;margin-right:6px;"></span>
              <span style="font-weight:800;">${escapeHtml(t.name)}</span>
              ${t.code ? `<span style="color:#4B5563;font-size:10px;margin-left:4px;">(${escapeHtml(t.code)})</span>` : ""}
            </td>
            <td>
              <div class="pdf-track"><div class="pdf-fill" style="width:${pct}%;"></div></div>
              <span style="font-size:10px;font-weight:700;color:#374151;">${pct}%</span>
            </td>
            <td style="text-align:right;font-weight:700;">${t.firstCount || 0}</td>
            <td style="text-align:right;font-weight:700;">${t.secondCount || 0}</td>
            <td style="text-align:right;font-weight:700;">${t.thirdCount || 0}</td>
            <td style="text-align:right;">${bonusNet}</td>
            <td style="text-align:right;font-weight:900;font-size:12px;color:#000000;">${formatPoints(t.totalPoints || 0)}</td>
          </tr>`;
          })
          .join("");

  const programCards =
    results.length === 0
      ? `<p style="text-align:center;padding:18px;color:#4B5563;">No published event results yet.</p>`
      : results
          .map((res) => {
            const winnerRows = (res.winners || [])
              .map((w) => {
                const rankClass =
                  w.rank === 1
                    ? "pdf-rank-1"
                    : w.rank === 2
                      ? "pdf-rank-2"
                      : w.rank === 3
                        ? "pdf-rank-3"
                        : "pdf-rank-g";
                const rankLabel = w.rank ? `#${w.rank}` : w.grade || "Grd";
                return `
              <div class="pdf-winner-row">
                <div style="display:flex;align-items:center;">
                  <span class="pdf-rank-box ${rankClass}">${escapeHtml(rankLabel)}</span>
                  <div>
                    <div style="font-weight:700;color:#000000;">${escapeHtml(w.participantName)}</div>
                    <div style="font-size:10px;color:#4B5563;">
                      ${escapeHtml(w.teamName)}${w.chestNo ? ` · Chest ${escapeHtml(w.chestNo)}` : ""}
                    </div>
                  </div>
                </div>
                <div style="text-align:right;font-weight:700;">
                  ${w.grade && w.grade !== "None" ? `<span style="background:#F3F4F6;color:#111827;border:1px solid #9CA3AF;padding:2px 6px;border-radius:4px;font-size:10px;margin-right:6px;">${escapeHtml(w.grade)}</span>` : ""}
                  <span style="color:#000000;">${formatPoints(w.points ?? 0)} pts</span>
                </div>
              </div>`;
              })
              .join("");

            return `
            <div class="pdf-prog-card">
              <div class="pdf-prog-head">
                <div>
                  <span class="pdf-prog-name">${escapeHtml(res.programCode ? `${formatProgramNumber(res.programCode)} · ` : "")}${escapeHtml(res.programName)}</span>
                </div>
                <span class="pdf-prog-meta">${escapeHtml(res.categoryName || "General")} · ${escapeHtml(res.stageZone || "Stage")} · ${escapeHtml(res.programType === "group" ? "Group" : res.programType === "general" ? "General" : "Individual")}</span>
              </div>
              ${winnerRows}
            </div>`;
          })
          .join("");

  const html = `
    <div style="padding: 8px 4px;">
      ${buildPdfBannerHtml({
        institute,
        academicYear,
        title: `${festival} — Official Results Report`,
        subtitle: `Live standings & verified competition winners · ${FESTIVAL_DOMAIN}`,
        metaRight: `Generated ${new Date().toLocaleDateString()}`,
        qrMarkup,
      })}

      <div class="pdf-kpi-grid">
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">Leading Team</div><div class="pdf-kpi-val" style="font-size:14px;">${escapeHtml(leading ? leading.name : "Pending")}</div></div>
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">Published Events</div><div class="pdf-kpi-val">${results.length}</div></div>
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">Competing Teams</div><div class="pdf-kpi-val">${leaderboard.length}</div></div>
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">Award Entries</div><div class="pdf-kpi-val">${totalWinners}</div></div>
      </div>

      <div class="pdf-section-title">
        <span>Team Championship Standings</span>
        <span style="font-size:10px;color:#4B5563;font-weight:600;">${FESTIVAL_HOST}</span>
      </div>

      <table class="pdf-table">
        <thead>
          <tr>
            <th>Rank</th>
            <th>Team / Wing</th>
            <th>Progress</th>
            <th style="text-align:right;">1st</th>
            <th style="text-align:right;">2nd</th>
            <th style="text-align:right;">3rd</th>
            <th style="text-align:right;">Bonus</th>
            <th style="text-align:right;">Points</th>
          </tr>
        </thead>
        <tbody>${standingsRows}</tbody>
      </table>

      <div class="pdf-section-title">
        <span>Published Event Winners</span>
        <span style="font-size:10px;color:#4B5563;font-weight:600;">${results.length} Programs</span>
      </div>

      ${programCards}
    </div>
  `;

  await renderHtmlToPdf(html, {
    filename: "Official_Results_Report.pdf",
    orientation: "portrait",
    monochrome: true,
  });
}

/**
 * Participant Chest Number QR Cards PDF (A4 Portrait — Monochrome B&W)
 */
export async function exportChestCardsPdf(
  students,
  teamsMap,
  catsMap,
  settings,
  registrations = [],
  programsMap = new Map(),
) {
  const { institute, festival, academicYear } = getSettingsMeta(settings);
  const progsByStudent = buildProgramsByStudentMap(registrations, programsMap);

  const cardChunks = await Promise.all(
    students.map(async (s) => {
      const team = teamsMap.get(s.teamId);
      const cat = catsMap.get(s.categoryId);
      const enrolled = progsByStudent.get(s.id) || [];
      const qr = await makeQrSvgMarkup(
        `${FESTIVAL_DOMAIN}/results?q=${encodeURIComponent(s.chestNo || s.name)}`,
        54,
        true,
      );
      return `
      <div style="border:1.5px dashed #374151;border-radius:10px;padding:10px 12px;background:#FFFFFF;display:flex;flex-direction:column;justify-content:space-between;min-height:185px;page-break-inside:avoid;break-inside:avoid;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;border-bottom:1.5px solid #111827;padding-bottom:6px;">
          <div>
            <div style="font-size:8.5px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#4B5563;">${escapeHtml(institute)}</div>
            <div style="font-size:11px;font-weight:800;color:#000000;">${escapeHtml(festival)}</div>
          </div>
          <span class="pdf-mono" style="background:#111827;color:#FFFFFF;font-weight:800;font-size:11px;padding:2px 8px;border-radius:5px;">${escapeHtml(s.chestNo)}</span>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin:8px 0;">
          <div style="min-width:0;flex:1;">
            <div style="font-size:13px;font-weight:800;color:#000000;word-break:break-word;">${escapeHtml(s.name)}</div>
            <div style="font-size:10px;font-weight:700;color:#1F2937;margin-top:2px;">${escapeHtml(team?.name || "Team")} · ${escapeHtml(cat?.name || "Zone")}</div>
            <div style="font-size:9.5px;color:#4B5563;margin-top:1px;">${escapeHtml(s.className || "")} · ${escapeHtml(s.gender || "")}</div>
            ${
              enrolled.length > 0
                ? `<div style="font-size:8.5px;color:#111827;font-weight:700;margin-top:4px;line-height:1.3;">Events: ${escapeHtml(enrolled.slice(0, 6).join(", "))}</div>`
                : ""
            }
          </div>
          ${qr ? `<div style="flex-shrink:0;">${qr}</div>` : ""}
        </div>

        <div style="border-top:1px solid #D1D5DB;padding-top:4px;display:flex;justify-content:space-between;font-size:8.5px;color:#4B5563;">
          <span>Participant Pass · ${escapeHtml(academicYear)}</span>
          <span class="pdf-mono" style="color:#111827;">${FESTIVAL_HOST}</span>
        </div>
      </div>`;
    }),
  );

  const html = `
    <div style="padding: 6px 4px;">
      ${buildPdfBannerHtml({
        institute,
        academicYear,
        title: `${festival} — Participant Chest Number & Program Cards`,
        metaRight: `Total Passes: ${students.length}`,
        compact: true,
      })}
      <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:10px;">
        ${cardChunks.join("")}
      </div>
    </div>
  `;

  await renderHtmlToPdf(html, {
    filename: "Participant_Chest_Cards.pdf",
    orientation: "portrait",
    monochrome: true,
  });
}

/**
 * Color-Accented A4 Landscape Certificate HTML
 */
export async function buildCertificateSheetHtml(
  certItem,
  settings,
  forPdf = false,
  certIndex = 0,
) {
  const { institute, festival, academicYear, location } = getSettingsMeta(settings);
  const gradIds = makeCertificateGradientIds(
    certIndex,
    certItem?.chestNo || certItem?.participantName || "cert",
  );

  const name = certItem?.participantName || "Participant Name";
  const nameFontMm = name.length > 28 ? "7.8mm" : name.length > 20 ? "9.2mm" : "11mm";
  const placeText = certItem?.rank
    ? certItem.placeLabel ||
      (certItem.rank === 1
        ? "1st"
        : certItem.rank === 2
          ? "2nd"
          : certItem.rank === 3
            ? "3rd"
            : `#${certItem.rank}`)
    : "";

  const badgeTop = certItem?.rank
    ? `${certItem.rank === 1 ? "1ST" : certItem.rank === 2 ? "2ND" : certItem.rank === 3 ? "3RD" : `#${certItem.rank}`}`
    : certItem?.grade && certItem.grade !== "None"
      ? String(certItem.grade).toUpperCase()
      : "BEST";
  const badgeBottom = certItem?.rank ? "PLACE" : "AWARD";

  const badgeMainColor =
    certItem?.rank === 2
      ? "#475569"
      : certItem?.rank === 3
        ? "#B45309"
        : "#1D4ED8";
  const badgeRibbonColor =
    certItem?.rank === 2
      ? "#334155"
      : certItem?.rank === 3
        ? "#92400E"
        : "#1E40AF";

  const achievementPhrase = placeText
    ? `securing <strong>${escapeHtml(placeText)} Place</strong>`
    : `achieving <strong>Grade ${escapeHtml(certItem?.grade || "A")}</strong>`;

  const qrSvg = await makeQrSvgMarkup(
    `${FESTIVAL_DOMAIN}/results?q=${encodeURIComponent(certItem?.chestNo || name)}`,
    52,
    false,
  );

  const sheetWidth = forPdf
    ? `${computeA4PrintableWidthPx("landscape", 0)}px`
    : "100%";
  const sheetHeight = forPdf
    ? `${computeA4PrintableHeightPx("landscape", 0) - 1}px`
    : "auto";
  const safeLogoUrl = settings?.logoUrl ? escapeHtml(settings.logoUrl) : "";

  return `
    <article style="position:relative;width:${sheetWidth};${forPdf ? `height:${sheetHeight};` : "aspect-ratio:297/210;"}background:#FFFFFF;color:#0F172A;overflow:hidden;display:flex;flex-direction:column;justify-content:space-between;padding:42px 58px 34px 58px;font-family:'Inter', 'SF Pro Display', 'SF Pro Text', -apple-system, BlinkMacSystemFont, system-ui, sans-serif;box-sizing:border-box;">
      <div style="position:absolute;top:-110px;left:-110px;width:320px;height:320px;border-radius:50%;background:radial-gradient(circle, rgba(219,234,254,0.75) 0%, rgba(255,255,255,0) 70%);pointer-events:none;"></div>

      <div style="position:absolute;inset:0;pointer-events:none;overflow:hidden;">
        <svg viewBox="0 0 297 210" style="width:100%;height:100%;display:block;" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="${gradIds.wave1}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#93C5FD" stop-opacity="0.38"/>
              <stop offset="100%" stop-color="#60A5FA" stop-opacity="0.22"/>
            </linearGradient>
            <linearGradient id="${gradIds.wave2}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#60A5FA" stop-opacity="0.52"/>
              <stop offset="100%" stop-color="#2563EB" stop-opacity="0.32"/>
            </linearGradient>
            <linearGradient id="${gradIds.wave3}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#2563EB" stop-opacity="0.88"/>
              <stop offset="100%" stop-color="#1D4ED8" stop-opacity="0.96"/>
            </linearGradient>
          </defs>
          <path d="M 165 0 C 205 22, 245 40, 297 48 L 297 0 Z" fill="url(#${gradIds.wave1})" />
          <path d="M 195 0 C 230 25, 260 45, 297 80 L 297 25 C 270 12, 235 4, 195 0 Z" fill="url(#${gradIds.wave2})" />
          <path d="M 245 0 C 265 18, 280 32, 297 50 L 297 0 Z" fill="url(#${gradIds.wave3})" />
          <path d="M 0 135 C 25 155, 50 180, 75 210 L 0 210 Z" fill="#93C5FD" fill-opacity="0.35" />
          <path d="M 0 158 C 18 170, 36 190, 50 210 L 0 210 Z" fill="#2563EB" fill-opacity="0.75" />
          <path d="M 0 182 C 10 190, 18 200, 28 210 L 0 210 Z" fill="#1D4ED8" />
        </svg>
      </div>

      <div style="position:absolute;top:115px;right:110px;z-index:10;width:118px;height:142px;">
        <svg viewBox="0 0 100 125" style="width:100%;height:100%;filter:drop-shadow(0 4px 10px rgba(0,0,0,0.14));">
          <path d="M 32 60 L 22 115 L 35 105 L 48 115 L 44 60 Z" fill="${badgeRibbonColor}" />
          <path d="M 56 60 L 52 115 L 65 105 L 78 115 L 68 60 Z" fill="${badgeRibbonColor}" />
          <path d="M50 7 C53 7 55 9 58 10 C61 11 64 10 67 12 C70 14 71 16 74 19 C77 22 79 23 81 26 C83 29 82 32 84 35 C86 38 88 40 88 43 C88 46 86 49 85 52 C84 55 85 58 83 61 C81 64 78 66 76 68 C74 70 73 73 70 75 C67 77 64 77 61 78 C58 79 56 81 53 82 C50 83 47 83 44 82 C41 81 39 79 36 78 C33 77 30 77 27 75 C24 73 23 70 21 68 C19 66 16 64 14 61 C12 58 13 55 12 52 C11 49 9 46 9 43 C9 40 11 38 13 35 C15 32 14 29 16 26 C18 23 20 22 23 19 C26 16 27 14 30 12 C33 10 36 11 39 10 C42 9 44 7 47 7 Z" fill="${badgeMainColor}"/>
          <circle cx="50" cy="45" r="30" fill="#FFFFFF"/>
          <circle cx="50" cy="45" r="27" fill="none" stroke="${badgeMainColor}" stroke-width="1.2"/>
          <circle cx="50" cy="45" r="24.5" fill="none" stroke="${badgeMainColor}" stroke-width="0.8" stroke-dasharray="1.5, 1.2"/>
          <text x="50" y="44" font-family="'Inter', 'SF Pro Display', 'SF Pro Text', -apple-system, BlinkMacSystemFont, sans-serif" font-size="7.5" font-weight="900" fill="${badgeMainColor}" text-anchor="middle">${escapeHtml(badgeTop)}</text>
          <text x="50" y="52" font-family="'Inter', 'SF Pro Display', 'SF Pro Text', -apple-system, BlinkMacSystemFont, sans-serif" font-size="7" font-weight="900" fill="${badgeMainColor}" text-anchor="middle">${escapeHtml(badgeBottom)}</text>
        </svg>
      </div>

      <div style="position:relative;z-index:5;">
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:24px;">
          ${
            safeLogoUrl
              ? `<img src="${safeLogoUrl}" alt="" style="width:40px;height:40px;border-radius:10px;object-fit:contain;background:#FFFFFF;border:1px solid #BFDBFE;padding:2px;" />`
              : `<div style="width:40px;height:40px;border-radius:10px;background:#EFF6FF;border:1px solid #BFDBFE;display:flex;align-items:center;justify-content:center;color:#1D4ED8;font-weight:900;font-size:16px;">${escapeHtml(institute.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "HM")}</div>`
          }
          <div>
            <p style="margin:0;font-size:14px;font-weight:800;letter-spacing:0.05em;text-transform:uppercase;color:#0F172A;">${escapeHtml(institute)}</p>
            <p style="margin:2px 0 0 0;font-size:10px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#64748B;">${escapeHtml(festival)} · ${escapeHtml(academicYear)}${location ? ` · ${escapeHtml(location)}` : ""}</p>
          </div>
        </div>

        <div style="margin-bottom:14px;">
          <span style="display:block;font-size:50px;font-weight:800;line-height:1;color:#1D4ED8;letter-spacing:-0.02em;">Certificate</span>
          <span style="display:block;margin-top:8px;font-size:14px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:#0F172A;">OF ACHIEVEMENT</span>
          <span style="display:block;margin-top:6px;font-size:10.5px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#64748B;">THIS CERTIFICATE IS PROUDLY PRESENTED TO</span>
        </div>

        <div style="margin:8px 0 14px 0;max-width:650px;">
          <div style="font-size:${nameFontMm};font-weight:800;line-height:1.12;color:#1D4ED8;word-break:break-word;">${escapeHtml(name)}</div>
          <div style="margin-top:4px;font-size:12px;font-weight:700;color:#334155;">
            ${escapeHtml(certItem?.teamName || "Team")}${certItem?.chestNo ? ` · Chest No. ${escapeHtml(certItem.chestNo)}` : ""}
          </div>
        </div>

        <div style="max-width:580px;">
          <p style="margin:0 0 6px 0;font-size:13.5px;font-weight:800;color:#0F172A;">
            For Excellence in ${escapeHtml(certItem?.programName || "Festival Competition")}
          </p>
          <p style="margin:0;font-size:11.5px;line-height:1.65;color:#475569;">
            In recognition of outstanding performance and merit in <strong>${escapeHtml(certItem?.programName || "")}</strong>
            (${escapeHtml(certItem?.categoryName || "General")}), ${achievementPhrase} during ${escapeHtml(festival)} hosted by ${escapeHtml(institute)}.
          </p>
        </div>
      </div>

      <div style="position:relative;z-index:5;display:flex;justify-content:space-between;align-items:flex-end;padding-top:14px;">
        <div>
          <div style="font-size:12px;font-weight:800;color:#0F172A;">${escapeHtml(academicYear)}</div>
          <div style="width:140px;height:1.5px;background:#94A3B8;margin:4px 0;"></div>
          <div style="font-size:9.5px;font-weight:700;letter-spacing:0.12em;color:#64748B;text-transform:uppercase;">DATE / EDITION</div>
          <div style="font-size:9px;font-weight:600;color:#0284C7;margin-top:3px;">${FESTIVAL_HOST}</div>
        </div>

        <div style="display:flex;align-items:center;gap:8px;">
          ${qrSvg ? `<div style="background:#fff;padding:3px;border:1px solid #CBD5E1;border-radius:6px;">${qrSvg}</div>` : ""}
          <div style="font-size:8.5px;color:#64748B;line-height:1.35;">
            <div style="font-weight:800;color:#0F172A;">VERIFIED RECORD</div>
            <div>${FESTIVAL_HOST}</div>
          </div>
        </div>

        <div style="display:flex;gap:36px;">
          <div style="text-align:center;min-width:130px;">
            <div style="height:26px;"></div>
            <div style="height:1.5px;background:#94A3B8;margin-bottom:4px;"></div>
            <div style="font-size:9.5px;font-weight:800;letter-spacing:0.08em;color:#475569;text-transform:uppercase;">GENERAL CONVENER</div>
          </div>
          <div style="text-align:center;min-width:130px;">
            <div style="height:26px;"></div>
            <div style="height:1.5px;background:#94A3B8;margin-bottom:4px;"></div>
            <div style="font-size:9.5px;font-weight:800;letter-spacing:0.08em;color:#475569;text-transform:uppercase;">PRINCIPAL / HEAD OF MADRASA</div>
          </div>
        </div>
      </div>
    </article>
  `;
}

export async function exportCertificatePdf(certItem, settings) {
  const html = await buildCertificateSheetHtml(certItem, settings, true, 0);
  const safeName = (certItem?.participantName || "winner").replace(
    /[^a-zA-Z0-9_-]/g,
    "_",
  );
  await renderHtmlToPdf(html, {
    filename: `Certificate_${safeName}.pdf`,
    orientation: "landscape",
    margin: 0,
    footerLabel: "",
  });
}

export async function exportBatchCertificatesPdf(entries, settings) {
  if (!entries || entries.length === 0) return;
  const pageChunks = await Promise.all(
    entries.map(async (entry, idx) => {
      const sheet = await buildCertificateSheetHtml(entry, settings, true, idx);
      const isLast = idx === entries.length - 1;
      return `<div class="${isLast ? "" : "page-break-after"}">${sheet}</div>`;
    }),
  );

  await renderHtmlToPdf(pageChunks.join(""), {
    filename: "Official_Winner_Certificates.pdf",
    orientation: "landscape",
    margin: 0,
    footerLabel: "",
  });
}

export async function downloadNodeAsPng(node, filename = "poster.png") {
  if (!node) return;
  const { toPng } = await import("html-to-image");
  const dataUrl = await toPng(node, {
    pixelRatio: 2,
    backgroundColor: "#ffffff",
  });
  const link = document.createElement("a");
  link.download = filename;
  link.href = dataUrl;
  link.click();
}

export async function exportNodeAsPdf(
  node,
  filename = "poster.pdf",
  orientation = "portrait",
) {
  if (!node) return;
  const { default: html2pdf } = await import("html2pdf.js");
  const opt = {
    margin: 6,
    filename,
    image: { type: "jpeg", quality: 0.98 },
    html2canvas: { scale: 2, useCORS: true, logging: false },
    jsPDF: { unit: "mm", format: "a4", orientation },
  };
  await html2pdf().set(opt).from(node).save();
}

/**
 * Stage Manager / Green-Room Call Sheet PDF (Monochrome B&W)
 */
export async function exportProgramCallSheetPdf(
  program,
  registrations,
  teamsMap,
  settings,
) {
  const { institute, festival, academicYear } = getSettingsMeta(settings);
  const qrMarkup = await makeQrSvgMarkup(
    `${FESTIVAL_DOMAIN}/results?q=${encodeURIComponent(program?.code || program?.name || "")}`,
    52,
    true,
  );

  const rowsHtml =
    registrations.length === 0
      ? `<tr><td colspan="6" style="text-align:center;padding:18px;color:#4B5563;">No participants registered for this event yet.</td></tr>`
      : registrations
          .map((reg, idx) => {
            const team = teamsMap?.get(reg.teamId);
            return `
          <tr>
            <td style="font-weight:700;width:28px;">${idx + 1}</td>
            <td class="pdf-mono" style="font-weight:800;font-size:12px;color:#000000;width:70px;">${escapeHtml(reg.codeLetter || `C-${idx + 1}`)}</td>
            <td class="pdf-mono" style="font-weight:700;width:85px;">${escapeHtml((reg.chestNumbers || []).join(", ") || "—")}</td>
            <td style="font-weight:700;color:#000000;">${escapeHtml(reg.entryLabel || (reg.studentNames || []).join(", "))}</td>
            <td style="font-weight:600;color:#374151;">${escapeHtml(team?.name || reg.teamId || "Team")}</td>
            <td style="width:95px;border-left:1px solid #9CA3AF;text-align:center;color:#4B5563;font-size:10px;">[   ] Present</td>
          </tr>`;
          })
          .join("");

  const html = `
    <div style="padding: 8px 4px;">
      ${buildPdfBannerHtml({
        institute,
        academicYear,
        title: `${festival} — Stage Call Sheet`,
        subtitle: `Green Room & Stage Attendance Register · ${FESTIVAL_HOST}`,
        metaRight: `Program: ${formatProgramNumber(program?.code) || "—"}`,
        qrMarkup,
      })}

      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:14px;">
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">Program</div><div style="font-weight:800;font-size:12px;margin-top:2px;">${escapeHtml(program?.name || "")}</div></div>
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">Category</div><div style="font-weight:800;font-size:12px;margin-top:2px;">${escapeHtml(program?.categoryName || "General")}</div></div>
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">Stage</div><div style="font-weight:800;font-size:12px;margin-top:2px;">${escapeHtml(program?.stageName || "Main Stage")}</div></div>
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">Registered</div><div style="font-weight:800;font-size:12px;margin-top:2px;">${registrations.length} Entries</div></div>
      </div>

      <table class="pdf-table">
        <thead>
          <tr><th>#</th><th>Code</th><th>Chest No</th><th>Participant / Team Entry</th><th>Team</th><th>Attendance</th></tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;

  await renderHtmlToPdf(html, {
    filename: `Stage_Call_Sheet_${(program?.code || "Event").replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`,
    orientation: "portrait",
    monochrome: true,
  });
}

/**
 * Category-Wise Team Standings & Individual Top Scorers Report (Monochrome B&W)
 */
export async function exportCategoryAndScorersPdf(
  categories,
  teams,
  results,
  topScorers,
  settings,
  awardOptions = {},
) {
  const { institute, festival, academicYear } = getSettingsMeta(settings);
  const starAndPen = computeStarAndPenAwards(topScorers || [], awardOptions || {});

  const categoryCardsHtml = categories
    .map((cat) => {
      const catResults = results.filter((r) => r.categoryId === cat.id);
      const ptsByTeam = new Map();
      teams.forEach((t) =>
        ptsByTeam.set(t.id, { name: t.name, code: t.code, points: 0 }),
      );
      catResults.forEach((res) => {
        (res.winners || []).forEach((w) => {
          const item = ptsByTeam.get(w.teamId);
          if (item) item.points += Number(w.points || 0);
        });
      });
      const ranked = Array.from(ptsByTeam.values()).sort(
        (a, b) => b.points - a.points,
      );
      const rows = ranked
        .map(
          (t, i) => `
          <div class="pdf-winner-row">
            <div><strong style="margin-right:8px;color:#000000;">#${i + 1}</strong> ${escapeHtml(t.name)}${t.code ? ` <span style="color:#4B5563;font-size:10px;">(${escapeHtml(t.code)})</span>` : ""}</div>
            <div style="font-weight:800;color:#000000;">${formatPoints(t.points)} pts</div>
          </div>`,
        )
        .join("");

      return `
        <div class="pdf-prog-card">
          <div class="pdf-prog-head">
            <span class="pdf-prog-name">${escapeHtml(cat.name)}</span>
            <span class="pdf-prog-meta">${catResults.length} Events Published</span>
          </div>
          ${rows}
        </div>`;
    })
    .join("");

  const renderAwardBox = (title, award) => {
    const headline = award.isTie
      ? `TIE: ${award.contenders.map((c) => `${c.name} (${c.chestNo})`).join(", ")}`
      : award.winner
        ? `${award.winner.name} · Chest ${award.winner.chestNo} (${award.winner.teamName})`
        : award.emptyHint || "Pending scored entries";
    const meta =
      award.contenders.length > 0
        ? `${formatPoints(award.topPoints)} pts · Total Raw Marks: ${formatPoints(award.topRawMarks)}`
        : "—";
    return `
      <div class="pdf-kpi-card" style="border:1.5px solid #111827;">
        <div class="pdf-kpi-lbl">${escapeHtml(title)}</div>
        <div style="font-weight:800;font-size:12px;color:#000000;margin-top:3px;">${escapeHtml(headline)}</div>
        <div style="font-size:10px;color:#374151;margin-top:2px;">${escapeHtml(meta)}</div>
      </div>`;
  };

  const scorerRows = (topScorers || [])
    .slice(0, 25)
    .map(
      (s, i) => `
      <tr>
        <td style="font-weight:800;">#${i + 1}</td>
        <td style="font-weight:700;">${escapeHtml(s.name)}</td>
        <td class="pdf-mono">${escapeHtml(s.chestNo)}</td>
        <td>${escapeHtml(s.gender || "Mixed")}</td>
        <td>${escapeHtml(s.teamName)}</td>
        <td>${escapeHtml(s.categoryName || "—")}</td>
        <td class="pdf-mono" style="text-align:right;">${formatPoints(s.totalRawMarks || 0)}</td>
        <td style="text-align:right;font-weight:800;color:#000000;">${formatPoints(s.totalPoints)}</td>
      </tr>`,
    )
    .join("");

  const html = `
    <div style="padding: 8px 4px;">
      ${buildPdfBannerHtml({
        institute,
        academicYear,
        title: `${festival} — Category & Top Scorers Report`,
        subtitle: `Zone standings, Star & Pen of the Fest (${starAndPen.scopeLabel}) · ${FESTIVAL_DOMAIN}`,
        metaRight: `${categories.length} Zones`,
      })}

      <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:10px;margin-bottom:14px;">
        ${renderAwardBox(starAndPen.star.title, starAndPen.star)}
        ${renderAwardBox(starAndPen.pen.title, starAndPen.pen)}
      </div>

      <div class="pdf-section-title"><span>Zone-Wise Team Standings</span></div>
      ${categoryCardsHtml || `<p style="color:#4B5563;">No categories configured yet.</p>`}

      <div class="pdf-section-title" style="margin-top:18px;"><span>Top Individual Scorers (Divided Group Points Included)</span></div>
      <table class="pdf-table">
        <thead>
          <tr><th>Rank</th><th>Student</th><th>Chest No</th><th>Wing</th><th>Team</th><th>Zone</th><th style="text-align:right;">Raw Marks</th><th style="text-align:right;">Total Pts</th></tr>
        </thead>
        <tbody>${scorerRows || `<tr><td colspan="8" style="text-align:center;color:#4B5563;">No individual scorers published yet.</td></tr>`}</tbody>
      </table>
    </div>
  `;

  await renderHtmlToPdf(html, {
    filename: "Category_Standings_and_Top_Scorers.pdf",
    orientation: "portrait",
    monochrome: true,
  });
}

export async function downloadBatchNodesZip(
  entries,
  renderNodeRef,
  setPreviewItem,
  zipFilename = "certificates.zip",
) {
  const [{ default: JSZip }, { toPng }] = await Promise.all([
    import("jszip"),
    import("html-to-image"),
  ]);
  const zip = new JSZip();
  for (let i = 0; i < entries.length; i += 1) {
    const item = entries[i];
    setPreviewItem(item);
    await new Promise((r) => setTimeout(r, 120));
    if (renderNodeRef.current) {
      const dataUrl = await toPng(renderNodeRef.current, {
        pixelRatio: 2,
        backgroundColor: "#ffffff",
      });
      const base64 = dataUrl.split(",")[1];
      const safeName = `${String(i + 1).padStart(2, "0")}_${(item.participantName || "winner").replace(/[^a-zA-Z0-9_-]/g, "_")}.png`;
      zip.file(safeName, base64, { base64: true });
    }
  }
  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = zipFilename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * 1. Green Room Sign Sheet PDF (Monochrome B&W)
 */
export async function exportGreenRoomSignSheetPdf(
  programs,
  registrations,
  teamsMap,
  settings,
) {
  const { institute, festival, academicYear } = getSettingsMeta(settings);
  const list = Array.isArray(programs) ? programs : [programs];

  const blocksHtml = list
    .map((prog, pIdx) => {
      const regs = registrations.filter((r) => r.programId === prog.id);
      const rows =
        regs.length === 0
          ? `<tr><td colspan="6" style="text-align:center;color:#4B5563;padding:12px;">No registered entries for this program.</td></tr>`
          : regs
              .map((reg, idx) => {
                const team = teamsMap?.get(reg.teamId);
                return `
                  <tr>
                    <td style="font-weight:700;width:28px;">${idx + 1}</td>
                    <td class="pdf-mono" style="font-weight:800;color:#000000;width:62px;">${escapeHtml(reg.codeLetter || `C-${idx + 1}`)}</td>
                    <td class="pdf-mono" style="font-weight:700;width:82px;">${escapeHtml((reg.chestNumbers || []).join(", ") || "—")}</td>
                    <td style="font-weight:700;">${escapeHtml(reg.entryLabel || (reg.studentNames || []).join(", "))}</td>
                    <td>${escapeHtml(team?.name || reg.teamId || "Team")}</td>
                    <td style="width:120px;border-left:1px solid #9CA3AF;height:28px;"></td>
                  </tr>`;
              })
              .join("");

      return `
        <div class="${pIdx < list.length - 1 ? "page-break-after" : ""}" style="padding: 8px 4px;">
          ${buildPdfBannerHtml({
            institute,
            academicYear,
            title: "Green Room Reporting & Sign Sheet",
            subtitle: `${festival} · ${prog.code ? `${formatProgramNumber(prog.code)} ` : ""}${prog.name} · ${prog.categoryName || "General"} (${prog.stageZone || "Stage"})`,
            metaRight: `Venue: ${prog.stageName || "Main Stage"}`,
            compact: true,
          })}

          <table class="pdf-table">
            <thead>
              <tr><th>#</th><th>Code</th><th>Chest No</th><th>Participant / Entry</th><th>Team</th><th>Participant Sign</th></tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>

          <div style="margin-top:20px;display:flex;justify-content:space-between;font-size:10px;color:#374151;font-weight:700;">
            <span>Green Room In-Charge Signature: _______________________</span>
            <span>Stage Reporting Time: _________________</span>
          </div>
        </div>`;
    })
    .join("");

  await renderHtmlToPdf(blocksHtml || "<p>No programs selected.</p>", {
    filename:
      list.length === 1
        ? `Green_Room_Sign_${(list[0].code || "Event").replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`
        : "Green_Room_Sign_Sheets.pdf",
    orientation: "portrait",
    monochrome: true,
  });
}

/**
 * 2. 4-Up A4 Cuttable Judge Mark Entry PDF (Monochrome B&W)
 *    - 1 A4 Portrait Page = 4 equal quadrants separated by full-span dashed cutting lines
 *    - Introduces 2 programs per A4 page:
 *        Top Row:    Program A · Judge 1  |  Program A · Judge 2
 *        Bottom Row: Program B · Judge 1  |  Program B · Judge 2
 *    - Cutting horizontally & vertically yields 4 pieces: 2 judge slips for each program.
 */
export async function exportFourUpJudgeSheetsPdf(
  programs,
  registrations,
  settings,
  options = {},
) {
  const { institute, festival } = getSettingsMeta(settings);
  const blindMode = Boolean(options?.blindMode);
  const maxRowsPerSlip =
    options?.maxRowsPerSlip != null ? Number(options.maxRowsPerSlip) : null;
  const sheetPages = buildFourUpJudgeSheets(programs, registrations, {
    maxRowsPerSlip,
    blindMode,
    includeEmptyPrograms: options?.includeEmptyPrograms !== false,
  });
  const cutHalfW = Math.floor(computeA4PrintableWidthPx("portrait", 4) / 2);
  const cutPageW = cutHalfW * 2;
  const cutHalfH = Math.floor((computeA4PrintableHeightPx("portrait", 4) - 8) / 2);
  const cutPageH = cutHalfH * 2;

  const renderSlipQuadrant = (slip, slotIdx, pageNumber) => {
    const pieceNo = slotIdx + 1;

    if (slip.emptySlot || !slip.program) {
      const blankRows = Array.from({ length: 8 }, (_, idx) => `
        <tr>
          <td class="pdf-mono" style="width:20px;text-align:center;color:#4B5563;">${idx + 1}</td>
          <td style="width:40px;"></td>
          ${!blindMode ? `<td style="width:52px;"></td>` : ""}
          <td style="width:62px;"></td>
          <td style="width:42px;"></td>
          <td></td>
        </tr>`).join("");

      return `
        <section class="cut-quadrant">
          <div class="slip-shell">
            <div>
              <div class="slip-topbar">
                <span class="judge-pill">RESERVE SLIP · JUDGE ${slip.judgeNumber}</span>
                <span class="slip-meta-chip">${escapeHtml(festival)} · P${pageNumber}-${pieceNo}/4</span>
              </div>
              <div class="slip-prog-box">
                <div style="font-size:11px;font-weight:800;color:#000;">Reserve / Tie-Breaker Evaluation Slip</div>
                <div style="font-size:9px;color:#374151;margin-top:2px;">Program / Code: ________________________ &nbsp; Max Marks: _____</div>
              </div>
              <table class="slip-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Code</th>
                    ${!blindMode ? `<th>Chest</th>` : ""}
                    <th>Score</th>
                    <th>Grade</th>
                    <th>Remarks</th>
                  </tr>
                </thead>
                <tbody>${blankRows}</tbody>
              </table>
            </div>
            <div class="slip-footer">
              <span>Judge ${slip.judgeNumber} Sign: ____________________</span>
              <span>Controller: ______________</span>
            </div>
          </div>
        </section>`;
    }

    const prog = slip.program;
    const partSuffix =
      slip.totalParts > 1 ? ` · Part ${slip.partIndex}/${slip.totalParts}` : "";

    const populatedRows = slip.entries
      .map((reg, idx) => {
        const serial = slip.startSerial + idx;
        const row = formatJudgeSlipRow(reg, serial, { blindMode });
        return `
          <tr>
            <td class="pdf-mono" style="width:20px;text-align:center;font-weight:700;">${row.serial}</td>
            <td class="pdf-mono" style="width:38px;font-weight:900;font-size:10.5px;color:#000000;">${escapeHtml(row.codeLetter)}</td>
            ${!blindMode ? `<td class="pdf-mono" style="width:52px;font-weight:700;">${escapeHtml(row.chestDisplay)}</td>` : ""}
            <td style="width:60px;background:#FFFFFF;"></td>
            <td style="width:40px;background:#FFFFFF;"></td>
            <td style="background:#FFFFFF;"></td>
          </tr>`;
      })
      .join("");

    const emptyNoticeRow =
      slip.entries.length === 0
        ? `<tr><td colspan="${blindMode ? 5 : 6}" style="text-align:center;padding:8px;color:#4B5563;font-style:italic;">No participants registered yet — write-in rows below</td></tr>`
        : "";

    // Keep compact blank write-in rows if fewer than 6 entries so judges can add late spot entries
    const extraBlankCount =
      slip.entries.length === 0
        ? 6
        : slip.entries.length < 5
          ? 2
          : 0;
    const extraBlankRows = Array.from({ length: extraBlankCount }, (_, idx) => `
      <tr>
        <td class="pdf-mono" style="width:20px;text-align:center;color:#9CA3AF;">${slip.entries.length + idx + 1}</td>
        <td></td>
        ${!blindMode ? `<td></td>` : ""}
        <td></td>
        <td></td>
        <td></td>
      </tr>`).join("");

    return `
      <section class="cut-quadrant">
        <div class="slip-shell">
          <div style="min-height:0;overflow:hidden;">
            <div class="slip-topbar">
              <span class="judge-pill">JUDGE ${slip.judgeNumber} MARK ENTRY</span>
              <span class="slip-meta-chip">${blindMode ? "BLIND MODE · " : ""}Sheet P${pageNumber} · Piece ${pieceNo}/4</span>
            </div>

            <div class="slip-prog-box">
              <div class="slip-prog-title-row">
                <span class="slip-prog-title">${escapeHtml(prog.code ? `${formatProgramNumber(prog.code)} · ` : "")}${escapeHtml(prog.name)}</span>
                <span class="slip-max-box">Max ${prog.maxMarks}</span>
              </div>
              <div class="slip-prog-sub">
                ${escapeHtml(institute)} · ${escapeHtml(prog.categoryName)} · ${escapeHtml(prog.stageZone)} · ${escapeHtml(prog.gender)}${escapeHtml(partSuffix)}
              </div>
              ${prog.stageName ? `<div class="slip-prog-venue">Venue: ${escapeHtml(prog.stageName)} · ${slip.totalEntries} Registered</div>` : `<div class="slip-prog-venue">${slip.totalEntries} Registered Entries</div>`}
            </div>

            <table class="slip-table">
              <thead>
                <tr>
                  <th style="width:20px;text-align:center;">#</th>
                  <th style="width:38px;">Code</th>
                  ${!blindMode ? `<th style="width:52px;">Chest</th>` : ""}
                  <th style="width:60px;">Marks/${prog.maxMarks}</th>
                  <th style="width:40px;">Grade</th>
                  <th>Remarks</th>
                </tr>
              </thead>
              <tbody>${emptyNoticeRow}${populatedRows}${extraBlankRows}</tbody>
            </table>
          </div>

          <div class="slip-footer">
            <span>Judge ${slip.judgeNumber} Name &amp; Sign: ____________________</span>
            <span>Chief Controller: __________</span>
          </div>
        </div>
      </section>`;
  };

  const pagesHtml =
    sheetPages.length === 0
      ? `<p style="padding:24px;text-align:center;color:#4B5563;">No programs available to generate 4-up Judge Sheets.</p>`
      : sheetPages
          .map((page, idx) => {
            const isLast = idx === sheetPages.length - 1;
            const slipsHtml = page.slips
              .map((slip, slotIdx) =>
                renderSlipQuadrant(slip, slotIdx, page.pageNumber),
              )
              .join("");

            return `
              <div class="cut-sheet-page ${isLast ? "" : "page-break-after"}">
                <div class="cut-grid-2x2">
                  ${slipsHtml}
                </div>
                <div class="cut-line-h" aria-hidden="true">
                  <span class="cut-badge cut-badge-left">✂ CUT</span>
                  <span class="cut-badge cut-badge-right">✂ CUT</span>
                </div>
                <div class="cut-line-v" aria-hidden="true">
                  <span class="cut-badge cut-badge-top">✂ CUT</span>
                  <span class="cut-badge cut-badge-bottom">✂ CUT</span>
                </div>
                <div class="cut-crosshair" aria-hidden="true">+</div>
              </div>`;
          })
          .join("");

  const fourUpCss = `
    .cut-sheet-page {
      position: relative;
      width: ${cutPageW}px;
      height: ${cutPageH}px;
      background: #FFFFFF;
      overflow: hidden;
      margin: 0 auto;
    }
    .cut-grid-2x2 {
      display: grid;
      grid-template-columns: ${cutHalfW}px ${cutHalfW}px;
      grid-template-rows: ${cutHalfH}px ${cutHalfH}px;
      width: ${cutPageW}px;
      height: ${cutPageH}px;
    }
    .cut-quadrant {
      padding: 9px 10px;
      width: ${cutHalfW}px;
      height: ${cutHalfH}px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }
    .slip-shell {
      flex: 1;
      min-height: 0;
      border: 1.25px solid #111827;
      border-radius: 6px;
      padding: 7px 8px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      background: #FFFFFF;
      overflow: hidden;
    }
    .slip-topbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 6px;
      margin-bottom: 4px;
    }
    .judge-pill {
      background: #000000;
      color: #FFFFFF;
      font-size: 8px;
      font-weight: 800;
      letter-spacing: 0.08em;
      padding: 2px 6px;
      border-radius: 3px;
    }
    .slip-meta-chip {
      font-family: 'SF Mono', ui-monospace, Menlo, monospace;
      font-size: 7.5px;
      font-weight: 700;
      color: #374151;
    }
    .slip-prog-box {
      border-top: 1.5px solid #111827;
      border-bottom: 1.5px solid #111827;
      background: #F3F4F6;
      padding: 4px 6px;
      margin-bottom: 5px;
    }
    .slip-prog-title-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 6px;
    }
    .slip-prog-title {
      font-size: 10.5px;
      font-weight: 800;
      color: #000000;
      line-height: 1.2;
      word-break: break-word;
    }
    .slip-max-box {
      font-family: 'SF Mono', ui-monospace, Menlo, monospace;
      font-size: 8.5px;
      font-weight: 800;
      color: #000000;
      background: #FFFFFF;
      border: 1px solid #111827;
      padding: 1px 5px;
      border-radius: 3px;
      white-space: nowrap;
    }
    .slip-prog-sub {
      font-size: 8px;
      font-weight: 700;
      color: #1F2937;
      margin-top: 2px;
    }
    .slip-prog-venue {
      font-size: 7.5px;
      color: #4B5563;
      margin-top: 1px;
    }
    table.slip-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 9px;
      margin: 0;
    }
    table.slip-table th {
      background: #111827;
      color: #FFFFFF;
      font-size: 7.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      padding: 3.5px 5px;
      text-align: left;
      border: 1px solid #111827;
    }
    table.slip-table td {
      padding: 3px 5px;
      border: 1px solid #9CA3AF;
      color: #111827;
      height: 20px;
      vertical-align: middle;
    }
    table.slip-table tr:nth-child(even) td {
      background: #F9FAFB;
    }
    .slip-footer {
      flex-shrink: 0;
      border-top: 1px solid #9CA3AF;
      padding-top: 5px;
      margin-top: 4px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 8px;
      font-weight: 700;
      color: #111827;
    }
    .cut-line-h {
      position: absolute;
      left: 0;
      right: 0;
      top: ${cutHalfH}px;
      height: 0;
      border-top: 1.5px dashed #111827;
      pointer-events: none;
      z-index: 20;
    }
    .cut-line-v {
      position: absolute;
      top: 0;
      bottom: 0;
      left: ${cutHalfW}px;
      width: 0;
      border-left: 1.5px dashed #111827;
      pointer-events: none;
      z-index: 20;
    }
    .cut-badge {
      position: absolute;
      background: #FFFFFF;
      color: #000000;
      border: 1px solid #111827;
      font-family: 'SF Mono', ui-monospace, Menlo, monospace;
      font-size: 7px;
      font-weight: 800;
      padding: 1px 4px;
      border-radius: 2px;
      letter-spacing: 0.06em;
    }
    .cut-badge-left { left: 2px; top: -8px; }
    .cut-badge-right { right: 2px; top: -8px; }
    .cut-badge-top { top: 2px; left: -18px; }
    .cut-badge-bottom { bottom: 2px; left: -18px; }
    .cut-crosshair {
      position: absolute;
      left: ${cutHalfW - 7}px;
      top: ${cutHalfH - 7}px;
      width: 14px;
      height: 14px;
      background: #FFFFFF;
      border: 1px solid #111827;
      border-radius: 999px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 10px;
      font-weight: 900;
      color: #000000;
      line-height: 1;
      z-index: 25;
    }
  `;

  await renderHtmlToPdf(pagesHtml, {
    filename:
      programs?.length === 1
        ? `4Up_Judge_Slips_${(programs[0].code || "Event").replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`
        : "Judge_Mark_Entry_4Up_Cuttable_Sheets.pdf",
    orientation: "portrait",
    margin: 4,
    footerLabel: "",
    customCss: fourUpCss,
    monochrome: true,
  });
}

/**
 * Legacy alias retained for compatibility — routes to the upgraded 4-Up Cuttable Judge PDF engine.
 */
export async function exportValuationGridPdf(
  programs,
  registrations,
  settings,
  options = {},
) {
  return exportFourUpJudgeSheetsPdf(programs, registrations, settings, options);
}

/**
 * 3. Batch Stage Call List PDF (Monochrome B&W)
 */
export async function exportBatchCallListPdf(
  programs,
  registrations,
  teamsMap,
  settings,
) {
  const { institute, festival, academicYear } = getSettingsMeta(settings);

  const sectionsHtml = programs
    .map((prog) => {
      const regs = registrations.filter((r) => r.programId === prog.id);
      if (regs.length === 0) return "";
      const rows = regs
        .map((reg, idx) => {
          const team = teamsMap?.get(reg.teamId);
          return `
            <tr>
              <td style="font-weight:700;width:28px;">${idx + 1}</td>
              <td class="pdf-mono" style="font-weight:900;font-size:13px;color:#000000;width:95px;">${escapeHtml((reg.chestNumbers || []).join(", ") || "—")}</td>
              <td style="font-weight:700;">${escapeHtml(reg.entryLabel || (reg.studentNames || []).join(", "))}</td>
              <td>${escapeHtml(team?.name || reg.teamId || "Team")}</td>
              <td class="pdf-mono" style="font-weight:700;width:54px;">${escapeHtml(reg.codeLetter || "")}</td>
              <td style="width:74px;text-align:center;color:#4B5563;">[  ] Call</td>
            </tr>`;
        })
        .join("");
      return `
        <div class="pdf-prog-card" style="margin-bottom:14px;">
          <div class="pdf-prog-head">
            <div>
              <span class="pdf-prog-name">${escapeHtml(prog.code ? `${formatProgramNumber(prog.code)} · ` : "")}${escapeHtml(prog.name)}</span>
              <span style="font-size:10px;color:#4B5563;margin-left:8px;">(${escapeHtml(prog.stageName || "Stage TBA")})</span>
            </div>
            <span class="pdf-prog-meta">${escapeHtml(prog.categoryName || "General")} · ${regs.length} Entries</span>
          </div>
          <table class="pdf-table" style="margin-bottom:0;">
            <thead>
              <tr><th>#</th><th>Chest No</th><th>Participant / Entry</th><th>Team</th><th>Code</th><th>Stage</th></tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>`;
    })
    .filter(Boolean)
    .join("");

  const html = `
    <div style="padding:8px 4px;">
      ${buildPdfBannerHtml({
        institute,
        academicYear,
        title: `${festival} — Master Stage Call List`,
        subtitle: `Announcer & Stage Coordinator Call Register · ${FESTIVAL_HOST}`,
        metaRight: `${programs.length} Programs`,
      })}
      ${sectionsHtml || `<p style="text-align:center;color:#4B5563;padding:24px;">No registered program entries found.</p>`}
    </div>`;

  await renderHtmlToPdf(html, {
    filename: "Master_Stage_Call_List.pdf",
    orientation: "portrait",
    monochrome: true,
  });
}

/**
 * 4. Chest Number Roster List PDF (Monochrome B&W — Class 1–12 & Zone 100s–400s)
 */
export async function exportChestNumberRosterPdf(
  students,
  teamsMap,
  catsMap,
  settings,
  groupBy = "category",
) {
  const { institute, festival, academicYear } = getSettingsMeta(settings);
  const zonesList = resolveFestivalZones(settings);

  const zoneRank = (zt) => {
    const clean = String(zt || "").trim();
    const directIdx = zonesList.indexOf(clean);
    if (directIdx !== -1) return directIdx;
    if (clean === "Zero" || clean === "Zero Ground Zone") return 0;
    if (clean === "Ground") return 1;
    if (clean === "Mid" || clean === "Age Group") return 2;
    if (clean === "High" || clean === "General") return 3;
    return zonesList.length + 1;
  };

  const groups = new Map();
  students.forEach((s) => {
    const cat = catsMap?.get(s.categoryId);
    const key =
      groupBy === "class" ? s.className || "Class 1" : cat?.name || "Zone";
    const entry = groups.get(key) || { label: key, cat, list: [] };
    entry.list.push(s);
    groups.set(key, entry);
  });

  const orderedEntries = Array.from(groups.values()).sort((a, b) => {
    if (groupBy === "class") {
      return compareClassNames(a.label, b.label);
    }
    const zr = zoneRank(a.cat?.zoneType) - zoneRank(b.cat?.zoneType);
    if (zr !== 0) return zr;
    const so = (a.cat?.sortOrder ?? 999) - (b.cat?.sortOrder ?? 999);
    if (so !== 0) return so;
    return a.label.localeCompare(b.label);
  });

  const categoriesList = Array.from(catsMap?.values() || []);
  const sections = orderedEntries
    .map(({ label: groupLabel, list }) => {
      const sorted = sortStudentsZoneClassOrder(list, categoriesList, zonesList);
      const rows = sorted
        .map((s, idx) => {
          const team = teamsMap?.get(s.teamId);
          const cat = catsMap?.get(s.categoryId);
          return `
            <tr>
              <td style="width:32px;font-weight:700;">${idx + 1}</td>
              <td class="pdf-mono" style="font-weight:800;color:#000000;width:85px;">${escapeHtml(s.chestNo)}</td>
              <td style="font-weight:700;">${escapeHtml(s.name)}</td>
              <td>${escapeHtml(s.gender || "Boys")}</td>
              <td>${escapeHtml(groupBy === "class" ? cat?.name || "" : s.className || "—")}</td>
              <td>${escapeHtml(team?.name || "Team")}</td>
            </tr>`;
        })
        .join("");

      return `
        <div class="pdf-prog-card">
          <div class="pdf-prog-head">
            <span class="pdf-prog-name">${escapeHtml(groupLabel)}</span>
            <span class="pdf-prog-meta">${sorted.length} Participants</span>
          </div>
          <table class="pdf-table" style="margin-bottom:0;">
            <thead>
              <tr><th>#</th><th>Chest No</th><th>Participant Name</th><th>Wing</th><th>${groupBy === "class" ? "Zone" : "Class"}</th><th>Team</th></tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>`;
    })
    .join("");

  const html = `
    <div style="padding:8px 4px;">
      ${buildPdfBannerHtml({
        institute,
        academicYear,
        title: `${festival} — Chest Number List (${groupBy === "class" ? "Class-wise" : "Zone-wise"})`,
        subtitle: `Official participant chest number directory · ${FESTIVAL_HOST}`,
        metaRight: `Total Students: ${students.length}`,
      })}
      ${sections || `<p style="text-align:center;color:#4B5563;">No students found.</p>`}
    </div>`;

  await renderHtmlToPdf(html, {
    filename: `Chest_Number_List_${groupBy}.pdf`,
    orientation: "portrait",
    monochrome: true,
  });
}

/**
 * 5. Program Participation Register PDF (Monochrome B&W)
 */
export async function exportProgramParticipationRegisterPdf(
  programs,
  registrations,
  teamsMap,
  catsMap,
  settings,
) {
  const { institute, festival, academicYear } = getSettingsMeta(settings);

  const cards = programs
    .map((prog) => {
      const regs = registrations.filter((r) => r.programId === prog.id);
      const cat = catsMap?.get(prog.categoryId);
      const rows =
        regs.length === 0
          ? `<tr><td colspan="5" style="text-align:center;color:#4B5563;">No entries registered yet.</td></tr>`
          : regs
              .map((r, idx) => {
                const team = teamsMap?.get(r.teamId);
                return `
                  <tr>
                    <td style="width:28px;font-weight:700;">${idx + 1}</td>
                    <td class="pdf-mono" style="font-weight:700;color:#000000;">${escapeHtml((r.chestNumbers || []).join(", ") || "—")}</td>
                    <td style="font-weight:700;">${escapeHtml(r.entryLabel || (r.studentNames || []).join(", "))}</td>
                    <td>${escapeHtml(team?.name || "Team")}</td>
                    <td class="pdf-mono">${escapeHtml(r.codeLetter || "")}</td>
                  </tr>`;
              })
              .join("");

      return `
        <div class="pdf-prog-card">
          <div class="pdf-prog-head">
            <span class="pdf-prog-name">${escapeHtml(prog.code ? `${formatProgramNumber(prog.code)} · ` : "")}${escapeHtml(prog.name)}</span>
            <span class="pdf-prog-meta">${escapeHtml(cat?.name || prog.categoryName || "General")} · ${escapeHtml(prog.stageZone || "Stage")} · ${regs.length} Entries</span>
          </div>
          <table class="pdf-table" style="margin-bottom:0;">
            <thead>
              <tr><th>#</th><th>Chest No</th><th>Participant(s)</th><th>Team</th><th>Code</th></tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>`;
    })
    .join("");

  const html = `
    <div style="padding:8px 4px;">
      ${buildPdfBannerHtml({
        institute,
        academicYear,
        title: `${festival} — Program Participation Register`,
        subtitle: `Program-wise verified participant list · ${FESTIVAL_HOST}`,
        metaRight: `${programs.length} Programs`,
      })}
      ${cards || `<p style="text-align:center;color:#4B5563;">No programs configured.</p>`}
    </div>`;

  await renderHtmlToPdf(html, {
    filename: "Program_Participation_Register.pdf",
    orientation: "portrait",
    monochrome: true,
  });
}

/**
 * 6. Student-Wise Participation Summary PDF (Monochrome B&W)
 */
export async function exportStudentParticipationSummaryPdf(
  students,
  registrations,
  programsMap,
  teamsMap,
  catsMap,
  settings,
) {
  const { institute, festival, academicYear } = getSettingsMeta(settings);
  const progsByStudent = buildProgramsByStudentMap(registrations, programsMap);

  const rows = students
    .map((s, idx) => {
      const team = teamsMap?.get(s.teamId);
      const cat = catsMap?.get(s.categoryId);
      const evts = progsByStudent.get(s.id) || [];
      return `
        <tr>
          <td style="width:28px;font-weight:700;">${idx + 1}</td>
          <td class="pdf-mono" style="font-weight:800;color:#000000;">${escapeHtml(s.chestNo)}</td>
          <td style="font-weight:700;">${escapeHtml(s.name)}</td>
          <td>${escapeHtml(s.gender || "Boys")}</td>
          <td>${escapeHtml(cat?.name || "—")}</td>
          <td>${escapeHtml(team?.name || "Team")}</td>
          <td style="font-size:10px;color:${evts.length ? "#111827" : "#6B7280"};">${evts.length ? escapeHtml(evts.join(", ")) : "No events assigned"}</td>
        </tr>`;
    })
    .join("");

  const html = `
    <div style="padding:8px 4px;">
      ${buildPdfBannerHtml({
        institute,
        academicYear,
        title: `${festival} — Student Participation Summary`,
        subtitle: `Individual competitor registration ledger · ${FESTIVAL_HOST}`,
        metaRight: `${students.length} Students`,
      })}
      <table class="pdf-table">
        <thead>
          <tr><th>#</th><th>Chest No</th><th>Student Name</th><th>Wing</th><th>Zone</th><th>Team</th><th>Registered Programs</th></tr>
        </thead>
        <tbody>${rows || `<tr><td colspan="7" style="text-align:center;color:#4B5563;">No students registered.</td></tr>`}</tbody>
      </table>
    </div>`;

  await renderHtmlToPdf(html, {
    filename: "Student_Participation_Summary.pdf",
    orientation: "portrait",
    monochrome: true,
  });
}

/**
 * 7. Team-Wise Results & Prize Breakdown PDF (Monochrome B&W)
 */
export async function exportTeamWiseResultsPdf(
  teams,
  results,
  leaderboard,
  settings,
) {
  const { institute, festival, academicYear } = getSettingsMeta(settings);

  const teamCards = leaderboard
    .map((team, rankIdx) => {
      const wins = [];
      results.forEach((res) => {
        (res.winners || []).forEach((w) => {
          if (w.teamId === team.id) {
            wins.push({
              programName: res.programName,
              programCode: res.programCode,
              categoryName: res.categoryName,
              ...w,
            });
          }
        });
      });

      const rows =
        wins.length === 0
          ? `<tr><td colspan="5" style="text-align:center;color:#4B5563;">No published placements yet.</td></tr>`
          : wins
              .map(
                (w) => `
              <tr>
                <td style="font-weight:700;">${escapeHtml(w.programCode ? `${formatProgramNumber(w.programCode)} ` : "")}${escapeHtml(w.programName)}</td>
                <td>${escapeHtml(w.categoryName || "General")}</td>
                <td style="font-weight:700;">${escapeHtml(w.participantName)}${w.chestNo ? ` (${escapeHtml(w.chestNo)})` : ""}</td>
                <td style="font-weight:800;color:#000000;">${w.rank ? `#${w.rank}` : "—"} ${w.grade && w.grade !== "None" ? `· ${escapeHtml(w.grade)}` : ""}</td>
                <td style="text-align:right;font-weight:800;">${formatPoints(w.points || 0)}</td>
              </tr>`,
              )
              .join("");

      return `
        <div class="pdf-prog-card">
          <div class="pdf-prog-head">
            <span class="pdf-prog-name">#${rankIdx + 1} · ${escapeHtml(team.name)}${team.code ? ` (${escapeHtml(team.code)})` : ""}</span>
            <span class="pdf-prog-meta">${formatPoints(team.totalPoints)} Pts · ${team.firstCount}×1st · ${team.secondCount}×2nd · ${team.thirdCount}×3rd</span>
          </div>
          <table class="pdf-table" style="margin-bottom:0;">
            <thead>
              <tr><th>Program</th><th>Zone</th><th>Participant</th><th>Place / Grade</th><th style="text-align:right;">Pts</th></tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>`;
    })
    .join("");

  const html = `
    <div style="padding:8px 4px;">
      ${buildPdfBannerHtml({
        institute,
        academicYear,
        title: `${festival} — Team-Wise Results & Medal Ledger`,
        subtitle: `Team-by-team prize breakdown · ${FESTIVAL_HOST}`,
        metaRight: `${teams.length} Teams`,
      })}
      ${teamCards || `<p style="text-align:center;color:#4B5563;">No teams available.</p>`}
    </div>`;

  await renderHtmlToPdf(html, {
    filename: "Team_Wise_Results_Report.pdf",
    orientation: "portrait",
    monochrome: true,
  });
}

/**
 * 8. Student Prize Distribution Tally PDF (Monochrome B&W)
 */
export async function exportStudentPrizeDistributionPdf(
  results,
  teamsMap,
  settings,
) {
  const { institute, festival, academicYear } = getSettingsMeta(settings);

  const map = new Map();
  results.forEach((res) => {
    (res.winners || []).forEach((w) => {
      if (!w.participantName) return;
      const key = `${w.chestNo || ""}_${w.participantName}`;
      const existing = map.get(key) || {
        name: w.participantName,
        chestNo: w.chestNo || "—",
        teamName: w.teamName || teamsMap?.get(w.teamId)?.name || "Team",
        items: [],
        totalPts: 0,
      };
      const label = `${res.programName} (${w.rank ? `#${w.rank}` : w.grade || "Award"})`;
      existing.items.push(label);
      existing.totalPts += Number(w.points || 0);
      map.set(key, existing);
    });
  });

  const rows = Array.from(map.values())
    .sort((a, b) => b.totalPts - a.totalPts)
    .map(
      (st, idx) => `
      <tr>
        <td style="width:28px;font-weight:700;">${idx + 1}</td>
        <td class="pdf-mono" style="font-weight:700;">${escapeHtml(st.chestNo)}</td>
        <td style="font-weight:700;">${escapeHtml(st.name)}</td>
        <td>${escapeHtml(st.teamName)}</td>
        <td style="font-size:10px;">${escapeHtml(st.items.join(" · "))}</td>
        <td style="text-align:right;font-weight:800;color:#000000;">${formatPoints(st.totalPts)}</td>
      </tr>`,
    )
    .join("");

  const html = `
    <div style="padding:8px 4px;">
      ${buildPdfBannerHtml({
        institute,
        academicYear,
        title: `${festival} — Student Prize Distribution`,
        subtitle: `Consolidated student award & points tally · ${FESTIVAL_HOST}`,
        metaRight: `${map.size} Awardees`,
      })}
      <table class="pdf-table">
        <thead>
          <tr><th>#</th><th>Chest No</th><th>Student Name</th><th>Team</th><th>Prizes & Placements</th><th style="text-align:right;">Total Pts</th></tr>
        </thead>
        <tbody>${rows || `<tr><td colspan="6" style="text-align:center;color:#4B5563;">No published awards yet.</td></tr>`}</tbody>
      </table>
    </div>`;

  await renderHtmlToPdf(html, {
    filename: "Student_Prize_Distribution.pdf",
    orientation: "portrait",
    monochrome: true,
  });
}

/**
 * 9. Prize Distribution Ceremony Register PDF (Monochrome B&W)
 */
export async function exportPrizeDistributionRegisterPdf(results, settings) {
  const { institute, festival, academicYear } = getSettingsMeta(settings);

  const rows = [];
  results.forEach((res) => {
    (res.winners || [])
      .filter((w) => w.rank >= 1 && w.rank <= 3)
      .forEach((w) => {
        rows.push(`
          <tr>
            <td style="width:28px;font-weight:700;">${rows.length + 1}</td>
            <td style="font-weight:700;">${escapeHtml(res.programCode ? `${formatProgramNumber(res.programCode)} ` : "")}${escapeHtml(res.programName)}</td>
            <td>${escapeHtml(res.categoryName || "General")}</td>
            <td style="font-weight:800;color:#000000;">${w.rank === 1 ? "1st" : w.rank === 2 ? "2nd" : "3rd"}</td>
            <td class="pdf-mono">${escapeHtml(w.chestNo || "—")}</td>
            <td style="font-weight:700;">${escapeHtml(w.participantName)}</td>
            <td>${escapeHtml(w.teamName)}</td>
            <td style="width:105px;border-left:1px solid #9CA3AF;height:28px;"></td>
          </tr>`);
      });
  });

  const html = `
    <div style="padding:8px 4px;">
      ${buildPdfBannerHtml({
        institute,
        academicYear,
        title: `${festival} — Prize Distribution Ceremony Register`,
        subtitle: `Official trophy & certificate acknowledgement ledger · ${FESTIVAL_HOST}`,
        metaRight: `${rows.length} Trophies / Prizes`,
      })}
      <table class="pdf-table">
        <thead>
          <tr><th>#</th><th>Program</th><th>Zone</th><th>Place</th><th>Chest No</th><th>Winner Name</th><th>Team</th><th>Receiver Sign</th></tr>
        </thead>
        <tbody>${rows.join("") || `<tr><td colspan="8" style="text-align:center;color:#4B5563;">No 1st/2nd/3rd prizes published yet.</td></tr>`}</tbody>
      </table>
    </div>`;

  await renderHtmlToPdf(html, {
    filename: "Prize_Distribution_Register.pdf",
    orientation: "portrait",
    monochrome: true,
  });
}

/**
 * 10. Participants Without Major Prizes PDF (Monochrome B&W)
 */
export async function exportParticipantsWithoutMajorPrizesPdf(
  students,
  registrations,
  results,
  teamsMap,
  catsMap,
  settings,
) {
  const { institute, festival, academicYear } = getSettingsMeta(settings);

  const majorWinnerChests = new Set();
  const majorWinnerNames = new Set();
  results.forEach((res) => {
    (res.winners || []).forEach((w) => {
      if (w.rank >= 1 && w.rank <= 3) {
        if (w.chestNo) majorWinnerChests.add(String(w.chestNo).trim());
        if (w.participantName) {
          majorWinnerNames.add(String(w.participantName).trim().toLowerCase());
        }
      }
    });
  });

  const regCountMap = new Map();
  registrations.forEach((reg) => {
    (reg.studentIds || []).forEach((sid) => {
      regCountMap.set(sid, (regCountMap.get(sid) || 0) + 1);
    });
  });

  const nonWinners = students.filter((s) => {
    const chestMatch = majorWinnerChests.has(String(s.chestNo || "").trim());
    const nameMatch = majorWinnerNames.has(
      String(s.name || "").trim().toLowerCase(),
    );
    return !chestMatch && !nameMatch;
  });

  const rows = nonWinners
    .map((s, idx) => {
      const team = teamsMap?.get(s.teamId);
      const cat = catsMap?.get(s.categoryId);
      const count = regCountMap.get(s.id) || 0;
      return `
        <tr>
          <td style="width:28px;font-weight:700;">${idx + 1}</td>
          <td class="pdf-mono" style="font-weight:700;">${escapeHtml(s.chestNo)}</td>
          <td style="font-weight:700;">${escapeHtml(s.name)}</td>
          <td>${escapeHtml(s.gender || "Boys")}</td>
          <td>${escapeHtml(cat?.name || "—")}</td>
          <td>${escapeHtml(team?.name || "Team")}</td>
          <td style="text-align:right;font-weight:700;">${count}</td>
        </tr>`;
    })
    .join("");

  const html = `
    <div style="padding:8px 4px;">
      ${buildPdfBannerHtml({
        institute,
        academicYear,
        title: `${festival} — Participants Without Major Prizes`,
        subtitle: `Consolation & participation certificate eligibility list · ${FESTIVAL_HOST}`,
        metaRight: `${nonWinners.length} Participants`,
      })}
      <table class="pdf-table">
        <thead>
          <tr><th>#</th><th>Chest No</th><th>Participant Name</th><th>Wing</th><th>Zone</th><th>Team</th><th style="text-align:right;">Events</th></tr>
        </thead>
        <tbody>${rows || `<tr><td colspan="7" style="text-align:center;color:#4B5563;">All registered students received top prizes.</td></tr>`}</tbody>
      </table>
    </div>`;

  await renderHtmlToPdf(html, {
    filename: "Participants_Without_Major_Prizes.pdf",
    orientation: "portrait",
    monochrome: true,
  });
}

/**
 * 11. Finance Income & Expense Ledger PDF (Monochrome B&W)
 */
export async function exportFinanceLedgerPdf(records, summary, settings) {
  const { institute, festival, academicYear } = getSettingsMeta(settings);

  const rows = records
    .map(
      (r, idx) => `
      <tr>
        <td style="width:28px;font-weight:700;">${idx + 1}</td>
        <td class="pdf-mono" style="width:90px;">${escapeHtml(r.date || "")}</td>
        <td style="font-weight:800;color:${r.type === "income" ? "#000000" : "#4B5563"};text-transform:uppercase;font-size:10px;">${escapeHtml(r.type)}</td>
        <td style="font-weight:700;">${escapeHtml(r.title)}</td>
        <td>${escapeHtml(r.category || "General")}</td>
        <td class="pdf-mono" style="text-align:right;font-weight:700;">${Number(r.amount || 0).toLocaleString()}</td>
      </tr>`,
    )
    .join("");

  const html = `
    <div style="padding:8px 4px;">
      ${buildPdfBannerHtml({
        institute,
        academicYear,
        title: `${festival} — Official Finance Statement`,
        subtitle: `Income, stage expenses & net balance register · ${FESTIVAL_HOST}`,
        metaRight: `${records.length} Entries`,
      })}

      <div class="pdf-kpi-grid" style="grid-template-columns:repeat(3,1fr);">
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">Total Income</div><div class="pdf-kpi-val" style="color:#000000;">${Number(summary?.income || 0).toLocaleString()}</div></div>
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">Total Expenses</div><div class="pdf-kpi-val" style="color:#374151;">${Number(summary?.expense || 0).toLocaleString()}</div></div>
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">Net Balance</div><div class="pdf-kpi-val" style="color:#000000;">${Number(summary?.balance || 0).toLocaleString()}</div></div>
      </div>

      <table class="pdf-table">
        <thead>
          <tr><th>#</th><th>Date</th><th>Type</th><th>Description</th><th>Category</th><th style="text-align:right;">Amount</th></tr>
        </thead>
        <tbody>${rows || `<tr><td colspan="6" style="text-align:center;color:#4B5563;">No financial transactions recorded yet.</td></tr>`}</tbody>
      </table>
    </div>`;

  await renderHtmlToPdf(html, {
    filename: "Festival_Finance_Statement.pdf",
    orientation: "portrait",
    monochrome: true,
  });
}

/**
 * 12. One Team per PDF — Zone (Zero → Ground → Mid → High) & Class-Wise (1–12) Roster PDF (Monochrome B&W)
 */
export async function exportTeamZoneClassRosterPdf(
  students,
  categories,
  teams,
  registrations = [],
  programsMap = new Map(),
  settings,
  targetTeamId = "all",
  festivalId = "",
) {
  const isPrathibothsava = festivalId === "prathibothsava";
  const { institute, festival, academicYear } = getSettingsMeta(settings);
  const zonesList = resolveFestivalZones(settings);
  const orderedCats = sortCategoriesZoneFirst(categories || [], zonesList);
  const progsByStudent = buildProgramsByStudentMap(registrations, programsMap);

  const teamsToExport =
    targetTeamId && targetTeamId !== "all"
      ? teams.filter((t) => t.id === targetTeamId)
      : teams;

  for (let tIdx = 0; tIdx < teamsToExport.length; tIdx += 1) {
    const team = teamsToExport[tIdx];
    const teamStudents = sortStudentsZoneClassOrder(
      students.filter((s) => s.teamId === team.id),
      orderedCats,
      zonesList,
    );

    const zoneSections = orderedCats
      .map((cat) => {
        const zoneStudents = teamStudents.filter((s) => s.categoryId === cat.id);
        if (zoneStudents.length === 0) return "";
        const seriesBase = getZoneSeriesBaseFromZoneType(cat.zoneType, zonesList);
        const seriesLabel = seriesBase ? `${seriesBase}s Series` : "";

        const rows = zoneStudents
          .map((s, idx) => {
            const evts = progsByStudent.get(s.id) || [];
            return `
              <tr>
                <td style="width:28px;font-weight:700;">${idx + 1}</td>
                <td class="pdf-mono" style="font-weight:800;color:#000000;width:72px;">${escapeHtml(s.chestNo)}</td>
                <td style="font-weight:700;">${escapeHtml(s.name)}</td>
                <td style="width:74px;font-weight:600;">${escapeHtml(s.className || "Class 1")}</td>
                <td style="width:54px;">${escapeHtml(s.gender || "Boys")}</td>
                <td style="font-size:10px;color:${evts.length ? "#111827" : "#6B7280"};">${evts.length ? escapeHtml(evts.join(", ")) : "—"}</td>
              </tr>`;
          })
          .join("");

        return `
          <div class="pdf-prog-card" style="margin-bottom:14px;">
            <div class="pdf-prog-head" style="background:#111827;color:#FFFFFF;border-bottom:1.5px solid #000000;">
              <span class="pdf-prog-name" style="color:#FFFFFF;">START OF ${escapeHtml(cat.name.toUpperCase())} ZONE ${seriesLabel ? `(${escapeHtml(seriesLabel)})` : ""}</span>
              <span class="pdf-prog-meta" style="color:#E5E7EB;">${escapeHtml(cat.classes || "Class 1–12")} · ${zoneStudents.length} Students</span>
            </div>
            <table class="pdf-table" style="margin-bottom:0;">
              <thead>
                <tr><th>#</th><th>Chest No</th><th>Student Name</th><th>Class</th><th>Wing</th><th>Joined Programs</th></tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>
          </div>`;
      })
      .filter(Boolean)
      .join("");

    const leadersLine = [
      team.boysLeader ? `Boys Leader: ${team.boysLeader}` : "",
      !isPrathibothsava && team.girlsLeader
        ? `Girls Leader: ${team.girlsLeader}`
        : "",
      team.boysAsstLeader ? `Boys Asst: ${team.boysAsstLeader}` : "",
      !isPrathibothsava && team.girlsAsstLeader
        ? `Girls Asst: ${team.girlsAsstLeader}`
        : "",
    ]
      .filter(Boolean)
      .join(" · ");

    const html = `
      <div style="padding:8px 4px;">
        ${buildPdfBannerHtml({
          institute,
          academicYear,
          title: `${team.name} — Complete Zone & Class Roster`,
          subtitle: `${festival} · Ordered ${zonesList.join(" → ")} (Class 1–12)${leadersLine ? ` · ${leadersLine}` : ""}`,
          metaRight: `${teamStudents.length} Participants`,
        })}
        ${zoneSections || `<p style="text-align:center;color:#4B5563;padding:20px;">No participants assigned to ${escapeHtml(team.name)} yet.</p>`}
      </div>`;

    const safeTeamName = (team.name || team.id || "Team").replace(
      /[^a-zA-Z0-9_-]/g,
      "_",
    );
    await renderHtmlToPdf(html, {
      filename: `Team_${safeTeamName}_Zone_Class_Roster.pdf`,
      orientation: "portrait",
      monochrome: true,
    });

    if (tIdx < teamsToExport.length - 1) {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
}

/**
 * 13. Gender-Separated Participation List PDF (Boys PDF or Girls PDF — Monochrome B&W)
 */
export async function exportGenderParticipationPdf(
  genderTarget = "Boys",
  students = [],
  registrations = [],
  programsMap = new Map(),
  teamsMap = new Map(),
  catsMap = new Map(),
  settings,
) {
  const { institute, festival, academicYear } = getSettingsMeta(settings);
  const cleanGender =
    String(genderTarget).toLowerCase() === "girls" ? "Girls" : "Boys";
  const progsByStudent = buildProgramsByStudentMap(registrations, programsMap);

  const categoriesList = Array.from(catsMap?.values() || []);
  const zonesList = resolveFestivalZones(settings);
  const filtered = sortStudentsZoneClassOrder(
    students.filter(
      (s) => (s.gender || "Boys").toLowerCase() === cleanGender.toLowerCase(),
    ),
    categoriesList,
    zonesList,
  );

  const rows = filtered
    .map((s, idx) => {
      const team = teamsMap?.get(s.teamId);
      const cat = catsMap?.get(s.categoryId);
      const evts = progsByStudent.get(s.id) || [];
      return `
        <tr>
          <td style="width:28px;font-weight:700;">${idx + 1}</td>
          <td class="pdf-mono" style="font-weight:800;color:#000000;width:72px;">${escapeHtml(s.chestNo)}</td>
          <td style="font-weight:700;">${escapeHtml(s.name)}</td>
          <td style="width:72px;">${escapeHtml(s.className || "Class 1")}</td>
          <td style="width:66px;">${escapeHtml(cat?.name || "—")}</td>
          <td style="width:90px;">${escapeHtml(team?.name || "Team")}</td>
          <td style="font-size:10px;color:${evts.length ? "#111827" : "#6B7280"};">${evts.length ? escapeHtml(evts.join(", ")) : "No programs assigned"}</td>
        </tr>`;
    })
    .join("");

  const html = `
    <div style="padding:8px 4px;">
      ${buildPdfBannerHtml({
        institute,
        academicYear,
        title: `${festival} — ${cleanGender} Wing Program Register`,
        subtitle: `Chest numbers & joined programs (${cleanGender} only) · ${FESTIVAL_HOST}`,
        metaRight: `${filtered.length} ${cleanGender}`,
      })}
      <table class="pdf-table">
        <thead>
          <tr><th>#</th><th>Chest No</th><th>Participant Name</th><th>Class</th><th>Zone</th><th>Team</th><th>Joined Programs</th></tr>
        </thead>
        <tbody>${rows || `<tr><td colspan="7" style="text-align:center;color:#4B5563;">No ${escapeHtml(cleanGender)} participants found.</td></tr>`}</tbody>
      </table>
    </div>`;

  await renderHtmlToPdf(html, {
    filename: `${cleanGender}_Programs_Participation_List.pdf`,
    orientation: "portrait",
    monochrome: true,
  });
}

/**
 * 14. Gender-Separated Participation Excel Export (Boys Excel or Girls Excel)
 */
export async function exportGenderParticipationExcel(
  genderTarget = "Boys",
  students = [],
  registrations = [],
  programsMap = new Map(),
  teamsMap = new Map(),
  catsMap = new Map(),
  settings = null,
) {
  const cleanGender =
    String(genderTarget).toLowerCase() === "girls" ? "Girls" : "Boys";
  const progsByStudent = buildProgramsByStudentMap(registrations, programsMap);

  const categoriesList = Array.from(catsMap?.values() || []);
  const zonesList = resolveFestivalZones(settings);
  const filtered = sortStudentsZoneClassOrder(
    students.filter(
      (s) => (s.gender || "Boys").toLowerCase() === cleanGender.toLowerCase(),
    ),
    categoriesList,
    zonesList,
  );

  const rows = filtered.map((s) => {
    const team = teamsMap?.get(s.teamId);
    const cat = catsMap?.get(s.categoryId);
    const evts = progsByStudent.get(s.id) || [];
    return {
      ChestNo: s.chestNo,
      Name: s.name,
      Wing: cleanGender,
      Class: s.className || "Class 1",
      Zone: cat?.name || "",
      Team: team?.name || s.teamId,
      JoinedPrograms: evts.join(", "),
      TotalPrograms: evts.length,
    };
  });

  await exportRowsToExcel(
    rows,
    `${cleanGender}_Programs_Participation.xlsx`,
    `${cleanGender} Programs`,
  );
}
