/**
 * Pure domain utilities shared between browser modules and Node unit tests.
 * Zero DOM or Firebase SDK imports so it runs in both browser ESM and Node test runner.
 */

const HTML_ESCAPE_MAP = Object.freeze({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
});

export function escapeHTML(value) {
    if (value === null || value === undefined) return '';
    return String(value).replace(/[&<>"']/g, ch => HTML_ESCAPE_MAP[ch]);
}

export function safeUrl(rawUrl, fallback = '') {
    const value = String(rawUrl ?? '').trim();
    if (!value) return fallback;
    if (value.startsWith('/') || value.startsWith('#') || value.startsWith('./') || value.startsWith('../')) {
        return value;
    }
    try {
        const parsed = new URL(value);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:' || parsed.protocol === 'tel:') {
            return parsed.href;
        }
    } catch (_) {
        return fallback;
    }
    return fallback;
}

export function safeJsonParse(raw, fallback = null) {
    if (typeof raw !== 'string' || !raw.trim()) return fallback;
    try {
        return JSON.parse(raw);
    } catch (_) {
        return fallback;
    }
}

export function debounce(fn, waitMs = 150) {
    let timerId = null;
    const debounced = (...args) => {
        if (timerId !== null) clearTimeout(timerId);
        timerId = setTimeout(() => {
            timerId = null;
            fn(...args);
        }, Math.max(0, Number(waitMs) || 0));
    };
    debounced.cancel = () => {
        if (timerId !== null) {
            clearTimeout(timerId);
            timerId = null;
        }
    };
    return debounced;
}

export function formatErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
    if (!error) return fallback;
    const code = String(error?.code || '').toLowerCase();
    const codeMap = {
        'permission-denied': 'You do not have permission to perform this action.',
        'unauthenticated': 'Your session expired. Please sign in again.',
        'unavailable': 'Service is temporarily unavailable. Check your connection and retry.',
        'deadline-exceeded': 'Request timed out. Please try again.',
        'not-found': 'The requested record could not be found.',
        'already-exists': 'A record with these details already exists.',
        'resource-exhausted': 'Too many requests right now. Please wait a moment and retry.',
        'failed-precondition': 'This action cannot be completed right now. Please refresh and try again.',
        'auth/popup-closed-by-user': 'Sign-in was cancelled before completion.',
        'auth/network-request-failed': 'Network error. Please check your internet connection.',
        'auth/too-many-requests': 'Too many attempts. Please wait a moment and try again.'
    };
    if (code && codeMap[code]) return codeMap[code];
    const message = typeof error === 'string' ? error.trim() : String(error?.message || '').trim();
    return message || fallback;
}

export const RESERVED_ROOT_SEGMENTS = new Set([
    '',
    'admin',
    'login',
    'super-admin',
    'pages',
    'js',
    'css',
    'assets',
    'images',
    'api',
    'results',
    'schedule',
    'announcements',
    'live-display',
    'team-point-poster',
    'certificate-studio',
    'leader-portal',
    'judge-portal',
    'finance-access',
    'melad',
    'index.html',
    '404.html',
    'favicon.ico',
    'favicon.svg',
    'apple-touch-icon.png',
    'manifest-live.json',
    'sw-live.js'
]);

export function slugifyFestName(raw, fallback = 'fest') {
    const cleaned = String(raw || '')
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 64);
    if (!cleaned || RESERVED_ROOT_SEGMENTS.has(cleaned)) {
        return fallback;
    }
    return cleaned;
}

export function resolveSlugFromPathname(pathname) {
    const clean = String(pathname || '/').split('?')[0].split('#')[0];
    const parts = clean.split('/').filter(Boolean);
    if (parts.length !== 1) return null;
    const candidate = decodeURIComponent(parts[0]).trim().toLowerCase();
    if (!candidate || RESERVED_ROOT_SEGMENTS.has(candidate) || candidate.includes('.')) {
        return null;
    }
    return candidate;
}

