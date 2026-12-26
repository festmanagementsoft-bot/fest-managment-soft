/**
 * MEELAD SOFTWARE – PRE-PRINTED SMART CERTIFICATE SYSTEM
 * Certificate Testing Module — Refined, Fast, High-Accuracy Engine
 * Version: 2.0.0
 *
 * Fully Independent, Read-Only with Session Overrides.
 * Data Source: Strictly Published Results from Firestore.
 * Zero Dummy Data.
 */

import { db } from './firebase.js';
import {
    collection, doc, getDocs, query, where
} from "https://www.gstatic.com/firebasejs/12.10.0/firebase-firestore.js";
import { uiIcon } from './icon-registry.js';

// ─────────────────────────────────────────────
// Module-scoped State (never touches global state)
// ─────────────────────────────────────────────
const CT_STORAGE_KEY = 'cert_test_config_v2';

// Background image limits. The image is a visual reference only and is stored
// inside the existing certificate-testing config (localStorage), so it is
// compressed just enough to stay safely below browser storage quotas.
const CT_BG_ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png'];
const CT_BG_MAX_FILE_BYTES = 20 * 1024 * 1024; // 20 MB source file
const CT_BG_MAX_DATA_URL = 2.4 * 1024 * 1024; // ~1.8 MB stored binary
const CT_BG_MAX_EDGE = 2400; // px, keeps A4 preview crisp without bloat

let ctConfig = loadCTConfig();
let ctRecipients = [];         // All resolved recipients from published results
let ctFilteredRecipients = []; // Currently filtered recipients
let ctSelectedIds = new Set(); // Set of selected recipient IDs for printing
let ctOverrides = {};          // Map: recipientId -> field overrides (Session-only, never modifies Firestore)
let ctExcludedIds = new Set();  // Set: recipient IDs removed by user from this session
let ctParticipantsCache = new Map(); // Cache: programId -> participants list

let ctIsLoading = false;
let ctDataLoaded = false;
let ctActiveTab = 'recipients'; // 'recipients' | 'config' | 'preview'
let ctDragState = { field: null, startX: 0, startY: 0, startMm: { x: 0, y: 0 } };
let ctBgSectionOpen = false;
let ctSigSectionOpen = false;

// Master references for UI dropdowns
let ctAllPrograms = [];
let ctAllTeams = [];
let ctAllCategories = [];
let ctStudentMap = new Map();
let ctStudentByNameMap = new Map();

// ─────────────────────────────────────────────
// Default Field Configuration
// ─────────────────────────────────────────────
function getDefaultConfig() {
    return {
        orientation: 'landscape',
        signatoryName: '',
        signatoryDesig: '',
        signatureEnabled: false,
        signatureImage: null,
        dateEnabled: true,
        eventDate: '',
        // PREVIEW-ONLY reference image of the already pre-printed certificate.
        // It is never included in print/PDF output.
        backgroundImage: null,
        backgroundImageMeta: null,
        fields: {
            studentName:   { enabled: true,  x: 148.5, y: 95,  fontSize: 22, fontFamily: 'Georgia', fontWeight: 'bold',   textAlign: 'center', color: '#1e293b' },
            chestNumber:   { enabled: false, x: 148.5, y: 112, fontSize: 13, fontFamily: 'Arial',   fontWeight: 'normal', textAlign: 'center', color: '#475569' },
            programName:   { enabled: true,  x: 148.5, y: 125, fontSize: 16, fontFamily: 'Georgia', fontWeight: 'bold',   textAlign: 'center', color: '#334155' },
            position:      { enabled: true,  x: 148.5, y: 142, fontSize: 20, fontFamily: 'Georgia', fontWeight: 'bold',   textAlign: 'center', color: '#b45309' },
            teamName:      { enabled: false, x: 148.5, y: 158, fontSize: 13, fontFamily: 'Arial',   fontWeight: 'normal', textAlign: 'center', color: '#64748b' },
            date:          { enabled: true,  x: 50,    y: 182, fontSize: 12, fontFamily: 'Arial',   fontWeight: 'normal', textAlign: 'left',   color: '#475569' },
            signatoryName: { enabled: true,  x: 240,   y: 180, fontSize: 13, fontFamily: 'Arial',   fontWeight: 'bold',   textAlign: 'center', color: '#1e293b' },
            signatoryDesig:{ enabled: true,  x: 240,   y: 190, fontSize: 11, fontFamily: 'Arial',   fontWeight: 'normal', textAlign: 'center', color: '#475569' },
            signature:     { enabled: false, x: 240,   y: 165, fontSize: 12, fontFamily: 'Arial',   fontWeight: 'normal', textAlign: 'center', color: '#000000' }
        }
    };
}

function loadCTConfig() {
    try {
        const stored = localStorage.getItem(CT_STORAGE_KEY) || localStorage.getItem('cert_test_config_v1');
        if (stored) {
            const parsed = JSON.parse(stored);
            const def = getDefaultConfig();
            const merged = { ...def, ...parsed };
            merged.fields = { ...def.fields };
            if (parsed.fields) {
                Object.keys(def.fields).forEach(k => {
                    if (parsed.fields[k]) {
                        merged.fields[k] = { ...def.fields[k], ...parsed.fields[k] };
                    }
                });
            }
            // Validate the preview-only background. Invalid/legacy values are
            // ignored so certificates without a background keep working.
            if (merged.backgroundImage && !isValidBackgroundDataUrl(merged.backgroundImage)) {
                merged.backgroundImage = null;
                merged.backgroundImageMeta = null;
            }
            return merged;
        }
    } catch (e) { console.warn('CT: config load error', e); }
    return getDefaultConfig();
}

function saveCTConfig() {
    try {
        localStorage.setItem(CT_STORAGE_KEY, JSON.stringify(ctConfig));
        return true;
    } catch (e) {
        console.warn('CT: config save error', e);
        return false;
    }
}

const A4 = { portrait: { w: 210, h: 297 }, landscape: { w: 297, h: 210 } };
function getDims() { return A4[ctConfig.orientation] || A4.landscape; }

// ─────────────────────────────────────────────
// PREVIEW-ONLY CERTIFICATE BACKGROUND IMAGE
// The uploaded scan/photo of the pre-printed certificate is a visual
// reference for alignment. It is stored as a data URL in the existing
// certificate config and is ONLY rendered by preview layers. The print
// engine never receives or references this image.
// ─────────────────────────────────────────────
function isValidBackgroundDataUrl(value) {
    return typeof value === 'string' && /^data:image\/(?:png|jpe?g);base64,/i.test(value);
}

function getBackgroundImageSrc() {
    const src = ctConfig?.backgroundImage;
    return isValidBackgroundDataUrl(src) ? src : '';
}

function hasBackgroundImage() {
    return !!getBackgroundImageSrc();
}

function getBackgroundFileMime(file) {
    const type = String(file?.type || '').toLowerCase();
    if (type === 'image/png') return 'image/png';
    if (type === 'image/jpeg' || type === 'image/jpg') return 'image/jpeg';
    const name = String(file?.name || '').toLowerCase();
    if (name.endsWith('.png')) return 'image/png';
    if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
    return '';
}

function getBackgroundFingerprint(file) {
    return `${file?.name || 'image'}|${file?.size || 0}|${file?.lastModified || 0}`;
}

function getBackgroundMetaSummary() {
    const meta = ctConfig.backgroundImageMeta;
    if (!meta) return 'Reference image saved locally with this certificate configuration.';
    const parts = [];
    if (meta.name) parts.push(meta.name);
    if (meta.width && meta.height) parts.push(`${meta.width} × ${meta.height} px`);
    if (meta.storedBytes) parts.push(`~${Math.max(1, Math.round(meta.storedBytes / 1024))} KB`);
    parts.push('Stored locally');
    return parts.join(' • ');
}

function getBackgroundFitNote() {
    const dims = getDims();
    const meta = ctConfig.backgroundImageMeta;
    if (meta?.width && meta?.height) {
        const imageRatio = meta.width / meta.height;
        const paperRatio = dims.w / dims.h;
        if (Math.abs(imageRatio - paperRatio) > 0.04) {
            return `This image's aspect ratio differs from A4 ${ctConfig.orientation}. It is fitted inside the page without stretching, so some margins may appear.`;
        }
    }
    return `Scaled to A4 ${ctConfig.orientation} (${dims.w} × ${dims.h} mm) with its original aspect ratio preserved.`;
}

/**
 * Dedicated preview-only background layer. Always carries ct-preview-only /
 * data-print-exclude so it can never leak into a printed document.
 */
function buildPreviewBackgroundHTML() {
    const src = getBackgroundImageSrc();
    if (!src) return '';
    return `
        <div class="ct-preview-bg-layer ct-preview-only" data-print-exclude="true" aria-hidden="true">
            <div class="ct-preview-bg-fallback">CERTIFICATE BACKGROUND UNAVAILABLE</div>
            <img src="${escCT(src)}" alt="" class="ct-preview-bg-img" draggable="false"
                 onerror="this.style.display='none';var l=this.closest('.ct-preview-bg-layer');if(l)l.classList.add('is-broken');" />
        </div>
    `;
}

function readFileAsDataURL(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = ev => resolve(String(ev.target?.result || ''));
        reader.onerror = () => reject(new Error('The selected file could not be read.'));
        reader.readAsDataURL(file);
    });
}

function loadImageFromDataUrl(src) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('The selected file is not a valid JPG or PNG image.'));
        img.src = src;
    });
}

function renderBackgroundDataUrl(img, width, height, mime, quality) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser cannot process the selected image.');
    // Flatten any transparency to white when JPEG is used.
    if (mime === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return {
        dataUrl: canvas.toDataURL(mime, quality),
        width: canvas.width,
        height: canvas.height,
        mime
    };
}

async function prepareBackgroundImage(file) {
    const mime = getBackgroundFileMime(file);
    if (!mime) throw new Error('Please choose a JPG, JPEG, or PNG image.');
    if (file.size > CT_BG_MAX_FILE_BYTES) {
        throw new Error('Background image is too large. Maximum source file size is 20 MB.');
    }

    const originalDataUrl = await readFileAsDataURL(file);
    const img = await loadImageFromDataUrl(originalDataUrl);
    const naturalW = img.naturalWidth || img.width;
    const naturalH = img.naturalHeight || img.height;
    if (!naturalW || !naturalH) throw new Error('The selected image has no readable dimensions.');

    let out = {
        dataUrl: originalDataUrl,
        width: naturalW,
        height: naturalH,
        mime
    };

    // Keep the original file when it is already small enough. Otherwise
    // downscale/compress so the image safely survives a page refresh in
    // localStorage without sacrificing legibility of the pre-printed design.
    if (originalDataUrl.length > CT_BG_MAX_DATA_URL || Math.max(naturalW, naturalH) > 3000) {
        let scale = Math.min(1, CT_BG_MAX_EDGE / Math.max(naturalW, naturalH));
        let outMime = mime;
        let quality = 0.88;

        const render = () => renderBackgroundDataUrl(
            img,
            naturalW * scale,
            naturalH * scale,
            outMime,
            quality
        );

        out = render();

        if (out.dataUrl.length > CT_BG_MAX_DATA_URL && outMime === 'image/png') {
            outMime = 'image/jpeg';
            quality = 0.88;
            out = render();
        }
        while (out.dataUrl.length > CT_BG_MAX_DATA_URL && quality > 0.55) {
            quality -= 0.08;
            out = render();
        }
        while (out.dataUrl.length > CT_BG_MAX_DATA_URL && scale > 0.35) {
            scale *= 0.8;
            out = render();
        }

        if (out.dataUrl.length > CT_BG_MAX_DATA_URL) {
            throw new Error('This image could not be compressed enough to store. Please upload a smaller JPG or PNG.');
        }
    }

    return {
        dataUrl: out.dataUrl,
        meta: {
            name: file.name || 'certificate-background',
            mimeType: out.mime,
            originalType: file.type || mime,
            width: out.width,
            height: out.height,
            originalSize: file.size,
            storedBytes: Math.round(out.dataUrl.length * 0.75)
        }
    };
}

