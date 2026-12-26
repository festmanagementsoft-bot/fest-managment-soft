import { auth, db, updateDashboardMetadata, invalidateStudentsCache, setCachedStudents, getCachedCategories, getCachedTeams, getCachedPrograms, getCachedPointsConfig, commitWriteBatches, logAuditEvent, checkStudentParticipationEligibility, createLogger } from './firebase.js';
const log = createLogger('students');
import { uiIcon } from './icon-registry.js';
import {
    collection,
    addDoc,
    getDocs,
    getDoc,
    doc,
    deleteDoc,
    updateDoc,
    onSnapshot,
    serverTimestamp,
    writeBatch,
    query,
    where,
    collectionGroup,
    setDoc,
    increment,
    runTransaction
} from "https://www.gstatic.com/firebasejs/12.10.0/firebase-firestore.js";
import { normalizeClasses } from './categories.js';
import { parseBulkStudentsText } from './core-utils.js';

let unsubscribeStudents = null;
let unsubscribeParticipants = null;
let activeChestPreviewCalculator = null;
let selectedStudentIds = new Set();
let inlineEditingStudentId = null;

let currentTeamId = null;
let currentCategoryId = null;
let currentClassId = null;
let currentGender = '';

let allCategories = [];
let allPrograms = [];
let teamMap = new Map();

let localStudents = [];
let localStudentsAll = [];
let localParticipants = [];
let participantUnsubs = [];

function findNextAvailableChestNumber(chestStart, chestEnd, excludeSet = new Set()) {
    const startBound = parseInt(chestStart, 10) || 1;
    const endBound = parseInt(chestEnd, 10) || Infinity;

    let current = startBound;
    while (current <= endBound) {
        const currentStr = current.toString();
        const isTaken = localStudentsAll.some(s => s.chestNumber === currentStr) || excludeSet.has(currentStr);
        if (!isTaken) return current;
        current++;
    }
    return null; // Truly full
}

function getStudentPrograms(studentId) {
    const studentProgs = [];
    localParticipants.forEach(p => {
        // 1. Individual Registration
        if (p.type === 'individual' && p.studentId === studentId) {
            const prog = allPrograms.find(pr => pr.id === p.programId);
            if (prog) {
                const pType = (prog.programType || prog.type || 'individual').toLowerCase();
                let typeLabel = 'Individual';
                let regMode = 'Individual';
                if (pType === 'general') {
                    typeLabel = 'General';
                    regMode = prog.registrationType === 'group' ? 'Group' : 'Individual';
                }
                const cat = allCategories.find(c => c.id === prog.categoryId || c.name === prog.categoryId);
                const catName = cat?.name || (prog.categoryId === 'general_programs' ? 'General' : prog.categoryId || 'General');
                const loc = prog.programLocation || prog.location || 'Off Stage';

                studentProgs.push({
                    id: p.programId,
                    name: prog.programName || 'Unknown Program',
                    type: typeLabel,
                    location: loc,
                    category: catName,
                    regMode: regMode,
                    teamName: ''
                });
            }
        }
        // 2. Group Registration
        else if (p.type === 'group' && Array.isArray(p.groups)) {
            p.groups.forEach(g => {
                if (Array.isArray(g.members) && g.members.some(m => m.studentId === studentId)) {
                    const prog = allPrograms.find(pr => pr.id === p.programId);
                    if (prog) {
                        const pType = (prog.programType || prog.type || 'group').toLowerCase();
                        let typeLabel = 'Group';
                        let regMode = 'Group';
                        if (pType === 'general') {
                            typeLabel = 'General';
                            regMode = 'Group';
                        }
                        const cat = allCategories.find(c => c.id === prog.categoryId || c.name === prog.categoryId);
                        const catName = cat?.name || (prog.categoryId === 'general_programs' ? 'General' : prog.categoryId || 'General');
                        const loc = prog.programLocation || prog.location || 'Off Stage';
                        const tName = p.teamName || teamMap.get(p.teamId) || '';

                        studentProgs.push({
                            id: p.programId,
                            name: prog.programName || 'Unknown Program',
                            type: typeLabel,
                            location: loc,
                            category: catName,
                            regMode: regMode,
                            teamName: tName
                        });
                    }
                }
            });
        }
    });

    // Deduplicate studentProgs by programId to be safe
    const seen = new Set();
    const uniqueProgs = [];
    for (const sp of studentProgs) {
        if (!seen.has(sp.id)) {
            seen.add(sp.id);
            uniqueProgs.push(sp);
        }
    }
    return uniqueProgs;
}

export async function initStudentsView(container, topActions) {
    if (unsubscribeStudents) {
        unsubscribeStudents();
        unsubscribeStudents = null;
    }
    if (unsubscribeParticipants) {
        unsubscribeParticipants();
        unsubscribeParticipants = null;
    }
    participantUnsubs.forEach(unsub => unsub());
    participantUnsubs = [];

    localStudents = [];
    localStudentsAll = [];
    localParticipants = [];
    currentGender = '';
    selectedStudentIds.clear();
    inlineEditingStudentId = null;

    // Clear top actions
    topActions.innerHTML = '';

    container.innerHTML = `
        <div class="students-view-header">
            <div class="students-header-left">
                <h2 class="students-view-heading">Student Directory</h2>
                <p class="students-view-subtitle">Manage student profiles, inline edits, and bulk assignments</p>
            </div>
            <div class="students-header-right filter-bar-scrollable">
                <div class="search-input-wrapper">
                    <input type="text" id="stuSearchInput" class="form-input search-input-premium" placeholder="Search student or #chest..." />
                </div>
                <select id="stuCatSelect" class="form-input select-premium" style="width: 170px;">
                    <option value="">Select Category..</option>
                </select>
                <select id="stuClassSelect" class="form-input select-premium" style="width: 150px;" disabled>
                    <option value="">Select Class...</option>
                </select>
                <select id="stuTeamSelect" class="form-input select-premium" style="width: 170px;">
                    <option value="">All Teams</option>
                </select>
                <select id="stuGenderSelect" class="form-input select-premium" style="width: 170px;">
                    <option value="">All Students</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                </select>
                <button class="btn btn-secondary" id="btnPasteImportStudents" style="display:flex; align-items:center; gap:0.35rem;" title="Paste rows from Excel/Sheets or CSV">${uiIcon('clipboard', { size: 15 })} Paste CSV/TSV</button>
                <button class="btn btn-secondary" id="btnImportExcel" style="display:flex; align-items:center; gap:0.35rem;">${uiIcon('download', { size: 15 })} Import Excel</button>
                <button class="btn btn-primary" id="btnAddStudents">+ Student</button>
            </div>
        </div>

        <div id="stuBatchBar" class="hidden" style="display:none; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:0.75rem; padding:0.7rem 1rem; margin-bottom:0.85rem; border-radius:12px; background:var(--accent-light); border:1px solid var(--primary); color:var(--text-dark); position:sticky; top:0.5rem; z-index:40;">
            <div style="display:flex; align-items:center; gap:0.6rem; font-weight:800; font-size:0.875rem;">
                <span id="stuSelectedCountLabel">0 Selected</span>
            </div>
            <div style="display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap;">
                <button type="button" class="btn btn-primary btn-sm" id="stuBatchAssignBtn" style="min-height:36px; display:inline-flex; align-items:center; gap:0.35rem;">${uiIcon('bolt', { size: 14 })} Batch Assign Programs</button>
                <button type="button" class="btn btn-danger btn-sm" id="stuBatchDeleteBtn" style="min-height:36px; display:inline-flex; align-items:center; gap:0.35rem;">${uiIcon('trash', { size: 14 })} Delete Selected</button>
                <button type="button" class="btn btn-secondary btn-sm" id="stuBatchClearBtn" style="min-height:36px;">Clear</button>
            </div>
        </div>

        <div class="students-table-container" id="studentsTableContainer">
            <div class="empty-state" style="grid-column: 1 / -1; margin-top:2rem;">
                <div class="empty-state-icon">${uiIcon('students', { size: 32, frame: true })}</div>
                <h3>Loading Student Directory...</h3>
                <p>Establishing secure connection to database.</p>
            </div>
        </div>
    `;

    const catSel = document.getElementById('stuCatSelect');
    const classSel = document.getElementById('stuClassSelect');
    const teamSel = document.getElementById('stuTeamSelect');
    const genderSel = document.getElementById('stuGenderSelect');
    const btnAddStudents = document.getElementById('btnAddStudents');
    const searchInput = document.getElementById('stuSearchInput');

    // Scroll handler to close fixed menus
    const handleScroll = () => {
        const activeDropdown = document.querySelector('.active-body-dropdown');
        if (activeDropdown) activeDropdown.remove();
    };
    window.addEventListener('scroll', handleScroll, true);

    window.currentViewCleanup = () => {
        if (unsubscribeStudents) {
            unsubscribeStudents();
            unsubscribeStudents = null;
        }
        if (unsubscribeParticipants) {
            unsubscribeParticipants();
            unsubscribeParticipants = null;
        }
        participantUnsubs.forEach(unsub => unsub());
        participantUnsubs = [];
        selectedStudentIds.clear();
        inlineEditingStudentId = null;
        window.removeEventListener('scroll', handleScroll, true);
    };

    document.getElementById('stuBatchAssignBtn')?.addEventListener('click', openBatchAssignProgramsModal);
    document.getElementById('stuBatchDeleteBtn')?.addEventListener('click', async () => {
        const ids = Array.from(selectedStudentIds);
        if (ids.length === 0) return;
        await deleteStudents(ids);
        selectedStudentIds.clear();
        updateStudentsBatchBar();
    });
    document.getElementById('stuBatchClearBtn')?.addEventListener('click', () => {
        selectedStudentIds.clear();
        document.querySelectorAll('.stu-row-check, #chkSelectAllStudents').forEach(c => { c.checked = false; });
        updateStudentsBatchBar();
    });

    // Single delegated click & change listeners on container
    container.addEventListener('change', (e) => {
        if (e.target.id === 'chkSelectAllStudents') {
            const checked = e.target.checked;
            localStudents.forEach(s => {
                if (checked) selectedStudentIds.add(s.id);
                else selectedStudentIds.delete(s.id);
            });
            container.querySelectorAll('.stu-row-check').forEach(cb => { cb.checked = checked; });
            updateStudentsBatchBar();
            return;
        }
        const rowCb = e.target.closest('.stu-row-check');
        if (rowCb) {
            const id = rowCb.dataset.id;
            if (rowCb.checked) selectedStudentIds.add(id);
            else selectedStudentIds.delete(id);
            updateStudentsBatchBar();
        }
    });

    container.addEventListener('click', (e) => {
        const inlineBtn = e.target.closest('.btn-inline-edit-stu');
        if (inlineBtn) {
            e.stopPropagation();
            startInlineStudentEdit(inlineBtn.dataset.id);
            return;
        }

        const dotsBtn = e.target.closest('.student-dots-btn');
        if (dotsBtn) {
            e.stopPropagation();
            openStudentDropdown(dotsBtn);
            return;
        }

        const viewProgsBtn = e.target.closest('.btn-view-progs-direct');
        if (viewProgsBtn) {
            e.stopPropagation();
            const stuData = getStudentFromLocalCache(viewProgsBtn.dataset.id);
            openViewProgramsModal(stuData);
        }
    });

    container.addEventListener('dblclick', (e) => {
        const nameCell = e.target.closest('.student-name-cell');
        if (nameCell && nameCell.dataset.id && inlineEditingStudentId !== nameCell.dataset.id) {
            startInlineStudentEdit(nameCell.dataset.id);
        }
    });

    // 1. Load Global Categories via Caching Layer
    try {
        const categoriesData = await getCachedCategories(window.currentInstituteId);
        allCategories = [];
        categoriesData.forEach(cat => {
            allCategories.push({ id: cat.id, ...cat, classes: normalizeClasses(cat.classes) });
            const opt = document.createElement('option');
            opt.value = cat.id;
            opt.textContent = cat.name;
            if (catSel) catSel.appendChild(opt);
        });
    } catch (e) { console.error("Error loading categories", e); }

    // 2. Load Teams & populate global teamMap via Caching Layer
    try {
        teamMap.clear();
        const teamsData = await getCachedTeams(window.currentInstituteId);
        teamsData.forEach(team => {
            teamMap.set(team.id, team.name);
            const opt = document.createElement('option');
            opt.value = team.id;
            opt.textContent = team.name;
            if (teamSel) teamSel.appendChild(opt);
        });
    } catch (e) { console.error("Error loading teams", e); }

    // 3. Load all Programs once via Caching Layer
    try {
        allPrograms = await getCachedPrograms(window.currentInstituteId);
    } catch (e) { console.error("Error loading programs", e); }

    if (catSel) {
        catSel.addEventListener('change', (e) => {
            currentCategoryId = e.target.value;
            currentClassId = null;
            if (classSel) {
                classSel.innerHTML = '<option value="">Select Class...</option>';
                classSel.disabled = true;
            }

            if (currentCategoryId) {
                const cat = allCategories.find(c => c.id === currentCategoryId);
                if (cat && cat.classes && classSel) {
                    cat.classes.forEach(cls => {
                        const opt = document.createElement('option');
                        opt.value = cls.id;
                        opt.textContent = cls.name;
                        classSel.appendChild(opt);
                    });
                    classSel.disabled = false;
                }
            }
            applyStudentFiltersAndRender();
        });
    }

    if (classSel) {
        classSel.addEventListener('change', (e) => {
            currentClassId = e.target.value;
            applyStudentFiltersAndRender();
        });
    }

    if (teamSel) {
        teamSel.addEventListener('change', (e) => {
            currentTeamId = e.target.value;
            applyStudentFiltersAndRender();
        });
    }

    if (genderSel) {
        genderSel.addEventListener('change', (e) => {
            currentGender = e.target.value;
            applyStudentFiltersAndRender();
        });
    }

    if (searchInput) {
        searchInput.addEventListener('input', debounce(() => {
            applyStudentFiltersAndRender();
        }, 500));
    }

    if (btnAddStudents) {
        btnAddStudents.addEventListener('click', () => window.navigateTo('add-student'));
    }

    const btnPasteImport = document.getElementById('btnPasteImportStudents');
    if (btnPasteImport) {
        btnPasteImport.addEventListener('click', openPasteImportModal);
    }

    const btnImportExcel = document.getElementById('btnImportExcel');
    if (btnImportExcel) {
        btnImportExcel.addEventListener('click', openBulkImportModal);
    }

    // Load full student collection immediately
    loadStudentsData();
}

function debounce(fn, ms) {
    let t = null;
    return (...args) => {
        clearTimeout(t);
        t = setTimeout(() => fn(...args), ms);
    };
}

function applyStudentFiltersAndRender() {
    const q = (document.getElementById('stuSearchInput')?.value || '').trim().toLowerCase();

    let filtered = localStudentsAll;

    // 1. Search locally by name or chest number
    if (q) {
        filtered = filtered.filter(s => {
            const nameMatch = (s.name || '').toLowerCase().includes(q);
            const chestMatch = (s.chestNumber || '').toLowerCase().includes(q);
            const chestHashMatch = `#${s.chestNumber || ''}`.toLowerCase().includes(q);
            return nameMatch || chestMatch || chestHashMatch;
        });
    }

    // 2. Cascaded category post-filter
    if (currentCategoryId) {
        filtered = filtered.filter(s => s.categoryId === currentCategoryId);
    }

    // 3. Cascaded class post-filter
    if (currentClassId) {
        filtered = filtered.filter(s => s.classId === currentClassId);
    }

    // 4. Cascaded team post-filter
    if (currentTeamId) {
        filtered = filtered.filter(s => String(s.teamId) === String(currentTeamId));
    }

    // 5. Gender post-filter
    if (currentGender) {
        filtered = filtered.filter(s => s.gender === currentGender);
    }

    localStudents = sortStudents(filtered, allCategories);
    renderStudentsUI();
    if (activeChestPreviewCalculator) {
        activeChestPreviewCalculator();
    }
}

function loadStudentsData() {
    if (unsubscribeStudents) unsubscribeStudents();
    participantUnsubs.forEach(unsub => unsub());
    participantUnsubs = [];

    const studentsRef = collection(db, "institutes", window.currentInstituteId, "students");

    // Live sync to ALL students in flat collection
    unsubscribeStudents = onSnapshot(studentsRef, (snapshot) => {
        localStudentsAll = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
        setCachedStudents(window.currentInstituteId, localStudentsAll);
        applyStudentFiltersAndRender();
    }, (err) => {
        console.error("Students listener error:", err);
        window.showToast("Failed to load students.", "error");
    });
}

const studentRowCache = new WeakMap();