export function normalizeRole(role) {
    const r = String(role || '').trim().toLowerCase();
    if (r === 'super_admin' || r === 'superadmin') return 'super_admin';
    if (r === 'admin') return 'admin';
    if (r === 'teacher' || r === 'staff') return 'teacher';
    return 'none';
}

export function hasSuperAdminAccess(profile) {
    return normalizeRole(profile?.role) === 'super_admin';
}

export function hasFestAccess(profile) {
    const role = normalizeRole(profile?.role);
    return role === 'super_admin' || role === 'admin' || role === 'teacher';
}

export function splitDelimitedRow(line, delimiter) {
    const cells = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
            if (inQuotes && line[i + 1] === '"') {
                current += '"';
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (ch === delimiter && !inQuotes) {
            cells.push(current.trim());
            current = '';
        } else {
            current += ch;
        }
    }
    cells.push(current.trim());
    return cells;
}

export function normalizeGenderValue(raw) {
    const val = String(raw || '').trim().toLowerCase();
    if (!val) return 'Boys';
    if (val === 'm' || val === 'male' || val === 'boy' || val === 'boys') return 'Boys';
    if (val === 'f' || val === 'female' || val === 'girl' || val === 'girls') return 'Girls';
    return 'Other';
}

/**
 * Parses pasted TSV (Excel/Sheets) or CSV student rows and resolves teams & categories.
 */
