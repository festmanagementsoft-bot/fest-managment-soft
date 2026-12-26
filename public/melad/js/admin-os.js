/**
 * Admin OS — Per-Device Workspace Shell & 10× Teacher Speed Layer
 * Adds:
 * - 4 switchable desktop layouts (Split · Tabs · Focus · Dual)
 * - Pinned Favorites & Recent History strip with 1–9 instant keys
 * - Smart Next Unscored queue jump (zero file uploads)
 * - Floating Focus Dock & Dual Quick-Action Rail
 * - Keyboard shortcuts guide inside Slide-Over Inspector / Bottom Sheet
 */

import { escapeHTML, findNextPendingItem } from './core-utils.js';
import { uiIcon } from './icon-registry.js';
import {
    runWithViewTransition,
    showActionToast,
    getRecentItems,
    recordRecentItem,
    getFavoriteItems,
    toggleFavoriteItem,
    openInspector,
    getCachedSnapshot
} from './speed-engine.js';

const WS_MODE_KEY = 'geo_ws_mode';
const VALID_MODES = ['split', 'tabs', 'focus', 'dual'];

const VIEW_LABELS = {
    dashboard: 'Dashboard',
    announcements: 'Notices',
    teams: 'Teams',
    students: 'Students',
    'add-student': 'Register',
    programs: 'Programs',
    judges: 'Judges',
    'mark-entry': 'Marks',
    results: 'Results',
    'top-scorers': 'Top Scorers',
    schedule: 'Schedule',
    'qr-checkin': 'QR Check-In',
    exports: 'Exports',
    finance: 'Finance',
    'audit-backup': 'Audit',
    settings: 'Settings'
};

const ICON_STAR = uiIcon('star', { size: 15, frame: false });
const ICON_STAR_FILLED = uiIcon('star', { size: 15, frame: true });
const ICON_QUEUE = uiIcon('arrowRight', { size: 15, frame: false });
const ICON_KEYS = uiIcon('keyboard', { size: 15, frame: false });

