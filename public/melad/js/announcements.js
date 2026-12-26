import { db, auth, addDoc, commitWriteBatches, logAuditEvent } from './firebase.js';
import { uiIcon } from './icon-registry.js';
import { collection, doc, getDocs, updateDoc, deleteDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.10.0/firebase-firestore.js";

const VALID_CATEGORIES = ['General', 'Schedule', 'Results', 'Urgent'];

export async function initAnnouncementsView(container, topActions) {
    const instId = window.currentInstituteId;
    if (!instId) {
        container.innerHTML = '<div class="empty-state"><h3>Access Denied</h3><p>Please sign in again.</p></div>';
        return;
    }

    let announcements = [];
    const selectedIds = new Set();

    topActions.innerHTML = `
        <button type="button" class="btn btn-primary btn-sm" id="btnNewAnnouncement" style="display:inline-flex; align-items:center; gap:0.35rem;">${uiIcon('plus', { size: 14, frame: false })}<span>New Notice</span></button>
    `;

    container.innerHTML = `
        <div class="card liquid-glass" style="padding:1.25rem; margin-bottom:1rem; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem;">
            <div>
                <h2 style="margin:0; font-size:1.15rem; font-weight:800; color:var(--text-dark);">Announcements & Notices</h2>
                <p style="margin:0.2rem 0 0; font-size:0.82rem; color:var(--text-muted);">Broadcast live festival updates to the public hub and team leaders, or publish/unpublish in one batch.</p>
            </div>
            <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
                <button type="button" class="btn btn-secondary btn-sm" id="btnBatchSelectAllNotices">Select All</button>
                <button type="button" class="btn btn-primary btn-sm" id="btnBatchPublishAllLive">Publish All Drafts</button>
            </div>
        </div>

        <div id="announcementsBatchBar" class="card hidden" style="padding:0.75rem 1rem; margin-bottom:1rem; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:0.5rem; border-color:var(--primary);">
            <strong style="font-size:0.85rem; color:var(--text-dark);"><span id="annSelectedCount">0</span> selected</strong>
            <div style="display:flex; gap:0.45rem; flex-wrap:wrap;">
                <button type="button" class="btn btn-primary btn-sm" id="btnBatchPubSelected">Publish Selected</button>
                <button type="button" class="btn btn-secondary btn-sm" id="btnBatchUnpubSelected">Unpublish Selected</button>
                <button type="button" class="btn btn-secondary btn-sm" id="btnBatchPinSelected">Pin Selected</button>
                <button type="button" class="btn btn-danger btn-sm" id="btnBatchDeleteSelected">Delete Selected</button>
            </div>
        </div>

        <div class="card" style="padding:0; overflow:hidden;">
            <div id="announcementsListContainer" style="padding:1rem;">
                <div class="loader-container"><div class="spinner"></div></div>
            </div>
        </div>
    `;

    function updateBatchBar() {
        const bar = document.getElementById('announcementsBatchBar');
        const cnt = document.getElementById('annSelectedCount');
        if (!bar || !cnt) return;
        cnt.textContent = String(selectedIds.size);
        bar.classList.toggle('hidden', selectedIds.size === 0);
    }

    async function loadAnnouncements() {
        const listEl = document.getElementById('announcementsListContainer');
        if (!listEl) return;
        try {
            const snap = await getDocs(collection(db, "institutes", instId, "announcements"));
            announcements = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => {
                if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
                const ta = a.updatedAt?.toMillis?.() || a.createdAt?.toMillis?.() || 0;
                const tb = b.updatedAt?.toMillis?.() || b.createdAt?.toMillis?.() || 0;
                return tb - ta;
            });
            selectedIds.clear();
            updateBatchBar();
            renderList();
        } catch (err) {
            console.error("Error loading announcements:", err);
            listEl.innerHTML = `<div class="empty-state"><h3>Failed to load notices</h3><p>${window.escapeHTML(err.message || '')}</p></div>`;
        }
    }

    function renderList() {
        const listEl = document.getElementById('announcementsListContainer');
        if (!listEl) return;
        if (announcements.length === 0) {
            listEl.innerHTML = `
                <div class="empty-state" style="padding:2.5rem 1rem;">
                    <div class="empty-state-icon">${uiIcon('megaphone', { size: 34 })}</div>
                    <h3>No Announcements Yet</h3>
                    <p>Post schedule changes, urgent calls, or result alerts visible on your public page.</p>
                    <button type="button" class="btn btn-primary btn-sm" id="btnEmptyCreateNotice" style="margin-top:0.75rem; display:inline-flex; align-items:center; gap:0.35rem;">${uiIcon('plus', { size: 14, frame: false })}<span>Post First Notice</span></button>
                </div>
            `;
            document.getElementById('btnEmptyCreateNotice')?.addEventListener('click', () => openNoticeModal());
            return;
        }

        listEl.innerHTML = `
            <div style="overflow-x:auto;">
                <table class="data-table premium-table" style="width:100%;">
                    <thead>
                        <tr>
                            <th style="width:36px;"><input type="checkbox" id="annCheckAll" aria-label="Select all notices"></th>
                            <th>Notice</th>
                            <th>Category</th>
                            <th>Status</th>
                            <th style="text-align:right;">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${announcements.map(item => {
                            const isPinned = Boolean(item.pinned);
                            const isPublished = Boolean(item.published);
                            return `
                                <tr>
                                    <td><input type="checkbox" class="ann-row-check" data-id="${window.escapeHTML(item.id)}" ${selectedIds.has(item.id) ? 'checked' : ''}></td>
                                    <td>
                                        <div style="font-weight:700; color:var(--text-dark); display:flex; align-items:center; gap:0.4rem; flex-wrap:wrap;">
                                            ${isPinned ? `<span style="color:var(--geo-accent); display:inline-flex;" title="Pinned">${uiIcon('pin', { size: 14, frame: false })}</span>` : ''}
                                            <span>${window.escapeHTML(item.title || 'Notice')}</span>
                                        </div>
                                        <div style="font-size:0.8rem; color:var(--text-muted); margin-top:0.2rem; max-width:540px; white-space:pre-line;">${window.escapeHTML(item.body || '')}</div>
                                        ${item.dateLabel ? `<div style="font-size:0.74rem; color:var(--text-muted); margin-top:0.2rem; display:inline-flex; align-items:center; gap:0.3rem;">${uiIcon('calendar', { size: 12, frame: false })}<span>${window.escapeHTML(item.dateLabel)}</span></div>` : ''}
                                    </td>
                                    <td><span class="badge badge-neutral">${window.escapeHTML(item.category || 'General')}</span></td>
                                    <td>
                                        <span class="badge ${isPublished ? 'badge-success' : 'badge-warning'}">${isPublished ? 'Published' : 'Draft'}</span>
                                    </td>
                                    <td style="text-align:right; white-space:nowrap;">
                                        <button type="button" class="btn btn-secondary btn-sm btn-toggle-pub" data-id="${window.escapeHTML(item.id)}" style="margin-right:0.3rem;">${isPublished ? 'Unpublish' : 'Publish'}</button>
                                        <button type="button" class="btn btn-secondary btn-sm btn-edit-ann" data-id="${window.escapeHTML(item.id)}" style="margin-right:0.3rem;">Edit</button>
                                        <button type="button" class="btn btn-danger btn-sm btn-del-ann" data-id="${window.escapeHTML(item.id)}">Delete</button>
                                    </td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        `;

        document.getElementById('annCheckAll')?.addEventListener('change', (e) => {
            if (e.target.checked) announcements.forEach(a => selectedIds.add(a.id));
            else selectedIds.clear();
            listEl.querySelectorAll('.ann-row-check').forEach(cb => { cb.checked = e.target.checked; });
            updateBatchBar();
        });

        listEl.querySelectorAll('.ann-row-check').forEach(cb => {
            cb.addEventListener('change', () => {
                const id = cb.getAttribute('data-id');
                if (cb.checked) selectedIds.add(id);
                else selectedIds.delete(id);
                updateBatchBar();
            });
        });

        listEl.querySelectorAll('.btn-toggle-pub').forEach(btn => {
            btn.addEventListener('click', async () => {
                const item = announcements.find(a => a.id === btn.getAttribute('data-id'));
                if (!item) return;
                const nextPub = !item.published;
                await updateDoc(doc(db, "institutes", instId, "announcements", item.id), {
                    published: nextPub,
                    updatedAt: serverTimestamp()
                });
                await logAuditEvent(instId, nextPub ? 'announcement.publish' : 'announcement.unpublish', 'announcement', { id: item.id, title: item.title });
                window.showToast(nextPub ? 'Announcement published' : 'Announcement moved to drafts');
                loadAnnouncements();
            });
        });

        listEl.querySelectorAll('.btn-edit-ann').forEach(btn => {
            btn.addEventListener('click', () => {
                const item = announcements.find(a => a.id === btn.getAttribute('data-id'));
                if (item) openNoticeModal(item);
            });
        });

        listEl.querySelectorAll('.btn-del-ann').forEach(btn => {
            btn.addEventListener('click', async () => {
                const id = btn.getAttribute('data-id');
                const item = announcements.find(a => a.id === id);
                const ok = await window.customConfirm(`Delete notice "${item?.title || ''}"?`, 'Delete Notice', { danger: true, okText: 'Delete' });
                if (!ok) return;
                await deleteDoc(doc(db, "institutes", instId, "announcements", id));
                await logAuditEvent(instId, 'announcement.delete', 'announcement', { id, title: item?.title || '' });
                window.showToast('Notice deleted');
                loadAnnouncements();
            });
        });
    }

    function openNoticeModal(existing = null) {
        const modal = document.getElementById('dynamicModal');
        const titleEl = document.getElementById('dynamicModalTitle');
        const bodyEl = document.getElementById('dynamicModalBody');
        if (!modal || !bodyEl) return;

        titleEl.textContent = existing ? 'Edit Announcement' : 'New Announcement';
        bodyEl.innerHTML = `
            <form id="noticeForm" style="display:flex; flex-direction:column; gap:0.9rem;">
                <div class="form-group" style="margin:0;">
                    <label class="form-label">Title *</label>
                    <input type="text" id="annTitleInput" class="form-input" maxlength="160" required value="${window.escapeHTML(existing?.title || '')}" placeholder="e.g. Stage 2 afternoon schedule shifted 30 mins">
                </div>
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.75rem;">
                    <div class="form-group" style="margin:0;">
                        <label class="form-label">Category</label>
                        <select id="annCategorySelect" class="form-input">
                            ${VALID_CATEGORIES.map(c => `<option value="${c}" ${(existing?.category || 'General') === c ? 'selected' : ''}>${c}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group" style="margin:0;">
                        <label class="form-label">Date / Time Label (Optional)</label>
                        <input type="text" id="annDateLabelInput" class="form-input" maxlength="60" value="${window.escapeHTML(existing?.dateLabel || '')}" placeholder="e.g. Day 2 · 2:30 PM">
                    </div>
                </div>
                <div class="form-group" style="margin:0;">
                    <label class="form-label">Message *</label>
                    <textarea id="annBodyInput" class="form-input" rows="4" maxlength="2500" required placeholder="Enter notice details...">${window.escapeHTML(existing?.body || '')}</textarea>
                </div>
                <div style="display:flex; gap:1.25rem; flex-wrap:wrap;">
                    <label style="display:flex; align-items:center; gap:0.45rem; font-weight:600; color:var(--text-dark); cursor:pointer;">
                        <input type="checkbox" id="annPublishedCheck" ${existing ? (existing.published ? 'checked' : '') : 'checked'}> Publish immediately
                    </label>
                    <label style="display:flex; align-items:center; gap:0.45rem; font-weight:600; color:var(--text-dark); cursor:pointer;">
                        <input type="checkbox" id="annPinnedCheck" ${existing?.pinned ? 'checked' : ''}> Pin to top
                    </label>
                </div>
                <div class="modal-actions" style="display:flex; justify-content:flex-end; gap:0.5rem;">
                    <button type="button" class="btn btn-secondary" id="btnCancelNotice">Cancel</button>
                    <button type="submit" class="btn btn-primary" id="btnSaveNotice">${existing ? 'Update Notice' : 'Post Notice'}</button>
                </div>
            </form>
        `;

        const closeModal = () => modal.classList.add('hidden');
        document.getElementById('closeDynamicModalBtn').onclick = closeModal;
        document.getElementById('btnCancelNotice').onclick = closeModal;
        modal.classList.remove('hidden');

        document.getElementById('noticeForm').onsubmit = async (e) => {
            e.preventDefault();
            const btn = document.getElementById('btnSaveNotice');
            btn.disabled = true;
            try {
                const title = document.getElementById('annTitleInput').value.trim().slice(0, 160);
                const category = document.getElementById('annCategorySelect').value;
                const dateLabel = document.getElementById('annDateLabelInput').value.trim().slice(0, 60);
                const body = document.getElementById('annBodyInput').value.trim().slice(0, 2500);
                const published = document.getElementById('annPublishedCheck').checked;
                const pinned = document.getElementById('annPinnedCheck').checked;
                const uid = auth.currentUser?.uid || 'admin';
                const actorName = auth.currentUser?.displayName || auth.currentUser?.email || 'Admin';

                const payload = {
                    title,
                    body,
                    category: VALID_CATEGORIES.includes(category) ? category : 'General',
                    dateLabel,
                    pinned,
                    published,
                    createdBy: existing?.createdBy || uid,
                    createdByName: existing?.createdByName || actorName.slice(0, 120),
                    updatedAt: serverTimestamp()
                };
                if (!existing) payload.createdAt = serverTimestamp();

                if (existing) {
                    await updateDoc(doc(db, "institutes", instId, "announcements", existing.id), payload);
                    await logAuditEvent(instId, 'announcement.update', 'announcement', { id: existing.id, title });
                    window.showToast('Notice updated');
                } else {
                    const ref = await addDoc(collection(db, "institutes", instId, "announcements"), payload);
                    await logAuditEvent(instId, 'announcement.create', 'announcement', { id: ref.id, title });
                    window.showToast('Notice posted');
                }
                closeModal();
                loadAnnouncements();
            } catch (err) {
                console.error("Save announcement failed:", err);
                window.showToast(err.message || 'Failed to save notice', 'error');
                btn.disabled = false;
            }
        };
    }

    async function runBatchUpdate(ids, patch, actionName) {
        if (!ids.length) return;
        const ops = ids.map(id => ({
            type: 'update',
            ref: doc(db, "institutes", instId, "announcements", id),
            data: { ...patch, updatedAt: serverTimestamp() }
        }));
        await commitWriteBatches(ops);
        await logAuditEvent(instId, actionName, 'announcement', { count: ids.length });
        window.showToast(`Updated ${ids.length} notices`);
        loadAnnouncements();
    }

    document.getElementById('btnNewAnnouncement')?.addEventListener('click', () => openNoticeModal());
    document.getElementById('btnBatchSelectAllNotices')?.addEventListener('click', () => {
        if (selectedIds.size === announcements.length) selectedIds.clear();
        else announcements.forEach(a => selectedIds.add(a.id));
        renderList();
        updateBatchBar();
    });
    document.getElementById('btnBatchPublishAllLive')?.addEventListener('click', async () => {
        const drafts = announcements.filter(a => !a.published).map(a => a.id);
        if (!drafts.length) {
            window.showToast('All announcements are already published');
            return;
        }
        await runBatchUpdate(drafts, { published: true }, 'announcement.batch_publish_all');
    });
    document.getElementById('btnBatchPubSelected')?.addEventListener('click', () => runBatchUpdate([...selectedIds], { published: true }, 'announcement.batch_publish'));
    document.getElementById('btnBatchUnpubSelected')?.addEventListener('click', () => runBatchUpdate([...selectedIds], { published: false }, 'announcement.batch_unpublish'));
    document.getElementById('btnBatchPinSelected')?.addEventListener('click', () => runBatchUpdate([...selectedIds], { pinned: true }, 'announcement.batch_pin'));
    document.getElementById('btnBatchDeleteSelected')?.addEventListener('click', async () => {
        const ids = [...selectedIds];
        if (!ids.length) return;
        const ok = await window.customConfirm(`Delete ${ids.length} selected announcements?`, 'Batch Delete', { danger: true, okText: 'Delete All' });
        if (!ok) return;
        await commitWriteBatches(ids.map(id => ({ type: 'delete', ref: doc(db, "institutes", instId, "announcements", id) })));
        await logAuditEvent(instId, 'announcement.batch_delete', 'announcement', { count: ids.length });
        window.showToast(`Deleted ${ids.length} announcements`);
        loadAnnouncements();
    });

    await loadAnnouncements();
}
