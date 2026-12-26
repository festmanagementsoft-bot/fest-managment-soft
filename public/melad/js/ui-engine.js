/**
 * Focused Optical UI Engine — One UI Next × iOS Next
 * Features:
 * 1. Dual-layer theme tokens (Super Admin defaults + local Quick Panel overrides)
 * 2. Scroll-reactive floating capsule header observer (passive + rAF)
 * 3. Fine-pointer specular edge sheen (desktop only, compositor-only)
 * 4. Modular Quick Panel overlay (Light/Dark/System, Blur, Accent, Orbs, Motion)
 * 5. One UI bottom-zone thumb bar on mobile pages without a bottom nav
 */

import {
    UI_ACCENT_PRESETS,
    DEFAULT_UI_ENGINE,
    resolveUiEngineConfig,
    mergeUiEngineOverrides,
    evaluateVerticalTopSwipe,
    mapWheelToHorizontalDelta,
    escapeHTML
} from './core-utils.js?v=4';
import { uiIcon, hydrateUiIcons } from './icon-registry.js';

const DEFAULTS_KEY = 'ui_engine_defaults_v1';
const OVERRIDES_KEY = 'ui_engine_overrides_v1';
const MOTION_KEY = 'ui_engine_motion_v1';

const ICON_SLIDERS = uiIcon('sliders', { size: 17, frame: false });
const ICON_SEARCH = uiIcon('search', { size: 16, frame: false });

function readJson(key) {
    try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : null;
    } catch (_) { return null; }
}

function writeJson(key, val) {
    try {
        if (val === null) localStorage.removeItem(key);
        else localStorage.setItem(key, JSON.stringify(val));
    } catch (_) { }
}

export function getPlatformDefaults() {
    const direct = readJson(DEFAULTS_KEY);
    if (direct) return resolveUiEngineConfig(direct);
    const swrHome = readJson('geo_swr_v1_platform_home');
    if (swrHome && swrHome.data) return resolveUiEngineConfig(swrHome.data);
    return { ...DEFAULT_UI_ENGINE };
}

export function getLocalOverrides() {
    return readJson(OVERRIDES_KEY) || {};
}

export function getMotionMode() {
    try {
        const v = localStorage.getItem(MOTION_KEY);
        if (v === 'calm' || v === 'spring') return v;
    } catch (_) { }
    return 'spring';
}

export function getEffectiveEngineState() {
    const defaults = getPlatformDefaults();
    const overrides = getLocalOverrides();
    const merged = mergeUiEngineOverrides(defaults, overrides);
    return {
        ...merged,
        motionMode: getMotionMode(),
        hasOverrides: Object.keys(overrides).length > 0
    };
}

const SWATCH_HEX = {
    light: { emerald: '#059669', teal: '#0D9488', cobalt: '#2563EB', slate: '#334155' },
    dark: { emerald: '#10B981', teal: '#2DD4BF', cobalt: '#60A5FA', slate: '#CBD5E1' }
};
const CANVAS_HEX = {
    light: { emerald: '#F8FAF9', teal: '#F4FAFA', cobalt: '#F5F8FD', slate: '#F8FAFC' },
    dark: { emerald: '#060A08', teal: '#050B0C', cobalt: '#050914', slate: '#07090D' }
};

export function applyUiEngineTokens(state = getEffectiveEngineState()) {
    const root = document.documentElement;
    if (!root) return state;
    root.style.setProperty('--ui-glass-blur', `${state.glassBlurPx}px`);
    root.setAttribute('data-ui-accent', state.accentPreset);
    root.setAttribute('data-ui-specular', state.specularLevel);
    root.setAttribute('data-ui-orbs', state.ambientOrbs ? 'on' : 'off');
    root.setAttribute('data-ui-motion', state.motionMode || getMotionMode());
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
        const isDark = root.classList.contains('dark');
        const map = isDark ? CANVAS_HEX.dark : CANVAS_HEX.light;
        metaTheme.setAttribute('content', map[state.accentPreset] || map.emerald);
    }
    syncQuickPanelUI(state);
    return state;
}

