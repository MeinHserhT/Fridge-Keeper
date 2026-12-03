import crypto from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSessionToken,
  getDevBypassUser,
  isEmailAllowed,
  parseAllowedEmails,
  verifyFirebaseIdToken,
  verifySessionToken,
} from './auth';

function signMockFirebaseJwt(
  header: Record<string, unknown>,
  payload: Record<string, unknown>,
  privateKeyPem: string
): string {
  const headerB64 = Buffer.from(JSON.stringify(header), 'utf8').toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${headerB64}.${payloadB64}`);
  signer.end();
  const sigB64 = signer.sign(privateKeyPem).toString('base64url');
  return `${headerB64}.${payloadB64}.${sigB64}`;
}

test('allow-list defaults to open for verified Google emails and restricts when emails are listed', () => {
  assert.equal(parseAllowedEmails('').size, 0);
  assert.equal(parseAllowedEmails('   ').size, 0);
  // Open mode when unset, blank, or '*'
  assert.equal(isEmailAllowed('anyone@gmail.com', ''), true);
  assert.equal(isEmailAllowed('anyone@gmail.com', '   '), true);
  assert.equal(isEmailAllowed('anyone@gmail.com', undefined), true);
  assert.equal(isEmailAllowed('anyone@gmail.com', '*'), true);
  assert.equal(isEmailAllowed('not-an-email', ''), false);
  assert.equal(isEmailAllowed(null, ''), false);

  // Restricted mode when explicit Gmail addresses are configured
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
  assert.deepEqual(devUser, {
    email: 'dev@gmail.com',
    name: 'Local Tester',
    uid: 'dev:dev@gmail.com',
  });

  const unsetDev = getDevBypassUser({ NODE_ENV: 'development' });
  assert.equal(unsetDev, null);
});

test('session token signing rejects tampered, expired, or wrong-secret cookies', () => {
  const secret = 'test-secret-at-least-32-characters-long-1234';
  const now = 1_750_000_000;
  const token = createSessionToken(
    { email: 'Alice@Gmail.com', name: 'Alice', uid: 'uid-123' },
    secret,
    now
  );

  const verified = verifySessionToken(token, secret, now + 10);
  assert.deepEqual(verified, {
    email: 'alice@gmail.com',
    name: 'Alice',
    uid: 'uid-123',
  });

  // Tampered payload
  const [payloadB64, sigB64] = token.split('.');
  const tamperedPayload = Buffer.from(
    JSON.stringify({ email: 'evil@gmail.com', name: 'Evil', uid: 'uid-123', exp: now + 99999 }),
    'utf8'
  ).toString('base64url');
  assert.equal(verifySessionToken(`${tamperedPayload}.${sigB64}`, secret, now + 10), null);
  assert.equal(verifySessionToken(`${payloadB64}.bad-sig`, secret, now + 10), null);
  assert.equal(verifySessionToken(token, 'wrong-secret', now + 10), null);
  assert.equal(verifySessionToken(token, '', now + 10), null);

  // Expired token
  assert.equal(verifySessionToken(token, secret, now + 31 * 24 * 60 * 60), null);
});

test('verifyFirebaseIdToken validates RS256 signature and required Firebase claims', async () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  const projectId = 'hello-world-2a393';
  const now = 1_750_000_000;
  const certs = { 'kid-1': publicKey };
  const basePayload = {
    aud: projectId,
    iss: `https://securetoken.google.com/${projectId}`,
    sub: 'firebase-uid-99',
    iat: now - 30,
    auth_time: now - 30,
    exp: now + 3600,
    email: 'Member@Gmail.com',
    email_verified: true,
    name: 'Household Member',
  };

  const validToken = signMockFirebaseJwt(
    { alg: 'RS256', kid: 'kid-1', typ: 'JWT' },
    basePayload,
    privateKey
  );
  const user = await verifyFirebaseIdToken(validToken, projectId, { certs, nowSec: now });
  assert.deepEqual(user, {
    email: 'member@gmail.com',
    name: 'Household Member',
    uid: 'firebase-uid-99',
  });

  // Wrong project / audience
  await assert.rejects(
    () => verifyFirebaseIdToken(validToken, 'other-project', { certs, nowSec: now }),
    /audience/i
  );

  // Expired token
  await assert.rejects(
    () => verifyFirebaseIdToken(validToken, projectId, { certs, nowSec: now + 4000 }),
    /expired/i
  );

  // Unverified email
  const unverifiedToken = signMockFirebaseJwt(
    { alg: 'RS256', kid: 'kid-1' },
    { ...basePayload, email_verified: false },
    privateKey
  );
  await assert.rejects(
    () => verifyFirebaseIdToken(unverifiedToken, projectId, { certs, nowSec: now }),
    /not verified/i
  );

  // Unknown kid
  const unknownKidToken = signMockFirebaseJwt(
    { alg: 'RS256', kid: 'kid-missing' },
    basePayload,
    privateKey
  );
  await assert.rejects(
    () => verifyFirebaseIdToken(unknownKidToken, projectId, { certs, nowSec: now }),
    /signing key/i
  );

  // Tampered signature
  const [h, p] = validToken.split('.');
  await assert.rejects(
    () => verifyFirebaseIdToken(`${h}.${p}.AAAA`, projectId, { certs, nowSec: now }),
    /signature/i
  );
});