function renderStudentsUI() {
    const tableContainer = document.getElementById("studentsTableContainer");
    if (!tableContainer) return;

    if (localStudents.length === 0) {
        tableContainer.innerHTML = `
            <div class="empty-state" style="grid-column:1/-1; margin-top:2rem;">
                <div class="empty-state-icon">${uiIcon('user', { size: 32, frame: true })}</div>
                <h3>No Students Found</h3>
                <p>Click "+ Add Students" to enroll students in this class.</p>
                <div id="legacyMigrationCheck" style="margin-top:1.25rem;"></div>
            </div>`;
        checkLegacyStudents();
        return;
    }

    let tableWrap = tableContainer.querySelector('.students-table');
    let tbody;

    if (!tableWrap) {
        tableWrap = document.createElement('div');
        tableWrap.className = 'students-table';
        tableWrap.innerHTML = `
            <div class="students-table-header">
                <div style="display:flex; align-items:center; gap:0.4rem;">
                    <input type="checkbox" id="chkSelectAllStudents" title="Select all visible students" style="width:15px; height:15px; cursor:pointer; accent-color:var(--primary);" />
                    <span>No.</span>
                </div>
                <div>Chest No.</div>
                <div>Student Name</div>
                <div>Gender</div>
                <div>Category</div>
                <div>Class</div>
                <div>Team</div>
                <div>Programs</div>
                <div style="text-align: right;">Actions</div>
            </div>
            <div class="students-table-body"></div>
        `;
        tableContainer.replaceChildren(tableWrap);
    }

    tbody = tableWrap.querySelector('.students-table-body');
    const fragment = document.createDocumentFragment();

    localStudents.forEach((stu, idx) => {
        const isInline = inlineEditingStudentId === stu.id;
        let rowDiv = !isInline ? studentRowCache.get(stu) : null;

        if (!rowDiv) {
            const id = stu.id;
            const chest = stu.chestNumber || '—';
            const teamName = teamMap.get(stu.teamId) || '—';

            rowDiv = document.createElement('div');
            rowDiv.className = 'student-row';
            rowDiv.dataset.id = id;

            if (isInline) {
                rowDiv.innerHTML = `
                    <div class="student-sl-cell" style="display:flex; align-items:center; gap:0.4rem; font-weight:700; color:var(--text-muted);">
                        <input type="checkbox" class="stu-row-check" data-id="${id}" ${selectedStudentIds.has(id) ? 'checked' : ''} style="width:15px; height:15px; cursor:pointer; accent-color:var(--primary);" />
                        <span class="stu-sl-num">${idx + 1}</span>
                    </div>
                    <div class="student-chest-cell" style="color:var(--primary); font-weight:700;">#${window.escapeHTML(chest)}</div>
                    <div class="student-name-cell" data-id="${id}">
                        <input type="text" class="form-input stu-inline-name" value="${window.escapeHTML(stu.name || '')}" style="min-height:32px; height:32px; padding:0.25rem 0.5rem; font-size:0.84rem;" />
                    </div>
                    <div class="student-gender-cell">
                        <select class="form-input stu-inline-gender" style="min-height:32px; height:32px; padding:0.2rem 0.35rem; font-size:0.8rem;">
                            <option value="Male" ${stu.gender === 'Male' ? 'selected' : ''}>Male</option>
                            <option value="Female" ${stu.gender === 'Female' ? 'selected' : ''}>Female</option>
                            <option value="Other" ${stu.gender === 'Other' ? 'selected' : ''}>Other</option>
                        </select>
                    </div>
                    <div class="student-cat-cell">${window.escapeHTML(stu.categoryName || 'General')}</div>
                    <div class="student-class-cell">${window.escapeHTML(stu.className || 'Standard')}</div>
                    <div class="student-team-cell">
                        <select class="form-input stu-inline-team" style="min-height:32px; height:32px; padding:0.2rem 0.35rem; font-size:0.8rem;">
                            <option value="">No Team</option>
                            ${Array.from(teamMap.entries()).map(([tid, tname]) => `<option value="${tid}" ${stu.teamId === tid ? 'selected' : ''}>${window.escapeHTML(tname)}</option>`).join('')}
                        </select>
                    </div>
                    <div class="student-programs-cell" style="font-size:0.75rem; color:var(--primary); font-weight:700;">Enter = Save</div>
                    <div class="student-actions-cell" style="gap:0.3rem;">
                        <button type="button" class="btn btn-primary btn-sm btn-inline-save-stu" data-id="${id}" title="Save inline changes" aria-label="Save inline changes" style="min-height:30px; padding:0.2rem 0.5rem; display:inline-flex; align-items:center;">${uiIcon('check', { size: 14 })}</button>
                        <button type="button" class="btn btn-secondary btn-sm btn-inline-cancel-stu" data-id="${id}" title="Cancel inline edit" aria-label="Cancel inline edit" style="min-height:30px; padding:0.2rem 0.5rem; display:inline-flex; align-items:center;">${uiIcon('close', { size: 14 })}</button>
                    </div>
                `;
                rowDiv.querySelector('.btn-inline-save-stu').onclick = () => saveInlineStudentEdit(id, rowDiv);
                rowDiv.querySelector('.btn-inline-cancel-stu').onclick = () => {
                    inlineEditingStudentId = null;
                    renderStudentsUI();
                };
                rowDiv.querySelectorAll('.stu-inline-name, .stu-inline-gender, .stu-inline-team').forEach(inp => {
                    inp.addEventListener('keydown', (ev) => {
                        if (ev.key === 'Enter') {
                            ev.preventDefault();
                            saveInlineStudentEdit(id, rowDiv);
                        } else if (ev.key === 'Escape') {
                            ev.preventDefault();
                            inlineEditingStudentId = null;
                            renderStudentsUI();
                        }
                    });
                });
            } else {
                rowDiv.innerHTML = `
                    <div class="student-sl-cell" style="display:flex; align-items:center; gap:0.4rem; font-weight: 700; color: var(--text-muted);">
                        <input type="checkbox" class="stu-row-check" data-id="${id}" ${selectedStudentIds.has(id) ? 'checked' : ''} style="width:15px; height:15px; cursor:pointer; accent-color:var(--primary);" />
                        <span class="stu-sl-num">${idx + 1}</span>
                    </div>
                    <div class="student-chest-cell" style="color:var(--primary); font-weight:700;">
                        #${window.escapeHTML(chest)}
                    </div>
                    <div class="student-name-cell" data-id="${id}" title="Double-click to inline edit">
                        ${window.escapeHTML(stu.name)}
                    </div>
                    <div class="student-gender-cell">
                        ${window.escapeHTML(stu.gender || '—')}
                    </div>
                    <div class="student-cat-cell">
                        ${window.escapeHTML(stu.categoryName || 'General')}
                    </div>
                    <div class="student-class-cell">
                        ${window.escapeHTML(stu.className || 'Standard')}
                    </div>
                    <div class="student-team-cell">
                        ${window.escapeHTML(teamName)}
                    </div>
                    <div class="student-programs-cell">
                        <span class="student-programs-badge btn-view-progs-direct" data-id="${id}" style="cursor:pointer; background:var(--accent-light); color:var(--primary); border:1px solid var(--border-color); display:inline-flex; align-items:center; gap:0.3rem;" title="Click to view registered programs">
                            ${uiIcon('users', { size: 14 })} View Programs
                        </span>
                    </div>
                    <div class="student-actions-cell" style="gap:0.35rem;">
                        <button type="button" class="row-icon-btn btn-inline-edit-stu" data-id="${id}" title="Quick inline edit (Name / Gender / Team)" aria-label="Quick inline edit">${uiIcon('edit', { size: 15 })}</button>
                        <div class="actions-dropdown-container">
                            <button class="row-icon-btn btn-action-more dots-btn student-dots-btn" data-id="${id}" aria-label="Student actions">
                                ${uiIcon('more', { size: 16 })}
                            </button>
                        </div>
                    </div>
                `;
                studentRowCache.set(stu, rowDiv);
            }
        } else {
            const slNum = rowDiv.querySelector('.stu-sl-num');
            if (slNum) slNum.textContent = idx + 1;
            const cb = rowDiv.querySelector('.stu-row-check');
            if (cb) cb.checked = selectedStudentIds.has(stu.id);
        }

        fragment.appendChild(rowDiv);
    });

    tbody.replaceChildren(fragment);
    if (inlineEditingStudentId) {
        const focusEl = tbody.querySelector(`.stu-inline-name`);
        if (focusEl) { focusEl.focus(); focusEl.select(); }
    }
    updateStudentsBatchBar();
}

async function openViewProgramsModal(stu) {
    const modalTitle = document.getElementById('dynamicModalTitle');
    const modalBody = document.getElementById('dynamicModalBody');
    const modalOverlay = document.getElementById('dynamicModal');
    const closeHeaderBtn = document.getElementById('closeDynamicModalBtn');

    const teamName = teamMap.get(stu.teamId) || '—';

    modalTitle.textContent = 'Student Profile & Programs';

    // Render initial loading spinner inside modal
    modalBody.innerHTML = `
        <div style="text-align:center; padding:3rem; color:#4f46e5;">
            <div class="spinner" style="margin:0 auto 1rem; width:40px; height:40px; border:4px solid rgba(99,102,241,0.1); border-top-color:#4f46e5; border-radius:50%; animation:spin 1s linear infinite;"></div>
            <p style="color:#64748b; font-size:0.875rem; font-weight:600;">Retrieving registered programs...</p>
        </div>
        <div class="modal-actions" style="margin-top:1.5rem; border-top:1px solid #e2e8f0; padding-top:1rem; display:none;">
            <button class="btn btn-secondary w-full" id="closeViewModalBtn" style="min-height:38px; font-weight:700;">Close</button>
        </div>
    `;

    const closeModal = () => {
        modalOverlay.classList.add('hidden');
        document.body.style.overflow = '';
        document.removeEventListener('keydown', handleEsc);
        modalOverlay.removeEventListener('click', handleOverlayClick);
        if (closeHeaderBtn) closeHeaderBtn.onclick = null;
    };

    const handleEsc = (e) => {
        if (e.key === 'Escape') closeModal();
    };

    const handleOverlayClick = (e) => {
        if (e.target === modalOverlay) closeModal();
    };

    // Bind Close Toggles immediately
    if (closeHeaderBtn) closeHeaderBtn.onclick = closeModal;
    modalOverlay.addEventListener('click', handleOverlayClick);
    document.addEventListener('keydown', handleEsc);

    // Disable background scrolling & show modal
    document.body.style.overflow = 'hidden';
    modalOverlay.classList.remove('hidden');

    let studentProgs = [];
    try {
        // Fetch all individual and group participant records for this team securely without collectionGroup
        const promises = allPrograms.map(async (prog) => {
            const partRef = collection(db, "institutes", window.currentInstituteId, "programs", prog.id, "participants");
            const q = query(partRef, where("teamId", "==", stu.teamId));
            const snap = await getDocs(q);
            return snap.docs.map(d => ({ id: d.id, ...d.data(), programId: prog.id }));
        });
        const results = await Promise.all(promises);
        const teamParticipants = results.flat();

        // Process student programs locally from teamParticipants
        teamParticipants.forEach(p => {
            const prog = allPrograms.find(pr => pr.id === p.programId);
            if (!prog) return;

            if (p.type === 'individual' && p.studentId === stu.id) {
                const pType = (prog.programType || prog.type || 'individual').toLowerCase();
                let typeLabel = 'Individual';
                let regMode = 'Individual';
                if (pType === 'general') {
                    typeLabel = 'General';
                    regMode = prog.registrationType === 'group' ? 'Group' : 'Individual';
                }
                const cat = allCategories.find(c => c.id === prog.categoryId || c.name === prog.categoryId);
                const catName = cat?.name || (prog.categoryId === 'general_programs' ? 'General' : prog.categoryId || 'General');
                const loc = prog.programLocation || prog.location || 'Off Stage';

                studentProgs.push({
                    id: p.programId,
                    name: prog.programName || 'Unknown Program',
                    type: typeLabel,
                    location: loc,
                    category: catName,
                    regMode: regMode,
                    teamName: ''
                });
            } else if (p.type === 'group' && Array.isArray(p.groups)) {
                p.groups.forEach(g => {
                    if (Array.isArray(g.members) && g.members.some(m => m.studentId === stu.id)) {
                        const pType = (prog.programType || prog.type || 'group').toLowerCase();
                        let typeLabel = 'Group';
                        let regMode = 'Group';
                        if (pType === 'general') {
                            typeLabel = 'General';
                            regMode = 'Group';
                        }
                        const cat = allCategories.find(c => c.id === prog.categoryId || c.name === prog.categoryId);
                        const catName = cat?.name || (prog.categoryId === 'general_programs' ? 'General' : prog.categoryId || 'General');
                        const loc = prog.programLocation || prog.location || 'Off Stage';
                        const tName = p.teamName || teamMap.get(p.teamId) || '';

                        studentProgs.push({
                            id: p.programId,
                            name: prog.programName || 'Unknown Program',
                            type: typeLabel,
                            location: loc,
                            category: catName,
                            regMode: regMode,
                            teamName: tName
                        });
                    }
                });
            }
        });
    } catch (e) {
        console.error("Error fetching student programs on demand:", e);
    }

    // Deduplicate
    const seen = new Set();
    const uniqueProgs = [];
    for (const sp of studentProgs) {
        if (!seen.has(sp.id)) {
            seen.add(sp.id);
            uniqueProgs.push(sp);
        }
    }

    let studentProgsHTML = "";
    if (uniqueProgs.length === 0) {
        studentProgsHTML = `
            <div style="text-align:center; padding:2rem; background:#f8fafc; border:1px dashed #cbd5e1; border-radius:8px; color:#64748b; font-size:0.85rem; font-style:italic;">
                Not registered in any programs yet.
            </div>
        `;
    } else {
        studentProgsHTML = `
            <div style="display:flex; flex-direction:column; gap:0.6rem; max-height:260px; overflow-y:auto; padding-right:4px;">
                ${uniqueProgs.map((p) => {
            return `
                        <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:8px; padding:0.8rem 1rem; box-shadow:0 1px 2px rgba(0,0,0,0.02); display:flex; flex-direction:column; gap:0.4rem;">
                            <div style="font-size:0.92rem; font-weight:700; color:#0f172a;">
                                ${window.escapeHTML(p.name)}
                            </div>
                            <div style="display:grid; grid-template-columns: 1fr 1fr; gap:0.3rem 0.75rem; font-size:0.78rem; color:#64748b;">
                                <div><span style="font-weight:600; color:#475569;">Type:</span> ${window.escapeHTML(p.type)}</div>
                                <div><span style="font-weight:600; color:#475569;">Mode:</span> ${window.escapeHTML(p.regMode)}</div>
                                <div><span style="font-weight:600; color:#475569;">Location:</span> ${window.escapeHTML(p.location)}</div>
                                <div><span style="font-weight:600; color:#475569;">Category:</span> ${window.escapeHTML(p.category)}</div>
                                ${p.teamName ? `<div style="grid-column: span 2;"><span style="font-weight:600; color:#475569;">Team:</span> ${window.escapeHTML(p.teamName)}</div>` : ''}
                            </div>
                        </div>
                    `;
        }).join('')}
            </div>
        `;
    }

    modalBody.innerHTML = `
        <div style="font-family:'Inter',sans-serif; color:#0f172a;">
            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:1rem; margin-bottom:1.25rem; display:flex; flex-direction:column; gap:0.5rem;">
                <div style="font-size:0.72rem; font-weight:700; color:#64748b; text-transform:uppercase; letter-spacing:0.05em;">Student Profile</div>
                <div style="font-size:1.05rem; font-weight:800; color:#0f172a; display:flex; align-items:center; gap:0.5rem;">
                    ${uiIcon('user', { size: 20, frame: true })} ${window.escapeHTML(stu.name)}
                    <span class="badge tabular-nums" style="background:#e0e7ff; color:#4338ca; padding:0.15rem 0.6rem; font-size:0.7rem; font-weight:700;">#${window.escapeHTML(stu.chestNumber || '')}</span>
                </div>
                <div style="display:grid; grid-template-columns: 1fr 1fr; gap:0.5rem 1rem; margin-top:0.25rem; font-size:0.85rem;">
                    <div><span style="color:#64748b; font-weight:600;">Gender:</span> ${window.escapeHTML(stu.gender || '—')}</div>
                    <div><span style="color:#64748b; font-weight:600;">Team:</span> ${window.escapeHTML(teamName)}</div>
                    <div><span style="color:#64748b; font-weight:600;">Category:</span> ${window.escapeHTML(stu.categoryName || 'General')}</div>
                    <div><span style="color:#64748b; font-weight:600;">Class:</span> ${window.escapeHTML(stu.className || 'Standard')}</div>
                </div>
            </div>

            <div style="margin-bottom:0.5rem;">
                <div style="font-size:0.72rem; font-weight:700; color:#64748b; text-transform:uppercase; letter-spacing:0.05em; margin-bottom:0.75rem;">REGISTERED PROGRAMS (${uniqueProgs.length})</div>
                ${studentProgsHTML}
            </div>

            <div class="modal-actions" style="margin-top:1.5rem; border-top:1px solid #e2e8f0; padding-top:1rem;">
                <button class="btn btn-secondary w-full" id="closeViewModalBtn" style="min-height:38px; font-weight:700;">Close</button>
            </div>
        </div>
    `;

    // Re-bind Close Button on newly rendered HTML
    const closeBtnEl = document.getElementById('closeViewModalBtn');
    if (closeBtnEl) closeBtnEl.onclick = closeModal;
}

