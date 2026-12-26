import { auth, db, updateDashboardMetadata, syncPublicFestEntry } from './firebase.js';
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/12.10.0/firebase-auth.js";
import {
    doc, getDoc, collection, addDoc, deleteDoc, onSnapshot,
    serverTimestamp, updateDoc, setDoc, query, where
} from "https://www.gstatic.com/firebasejs/12.10.0/firebase-firestore.js";
import { getUserProfile, logoutUser, safeSessionClear, ensureBootstrapAdminAccess } from './auth.js';
import { slugifyFestName, escapeHTML, safeJsonParse, DEFAULT_PLATFORM_HOME, resolvePlatformHomeConfig, resolveUiEngineConfig } from './core-utils.js?v=4';
import { setPlatformUiDefaults } from './ui-engine.js';
import { optimisticMutate, initCommandPalette, showActionToast, runWithViewTransition, openInspector, closeInspector } from './speed-engine.js';
import { uiIcon } from './icon-registry.js';

const SIDEBAR_COLLAPSE_KEY = 'melad_sidebar_collapsed';
const PRIMARY_SUPER_ADMIN_EMAIL = 'festmanagementsoft@gmail.com';

// ─────────────────────────────────────────────
// Route Protection
// ─────────────────────────────────────────────
let listenersStarted = false;

onAuthStateChanged(auth, async (user) => {
    if (!user || user.isAnonymous) {
        safeSessionClear();
        if (user?.isAnonymous) await signOut(auth).catch(() => { });
        window.location.href = '/admin';
        return;
    }

    try {
        await ensureBootstrapAdminAccess(user);
        const userProfile = await getUserProfile(user.uid);
        if (userProfile && userProfile.role === 'super_admin') {
            document.body.style.display = 'flex';
            document.body.classList.remove('hidden');
            initSidebarCollapse();
            if (!listenersStarted) {
                listenersStarted = true;
                loadInstitutes();
                loadPendingAdmins();
                loadUsers();
                loadPlatformHomeSettings();
                bindSuperAdminCommandPalette();
            }
            const initialHash = (window.location.hash || '').replace('#', '');
            if (initialHash === 'pending' || initialHash === 'users' || initialHash === 'home') {
                showSection(initialHash);
            }
        } else {
            safeSessionClear();
            await signOut(auth).catch(() => { });
            window.location.href = '/admin';
        }
    } catch (err) {
        console.error('Super Admin auth check error:', err);
        window.location.href = '/admin';
    }
});

// ─────────────────────────────────────────────
// Collapsible Vertical Sidebar
// ─────────────────────────────────────────────
function initSidebarCollapse() {
    try {
        if (localStorage.getItem(SIDEBAR_COLLAPSE_KEY) === '1' && window.innerWidth > 1024) {
            document.body.classList.add('sidebar-collapsed');
        }
    } catch (_) { }

    const collapseBtn = document.getElementById('sidebarCollapseBtn');
    if (collapseBtn && !collapseBtn.dataset.bound) {
        collapseBtn.dataset.bound = '1';
        collapseBtn.addEventListener('click', () => {
            const collapsed = document.body.classList.toggle('sidebar-collapsed');
            try {
                localStorage.setItem(SIDEBAR_COLLAPSE_KEY, collapsed ? '1' : '0');
            } catch (_) { }
        });
    }
}

// ─────────────────────────────────────────────
// Toast & XSS Helpers
// ─────────────────────────────────────────────
function showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');

    const msgSpan = document.createElement('span');
    msgSpan.className = 'toast-message';
    msgSpan.textContent = String(message ?? '');

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'toast-close';
    closeBtn.setAttribute('aria-label', 'Dismiss notification');
    closeBtn.innerHTML = uiIcon('close', { size: 14, frame: false });

    toast.appendChild(msgSpan);
    toast.appendChild(closeBtn);
    container.appendChild(toast);

    const dismiss = () => {
        if (!toast.parentNode) return;
        toast.style.animation = 'slideOut 0.25s ease forwards';
        setTimeout(() => toast.remove(), 250);
    };
    closeBtn.onclick = dismiss;
    setTimeout(dismiss, 3800);
}

// ─────────────────────────────────────────────
// Sidebar & Mobile Section Switching
// ─────────────────────────────────────────────
document.getElementById('navInstitutes')?.addEventListener('click', (e) => {
    e.preventDefault();
    showSection('institutes');
});
document.getElementById('navHome')?.addEventListener('click', (e) => {
    e.preventDefault();
    showSection('home');
});
document.getElementById('navPending')?.addEventListener('click', (e) => {
    e.preventDefault();
    showSection('pending');
});
document.getElementById('navUsers')?.addEventListener('click', (e) => {
    e.preventDefault();
    showSection('users');
});

document.querySelectorAll('[data-sa-nav]').forEach(link => {
    link.addEventListener('click', (e) => {
        e.preventDefault();
        showSection(link.getAttribute('data-sa-nav'));
    });
});

document.querySelectorAll('.topbar-dock-pill[data-sa-dock]').forEach(btn => {
    btn.addEventListener('click', (e) => {
        e.preventDefault();
        showSection(btn.getAttribute('data-sa-dock'));
    });
});

function openAddFestivalModal() {
    addInstituteForm.reset();
    const slugEl = document.getElementById('addPublicSlug');
    if (slugEl) slugEl.dataset.manual = '';
    document.getElementById('modalAlert').classList.add('hidden');
    addModal.classList.remove('hidden');
}

function showSection(section) {
    const isInstitutes = section === 'institutes';
    const isPending = section === 'pending';
    const isUsers = section === 'users';
    const isHome = section === 'home';

    runWithViewTransition(() => {
        document.getElementById('sectionInstitutes')?.classList.toggle('hidden', !isInstitutes);
        document.getElementById('sectionPending')?.classList.toggle('hidden', !isPending);
        document.getElementById('sectionUsers')?.classList.toggle('hidden', !isUsers);
        document.getElementById('sectionHome')?.classList.toggle('hidden', !isHome);

        const topbarActions = document.getElementById('topbarActions');
        if (topbarActions) {
            topbarActions.innerHTML = isInstitutes
                ? `<button class="btn btn-primary" id="openAddModalBtn" style="display:inline-flex;align-items:center;gap:6px;">${uiIcon('plus', { size: 16, frame: false })}<span>New Festival</span></button>`
                : '';
            document.getElementById('openAddModalBtn')?.addEventListener('click', openAddFestivalModal);
        }

        const titleMap = {
            institutes: 'Hosted Festivals & Institutes',
            home: 'Home Screen Control Center',
            pending: 'Pending Google Requests',
            users: 'Users & Role Access'
        };
        const pageTitle = document.getElementById('pageTitle');
        if (pageTitle) pageTitle.textContent = titleMap[section] || 'Super Admin';

        document.getElementById('navInstitutes')?.classList.toggle('active', isInstitutes);
        document.getElementById('navHome')?.classList.toggle('active', isHome);
        document.getElementById('navPending')?.classList.toggle('active', isPending);
        document.getElementById('navUsers')?.classList.toggle('active', isUsers);
        document.querySelectorAll('[data-sa-nav]').forEach(el => {
            el.classList.toggle('active', el.getAttribute('data-sa-nav') === section);
        });
        document.querySelectorAll('.topbar-dock-pill[data-sa-dock]').forEach(el => {
            el.classList.toggle('active', el.getAttribute('data-sa-dock') === section);
        });
    });

    if (isHome) renderHomePreview();

    if (window.location.hash !== `#${section}`) {
        history.replaceState(null, '', `#${section}`);
    }
}

// ─────────────────────────────────────────────
// Logout
// ─────────────────────────────────────────────
const handleLogout = async (e) => {
    e.preventDefault();
    await logoutUser();
};
document.getElementById('logoutBtn')?.addEventListener('click', handleLogout);
document.getElementById('mobileSaLogoutBtn')?.addEventListener('click', handleLogout);

// ─────────────────────────────────────────────
// Add Festival / Institute Modal
// ─────────────────────────────────────────────
const addModal = document.getElementById('addModal');
const addInstituteForm = document.getElementById('addInstituteForm');
const nameInputAdd = document.getElementById('name');
const slugInputAdd = document.getElementById('addPublicSlug');

if (nameInputAdd && slugInputAdd) {
    nameInputAdd.addEventListener('input', () => {
        if (!slugInputAdd.dataset.manual) {
            slugInputAdd.value = slugifyFestName(nameInputAdd.value, '');
        }
    });
    slugInputAdd.addEventListener('input', () => {
        slugInputAdd.dataset.manual = slugInputAdd.value.trim() ? '1' : '';
    });
}

document.getElementById('openAddModalBtn')?.addEventListener('click', openAddFestivalModal);
const hideAddModal = () => addModal.classList.add('hidden');
document.getElementById('closeAddModalBtn')?.addEventListener('click', hideAddModal);
document.getElementById('cancelAddModalBtn')?.addEventListener('click', hideAddModal);

async function submitAddFestival() {
    const instituteName = document.getElementById('name').value.trim();
    const rawSlug = document.getElementById('addPublicSlug').value.trim();
    const publicSlug = slugifyFestName(rawSlug || instituteName, '');
    const type = document.getElementById('type').value.trim() || 'Festival';
    const expiryRaw = document.getElementById('expiryDate').value;

    const alertBox = document.getElementById('modalAlert');
    if (!instituteName || !publicSlug) {
        alertBox.textContent = 'Please provide both festival name and URL slug.';
        alertBox.className = 'alert alert-error';
        alertBox.classList.remove('hidden');
        return;
    }

    const expiryDate = expiryRaw ? new Date(expiryRaw) : null;
    const btn = document.getElementById('saveInstituteBtn');
    const btnText = btn.querySelector('.btn-text');
    const spinner = btn.querySelector('.btn-spinner');

    btn.disabled = true;
    btnText?.classList.add('hidden');
    spinner?.classList.remove('hidden');

    try {
        const instPayload = {
            name: instituteName,
            instituteName: instituteName,
            type: type,
            instituteType: type,
            publicSlug: publicSlug,
            status: 'active',
            expiryDate: expiryDate,
            createdAt: serverTimestamp()
        };
        const ref = await addDoc(collection(db, 'institutes'), instPayload);
        await syncPublicFestEntry(ref.id, instPayload);
        showToast(`Created festival "/${publicSlug}"`);
        addInstituteForm.reset();
        hideAddModal();
    } catch (error) {
        console.error('Error creating institute:', error);
        showToast('Failed to create festival: ' + error.message, 'error');
    } finally {
        btn.disabled = false;
        btnText?.classList.remove('hidden');
        spinner?.classList.add('hidden');
    }
}

