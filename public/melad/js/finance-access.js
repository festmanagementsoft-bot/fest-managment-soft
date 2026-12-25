import { db, auth } from './firebase.js';
import { signInAnonymously } from "https://www.gstatic.com/firebasejs/12.10.0/firebase-auth.js";
import { doc, getDoc, setDoc, serverTimestamp, onSnapshot } from "https://www.gstatic.com/firebasejs/12.10.0/firebase-firestore.js";
import { initFinanceView } from './finance.js';

async function initFinanceAccess() {
    const urlParams = new URLSearchParams(window.location.search);
    const token = urlParams.get('token');
    
    if (!token) {
        showError("Invalid link. Token is missing.");
        return;
    }

    try {
        const tokenSnap = await getDoc(doc(db, "finance_tokens", token));
        if (!tokenSnap.exists() || tokenSnap.data().enabled !== true) {
            showError("Invalid or expired Finance Link.");
            return;
        }

        const instId = tokenSnap.data().instituteId;
        
        // Expose global variables expected by finance.js
        window.currentInstituteId = instId;
        window.isSuperAdmin = false;
        
        // This acts as our permission bypass indicator for finance.js
        sessionStorage.setItem('publicFinanceMode', 'true');

        // Login anonymously
        const userCredential = await signInAnonymously(auth);
        
        // Register the session to satisfy firestore security rules
        await setDoc(doc(db, "institutes", instId, "financeSessions", userCredential.user.uid), {
            token: token,
            createdAt: serverTimestamp()
        });

        // Setup Institute Name header
        const instRef = doc(db, "institutes", instId);
        onSnapshot(instRef, (instSnap) => {
            if (instSnap.exists()) {
                const header = document.getElementById('instituteNameHeader');
                if (header) {
                    const name = instSnap.data().name || instSnap.data().instituteName || 'Finance Management';
                    header.innerText = name + ' - Finance Management';
                }
            }
        });

        // Hide loader, show content
        const loader = document.getElementById('authGateLoader');
        if (loader) loader.style.display = 'none';
        
        const mainContent = document.getElementById('mainContentWrapper');
        if (mainContent) mainContent.style.display = 'flex';

        // Initialize Finance View
        const container = document.getElementById('financeViewContainer');
        const dummyTopActions = document.createElement('div');
        await initFinanceView(container, dummyTopActions);

    } catch (e) {
        console.error("Finance initialization error:", e);
        showError("An error occurred while verifying the link.");
    }
}

function showError(msg) {
    const loader = document.getElementById('authGateLoader');
    const safeMsg = window.escapeHTML ? window.escapeHTML(msg) : String(msg ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    if (loader) {
        loader.innerHTML = `
            <div class="liquid-glass liquid-glass-lens" style="text-align: center; max-width: 420px; padding: 2rem; border-radius: 22px;">
                <h2 style="color: var(--danger, #dc2626); margin-bottom: 0.75rem;">Access Denied</h2>
                <p style="color: var(--text-muted, #4b6356);">${safeMsg}</p>
            </div>
        `;
    } else if (window.customAlert) {
        window.customAlert(msg, 'Access Denied');
    }
}

// Provide a real non-blocking toast if not already defined
if (typeof window.showToast !== 'function') {
    window.showToast = function (msg, type = 'info') {
        const cleanMsg = String(msg ?? '').replace(/^[✓❌ℹ️⚠️]\s*/, '');
        let container = document.getElementById('toastContainer');
        if (!container) {
            container = document.createElement('div');
            container.id = 'toastContainer';
            container.style.cssText = 'position:fixed;bottom:1.25rem;right:1.25rem;z-index:15000;display:flex;flex-direction:column;gap:0.5rem;max-width:360px;';
            document.body.appendChild(container);
        }
        const toast = document.createElement('div');
        toast.setAttribute('role', 'status');
        toast.setAttribute('aria-live', 'polite');
        const accent = type === 'error' ? '#dc2626' : (type === 'warning' ? '#d97706' : 'var(--primary, #16a34a)');
        toast.style.cssText = `padding:0.75rem 1rem;border-radius:12px;background:var(--bg-card,#fff);color:var(--text-dark,#0a140f);border:1px solid ${accent};box-shadow:0 10px 28px rgba(0,0,0,0.18);font-size:0.875rem;font-weight:600;`;
        toast.textContent = cleanMsg;
        container.appendChild(toast);
        setTimeout(() => toast.remove(), 3600);
    };
}

// Start
document.addEventListener('DOMContentLoaded', initFinanceAccess);
