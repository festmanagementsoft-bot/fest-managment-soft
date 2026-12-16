export interface HeaderSettingsLike {
  instituteName?: string;
  organizationAbout?: string;
  festivalAbout?: string;
  festivalTitle?: string;
  academicYear?: string;
  location?: string;
  eventDate?: string;
  eventTime?: string;
}

function cleanOptionalNote(value: string | undefined, maxLen = 400): string {
  const raw = String(value ?? "")
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .trim();
  if (!raw) return "";
  return raw.slice(0, maxLen);
}

export function formatHeroDateParts(settings?: HeaderSettingsLike | null): string[] {
  const eventDate = String(settings?.eventDate || "").trim();
  const eventTime = String(settings?.eventTime || "").trim();
  const academicYear = String(settings?.academicYear || "").trim();

  const parts = [eventDate, eventTime, academicYear].filter(Boolean);
  return parts.length > 0 ? parts : ["Annual Edition"];
}

export function formatHeroDateLine(settings?: HeaderSettingsLike | null): string {
  return formatHeroDateParts(settings).join(" · ");
}

export function formatOrganizationLocationLine(
  settings?: HeaderSettingsLike | null,
): string {
  const org = String(settings?.instituteName || "").trim() || "Hidayathussibiyan Madrasa";
  const loc = String(settings?.location || "").trim();
  return [org, loc].filter(Boolean).join(" · ");
}

export function getOptionalOrganizationAbout(
  settings?: HeaderSettingsLike | null,
  maxLen = 400,
): string {
  return cleanOptionalNote(settings?.organizationAbout, maxLen);
}

export function getOptionalFestivalAbout(
  settings?: HeaderSettingsLike | null,
  maxLen = 400,
): string {
  return cleanOptionalNote(settings?.festivalAbout, maxLen);
}