document.getElementById('saveInstituteBtn')?.addEventListener('click', submitAddFestival);
window.submitForm = submitAddFestival;

// ─────────────────────────────────────────────
// State & Reactive Institutes Pipeline
// ─────────────────────────────────────────────
let allInstitutes = [];
let allUsers = [];
let currentPage = 1;
let pageSize = 10;
let searchQuery = '';
let selectedStatus = 'all';
let selectedType = 'all';
let selectedDistrict = 'all';
let currentSort = 'date_desc';
let isControlsInitialized = false;

function refreshKpis() {
    const kpiTotal = document.getElementById('kpiTotalInsts');
    const kpiActive = document.getElementById('kpiActiveInsts');
    const kpiUsers = document.getElementById('kpiUsersCount');
    const pctEl = document.getElementById('saActivePct');
    const fillEl = document.getElementById('saHeroProgressFill');
    const totalCount = allInstitutes.length;
    const activeCount = allInstitutes.filter(i => i.status === 'active' && !i.isExpired).length;
    const activePct = totalCount > 0 ? Math.round((activeCount / totalCount) * 100) : 0;

    if (kpiTotal) kpiTotal.textContent = totalCount;
    if (kpiActive) kpiActive.textContent = activeCount;
    if (kpiUsers) kpiUsers.textContent = allUsers.length;
    if (pctEl) pctEl.textContent = `${activePct}%`;
    if (fillEl) fillEl.style.width = `${activePct}%`;
}

function initInstitutesControls() {
    if (isControlsInitialized) return;
    isControlsInitialized = true;

    const searchInput = document.getElementById('instSearchInput');
    const statusFilter = document.getElementById('instStatusFilter');
    const typeFilter = document.getElementById('instTypeFilter');
    const districtFilter = document.getElementById('instDistrictFilter');
    const sortSelect = document.getElementById('instSortSelect');
    const pageSizeSelect = document.getElementById('pageSizeSelect');
    const resetBtn = document.getElementById('resetFiltersBtn');

    const debounce = (fn, ms) => {
        let t;
        return (...args) => {
            clearTimeout(t);
            t = setTimeout(() => fn(...args), ms);
        };
    };

    searchInput?.addEventListener('input', debounce((e) => {
        searchQuery = e.target.value.trim().toLowerCase();
        currentPage = 1;
        applyFiltersAndRender();
    }, 180));

    statusFilter?.addEventListener('change', (e) => {
        selectedStatus = e.target.value;
        currentPage = 1;
        applyFiltersAndRender();
    });

    typeFilter?.addEventListener('change', (e) => {
        selectedType = e.target.value;
        currentPage = 1;
        applyFiltersAndRender();
    });

    districtFilter?.addEventListener('change', (e) => {
        selectedDistrict = e.target.value;
        currentPage = 1;
        applyFiltersAndRender();
    });

    sortSelect?.addEventListener('change', (e) => {
        currentSort = e.target.value;
        applyFiltersAndRender();
    });

    pageSizeSelect?.addEventListener('change', (e) => {
        pageSize = parseInt(e.target.value, 10) || 10;
        currentPage = 1;
        applyFiltersAndRender();
    });

    resetBtn?.addEventListener('click', () => {
        searchQuery = '';
        selectedStatus = 'all';
        selectedType = 'all';
        selectedDistrict = 'all';
        currentSort = 'date_desc';
        currentPage = 1;
        if (searchInput) searchInput.value = '';
        if (statusFilter) statusFilter.value = 'all';
        if (typeFilter) typeFilter.value = 'all';
        if (districtFilter) districtFilter.value = 'all';
        if (sortSelect) sortSelect.value = 'date_desc';
        applyFiltersAndRender();
    });

    document.querySelectorAll('.inst-table-th[data-sort]').forEach(th => {
        th.addEventListener('click', () => {
            const sortKey = th.getAttribute('data-sort');
            if (sortKey === 'name') {
                currentSort = currentSort === 'name_asc' ? 'name_desc' : 'name_asc';
            } else if (sortKey === 'district') {
                currentSort = currentSort === 'district_asc' ? 'district_desc' : 'district_asc';
            } else if (sortKey === 'status') {
                currentSort = currentSort === 'status_asc' ? 'status_desc' : 'status_asc';
            } else if (sortKey === 'expiry') {
                currentSort = currentSort === 'expiry_asc' ? 'expiry_desc' : 'expiry_asc';
            } else if (sortKey === 'date_desc') {
                currentSort = currentSort === 'date_desc' ? 'date_asc' : 'date_desc';
            }
            if (sortSelect) sortSelect.value = currentSort;
            applyFiltersAndRender();
        });
    });

    const viewModal = document.getElementById('viewModal');
    const hideViewModal = () => viewModal?.classList.add('hidden');
    document.getElementById('closeViewModalBtn')?.addEventListener('click', hideViewModal);
    document.getElementById('closeViewModalFooterBtn')?.addEventListener('click', hideViewModal);
}

function updateDistrictFilterOptions() {
    const districtFilter = document.getElementById('instDistrictFilter');
    if (!districtFilter) return;

    const districts = new Set();
    allInstitutes.forEach(inst => {
        if (inst.teacherPlace && inst.teacherPlace !== '—') {
            districts.add(inst.teacherPlace.trim());
        }
    });

    const currentVal = districtFilter.value;
    districtFilter.innerHTML = '<option value="all">All Locations</option>';
    Array.from(districts).sort().forEach(dist => {
        const opt = document.createElement('option');
        opt.value = dist;
        opt.textContent = dist;
        districtFilter.appendChild(opt);
    });

    districtFilter.value = districts.has(currentVal) ? currentVal : 'all';
    if (districtFilter.value === 'all') selectedDistrict = 'all';
}

function loadInstitutes() {
    initInstitutesControls();
    const loader = document.getElementById('institutesLoader');
    if (loader) loader.classList.remove('hidden');

    onSnapshot(collection(db, 'institutes'), (snapshot) => {
        if (loader) loader.classList.add('hidden');
        allInstitutes = [];

        snapshot.forEach((docSnap) => {
            const inst = docSnap.data();
            const instId = docSnap.id;
            const status = inst.status || 'active';
            const expiryDateObj = inst.expiryDate?.toDate?.() || (inst.expiryDate ? new Date(inst.expiryDate) : null);
            const isExpired = expiryDateObj && (Date.now() > expiryDateObj.getTime());
            const publicSlug = slugifyFestName(inst.publicSlug || instId, slugifyFestName(instId, 'fest'));

            allInstitutes.push({
                id: instId,
                publicSlug,
                name: inst.instituteName || inst.name || 'Unnamed Festival',
                type: inst.instituteType || inst.type || 'Festival',
                teacherName: inst.teacherName || '—',
                teacherPhone: inst.teacherPhone || '—',
                teacherPlace: inst.teacherPlace || inst.district || inst.location || inst.address || '—',
                teacherEmail: inst.teacherEmail || '—',
                status,
                isExpired,
                expiryDate: expiryDateObj,
                createdAt: inst.createdAt?.toDate?.() || inst.approvedAt?.toDate?.() || new Date(0),
                raw: inst
            });
        });

        updateDistrictFilterOptions();
        refreshKpis();
        applyFiltersAndRender();
        populateHomeFeaturedDropdown();
        renderHomePreview();
        if (allUsers.length > 0) renderUsersTable();
    }, (error) => {
        console.error('Error loading institutes:', error);
        if (loader) loader.classList.add('hidden');
        showToast('Failed to load festivals.', 'error');
    });
}