async function handleBackgroundImageUpload(file, panel) {
    if (!file) return;

    const previousImage = ctConfig.backgroundImage;
    const previousMeta = ctConfig.backgroundImageMeta;
    const fingerprint = getBackgroundFingerprint(file);

    try {
        const mime = getBackgroundFileMime(file);
        if (!mime) {
            showCTToast('Unsupported file type. Please upload a JPG, JPEG, or PNG image.', 'error');
            return;
        }
        if (file.size > CT_BG_MAX_FILE_BYTES) {
            showCTToast('Image is too large. Maximum source file size is 20 MB.', 'error');
            return;
        }

        // Avoid unnecessary re-processing when the exact same file is chosen again.
        if (hasBackgroundImage() && previousMeta?.fingerprint === fingerprint) {
            showCTToast('This background image is already in use.', 'info');
            return;
        }

        const prepared = await prepareBackgroundImage(file);
        ctConfig.backgroundImage = prepared.dataUrl;
        ctConfig.backgroundImageMeta = {
            ...prepared.meta,
            fingerprint,
            uploadedAt: new Date().toISOString()
        };

        if (!saveCTConfig()) {
            ctConfig.backgroundImage = previousImage;
            ctConfig.backgroundImageMeta = previousMeta;
            throw new Error('Browser storage is full. Remove the current background or free some space and try again.');
        }

        ctBgSectionOpen = true;
        renderConfigTab(panel);
        setTimeout(() => document.getElementById('ctBackgroundSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
        showCTToast('Background image saved. Preview only — it will never be printed.', 'success');
    } catch (err) {
        console.error('CT: background image upload failed', err);
        ctConfig.backgroundImage = previousImage;
        ctConfig.backgroundImageMeta = previousMeta;
        showCTToast(`${err.message || 'Could not process the selected image.'}`, 'error');
    }
}

function removeBackgroundImage(panel) {
    const previousImage = ctConfig.backgroundImage;
    const previousMeta = ctConfig.backgroundImageMeta;

    ctConfig.backgroundImage = null;
    ctConfig.backgroundImageMeta = null;

    if (!saveCTConfig()) {
        ctConfig.backgroundImage = previousImage;
        ctConfig.backgroundImageMeta = previousMeta;
        showCTToast('Could not update the saved configuration. Please try again.', 'error');
        return;
    }

    ctBgSectionOpen = true;
    renderConfigTab(panel);
    setTimeout(() => document.getElementById('ctBackgroundSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    showCTToast('Certificate background image removed.', 'info');
}

// ─────────────────────────────────────────────
// ENTRY POINT
// ─────────────────────────────────────────────
export async function initCertTestingView(container, topActions) {
    injectCTStyles();

    // Top action bar
    topActions.innerHTML = `
        <button class="btn btn-secondary btn-sm" id="ctBtnDownloadTemplate" style="font-weight:700; font-size:0.8rem; display:inline-flex; align-items:center; gap:0.35rem;">
            ${uiIcon('exports', { size: 14, frame: false })} Template SVG
        </button>
        <button class="btn btn-primary btn-sm" id="ctBtnBulkPrint" style="font-weight:700; font-size:0.8rem; background:#4f46e5; border-color:#4f46e5; display:inline-flex; align-items:center; gap:0.35rem;">
            ${uiIcon('printer', { size: 14, frame: false })} Bulk Print
        </button>
    `;

    document.getElementById('ctBtnDownloadTemplate')?.addEventListener('click', downloadDefaultTemplate);
    document.getElementById('ctBtnBulkPrint')?.addEventListener('click', openBulkPrintModal);

    renderCTShell(container);

    // Initial load from Published Results only
    await loadPublishedResultsData();
    renderActiveTab();
}

// ─────────────────────────────────────────────
// Shell Layout
// ─────────────────────────────────────────────
function renderCTShell(container) {
    container.innerHTML = `
        <div id="ctRoot" class="ct-root">
            <!-- Warning & Mode Header -->
            <div class="ct-header-banner">
                <div style="display:flex; align-items:center; gap:0.65rem; flex:1;">
                    <span style="display:inline-flex; color:#92400e;">${uiIcon('command', { size: 22 })}</span>
                    <div>
                        <div style="font-weight:800; font-size:0.88rem; color:#92400e;">Pre-Printed Smart Certificate System (Testing Mode)</div>
                        <div style="font-size:0.72rem; color:#b45309;">
                            Strictly uses live <strong>Published Results</strong>. Individual & Group programs auto-mapped to each member's individual chest number.
                        </div>
                    </div>
                </div>
                <div style="display:flex; gap:0.5rem; align-items:center;">
                    <button class="btn btn-secondary btn-sm" id="ctBtnRefreshData" style="font-size:0.75rem; padding:0.3rem 0.65rem; display:inline-flex; align-items:center; gap:0.35rem;" title="Reload latest published results">
                        ${uiIcon('refresh', { size: 13, frame: false })} Refresh Data
                    </button>
                </div>
            </div>

            <!-- Tab Navigation -->
            <div class="ct-nav-tabs" id="ctTabBar">
                <button class="ct-nav-tab active" data-tab="recipients" style="display:inline-flex; align-items:center; gap:0.4rem;">${uiIcon('trophy', { size: 14, frame: false })} Certificate Recipients</button>
                <button class="ct-nav-tab" data-tab="config" style="display:inline-flex; align-items:center; gap:0.4rem;">${uiIcon('settings', { size: 14, frame: false })} Field Config</button>
                <button class="ct-nav-tab" data-tab="preview" style="display:inline-flex; align-items:center; gap:0.4rem;">${uiIcon('eye', { size: 14, frame: false })} Live Preview</button>
            </div>

            <!-- Tab Content Mount -->
            <div id="ctTabContent" class="ct-tab-content">
                <div class="ct-loading-box">
                    <div class="ct-spinner"></div>
                    <div style="margin-top:0.75rem; font-size:0.85rem; color:#64748b; font-weight:600;">Loading published competition results...</div>
                </div>
            </div>
        </div>
    `;

    document.getElementById('ctTabBar')?.addEventListener('click', e => {
        const btn = e.target.closest('.ct-nav-tab');
        if (!btn) return;
        document.querySelectorAll('.ct-nav-tab').forEach(t => t.classList.remove('active'));
        btn.classList.add('active');
        ctActiveTab = btn.dataset.tab;
        renderActiveTab();
    });

    document.getElementById('ctBtnRefreshData')?.addEventListener('click', async () => {
        ctParticipantsCache.clear();
        await loadPublishedResultsData();
        renderActiveTab();
        showCTToast('Published results refreshed!', 'success');
    });
}

function renderActiveTab() {
    const panel = document.getElementById('ctTabContent');
    if (!panel) return;

    if (ctIsLoading) {
        panel.innerHTML = `
            <div class="ct-loading-box">
                <div class="ct-spinner"></div>
                <div style="margin-top:0.75rem; font-size:0.85rem; color:#64748b; font-weight:600;">Loading published competition results...</div>
            </div>
        `;
        return;
    }

    // Gracefully handle redirected or legacy tabs without breaking
    if (ctActiveTab === 'alignment' || ctActiveTab === 'signatory') {
        const targetId = ctActiveTab === 'alignment' ? 'ctAlignmentCanvasSection' : 'ctSignatorySection';
        ctActiveTab = 'config';
        document.querySelectorAll('.ct-nav-tab').forEach(t => {
            t.classList.toggle('active', t.dataset.tab === 'config');
        });
        renderConfigTab(panel);
        setTimeout(() => {
            document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth' });
        }, 80);
        return;
    }

    switch (ctActiveTab) {
        case 'recipients': renderRecipientsTab(panel); break;
        case 'config':     renderConfigTab(panel); break;
        case 'preview':    renderPreviewTab(panel); break;
        default:           renderConfigTab(panel); break;
    }
}

// ─────────────────────────────────────────────
// DATA LOADER: STRICTLY PUBLISHED RESULTS
// ─────────────────────────────────────────────
async function loadPublishedResultsData() {
    const instId = window.currentInstituteId;
    if (!instId) {
        ctRecipients = [];
        ctFilteredRecipients = [];
        return;
    }

    ctIsLoading = true;
    renderActiveTab();

    try {
        // Step 1: Fetch Published Results
        const resultsRef = collection(db, 'institutes', instId, 'results');
        const publishedQuery = query(resultsRef, where('status', '==', 'published'));

        // Step 2: Fetch Programs, Students, Teams, Categories in parallel
        const [resSnap, progSnap, studSnap, teamSnap, catSnap] = await Promise.all([
            getDocs(publishedQuery),
            getDocs(collection(db, 'institutes', instId, 'programs')),
            getDocs(collection(db, 'institutes', instId, 'students')),
            getDocs(collection(db, 'institutes', instId, 'teams')),
            getDocs(collection(db, 'institutes', instId, 'categories'))
        ]);

        ctAllPrograms = progSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        ctAllTeams = teamSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        ctAllCategories = catSnap.docs.map(d => ({ id: d.id, ...d.data() }));

        ctStudentMap.clear();
        ctStudentByNameMap.clear();
        studSnap.docs.forEach(d => {
            const data = { id: d.id, ...d.data() };
            ctStudentMap.set(d.id, data);
            if (data.name) {
                ctStudentByNameMap.set(data.name.trim().toLowerCase(), data);
            }
        });

        const publishedDocs = resSnap.docs.map(d => ({ id: d.id, ...d.data() }));

        // Step 3: Resolve recipients for each published result
        const rawRecipients = [];
        const posMap = { 1: 'First', 2: 'Second', 3: 'Third' };

        for (const res of publishedDocs) {
            // Find corresponding program
            const prog = ctAllPrograms.find(p => p.id === res.programId || p.id === res.id) || {
                id: res.programId || res.id,
                programName: res.programName || 'Program',
                programType: res.programType || 'individual',
                categoryName: res.categoryName || '',
                gender: res.gender || ''
            };

            const pType = (res.programType || prog.programType || prog.type || 'individual').toLowerCase();
            const isGroup = pType === 'group' || (pType === 'general' && (prog.registrationType === 'group' || res.registrationType === 'group'));

            // Extract winning standings from marksData or winners array
            let candidateWinners = [];

            if (Array.isArray(res.marksData) && res.marksData.length > 0) {
                // Filter entries with finalMark > 0 and rank <= 3
                const active = res.marksData.filter(m => m.finalMark !== undefined && m.finalMark > 0);
                active.forEach(m => {
                    let pos = m.position;
                    if (!pos && m.rank) pos = posMap[m.rank];
                    if (pos === 'First' || pos === 'Second' || pos === 'Third' || m.rank === 1 || m.rank === 2 || m.rank === 3) {
                        candidateWinners.push({
                            ...m,
                            position: pos || posMap[m.rank],
                            positionNum: m.rank || (pos === 'First' ? 1 : pos === 'Second' ? 2 : 3)
                        });
                    }
                });
            }

            // Fallback to res.winners if candidateWinners is empty
            if (candidateWinners.length === 0 && Array.isArray(res.winners) && res.winners.length > 0) {
                res.winners.forEach(w => {
                    const pos = w.position;
                    if (pos === 'First' || pos === 'Second' || pos === 'Third') {
                        candidateWinners.push({
                            ...w,
                            position: pos,
                            positionNum: pos === 'First' ? 1 : pos === 'Second' ? 2 : 3
                        });
                    }
                });
            }

            if (candidateWinners.length === 0) continue;

            if (isGroup) {
                // Group Program: Resolve members of the winning team/group
                const progParticipants = await getParticipantsForProgram(instId, prog.id);

                for (const win of candidateWinners) {
                    const targetTeamId = normalizeId(win.teamId);
                    const targetGroupId = win.groupId || win.id;

                    // Match group in participants
                    let matchedMembers = [];

                    // Try matching specific group by groupId
                    if (targetGroupId) {
                        const grp = progParticipants.groups.find(g => g.id === targetGroupId);
                        if (grp && Array.isArray(grp.members) && grp.members.length > 0) {
                            matchedMembers = grp.members;
                        }
                    }

                    // Fallback: match by teamId
                    if (matchedMembers.length === 0 && targetTeamId) {
                        const teamGroups = progParticipants.groups.filter(g => normalizeId(g.teamId) === targetTeamId);
                        if (teamGroups.length > 0) {
                            // Combine all members of that team's group
                            teamGroups.forEach(g => {
                                if (Array.isArray(g.members)) matchedMembers.push(...g.members);
                            });
                        }
                    }

                    // Fallback: direct group student items in participants
                    if (matchedMembers.length === 0 && targetTeamId) {
                        const directParts = progParticipants.individuals.filter(p => normalizeId(p.teamId) === targetTeamId);
                        if (directParts.length > 0) {
                            matchedMembers = directParts.map(p => ({
                                studentId: p.studentId || p.id,
                                studentName: p.studentName || p.name,
                                chestNumber: p.chestNumber
                            }));
                        }
                    }

                    const resolvedTeamName = resolveTeamName(targetTeamId, win.teamName);

                    if (matchedMembers.length > 0) {
                        matchedMembers.forEach((m, mIdx) => {
                            const sId = m.studentId || m.id;
                            const liveStudent = (sId && ctStudentMap.get(sId))
                                || (m.studentName && ctStudentByNameMap.get(m.studentName.trim().toLowerCase()))
                                || null;

                            const sName = liveStudent?.name || m.studentName || m.name || 'Unknown Student';
                            const sChest = liveStudent?.chestNumber || m.chestNumber || '';
                            const sTeam = liveStudent?.teamName || resolvedTeamName;
                            const sCategory = prog.categoryName || liveStudent?.categoryName || '';
                            const sGender = liveStudent?.gender || prog.gender || '';

                            rawRecipients.push({
                                id: `${res.id}_grp_${win.positionNum}_${sId || mIdx}`,
                                resultId: res.id,
                                programId: prog.id,
                                programName: prog.programName || res.programName || 'Group Program',
                                programType: 'Group',
                                position: win.position,
                                positionNum: win.positionNum,
                                studentId: sId || '',
                                studentName: sName,
                                chestNumber: sChest ? String(sChest).trim() : '',
                                teamId: targetTeamId,
                                teamName: sTeam,
                                categoryName: sCategory,
                                gender: sGender,
                                isGroup: true
                            });
                        });
                    } else {
                        // In case group participants couldn't be expanded, show group entry with clear warning
                        rawRecipients.push({
                            id: `${res.id}_grp_${win.positionNum}_fallback`,
                            resultId: res.id,
                            programId: prog.id,
                            programName: prog.programName || res.programName || 'Group Program',
                            programType: 'Group',
                            position: win.position,
                            positionNum: win.positionNum,
                            studentId: '',
                            studentName: win.studentName || win.groupName || `${resolvedTeamName} (Group)`,
                            chestNumber: '',
                            teamId: targetTeamId,
                            teamName: resolvedTeamName,
                            categoryName: prog.categoryName || '',
                            gender: prog.gender || '',
                            isGroup: true,
                            warningUnexpanded: true
                        });
                    }
                }
            } else {
                // Individual Program
                for (const win of candidateWinners) {
                    const sId = win.studentId || win.id;
                    const liveStudent = (sId && ctStudentMap.get(sId))
                        || (win.studentName && ctStudentByNameMap.get(win.studentName.trim().toLowerCase()))
                        || null;

                    const sName = liveStudent?.name || win.studentName || 'Unknown Student';
                    const sChest = liveStudent?.chestNumber || win.chestNumber || '';
                    const resolvedTeam = resolveTeamName(win.teamId, liveStudent?.teamName || win.teamName);

                    rawRecipients.push({
                        id: `${res.id}_ind_${win.positionNum}_${sId || Math.random()}`,
                        resultId: res.id,
                        programId: prog.id,
                        programName: prog.programName || res.programName || 'Individual Program',
                        programType: 'Individual',
                        position: win.position,
                        positionNum: win.positionNum,
                        studentId: sId || '',
                        studentName: sName,
                        chestNumber: sChest ? String(sChest).trim() : '',
                        teamId: win.teamId || '',
                        teamName: resolvedTeam,
                        categoryName: prog.categoryName || liveStudent?.categoryName || '',
                        gender: liveStudent?.gender || prog.gender || '',
                        isGroup: false
                    });
                }
            }
        }

        // Deduplicate in case of duplicate entries
        const seen = new Set();
        ctRecipients = [];
        rawRecipients.forEach(r => {
            const key = `${r.programId}_${r.studentName}_${r.positionNum}_${r.chestNumber}`;
            if (!seen.has(key)) {
                seen.add(key);
                ctRecipients.push(r);
            }
        });

        // Initialize selection to all
        ctSelectedIds = new Set(ctRecipients.map(r => r.id));
        ctDataLoaded = true;
    } catch (e) {
        console.error('CT: Failed to load published results data:', e);
        ctRecipients = [];
    } finally {
        ctIsLoading = false;
    }
}

async function getParticipantsForProgram(instId, progId) {
    if (ctParticipantsCache.has(progId)) {
        return ctParticipantsCache.get(progId);
    }

    const result = { groups: [], individuals: [] };
    try {
        const snap = await getDocs(collection(db, 'institutes', instId, 'programs', progId, 'participants'));
        snap.docs.forEach(d => {
            const data = d.data();
            if (data.type === 'group' && Array.isArray(data.groups)) {
                data.groups.forEach(g => {
                    result.groups.push({
                        id: g.id || d.id,
                        name: g.name || data.teamName || 'Group',
                        teamId: data.teamId,
                        teamName: data.teamName,
                        members: g.members || []
                    });
                });
            } else if (data.groups && Array.isArray(data.groups)) {
                data.groups.forEach(g => {
                    result.groups.push({
                        id: g.id || d.id,
                        name: g.name,
                        teamId: data.teamId,
                        teamName: data.teamName,
                        members: g.members || []
                    });
                });
            } else {
                result.individuals.push({ docId: d.id, ...data });
            }
        });
    } catch (e) {
        console.warn(`CT: Error loading participants for prog ${progId}:`, e);
    }

    ctParticipantsCache.set(progId, result);
    return result;
}

function normalizeId(id) {
    if (!id || id === 'teamless') return '';
    return String(id).trim();
}

function resolveTeamName(teamId, fallbackName) {
    if (teamId) {
        const t = ctAllTeams.find(item => String(item.id) === String(teamId));
        if (t && t.name) return t.name;
    }
    return fallbackName || '—';
}

// ─────────────────────────────────────────────
// RECIPIENTS COMPUTATION WITH OVERRIDES & EXCLUSIONS
// ─────────────────────────────────────────────
function getEffectiveRecipients() {
    return ctRecipients
        .filter(r => !ctExcludedIds.has(r.id))
        .map(r => {
            const ov = ctOverrides[r.id];
            if (!ov) return r;
            return { ...r, ...ov };
        });
}

function getFilteredRecipientsList() {
    const all = getEffectiveRecipients();
    const typeFilter = document.getElementById('ctFltType')?.value || 'all';
    const progFilter = document.getElementById('ctFltProg')?.value || 'all';
    const posFilter  = document.getElementById('ctFltPos')?.value || 'all';
    const teamFilter = document.getElementById('ctFltTeam')?.value || 'all';
    const catFilter  = document.getElementById('ctFltCat')?.value || 'all';
    const genFilter  = document.getElementById('ctFltGen')?.value || 'all';

    return all.filter(r => {
        if (typeFilter !== 'all') {
            const isGrp = r.isGroup || r.programType.toLowerCase() === 'group';
            if (typeFilter === 'group' && !isGrp) return false;
            if (typeFilter === 'individual' && isGrp) return false;
        }
        if (progFilter !== 'all' && r.programId !== progFilter) return false;
        if (posFilter !== 'all' && String(r.positionNum) !== String(posFilter) && r.position !== posFilter) return false;
        if (teamFilter !== 'all' && r.teamId !== teamFilter && r.teamName !== teamFilter) return false;
        if (catFilter !== 'all' && (r.categoryName || '').toLowerCase() !== catFilter.toLowerCase()) return false;
        if (genFilter !== 'all') {
            const g = (r.gender || '').toLowerCase();
            const f = genFilter.toLowerCase();
            if (f === 'boys' && !g.includes('boy') && !g.includes('male')) return false;
            if (f === 'girls' && !g.includes('girl') && !g.includes('female')) return false;
            if (f === 'mixed' && !g.includes('mix') && !g.includes('gen')) return false;
        }
        return true;
    });
}

// ─────────────────────────────────────────────
// TAB 1: RECIPIENTS & FILTERS (REDESIGNED)
// ─────────────────────────────────────────────
function renderRecipientsTab(panel) {
    const all = getEffectiveRecipients();

    if (all.length === 0) {
        panel.innerHTML = `
            <div class="ct-empty-card">
                <div style="display:flex; justify-content:center; margin-bottom:0.5rem; color:var(--primary);">${uiIcon('results', { size: 32 })}</div>
                <h4 style="margin:0.75rem 0 0.25rem 0; font-size:1.05rem; font-weight:800; color:#0f172a;">No Published Results Found</h4>
                <p style="font-size:0.82rem; color:#64748b; max-width:440px; margin:0 auto 1.25rem auto;">
                    This certificate system strictly prints certificates for <strong>Published Results</strong>.
                    Please publish your competition results from the <strong>Results</strong> section first.
                </p>
                <button class="btn btn-primary btn-sm" onclick="window.navigateTo && window.navigateTo('results')" style="font-weight:700;">
                    Go to Results Section
                </button>
            </div>
        `;
        return;
    }

    // Build filter dropdown options
    const uniquePrograms = Array.from(new Set(all.map(r => r.programId)))
        .map(id => all.find(r => r.programId === id))
        .filter(Boolean)
        .sort((a, b) => a.programName.localeCompare(b.programName));

    const uniqueTeams = Array.from(new Set(all.map(r => r.teamName))).filter(Boolean).sort();
    const uniqueCats  = Array.from(new Set(all.map(r => r.categoryName))).filter(Boolean).sort();

    // Data accuracy diagnostics
    const missingChestCount = all.filter(r => !r.chestNumber || r.chestNumber === '—').length;
    const missingNameCount  = all.filter(r => !r.studentName || r.studentName === 'Unknown Student').length;
    const hasWarnings = missingChestCount > 0 || missingNameCount > 0;

    panel.innerHTML = `
        <!-- Filter Toolbar -->
        <div class="ct-filter-card">
            <div class="ct-filter-row">
                <div class="ct-filter-item">
                    <label class="ct-filter-label">Program Type</label>
                    <select class="ct-filter-select" id="ctFltType">
                        <option value="all">All Types</option>
                        <option value="individual">Individual</option>
                        <option value="group">Group</option>
                    </select>
                </div>
                <div class="ct-filter-item" style="flex:1.5; min-width:180px;">
                    <label class="ct-filter-label">Program</label>
                    <select class="ct-filter-select" id="ctFltProg">
                        <option value="all">All Programs (${uniquePrograms.length})</option>
                        ${uniquePrograms.map(p => `<option value="${p.programId}">${escCT(p.programName)}</option>`).join('')}
                    </select>
                </div>
                <div class="ct-filter-item">
                    <label class="ct-filter-label">Position</label>
                    <select class="ct-filter-select" id="ctFltPos">
                        <option value="all">All Positions</option>
                        <option value="1">1st Place</option>
                        <option value="2">2nd Place</option>
                        <option value="3">3rd Place</option>
                    </select>
                </div>
                <div class="ct-filter-item">
                    <label class="ct-filter-label">Team</label>
                    <select class="ct-filter-select" id="ctFltTeam">
                        <option value="all">All Teams</option>
                        ${uniqueTeams.map(t => `<option value="${t}">${escCT(t)}</option>`).join('')}
                    </select>
                </div>
                <div class="ct-filter-item">
                    <label class="ct-filter-label">Category</label>
                    <select class="ct-filter-select" id="ctFltCat">
                        <option value="all">All Categories</option>
                        ${uniqueCats.map(c => `<option value="${c}">${escCT(c)}</option>`).join('')}
                    </select>
                </div>
                <div class="ct-filter-item">
                    <label class="ct-filter-label">Gender</label>
                    <select class="ct-filter-select" id="ctFltGen">
                        <option value="all">All Genders</option>
                        <option value="boys">Boys</option>
                        <option value="girls">Girls</option>
                        <option value="mixed">Mixed</option>
                    </select>
                </div>
                <div style="align-self:flex-end;">
                    <button class="btn btn-secondary btn-sm" id="ctBtnResetFilters" style="font-weight:700; height:34px; font-size:0.75rem; display:inline-flex; align-items:center; gap:0.3rem;">
                        ${uiIcon('close', { size: 13, frame: false })} Clear
                    </button>
                </div>
            </div>
        </div>

        ${hasWarnings ? `
            <div class="ct-warning-alert">
                <span style="display:inline-flex; color:#c2410c; margin-top:2px;">${uiIcon('warning', { size: 16, frame: false })}</span>
                <div>
                    <strong>Data Accuracy Notice:</strong>
                    ${missingChestCount > 0 ? `<span>${missingChestCount} recipient(s) are missing individual chest numbers. </span>` : ''}
                    ${missingNameCount > 0 ? `<span>${missingNameCount} recipient(s) have unverified student names. </span>` : ''}
                    You can click the <strong>actions menu</strong> on any card to edit details before printing.
                </div>
            </div>
        ` : ''}

        <!-- Selection Toolbar -->
        <div class="ct-action-bar">
            <div style="display:flex; align-items:center; gap:0.75rem;">
                <label style="display:flex; align-items:center; gap:0.4rem; font-size:0.8rem; font-weight:700; color:#334155; cursor:pointer;">
                    <input type="checkbox" id="ctMasterCheckbox" checked style="accent-color:#4f46e5; width:16px; height:16px;" />
                    <span>Select All</span>
                </label>
                <span class="ct-badge-count" id="ctCountBadge">Loading...</span>
            </div>
            <div style="display:flex; gap:0.5rem;">
                <button class="btn btn-primary btn-sm" id="ctBtnPrintSelectedCards" style="font-weight:700; font-size:0.75rem; background:#4f46e5; border-color:#4f46e5; display:inline-flex; align-items:center; gap:0.35rem;">
                    ${uiIcon('printer', { size: 13, frame: false })} Print Selected (<span id="ctSelectedCountText">0</span>)
                </button>
            </div>
        </div>

        <!-- Cards Grid Mount -->
        <div id="ctCardsContainer" class="ct-cards-grid"></div>
    `;

    // Bind Filter changes
    ['ctFltType', 'ctFltProg', 'ctFltPos', 'ctFltTeam', 'ctFltCat', 'ctFltGen'].forEach(id => {
        document.getElementById(id)?.addEventListener('change', () => {
            updateFilteredCards();
        });
    });

    document.getElementById('ctBtnResetFilters')?.addEventListener('click', () => {
        ['ctFltType', 'ctFltProg', 'ctFltPos', 'ctFltTeam', 'ctFltCat', 'ctFltGen'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = 'all';
        });
        updateFilteredCards();
    });

    // Master Checkbox
    const masterCb = document.getElementById('ctMasterCheckbox');
    masterCb?.addEventListener('change', e => {
        const currentFiltered = getFilteredRecipientsList();
        if (e.target.checked) {
            currentFiltered.forEach(r => ctSelectedIds.add(r.id));
        } else {
            currentFiltered.forEach(r => ctSelectedIds.delete(r.id));
        }
        updateCardsSelectionUI();
    });

    document.getElementById('ctBtnPrintSelectedCards')?.addEventListener('click', async () => {
        const filtered = getFilteredRecipientsList();
        const selected = filtered.filter(r => ctSelectedIds.has(r.id));
        if (selected.length === 0) {
            if (window.showToast) window.showToast('Please select at least one recipient to print.', 'warning');
            else await window.customAlert?.('Please select at least one recipient to print.', 'No Recipients Selected');
            return;
        }
        executePrint(selected);
    });

    updateFilteredCards();
}

function updateFilteredCards() {
    const list = getFilteredRecipientsList();
    ctFilteredRecipients = list;

    const countBadge = document.getElementById('ctCountBadge');
    if (countBadge) {
        countBadge.textContent = `${list.length} Certificate${list.length === 1 ? '' : 's'}`;
    }

    renderCardsList(list);
    updateCardsSelectionUI();
}

function updateCardsSelectionUI() {
    const filtered = getFilteredRecipientsList();
    const selectedCount = filtered.filter(r => ctSelectedIds.has(r.id)).length;

    const txt = document.getElementById('ctSelectedCountText');
    if (txt) txt.textContent = selectedCount;

    const masterCb = document.getElementById('ctMasterCheckbox');
    if (masterCb) {
        masterCb.checked = filtered.length > 0 && selectedCount === filtered.length;
        masterCb.indeterminate = selectedCount > 0 && selectedCount < filtered.length;
    }

    // Update individual checkboxes
    document.querySelectorAll('.ct-card-checkbox').forEach(cb => {
        const id = cb.dataset.id;
        cb.checked = ctSelectedIds.has(id);
    });
}

function renderCardsList(list) {
    const container = document.getElementById('ctCardsContainer');
    if (!container) return;

    if (list.length === 0) {
        container.innerHTML = `
            <div class="ct-empty-card" style="grid-column: 1 / -1;">
                <div style="display:flex; justify-content:center; color:var(--primary);">${uiIcon('search', { size: 28 })}</div>
                <div style="font-weight:700; color:#475569; margin-top:0.5rem;">No recipients match the selected filters.</div>
                <button class="btn btn-secondary btn-sm" onclick="document.getElementById('ctBtnResetFilters')?.click()" style="margin-top:0.75rem; font-size:0.75rem;">
                    Clear Filters
                </button>
            </div>
        `;
        return;
    }

    const posBadges = {
        1: `<span class="ct-pos-badge pos-1" style="display:inline-flex;align-items:center;gap:0.25rem;">${uiIcon('trophy', { size: 12, frame: false })} 1st Place</span>`,
        2: `<span class="ct-pos-badge pos-2" style="display:inline-flex;align-items:center;gap:0.25rem;">${uiIcon('star', { size: 12, frame: false })} 2nd Place</span>`,
        3: `<span class="ct-pos-badge pos-3" style="display:inline-flex;align-items:center;gap:0.25rem;">${uiIcon('star', { size: 12, frame: false })} 3rd Place</span>`
    };

    container.innerHTML = list.map(r => {
        const isChecked = ctSelectedIds.has(r.id);
        const hasChest = r.chestNumber && r.chestNumber !== '—';
        const isGroup = r.isGroup || r.programType.toLowerCase() === 'group';

        return `
            <div class="ct-recipient-card ${isChecked ? 'is-selected' : ''}" id="ctCard_${r.id}">
                <div class="ct-card-header">
                    <label class="ct-card-check-wrap">
                        <input type="checkbox" class="ct-card-checkbox" data-id="${r.id}" ${isChecked ? 'checked' : ''} />
                    </label>
                    <div class="ct-card-name" title="${escCT(r.studentName)}">
                        ${escCT(r.studentName)}
                    </div>
                    <div style="display:flex; align-items:center; gap:0.4rem;">
                        ${posBadges[r.positionNum] || `<span class="ct-pos-badge">${r.position}</span>`}
                        <div class="ct-dropdown-wrap">
                            <button class="ct-card-dots-btn row-icon-btn" data-id="${r.id}" aria-label="Options">${uiIcon('more', { size: 14, frame: false })}</button>
                            <div class="ct-dropdown-menu" id="ctMenu_${r.id}">
                                <button class="ct-dropdown-item ct-act-edit" data-id="${r.id}" style="display:flex;align-items:center;gap:0.4rem;">${uiIcon('edit', { size: 13, frame: false })} Edit Information</button>
                                <button class="ct-dropdown-item ct-act-print" data-id="${r.id}" style="display:flex;align-items:center;gap:0.4rem;">${uiIcon('printer', { size: 13, frame: false })} Print Certificate</button>
                                <button class="ct-dropdown-item ct-act-del" data-id="${r.id}" style="color:#dc2626; display:flex;align-items:center;gap:0.4rem;">${uiIcon('trash', { size: 13, frame: false })} Delete from List</button>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="ct-card-body">
                    <div class="ct-card-chips">
                        <span class="ct-chip ct-chip-chest ${hasChest ? '' : 'ct-chip-warn'}" style="display:inline-flex;align-items:center;gap:0.2rem;">
                            ${hasChest ? `#${escCT(r.chestNumber)}` : `${uiIcon('warning', { size: 11, frame: false })} No Chest No.`}
                        </span>
                        <span class="ct-chip ${isGroup ? 'ct-chip-group' : 'ct-chip-ind'}">
                            ${isGroup ? 'Group' : 'Individual'}
                        </span>
                        ${r.teamName && r.teamName !== '—' ? `<span class="ct-chip ct-chip-team">${escCT(r.teamName)}</span>` : ''}
                    </div>
                    <div class="ct-card-prog-name" title="${escCT(r.programName)}">
                        ${escCT(r.programName)}
                    </div>
                </div>
            </div>
        `;
    }).join('');

    // Bind card checkboxes
    container.querySelectorAll('.ct-card-checkbox').forEach(cb => {
        cb.addEventListener('change', e => {
            const id = e.target.dataset.id;
            if (e.target.checked) ctSelectedIds.add(id);
            else ctSelectedIds.delete(id);
            const card = document.getElementById(`ctCard_${id}`);
            if (card) card.classList.toggle('is-selected', e.target.checked);
            updateCardsSelectionUI();
        });
    });

    // Bind Three-Dot Dropdowns
    container.querySelectorAll('.ct-card-dots-btn').forEach(btn => {
        btn.addEventListener('click', e => {
            e.stopPropagation();
            const id = btn.dataset.id;
            const menu = document.getElementById(`ctMenu_${id}`);
            const wasOpen = menu?.classList.contains('show');
            document.querySelectorAll('.ct-dropdown-menu.show').forEach(m => m.classList.remove('show'));
            if (!wasOpen) menu?.classList.add('show');
        });
    });

    // Bind Edit
    container.querySelectorAll('.ct-act-edit').forEach(btn => {
        btn.addEventListener('click', e => {
            e.stopPropagation();
            closeAllDropdowns();
            const id = btn.dataset.id;
            const r = list.find(item => item.id === id);
            if (r) openEditRecipientModal(r);
        });
    });

    // Bind Print Single
    container.querySelectorAll('.ct-act-print').forEach(btn => {
        btn.addEventListener('click', e => {
            e.stopPropagation();
            closeAllDropdowns();
            const id = btn.dataset.id;
            const r = list.find(item => item.id === id);
            if (r) executePrint([r]);
        });
    });

    // Bind Delete
    container.querySelectorAll('.ct-act-del').forEach(btn => {
        btn.addEventListener('click', async e => {
            e.stopPropagation();
            closeAllDropdowns();
            const id = btn.dataset.id;
            const r = list.find(item => item.id === id);
            if (!r) return;
            const ok = await window.customConfirm(`Remove "${r.studentName}" from this certificate printing session?\n(Original published result data is not modified.)`, 'Remove Recipient', { danger: true, okText: 'Remove' });
            if (ok) {
                ctExcludedIds.add(id);
                ctSelectedIds.delete(id);
                updateFilteredCards();
                showCTToast(`Removed ${r.studentName} from printing list.`, 'info');
            }
        });
    });
}

function closeAllDropdowns() {
    document.querySelectorAll('.ct-dropdown-menu.show').forEach(m => m.classList.remove('show'));
}
document.addEventListener('click', () => closeAllDropdowns());

// ─────────────────────────────────────────────
// RECIPIENT EDIT MODAL (SESSION OVERRIDE)
// ─────────────────────────────────────────────
function openEditRecipientModal(r) {
    const existing = document.getElementById('ctEditRecModal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'ctEditRecModal';
    modal.className = 'ct-modal-overlay';
    modal.innerHTML = `
        <div class="ct-modal" style="max-width:540px;">
            <div class="ct-modal-header">
                <div>
                    <h3 style="margin:0; font-size:1rem; font-weight:800; color:#0f172a; display:inline-flex; align-items:center; gap:0.4rem;">${uiIcon('edit', { size: 16, frame: false })} Edit Recipient Details</h3>
                    <div style="font-size:0.72rem; color:#64748b;">Overrides apply to this certificate only. Original database remains untouched.</div>
                </div>
                <button class="ct-modal-close" id="ctEditRecClose" aria-label="Close" style="display:inline-flex;align-items:center;justify-content:center;">${uiIcon('close', { size: 15, frame: false })}</button>
            </div>
            <div class="ct-modal-body">
                <form id="ctEditRecForm" style="display:flex; flex-direction:column; gap:0.75rem;">
                    <div class="ct-form-group">
                        <label class="ct-label">Student Name *</label>
                        <input type="text" class="ct-input" id="ctEditName" value="${escCT(r.studentName)}" required />
                    </div>

                    <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.75rem;">
                        <div class="ct-form-group">
                            <label class="ct-label">Chest Number</label>
                            <input type="text" class="ct-input" id="ctEditChest" value="${escCT(r.chestNumber)}" placeholder="e.g. 101" />
                        </div>
                        <div class="ct-form-group">
                            <label class="ct-label">Position</label>
                            <select class="ct-select" id="ctEditPos">
                                <option value="First" ${r.position==='First'?'selected':''}>First</option>
                                <option value="Second" ${r.position==='Second'?'selected':''}>Second</option>
                                <option value="Third" ${r.position==='Third'?'selected':''}>Third</option>
                            </select>
                        </div>
                    </div>

                    <div class="ct-form-group">
                        <label class="ct-label">Program Name *</label>
                        <input type="text" class="ct-input" id="ctEditProg" value="${escCT(r.programName)}" required />
                    </div>

                    <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.75rem;">
                        <div class="ct-form-group">
                            <label class="ct-label">Program Type</label>
                            <select class="ct-select" id="ctEditType">
                                <option value="Individual" ${r.programType==='Individual'?'selected':''}>Individual</option>
                                <option value="Group" ${r.programType==='Group'?'selected':''}>Group</option>
                            </select>
                        </div>
                        <div class="ct-form-group">
                            <label class="ct-label">Team Name</label>
                            <input type="text" class="ct-input" id="ctEditTeam" value="${escCT(r.teamName)}" />
                        </div>
                    </div>

                    <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.75rem;">
                        <div class="ct-form-group">
                            <label class="ct-label">Category</label>
                            <input type="text" class="ct-input" id="ctEditCat" value="${escCT(r.categoryName)}" />
                        </div>
                        <div class="ct-form-group">
                            <label class="ct-label">Gender</label>
                            <select class="ct-select" id="ctEditGen">
                                <option value="">Not Specified</option>
                                <option value="Boys" ${r.gender==='Boys'||r.gender==='male'?'selected':''}>Boys</option>
                                <option value="Girls" ${r.gender==='Girls'||r.gender==='female'?'selected':''}>Girls</option>
                                <option value="Mixed" ${r.gender==='Mixed'?'selected':''}>Mixed</option>
                            </select>
                        </div>
                    </div>
                </form>
            </div>
            <div class="ct-modal-footer">
                <button class="btn btn-secondary btn-sm" id="ctEditRecCancel">Cancel</button>
                <button class="btn btn-primary btn-sm" id="ctEditRecSave" style="font-weight:700; background:#4f46e5; border-color:#4f46e5;">Save Override</button>
            </div>
        </div>
    `;

    document.body.appendChild(modal);

    const close = () => modal.remove();
    document.getElementById('ctEditRecClose')?.addEventListener('click', close);
    document.getElementById('ctEditRecCancel')?.addEventListener('click', close);
    modal.addEventListener('click', e => { if (e.target === modal) close(); });

    document.getElementById('ctEditRecSave')?.addEventListener('click', () => {
        const nameVal = document.getElementById('ctEditName')?.value.trim();
        const progVal = document.getElementById('ctEditProg')?.value.trim();
        if (!nameVal || !progVal) {
            if (window.showToast) window.showToast('Student name and Program name are required.', 'warning');
            else window.customAlert?.('Student name and Program name are required.', 'Missing Fields');
            return;
        }

        const posVal = document.getElementById('ctEditPos')?.value;
        const posNum = posVal === 'First' ? 1 : posVal === 'Second' ? 2 : 3;

        ctOverrides[r.id] = {
            studentName:  nameVal,
            chestNumber:  document.getElementById('ctEditChest')?.value.trim() || '',
            position:     posVal,
            positionNum:  posNum,
            programName:  progVal,
            programType:  document.getElementById('ctEditType')?.value || 'Individual',
            teamName:     document.getElementById('ctEditTeam')?.value.trim() || '',
            categoryName: document.getElementById('ctEditCat')?.value.trim() || '',
            gender:       document.getElementById('ctEditGen')?.value || '',
        };

        close();
        updateFilteredCards();
        showCTToast('Override saved for this certificate!', 'success');
    });
}

// ─────────────────────────────────────────────
// TAB 2: FIELD CONFIGURATION (REDESIGNED COMPACT)
// ─────────────────────────────────────────────
const fieldMetadata = {
    studentName:   { label: 'Student Name',   sample: 'Ahmed Ali' },
    chestNumber:   { label: 'Chest Number',   sample: '#101' },
    programName:   { label: 'Program Name',   sample: 'Qasida Recitation' },
    position:      { label: 'Position',       sample: '🥇 First Prize' },
    teamName:      { label: 'Team Name',      sample: 'Kiswa Team' },
    date:          { label: 'Event Date',     sample: new Date().toLocaleDateString('en-IN') },
    signatoryName: { label: 'Signatory Name', sample: 'Abdullah Rashid' },
    signatoryDesig:{ label: 'Designation',    sample: 'Principal' },
    signature:     { label: 'Signature Image',sample: '[Signature]' }
};

function renderConfigTab(panel) {
    const dims = getDims();
    const fields = Object.entries(ctConfig.fields);
    const hasBg = hasBackgroundImage();
    const bgSrc = getBackgroundImageSrc();
    const hasSignatureInfo = !!(ctConfig.signatureImage || ctConfig.signatoryName || ctConfig.signatoryDesig);

    panel.innerHTML = `
        <!-- Top Toolbar Card: Title, Quick Jumps & Orientation -->
        <div class="ct-filter-card" style="margin-bottom:1rem;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem;">
                <div>
                    <h4 style="margin:0; font-size:0.95rem; font-weight:800; color:#0f172a; display:inline-flex; align-items:center; gap:0.4rem;">${uiIcon('settings', { size: 16, frame: false })} Field & Layout Configuration</h4>
                    <p style="margin:0.2rem 0 0 0; font-size:0.75rem; color:#64748b;">
                        Configure certificate fields, signatory credentials, and calibrate print alignment directly on pre-printed paper.
                    </p>
                </div>
                <div style="display:flex; align-items:center; gap:0.6rem; flex-wrap:wrap;">
                    <div style="display:flex; align-items:center; gap:0.35rem;">
                        <button type="button" class="btn btn-secondary btn-sm ct-btn-jump" data-target="ctBackgroundSection" style="font-size:0.72rem; padding:0.25rem 0.55rem; font-weight:700; display:inline-flex; align-items:center; gap:0.3rem;">
                            ${uiIcon('eye', { size: 12, frame: false })} Background
                        </button>
                        <button type="button" class="btn btn-secondary btn-sm ct-btn-jump" data-target="ctFieldGridSection" style="font-size:0.72rem; padding:0.25rem 0.55rem; font-weight:700; display:inline-flex; align-items:center; gap:0.3rem;">
                            ${uiIcon('settings', { size: 12, frame: false })} Fields
                        </button>
                        <button type="button" class="btn btn-secondary btn-sm ct-btn-jump" data-target="ctSignatorySection" style="font-size:0.72rem; padding:0.25rem 0.55rem; font-weight:700; display:inline-flex; align-items:center; gap:0.3rem;">
                            ${uiIcon('edit', { size: 12, frame: false })} Signatory
                        </button>
                        <button type="button" class="btn btn-secondary btn-sm ct-btn-jump" data-target="ctAlignmentCanvasSection" style="font-size:0.72rem; padding:0.25rem 0.55rem; font-weight:700; display:inline-flex; align-items:center; gap:0.3rem;">
                            ${uiIcon('sliders', { size: 12, frame: false })} Canvas
                        </button>
                    </div>
                    <div style="display:flex; align-items:center; gap:0.4rem;">
                        <label class="ct-filter-label" style="margin:0;">Orientation:</label>
                        <select class="ct-filter-select" id="ctOrientationSelect" style="width:auto;">
                            <option value="landscape" ${ctConfig.orientation==='landscape'?'selected':''}>A4 Landscape (297×210 mm)</option>
                            <option value="portrait" ${ctConfig.orientation==='portrait'?'selected':''}>A4 Portrait (210×297 mm)</option>
                        </select>
                    </div>
                </div>
            </div>
        </div>

        <!-- Certificate Background Image (preview-only reference layer) -->
        <details class="ct-collapsible-section ct-bg-section" id="ctBackgroundSection" ${ctBgSectionOpen ? 'open' : ''}>
            <summary class="ct-collapsible-summary">
                <span class="ct-collapsible-heading">
                    <span class="ct-collapsible-chevron" aria-hidden="true">${uiIcon('chevronRight', { size: 13, frame: false })}</span>
                    <span class="ct-collapsible-title" style="display:inline-flex; align-items:center; gap:0.4rem;">${uiIcon('eye', { size: 15, frame: false })} Certificate Background Image</span>
                </span>
                <span class="ct-collapsible-meta">
                    <span class="ct-collapsible-state ${hasBg ? 'is-ready' : 'is-empty'}" id="ctBgStateBadge">${hasBg ? `${uiIcon('check', { size: 12, frame: false })} Image Uploaded` : 'No image uploaded'}</span>
                    <span class="ct-bg-preview-badge">${uiIcon('eye', { size: 12, frame: false })} PREVIEW ONLY</span>
                </span>
            </summary>

            <div class="ct-collapsible-body">
                <p class="ct-collapsible-desc">
                    Upload a scan or photo of the already pre-printed certificate. It is shown behind your fields in Field Configuration and Live Preview so you can align text accurately.
                </p>

                <div class="ct-bg-upload-grid">
                    <div class="ct-bg-thumb" style="aspect-ratio:${dims.w} / ${dims.h};">
                        ${hasBg
                            ? `<img src="${escCT(bgSrc)}" alt="Certificate background preview" onerror="this.style.display='none';this.parentElement.classList.add('is-broken');" />`
                            : `<div class="ct-bg-thumb-empty">
                                    <span style="display:inline-flex; color:var(--primary);">${uiIcon('upload', { size: 24 })}</span>
                                    <span>No background image uploaded</span>
                                    <span style="font-size:0.68rem; color:#94a3b8;">JPG, JPEG or PNG</span>
                               </div>`}
                        <span class="ct-bg-thumb-badge">A4 ${ctConfig.orientation === 'portrait' ? 'Portrait' : 'Landscape'}</span>
                    </div>

                    <div class="ct-bg-controls">
                        <div class="ct-bg-status ${hasBg ? 'has-image' : ''}" style="display:flex; align-items:center; gap:0.35rem;">
                            ${hasBg ? `${uiIcon('check', { size: 13, frame: false })} ${escCT(getBackgroundMetaSummary())}` : 'No reference image configured. Certificates without a background continue to work normally.'}
                        </div>
                        <div class="ct-bg-fit-note">
                            ${hasBg
                                ? escCT(getBackgroundFitNote())
                                : `Accepted formats: JPG, JPEG and PNG. The image is fitted to A4 ${ctConfig.orientation} (${dims.w} × ${dims.h} mm) without distortion.`}
                        </div>

                        <div class="ct-bg-actions">
                            <label for="ctBgFileInput" class="btn btn-primary btn-sm" style="cursor:pointer; font-weight:700; font-size:0.76rem; margin:0; display:inline-flex; align-items:center; gap:0.35rem;">
                                ${hasBg ? `${uiIcon('refresh', { size: 13, frame: false })} Replace Image` : `${uiIcon('upload', { size: 13, frame: false })} Upload Background Image`}
                            </label>
                            <input type="file" id="ctBgFileInput" accept=".jpg,.jpeg,.png,image/jpeg,image/png" style="display:none;" />
                            ${hasBg ? `<button type="button" class="btn btn-danger btn-sm" id="ctBtnRemoveBg" style="font-size:0.74rem; font-weight:700; padding:0.3rem 0.7rem; display:inline-flex; align-items:center; gap:0.3rem;">${uiIcon('trash', { size: 12, frame: false })} Remove Image</button>` : ''}
                        </div>

                        <div class="ct-bg-note" style="display:flex; align-items:flex-start; gap:0.4rem;">
                            <span style="display:inline-flex; flex-shrink:0; margin-top:2px;">${uiIcon('lock', { size: 13, frame: false })}</span>
                            <span>This image is a visual reference only. It is stored with this certificate configuration and is excluded from individual print, bulk print, PDF, and all printer output. The actual pre-printed certificate paper supplies the design.</span>
                        </div>
                    </div>
                </div>
            </div>
        </details>

        <!-- 1. Certificate Fields Grid -->
        <div id="ctFieldGridSection" class="ct-field-grid">
            ${fields.map(([key, cfg]) => {
                const meta = fieldMetadata[key] || { label: key, sample: key };
                const summary = `${cfg.fontSize}pt • ${cfg.textAlign} • (${cfg.x}, ${cfg.y})mm`;

                return `
                    <div class="ct-compact-field-card ${cfg.enabled ? '' : 'is-disabled'}" id="ctFldCard_${key}">
                        <div class="ct-compact-field-left">
                            <label class="ct-toggle-switch">
                                <input type="checkbox" class="ct-fld-enable-chk" data-field="${key}" ${cfg.enabled ? 'checked' : ''} />
                                <span class="ct-toggle-slider"></span>
                            </label>
                            <div>
                                <div class="ct-compact-field-title">${meta.label}</div>
                                <div class="ct-compact-field-summary" id="ctFldSum_${key}">${summary}</div>
                            </div>
                        </div>

                        <div style="display:flex; align-items:center; gap:0.5rem;">
                            <button type="button" class="btn btn-secondary btn-sm ct-btn-edit-field" data-field="${key}" style="font-size:0.72rem; padding:0.25rem 0.6rem; font-weight:700; display:inline-flex; align-items:center; gap:0.3rem;">
                                ${uiIcon('edit', { size: 12, frame: false })} Edit
                            </button>
                            <button type="button" class="ct-card-dots-btn ct-btn-reset-field row-icon-btn" data-field="${key}" title="Reset to default" aria-label="Reset ${meta.label} to default">
                                ${uiIcon('refresh', { size: 13, frame: false })}
                            </button>
                        </div>
                    </div>
                `;
            }).join('')}
        </div>

        <!-- 2. Consolidated Signatory & Date Controls -->
        <details class="ct-collapsible-section ct-sign-section" id="ctSignatorySection" style="margin-top:1.25rem;" ${ctSigSectionOpen ? 'open' : ''}>
            <summary class="ct-collapsible-summary">
                <span class="ct-collapsible-heading">
                    <span class="ct-collapsible-chevron" aria-hidden="true">${uiIcon('chevronRight', { size: 13, frame: false })}</span>
                    <span class="ct-collapsible-title" style="display:inline-flex; align-items:center; gap:0.4rem;">${uiIcon('edit', { size: 15, frame: false })} Signature Details</span>
                </span>
                <span class="ct-collapsible-meta">
                    <span class="ct-collapsible-state ${hasSignatureInfo ? 'is-ready' : 'is-empty'}" id="ctSigStateBadge">${hasSignatureInfo ? `${uiIcon('check', { size: 12, frame: false })} Configured` : 'Not configured'}</span>
                </span>
            </summary>

            <div class="ct-collapsible-body">
                <p class="ct-collapsible-desc">
                    Configure official signatory name, designation, event date, and optional digital signature image. Position them with the fields above or on the canvas below.
                </p>

                <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:0.85rem; margin-bottom:1rem;">
                    <div class="ct-form-group">
                        <label class="ct-filter-label" style="display:block; margin-bottom:0.35rem;">Signatory Name</label>
                        <input type="text" class="ct-input" id="ctSignNameInp" placeholder="e.g. Principal / Secretary Name" value="${escCT(ctConfig.signatoryName)}" style="width:100%;" />
                    </div>

                    <div class="ct-form-group">
                        <label class="ct-filter-label" style="display:block; margin-bottom:0.35rem;">Official Designation</label>
                        <input type="text" class="ct-input" id="ctSignDesigInp" placeholder="e.g. Principal / General Secretary" value="${escCT(ctConfig.signatoryDesig)}" style="width:100%;" />
                    </div>

                    <div class="ct-form-group">
                        <label class="ct-filter-label" style="display:block; margin-bottom:0.35rem;">Event Date (on Certificate)</label>
                        <input type="date" class="ct-input" id="ctDateInp" value="${ctConfig.eventDate || ''}" style="width:100%;" />
                    </div>
                </div>

                <div style="display:flex; gap:1.5rem; align-items:center; flex-wrap:wrap; margin-bottom:1rem; padding:0.75rem; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px;">
                    <label style="display:flex; align-items:center; gap:0.5rem; font-size:0.82rem; font-weight:700; color:#334155; cursor:pointer; margin:0;">
                        <input type="checkbox" id="ctDateEnableChk" ${ctConfig.dateEnabled ? 'checked' : ''} style="accent-color:#4f46e5; width:16px; height:16px; cursor:pointer;" />
                        <span>Print Date on Certificate</span>
                    </label>
                    <label style="display:flex; align-items:center; gap:0.5rem; font-size:0.82rem; font-weight:700; color:#334155; cursor:pointer; margin:0;">
                        <input type="checkbox" id="ctSigEnableChk" ${ctConfig.signatureEnabled ? 'checked' : ''} style="accent-color:#4f46e5; width:16px; height:16px; cursor:pointer;" />
                        <span>Print Digital Signature</span>
                    </label>
                </div>

                <div id="ctSigUploadWrap" class="${ctConfig.signatureEnabled ? '' : 'ct-hidden'}" style="padding:0.9rem; background:#f8fafc; border:1.5px dashed #cbd5e1; border-radius:10px;">
                    <label class="ct-filter-label" style="display:block; margin-bottom:0.4rem;">Signature Image (PNG with transparent background preferred, max 2MB)</label>
                    <div style="display:flex; align-items:center; gap:1rem; flex-wrap:wrap;">
                        <div id="ctSigImgPreviewBox" style="width:130px; height:60px; background:#fff; border:1px solid #cbd5e1; border-radius:6px; display:flex; align-items:center; justify-content:center; overflow:hidden;">
                            ${ctConfig.signatureImage
                                ? `<img src="${ctConfig.signatureImage}" style="max-width:100%; max-height:100%; object-fit:contain;" alt="Signature" />`
                                : `<span style="font-size:0.7rem; color:#94a3b8; font-weight:600;">No Image Uploaded</span>`}
                        </div>
                        <div style="display:flex; flex-direction:column; gap:0.4rem;">
                            <label class="btn btn-secondary btn-sm" style="cursor:pointer; font-weight:700; font-size:0.75rem; margin:0; display:inline-flex; align-items:center; gap:0.35rem;">
                                ${uiIcon('upload', { size: 13, frame: false })} Choose Image
                                <input type="file" id="ctSigFileInput" accept="image/png,image/jpeg" style="display:none;" />
                            </label>
                            ${ctConfig.signatureImage ? `<button type="button" class="btn btn-danger btn-sm" id="ctBtnRemoveSigImg" style="font-size:0.72rem; padding:0.25rem 0.5rem; display:inline-flex; align-items:center; gap:0.25rem;">${uiIcon('close', { size: 12, frame: false })} Remove</button>` : ''}
                        </div>
                    </div>
                </div>
            </div>
        </details>

        <!-- 3. Alignment Canvas Section -->
        <div class="ct-filter-card" id="ctAlignmentCanvasSection" style="margin-top:1.25rem;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem; margin-bottom:1rem;">
                <div>
                    <h4 style="margin:0; font-size:0.95rem; font-weight:800; color:#0f172a; display:inline-flex; align-items:center; gap:0.4rem;">${uiIcon('sliders', { size: 16, frame: false })} Alignment Canvas</h4>
                    <p style="margin:0.2rem 0 0 0; font-size:0.75rem; color:#64748b;">
                        A4 Paper Size: <strong>${dims.w} × ${dims.h} mm (${ctConfig.orientation.toUpperCase()})</strong>.
                        Drag labels directly on the canvas below, or use each field's Edit button for exact values.
                        ${hasBg ? `<br /><strong style="color:#7c3aed;">Your uploaded certificate design is visible behind every field — preview only, never printed.</strong>` : ''}
                    </p>
                </div>
                <div style="display:flex; gap:0.5rem;">
                    <button type="button" class="btn btn-secondary btn-sm" id="ctBtnAlignTestPrint" style="font-weight:700; font-size:0.75rem; display:inline-flex; align-items:center; gap:0.35rem;">
                        ${uiIcon('printer', { size: 13, frame: false })} Test Print
                    </button>
                    <button type="button" class="btn btn-primary btn-sm" id="ctBtnSaveAlignmentTop" style="font-weight:700; font-size:0.75rem; background:#4f46e5; border-color:#4f46e5; display:inline-flex; align-items:center; gap:0.35rem;">
                        ${uiIcon('check', { size: 13, frame: false })} Save Configuration
                    </button>
                </div>
            </div>

            <div class="ct-alignment-wrap">
                <div class="ct-a4-screen" id="ctA4Canvas" data-portrait="${ctConfig.orientation==='portrait'}">
                    ${hasBg
                        ? buildPreviewBackgroundHTML()
                        : `<div class="ct-a4-canvas-bg-text">[ Pre-printed paper background — only text is printed ]</div>`}
                    ${buildCanvasElements()}
                </div>
            </div>
        </div>

        <!-- 4. Global Bottom Action Bar -->
        <div style="display:flex; justify-content:flex-end; align-items:center; margin-top:1.25rem; flex-wrap:wrap; gap:0.75rem;">
            <div style="display:flex; gap:0.5rem;">
                <button type="button" class="btn btn-secondary btn-sm" id="ctBtnAlignTestPrintBottom" style="font-weight:700; font-size:0.75rem; display:inline-flex; align-items:center; gap:0.35rem;">
                    ${uiIcon('printer', { size: 13, frame: false })} Test Print
                </button>
                <button type="button" class="btn btn-primary btn-sm" id="ctBtnSaveAllConfig" style="font-weight:700; font-size:0.75rem; background:#4f46e5; border-color:#4f46e5; display:inline-flex; align-items:center; gap:0.35rem;">
                    ${uiIcon('check', { size: 13, frame: false })} Save Configuration
                </button>
            </div>
        </div>
    `;

    // Quick anchor jump links (open collapsed sections before scrolling)
    panel.querySelectorAll('.ct-btn-jump').forEach(btn => {
        btn.addEventListener('click', () => {
            const target = document.getElementById(btn.dataset.target);
            if (!target) return;
            if (target.tagName === 'DETAILS') target.open = true;
            target.scrollIntoView({ behavior: 'smooth' });
        });
    });

    // Remember independently expanded/collapsed section state for re-renders
    document.getElementById('ctBackgroundSection')?.addEventListener('toggle', e => {
        ctBgSectionOpen = e.target.open;
    });
    document.getElementById('ctSignatorySection')?.addEventListener('toggle', e => {
        ctSigSectionOpen = e.target.open;
    });

    // Orientation selector
    document.getElementById('ctOrientationSelect')?.addEventListener('change', e => {
        ctConfig.orientation = e.target.value;
        saveCTConfig();
        renderConfigTab(panel);
        showCTToast(`Orientation changed to A4 ${e.target.value}`, 'success');
    });

    // Certificate background upload / replace / remove (preview-only)
    document.getElementById('ctBgFileInput')?.addEventListener('change', e => {
        const file = e.target.files?.[0];
        e.target.value = ''; // allow choosing the same file again after removal
        if (file) {
            ctBgSectionOpen = true;
            handleBackgroundImageUpload(file, panel);
        }
    });
    document.getElementById('ctBtnRemoveBg')?.addEventListener('click', () => {
        ctBgSectionOpen = true;
        removeBackgroundImage(panel);
    });

    // Helper to refresh canvas without wiping the whole configuration UI
    const refreshCanvasView = () => {
        const canvas = document.getElementById('ctA4Canvas');
        if (canvas) {
            canvas.innerHTML = `
                ${hasBackgroundImage()
                    ? buildPreviewBackgroundHTML()
                    : `<div class="ct-a4-canvas-bg-text">[ Pre-printed paper background — only text is printed ]</div>`}
                ${buildCanvasElements()}
            `;
            setupCanvasDrag();
        }
    };

    // Field enabled checkbox toggles in grid
    panel.querySelectorAll('.ct-fld-enable-chk').forEach(chk => {
        chk.addEventListener('change', e => {
            const fld = e.target.dataset.field;
            ctConfig.fields[fld].enabled = e.target.checked;
            const card = document.getElementById(`ctFldCard_${fld}`);
            if (card) card.classList.toggle('is-disabled', !e.target.checked);

            if (fld === 'date') {
                ctConfig.dateEnabled = e.target.checked;
                const dChk = document.getElementById('ctDateEnableChk');
                if (dChk) dChk.checked = e.target.checked;
            }
            if (fld === 'signature') {
                ctConfig.signatureEnabled = e.target.checked;
                const sChk = document.getElementById('ctSigEnableChk');
                if (sChk) sChk.checked = e.target.checked;
                const wrap = document.getElementById('ctSigUploadWrap');
                if (wrap) wrap.classList.toggle('ct-hidden', !e.target.checked);
            }

            saveCTConfig();
            refreshCanvasView();
        });
    });

    // Field edit buttons
    panel.querySelectorAll('.ct-btn-edit-field').forEach(btn => {
        btn.addEventListener('click', () => {
            const fld = btn.dataset.field;
            openEditFieldModal(fld);
        });
    });

    // Field reset buttons
    panel.querySelectorAll('.ct-btn-reset-field').forEach(btn => {
        btn.addEventListener('click', () => {
            const fld = btn.dataset.field;
            const def = getDefaultConfig().fields[fld];
            if (def) {
                ctConfig.fields[fld] = { ...def };
                saveCTConfig();
                renderConfigTab(panel);
                showCTToast(`Reset ${fieldMetadata[fld]?.label || fld} to default`, 'info');
            }
        });
    });

    // Keep the collapsed Signature Details indicator in sync with live inputs
    const updateSignatureSectionBadge = () => {
        const badge = document.getElementById('ctSigStateBadge');
        if (!badge) return;
        const configured = !!(ctConfig.signatureImage || ctConfig.signatoryName || ctConfig.signatoryDesig);
        badge.innerHTML = configured ? `${uiIcon('check', { size: 12, frame: false })} Configured` : 'Not configured';
        badge.classList.toggle('is-ready', configured);
        badge.classList.toggle('is-empty', !configured);
    };

    // Signatory name and designation live inputs
    document.getElementById('ctSignNameInp')?.addEventListener('input', e => {
        ctConfig.signatoryName = e.target.value.trim();
        const canvasElem = document.getElementById('ctCanvasElem_signatoryName');
        if (canvasElem) canvasElem.textContent = ctConfig.signatoryName || fieldMetadata.signatoryName.sample;
        updateSignatureSectionBadge();
    });

    document.getElementById('ctSignDesigInp')?.addEventListener('input', e => {
        ctConfig.signatoryDesig = e.target.value.trim();
        const canvasElem = document.getElementById('ctCanvasElem_signatoryDesig');
        if (canvasElem) canvasElem.textContent = ctConfig.signatoryDesig || fieldMetadata.signatoryDesig.sample;
        updateSignatureSectionBadge();
    });

    document.getElementById('ctDateInp')?.addEventListener('change', e => {
        ctConfig.eventDate = e.target.value;
        const canvasElem = document.getElementById('ctCanvasElem_date');
        if (canvasElem) canvasElem.textContent = ctConfig.eventDate ? formatSimpleDate(ctConfig.eventDate) : (fieldMetadata.date.sample || '12-Jan-2026');
    });

    // Signatory card checkbox toggles
    document.getElementById('ctDateEnableChk')?.addEventListener('change', e => {
        ctConfig.dateEnabled = e.target.checked;
        ctConfig.fields.date.enabled = e.target.checked;
        const gridChk = document.querySelector(`.ct-fld-enable-chk[data-field="date"]`);
        if (gridChk) gridChk.checked = e.target.checked;
        const card = document.getElementById('ctFldCard_date');
        if (card) card.classList.toggle('is-disabled', !e.target.checked);
        saveCTConfig();
        refreshCanvasView();
    });

    document.getElementById('ctSigEnableChk')?.addEventListener('change', e => {
        ctConfig.signatureEnabled = e.target.checked;
        ctConfig.fields.signature.enabled = e.target.checked;
        const gridChk = document.querySelector(`.ct-fld-enable-chk[data-field="signature"]`);
        if (gridChk) gridChk.checked = e.target.checked;
        const card = document.getElementById('ctFldCard_signature');
        if (card) card.classList.toggle('is-disabled', !e.target.checked);
        const wrap = document.getElementById('ctSigUploadWrap');
        if (wrap) wrap.classList.toggle('ct-hidden', !e.target.checked);
        saveCTConfig();
        refreshCanvasView();
    });

    // Signature image file upload
    document.getElementById('ctSigFileInput')?.addEventListener('change', e => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > 2 * 1024 * 1024) {
            if (window.showToast) window.showToast('Signature image too large. Max allowed is 2MB.', 'warning');
            else window.customAlert?.('Signature image too large. Max allowed is 2MB.', 'File Too Large');
            return;
        }
        const reader = new FileReader();
        reader.onload = ev => {
            ctConfig.signatureImage = ev.target.result;
            saveCTConfig();
            ctSigSectionOpen = true;
            renderConfigTab(panel);
            showCTToast('Signature image uploaded!', 'success');
        };
        reader.readAsDataURL(file);
    });

    // Remove signature image
    document.getElementById('ctBtnRemoveSigImg')?.addEventListener('click', () => {
        ctConfig.signatureImage = null;
        saveCTConfig();
        ctSigSectionOpen = true;
        renderConfigTab(panel);
        showCTToast('Signature image removed.', 'info');
    });

    // Save All handler
    const saveAllConfiguration = () => {
        ctConfig.signatoryName  = document.getElementById('ctSignNameInp')?.value.trim() || '';
        ctConfig.signatoryDesig = document.getElementById('ctSignDesigInp')?.value.trim() || '';
        ctConfig.eventDate      = document.getElementById('ctDateInp')?.value || '';
        ctConfig.dateEnabled    = document.getElementById('ctDateEnableChk')?.checked || false;
        ctConfig.signatureEnabled = document.getElementById('ctSigEnableChk')?.checked || false;

        saveCTConfig();
        showCTToast('Certificate configuration saved successfully!', 'success');
    };

    document.getElementById('ctBtnSaveAllConfig')?.addEventListener('click', saveAllConfiguration);
    document.getElementById('ctBtnSaveAlignmentTop')?.addEventListener('click', saveAllConfiguration);

    // Test print handler
    const triggerTestPrint = () => {
        const dummySample = {
            studentName: 'Sample Student Name',
            chestNumber: '101',
            programName: 'Sample Competition Program',
            position: 'First',
            positionNum: 1,
            teamName: 'Sample Team',
            programType: 'Individual'
        };
        executePrint([dummySample]);
    };

    document.getElementById('ctBtnAlignTestPrint')?.addEventListener('click', triggerTestPrint);
    document.getElementById('ctBtnAlignTestPrintBottom')?.addEventListener('click', triggerTestPrint);

    // Initialize Canvas Drag
    setTimeout(() => setupCanvasDrag(), 50);
}

// Modal for editing single field
function openEditFieldModal(fieldKey) {
    const existing = document.getElementById('ctEditFieldModal');
    if (existing) existing.remove();

    const cfg = ctConfig.fields[fieldKey];
    const meta = fieldMetadata[fieldKey] || { label: fieldKey, sample: fieldKey };
    const dims = getDims();

    const fonts = ['Arial', 'Georgia', 'Times New Roman', 'Verdana', 'Trebuchet MS', 'Courier New', 'Palatino Linotype', 'Garamond', 'Poppins', 'Cinzel'];

    const modal = document.createElement('div');
    modal.id = 'ctEditFieldModal';
    modal.className = 'ct-modal-overlay';
    modal.innerHTML = `
        <div class="ct-modal" style="max-width:500px;">
            <div class="ct-modal-header">
                <h3 style="margin:0; font-size:1rem; font-weight:800; color:#0f172a; display:inline-flex; align-items:center; gap:0.4rem;">${uiIcon('settings', { size: 16, frame: false })} Style & Position: ${meta.label}</h3>
                <button class="ct-modal-close" id="ctEditFieldClose" aria-label="Close" style="display:inline-flex;align-items:center;justify-content:center;">${uiIcon('close', { size: 15, frame: false })}</button>
            </div>
            <div class="ct-modal-body">
                <!-- Live Preview of this field -->
                <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:1rem; text-align:center; margin-bottom:1rem; overflow:hidden;">
                    <div style="font-size:0.7rem; color:#94a3b8; font-weight:700; margin-bottom:0.5rem; text-transform:uppercase;">Live Field Preview</div>
                    <div id="ctFieldLivePreview" style="
                        font-size:${cfg.fontSize}px;
                        font-family:${cfg.fontFamily};
                        font-weight:${cfg.fontWeight};
                        color:${cfg.color};
                        text-align:${cfg.textAlign};
                        white-space:nowrap;
                    ">${meta.sample}</div>
                </div>

                <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.75rem;">
                    <div class="ct-form-group">
                        <label class="ct-label">X Position (mm from left)</label>
                        <input type="number" class="ct-input" id="ctInpX" value="${cfg.x}" min="0" max="${dims.w}" step="0.5" />
                    </div>
                    <div class="ct-form-group">
                        <label class="ct-label">Y Position (mm from top)</label>
                        <input type="number" class="ct-input" id="ctInpY" value="${cfg.y}" min="0" max="${dims.h}" step="0.5" />
                    </div>
                </div>

                <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.75rem; margin-top:0.75rem;">
                    <div class="ct-form-group">
                        <label class="ct-label">Font Size (pt)</label>
                        <input type="number" class="ct-input" id="ctInpSize" value="${cfg.fontSize}" min="6" max="72" />
                    </div>
                    <div class="ct-form-group">
                        <label class="ct-label">Font Family</label>
                        <select class="ct-select" id="ctInpFont">
                            ${fonts.map(f => `<option value="${f}" ${cfg.fontFamily===f?'selected':''}>${f}</option>`).join('')}
                        </select>
                    </div>
                </div>

                <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:0.75rem; margin-top:0.75rem;">
                    <div class="ct-form-group">
                        <label class="ct-label">Weight</label>
                        <select class="ct-select" id="ctInpWeight">
                            <option value="normal" ${cfg.fontWeight==='normal'?'selected':''}>Normal</option>
                            <option value="bold" ${cfg.fontWeight==='bold'?'selected':''}>Bold</option>
                        </select>
                    </div>
                    <div class="ct-form-group">
                        <label class="ct-label">Align</label>
                        <select class="ct-select" id="ctInpAlign">
                            <option value="left" ${cfg.textAlign==='left'?'selected':''}>Left</option>
                            <option value="center" ${cfg.textAlign==='center'?'selected':''}>Center</option>
                            <option value="right" ${cfg.textAlign==='right'?'selected':''}>Right</option>
                        </select>
                    </div>
                    <div class="ct-form-group">
                        <label class="ct-label">Color</label>
                        <input type="color" class="ct-input-color" id="ctInpColor" value="${cfg.color}" style="width:100%; height:35px;" />
                    </div>
                </div>
            </div>
            <div class="ct-modal-footer">
                <button class="btn btn-secondary btn-sm" id="ctEditFieldCancel">Cancel</button>
                <button class="btn btn-primary btn-sm" id="ctEditFieldSave" style="font-weight:700; background:#4f46e5; border-color:#4f46e5;">Save Changes</button>
            </div>
        </div>
    `;

    document.body.appendChild(modal);

    const updatePreview = () => {
        const prev = document.getElementById('ctFieldLivePreview');
        if (!prev) return;
        prev.style.fontSize = `${document.getElementById('ctInpSize')?.value || 16}px`;
        prev.style.fontFamily = document.getElementById('ctInpFont')?.value || 'Arial';
        prev.style.fontWeight = document.getElementById('ctInpWeight')?.value || 'normal';
        prev.style.textAlign = document.getElementById('ctInpAlign')?.value || 'center';
        prev.style.color = document.getElementById('ctInpColor')?.value || '#000000';
    };

    ['ctInpSize', 'ctInpFont', 'ctInpWeight', 'ctInpAlign', 'ctInpColor'].forEach(id => {
        document.getElementById(id)?.addEventListener('input', updatePreview);
        document.getElementById(id)?.addEventListener('change', updatePreview);
    });

    const close = () => modal.remove();
    document.getElementById('ctEditFieldClose')?.addEventListener('click', close);
    document.getElementById('ctEditFieldCancel')?.addEventListener('click', close);
    modal.addEventListener('click', e => { if (e.target === modal) close(); });

    document.getElementById('ctEditFieldSave')?.addEventListener('click', () => {
        cfg.x          = parseFloat(document.getElementById('ctInpX')?.value) || 0;
        cfg.y          = parseFloat(document.getElementById('ctInpY')?.value) || 0;
        cfg.fontSize   = parseInt(document.getElementById('ctInpSize')?.value) || 14;
        cfg.fontFamily = document.getElementById('ctInpFont')?.value || 'Arial';
        cfg.fontWeight = document.getElementById('ctInpWeight')?.value || 'normal';
        cfg.textAlign  = document.getElementById('ctInpAlign')?.value || 'center';
        cfg.color      = document.getElementById('ctInpColor')?.value || '#000000';

        saveCTConfig();
        close();
        renderActiveTab();
        showCTToast(`Saved settings for ${meta.label}`, 'success');
    });
}

// ─────────────────────────────────────────────
// COMPATIBILITY HANDLERS FOR PREVIOUS SEPARATE TABS
// ─────────────────────────────────────────────
function renderSignatoryTab(panel) {
    ctActiveTab = 'config';
    renderConfigTab(panel);
    setTimeout(() => {
        document.getElementById('ctSignatorySection')?.scrollIntoView({ behavior: 'smooth' });
    }, 80);
}

function renderAlignmentTab(panel) {
    ctActiveTab = 'config';
    renderConfigTab(panel);
    setTimeout(() => {
        document.getElementById('ctAlignmentCanvasSection')?.scrollIntoView({ behavior: 'smooth' });
    }, 80);
}

function buildCanvasElements() {
    const dims = getDims();
    return Object.entries(ctConfig.fields)
        .filter(([, c]) => c.enabled)
        .map(([key, cfg]) => {
            const xPct = (cfg.x / dims.w * 100).toFixed(2);
            const yPct = (cfg.y / dims.h * 100).toFixed(2);
            let sampleText = fieldMetadata[key]?.sample || key;
            if (key === 'signatoryName' && ctConfig.signatoryName) sampleText = ctConfig.signatoryName;
            if (key === 'signatoryDesig' && ctConfig.signatoryDesig) sampleText = ctConfig.signatoryDesig;
            if (key === 'date') sampleText = ctConfig.eventDate ? formatSimpleDate(ctConfig.eventDate) : (fieldMetadata.date.sample || '12-Jan-2026');

            if (key === 'signature' && ctConfig.signatureImage) {
                return `
                    <div class="ct-drag-field" id="ctCanvasElem_${key}" data-field="${key}" style="
                        left: ${xPct}%;
                        top: ${yPct}%;
                        transform: translate(${cfg.textAlign==='center'?'-50%':cfg.textAlign==='right'?'-100%':'0'}, -50%);
                        padding: 2px 4px;
                    ">
                        <img src="${ctConfig.signatureImage}" style="height:${Math.max(16, cfg.fontSize * 0.8)}px; object-fit:contain; pointer-events:none; display:block;" alt="Signature" />
                    </div>
                `;
            }

            return `
                <div class="ct-drag-field" id="ctCanvasElem_${key}" data-field="${key}" style="
                    left: ${xPct}%;
                    top: ${yPct}%;
                    font-size: ${Math.max(9, cfg.fontSize * 0.42)}px;
                    font-family: ${cfg.fontFamily};
                    font-weight: ${cfg.fontWeight};
                    text-align: ${cfg.textAlign};
                    color: ${cfg.color};
                    transform: translate(${cfg.textAlign==='center'?'-50%':cfg.textAlign==='right'?'-100%':'0'}, -50%);
                ">
                    ${escCT(sampleText)}
                </div>
            `;
        }).join('');
}

function updateCanvasElement(fld) {
    const el = document.getElementById(`ctCanvasElem_${fld}`);
    if (!el) return;
    const cfg = ctConfig.fields[fld];
    const dims = getDims();
    el.style.left = (cfg.x / dims.w * 100).toFixed(2) + '%';
    el.style.top  = (cfg.y / dims.h * 100).toFixed(2) + '%';
    el.style.fontSize = Math.max(9, cfg.fontSize * 0.42) + 'px';
    el.style.fontFamily = cfg.fontFamily;
    el.style.fontWeight = cfg.fontWeight;
    el.style.textAlign = cfg.textAlign;
    el.style.color = cfg.color;
    el.style.transform = `translate(${cfg.textAlign==='center'?'-50%':cfg.textAlign==='right'?'-100%':'0'}, -50%)`;

    if (fld === 'signature' && ctConfig.signatureImage) {
        const img = el.querySelector('img');
        if (img) img.style.height = `${Math.max(16, cfg.fontSize * 0.8)}px`;
    }
}

function setupCanvasDrag() {
    const canvas = document.getElementById('ctA4Canvas');
    if (!canvas) return;
    const dims = getDims();

    canvas.querySelectorAll('.ct-drag-field').forEach(el => {
        el.addEventListener('mousedown', onDragStart);
        el.addEventListener('touchstart', onDragStart, { passive: false });
    });

    function onDragStart(e) {
        e.preventDefault();
        const fld = e.currentTarget.dataset.field;
        const rect = canvas.getBoundingClientRect();
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;

        ctDragState = {
            field: fld,
            startX: clientX,
            startY: clientY,
            startMm: { x: ctConfig.fields[fld].x, y: ctConfig.fields[fld].y },
            canvasW: rect.width,
            canvasH: rect.height
        };

        document.addEventListener('mousemove', onDragMove);
        document.addEventListener('mouseup', onDragEnd);
        document.addEventListener('touchmove', onDragMove, { passive: false });
        document.addEventListener('touchend', onDragEnd);
    }

    function onDragMove(e) {
        if (!ctDragState.field) return;
        e.preventDefault();
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        const dxPx = clientX - ctDragState.startX;
        const dyPx = clientY - ctDragState.startY;
        const dxMm = (dxPx / ctDragState.canvasW) * dims.w;
        const dyMm = (dyPx / ctDragState.canvasH) * dims.h;

        const newX = Math.max(0, Math.min(dims.w, ctDragState.startMm.x + dxMm));
        const newY = Math.max(0, Math.min(dims.h, ctDragState.startMm.y + dyMm));

        ctConfig.fields[ctDragState.field].x = Math.round(newX * 10) / 10;
        ctConfig.fields[ctDragState.field].y = Math.round(newY * 10) / 10;

        updateCanvasElement(ctDragState.field);

        const xInp = document.querySelector(`.ct-c-x[data-field="${ctDragState.field}"]`);
        const yInp = document.querySelector(`.ct-c-y[data-field="${ctDragState.field}"]`);
        if (xInp) xInp.value = ctConfig.fields[ctDragState.field].x;
        if (yInp) yInp.value = ctConfig.fields[ctDragState.field].y;

        const sumEl = document.getElementById(`ctFldSum_${ctDragState.field}`);
        if (sumEl) {
            sumEl.textContent = `${ctConfig.fields[ctDragState.field].fontSize}pt • ${ctConfig.fields[ctDragState.field].textAlign} • (${ctConfig.fields[ctDragState.field].x}, ${ctConfig.fields[ctDragState.field].y})mm`;
        }
    }

    function onDragEnd() {
        if (ctDragState.field) {
            saveCTConfig();
        }
        ctDragState.field = null;
        document.removeEventListener('mousemove', onDragMove);
        document.removeEventListener('mouseup', onDragEnd);
        document.removeEventListener('touchmove', onDragMove);
        document.removeEventListener('touchend', onDragEnd);
    }
}

// ─────────────────────────────────────────────
// TAB 5: LIVE PREVIEW
// ─────────────────────────────────────────────
function renderPreviewTab(panel) {
    const list = getEffectiveRecipients();
    const hasBg = hasBackgroundImage();
    const currentSample = list[0] || {
        studentName: 'Ahmed Ali',
        chestNumber: '101',
        programName: 'Qasida Recitation',
        position: 'First',
        positionNum: 1,
        teamName: 'Kiswa Team'
    };

    panel.innerHTML = `
        <div class="ct-filter-card" style="margin-bottom:1rem;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem;">
                <div style="display:flex; align-items:center; gap:0.75rem;">
                    <label class="ct-filter-label" style="margin:0;">Recipient:</label>
                    <select class="ct-filter-select" id="ctPreviewSelector" style="min-width:240px;">
                        ${list.map((r, i) => `<option value="${i}">${escCT(r.studentName)} — ${escCT(r.programName)} (${r.position})</option>`).join('')}
                    </select>
                </div>
                <div style="display:flex; gap:0.5rem; align-items:center;">
                    ${hasBg ? `<span class="ct-bg-preview-badge" style="font-size:0.65rem;">${uiIcon('eye', { size: 12, frame: false })} BACKGROUND: PREVIEW ONLY</span>` : ''}
                    <button class="btn btn-primary btn-sm" id="ctBtnPrintThisPreview" style="font-weight:700; font-size:0.75rem; background:#4f46e5; border-color:#4f46e5; display:inline-flex; align-items:center; gap:0.35rem;">
                        ${uiIcon('printer', { size: 13, frame: false })} Print This Certificate
                    </button>
                </div>
            </div>
        </div>

        <div class="ct-preview-container">
            <div class="ct-preview-hint">
                ${hasBg
                    ? `<span style="display:inline-block; width:12px; height:12px; background:#ede9fe; border:1px solid #8b5cf6; border-radius:3px;"></span>
                       Uploaded certificate design is shown as a visual reference only and will NOT be printed.
                       &nbsp;`
                    : `<span style="display:inline-block; width:12px; height:12px; background:#eff6ff; border:1px solid #93c5fd; border-radius:3px;"></span>
                       Hatched area is your pre-printed paper background (not printed).
                       &nbsp;`}
                <span style="display:inline-block; width:12px; height:12px; background:#fef08a; border:1px solid #ca8a04; border-radius:3px;"></span>
                Highlighted elements are text fields that will print onto the paper.
            </div>

            <div class="ct-a4-screen" id="ctLivePreviewCanvas" data-portrait="${ctConfig.orientation==='portrait'}">
                ${buildCertificateRenderHTML(currentSample, true)}
            </div>
        </div>
    `;

    document.getElementById('ctPreviewSelector')?.addEventListener('change', e => {
        const idx = parseInt(e.target.value) || 0;
        const selected = list[idx] || currentSample;
        const c = document.getElementById('ctLivePreviewCanvas');
        if (c) c.innerHTML = buildCertificateRenderHTML(selected, true);
    });

    document.getElementById('ctBtnPrintThisPreview')?.addEventListener('click', () => {
        const sel = document.getElementById('ctPreviewSelector');
        const idx = parseInt(sel?.value) || 0;
        const selected = list[idx] || currentSample;
        executePrint([selected]);
    });
}

function buildCertificateRenderHTML(recipient, isScreenPreview = false) {
    const dims = getDims();
    const scaleFactor = isScreenPreview ? 0.42 : 1;

    const fields = Object.entries(ctConfig.fields)
        .filter(([, c]) => c.enabled)
        .map(([key, cfg]) => {
            const text = resolveFieldValue(key, recipient);
            if (!text) return '';

            const xPct = (cfg.x / dims.w * 100).toFixed(3);
            const yPct = (cfg.y / dims.h * 100).toFixed(3);
            const transform = `translate(${cfg.textAlign==='center'?'-50%':cfg.textAlign==='right'?'-100%':'0'}, -50%)`;

            return `
                <div class="ct-preview-text-field" style="
                    position: absolute;
                    left: ${xPct}%;
                    top: ${yPct}%;
                    z-index: 2;
                    font-size: ${Math.max(8, cfg.fontSize * scaleFactor)}px;
                    font-family: ${cfg.fontFamily}, serif;
                    font-weight: ${cfg.fontWeight};
                    text-align: ${cfg.textAlign};
                    color: ${cfg.color};
                    transform: ${transform};
                    white-space: nowrap;
                    ${isScreenPreview ? 'background:rgba(254,240,138,0.7); padding:1px 3px; border-radius:2px;' : ''}
                ">${escCT(text)}</div>
            `;
        }).join('');

    let sigHTML = '';
    if (ctConfig.signatureEnabled && ctConfig.signatureImage) {
        const sigCfg = ctConfig.fields.signature || ctConfig.fields.signatoryName;
        const xPct = (sigCfg.x / dims.w * 100).toFixed(3);
        const yPct = ((sigCfg.y - 12) / dims.h * 100).toFixed(3);
        sigHTML = `
            <img src="${ctConfig.signatureImage}" class="ct-preview-text-field" style="
                position: absolute;
                left: ${xPct}%;
                top: ${yPct}%;
                z-index: 2;
                height: ${28 * scaleFactor}px;
                transform: translate(-50%, -50%);
                object-fit: contain;
            " alt="Signature" />
        `;
    }

    // The uploaded background is only ever mounted inside the screen preview.
    // The print engine builds a separate text-only document and never calls
    // this markup, so the reference image can never reach the printer/PDF.
    const previewBackgroundHTML = isScreenPreview
        ? (hasBackgroundImage()
            ? buildPreviewBackgroundHTML()
            : `
                <div class="ct-preview-only" data-print-exclude="true" style="
                    position:absolute; inset:0; z-index:0;
                    background: repeating-linear-gradient(45deg,#eff6ff,#eff6ff 8px,#f8fafc 8px,#f8fafc 16px);
                    display:flex; align-items:center; justify-content:center;
                    color:#94a3b8; font-size:0.8rem; font-weight:700; pointer-events:none;
                ">PRE-PRINTED PAPER BACKGROUND</div>
            `)
        : '';

    return `
        <div style="position:relative; width:100%; height:100%;">
            ${previewBackgroundHTML}
            ${sigHTML}
            ${fields}
        </div>
    `;
}

function resolveFieldValue(key, r) {
    if (!r) return '';
    const posMedals = { 1: '🥇', 2: '🥈', 3: '🥉' };
    switch (key) {
        case 'studentName':   return r.studentName || '';
        case 'chestNumber':   return r.chestNumber ? `#${r.chestNumber}` : '';
        case 'programName':   return r.programName || '';
        case 'position':      return `${posMedals[r.positionNum] || ''} ${r.position} Prize`.trim();
        case 'teamName':      return r.teamName && r.teamName !== '—' ? r.teamName : '';
        case 'date':          return ctConfig.dateEnabled ? (ctConfig.eventDate ? formatSimpleDate(ctConfig.eventDate) : new Date().toLocaleDateString('en-IN')) : '';
        case 'signatoryName': return ctConfig.signatoryName || '';
        case 'signatoryDesig':return ctConfig.signatoryDesig || '';
        default: return '';
    }
}

function formatSimpleDate(dStr) {
    if (!dStr) return '';
    try {
        return new Date(dStr).toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' });
    } catch { return dStr; }
}

// ─────────────────────────────────────────────
// BULK PRINT MODAL
// ─────────────────────────────────────────────
function openBulkPrintModal() {
    const filtered = getFilteredRecipientsList();
    const selected = filtered.filter(r => ctSelectedIds.has(r.id));
    const targetList = selected.length > 0 ? selected : filtered;

    const existing = document.getElementById('ctBulkModal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'ctBulkModal';
    modal.className = 'ct-modal-overlay';
    modal.innerHTML = `
        <div class="ct-modal" style="max-width:580px;">
            <div class="ct-modal-header">
                <h3 style="margin:0; font-size:1rem; font-weight:800; color:#0f172a; display:inline-flex; align-items:center; gap:0.4rem;">${uiIcon('printer', { size: 16, frame: false })} Bulk Certificate Printing</h3>
                <button class="ct-modal-close" id="ctBulkClose" aria-label="Close" style="display:inline-flex;align-items:center;justify-content:center;">${uiIcon('close', { size: 15, frame: false })}</button>
            </div>
            <div class="ct-modal-body">
                <div class="ct-filter-card" style="margin-bottom:1rem; background:#f0fdf4; border-color:#bbf7d0;">
                    <div style="font-weight:800; font-size:0.92rem; color:#15803d;">Ready to Print: ${targetList.length} Certificates</div>
                    <div style="font-size:0.75rem; color:#166534; margin-top:0.2rem;">
                        Each certificate prints on a separate A4 sheet. Text only — no background.
                    </div>
                </div>

                <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.75rem;">
                    <div class="ct-form-group">
                        <label class="ct-label">Sort Order</label>
                        <select class="ct-select" id="ctBulkSort">
                            <option value="pos">By Position (1st, 2nd, 3rd)</option>
                            <option value="prog">By Program Name</option>
                            <option value="name">By Student Name</option>
                            <option value="team">By Team Name</option>
                        </select>
                    </div>
                    <div class="ct-form-group">
                        <label class="ct-label">Position Filter</label>
                        <select class="ct-select" id="ctBulkPosLimit">
                            <option value="all">All Positions</option>
                            <option value="1">1st Place Only</option>
                            <option value="2">2nd Place Only</option>
                            <option value="3">3rd Place Only</option>
                        </select>
                    </div>
                </div>

                <div style="margin-top:1rem; max-height:220px; overflow-y:auto; border:1px solid #e2e8f0; border-radius:8px;">
                    <table class="ct-table">
                        <thead>
                            <tr><th>#</th><th>Student</th><th>Chest</th><th>Program</th><th>Position</th></tr>
                        </thead>
                        <tbody>
                            ${targetList.map((r, i) => `
                                <tr>
                                    <td>${i+1}</td>
                                    <td><strong>${escCT(r.studentName)}</strong></td>
                                    <td>${escCT(r.chestNumber) || '—'}</td>
                                    <td>${escCT(r.programName)}</td>
                                    <td>${escCT(r.position)}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            </div>
            <div class="ct-modal-footer">
                <button class="btn btn-secondary btn-sm" id="ctBulkCancel">Cancel</button>
                <button class="btn btn-primary btn-sm" id="ctBulkConfirm" style="font-weight:700; background:#4f46e5; border-color:#4f46e5; display:inline-flex; align-items:center; gap:0.35rem;">
                    ${uiIcon('printer', { size: 13, frame: false })} Send to Printer
                </button>
            </div>
        </div>
    `;

    document.body.appendChild(modal);

    const close = () => modal.remove();
    document.getElementById('ctBulkClose')?.addEventListener('click', close);
    document.getElementById('ctBulkCancel')?.addEventListener('click', close);
    modal.addEventListener('click', e => { if (e.target === modal) close(); });

    document.getElementById('ctBulkConfirm')?.addEventListener('click', () => {
        const sortVal = document.getElementById('ctBulkSort')?.value || 'pos';
        const posLimit = document.getElementById('ctBulkPosLimit')?.value || 'all';

        let list = [...targetList];
        if (posLimit !== 'all') {
            list = list.filter(r => String(r.positionNum) === posLimit || r.position === posLimit);
        }

        list.sort((a, b) => {
            if (sortVal === 'pos') return (a.positionNum || 9) - (b.positionNum || 9);
            if (sortVal === 'prog') return a.programName.localeCompare(b.programName);
            if (sortVal === 'name') return a.studentName.localeCompare(b.studentName);
            if (sortVal === 'team') return (a.teamName || '').localeCompare(b.teamName || '');
            return 0;
        });

        close();
        executePrint(list);
    });
}

// ─────────────────────────────────────────────
// CORE PRINT ENGINE (TEXT ONLY, HIGH-PRECISION)
// ─────────────────────────────────────────────
function executePrint(recipients) {
    if (!recipients || recipients.length === 0) {
        if (window.showToast) window.showToast('No recipients selected for printing.', 'warning');
        else window.customAlert?.('No recipients selected for printing.', 'No Recipients Selected');
        return;
    }

    const dims = getDims();
    const isLandscape = ctConfig.orientation === 'landscape';

    const pageCss = isLandscape
        ? `@page { size: A4 landscape; margin: 0; }`
        : `@page { size: A4 portrait; margin: 0; }`;

    const pagesHTML = recipients.map((r, idx) => {
        const fields = Object.entries(ctConfig.fields)
            .filter(([, c]) => c.enabled)
            .map(([key, cfg]) => {
                const text = resolveFieldValue(key, r);
                if (!text) return '';

                const leftMm = cfg.x;
                const topMm  = cfg.y;
                const alignTransform = cfg.textAlign === 'center' ? 'translateX(-50%)'
                                     : cfg.textAlign === 'right'  ? 'translateX(-100%)' : 'none';

                return `
                    <div style="
                        position: absolute;
                        left: ${leftMm}mm;
                        top: ${topMm}mm;
                        font-size: ${cfg.fontSize}pt;
                        font-family: ${cfg.fontFamily}, serif;
                        font-weight: ${cfg.fontWeight};
                        text-align: ${cfg.textAlign};
                        color: ${cfg.color};
                        transform: ${alignTransform};
                        white-space: nowrap;
                        line-height: 1.15;
                    ">${escCT(text)}</div>
                `;
            }).join('');

        let sigHTML = '';
        if (ctConfig.signatureEnabled && ctConfig.signatureImage) {
            const sigCfg = ctConfig.fields.signature || ctConfig.fields.signatoryName;
            sigHTML = `
                <img src="${ctConfig.signatureImage}" style="
                    position: absolute;
                    left: ${sigCfg.x}mm;
                    top: ${sigCfg.y - 10}mm;
                    height: 14mm;
                    transform: translateX(-50%);
                    object-fit: contain;
                " />
            `;
        }

        const isLast = idx === recipients.length - 1;
        return `
            <div style="
                position: relative;
                width: ${dims.w}mm;
                height: ${dims.h}mm;
                overflow: hidden;
                box-sizing: border-box;
                ${isLast ? '' : 'page-break-after: always;'}
            ">
                ${sigHTML}
                ${fields}
            </div>
        `;
    }).join('');

    const fullPrintDoc = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Meelad Smart Certificate Print</title>
<style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 100%; height: 100%; background: #ffffff; }
    ${pageCss}
    /* CRITICAL: the uploaded reference background is preview-only and must
       never reach the printer, PDF, or any generated print document. */
    .ct-preview-only,
    .ct-preview-bg-layer,
    .ct-preview-bg-img,
    .ct-preview-bg-fallback,
    .ct-bg-image-layer,
    [data-print-exclude="true"] {
        display: none !important;
        visibility: hidden !important;
    }
    @media print {
        body { margin: 0; padding: 0; }
        * { -webkit-print-color-adjust: exact !important; color-adjust: exact !important; }
        .ct-preview-only,
        .ct-preview-bg-layer,
        .ct-preview-bg-img,
        .ct-bg-image-layer,
        [data-print-exclude="true"] {
            display: none !important;
            visibility: hidden !important;
        }
    }
</style>
</head>
<body>
${pagesHTML}
</body>
</html>`;

    let iframe = document.getElementById('ctPrintIframe');
    if (iframe) iframe.remove();
    iframe = document.createElement('iframe');
    iframe.id = 'ctPrintIframe';
    iframe.style.cssText = 'position:fixed; top:-9999px; left:-9999px; width:1px; height:1px; border:none;';
    document.body.appendChild(iframe);

    iframe.contentDocument.open();
    iframe.contentDocument.write(fullPrintDoc);
    iframe.contentDocument.close();

    setTimeout(() => {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
        setTimeout(() => iframe.remove(), 4000);
    }, 600);
}

// ─────────────────────────────────────────────
// DEFAULT TEMPLATE SVG DOWNLOAD
// ─────────────────────────────────────────────
function downloadDefaultTemplate() {
    const isLandscape = ctConfig.orientation === 'landscape';
    const vbW = isLandscape ? 1123 : 794;
    const vbH = isLandscape ? 794 : 1123;
    const widthMm = isLandscape ? '297mm' : '210mm';
    const heightMm = isLandscape ? '210mm' : '297mm';

    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${widthMm}" height="${heightMm}" viewBox="0 0 ${vbW} ${vbH}">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fefce8" />
      <stop offset="50%" stop-color="#ffffff" />
      <stop offset="100%" stop-color="#fffbeb" />
    </linearGradient>
    <linearGradient id="goldBorder" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#b45309" />
      <stop offset="50%" stop-color="#f59e0b" />
      <stop offset="100%" stop-color="#b45309" />
    </linearGradient>
  </defs>

  <rect width="${vbW}" height="${vbH}" fill="url(#bgGrad)"/>
  <rect x="24" y="24" width="${vbW - 48}" height="${vbH - 48}" rx="8" fill="none" stroke="url(#goldBorder)" stroke-width="5"/>
  <rect x="36" y="36" width="${vbW - 72}" height="${vbH - 72}" rx="6" fill="none" stroke="#d97706" stroke-width="1.5" stroke-dasharray="10,5"/>

  <text x="${vbW/2}" y="${isLandscape ? 95 : 120}" text-anchor="middle" font-family="Georgia,serif" font-size="28" font-weight="bold" fill="#78350f" letter-spacing="6">
    CERTIFICATE OF MERIT
  </text>
  <text x="${vbW/2}" y="${isLandscape ? 135 : 160}" text-anchor="middle" font-family="Georgia,serif" font-size="14" fill="#92400e">
    This certificate is proudly awarded to
  </text>
</svg>`;

    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meelad-certificate-template-a4-${ctConfig.orientation}.svg`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);

    showCTToast('Template SVG downloaded!', 'success');
}

// ─────────────────────────────────────────────
// UTILITIES
// ─────────────────────────────────────────────
function escCT(str) {
    if (!str) return '';
    return String(str).replace(/[&<>"']/g, c => ({
        '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
    }[c] || c));
}

function showCTToast(msg, type = 'success') {
    const colors = { success: '#16a34a', info: '#2563eb', warning: '#d97706', error: '#dc2626' };
    const cleanMsg = String(msg || '').replace(/^[✓✔✕✖⚠️❌]\s*/u, '');
    const iconName = (type === 'error' || type === 'warning') ? 'warning' : 'check';
    const toast = document.createElement('div');
    toast.style.cssText = `
        position:fixed; bottom:1.5rem; right:1.5rem; z-index:99999;
        background:${colors[type]||colors.success}; color:#fff;
        padding:0.65rem 1.25rem; border-radius:10px; font-weight:700;
        font-size:0.85rem; box-shadow:0 8px 24px rgba(0,0,0,0.2);
        animation:ctSlideIn 0.25s ease; max-width:380px;
        display:inline-flex; align-items:center; gap:0.45rem;
    `;
    toast.innerHTML = `<span style="display:inline-flex;flex-shrink:0;">${uiIcon(iconName, { size: 15, frame: false })}</span><span>${escCT(cleanMsg)}</span>`;
    document.body.appendChild(toast);
    setTimeout(() => {
        toast.style.animation = 'ctSlideOut 0.25s ease forwards';
        setTimeout(() => toast.remove(), 250);
    }, 3200);
}

// ─────────────────────────────────────────────
// SCOPED CSS
// ─────────────────────────────────────────────
function injectCTStyles() {
    if (document.getElementById('ct-module-styles')) return;
    const style = document.createElement('style');
    style.id = 'ct-module-styles';
    style.textContent = `
/* ══════════════════════════════════════════
   CERTIFICATE TESTING MODULE V2 — SCOPED CSS
   ══════════════════════════════════════════ */
@keyframes ctSlideIn { from { opacity:0; transform:translateY(12px); } to { opacity:1; transform:translateY(0); } }
@keyframes ctSlideOut { from { opacity:1; transform:translateY(0); } to { opacity:0; transform:translateY(12px); } }

.ct-root {
    font-family: 'Plus Jakarta Sans','Inter',system-ui,sans-serif;
    color: #0f172a;
    display: flex;
    flex-direction: column;
    gap: 1rem;
}

.ct-header-banner {
    background: #fffbeb;
    border: 1px solid #fde68a;
    border-radius: 10px;
    padding: 0.65rem 1rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.5rem;
}

.ct-nav-tabs {
    display: flex;
    gap: 0.25rem;
    background: #f1f5f9;
    padding: 0.3rem;
    border-radius: 10px;
    flex-wrap: wrap;
}
.ct-nav-tab {
    padding: 0.45rem 0.9rem;
    border: none;
    background: transparent;
    border-radius: 7px;
    font-size: 0.8rem;
    font-weight: 700;
    color: #64748b;
    cursor: pointer;
    transition: all 0.15s;
    white-space: nowrap;
}
.ct-nav-tab:hover { background: #e2e8f0; color: #1e293b; }
.ct-nav-tab.active {
    background: #ffffff;
    color: #4f46e5;
    box-shadow: 0 1px 3px rgba(0,0,0,0.1);
}

/* Filter Toolbar */
.ct-filter-card {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    padding: 0.85rem 1rem;
}
.ct-filter-row {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    flex-wrap: wrap;
}
.ct-filter-item {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    min-width: 120px;
}
.ct-filter-label {
    font-size: 0.72rem;
    font-weight: 700;
    color: #475569;
    text-transform: uppercase;
    letter-spacing: 0.5px;
}
.ct-filter-select, .ct-select, .ct-input {
    padding: 0.35rem 0.6rem;
    border: 1px solid #cbd5e1;
    border-radius: 6px;
    font-size: 0.8rem;
    color: #1e293b;
    background: #f8fafc;
    outline: none;
    height: 34px;
    font-family: inherit;
    transition: border-color 0.15s;
}
.ct-filter-select:focus, .ct-select:focus, .ct-input:focus {
    border-color: #6366f1;
    background: #ffffff;
}

/* Warnings */
.ct-warning-alert {
    background: #fff7ed;
    border: 1px solid #fed7aa;
    border-radius: 8px;
    padding: 0.6rem 0.85rem;
    font-size: 0.78rem;
    color: #c2410c;
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
}

/* Action Bar */
.ct-action-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.75rem;
    padding: 0.25rem 0.25rem;
}
.ct-badge-count {
    background: #e0e7ff;
    color: #4338ca;
    font-size: 0.75rem;
    font-weight: 800;
    padding: 0.2rem 0.6rem;
    border-radius: 20px;
}

/* Recipient Cards Grid */
.ct-cards-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
    gap: 0.75rem;
}

.ct-recipient-card {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    padding: 0.75rem 0.85rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    transition: border-color 0.15s, box-shadow 0.15s;
    position: relative;
}
.ct-recipient-card:hover {
    border-color: #cbd5e1;
    box-shadow: 0 4px 12px rgba(0,0,0,0.05);
}
.ct-recipient-card.is-selected {
    border-color: #6366f1;
    background: #fafafa;
}

.ct-card-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
}
.ct-card-check-wrap {
    display: flex;
    align-items: center;
    cursor: pointer;
}
.ct-card-checkbox {
    accent-color: #4f46e5;
    width: 16px;
    height: 16px;
    cursor: pointer;
}
.ct-card-name {
    font-weight: 800;
    font-size: 0.9rem;
    color: #0f172a;
    flex: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.ct-pos-badge {
    font-size: 0.72rem;
    font-weight: 800;
    padding: 0.15rem 0.45rem;
    border-radius: 6px;
    white-space: nowrap;
}
.ct-pos-badge.pos-1 { background: #fef3c7; color: #b45309; border: 1px solid #fcd34d; }
.ct-pos-badge.pos-2 { background: #f1f5f9; color: #475569; border: 1px solid #cbd5e1; }
.ct-pos-badge.pos-3 { background: #ffedd5; color: #c2410c; border: 1px solid #fed7aa; }

.ct-card-body {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
}
.ct-card-chips {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    flex-wrap: wrap;
}
.ct-chip {
    font-size: 0.7rem;
    font-weight: 700;
    padding: 0.12rem 0.45rem;
    border-radius: 4px;
}
.ct-chip-chest { background: #e0e7ff; color: #3730a3; font-family: monospace; font-size: 0.72rem; }
.ct-chip-warn { background: #fff7ed; color: #c2410c; border: 1px solid #fed7aa; }
.ct-chip-ind { background: #eff6ff; color: #1d4ed8; }
.ct-chip-group { background: #faf5ff; color: #7e22ce; border: 1px solid #f3e8ff; }
.ct-chip-team { background: #f1f5f9; color: #334155; }

.ct-card-prog-name {
    font-size: 0.78rem;
    color: #64748b;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    font-weight: 500;
}

/* Three-dot Dropdown */
.ct-dropdown-wrap {
    position: relative;
    display: inline-block;
}
.ct-card-dots-btn {
    background: transparent;
    border: none;
    font-size: 1.1rem;
    color: #64748b;
    cursor: pointer;
    padding: 0.1rem 0.3rem;
    border-radius: 4px;
    line-height: 1;
}
.ct-card-dots-btn:hover { background: #f1f5f9; color: #0f172a; }

.ct-dropdown-menu {
    position: absolute;
    right: 0;
    top: 100%;
    background: #ffffff;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    box-shadow: 0 10px 25px rgba(0,0,0,0.1);
    z-index: 1000;
    min-width: 160px;
    display: none;
    flex-direction: column;
    padding: 0.25rem 0;
}
.ct-dropdown-menu.show { display: flex; }
.ct-dropdown-item {
    background: none;
    border: none;
    text-align: left;
    padding: 0.45rem 0.85rem;
    font-size: 0.78rem;
    font-weight: 600;
    color: #334155;
    cursor: pointer;
    transition: background 0.15s;
    width: 100%;
}
.ct-dropdown-item:hover { background: #f8fafc; color: #0f172a; }

/* Compact Field Config Grid */
.ct-field-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
    gap: 0.75rem;
}
.ct-compact-field-card {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    padding: 0.75rem 0.85rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    transition: opacity 0.2s;
}
.ct-compact-field-card.is-disabled {
    opacity: 0.55;
    background: #f8fafc;
}
.ct-compact-field-left {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    overflow: hidden;
}
.ct-compact-field-title {
    font-size: 0.85rem;
    font-weight: 800;
    color: #0f172a;
}
.ct-compact-field-summary {
    font-size: 0.72rem;
    color: #64748b;
    font-family: monospace;
    margin-top: 0.1rem;
}

/* Toggle Switch */
.ct-toggle-switch {
    position: relative;
    display: inline-block;
    width: 32px;
    height: 18px;
    flex-shrink: 0;
}
.ct-toggle-switch input { opacity: 0; width: 0; height: 0; }
.ct-toggle-slider {
    position: absolute; cursor: pointer; inset: 0;
    background-color: #cbd5e1;
    border-radius: 18px;
    transition: 0.2s;
}
.ct-toggle-slider::before {
    position: absolute; content: ""; height: 12px; width: 12px; left: 3px; bottom: 3px;
    background-color: white; border-radius: 50%; transition: 0.2s;
}
.ct-toggle-switch input:checked + .ct-toggle-slider { background-color: #4f46e5; }
.ct-toggle-switch input:checked + .ct-toggle-slider::before { transform: translateX(14px); }

/* Alignment Canvas & Preview */
.ct-alignment-wrap, .ct-preview-container {
    background: #f1f5f9;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    padding: 1rem;
    display: flex;
    flex-direction: column;
    align-items: center;
    overflow: auto;
}
.ct-a4-screen {
    position: relative;
    background: #ffffff;
    box-shadow: 0 10px 30px rgba(0,0,0,0.12);
    border: 1px solid #cbd5e1;
    width: 742px;
    height: 524px;
    aspect-ratio: 297 / 210;
    overflow: hidden;
    flex-shrink: 0;
}
.ct-a4-screen[data-portrait="true"] {
    width: 524px;
    height: 742px;
    aspect-ratio: 210 / 297;
}
.ct-a4-canvas-bg-text {
    position: absolute;
    inset: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 0.78rem;
    font-weight: 700;
    color: #cbd5e1;
    pointer-events: none;
    letter-spacing: 1px;
}

/* ── Collapsible Settings Sections ── */
.ct-collapsible-section {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    overflow: hidden;
    margin-bottom: 1rem;
}
.ct-collapsible-summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    flex-wrap: wrap;
    padding: 0.62rem 0.85rem;
    cursor: pointer;
    user-select: none;
    list-style: none;
    background: #f8fafc;
    transition: background 0.18s ease;
}
.ct-collapsible-summary::-webkit-details-marker { display: none; }
.ct-collapsible-summary::marker { content: ""; }
.ct-collapsible-summary:hover { background: #f1f5f9; }
.ct-collapsible-summary:focus-visible {
    outline: 2px solid #8b5cf6;
    outline-offset: -2px;
}
.ct-collapsible-section[open] > .ct-collapsible-summary {
    border-bottom: 1px solid #e2e8f0;
}
.ct-collapsible-heading {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
}
.ct-collapsible-chevron {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.15rem;
    height: 1.15rem;
    color: #64748b;
    font-size: 0.72rem;
    line-height: 1;
    transition: transform 0.18s ease, color 0.18s ease;
    flex-shrink: 0;
}
.ct-collapsible-section[open] .ct-collapsible-chevron {
    transform: rotate(90deg);
    color: #4f46e5;
}
.ct-collapsible-title {
    font-size: 0.86rem;
    font-weight: 800;
    color: #0f172a;
}
.ct-collapsible-meta {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 0.4rem;
    flex-wrap: wrap;
}
.ct-collapsible-state {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    padding: 0.16rem 0.5rem;
    border-radius: 7px;
    border: 1px solid #e2e8f0;
    background: #ffffff;
    color: #64748b;
    font-size: 0.62rem;
    font-weight: 800;
    letter-spacing: 0.25px;
    white-space: nowrap;
}
.ct-collapsible-state.is-ready {
    background: #f0fdf4;
    border-color: #bbf7d0;
    color: #15803d;
}
.ct-collapsible-state.is-empty {
    background: #f8fafc;
    border-color: #e2e8f0;
    color: #94a3b8;
}
.ct-collapsible-body { padding: 0.9rem 1rem 1rem; }
.ct-collapsible-desc {
    margin: 0 0 0.75rem 0;
    font-size: 0.73rem;
    color: #64748b;
    line-height: 1.45;
}
.ct-bg-section {
    border-color: #ddd6fe;
    background: linear-gradient(180deg, #faf5ff 0%, #ffffff 90%);
}
.ct-bg-section > .ct-collapsible-summary { background: #faf5ff; }
.ct-bg-section > .ct-collapsible-summary:hover { background: #f5f3ff; }
.ct-bg-preview-badge {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    background: #ede9fe;
    color: #6d28d9;
    border: 1px solid #c4b5fd;
    border-radius: 20px;
    padding: 0.18rem 0.65rem;
    font-size: 0.66rem;
    font-weight: 800;
    letter-spacing: 0.4px;
    white-space: nowrap;
}
.ct-bg-upload-grid {
    display: grid;
    grid-template-columns: minmax(220px, 320px) minmax(0, 1fr);
    gap: 1rem;
    align-items: start;
}
.ct-bg-thumb {
    position: relative;
    width: 100%;
    max-width: 320px;
    overflow: hidden;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    background: #ffffff;
    box-shadow: 0 3px 12px rgba(15,23,42,0.08);
    display: flex;
    align-items: center;
    justify-content: center;
}
.ct-bg-thumb img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    background: #ffffff;
}
.ct-bg-thumb-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.35rem;
    width: 100%;
    height: 100%;
    padding: 1rem;
    color: #64748b;
    font-size: 0.76rem;
    font-weight: 700;
    text-align: center;
    background: repeating-linear-gradient(45deg, #f8fafc, #f8fafc 10px, #f1f5f9 10px, #f1f5f9 20px);
}
.ct-bg-thumb.is-broken::after {
    content: "Background image could not be loaded. Replace or remove it.";
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1rem;
    text-align: center;
    background: #fff7ed;
    color: #c2410c;
    font-size: 0.75rem;
    font-weight: 700;
}
.ct-bg-thumb-badge {
    position: absolute;
    top: 6px;
    left: 6px;
    background: rgba(15,23,42,0.78);
    color: #ffffff;
    border-radius: 4px;
    padding: 0.12rem 0.42rem;
    font-size: 0.62rem;
    font-weight: 800;
    letter-spacing: 0.4px;
    pointer-events: none;
}
.ct-bg-controls {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
    min-width: 0;
}
.ct-bg-status {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 7px;
    padding: 0.5rem 0.65rem;
    font-size: 0.75rem;
    font-weight: 600;
    color: #475569;
    overflow-wrap: anywhere;
}
.ct-bg-status.has-image {
    background: #f0fdf4;
    border-color: #bbf7d0;
    color: #15803d;
}
.ct-bg-fit-note {
    font-size: 0.72rem;
    color: #64748b;
    line-height: 1.45;
}
.ct-bg-actions {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
}
.ct-bg-note {
    margin-top: 0.15rem;
    padding: 0.5rem 0.65rem;
    border-radius: 7px;
    background: #f5f3ff;
    border: 1px dashed #c4b5fd;
    color: #6d28d9;
    font-size: 0.7rem;
    font-weight: 600;
    line-height: 1.45;
}

/* Preview-only background layer (alignment + live preview) */
.ct-preview-bg-layer {
    position: absolute;
    inset: 0;
    z-index: 0;
    overflow: hidden;
    background: #ffffff;
    pointer-events: none;
}
.ct-preview-bg-img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    object-position: center;
    background: #ffffff;
}
.ct-preview-bg-fallback {
    display: none;
    position: absolute;
    inset: 0;
    align-items: center;
    justify-content: center;
    padding: 1rem;
    text-align: center;
    color: #b45309;
    background: repeating-linear-gradient(45deg, #fffbeb, #fffbeb 10px, #fef3c7 10px, #fef3c7 20px);
    font-size: 0.76rem;
    font-weight: 800;
    letter-spacing: 0.5px;
}
.ct-preview-bg-layer.is-broken .ct-preview-bg-fallback {
    display: flex;
}

.ct-drag-field {
    position: absolute;
    z-index: 2;
    cursor: grab;
    user-select: none;
    white-space: nowrap;
    padding: 1px 4px;
    border-radius: 3px;
    background: rgba(254,240,138,0.7);
    border: 1px dashed #ca8a04;
}
.ct-drag-field:active { cursor: grabbing; background: #fef08a; }

.ct-preview-hint {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.75rem;
    color: #64748b;
    margin-bottom: 0.75rem;
    font-weight: 600;
}

/* Modals */
.ct-modal-overlay {
    position: fixed; inset: 0;
    background: rgba(15,23,42,0.5);
    z-index: 9999;
    display: flex; align-items: center; justify-content: center;
    padding: 1rem;
    backdrop-filter: blur(2px);
}
.ct-modal {
    background: #ffffff;
    border-radius: 12px;
    width: 100%;
    max-height: 90vh;
    display: flex; flex-direction: column;
    box-shadow: 0 20px 45px rgba(0,0,0,0.2);
    overflow: hidden;
}
.ct-modal-header {
    display: flex; justify-content: space-between; align-items: center;
    padding: 0.85rem 1.15rem;
    border-bottom: 1px solid #e2e8f0;
}
.ct-modal-close {
    background: none; border: none; font-size: 1.1rem;
    color: #64748b; cursor: pointer; padding: 0.2rem;
}
.ct-modal-body { padding: 1.15rem; overflow-y: auto; }
.ct-modal-footer {
    padding: 0.85rem 1.15rem;
    border-top: 1px solid #e2e8f0;
    display: flex; justify-content: flex-end; gap: 0.5rem;
}

/* Empty & Loading */
.ct-empty-card, .ct-loading-box {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    padding: 3rem 1.5rem;
    text-align: center;
}
.ct-spinner {
    display: inline-block;
    width: 28px; height: 28px;
    border: 3px solid #e2e8f0;
    border-top-color: #4f46e5;
    border-radius: 50%;
    animation: ctSpin 0.7s linear infinite;
}
@keyframes ctSpin { to { transform: rotate(360deg); } }

.ct-hidden { display: none !important; }
.ct-form-group { display: flex; flex-direction: column; gap: 0.25rem; }
.ct-label { font-size: 0.72rem; font-weight: 700; color: #475569; }

.ct-table {
    width: 100%; border-collapse: collapse; font-size: 0.78rem;
}
.ct-table th {
    padding: 0.45rem 0.65rem; background: #f8fafc; border-bottom: 1px solid #e2e8f0;
    font-size: 0.7rem; font-weight: 700; color: #64748b; text-align: left;
}
.ct-table td {
    padding: 0.4rem 0.65rem; border-bottom: 1px solid #f1f5f9; color: #334155;
}

@media (max-width: 768px) {
    .ct-cards-grid { grid-template-columns: 1fr; }
    .ct-a4-screen { width: 100%; height: auto; min-height: 220px; }
    .ct-collapsible-summary { padding: 0.58rem 0.7rem; }
    .ct-collapsible-meta { width: 100%; justify-content: flex-start; gap: 0.3rem; }
    .ct-collapsible-title { font-size: 0.82rem; }
    .ct-collapsible-body { padding: 0.8rem; }
    .ct-bg-upload-grid { grid-template-columns: 1fr; }
    .ct-bg-thumb { max-width: 100%; }
}

/* CRITICAL: preview-only certificate background is never printable.
   This applies if the whole dashboard is printed with Ctrl+P as well as to
   the dedicated text-only print iframe document built by executePrint(). */
@media print {
    .ct-preview-only,
    .ct-preview-bg-layer,
    .ct-preview-bg-img,
    .ct-preview-bg-fallback,
    .ct-bg-image-layer,
    .ct-bg-section,
    [data-print-exclude="true"] {
        display: none !important;
        visibility: hidden !important;
    }
}
    `;
    document.head.appendChild(style);
}
