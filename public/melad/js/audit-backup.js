import {
    db, commitWriteBatches, logAuditEvent, updateDashboardMetadata,
    invalidateStudentsCache, invalidateTeamsCache, invalidateCategoriesCache, invalidateProgramsCache
} from './firebase.js';
import { validateBackupPayload } from './core-utils.js';
import { uiIcon } from './icon-registry.js';
import { collection, doc, getDocs } from "https://www.gstatic.com/firebasejs/12.10.0/firebase-firestore.js";

const SUPPORTED_COLLECTIONS = ['teams', 'categories', 'students', 'programs', 'results', 'schedules', 'announcements', 'judges'];

export async function initAuditBackupView(container, topActions) {
    const instId = window.currentInstituteId;
    if (!instId) {
        container.innerHTML = '<div class="empty-state"><h3>Access Denied</h3><p>Please sign in again.</p></div>';
        return;
    }

    topActions.innerHTML = `
        <button type="button" class="btn btn-primary btn-sm" id="btnDownloadBackupTop" style="display:inline-flex; align-items:center; gap:0.35rem;">${uiIcon('download', { size: 14, frame: false })}<span>Export JSON Backup</span></button>
    `;

    container.innerHTML = `
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(290px, 1fr)); gap:1rem; margin-bottom:1.25rem;">
            <div class="card liquid-glass" style="padding:1.25rem;">
                <h3 style="margin:0 0 0.35rem; font-size:1.05rem; font-weight:800; color:var(--text-dark); display:flex; align-items:center; gap:0.45rem;">${uiIcon('download', { size: 18 })}<span>Export Festival Backup</span></h3>
                <p style="margin:0 0 1rem; font-size:0.82rem; color:var(--text-muted);">Download teams, categories, students, programs, results, schedules, notices, and judges as a portable JSON file.</p>
                <button type="button" class="btn btn-primary btn-sm" id="btnExportBackupJson" style="display:inline-flex; align-items:center; gap:0.35rem;">${uiIcon('download', { size: 14, frame: false })}<span>Download Complete Backup</span></button>
            </div>

            <div class="card liquid-glass" style="padding:1.25rem;">
                <h3 style="margin:0 0 0.35rem; font-size:1.05rem; font-weight:800; color:var(--text-dark); display:flex; align-items:center; gap:0.45rem;">${uiIcon('upload', { size: 18 })}<span>Restore Validated Backup</span></h3>
                <p style="margin:0 0 0.85rem; font-size:0.82rem; color:var(--text-muted);">Inspect a saved JSON backup before restoring records into this festival workspace.</p>
                <input type="file" id="backupRestoreFile" accept=".json,application/json" style="display:none;">
                <div style="display:flex; gap:0.5rem; align-items:center; flex-wrap:wrap;">
                    <button type="button" class="btn btn-secondary btn-sm" id="btnPickRestoreFile">Choose Backup JSON</button>
                    <span id="restorePreviewBadge" style="font-size:0.78rem; color:var(--text-muted);"></span>
                </div>
                <div id="restorePreviewBox" class="hidden" style="margin-top:0.85rem; padding:0.75rem; border-radius:12px; border:1px solid var(--border-color); background:var(--bg-main); font-size:0.8rem;"></div>
            </div>
        </div>

        <div class="card" style="padding:1.25rem;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem; margin-bottom:1rem;">
                <div>
                    <h3 style="margin:0; font-size:1.05rem; font-weight:800; color:var(--text-dark); display:flex; align-items:center; gap:0.45rem;">${uiIcon('shield', { size: 18 })}<span>Activity Audit Log</span></h3>
                    <p style="margin:0.15rem 0 0; font-size:0.8rem; color:var(--text-muted);">Append-only record of teacher and admin changes inside this festival.</p>
                </div>
                <div style="display:flex; gap:0.5rem; align-items:center;">
                    <input type="text" id="auditFilterInput" class="form-input" style="max-width:220px; padding:0.4rem 0.65rem; font-size:0.8rem;" placeholder="Filter action or staff...">
                    <button type="button" class="btn btn-secondary btn-sm" id="btnRefreshAudit" style="display:inline-flex; align-items:center; gap:0.35rem;">${uiIcon('refresh', { size: 14, frame: false })}<span>Refresh</span></button>
                </div>
            </div>
            <div id="auditLogsTableWrap">
                <div class="loader-container"><div class="spinner"></div></div>
            </div>
        </div>
    `;

    let auditLogs = [];
    let pendingPayload = null;

    async function loadAuditLogs() {
        const wrap = document.getElementById('auditLogsTableWrap');
        if (!wrap) return;
        try {
            const snap = await getDocs(collection(db, "institutes", instId, "auditLogs"));
            auditLogs = snap.docs
                .map(d => ({ id: d.id, ...d.data() }))
                .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0))
                .slice(0, 200);
            renderAuditTable();
        } catch (err) {
            console.error("Failed loading audit logs:", err);
            wrap.innerHTML = `<div class="empty-state"><p>${window.escapeHTML(err.message || 'Unable to load audit logs')}</p></div>`;
        }
    }

    function renderAuditTable() {
        const wrap = document.getElementById('auditLogsTableWrap');
        if (!wrap) return;
        const q = (document.getElementById('auditFilterInput')?.value || '').trim().toLowerCase();
        const rows = q
            ? auditLogs.filter(l =>
                String(l.action || '').toLowerCase().includes(q) ||
                String(l.actorName || '').toLowerCase().includes(q) ||
                String(l.actorEmail || '').toLowerCase().includes(q) ||
                String(l.targetType || '').toLowerCase().includes(q)
            )
            : auditLogs;

        if (rows.length === 0) {
            wrap.innerHTML = `<div class="empty-state" style="padding:2rem 1rem;"><p>No matching audit entries recorded yet.</p></div>`;
            return;
        }

        wrap.innerHTML = `
            <div style="overflow-x:auto;">
                <table class="data-table premium-table" style="width:100%;">
                    <thead>
                        <tr>
                            <th>Time</th>
                            <th>Staff</th>
                            <th>Action</th>
                            <th>Target</th>
                            <th>Details</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rows.map(l => {
                            const dt = l.createdAt?.toDate ? l.createdAt.toDate() : null;
                            const timeLabel = dt ? dt.toLocaleString() : 'Just now';
                            const detailsText = l.details && Object.keys(l.details).length > 0 ? JSON.stringify(l.details) : '—';
                            return `
                                <tr>
                                    <td style="font-size:0.78rem; color:var(--text-muted); white-space:nowrap;">${window.escapeHTML(timeLabel)}</td>
                                    <td>
                                        <div style="font-weight:700; font-size:0.82rem; color:var(--text-dark);">${window.escapeHTML(l.actorName || 'Staff')}</div>
                                        <div style="font-size:0.72rem; color:var(--text-muted);">${window.escapeHTML(l.actorEmail || '')}</div>
                                    </td>
                                    <td><span class="badge badge-neutral">${window.escapeHTML(l.action || '')}</span></td>
                                    <td style="font-size:0.8rem; color:var(--text-dark);">${window.escapeHTML(l.targetType || '—')}</td>
                                    <td style="font-size:0.76rem; color:var(--text-muted); max-width:300px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${window.escapeHTML(detailsText)}">${window.escapeHTML(detailsText)}</td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    async function exportBackupJson(btn) {
        const originalText = btn ? btn.textContent : '';
        if (btn) {
            btn.disabled = true;
            btn.textContent = 'Preparing...';
        }
        try {
            const snaps = await Promise.all(
                SUPPORTED_COLLECTIONS.map(col => getDocs(collection(db, "institutes", instId, col)))
            );
            const collections = {};
            SUPPORTED_COLLECTIONS.forEach((col, i) => {
                collections[col] = snaps[i].docs.map(d => ({ id: d.id, ...d.data() }));
            });

            const backupDoc = {
                version: 2,
                exportedAt: new Date().toISOString(),
                instituteId: instId,
                festivalName: window.currentInstituteDetails?.name || instId,
                collections
            };
            const blob = new Blob([JSON.stringify(backupDoc, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${instId}-backup-${new Date().toISOString().slice(0, 10)}.json`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);

            await logAuditEvent(instId, 'backup.export', 'institute', { collectionsCount: SUPPORTED_COLLECTIONS.length });
            window.showToast('Festival JSON backup downloaded');
            loadAuditLogs();
        } catch (err) {
            console.error("Backup export error:", err);
            window.showToast(err.message || 'Export failed', 'error');
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.textContent = originalText;
            }
        }
    }

    document.getElementById('btnExportBackupJson')?.addEventListener('click', (e) => exportBackupJson(e.currentTarget));
    document.getElementById('btnDownloadBackupTop')?.addEventListener('click', (e) => exportBackupJson(e.currentTarget));
    document.getElementById('btnRefreshAudit')?.addEventListener('click', loadAuditLogs);
    document.getElementById('auditFilterInput')?.addEventListener('input', renderAuditTable);

    const fileInput = document.getElementById('backupRestoreFile');
    document.getElementById('btnPickRestoreFile')?.addEventListener('click', () => fileInput?.click());

    fileInput?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        const previewBox = document.getElementById('restorePreviewBox');
        const badge = document.getElementById('restorePreviewBadge');
        if (!file || !previewBox) return;

        try {
            const text = await file.text();
            const parsed = JSON.parse(text);
            const check = validateBackupPayload(parsed);
            if (!check.valid) {
                pendingPayload = null;
                previewBox.classList.remove('hidden');
                previewBox.innerHTML = `<span style="color:var(--danger); font-weight:700; display:inline-flex; align-items:center; gap:0.35rem;">${uiIcon('warning', { size: 14, frame: false })} ${window.escapeHTML(check.error)}</span>`;
                if (badge) badge.textContent = 'Invalid file';
                return;
            }

            pendingPayload = parsed;
            if (badge) badge.textContent = `${check.totalDocs} records verified`;
            const summaryItems = Object.entries(check.summary)
                .filter(([, count]) => count > 0)
                .map(([k, count]) => `<span class="badge badge-neutral">${window.escapeHTML(k)}: ${count}</span>`)
                .join(' ');

            previewBox.classList.remove('hidden');
            previewBox.innerHTML = `
                <div style="font-weight:700; color:var(--text-dark); margin-bottom:0.45rem;">Ready to merge ${check.totalDocs} records</div>
                <div style="display:flex; gap:0.35rem; flex-wrap:wrap; margin-bottom:0.75rem;">${summaryItems}</div>
                <button type="button" class="btn btn-primary btn-sm" id="btnConfirmRestoreNow">Restore Verified Backup</button>
            `;

            document.getElementById('btnConfirmRestoreNow')?.addEventListener('click', async () => {
                if (!pendingPayload) return;
                const ok = await window.customConfirm(
                    `Merge ${check.totalDocs} backup records into this festival? Existing documents with matching IDs will be updated.`,
                    'Confirm Restore',
                    { okText: 'Restore Backup' }
                );
                if (!ok) return;

                const restoreBtn = document.getElementById('btnConfirmRestoreNow');
                restoreBtn.disabled = true;
                restoreBtn.textContent = 'Restoring...';

                try {
                    const ops = [];
                    SUPPORTED_COLLECTIONS.forEach(col => {
                        const arr = pendingPayload.collections[col];
                        if (!Array.isArray(arr)) return;
                        arr.forEach(item => {
                            if (!item || typeof item !== 'object') return;
                            const { id, ...fields } = item;
                            const ref = id
                                ? doc(db, "institutes", instId, col, String(id))
                                : doc(collection(db, "institutes", instId, col));
                            ops.push({ type: 'set', ref, data: fields, options: { merge: true } });
                        });
                    });

                    await commitWriteBatches(ops);
                    invalidateStudentsCache(instId);
                    invalidateTeamsCache(instId);
                    invalidateCategoriesCache(instId);
                    invalidateProgramsCache(instId);
                    await updateDashboardMetadata(instId);
                    await logAuditEvent(instId, 'backup.restore', 'institute', { restoredRecords: ops.length });
                    window.showToast(`Restored ${ops.length} records`);
                    pendingPayload = null;
                    previewBox.classList.add('hidden');
                    if (badge) badge.textContent = 'Restore complete';
                    loadAuditLogs();
                } catch (err) {
                    console.error("Restore failed:", err);
                    window.showToast(err.message || 'Restore failed', 'error');
                    restoreBtn.disabled = false;
                    restoreBtn.textContent = 'Restore Verified Backup';
                }
            });
        } catch (err) {
            pendingPayload = null;
            previewBox.classList.remove('hidden');
            previewBox.innerHTML = `<span style="color:var(--danger); font-weight:700; display:inline-flex; align-items:center; gap:0.35rem;">${uiIcon('warning', { size: 14, frame: false })} Invalid JSON file</span>`;
        }
    });

    await loadAuditLogs();
}