function applyFiltersAndRender() {
    const tableBody = document.getElementById('institutesTableBody');
    const countInfo = document.getElementById('instCountInfo');
    const resetBtn = document.getElementById('resetFiltersBtn');
    const pageInfoText = document.getElementById('pageInfoText');
    const paginationControls = document.getElementById('paginationControls');
    if (!tableBody) return;

    let filtered = allInstitutes.filter(inst => {
        if (searchQuery) {
            const hay = `${inst.name} ${inst.publicSlug} ${inst.id} ${inst.type} ${inst.teacherEmail} ${inst.teacherPlace} ${inst.teacherName}`.toLowerCase();
            if (!hay.includes(searchQuery)) return false;
        }
        if (selectedStatus !== 'all') {
            if (selectedStatus === 'expired' && !inst.isExpired) return false;
            if (selectedStatus === 'active' && (inst.status !== 'active' || inst.isExpired)) return false;
            if (selectedStatus === 'deactivated' && inst.status !== 'deactivated') return false;
        }
        if (selectedType !== 'all' && inst.type !== selectedType) return false;
        if (selectedDistrict !== 'all' && inst.teacherPlace !== selectedDistrict) return false;
        return true;
    });

    const isFiltered = Boolean(searchQuery || selectedStatus !== 'all' || selectedType !== 'all' || selectedDistrict !== 'all' || currentSort !== 'date_desc');
    resetBtn?.classList.toggle('hidden', !isFiltered);
    if (countInfo) countInfo.textContent = `Showing ${filtered.length} of ${allInstitutes.length} festivals`;

    filtered.sort((a, b) => {
        if (currentSort === 'name_asc') return a.name.localeCompare(b.name);
        if (currentSort === 'name_desc') return b.name.localeCompare(a.name);
        if (currentSort === 'district_asc') return a.teacherPlace.localeCompare(b.teacherPlace);
        if (currentSort === 'district_desc') return b.teacherPlace.localeCompare(a.teacherPlace);
        if (currentSort === 'status_asc') return a.status.localeCompare(b.status);
        if (currentSort === 'status_desc') return b.status.localeCompare(a.status);
        if (currentSort === 'date_asc') return a.createdAt - b.createdAt;
        if (currentSort === 'date_desc') return b.createdAt - a.createdAt;
        if (currentSort === 'expiry_asc') {
            return (a.expiryDate ? a.expiryDate.getTime() : Infinity) - (b.expiryDate ? b.expiryDate.getTime() : Infinity);
        }
        if (currentSort === 'expiry_desc') {
            return (b.expiryDate ? b.expiryDate.getTime() : 0) - (a.expiryDate ? a.expiryDate.getTime() : 0);
        }
        return 0;
    });

    const totalPages = Math.ceil(filtered.length / pageSize) || 1;
    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;

    const paginatedItems = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

    tableBody.innerHTML = '';
    if (filtered.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="8" style="text-align: center; padding: 2.5rem 1rem;">
                    <h4 style="margin: 0; font-size: 1rem;">No matching festivals found</h4>
                    <p style="margin: 0.25rem 0 0; font-size: 0.85rem; color: var(--text-muted);">Try adjusting search terms or create a new festival.</p>
                </td>
            </tr>
        `;
    } else {
        paginatedItems.forEach(inst => {
            const tr = document.createElement('tr');
            let badgeClass = inst.status === 'active' ? 'badge-active' : 'badge-inactive';
            let statusLabel = inst.status === 'active' ? 'Active' : 'Inactive';
            if (inst.isExpired) {
                badgeClass = 'badge-expired';
                statusLabel = 'Expired';
            }

            const expiryStr = inst.expiryDate ? inst.expiryDate.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : 'No Expiry';
            const expiryRawStr = inst.expiryDate ? inst.expiryDate.toISOString().split('T')[0] : '';
            const createdStr = inst.createdAt && inst.createdAt.getTime() > 0 ? inst.createdAt.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : '—';
            const editPayload = JSON.stringify({
                name: inst.name,
                type: inst.type,
                publicSlug: inst.publicSlug,
                expiryDate: expiryRawStr
            }).replace(/'/g, '&#39;');

            tr.innerHTML = `
                <td>
                    <div class="inst-row-title">${escapeHTML(inst.name)}</div>
                    <div style="display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap; margin-top:2px;">
                        <a href="/${encodeURIComponent(inst.publicSlug)}" target="_blank" rel="noopener" class="slug-pill-link">/${escapeHTML(inst.publicSlug)} ${uiIcon('arrowRight', { size: 12, frame: false })}</a>
                        <span style="font-size:0.72rem; color:var(--text-muted);" class="mono">ID: ${escapeHTML(inst.id)}</span>
                    </div>
                </td>
                <td><span style="font-weight:600;">${escapeHTML(inst.teacherPlace)}</span></td>
                <td>${inst.teacherEmail !== '—' ? `<a href="mailto:${escapeHTML(inst.teacherEmail)}" style="color:var(--primary); font-weight:600;">${escapeHTML(inst.teacherEmail)}</a>` : '<span style="color:var(--text-muted);">—</span>'}</td>
                <td><span class="mono" style="font-size:0.8rem;">${createdStr}</span></td>
                <td><span class="mono" style="font-size:0.8rem;">${expiryStr}</span></td>
                <td><span class="badge ${badgeClass}">${statusLabel}</span></td>
                <td>
                    <button
                        type="button"
                        class="geo-switch geo-switch-sm toggle-home-vis-btn"
                        role="switch"
                        aria-checked="${publicFestHiddenMap.get(inst.publicSlug) ? 'false' : 'true'}"
                        data-id="${escapeHTML(inst.id)}"
                        data-slug="${escapeHTML(inst.publicSlug)}"
                        data-name="${escapeHTML(inst.name)}"
                        data-status="${escapeHTML(inst.status)}"
                        title="${publicFestHiddenMap.get(inst.publicSlug) ? 'Hidden from home screen (direct link still works)' : 'Visible on home screen when directory is enabled'}"
                    ><span class="geo-switch-knob"></span></button>
                </td>
                <td style="text-align: right;">
                    <div style="display:inline-flex; align-items:center; justify-content:flex-end; gap:0.35rem;">
                        <button type="button" class="row-icon-btn btn-sa-inspect" data-id="${escapeHTML(inst.id)}" title="Inspect festival details" aria-label="Inspect ${escapeHTML(inst.name)}">
                            ${uiIcon('eye', { size: 15 })}
                        </button>
                        <div class="action-dropdown">
                            <button class="row-icon-btn dropdown-trigger" aria-label="More actions for ${escapeHTML(inst.name)}">
                                ${uiIcon('more', { size: 16 })}
                            </button>
                            <div class="dropdown-menu">
                                <button class="dropdown-item view-inst-btn" data-id="${escapeHTML(inst.id)}">${uiIcon('eye', { size: 15 })} Inspect Details</button>
                                <a class="dropdown-item" href="/${encodeURIComponent(inst.publicSlug)}" target="_blank" rel="noopener">${uiIcon('globe', { size: 15 })} Open Public Site</a>
                                <button class="dropdown-item edit-inst-btn" data-id="${escapeHTML(inst.id)}" data-all='${editPayload}'>${uiIcon('edit', { size: 15 })} Edit Festival</button>
                                <button class="dropdown-item login-inst-btn" data-id="${escapeHTML(inst.id)}" data-name="${escapeHTML(inst.name)}">${uiIcon('bolt', { size: 15 })} Open Fest Workspace</button>
                                <button class="dropdown-item toggle-status-btn" data-id="${escapeHTML(inst.id)}" data-status="${escapeHTML(inst.status)}">
                                    ${uiIcon(inst.status === 'active' ? 'lock' : 'check', { size: 15 })} ${inst.status === 'active' ? 'Deactivate' : 'Activate'}
                                </button>
                                <button class="dropdown-item delete-inst-btn text-danger" data-id="${escapeHTML(inst.id)}">${uiIcon('trash', { size: 15 })} Delete Festival</button>
                            </div>
                        </div>
                    </div>
                </td>
            `;
            tr.style.cursor = 'pointer';
            tr.addEventListener('click', (ev) => {
                if (ev.target.closest('a, button, .action-dropdown, .geo-switch')) return;
                openViewInstituteModal(inst.id);
            });
            tableBody.appendChild(tr);
        });
    }

    if (pageInfoText) pageInfoText.textContent = `Page ${currentPage} of ${totalPages}`;
    if (paginationControls) {
        paginationControls.innerHTML = '';
        const prevBtn = document.createElement('button');
        prevBtn.className = 'page-btn';
        prevBtn.setAttribute('aria-label', 'Previous page');
        prevBtn.innerHTML = uiIcon('chevronLeft', { size: 14 });
        prevBtn.disabled = currentPage === 1;
        prevBtn.onclick = () => { if (currentPage > 1) { currentPage--; applyFiltersAndRender(); } };
        paginationControls.appendChild(prevBtn);

        let startPage = Math.max(1, currentPage - 2);
        const endPage = Math.min(totalPages, startPage + 4);
        if (endPage - startPage < 4) startPage = Math.max(1, endPage - 4);
        for (let p = startPage; p <= endPage; p++) {
            const pBtn = document.createElement('button');
            pBtn.className = `page-btn ${p === currentPage ? 'active' : ''}`;
            pBtn.textContent = p;
            pBtn.onclick = () => { currentPage = p; applyFiltersAndRender(); };
            paginationControls.appendChild(pBtn);
        }

        const nextBtn = document.createElement('button');
        nextBtn.className = 'page-btn';
        nextBtn.setAttribute('aria-label', 'Next page');
        nextBtn.innerHTML = uiIcon('chevronRight', { size: 14 });
        nextBtn.disabled = currentPage === totalPages;
        nextBtn.onclick = () => { if (currentPage < totalPages) { currentPage++; applyFiltersAndRender(); } };
        paginationControls.appendChild(nextBtn);
    }

    bindInstituteRowActions();
}

function closeOpenRowDropdowns() {
    document.querySelectorAll('.dropdown-menu.show').forEach(m => {
        m.classList.remove('show');
        m.style.position = '';
        m.style.top = '';
        m.style.left = '';
        m.style.right = '';
        m.style.zIndex = '';
    });
}

if (!window.__saDropdownBound) {
    window.__saDropdownBound = true;
    document.addEventListener('click', () => closeOpenRowDropdowns());
    window.addEventListener('resize', () => closeOpenRowDropdowns());
    window.addEventListener('scroll', () => closeOpenRowDropdowns(), true);
}

function bindInstituteRowActions() {
    document.querySelectorAll('.dropdown-trigger').forEach(trigger => {
        trigger.addEventListener('click', (e) => {
            e.stopPropagation();
            const menu = trigger.closest('.action-dropdown')?.querySelector('.dropdown-menu');
            if (!menu) return;
            const willOpen = !menu.classList.contains('show');
            closeOpenRowDropdowns();
            if (!willOpen) return;
            menu.classList.add('show');
            menu.style.position = 'fixed';
            menu.style.zIndex = '99999';
            menu.style.right = 'auto';
            const rect = trigger.getBoundingClientRect();
            const menuW = Math.max(menu.offsetWidth || 200, 195);
            const menuH = menu.offsetHeight || 220;
            const left = Math.max(12, Math.min(rect.right - menuW, window.innerWidth - menuW - 12));
            const openUp = rect.bottom + menuH + 12 > window.innerHeight && rect.top > menuH + 12;
            const top = openUp ? Math.max(12, rect.top - menuH - 6) : Math.min(window.innerHeight - menuH - 12, rect.bottom + 6);
            menu.style.left = `${Math.round(left)}px`;
            menu.style.top = `${Math.round(top)}px`;
        });
    });

    document.querySelectorAll('.btn-sa-inspect').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            openViewInstituteModal(btn.getAttribute('data-id'));
        });
    });

    document.querySelectorAll('.view-inst-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            e.target.closest('.dropdown-menu')?.classList.remove('show');
            openViewInstituteModal(btn.getAttribute('data-id'));
        });
    });

    document.querySelectorAll('.edit-inst-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            e.target.closest('.dropdown-menu')?.classList.remove('show');
            openEditInstituteModal(e);
        });
    });

    document.querySelectorAll('.login-inst-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            e.target.closest('.dropdown-menu')?.classList.remove('show');
            loginAsAdmin(btn.getAttribute('data-id'), btn.getAttribute('data-name'));
        });
    });

    document.querySelectorAll('.toggle-home-vis-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const slug = btn.getAttribute('data-slug');
            const instId = btn.getAttribute('data-id');
            const name = btn.getAttribute('data-name') || slug;
            const status = btn.getAttribute('data-status') || 'active';
            if (!slug) return;

            const wasHidden = publicFestHiddenMap.get(slug) === true;
            const nextHidden = !wasHidden;
            const prevFeatured = homeSettingsState.featuredSlug;
            const clearedFeatured = nextHidden && prevFeatured === slug;

            optimisticMutate({
                label: nextHidden ? `${name} hidden from home screen` : `${name} shown on home screen`,
                apply: () => {
                    publicFestHiddenMap.set(slug, nextHidden);
                    btn.setAttribute('aria-checked', String(!nextHidden));
                    if (clearedFeatured) homeSettingsState.featuredSlug = '';
                    populateHomeFeaturedDropdown();
                    renderHomePreview();
                },
                revert: () => {
                    publicFestHiddenMap.set(slug, wasHidden);
                    btn.setAttribute('aria-checked', String(!wasHidden));
                    if (clearedFeatured) homeSettingsState.featuredSlug = prevFeatured;
                    populateHomeFeaturedDropdown();
                    renderHomePreview();
                },
                commit: async () => {
                    await setDoc(doc(db, 'publicFests', slug), {
                        slug,
                        instituteId: instId,
                        name,
                        status: status === 'active' ? 'active' : 'inactive',
                        hiddenFromHome: nextHidden,
                        updatedAt: serverTimestamp()
                    }, { merge: true });
                    if (clearedFeatured && auth.currentUser) {
                        const uiDefaults = resolveUiEngineConfig(homeSettingsState);
                        await setDoc(doc(db, 'config', 'platformHome'), {
                            showHostedCount: homeSettingsState.showHostedCount,
                            showHostedDirectory: homeSettingsState.showHostedDirectory,
                            heroTitle: homeSettingsState.heroTitle,
                            heroSubtitle: homeSettingsState.heroSubtitle,
                            aboutSummary: homeSettingsState.aboutSummary,
                            featuredSlug: '',
                            accentPreset: uiDefaults.accentPreset,
                            glassBlurPx: uiDefaults.glassBlurPx,
                            specularLevel: uiDefaults.specularLevel,
                            ambientOrbs: uiDefaults.ambientOrbs,
                            updatedBy: auth.currentUser.uid,
                            updatedAt: serverTimestamp()
                        });
                    }
                },
                undoCommit: async () => {
                    await setDoc(doc(db, 'publicFests', slug), {
                        hiddenFromHome: wasHidden,
                        updatedAt: serverTimestamp()
                    }, { merge: true });
                }
            });
        });
    });

    document.querySelectorAll('.delete-inst-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            e.target.closest('.dropdown-menu')?.classList.remove('show');
            deleteInstitute(e);
        });
    });

    document.querySelectorAll('.toggle-status-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            e.target.closest('.dropdown-menu')?.classList.remove('show');
            toggleStatus(e);
        });
    });

    if (!window.hasGlobalDropdownListener) {
        window.hasGlobalDropdownListener = true;
        window.addEventListener('click', () => {
            document.querySelectorAll('.dropdown-menu.show').forEach(menu => menu.classList.remove('show'));
        });
    }
}

async function openViewInstituteModal(instId) {
    const inst = allInstitutes.find(item => item.id === instId);
    if (!inst) return;

    let badgeClass = inst.status === 'active' ? 'badge-active' : 'badge-inactive';
    let statusLabel = inst.status === 'active' ? 'Active' : 'Inactive';
    if (inst.isExpired) {
        badgeClass = 'badge-expired';
        statusLabel = 'Expired';
    }

    const expiryStr = inst.expiryDate ? inst.expiryDate.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : 'No Expiry Set';
    const createdStr = inst.createdAt && inst.createdAt.getTime() > 0 ? inst.createdAt.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : '—';
    const expiryRawStr = inst.expiryDate ? inst.expiryDate.toISOString().split('T')[0] : '';

    const bodyHTML = `
        <div style="display:flex; flex-direction:column; gap:1rem;">
            <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:0.85rem; padding:1rem; border-radius:14px; border:1px solid var(--border-color); background:var(--bg-main); flex-wrap:wrap;">
                <div style="min-width:0;">
                    <span class="badge badge-active" style="margin-bottom:0.35rem;">${escapeHTML(inst.type)}</span>
                    <h3 style="margin:0; font-size:1.15rem; font-weight:800; color:var(--text-dark);">${escapeHTML(inst.name)}</h3>
                    <a href="/${encodeURIComponent(inst.publicSlug)}" target="_blank" rel="noopener" class="slug-pill-link" style="margin-top:0.25rem; display:inline-flex; align-items:center; gap:0.3rem;">${uiIcon('globe', { size: 13 })} /${escapeHTML(inst.publicSlug)}</a>
                </div>
                <span class="badge ${badgeClass}">${statusLabel}</span>
            </div>

            <div style="display:grid; grid-template-columns:1fr; gap:0.65rem;">
                <div style="padding:0.8rem 0.95rem; border-radius:12px; border:1px solid var(--border-color); background:var(--bg-card);">
                    <div class="sa-kpi-label">Institute ID</div>
                    <div class="mono" style="font-weight:700; font-size:0.82rem; margin-top:4px; word-break:break-all;">${escapeHTML(inst.id)}</div>
                </div>
                <div style="padding:0.8rem 0.95rem; border-radius:12px; border:1px solid var(--border-color); background:var(--bg-card);">
                    <div class="sa-kpi-label">Primary Admin / Contact</div>
                    <div style="font-weight:700; font-size:0.86rem; margin-top:4px;">${escapeHTML(inst.teacherName)} (${escapeHTML(inst.teacherEmail)})</div>
                </div>
                <div style="padding:0.8rem 0.95rem; border-radius:12px; border:1px solid var(--border-color); background:var(--bg-card);">
                    <div class="sa-kpi-label">Created / Expiry</div>
                    <div class="mono tabular-nums" style="font-weight:700; font-size:0.82rem; margin-top:4px;">${createdStr} &rarr; ${expiryStr}</div>
                </div>
            </div>

            <div style="display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:0.55rem; text-align:center;">
                <div style="padding:0.75rem 0.5rem; border-radius:12px; border:1px solid var(--border-color); background:var(--bg-main);">
                    <div class="mono tabular-nums" style="font-size:1.15rem; font-weight:800; color:var(--primary);" id="inspStatStudents">…</div>
                    <div class="sa-kpi-label">Students</div>
                </div>
                <div style="padding:0.75rem 0.5rem; border-radius:12px; border:1px solid var(--border-color); background:var(--bg-main);">
                    <div class="mono tabular-nums" style="font-size:1.15rem; font-weight:800;" id="inspStatPrograms">…</div>
                    <div class="sa-kpi-label">Programs</div>
                </div>
                <div style="padding:0.75rem 0.5rem; border-radius:12px; border:1px solid var(--border-color); background:var(--bg-main);">
                    <div class="mono tabular-nums" style="font-size:1.15rem; font-weight:800;" id="inspStatTeams">…</div>
                    <div class="sa-kpi-label">Teams</div>
                </div>
                <div style="padding:0.75rem 0.5rem; border-radius:12px; border:1px solid var(--border-color); background:var(--bg-main);">
                    <div class="mono tabular-nums" style="font-size:1.15rem; font-weight:800;" id="inspStatCategories">…</div>
                    <div class="sa-kpi-label">Categories</div>
                </div>
                <div style="padding:0.75rem 0.5rem; border-radius:12px; border:1px solid var(--border-color); background:var(--bg-main);">
                    <div class="mono tabular-nums" style="font-size:1.15rem; font-weight:800;" id="inspStatJudges">…</div>
                    <div class="sa-kpi-label">Judges</div>
                </div>
                <div style="padding:0.75rem 0.5rem; border-radius:12px; border:1px solid var(--border-color); background:var(--bg-main);">
                    <div class="mono tabular-nums" style="font-size:1.15rem; font-weight:800; color:var(--primary);" id="inspStatResults">…</div>
                    <div class="sa-kpi-label">Published</div>
                </div>
            </div>
        </div>
    `;

    const footerHTML = `
        <button type="button" class="btn btn-primary btn-sm" id="inspOpenWorkspaceBtn" style="display:inline-flex; align-items:center; gap:0.35rem;">${uiIcon('bolt', { size: 14 })} Open Workspace</button>
        <a class="btn btn-secondary btn-sm" href="/${encodeURIComponent(inst.publicSlug)}" target="_blank" rel="noopener" style="display:inline-flex; align-items:center; gap:0.35rem; text-decoration:none;">${uiIcon('globe', { size: 14 })} Public Site</a>
        <button type="button" class="btn btn-secondary btn-sm" id="inspQuickEditBtn" style="display:inline-flex; align-items:center; gap:0.35rem;">${uiIcon('edit', { size: 14 })} Edit Details</button>
    `;

    openInspector({
        title: inst.name,
        bodyHTML,
        footerHTML,
        onMount: ({ footEl, close }) => {
            footEl.querySelector('#inspOpenWorkspaceBtn')?.addEventListener('click', () => {
                close();
                loginAsAdmin(inst.id, inst.name);
            });
            footEl.querySelector('#inspQuickEditBtn')?.addEventListener('click', () => {
                close();
                openEditInstituteModal({
                    target: {
                        closest: () => null,
                        getAttribute: (attr) => {
                            if (attr === 'data-id') return inst.id;
                            if (attr === 'data-all') {
                                return JSON.stringify({
                                    name: inst.name,
                                    type: inst.type,
                                    publicSlug: inst.publicSlug,
                                    expiryDate: expiryRawStr
                                });
                            }
                            return null;
                        }
                    }
                });
            });
        }
    });

    try {
        const metaRef = doc(db, 'institutes', instId, 'metadata', 'dashboard');
        let metaSnap = await getDoc(metaRef);
        if (!metaSnap.exists()) {
            await updateDashboardMetadata(instId);
            metaSnap = await getDoc(metaRef);
        }
        const meta = metaSnap.exists() ? metaSnap.data() : {};
        const setTxt = (id, val) => {
            const el = document.getElementById(id);
            if (el) el.textContent = val;
        };
        setTxt('inspStatStudents', meta.studentsCount ?? 0);
        setTxt('inspStatPrograms', meta.programsCount ?? 0);
        setTxt('inspStatJudges', meta.judgesCount ?? 0);
        setTxt('inspStatTeams', meta.teamsCount ?? 0);
        setTxt('inspStatCategories', meta.categoriesCount ?? 0);
        setTxt('inspStatResults', meta.publishedResultsCount ?? 0);
    } catch (err) {
        console.error('Error loading festival metadata:', err);
    }
}

async function toggleStatus(e) {
    const btn = e.target.closest('.toggle-status-btn');
    if (!btn || btn.disabled) return;
    const instId = btn.getAttribute('data-id');
    const currentStatus = btn.getAttribute('data-status') || 'active';
    const newStatus = currentStatus === 'active' ? 'deactivated' : 'active';
    const inst = allInstitutes.find(i => i.id === instId);

    btn.disabled = true;
    try {
        await updateDoc(doc(db, 'institutes', instId), { status: newStatus });
        if (inst) {
            await syncPublicFestEntry(instId, { ...(inst.raw || {}), name: inst.name, publicSlug: inst.publicSlug, status: newStatus });
        }
        showToast(`Festival ${newStatus === 'active' ? 'activated' : 'deactivated'}.`);
    } catch (err) {
        console.error('Status toggle error:', err);
        showToast(`Failed to update status: ${err.message}`, 'error');
        btn.disabled = false;
    }
}

function loginAsAdmin(instId, instName) {
    sessionStorage.setItem('impersonatedInstituteId', instId);
    sessionStorage.setItem('impersonatedInstituteName', instName);
    sessionStorage.setItem('superAdminImpersonating', 'true');
    showToast(`Opening ${instName}...`);
    setTimeout(() => {
        window.location.href = '/pages/admin-dashboard.html';
    }, 350);
}

// ─────────────────────────────────────────────
// Edit & Delete Festival
// ─────────────────────────────────────────────
const editModal = document.getElementById('editModal');
const hideEditModal = () => editModal.classList.add('hidden');
document.getElementById('closeEditModalBtn')?.addEventListener('click', hideEditModal);
document.getElementById('cancelEditModalBtn')?.addEventListener('click', hideEditModal);

function openEditInstituteModal(e) {
    const btn = (e.target.closest && e.target.closest('.edit-inst-btn')) || e.target;
    const instId = btn.getAttribute('data-id');
    const data = safeJsonParse(btn.getAttribute('data-all'), null);
    if (!instId || !data) {
        showToast('Could not read festival details. Please refresh.', 'error');
        return;
    }

    document.getElementById('editInstId').value = instId;
    document.getElementById('editOldSlug').value = data.publicSlug || slugifyFestName(instId, 'fest');
    document.getElementById('editName').value = data.name || '';
    document.getElementById('editPublicSlug').value = data.publicSlug || slugifyFestName(data.name, 'fest');
    document.getElementById('editType').value = data.type || 'Madrasa';
    document.getElementById('editExpiryDate').value = data.expiryDate || '';

    document.getElementById('editModalAlert').classList.add('hidden');
    editModal.classList.remove('hidden');
}

document.getElementById('updateInstituteBtn')?.addEventListener('click', async () => {
    const instId = document.getElementById('editInstId').value;
    const oldSlug = document.getElementById('editOldSlug').value;
    const name = document.getElementById('editName').value.trim();
    const publicSlug = slugifyFestName(document.getElementById('editPublicSlug').value.trim() || name, '');
    const type = document.getElementById('editType').value.trim();
    const expiryRaw = document.getElementById('editExpiryDate').value;

    const alertBox = document.getElementById('editModalAlert');
    if (!name || !type || !publicSlug) {
        alertBox.textContent = 'Please fill in all required fields including URL slug.';
        alertBox.className = 'alert alert-error';
        alertBox.classList.remove('hidden');
        return;
    }

    const expiryDate = expiryRaw ? new Date(expiryRaw) : null;
    const btn = document.getElementById('updateInstituteBtn');
    btn.disabled = true;
    btn.querySelector('.btn-text')?.classList.add('hidden');
    btn.querySelector('.btn-spinner')?.classList.remove('hidden');

    try {
        const instObj = allInstitutes.find(i => i.id === instId);
        const updates = {
            name,
            instituteName: name,
            type,
            instituteType: type,
            publicSlug,
            expiryDate
        };
        await updateDoc(doc(db, 'institutes', instId), updates);
        if (oldSlug && oldSlug !== publicSlug) {
            await deleteDoc(doc(db, 'publicFests', oldSlug)).catch(() => { });
        }
        await syncPublicFestEntry(instId, { ...(instObj?.raw || {}), ...updates });
        showToast('Festival updated successfully!');
        hideEditModal();
    } catch (err) {
        showToast(`Failed to update festival: ${err.message}`, 'error');
    } finally {
        btn.disabled = false;
        btn.querySelector('.btn-text')?.classList.remove('hidden');
        btn.querySelector('.btn-spinner')?.classList.add('hidden');
    }
});

async function deleteInstitute(e) {
    const btn = (e.target.closest && e.target.closest('.delete-inst-btn')) || e.target;
    const instId = btn.getAttribute('data-id');
    const instObj = allInstitutes.find(i => i.id === instId);
    const confirmed = await window.customConfirm('Are you sure you want to delete this festival? This action cannot be undone.');
    if (!confirmed) return;

    try {
        await deleteDoc(doc(db, 'institutes', instId));
        if (instObj?.publicSlug) {
            await deleteDoc(doc(db, 'publicFests', instObj.publicSlug)).catch(() => { });
        }
        showToast('Festival deleted successfully.');
    } catch (err) {
        showToast(`Failed to delete festival: ${err.message}`, 'error');
    }
}

// ─────────────────────────────────────────────
// Pending Google Access Requests
// ─────────────────────────────────────────────
function loadPendingAdmins() {
    const grid = document.getElementById('pendingGrid');
    const loader = document.getElementById('pendingLoader');
    const badge = document.getElementById('pendingBadge');
    if (loader) loader.classList.remove('hidden');

    const q = query(collection(db, 'teachers'), where('status', '==', 'pending'));

    onSnapshot(q, (snapshot) => {
        if (!grid) return;
        grid.innerHTML = '';
        if (loader) loader.classList.add('hidden');

        const count = snapshot.size;
        const kpiPending = document.getElementById('kpiPendingCount');
        if (kpiPending) kpiPending.textContent = count;

        if (badge) {
            badge.textContent = count;
            badge.classList.toggle('hidden', count === 0);
        }

        if (snapshot.empty) {
            grid.innerHTML = `
                <div class="empty-state" style="margin-top:1.5rem;">
                    <div class="empty-state-icon">${uiIcon('check', { size: 32, frame: true })}</div>
                    <h3>All Clear</h3>
                    <p>No pending Google access requests at this time.</p>
                </div>
            `;
            return;
        }

        let tableRows = '';
        snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            const uid = docSnap.id;
            const createdAt = data.createdAt?.toDate?.() || new Date();
            const dateStr = createdAt.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
            const avatarContent = data.photoURL
                ? `<img src="${escapeHTML(data.photoURL)}" alt="">`
                : escapeHTML((data.fullName || data.email || 'U')[0].toUpperCase());

            tableRows += `
                <tr>
                    <td>
                        <div class="table-teacher-name">
                            <div class="table-avatar">${avatarContent}</div>
                            <span>${escapeHTML(data.fullName || 'Google User')}</span>
                        </div>
                    </td>
                    <td><a href="mailto:${escapeHTML(data.email)}" style="color: var(--primary); font-weight: 600;">${escapeHTML(data.email)}</a></td>
                    <td class="mono">${dateStr}</td>
                    <td><span class="badge badge-pending">Pending</span></td>
                    <td style="text-align: right;">
                        <div style="display: flex; gap: 0.5rem; justify-content: flex-end; flex-wrap:wrap;">
                            <button class="btn btn-primary btn-sm approve-btn" data-uid="${escapeHTML(uid)}" data-email="${escapeHTML(data.email)}" data-name="${escapeHTML(data.fullName || '')}">
                                Approve &amp; Assign
                            </button>
                            <button class="btn btn-danger btn-sm reject-btn" data-uid="${escapeHTML(uid)}">
                                Reject
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        });

        grid.innerHTML = `
            <div class="table-responsive">
                <table class="premium-table">
                    <thead>
                        <tr>
                            <th>Google User</th>
                            <th>Email</th>
                            <th>Requested Date</th>
                            <th>Status</th>
                            <th style="text-align: right;">Actions</th>
                        </tr>
                    </thead>
                    <tbody>${tableRows}</tbody>
                </table>
            </div>
        `;

        document.querySelectorAll('.approve-btn').forEach(btn => btn.addEventListener('click', openApproveModal));
        document.querySelectorAll('.reject-btn').forEach(btn => btn.addEventListener('click', rejectAdmin));
    }, (error) => {
        console.error('Error loading pending requests:', error);
        if (loader) loader.classList.add('hidden');
        showToast('Failed to load pending requests.', 'error');
    });
}

