import { db } from '/js/firebase.js';
import {
    collection, doc, getDoc, onSnapshot, query, where
} from "https://www.gstatic.com/firebasejs/12.10.0/firebase-firestore.js";
import { resolveSlugFromPathname } from '/js/core-utils.js';

let instId = null;
let cacheKey = null;

let eventConfig = null;
let instituteDetails = null;
let dashboardData = null;

let leaderboardData = [];
let categoryPerformanceData = [];
let publishedResultsList = [];
let publishedNoticesList = [];
let categoriesList = [];

let selectedCategory = '';
let selectedGender = '';
let selectedProgramId = '';

async function resolveTargetInstituteId() {
    const urlParams = new URLSearchParams(window.location.search);
    const paramId = (urlParams.get('id') || urlParams.get('instId') || '').trim();
    if (paramId) {
        return { found: true, instituteId: paramId };
    }

    const slug = resolveSlugFromPathname(window.location.pathname);
    if (slug) {
        try {
            const pubSnap = await getDoc(doc(db, 'publicFests', slug));
            if (pubSnap.exists()) {
                const data = pubSnap.data() || {};
                if (data.instituteId) {
                    return { found: true, instituteId: data.instituteId, slug };
                }
            }
        } catch (_) { }

        // Check direct institute ID match as fallback
        try {
            const instSnap = await getDoc(doc(db, 'institutes', slug));
            if (instSnap.exists()) {
                return { found: true, instituteId: slug, slug };
            }
        } catch (_) { }

        if (slug === 'hidayathussibiyan') {
            return { found: true, instituteId: 'hidayathussibiyan', slug };
        }
        return { found: false, slug };
    }

    const stored =
        localStorage.getItem('currentInstituteId') ||
        localStorage.getItem('melad_institute_id') ||
        sessionStorage.getItem('currentInstituteId') ||
        sessionStorage.getItem('melad_institute_id') ||
        'hidayathussibiyan';
    return { found: true, instituteId: stored };
}

function normalizeCategoryName(name) {
    if (!name) return "";
    const cleaned = name.replace(/-/g, ' ').trim().replace(/\s+/g, ' ');
    return cleaned.split(' ').map(word => {
        if (!word) return "";
        return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    }).join(' ');
}

function mergeCategoryPerformanceData(data) {
    if (!data || !Array.isArray(data)) return [];
    const mergedMap = {};
    data.forEach(cat => {
        const normName = normalizeCategoryName(cat.categoryName);
        if (!mergedMap[normName]) mergedMap[normName] = {};
        if (cat.teams && Array.isArray(cat.teams)) {
            cat.teams.forEach(t => {
                if (t.name) {
                    mergedMap[normName][t.name] = (mergedMap[normName][t.name] || 0) + (t.points || 0);
                }
            });
        }
    });

    const result = Object.keys(mergedMap).map(catName => {
        const teamObj = mergedMap[catName];
        const teamList = Object.keys(teamObj).map(teamName => ({
            name: teamName,
            points: teamObj[teamName]
        }));
        teamList.sort((a, b) => b.points - a.points);
        const maxPoints = Math.max(...teamList.map(t => t.points), 1);
        const processedTeams = teamList.map(t => ({
            ...t,
            pct: t.points > 0 ? Math.min(Math.round((t.points / maxPoints) * 100), 100) : 0
        }));
        return { categoryName: catName, teams: processedTeams };
    });

    result.sort((a, b) => a.categoryName.localeCompare(b.categoryName));
    return result;
}

function escapeHTML(str) {
    if (str === null || str === undefined) return '';
    const div = document.createElement('div');
    div.textContent = String(str);
    return div.innerHTML;
}

function isSameCategory(catA, catB) {
    const a = catA ? normalizeCategoryName(catA) : '';
    const b = catB ? normalizeCategoryName(catB) : '';
    return a === b;
}

function formatOrdinal(n) {
    const num = parseInt(n, 10);
    if (isNaN(num) || num <= 0) return '';
    const j = num % 10, k = num % 100;
    if (j === 1 && k !== 11) return num + 'st';
    if (j === 2 && k !== 12) return num + 'nd';
    if (j === 3 && k !== 13) return num + 'rd';
    return num + 'th';
}