function getActiveView() {
    const hash = (window.location.hash || '').replace(/^#/, '').trim();
    if (hash && VIEW_LABELS[hash]) return hash;
    const activeLink = document.querySelector('.sidebar .nav-item.active[data-view]');
    return activeLink?.getAttribute('data-view') || 'dashboard';
}

function getWorkspaceMode() {
    try {
        const stored = localStorage.getItem(WS_MODE_KEY);
        if (stored && VALID_MODES.includes(stored)) return stored;
    } catch (_) { }
    return 'split';
}

function applyWorkspaceMode(mode, { animate = false } = {}) {
    const next = VALID_MODES.includes(mode) ? mode : 'split';
    const commit = () => {
        VALID_MODES.forEach(m => document.body.classList.remove(`geo-ws-${m}`));
        document.body.classList.add(`geo-ws-${next}`);
        try { localStorage.setItem(WS_MODE_KEY, next); } catch (_) { }

        document.querySelectorAll('[data-ws-mode]').forEach(btn => {
            const isActive = btn.getAttribute('data-ws-mode') === next;
            btn.classList.toggle('active', isActive);
            btn.setAttribute('aria-pressed', String(isActive));
        });

        const tabBar = document.getElementById('workspaceTabBar');
        if (tabBar) {
            tabBar.style.display = next === 'focus' ? 'none' : '';
        }
    };
    if (animate) runWithViewTransition(commit);
    else commit();
}

function jumpToView(viewKey) {
    if (!viewKey) return;
    const link = document.querySelector(`.sidebar .nav-item[data-view="${CSS.escape(viewKey)}"]`)
        || document.querySelector(`.bottom-nav-item[data-view="${CSS.escape(viewKey)}"]`);
    if (link) {
        link.click();
    } else {
        window.location.hash = viewKey;
    }
    recordRecentItem({ id: viewKey, label: VIEW_LABELS[viewKey] || viewKey, section: viewKey });
    refreshQuickChips();
}

function jumpToNextUnscored() {
    const instId = window.currentInstituteId || '';
    const cachedPrograms = instId ? (getCachedSnapshot(`programs_${instId}`) || []) : [];
    const nextProgram = findNextPendingItem(
        Array.isArray(cachedPrograms) ? cachedPrograms : [],
        null,
        item => Boolean(item?.hasResults || item?.published || item?.status === 'published' || item?.scored === true)
    );
    jumpToView('mark-entry');
    if (nextProgram && (nextProgram.name || nextProgram.title)) {
        showActionToast(`Next unscored: ${nextProgram.name || nextProgram.title}`, { durationMs: 3200 });
    } else {
        showActionToast('Opened Mark Entry — pick the next pending program', { durationMs: 2600 });
    }
}

function openShortcutsInspector() {
    const bodyHTML = `
        <div style="display:flex;flex-direction:column;gap:0.9rem;">
            <p style="margin:0;font-size:0.86rem;color:var(--geo-ink-muted);line-height:1.5;">
                Built for fast keyboard control inside the browser—jump between views, score faster, and switch layouts without touching your mouse.
            </p>
            <div style="display:flex;flex-direction:column;gap:0.45rem;">
                ${[
                    ['Ctrl + K', 'Open instant Quick Jump palette'],
                    ['1 – 9', 'Jump to pinned favorite or recent view'],
                    ['Alt + 1', 'Split Master-Detail workspace'],
                    ['Alt + 2', 'Multi-Tab workspace bar'],
                    ['Alt + 3', 'Focus Canvas with floating dock'],
                    ['Alt + 4', 'Dual-Panel with quick-action rail'],
                    ['?', 'Open this shortcuts sheet'],
                    ['Esc', 'Close active drawer or dialog']
                ].map(([key, desc]) => `
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:0.55rem 0.7rem;border:1px solid var(--geo-border);border-radius:10px;background:var(--geo-surface-alt);">
                        <span style="font-size:0.84rem;color:var(--geo-ink);">${escapeHTML(desc)}</span>
                        <kbd class="geo-kbd">${escapeHTML(key)}</kbd>
                    </div>
                `).join('')}
            </div>
        </div>
    `;
    openInspector({ title: 'Keyboard Shortcuts', bodyHTML });
}

function getCombinedQuickList() {
    const favs = getFavoriteItems();
    const favIds = new Set(favs.map(f => f.id));
    const recents = getRecentItems().filter(r => !favIds.has(r.id));
    return [
        ...favs.map(f => ({ ...f, isFav: true })),
        ...recents.map(r => ({ ...r, isFav: false }))
    ].slice(0, 6);
}

function refreshQuickChips() {
    const strip = document.getElementById('geoQuickStrip');
    const railFavs = document.getElementById('geoDualQuickList');
    const favBtn = document.getElementById('geoFavToggleBtn');
    const active = getActiveView();
    const favs = getFavoriteItems();
    const isFav = favs.some(f => f.id === active);

    if (favBtn) {
        favBtn.classList.toggle('active', isFav);
        favBtn.innerHTML = `${isFav ? ICON_STAR_FILLED : ICON_STAR}<span>${isFav ? 'Pinned' : 'Pin'}</span>`;
        favBtn.setAttribute('aria-pressed', String(isFav));
    }

    document.querySelectorAll('.topbar-dock-pill[data-dock-view]').forEach(pill => {
        pill.classList.toggle('active', pill.getAttribute('data-dock-view') === active);
    });

    const combined = getCombinedQuickList();
    if (strip) {
        strip.textContent = '';
        combined.forEach((item, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `geo-chip-btn${item.id === active ? ' active' : ''}`;
            btn.title = `${item.isFav ? 'Pinned' : 'Recent'} (${idx + 1})`;
            btn.innerHTML = `${item.isFav ? ICON_STAR_FILLED : ''}<span class="tabular-nums" style="opacity:0.55;font-family:var(--geo-font-mono);font-size:0.7rem;">${idx + 1}</span><span>${escapeHTML(item.label)}</span>`;
            btn.addEventListener('click', () => jumpToView(item.id));
            strip.appendChild(btn);
        });
    }

    if (railFavs) {
        railFavs.textContent = '';
        if (combined.length === 0) {
            railFavs.innerHTML = '<div style="font-size:0.8rem;color:var(--geo-ink-muted);padding:0.25rem 0;">Pin any view for one-tap access.</div>';
        } else {
            combined.forEach((item, idx) => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = `geo-chip-btn${item.id === active ? ' active' : ''}`;
                btn.style.width = '100%';
                btn.style.justifyContent = 'space-between';
                btn.innerHTML = `<span>${escapeHTML(item.label)}</span><kbd class="geo-kbd">${idx + 1}</kbd>`;
                btn.addEventListener('click', () => jumpToView(item.id));
                railFavs.appendChild(btn);
            });
        }
    }
}

