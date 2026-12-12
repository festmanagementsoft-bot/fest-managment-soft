import { useSyncExternalStore } from "react";

const STORAGE_KEY = "melad:theme:v2";

function getStoredTheme() {
  if (typeof window === "undefined") return null;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored === "light" || stored === "dark" ? stored : null;
  } catch {
    return null;
  }
}

function applyThemeToDocument(theme) {
  if (typeof document === "undefined") return;
  const isDark = theme === "dark";
  document.documentElement.classList.toggle("dark", isDark);
  document.documentElement.style.colorScheme = isDark ? "dark" : "only light";
  const csMeta = document.querySelector('meta[name="color-scheme"]');
  if (csMeta) {
    csMeta.setAttribute("content", isDark ? "dark" : "only light");
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute("content", isDark ? "#040A15" : "#F4F8FC");
  }
}

let state = {
  theme: getStoredTheme() ?? "light",
};

const listeners = new Set();

function emit() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return state;
}

function getServerSnapshot() {
  return { theme: "light" };
}

export function setTheme(theme) {
  state = { theme };
  applyThemeToDocument(theme);
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {}
  emit();
}

export function toggleTheme() {
  setTheme(state.theme === "dark" ? "light" : "dark");
}

export function initTheme() {
  applyThemeToDocument(state.theme);
}

export function useTheme() {
  const snapshot = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );
  return snapshot.theme;
}