export function parseBulkStudentsText(rawText, existingTeams = [], existingCategories = [], existingStudents = []) {
    const lines = String(rawText || '')
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n')
        .split('\n')
        .map(l => l.trim())
        .filter(Boolean);

    if (lines.length === 0) {
        return { rows: [], validCount: 0, errorCount: 0, warningCount: 0 };
    }

    const firstLine = lines[0];
    const delimiter = firstLine.includes('\t') ? '\t' : (firstLine.includes(';') && !firstLine.includes(',') ? ';' : ',');
    const firstCells = splitDelimitedRow(firstLine, delimiter).map(c => c.toLowerCase().replace(/[^a-z0-9]/g, ''));

    const headerAliases = {
        name: ['name', 'studentname', 'fullname', 'participant', 'student'],
        chestNo: ['chestno', 'chest', 'chestnumber', 'code', 'rollno', 'regno'],
        team: ['team', 'teamname', 'house', 'group'],
        category: ['category', 'cat', 'section', 'zone', 'division'],
        gender: ['gender', 'sex', 'wing'],
        className: ['class', 'classname', 'std', 'grade', 'divisionclass']
    };

    let colMap = { name: 0, chestNo: 1, team: 2, category: 3, gender: 4, className: 5 };
    let startIndex = 0;

    const looksLikeHeader = firstCells.some(c =>
        headerAliases.name.includes(c) ||
        headerAliases.chestNo.includes(c) ||
        headerAliases.team.includes(c) ||
        headerAliases.category.includes(c)
    );

    if (looksLikeHeader) {
        startIndex = 1;
        colMap = {
            name: firstCells.findIndex(c => headerAliases.name.includes(c)),
            chestNo: firstCells.findIndex(c => headerAliases.chestNo.includes(c)),
            team: firstCells.findIndex(c => headerAliases.team.includes(c)),
            category: firstCells.findIndex(c => headerAliases.category.includes(c)),
            gender: firstCells.findIndex(c => headerAliases.gender.includes(c)),
            className: firstCells.findIndex(c => headerAliases.className.includes(c))
        };
    }

    const teamLookup = new Map();
    (existingTeams || []).forEach(t => {
        if (!t) return;
        if (t.id) teamLookup.set(String(t.id).trim().toLowerCase(), t);
        if (t.name) teamLookup.set(String(t.name).trim().toLowerCase(), t);
        if (t.code) teamLookup.set(String(t.code).trim().toLowerCase(), t);
    });

    const catLookup = new Map();
    (existingCategories || []).forEach(c => {
        if (!c) return;
        if (c.id) catLookup.set(String(c.id).trim().toLowerCase(), c);
        if (c.name) catLookup.set(String(c.name).trim().toLowerCase(), c);
        if (c.code) catLookup.set(String(c.code).trim().toLowerCase(), c);
    });

    const existingChests = new Set(
        (existingStudents || [])
            .map(s => String(s.chestNo || '').trim().toLowerCase())
            .filter(Boolean)
    );
    const seenBatchChests = new Set();

    const rows = [];
    for (let i = startIndex; i < lines.length; i++) {
        const rawCells = splitDelimitedRow(lines[i], delimiter);
        const getVal = (idx) => (idx >= 0 && idx < rawCells.length ? String(rawCells[idx] || '').trim() : '');

        const name = getVal(colMap.name);
        const chestNo = getVal(colMap.chestNo);
        const teamRaw = getVal(colMap.team);
        const catRaw = getVal(colMap.category);
        const genderRaw = getVal(colMap.gender);
        const className = getVal(colMap.className);

        const errors = [];
        const warnings = [];

        if (!name) errors.push('Missing name');

        const matchedTeam = teamRaw ? teamLookup.get(teamRaw.toLowerCase()) : null;
        if (teamRaw && !matchedTeam) {
            errors.push(`Unknown team "${teamRaw}"`);
        } else if (!matchedTeam) {
            errors.push('Missing team');
        }

        const matchedCat = catRaw ? catLookup.get(catRaw.toLowerCase()) : null;
        if (catRaw && !matchedCat) {
            errors.push(`Unknown category "${catRaw}"`);
        } else if (!matchedCat) {
            errors.push('Missing category');
        }

        if (chestNo) {
            const chestKey = chestNo.toLowerCase();
            if (existingChests.has(chestKey)) {
                warnings.push(`Chest #${chestNo} already exists`);
            } else if (seenBatchChests.has(chestKey)) {
                warnings.push(`Duplicate chest #${chestNo} in paste`);
            }
            seenBatchChests.add(chestKey);
        }

        const status = errors.length > 0 ? 'error' : (warnings.length > 0 ? 'warning' : 'valid');

        rows.push({
            rowNumber: i + 1,
            status,
            errors,
            warnings,
            data: {
                name,
                chestNo,
                teamId: matchedTeam ? matchedTeam.id : '',
                teamName: matchedTeam ? matchedTeam.name : teamRaw,
                categoryId: matchedCat ? matchedCat.id : '',
                categoryName: matchedCat ? matchedCat.name : catRaw,
                gender: normalizeGenderValue(genderRaw),
                className
            }
        });
    }

    return {
        rows,
        validCount: rows.filter(r => r.status === 'valid').length,
        warningCount: rows.filter(r => r.status === 'warning').length,
        errorCount: rows.filter(r => r.status === 'error').length
    };
}

/**
 * Parses time strings like "09:30", "9:30 AM", "2:15 PM", "14:45" into minutes since midnight.
 */
export function parseTimeToMinutes(rawTime) {
    const str = String(rawTime || '').trim();
    if (!str) return null;
    const match = str.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
    if (!match) return null;
    let hours = parseInt(match[1], 10);
    const mins = parseInt(match[2], 10);
    const ampm = match[3] ? match[3].toUpperCase() : null;
    if (isNaN(hours) || isNaN(mins) || mins < 0 || mins > 59) return null;
    if (ampm) {
        if (hours < 1 || hours > 12) return null;
        if (ampm === 'PM' && hours !== 12) hours += 12;
        if (ampm === 'AM' && hours === 12) hours = 0;
    } else if (hours < 0 || hours > 23) {
        return null;
    }
    return hours * 60 + mins;
}

/**
 * Detects both stage-slot overlaps and double-booked students across concurrent stages.
 */
