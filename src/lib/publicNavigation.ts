export interface PublicNavRoute {
  to: string;
  label: string;
}

export const PUBLIC_NAV_ROUTES: readonly PublicNavRoute[] = [
  { to: "/", label: "Overview" },
  { to: "/results", label: "Results" },
  { to: "/schedule", label: "Schedule" },
  { to: "/announcements", label: "Notices" },
] as const;

export function getPublicRouteIndex(pathname: string): number {
  const normalized = pathname === "/" ? "/" : pathname.replace(/\/+$/, "");
  return PUBLIC_NAV_ROUTES.findIndex((r) => r.to === normalized);
}

export function getSwipeDirection(prevPath: string, nextPath: string): -1 | 0 | 1 {
  const prevIdx = getPublicRouteIndex(prevPath);
  const nextIdx = getPublicRouteIndex(nextPath);
  if (prevIdx < 0 || nextIdx < 0 || prevIdx === nextIdx) return 0;
  return nextIdx > prevIdx ? 1 : -1;
}

export interface SwipeResolutionInput {
  currentPath: string;
  deltaX: number;
  deltaY: number;
  durationMs: number;
  minDistancePx?: number;
  flickDistancePx?: number;
  flickMaxMs?: number;
}

export function resolveSwipeTarget({
  currentPath,
  deltaX,
  deltaY,
  durationMs,
  minDistancePx = 64,
  flickDistancePx = 32,
  flickMaxMs = 240,
}: SwipeResolutionInput): { targetPath: string; direction: -1 | 1 } | null {
  const idx = getPublicRouteIndex(currentPath);
  if (idx < 0) return null;

  const absX = Math.abs(deltaX);
  const absY = Math.abs(deltaY);
  if (absX <= absY * 1.25) return null;

  const isFlick = absX >= flickDistancePx && durationMs > 0 && durationMs <= flickMaxMs;
  if (absX < minDistancePx && !isFlick) return null;

  // Swiping finger left (deltaX < 0) advances to next page; swiping right goes to previous page
  const step = deltaX < 0 ? 1 : -1;
  const nextIdx = idx + step;
  if (nextIdx < 0 || nextIdx >= PUBLIC_NAV_ROUTES.length) return null;

  return {
    targetPath: PUBLIC_NAV_ROUTES[nextIdx].to,
    direction: step > 0 ? 1 : -1,
  };
}
