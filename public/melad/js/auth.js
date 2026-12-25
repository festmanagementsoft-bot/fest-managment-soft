import { auth, db, googleProvider, BOOTSTRAP_SUPER_ADMIN_EMAILS } from './firebase.js';
import {
    signInWithPopup,
    signOut,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.10.0/firebase-auth.js";
import {
    doc, getDoc, setDoc, onSnapshot, serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.10.0/firebase-firestore.js";
import { hasFestAccess, normalizeRole } from './core-utils.js';

const DEFAULT_INSTITUTE_ID = 'hidayathussibiyan';
const DEFAULT_INSTITUTE_NAME = 'Hidayathussibiyan Madrasa';

let pendingUnsubUsers = null;
let pendingUnsubTeacher = null;

function stopPendingListeners() {
    if (typeof pendingUnsubUsers === 'function') {
        try { pendingUnsubUsers(); } catch (_) { }
        pendingUnsubUsers = null;
    }
    if (typeof pendingUnsubTeacher === 'function') {
        try { pendingUnsubTeacher(); } catch (_) { }
        pendingUnsubTeacher = null;
    }
}

export async function ensureBootstrapAdminAccess(user) {
    if (!user || !user.email || !user.emailVerified) return null;
    const emailLower = user.email.toLowerCase();
    if (!BOOTSTRAP_SUPER_ADMIN_EMAILS.includes(emailLower)) return null;

    const instRef = doc(db, "institutes", DEFAULT_INSTITUTE_ID);
    const instSnap = await getDoc(instRef).catch(() => null);
    if (!instSnap || !instSnap.exists()) {
        await setDoc(instRef, {
            name: DEFAULT_INSTITUTE_NAME,
            instituteName: DEFAULT_INSTITUTE_NAME,
            publicSlug: DEFAULT_INSTITUTE_ID,
            type: "madrasa",
            status: "active",
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
        }, { merge: true });
    }

    const userRef = doc(db, "users", user.uid);
    const userSnap = await getDoc(userRef).catch(() => null);
    if (!userSnap || !userSnap.exists()) {
        const profileData = {
            uid: user.uid,
            email: user.email,
            displayName: user.displayName || "Super Admin",
            role: "super_admin",
            instituteId: DEFAULT_INSTITUTE_ID,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
        };
        await setDoc(userRef, profileData, { merge: true });
        safeSessionSet('melad_auth_uid', user.uid);
        safeSessionSet('melad_user_profile', JSON.stringify({
            uid: user.uid,
            email: user.email,
            displayName: user.displayName || "Super Admin",
            role: "super_admin",
            instituteId: DEFAULT_INSTITUTE_ID
        }));
    }

    if (!safeSessionGet('impersonatedInstituteId')) {
        safeSessionSet('impersonatedInstituteId', DEFAULT_INSTITUTE_ID);
        safeSessionSet('impersonatedInstituteName', DEFAULT_INSTITUTE_NAME);
        safeSessionSet('superAdminImpersonating', 'true');
    }
    return getUserProfile(user.uid);
}

// ─────────────────────────────────────────────
// Safe sessionStorage Utilities
// ─────────────────────────────────────────────
export function canUseSessionStorage() {
    try {
        const storage = window.sessionStorage;
        if (!storage) return false;
        const testKey = '__storage_test__';
        storage.setItem(testKey, testKey);
        storage.removeItem(testKey);
        return true;
    } catch (e) {
        return false;
    }
}

const isSessionStorageAvailable = canUseSessionStorage();

export function safeSessionGet(key, fallback = null) {
    if (!isSessionStorageAvailable) return fallback;
    try {
        return window.sessionStorage.getItem(key);
    } catch (e) {
        return fallback;
    }
}

export function safeSessionSet(key, value) {
    if (!isSessionStorageAvailable) return false;
    try {
        window.sessionStorage.setItem(key, value);
        return true;
    } catch (e) {
        return false;
    }
}

export function safeSessionRemove(key) {
    if (!isSessionStorageAvailable) return false;
    try {
        window.sessionStorage.removeItem(key);
        return true;
    } catch (e) {
        return false;
    }
}

export function safeSessionClear() {
    if (!isSessionStorageAvailable) return false;
    try {
        window.sessionStorage.removeItem('melad_auth_uid');
        window.sessionStorage.removeItem('melad_user_profile');
        window.sessionStorage.removeItem('melad_institute_status');
        window.sessionStorage.removeItem('melad_last_validated');
        return true;
    } catch (e) {
        return false;
    }
}

// ─────────────────────────────────────────────
// UI Helpers
// ─────────────────────────────────────────────
function showAlert(message, type = 'error') {
    const alertBox = document.getElementById('alertMessage');
    if (!alertBox) return;
    alertBox.textContent = message;
    alertBox.className = `alert alert-${type === 'error' ? 'error' : 'info'}`;
    alertBox.classList.remove('hidden');
}

function hideAlert() {
    const alertBox = document.getElementById('alertMessage');
    if (alertBox) alertBox.classList.add('hidden');
}

function showGoogleSignInView() {
    const signInView = document.getElementById('googleSignInView');
    const pendingView = document.getElementById('pendingRequestView');
    if (signInView) signInView.classList.remove('hidden');
    if (pendingView) pendingView.classList.add('hidden');
}

function showPendingRequestView(user, status = 'pending', messageOverride = '') {
    const signInView = document.getElementById('googleSignInView');
    const pendingView = document.getElementById('pendingRequestView');
    const nameEl = document.getElementById('pendingUserName');
    const emailEl = document.getElementById('pendingUserEmail');
    const msgEl = document.getElementById('pendingStatusMessage');

    if (signInView) signInView.classList.add('hidden');
    if (pendingView) pendingView.classList.remove('hidden');
    if (nameEl) nameEl.textContent = user?.displayName || 'Google Account';
    if (emailEl) emailEl.textContent = user?.email || '';
    if (msgEl) {
        if (messageOverride) {
            msgEl.textContent = messageOverride;
        } else if (status === 'rejected') {
            msgEl.textContent = 'Your access request was declined by Super Admin. Please contact your festival coordinator or try another Google account.';
        } else {
            msgEl.textContent = 'Your Google access request has been sent automatically to Super Admin. As soon as Super Admin assigns your festival and promotes your account to Teacher or Admin, you will enter automatically.';
        }
    }
}

function revealLoginUI() {
    const loader = document.getElementById('authGateLoader');
    const wrapper = document.getElementById('authWrapper') || document.querySelector('.auth-wrapper');
    if (loader) loader.style.display = 'none';
    if (wrapper) wrapper.style.display = 'block';
}

// ─────────────────────────────────────────────
// Timeout & Firestore Retry Utilities
// ─────────────────────────────────────────────
export function withTimeout(promise, ms = 8000, errorMessage = 'Operation timed out') {
    return Promise.race([
        promise,
        new Promise((_, reject) => setTimeout(() => reject(new Error(errorMessage)), ms))
    ]);
}

async function getDocWithRetry(docRef, maxRetries = 3, initialDelayMs = 200) {
    let delayMs = initialDelayMs;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            return await withTimeout(getDoc(docRef), 6000, "Database request timed out");
        } catch (error) {
            const isPermissionError = error.code === 'permission-denied' ||
                error.code === 'unauthenticated' ||
                (error.message && error.message.toLowerCase().includes('permission'));
            const isTimeout = error.message && error.message.includes('timed out');
            if ((isPermissionError || isTimeout) && attempt < maxRetries) {
                await new Promise(resolve => setTimeout(resolve, delayMs));
                delayMs = Math.min(delayMs * 2, 1000);
                continue;
            }
            throw error;
        }
    }
}