// ─────────────────────────────────────────────
// Approve Modal (Existing Fest OR New Fest, Teacher or Admin)
// ─────────────────────────────────────────────
const approveModal = document.getElementById('approveModal');
const approveInstNameInput = document.getElementById('approveInstName');
const approveInstSlugInput = document.getElementById('approveInstSlug');

if (approveInstNameInput && approveInstSlugInput) {
    approveInstNameInput.addEventListener('input', () => {
        if (!approveInstSlugInput.dataset.manual) {
            approveInstSlugInput.value = slugifyFestName(approveInstNameInput.value, '');
        }
    });
    approveInstSlugInput.addEventListener('input', () => {
        approveInstSlugInput.dataset.manual = approveInstSlugInput.value.trim() ? '1' : '';
    });
}

function syncApproveModeBoxes() {
    const mode = document.querySelector('input[name="approveMode"]:checked')?.value || 'existing';
    document.getElementById('approveExistingBox')?.classList.toggle('hidden', mode !== 'existing');
    document.getElementById('approveNewBox')?.classList.toggle('hidden', mode !== 'new');
}

document.querySelectorAll('input[name="approveMode"]').forEach(radio => {
    radio.addEventListener('change', syncApproveModeBoxes);
});

function updateExpiryPreview() {
    const durationSelect = document.getElementById('approvePlanDuration');
    const previewEl = document.getElementById('approveExpiryPreview');
    if (!durationSelect || !previewEl) return;
    const days = parseInt(durationSelect.value, 10) || 365;
    const expiry = new Date();
    expiry.setDate(expiry.getDate() + days);
    previewEl.textContent = `Expires on: ${expiry.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}`;
}
document.getElementById('approvePlanDuration')?.addEventListener('change', updateExpiryPreview);

