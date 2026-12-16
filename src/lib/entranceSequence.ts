export type EntrancePhase = "assemble" | "tear" | "done";

export const ENTRANCE_TIMING = {
  assembleMs: 3600,
  tearMs: 950,
} as const;

export const ENTRANCE_TOTAL_MS =
  ENTRANCE_TIMING.assembleMs + ENTRANCE_TIMING.tearMs;

/**
 * Crystalline vertical seam points down the center (50%) of the viewport.
 * Coordinates are percentage [x, y] from top (0) to bottom (100).
 */
export const SEAM_FRACTURE_POINTS: ReadonlyArray<readonly [number, number]> = [
  [50, 0],
  [51.4, 9],
  [48.7, 19],
  [51.6, 29],
  [48.9, 39],
  [51.2, 48],
  [48.5, 57],
  [51.5, 67],
  [48.8, 77],
  [51.1, 87],
  [49.1, 94],
  [50, 100],
];

export interface TearClipGeometry {
  leftPolygon: string;
  rightPolygon: string;
  svgPolylinePoints: string;
}

export function buildTearClipPolygons(
  points: ReadonlyArray<readonly [number, number]> = SEAM_FRACTURE_POINTS,
): TearClipGeometry {
  if (points.length < 2) {
    return {
      leftPolygon: "polygon(0% 0%, 50% 0%, 50% 100%, 0% 100%)",
      rightPolygon: "polygon(50% 0%, 100% 0%, 100% 100%, 50% 100%)",
      svgPolylinePoints: "50,0 50,100",
    };
  }

  const forwardSeam = points.map(([x, y]) => `${x}% ${y}%`).join(", ");
  const reverseSeam = [...points]
    .reverse()
    .map(([x, y]) => `${x}% ${y}%`)
    .join(", ");

  return {
    leftPolygon: `polygon(0% 0%, ${forwardSeam}, 0% 100%)`,
    rightPolygon: `polygon(100% 0%, 100% 100%, ${reverseSeam})`,
    svgPolylinePoints: points.map(([x, y]) => `${x},${y}`).join(" "),
  };
}

export function getEntrancePhase(
  elapsedMs: number,
  reducedMotion = false,
): EntrancePhase {
  if (reducedMotion || elapsedMs >= ENTRANCE_TOTAL_MS) {
    return "done";
  }
  if (elapsedMs >= ENTRANCE_TIMING.assembleMs) {
    return "tear";
  }
  return "assemble";
}