export function detectScheduleConflicts(schedules = [], participantsByProgram = new Map()) {
    const stageConflicts = [];
    const studentConflicts = [];

    const activeItems = (schedules || [])
        .filter(item => item && !item.isBreak && item.programId)
        .map(item => {
            const startMin = parseTimeToMinutes(item.startTime);
            const rawEnd = parseTimeToMinutes(item.endTime);
            const endMin = rawEnd !== null ? rawEnd : (startMin !== null ? startMin + 30 : null);
            return {
                ...item,
                dayKey: String(item.eventDate || item.dayLabel || 'Day 1').trim().toLowerCase(),
                stageKey: String(item.stageName || 'Main Stage').trim().toLowerCase(),
                startMin,
                endMin
            };
        })
        .filter(item => item.startMin !== null && item.endMin !== null && item.endMin > item.startMin);

    for (let i = 0; i < activeItems.length; i++) {
        for (let j = i + 1; j < activeItems.length; j++) {
            const a = activeItems[i];
            const b = activeItems[j];
            if (a.dayKey !== b.dayKey) continue;

            const overlaps = a.startMin < b.endMin && b.startMin < a.endMin;
            if (!overlaps) continue;

            if (a.stageKey === b.stageKey) {
                stageConflicts.push({
                    dayLabel: a.dayLabel || a.eventDate || 'Day 1',
                    stageName: a.stageName || 'Main Stage',
                    programA: { id: a.programId, name: a.programName, startTime: a.startTime, endTime: a.endTime },
                    programB: { id: b.programId, name: b.programName, startTime: b.startTime, endTime: b.endTime }
                });
            }

            if (a.programId !== b.programId && participantsByProgram && typeof participantsByProgram.get === 'function') {
                const listA = participantsByProgram.get(a.programId) || [];
                const listB = participantsByProgram.get(b.programId) || [];
                const mapA = new Map();
                listA.forEach(p => {
                    const key = p.studentId || p.chestNo;
                    if (key) mapA.set(String(key), p);
                });

                listB.forEach(p => {
                    const key = String(p.studentId || p.chestNo || '');
                    if (key && mapA.has(key)) {
                        studentConflicts.push({
                            studentId: p.studentId || key,
                            studentName: p.studentName || p.name || mapA.get(key)?.studentName || 'Student',
                            chestNo: p.chestNo || mapA.get(key)?.chestNo || '',
                            dayLabel: a.dayLabel || a.eventDate || 'Day 1',
                            programA: { id: a.programId, name: a.programName, stageName: a.stageName, startTime: a.startTime, endTime: a.endTime },
                            programB: { id: b.programId, name: b.programName, stageName: b.stageName, startTime: b.startTime, endTime: b.endTime }
                        });
                    }
                });
            }
        }
    }

    return {
        stageConflicts,
        studentConflicts,
        totalConflicts: stageConflicts.length + studentConflicts.length
    };
}

export function chunkOperations(items = [], chunkSize = 400) {
    const safeSize = Math.max(1, Math.min(450, Number(chunkSize) || 400));
    const chunks = [];
    for (let i = 0; i < items.length; i += safeSize) {
        chunks.push(items.slice(i, i + safeSize));
    }
    return chunks;
}

export function validateBackupPayload(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        return { valid: false, error: 'Backup file must be a JSON object.' };
    }
    if (!payload.collections || typeof payload.collections !== 'object' || Array.isArray(payload.collections)) {
        return { valid: false, error: 'Backup is missing the "collections" map.' };
    }
    const supportedKeys = ['teams', 'categories', 'students', 'programs', 'results', 'schedules', 'announcements', 'judges'];
    const summary = {};
    let totalDocs = 0;
    for (const key of supportedKeys) {
        const list = payload.collections[key];
        if (list !== undefined && !Array.isArray(list)) {
            return { valid: false, error: `Collection "${key}" must be an array.` };
        }
        const count = Array.isArray(list) ? list.length : 0;
        summary[key] = count;
        totalDocs += count;
    }
    if (totalDocs === 0) {
        return { valid: false, error: 'Backup contains zero restorable records.' };
    }
    return { valid: true, summary, totalDocs };
}