function populateExistingFestSelect() {
    const sel = document.getElementById('approveExistingInstId');
    if (!sel) return;
    sel.innerHTML = '';
    if (allInstitutes.length === 0) {
        sel.innerHTML = '<option value="">No festivals available — switch to Create New Fest</option>';
        return;
    }
    allInstitutes
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name))
        .forEach(inst => {
            const opt = document.createElement('option');
            opt.value = inst.id;
            opt.textContent = `${inst.name} (/${inst.publicSlug})`;
            sel.appendChild(opt);
        });
}

function openApproveModal(e) {
    const trigger = e.target.closest('.approve-btn') || e.target;
    const uid = trigger.getAttribute('data-uid');
    const email = trigger.getAttribute('data-email');
    const name = trigger.getAttribute('data-name') || 'Google User';

    document.getElementById('approveUid').value = uid;
    document.getElementById('approveName').textContent = name;
    document.getElementById('approveEmail').textContent = email;
    document.getElementById('approveRole').value = 'teacher';

    populateExistingFestSelect();
    const defaultMode = allInstitutes.length > 0 ? 'existing' : 'new';
    const modeRadio = document.querySelector(`input[name="approveMode"][value="${defaultMode}"]`);
    if (modeRadio) modeRadio.checked = true;
    syncApproveModeBoxes();

    if (approveInstNameInput) approveInstNameInput.value = '';
    if (approveInstSlugInput) {
        approveInstSlugInput.value = '';
        approveInstSlugInput.dataset.manual = '';
    }
    document.getElementById('approveInstType').value = 'Madrasa';
    document.getElementById('approvePlanDuration').value = '365';
    updateExpiryPreview();

    approveModal.classList.remove('hidden');
}

