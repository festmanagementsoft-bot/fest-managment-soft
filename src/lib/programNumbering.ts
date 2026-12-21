export const DEFAULT_PROGRAM_START_NUMBER = 101;
export const MAX_PROGRAM_NUMBER = 99999;

export interface ProgramLike {
  id: string;
  code?: string | number | null;
  name?: string | null;
  createdAt?: { toMillis?: () => number; seconds?: number } | number | null;
}

export interface ProgramNumberUpdate {
  id: string;
  code: string;
}

function getCreatedMillis(item: ProgramLike): number {
  const c = item?.createdAt;
  if (typeof c === "number" && Number.isFinite(c)) return c;
  if (c && typeof c === "object") {
    if (typeof c.toMillis === "function") return c.toMillis();
    if (typeof c.seconds === "number") return c.seconds * 1000;
  }
  return 0;
}

export function extractProgramNumber(value: unknown): number | null {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  if (/^#?\d+$/.test(raw)) {
    const n = Number.parseInt(raw.replace(/^#/, ""), 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  const trailing = raw.match(/(\d+)\s*$/);
  if (!trailing) return null;
  const n = Number.parseInt(trailing[1], 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function normalizeProgramNumberInput(raw: unknown): string {
  const digits = String(raw ?? "").replace(/\D+/g, "");
  if (!digits) return "";
  const n = Number.parseInt(digits, 10);
  if (!Number.isFinite(n) || n < 1) return "";
  return String(Math.min(MAX_PROGRAM_NUMBER, n));
}

export function formatProgramNumber(codeOrProgram: unknown): string {
  const raw =
    codeOrProgram && typeof codeOrProgram === "object"
      ? (codeOrProgram as { code?: unknown; programCode?: unknown }).code ??
        (codeOrProgram as { programCode?: unknown }).programCode
      : codeOrProgram;
  const str = String(raw ?? "").trim();
  if (!str) return "";
  const normalized = normalizeProgramNumberInput(str);
  if (/^#?\d+$/.test(str) && normalized) {
    return `#${normalized}`;
  }
  const extracted = extractProgramNumber(str);
  if (extracted !== null && /^[A-Za-z]{1,4}-?\d+$/.test(str)) {
    return `#${extracted}`;
  }
  return str.startsWith("#") ? str : `#${str}`;
}

export function sortProgramsByNumber<T extends ProgramLike>(
  programs: readonly T[] = [],
): T[] {
  return [...programs].sort((a, b) => {
    const na = extractProgramNumber(a.code);
    const nb = extractProgramNumber(b.code);
    if (na !== null && nb !== null && na !== nb) return na - nb;
    if (na !== null && nb === null) return -1;
    if (na === null && nb !== null) return 1;
    const ta = getCreatedMillis(a);
    const tb = getCreatedMillis(b);
    if (ta !== tb) return ta - tb;
    return String(a.name || "").localeCompare(String(b.name || ""));
  });
}

export function getNextProgramNumber(
  programs: readonly ProgramLike[] = [],
  startAt = DEFAULT_PROGRAM_START_NUMBER,
): string {
  const safeStart = Math.max(
    1,
    Math.min(MAX_PROGRAM_NUMBER, Math.floor(Number(startAt) || DEFAULT_PROGRAM_START_NUMBER)),
  );
  let maxNum = safeStart - 1;
  for (const p of programs) {
    const n = extractProgramNumber(p?.code);
    if (n !== null && n > maxNum) {
      maxNum = n;
    }
  }
  return String(Math.min(MAX_PROGRAM_NUMBER, maxNum + 1));
}

export function buildSequentialProgramNumberUpdates(
  programs: readonly ProgramLike[] = [],
  startAt = DEFAULT_PROGRAM_START_NUMBER,
): ProgramNumberUpdate[] {
  const safeStart = Math.max(
    1,
    Math.min(MAX_PROGRAM_NUMBER, Math.floor(Number(startAt) || DEFAULT_PROGRAM_START_NUMBER)),
  );
  const sorted = sortProgramsByNumber(programs);
  const updates: ProgramNumberUpdate[] = [];
  sorted.forEach((p, index) => {
    const targetCode = String(Math.min(MAX_PROGRAM_NUMBER, safeStart + index));
    if (String(p.code ?? "").trim() !== targetCode) {
      updates.push({ id: p.id, code: targetCode });
    }
  });
  return updates;
}
