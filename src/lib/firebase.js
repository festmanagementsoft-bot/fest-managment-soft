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

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);

function hasValidFirebaseConfig(cfg) {
  return Boolean(
    cfg &&
      typeof cfg.projectId === "string" &&
      cfg.projectId.trim() &&
      cfg.projectId !== "remixed-project-id" &&
      typeof cfg.apiKey === "string" &&
      cfg.apiKey.trim() &&
      typeof cfg.firestoreDatabaseId === "string" &&
      cfg.firestoreDatabaseId.trim(),
  );
}

function initDb() {
  const dbId = firebaseConfig.firestoreDatabaseId;
  if (typeof window === "undefined") {
    return getFirestore(app, dbId);
  }
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
        experimentalAutoDetectLongPolling: true,
      },
      dbId,
    );
  } catch {
    try {
      return initializeFirestore(
        app,
        {
          localCache: persistentLocalCache({}),
          experimentalAutoDetectLongPolling: true,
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
        signal: controller?.signal,
      });
      if (resp.status === 200) {
        return { reachable: true, configInvalid: false };
      }
      if (resp.status === 400 || resp.status === 403 || resp.status === 404) {
        const text = await resp.text().catch(() => "");
        if (
          resp.status === 400 ||
          text.includes("API_KEY_INVALID") ||
          text.includes("does not exist")
        ) {
          return { reachable: false, configInvalid: true };
        }
        return { reachable: true, configInvalid: false };
      }
      return { reachable: false, configInvalid: false };
    } finally {
      if (timer) clearTimeout(timer);
    }
  } catch {
    return { reachable: false, configInvalid: false };
  }
}

export async function testConnection() {
  if (!hasValidFirebaseConfig(firebaseConfig)) {
    console.error("Please check your Firebase configuration.");
    return;
  }
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return;
  }
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("the client is offline")
    ) {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        return;
      }
      const restCheck = await verifyFirestoreRestReachability();
      if (restCheck.configInvalid) {
        console.error("Please check your Firebase configuration.");
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 3000));
      try {
        await getDocFromServer(doc(db, "test", "connection"));
      } catch (retryError) {
        if (
          retryError instanceof Error &&
          retryError.message.includes("the client is offline") &&
          !restCheck.reachable &&
          (typeof navigator === "undefined" || navigator.onLine !== false)
        ) {
          console.error("Please check your Firebase configuration.");
        }
      }
    }
  }
}

if (typeof window !== "undefined") {
  const runCheck = () => {
    void testConnection();
  };
  if (typeof document !== "undefined" && document.visibilityState === "hidden") {
    const onVisible = () => {
      if (document.visibilityState !== "hidden") {
        document.removeEventListener("visibilitychange", onVisible);
        runCheck();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
  } else {
    setTimeout(runCheck, 150);
  }
} else {
  void testConnection();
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
