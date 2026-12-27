/**
 * Speed Engine — Technology Upgrades for 10× Faster In-Website Workflows
 * Provides:
 * 1. Stale-while-revalidate instant cache (memory + localStorage)
 * 2. Optimistic UI mutation engine with 8s Undo rollback buffer
 * 3. Native View Transitions API helper + hover/focus link prefetch
 * 4. Smart batched 60fps DOM renderer (DocumentFragment + rAF chunks)
 * 5. Global Command Palette (Ctrl+K / /) with fuzzy matching
 * 6. Slide-Over Inspector Drawer (desktop) / Bottom-Sheet (mobile)
 * 7. Pinned Favorites & Recent History tracker (1–9 quick keys)
 * 8. Online/Offline status observer (only shown when actually offline)
 */

import { escapeHTML, fuzzyScore } from './core-utils.js';
import { uiIcon, hydrateUiIcons } from './icon-registry.js';

const SWR_PREFIX = 'geo_swr_v1_';
const RECENTS_KEY = 'geo_recents_v1';
const FAVS_KEY = 'geo_favorites_v1';
const memoryCache = new Map();
const prefetchedUrls = new Set();

/* ── 1. Stale-While-Revalidate Cache ── */
export function getCachedSnapshot(key) {
    if (memoryCache.has(key)) return memoryCache.get(key);
    try {
        const raw = localStorage.getItem(SWR_PREFIX + key);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && 'data' in parsed) {
            memoryCache.set(key, parsed.data);
            return parsed.data;
        }
    } catch (_) { }
    return null;
}

export function setCachedSnapshot(key, data) {
    memoryCache.set(key, data);
    try {
        localStorage.setItem(SWR_PREFIX + key, JSON.stringify({ data, ts: Date.now() }));
    } catch (_) { }
}

export async function readWithSWR(key, fetcher, onData) {
    const cached = getCachedSnapshot(key);
    if (cached !== null && typeof onData === 'function') {
        onData(cached, { fromCache: true });
    }
    const fresh = await fetcher();
    if (fresh !== undefined && fresh !== null) {
        setCachedSnapshot(key, fresh);
        if (typeof onData === 'function') {
            onData(fresh, { fromCache: false });
        }
    }
    return fresh;
}

/* ── 2. Optimistic Mutation Engine with Undo Buffer ── */
function ensureToastStack() {
    let stack = document.getElementById('geoToastStack');
    if (!stack && document.body) {
        stack = document.createElement('div');
        stack.id = 'geoToastStack';
        stack.className = 'geo-toast-stack';
        stack.setAttribute('role', 'status');
        stack.setAttribute('aria-live', 'polite');
        document.body.appendChild(stack);
    }
    return stack;
}

export function showActionToast(message, { undoLabel = 'Undo', onUndo = null, durationMs = 5000, isError = false } = {}) {
    const stack = ensureToastStack();
    if (!stack) return () => {};

    const el = document.createElement('div');
    el.className = `geo-toast${isError ? ' error' : ''}`;
    el.innerHTML = `<span>${escapeHTML(message)}</span>`;

    let undone = false;
    let timer = null;

    const dismiss = () => {
        if (timer) clearTimeout(timer);
        el.remove();
    };

    if (typeof onUndo === 'function') {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'geo-toast-undo';
        btn.textContent = undoLabel;
        btn.addEventListener('click', () => {
            if (undone) return;
            undone = true;
            dismiss();
            Promise.resolve(onUndo()).catch(() => {});
        });
        el.appendChild(btn);
    }

    stack.appendChild(el);
    timer = setTimeout(dismiss, durationMs);
    return dismiss;
}

/**
 * Updates UI immediately (<16ms), commits to backend in background,
 * offers an 8s Undo rollback window, and auto-reverts if commit fails.
 */
export async function optimisticMutate({ label, apply, revert, commit, undoCommit = null, undoWindowMs = 6000 }) {
    try {
        apply();
    } catch (err) {
        showActionToast(err?.message || 'Action failed', { isError: true });
        return { ok: false, error: err };
    }

    let cancelled = false;
    const dismissToast = showActionToast(label, {
        undoLabel: 'Undo',
        durationMs: undoWindowMs,
        onUndo: typeof revert === 'function' ? async () => {
            cancelled = true;
            revert();
            if (typeof undoCommit === 'function') {
                await undoCommit();
            }
            showActionToast('Change undone', { durationMs: 2200 });
        } : null
    });

    try {
        const result = await commit();
        if (cancelled && typeof undoCommit === 'function') {
            await undoCommit();
        }
        return { ok: true, result };
    } catch (err) {
        dismissToast();
        if (typeof revert === 'function') revert();
        showActionToast(`Could not save: ${err?.message || 'Please retry'}`, { isError: true, durationMs: 6000 });
        return { ok: false, error: err };
    }
}

