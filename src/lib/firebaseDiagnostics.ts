export interface FirebaseConfigLike {
  projectId?: unknown;
  apiKey?: unknown;
  firestoreDatabaseId?: unknown;
}

export interface FirestoreRestCheckResult {
  reachable: boolean;
  configInvalid: boolean;
}

export interface ConfigErrorDecisionInput {
  configValid: boolean;
  restCheck?: FirestoreRestCheckResult | null;
  isOnline?: boolean;
}

const PLACEHOLDER_PROJECT_IDS = new Set([
  "remixed-project-id",
  "your-project-id",
  "replace-me",
]);

export function hasValidFirebaseConfig(
  cfg: FirebaseConfigLike | null | undefined,
): boolean {
  if (!cfg || typeof cfg !== "object") return false;
  const projectId = typeof cfg.projectId === "string" ? cfg.projectId.trim() : "";
  const apiKey = typeof cfg.apiKey === "string" ? cfg.apiKey.trim() : "";
  const dbId =
    typeof cfg.firestoreDatabaseId === "string"
      ? cfg.firestoreDatabaseId.trim()
      : "";
  if (!projectId || PLACEHOLDER_PROJECT_IDS.has(projectId)) return false;
  if (!apiKey || apiKey === "YOUR_API_KEY") return false;
  if (!dbId) return false;
  return true;
}

export function isOfflineOrUnavailableError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code =
    "code" in error && typeof (error as { code?: unknown }).code === "string"
      ? (error as { code: string }).code.toLowerCase()
      : "";
  if (code === "unavailable") return true;
  const message =
    "message" in error &&
    typeof (error as { message?: unknown }).message === "string"
      ? (error as { message: string }).message.toLowerCase()
      : "";
  return (
    message.includes("the client is offline") ||
    message.includes("could not reach cloud firestore backend") ||
    message.includes("code=unavailable")
  );
}

export function classifyFirestoreRestResponse(
  status: number,
  bodyText = "",
): FirestoreRestCheckResult {
  if (status === 200) {
    return { reachable: true, configInvalid: false };
  }
  const text = String(bodyText || "").toLowerCase();
  if (status === 400) {
    return { reachable: false, configInvalid: true };
  }
  if (status === 403) {
    const isKeyOrProjectInvalid =
      text.includes("api_key_invalid") ||
      text.includes("api key not valid") ||
      text.includes("invalid api key") ||
      text.includes("api has not been used") ||
      text.includes("project disabled") ||
      text.includes("project has been deleted");
    return isKeyOrProjectInvalid
      ? { reachable: false, configInvalid: true }
      : { reachable: true, configInvalid: false };
  }
  if (status === 404) {
    const isMissingDocument =
      /document\s+"[^"]*\/documents\/[^"]*"\s+not\s+found/.test(text) ||
      text.includes("document not found");
    if (isMissingDocument) {
      return { reachable: true, configInvalid: false };
    }
    const isMissingDatabase =
      text.includes("does not exist") ||
      /database\s+\(?[^)]*\)?\s+not\s+found/.test(text);
    const isMissingProject = /project\s+['"]?[a-z0-9-]+['"]?\s+(not found|does not exist)/.test(
      text,
    );
    return isMissingDatabase || isMissingProject
      ? { reachable: false, configInvalid: true }
      : { reachable: true, configInvalid: false };
  }
  return { reachable: false, configInvalid: false };
}

export function shouldReportConfigError({
  configValid,
  restCheck,
}: ConfigErrorDecisionInput): boolean {
  if (!configValid) return true;
  return Boolean(restCheck?.configInvalid);
}