export function setPlatformUiDefaults(rawDefaults) {
    const resolved = resolveUiEngineConfig(rawDefaults);
    writeJson(DEFAULTS_KEY, resolved);
    return applyUiEngineTokens(getEffectiveEngineState());
}

export function setLocalUiOverride(patch = {}) {
    const next = { ...getLocalOverrides(), ...patch };
    writeJson(OVERRIDES_KEY, next);
    return applyUiEngineTokens(getEffectiveEngineState());
}

export function setMotionMode(mode) {
    const safe = mode === 'calm' ? 'calm' : 'spring';
    try { localStorage.setItem(MOTION_KEY, safe); } catch (_) { }
    return applyUiEngineTokens(getEffectiveEngineState());
}

export function resetLocalUiOverrides() {
    writeJson(OVERRIDES_KEY, null);
    try { localStorage.removeItem(MOTION_KEY); } catch (_) { }
    return applyUiEngineTokens(getEffectiveEngineState());
}

/* ── Scroll-Reactive Floating Capsule Observer ── */
function initScrollCapsule() {
    if (window.__uiScrollBound) return;
    window.__uiScrollBound = true;
    let ticking = false;
    const update = () => {
        ticking = false;
        const scrolled = (window.scrollY || document.documentElement.scrollTop || 0) > 20;
        document.documentElement.setAttribute('data-ui-scrolled', scrolled ? '1' : '0');
    };
    window.addEventListener('scroll', () => {
        if (!ticking) {
            ticking = true;
            requestAnimationFrame(update);
        }
    }, { passive: true });
    update();
}

/* ── Fine-Pointer Specular Sheen Tracker (Desktop Only) ── */
function initPointerSheen() {
    if (window.__uiSheenBound) return;
    const finePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (!finePointer) return;
    window.__uiSheenBound = true;

    let activeEl = null;
    let rafId = 0;
    let lastX = 0;
    let lastY = 0;

    document.addEventListener('pointermove', (e) => {
        if (document.documentElement.getAttribute('data-ui-motion') === 'calm') return;
        const target = e.target?.closest?.('[data-ui-sheen]');
        if (!target) {
            activeEl = null;
            return;
        }
        activeEl = target;
        lastX = e.clientX;
        lastY = e.clientY;
        if (rafId) return;
        rafId = requestAnimationFrame(() => {
            rafId = 0;
            if (!activeEl) return;
            const rect = activeEl.getBoundingClientRect();
            activeEl.style.setProperty('--px', `${Math.round(lastX - rect.left)}px`);
            activeEl.style.setProperty('--py', `${Math.round(lastY - rect.top)}px`);
        });
    }, { passive: true });
}

