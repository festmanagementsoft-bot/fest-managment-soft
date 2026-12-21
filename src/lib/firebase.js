import { getApps, initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDocFromServer,
} from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";
import {
  classifyFirestoreRestResponse,
  hasValidFirebaseConfig,
  isOfflineOrUnavailableError,
  shouldReportConfigError,
} from "./firebaseDiagnostics.ts";

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);

function initDb() {
  const dbId = firebaseConfig.firestoreDatabaseId;
  if (typeof window === "undefined") {
    return getFirestore(app, dbId);
  }
  const transportSettings = {
    experimentalForceLongPolling: true,
    experimentalLongPollingOptions: {
      timeoutSeconds: 20,
    },
  };
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
        ...transportSettings,
      },
      dbId,
    );
  } catch {
    try {
      return initializeFirestore(
        app,
        {
          localCache: persistentLocalCache({}),
          ...transportSettings,
        },
        dbId,
      );
    } catch {
      return getFirestore(app, dbId);
    }
  }
}

export const db = initDb();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope("email");
googleProvider.addScope("profile");
googleProvider.setCustomParameters({ prompt: "select_account" });

export {
  PRIMARY_SUPER_ADMIN_EMAIL as PRIMARY_ADMIN_EMAIL,
  isGoogleSignInUser,
  isPrimarySuperAdminEmail,
  isPrimarySuperAdminUser,
} from "./accessControl.ts";

export const BOOTSTRAP_ADMIN_EMAILS = [
  "festmanagementsoft@gmail.com",
  "hidayathussibiyanmadarasayenmo@gmail.com",
];

export const OperationType = {
  CREATE: "create",
  UPDATE: "update",
  DELETE: "delete",
  LIST: "list",
  GET: "get",
  WRITE: "write",
};

export function handleFirestoreError(error, operationType, path) {
  const user = auth.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: user?.uid ?? null,
      email: user?.email ?? null,
      emailVerified: user?.emailVerified ?? null,
      isAnonymous: user?.isAnonymous ?? null,
      tenantId: user?.tenantId ?? null,
      providerInfo:
        user?.providerData?.map((provider) => ({
          providerId: provider.providerId ?? null,
          email: provider.email ?? null,
        })) ?? [],
    },
  };
  console.error("Firestore Error:", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function verifyFirestoreRestReachability() {
  if (!hasValidFirebaseConfig(firebaseConfig) || typeof fetch !== "function") {
    return { reachable: false, configInvalid: true };
  }
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId,
  )}/databases/${encodeURIComponent(
    firebaseConfig.firestoreDatabaseId || "(default)",
  )}/documents/config/activeFestival?key=${encodeURIComponent(
    firebaseConfig.apiKey,
  )}`;
  try {
    const controller =
      typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller
      ? setTimeout(() => controller.abort(), 8000)
      : null;
    try {
      const resp = await fetch(url, {
        method: "GET",
        cache: "no-store",
        signal: controller?.signal,
      });
      const text = resp.status === 200 ? "" : await resp.text().catch(() => "");
      return classifyFirestoreRestResponse(resp.status, text);
    } finally {
      if (timer) clearTimeout(timer);
    }
  } catch {
    return { reachable: false, configInvalid: false };
  }
}

let onlineRetryBound = false;

function scheduleOnlineRetry() {
  if (typeof window === "undefined" || onlineRetryBound) return;
  onlineRetryBound = true;
  const onOnline = () => {
    onlineRetryBound = false;
    window.removeEventListener("online", onOnline);
    void testConnection();
  };
  window.addEventListener("online", onOnline);
}

export async function testConnection() {
  const configValid = hasValidFirebaseConfig(firebaseConfig);
  if (shouldReportConfigError({ configValid })) {
    console.error("Please check your Firebase configuration.");
    return;
  }
  const isOnline =
    typeof navigator === "undefined" ? true : navigator.onLine !== false;
  if (!isOnline) {
    scheduleOnlineRetry();
    return;
  }
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (!isOfflineOrUnavailableError(error)) {
      return;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      scheduleOnlineRetry();
      return;
    }
    const restCheck = await verifyFirestoreRestReachability();
    if (
      shouldReportConfigError({
        configValid,
        restCheck,
        isOnline:
          typeof navigator === "undefined" ? true : navigator.onLine !== false,
      })
    ) {
      console.error("Please check your Firebase configuration.");
      return;
    }
    if (!restCheck.reachable) {
      scheduleOnlineRetry();
    }
  }
}

if (typeof window !== "undefined") {
  const runCheck = () => {
    setTimeout(() => {
      void testConnection();
    }, 1000);
  };
  if (
    typeof document !== "undefined" &&
    document.visibilityState === "hidden"
  ) {
    const onVisible = () => {
      if (document.visibilityState !== "hidden") {
        document.removeEventListener("visibilitychange", onVisible);
        runCheck();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
  } else if (
    typeof document !== "undefined" &&
    document.readyState === "loading"
  ) {
    document.addEventListener("DOMContentLoaded", runCheck, { once: true });
  } else {
    runCheck();
  }
}

export function sanitizeId(raw) {
  return String(raw || "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 128);
}

export function clampStr(val, maxLen) {
  return String(val ?? "").trim().slice(0, maxLen);
}