document.getElementById('closeApproveModalBtn')?.addEventListener('click', () => approveModal.classList.add('hidden'));
document.getElementById('cancelApproveBtn')?.addEventListener('click', () => approveModal.classList.add('hidden'));

document.getElementById('confirmApproveBtn')?.addEventListener('click', async () => {
    const uid = document.getElementById('approveUid').value;
    const email = document.getElementById('approveEmail').textContent.trim();
    const displayName = document.getElementById('approveName').textContent.trim();
    const assignedRole = document.getElementById('approveRole').value === 'admin' ? 'admin' : 'teacher';
    const mode = document.querySelector('input[name="approveMode"]:checked')?.value || 'existing';

    const btn = document.getElementById('confirmApproveBtn');
    const btnText = btn.querySelector('.btn-text');
    const spinner = btn.querySelector('.btn-spinner');

    btn.disabled = true;
    btnText?.classList.add('hidden');
    spinner?.classList.remove('hidden');

    try {
        const teacherRef = doc(db, 'teachers', uid);
        const teacherSnap = await getDoc(teacherRef);
        const teacherData = teacherSnap.exists() ? teacherSnap.data() : {};

        let instituteId = '';
        let instituteName = '';

        if (mode === 'existing') {
            instituteId = document.getElementById('approveExistingInstId').value;
            if (!instituteId) {
                throw new Error('Please select an existing festival or switch to Create New Fest.');
            }
            const instObj = allInstitutes.find(i => i.id === instituteId);
            instituteName = instObj ? instObj.name : instituteId;
        } else {
            instituteName = approveInstNameInput.value.trim();
            const publicSlug = slugifyFestName(approveInstSlugInput.value.trim() || instituteName, '');
            const instituteType = document.getElementById('approveInstType').value || 'Festival';
            const durationDays = parseInt(document.getElementById('approvePlanDuration').value, 10) || 365;

            if (!instituteName || !publicSlug) {
                throw new Error('Please enter a Festival Name and URL Slug.');
            }
            const expiryDate = new Date();
            expiryDate.setDate(expiryDate.getDate() + durationDays);

            const instPayload = {
                name: instituteName,
                instituteName,
                type: instituteType,
                instituteType,
                publicSlug,
                teacherName: teacherData.fullName || displayName || '—',
                teacherEmail: teacherData.email || email,
                teacherPhone: teacherData.phone || '—',
                teacherPlace: teacherData.place || '—',
                createdAt: teacherData.createdAt || serverTimestamp(),
                approvedAt: serverTimestamp(),
                expiryDate,
                status: 'active'
            };
            const instRef = await addDoc(collection(db, 'institutes'), instPayload);
            instituteId = instRef.id;
            await syncPublicFestEntry(instituteId, instPayload);
        }

        await setDoc(doc(db, 'users', uid), {
            uid,
            email: teacherData.email || email,
            displayName: teacherData.fullName || displayName,
            photoURL: teacherData.photoURL || '',
            role: assignedRole,
            instituteId,
            instituteName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
        }, { merge: true });

        if (teacherSnap.exists()) {
            await updateDoc(teacherRef, {
                status: 'approved',
                role: assignedRole,
                approvedAt: serverTimestamp(),
                instituteId,
                instituteName
            });
        }

        approveModal.classList.add('hidden');
        showToast(`Approved ${displayName} as ${assignedRole.toUpperCase()} for ${instituteName}.`);
    } catch (error) {
        console.error('Approval Error:', error);
        showToast(error.message || 'Failed to approve user.', 'error');
    } finally {
        btn.disabled = false;
        btnText?.classList.remove('hidden');
        spinner?.classList.add('hidden');
    }
});

async function rejectAdmin(e) {
    const trigger = e.target.closest('.reject-btn') || e.target;
    const uid = trigger.getAttribute('data-uid');
    const confirmed = await window.customConfirm('Reject this Google access request?');
    if (!confirmed) return;

    try {
        await updateDoc(doc(db, 'teachers', uid), {
            status: 'rejected',
            rejectedAt: serverTimestamp()
        });
        showToast('Request rejected.');
    } catch (error) {
        showToast('Failed to reject: ' + error.message, 'error');
    }
}

// ─────────────────────────────────────────────
// Users & Roles Management (Promote / Assign / Revoke)
// ─────────────────────────────────────────────
let usersSearch = '';
let usersRoleFilterVal = 'all';

document.getElementById('usersSearchInput')?.addEventListener('input', (e) => {
    usersSearch = e.target.value.trim().toLowerCase();
    renderUsersTable();
});
document.getElementById('usersRoleFilter')?.addEventListener('change', (e) => {
    usersRoleFilterVal = e.target.value;
    renderUsersTable();
});

function loadUsers() {
    onSnapshot(collection(db, 'users'), (snapshot) => {
        allUsers = [];
        snapshot.forEach(docSnap => {
            allUsers.push({ id: docSnap.id, ...docSnap.data() });
        });
        refreshKpis();
        renderUsersTable();
    }, (error) => {
        console.error('Error loading users:', error);
    });
}