/* ── Modular Quick Panel Overlay ── */
function ensureQuickPanel() {
    let backdrop = document.getElementById('uiQpBackdrop');
    let panel = document.getElementById('uiQpPanel');
    if (backdrop && panel) return { backdrop, panel };

    backdrop = document.createElement('div');
    backdrop.id = 'uiQpBackdrop';
    backdrop.className = 'ui-qp-backdrop';

    const swatches = Object.values(UI_ACCENT_PRESETS).map(p => `
        <button type="button" class="ui-qp-swatch" data-qp-accent="${p.id}">
            <span class="ui-qp-dot" style="background:${p.swatch};"></span>
            <span>${escapeHTML(p.label)}</span>
        </button>
    `).join('');

    panel = document.createElement('aside');
    panel.id = 'uiQpPanel';
    panel.className = 'ui-qp-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', 'Quick display controls');
    panel.innerHTML = `
        <div class="ui-qp-head">
            <h2 class="ui-qp-title">Quick Panel</h2>
            <button type="button" class="geo-chip-btn" id="uiQpCloseBtn" style="min-height:28px;">Done</button>
        </div>
        <div class="ui-qp-section" style="margin-top:0;">
            <span class="ui-qp-label">Appearance</span>
            <div class="ui-qp-seg" role="group" aria-label="Theme mode">
                <button type="button" data-qp-theme="light">Light</button>
                <button type="button" data-qp-theme="dark">Dark</button>
                <button type="button" data-qp-theme="system">System</button>
            </div>
        </div>
        <div class="ui-qp-section">
            <span class="ui-qp-label">Glass depth</span>
            <div class="ui-qp-seg" role="group" aria-label="Glass blur depth">
                <button type="button" data-qp-blur="8">Crisp</button>
                <button type="button" data-qp-blur="16">Balanced</button>
                <button type="button" data-qp-blur="24">Deep</button>
            </div>
        </div>
        <div class="ui-qp-section">
            <span class="ui-qp-label">Accent tone</span>
            <div class="ui-qp-swatches">${swatches}</div>
        </div>
        <div class="ui-qp-section">
            <div class="ui-qp-grid">
                <button type="button" class="ui-qp-tile" id="uiQpOrbsBtn" aria-pressed="true">
                    <strong>Ambient orbs</strong>
                    <span id="uiQpOrbsState">On</span>
                </button>
                <button type="button" class="ui-qp-tile" id="uiQpMotionBtn" aria-pressed="true">
                    <strong>Spring motion</strong>
                    <span id="uiQpMotionState">Full</span>
                </button>
            </div>
        </div>
        <div class="ui-qp-foot">
            <button type="button" class="geo-chip-btn" id="uiQpResetBtn">Reset default</button>
            <div style="display:flex;gap:6px;">
                <a href="/" class="geo-chip-btn" style="text-decoration:none;">Home</a>
                <a href="/admin" class="geo-chip-btn" style="text-decoration:none;">Admin</a>
            </div>
        </div>
    `;

    document.body.appendChild(backdrop);
    document.body.appendChild(panel);

    backdrop.addEventListener('click', closeQuickPanel);
    panel.querySelector('#uiQpCloseBtn').addEventListener('click', closeQuickPanel);
    panel.querySelectorAll('[data-qp-theme]').forEach(btn => {
        btn.addEventListener('click', () => {
            window.festTheme?.setThemeMode?.(btn.getAttribute('data-qp-theme'));
            syncQuickPanelUI(getEffectiveEngineState());
        });
    });
    panel.querySelectorAll('[data-qp-blur]').forEach(btn => {
        btn.addEventListener('click', () => {
            setLocalUiOverride({ glassBlurPx: Number(btn.getAttribute('data-qp-blur')) });
        });
    });
    panel.querySelectorAll('[data-qp-accent]').forEach(btn => {
        btn.addEventListener('click', () => {
            setLocalUiOverride({ accentPreset: btn.getAttribute('data-qp-accent') });
        });
    });
    panel.querySelector('#uiQpOrbsBtn').addEventListener('click', () => {
        const cur = getEffectiveEngineState();
        setLocalUiOverride({ ambientOrbs: !cur.ambientOrbs });
    });
    panel.querySelector('#uiQpMotionBtn').addEventListener('click', () => {
        setMotionMode(getMotionMode() === 'calm' ? 'spring' : 'calm');
    });
    panel.querySelector('#uiQpResetBtn').addEventListener('click', () => {
        resetLocalUiOverrides();
        window.festTheme?.setThemeMode?.('system');
        window.geoSpeed?.showActionToast?.('Display reset to platform default', { durationMs: 2200 });
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && panel.classList.contains('open')) closeQuickPanel();
    });

    syncQuickPanelUI(getEffectiveEngineState());
    return { backdrop, panel };
}