/**
 * ONE-TIME MIGRATION HELPER
 * Checks if data exists in legacy nested paths when flat collection is empty
 */
async function checkLegacyStudents() {
    if (!currentTeamId || !currentCategoryId) return;
    const container = document.getElementById('legacyMigrationCheck');
    if (!container) return;

    const legacyPath = `institutes/${window.currentInstituteId}/teams/${currentTeamId}/categories/${currentCategoryId}/students`;
    try {
        const legacySnap = await getDocs(collection(db, legacyPath));
        if (!legacySnap.empty) {
            container.innerHTML = `
                <div style="background:var(--geo-accent-soft); border:1px solid var(--geo-border-strong); padding:1.25rem; border-radius:14px; text-align:center;">
                    <p style="font-size:0.875rem; color:var(--geo-accent-ink); font-weight:700; margin-bottom:0.5rem;">Legacy Data Detected</p>
                    <p style="font-size:0.8rem; color:var(--geo-ink-muted); margin-bottom:1rem;">We found ${legacySnap.size} students in the old nested structure for this team/category.</p>
                    <button class="btn btn-primary btn-sm" id="btnMigrateLegacy" style="display:inline-flex; align-items:center; gap:0.35rem;">${uiIcon('upload', { size: 14, frame: false })}<span>Move to Global Collection</span></button>
                </div>
            `;
            document.getElementById('btnMigrateLegacy').onclick = () => migrateLegacyStudents(legacySnap.docs);
        }
    } catch (e) { /* legacy path doesn't exist */ }
}

async function migrateLegacyStudents(docs) {
    if (!await window.customConfirm(`Move ${docs.length} students to the new structure? This will migrate them once and use the flat collection from now on.`, "Migrate Students")) return;
    const btn = document.getElementById('btnMigrateLegacy');
    btn.disabled = true;
    btn.textContent = "Moving...";

    try {
        const batch = writeBatch(db);
        const globalRef = collection(db, "institutes", window.currentInstituteId, "students");
        const cat = allCategories.find(c => c.id === currentCategoryId);
        const cls = cat?.classes?.find(c => c.id === currentClassId);

        docs.forEach(d => {
            const data = d.data();
            const newDoc = doc(globalRef);
            batch.set(newDoc, {
                ...data,
                categoryId: currentCategoryId,
                categoryName: cat?.name || 'General',
                classId: currentClassId,
                className: cls?.name || 'Standard',
                teamId: currentTeamId || '',
                migratedAt: serverTimestamp(),
                updatedAt: serverTimestamp()
            });
        });

        if (currentTeamId) {
            const teamRef = doc(db, "institutes", window.currentInstituteId, "teams", currentTeamId);
            batch.update(teamRef, { memberCount: increment(docs.length) });
        }

        await batch.commit();
        await updateDashboardMetadata(window.currentInstituteId);
        invalidateStudentsCache(window.currentInstituteId);
        window.showToast(`Successfully moved ${docs.length} students.`);
        document.getElementById('legacyMigrationCheck').innerHTML = '';
        loadStudentsData();
    } catch (e) {
        window.handleError(e, "migrating legacy students");
        btn.disabled = false;
        btn.textContent = "Retry Move";
    }
}

export async function initAddStudentView(container, topActions) {
    // Clear topbar actions
    topActions.innerHTML = '';

    container.innerHTML = `
        <div style="text-align:center; padding:3rem; color:#4f46e5;">
            <div class="spinner" style="margin:0 auto 1rem; width:40px; height:40px; border:4px solid rgba(99,102,241,0.1); border-top-color:#4f46e5; border-radius:50%; animation:spin 1s linear infinite;"></div>
            <p style="color:#64748b; font-size:0.875rem; font-weight:600;">Loading configurations...</p>
        </div>
    `;

    // Ensure we have categories and teams loaded
    try {
        if (allCategories.length === 0) {
            const categoriesData = await getCachedCategories(window.currentInstituteId);
            allCategories = categoriesData.map(cat => ({ id: cat.id, ...cat, classes: normalizeClasses(cat.classes) }));
        }
        if (teamMap.size === 0) {
            const teamsData = await getCachedTeams(window.currentInstituteId);
            teamsData.forEach(team => {
                teamMap.set(team.id, team.name);
            });
        }
    } catch (e) {
        console.error("Error loading categories or teams for add view:", e);
    }

    container.innerHTML = `
        <style>
        .premium-container {
            font-family: 'Inter', sans-serif;
            max-width: 800px;
            margin: 0 auto;
            padding: 1.5rem;
            display: flex;
            flex-direction: column;
            gap: 1.5rem;
        }
        .premium-card {
            background: #ffffff;
            border-radius: 16px;
            border: 1px solid #e2e8f0;
            box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -1px rgba(0, 0, 0, 0.03);
            padding: 2rem;
            display: flex;
            flex-direction: column;
            gap: 1.5rem;
        }
        .flow-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 1.25rem;
        }
        @media (max-width: 600px) {
            .flow-grid {
                grid-template-columns: 1fr;
            }
        }
        .preview-panel {
            background: #f8fafc;
            border: 1px solid #cbd5e1;
            border-radius: 12px;
            padding: 1.25rem;
            display: flex;
            flex-direction: column;
            gap: 0.5rem;
            font-size: 0.9rem;
            color: #475569;
        }
        .preview-title {
            font-size: 0.75rem;
            font-weight: 700;
            color: #64748b;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            margin-bottom: 0.25rem;
        }
        .stat-badge {
            background: #f1f5f9;
            color: #475569;
            border-radius: 6px;
            padding: 0.35rem 0.75rem;
            font-size: 0.8rem;
            font-weight: 600;
            display: inline-flex;
            align-items: center;
            gap: 0.35rem;
        }
        .stat-badge.valid {
            background: #dcfce7;
            color: #15803d;
        }
        .stat-badge.duplicate {
            background: #fef3c7;
            color: #b45309;
        }
        .stat-badge.invalid {
            background: #fee2e2;
            color: #b91c1c;
        }
        .warning-card {
            background: #fffbeb;
            border: 1px solid #fde68a;
            border-radius: 12px;
            padding: 1rem;
            display: flex;
            flex-direction: column;
            gap: 0.5rem;
            font-size: 0.85rem;
            color: #92400e;
        }
        </style>

        <div class="premium-container">
            <div class="premium-card">
                <div style="border-bottom: 1px solid #e2e8f0; padding-bottom: 1rem; margin-bottom: 0.5rem; display: flex; justify-content: space-between; align-items: center;">
                    <div>
                        <h2 style="margin:0; font-size:1.4rem; font-weight:800; color:#0f172a;">Student Registration</h2>
                        <p style="margin:0.25rem 0 0 0; font-size:0.875rem; color:#64748b;">Enroll multiple students at once into a specific category, team, gender, and class.</p>
                    </div>
                    <button class="btn btn-secondary" id="btnBackToDirectory" style="min-height:38px;">⬅ Back</button>
                </div>

                <!-- Sequence Dropdowns -->
                <div class="flow-grid">
                    <div class="form-group" style="margin:0;">
                        <label class="form-label">1. Category *</label>
                        <select id="seqCategory" class="form-input">
                            <option value="">Select Category...</option>
                            ${allCategories.map(cat => `<option value="${cat.id}">${window.escapeHTML(cat.name)}</option>`).join('')}
                        </select>
                    </div>

                    <div class="form-group" style="margin:0;">
                        <label class="form-label" style="display:flex; align-items:center; gap:0.5rem; cursor:pointer; font-weight:700; color:#475569; user-select:none;">
                            <input type="checkbox" id="seqIsCompetitive" checked style="width:1.15rem; height:1.15rem; cursor:pointer;">
                            2. Assign to Team *
                        </label>
                        <select id="seqTeam" class="form-input" disabled style="margin-top:0.25rem;">
                            <option value="">Select Team (Disabled)...</option>
                            ${Array.from(teamMap.entries()).map(([id, name]) => `<option value="${id}">${window.escapeHTML(name)}</option>`).join('')}
                        </select>
                    </div>

                    <div class="form-group" style="margin:0;">
                        <label class="form-label">3. Gender *</label>
                        <select id="seqGender" class="form-input" disabled>
                            <option value="">Select Gender (Disabled)...</option>
                            <option value="Male">Male</option>
                            <option value="Female">Female</option>
                            <option value="Other">Other</option>
                        </select>
                    </div>

                    <div class="form-group" style="margin:0;">
                        <label class="form-label">4. Class *</label>
                        <select id="seqClass" class="form-input" disabled>
                            <option value="">Select Class (Disabled)...</option>
                        </select>
                    </div>
                </div>

                <!-- Chest Number Live Preview -->
                <div id="chestPreviewPanel" class="preview-panel" style="display: none;">
                    <div class="preview-title">Chest Number Preview (Auto-Generated)</div>
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem 1rem;">
                        <div>Highest Existing: <strong id="lblHighestChest" style="color: #0f172a;">—</strong></div>
                        <div>Next Available: <strong id="lblNextChest" style="color: #4f46e5;">—</strong></div>
                        <div style="grid-column: span 2; border-top: 1px solid #e2e8f0; margin-top: 0.25rem; padding-top: 0.25rem;">
                            Expected Range for Batch: <strong id="lblExpectedRange" style="color: #0f172a;">—</strong>
                        </div>
                    </div>
                </div>

                <!-- Student Names Area -->
                <div class="form-group" style="margin:0;">
                    <label class="form-label">5. Student Names (One per line) *</label>
                    <textarea id="bulkNamesTextarea" class="form-input" disabled rows="8" placeholder="Type or paste names here...&#10;Muhammed Ali&#10;Abdul Rahman&#10;Fathima..." style="padding: 0.8rem 1rem; font-family: monospace; line-height: 1.5; font-size: 0.9rem; resize: vertical;"></textarea>
                </div>

                <!-- Statistics panel -->
                <div id="statsPanel" style="display: none; justify-content: flex-start; gap: 0.75rem; flex-wrap: wrap; margin-top: -0.5rem;">
                    <span class="stat-badge">Total Count: <strong id="statTotal">0</strong></span>
                    <span class="stat-badge valid">Valid: <strong id="statValid">0</strong></span>
                    <span class="stat-badge duplicate">Duplicates: <strong id="statDuplicate">0</strong></span>
                    <span class="stat-badge invalid">Invalid: <strong id="statInvalid">0</strong></span>
                </div>

                <!-- Warning card for duplicates -->
                <div id="duplicateWarningCard" class="warning-card" style="display: none;">
                    <h4 style="margin: 0; font-size: 0.9rem; font-weight: 700; display: flex; align-items: center; gap: 0.35rem;">
                        ${uiIcon('warning', { size: 16 })} Duplicate Entries Detected
                    </h4>
                    <p style="margin: 0; line-height: 1.4;">The following names are duplicates (in this batch or already exist in this category/team/class):</p>
                    <div id="duplicateListContainer" style="max-height: 120px; overflow-y: auto; font-family: monospace; font-size: 0.8rem; background: rgba(255, 255, 255, 0.5); padding: 0.5rem; border-radius: 6px; border: 1px solid #fde68a;">
                        <!-- Duplicates filled dynamically -->
                    </div>
                </div>

                <!-- Action Buttons -->
                <div style="display: flex; gap: 0.75rem; justify-content: flex-end; border-top: 1px solid #e2e8f0; padding-top: 1.25rem;">
                    <button class="btn btn-secondary" id="btnCancelRegistration" style="min-height:40px; font-weight:700;">Cancel</button>
                    <button class="btn btn-primary" id="btnSaveBulkStudents" disabled style="min-height:40px; font-weight:700;">
                        <span class="btn-text" style="display:inline-flex; align-items:center; gap:0.35rem;">${uiIcon('check', { size: 15 })} Save Students</span>
                        <span class="btn-spinner hidden" style="display:inline-block; width:16px; height:16px; border:2px solid #fff; border-top-color:transparent; border-radius:50%; animation:spin 0.6s linear infinite; margin-left:0.35rem;"></span>
                    </button>
                </div>
            </div>
        </div>
    `;

    const seqCategory = document.getElementById('seqCategory');
    const seqTeam = document.getElementById('seqTeam');
    const seqGender = document.getElementById('seqGender');
    const seqClass = document.getElementById('seqClass');
    const bulkNamesTextarea = document.getElementById('bulkNamesTextarea');
    const btnSave = document.getElementById('btnSaveBulkStudents');
    const statsPanel = document.getElementById('statsPanel');
    const chestPreviewPanel = document.getElementById('chestPreviewPanel');

    // Go back buttons
    document.getElementById('btnBackToDirectory').onclick = () => window.navigateTo('students');
    document.getElementById('btnCancelRegistration').onclick = () => window.navigateTo('students');

    function updateFlowState() {
        const catId = seqCategory.value;
        const isCompetitive = document.getElementById('seqIsCompetitive')?.checked !== false;
        const teamId = isCompetitive ? seqTeam.value : 'teamless';
        const gender = seqGender.value;
        const classId = seqClass.value;

        // Reset flow
        if (!catId) {
            seqTeam.value = "";
            seqTeam.disabled = true;
            seqTeam.style.display = 'block';
            seqTeam.innerHTML = '<option value="">Select Team (Disabled)...</option>';

            seqGender.value = "";
            seqGender.disabled = true;
            seqGender.innerHTML = `
                <option value="">Select Gender (Disabled)...</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
            `;

            seqClass.value = "";
            seqClass.disabled = true;
            seqClass.innerHTML = '<option value="">Select Class (Disabled)...</option>';

            bulkNamesTextarea.value = "";
            bulkNamesTextarea.disabled = true;
            chestPreviewPanel.style.display = 'none';
            statsPanel.style.display = 'none';
            btnSave.disabled = true;
            return;
        }

        // Enable/Disable & Show/Hide Team Select
        if (isCompetitive) {
            seqTeam.style.display = 'block';
            seqTeam.disabled = false;
            if (seqTeam.innerHTML.includes('(Disabled)')) {
                seqTeam.innerHTML = '<option value="">Select Team...</option>' +
                    Array.from(teamMap.entries()).map(([id, name]) => `<option value="${id}">${window.escapeHTML(name)}</option>`).join('');
            }
        } else {
            seqTeam.style.display = 'none';
            seqTeam.disabled = true;
            seqTeam.value = "";
        }

        if (isCompetitive && !seqTeam.value) {
            seqGender.value = "";
            seqGender.disabled = true;
            seqGender.innerHTML = `
                <option value="">Select Gender (Disabled)...</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
            `;

            seqClass.value = "";
            seqClass.disabled = true;
            seqClass.innerHTML = '<option value="">Select Class (Disabled)...</option>';

            bulkNamesTextarea.value = "";
            bulkNamesTextarea.disabled = true;
            chestPreviewPanel.style.display = 'none';
            statsPanel.style.display = 'none';
            btnSave.disabled = true;
            return;
        }

        // Enable Gender
        seqGender.disabled = false;
        if (seqGender.innerHTML.includes('(Disabled)')) {
            seqGender.innerHTML = `
                <option value="">Select Gender...</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
            `;
            seqGender.value = gender;
        }

        if (!gender) {
            seqClass.value = "";
            seqClass.disabled = true;
            seqClass.innerHTML = '<option value="">Select Class (Disabled)...</option>';

            bulkNamesTextarea.value = "";
            bulkNamesTextarea.disabled = true;
            chestPreviewPanel.style.display = 'none';
            statsPanel.style.display = 'none';
            btnSave.disabled = true;
            return;
        }

        // Enable Class
        seqClass.disabled = false;
        const cat = allCategories.find(c => c.id === catId);
        if (seqClass.innerHTML.includes('(Disabled)') || seqClass.innerHTML === "") {
            seqClass.innerHTML = '<option value="">Select Class...</option>';
            if (cat && cat.classes) {
                cat.classes.forEach(cls => {
                    const opt = document.createElement('option');
                    opt.value = cls.id;
                    opt.textContent = cls.name;
                    seqClass.appendChild(opt);
                });
            }
            if (classId && cat?.classes.some(cls => cls.id === classId)) {
                seqClass.value = classId;
            }
        }

        if (!seqClass.value) {
            bulkNamesTextarea.value = "";
            bulkNamesTextarea.disabled = true;
            chestPreviewPanel.style.display = 'none';
            statsPanel.style.display = 'none';
            btnSave.disabled = true;
            return;
        }

        // Enable Names Textarea
        bulkNamesTextarea.disabled = false;
        chestPreviewPanel.style.display = 'flex';
        calculateChestPreviewAndStats();
    }

    function calculateChestPreviewAndStats() {
        const catId = seqCategory.value;
        const classId = seqClass.value;
        const isCompetitive = document.getElementById('seqIsCompetitive')?.checked !== false;
        const teamId = isCompetitive ? seqTeam.value : '';
        const rawNames = bulkNamesTextarea.value;

        const cat = allCategories.find(c => c.id === catId);
        if (!cat) return;

        // 1. Calculate highest existing chest number
        const catStudents = localStudentsAll.filter(s => s.categoryId === catId);
        const chestNums = catStudents.map(s => parseInt(s.chestNumber, 10)).filter(num => !isNaN(num));
        const highestChest = chestNums.length > 0 ? Math.max(...chestNums) : 0;

        const chestStart = parseInt(cat.chestStart, 10) || 1;
        const chestEnd = parseInt(cat.chestEnd, 10) || Infinity;

        const lblHighestChest = document.getElementById('lblHighestChest');
        lblHighestChest.textContent = highestChest > 0 ? `#${highestChest}` : 'None';

        // 2. Parse batch names
        const lines = rawNames.split('\n');
        const validNames = [];
        const invalidLines = [];
        const batchDuplicates = [];
        const dbDuplicates = [];

        const seenInBatch = new Set();

        lines.forEach((line, idx) => {
            const name = line.trim();
            if (!name) return;

            if (name.length < 2) {
                invalidLines.push({ name, lineNum: idx + 1, reason: "Name too short" });
                return;
            }

            const nameLower = name.toLowerCase();
            if (seenInBatch.has(nameLower)) {
                batchDuplicates.push({ name, lineNum: idx + 1 });
                return;
            }
            seenInBatch.add(nameLower);

            const isDbDup = localStudentsAll.some(s =>
                s.name.trim().toLowerCase() === nameLower &&
                s.categoryId === catId &&
                String(s.teamId) === String(teamId) &&
                s.classId === classId
            );

            if (isDbDup) {
                dbDuplicates.push({ name, lineNum: idx + 1 });
            }

            validNames.push(name);
        });

        const totalCount = lines.filter(l => l.trim() !== "").length;
        const validCount = validNames.length;
        const dupCount = batchDuplicates.length + dbDuplicates.length;
        const invalidCount = invalidLines.length;

        document.getElementById('statTotal').textContent = totalCount;
        document.getElementById('statValid').textContent = validNames.length - dbDuplicates.length;
        document.getElementById('statDuplicate').textContent = dupCount;
        document.getElementById('statInvalid').textContent = invalidCount;

        if (totalCount > 0) {
            statsPanel.style.display = 'flex';
        } else {
            statsPanel.style.display = 'none';
        }

        // Next Available and Range calculation
        const lblNextChest = document.getElementById('lblNextChest');
        const lblExpectedRange = document.getElementById('lblExpectedRange');

        let tempExclude = new Set();
        let rangeStart = null;
        let rangeEnd = null;
        let limitReached = false;

        const studentsToAllocateCount = validNames.length;

        for (let i = 0; i < studentsToAllocateCount; i++) {
            const allocated = findNextAvailableChestNumber(chestStart, chestEnd, tempExclude);
            if (allocated === null) {
                limitReached = true;
                break;
            }
            if (i === 0) rangeStart = allocated;
            rangeEnd = allocated;
            tempExclude.add(allocated.toString());
        }

        const firstAvailable = findNextAvailableChestNumber(chestStart, chestEnd, new Set());

        if (firstAvailable) {
            lblNextChest.textContent = `#${firstAvailable}`;
            lblNextChest.style.color = '#4f46e5';
        } else {
            lblNextChest.textContent = 'Limit reached';
            lblNextChest.style.color = '#ef4444';
        }

        if (studentsToAllocateCount === 0) {
            lblExpectedRange.textContent = '—';
            lblExpectedRange.style.color = '#475569';
        } else if (limitReached) {
            lblExpectedRange.textContent = 'Chest range limit exceeded!';
            lblExpectedRange.style.color = '#ef4444';
        } else {
            lblExpectedRange.textContent = rangeStart === rangeEnd ? `#${rangeStart}` : `#${rangeStart} – #${rangeEnd}`;
            lblExpectedRange.style.color = '#15803d';
        }

        // Smart Duplicate Warnings UI Panel
        const warningCard = document.getElementById('duplicateWarningCard');
        const warningListContainer = document.getElementById('duplicateListContainer');

        if (dupCount > 0) {
            warningCard.style.display = 'flex';
            warningListContainer.innerHTML = '';

            batchDuplicates.forEach(d => {
                const div = document.createElement('div');
                div.style.cssText = 'display:flex; align-items:center; gap:0.35rem;';
                div.innerHTML = `${uiIcon('warning', { size: 13 })} Line ${d.lineNum}: <strong>${window.escapeHTML(d.name)}</strong> (Duplicate in current batch)`;
                warningListContainer.appendChild(div);
            });

            dbDuplicates.forEach(d => {
                const div = document.createElement('div');
                div.style.cssText = 'display:flex; align-items:center; gap:0.35rem;';
                div.innerHTML = `${uiIcon('user', { size: 13 })} Line ${d.lineNum}: <strong>${window.escapeHTML(d.name)}</strong> (Already exists in same category/team/class)`;
                warningListContainer.appendChild(div);
            });
        } else {
            warningCard.style.display = 'none';
        }

        btnSave.disabled = (validCount === 0 || limitReached || invalidCount > 0);
    }

    // Attach sequence listeners
    seqCategory.addEventListener('change', () => {
        seqTeam.innerHTML = '<option value="">Select Team (Disabled)...</option>';
        seqClass.innerHTML = '<option value="">Select Class (Disabled)...</option>';
        updateFlowState();
    });
    seqTeam.addEventListener('change', updateFlowState);
    seqGender.addEventListener('change', updateFlowState);
    seqClass.addEventListener('change', updateFlowState);
    document.getElementById('seqIsCompetitive')?.addEventListener('change', updateFlowState);

    bulkNamesTextarea.addEventListener('input', calculateChestPreviewAndStats);

    btnSave.onclick = async (e) => {
        e.preventDefault();

        const catId = seqCategory.value;
        const classId = seqClass.value;
        const isCompetitive = document.getElementById('seqIsCompetitive')?.checked !== false;
        const teamId = isCompetitive ? seqTeam.value : '';

        const lines = bulkNamesTextarea.value.split('\n');
        const validNames = [];
        const seen = new Set();

        lines.forEach(line => {
            const name = line.trim();
            if (name && name.length >= 2 && !seen.has(name.toLowerCase())) {
                validNames.push(name);
                seen.add(name.toLowerCase());
            }
        });

        if (validNames.length === 0) {
            window.showToast("Please enter at least one valid student name.", "error");
            return;
        }

        const dupCount = document.getElementById('duplicateWarningCard').style.display !== 'none';
        if (dupCount) {
            const confirmSave = await window.customConfirm(
                "Duplicate student names were detected. Are you sure you want to proceed and save?",
                "Potential Duplicates Found",
                { danger: true, okText: "Save Anyway", cancelText: "Cancel" }
            );
            if (!confirmSave) return;
        }

        btnSave.disabled = true;
        btnSave.querySelector('.btn-text').classList.add('hidden');
        btnSave.querySelector('.btn-spinner').classList.remove('hidden');

        try {
            const instId = window.currentInstituteId;
            const catRef = doc(db, "institutes", instId, "categories", catId);

            await runTransaction(db, async (transaction) => {
                const catSnap = await transaction.get(catRef);
                if (!catSnap.exists()) {
                    throw new Error("Category configuration not found.");
                }

                const catData = catSnap.data();
                const chestStart = parseInt(catData.chestStart, 10) || 1;
                const chestEnd = parseInt(catData.chestEnd, 10) || Infinity;

                const colRef = collection(db, "institutes", instId, "students");
                const catObj = allCategories.find(c => c.id === catId);
                const clsObj = catObj?.classes.find(c => c.id === classId);

                const allocatedStudents = [];
                const tempExclude = new Set();
                for (const name of validNames) {
                    const allocated = findNextAvailableChestNumber(chestStart, chestEnd, tempExclude);
                    if (allocated === null) {
                        throw new Error("No available chest numbers remaining for this category.");
                    }
                    allocatedStudents.push({ name, chestNumber: allocated.toString() });
                    tempExclude.add(allocated.toString());
                }

                allocatedStudents.forEach(stu => {
                    const newStuRef = doc(colRef);
                    transaction.set(newStuRef, {
                        chestNumber: stu.chestNumber,
                        name: stu.name,
                        gender: seqGender.value,
                        categoryId: catId,
                        categoryName: catObj?.name || '',
                        classId: classId,
                        className: clsObj?.name || '',
                        teamId: teamId,
                        isTeamParticipant: isCompetitive,
                        createdAt: serverTimestamp()
                    });
                });

                const finalNextAvailable = findNextAvailableChestNumber(chestStart, chestEnd, tempExclude) || (chestEnd + 1);
                transaction.update(catRef, {
                    nextChestNumber: finalNextAvailable,
                    updatedAt: serverTimestamp()
                });

                if (teamId) {
                    const teamRef = doc(db, "institutes", instId, "teams", teamId);
                    transaction.update(teamRef, { memberCount: increment(validNames.length) });
                }
            });

            await updateDashboardMetadata(instId);
            invalidateStudentsCache(instId);
            window.showToast(`Successfully enrolled ${validNames.length} students!`, "success");
            bulkNamesTextarea.value = '';
            bulkNamesTextarea.focus();

        } catch (err) {
            window.handleError(err, "registering students in bulk");
        } finally {
            btnSave.querySelector('.btn-text').classList.remove('hidden');
            btnSave.querySelector('.btn-spinner').classList.add('hidden');
            calculateChestPreviewAndStats();
        }
    };

    activeChestPreviewCalculator = calculateChestPreviewAndStats;
    window.currentViewCleanup = () => {
        activeChestPreviewCalculator = null;
        if (unsubscribeStudents) {
            unsubscribeStudents();
            unsubscribeStudents = null;
        }
    };

    loadStudentsData();
}