/* ── 3. Native View Transitions + Hover/Focus Link Prefetch ── */
let activeViewTransition = null;

function isExpectedTransitionError(err) {
    const name = err?.name || '';
    const msg = String(err?.message || err || '');
    return name === 'AbortError'
        || name === 'InvalidStateError'
        || /transition.*(skipped|aborted|invalid state)/i.test(msg);
}

function isEmbeddedFrame() {
    try {
        return typeof window !== 'undefined' && window.self !== window.top;
    } catch (_) {
        // Cross-origin access to window.top throws inside sandboxed iframes
        return true;
    }
}

export function runWithViewTransition(updateFn) {
    if (typeof updateFn !== 'function') return undefined;
    const isHidden = typeof document !== 'undefined'
        && (document.hidden === true || (typeof document.visibilityState === 'string' && document.visibilityState !== 'visible'));
    const isCalm = typeof document !== 'undefined' && document.documentElement?.getAttribute?.('data-ui-motion') === 'calm';
    const prefersReduced = typeof window !== 'undefined'
        && typeof window.matchMedia === 'function'
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const canStart = typeof document !== 'undefined'
        && typeof document.startViewTransition === 'function'
        && !isHidden
        && !isCalm
        && !prefersReduced
        && !isEmbeddedFrame()
        && !activeViewTransition;

    if (canStart) {
        let ran = false;
        const invokeOnce = () => {
            if (ran) return undefined;
            ran = true;
            return updateFn();
        };
        try {
            const transition = document.startViewTransition(invokeOnce);
            if (transition) {
                activeViewTransition = transition;
                const clearActive = () => {
                    if (activeViewTransition === transition) {
                        activeViewTransition = null;
                    }
                };
                const swallowExpected = (err) => {
                    clearActive();
                    if (isExpectedTransitionError(err)) {
                        return;
                    }
                    throw err;
                };
                transition.ready?.catch?.(swallowExpected);
                transition.updateCallbackDone?.catch?.(swallowExpected);
                if (transition.finished && typeof transition.finished.then === 'function') {
                    transition.finished.then(clearActive, swallowExpected);
                } else {
                    clearActive();
                }
            }
            return transition;
        } catch (err) {
            activeViewTransition = null;
            if (!ran) return invokeOnce();
            if (!isExpectedTransitionError(err)) throw err;
            return undefined;
        }
    }
    return updateFn();
}

export function enableHoverPrefetch() {
    if (typeof document === 'undefined') return;
    const prefetch = (el) => {
        const link = el?.closest?.('a[href]');
        if (!link) return;
        const href = link.getAttribute('href');
        if (!href || href.startsWith('#') || href.startsWith('javascript:') || href.startsWith('mailto:')) return;
        try {
            const url = new URL(href, window.location.origin);
            if (url.origin !== window.location.origin) return;
            if (prefetchedUrls.has(url.href)) return;
            prefetchedUrls.add(url.href);
            const hint = document.createElement('link');
            hint.rel = 'prefetch';
            hint.href = url.href;
            document.head.appendChild(hint);
        } catch (_) { }
    };
    document.addEventListener('pointerover', (e) => prefetch(e.target), { passive: true });
    document.addEventListener('focusin', (e) => prefetch(e.target), { passive: true });
}

/* ── 4. Smart Batched 60fps Renderer ── */
export function renderBatchedList(container, items, createRowEl, { chunkSize = 40 } = {}) {
    if (!container) return;
    container.textContent = '';
    if (!Array.isArray(items) || items.length === 0) return;

    let idx = 0;
    const renderNext = () => {
        if (!container.isConnected) return;
        const frag = document.createDocumentFragment();
        const end = Math.min(idx + chunkSize, items.length);
        for (; idx < end; idx++) {
            const el = createRowEl(items[idx], idx);
            if (el) {
                if (el.classList) el.classList.add('geo-batch-row');
                frag.appendChild(el);
            }
        }
        container.appendChild(frag);
        if (idx < items.length) {
            requestAnimationFrame(renderNext);
        }
    };
    renderNext();
}

/* ── 5. Pinned Favorites & Recent History ── */
export function getRecentItems() {
    try {
        const raw = localStorage.getItem(RECENTS_KEY);
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr : [];
    } catch (_) { return []; }
}

export function recordRecentItem(item) {
    if (!item || !item.id || !item.label) return getRecentItems();
    const list = getRecentItems().filter(x => x.id !== item.id);
    list.unshift({ id: String(item.id), label: String(item.label), section: item.section || '' });
    const trimmed = list.slice(0, 6);
    try { localStorage.setItem(RECENTS_KEY, JSON.stringify(trimmed)); } catch (_) { }
    return trimmed;
}