function syncQuickPanelUI(state) {
    const panel = document.getElementById('uiQpPanel');
    if (!panel) return;
    const themePref = window.festTheme?.getStoredThemeMode?.() || 'system';
    panel.querySelectorAll('[data-qp-theme]').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-qp-theme') === themePref);
    });
    const nearestBlur = state.glassBlurPx <= 11 ? 8 : (state.glassBlurPx >= 21 ? 24 : 16);
    panel.querySelectorAll('[data-qp-blur]').forEach(btn => {
        btn.classList.toggle('active', Number(btn.getAttribute('data-qp-blur')) === nearestBlur);
    });
    const isDark = document.documentElement.classList.contains('dark');
    const dotPalette = isDark ? SWATCH_HEX.dark : SWATCH_HEX.light;
    panel.querySelectorAll('[data-qp-accent]').forEach(btn => {
        const id = btn.getAttribute('data-qp-accent');
        btn.classList.toggle('active', id === state.accentPreset);
        const dot = btn.querySelector('.ui-qp-dot');
        if (dot && dotPalette[id]) dot.style.background = dotPalette[id];
    });
    const orbsBtn = panel.querySelector('#uiQpOrbsBtn');
    const orbsText = panel.querySelector('#uiQpOrbsState');
    if (orbsBtn && orbsText) {
        orbsBtn.setAttribute('aria-pressed', String(state.ambientOrbs));
        orbsText.textContent = state.ambientOrbs ? 'On' : 'Off';
    }
    const motionBtn = panel.querySelector('#uiQpMotionBtn');
    const motionText = panel.querySelector('#uiQpMotionState');
    if (motionBtn && motionText) {
        const isSpring = state.motionMode !== 'calm';
        motionBtn.setAttribute('aria-pressed', String(isSpring));
        motionText.textContent = isSpring ? 'Full' : 'Calm';
    }
}

export function openQuickPanel() {
    const { backdrop, panel } = ensureQuickPanel();
    syncQuickPanelUI(getEffectiveEngineState());
    backdrop.classList.add('open');
    panel.classList.add('open');
}

export function closeQuickPanel() {
    document.getElementById('uiQpBackdrop')?.classList.remove('open');
    document.getElementById('uiQpPanel')?.classList.remove('open');
}

function injectQuickPanelTrigger() {
    if (document.getElementById('uiQpHeaderTrigger')) return;
    const toggle = document.querySelector('header [data-theme-toggle], nav.pr-topbar [data-theme-toggle], .auth-topbar [data-theme-toggle], .topbar [data-theme-toggle], .hub-topbar [data-theme-toggle]');
    if (!toggle || !toggle.parentElement) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'uiQpHeaderTrigger';
    btn.className = 'ui-qp-trigger';
    btn.setAttribute('aria-label', 'Open Quick Panel');
    btn.title = 'Quick Panel (display & glass controls)';
    btn.innerHTML = ICON_SLIDERS;
    btn.addEventListener('click', openQuickPanel);
    toggle.parentElement.insertBefore(btn, toggle);
}

/* ── One UI Bottom-Zone Thumb Bar (Mobile Pages Without .bottom-nav) ── */
function initOneUiThumbBar() {
    if (document.getElementById('uiThumbBar')) return;
    if (document.querySelector('.bottom-nav, .hub-bottom-nav, .mobile-bottom-nav')) return;
    if (document.body.classList.contains('standalone-mode')) return;

    const searchTarget = document.querySelector('#slugInput, #directorySearch, #searchInput, #cmdPaletteInput');
    const bar = document.createElement('nav');
    bar.id = 'uiThumbBar';
    bar.className = 'ui-thumb-bar ui-thumb-active';
    bar.setAttribute('aria-label', 'Quick thumb controls');
    const isAdminPage = window.location.pathname.startsWith('/admin');
    bar.innerHTML = `
        <button type="button" class="ui-thumb-search" id="uiThumbSearchBtn">
            ${ICON_SEARCH}
            <span>${searchTarget ? 'Jump to festival…' : 'Quick panel & search'}</span>
        </button>
        <button type="button" class="ui-thumb-btn" id="uiThumbQpBtn" aria-label="Quick Panel">${ICON_SLIDERS}</button>
        ${isAdminPage
            ? '<a href="/" class="ui-thumb-btn">Home</a>'
            : '<a href="/admin" class="ui-thumb-btn primary">Admin</a>'}
    `;
    document.body.appendChild(bar);
    document.body.classList.add('has-ui-thumb-bar');

    bar.querySelector('#uiThumbQpBtn')?.addEventListener('click', openQuickPanel);
    bar.querySelector('#uiThumbSearchBtn')?.addEventListener('click', () => {
        if (searchTarget) {
            searchTarget.scrollIntoView({ behavior: 'smooth', block: 'center' });
            setTimeout(() => searchTarget.focus(), 180);
        } else if (window.geoSpeed?.openCommandPalette) {
            window.geoSpeed.openCommandPalette();
        } else {
            openQuickPanel();
        }
    });
}