function loadCachedHubData() {
    if (!instId || !cacheKey) return false;
    try {
        const raw = localStorage.getItem(cacheKey);
        if (!raw) return false;
        const cache = JSON.parse(raw);
        if (cache.eventConfig) eventConfig = cache.eventConfig;
        if (cache.instituteDetails) instituteDetails = cache.instituteDetails;
        if (cache.dashboardData) dashboardData = cache.dashboardData;
        if (cache.leaderboardData) leaderboardData = cache.leaderboardData;
        if (cache.categoryPerformanceData) categoryPerformanceData = cache.categoryPerformanceData;
        if (cache.publishedResultsList) publishedResultsList = cache.publishedResultsList;

        updateHeader();
        populateCategorySelect();
        populateGenderSelect();
        populateProgramSelect();
        updateSummaryStats();
        renderTeamChampionship();
        renderCategoryStandings();
        return true;
    } catch (_) {
        return false;
    }
}

function saveHubDataCache() {
    if (!instId || !cacheKey) return;
    try {
        localStorage.setItem(cacheKey, JSON.stringify({
            eventConfig,
            instituteDetails,
            dashboardData,
            leaderboardData,
            categoryPerformanceData,
            publishedResultsList,
            lastUpdated: Date.now()
        }));
    } catch (_) { }
}

function updateHeader() {
    const displayEventName = eventConfig?.eventName || instituteDetails?.name || "Official Results";
    const displayMadrasaName = eventConfig?.madrasaName || instituteDetails?.name || "Festival Portal";
    const displayEventTagline = eventConfig?.eventTagline || "";
    const displayEventLocation = eventConfig?.eventLocation || eventConfig?.madrasaLocation || eventConfig?.location || "";
    const displayEventLogo = eventConfig?.eventLogo || null;

    document.title = `${displayEventName} — Official Results`;

    const elEventName = document.getElementById('hubEventName');
    const elTagline = document.getElementById('hubEventTagline');
    const elMadrasaName = document.getElementById('hubMadrasaName');
    const elLocation = document.getElementById('hubEventLocation');
    const logoImg = document.getElementById('hubLogoImg');

    if (elEventName) elEventName.textContent = displayEventName;
    if (elTagline) {
        if (displayEventTagline) {
            elTagline.textContent = displayEventTagline;
            elTagline.style.display = 'block';
        } else {
            elTagline.style.display = 'none';
        }
    }
    const isSameOrg = displayMadrasaName.trim().toLowerCase() === displayEventName.trim().toLowerCase();
    if (elMadrasaName) {
        if (!isSameOrg && displayMadrasaName.trim()) {
            elMadrasaName.textContent = displayMadrasaName;
            elMadrasaName.style.display = 'inline';
        } else {
            elMadrasaName.style.display = 'none';
        }
    }
    if (elLocation) {
        if (displayEventLocation) {
            elLocation.textContent = (!isSameOrg && displayMadrasaName.trim() ? '· ' : '') + displayEventLocation;
            elLocation.style.display = 'inline';
        } else {
            elLocation.style.display = 'none';
        }
    }
    if (logoImg) {
        if (displayEventLogo) {
            logoImg.src = displayEventLogo;
            logoImg.style.display = 'block';
        } else {
            logoImg.style.display = 'none';
        }
    }
}

function updateSummaryStats() {
    const totalProgCount = dashboardData?.programsCount || publishedResultsList.length || 0;
    const completedCount = dashboardData?.publicPublishedResultsCount || publishedResultsList.length || 0;
    const pendingCount = dashboardData?.publicPendingProgramsCount !== undefined
        ? dashboardData.publicPendingProgramsCount
        : Math.max(0, totalProgCount - completedCount);
    const progressPct = dashboardData?.publicOverallProgressPct !== undefined
        ? dashboardData.publicOverallProgressPct
        : (totalProgCount > 0 ? Math.round((completedCount / totalProgCount) * 100) : 0);

    const elPublished = document.getElementById('statPublishedVal');
    const elPending = document.getElementById('statPendingVal');
    const elTotal = document.getElementById('statTotalVal');
    const elProgress = document.getElementById('statProgressVal');

    if (elPublished) elPublished.textContent = completedCount;
    if (elPending) elPending.textContent = pendingCount;
    if (elTotal) elTotal.textContent = totalProgCount;
    if (elProgress) elProgress.textContent = `${progressPct}%`;
}

