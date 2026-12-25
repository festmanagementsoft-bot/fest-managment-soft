import test from 'node:test';
import assert from 'node:assert/strict';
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