function autoTagSurfaces() {
    document.querySelectorAll('header.topbar, header.hub-topbar, header.home-nav, nav.pr-topbar, .auth-topbar').forEach(h => {
        h.setAttribute('data-ui-capsule', '');
        if (h.classList.contains('home-nav') || h.classList.contains('hub-topbar') || h.classList.contains('pr-topbar')) {
            h.classList.add('floating-shell');
        }
    });
    document.querySelectorAll('.hero-launcher, .featured-card, .about-card, .auth-card, .login-card, .card, .stat-card, .result-sheet-card, .championship-card, .hub-hero-card, .bento-hero-card, .bento-stat-tile, .bento-portal-card').forEach(el => {
        el.setAttribute('data-ui-sheen', '');
    });
}

const TOP_COLLAPSED_KEY = 'geo_top_collapsed';

function setTopBarCollapsed(collapsed) {
    const isCollapsed = Boolean(collapsed);
    document.body.classList.toggle('geo-top-collapsed', isCollapsed);
    try { localStorage.setItem(TOP_COLLAPSED_KEY, isCollapsed ? '1' : '0'); } catch (_) { }
    const handle = document.getElementById('geoTopSwipeHandle');
    if (handle) {
        handle.setAttribute('aria-expanded', String(!isCollapsed));
        handle.setAttribute('aria-label', isCollapsed ? 'Expand top command bar' : 'Collapse top command bar');
        handle.title = isCollapsed ? 'Swipe down or click to expand top bar' : 'Swipe up or click to collapse top bar';
        const label = handle.querySelector('.geo-top-swipe-label');
        if (label) label.textContent = isCollapsed ? 'Swipe down for toolbar' : '';
    }
}

function positionTopSwipeHandle() {
    if (!document.body.classList.contains('dashboard-body') || document.body.classList.contains('standalone-mode')) return null;
    const mainContent = document.querySelector('.main-content');
    if (!mainContent) return null;
    const anchor = document.getElementById('workspaceTabBar')
        || document.getElementById('geoSpeedBar')
        || mainContent.querySelector('header.topbar');
    if (!anchor) return null;

    let handle = document.getElementById('geoTopSwipeHandle');
    if (!handle) {
        handle = document.createElement('button');
        handle.type = 'button';
        handle.id = 'geoTopSwipeHandle';
        handle.className = 'geo-top-swipe-handle';
        handle.innerHTML = '<span class="geo-top-swipe-bar" aria-hidden="true"></span><span class="geo-top-swipe-label" aria-hidden="true"></span>';
    }
    if (anchor.nextElementSibling !== handle) {
        anchor.insertAdjacentElement('afterend', handle);
    }
    return handle;
}