export const UI_ACCENT_PRESETS = Object.freeze({
    emerald: Object.freeze({ id: 'emerald', label: 'Emerald', swatch: '#059669' }),
    teal: Object.freeze({ id: 'teal', label: 'Teal', swatch: '#0D9488' }),
    cobalt: Object.freeze({ id: 'cobalt', label: 'Cobalt', swatch: '#2563EB' }),
    slate: Object.freeze({ id: 'slate', label: 'Slate', swatch: '#334155' })
});

export const DEFAULT_UI_ENGINE = Object.freeze({
    accentPreset: 'emerald',
    glassBlurPx: 16,
    specularLevel: 'crisp',
    ambientOrbs: true
});

export function computeConcentricRadius(outerRadiusPx, paddingPx) {
    const outer = Number(outerRadiusPx) || 0;
    const pad = Math.max(0, Number(paddingPx) || 0);
    return Math.max(6, Math.round(outer - pad));
}

export function resolveUiEngineConfig(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return { ...DEFAULT_UI_ENGINE };
    }
    const accent = typeof raw.accentPreset === 'string' && raw.accentPreset in UI_ACCENT_PRESETS
        ? raw.accentPreset
        : DEFAULT_UI_ENGINE.accentPreset;
    const blurRaw = Number(raw.glassBlurPx);
    const glassBlurPx = Number.isFinite(blurRaw)
        ? Math.max(0, Math.min(28, Math.round(blurRaw)))
        : DEFAULT_UI_ENGINE.glassBlurPx;
    const specular = ['off', 'subtle', 'crisp'].includes(raw.specularLevel)
        ? raw.specularLevel
        : DEFAULT_UI_ENGINE.specularLevel;
    const ambientOrbs = typeof raw.ambientOrbs === 'boolean'
        ? raw.ambientOrbs
        : DEFAULT_UI_ENGINE.ambientOrbs;
    return { accentPreset: accent, glassBlurPx, specularLevel: specular, ambientOrbs };
}

export function mergeUiEngineOverrides(defaults, overrides) {
    const base = resolveUiEngineConfig(defaults);
    if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) return base;
    const merged = { ...base };
    if (typeof overrides.accentPreset === 'string' && overrides.accentPreset in UI_ACCENT_PRESETS) {
        merged.accentPreset = overrides.accentPreset;
    }
    if (overrides.glassBlurPx !== undefined && overrides.glassBlurPx !== null && Number.isFinite(Number(overrides.glassBlurPx))) {
        merged.glassBlurPx = Math.max(0, Math.min(28, Math.round(Number(overrides.glassBlurPx))));
    }
    if (['off', 'subtle', 'crisp'].includes(overrides.specularLevel)) {
        merged.specularLevel = overrides.specularLevel;
    }
    if (typeof overrides.ambientOrbs === 'boolean') {
        merged.ambientOrbs = overrides.ambientOrbs;
    }
    return merged;
}

export const DEFAULT_PLATFORM_HOME = Object.freeze({
    showHostedCount: false,
    showHostedDirectory: false,
    heroTitle: 'Festival operations, made effortless.',
    heroSubtitle: 'A clean, fast workspace for live scoreboards, stage judging, and instant result publishing across every device.',
    aboutSummary: 'Designed for organizers, teachers, and judges to score, verify, and publish cultural and arts festivals from one responsive portal—even on slow venue connections.',
    featuredSlug: '',
    ...DEFAULT_UI_ENGINE
});