function renderUsersTable() {
    const tbody = document.getElementById('usersTableBody');
    const countInfo = document.getElementById('usersCountInfo');
    if (!tbody) return;

    const instMap = new Map(allInstitutes.map(i => [i.id, i]));
    const filtered = allUsers.filter(u => {
        if (usersRoleFilterVal !== 'all' && u.role !== usersRoleFilterVal) return false;
        if (usersSearch) {
            const instName = instMap.get(u.instituteId)?.name || u.instituteName || '';
            const hay = `${u.displayName || ''} ${u.email || ''} ${instName} ${u.role || ''}`.toLowerCase();
            if (!hay.includes(usersSearch)) return false;
        }
        return true;
    }).sort((a, b) => (a.email || '').localeCompare(b.email || ''));

    if (countInfo) countInfo.textContent = `Showing ${filtered.length} of ${allUsers.length} authorized users`;

    if (filtered.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="5" style="text-align:center; padding:2.5rem 1rem; color:var(--text-muted);">
                    No authorized users match the current filter.
                </td>
            </tr>
        `;
        return;
    }

    const currentUserEmail = auth.currentUser?.email?.toLowerCase() || '';

    tbody.innerHTML = filtered.map(u => {
        const isPrimarySuper = (u.email || '').toLowerCase() === PRIMARY_SUPER_ADMIN_EMAIL;
        const canModifyPrimary = !isPrimarySuper || currentUserEmail === PRIMARY_SUPER_ADMIN_EMAIL;
        const avatarHtml = u.photoURL
            ? `<img src="${escapeHTML(u.photoURL)}" alt="">`
            : escapeHTML((u.displayName || u.email || 'U')[0].toUpperCase());

        const festOptions = [`<option value="">— Unassigned —</option>`]
            .concat(
                allInstitutes
                    .slice()
                    .sort((a, b) => a.name.localeCompare(b.name))
                    .map(inst => `<option value="${escapeHTML(inst.id)}" ${u.instituteId === inst.id ? 'selected' : ''}>${escapeHTML(inst.name)} (/${escapeHTML(inst.publicSlug)})</option>`)
            ).join('');

        return `
            <tr data-user-id="${escapeHTML(u.id)}">
                <td>
                    <div class="table-teacher-name">
                        <div class="table-avatar">${avatarHtml}</div>
                        <span>${escapeHTML(u.displayName || u.email?.split('@')[0] || 'User')}</span>
                    </div>
                </td>
                <td class="mono" style="font-size:0.82rem;">${escapeHTML(u.email || '—')}</td>
                <td>
                    <select class="toolbar-select user-role-select" style="min-height:36px; padding:0.35rem 1.7rem 0.35rem 0.65rem;" ${!canModifyPrimary ? 'disabled' : ''}>
                        <option value="teacher" ${u.role === 'teacher' ? 'selected' : ''}>Teacher (Fest Full Access)</option>
                        <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Admin (Fest Manager)</option>
                        <option value="super_admin" ${u.role === 'super_admin' ? 'selected' : ''}>Super Admin</option>
                    </select>
                </td>
                <td>
                    <select class="toolbar-select user-fest-select" style="min-height:36px; padding:0.35rem 1.7rem 0.35rem 0.65rem; max-width:240px;" ${!canModifyPrimary ? 'disabled' : ''}>
                        ${festOptions}
                    </select>
                </td>
                <td style="text-align:right; white-space:nowrap;">
                    <div style="display:inline-flex; gap:0.45rem;">
                        <button class="btn btn-primary btn-sm save-user-btn" data-uid="${escapeHTML(u.id)}" ${!canModifyPrimary ? 'disabled' : ''}>Save</button>
                        <button class="btn btn-danger btn-sm revoke-user-btn" data-uid="${escapeHTML(u.id)}" ${isPrimarySuper ? 'disabled title="Primary Super Admin protected"' : ''}>Revoke</button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');

    tbody.querySelectorAll('.save-user-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
            const uid = btn.getAttribute('data-uid');
            const row = btn.closest('tr');
            const newRole = row.querySelector('.user-role-select').value;
            const newInstId = row.querySelector('.user-fest-select').value;
            const instObj = allInstitutes.find(i => i.id === newInstId);

            if ((newRole === 'teacher' || newRole === 'admin') && !newInstId) {
                showToast('Please select a festival for this user.', 'error');
                return;
            }

            btn.disabled = true;
            try {
                await updateDoc(doc(db, 'users', uid), {
                    role: newRole,
                    instituteId: newInstId || '',
                    instituteName: instObj ? instObj.name : '',
                    updatedAt: serverTimestamp()
                });
                showToast('User role and festival updated.');
            } catch (err) {
                showToast('Failed to update user: ' + err.message, 'error');
            } finally {
                btn.disabled = false;
            }
        });
    });

    tbody.querySelectorAll('.revoke-user-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
            const uid = btn.getAttribute('data-uid');
            const ok = await window.customConfirm('Revoke this user’s dashboard access? They will revert to unapproved state on next sign-in.');
            if (!ok) return;
            try {
                await deleteDoc(doc(db, 'users', uid));
                showToast('User access revoked.');
            } catch (err) {
                showToast('Failed to revoke access: ' + err.message, 'error');
            }
        });
    });
}

// ─────────────────────────────────────────────
// Mobile Sidebar Drawer Navigation
// ─────────────────────────────────────────────
const sidebar = document.querySelector('.sidebar');
const sidebarOverlay = document.getElementById('sidebarOverlay');
const mobileMenuBtn = document.getElementById('mobileMenuBtn');
const closeSidebarBtn = document.getElementById('closeSidebarBtn');

function openSidebarDrawer() {
    sidebar?.classList.add('open');
    sidebarOverlay?.classList.add('active');
    mobileMenuBtn?.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
}

function closeSidebarDrawer() {
    sidebar?.classList.remove('open');
    sidebarOverlay?.classList.remove('active');
    mobileMenuBtn?.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
}

if (mobileMenuBtn && !mobileMenuBtn.dataset.drawerBound) {
    mobileMenuBtn.dataset.drawerBound = '1';
    mobileMenuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openSidebarDrawer();
    });
}
if (closeSidebarBtn && !closeSidebarBtn.dataset.drawerBound) {
    closeSidebarBtn.dataset.drawerBound = '1';
    closeSidebarBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        closeSidebarDrawer();
    });
}
if (sidebarOverlay && !sidebarOverlay.dataset.drawerBound) {
    sidebarOverlay.dataset.drawerBound = '1';
    sidebarOverlay.addEventListener('click', closeSidebarDrawer);
}
document.querySelectorAll('.sidebar-nav .nav-item').forEach(item => {
    item.addEventListener('click', closeSidebarDrawer);
});
window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sidebar?.classList.contains('open')) {
        closeSidebarDrawer();
    }
});
window.addEventListener('resize', () => {
    if (window.innerWidth > 1024) {
        closeSidebarDrawer();
    }
});
// ─────────────────────────────────────────────
// Super Admin Home Screen Control Center
// ─────────────────────────────────────────────
let homeSettingsState = { ...DEFAULT_PLATFORM_HOME };
const publicFestHiddenMap = new Map();
let homeControlsBound = false;

function syncHomeFormFields() {
    const cToggle = document.getElementById('toggleShowHostedCount');
    const dToggle = document.getElementById('toggleShowHostedDirectory');
    const tInput = document.getElementById('homeHeroTitle');
    const sInput = document.getElementById('homeHeroSubtitle');
    const aInput = document.getElementById('homeAboutSummary');
    const fSelect = document.getElementById('homeFeaturedSlug');
    const blurInput = document.getElementById('homeGlassBlurPx');
    const blurVal = document.getElementById('homeGlassBlurValue');
    const orbsToggle = document.getElementById('toggleHomeAmbientOrbs');

    if (cToggle) cToggle.setAttribute('aria-checked', String(homeSettingsState.showHostedCount));
    if (dToggle) dToggle.setAttribute('aria-checked', String(homeSettingsState.showHostedDirectory));
    if (tInput) tInput.value = homeSettingsState.heroTitle || '';
    if (sInput) sInput.value = homeSettingsState.heroSubtitle || '';
    if (aInput) aInput.value = homeSettingsState.aboutSummary || '';

    const ui = resolveUiEngineConfig(homeSettingsState);
    document.querySelectorAll('[data-home-accent]').forEach(btn => {
        const active = btn.dataset.homeAccent === ui.accentPreset;
        btn.setAttribute('aria-checked', String(active));
        btn.style.borderColor = active ? 'var(--geo-accent)' : 'var(--geo-border-strong)';
        btn.style.background = active ? 'var(--geo-accent-soft)' : 'var(--geo-surface)';
        btn.style.color = active ? 'var(--geo-accent-ink)' : 'var(--geo-ink)';
    });
    document.querySelectorAll('[data-home-specular]').forEach(btn => {
        const active = btn.dataset.homeSpecular === ui.specularLevel;
        btn.setAttribute('aria-checked', String(active));
        btn.style.borderColor = active ? 'var(--geo-accent)' : 'var(--geo-border-strong)';
        btn.style.background = active ? 'var(--geo-accent-soft)' : 'var(--geo-surface)';
        btn.style.color = active ? 'var(--geo-accent-ink)' : 'var(--geo-ink)';
    });
    if (blurInput) blurInput.value = String(ui.glassBlurPx);
    if (blurVal) blurVal.textContent = `${ui.glassBlurPx}px`;
    if (orbsToggle) orbsToggle.setAttribute('aria-checked', String(ui.ambientOrbs));

    populateHomeFeaturedDropdown();
    if (fSelect) fSelect.value = homeSettingsState.featuredSlug || '';
    renderHomePreview();
}

function populateHomeFeaturedDropdown() {
    const fSelect = document.getElementById('homeFeaturedSlug');
    if (!fSelect) return;
    const prev = homeSettingsState.featuredSlug || '';
    fSelect.innerHTML = `<option value="">None (no spotlight card)</option>`;
    allInstitutes
        .filter(inst => inst.status === 'active' && publicFestHiddenMap.get(inst.publicSlug) !== true)
        .forEach(inst => {
            const opt = document.createElement('option');
            opt.value = inst.publicSlug;
            opt.textContent = `${inst.name} (/${inst.publicSlug})`;
            fSelect.appendChild(opt);
        });
    fSelect.value = Array.from(fSelect.options).some(o => o.value === prev) ? prev : '';
}

