/**
 * Shared Theme Controller + Tactile Geometric Toggle + View Transitions
 * Supports 'system' (default), 'light' (Pure White + Emerald), and 'dark' (Obsidian + Emerald).
 * Zero emoji icons — uses crisp monoline geometric vector glyphs.
 */

const THEME_STORAGE_KEY = 'fest_theme_mode';
const VALID_MODES = new Set(['system', 'light', 'dark']);

const SUN_SVG = `<svg data-ui-icon="sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="var(--geo-accent)" fill-opacity="0.24" stroke="none"/><circle cx="12" cy="12" r="3.6"/><path d="M12 4.2V5.8M12 18.2V19.8M4.2 12H5.8M18.2 12H19.8M6.5 6.5L7.7 7.7M16.3 16.3L17.5 17.5M17.5 6.5L16.3 7.7M7.7 16.3L6.5 17.5"/></svg>`;
const MOON_SVG = `<svg data-ui-icon="moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18.4 14.2A6.6 6.6 0 0 1 9.8 5.6A6.8 6.8 0 1 0 18.4 14.2Z" fill="var(--geo-accent)" fill-opacity="0.24" stroke="none"/><path d="M18.4 14.2A6.6 6.6 0 0 1 9.8 5.6A6.8 6.8 0 1 0 18.4 14.2Z"/></svg>`;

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

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
        metaTheme.setAttribute('content', polarity === 'dark' ? '#060A08' : '#F8FAF9');
    }

    document.querySelectorAll('[data-theme-toggle]').forEach(btn => {
        const isDark = polarity === 'dark';
        const nextLabel = isDark ? 'Light' : 'Dark';
        const iconSpan = btn.querySelector('[data-theme-icon]');
        const textSpan = btn.querySelector('[data-theme-label]');
        if (iconSpan) {
            iconSpan.innerHTML = isDark ? SUN_SVG : MOON_SVG;
        }
        if (textSpan) {
            textSpan.textContent = nextLabel;
        }
        if (btn.classList.contains('geo-theme-switch')) {
            btn.setAttribute('role', 'switch');
            btn.setAttribute('aria-checked', String(isDark));
        }
        btn.setAttribute('aria-label', `Switch to ${nextLabel} mode`);
        btn.setAttribute('title', `Appearance: ${safeMode === 'system' ? `System (${polarity})` : polarity} — click to switch`);
    });

    try {
        window.dispatchEvent(new CustomEvent('fest-theme-changed', { detail: { mode: safeMode, polarity } }));
    } catch (_) { }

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

/* Zero-warp glass relies purely on CSS specular rims — no dead SVG filter injected */

export function upgradeThemeButtonsToGeometric() {
    document.querySelectorAll('[data-theme-toggle]').forEach(btn => {
        if (btn.querySelector('.geo-theme-switch-thumb')) return;
        btn.classList.add('geo-theme-switch');
        btn.setAttribute('role', 'switch');
        btn.innerHTML = `
            <span class="geo-theme-switch-thumb" aria-hidden="true"></span>
            <span class="geo-theme-switch-slot" data-slot="light" aria-hidden="true">${SUN_SVG}</span>
            <span class="geo-theme-switch-slot" data-slot="dark" aria-hidden="true">${MOON_SVG}</span>
        `;
    });
}

export function createThemeToggleButton(extraClass = '') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `geo-theme-switch ${extraClass}`.trim();
    btn.setAttribute('data-theme-toggle', 'true');
    btn.setAttribute('role', 'switch');
    btn.innerHTML = `
        <span class="geo-theme-switch-thumb" aria-hidden="true"></span>
        <span class="geo-theme-switch-slot" data-slot="light" aria-hidden="true">${SUN_SVG}</span>
        <span class="geo-theme-switch-slot" data-slot="dark" aria-hidden="true">${MOON_SVG}</span>
    `;
    btn.addEventListener('click', () => {
        toggleThemePolarity();
    });
    return btn;
}

export function registerPwaShell() {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw-app.js', { scope: '/', updateViaCache: 'none' })
            .then((reg) => { reg.update().catch(() => undefined); })
            .catch(() => undefined);
    });
}

export function bindThemeControls() {
    upgradeThemeButtonsToGeometric();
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
        createThemeToggleButton
    };

    applyThemeMode(getStoredThemeMode());
    registerPwaShell();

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

    window.addEventListener('storage', (e) => {
        if (e.key === THEME_STORAGE_KEY) {
            applyThemeMode(getStoredThemeMode());
        }
    });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bindThemeControls);
    } else {
        bindThemeControls();
    }
}