export async function getUserProfile(uid, forceRefresh = false) {
    if (!uid) return null;
    try {
        if (!forceRefresh) {
            const cachedUid = safeSessionGet('melad_auth_uid');
            const cachedProfile = safeSessionGet('melad_user_profile');
            if (cachedUid === uid && cachedProfile) {
                return JSON.parse(cachedProfile);
            }
        }

        const userRef = doc(db, "users", uid);
        const userSnap = await getDocWithRetry(userRef);
        if (userSnap.exists()) {
            const data = userSnap.data();
            safeSessionSet('melad_auth_uid', uid);
            safeSessionSet('melad_user_profile', JSON.stringify(data));
            return data;
        }
        return null;
    } catch (e) {
        const isPermError = e && (
            e.code === 'permission-denied' ||
            e.code === 'unauthenticated' ||
            (e.message && e.message.toLowerCase().includes('permission'))
        );
        if (!isPermError) {
            console.error("Error fetching user profile:", e);
        }
        return null;
    }
}

// ─────────────────────────────────────────────
// Auto-submit Google Access Request
// ─────────────────────────────────────────────
async function submitAutomaticAccessRequest(user) {
    if (!user || !user.uid || !user.email) return { status: 'pending' };

    const teacherRef = doc(db, "teachers", user.uid);
    const existingSnap = await getDoc(teacherRef).catch(() => null);
    const fullName = String(user.displayName || user.email.split('@')[0] || 'Google User').slice(0, 120);
    const photoURL = String(user.photoURL || '').slice(0, 500);

    let shouldNotifyServer = false;
    if (!existingSnap || !existingSnap.exists()) {
        await setDoc(teacherRef, {
            uid: user.uid,
            fullName,
            email: user.email,
            photoURL,
            status: "pending",
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
        });
        shouldNotifyServer = true;
    } else {
        const existingData = existingSnap.data() || {};
        if (existingData.status === 'rejected') {
            return {
                status: 'rejected',
                reason: existingData.rejectionReason || existingData.message || ''
            };
        }
        if (existingData.status === 'pending') {
            await setDoc(teacherRef, {
                fullName,
                photoURL,
                updatedAt: serverTimestamp()
            }, { merge: true }).catch(() => { });
        }
    }

    if (shouldNotifyServer) {
        try {
            const idToken = await user.getIdToken();
            fetch('/api/admin-requests/notify', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${idToken}`
                },
                body: JSON.stringify({
                    festivalTitle: 'Fest Management Soft',
                    instituteName: 'Google Auto Access Request',
                    message: 'Automatic request sent on Google sign-in.'
                })
            }).catch(() => { });
        } catch (_) { }
    }

    return { status: 'pending' };
}

// ─────────────────────────────────────────────
// Centralized Access Validation Helper
// Supports 'super_admin', 'admin', and promoted 'teacher'
// ─────────────────────────────────────────────
export async function validateInstituteAccess(user) {
    if (!user || user.isAnonymous) return false;

    try {
        const cachedProfileStr = safeSessionGet('melad_user_profile');
        if (cachedProfileStr) {
            try {
                const cachedProfile = JSON.parse(cachedProfileStr);
                if (cachedProfile && normalizeRole(cachedProfile.role) === 'super_admin') {
                    return true;
                }
            } catch (e) { }
        }

        const now = Date.now();
        const cachedUid = safeSessionGet('melad_auth_uid');
        const cachedValidTime = safeSessionGet('melad_last_validated');
        const cachedInstStatus = safeSessionGet('melad_institute_status');

        if (cachedUid === user.uid && cachedValidTime && (now - parseInt(cachedValidTime, 10) < 300000) && cachedInstStatus) {
            const instData = JSON.parse(cachedInstStatus);
            const status = instData.status || 'active';
            const expiryDateObj = instData.expiryDate ? new Date(instData.expiryDate) : null;
            const isExpired = expiryDateObj && (now >= expiryDateObj.getTime());

            if (isExpired || status !== 'active') {
                safeSessionClear();
                await signOut(auth);
                return false;
            }
            return true;
        }

        const profile = await getUserProfile(user.uid, true);
        if (!profile || !hasFestAccess(profile)) {
            return false;
        }

        const role = normalizeRole(profile.role);
        if (role === 'super_admin') {
            safeSessionSet('melad_auth_uid', user.uid);
            safeSessionSet('melad_last_validated', now.toString());
            return true;
        }

        // 'admin' or promoted 'teacher' must have an active assigned institute
        const instId = profile.instituteId;
        if (!instId) {
            safeSessionClear();
            return false;
        }

        const instRef = doc(db, "institutes", instId);
        const instSnap = await getDocWithRetry(instRef);
        if (!instSnap.exists()) {
            safeSessionClear();
            return false;
        }

        const instData = instSnap.data();
        const status = instData.status || 'active';
        const expiryDateObj = instData.expiryDate?.toDate?.() || (instData.expiryDate ? new Date(instData.expiryDate) : null);
        const isExpired = expiryDateObj && (now >= expiryDateObj.getTime());

        if (isExpired) {
            safeSessionClear();
            await signOut(auth);
            if (document.getElementById('alertMessage')) {
                showAlert('Your festival subscription has expired. Please contact Super Admin.', 'error');
            } else {
                window.location.href = '/admin?error=expired';
            }
            return false;
        }

        if (status !== 'active') {
            safeSessionClear();
            await signOut(auth);
            if (document.getElementById('alertMessage')) {
                showAlert('Your festival portal has been deactivated. Please contact Super Admin.', 'error');
            } else {
                window.location.href = '/admin?error=deactivated';
            }
            return false;
        }

        safeSessionSet('melad_auth_uid', user.uid);
        safeSessionSet('melad_institute_status', JSON.stringify({
            status,
            expiryDate: expiryDateObj ? expiryDateObj.toISOString() : null
        }));
        safeSessionSet('melad_last_validated', now.toString());
        return true;
    } catch (e) {
        const isPermError = e && (
            e.code === 'permission-denied' ||
            e.code === 'unauthenticated' ||
            (e.message && e.message.toLowerCase().includes('permission'))
        );
        if (!isPermError) {
            console.error("Centralized Access Validation Error:", e);
        }
        safeSessionClear();
        return false;
    }
}

// ─────────────────────────────────────────────
// Logout Utility — Always redirects cleanly to /admin
// ─────────────────────────────────────────────
export async function logoutUser() {
    stopPendingListeners();
    try {
        safeSessionClear();
        safeSessionRemove('impersonatedInstituteId');
        safeSessionRemove('impersonatedInstituteName');
        safeSessionRemove('superAdminImpersonating');
        await signOut(auth);
    } catch (error) {
        console.error("Logout Error", error);
    }
    window.location.href = '/admin';
}
window.logoutUser = logoutUser;

// ─────────────────────────────────────────────
// Login Page Flow (/admin or /pages/admin-login.html)
// ─────────────────────────────────────────────
const isLoginPage = window.location.pathname === '/admin' ||
    window.location.pathname === '/admin/' ||
    window.location.pathname.endsWith('/admin-login.html') ||
    window.location.pathname.endsWith('/login.html');

async function routeAuthenticatedLoginUser(user) {
    stopPendingListeners();
    await ensureBootstrapAdminAccess(user);
    const profile = await getUserProfile(user.uid, true);

    if (profile && hasFestAccess(profile)) {
        const isValid = await validateInstituteAccess(user);
        if (!isValid) {
            revealLoginUI();
            showGoogleSignInView();
            return;
        }
        const role = normalizeRole(profile.role);
        if (role === 'super_admin') {
            if (!safeSessionGet('impersonatedInstituteId')) {
                safeSessionSet('impersonatedInstituteId', profile.instituteId || DEFAULT_INSTITUTE_ID);
                safeSessionSet('impersonatedInstituteName', DEFAULT_INSTITUTE_NAME);
                safeSessionSet('superAdminImpersonating', 'true');
            }
            window.location.replace('/pages/admin-dashboard.html');
            return;
        }
        if (role === 'admin' || role === 'teacher') {
            window.location.replace('/pages/admin-dashboard.html');
            return;
        }
    }

    // No approved profile yet -> automatically create/refresh request & watch for instant approval
    const reqState = await submitAutomaticAccessRequest(user);
    revealLoginUI();

    if (reqState.status === 'rejected') {
        const reason = reqState.reason ? `Reason: ${reqState.reason}` : '';
        showAlert(reason ? `Access request rejected. ${reason}` : 'Access request was rejected by Super Admin.', 'error');
        showPendingRequestView(user, 'rejected', reason || 'Your access request was declined by Super Admin.');
    } else {
        showAlert('Request sent automatically to Super Admin. Waiting for Teacher or Admin approval.', 'info');
        showPendingRequestView(user, 'pending');
    }

    // Real-time auto-entry once Super Admin promotes this Google account
    pendingUnsubUsers = onSnapshot(doc(db, "users", user.uid), async (snap) => {
        if (!snap.exists()) return;
        const newProfile = snap.data();
        if (newProfile && hasFestAccess(newProfile)) {
            safeSessionSet('melad_auth_uid', user.uid);
            safeSessionSet('melad_user_profile', JSON.stringify(newProfile));
            const ok = await validateInstituteAccess(user);
            if (ok) {
                stopPendingListeners();
                window.location.replace('/pages/admin-dashboard.html');
            }
        }
    }, () => { });

    pendingUnsubTeacher = onSnapshot(doc(db, "teachers", user.uid), (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() || {};
        if (data.status === 'rejected') {
            const reason = data.rejectionReason || data.message || '';
            showAlert(reason ? `Access request rejected: ${reason}` : 'Your access request was rejected by Super Admin.', 'error');
            showPendingRequestView(user, 'rejected', reason ? `Rejected: ${reason}` : '');
        }
    }, () => { });
}

if (isLoginPage) {
    const googleLoginBtn = document.getElementById('googleLoginBtn');
    const switchAccountBtn = document.getElementById('switchAccountBtn');

    if (switchAccountBtn) {
        switchAccountBtn.addEventListener('click', async () => {
            stopPendingListeners();
            hideAlert();
            safeSessionClear();
            try { await signOut(auth); } catch (_) { }
            showGoogleSignInView();
            revealLoginUI();
        });
    }

    if (googleLoginBtn) {
        googleLoginBtn.addEventListener('click', async () => {
            hideAlert();
            const btnText = googleLoginBtn.querySelector('.btn-text');
            const spinner = document.getElementById('googleLoginSpinner');
            googleLoginBtn.disabled = true;
            if (btnText) btnText.classList.add('hidden');
            if (spinner) spinner.classList.remove('hidden');
            window.isLoggingIn = true;

            try {
                const cred = await signInWithPopup(auth, googleProvider);
                await routeAuthenticatedLoginUser(cred.user);
            } catch (error) {
                console.error("Google Login Error:", error);
                revealLoginUI();
                showGoogleSignInView();
                if (error.code === 'auth/popup-closed-by-user') {
                    showAlert('Google sign-in popup was closed before completing.');
                } else {
                    showAlert(error.message || 'Google sign-in failed. Please try again.');
                }
            } finally {
                googleLoginBtn.disabled = false;
                if (btnText) btnText.classList.remove('hidden');
                if (spinner) spinner.classList.add('hidden');
                window.isLoggingIn = false;
            }
        });
    }

    onAuthStateChanged(auth, async (user) => {
        if (window.isLoggingIn) return;
        if (user && !user.isAnonymous) {
            try {
                await routeAuthenticatedLoginUser(user);
            } catch (err) {
                console.error("Auth check error:", err);
                revealLoginUI();
                showGoogleSignInView();
                showAlert('Authentication check failed. Please sign in with Google again.');
            }
        } else {
            stopPendingListeners();
            safeSessionClear();
            showGoogleSignInView();
            revealLoginUI();
        }
    });

    window.addEventListener('DOMContentLoaded', () => {
        const urlParams = new URLSearchParams(window.location.search);
        if (urlParams.get('error') === 'deactivated') {
            showAlert('Your festival portal has been deactivated. Please contact Super Admin.', 'error');
        } else if (urlParams.get('error') === 'expired') {
            showAlert('Your festival subscription has expired. Please contact Super Admin.', 'error');
        }
    });
}