export function resolvePlatformHomeConfig(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return { ...DEFAULT_PLATFORM_HOME };
    }
    const clamp = (val, max, fallback) => {
        if (typeof val !== 'string') return fallback;
        const trimmed = val.trim();
        return trimmed ? trimmed.slice(0, max) : fallback;
    };
    const rawSlug = typeof raw.featuredSlug === 'string' ? slugifyFestName(raw.featuredSlug).slice(0, 64) : '';
    const ui = resolveUiEngineConfig(raw);
    return {
        showHostedCount: raw.showHostedCount === true,
        showHostedDirectory: raw.showHostedDirectory === true,
        heroTitle: clamp(raw.heroTitle, 90, DEFAULT_PLATFORM_HOME.heroTitle),
        heroSubtitle: typeof raw.heroSubtitle === 'string'
            ? raw.heroSubtitle.trim().slice(0, 240)
            : DEFAULT_PLATFORM_HOME.heroSubtitle,
        aboutSummary: typeof raw.aboutSummary === 'string'
            ? raw.aboutSummary.trim().slice(0, 400)
            : DEFAULT_PLATFORM_HOME.aboutSummary,
        featuredSlug: rawSlug,
        ...ui
    };
}

export function filterPublicDirectory(fests = [], query = '') {
    const q = String(query || '').trim().toLowerCase();
    return (Array.isArray(fests) ? fests : []).filter(f => {
        if (!f || !f.slug) return false;
        if (f.status && f.status !== 'active') return false;
        if (f.hiddenFromHome === true) return false;
        if (!q) return true;
        const hay = `${f.name || ''} ${f.festivalTitle || ''} ${f.slug || ''} ${f.location || ''} ${f.instituteType || ''}`.toLowerCase();
        return hay.includes(q);
    });
}

export function resolveFeaturedFest(fests = [], featuredSlug = '') {
    const slug = slugifyFestName(featuredSlug || '');
    if (!slug) return null;
    const match = (Array.isArray(fests) ? fests : []).find(
        f => f && slugifyFestName(f.slug || '') === slug && f.status === 'active' && f.hiddenFromHome !== true
    );
    return match || null;
}

export function fuzzyScore(query, target) {
    const q = String(query || '').trim().toLowerCase();
    const t = String(target || '').toLowerCase();
    if (!q) return 1;
    if (!t) return 0;
    if (t === q) return 120;
    if (t.startsWith(q)) return 95;
    const subIdx = t.indexOf(q);
    if (subIdx !== -1) return 75 - Math.min(subIdx, 30);

    let qi = 0;
    let streak = 0;
    let score = 0;
    for (let ti = 0; ti < t.length && qi < q.length; ti++) {
        if (t[ti] === q[qi]) {
            qi++;
            streak++;
            score += 4 + streak * 2;
        } else {
            streak = 0;
        }
    }
    return qi === q.length ? score : 0;
}

export function findNextPendingItem(items = [], currentId = null, isDoneFn = () => false) {
    if (!Array.isArray(items) || items.length === 0) return null;
    const startIdx = currentId !== null
        ? items.findIndex(item => item && String(item.id) === String(currentId))
        : -1;
    for (let offset = 1; offset <= items.length; offset++) {
        const candidate = items[(startIdx + offset + items.length) % items.length];
        if (candidate && !isDoneFn(candidate) && String(candidate.id) !== String(currentId)) {
            return candidate;
        }
    }
    return null;
}

export function evaluateVerticalTopSwipe({ startY = 0, endY = 0, threshold = 28 } = {}) {
    const start = Number(startY);
    const end = Number(endY);
    const minDist = Math.max(8, Number(threshold) || 28);
    if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
    const deltaY = end - start;
    if (deltaY <= -minDist) return 'collapse';
    if (deltaY >= minDist) return 'expand';
    return null;
}

export function mapWheelToHorizontalDelta({ deltaY = 0, deltaX = 0 } = {}) {
    const dy = Number(deltaY) || 0;
    const dx = Number(deltaX) || 0;
    if (Math.abs(dx) >= Math.abs(dy)) return 0;
    return dy;
}
