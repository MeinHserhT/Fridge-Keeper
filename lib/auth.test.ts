import test from 'node:test';
import assert from 'node:assert/strict';
import { getDevBypassUser, isEmailAllowed, parseAllowedEmails } from './auth';

test('allow-list parsing ignores letter case, whitespace, and denies when empty', () => {
  assert.equal(parseAllowedEmails('').size, 0);
  assert.equal(parseAllowedEmails('   ').size, 0);
  assert.equal(isEmailAllowed('user@gmail.com', ''), false);
  assert.equal(isEmailAllowed('user@gmail.com', undefined), false);

  const list = ' Alice@Gmail.com , bob@gmail.com ;\ncarol@gmail.com ';
  assert.equal(isEmailAllowed('alice@gmail.com', list), true);
  assert.equal(isEmailAllowed('  BOB@GMAIL.COM ', list), true);
  assert.equal(isEmailAllowed('carol@gmail.com', list), true);
  assert.equal(isEmailAllowed('intruder@gmail.com', list), false);
  assert.equal(isEmailAllowed(null, list), false);
});

test('dev auth bypass is strictly disabled in production', () => {
  const prodUser = getDevBypassUser({
    NODE_ENV: 'production',
    DEV_AUTH_BYPASS_EMAIL: 'dev@gmail.com',
    DEV_AUTH_BYPASS_NAME: 'Dev',
  });
  assert.equal(prodUser, null);

  const devUser = getDevBypassUser({
    NODE_ENV: 'development',
    DEV_AUTH_BYPASS_EMAIL: 'Dev@Gmail.com',
    DEV_AUTH_BYPASS_NAME: 'Local Tester',
  });
  assert.deepEqual(devUser, { email: 'dev@gmail.com', name: 'Local Tester' });

  const unsetDev = getDevBypassUser({ NODE_ENV: 'development' });
  assert.equal(unsetDev, null);
});