function openEditModal(stuId, data) {
    const modalTitle = document.getElementById('dynamicModalTitle');
    const modalBody = document.getElementById('dynamicModalBody');
    const modalOverlay = document.getElementById('dynamicModal');
    const closeHeaderBtn = document.getElementById('closeDynamicModalBtn');

    const closeModal = () => {
        modalOverlay.classList.add('hidden');
        document.removeEventListener('keydown', handleEsc);
        modalOverlay.removeEventListener('click', handleOverlayClick);
    };

    const handleEsc = (e) => {
        if (e.key === 'Escape') closeModal();
    };

    const handleOverlayClick = (e) => {
        if (e.target === modalOverlay) closeModal();
    };

    if (closeHeaderBtn) closeHeaderBtn.onclick = closeModal;
    document.addEventListener('keydown', handleEsc);
    modalOverlay.addEventListener('click', handleOverlayClick);

    const isCompetitive = data.teamId && data.isTeamParticipant !== false;

    modalTitle.textContent = 'Edit Student';
    modalBody.innerHTML = `
        <form id="editStudentForm">
            <div class="form-group">
                <label class="form-label">Chest Number (Read Only)</label>
                <input type="text" id="eChest" class="form-input" disabled readonly style="background:#f1f5f9; cursor:not-allowed; font-weight:700; color:#334155;" value="#${window.escapeHTML(data.chestNumber || '—')}">
                <p style="font-size:0.72rem; color:#94a3b8; margin-top:0.25rem;">Chest number is allocated automatically and cannot be changed.</p>
            </div>
            <div class="form-group">
                <label class="form-label">Student Name</label>
                <input type="text" id="eName" class="form-input" required value="${window.escapeHTML(data.name || '')}">
            </div>
            <div class="form-group">
                <label class="form-label">Gender</label>
                <select id="eGender" class="form-input">
                    <option value="Male" ${data.gender === 'Male' ? 'selected' : ''}>Male</option>
                    <option value="Female" ${data.gender === 'Female' ? 'selected' : ''}>Female</option>
                    <option value="Other" ${data.gender === 'Other' ? 'selected' : ''}>Other</option>
                </select>
            </div>
            <div class="form-group" style="display:flex; align-items:center; gap:0.5rem; margin-top:1rem;">
                <label class="form-label" style="margin:0; display:flex; align-items:center; gap:0.5rem; cursor:pointer; font-weight:700; color:#475569; user-select:none;">
                    <input type="checkbox" id="eIsCompetitive" ${isCompetitive ? 'checked' : ''} style="width:1.15rem; height:1.15rem; cursor:pointer;">
                    Assign to Team
                </label>
            </div>
            <div class="form-group" id="eTeamGroup" style="${isCompetitive ? '' : 'display:none;'}">
                <label class="form-label">Team</label>
                <select id="eTeam" class="form-input">
                    ${Array.from(teamMap.entries()).map(([id, name]) => `<option value="${id}" ${data.teamId === id ? 'selected' : ''}>${window.escapeHTML(name)}</option>`).join('')}
                </select>
            </div>
            <div class="modal-actions" style="display:flex; gap:0.5rem; margin-top:1.5rem;">
                <button type="button" class="btn btn-secondary" id="cancelEditStuBtn" style="min-height:38px; font-weight:700;">Cancel</button>
                <button type="submit" class="btn btn-primary" id="saveEditStuBtn" style="min-height:38px; font-weight:700; flex:1;">Save Changes</button>
            </div>
        </form>
    `;

    const cancelBtn = document.getElementById('cancelEditStuBtn');
    if (cancelBtn) cancelBtn.onclick = closeModal;

    const checkbox = document.getElementById('eIsCompetitive');
    const teamGroup = document.getElementById('eTeamGroup');
    if (checkbox && teamGroup) {
        checkbox.onchange = () => {
            if (checkbox.checked) {
                teamGroup.style.display = 'block';
            } else {
                teamGroup.style.display = 'none';
            }
        };
    }

    modalOverlay.classList.remove('hidden');
    document.getElementById('editStudentForm').onsubmit = async (e) => {
        e.preventDefault();
        const btn = document.getElementById('saveEditStuBtn');
        btn.disabled = true;

        const newName = document.getElementById('eName').value.trim();
        const oldName = data.name || '';
        const newGender = document.getElementById('eGender').value;
        const newIsCompetitive = document.getElementById('eIsCompetitive').checked;
        const newTeamId = newIsCompetitive ? document.getElementById('eTeam').value : '';
        const oldTeamId = data.teamId || '';

        if (!newName || newName.length < 2) {
            window.showToast("Student name must be at least 2 characters.", "error");
            btn.disabled = false;
            return;
        }

        try {
            const instId = window.currentInstituteId;
            const batch = writeBatch(db);

            // 1. Update student document itself
            const studentRef = doc(db, "institutes", instId, "students", stuId);
            batch.update(studentRef, {
                name: newName,
                gender: newGender,
                teamId: newTeamId,
                isTeamParticipant: newIsCompetitive,
                updatedAt: serverTimestamp()
            });

            // 2 & 3. Query individual & group participant registrations safely across all programs without collectionGroup index
            const indivDocs = [];
            const groupDocs = [];
            
            const partPromises = allPrograms.map(async (prog) => {
                const partRef = collection(db, "institutes", instId, "programs", prog.id, "participants");
                
                const indQ = query(partRef, where("studentId", "==", stuId), where("type", "==", "individual"));
                const indSnap = await getDocs(indQ);
                indSnap.forEach(d => indivDocs.push(d));

                if (oldTeamId) {
                    const grpQ = query(partRef, where("type", "==", "group"), where("teamId", "==", oldTeamId));
                    const grpSnap = await getDocs(grpQ);
                    grpSnap.forEach(d => groupDocs.push(d));
                }
            });
            await Promise.all(partPromises);

            indivDocs.forEach(d => {
                batch.update(d.ref, {
                    studentName: newName,
                    gender: newGender,
                    teamId: newTeamId,
                    teamName: newTeamId ? (teamMap.get(newTeamId) || '') : 'No Team',
                    updatedAt: serverTimestamp()
                });
            });

            if (oldTeamId && groupDocs.length > 0) {
                groupDocs.forEach(d => {
                    if (d.ref.path.startsWith(`institutes/${instId}/`)) {
                        const data = d.data();
                        const groupsList = Array.isArray(data.groups) ? data.groups : [];
                        let modified = false;
                        const updatedGroups = groupsList.map(g => {
                            const members = Array.isArray(g.members) ? g.members : [];
                            const updatedMembers = members.map(m => {
                                if (m.studentId === stuId) {
                                    modified = true;
                                    return { ...m, studentName: newName };
                                }
                                return m;
                            });
                            return { ...g, members: updatedMembers };
                        });
                        if (modified) {
                            batch.update(d.ref, { groups: updatedGroups, updatedAt: serverTimestamp() });
                        }
                    }
                });
            }

            // 4. Update team member counts
            if (oldTeamId !== newTeamId) {
                if (oldTeamId) {
                    const oldTeamRef = doc(db, "institutes", instId, "teams", oldTeamId);
                    batch.update(oldTeamRef, { memberCount: increment(-1) });
                }
                if (newTeamId) {
                    const newTeamRef = doc(db, "institutes", instId, "teams", newTeamId);
                    batch.update(newTeamRef, { memberCount: increment(1) });
                }
            }

            await batch.commit();
            invalidateStudentsCache(instId);

            // Immediate UI completion (< 500ms)
            closeModal();
            window.showToast("Student updated successfully.");

            // 5. Sync studentName inside marksData[] of result documents (background, non-blocking).
            // This ensures Public Result and Public Result Poster always show the current name,
            // since those pages read studentName directly from the stored result document.
            // Only runs when the name actually changed; does NOT touch marks, ranks, grades, or any other field.
            if (newName !== oldName) {
                (async () => {
                    try {
                        const resultsRef = collection(db, "institutes", instId, "results");
                        const resultsSnap = await getDocs(resultsRef);

                        // Use a fresh batch for result doc updates to avoid mixing with the committed batch
                        const resultsBatch = writeBatch(db);
                        let resultsBatchOps = 0;

                        resultsSnap.forEach(rDoc => {
                            const rData = rDoc.data();
                            if (!Array.isArray(rData.marksData)) return;

                            let modified = false;
                            const updatedMarksData = rData.marksData.map(entry => {
                                // Only patch individual entries whose studentId matches this student.
                                // Group entries use groupId (not studentId) and store a team/group name — leave untouched.
                                if (entry.studentId && entry.studentId === stuId) {
                                    modified = true;
                                    return { ...entry, studentName: newName };
                                }
                                return entry;
                            });

                            if (modified) {
                                resultsBatch.update(rDoc.ref, { marksData: updatedMarksData });
                                resultsBatchOps++;
                            }
                        });

                        if (resultsBatchOps > 0) {
                            await resultsBatch.commit();
                        }
                    } catch (resErr) {
                        // Non-critical: log but do not surface to user.
                        // The admin Result Details screen already resolves names from the live
                        // studentMap as a fallback, so the admin view is still correct.
                        console.error("Background result marksData name sync error:", resErr);
                    }
                })();
            }

            // Run background metadata recalculation asynchronously without blocking UI
            updateDashboardMetadata(instId).catch(err => {
                console.error("Background dashboard metadata update error:", err);
            });
        } catch (err) {
            window.handleError(err, "updating student");
            btn.disabled = false;
        }
    };
}

