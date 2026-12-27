import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  slugifyFestName,
  resolveSlugFromPathname,
  normalizeRole,
  hasSuperAdminAccess,
  hasFestAccess,
  parseBulkStudentsText,
  detectScheduleConflicts,
  chunkOperations,
  validateBackupPayload,
  escapeHTML,
  safeUrl,
  safeJsonParse,
  debounce,
  formatErrorMessage,
  DEFAULT_UI_ENGINE,
  computeConcentricRadius,
  resolveUiEngineConfig,
  mergeUiEngineOverrides,
  DEFAULT_PLATFORM_HOME,
  resolvePlatformHomeConfig,
  filterPublicDirectory,
  resolveFeaturedFest,
  fuzzyScore,
  findNextPendingItem,
  evaluateVerticalTopSwipe,
  mapWheelToHorizontalDelta,
} from '../../public/melad/js/core-utils.js';

test('slugifyFestName and resolveSlugFromPathname handle clean festival URLs', () => {
  assert.equal(slugifyFestName('Hidayathussibiyan Madrasa'), 'hidayathussibiyan-madrasa');
  assert.equal(slugifyFestName('admin'), 'fest');
  assert.equal(resolveSlugFromPathname('/hidayathussibiyan'), 'hidayathussibiyan');
  assert.equal(resolveSlugFromPathname('/darul-huda-2026'), 'darul-huda-2026');
  assert.equal(resolveSlugFromPathname('/'), null);
  assert.equal(resolveSlugFromPathname('/admin'), null);
  assert.equal(resolveSlugFromPathname('/pages/admin-dashboard.html'), null);
});

test('role permission helpers separate Teacher full fest access from Super Admin access', () => {
  const teacher = { role: 'teacher', instituteId: 'inst_1' };
  const admin = { role: 'admin', instituteId: 'inst_1' };
  const superAdmin = { role: 'super_admin', instituteId: 'inst_1' };
  const none = { role: 'none' };

  assert.equal(normalizeRole('Teacher'), 'teacher');
  assert.equal(hasFestAccess(teacher), true);
  assert.equal(hasSuperAdminAccess(teacher), false);
  assert.equal(hasFestAccess(admin), true);
  assert.equal(hasSuperAdminAccess(admin), false);
  assert.equal(hasFestAccess(superAdmin), true);
  assert.equal(hasSuperAdminAccess(superAdmin), true);
  assert.equal(hasFestAccess(none), false);
});

test('parseBulkStudentsText parses Excel TSV and flags duplicates or unknown refs', () => {
  const teams = [{ id: 't1', name: 'Falah', code: 'FL' }];
  const cats = [{ id: 'c1', name: 'Junior', code: 'JR' }];
  const existing = [{ id: 's0', name: 'Existing Student', chestNo: '101' }];

  const input = [
    'Name\tChest No\tTeam\tCategory\tGender\tClass',
    'Ahmad Ali\t102\tFalah\tJunior\tBoys\t5A',
    'Duplicate Chest\t101\tFL\tJR\tM\t4B',
    'Bad Team\t103\tMissingTeam\tJunior\tGirls\t6A',
  ].join('\n');

  const res = parseBulkStudentsText(input, teams, cats, existing);
  assert.equal(res.rows.length, 3);
  assert.equal(res.validCount, 1);
  assert.equal(res.warningCount, 1);
  assert.equal(res.errorCount, 1);
  assert.equal(res.rows[0].data.teamId, 't1');
  assert.equal(res.rows[0].data.categoryId, 'c1');
  assert.equal(res.rows[1].data.gender, 'Boys');
  assert.match(res.rows[1].warnings[0], /already exists/);
  assert.match(res.rows[2].errors[0], /Unknown team/);
});

test('detectScheduleConflicts flags overlapping stage times and double-booked students', () => {
  const schedules = [
    { programId: 'p1', programName: 'Speech', stageName: 'Stage 1', dayLabel: 'Day 1', startTime: '09:00', endTime: '10:00' },
    { programId: 'p2', programName: 'Quiz', stageName: 'Stage 1', dayLabel: 'Day 1', startTime: '09:30', endTime: '10:30' },
    { programId: 'p3', programName: 'Poetry', stageName: 'Stage 2', dayLabel: 'Day 1', startTime: '09:45', endTime: '10:15' },
  ];
  const partMap = new Map([
    ['p1', [{ studentId: 'st1', studentName: 'Zayd', chestNo: '201' }]],
    ['p2', []],
    ['p3', [{ studentId: 'st1', studentName: 'Zayd', chestNo: '201' }]],
  ]);

  const report = detectScheduleConflicts(schedules, partMap);
  assert.equal(report.stageConflicts.length, 1);
  assert.equal(report.studentConflicts.length, 1);
  assert.equal(report.studentConflicts[0].studentName, 'Zayd');
});

