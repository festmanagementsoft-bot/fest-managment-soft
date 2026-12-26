/**
 * Shared Runtime Guard — Structured Logging, Firestore Error Context,
 * Payload Sanitization, Retry Helper & Safe Event Delegation.
 * Runs in both browser ESM modules and Node unit tests.
 */

export const OperationType = Object.freeze({
    CREATE: 'create',
    UPDATE: 'update',
    DELETE: 'delete',
    LIST: 'list',
    GET: 'get',
    WRITE: 'write'
});

function isDebugEnabled() {
    try {
        if (typeof window === 'undefined') return false;
        return window.localStorage?.getItem('fms_debug') === '1';
    } catch (_) {
        return false;
    }
}

export function createLogger(scope = 'fms') {
    const prefix = `[${scope}]`;
    return Object.freeze({
        debug(...args) {
            if (isDebugEnabled()) {
                console.info(prefix, ...args);
            }
        },
        info(...args) {
            if (isDebugEnabled()) {
                console.info(prefix, ...args);
            }
        },
        warn(...args) {
            console.warn(prefix, ...args);
        },
        error(...args) {
            console.error(prefix, ...args);
        }
    });
}

export function buildFirestoreErrorInfo(error, operationType = OperationType.GET, path = null, authUser = null) {
    return {
        error: error instanceof Error ? error.message : String(error),
        operationType: Object.values(OperationType).includes(operationType)
            ? operationType
            : OperationType.GET,
        path: path ? String(path) : null,
        authInfo: {
            userId: authUser?.uid ?? null,
            email: authUser?.email ?? null,
            emailVerified: authUser?.emailVerified ?? null,
            isAnonymous: authUser?.isAnonymous ?? null,
            tenantId: authUser?.tenantId ?? null,
            providerInfo: Array.isArray(authUser?.providerData)
                ? authUser.providerData.map(provider => ({
                    providerId: provider?.providerId ?? null,
                    email: provider?.email ?? null
                }))
                : []
        }
    };
}

export function handleFirestoreError(error, operationType = OperationType.GET, path = null, authUser = null) {
    const info = buildFirestoreErrorInfo(error, operationType, path, authUser);
    const serialized = JSON.stringify(info);
    console.error('Firestore Error:', serialized);
    throw new Error(serialized);
}

export function isQuotaError(error) {
    const msg = String(error?.message || error || '').toLowerCase();
    const code = String(error?.code || '').toLowerCase();
    return code === 'resource-exhausted' || msg.includes('quota exceeded') || msg.includes('free daily');
}

export function isTransientError(error) {
    if (isQuotaError(error)) return false;
    const code = String(error?.code || '').toLowerCase();
    return code === 'unavailable' || code === 'deadline-exceeded' || code === 'aborted';
}

export async function withRetry(fn, { retries = 2, baseDelayMs = 250 } = {}) {
    const maxAttempts = Math.max(1, Number(retries) + 1);
    let lastError;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        try {
            return await fn(attempt);
        } catch (err) {
            lastError = err;
            if (attempt >= maxAttempts - 1 || !isTransientError(err)) {
                throw err;
            }
            const delay = Math.min(2500, baseDelayMs * Math.pow(2, attempt));
            await new Promise(resolve => setTimeout(resolve, delay));
        }
    }
    throw lastError;
}

export function clampString(value, maxLength, fallback = '') {
    const text = String(value ?? '').trim();
    if (!text) return fallback;
    return text.slice(0, Math.max(0, Number(maxLength) || 0));
}

export function clampNumber(value, min = 0, max = 1000000, fallback = 0) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
}

export const TENANT_LIMITS = Object.freeze({
    id: 128,
    name: 140,
    chestNo: 30,
    className: 60,
    notes: 300,
    title: 160,
    category: 60,
    date: 30,
    maxFinanceAmount: 100000000,
    maxTeamPoints: 5000,
    email: 160
});

export function sanitizeStudentPayload(input = {}) {
    const gender = ['Boys', 'Girls', 'Other'].includes(input.gender) ? input.gender : 'Boys';
    return {
        ...input,
        name: clampString(input.name, 120),
        chestNo: clampString(input.chestNo, TENANT_LIMITS.chestNo),
        className: clampString(input.className, TENANT_LIMITS.className),
        gender
    };
}

export function sanitizeFinancePayload(input = {}) {
    const type = input.type === 'income' ? 'income' : 'expense';
    const base = {
        ...input,
        type,
        category: clampString(input.category, TENANT_LIMITS.category, 'General'),
        amount: clampNumber(input.amount, 0, TENANT_LIMITS.maxFinanceAmount, 0),
        date: clampString(input.date, TENANT_LIMITS.date)
    };
    if ('title' in input) base.title = clampString(input.title, TENANT_LIMITS.name);
    if ('notes' in input) base.notes = clampString(input.notes, TENANT_LIMITS.notes);
    if ('remarks' in input) base.remarks = clampString(input.remarks, 500);
    return base;
}

export function sanitizeAnnouncementPayload(input = {}) {
    const allowedCategories = ['General', 'Schedule', 'Results', 'Urgent'];
    return {
        ...input,
        title: clampString(input.title, TENANT_LIMITS.title),
        body: clampString(input.body, 2500),
        category: allowedCategories.includes(input.category) ? input.category : 'General',
        dateLabel: clampString(input.dateLabel, 60),
        pinned: Boolean(input.pinned),
        published: Boolean(input.published)
    };
}

export function validateTenantId(id) {
    const value = String(id ?? '').trim();
    return /^[a-zA-Z0-9_-]{1,128}$/.test(value);
}

export function delegateEvent(root, eventType, selector, handler) {
    if (!root || typeof root.addEventListener !== 'function') return () => {};
    const listener = (event) => {
        const match = event.target?.closest?.(selector);
        if (match && root.contains(match)) {
            handler(event, match);
        }
    };
    root.addEventListener(eventType, listener);
    return () => root.removeEventListener(eventType, listener);
}

export function batchAppendFragment(container, nodes = []) {
    if (!container || typeof document === 'undefined') return;
    const fragment = document.createDocumentFragment();
    for (const node of nodes) {
        if (node) fragment.appendChild(node);
    }
    container.appendChild(fragment);
}

export async function runConnectionCheck(db, getDocFromServerFn, docFn) {
    try {
        if (!db || typeof getDocFromServerFn !== 'function' || typeof docFn !== 'function') {
            return { ok: false, offline: false };
        }
        await getDocFromServerFn(docFn(db, 'test', 'connection'));
        return { ok: true, offline: false };
    } catch (error) {
        const msg = String(error?.message || '').toLowerCase();
        const isOffline = msg.includes('the client is offline');
        if (isOffline) {
            console.error('Please check your Firebase configuration.');
        }
        return { ok: false, offline: isOffline, error };
    }
}