function initDesktopTopSwipe() {
    if (!document.body.classList.contains('dashboard-body') || document.body.classList.contains('standalone-mode')) return;
    const handle = positionTopSwipeHandle();
    if (!handle || window.__geoTopSwipeBound) return;
    window.__geoTopSwipeBound = true;

    const desktopMq = window.matchMedia('(min-width: 1025px)');
    try {
        if (desktopMq.matches && localStorage.getItem(TOP_COLLAPSED_KEY) === '1') {
            setTopBarCollapsed(true);
        } else {
            setTopBarCollapsed(false);
        }
    } catch (_) {
        setTopBarCollapsed(false);
    }

    let dragActive = false;
    let dragStartY = 0;
    let dragMoved = false;
    let suppressClick = false;
    let lastWheelToggleAt = 0;

    const clearDragOffset = () => {
        document.body.classList.remove('geo-top-dragging');
        document.documentElement.style.removeProperty('--geo-top-drag-y');
    };

    const getTopChromeTarget = (el) => {
        if (!el || !el.closest) return null;
        return el.closest('#geoTopSwipeHandle, header.topbar, #geoSpeedBar, #workspaceTabBar');
    };

    const isInteractiveChild = (el) => {
        if (!el || !el.closest) return false;
        if (el.closest('#geoTopSwipeHandle')) return false;
        return Boolean(el.closest('button, a, input, select, textarea, kbd, [role="button"], [role="switch"]'));
    };

    document.addEventListener('pointerdown', (e) => {
        if (!desktopMq.matches || e.button !== 0) return;
        const zone = getTopChromeTarget(e.target);
        if (!zone || isInteractiveChild(e.target)) return;
        dragActive = true;
        dragMoved = false;
        dragStartY = e.clientY;
    }, { passive: true });

    document.addEventListener('pointermove', (e) => {
        if (!dragActive || !desktopMq.matches) return;
        const dy = e.clientY - dragStartY;
        if (Math.abs(dy) > 6) {
            dragMoved = true;
            document.body.classList.add('geo-top-dragging');
        }
        const clamped = Math.max(-24, Math.min(24, dy * 0.45));
        document.documentElement.style.setProperty('--geo-top-drag-y', `${clamped}px`);
    }, { passive: true });

    const finishDrag = (e) => {
        if (!dragActive) return;
        const endY = typeof e?.clientY === 'number' ? e.clientY : dragStartY;
        dragActive = false;
        clearDragOffset();
        const action = evaluateVerticalTopSwipe({ startY: dragStartY, endY, threshold: 26 });
        if (action === 'collapse') {
            suppressClick = Boolean(dragMoved);
            setTopBarCollapsed(true);
        } else if (action === 'expand') {
            suppressClick = Boolean(dragMoved);
            setTopBarCollapsed(false);
        } else {
            suppressClick = false;
        }
    };

    document.addEventListener('pointerup', finishDrag, { passive: true });
    document.addEventListener('pointercancel', finishDrag, { passive: true });

    handle.addEventListener('click', (e) => {
        if (suppressClick) {
            e.preventDefault();
            suppressClick = false;
            return;
        }
        setTopBarCollapsed(!document.body.classList.contains('geo-top-collapsed'));
    });

    // Vertical wheel pans overflowing top strips horizontally, or toggles collapse on the handle/topbar
    const mainContent = document.querySelector('.main-content');
    mainContent?.addEventListener('wheel', (e) => {
        if (!desktopMq.matches) return;
        const zone = getTopChromeTarget(e.target);
        if (!zone) return;

        const strip = e.target.closest?.('.geo-speed-bar, .workspace-tab-bar, .topbar-center-dock');
        if (strip && strip.scrollWidth > strip.clientWidth + 2) {
            const hDelta = mapWheelToHorizontalDelta({ deltaY: e.deltaY, deltaX: e.deltaX });
            if (hDelta !== 0) {
                e.preventDefault();
                strip.scrollLeft += hDelta;
                return;
            }
        }

        if (zone.id === 'geoTopSwipeHandle' || zone.matches('header.topbar')) {
            const absY = Math.abs(e.deltaY);
            if (absY < 22 || Math.abs(e.deltaX) >= absY) return;
            const now = Date.now();
            if (now - lastWheelToggleAt < 380) return;
            lastWheelToggleAt = now;
            if (e.deltaY > 0) setTopBarCollapsed(true);
            else if (e.deltaY < 0) setTopBarCollapsed(false);
        }
    }, { passive: false });

    const syncMq = () => {
        if (!desktopMq.matches) {
            document.body.classList.remove('geo-top-collapsed');
            clearDragOffset();
        } else {
            try {
                setTopBarCollapsed(localStorage.getItem(TOP_COLLAPSED_KEY) === '1');
            } catch (_) { }
        }
    };
    desktopMq.addEventListener?.('change', syncMq);
}