function renderNotices() {
    const section = document.getElementById('secNotices');
    const container = document.getElementById('hubNoticesList');
    if (!section || !container) return;

    if (!publishedNoticesList || publishedNoticesList.length === 0) {
        section.style.display = 'none';
        return;
    }

    section.style.display = 'block';
    container.innerHTML = publishedNoticesList.map(n => {
        const metaParts = [
            n.pinned ? 'Pinned' : '',
            n.category || 'General',
            n.dateLabel || ''
        ].filter(Boolean).map(escapeHTML).join(' · ');

        return `
            <article class="notice-item">
                <div class="notice-item-head">
                    <div class="notice-item-title">${escapeHTML(n.title || 'Notice')}</div>
                    <div class="notice-item-meta">${metaParts}</div>
                </div>
                <div class="notice-item-body">${escapeHTML(n.body || '')}</div>
            </article>
        `;
    }).join('');
}

function populateCategorySelect() {
    const select = document.getElementById('hubCategorySelect');
    if (!select) return;
    const catSet = new Set();
    if (categoryPerformanceData && categoryPerformanceData.length > 0) {
        categoryPerformanceData.forEach(c => {
            if (c.categoryName) catSet.add(normalizeCategoryName(c.categoryName));
        });
    }
    publishedResultsList.forEach(r => {
        if (r.categoryName) catSet.add(normalizeCategoryName(r.categoryName));
    });
    categoriesList = Array.from(catSet).sort();
    select.innerHTML = '<option value="">All Categories</option>' +
        categoriesList.map(cat => `<option value="${escapeHTML(cat)}" ${selectedCategory === cat ? 'selected' : ''}>${escapeHTML(cat)}</option>`).join('');
}

function normalizeGender(g) {
    if (!g) return "Mixed";
    const tg = String(g).trim().toLowerCase();
    if (tg === 'boys' || tg === 'boy' || tg === 'male') return "Boys";
    if (tg === 'girls' || tg === 'girl' || tg === 'female') return "Girls";
    return "Mixed";
}

function populateGenderSelect() {
    const select = document.getElementById('hubGenderSelect');
    if (!select) return;
    if (!selectedCategory) {
        select.innerHTML = '<option value="">All Genders</option>';
        return;
    }
    const genderSet = new Set();
    publishedResultsList.forEach(r => {
        if (isSameCategory(r.categoryName, selectedCategory)) {
            genderSet.add(normalizeGender(r.genderCategory));
        }
    });
    const genderList = Array.from(genderSet).sort();
    select.innerHTML = '<option value="">All Genders</option>' +
        genderList.map(g => `<option value="${escapeHTML(g)}" ${selectedGender === g ? 'selected' : ''}>${escapeHTML(g)}</option>`).join('');
}

function populateProgramSelect() {
    const select = document.getElementById('hubProgramSelect');
    if (!select) return;
    let filtered = publishedResultsList;
    if (selectedCategory) filtered = filtered.filter(r => isSameCategory(r.categoryName, selectedCategory));
    if (selectedGender) filtered = filtered.filter(r => normalizeGender(r.genderCategory) === selectedGender);
    select.innerHTML = '<option value="">All Programs</option>' +
        filtered.map(r => {
            const progNum = r.programCode || r.programNumber ? `#${r.programCode || r.programNumber} - ` : '';
            return `<option value="${escapeHTML(r.id)}" ${selectedProgramId === r.id ? 'selected' : ''}>${escapeHTML(progNum)}${escapeHTML(r.programName || 'Program')} (${escapeHTML(r.categoryName || '')})</option>`;
        }).join('');
}