function renderHomePreview() {
    const modeLabel = document.getElementById('homePreviewModeLabel');
    const titleEl = document.getElementById('previewHeroTitle');
    const subEl = document.getElementById('previewHeroSubtitle');
    const aboutEl = document.getElementById('previewAboutText');
    const countBox = document.getElementById('previewCountBox');
    const countNum = document.getElementById('previewCountNum');
    const featBox = document.getElementById('previewFeaturedBox');
    const featName = document.getElementById('previewFeaturedName');
    const dirBox = document.getElementById('previewDirBox');
    const previewFrame = document.getElementById('homePreviewFrame');

    const visibleCount = allInstitutes.filter(i => i.status === 'active' && publicFestHiddenMap.get(i.publicSlug) !== true).length;
    if (titleEl) titleEl.textContent = homeSettingsState.heroTitle || DEFAULT_PLATFORM_HOME.heroTitle;
    if (subEl) subEl.textContent = homeSettingsState.heroSubtitle || DEFAULT_PLATFORM_HOME.heroSubtitle;
    if (aboutEl) aboutEl.textContent = homeSettingsState.aboutSummary || DEFAULT_PLATFORM_HOME.aboutSummary;
    if (countBox) countBox.classList.toggle('hidden', !homeSettingsState.showHostedCount);
    if (countNum) countNum.textContent = String(visibleCount);
    if (dirBox) dirBox.classList.toggle('hidden', !homeSettingsState.showHostedDirectory);

    const ui = resolveUiEngineConfig(homeSettingsState);
    if (previewFrame) {
        previewFrame.setAttribute('data-ui-accent', ui.accentPreset);
        previewFrame.setAttribute('data-ui-specular', ui.specularLevel);
        previewFrame.setAttribute('data-ui-orbs', ui.ambientOrbs ? 'on' : 'off');
        previewFrame.style.setProperty('--ui-glass-blur', `${ui.glassBlurPx}px`);
        previewFrame.style.backgroundImage = ui.ambientOrbs
            ? 'radial-gradient(circle at 12% 14%, var(--geo-accent-soft) 0%, transparent 48%), radial-gradient(circle at 88% 82%, var(--geo-accent-soft) 0%, transparent 46%)'
            : 'none';
        previewFrame.style.boxShadow = ui.specularLevel === 'crisp'
            ? 'inset 0 1px 0 rgba(255,255,255,0.45), 0 0 0 1px var(--geo-border-strong)'
            : ui.specularLevel === 'subtle'
                ? 'inset 0 1px 0 rgba(255,255,255,0.22)'
                : 'none';
    }

    const featMatch = allInstitutes.find(i => i.publicSlug === homeSettingsState.featuredSlug && publicFestHiddenMap.get(i.publicSlug) !== true && i.status === 'active');
    if (featBox) featBox.classList.toggle('hidden', !featMatch);
    if (featName && featMatch) featName.textContent = `${featMatch.name} · /${featMatch.publicSlug}`;

    if (modeLabel) {
        if (homeSettingsState.showHostedDirectory && homeSettingsState.showHostedCount) modeLabel.textContent = 'Showcase (Count + List)';
        else if (homeSettingsState.showHostedDirectory) modeLabel.textContent = 'Directory Only';
        else if (homeSettingsState.showHostedCount) modeLabel.textContent = 'Count Only';
        else modeLabel.textContent = 'Private / About Mode';
    }
}

function bindHomeControlEvents() {
    if (homeControlsBound) return;
    homeControlsBound = true;

    const cToggle = document.getElementById('toggleShowHostedCount');
    const dToggle = document.getElementById('toggleShowHostedDirectory');
    const tInput = document.getElementById('homeHeroTitle');
    const sInput = document.getElementById('homeHeroSubtitle');
    const aInput = document.getElementById('homeAboutSummary');
    const fSelect = document.getElementById('homeFeaturedSlug');
    const blurInput = document.getElementById('homeGlassBlurPx');
    const orbsToggle = document.getElementById('toggleHomeAmbientOrbs');
    const saveBtn = document.getElementById('saveHomeSettingsBtn');

    cToggle?.addEventListener('click', () => {
        homeSettingsState.showHostedCount = !homeSettingsState.showHostedCount;
        cToggle.setAttribute('aria-checked', String(homeSettingsState.showHostedCount));
        renderHomePreview();
    });
    dToggle?.addEventListener('click', () => {
        homeSettingsState.showHostedDirectory = !homeSettingsState.showHostedDirectory;
        dToggle.setAttribute('aria-checked', String(homeSettingsState.showHostedDirectory));
        renderHomePreview();
    });
    tInput?.addEventListener('input', () => { homeSettingsState.heroTitle = tInput.value.slice(0, 90); renderHomePreview(); });
    sInput?.addEventListener('input', () => { homeSettingsState.heroSubtitle = sInput.value.slice(0, 240); renderHomePreview(); });
    aInput?.addEventListener('input', () => { homeSettingsState.aboutSummary = aInput.value.slice(0, 400); renderHomePreview(); });
    fSelect?.addEventListener('change', () => { homeSettingsState.featuredSlug = fSelect.value; renderHomePreview(); });

    document.querySelectorAll('[data-home-accent]').forEach(btn => {
        btn.addEventListener('click', () => {
            homeSettingsState.accentPreset = btn.dataset.homeAccent;
            syncHomeFormFields();
        });
    });
    document.querySelectorAll('[data-home-specular]').forEach(btn => {
        btn.addEventListener('click', () => {
            homeSettingsState.specularLevel = btn.dataset.homeSpecular;
            syncHomeFormFields();
        });
    });
    blurInput?.addEventListener('input', () => {
        const clamped = Math.max(0, Math.min(28, Math.round(Number(blurInput.value) || 0)));
        homeSettingsState.glassBlurPx = clamped;
        const blurVal = document.getElementById('homeGlassBlurValue');
        if (blurVal) blurVal.textContent = `${clamped}px`;
        renderHomePreview();
    });
    orbsToggle?.addEventListener('click', () => {
        homeSettingsState.ambientOrbs = !homeSettingsState.ambientOrbs;
        orbsToggle.setAttribute('aria-checked', String(homeSettingsState.ambientOrbs));
        renderHomePreview();
    });

    saveBtn?.addEventListener('click', async () => {
        if (!auth.currentUser) return;
        const heroTitle = (homeSettingsState.heroTitle || '').trim() || DEFAULT_PLATFORM_HOME.heroTitle;
        const ui = resolveUiEngineConfig(homeSettingsState);
        const payload = {
            showHostedCount: homeSettingsState.showHostedCount === true,
            showHostedDirectory: homeSettingsState.showHostedDirectory === true,
            heroTitle: heroTitle.slice(0, 90),
            heroSubtitle: (homeSettingsState.heroSubtitle || '').trim().slice(0, 240),
            aboutSummary: (homeSettingsState.aboutSummary || '').trim().slice(0, 400),
            featuredSlug: slugifyFestName(homeSettingsState.featuredSlug || '').slice(0, 64),
            accentPreset: ui.accentPreset,
            glassBlurPx: ui.glassBlurPx,
            specularLevel: ui.specularLevel,
            ambientOrbs: ui.ambientOrbs,
            updatedBy: auth.currentUser.uid,
            updatedAt: serverTimestamp()
        };
        saveBtn.disabled = true;
        saveBtn.textContent = 'Saving…';
        try {
            await setDoc(doc(db, 'config', 'platformHome'), payload);
            setPlatformUiDefaults(ui);
            try {
                localStorage.removeItem('geo_swr_v1_platform_home');
                localStorage.removeItem('geo_swr_v1_platform_home_cfg');
            } catch (_) { }
            showActionToast('Home & UI Engine defaults saved', { durationMs: 3200 });
        } catch (err) {
            console.error('Failed to save platformHome:', err);
            showActionToast(err?.message || 'Could not save home settings', { isError: true });
        } finally {
            saveBtn.disabled = false;
            saveBtn.textContent = 'Save Home Settings';
        }
    });
}

function loadPlatformHomeSettings() {
    bindHomeControlEvents();
    onSnapshot(doc(db, 'config', 'platformHome'), (snap) => {
        homeSettingsState = resolvePlatformHomeConfig(snap.exists() ? snap.data() : null);
        setPlatformUiDefaults(homeSettingsState);
        syncHomeFormFields();
    }, () => {
        homeSettingsState = { ...DEFAULT_PLATFORM_HOME };
        syncHomeFormFields();
    });

    onSnapshot(collection(db, 'publicFests'), (snap) => {
        publicFestHiddenMap.clear();
        snap.forEach(d => {
            const data = d.data();
            if (data) publicFestHiddenMap.set(d.id, data.hiddenFromHome === true);
        });
        applyFiltersAndRender();
        populateHomeFeaturedDropdown();
        renderHomePreview();
    }, () => { });
}

function bindSuperAdminCommandPalette() {
    initCommandPalette(() => {
        const items = [
            { label: 'Festivals & Institutes', group: 'Section', keywords: 'sites list', run: () => showSection('institutes') },
            { label: 'Home Screen Control Center', group: 'Section', keywords: 'visibility toggle featured hide count', run: () => showSection('home') },
            { label: 'Pending Google Requests', group: 'Section', keywords: 'approve inbox', run: () => showSection('pending') },
            { label: 'Users & Role Access', group: 'Section', keywords: 'teacher admin promote', run: () => showSection('users') },
            { label: 'Create New Festival Website', group: 'Action', keywords: 'add new', run: () => openAddFestivalModal() },
            { label: 'Open Live Public Home (/)', group: 'Link', keywords: 'preview directory', run: () => window.open('/', '_blank', 'noopener') }
        ];
        allInstitutes.forEach(inst => {
            items.push({
                label: `Open ${inst.name}`,
                group: `/${inst.publicSlug}`,
                keywords: `${inst.teacherPlace} ${inst.teacherEmail}`,
                run: () => loginAsAdmin(inst.id, inst.name)
            });
        });
        return items;
    });
}
