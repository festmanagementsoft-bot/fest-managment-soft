import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from "firebase/auth";
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import {
  auth,
  BOOTSTRAP_ADMIN_EMAILS,
  db,
  googleProvider,
  handleFirestoreError,
  isGoogleSignInUser,
  isPrimarySuperAdminUser,
  OperationType,
} from "./firebase.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [adminRole, setAdminRole] = useState(null);
  const [roleLoading, setRoleLoading] = useState(false);
  const [activeFestival, setActiveFestival] = useState("jashne_rabeeh");
  const [configReady, setConfigReady] = useState(false);

  // Subscribe globally to active festival edition (Jashne Rabeeh <-> Prathibothsava)
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, "config", "activeFestival"),
      (snap) => {
        if (snap.exists()) {
          const val = snap.data()?.activeFestival;
          if (val === "jashne_rabeeh" || val === "prathibothsava") {
            setActiveFestival(val);
          }
        }
        setConfigReady(true);
      },
      () => {
        setConfigReady(true);
      },
    );
    return unsub;
  }, []);

  const resolveSuperAdmin = useCallback(async (firebaseUser) => {
    if (!isGoogleSignInUser(firebaseUser)) {
      if (firebaseUser) {
        await firebaseSignOut(auth).catch(() => {});
        setUser(null);
      }
      setIsAdmin(false);
      setIsSuperAdmin(false);
      setAdminRole(null);
      return;
    }

    setRoleLoading(true);
    try {
      const email = (firebaseUser.email || "").toLowerCase();
      if (BOOTSTRAP_ADMIN_EMAILS.includes(email)) {
        setIsAdmin(true);
        setIsSuperAdmin(true);
        setAdminRole("super_admin");
        return;
      }

      try {
        const adminSnap = await getDoc(doc(db, "admins", firebaseUser.uid));
        if (adminSnap.exists()) {
          const role =
            adminSnap.data()?.role === "super_admin" ? "super_admin" : "admin";
          setIsAdmin(true);
          setIsSuperAdmin(role === "super_admin");
          setAdminRole(role);
        } else {
          setIsAdmin(false);
          setIsSuperAdmin(false);
          setAdminRole(null);
        }
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.GET,
          `admins/${firebaseUser.uid}`,
        );
      }
    } finally {
      setRoleLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser && !isGoogleSignInUser(firebaseUser)) {
        await firebaseSignOut(auth).catch(() => {});
        setUser(null);
        setAuthReady(true);
        setIsAdmin(false);
        setIsSuperAdmin(false);
        setAdminRole(null);
        return;
      }
      setUser(firebaseUser);
      setAuthReady(true);
      await resolveSuperAdmin(firebaseUser);
    });
    return unsubscribe;
  }, [resolveSuperAdmin]);

  const signInWithGoogle = useCallback(async () => {
    const result = await signInWithPopup(auth, googleProvider);
    if (!isGoogleSignInUser(result.user)) {
      await firebaseSignOut(auth).catch(() => {});
      throw new Error(
        "Only verified Google accounts are allowed to sign in here.",
      );
    }
    await resolveSuperAdmin(result.user);
    return result.user;
  }, [resolveSuperAdmin]);

  const refreshRole = useCallback(async () => {
    if (auth.currentUser) {
      await resolveSuperAdmin(auth.currentUser);
    }
  }, [resolveSuperAdmin]);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    setIsAdmin(false);
    setIsSuperAdmin(false);
    setAdminRole(null);
  }, []);

  const switchActiveFestival = useCallback(async (nextFestivalId) => {
    if (
      nextFestivalId !== "jashne_rabeeh" &&
      nextFestivalId !== "prathibothsava"
    ) {
      return;
    }
    if (!isPrimarySuperAdminUser(auth.currentUser)) {
      throw new Error(
        "Only the Primary Super Admin can view or change the active festival edition.",
      );
    }
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error("Primary Super Admin authentication required");

    try {
      await setDoc(doc(db, "config", "activeFestival"), {
        activeFestival: nextFestivalId,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
      setActiveFestival(nextFestivalId);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "config/activeFestival");
    }
  }, []);

  const isPrimarySuperAdmin = isPrimarySuperAdminUser(user);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        isSuperAdmin,
        isPrimarySuperAdmin,
        adminRole,
        roleLoading,
        activeFestival,
        configReady,
        switchActiveFestival,
        signInWithGoogle,
        refreshRole,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