function injectAdminSpeedChrome() {
    if (document.body.classList.contains('standalone-mode')) return;
    const topbar = document.querySelector('.main-content .topbar');
    if (!topbar || document.getElementById('geoSpeedBar')) return;

    const speedBar = document.createElement('div');
    speedBar.id = 'geoSpeedBar';
    speedBar.className = 'geo-speed-bar';
    speedBar.setAttribute('aria-label', 'Workspace speed controls');
    speedBar.innerHTML = `
        <div class="geo-speed-group">
            <div class="geo-mode-switcher" role="group" aria-label="Desktop workspace mode">
                <button type="button" class="geo-mode-btn" data-ws-mode="split" title="Split Master-Detail (Alt+1)">Split</button>
                <button type="button" class="geo-mode-btn" data-ws-mode="tabs" title="Multi-Tab Workspace (Alt+2)">Tabs</button>
                <button type="button" class="geo-mode-btn" data-ws-mode="focus" title="Focus Canvas with Floating Dock (Alt+3)">Focus</button>
                <button type="button" class="geo-mode-btn" data-ws-mode="dual" title="Dual Panel with Quick Rail (Alt+4)">Dual</button>
            </div>
            <button type="button" class="geo-chip-btn" id="geoFavToggleBtn" title="Pin current view">${ICON_STAR}<span>Pin</span></button>
            <div class="geo-speed-group" id="geoQuickStrip"></div>
        </div>
        <div class="geo-speed-group">
            <button type="button" class="geo-chip-btn" id="geoNextQueueBtn" title="Jump to next unscored program">${ICON_QUEUE}<span>Next Unscored</span></button>
            <button type="button" class="geo-chip-btn" id="geoShortcutsBtn" title="Keyboard shortcuts (?)">${ICON_KEYS}<span>Keys</span></button>
        </div>
    `;
    topbar.insertAdjacentElement('afterend', speedBar);
    window.uiEngine?.syncTopSwipeHandle?.();

    const dock = document.createElement('nav');
    dock.className = 'geo-floating-dock';
    dock.setAttribute('aria-label', 'Focus mode quick dock');
    dock.innerHTML = `
        <button type="button" class="geo-chip-btn" data-dock-view="dashboard">Home</button>
        <button type="button" class="geo-chip-btn" data-dock-view="students">Students</button>
        <button type="button" class="geo-chip-btn" data-dock-view="programs">Programs</button>
        <button type="button" class="geo-chip-btn" data-dock-view="mark-entry">Marks</button>
        <button type="button" class="geo-chip-btn" data-dock-view="results">Results</button>
        <button type="button" class="geo-chip-btn active" id="geoDockNextBtn">${ICON_QUEUE}<span>Next</span></button>
        <button type="button" class="geo-chip-btn" id="geoDockExitBtn">Exit Focus</button>
    `;
    document.body.appendChild(dock);

    const rail = document.createElement('aside');
    rail.className = 'geo-dual-rail';
    rail.setAttribute('aria-label', 'Quick-action sidebar');
    rail.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;">
            <span style="font-family:var(--geo-font-mono);font-size:0.7rem;letter-spacing:0.08em;text-transform:uppercase;color:var(--geo-ink-soft);font-weight:600;">Quick Rail</span>
            <button type="button" class="geo-chip-btn" id="geoDualCloseBtn" style="min-height:26px;padding:0 0.5rem;font-size:0.72rem;">Hide</button>
        </div>
        <button type="button" class="geo-chip-btn active" id="geoDualCmdBtn" style="width:100%;justify-content:space-between;">
            <span>Quick Jump</span>
            <kbd class="geo-kbd">Ctrl+K</kbd>
        </button>
        <div style="display:flex;flex-direction:column;gap:0.4rem;">
            <span style="font-family:var(--geo-font-mono);font-size:0.68rem;letter-spacing:0.06em;text-transform:uppercase;color:var(--geo-ink-soft);">Fast Actions</span>
            <button type="button" class="geo-chip-btn" data-dock-view="mark-entry" style="width:100%;justify-content:flex-start;">Enter Marks</button>
            <button type="button" class="geo-chip-btn" data-dock-view="results" style="width:100%;justify-content:flex-start;">Publish Results</button>
            <button type="button" class="geo-chip-btn" data-dock-view="announcements" style="width:100%;justify-content:flex-start;">Post Notice</button>
            <button type="button" class="geo-chip-btn" data-dock-view="exports" style="width:100%;justify-content:flex-start;">Certificates</button>
            <button type="button" class="geo-chip-btn" id="geoDualNextBtn" style="width:100%;justify-content:space-between;">
                <span>Next Unscored</span>${ICON_QUEUE}
            </button>
        </div>
        <div style="display:flex;flex-direction:column;gap:0.4rem;">
            <span style="font-family:var(--geo-font-mono);font-size:0.68rem;letter-spacing:0.06em;text-transform:uppercase;color:var(--geo-ink-soft);">Pinned &amp; Recent</span>
            <div id="geoDualQuickList" style="display:flex;flex-direction:column;gap:0.35rem;"></div>
        </div>
        <div style="margin-top:auto;padding-top:0.75rem;border-top:1px solid var(--geo-border);display:flex;flex-direction:column;gap:0.4rem;">
            <button type="button" class="geo-chip-btn" id="geoDualKeysBtn" style="width:100%;justify-content:space-between;">
                <span>Shortcuts Guide</span><kbd class="geo-kbd">?</kbd>
            </button>
        </div>
    `;
    document.body.appendChild(rail);

    speedBar.querySelectorAll('[data-ws-mode]').forEach(btn => {
        btn.addEventListener('click', () => applyWorkspaceMode(btn.getAttribute('data-ws-mode'), { animate: true }));
    });
    document.getElementById('geoFavToggleBtn')?.addEventListener('click', () => {
        const view = getActiveView();
        toggleFavoriteItem({ id: view, label: VIEW_LABELS[view] || view, section: view });
        refreshQuickChips();
        const pinned = getFavoriteItems().some(f => f.id === view);
        showActionToast(pinned ? `Pinned ${VIEW_LABELS[view] || view}` : `Unpinned ${VIEW_LABELS[view] || view}`, { durationMs: 2000 });
    });
    document.getElementById('geoNextQueueBtn')?.addEventListener('click', jumpToNextUnscored);
    document.getElementById('geoDockNextBtn')?.addEventListener('click', jumpToNextUnscored);
    document.getElementById('geoDualNextBtn')?.addEventListener('click', jumpToNextUnscored);
    document.getElementById('geoShortcutsBtn')?.addEventListener('click', openShortcutsInspector);
    document.getElementById('geoDualKeysBtn')?.addEventListener('click', openShortcutsInspector);
    document.getElementById('geoDockExitBtn')?.addEventListener('click', () => applyWorkspaceMode('split', { animate: true }));
    document.getElementById('geoDualCloseBtn')?.addEventListener('click', () => applyWorkspaceMode('split', { animate: true }));
    document.getElementById('geoDualCmdBtn')?.addEventListener('click', () => {
        document.getElementById('btnOpenCmdPalette')?.click();
    });
    document.querySelectorAll('[data-dock-view]').forEach(btn => {
        btn.addEventListener('click', () => jumpToView(btn.getAttribute('data-dock-view')));
    });

    // Track navigation changes to keep Recents fresh automatically
    document.querySelectorAll('.sidebar .nav-item[data-view], .bottom-nav-item[data-view], .drawer-item[data-view]').forEach(link => {
        link.addEventListener('click', () => {
            const v = link.getAttribute('data-view');
            if (v) {
                recordRecentItem({ id: v, label: VIEW_LABELS[v] || v, section: v });
                setTimeout(refreshQuickChips, 60);
            }
        });
    });

    window.addEventListener('hashchange', () => {
        const v = getActiveView();
        recordRecentItem({ id: v, label: VIEW_LABELS[v] || v, section: v });
        refreshQuickChips();
    });

    document.addEventListener('keydown', (e) => {
        const tag = (e.target?.tagName || '').toLowerCase();
        const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable;
        if (typing) return;

        if (e.altKey && !e.ctrlKey && !e.metaKey) {
            if (e.key === '1') { e.preventDefault(); applyWorkspaceMode('split', { animate: true }); }
            else if (e.key === '2') { e.preventDefault(); applyWorkspaceMode('tabs', { animate: true }); }
            else if (e.key === '3') { e.preventDefault(); applyWorkspaceMode('focus', { animate: true }); }
            else if (e.key === '4') { e.preventDefault(); applyWorkspaceMode('dual', { animate: true }); }
            return;
        }

        if (!e.ctrlKey && !e.metaKey && !e.altKey) {
            if (e.key === '?') {
                e.preventDefault();
                openShortcutsInspector();
                return;
            }
            if (/^[1-9]$/.test(e.key)) {
                const idx = Number(e.key) - 1;
                const list = getCombinedQuickList();
                if (list[idx]) {
                    e.preventDefault();
                    jumpToView(list[idx].id);
                }
            }
        }
    });

    applyWorkspaceMode(getWorkspaceMode(), { animate: false });
    const initial = getActiveView();
    recordRecentItem({ id: initial, label: VIEW_LABELS[initial] || initial, section: initial });
    refreshQuickChips();
}

function initAdminOS() {
    injectAdminSpeedChrome();
    window.adminOS = {
        setMode: (mode) => applyWorkspaceMode(mode, { animate: true }),
        nextUnscored: jumpToNextUnscored,
        openShortcuts: openShortcutsInspector,
        refreshQuickChips
    };
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAdminOS);
} else {
    initAdminOS();
}
