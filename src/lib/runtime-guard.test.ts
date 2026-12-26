import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  OperationType,
  createLogger,
  buildFirestoreErrorInfo,
  handleFirestoreError,
  isQuotaError,
  isTransientError,
  withRetry,
  clampString,
  clampNumber,
  sanitizeStudentPayload,
  sanitizeFinancePayload,
  sanitizeAnnouncementPayload,
  validateTenantId,
  runConnectionCheck,
} from '../../public/melad/js/runtime-guard.js';

test('runtime-guard builds structured Firestore error payloads and throws serialized JSON', () => {
  const info = buildFirestoreErrorInfo(new Error('Missing permission'), OperationType.UPDATE, 'institutes/a/teams/t1', {
    uid: 'u1',
    email: 'admin@example.com',
    emailVerified: true,
    isAnonymous: false,
    providerData: [{ providerId: 'google.com', email: 'admin@example.com' }],
  });
  assert.equal(info.operationType, 'update');
  assert.equal(info.path, 'institutes/a/teams/t1');
  assert.equal(info.authInfo.userId, 'u1');
  assert.equal(info.authInfo.providerInfo[0].providerId, 'google.com');

  const prevErr = console.error;
  console.error = () => {};
  try {
    assert.throws(
      () => handleFirestoreError(new Error('Denied'), 'invalid-op', 'x/y', { uid: 'u2' }),
      (err: Error) => {
        const parsed = JSON.parse(err.message);
        assert.equal(parsed.operationType, 'get');
        assert.equal(parsed.path, 'x/y');
        assert.equal(parsed.authInfo.userId, 'u2');
        return true;
      },
    );
  } finally {
    console.error = prevErr;
  }
});

test('isQuotaError, isTransientError, and withRetry handle transient retries cleanly', async () => {
  assert.equal(isQuotaError({ code: 'resource-exhausted' }), true);
  assert.equal(isQuotaError({ message: 'Quota exceeded for project' }), true);
  assert.equal(isTransientError({ code: 'unavailable' }), true);
  assert.equal(isTransientError({ code: 'resource-exhausted' }), false);

  let attempts = 0;
  const result = await withRetry(
    async () => {
      attempts += 1;
      if (attempts < 2) throw Object.assign(new Error('Temporary'), { code: 'unavailable' });
      return 'ok';
    },
    { retries: 2, baseDelayMs: 5 },
  );
  assert.equal(result, 'ok');
  assert.equal(attempts, 2);

  await assert.rejects(
    () =>
      withRetry(
        async () => {
          throw Object.assign(new Error('Quota'), { code: 'resource-exhausted' });
        },
        { retries: 3, baseDelayMs: 5 },
      ),
    /Quota/,
  );
});

test('payload sanitizers and validateTenantId clamp bounds and reject bad values', () => {
  assert.equal(clampString('  hello world  ', 5), 'hello');
  assert.equal(clampNumber('NaN', 0, 100, 7), 7);
  assert.equal(clampNumber(999, 0, 100, 0), 100);
  assert.equal(validateTenantId('inst_2026-alpha'), true);
  assert.equal(validateTenantId('../secret'), false);
  assert.equal(validateTenantId(''), false);

  const student = sanitizeStudentPayload({ name: '  A'.repeat(200), gender: 'Invalid', chestNo: '  12345  ' });
  assert.equal(student.gender, 'Boys');
  assert.ok(student.name.length <= 120);
  assert.equal(student.chestNo, '12345');

  const financeMelad = sanitizeFinancePayload({ type: 'other', amount: -50, category: '', date: '2026-01-01', remarks: '  note  ' });
  assert.equal(financeMelad.type, 'expense');
  assert.equal(financeMelad.amount, 0);
  assert.equal(financeMelad.category, 'General');
  assert.equal(financeMelad.remarks, 'note');

  const notice = sanitizeAnnouncementPayload({ title: '  Notice  ', body: 'Hello', category: 'Bogus', pinned: 1, published: 0 });
  assert.equal(notice.category, 'General');
  assert.equal(notice.pinned, true);
  assert.equal(notice.published, false);
});

test('runConnectionCheck reports offline config issues and createLogger stays silent by default', async () => {
  const logger = createLogger('test');
  assert.equal(typeof logger.debug, 'function');
  assert.equal(typeof logger.error, 'function');

  const okRes = await runConnectionCheck(
    {},
    async () => ({ exists: () => false }),
    () => 'ref',
  );
  assert.equal(okRes.ok, true);
  assert.equal(okRes.offline, false);

  const prevErr = console.error;
  let logged = '';
  console.error = (msg: string) => {
    logged = msg;
  };
  try {
    const offRes = await runConnectionCheck(
      {},
      async () => {
        throw new Error('the client is offline');
      },
      () => 'ref',
    );
    assert.equal(offRes.ok, false);
    assert.equal(offRes.offline, true);
    assert.match(logged, /Firebase configuration/i);
  } finally {
    console.error = prevErr;
  }
});

test('upgraded FMS logo asset exists and is wired across portals with zero leftover console.log in melad JS', () => {
  const root = process.cwd();
  const svgLogoPath = path.join(root, 'public/assets/fms-logo.svg');
  const pngLogoPath = path.join(root, 'public/assets/fms-logo.png');
  assert.ok(fs.existsSync(svgLogoPath), 'Missing public/assets/fms-logo.svg');
  assert.ok(fs.existsSync(pngLogoPath), 'Missing public/assets/fms-logo.png');
  assert.ok(fs.statSync(svgLogoPath).size > 1_000, 'FMS SVG logo asset looks unexpectedly small');
  assert.ok(fs.statSync(pngLogoPath).size > 20_000, 'FMS PNG logo asset looks unexpectedly small');

  const expectedViews = [
    'public/melad/index.html',
    'src/components/PublicHeader.jsx',
    'src/pages/LoginPage.jsx',
    'public/melad/pages/admin-dashboard.html',
    'public/melad/pages/super-admin.html',
    'public/melad/pages/admin-login.html',
    'public/melad/pages/live-display.html',
  ];
  for (const rel of expectedViews) {
    const content = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.ok(content.includes('/assets/fms-logo.svg'), `${rel} should reference upgraded /assets/fms-logo.svg`);
  }
  assert.ok(fs.readFileSync(path.join(root, 'index.html'), 'utf8').includes('/assets/fms-logo.png'), 'index.html should reference /assets/fms-logo.png');

  const jsDir = path.join(root, 'public/melad/js');
  for (const file of fs.readdirSync(jsDir).filter((f) => f.endsWith('.js'))) {
    const src = fs.readFileSync(path.join(jsDir, file), 'utf8');
    assert.equal(src.includes('console.log('), false, `${file} still contains raw console.log(`);
  }
});