function renderProgramResultCard() {
    const container = document.getElementById('hubProgramResultContent');
    const section = document.getElementById('hubProgramResultSection');
    if (!container || !section) return;

    if (!selectedProgramId) {
        section.style.display = 'none';
        return;
    }

    const result = publishedResultsList.find(r => r.id === selectedProgramId);
    if (!result) {
        section.style.display = 'none';
        return;
    }

    section.style.display = 'block';
    const progName = result.programName || 'Program Result';
    const catName = result.categoryName || 'General';
    const progCode = result.programCode || result.programNumber || '';
    let stageDisplay = result.programLocation || result.location || result.stageType || result.venue || result.stage || 'Stage';
    const locLower = String(stageDisplay).trim().toLowerCase();
    if (locLower === 'off stage' || locLower === 'offstage' || locLower === 'off_stage') stageDisplay = 'Off Stage';
    else if (locLower === 'stage') stageDisplay = 'Stage';

    const pubTime = result.publishedAt?.seconds
        ? new Date(result.publishedAt.seconds * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : '';

    let winnersList = result.winners || result.positions || [];
    if ((!winnersList || winnersList.length === 0) && (result.first || result['1st'] || result.second || result['2nd'] || result.third || result['3rd'])) {
        winnersList = [];
        if (result.first || result['1st']) winnersList.push({ position: 1, ...(result.first || result['1st']) });
        if (result.second || result['2nd']) winnersList.push({ position: 2, ...(result.second || result['2nd']) });
        if (result.third || result['3rd']) winnersList.push({ position: 3, ...(result.third || result['3rd']) });
    }

    const getMark = (w) => parseFloat(w.finalMark || w.finalMarks || w.totalMarks || w.marks || w.totalPoints) || 0;
    const hasMarks = winnersList.some(w => getMark(w) > 0);
    if (hasMarks) {
        winnersList = [...winnersList].sort((a, b) => getMark(b) - getMark(a));
        let currentRank = 0;
        let prevScore = null;
        for (const w of winnersList) {
            const score = getMark(w);
            if (prevScore === null || score !== prevScore) {
                currentRank++;
                prevScore = score;
            }
            w.dynamicRank = currentRank;
        }
    } else {
        winnersList = [...winnersList].sort((a, b) => (parseInt(a.position || a.rank || 99, 10) - parseInt(b.position || b.rank || 99, 10)));
    }

    const winnersHTML = winnersList.length === 0
        ? `<div class="empty-state-box">Results published. Winner details unavailable.</div>`
        : winnersList.map((w, idx) => {
            const posNum = w.dynamicRank !== undefined
                ? w.dynamicRank
                : (parseInt(w.position !== undefined ? w.position : (w.rank !== undefined ? w.rank : idx + 1), 10) || idx + 1);
            const ordText = formatOrdinal(posNum);
            let rankBadgeClass = 'rank-other';
            if (posNum === 1) rankBadgeClass = 'rank-1st';
            else if (posNum === 2) rankBadgeClass = 'rank-2nd';
            else if (posNum === 3) rankBadgeClass = 'rank-3rd';

            const studentName = w.studentName || w.name || w.participantName || 'Participant';
            const cleanTeamName = String(w.teamName || w.team || '').replace(/^Team\s+/i, '').trim();
            const gradeText = w.grade || w.marks || w.totalMarks ? `${w.grade || w.marks || w.totalMarks}` : '';

            return `
                <div class="winner-sheet-row">
                    <div class="winner-rank-label ${rankBadgeClass}">${escapeHTML(ordText)}</div>
                    <div class="winner-info-wrap">
                        <div class="winner-student-name">${escapeHTML(studentName)}</div>
                        ${cleanTeamName ? `<div class="winner-team-name">${escapeHTML(cleanTeamName)}</div>` : ''}
                    </div>
                    ${gradeText ? `<div class="winner-grade-text">${escapeHTML(gradeText)}</div>` : ''}
                </div>
            `;
        }).join('');

    container.innerHTML = `
        <div class="result-meta-top">
            <div style="display:flex;align-items:center;gap:0.5rem;">
                ${progCode ? `<span class="prog-code-text">#${escapeHTML(progCode)}</span>` : ''}
                <span class="prog-cat-subtext">${escapeHTML(catName)} · ${escapeHTML(stageDisplay)}</span>
            </div>
            <div style="text-align:right;font-size:0.74rem;font-weight:700;color:var(--primary);">
                Published${pubTime ? ` · ${escapeHTML(pubTime)}` : ''}
            </div>
        </div>
        <h2 class="result-prog-title">${escapeHTML(progName)}</h2>
        <div class="winners-sheet-list">${winnersHTML}</div>
    `;
}

function renderTeamChampionship() {
    const tbody = document.getElementById('hubTeamChampionshipBody');
    if (!tbody) return;
    if (!leaderboardData || leaderboardData.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" class="empty-state-box">No overall team standings calculated yet.</td></tr>`;
        return;
    }

    const maxPoints = Math.max(...leaderboardData.map(t => t.points || 0), 1);
    tbody.innerHTML = leaderboardData.map((t, idx) => {
        const rank = idx + 1;
        const rClass = rank === 1 ? 'r1' : (rank === 2 ? 'r2' : (rank === 3 ? 'r3' : ''));
        const points = t.points || 0;
        const pct = Math.min(Math.round((points / maxPoints) * 100), 100);
        return `
            <tr>
                <td class="rank-num-cell ${rClass}">${rank}</td>
                <td class="team-name-cell">${escapeHTML(t.name)}</td>
                <td class="points-cell">${points}</td>
                <td><div class="track-bar"><div class="fill-bar" style="width:${pct}%;"></div></div></td>
            </tr>
        `;
    }).join('');
}

