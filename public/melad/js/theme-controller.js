/**
 * Shared Theme Controller + Liquid Glass SVG Filter Injector
 * Supports 'system' (default), 'light' (Green & White), and 'dark' (Green & Black).
 */

const THEME_STORAGE_KEY = 'fest_theme_mode';
const VALID_MODES = new Set(['system', 'light', 'dark']);

export function getStoredThemeMode() {
    try {
        const val = localStorage.getItem(THEME_STORAGE_KEY);
        if (val && VALID_MODES.has(val)) return val;
    } catch (_) { }
    return 'system';
}

export function resolveEffectivePolarity(mode = getStoredThemeMode()) {
    if (mode === 'dark') return 'dark';
    if (mode === 'light') return 'light';
    if (typeof window !== 'undefined' && window.matchMedia) {
        return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'light';
}

export function applyThemeMode(mode = getStoredThemeMode()) {
    const safeMode = VALID_MODES.has(mode) ? mode : 'system';
    const polarity = resolveEffectivePolarity(safeMode);
    const root = document.documentElement;
    const body = document.body;

    if (root) {
        root.classList.toggle('dark', polarity === 'dark');
        root.classList.toggle('light-polarity', polarity === 'light');
        root.classList.toggle('dark-polarity', polarity === 'dark');
        root.setAttribute('data-theme', polarity);
        root.setAttribute('data-theme-pref', safeMode);
    }
    if (body) {
        body.classList.toggle('dark', polarity === 'dark');
        body.classList.toggle('light-polarity', polarity === 'light');
        body.classList.toggle('dark-polarity', polarity === 'dark');
    }

    document.querySelectorAll('[data-theme-toggle]').forEach(btn => {
        const nextLabel = polarity === 'dark' ? 'Light' : 'Dark';
        const iconSpan = btn.querySelector('[data-theme-icon]');
        const textSpan = btn.querySelector('[data-theme-label]');
        if (iconSpan) {
            iconSpan.textContent = polarity === 'dark' ? '☀️' : '🌙';
        }
        if (textSpan) {
            textSpan.textContent = nextLabel;
        }
        btn.setAttribute('aria-label', `Switch to ${nextLabel} mode`);
        btn.setAttribute('title', `Theme: ${safeMode === 'system' ? `System (${polarity})` : polarity} — click to toggle`);
    });

    return { mode: safeMode, polarity };
}

export function setThemeMode(mode) {
    const safeMode = VALID_MODES.has(mode) ? mode : 'system';
    try {
        localStorage.setItem(THEME_STORAGE_KEY, safeMode);
    } catch (_) { }
    return applyThemeMode(safeMode);
}

export function toggleThemePolarity() {
    const currentPolarity = resolveEffectivePolarity(getStoredThemeMode());
    const next = currentPolarity === 'dark' ? 'light' : 'dark';
    return setThemeMode(next);
}

export function injectLiquidGlassFilter() {
    if (typeof document === 'undefined' || !document.body) return;
    if (document.getElementById('liquid-glass-svg-defs')) return;

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('id', 'liquid-glass-svg-defs');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none;overflow:hidden;';

    svg.innerHTML = `
        <defs>
            <filter id="liquid-glass-filter" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB">
                <feTurbulence type="fractalNoise" baseFrequency="0.012 0.016" numOctaves="2" seed="3" result="noise" />
                <feDisplacementMap in="SourceGraphic" in2="noise" scale="0" xChannelSelector="R" yChannelSelector="G" />
            </filter>
        </defs>
    `;
    document.body.prepend(svg);
}

export function createThemeToggleButton(extraClass = '') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `theme-toggle-btn ${extraClass}`.trim();
    btn.setAttribute('data-theme-toggle', 'true');
    btn.innerHTML = `<span data-theme-icon aria-hidden="true">🌙</span><span data-theme-label>Dark</span>`;
    btn.addEventListener('click', () => {
        toggleThemePolarity();
    });
    return btn;
}

export function bindThemeControls() {
    injectLiquidGlassFilter();
    document.querySelectorAll('[data-theme-toggle]').forEach(btn => {
        if (btn.dataset.themeBound === '1') return;
        btn.dataset.themeBound = '1';
        btn.addEventListener('click', () => {
            toggleThemePolarity();
        });
    });
    applyThemeMode(getStoredThemeMode());
}

if (typeof window !== 'undefined') {
    window.festTheme = {
        applyThemeMode,
        setThemeMode,
        toggleThemePolarity,
        getStoredThemeMode,
        resolveEffectivePolarity,
        bindThemeControls,
        injectLiquidGlassFilter
    };

    applyThemeMode(getStoredThemeMode());

    if (window.matchMedia) {
        const mq = window.matchMedia('(prefers-color-scheme: dark)');
        const onChange = () => {
            if (getStoredThemeMode() === 'system') {
                applyThemeMode('system');
            }
        };
        if (typeof mq.addEventListener === 'function') {
            mq.addEventListener('change', onChange);
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bindThemeControls);
    } else {
        bindThemeControls();
    }
}