// ─────────────────────────────────────────────
// Redesigned Student Deletion Service
// ─────────────────────────────────────────────

class BatchCommitter {
    constructor(db) {
        this.db = db;
        this.batch = writeBatch(db);
        this.opsCount = 0;
        this.commits = [];
    }

    addSet(ref, data, options) {
        if (options) {
            this.batch.set(ref, data, options);
        } else {
            this.batch.set(ref, data);
        }
        this.checkLimit();
    }

    addUpdate(ref, data) {
        this.batch.update(ref, data);
        this.checkLimit();
    }

    addDelete(ref) {
        this.batch.delete(ref);
        this.checkLimit();
    }

    checkLimit() {
        this.opsCount++;
        if (this.opsCount >= 450) {
            this.commits.push(this.batch.commit());
            this.batch = writeBatch(this.db);
            this.opsCount = 0;
        }
    }

    async commitAll() {
        if (this.opsCount > 0) {
            this.commits.push(this.batch.commit());
        }
        await Promise.all(this.commits);
    }
}

async function validatePreDelete(instId) {
    const user = auth.currentUser;
    if (!user) {
        throw new Error("unauthenticated");
    }

    // 1. Fetch User profile document
    const userRef = doc(db, "users", user.uid);
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) {
        throw new Error("permission-denied");
    }

    const userData = userSnap.data();
    const userRoleNorm = String(userData.role || '').trim().toLowerCase();
    if (userRoleNorm !== 'teacher' && userRoleNorm !== 'admin' && userRoleNorm !== 'super_admin') {
        throw new Error("permission-denied");
    }

    if ((userRoleNorm === 'teacher' || userRoleNorm === 'admin') && userData.instituteId !== instId) {
        throw new Error("permission-denied");
    }

    // 2. Fetch Institute details
    const instRef = doc(db, "institutes", instId);
    const instSnap = await getDoc(instRef);
    if (!instSnap.exists()) {
        throw new Error("not-found");
    }

    const instData = instSnap.data();
    if (instData.status !== 'active') {
        throw new Error("deactivated");
    }

    const now = new Date().getTime();
    const expiryDateObj = instData.expiryDate?.toDate?.() || (instData.expiryDate ? new Date(instData.expiryDate) : null);
    if (expiryDateObj && now >= expiryDateObj.getTime()) {
        throw new Error("expired");
    }

    return { user, userData };
}

async function executeStudentDeletion(studentIds) {
    const instId = window.currentInstituteId;
    if (!instId) {
        throw new Error("Institute ID is not set.");
    }
    if (!Array.isArray(studentIds) || studentIds.length === 0) {
        return;
    }

    let lastQueryLabel = "validatePreDelete";
    let authUid = 'N/A';
    let userRole = 'N/A';

    try {
        // 1. Pre-delete Validation
        const { user, userData } = await validatePreDelete(instId);
        authUid = user.uid;
        userRole = userData.role;

        const deletionDate = new Date();
        const expiryDate = new Date(deletionDate.getTime() + 24 * 60 * 60 * 1000); // 24 Hours
        const deletedBy = user.email || user.uid || 'Admin';

        // 2. Fetch Student details to get data and teamId
        const studentsDataMap = new Map(); // studentId -> studentData
        const teamMemberCountDeltas = new Map(); // teamId -> count decrement

        lastQueryLabel = `Fetch student documents (bulk count: ${studentIds.length})`;

        const fetchPromises = studentIds.map(async (stuId) => {
            const studentRef = doc(db, "institutes", instId, "students", stuId);
            const snap = await getDoc(studentRef);
            if (snap.exists()) {
                const sData = snap.data();
                studentsDataMap.set(stuId, sData);
                if (sData.teamId) {
                    teamMemberCountDeltas.set(sData.teamId, (teamMemberCountDeltas.get(sData.teamId) || 0) + 1);
                }
            }
        });
        await Promise.all(fetchPromises);

        const committer = new BatchCommitter(db);

        // 3. Student deletes to batch
        for (const [stuId, sData] of studentsDataMap.entries()) {
            const studentRef = doc(db, "institutes", instId, "students", stuId);
            committer.addDelete(studentRef);
        }

        const studentIdsSet = new Set(studentIds);
        const programCountDeltas = new Map(); // programId -> count change

        // 4. Clean up Participant Registrations (100% Index-Free Strategy)
        lastQueryLabel = `getCachedPrograms(window.currentInstituteId)`;
        const allProgs = await getCachedPrograms(instId);

        // Fetch all program participants in parallel using standard subcollection paths (no index required)
        lastQueryLabel = `Fetch participants for all ${allProgs.length} programs`;
        const progParticipantsSnaps = await Promise.all(
            allProgs.map(prog => getDocs(collection(db, "institutes", instId, "programs", prog.id, "participants")))
        );

        for (let idx = 0; idx < allProgs.length; idx++) {
            const prog = allProgs[idx];
            const progId = prog.id;
            const partSnap = progParticipantsSnaps[idx];

            let individualDeletedCount = 0;
            let groupsDeletedTotal = 0;

            partSnap.forEach(d => {
                const data = d.data();
                if (data.type === 'individual') {
                    if (studentIdsSet.has(data.studentId)) {
                        committer.addDelete(d.ref);
                        individualDeletedCount++;
                    }
                } else if (data.type === 'group') {
                    const groups = Array.isArray(data.groups) ? data.groups : [];
                    let groupsDeleted = 0;
                    const updatedGroups = [];

                    groups.forEach(g => {
                        const remainingMembers = (g.members || []).filter(m => !studentIdsSet.has(m.studentId));
                        if (remainingMembers.length > 0) {
                            updatedGroups.push({
                                ...g,
                                members: remainingMembers
                            });
                        } else {
                            groupsDeleted++;
                        }
                    });

                    groupsDeletedTotal += groupsDeleted;

                    if (updatedGroups.length === 0) {
                        committer.addDelete(d.ref);
                    } else {
                        committer.addUpdate(d.ref, { groups: updatedGroups });
                    }
                }
            });

            if (individualDeletedCount > 0) {
                programCountDeltas.set(
                    progId,
                    (programCountDeltas.get(progId) || 0) - individualDeletedCount
                );
            }
            if (groupsDeletedTotal > 0) {
                programCountDeltas.set(
                    progId,
                    (programCountDeltas.get(progId) || 0) - groupsDeletedTotal
                );
            }
        }

        // 5. Update Program Participant Counts
        for (const [progId, delta] of programCountDeltas.entries()) {
            if (delta !== 0) {
                const progRef = doc(db, "institutes", instId, "programs", progId);
                committer.addUpdate(progRef, { participantCount: increment(delta) });
            }
        }

        // 6. Update Team Member Counts
        for (const [teamId, count] of teamMemberCountDeltas.entries()) {
            if (count !== 0) {
                const teamRef = doc(db, "institutes", instId, "teams", teamId);
                committer.addUpdate(teamRef, { memberCount: increment(-count) });
            }
        }

        // 7. Commit all batches
        lastQueryLabel = `batch.commitAll()`;
        await committer.commitAll();

        // 8. Update Dashboard Metadata
        lastQueryLabel = `updateDashboardMetadata("${instId}")`;
        await updateDashboardMetadata(instId);
        invalidateStudentsCache(instId);

        log.debug(`Successfully deleted ${studentIds.length} students.`);
    } catch (e) {
        console.error("Student deletion failure diagnostic log:", {
            authUid: authUid || auth.currentUser?.uid || 'N/A',
            userRole: userRole || 'N/A',
            instituteId: instId || 'N/A',
            studentIds: studentIds,
            queryPath: lastQueryLabel,
            firestoreErrorCode: e.code || 'N/A',
            firestoreErrorMessage: e.message || 'N/A'
        });
        throw e;
    }
}

export async function deleteStudent(stuId) {
    const confirmed = await window.customConfirm(
        "Are you sure you want to delete this student? This will permanently delete them and remove them from all program registrations.",
        "Delete Student",
        { danger: true, okText: "Delete" }
    );
    if (!confirmed) return;

    try {
        await executeStudentDeletion([stuId]);
        window.showToast("Student deleted successfully.", "success");
    } catch (err) {
        window.handleError(err, "deleting student");
    }
}

export async function deleteStudents(studentIds) {
    if (!Array.isArray(studentIds) || studentIds.length === 0) return;
    const confirmed = await window.customConfirm(
        `Are you sure you want to delete the ${studentIds.length} selected students? They will be permanently deleted and removed from all program registrations.`,
        "Delete Selected Students",
        { danger: true, okText: "Delete Bulk" }
    );
    if (!confirmed) return;

    try {
        await executeStudentDeletion(studentIds);
        window.showToast(`${studentIds.length} students deleted successfully.`, "success");
    } catch (err) {
        window.handleError(err, "deleting selected students");
    }
}

export async function deleteAllStudents() {
    const confirmed = await window.customConfirm(
        "WARNING: This will delete ALL students in this institute! They will be permanently deleted and removed from all program registrations. This action is highly destructive.",
        "Delete All Students",
        { danger: true, okText: "Delete All" }
    );
    if (!confirmed) return;

    try {
        const instId = window.currentInstituteId;
        const snap = await getDocs(collection(db, "institutes", instId, "students"));
        const studentIds = snap.docs.map(d => d.id);
        if (studentIds.length === 0) {
            window.showToast("No students to delete.", "info");
            return;
        }

        await executeStudentDeletion(studentIds);
        window.showToast(`All ${studentIds.length} students deleted successfully.`, "success");
    } catch (err) {
        window.handleError(err, "deleting all students");
    }
}

// ─────────────────────────────────────────────
// Excel Import System
// ─────────────────────────────────────────────

