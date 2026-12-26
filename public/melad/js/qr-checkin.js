import { db, getCachedPrograms, getCachedStudentsMap, getCachedTeams, logAuditEvent } from './firebase.js';
import { collection, doc, getDocs, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.10.0/firebase-firestore.js";
import { uiIcon } from './icon-registry.js';

export async function initQrCheckinView(container, topActions) {
    const instId = window.currentInstituteId;
    if (!instId) {
        container.innerHTML = '<div class="empty-state"><h3>Access Denied</h3><p>Please sign in again.</p></div>';
        return;
    }

    topActions.innerHTML = '';

    let programs = [];
    let teamsMap = new Map();
    let studentsMap = new Map();
    let currentParticipants = [];
    let cameraStream = null;
    let scanTimer = null;

    const stopScanner = () => {
        if (scanTimer) {
            clearInterval(scanTimer);
            scanTimer = null;
        }
        if (cameraStream) {
            cameraStream.getTracks().forEach(t => t.stop());
            cameraStream = null;
        }
        const camBox = document.getElementById('qrCameraPreviewBox');
        if (camBox) camBox.classList.add('hidden');
    };

    window.currentViewCleanup = stopScanner;

    container.innerHTML = `
        <div class="card liquid-glass" style="padding:1.25rem; margin-bottom:1rem;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem;">
                <div>
                    <h2 style="margin:0; font-size:1.15rem; font-weight:800; color:var(--text-dark);">Green-Room QR & Chest Check-In</h2>
                    <p style="margin:0.2rem 0 0; font-size:0.82rem; color:var(--text-muted);">Optional check-in desk: enter or scan a chest number to mark participants reported.</p>
                </div>
                <select id="qrProgSelect" class="form-input" style="max-width:320px;">
                    <option value="">Loading programs...</option>
                </select>
            </div>
        </div>

        <div class="card" style="padding:1.25rem; margin-bottom:1rem;">
            <form id="qrCheckinForm" style="display:flex; gap:0.6rem; flex-wrap:wrap; align-items:center;">
                <input type="text" id="qrChestInput" class="form-input" style="flex:1; min-width:210px;" placeholder="Type chest number or student name & press Enter..." autofocus>
                <button type="submit" class="btn btn-primary btn-sm" style="display:inline-flex; align-items:center; gap:0.35rem;">${uiIcon('check', { size: 15, frame: false })} Mark Reported</button>
                <button type="button" class="btn btn-secondary btn-sm" id="btnToggleQrCamera" style="display:inline-flex; align-items:center; gap:0.35rem;">${uiIcon('qr', { size: 15, frame: false })} Scan Camera</button>
            </form>
            <div id="qrCameraPreviewBox" class="hidden" style="margin-top:0.85rem;">
                <video id="qrCameraVideo" autoplay playsinline style="width:100%; max-width:360px; border-radius:12px; border:1px solid var(--border-color);"></video>
                <p id="qrScanHint" style="font-size:0.78rem; color:var(--text-muted); margin:0.35rem 0 0;">Point camera at chest QR badge or type the chest number above.</p>
            </div>
        </div>

        <div class="card" style="padding:1rem;">
            <div id="qrParticipantsList">
                <div class="empty-state" style="padding:2rem 1rem;"><p>Select a program to begin green-room check-in.</p></div>
            </div>
        </div>
    `;

    try {
        const [progs, teams, sMap] = await Promise.all([
            getCachedPrograms(instId),
            getCachedTeams(instId),
            getCachedStudentsMap(instId)
        ]);
        programs = progs || [];
        teamsMap = new Map((teams || []).map(t => [String(t.id), t.name]));
        studentsMap = sMap || new Map();

        const progSel = document.getElementById('qrProgSelect');
        if (progSel) {
            progSel.innerHTML = `<option value="">Select Program...</option>` +
                programs.map(p => `<option value="${window.escapeHTML(p.id)}">${window.escapeHTML(p.programNumber ? `[#${p.programNumber}] ` : '')}${window.escapeHTML(p.programName || 'Program')}</option>`).join('');
            progSel.addEventListener('change', () => loadProgramParticipants(progSel.value));
        }
    } catch (err) {
        console.error("QR check-in init error:", err);
    }

    async function loadProgramParticipants(progId) {
        const listEl = document.getElementById('qrParticipantsList');
        if (!listEl) return;
        if (!progId) {
            currentParticipants = [];
            listEl.innerHTML = `<div class="empty-state" style="padding:2rem 1rem;"><p>Select a program to begin green-room check-in.</p></div>`;
            return;
        }
        listEl.innerHTML = `<div class="loader-container"><div class="spinner"></div></div>`;
        try {
            const snap = await getDocs(collection(db, "institutes", instId, "programs", progId, "participants"));
            currentParticipants = snap.docs.map(d => {
                const p = d.data();
                const stu = p.studentId ? studentsMap.get(p.studentId) : null;
                return {
                    docId: d.id,
                    programId: progId,
                    studentId: p.studentId || d.id,
                    name: stu?.name || p.studentName || p.teamName || 'Entry',
                    chestNo: String(stu?.chestNumber || p.chestNumber || '').trim(),
                    teamName: teamsMap.get(String(p.teamId)) || p.teamName || '—',
                    reported: Boolean(p.greenRoomReported)
                };
            });
            renderParticipantsList();
        } catch (err) {
            listEl.innerHTML = `<div class="empty-state"><p>${window.escapeHTML(err.message || 'Unable to load roster')}</p></div>`;
        }
    }

    function renderParticipantsList() {
        const listEl = document.getElementById('qrParticipantsList');
        if (!listEl) return;
        if (currentParticipants.length === 0) {
            listEl.innerHTML = `<div class="empty-state" style="padding:2rem 1rem;"><p>No participants registered for this program.</p></div>`;
            return;
        }
        const reportedCount = currentParticipants.filter(p => p.reported).length;
        listEl.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.75rem;">
                <strong style="font-size:0.9rem; color:var(--text-dark);">Reported: ${reportedCount} / ${currentParticipants.length}</strong>
            </div>
            <div style="overflow-x:auto;">
                <table class="data-table" style="width:100%;">
                    <thead>
                        <tr>
                            <th>Chest #</th>
                            <th>Participant</th>
                            <th>Team</th>
                            <th>Status</th>
                            <th style="text-align:right;">Check-In</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${currentParticipants.map(p => `
                            <tr>
                                <td style="font-weight:700; color:var(--primary);">${window.escapeHTML(p.chestNo || '—')}</td>
                                <td style="font-weight:600; color:var(--text-dark);">${window.escapeHTML(p.name)}</td>
                                <td>${window.escapeHTML(p.teamName)}</td>
                                <td><span class="badge ${p.reported ? 'badge-success' : 'badge-warning'}">${p.reported ? 'Reported' : 'Waiting'}</span></td>
                                <td style="text-align:right;">
                                    <button type="button" class="btn ${p.reported ? 'btn-secondary' : 'btn-primary'} btn-sm btn-qr-toggle" data-doc-id="${window.escapeHTML(p.docId)}">${p.reported ? 'Undo' : 'Mark Reported'}</button>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;

        listEl.querySelectorAll('.btn-qr-toggle').forEach(btn => {
            btn.addEventListener('click', () => toggleCheckin(btn.getAttribute('data-doc-id')));
        });
    }

    async function toggleCheckin(docId, forceReported = null) {
        const entry = currentParticipants.find(p => p.docId === docId);
        if (!entry) return;
        const nextState = forceReported !== null ? forceReported : !entry.reported;
        await updateDoc(doc(db, "institutes", instId, "programs", entry.programId, "participants", docId), {
            greenRoomReported: nextState,
            reportedAt: nextState ? serverTimestamp() : null
        });
        entry.reported = nextState;
        await logAuditEvent(instId, nextState ? 'checkin.reported' : 'checkin.reverted', 'participant', { programId: entry.programId, chestNo: entry.chestNo, name: entry.name });
        window.showToast(`${entry.name} marked as ${nextState ? 'Reported' : 'Waiting'}`);
        renderParticipantsList();
    }

    function matchAndCheckin(queryText) {
        const q = String(queryText || '').replace(/^#/, '').trim().toLowerCase();
        if (!q) return false;
        const match = currentParticipants.find(p =>
            (p.chestNo && p.chestNo.toLowerCase() === q) ||
            (p.studentId && p.studentId.toLowerCase() === q) ||
            (p.name && p.name.toLowerCase().includes(q))
        );
        if (!match) {
            window.showToast(`No participant matching "${queryText}" in this program`, 'error');
            return false;
        }
        toggleCheckin(match.docId, true);
        return true;
    }

    document.getElementById('qrCheckinForm')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const input = document.getElementById('qrChestInput');
        if (!input) return;
        if (!document.getElementById('qrProgSelect')?.value) {
            window.showToast('Select a program first', 'error');
            return;
        }
        if (matchAndCheckin(input.value)) {
            input.value = '';
        }
        input.focus();
    });

    document.getElementById('btnToggleQrCamera')?.addEventListener('click', async () => {
        if (cameraStream) {
            stopScanner();
            return;
        }
        if (!navigator.mediaDevices?.getUserMedia) {
            window.showToast('Camera unavailable; type chest number manually', 'error');
            return;
        }
        const camBox = document.getElementById('qrCameraPreviewBox');
        const video = document.getElementById('qrCameraVideo');
        try {
            cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
            if (video) video.srcObject = cameraStream;
            if (camBox) camBox.classList.remove('hidden');

            if ('BarcodeDetector' in window) {
                const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
                scanTimer = setInterval(async () => {
                    try {
                        if (!video || video.readyState < 2) return;
                        const codes = await detector.detect(video);
                        if (codes && codes.length > 0 && codes[0].rawValue) {
                            matchAndCheckin(codes[0].rawValue);
                            stopScanner();
                        }
                    } catch (_) { }
                }, 500);
            } else {
                const hint = document.getElementById('qrScanHint');
                if (hint) hint.textContent = 'Browser lacks native QR BarcodeDetector — enter chest number above.';
            }
        } catch (err) {
            window.showToast('Unable to access camera; use manual chest entry', 'error');
        }
    });
}
