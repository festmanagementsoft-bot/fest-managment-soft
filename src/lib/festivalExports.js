import { createElement } from "react";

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

async function makeQrSvgMarkup(value, size = 56) {
  try {
    const { renderToStaticMarkup, QRCodeSVG } = await loadQrDeps();
    return renderToStaticMarkup(
      createElement(QRCodeSVG, {
        value: String(value || FESTIVAL_DOMAIN),
        size,
        level: "M",
        bgColor: "#ffffff",
        fgColor: "#0F172A",
      }),
    );
  } catch {
    return "";
  }
}

/**
 * Melad-Software style HTML-to-PDF engine (html2pdf.js -> html2canvas + jsPDF)
 * Renders exact styled A4 HTML/CSS into crisp vector-backed paginated PDFs.
 */
async function renderHtmlToPdf(
  bodyHtml,
  {
    filename = "document.pdf",
    orientation = "portrait",
    margin = 8,
    footerLabel = FESTIVAL_HOST,
    customCss = "",
  } = {},
) {
  const isLandscape = orientation === "landscape";
  const pageWidthPx = isLandscape ? 1123 : 794;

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
        font-family: 'Manrope', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
        font-size: 12px;
        line-height: 1.45;
        box-sizing: border-box;
      }
      .melad-pdf-root * {
        box-sizing: border-box;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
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
        font-family: 'IBM Plex Mono', monospace;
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
      }
      table.pdf-table {
        width: 100%;
        border-collapse: collapse;
        margin-bottom: 14px;
        font-size: 11px;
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
        border-radius: 12px;
        margin-bottom: 12px;
        overflow: hidden;
        page-break-inside: avoid;
        break-inside: avoid;
      }
      .pdf-prog-head {
        background: #F0F7FF;
        border-bottom: 1px solid #BAE6FD;
        padding: 8px 12px;
        display: flex;
        justify-content: space-between;
        align-items: center;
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
      ${customCss}
    </style>
    <div class="melad-pdf-root">${bodyHtml}</div>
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
            pdf.setTextColor(100, 116, 139);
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
 */
export async function exportJudgeScoreSheetPdf(program, registrations, settings) {
  const institute = settings?.instituteName || "Hidayathussibiyan Madrasa";
  const festival = settings?.festivalTitle || "Melad Festival";
  const academicYear = settings?.academicYear || "1448 AH / 2026";
  const qrMarkup = await makeQrSvgMarkup(
    `${FESTIVAL_DOMAIN}/results?q=${encodeURIComponent(program.code || program.name || "")}`,
    54,
  );

  const rowsHtml =
    registrations.length === 0
      ? `<tr><td colspan="7" style="text-align:center;padding:18px;color:#64748B;">No participants registered for this program yet.</td></tr>`
      : registrations
          .map(
            (reg, idx) => `
        <tr>
          <td style="font-weight:700;width:28px;">${idx + 1}</td>
          <td style="font-family:'IBM Plex Mono',monospace;font-weight:800;font-size:13px;color:#B45309;width:72px;">${escapeHtml(reg.codeLetter || `C-${idx + 1}`)}</td>
          <td style="font-family:'IBM Plex Mono',monospace;width:80px;">${escapeHtml((reg.chestNumbers || []).join(", ") || "—")}</td>
          <td style="font-weight:600;">${escapeHtml(reg.entryLabel || (reg.studentNames || []).join(", ") || "Participant")}</td>
          <td style="width:76px;border-left:1px solid #CBD5E1;height:28px;"></td>
          <td style="width:54px;border-left:1px solid #CBD5E1;"></td>
          <td style="width:120px;border-left:1px solid #CBD5E1;"></td>
        </tr>`,
          )
          .join("");

  const html = `
    <div style="padding: 8px 4px;">
      <div class="pdf-header-banner">
        <div>
          <p class="pdf-kicker">${escapeHtml(institute)} · ${escapeHtml(academicYear)}</p>
          <h1 class="pdf-title">${escapeHtml(festival)} — Official Judge Evaluation Sheet</h1>
          <p class="pdf-subtitle">Verify published standings online at ${FESTIVAL_HOST}</p>
        </div>
        <div style="display:flex;align-items:center;gap:10px;">
          <div class="pdf-domain-chip">
            <div class="pdf-domain-url">${FESTIVAL_HOST}</div>
            <div class="pdf-meta-date">Program: ${escapeHtml(program.code || "—")}</div>
          </div>
          ${qrMarkup ? `<div style="background:#fff;padding:3px;border-radius:6px;border:1px solid #BAE6FD;">${qrMarkup}</div>` : ""}
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:14px;">
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">Program</div><div style="font-weight:800;font-size:12px;margin-top:2px;">${escapeHtml(program.name)}</div></div>
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">Code & Stage</div><div style="font-weight:800;font-size:12px;margin-top:2px;">${escapeHtml(program.code)} · ${escapeHtml(program.stageZone || (program.isStageItem === false ? "Off Stage" : "Stage"))} · ${escapeHtml(program.type || "individual")}</div></div>
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">Category</div><div style="font-weight:800;font-size:12px;margin-top:2px;">${escapeHtml(program.categoryName || "General")}</div></div>
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">Stage / Venue</div><div style="font-weight:800;font-size:12px;margin-top:2px;">${escapeHtml(program.stageName || "TBA")}</div></div>
      </div>

      <table class="pdf-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Code Letter</th>
            <th>Chest No</th>
            <th>Participant (Office Ref)</th>
            <th>Marks / 100</th>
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
  });
}

/**
 * Official Stage Schedule & Call Slips Report (A4 Portrait HTML-to-PDF)
 */
export async function exportStageSlipsPdf(schedules, settings) {
  const institute = settings?.instituteName || "Hidayathussibiyan Madrasa";
  const festival = settings?.festivalTitle || "Melad Festival";
  const academicYear = settings?.academicYear || "1448 AH / 2026";
  const qrMarkup = await makeQrSvgMarkup(`${FESTIVAL_DOMAIN}/schedule`, 54);

  const rowsHtml =
    schedules.length === 0
      ? `<tr><td colspan="7" style="text-align:center;padding:18px;color:#64748B;">No stage schedule slots published yet.</td></tr>`
      : schedules
          .map((item, idx) => {
            const statusColor =
              item.status === "live"
                ? "#15803D"
                : item.status === "completed"
                  ? "#64748B"
                  : "#0369A1";
            const statusText =
              item.status === "live"
                ? "ON STAGE NOW"
                : item.status === "completed"
                  ? "COMPLETED"
                  : "SCHEDULED";
            return `
          <tr>
            <td style="font-weight:700;width:28px;">${idx + 1}</td>
            <td style="font-weight:700;width:72px;">${escapeHtml(item.dayLabel)}</td>
            <td style="font-family:'IBM Plex Mono',monospace;width:120px;">${escapeHtml(item.startTime)}${item.endTime ? ` – ${escapeHtml(item.endTime)}` : ""}</td>
            <td style="font-weight:600;">${escapeHtml(item.stageName)}</td>
            <td style="font-weight:700;color:#0C2642;">${escapeHtml(item.programName)}</td>
            <td>${escapeHtml(item.categoryName || "General")}</td>
            <td style="font-weight:800;font-size:10px;color:${statusColor};">${statusText}</td>
          </tr>`;
          })
          .join("");

  const html = `
    <div style="padding: 8px 4px;">
      <div class="pdf-header-banner">
        <div>
          <p class="pdf-kicker">${escapeHtml(institute)} · ${escapeHtml(academicYear)}</p>
          <h1 class="pdf-title">${escapeHtml(festival)} — Stage Schedule & Call Slips</h1>
          <p class="pdf-subtitle">Live stage timetable published at ${FESTIVAL_DOMAIN}/schedule</p>
        </div>
        <div style="display:flex;align-items:center;gap:10px;">
          <div class="pdf-domain-chip">
            <div class="pdf-domain-url">${FESTIVAL_HOST}</div>
            <div class="pdf-meta-date">Total Slots: ${schedules.length}</div>
          </div>
          ${qrMarkup ? `<div style="background:#fff;padding:3px;border-radius:6px;border:1px solid #BAE6FD;">${qrMarkup}</div>` : ""}
        </div>
      </div>

      <table class="pdf-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Day</th>
            <th>Time Window</th>
            <th>Stage</th>
            <th>Program / Event</th>
            <th>Category</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;

  await renderHtmlToPdf(html, {
    filename: "Festival_Stage_Schedule.pdf",
    orientation: "portrait",
  });
}

/**
 * Official Results & Championship Standings Report (A4 Portrait HTML-to-PDF)
 * Mirrors melad-software's styled Team Standings + Per-Program Result Cards PDF
 */
export async function exportResultsSummaryPdf(results, leaderboard, settings) {
  const institute = settings?.instituteName || "Hidayathussibiyan Madrasa";
  const festival = settings?.festivalTitle || "Melad Festival";
  const academicYear = settings?.academicYear || "1448 AH / 2026";
  const leading = leaderboard[0];
  const maxPts = Math.max(1, ...leaderboard.map((t) => t.totalPoints || 0));
  const totalWinners = results.reduce(
    (sum, r) => sum + (r.winners?.length || 0),
    0,
  );
  const qrMarkup = await makeQrSvgMarkup(`${FESTIVAL_DOMAIN}/results`, 54);

  const standingsRows =
    leaderboard.length === 0
      ? `<tr><td colspan="8" style="text-align:center;padding:16px;color:#64748B;">No house standings recorded yet.</td></tr>`
      : leaderboard
          .map((t, idx) => {
            const pct = Math.max(
              4,
              Math.round(((t.totalPoints || 0) / maxPts) * 100),
            );
            const bonusNet = (t.bonusPoints || 0) - (t.deductionPoints || 0);
            return `
          <tr>
            <td style="font-weight:800;color:${idx === 0 ? "#D97706" : idx === 1 ? "#475569" : idx === 2 ? "#C2410C" : "#64748B"};">#${idx + 1}</td>
            <td>
              <span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${escapeHtml(t.color || "#0284C7")};margin-right:6px;"></span>
              <span style="font-weight:800;">${escapeHtml(t.name)}</span>
              <span style="color:#64748B;font-size:10px;margin-left:4px;">(${escapeHtml(t.code)})</span>
            </td>
            <td>
              <div class="pdf-track"><div class="pdf-fill" style="width:${pct}%;"></div></div>
              <span style="font-size:10px;font-weight:700;color:#475569;">${pct}%</span>
            </td>
            <td style="text-align:right;font-weight:700;">${t.firstCount || 0}</td>
            <td style="text-align:right;font-weight:700;">${t.secondCount || 0}</td>
            <td style="text-align:right;font-weight:700;">${t.thirdCount || 0}</td>
            <td style="text-align:right;">${bonusNet}</td>
            <td style="text-align:right;font-weight:900;font-size:12px;color:#075985;">${t.totalPoints || 0}</td>
          </tr>`;
          })
          .join("");

  const programCards =
    results.length === 0
      ? `<p style="text-align:center;padding:18px;color:#64748B;">No published event results yet.</p>`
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
                    <div style="font-weight:700;color:#0F172A;">${escapeHtml(w.participantName)}</div>
                    <div style="font-size:10px;color:#64748B;">
                      ${escapeHtml(w.teamName)}${w.chestNo ? ` · Chest ${escapeHtml(w.chestNo)}` : ""}
                    </div>
                  </div>
                </div>
                <div style="text-align:right;font-weight:700;">
                  ${w.grade && w.grade !== "None" ? `<span style="background:#ECFDF5;color:#059669;padding:2px 6px;border-radius:4px;font-size:10px;margin-right:6px;">${escapeHtml(w.grade)}</span>` : ""}
                  <span style="color:#075985;">${Number(w.points ?? 0)} pts</span>
                </div>
              </div>`;
              })
              .join("");

            return `
            <div class="pdf-prog-card">
              <div class="pdf-prog-head">
                <div>
                  <span class="pdf-prog-name">${escapeHtml(res.programName)}</span>
                  <span style="font-size:10px;color:#64748B;margin-left:8px;">${escapeHtml(res.programCode || "")}</span>
                </div>
                <span class="pdf-prog-meta">${escapeHtml(res.categoryName || "General")} · ${escapeHtml(res.stageZone || "Stage")} · ${escapeHtml(res.programType === "group" ? "Group" : res.programType === "general" ? "General" : "Individual")}</span>
              </div>
              ${winnerRows}
            </div>`;
          })
          .join("");

  const html = `
    <div style="padding: 8px 4px;">
      <div class="pdf-header-banner">
        <div>
          <p class="pdf-kicker">${escapeHtml(institute)} · ${escapeHtml(academicYear)}</p>
          <h1 class="pdf-title">${escapeHtml(festival)} — Official Results Report</h1>
          <p class="pdf-subtitle">Live standings & verified competition winners · ${FESTIVAL_DOMAIN}</p>
        </div>
        <div style="display:flex;align-items:center;gap:10px;">
          <div class="pdf-domain-chip">
            <div class="pdf-domain-url">${FESTIVAL_HOST}</div>
            <div class="pdf-meta-date">Generated ${new Date().toLocaleDateString()}</div>
          </div>
          ${qrMarkup ? `<div style="background:#fff;padding:3px;border-radius:6px;border:1px solid #BAE6FD;">${qrMarkup}</div>` : ""}
        </div>
      </div>

      <div class="pdf-kpi-grid">
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">Leading House</div><div class="pdf-kpi-val" style="font-size:14px;">${escapeHtml(leading ? leading.name : "Pending")}</div></div>
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">Published Events</div><div class="pdf-kpi-val">${results.length}</div></div>
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">Competing Teams</div><div class="pdf-kpi-val">${leaderboard.length}</div></div>
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">Award Entries</div><div class="pdf-kpi-val">${totalWinners}</div></div>
      </div>

      <div class="pdf-section-title">
        <span>Team Championship Standings</span>
        <span style="font-size:10px;color:#64748B;font-weight:600;">${FESTIVAL_HOST}</span>
      </div>

      <table class="pdf-table">
        <thead>
          <tr>
            <th>Rank</th>
            <th>House / Team</th>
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
        <span style="font-size:10px;color:#64748B;font-weight:600;">${results.length} Programs</span>
      </div>

      ${programCards}
    </div>
  `;

  await renderHtmlToPdf(html, {
    filename: "Official_Results_Report.pdf",
    orientation: "portrait",
  });
}

/**
 * Participant Chest Number QR Cards PDF (A4 Portrait HTML-to-PDF)
 * Mirrors melad-software's cards-print-grid layout with fest-managment-soft.web.app QR verification
 */
export async function exportChestCardsPdf(
  students,
  teamsMap,
  catsMap,
  settings,
  registrations = [],
  programsMap = new Map(),
) {
  const institute = settings?.instituteName || "Hidayathussibiyan Madrasa";
  const festival = settings?.festivalTitle || "Melad Festival";
  const academicYear = settings?.academicYear || "1448 AH / 2026";

  const progsByStudent = new Map();
  registrations.forEach((reg) => {
    const p = programsMap.get(reg.programId);
    const label = p
      ? `${p.code ? `${p.code} ` : ""}${p.name}`
      : reg.programId;
    (reg.studentIds || []).forEach((sid) => {
      const list = progsByStudent.get(sid) || [];
      if (!list.includes(label)) list.push(label);
      progsByStudent.set(sid, list);
    });
  });

  const cardChunks = await Promise.all(
    students.map(async (s) => {
      const team = teamsMap.get(s.teamId);
      const cat = catsMap.get(s.categoryId);
      const enrolled = progsByStudent.get(s.id) || [];
      const qr = await makeQrSvgMarkup(
        `${FESTIVAL_DOMAIN}/results?q=${encodeURIComponent(s.chestNo || s.name)}`,
        54,
      );
      return `
      <div style="border:1px dashed #CBD5E1;border-radius:10px;padding:10px 12px;background:#FFFFFF;display:flex;flex-direction:column;justify-content:space-between;min-height:185px;page-break-inside:avoid;break-inside:avoid;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;border-bottom:1.5px solid #E2E8F0;padding-bottom:6px;">
          <div>
            <div style="font-size:8.5px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#475569;">${escapeHtml(institute)}</div>
            <div style="font-size:11px;font-weight:800;color:#075985;">${escapeHtml(festival)}</div>
          </div>
          <span style="background:${escapeHtml(team?.color || "#0284C7")};color:#fff;font-family:'IBM Plex Mono',monospace;font-weight:800;font-size:11px;padding:2px 8px;border-radius:5px;">${escapeHtml(s.chestNo)}</span>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin:8px 0;">
          <div style="min-width:0;flex:1;">
            <div style="font-size:13px;font-weight:800;color:#0F172A;word-break:break-word;">${escapeHtml(s.name)}</div>
            <div style="font-size:10px;font-weight:600;color:#334155;margin-top:2px;">${escapeHtml(team?.name || "House")} · ${escapeHtml(cat?.name || "Division")}</div>
            <div style="font-size:9.5px;color:#64748B;margin-top:1px;">${escapeHtml(s.className || s.gender || "")}</div>
            ${
              enrolled.length > 0
                ? `<div style="font-size:8.5px;color:#0369A1;font-weight:700;margin-top:4px;line-height:1.3;">Events: ${escapeHtml(enrolled.slice(0, 6).join(", "))}</div>`
                : ""
            }
          </div>
          ${qr ? `<div style="flex-shrink:0;">${qr}</div>` : ""}
        </div>

        <div style="border-top:1px solid #F1F5F9;padding-top:4px;display:flex;justify-content:space-between;font-size:8.5px;color:#64748B;">
          <span>Participant Pass · ${escapeHtml(academicYear)}</span>
          <span style="font-family:'IBM Plex Mono',monospace;color:#0284C7;">${FESTIVAL_HOST}</span>
        </div>
      </div>`;
    }),
  );
  const cardsHtml = cardChunks.join("");

  const html = `
    <div style="padding: 6px 4px;">
      <div class="pdf-header-banner" style="padding:10px 16px;margin-bottom:12px;">
        <div>
          <p class="pdf-kicker">${escapeHtml(institute)}</p>
          <h1 class="pdf-title" style="font-size:16px;">${escapeHtml(festival)} — Participant Chest Number & Program Cards</h1>
        </div>
        <div class="pdf-domain-chip">
          <div class="pdf-domain-url">${FESTIVAL_HOST}</div>
          <div class="pdf-meta-date">Total Passes: ${students.length}</div>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:10px;">
        ${cardsHtml}
      </div>
    </div>
  `;

  await renderHtmlToPdf(html, {
    filename: "Participant_Chest_Cards.pdf",
    orientation: "portrait",
  });
}

/**
 * Modern Blue Wave & Rosette Badge A4 Landscape Certificate HTML
 * Ported directly from melad-software/pages/certificate-generator.html + css/certificate.css
 */
export async function buildCertificateSheetHtml(certItem, settings, forPdf = false) {
  const institute = settings?.instituteName || "Hidayathussibiyan Madrasa";
  const festival = settings?.festivalTitle || "Melad Festival";
  const academicYear = settings?.academicYear || "1448 AH / 2026";
  const location = settings?.location || "";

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
  );

  const sheetWidth = forPdf ? "1123px" : "100%";
  const sheetHeight = forPdf ? "793px" : "auto";

  return `
    <article style="position:relative;width:${sheetWidth};${forPdf ? `height:${sheetHeight};` : "aspect-ratio:297/210;"}background:#FFFFFF;color:#0F172A;overflow:hidden;display:flex;flex-direction:column;justify-content:space-between;padding:42px 58px 34px 58px;font-family:'Manrope','Plus Jakarta Sans',system-ui,sans-serif;box-sizing:border-box;">
      <!-- Radial Soft Blue Glow -->
      <div style="position:absolute;top:-110px;left:-110px;width:320px;height:320px;border-radius:50%;background:radial-gradient(circle, rgba(219,234,254,0.75) 0%, rgba(255,255,255,0) 70%);pointer-events:none;"></div>

      <!-- Modern Blue Wave SVG Background -->
      <div style="position:absolute;inset:0;pointer-events:none;overflow:hidden;">
        <svg viewBox="0 0 297 210" style="width:100%;height:100%;display:block;" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="trWave1" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#93C5FD" stop-opacity="0.38"/>
              <stop offset="100%" stop-color="#60A5FA" stop-opacity="0.22"/>
            </linearGradient>
            <linearGradient id="trWave2" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#60A5FA" stop-opacity="0.52"/>
              <stop offset="100%" stop-color="#2563EB" stop-opacity="0.32"/>
            </linearGradient>
            <linearGradient id="trWave3" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#2563EB" stop-opacity="0.88"/>
              <stop offset="100%" stop-color="#1D4ED8" stop-opacity="0.96"/>
            </linearGradient>
          </defs>
          <path d="M 165 0 C 205 22, 245 40, 297 48 L 297 0 Z" fill="url(#trWave1)" />
          <path d="M 195 0 C 230 25, 260 45, 297 80 L 297 25 C 270 12, 235 4, 195 0 Z" fill="url(#trWave2)" />
          <path d="M 245 0 C 265 18, 280 32, 297 50 L 297 0 Z" fill="url(#trWave3)" />
          <path d="M 0 135 C 25 155, 50 180, 75 210 L 0 210 Z" fill="#93C5FD" fill-opacity="0.35" />
          <path d="M 0 158 C 18 170, 36 190, 50 210 L 0 210 Z" fill="#2563EB" fill-opacity="0.75" />
          <path d="M 0 182 C 10 190, 18 200, 28 210 L 0 210 Z" fill="#1D4ED8" />
        </svg>
      </div>

      <!-- Scalloped Rosette Award Badge -->
      <div style="position:absolute;top:115px;right:110px;z-index:10;width:118px;height:142px;">
        <svg viewBox="0 0 100 125" style="width:100%;height:100%;filter:drop-shadow(0 4px 10px rgba(0,0,0,0.14));">
          <path d="M 32 60 L 22 115 L 35 105 L 48 115 L 44 60 Z" fill="${badgeRibbonColor}" />
          <path d="M 56 60 L 52 115 L 65 105 L 78 115 L 68 60 Z" fill="${badgeRibbonColor}" />
          <path d="M50 7 C53 7 55 9 58 10 C61 11 64 10 67 12 C70 14 71 16 74 19 C77 22 79 23 81 26 C83 29 82 32 84 35 C86 38 88 40 88 43 C88 46 86 49 85 52 C84 55 85 58 83 61 C81 64 78 66 76 68 C74 70 73 73 70 75 C67 77 64 77 61 78 C58 79 56 81 53 82 C50 83 47 83 44 82 C41 81 39 79 36 78 C33 77 30 77 27 75 C24 73 23 70 21 68 C19 66 16 64 14 61 C12 58 13 55 12 52 C11 49 9 46 9 43 C9 40 11 38 13 35 C15 32 14 29 16 26 C18 23 20 22 23 19 C26 16 27 14 30 12 C33 10 36 11 39 10 C42 9 44 7 47 7 Z" fill="${badgeMainColor}"/>
          <circle cx="50" cy="45" r="30" fill="#FFFFFF"/>
          <circle cx="50" cy="45" r="27" fill="none" stroke="${badgeMainColor}" stroke-width="1.2"/>
          <circle cx="50" cy="45" r="24.5" fill="none" stroke="${badgeMainColor}" stroke-width="0.8" stroke-dasharray="1.5, 1.2"/>
          <g fill="${badgeMainColor}">
            <polygon points="41,29 42,32 45,32 43,34 44,37 41,35 38,37 39,34 37,32 40,32" transform="scale(0.7) translate(18, 12)"/>
            <polygon points="50,26 51.5,29.5 55,29.5 52.2,31.7 53.3,35 50,33 46.7,35 47.8,31.7 45,29.5 48.5,29.5" transform="scale(0.85) translate(8.8, 4.5)"/>
            <polygon points="59,29 60,32 63,32 61,34 62,37 59,35 56,37 57,34 55,32 58,32" transform="scale(0.7) translate(25.5, 12)"/>
          </g>
          <text x="50" y="44" font-family="'Plus Jakarta Sans',sans-serif" font-size="7.5" font-weight="900" fill="${badgeMainColor}" text-anchor="middle">${escapeHtml(badgeTop)}</text>
          <text x="50" y="52" font-family="'Plus Jakarta Sans',sans-serif" font-size="7" font-weight="900" fill="${badgeMainColor}" text-anchor="middle">${escapeHtml(badgeBottom)}</text>
          <g fill="${badgeMainColor}">
            <polygon points="41,58 42,60.5 44.5,60.5 42.5,62 43.5,64.5 41,63 38.5,64.5 39.5,62 37.5,60.5 40,60.5" transform="scale(0.7) translate(18, 17)"/>
            <polygon points="50,58 51.5,61 54.5,61 52,63 53,66 50,64.5 47,66 48,63 45.5,61 48.5,61" transform="scale(0.75) translate(16.5, 14.5)"/>
            <polygon points="59,58 60,60.5 62.5,60.5 60.5,62 61.5,64.5 59,63 56.5,64.5 57.5,62 55.5,60.5 58,60.5" transform="scale(0.7) translate(25.5, 17)"/>
          </g>
        </svg>
      </div>

      <!-- Content Core -->
      <div style="position:relative;z-index:5;">
        <!-- Institution Branding -->
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:24px;">
          <div style="width:40px;height:40px;border-radius:10px;background:#EFF6FF;border:1px solid #BFDBFE;display:flex;align-items:center;justify-content:center;color:#1D4ED8;font-weight:900;font-size:16px;">
            HM
          </div>
          <div>
            <p style="margin:0;font-size:14px;font-weight:800;letter-spacing:0.05em;text-transform:uppercase;color:#0F172A;">${escapeHtml(institute)}</p>
            <p style="margin:2px 0 0 0;font-size:10px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#64748B;">${escapeHtml(festival)} · ${escapeHtml(academicYear)}${location ? ` · ${escapeHtml(location)}` : ""}</p>
          </div>
        </div>

        <!-- Main Title -->
        <div style="margin-bottom:14px;">
          <span style="display:block;font-size:50px;font-weight:800;line-height:1;color:#1D4ED8;letter-spacing:-0.02em;">Certificate</span>
          <span style="display:block;margin-top:8px;font-size:14px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:#0F172A;">OF ACHIEVEMENT</span>
          <span style="display:block;margin-top:6px;font-size:10.5px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#64748B;">THIS CERTIFICATE IS PROUDLY PRESENTED TO</span>
        </div>

        <!-- Recipient Name -->
        <div style="margin:8px 0 14px 0;max-width:650px;">
          <div style="font-size:${nameFontMm};font-weight:800;line-height:1.12;color:#1D4ED8;word-break:break-word;">${escapeHtml(name)}</div>
          <div style="margin-top:4px;font-size:12px;font-weight:700;color:#334155;">
            ${escapeHtml(certItem?.teamName || "House")}${certItem?.chestNo ? ` · Chest No. ${escapeHtml(certItem.chestNo)}` : ""}
          </div>
        </div>

        <!-- Description -->
        <div style="max-width:580px;">
          <p style="margin:0 0 6px 0;font-size:13.5px;font-weight:800;color:#0F172A;">
            For Excellence in ${escapeHtml(certItem?.programName || "Festival Competition")}
          </p>
          <p style="margin:0;font-size:11.5px;line-height:1.65;color:#475569;">
            In recognition of outstanding performance and merit in <strong>${escapeHtml(certItem?.programName || "")}</strong>
            (${escapeHtml(certItem?.categoryName || "General")}), ${achievementPhrase} during the ${escapeHtml(festival)} organized by ${escapeHtml(institute)}.
          </p>
        </div>
      </div>

      <!-- Bottom Row: Date + QR Verification + Signatures -->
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
            <div style="font-size:9.5px;font-weight:800;letter-spacing:0.08em;color:#475569;text-transform:uppercase;">PRINCIPAL / HEAD USTAD</div>
          </div>
        </div>
      </div>
    </article>
  `;
}

/**
 * Single A4 Landscape Certificate PDF Download
 */
export async function exportCertificatePdf(certItem, settings) {
  const html = await buildCertificateSheetHtml(certItem, settings, true);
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

/**
 * Bulk Multi-Page A4 Landscape Certificates PDF Download
 */
export async function exportBatchCertificatesPdf(entries, settings) {
  if (!entries || entries.length === 0) return;
  const pageChunks = await Promise.all(
    entries.map(async (entry, idx) => {
      const sheet = await buildCertificateSheetHtml(entry, settings, true);
      const isLast = idx === entries.length - 1;
      return `<div class="${isLast ? "" : "page-break-after"}">${sheet}</div>`;
    }),
  );
  const pagesHtml = pageChunks.join("");

  await renderHtmlToPdf(pagesHtml, {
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
 * Stage Manager / Green-Room Call Sheet PDF (A4 Portrait HTML-to-PDF)
 */
export async function exportProgramCallSheetPdf(
  program,
  registrations,
  teamsMap,
  settings,
) {
  const institute = settings?.instituteName || "Hidayathussibiyan Madrasa";
  const festival = settings?.festivalTitle || "Melad Festival";
  const academicYear = settings?.academicYear || "1448 AH / 2026";
  const qrMarkup = await makeQrSvgMarkup(
    `${FESTIVAL_DOMAIN}/results?q=${encodeURIComponent(program?.code || program?.name || "")}`,
    52,
  );

  const rowsHtml =
    registrations.length === 0
      ? `<tr><td colspan="6" style="text-align:center;padding:18px;color:#64748B;">No participants registered for this event yet.</td></tr>`
      : registrations
          .map((reg, idx) => {
            const team = teamsMap?.get(reg.teamId);
            return `
          <tr>
            <td style="font-weight:700;width:28px;">${idx + 1}</td>
            <td style="font-family:'IBM Plex Mono',monospace;font-weight:800;font-size:12px;color:#B45309;width:70px;">${escapeHtml(reg.codeLetter || `C-${idx + 1}`)}</td>
            <td style="font-family:'IBM Plex Mono',monospace;font-weight:700;width:85px;">${escapeHtml((reg.chestNumbers || []).join(", ") || "—")}</td>
            <td style="font-weight:700;color:#0F172A;">${escapeHtml(reg.entryLabel || (reg.studentNames || []).join(", "))}</td>
            <td style="font-weight:600;color:#334155;">${escapeHtml(team?.name || reg.teamId || "House")}</td>
            <td style="width:95px;border-left:1px solid #CBD5E1;text-align:center;color:#94A3B8;font-size:10px;">[   ] Present</td>
          </tr>`;
          })
          .join("");

  const html = `
    <div style="padding: 8px 4px;">
      <div class="pdf-header-banner">
        <div>
          <p class="pdf-kicker">${escapeHtml(institute)} · ${escapeHtml(academicYear)}</p>
          <h1 class="pdf-title">${escapeHtml(festival)} — Stage Call Sheet</h1>
          <p class="pdf-subtitle">Green Room & Stage Attendance Register · ${FESTIVAL_HOST}</p>
        </div>
        <div style="display:flex;align-items:center;gap:10px;">
          <div class="pdf-domain-chip">
            <div class="pdf-domain-url">${FESTIVAL_HOST}</div>
            <div class="pdf-meta-date">Program: ${escapeHtml(program?.code || "—")}</div>
          </div>
          ${qrMarkup ? `<div style="background:#fff;padding:3px;border-radius:6px;border:1px solid #BAE6FD;">${qrMarkup}</div>` : ""}
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:14px;">
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">Program</div><div style="font-weight:800;font-size:12px;margin-top:2px;">${escapeHtml(program?.name || "")}</div></div>
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">Category</div><div style="font-weight:800;font-size:12px;margin-top:2px;">${escapeHtml(program?.categoryName || "General")}</div></div>
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">Stage</div><div style="font-weight:800;font-size:12px;margin-top:2px;">${escapeHtml(program?.stageName || "Main Stage")}</div></div>
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">Registered</div><div style="font-weight:800;font-size:12px;margin-top:2px;">${registrations.length} Entries</div></div>
      </div>

      <table class="pdf-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Code</th>
            <th>Chest No</th>
            <th>Participant / Team Entry</th>
            <th>House / Team</th>
            <th>Attendance</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;

  await renderHtmlToPdf(html, {
    filename: `Stage_Call_Sheet_${(program?.code || "Event").replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`,
    orientation: "portrait",
  });
}

/**
 * Category-Wise Team Standings & Individual Top Scorers Report (A4 Portrait HTML-to-PDF)
 */
export async function exportCategoryAndScorersPdf(
  categories,
  teams,
  results,
  topScorers,
  settings,
) {
  const institute = settings?.instituteName || "Hidayathussibiyan Madrasa";
  const festival = settings?.festivalTitle || "Melad Festival";
  const academicYear = settings?.academicYear || "1448 AH / 2026";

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
            <div><strong style="margin-right:8px;color:#0369A1;">#${i + 1}</strong> ${escapeHtml(t.name)} <span style="color:#64748B;font-size:10px;">(${escapeHtml(t.code)})</span></div>
            <div style="font-weight:800;color:#075985;">${t.points} pts</div>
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

  const scorerRows = (topScorers || [])
    .slice(0, 20)
    .map(
      (s, i) => `
      <tr>
        <td style="font-weight:800;">#${i + 1}</td>
        <td style="font-weight:700;">${escapeHtml(s.name)}</td>
        <td style="font-family:'IBM Plex Mono',monospace;">${escapeHtml(s.chestNo)}</td>
        <td>${escapeHtml(s.teamName)}</td>
        <td>${escapeHtml(s.categoryName || "—")}</td>
        <td style="text-align:right;font-weight:700;">${s.firsts || 0}</td>
        <td style="text-align:right;font-weight:800;color:#075985;">${s.totalPoints}</td>
      </tr>`,
    )
    .join("");

  const html = `
    <div style="padding: 8px 4px;">
      <div class="pdf-header-banner">
        <div>
          <p class="pdf-kicker">${escapeHtml(institute)} · ${escapeHtml(academicYear)}</p>
          <h1 class="pdf-title">${escapeHtml(festival)} — Category & Top Scorers Report</h1>
          <p class="pdf-subtitle">Division-wise team points and individual champions · ${FESTIVAL_DOMAIN}</p>
        </div>
        <div class="pdf-domain-chip">
          <div class="pdf-domain-url">${FESTIVAL_HOST}</div>
          <div class="pdf-meta-date">${categories.length} Categories</div>
        </div>
      </div>

      <div class="pdf-section-title"><span>Category-Wise House Standings</span></div>
      ${categoryCardsHtml || `<p style="color:#64748B;">No categories configured yet.</p>`}

      <div class="pdf-section-title" style="margin-top:18px;"><span>Top Individual Scorers (Champions)</span></div>
      <table class="pdf-table">
        <thead>
          <tr>
            <th>Rank</th>
            <th>Student</th>
            <th>Chest No</th>
            <th>Team</th>
            <th>Category</th>
            <th style="text-align:right;">1st Places</th>
            <th style="text-align:right;">Total Pts</th>
          </tr>
        </thead>
        <tbody>${scorerRows || `<tr><td colspan="7" style="text-align:center;color:#64748B;">No individual scorers published yet.</td></tr>`}</tbody>
      </table>
    </div>
  `;

  await renderHtmlToPdf(html, {
    filename: "Category_Standings_and_Top_Scorers.pdf",
    orientation: "portrait",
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
 * 1. Green Room Sign Sheet PDF (Melad-Software "Green Room Sign")
 */
export async function exportGreenRoomSignSheetPdf(
  programs,
  registrations,
  teamsMap,
  settings,
) {
  const institute = settings?.instituteName || "Hidayathussibiyan Madrasa";
  const festival = settings?.festivalTitle || "Melad Festival";
  const academicYear = settings?.academicYear || "1448 AH / 2026";
  const list = Array.isArray(programs) ? programs : [programs];

  const blocksHtml = list
    .map((prog, pIdx) => {
      const regs = registrations.filter((r) => r.programId === prog.id);
      const rows =
        regs.length === 0
          ? `<tr><td colspan="6" style="text-align:center;color:#64748B;padding:12px;">No registered entries for this program.</td></tr>`
          : regs
              .map((reg, idx) => {
                const team = teamsMap?.get(reg.teamId);
                return `
                  <tr>
                    <td style="font-weight:700;width:28px;">${idx + 1}</td>
                    <td style="font-family:'IBM Plex Mono',monospace;font-weight:800;color:#B45309;width:62px;">${escapeHtml(reg.codeLetter || `C-${idx + 1}`)}</td>
                    <td style="font-family:'IBM Plex Mono',monospace;font-weight:700;width:82px;">${escapeHtml((reg.chestNumbers || []).join(", ") || "—")}</td>
                    <td style="font-weight:700;">${escapeHtml(reg.entryLabel || (reg.studentNames || []).join(", "))}</td>
                    <td>${escapeHtml(team?.name || reg.teamId || "House")}</td>
                    <td style="width:120px;border-left:1px solid #CBD5E1;height:28px;"></td>
                  </tr>`;
              })
              .join("");

      return `
        <div class="${pIdx < list.length - 1 ? "page-break-after" : ""}" style="padding: 8px 4px;">
          <div class="pdf-header-banner" style="margin-bottom:12px;">
            <div>
              <p class="pdf-kicker">${escapeHtml(institute)} · ${escapeHtml(academicYear)}</p>
              <h1 class="pdf-title" style="font-size:18px;">Green Room Reporting & Sign Sheet</h1>
              <p class="pdf-subtitle">${escapeHtml(festival)} · ${escapeHtml(prog.code || "")} ${escapeHtml(prog.name)} · ${escapeHtml(prog.categoryName || "General")} (${escapeHtml(prog.stageZone || "Stage")})</p>
            </div>
            <div class="pdf-domain-chip">
              <div class="pdf-domain-url">${FESTIVAL_HOST}</div>
              <div class="pdf-meta-date">Venue: ${escapeHtml(prog.stageName || "Main Stage")}</div>
            </div>
          </div>

          <table class="pdf-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Code</th>
                <th>Chest No</th>
                <th>Participant / Entry</th>
                <th>Team / House</th>
                <th>Participant Sign</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>

          <div style="margin-top:20px;display:flex;justify-content:space-between;font-size:10px;color:#475569;font-weight:700;">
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
  });
}

/**
 * 2. 2x2 Judge Valuation Grid Sheet PDF (Melad-Software "Valuation Sheet" 4-up)
 */
export async function exportValuationGridPdf(programs, registrations, settings) {
  const institute = settings?.instituteName || "Hidayathussibiyan Madrasa";
  const festival = settings?.festivalTitle || "Melad Festival";

  const cards = programs.map((prog) => {
    const regs = registrations.filter((r) => r.programId === prog.id);
    const rows =
      regs.length === 0
        ? `<tr><td colspan="4" style="text-align:center;color:#64748B;padding:10px;">No entries</td></tr>`
        : regs
            .map(
              (r, i) => `
          <tr>
            <td style="font-family:'IBM Plex Mono',monospace;font-weight:800;color:#B45309;">${escapeHtml(r.codeLetter || `C-${i + 1}`)}</td>
            <td style="font-family:'IBM Plex Mono',monospace;">${escapeHtml((r.chestNumbers || []).join(", ") || "—")}</td>
            <td style="border-left:1px solid #CBD5E1;width:58px;height:22px;"></td>
            <td style="border-left:1px solid #CBD5E1;width:48px;"></td>
          </tr>`,
            )
            .join("");

    return `
      <div style="border:1px solid #94A3B8;border-radius:10px;padding:10px;background:#fff;display:flex;flex-direction:column;justify-content:space-between;min-height:330px;page-break-inside:avoid;break-inside:avoid;">
        <div>
          <div style="border-bottom:1.5px solid #0284C7;padding-bottom:6px;margin-bottom:8px;">
            <div style="font-size:9px;font-weight:800;color:#0284C7;text-transform:uppercase;">${escapeHtml(institute)} · ${escapeHtml(festival)}</div>
            <div style="font-size:13px;font-weight:800;color:#0C2642;">${escapeHtml(prog.code || "")} · ${escapeHtml(prog.name)}</div>
            <div style="font-size:9.5px;color:#475569;">${escapeHtml(prog.categoryName || "General")} · ${escapeHtml(prog.stageZone || "Stage")} · ${escapeHtml(prog.gender || "Mixed")}</div>
          </div>
          <table class="pdf-table" style="font-size:10px;margin-bottom:8px;">
            <thead>
              <tr>
                <th>Code</th>
                <th>Chest</th>
                <th>Marks / 100</th>
                <th>Grade</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:9px;font-weight:700;color:#475569;border-top:1px solid #E2E8F0;padding-top:8px;">
          <span>Judge Signature: ________________</span>
          <span>Date: __________</span>
        </div>
      </div>`;
  });

  const pages = [];
  for (let i = 0; i < cards.length; i += 4) {
    const slice = cards.slice(i, i + 4);
    pages.push(`
      <div class="${i + 4 < cards.length ? "page-break-after" : ""}" style="display:grid;grid-template-columns:repeat(2,1fr);gap:12px;padding:6px;">
        ${slice.join("")}
      </div>
    `);
  }

  await renderHtmlToPdf(pages.join("") || "<p>No programs found.</p>", {
    filename: "Valuation_Sheets_Grid.pdf",
    orientation: "portrait",
    margin: 6,
  });
}

/**
 * 3. Batch Stage Call List PDF (Melad-Software "Call List" with large Chest Badges)
 */
export async function exportBatchCallListPdf(
  programs,
  registrations,
  teamsMap,
  settings,
) {
  const institute = settings?.instituteName || "Hidayathussibiyan Madrasa";
  const festival = settings?.festivalTitle || "Melad Festival";
  const academicYear = settings?.academicYear || "1448 AH / 2026";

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
              <td style="font-family:'IBM Plex Mono',monospace;font-weight:900;font-size:13px;color:#0369A1;width:95px;">${escapeHtml((reg.chestNumbers || []).join(", ") || "—")}</td>
              <td style="font-weight:700;">${escapeHtml(reg.entryLabel || (reg.studentNames || []).join(", "))}</td>
              <td>${escapeHtml(team?.name || reg.teamId || "House")}</td>
              <td style="font-family:'IBM Plex Mono',monospace;font-weight:700;width:54px;">${escapeHtml(reg.codeLetter || "")}</td>
              <td style="width:74px;text-align:center;color:#64748B;">[  ] Call</td>
            </tr>`;
        })
        .join("");
      return `
        <div class="pdf-prog-card" style="margin-bottom:14px;">
          <div class="pdf-prog-head">
            <div>
              <span class="pdf-prog-name">${escapeHtml(prog.code || "")} · ${escapeHtml(prog.name)}</span>
              <span style="font-size:10px;color:#64748B;margin-left:8px;">(${escapeHtml(prog.stageName || "Stage TBA")})</span>
            </div>
            <span class="pdf-prog-meta">${escapeHtml(prog.categoryName || "General")} · ${regs.length} Entries</span>
          </div>
          <table class="pdf-table" style="margin-bottom:0;">
            <thead>
              <tr>
                <th>#</th>
                <th>Chest No</th>
                <th>Participant / Entry</th>
                <th>Team</th>
                <th>Code</th>
                <th>Stage</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>`;
    })
    .filter(Boolean)
    .join("");

  const html = `
    <div style="padding:8px 4px;">
      <div class="pdf-header-banner">
        <div>
          <p class="pdf-kicker">${escapeHtml(institute)} · ${escapeHtml(academicYear)}</p>
          <h1 class="pdf-title">${escapeHtml(festival)} — Master Stage Call List</h1>
          <p class="pdf-subtitle">Announcer & Stage Coordinator Call Register · ${FESTIVAL_HOST}</p>
        </div>
        <div class="pdf-domain-chip">
          <div class="pdf-domain-url">${FESTIVAL_HOST}</div>
          <div class="pdf-meta-date">${programs.length} Programs</div>
        </div>
      </div>
      ${sectionsHtml || `<p style="text-align:center;color:#64748B;padding:24px;">No registered program entries found.</p>`}
    </div>`;

  await renderHtmlToPdf(html, {
    filename: "Master_Stage_Call_List.pdf",
    orientation: "portrait",
  });
}

/**
 * 4. Chest Number Roster List PDF (Melad-Software "Chest Number List — Class-wise / Category-wise")
 */
export async function exportChestNumberRosterPdf(
  students,
  teamsMap,
  catsMap,
  settings,
  groupBy = "category",
) {
  const institute = settings?.instituteName || "Hidayathussibiyan Madrasa";
  const festival = settings?.festivalTitle || "Melad Festival";
  const academicYear = settings?.academicYear || "1448 AH / 2026";

  const compareClass = (classA = "", classB = "") => {
    const a = String(classA || "").trim();
    const b = String(classB || "").trim();
    if (!a && !b) return 0;
    if (!a) return 1;
    if (!b) return -1;
    const isPre = (v) => /\b(kg|lkg|ukg|nursery|pre|zero)\b/i.test(v);
    const pa = isPre(a) ? 0 : 1;
    const pb = isPre(b) ? 0 : 1;
    if (pa !== pb) return pa - pb;
    return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
  };

  const zoneRank = (zt) => {
    if (zt === "Zero Ground Zone") return 0;
    if (zt === "General") return 2;
    return 1;
  };

  const groups = new Map();
  students.forEach((s) => {
    const cat = catsMap?.get(s.categoryId);
    const key =
      groupBy === "class"
        ? s.className || "Unassigned Class"
        : cat?.name || "General Division";
    const entry = groups.get(key) || { label: key, cat, list: [] };
    entry.list.push(s);
    groups.set(key, entry);
  });

  const orderedEntries = Array.from(groups.values()).sort((a, b) => {
    if (groupBy === "class") {
      return compareClass(a.label, b.label);
    }
    const zr = zoneRank(a.cat?.zoneType) - zoneRank(b.cat?.zoneType);
    if (zr !== 0) return zr;
    const so = (a.cat?.sortOrder ?? 999) - (b.cat?.sortOrder ?? 999);
    if (so !== 0) return so;
    return a.label.localeCompare(b.label);
  });

  const sections = orderedEntries
    .map(({ label: groupLabel, list }) => {
      const sorted = [...list].sort((a, b) => {
        if (groupBy !== "class") {
          const cld = compareClass(a.className, b.className);
          if (cld !== 0) return cld;
        }
        return String(a.chestNo || "").localeCompare(
          String(b.chestNo || ""),
          undefined,
          { numeric: true },
        );
      });
      const rows = sorted
        .map((s, idx) => {
          const team = teamsMap?.get(s.teamId);
          const cat = catsMap?.get(s.categoryId);
          return `
            <tr>
              <td style="width:32px;font-weight:700;">${idx + 1}</td>
              <td style="font-family:'IBM Plex Mono',monospace;font-weight:800;color:#0369A1;width:85px;">${escapeHtml(s.chestNo)}</td>
              <td style="font-weight:700;">${escapeHtml(s.name)}</td>
              <td>${escapeHtml(s.gender || "Boys")}</td>
              <td>${escapeHtml(groupBy === "class" ? cat?.name || "" : s.className || "—")}</td>
              <td>${escapeHtml(team?.name || "House")}</td>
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
              <tr>
                <th>#</th>
                <th>Chest No</th>
                <th>Participant Name</th>
                <th>Gender</th>
                <th>${groupBy === "class" ? "Category" : "Class"}</th>
                <th>House / Team</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>`;
    })
    .join("");

  const html = `
    <div style="padding:8px 4px;">
      <div class="pdf-header-banner">
        <div>
          <p class="pdf-kicker">${escapeHtml(institute)} · ${escapeHtml(academicYear)}</p>
          <h1 class="pdf-title">${escapeHtml(festival)} — Chest Number List (${groupBy === "class" ? "Class-wise" : "Category-wise"})</h1>
          <p class="pdf-subtitle">Official participant chest number directory · ${FESTIVAL_HOST}</p>
        </div>
        <div class="pdf-domain-chip">
          <div class="pdf-domain-url">${FESTIVAL_HOST}</div>
          <div class="pdf-meta-date">Total Students: ${students.length}</div>
        </div>
      </div>
      ${sections || `<p style="text-align:center;color:#64748B;">No students found.</p>`}
    </div>`;

  await renderHtmlToPdf(html, {
    filename: `Chest_Number_List_${groupBy}.pdf`,
    orientation: "portrait",
  });
}

/**
 * 5. Program Participation Register PDF (Melad-Software "Program Participation Register — Program-wise")
 */
export async function exportProgramParticipationRegisterPdf(
  programs,
  registrations,
  teamsMap,
  catsMap,
  settings,
) {
  const institute = settings?.instituteName || "Hidayathussibiyan Madrasa";
  const festival = settings?.festivalTitle || "Melad Festival";
  const academicYear = settings?.academicYear || "1448 AH / 2026";

  const cards = programs
    .map((prog) => {
      const regs = registrations.filter((r) => r.programId === prog.id);
      const cat = catsMap?.get(prog.categoryId);
      const rows =
        regs.length === 0
          ? `<tr><td colspan="5" style="text-align:center;color:#64748B;">No entries registered yet.</td></tr>`
          : regs
              .map((r, idx) => {
                const team = teamsMap?.get(r.teamId);
                return `
                  <tr>
                    <td style="width:28px;font-weight:700;">${idx + 1}</td>
                    <td style="font-family:'IBM Plex Mono',monospace;font-weight:700;color:#0369A1;">${escapeHtml((r.chestNumbers || []).join(", ") || "—")}</td>
                    <td style="font-weight:700;">${escapeHtml(r.entryLabel || (r.studentNames || []).join(", "))}</td>
                    <td>${escapeHtml(team?.name || "House")}</td>
                    <td style="font-family:'IBM Plex Mono',monospace;">${escapeHtml(r.codeLetter || "")}</td>
                  </tr>`;
              })
              .join("");

      return `
        <div class="pdf-prog-card">
          <div class="pdf-prog-head">
            <span class="pdf-prog-name">${escapeHtml(prog.code || "")} · ${escapeHtml(prog.name)}</span>
            <span class="pdf-prog-meta">${escapeHtml(cat?.name || prog.categoryName || "General")} · ${escapeHtml(prog.stageZone || "Stage")} · ${regs.length} Entries</span>
          </div>
          <table class="pdf-table" style="margin-bottom:0;">
            <thead>
              <tr>
                <th>#</th>
                <th>Chest No</th>
                <th>Participant(s)</th>
                <th>House / Team</th>
                <th>Code</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>`;
    })
    .join("");

  const html = `
    <div style="padding:8px 4px;">
      <div class="pdf-header-banner">
        <div>
          <p class="pdf-kicker">${escapeHtml(institute)} · ${escapeHtml(academicYear)}</p>
          <h1 class="pdf-title">${escapeHtml(festival)} — Program Participation Register</h1>
          <p class="pdf-subtitle">Program-wise verified participant list · ${FESTIVAL_HOST}</p>
        </div>
        <div class="pdf-domain-chip">
          <div class="pdf-domain-url">${FESTIVAL_HOST}</div>
          <div class="pdf-meta-date">${programs.length} Programs</div>
        </div>
      </div>
      ${cards || `<p style="text-align:center;color:#64748B;">No programs configured.</p>`}
    </div>`;

  await renderHtmlToPdf(html, {
    filename: "Program_Participation_Register.pdf",
    orientation: "portrait",
  });
}

/**
 * 6. Student-Wise Participation Summary PDF (Melad-Software "Student Summary")
 */
export async function exportStudentParticipationSummaryPdf(
  students,
  registrations,
  programsMap,
  teamsMap,
  catsMap,
  settings,
) {
  const institute = settings?.instituteName || "Hidayathussibiyan Madrasa";
  const festival = settings?.festivalTitle || "Melad Festival";
  const academicYear = settings?.academicYear || "1448 AH / 2026";

  const progsByStudent = new Map();
  registrations.forEach((reg) => {
    const p = programsMap.get(reg.programId);
    const label = p
      ? `${p.code ? `${p.code} ` : ""}${p.name}`
      : reg.programId;
    (reg.studentIds || []).forEach((sid) => {
      const list = progsByStudent.get(sid) || [];
      if (!list.includes(label)) list.push(label);
      progsByStudent.set(sid, list);
    });
  });

  const rows = students
    .map((s, idx) => {
      const team = teamsMap?.get(s.teamId);
      const cat = catsMap?.get(s.categoryId);
      const evts = progsByStudent.get(s.id) || [];
      return `
        <tr>
          <td style="width:28px;font-weight:700;">${idx + 1}</td>
          <td style="font-family:'IBM Plex Mono',monospace;font-weight:800;color:#0369A1;">${escapeHtml(s.chestNo)}</td>
          <td style="font-weight:700;">${escapeHtml(s.name)}</td>
          <td>${escapeHtml(s.gender || "Boys")}</td>
          <td>${escapeHtml(cat?.name || "—")}</td>
          <td>${escapeHtml(team?.name || "House")}</td>
          <td style="font-size:10px;color:${evts.length ? "#0F172A" : "#94A3B8"};">${evts.length ? escapeHtml(evts.join(", ")) : "No events assigned"}</td>
        </tr>`;
    })
    .join("");

  const html = `
    <div style="padding:8px 4px;">
      <div class="pdf-header-banner">
        <div>
          <p class="pdf-kicker">${escapeHtml(institute)} · ${escapeHtml(academicYear)}</p>
          <h1 class="pdf-title">${escapeHtml(festival)} — Student Participation Summary</h1>
          <p class="pdf-subtitle">Individual competitor registration ledger · ${FESTIVAL_HOST}</p>
        </div>
        <div class="pdf-domain-chip">
          <div class="pdf-domain-url">${FESTIVAL_HOST}</div>
          <div class="pdf-meta-date">${students.length} Students</div>
        </div>
      </div>
      <table class="pdf-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Chest No</th>
            <th>Student Name</th>
            <th>Gender</th>
            <th>Category</th>
            <th>House</th>
            <th>Registered Programs</th>
          </tr>
        </thead>
        <tbody>${rows || `<tr><td colspan="7" style="text-align:center;color:#64748B;">No students registered.</td></tr>`}</tbody>
      </table>
    </div>`;

  await renderHtmlToPdf(html, {
    filename: "Student_Participation_Summary.pdf",
    orientation: "portrait",
  });
}

/**
 * 7. Team-Wise Results & Prize Breakdown PDF (Melad-Software "Team Wise Results")
 */
export async function exportTeamWiseResultsPdf(
  teams,
  results,
  leaderboard,
  settings,
) {
  const institute = settings?.instituteName || "Hidayathussibiyan Madrasa";
  const festival = settings?.festivalTitle || "Melad Festival";
  const academicYear = settings?.academicYear || "1448 AH / 2026";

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
          ? `<tr><td colspan="5" style="text-align:center;color:#64748B;">No published placements yet.</td></tr>`
          : wins
              .map(
                (w) => `
              <tr>
                <td style="font-weight:700;">${escapeHtml(w.programCode || "")} ${escapeHtml(w.programName)}</td>
                <td>${escapeHtml(w.categoryName || "General")}</td>
                <td style="font-weight:700;">${escapeHtml(w.participantName)}${w.chestNo ? ` (${escapeHtml(w.chestNo)})` : ""}</td>
                <td style="font-weight:800;color:#0369A1;">${w.rank ? `#${w.rank}` : "—"} ${w.grade && w.grade !== "None" ? `· ${escapeHtml(w.grade)}` : ""}</td>
                <td style="text-align:right;font-weight:800;">${Number(w.points || 0)}</td>
              </tr>`,
              )
              .join("");

      return `
        <div class="pdf-prog-card">
          <div class="pdf-prog-head">
            <span class="pdf-prog-name">#${rankIdx + 1} · ${escapeHtml(team.name)} (${escapeHtml(team.code)})</span>
            <span class="pdf-prog-meta">${team.totalPoints} Pts · ${team.firstCount}×1st · ${team.secondCount}×2nd · ${team.thirdCount}×3rd</span>
          </div>
          <table class="pdf-table" style="margin-bottom:0;">
            <thead>
              <tr>
                <th>Program</th>
                <th>Category</th>
                <th>Participant</th>
                <th>Place / Grade</th>
                <th style="text-align:right;">Pts</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>`;
    })
    .join("");

  const html = `
    <div style="padding:8px 4px;">
      <div class="pdf-header-banner">
        <div>
          <p class="pdf-kicker">${escapeHtml(institute)} · ${escapeHtml(academicYear)}</p>
          <h1 class="pdf-title">${escapeHtml(festival)} — Team-Wise Results & Medal Ledger</h1>
          <p class="pdf-subtitle">House-by-house prize breakdown · ${FESTIVAL_HOST}</p>
        </div>
        <div class="pdf-domain-chip">
          <div class="pdf-domain-url">${FESTIVAL_HOST}</div>
          <div class="pdf-meta-date">${teams.length} Teams</div>
        </div>
      </div>
      ${teamCards || `<p style="text-align:center;color:#64748B;">No teams available.</p>`}
    </div>`;

  await renderHtmlToPdf(html, {
    filename: "Team_Wise_Results_Report.pdf",
    orientation: "portrait",
  });
}

/**
 * 8. Student Prize Distribution Tally PDF (Melad-Software "Student Prize Distribution")
 */
export async function exportStudentPrizeDistributionPdf(
  results,
  teamsMap,
  settings,
) {
  const institute = settings?.instituteName || "Hidayathussibiyan Madrasa";
  const festival = settings?.festivalTitle || "Melad Festival";
  const academicYear = settings?.academicYear || "1448 AH / 2026";

  const map = new Map();
  results.forEach((res) => {
    (res.winners || []).forEach((w) => {
      if (!w.participantName) return;
      const key = `${w.chestNo || ""}_${w.participantName}`;
      const existing = map.get(key) || {
        name: w.participantName,
        chestNo: w.chestNo || "—",
        teamName: w.teamName || teamsMap?.get(w.teamId)?.name || "House",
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
        <td style="font-family:'IBM Plex Mono',monospace;font-weight:700;">${escapeHtml(st.chestNo)}</td>
        <td style="font-weight:700;">${escapeHtml(st.name)}</td>
        <td>${escapeHtml(st.teamName)}</td>
        <td style="font-size:10px;">${escapeHtml(st.items.join(" · "))}</td>
        <td style="text-align:right;font-weight:800;color:#075985;">${st.totalPts}</td>
      </tr>`,
    )
    .join("");

  const html = `
    <div style="padding:8px 4px;">
      <div class="pdf-header-banner">
        <div>
          <p class="pdf-kicker">${escapeHtml(institute)} · ${escapeHtml(academicYear)}</p>
          <h1 class="pdf-title">${escapeHtml(festival)} — Student Prize Distribution</h1>
          <p class="pdf-subtitle">Consolidated student award & points tally · ${FESTIVAL_HOST}</p>
        </div>
        <div class="pdf-domain-chip">
          <div class="pdf-domain-url">${FESTIVAL_HOST}</div>
          <div class="pdf-meta-date">${map.size} Awardees</div>
        </div>
      </div>
      <table class="pdf-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Chest No</th>
            <th>Student Name</th>
            <th>House</th>
            <th>Prizes & Placements</th>
            <th style="text-align:right;">Total Pts</th>
          </tr>
        </thead>
        <tbody>${rows || `<tr><td colspan="6" style="text-align:center;color:#64748B;">No published awards yet.</td></tr>`}</tbody>
      </table>
    </div>`;

  await renderHtmlToPdf(html, {
    filename: "Student_Prize_Distribution.pdf",
    orientation: "portrait",
  });
}

/**
 * 9. Prize Distribution Ceremony Register PDF (Melad-Software "Prize Distribution Register")
 */
export async function exportPrizeDistributionRegisterPdf(results, settings) {
  const institute = settings?.instituteName || "Hidayathussibiyan Madrasa";
  const festival = settings?.festivalTitle || "Melad Festival";
  const academicYear = settings?.academicYear || "1448 AH / 2026";

  const rows = [];
  results.forEach((res) => {
    (res.winners || [])
      .filter((w) => w.rank >= 1 && w.rank <= 3)
      .forEach((w) => {
        rows.push(`
          <tr>
            <td style="width:28px;font-weight:700;">${rows.length + 1}</td>
            <td style="font-weight:700;">${escapeHtml(res.programCode || "")} ${escapeHtml(res.programName)}</td>
            <td>${escapeHtml(res.categoryName || "General")}</td>
            <td style="font-weight:800;color:#B45309;">${w.rank === 1 ? "1st" : w.rank === 2 ? "2nd" : "3rd"}</td>
            <td style="font-family:'IBM Plex Mono',monospace;">${escapeHtml(w.chestNo || "—")}</td>
            <td style="font-weight:700;">${escapeHtml(w.participantName)}</td>
            <td>${escapeHtml(w.teamName)}</td>
            <td style="width:105px;border-left:1px solid #CBD5E1;height:28px;"></td>
          </tr>`);
      });
  });

  const html = `
    <div style="padding:8px 4px;">
      <div class="pdf-header-banner">
        <div>
          <p class="pdf-kicker">${escapeHtml(institute)} · ${escapeHtml(academicYear)}</p>
          <h1 class="pdf-title">${escapeHtml(festival)} — Prize Distribution Ceremony Register</h1>
          <p class="pdf-subtitle">Official trophy & certificate acknowledgement ledger · ${FESTIVAL_HOST}</p>
        </div>
        <div class="pdf-domain-chip">
          <div class="pdf-domain-url">${FESTIVAL_HOST}</div>
          <div class="pdf-meta-date">${rows.length} Trophies / Prizes</div>
        </div>
      </div>
      <table class="pdf-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Program</th>
            <th>Category</th>
            <th>Place</th>
            <th>Chest No</th>
            <th>Winner Name</th>
            <th>House</th>
            <th>Receiver Sign</th>
          </tr>
        </thead>
        <tbody>${rows.join("") || `<tr><td colspan="8" style="text-align:center;color:#64748B;">No 1st/2nd/3rd prizes published yet.</td></tr>`}</tbody>
      </table>
    </div>`;

  await renderHtmlToPdf(html, {
    filename: "Prize_Distribution_Register.pdf",
    orientation: "portrait",
  });
}

/**
 * 10. Participants Without Major Prizes PDF (Melad-Software "Participants Without Major Prizes")
 */
export async function exportParticipantsWithoutMajorPrizesPdf(
  students,
  registrations,
  results,
  teamsMap,
  catsMap,
  settings,
) {
  const institute = settings?.instituteName || "Hidayathussibiyan Madrasa";
  const festival = settings?.festivalTitle || "Melad Festival";
  const academicYear = settings?.academicYear || "1448 AH / 2026";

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
          <td style="font-family:'IBM Plex Mono',monospace;font-weight:700;">${escapeHtml(s.chestNo)}</td>
          <td style="font-weight:700;">${escapeHtml(s.name)}</td>
          <td>${escapeHtml(s.gender || "Boys")}</td>
          <td>${escapeHtml(cat?.name || "—")}</td>
          <td>${escapeHtml(team?.name || "House")}</td>
          <td style="text-align:right;font-weight:700;">${count}</td>
        </tr>`;
    })
    .join("");

  const html = `
    <div style="padding:8px 4px;">
      <div class="pdf-header-banner">
        <div>
          <p class="pdf-kicker">${escapeHtml(institute)} · ${escapeHtml(academicYear)}</p>
          <h1 class="pdf-title">${escapeHtml(festival)} — Participants Without Major Prizes</h1>
          <p class="pdf-subtitle">Consolation & participation certificate eligibility list · ${FESTIVAL_HOST}</p>
        </div>
        <div class="pdf-domain-chip">
          <div class="pdf-domain-url">${FESTIVAL_HOST}</div>
          <div class="pdf-meta-date">${nonWinners.length} Participants</div>
        </div>
      </div>
      <table class="pdf-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Chest No</th>
            <th>Participant Name</th>
            <th>Gender</th>
            <th>Category</th>
            <th>House</th>
            <th style="text-align:right;">Events</th>
          </tr>
        </thead>
        <tbody>${rows || `<tr><td colspan="7" style="text-align:center;color:#64748B;">All registered students received top prizes.</td></tr>`}</tbody>
      </table>
    </div>`;

  await renderHtmlToPdf(html, {
    filename: "Participants_Without_Major_Prizes.pdf",
    orientation: "portrait",
  });
}

/**
 * 11. Finance Income & Expense Ledger PDF (Melad-Software "Finance Report")
 */
export async function exportFinanceLedgerPdf(records, summary, settings) {
  const institute = settings?.instituteName || "Hidayathussibiyan Madrasa";
  const festival = settings?.festivalTitle || "Melad Festival";
  const academicYear = settings?.academicYear || "1448 AH / 2026";

  const rows = records
    .map(
      (r, idx) => `
      <tr>
        <td style="width:28px;font-weight:700;">${idx + 1}</td>
        <td style="font-family:'IBM Plex Mono',monospace;width:90px;">${escapeHtml(r.date || "")}</td>
        <td style="font-weight:800;color:${r.type === "income" ? "#15803D" : "#B91C1C"};text-transform:uppercase;font-size:10px;">${escapeHtml(r.type)}</td>
        <td style="font-weight:700;">${escapeHtml(r.title)}</td>
        <td>${escapeHtml(r.category || "General")}</td>
        <td style="text-align:right;font-family:'IBM Plex Mono',monospace;font-weight:700;">${Number(r.amount || 0).toLocaleString()}</td>
      </tr>`,
    )
    .join("");

  const html = `
    <div style="padding:8px 4px;">
      <div class="pdf-header-banner">
        <div>
          <p class="pdf-kicker">${escapeHtml(institute)} · ${escapeHtml(academicYear)}</p>
          <h1 class="pdf-title">${escapeHtml(festival)} — Official Finance Statement</h1>
          <p class="pdf-subtitle">Income, stage expenses & net balance register · ${FESTIVAL_HOST}</p>
        </div>
        <div class="pdf-domain-chip">
          <div class="pdf-domain-url">${FESTIVAL_HOST}</div>
          <div class="pdf-meta-date">${records.length} Entries</div>
        </div>
      </div>

      <div class="pdf-kpi-grid" style="grid-template-columns:repeat(3,1fr);">
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">Total Income</div><div class="pdf-kpi-val" style="color:#15803D;">${Number(summary?.income || 0).toLocaleString()}</div></div>
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">Total Expenses</div><div class="pdf-kpi-val" style="color:#B91C1C;">${Number(summary?.expense || 0).toLocaleString()}</div></div>
        <div class="pdf-kpi-card"><div class="pdf-kpi-lbl">Net Balance</div><div class="pdf-kpi-val">${Number(summary?.balance || 0).toLocaleString()}</div></div>
      </div>

      <table class="pdf-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Date</th>
            <th>Type</th>
            <th>Description</th>
            <th>Category</th>
            <th style="text-align:right;">Amount</th>
          </tr>
        </thead>
        <tbody>${rows || `<tr><td colspan="6" style="text-align:center;color:#64748B;">No financial transactions recorded yet.</td></tr>`}</tbody>
      </table>
    </div>`;

  await renderHtmlToPdf(html, {
    filename: "Festival_Finance_Statement.pdf",
    orientation: "portrait",
  });
}