async function openBulkImportModal() {
    if (typeof XLSX === 'undefined') {
        window.showToast("Loading Excel importer engine...", "info");
        try {
            await new Promise((resolve, reject) => {
                const script = document.createElement('script');
                script.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
                script.onload = resolve;
                script.onerror = reject;
                document.head.appendChild(script);
            });
        } catch (err) {
            console.error("Failed to load SheetJS:", err);
            window.showToast("Failed to load Excel parsing engine. Please check internet connection.", "error");
            return;
        }
    }

    const modal = document.getElementById('dynamicModal');
    const modalTitle = document.getElementById('dynamicModalTitle');
    const modalBody = document.getElementById('dynamicModalBody');

    modalTitle.textContent = "Import Students from Excel";
    modalBody.innerHTML = `
        <div style="display:flex; flex-direction:column; gap:1.25rem; padding:0.25rem;">
            <p style="font-size:0.85rem; color:#475569; margin:0; line-height:1.5;">
                Upload student profiles directly from an Excel spreadsheet. You can import students belonging to different categories, classes, and teams simultaneously.
            </p>

            <!-- Template download and file input -->
            <div style="display:flex; flex-direction:column; gap:0.75rem; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:1rem;">
                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem;">
                    <span style="font-size:0.8rem; font-weight:700; color:#475569;">1. Need a template?</span>
                    <button class="btn btn-secondary btn-sm" id="btnDownloadTemplate" style="font-size:0.75rem; display:inline-flex; align-items:center; gap:0.35rem;">${uiIcon('download', { size: 14 })} Download Sample Template</button>
                </div>
                <div style="border-top:1px solid #e2e8f0; padding-top:0.75rem; margin-top:0.25rem; display:flex; flex-direction:column; gap:0.5rem;">
                    <label style="font-size:0.8rem; font-weight:700; color:#475569;">2. Select Excel File (.xlsx, .xls) *</label>
                    <input type="file" id="excelFileInput" accept=".xlsx, .xls" class="form-input" style="padding:0.4rem;" />
                    <span style="font-size:0.7rem; color:#64748b;">Maximum file size: 10 MB.</span>
                </div>
            </div>

            <div style="display:flex; gap:0.5rem; justify-content:flex-end;">
                <button class="btn btn-secondary" id="btnImportCancel">Cancel</button>
                <button class="btn btn-primary" id="btnImportNext" disabled>Next: Preview</button>
            </div>
        </div>
    `;

    modal.classList.remove('hidden');
    document.getElementById('closeDynamicModalBtn').onclick = () => modal.classList.add('hidden');
    document.getElementById('btnImportCancel').onclick = () => modal.classList.add('hidden');

    document.getElementById('btnDownloadTemplate').onclick = () => {
        try {
            const headers = ["Chest No", "Student Name", "Gender", "Category", "Class", "Team"];

            const firstCategory = allCategories[0];
            const firstClass = firstCategory?.classes[0]?.name || "10";
            const firstTeam = Array.from(teamMap.values())[0] || "Team A";
            const secondTeam = Array.from(teamMap.values())[1] || "Team B";

            const sampleRows = [
                ["101", "Ahmed", "Male", firstCategory?.name || "Senior Boys", firstClass, firstTeam],
                ["102", "Afsal", "Male", firstCategory?.name || "Senior Boys", firstClass, firstTeam],
                ["103", "Nihad", "Male", firstCategory?.name || "Senior Boys", firstClass, secondTeam]
            ];

            const ws_data = [headers, ...sampleRows];
            const wb = XLSX.utils.book_new();
            const ws = XLSX.utils.aoa_to_sheet(ws_data);
            XLSX.utils.book_append_sheet(wb, ws, "Students");

            XLSX.writeFile(wb, "Student_Import_Template.xlsx");
        } catch (err) {
            console.error("Template generation failed:", err);
            window.showToast("Failed to generate Excel template.", "error");
        }
    };

    const fileInput = document.getElementById('excelFileInput');
    const btnNext = document.getElementById('btnImportNext');

    fileInput.onchange = (e) => {
        const file = e.target.files[0];
        if (file) {
            if (file.size > 10 * 1024 * 1024) {
                window.showToast("File size exceeds 10 MB limit.", "error");
                fileInput.value = '';
                btnNext.disabled = true;
                return;
            }
            btnNext.disabled = false;
        } else {
            btnNext.disabled = true;
        }
    };

    btnNext.onclick = () => {
        const file = fileInput.files[0];
        if (!file) return;

        btnNext.disabled = true;
        btnNext.innerHTML = `Parsing... <div class="spinner-sm" style="display:inline-block; vertical-align:middle; width:12px; height:12px; border:2px solid #fff; border-top-color:transparent; border-radius:50%; animation:spin 0.6s linear infinite; margin-left:0.35rem;"></div>`;

        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const data = new Uint8Array(e.target.result);
                const workbook = XLSX.read(data, { type: 'array' });

                const firstSheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[firstSheetName];

                const jsonRows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });
                if (jsonRows.length === 0) {
                    window.showToast("The selected Excel file is empty.", "error");
                    btnNext.disabled = false;
                    btnNext.textContent = "Next: Preview";
                    return;
                }

                const headers = jsonRows[0].map(h => (h || '').toString().trim());
                const requiredHeaders = ["Student Name", "Gender", "Category", "Class"];
                const headerIndices = {};

                requiredHeaders.forEach(req => {
                    headerIndices[req] = headers.findIndex(h => h.toLowerCase() === req.toLowerCase());
                });
                headerIndices["Chest No"] = headers.findIndex(h => h.toLowerCase() === "chest no");
                headerIndices["Team"] = headers.findIndex(h => h.toLowerCase() === "team");

                const missingHeaders = requiredHeaders.filter(req => headerIndices[req] === -1);
                if (missingHeaders.length > 0) {
                    window.showToast(`Missing required columns: ${missingHeaders.join(', ')}`, "error");
                    btnNext.disabled = false;
                    btnNext.textContent = "Next: Preview";
                    return;
                }

                const rows = jsonRows.slice(1);
                const validList = [];
                const invalidList = [];
                const duplicateList = [];
                const sheetChestNumbers = new Set();

                rows.forEach((row, idx) => {
                    const rowNum = idx + 2;

                    const isEmpty = row.every(val => (val === undefined || val === null || val.toString().trim() === ''));
                    if (isEmpty) return;

                    const chestRaw = headerIndices["Chest No"] !== -1 ? row[headerIndices["Chest No"]] : '';
                    const nameRaw = row[headerIndices["Student Name"]];
                    const genderRaw = row[headerIndices["Gender"]];
                    const categoryRaw = row[headerIndices["Category"]];
                    const classRaw = row[headerIndices["Class"]];
                    const teamRaw = headerIndices["Team"] !== -1 ? row[headerIndices["Team"]] : '';

                    const chestNumber = (chestRaw || '').toString().trim().toUpperCase();
                    const name = (nameRaw || '').toString().trim();
                    const gender = (genderRaw || '').toString().trim();
                    const categoryName = (categoryRaw || '').toString().trim();
                    const className = (classRaw || '').toString().trim();
                    const teamName = (teamRaw || '').toString().trim();

                    const errors = [];

                    if (!name) errors.push("Missing Student Name");

                    let normalizedGender = 'Other';
                    if (gender) {
                        const gLower = gender.toLowerCase().trim();
                        if (gLower === 'male' || gLower === 'm') normalizedGender = 'Male';
                        else if (gLower === 'female' || gLower === 'f') normalizedGender = 'Female';
                        else if (gLower === 'other' || gLower === 'o') normalizedGender = 'Other';
                        else errors.push(`Invalid Gender "${gender}"`);
                    } else {
                        errors.push("Missing Gender");
                    }

                    let matchedCategory = null;
                    if (categoryName) {
                        matchedCategory = allCategories.find(c => c.name.toLowerCase().trim() === categoryName.toLowerCase().trim());
                        if (!matchedCategory) {
                            errors.push(`Category "${categoryName}" does not exist`);
                        }
                    } else {
                        errors.push("Missing Category");
                    }

                    let matchedClass = null;
                    if (className && matchedCategory) {
                        matchedClass = matchedCategory.classes.find(cls => cls.name.toLowerCase().trim() === className.toLowerCase().trim());
                        if (!matchedClass) {
                            errors.push(`Class "${className}" is invalid for category "${matchedCategory.name}"`);
                        }
                    } else if (!className) {
                        errors.push("Missing Class");
                    }

                    let matchedTeamId = '';
                    if (teamName) {
                        const matchedTeamEntry = Array.from(teamMap.entries()).find(([id, name]) => name.toLowerCase().trim() === teamName.toLowerCase().trim());
                        if (matchedTeamEntry) {
                            matchedTeamId = matchedTeamEntry[0];
                        } else {
                            errors.push(`Team "${teamName}" does not exist`);
                        }
                    }

                    if (chestNumber && matchedCategory) {
                        const chestInt = parseInt(chestNumber, 10);
                        const cStart = parseInt(matchedCategory.chestStart, 10);
                        const cEnd = parseInt(matchedCategory.chestEnd, 10);
                        if (isNaN(chestInt)) {
                            errors.push(`Chest No "${chestNumber}" must be a valid integer`);
                        } else if (isNaN(cStart) || isNaN(cEnd)) {
                            errors.push(`Category "${matchedCategory.name}" chest range bounds are not configured`);
                        } else if (chestInt < cStart || chestInt > cEnd) {
                            errors.push(`Chest No "${chestNumber}" is out of range (${cStart}–${cEnd}) for Category "${matchedCategory.name}"`);
                        }
                    }

                    let isDuplicateInSheet = false;
                    if (chestNumber) {
                        if (sheetChestNumbers.has(chestNumber)) {
                            errors.push(`Duplicate Chest No "${chestNumber}" in Excel`);
                            isDuplicateInSheet = true;
                        } else {
                            sheetChestNumbers.add(chestNumber);
                        }
                    }

                    const isDuplicateInDb = chestNumber && localStudentsAll.some(s => s.chestNumber === chestNumber);

                    const studentObj = {
                        rowNumber: rowNum,
                        chestNumber,
                        name,
                        gender: normalizedGender,
                        categoryId: matchedCategory ? matchedCategory.id : '',
                        categoryName: matchedCategory ? matchedCategory.name : '',
                        classId: matchedClass ? matchedClass.id : '',
                        className: matchedClass ? matchedClass.name : '',
                        teamId: matchedTeamId,
                        teamName: teamName || '',
                        isDuplicateInDb,
                        isDuplicateInSheet,
                        errors
                    };

                    if (errors.length > 0) {
                        invalidList.push(studentObj);
                    } else if (isDuplicateInDb) {
                        duplicateList.push(studentObj);
                    } else {
                        validList.push(studentObj);
                    }
                });

                showPreviewScreen(validList, invalidList, duplicateList);

            } catch (err) {
                console.error("Spreadsheet parse failed:", err);
                window.showToast("Failed to parse the Excel file.", "error");
                btnNext.disabled = false;
                btnNext.innerHTML = `<span>Next: Preview</span> ${uiIcon('arrowRight', { size: 14, frame: false })}`;
            }
        };
        reader.readAsArrayBuffer(file);
    };
}

function showPreviewScreen(validList, invalidList, duplicateList) {
    const modalTitle = document.getElementById('dynamicModalTitle');
    const modalBody = document.getElementById('dynamicModalBody');

    const totalRows = validList.length + invalidList.length + duplicateList.length;

    modalTitle.textContent = "Import Preview & Approval";

    let errorsHTML = '';
    if (invalidList.length > 0) {
        errorsHTML = `
            <div style="background:#fff1f2; border:1px solid #fecdd3; border-radius:10px; padding:0.85rem; margin-bottom:0.75rem;">
                <h4 style="margin:0 0 0.4rem 0; color:#9f1239; font-size:0.85rem; font-weight:800; display:flex; align-items:center; gap:0.35rem;">
                    ${uiIcon('warning', { size: 15 })} Errors Found in ${invalidList.length} Rows
                </h4>
                <div style="max-height:100px; overflow-y:auto; font-size:0.75rem; color:#be123c; display:flex; flex-direction:column; gap:0.2rem;">
                    ${invalidList.map(item => `
                        <div>Row <strong>${item.rowNumber}</strong> (Name: ${window.escapeHTML(item.name || 'Unknown')}): ${item.errors.join(' · ')}</div>
                    `).join('')}
                </div>
            </div>
        `;
    }

    let duplicatesHTML = '';
    if (duplicateList.length > 0) {
        duplicatesHTML = `
            <div style="background:#fffbeb; border:1px solid #fde68a; border-radius:10px; padding:0.85rem; margin-bottom:0.75rem;">
                <h4 style="margin:0 0 0.4rem 0; color:#b45309; font-size:0.85rem; font-weight:800; display:flex; align-items:center; gap:0.35rem;">
                    ${uiIcon('user', { size: 15 })} Duplicate Chest Numbers (${duplicateList.length} Rows)
                </h4>
                <p style="font-size:0.75rem; color:#92400e; margin:0 0 0.6rem 0; line-height:1.4;">
                    These chest numbers already exist in the database. Choose duplicate handling logic:
                </p>
                <div style="display:flex; flex-direction:column; gap:0.4rem; font-size:0.8rem; color:#78350f;">
                    <label style="display:flex; align-items:center; gap:0.5rem; cursor:pointer; font-weight:700;">
                        <input type="radio" name="dupAction" value="skip" checked style="width:1.1rem; height:1.1rem; cursor:pointer;" />
                        Skip Duplicates (Safest - ignores duplicates)
                    </label>
                    <label style="display:flex; align-items:center; gap:0.5rem; cursor:pointer; font-weight:700;">
                        <input type="radio" name="dupAction" value="overwrite" style="width:1.1rem; height:1.1rem; cursor:pointer;" />
                        Overwrite Existing Profiles (Preserves program registrations)
                    </label>
                </div>
                <div style="max-height:80px; overflow-y:auto; font-size:0.75rem; color:#92400e; display:flex; flex-direction:column; gap:0.2rem; margin-top:0.5rem; border-top:1px solid #fef3c7; padding-top:0.4rem;">
                    ${duplicateList.map(item => `
                        <div>Row <strong>${item.rowNumber}</strong>: Chest No <strong>${item.chestNumber}</strong> (${window.escapeHTML(item.name)})</div>
                    `).join('')}
                </div>
            </div>
        `;
    }

    modalBody.innerHTML = `
        <div style="display:flex; flex-direction:column; gap:1rem; padding:0.25rem;">
            <!-- Statistics Cards -->
            <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:0.4rem; text-align:center;">
                <div style="background:var(--geo-surface-alt); border:1px solid var(--geo-border); border-radius:10px; padding:0.55rem 0.25rem;">
                    <div style="font-size:1.1rem; font-weight:800; color:var(--geo-ink);">${totalRows}</div>
                    <div style="font-size:0.6rem; font-weight:700; color:var(--geo-ink-muted); text-transform:uppercase; margin-top:0.15rem;">Total Rows</div>
                </div>
                <div style="background:var(--geo-accent-soft); border:1px solid rgba(var(--geo-accent-rgb), 0.3); border-radius:10px; padding:0.55rem 0.25rem;">
                    <div style="font-size:1.1rem; font-weight:800; color:var(--geo-accent-ink);">${validList.length}</div>
                    <div style="font-size:0.6rem; font-weight:700; color:var(--geo-accent-ink); text-transform:uppercase; margin-top:0.15rem;">To Import</div>
                </div>
                <div style="background:var(--geo-danger-soft); border:1px solid rgba(220, 38, 38, 0.28); border-radius:10px; padding:0.55rem 0.25rem;">
                    <div style="font-size:1.1rem; font-weight:800; color:var(--geo-danger);">${invalidList.length}</div>
                    <div style="font-size:0.6rem; font-weight:700; color:var(--geo-danger); text-transform:uppercase; margin-top:0.15rem;">Invalid</div>
                </div>
                <div style="background:var(--geo-warn-soft); border:1px solid rgba(217, 119, 6, 0.28); border-radius:10px; padding:0.55rem 0.25rem;">
                    <div style="font-size:1.1rem; font-weight:800; color:var(--geo-warn);">${duplicateList.length}</div>
                    <div style="font-size:0.6rem; font-weight:700; color:var(--geo-warn); text-transform:uppercase; margin-top:0.15rem;">Duplicates</div>
                </div>
            </div>

            ${errorsHTML}
            ${duplicatesHTML}

            <!-- Valid items preview list -->
            <div>
                <div style="font-size:0.75rem; font-weight:700; color:var(--geo-ink-muted); text-transform:uppercase; margin-bottom:0.4rem;">Students to Enroll (${validList.length})</div>
                <div style="max-height:160px; overflow-y:auto; border:1px solid var(--geo-border); border-radius:10px; padding:0.25rem; background:var(--geo-surface); font-size:0.8rem;">
                    ${validList.length > 0
            ? `<table style="width:100%; border-collapse:collapse;">
                            <thead style="position:sticky; top:0; background:var(--geo-surface-alt); font-weight:700; z-index:10; color:var(--geo-ink-muted);">
                                <tr style="border-bottom:1px solid var(--geo-border); text-align:left;">
                                    <th style="padding:0.4rem;">Chest</th>
                                    <th style="padding:0.4rem;">Name</th>
                                    <th style="padding:0.4rem;">Category / Class</th>
                                    <th style="padding:0.4rem;">Team</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${validList.map(item => `
                                    <tr style="border-bottom:1px solid var(--geo-border);">
                                        <td style="padding:0.35rem; font-weight:700; color:var(--geo-accent-ink);">${item.chestNumber || '<span style="color:var(--geo-accent); font-style:italic; font-size:0.75rem;">(Auto)</span>'}</td>
                                        <td style="padding:0.35rem; color:var(--geo-ink);">${window.escapeHTML(item.name)}</td>
                                        <td style="padding:0.35rem; color:var(--geo-ink-muted);">${window.escapeHTML(item.categoryName)} / ${window.escapeHTML(item.className)}</td>
                                        <td style="padding:0.35rem; color:var(--geo-ink-muted);">${window.escapeHTML(item.teamName || '—')}</td>
                                    </tr>
                                `).join('')}
                            </tbody>
                           </table>`
            : '<div style="font-size:0.8rem; color:var(--geo-ink-soft); text-align:center; padding:1.5rem 0;">No clean rows to import</div>'
        }
                </div>
            </div>

            <!-- Warning Banner -->
            ${validList.length > 0 ? `
            <div style="font-size:0.74rem; color:var(--geo-ink-muted); background:var(--geo-accent-soft); border:1px solid rgba(var(--geo-accent-rgb), 0.25); border-radius:10px; padding:0.6rem 0.85rem; line-height:1.4; display:flex; align-items:flex-start; gap:0.45rem;">
                <span style="display:inline-flex; flex-shrink:0; color:var(--geo-accent-ink);">${uiIcon('warning', { size: 15, frame: false })}</span>
                <span><strong>Import Notice:</strong> The import will run in background chunks to avoid performance lockup. Please do not close the browser tab until completion.</span>
            </div>
            ` : ''}

            <!-- Action buttons -->
            <div style="display:flex; gap:0.5rem; justify-content:flex-end; border-top:1px solid var(--geo-border); padding-top:1rem; margin-top:0.25rem;">
                <button class="btn btn-secondary" id="btnPreviewBack">Back</button>
                <button class="btn btn-primary" id="btnImportCommit" style="display:inline-flex; align-items:center; gap:0.4rem;" ${validList.length === 0 && duplicateList.length === 0 ? 'disabled' : ''}>
                    ${uiIcon('bolt', { size: 14, frame: false })}<span>Commit &amp; Import (${validList.length})</span>
                </button>
            </div>
        </div>
    `;

    document.getElementById('btnPreviewBack').onclick = () => {
        openBulkImportModal();
    };

    const btnCommit = document.getElementById('btnImportCommit');
    if (btnCommit) {
        btnCommit.onclick = () => {
            const dupRadios = document.getElementsByName('dupAction');
            let duplicateAction = 'skip';
            dupRadios.forEach(r => {
                if (r.checked) duplicateAction = r.value;
            });

            executeImportProcess(validList, duplicateList, duplicateAction);
        };
    }
}