test('chunkOperations enforces Firestore batch limit <= 450 and validateBackupPayload rejects corrupt payloads', () => {
  const items = Array.from({ length: 910 }, (_, i) => i);
  const chunks = chunkOperations(items, 500); // clamped to 450
  assert.equal(chunks.length, 3);
  assert.equal(chunks[0].length, 450);
  assert.equal(chunks[2].length, 10);

  assert.equal(validateBackupPayload(null).valid, false);
  assert.equal(validateBackupPayload({ collections: { teams: [] } }).valid, false);
  assert.equal(validateBackupPayload({ collections: { teams: [{ id: 't1', name: 'A' }] } }).valid, true);
});

test('escapeHTML, safeUrl, safeJsonParse, and formatErrorMessage harden untrusted input', () => {
  assert.equal(escapeHTML(`<img src=x onerror="alert('xss')">`), '&lt;img src=x onerror=&quot;alert(&#39;xss&#39;)&quot;&gt;');
  assert.equal(escapeHTML(null), '');
  assert.equal(safeUrl('javascript:alert(1)'), '');
  assert.equal(safeUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(safeUrl('https://example.com/fest'), 'https://example.com/fest');
  assert.equal(safeUrl('/hidayathussibiyan'), '/hidayathussibiyan');
  assert.deepEqual(safeJsonParse('{"ok":true}', null), { ok: true });
  assert.equal(safeJsonParse('{broken', 'fallback'), 'fallback');
  assert.equal(formatErrorMessage({ code: 'permission-denied' }), 'You do not have permission to perform this action.');
  assert.equal(formatErrorMessage(null, 'Custom fallback'), 'Custom fallback');
});

test('debounce coalesces rapid calls and supports cancel', async () => {
  let calls = 0;
  let lastVal = '';
  const fn = debounce((v: string) => {
    calls += 1;
    lastVal = v;
  }, 20);
  fn('a');
  fn('ab');
  fn('abc');
  await new Promise((r) => setTimeout(r, 45));
  assert.equal(calls, 1);
  assert.equal(lastVal, 'abc');

  fn('cancelled');
  fn.cancel();
  await new Promise((r) => setTimeout(r, 35));
  assert.equal(calls, 1);
});

test('resolvePlatformHomeConfig defaults to private posture and sanitizes invalid values', () => {
  const empty = resolvePlatformHomeConfig(null);
  assert.equal(empty.showHostedCount, false);
  assert.equal(empty.showHostedDirectory, false);
  assert.equal(empty.featuredSlug, '');
  assert.equal(empty.heroTitle, DEFAULT_PLATFORM_HOME.heroTitle);

  const custom = resolvePlatformHomeConfig({
    showHostedCount: true,
    showHostedDirectory: false,
    heroTitle: '  School Arts Hub  ',
    featuredSlug: 'Hidayathussibiyan!',
  });
  assert.equal(custom.showHostedCount, true);
  assert.equal(custom.showHostedDirectory, false);
  assert.equal(custom.heroTitle, 'School Arts Hub');
  assert.equal(custom.featuredSlug, 'hidayathussibiyan');
});

test('filterPublicDirectory and resolveFeaturedFest respect hiddenFromHome and active status', () => {
  const list = [
    { slug: 'alpha', name: 'Alpha Fest', status: 'active', hiddenFromHome: false },
    { slug: 'secret', name: 'Secret Fest', status: 'active', hiddenFromHome: true },
    { slug: 'paused', name: 'Paused Fest', status: 'inactive', hiddenFromHome: false },
    { slug: 'beta', name: 'Beta Fest', status: 'active' },
  ];
  const visible = filterPublicDirectory(list);
  assert.deepEqual(visible.map((f: { slug: string }) => f.slug), ['alpha', 'beta']);
  assert.equal(filterPublicDirectory(list, 'beta').length, 1);
  assert.equal(resolveFeaturedFest(list, 'alpha')?.slug, 'alpha');
  assert.equal(resolveFeaturedFest(list, 'secret'), null);
  assert.equal(resolveFeaturedFest(list, 'paused'), null);
});

test('fuzzyScore ranks exact and prefix matches above loose matches and findNextPendingItem skips completed items', () => {
  assert.ok(fuzzyScore('mark', 'Mark Entry') > fuzzyScore('mark', 'Remarkable Parks'));
  assert.equal(fuzzyScore('xyz', 'Mark Entry'), 0);

  const items = [
    { id: '1', name: 'Quiz', published: true },
    { id: '2', name: 'Speech', published: false },
    { id: '3', name: 'Essay', published: false },
  ];
  const next = findNextPendingItem(items, '1', (item: { published: boolean }) => item.published);
  assert.equal(next?.id, '2');
  assert.equal(findNextPendingItem(items, '2', (item: { published: boolean }) => item.published)?.id, '3');
  assert.equal(findNextPendingItem([items[0]], null, (item: { published: boolean }) => item.published), null);
});

test('computeConcentricRadius enforces optical concentric math with 6px floor', () => {
  assert.equal(computeConcentricRadius(24, 8), 16);
  assert.equal(computeConcentricRadius(20, 12), 8);
  assert.equal(computeConcentricRadius(12, 10), 6);
  assert.equal(computeConcentricRadius(10, -4), 10);
});

test('resolveUiEngineConfig and mergeUiEngineOverrides clamp blur and reject invalid enums', () => {
  const defaults = resolveUiEngineConfig(null);
  assert.deepEqual(defaults, DEFAULT_UI_ENGINE);

  const clamped = resolveUiEngineConfig({
    accentPreset: 'neon-pink',
    glassBlurPx: 99,
    specularLevel: 'ultra',
    ambientOrbs: 'yes',
  });
  assert.equal(clamped.accentPreset, 'emerald');
  assert.equal(clamped.glassBlurPx, 28);
  assert.equal(clamped.specularLevel, 'crisp');
  assert.equal(clamped.ambientOrbs, true);

  const merged = mergeUiEngineOverrides(
    { accentPreset: 'teal', glassBlurPx: 12, specularLevel: 'subtle', ambientOrbs: true },
    { accentPreset: 'cobalt', glassBlurPx: -5, ambientOrbs: false }
  );
  assert.deepEqual(merged, {
    accentPreset: 'cobalt',
    glassBlurPx: 0,
    specularLevel: 'subtle',
    ambientOrbs: false,
  });

  const mergedInvalid = mergeUiEngineOverrides(merged, { accentPreset: 'invalid', specularLevel: 'bad' });
  assert.equal(mergedInvalid.accentPreset, 'cobalt');
  assert.equal(mergedInvalid.specularLevel, 'subtle');
});

import fs from 'node:fs';
import path from 'node:path';
import { UI_ICON_NAMES, uiIcon } from '../../public/melad/js/icon-registry.js';

test('resolvePlatformHomeConfig preserves valid UI Engine Studio defaults', () => {
  const cfg = resolvePlatformHomeConfig({
    showHostedCount: true,
    accentPreset: 'slate',
    glassBlurPx: 22,
    specularLevel: 'off',
    ambientOrbs: false,
  });
  assert.equal(cfg.showHostedCount, true);
  assert.equal(cfg.accentPreset, 'slate');
  assert.equal(cfg.glassBlurPx, 22);
  assert.equal(cfg.specularLevel, 'off');
  assert.equal(cfg.ambientOrbs, false);
});

test('UI_ICON_NAMES covers every admin icon key and uiIcon produces custom duotone squircle SVG markup', () => {
  const required = [
    'eye', 'dashboard', 'megaphone', 'teams', 'students', 'programs',
    'judges', 'judge', 'layers', 'users', 'user', 'bolt', 'stage',
    'clipboard', 'download', 'sun', 'moon', 'pin', 'calendar', 'filter',
    'sparkles', 'palette', 'unlock', 'building', 'more', 'close', 'printer'
  ];
  for (const name of required) {
    assert.ok(UI_ICON_NAMES.includes(name), `Missing required icon: ${name}`);
    const framed = uiIcon(name, { size: 18, frame: true });
    assert.ok(framed.startsWith('<svg '), `${name} should start with <svg`);
    assert.ok(framed.includes(`data-ui-icon="${name}"`), `${name} missing data-ui-icon attribute`);
    assert.ok(framed.includes('rx="6.2"'), `${name} framed output missing squircle plate`);
  }

  const eyeUnframed = uiIcon('eye', { size: 15, frame: false });
  assert.ok(!eyeUnframed.includes('rx="6.2"'), 'Unframed icon must omit squircle plate');
  assert.ok(eyeUnframed.includes('viewBox="0 0 24 24"'), 'Icon must declare 24x24 viewBox');
});

test('Admin & Super Admin HTML and JS modules reference only valid icons and contain zero Heroicons or &times; closes', () => {
  const defined = new Set(UI_ICON_NAMES);
  const root = process.cwd();
  const jsDir = path.join(root, 'public/melad/js');
  const skipFiles = new Set([
    'certificate-testing.js',
    'public-results.js',
    'public-results-hub.js',
    'judge-portal.js',
    'leader-portal.js',
    'live-display.js',
  ]);

  for (const file of fs.readdirSync(jsDir).filter((f) => f.endsWith('.js') && !skipFiles.has(f))) {
    const content = fs.readFileSync(path.join(jsDir, file), 'utf8');
    if (file !== 'icon-registry.js' && file !== 'theme-controller.js') {
      assert.equal(content.includes('heroicons'), false, `${file} contains heroicons reference`);
    }
    for (const match of content.matchAll(/uiIcon\(\s*['"]([a-zA-Z0-9_]+)['"]/g)) {
      assert.ok(defined.has(match[1]), `${file} references undefined icon '${match[1]}'`);
    }
  }

  for (const relHtml of ['public/melad/pages/admin-dashboard.html', 'public/melad/pages/super-admin.html']) {
    const html = fs.readFileSync(path.join(root, relHtml), 'utf8');
    assert.equal(html.includes('heroicons'), false, `${relHtml} contains heroicons reference`);
    assert.equal(html.includes('&times;'), false, `${relHtml} contains &times; modal close`);
    for (const match of html.matchAll(/data-ui-glyph="([a-zA-Z0-9_]+)"/g)) {
      assert.ok(defined.has(match[1]), `${relHtml} references undefined glyph '${match[1]}'`);
    }
  }
});

import { execFileSync } from 'node:child_process';

test('ui-engine.css defines light and dark tokens for all four accent presets', () => {
  const cssDir = path.join(process.cwd(), 'public/melad/css');
  const raw = fs.readFileSync(path.join(cssDir, 'ui-engine.css'), 'utf8');
  const imported = [...raw.matchAll(/@import\s+url\(["'](.+?)["']\);/g)]
    .map((m) => fs.readFileSync(path.join(cssDir, m[1]), 'utf8'))
    .join('\n');
  const css = imported || raw;
  for (const accent of ['emerald', 'teal', 'cobalt', 'slate']) {
    assert.ok(css.includes(`[data-ui-accent="${accent}"]`), `Missing light accent rule for ${accent}`);
    assert.ok(css.includes(`html.dark[data-ui-accent="${accent}"]`), `Missing dark accent rule for ${accent}`);
  }
  assert.ok(css.includes('--geo-accent:'), 'Missing --geo-accent token bridge');
  assert.ok(css.includes('--geo-surface:'), 'Missing --geo-surface token bridge');
});

test('all melad JS modules parse cleanly with zero syntax errors', () => {
  const jsDir = path.join(process.cwd(), 'public/melad/js');
  for (const file of fs.readdirSync(jsDir).filter((f) => f.endsWith('.js'))) {
    execFileSync(process.execPath, ['--check', path.join(jsDir, file)], { stdio: 'pipe' });
  }
});

test('menu icon renders a standard three-line hamburger button glyph', () => {
  const svg = uiIcon('menu', { size: 22, frame: false });
  assert.ok(svg.includes('M4 7H20'), 'Missing top hamburger bar');
  assert.ok(svg.includes('M4 12H20'), 'Missing middle hamburger bar');
  assert.ok(svg.includes('M4 17H20'), 'Missing bottom hamburger bar');
});

test('evaluateVerticalTopSwipe and mapWheelToHorizontalDelta resolve desktop gestures cleanly', () => {
  assert.equal(evaluateVerticalTopSwipe({ startY: 120, endY: 80, threshold: 26 }), 'collapse');
  assert.equal(evaluateVerticalTopSwipe({ startY: 80, endY: 120, threshold: 26 }), 'expand');
  assert.equal(evaluateVerticalTopSwipe({ startY: 100, endY: 112, threshold: 26 }), null);
  assert.equal(evaluateVerticalTopSwipe({ startY: NaN, endY: 10, threshold: 26 }), null);

  assert.equal(mapWheelToHorizontalDelta({ deltaY: 60, deltaX: 0 }), 60);
  assert.equal(mapWheelToHorizontalDelta({ deltaY: -45, deltaX: 10 }), -45);
  assert.equal(mapWheelToHorizontalDelta({ deltaY: 10, deltaX: 40 }), 0);
});

import { runWithViewTransition } from '../../public/melad/js/speed-engine.js';

test('runWithViewTransition handles skipped/aborted ViewTransition rejections and avoids invalid states', async () => {
  const prevDocument = globalThis.document;
  const prevWindow = globalThis.window;
  const skippedErr = Object.assign(new Error('Transition was skipped'), { name: 'AbortError' });
  const abortedErr = Object.assign(new Error('Transition was aborted because of invalid state'), { name: 'InvalidStateError' });
  let calls = 0;
  let startCount = 0;

  try {
    // Same-window context (not an iframe)
    const fakeWin = {} as Window;
    (fakeWin as { self: unknown; top: unknown }).self = fakeWin;
    (fakeWin as { self: unknown; top: unknown }).top = fakeWin;
    globalThis.window = fakeWin;

    globalThis.document = {
      hidden: false,
      visibilityState: 'visible',
      documentElement: { getAttribute: () => 'spring' },
      startViewTransition: (cb) => {
        startCount += 1;
        cb();
        return {
          ready: Promise.reject(skippedErr),
          finished: Promise.reject(abortedErr),
          updateCallbackDone: Promise.reject(abortedErr),
        };
      },
    } as unknown as Document;

    runWithViewTransition(() => {
      calls += 1;
    });
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(calls, 1);
    assert.equal(startCount, 1);

    // Concurrent transition skips startViewTransition instead of aborting the active one
    let releaseFirst: (() => void) | null = null;
    globalThis.document = {
      hidden: false,
      visibilityState: 'visible',
      documentElement: { getAttribute: () => 'spring' },
      startViewTransition: (cb) => {
        startCount += 1;
        cb();
        return {
          ready: Promise.resolve(),
          updateCallbackDone: Promise.resolve(),
          finished: new Promise<void>((resolve) => {
            releaseFirst = resolve;
          }),
        };
      },
    } as unknown as Document;

    runWithViewTransition(() => {
      calls += 1;
    });
    runWithViewTransition(() => {
      calls += 1;
    });
    assert.equal(calls, 3);
    assert.equal(startCount, 2);
    releaseFirst?.();
    await new Promise((r) => setTimeout(r, 15));

    // Falls back immediately when tab is hidden or visibilityState is non-visible
    globalThis.document = {
      hidden: false,
      visibilityState: 'prerender',
      documentElement: { getAttribute: () => 'spring' },
      startViewTransition: () => {
        throw new Error('should not be called while not visible');
      },
    } as unknown as Document;

    runWithViewTransition(() => {
      calls += 1;
    });
    assert.equal(calls, 4);

    // Falls back immediately inside an embedded iframe
    globalThis.window = { self: {}, top: {} } as unknown as Window;
    globalThis.document = {
      hidden: false,
      visibilityState: 'visible',
      documentElement: { getAttribute: () => 'spring' },
      startViewTransition: () => {
        throw new Error('should not be called inside iframe');
      },
    } as unknown as Document;

    runWithViewTransition(() => {
      calls += 1;
    });
    assert.equal(calls, 5);

    // Cross-document auto @view-transition rule must remain disabled to avoid invalid-state aborts
    const tokensCss = fs.readFileSync(path.resolve('public/melad/css/engine/tokens.css'), 'utf8');
    assert.equal(/@view-transition\s*\{[^}]*navigation\s*:\s*auto/i.test(tokensCss), false);
  } finally {
    globalThis.document = prevDocument;
    globalThis.window = prevWindow;
  }
});