function renderCategoryStandings() {
    const container = document.getElementById('hubCategoryAccordionContent');
    if (!container) return;
    const mergedData = mergeCategoryPerformanceData(categoryPerformanceData);
    if (!mergedData || mergedData.length === 0) {
        container.innerHTML = `<div class="empty-state-box">No category standings available yet.</div>`;
        return;
    }

    container.innerHTML = mergedData.map((cat, catIdx) => {
        const teams = cat.teams || [];
        if (teams.length === 0) return '';
        const catMaxPts = Math.max(...teams.map(t => t.points || 0), 1);

        const teamsRows = teams.map((t, idx) => {
            const rank = idx + 1;
            const rClass = rank === 1 ? 'r1' : (rank === 2 ? 'r2' : (rank === 3 ? 'r3' : ''));
            const pts = t.points || 0;
            const pct = Math.min(Math.round((pts / catMaxPts) * 100), 100);
            return `
                <tr>
                    <td class="rank-num-cell ${rClass}">${rank}</td>
                    <td class="team-name-cell">${escapeHTML(t.name)}</td>
                    <td class="points-cell">${pts}</td>
                    <td><div class="track-bar"><div class="fill-bar" style="width:${pct}%;"></div></div></td>
                </tr>
            `;
        }).join('');

        return `
            <div class="cat-accordion-card ${catIdx === 0 ? 'open' : ''}">
                <div class="cat-accordion-header">
                    <div class="cat-title-left">
                        <div class="cat-accent-bar"></div>
                        <span class="cat-name-text">${escapeHTML(cat.categoryName)}</span>
                    </div>
                    <div class="cat-right-wrap">
                        <span class="cat-teams-count">${teams.length} Teams</span>
                        <svg class="cat-chevron" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2.5" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" /></svg>
                    </div>
                </div>
                <div class="cat-accordion-body">
                    <table class="championship-table">
                        <thead><tr><th>Rank</th><th>Team</th><th>Points</th><th>Progress</th></tr></thead>
                        <tbody>${teamsRows}</tbody>
                    </table>
                </div>
            </div>
        `;
    }).join('');

    container.querySelectorAll('.cat-accordion-card').forEach(card => {
        const header = card.querySelector('.cat-accordion-header');
        if (header) header.addEventListener('click', () => card.classList.toggle('open'));
    });
}

function initBottomNav() {
    const btns = ['navHome', 'navPrograms', 'navResults', 'navTeams', 'navAbout'].map(id => document.getElementById(id));
    const setActive = (target) => {
        btns.forEach(b => b && b.classList.remove('active'));
        if (target) target.classList.add('active');
    };
    if (btns[0]) btns[0].addEventListener('click', () => { setActive(btns[0]); window.scrollTo({ top: 0, behavior: 'smooth' }); });
    if (btns[1]) btns[1].addEventListener('click', () => { setActive(btns[1]); document.getElementById('secSearch')?.scrollIntoView({ behavior: 'smooth' }); });
    if (btns[2]) btns[2].addEventListener('click', () => {
        setActive(btns[2]);
        const resSec = document.getElementById('hubProgramResultSection');
        (resSec && resSec.style.display !== 'none' ? resSec : document.getElementById('secSearch'))?.scrollIntoView({ behavior: 'smooth' });
    });
    if (btns[3]) btns[3].addEventListener('click', () => { setActive(btns[3]); document.getElementById('secTeamChampionship')?.scrollIntoView({ behavior: 'smooth' }); });
    if (btns[4]) btns[4].addEventListener('click', () => {
        setActive(btns[4]);
        document.getElementById('secNotices')?.scrollIntoView({ behavior: 'smooth' });
    });
}

function handleDataError(err, context) {
    console.warn(`${context} error notice:`, err);
    const tbody = document.getElementById('hubTeamChampionshipBody');
    if (tbody && (!leaderboardData || leaderboardData.length === 0)) {
        tbody.innerHTML = `<tr><td colspan="4" class="empty-state-box">Unable to load results right now.</td></tr>`;
    }
    const catContainer = document.getElementById('hubCategoryAccordionContent');
    if (catContainer && (!categoryPerformanceData || categoryPerformanceData.length === 0)) {
        catContainer.innerHTML = `<div class="empty-state-box">Unable to load category standings right now.</div>`;
    }
}