async function executeImportProcess(validList, duplicateList, duplicateAction) {
    const modal = document.getElementById('dynamicModal');
    const modalTitle = document.getElementById('dynamicModalTitle');
    const modalBody = document.getElementById('dynamicModalBody');

    const importQueue = [...validList];
    if (duplicateAction === 'overwrite') {
        importQueue.push(...duplicateList);
    }

    if (importQueue.length === 0) {
        window.showToast("No students to import.", "error");
        return;
    }

    modalTitle.textContent = "Executing Excel Import";
    modalBody.innerHTML = `
        <div style="display:flex; flex-direction:column; gap:1.25rem; padding:0.5rem; text-align:center;">
            <div style="margin-top:0.5rem; display:flex; justify-content:center;">${uiIcon('bolt', { size: 32, frame: true })}</div>
            <h4 style="margin:0; font-weight:800; font-size:1.05rem; color:#0f172a;" id="importProgressTitle">Importing Students...</h4>
            <p style="font-size:0.8rem; color:#64748b; line-height:1.4; margin:0;" id="importProgressDesc">
                Processing records in chunked database batches. Please wait.
            </p>

            <!-- Progress bar -->
            <div style="width:100%; height:12px; background:#e2e8f0; border-radius:99px; overflow:hidden; position:relative; margin:0.5rem 0;">
                <div id="importProgressBar" style="width:0%; height:100%; background:#4338ca; border-radius:99px; transition:width 0.25s;"></div>
            </div>
            <div style="font-size:0.75rem; font-weight:700; color:#4338ca;" id="importProgressPercent">0% Complete</div>
        </div>
    `;

    const chunkSize = 150;
    const totalStudents = importQueue.length;
    const totalChunks = Math.ceil(totalStudents / chunkSize);
    const importBatchId = `xlsx_import_${Date.now()}`;
    const importedAt = serverTimestamp();

    const failedRows = [];

    for (let chunkIdx = 0; chunkIdx < totalChunks; chunkIdx++) {
        const start = chunkIdx * chunkSize;
        const end = Math.min(start + chunkSize, totalStudents);
        const chunk = importQueue.slice(start, end);

        const progress = Math.round((start / totalStudents) * 100);
        document.getElementById('importProgressBar').style.width = `${progress}%`;
        document.getElementById('importProgressPercent').textContent = `${progress}% Complete`;
        document.getElementById('importProgressTitle').textContent = `Processing Batch ${chunkIdx + 1} of ${totalChunks}...`;
        document.getElementById('importProgressDesc').textContent = `Writing rows ${start + 1} to ${end} of ${totalStudents}.`;

        const batch = writeBatch(db);
        const colRef = collection(db, "institutes", window.currentInstituteId, "students");
        const teamDiffs = new Map();

        // 1. Identify which categories are used in this chunk and have missing chest numbers
        const referencedCategoryIds = new Set();
        chunk.forEach(stu => {
            if (!stu.chestNumber && stu.categoryId) {
                referencedCategoryIds.add(stu.categoryId);
            }
        });

        // 2. Fetch fresh category document states
        const categoryDataMap = new Map();
        for (const catId of referencedCategoryIds) {
            try {
                const catRef = doc(db, "institutes", window.currentInstituteId, "categories", catId);
                const catSnap = await getDoc(catRef);
                if (catSnap.exists()) {
                    categoryDataMap.set(catId, { ref: catRef, ...catSnap.data() });
                }
            } catch (err) {
                console.error("Error fetching category for import allocation:", err);
            }
        }

        // 3. Keep track of newly allocated chest numbers in this specific batch to avoid duplicates
        const allocatedInThisBatch = new Set();

        for (const stu of chunk) {
            let chestNumber = stu.chestNumber;

            if (!chestNumber) {
                // Auto-allocate Option A
                const catInfo = categoryDataMap.get(stu.categoryId);
                if (!catInfo) {
                    stu.errors = stu.errors || [];
                    stu.errors.push("Category configuration not found.");
                    failedRows.push(stu);
                    continue;
                }

                const chestStart = parseInt(catInfo.chestStart, 10);
                const chestEnd = parseInt(catInfo.chestEnd, 10);

                if (isNaN(chestStart) || isNaN(chestEnd)) {
                    stu.errors = stu.errors || [];
                    stu.errors.push("Category chest range is invalid.");
                    failedRows.push(stu);
                    continue;
                }

                const allocated = findNextAvailableChestNumber(chestStart, chestEnd, allocatedInThisBatch);
                if (allocated === null) {
                    stu.errors = stu.errors || [];
                    stu.errors.push("Chest range limit reached for category.");
                    failedRows.push(stu);
                    continue;
                }

                chestNumber = allocated.toString();
                allocatedInThisBatch.add(chestNumber);

                // Update nextChestNumber in our local map object so it stays consistent
                const finalNextAvailable = findNextAvailableChestNumber(chestStart, chestEnd, allocatedInThisBatch) || (chestEnd + 1);
                catInfo.nextChestNumber = finalNextAvailable;
            }

            const isOverwrite = stu.isDuplicateInDb;
            const existingStu = isOverwrite ? localStudentsAll.find(s => s.chestNumber === chestNumber) : null;

            const payload = {
                chestNumber: chestNumber,
                name: stu.name,
                gender: stu.gender,
                categoryId: stu.categoryId,
                categoryName: stu.categoryName,
                classId: stu.classId,
                className: stu.className,
                teamId: stu.teamId,
                importBatchId,
                updatedAt: importedAt
            };

            if (isOverwrite && existingStu) {
                const docRef = doc(db, "institutes", window.currentInstituteId, "students", existingStu.id);
                batch.update(docRef, payload);

                const oldTeamId = existingStu.teamId || '';
                const newTeamId = stu.teamId || '';
                if (oldTeamId !== newTeamId) {
                    if (oldTeamId) teamDiffs.set(oldTeamId, (teamDiffs.get(oldTeamId) || 0) - 1);
                    if (newTeamId) teamDiffs.set(newTeamId, (teamDiffs.get(newTeamId) || 0) + 1);
                }
            } else {
                payload.createdAt = importedAt;
                const newDocRef = doc(colRef);
                batch.set(newDocRef, payload);

                if (stu.teamId) {
                    teamDiffs.set(stu.teamId, (teamDiffs.get(stu.teamId) || 0) + 1);
                }
            }
        }

        // Add Category nextChestNumber updates to batch
        for (const [catId, catInfo] of categoryDataMap.entries()) {
            batch.update(catInfo.ref, {
                nextChestNumber: catInfo.nextChestNumber,
                updatedAt: importedAt
            });
        }

        for (const [teamId, delta] of teamDiffs.entries()) {
            if (delta !== 0) {
                const teamRef = doc(db, "institutes", window.currentInstituteId, "teams", teamId);
                batch.update(teamRef, { memberCount: increment(delta) });
            }
        }

        try {
            await batch.commit();
        } catch (err) {
            console.error(`Chunk ${chunkIdx + 1} failed during commit:`, err);
            failedRows.push(...chunk);
        }
    }

    document.getElementById('importProgressBar').style.width = `100%`;
    document.getElementById('importProgressPercent').textContent = `100% Complete`;

    try {
        await updateDashboardMetadata(window.currentInstituteId);
        invalidateStudentsCache(window.currentInstituteId);
    } catch (e) {
        console.error("Failed to aggregate dashboard metadata", e);
    }

    const successCount = totalStudents - failedRows.length;

    if (failedRows.length === 0) {
        modalBody.innerHTML = `
            <div style="display:flex; flex-direction:column; gap:1.25rem; padding:0.5rem; text-align:center;">
                <div style="margin-top:0.5rem; display:flex; justify-content:center; color:#15803d;">${uiIcon('check', { size: 34, frame: true })}</div>
                <h4 style="margin:0; font-weight:800; font-size:1.15rem; color:#15803d;">Import Completed Successfully!</h4>
                <p style="font-size:0.85rem; color:#475569; line-height:1.5; margin:0;">
                    Successfully imported/updated <strong>${successCount}</strong> student profiles in the database.<br>
                    All team counts and dashboard stats have been re-aggregated and updated.
                </p>
                <div style="display:flex; gap:0.5rem; justify-content:center; margin-top:0.5rem;">
                    <button class="btn btn-primary w-full" id="btnImportFinish">Done</button>
                </div>
            </div>
        `;
        document.getElementById('btnImportFinish').onclick = () => {
            modal.classList.add('hidden');
            loadStudentsData();
        };
        window.showToast(`Imported ${successCount} students successfully!`, "success");
    } else {
        const csvHeaders = "Chest No,Student Name,Gender,Category,Class,Team\n";
        const csvRows = failedRows.map(r => `"${r.chestNumber}","${r.name}","${r.gender}","${r.categoryName}","${r.className}","${r.teamName}"`).join("\n");
        const encodedUri = "data:text/csv;charset=utf-8," + encodeURIComponent(csvHeaders + csvRows);

        modalBody.innerHTML = `
            <div style="display:flex; flex-direction:column; gap:1.25rem; padding:0.5rem; text-align:center;">
                <div style="margin-top:0.5rem; display:flex; justify-content:center; color:#b45309;">${uiIcon('warning', { size: 34, frame: true })}</div>
                <h4 style="margin:0; font-weight:800; font-size:1.15rem; color:#b45309;">Import Completed with Errors</h4>
                <p style="font-size:0.85rem; color:#475569; line-height:1.5; margin:0;">
                    Successfully imported/updated <strong>${successCount}</strong> students, but <strong>${failedRows.length}</strong> rows failed due to database writes exceptions.
                </p>

                <div style="background:#fffbeb; border:1px solid #fde68a; border-radius:10px; padding:0.85rem; text-align:left; display:flex; flex-direction:column; gap:0.5rem;">
                    <div style="font-weight:700; color:#b45309; font-size:0.8rem;">Next Actions:</div>
                    <a href="${encodedUri}" download="failed_import_rows.csv" class="btn btn-secondary w-full" style="text-decoration:none; text-align:center; padding:0.4rem; font-size:0.8rem; display:inline-flex; align-items:center; justify-content:center; gap:0.35rem;">
                        ${uiIcon('download', { size: 14 })} Download Failed Rows (.csv)
                    </a>
                    <button class="btn btn-danger w-full" id="btnImportRollback" style="font-size:0.8rem; display:inline-flex; align-items:center; justify-content:center; gap:0.35rem;">
                        ${uiIcon('trash', { size: 14 })} Rollback Partial Import (${successCount} rows)
                    </button>
                </div>

                <div style="display:flex; gap:0.5rem; justify-content:center;">
                    <button class="btn btn-secondary w-full" id="btnImportFinish">Close Dialog</button>
                </div>
            </div>
        `;

        document.getElementById('btnImportFinish').onclick = () => {
            modal.classList.add('hidden');
            loadStudentsData();
        };

        document.getElementById('btnImportRollback').onclick = async () => {
            const btn = document.getElementById('btnImportRollback');
            btn.disabled = true;
            btn.textContent = "Rolling back...";

            try {
                const snap = await getDocs(query(
                    collection(db, "institutes", window.currentInstituteId, "students"),
                    where("importBatchId", "==", importBatchId)
                ));

                const rollbackBatch = writeBatch(db);
                const teamCounts = new Map();

                snap.forEach(d => {
                    const data = d.data();
                    rollbackBatch.delete(d.ref);
                    if (data.teamId) {
                        teamCounts.set(data.teamId, (teamCounts.get(data.teamId) || 0) + 1);
                    }
                });

                for (const [teamId, count] of teamCounts.entries()) {
                    const teamRef = doc(db, "institutes", window.currentInstituteId, "teams", teamId);
                    rollbackBatch.update(teamRef, { memberCount: increment(-count) });
                }

                await rollbackBatch.commit();
                await updateDashboardMetadata(window.currentInstituteId);
                window.showToast("Rollback completed successfully. State restored.", "success");
                modal.classList.add('hidden');
                loadStudentsData();
            } catch (rollbackErr) {
                console.error("Rollback failed:", rollbackErr);
                window.showToast("Rollback failed. Some records might remain.", "error");
                btn.disabled = false;
                btn.textContent = "Retry Rollback";
            }
        };
    }
}

function openStudentDropdown(btn) {
    // 1. Remove any existing dynamic body-appended dropdown
    const existing = document.querySelector('.active-body-dropdown');
    if (existing) existing.remove();

    // 2. Create the dropdown element
    const dropdown = document.createElement('div');
    dropdown.className = 'actions-dropdown-menu active-body-dropdown';

    // Get datasets
    const id = btn.dataset.id;

    dropdown.innerHTML = `
        <button class="dropdown-item btn-view-stu" style="display:flex; align-items:center; gap:0.5rem; width:100%; border:none; background:transparent; padding:0.5rem 0.85rem; font-size:12px; font-weight:600; color:#475569; text-align:left; cursor:pointer;">
            ${uiIcon('eye', { size: 15 })} View Programs
        </button>
        <button class="dropdown-item btn-edit-stu" style="display:flex; align-items:center; gap:0.5rem; width:100%; border:none; background:transparent; padding:0.5rem 0.85rem; font-size:12px; font-weight:600; color:#475569; text-align:left; cursor:pointer;">
            ${uiIcon('edit', { size: 15 })} Edit Student
        </button>
        <button class="dropdown-item btn-delete-stu text-danger" style="display:flex; align-items:center; gap:0.5rem; width:100%; border:none; background:transparent; padding:0.5rem 0.85rem; font-size:12px; font-weight:600; color:#dc2626; text-align:left; cursor:pointer;">
            ${uiIcon('trash', { size: 15 })} Delete Student
        </button>
    `;

    // 3. Append directly to body
    document.body.appendChild(dropdown);

    // 4. Position fixed menu dynamically to avoid clipping
    const rect = btn.getBoundingClientRect();
    const menuWidth = 150;
    const menuHeight = 110;

    let leftPos = rect.right - menuWidth;
    if (leftPos < 10) leftPos = 10;
    if (leftPos + menuWidth > window.innerWidth - 10) {
        leftPos = window.innerWidth - menuWidth - 10;
    }
    dropdown.style.left = `${leftPos}px`;

    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;

    if (spaceBelow < menuHeight + 15 && spaceAbove > spaceBelow) {
        let topPos = rect.top - menuHeight - 4;
        if (topPos < 10) topPos = 10;
        dropdown.style.top = `${topPos}px`;
        dropdown.classList.add('open-upward');
    } else {
        let topPos = rect.bottom + 4;
        if (topPos + menuHeight > window.innerHeight - 10) {
            topPos = window.innerHeight - menuHeight - 10;
        }
        if (topPos < 10) topPos = 10;
        dropdown.style.top = `${topPos}px`;
        dropdown.classList.remove('open-upward');
    }

    // Prevent clicks inside the dropdown from closing it unless an item is clicked
    dropdown.addEventListener('click', (e) => {
        e.stopPropagation();
    });

    // 5. Bind actions (always remove dropdown from body FIRST)
    dropdown.querySelector('.btn-view-stu').addEventListener('click', () => {
        dropdown.remove();
        const stu = getStudentFromLocalCache(id);
        openViewProgramsModal(stu);
    });

    dropdown.querySelector('.btn-edit-stu').addEventListener('click', () => {
        dropdown.remove();
        const stu = getStudentFromLocalCache(id);
        openEditModal(id, stu);
    });

    dropdown.querySelector('.btn-delete-stu').addEventListener('click', () => {
        dropdown.remove();
        deleteStudent(id);
    });
}

function sortStudents(students, categories) {
    if (!Array.isArray(students)) return [];

    const catIndexMap = new Map();
    if (Array.isArray(categories)) {
        categories.forEach((c, idx) => {
            if (c.id) catIndexMap.set(c.id, idx);
            if (c.name) catIndexMap.set(c.name, idx);
        });
    }

    return [...students].sort((a, b) => {
        // 1. Category index in class-based sorted order via O(1) Map lookup
        const idxA = catIndexMap.has(a.categoryId) ? catIndexMap.get(a.categoryId) :
            (catIndexMap.has(a.categoryName) ? catIndexMap.get(a.categoryName) : 999);
        const idxB = catIndexMap.has(b.categoryId) ? catIndexMap.get(b.categoryId) :
            (catIndexMap.has(b.categoryName) ? catIndexMap.get(b.categoryName) : 999);

        if (idxA !== idxB) {
            return idxA - idxB;
        }

        // 2. Numeric chest number sort
        const numA = parseInt(a.chestNumber, 10);
        const numB = parseInt(b.chestNumber, 10);
        const hasA = !isNaN(numA);
        const hasB = !isNaN(numB);

        if (hasA && hasB) {
            return numA - numB;
        }
        if (hasA) return -1;
        if (hasB) return 1;

        // 3. String name sort
        return (a.name || '').localeCompare(b.name || '');
    });
}

function getStudentFromLocalCache(id) {
    return localStudentsAll.find(s => s.id === id);
}

function updateStudentsBatchBar() {
    const bar = document.getElementById('stuBatchBar');
    const label = document.getElementById('stuSelectedCountLabel');
    const selectAll = document.getElementById('chkSelectAllStudents');
    if (bar && label) {
        if (selectedStudentIds.size > 0) {
            bar.classList.remove('hidden');
            bar.style.display = 'flex';
            label.textContent = `${selectedStudentIds.size} student${selectedStudentIds.size === 1 ? '' : 's'} selected`;
        } else {
            bar.classList.add('hidden');
            bar.style.display = 'none';
        }
    }
    if (selectAll && localStudents.length > 0) {
        const allChecked = localStudents.every(s => selectedStudentIds.has(s.id));
        selectAll.checked = allChecked;
    }
}

function startInlineStudentEdit(stuId) {
    inlineEditingStudentId = stuId;
    renderStudentsUI();
}