function initMobileMenuDrawer() {
    if (!document.body.classList.contains('dashboard-body') || document.body.classList.contains('standalone-mode')) return;
    if (window.__geoMobileDrawerBound) return;
    const sidebar = document.querySelector('.sidebar');
    const sidebarOverlay = document.getElementById('sidebarOverlay');
    const mobileMenuBtn = document.getElementById('mobileMenuBtn');
    const closeSidebarBtn = document.getElementById('closeSidebarBtn');
    if (!sidebar || !mobileMenuBtn) return;

    window.__geoMobileDrawerBound = true;
    mobileMenuBtn.dataset.drawerBound = '1';
    if (closeSidebarBtn) closeSidebarBtn.dataset.drawerBound = '1';
    if (sidebarOverlay) sidebarOverlay.dataset.drawerBound = '1';

    const openDrawer = () => {
        sidebar.classList.add('open');
        sidebarOverlay?.classList.add('active');
        mobileMenuBtn.setAttribute('aria-expanded', 'true');
        document.body.style.overflow = 'hidden';
    };
    const closeDrawer = () => {
        sidebar.classList.remove('open');
        sidebarOverlay?.classList.remove('active');
        mobileMenuBtn.setAttribute('aria-expanded', 'false');
        document.body.style.overflow = '';
    };

    mobileMenuBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (sidebar.classList.contains('open')) closeDrawer();
        else openDrawer();
    });
    closeSidebarBtn?.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        closeDrawer();
    });
    sidebarOverlay?.addEventListener('click', closeDrawer);
    sidebar.querySelectorAll('.nav-item').forEach((item) => {
        item.addEventListener('click', closeDrawer);
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && sidebar.classList.contains('open')) closeDrawer();
    });
    window.addEventListener('resize', () => {
        if (window.innerWidth > 1024 && sidebar.classList.contains('open')) closeDrawer();
    });
}

function bootUiEngine() {
    applyUiEngineTokens(getEffectiveEngineState());
    hydrateUiIcons(document);
    autoTagSurfaces();
    injectQuickPanelTrigger();
    initScrollCapsule();
    initPointerSheen();
    initOneUiThumbBar();
    initDesktopTopSwipe();
    initMobileMenuDrawer();

    window.addEventListener('storage', (e) => {
        if (e.key === DEFAULTS_KEY || e.key === OVERRIDES_KEY || e.key === MOTION_KEY || e.key === 'geo_swr_v1_platform_home') {
            applyUiEngineTokens(getEffectiveEngineState());
        }
    });

    window.addEventListener('fest-theme-changed', () => {
        applyUiEngineTokens(getEffectiveEngineState());
    });

    window.uiEngine = {
        getState: getEffectiveEngineState,
        applyDefaults: setPlatformUiDefaults,
        setOverride: setLocalUiOverride,
        setMotion: setMotionMode,
        resetOverrides: resetLocalUiOverrides,
        refresh: () => applyUiEngineTokens(getEffectiveEngineState()),
        hydrateIcons: hydrateUiIcons,
        icon: uiIcon,
        openQuickPanel,
        closeQuickPanel,
        syncTopSwipeHandle: positionTopSwipeHandle,
        setTopBarCollapsed
    };
}

if (typeof window !== 'undefined') {
    applyUiEngineTokens(getEffectiveEngineState());
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bootUiEngine);
    } else {
        bootUiEngine();
    }
}