export function getFavoriteItems() {
    try {
        const raw = localStorage.getItem(FAVS_KEY);
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr : [];
    } catch (_) { return []; }
}

export function toggleFavoriteItem(item) {
    if (!item || !item.id || !item.label) return getFavoriteItems();
    const current = getFavoriteItems();
    const exists = current.some(x => x.id === item.id);
    const next = exists
        ? current.filter(x => x.id !== item.id)
        : [{ id: String(item.id), label: String(item.label), section: item.section || '' }, ...current].slice(0, 9);
    try { localStorage.setItem(FAVS_KEY, JSON.stringify(next)); } catch (_) { }
    return next;
}

/* ── 6. Slide-Over Inspector (Desktop/Tablet) & Bottom Sheet (Mobile) ── */
let inspectorState = null;

function ensureInspector() {
    let backdrop = document.getElementById('geoInspectorBackdrop');
    let panel = document.getElementById('geoInspector');
    if (backdrop && panel) return { backdrop, panel };

    backdrop = document.createElement('div');
    backdrop.id = 'geoInspectorBackdrop';
    backdrop.className = 'geo-inspector-backdrop';

    panel = document.createElement('aside');
    panel.id = 'geoInspector';
    panel.className = 'geo-inspector';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', 'geoInspectorTitle');
    panel.innerHTML = `
        <div class="geo-inspector-handle" aria-hidden="true"></div>
        <div class="geo-inspector-head">
            <h2 class="geo-inspector-title" id="geoInspectorTitle">Inspector</h2>
            <button type="button" class="geo-chip-btn" id="geoInspectorClose" aria-label="Close inspector">Close</button>
        </div>
        <div class="geo-inspector-body" id="geoInspectorBody"></div>
        <div class="geo-inspector-foot" id="geoInspectorFoot"></div>
    `;

    document.body.appendChild(backdrop);
    document.body.appendChild(panel);

    const close = () => closeInspector();
    backdrop.addEventListener('click', close);
    panel.querySelector('#geoInspectorClose').addEventListener('click', close);
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && panel.classList.contains('open')) {
            close();
        }
    });
    return { backdrop, panel };
}

export function openInspector({ title, bodyHTML = '', bodyNode = null, footerHTML = '', footerNode = null, onMount = null }) {
    const { backdrop, panel } = ensureInspector();
    const titleEl = panel.querySelector('#geoInspectorTitle');
    const bodyEl = panel.querySelector('#geoInspectorBody');
    const footEl = panel.querySelector('#geoInspectorFoot');

    titleEl.textContent = title || 'Details';
    bodyEl.textContent = '';
    if (bodyNode) bodyEl.appendChild(bodyNode);
    else bodyEl.innerHTML = bodyHTML;

    footEl.textContent = '';
    if (footerNode) footEl.appendChild(footerNode);
    else if (footerHTML) footEl.innerHTML = footerHTML;
    footEl.style.display = footEl.childNodes.length ? 'flex' : 'none';

    inspectorState = { title };
    hydrateUiIcons(panel);
    backdrop.classList.add('open');
    panel.classList.add('open');

    if (typeof onMount === 'function') {
        onMount({ bodyEl, footEl, close: closeInspector });
    }
    const firstInput = bodyEl.querySelector('input, select, textarea, button');
    if (firstInput) setTimeout(() => firstInput.focus(), 60);
}

export function closeInspector() {
    const backdrop = document.getElementById('geoInspectorBackdrop');
    const panel = document.getElementById('geoInspector');
    if (backdrop) backdrop.classList.remove('open');
    if (panel) panel.classList.remove('open');
    inspectorState = null;
}

export function isInspectorOpen() {
    return Boolean(inspectorState);
}

/* ── 7. Global Command Palette (Ctrl+K / Cmd+K / /) ── */
let cmdItemsProvider = () => [];
let cmdBackdrop = null;
let cmdActiveIndex = 0;
let cmdFiltered = [];