async function saveInlineStudentEdit(stuId, rowDiv) {
    const instId = window.currentInstituteId;
    const stu = getStudentFromLocalCache(stuId);
    if (!instId || !stu) return;

    const newName = (rowDiv.querySelector('.stu-inline-name')?.value || '').trim();
    const newGender = rowDiv.querySelector('.stu-inline-gender')?.value || stu.gender || 'Male';
    const newTeamId = rowDiv.querySelector('.stu-inline-team')?.value ?? (stu.teamId || '');
    const oldTeamId = stu.teamId || '';
    const isComp = Boolean(newTeamId);

    if (!newName || newName.length < 2) {
        window.showToast('Student name must be at least 2 characters.', 'error');
        return;
    }

    const saveBtn = rowDiv.querySelector('.btn-inline-save-stu');
    if (saveBtn) saveBtn.disabled = true;

    try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'institutes', instId, 'students', stuId), {
            name: newName,
            gender: newGender,
            teamId: newTeamId,
            isTeamParticipant: isComp,
            updatedAt: serverTimestamp()
        });

        if (oldTeamId !== newTeamId) {
            if (oldTeamId) {
                batch.update(doc(db, 'institutes', instId, 'teams', oldTeamId), { memberCount: increment(-1) });
            }
            if (newTeamId) {
                batch.update(doc(db, 'institutes', instId, 'teams', newTeamId), { memberCount: increment(1) });
            }
        }

        await batch.commit();
        inlineEditingStudentId = null;
        invalidateStudentsCache(instId);
        updateDashboardMetadata(instId).catch(() => {});
        logAuditEvent(instId, 'INLINE_EDIT_STUDENT', 'students', { studentId: stuId, name: newName });
        window.showToast('Student updated inline!', 'success');
    } catch (err) {
        window.handleError(err, 'saving inline student edit');
        if (saveBtn) saveBtn.disabled = false;
    }
}

async function openPasteImportModal() {
    const instId = window.currentInstituteId;
    if (!instId) return;

    const modal = document.getElementById('dynamicModal');
    const modalTitle = document.getElementById('dynamicModalTitle');
    const modalBody = document.getElementById('dynamicModalBody');

    const teamList = Array.from(teamMap.entries()).map(([id, name]) => ({ id, name }));
    const existingForParser = localStudentsAll.map(s => ({ ...s, chestNo: s.chestNumber || s.chestNo || '' }));

    modalTitle.textContent = 'Paste TSV / CSV Bulk Import';
    modalBody.innerHTML = `
        <div style="display:flex; flex-direction:column; gap:0.9rem;">
            <p style="font-size:0.84rem; color:var(--text-muted); margin:0; line-height:1.45;">
                Paste rows directly from Excel, Google Sheets, or CSV. Columns: <strong>Name, Chest No (optional), Team, Category, Gender, Class</strong>.
            </p>
            <textarea id="pasteImportTextarea" class="form-input" rows="8" placeholder="Name&#9;Chest No&#9;Team&#9;Category&#9;Gender&#9;Class&#10;Ahmed Ali&#9;101&#9;${window.escapeHTML(teamList[0]?.name || 'Green House')}&#9;${window.escapeHTML(allCategories[0]?.name || 'Senior')}&#9;Boys&#9;${window.escapeHTML(allCategories[0]?.classes?.[0]?.name || '10')}" style="font-family:'JetBrains Mono', monospace; font-size:0.8rem;"></textarea>
            <div style="display:flex; gap:0.5rem; align-items:center; flex-wrap:wrap;">
                <input type="file" id="pasteCsvFileInput" accept=".csv,.tsv,.txt" class="form-input" style="max-width:260px; padding:0.35rem;" />
                <span id="pasteParseSummary" style="font-size:0.8rem; font-weight:700; color:var(--text-muted);">Paste data to preview rows</span>
            </div>
            <div id="pastePreviewBox" style="max-height:200px; overflow-y:auto; border:1px solid var(--border-color); border-radius:10px; background:var(--bg-main); padding:0.65rem; font-size:0.8rem; display:none;"></div>
            <div style="display:flex; gap:0.5rem; justify-content:flex-end;">
                <button type="button" class="btn btn-secondary" id="btnCancelPasteImport">Cancel</button>
                <button type="button" class="btn btn-primary" id="btnCommitPasteImport" disabled>Import Valid Students</button>
            </div>
        </div>
    `;
    modal.classList.remove('hidden');
    document.getElementById('closeDynamicModalBtn').onclick = () => modal.classList.add('hidden');
    document.getElementById('btnCancelPasteImport').onclick = () => modal.classList.add('hidden');

    const textarea = document.getElementById('pasteImportTextarea');
    const summaryEl = document.getElementById('pasteParseSummary');
    const previewBox = document.getElementById('pastePreviewBox');
    const commitBtn = document.getElementById('btnCommitPasteImport');
    const fileInput = document.getElementById('pasteCsvFileInput');

    let latestParsed = { rows: [], validCount: 0, warningCount: 0, errorCount: 0 };

    const runPreview = () => {
        latestParsed = parseBulkStudentsText(textarea.value, teamList, allCategories, existingForParser);
        const importableCount = latestParsed.rows.filter(r => r.status !== 'error').length;
        if (latestParsed.rows.length === 0) {
            summaryEl.textContent = 'Paste data to preview rows';
            previewBox.style.display = 'none';
            commitBtn.disabled = true;
            return;
        }
        summaryEl.innerHTML = `<span style="color:var(--success);">${latestParsed.validCount} Valid</span> · <span style="color:var(--warning);">${latestParsed.warningCount} Warnings</span> · <span style="color:var(--danger);">${latestParsed.errorCount} Errors</span>`;
        previewBox.style.display = 'block';
        previewBox.innerHTML = latestParsed.rows.slice(0, 60).map(r => {
            const color = r.status === 'error' ? 'var(--danger)' : (r.status === 'warning' ? 'var(--warning)' : 'var(--success)');
            const msg = r.errors.length ? r.errors.join(', ') : (r.warnings.length ? r.warnings.join(', ') : 'Ready');
            return `<div style="display:flex; justify-content:space-between; gap:0.5rem; padding:0.25rem 0; border-bottom:1px solid var(--border-color);">
                <span><strong>${window.escapeHTML(r.data.name || '—')}</strong> · ${window.escapeHTML(r.data.teamName || '—')} · ${window.escapeHTML(r.data.categoryName || '—')}</span>
                <span style="color:${color}; font-weight:700;">${window.escapeHTML(msg)}</span>
            </div>`;
        }).join('');
        commitBtn.disabled = importableCount === 0;
        commitBtn.textContent = `Import ${importableCount} Students`;
    };

    textarea.addEventListener('input', runPreview);
    fileInput.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
            textarea.value = String(ev.target?.result || '');
            runPreview();
        };
        reader.readAsText(file);
    });

    commitBtn.onclick = async () => {
        const importable = latestParsed.rows.filter(r => r.status !== 'error');
        if (importable.length === 0) return;
        commitBtn.disabled = true;
        commitBtn.textContent = 'Importing...';

        try {
            const ops = [];
            const stuColRef = collection(db, 'institutes', instId, 'students');
            const excludeChests = new Set(localStudentsAll.map(s => String(s.chestNumber || '')).filter(Boolean));
            const teamDeltas = new Map();

            for (const row of importable) {
                const cat = allCategories.find(c => c.id === row.data.categoryId);
                let chestNumber = String(row.data.chestNo || '').trim();
                if (!chestNumber && cat) {
                    const nextNum = findNextAvailableChestNumber(cat.chestStart, cat.chestEnd, excludeChests);
                    if (nextNum !== null) {
                        chestNumber = String(nextNum);
                        excludeChests.add(chestNumber);
                    }
                } else if (chestNumber) {
                    excludeChests.add(chestNumber);
                }

                const genderMapped = row.data.gender === 'Girls' ? 'Female' : (row.data.gender === 'Other' ? 'Other' : 'Male');
                const matchedClass = cat?.classes?.find(cl =>
                    cl.name.toLowerCase() === String(row.data.className || '').trim().toLowerCase() ||
                    cl.id === row.data.className
                ) || cat?.classes?.[0];

                ops.push({
                    type: 'set',
                    ref: doc(stuColRef),
                    data: {
                        chestNumber: chestNumber || '',
                        name: row.data.name,
                        gender: genderMapped,
                        categoryId: row.data.categoryId,
                        categoryName: row.data.categoryName,
                        classId: matchedClass?.id || '',
                        className: matchedClass?.name || row.data.className || 'Standard',
                        teamId: row.data.teamId,
                        isTeamParticipant: Boolean(row.data.teamId),
                        createdAt: serverTimestamp(),
                        updatedAt: serverTimestamp()
                    }
                });

                if (row.data.teamId) {
                    teamDeltas.set(row.data.teamId, (teamDeltas.get(row.data.teamId) || 0) + 1);
                }
            }

            teamDeltas.forEach((count, teamId) => {
                ops.push({
                    type: 'update',
                    ref: doc(db, 'institutes', instId, 'teams', teamId),
                    data: { memberCount: increment(count) }
                });
            });

            await commitWriteBatches(ops);
            invalidateStudentsCache(instId);
            await updateDashboardMetadata(instId);
            await logAuditEvent(instId, 'BULK_IMPORT_STUDENTS', 'students', { imported: importable.length });
            window.showToast(`Imported ${importable.length} students!`, 'success');
            modal.classList.add('hidden');
        } catch (err) {
            window.handleError(err, 'pasting bulk students');
            commitBtn.disabled = false;
            commitBtn.textContent = 'Retry Import';
        }
    };
}

async function openBatchAssignProgramsModal() {
    const instId = window.currentInstituteId;
    const selectedStudents = localStudentsAll.filter(s => selectedStudentIds.has(s.id));
    if (!instId || selectedStudents.length === 0) return;

    const modal = document.getElementById('dynamicModal');
    const modalTitle = document.getElementById('dynamicModalTitle');
    const modalBody = document.getElementById('dynamicModalBody');

    const indivPrograms = allPrograms.filter(p => {
        const pt = String(p.programType || p.type || 'individual').toLowerCase();
        const rt = String(p.registrationType || '').toLowerCase();
        return pt === 'individual' || (pt === 'general' && rt !== 'group');
    });

    modalTitle.textContent = `Batch Assign (${selectedStudents.length} Students)`;
    modalBody.innerHTML = `
        <div style="display:flex; flex-direction:column; gap:0.85rem;">
            <input type="text" id="batchProgSearch" class="form-input" placeholder="Search individual programs..." />
            <div id="batchProgList" style="max-height:280px; overflow-y:auto; border:1px solid var(--border-color); border-radius:10px; padding:0.5rem; display:flex; flex-direction:column; gap:0.35rem; background:var(--bg-main);">
                ${indivPrograms.length === 0 ? '<p style="color:var(--text-muted); padding:1rem; text-align:center;">No individual programs available.</p>' : indivPrograms.map(p => `
                    <label class="batch-prog-option" data-name="${window.escapeHTML((p.programName || '').toLowerCase())}" style="display:flex; align-items:center; justify-content:space-between; gap:0.5rem; padding:0.45rem 0.6rem; border-radius:8px; cursor:pointer; background:var(--bg-card); border:1px solid var(--border-color);">
                        <span style="display:flex; align-items:center; gap:0.5rem; font-weight:700; font-size:0.85rem; color:var(--text-dark);">
                            <input type="checkbox" class="batch-prog-chk" value="${p.id}" style="width:16px; height:16px; accent-color:var(--primary);" />
                            ${window.escapeHTML(p.programName || 'Unnamed Program')}
                        </span>
                        <span style="font-size:0.74rem; color:var(--text-muted);">${window.escapeHTML(p.categoryName || 'General')} · ${window.escapeHTML(p.genderCategory || 'Mixed')}</span>
                    </label>
                `).join('')}
            </div>
            <div id="batchAssignResult" style="font-size:0.8rem; color:var(--text-muted);"></div>
            <div style="display:flex; justify-content:flex-end; gap:0.5rem;">
                <button type="button" class="btn btn-secondary" id="btnCancelBatchAssign">Cancel</button>
                <button type="button" class="btn btn-primary" id="btnCommitBatchAssign">Assign Selected Programs</button>
            </div>
        </div>
    `;
    modal.classList.remove('hidden');
    document.getElementById('closeDynamicModalBtn').onclick = () => modal.classList.add('hidden');
    document.getElementById('btnCancelBatchAssign').onclick = () => modal.classList.add('hidden');

    document.getElementById('batchProgSearch')?.addEventListener('input', (e) => {
        const q = e.target.value.trim().toLowerCase();
        document.querySelectorAll('.batch-prog-option').forEach(el => {
            el.style.display = (!q || (el.dataset.name || '').includes(q)) ? 'flex' : 'none';
        });
    });

    const commitBtn = document.getElementById('btnCommitBatchAssign');
    commitBtn.onclick = async () => {
        const chosenIds = Array.from(document.querySelectorAll('.batch-prog-chk:checked')).map(cb => cb.value);
        if (chosenIds.length === 0) {
            window.showToast('Select at least one program.', 'warning');
            return;
        }
        commitBtn.disabled = true;
        commitBtn.textContent = 'Assigning...';

        try {
            const eventSnap = await getDoc(doc(db, 'institutes', instId, 'metadata', 'eventConfig')).catch(() => null);
            const limits = eventSnap?.exists() ? eventSnap.data()?.participationLimits : null;

            const chosenPrograms = indivPrograms.filter(p => chosenIds.includes(p.id));
            const existingPartSnaps = await Promise.all(
                chosenPrograms.map(p => getDocs(collection(db, 'institutes', instId, 'programs', p.id, 'participants')))
            );

            // Count current participations per student across all programs for limit enforcement
            const allPartSnaps = await Promise.all(
                allPrograms.map(p => getDocs(collection(db, 'institutes', instId, 'programs', p.id, 'participants')))
            );
            const stuProgramsMap = new Map();
            allPrograms.forEach((prog, idx) => {
                allPartSnaps[idx].forEach(d => {
                    const data = d.data();
                    if (data.type === 'individual' && data.studentId) {
                        const list = stuProgramsMap.get(data.studentId) || [];
                        list.push(prog);
                        stuProgramsMap.set(data.studentId, list);
                    }
                });
            });

            const ops = [];
            let assignedCount = 0;
            let skippedCount = 0;

            chosenPrograms.forEach((prog, idx) => {
                const existingStudentIds = new Set();
                existingPartSnaps[idx].forEach(d => {
                    const pd = d.data();
                    if (pd.type === 'individual' && pd.studentId) existingStudentIds.add(pd.studentId);
                });

                let progDelta = 0;
                for (const stu of selectedStudents) {
                    if (existingStudentIds.has(stu.id)) {
                        skippedCount++;
                        continue;
                    }
                    // Category & gender compatibility check for non-general programs
                    const pType = String(prog.programType || prog.type || 'individual').toLowerCase();
                    if (pType !== 'general' && prog.categoryId && stu.categoryId && prog.categoryId !== stu.categoryId) {
                        skippedCount++;
                        continue;
                    }
                    const progGender = String(prog.genderCategory || 'Mixed').toLowerCase();
                    const stuGender = String(stu.gender || '').toLowerCase();
                    if ((progGender === 'boys' && stuGender === 'female') || (progGender === 'girls' && stuGender === 'male')) {
                        skippedCount++;
                        continue;
                    }

                    const curList = stuProgramsMap.get(stu.id) || [];
                    const elig = checkStudentParticipationEligibility(stu, prog, curList, limits);
                    if (!elig.allowed) {
                        skippedCount++;
                        continue;
                    }

                    const partRef = doc(collection(db, 'institutes', instId, 'programs', prog.id, 'participants'));
                    ops.push({
                        type: 'set',
                        ref: partRef,
                        data: {
                            type: 'individual',
                            programId: prog.id,
                            programName: prog.programName || '',
                            studentId: stu.id,
                            studentName: stu.name || '',
                            chestNumber: stu.chestNumber || '',
                            gender: stu.gender || '',
                            teamId: stu.teamId || '',
                            teamName: teamMap.get(stu.teamId) || '',
                            categoryId: stu.categoryId || '',
                            classId: stu.classId || '',
                            createdAt: serverTimestamp(),
                            updatedAt: serverTimestamp()
                        }
                    });
                    curList.push(prog);
                    stuProgramsMap.set(stu.id, curList);
                    progDelta++;
                    assignedCount++;
                }

                if (progDelta > 0) {
                    ops.push({
                        type: 'update',
                        ref: doc(db, 'institutes', instId, 'programs', prog.id),
                        data: { participantCount: increment(progDelta) }
                    });
                }
            });

            if (ops.length > 0) {
                await commitWriteBatches(ops);
                invalidateStudentsCache(instId);
                await updateDashboardMetadata(instId);
                await logAuditEvent(instId, 'BATCH_ASSIGN_PROGRAMS', 'participants', { assignedCount, skippedCount, programs: chosenIds.length });
            }

            window.showToast(`Assigned ${assignedCount} entries (${skippedCount} skipped by limits/eligibility).`, assignedCount > 0 ? 'success' : 'warning');
            modal.classList.add('hidden');
        } catch (err) {
            window.handleError(err, 'batch assigning programs');
            commitBtn.disabled = false;
            commitBtn.textContent = 'Assign Selected Programs';
        }
    };
}

