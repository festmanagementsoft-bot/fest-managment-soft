/**
 * Pure PDF geometry & pagination safety helpers shared by HTML-to-PDF generators
 * and unit tests so exported A4 sheets never clip right edges, corrupt batch
 * SVG gradients, or overflow 4-up cut quadrants.
 */

export interface CertificateGradientIds {
  wave1: string;
  wave2: string;
  wave3: string;
}

/**
 * Converts mm to CSS pixels at standard 96 DPI (96 / 25.4).
 */
export const PX_PER_MM = 96 / 25.4;

/**
 * Computes the exact inner printable A4 pixel width after subtracting left/right
 * PDF page margins so html2canvas / html2pdf never clips or downscales rows.
 */
export function computeA4PrintableWidthPx(
  orientation: "portrait" | "landscape" = "portrait",
  marginMm = 8,
): number {
  const pageWidthMm = orientation === "landscape" ? 297 : 210;
  const safeMargin = Math.max(0, Math.min(40, Number(marginMm) || 0));
  const printableMm = Math.max(80, pageWidthMm - safeMargin * 2);
  return Math.floor(printableMm * PX_PER_MM);
}

/**
 * Computes the exact inner printable A4 pixel height after subtracting top/bottom
 * margins (useful for fixed 2x2 cut-sheet grids like 4-up judge slips).
 */
export function computeA4PrintableHeightPx(
  orientation: "portrait" | "landscape" = "portrait",
  marginMm = 4,
): number {
  const pageHeightMm = orientation === "landscape" ? 210 : 297;
  const safeMargin = Math.max(0, Math.min(40, Number(marginMm) || 0));
  const printableMm = Math.max(100, pageHeightMm - safeMargin * 2);
  return Math.floor(printableMm * PX_PER_MM);
}

/**
 * Produces deterministic, collision-free SVG linearGradient IDs per certificate sheet
 * so batch multi-page certificate PDFs render crisp wave gradients on every page.
 */
export function makeCertificateGradientIds(
  index = 0,
  seed = "cert",
): CertificateGradientIds {
  const safeSeed =
    String(seed || "cert")
      .replace(/[^a-zA-Z0-9_-]/g, "")
      .slice(0, 24) || "cert";
  const safeIndex = Math.max(0, Math.floor(Number(index) || 0));
  const suffix = `${safeSeed}_${safeIndex}`;
  return {
    wave1: `trWave1_${suffix}`,
    wave2: `trWave2_${suffix}`,
    wave3: `trWave3_${suffix}`,
  };
}

/**
 * Calculates how many participant rows safely fit inside one 4-up (2x2) A4 judge
 * evaluation quadrant without clipping the bottom judge-signature strip.
 */
export function computeSafeSlipMaxRows(
  programTitle = "",
  hasVenueLine = false,
): number {
  const titleLen = String(programTitle || "").trim().length;
  let rows = 10;
  if (titleLen > 28) rows -= 1;
  if (titleLen > 52) rows -= 1;
  if (hasVenueLine) rows -= 1;
  return Math.max(7, rows);
}