async function initPublicResultsHub() {
    const resolved = await resolveTargetInstituteId();
    if (!resolved.found || !resolved.instituteId) {
        const mainEl = document.getElementById('hubMainContent');
        const notFoundEl = document.getElementById('hubNotFoundCard');
        if (mainEl) mainEl.style.display = 'none';
        if (notFoundEl) notFoundEl.style.display = 'block';
        return;
    }

    instId = resolved.instituteId;
    cacheKey = `hub_cache_${instId}`;
    try {
        localStorage.setItem('currentInstituteId', instId);
        localStorage.setItem('melad_institute_id', instId);
    } catch (_) { }

    const liveLink = document.getElementById('hubLiveDisplayLink');
    if (liveLink) liveLink.href = `/pages/live-display.html?id=${encodeURIComponent(instId)}`;

    loadCachedHubData();

    getDoc(doc(db, "institutes", instId)).then(instSnap => {
        if (instSnap.exists()) {
            instituteDetails = { id: instSnap.id, ...instSnap.data() };
            updateHeader();
            saveHubDataCache();
        }
    }).catch(() => { });

    onSnapshot(doc(db, "institutes", instId, "metadata", "eventConfig"), snap => {
        if (snap.exists()) {
            eventConfig = snap.data();
            updateHeader();
            saveHubDataCache();
        }
    }, () => { });

    onSnapshot(doc(db, "institutes", instId, "metadata", "dashboard"), snap => {
        if (snap.exists()) {
            const data = snap.data();
            dashboardData = data;
            leaderboardData = data.publicLeaderboard || [];
            categoryPerformanceData = data.publicCategoryPerformance || [];
        } else {
            dashboardData = null;
            leaderboardData = [];
            categoryPerformanceData = [];
        }
        updateSummaryStats();
        renderTeamChampionship();
        renderCategoryStandings();
        saveHubDataCache();
    }, err => handleDataError(err, "Dashboard metadata"));

    try {
        const pubQuery = query(collection(db, "institutes", instId, "results"), where("status", "==", "published"));
        onSnapshot(pubQuery, (querySnap) => {
            publishedResultsList = querySnap.docs.map(d => ({ id: d.id, ...d.data() }))
                .filter(r => r.publicReleased === true && r.publicDisabled !== true);
            publishedResultsList.sort((a, b) => (b.publishedAt?.seconds || 0) - (a.publishedAt?.seconds || 0));

            populateCategorySelect();
            populateGenderSelect();
            populateProgramSelect();
            updateSummaryStats();
            if (selectedProgramId) renderProgramResultCard();
            saveHubDataCache();
        }, err => handleDataError(err, "Published results snapshot"));
    } catch (e) {
        handleDataError(e, "Published results init");
    }

    try {
        const noticesQuery = query(collection(db, "institutes", instId, "announcements"), where("published", "==", true));
        onSnapshot(noticesQuery, (snap) => {
            publishedNoticesList = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            publishedNoticesList.sort((a, b) => {
                if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
                return (b.updatedAt?.seconds || b.createdAt?.seconds || 0) - (a.updatedAt?.seconds || a.createdAt?.seconds || 0);
            });
            renderNotices();
        }, () => { });
    } catch (_) { }

    const catSelect = document.getElementById('hubCategorySelect');
    const genderSelect = document.getElementById('hubGenderSelect');
    const progSelect = document.getElementById('hubProgramSelect');

    if (catSelect) {
        catSelect.addEventListener('change', (e) => {
            selectedCategory = e.target.value;
            selectedGender = '';
            selectedProgramId = '';
            if (genderSelect) genderSelect.value = '';
            if (progSelect) progSelect.value = '';
            populateGenderSelect();
            populateProgramSelect();
            renderProgramResultCard();
        });
    }
    if (genderSelect) {
        genderSelect.addEventListener('change', (e) => {
            selectedGender = e.target.value;
            selectedProgramId = '';
            if (progSelect) progSelect.value = '';
            populateProgramSelect();
            renderProgramResultCard();
        });
    }
    if (progSelect) {
        progSelect.addEventListener('change', (e) => {
            selectedProgramId = e.target.value;
            renderProgramResultCard();
        });
    }

    initBottomNav();
}

document.addEventListener('DOMContentLoaded', () => {
    initPublicResultsHub();
});