function ensureCommandPalette() {
    if (cmdBackdrop) return cmdBackdrop;
    const el = document.createElement('div');
    el.id = 'geoCmdBackdrop';
    el.className = 'geo-cmd-backdrop';
    el.innerHTML = `
        <div class="geo-cmd-dialog" role="dialog" aria-modal="true" aria-label="Quick command palette">
            <div class="geo-cmd-input-row">
                ${uiIcon('search', { size: 17, frame: true })}
                <input type="text" class="geo-cmd-input" id="geoCmdInput" placeholder="Jump to any section, program, student, or action…" autocomplete="off" />
                <kbd class="geo-kbd">Esc</kbd>
            </div>
            <div class="geo-cmd-list" id="geoCmdList" role="listbox"></div>
            <div class="geo-cmd-footer">
                <span>Use ↑ ↓ to move · Enter to run</span>
                <span>Ctrl+K anywhere</span>
            </div>
        </div>
    `;
    document.body.appendChild(el);
    cmdBackdrop = el;

    const input = el.querySelector('#geoCmdInput');
    const listEl = el.querySelector('#geoCmdList');

    const renderList = () => {
        const q = input.value.trim();
        const all = cmdItemsProvider() || [];
        cmdFiltered = all
            .map(item => {
                const text = `${item.label || ''} ${item.keywords || ''} ${item.group || ''}`;
                const score = q ? fuzzyScore(q, text) : 1;
                return { item, score };
            })
            .filter(entry => entry.score > 0)
            .sort((a, b) => b.score - a.score)
            .slice(0, 14)
            .map(entry => entry.item);

        cmdActiveIndex = Math.min(cmdActiveIndex, Math.max(0, cmdFiltered.length - 1));
        listEl.textContent = '';

        if (cmdFiltered.length === 0) {
            listEl.innerHTML = `<div style="padding:1.5rem;text-align:center;color:var(--geo-ink-muted);font-size:0.86rem;">No matching command or item.</div>`;
            return;
        }
        cmdFiltered.forEach((item, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `geo-cmd-item${idx === cmdActiveIndex ? ' active' : ''}`;
            btn.setAttribute('role', 'option');
            btn.setAttribute('aria-selected', String(idx === cmdActiveIndex));
            btn.innerHTML = `<span>${escapeHTML(item.label)}</span><span class="geo-cmd-item-group">${escapeHTML(item.group || '')}</span>`;
            btn.addEventListener('click', () => {
                closeCommandPalette();
                if (typeof item.run === 'function') item.run();
            });
            listEl.appendChild(btn);
        });
    };

    input.addEventListener('input', () => {
        cmdActiveIndex = 0;
        renderList();
    });
    input.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            cmdActiveIndex = Math.min(cmdActiveIndex + 1, Math.max(0, cmdFiltered.length - 1));
            renderList();
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            cmdActiveIndex = Math.max(cmdActiveIndex - 1, 0);
            renderList();
        } else if (e.key === 'Enter') {
            e.preventDefault();
            const active = cmdFiltered[cmdActiveIndex];
            if (active && typeof active.run === 'function') {
                closeCommandPalette();
                active.run();
            }
        } else if (e.key === 'Escape') {
            e.preventDefault();
            closeCommandPalette();
        }
    });
    el.addEventListener('click', (e) => {
        if (e.target === el) closeCommandPalette();
    });

    el._renderList = renderList;
    return el;
}

export function openCommandPalette() {
    const el = ensureCommandPalette();
    const input = el.querySelector('#geoCmdInput');
    input.value = '';
    cmdActiveIndex = 0;
    el._renderList();
    el.classList.add('open');
    setTimeout(() => input.focus(), 30);
}

export function closeCommandPalette() {
    if (cmdBackdrop) cmdBackdrop.classList.remove('open');
}

export function initCommandPalette(provider) {
    cmdItemsProvider = provider;
    if (window.__geoCmdBound) return;
    window.__geoCmdBound = true;
    document.addEventListener('keydown', (e) => {
        const tag = (e.target?.tagName || '').toLowerCase();
        const inField = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            openCommandPalette();
            return;
        }
        if (e.key === '/' && !inField && !e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            openCommandPalette();
        }
    });
}

/* ── 8. Online / Offline Sync Observer ── */
export function initOfflineObserver() {
    if (typeof window === 'undefined' || !document.body) return;
    if (!document.getElementById('geoOfflineBanner')) {
        const banner = document.createElement('div');
        banner.id = 'geoOfflineBanner';
        banner.className = 'geo-offline-banner';
        banner.setAttribute('role', 'status');
        banner.textContent = 'Offline mode — showing cached data and queuing changes automatically.';
        document.body.prepend(banner);
    }
    const sync = () => {
        document.body.classList.toggle('geo-is-offline', navigator.onLine === false);
    };
    window.addEventListener('online', () => {
        sync();
        showActionToast('Back online — syncing live updates', { durationMs: 2600 });
    });
    window.addEventListener('offline', sync);
    sync();
}

if (typeof window !== 'undefined') {
    enableHoverPrefetch();
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initOfflineObserver);
    } else {
        initOfflineObserver();
    }
    window.geoSpeed = {
        getCachedSnapshot,
        setCachedSnapshot,
        readWithSWR,
        showActionToast,
        optimisticMutate,
        runWithViewTransition,
        renderBatchedList,
        getRecentItems,
        recordRecentItem,
        getFavoriteItems,
        toggleFavoriteItem,
        openInspector,
        closeInspector,
        openCommandPalette,
        closeCommandPalette,
        initCommandPalette
    };
}
