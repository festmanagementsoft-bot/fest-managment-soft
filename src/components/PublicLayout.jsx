import {
  Suspense,
  useLayoutEffect,
  useEffect,
  useRef,
  useState,
} from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import PublicHeader, { PublicFooter } from "./PublicHeader.jsx";
import { useAuth } from "../lib/authContext.jsx";
import {
  getCachedSettings,
  subscribeSettings,
} from "../lib/festivalService.js";
import {
  getSwipeDirection,
  resolveSwipeTarget,
} from "../lib/publicNavigation.ts";

function PublicPageFallback() {
  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 pt-8 pb-16">
      <div className="liquid-glass rounded-2xl p-8 text-center text-xs font-semibold text-[var(--color-ink-soft)]">
        Loading view...
      </div>
    </div>
  );
}

function shouldIgnoreSwipeStart(target) {
  if (!(target instanceof Element)) return false;
  if (
    target.closest(
      "input, select, textarea, button, a, [role='dialog'], [data-no-swipe]",
    )
  ) {
    return true;
  }
  let el = target;
  while (el && el !== document.body) {
    if (el.scrollWidth > el.clientWidth + 4) {
      const style = window.getComputedStyle(el);
      if (style.overflowX === "auto" || style.overflowX === "scroll") {
        return true;
      }
    }
    el = el.parentElement;
  }
  return false;
}

export default function PublicLayout() {
  const { activeFestival } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [settings, setSettings] = useState(() =>
    getCachedSettings(activeFestival),
  );
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const navHistoryRef = useRef({
    prev: location.pathname,
    curr: location.pathname,
  });
  if (navHistoryRef.current.curr !== location.pathname) {
    navHistoryRef.current = {
      prev: navHistoryRef.current.curr,
      curr: location.pathname,
    };
  }
  const transitionDir = getSwipeDirection(
    navHistoryRef.current.prev,
    location.pathname,
  );

  const touchRef = useRef(null);

  useEffect(() => {
    setSettings(getCachedSettings(activeFestival));
    const unsub = subscribeSettings(activeFestival, setSettings, () => {});
    return () => unsub();
  }, [activeFestival]);

  // Reset scroll instantaneously before paint on route change so CSS smooth-scroll never delays reset
  useLayoutEffect(() => {
    document.documentElement.scrollTop = 0;
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [location.pathname]);

  const handleTouchStart = (e) => {
    if (e.touches.length !== 1 || shouldIgnoreSwipeStart(e.target)) {
      touchRef.current = null;
      return;
    }
    const touch = e.touches[0];
    touchRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      startTime: performance.now(),
      lockedHorizontal: false,
      aborted: false,
    };
  };

  const handleTouchMove = (e) => {
    const state = touchRef.current;
    if (!state || state.aborted || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const dx = touch.clientX - state.startX;
    const dy = touch.clientY - state.startY;

    if (!state.lockedHorizontal) {
      if (Math.abs(dy) > 12 && Math.abs(dy) >= Math.abs(dx)) {
        state.aborted = true;
        setIsDragging(false);
        setDragOffsetX(0);
        return;
      }
      if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        state.lockedHorizontal = true;
        setIsDragging(true);
      }
    }

    if (state.lockedHorizontal) {
      const clamped = Math.max(-68, Math.min(68, dx * 0.42));
      setDragOffsetX(clamped);
    }
  };

  const handleTouchEnd = (e) => {
    const state = touchRef.current;
    touchRef.current = null;
    setIsDragging(false);
    setDragOffsetX(0);
    if (!state || state.aborted || e.changedTouches.length === 0) return;

    const touch = e.changedTouches[0];
    const dx = touch.clientX - state.startX;
    const dy = touch.clientY - state.startY;
    const durationMs = performance.now() - state.startTime;

    const resolved = resolveSwipeTarget({
      currentPath: location.pathname,
      deltaX: dx,
      deltaY: dy,
      durationMs,
    });
    if (resolved) {
      navigate(resolved.targetPath);
    }
  };

  const handleTouchCancel = () => {
    touchRef.current = null;
    setIsDragging(false);
    setDragOffsetX(0);
  };

  const enterClass =
    transitionDir > 0
      ? "liquid-page-enter-next"
      : transitionDir < 0
        ? "liquid-page-enter-prev"
        : "liquid-page-enter-fade";

  const dragStyle = isDragging
    ? {
        transform: `translate3d(${dragOffsetX}px, 0, 0)`,
        opacity: Math.max(0.86, 1 - Math.abs(dragOffsetX) / 280),
        transition: "none",
      }
    : undefined;

  return (
    <div
      className="min-h-screen flex flex-col text-[var(--color-ink)] overflow-x-clip"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
    >
      <PublicHeader brandTitle={settings.festivalTitle} />

      <div className="flex-1 flex flex-col" style={dragStyle}>
        <div
          key={location.pathname}
          className={`flex-1 flex flex-col ${enterClass}`}
        >
          <Suspense fallback={<PublicPageFallback />}>
            <Outlet />
          </Suspense>
        </div>
      </div>

      <PublicFooter settings={settings} />
    </div>
  );
}
