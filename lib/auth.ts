import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

export interface AuthenticatedUser {
  email: string;
  name: string;
  uid?: string;
}

export interface VerifiedFirebaseUser extends AuthenticatedUser {
  uid: string;
}

export type AuthCheckResult =
  | { status: 'authenticated'; user: AuthenticatedUser }
  | { status: 'unauthenticated' }
  | { status: 'forbidden'; email: string };

export const SESSION_COOKIE_NAME = 'fk_session';
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days

const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const CLOCK_SKEW_SECONDS = 60;

interface CachedCerts {
  certs: Record<string, string>;
  expiresAtMs: number;
}

let cachedCerts: CachedCerts | null = null;

export function parseAllowedEmails(
  raw: string | undefined = process.env.ALLOWED_EMAILS
): Set<string> {
  if (!raw) return new Set();
  const emails = raw
    .split(/[,;\n\r]+/)
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry.length > 0 && entry.includes('@'));
  return new Set(emails);
}

/**
 * When ALLOWED_EMAILS is unset, blank, or '*', any verified Google account is allowed.
 * When specific Gmail addresses are listed, access is restricted to that list.
 */
export function isEmailAllowed(
  email: string | null | undefined,
  allowedRaw: string | undefined = process.env.ALLOWED_EMAILS
): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  if (!normalized.includes('@')) return false;

  const trimmedRule = allowedRaw?.trim() ?? '';
  if (!trimmedRule || trimmedRule === '*') {
    return true;
  }

  const allowed = parseAllowedEmails(trimmedRule);
  if (allowed.size === 0) return false;
  return allowed.has(normalized);
}

/**
 * Local development bypass so UI and automated checks can exercise signed-in flows
 * without real Google credentials. Never active in production builds.
 */
export function getDevBypassUser(
  env: Record<string, string | undefined> = process.env
): AuthenticatedUser | null {
  if (env.NODE_ENV === 'production') {
    return null;
  }
  const email = env.DEV_AUTH_BYPASS_EMAIL?.trim().toLowerCase();
  if (!email) {
    return null;
  }
  return {
    email,
    name: env.DEV_AUTH_BYPASS_NAME?.trim() || email.split('@')[0] || 'Dev User',
    uid: `dev:${email}`,
  };
}

export function getSessionSecret(
  env: Record<string, string | undefined> = process.env
): string {
  return env.AUTH_SESSION_SECRET?.trim() || env.NEXTAUTH_SECRET?.trim() || '';
}

export function getFirebaseProjectId(
  env: Record<string, string | undefined> = process.env
): string {
  return (
    env.FIREBASE_PROJECT_ID?.trim() ||
    env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ||
    ''
  );
}

export function buildSessionCookieOptions(maxAgeSeconds: number) {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: maxAgeSeconds,
  };
}

function decodeBase64UrlJson<T>(segment: string): T | null {
  try {
    const json = Buffer.from(segment, 'base64url').toString('utf8');
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

function signHmac(payloadB64: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
}

interface SessionPayload {
  email: string;
  name: string;
  uid: string;
  exp: number;
}

export function createSessionToken(
  user: VerifiedFirebaseUser,
  secret: string,
  nowSec: number = Math.floor(Date.now() / 1000)
): string {
  if (!secret) {
    throw new Error('Missing session signing secret.');
  }
  const payload: SessionPayload = {
    email: user.email.trim().toLowerCase(),
    name: user.name.trim() || user.email.trim().toLowerCase(),
    uid: user.uid,
    exp: nowSec + SESSION_TTL_SECONDS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = signHmac(payloadB64, secret);
  return `${payloadB64}.${sigB64}`;
}

export function verifySessionToken(
  token: string | undefined,
  secret: string,
  nowSec: number = Math.floor(Date.now() / 1000)
): VerifiedFirebaseUser | null {
  if (!token || !secret) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = signHmac(payloadB64, secret);
  const actualBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (actualBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(actualBuf, expectedBuf)) return null;

  const payload = decodeBase64UrlJson<Partial<SessionPayload>>(payloadB64);
  if (
    !payload ||
    typeof payload.email !== 'string' ||
    typeof payload.uid !== 'string' ||
    typeof payload.exp !== 'number' ||
    !Number.isFinite(payload.exp)
  ) {
    return null;
  }
  if (payload.exp <= nowSec) return null;

  const email = payload.email.trim().toLowerCase();
  const uid = payload.uid.trim();
  if (!email.includes('@') || !uid) return null;

  return {
    email,
    name: typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim() : email,
    uid,
  };
}

function parseMaxAgeSeconds(cacheControl: string | null): number {
  if (!cacheControl) return 3600;
  const match = /max-age=(\d+)/i.exec(cacheControl);
  if (!match) return 3600;
  const parsed = Number.parseInt(match[1], 10);
  if (!Number.isFinite(parsed)) return 3600;
  return Math.max(60, Math.min(21600, parsed));
}

async function fetchFirebaseCerts(forceRefresh = false): Promise<Record<string, string>> {
  const nowMs = Date.now();
  if (!forceRefresh && cachedCerts && cachedCerts.expiresAtMs > nowMs) {
    return cachedCerts.certs;
  }

  try {
    const res = await fetch(FIREBASE_CERTS_URL, {
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      throw new Error(`Failed to fetch Firebase public certificates (${res.status}).`);
    }

    const certs = (await res.json()) as Record<string, string>;
    const maxAgeSec = parseMaxAgeSeconds(res.headers.get('cache-control'));
    cachedCerts = {
      certs,
      expiresAtMs: nowMs + maxAgeSec * 1000,
    };
    return certs;
  } catch (err) {
    if (!forceRefresh && cachedCerts) {
      return cachedCerts.certs;
    }
    throw err;
  }
}

interface FirebaseJwtHeader {
  alg?: unknown;
  kid?: unknown;
}

interface FirebaseJwtPayload {
  exp?: unknown;
  iat?: unknown;
  aud?: unknown;
  iss?: unknown;
  sub?: unknown;
  auth_time?: unknown;
  email?: unknown;
  email_verified?: unknown;
  name?: unknown;
}

/**
 * Verifies a Firebase Auth ID token against Google's official X.509 certificates
 * per Firebase's third-party JWT verification specification (no firebase-admin needed).
 */
export async function verifyFirebaseIdToken(
  idToken: string,
  projectId: string,
  opts?: { certs?: Record<string, string>; nowSec?: number }
): Promise<VerifiedFirebaseUser> {
  if (!projectId) {
    throw new Error('Missing Firebase project ID.');
  }
  const parts = idToken.trim().split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase ID token.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<FirebaseJwtHeader>(headerB64);
  const payload = decodeBase64UrlJson<FirebaseJwtPayload>(payloadB64);
  if (!header || !payload) {
    throw new Error('Invalid Firebase ID token encoding.');
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new Error('Unsupported Firebase ID token header.');
  }

  const readOwnCert = (certs: Record<string, string>, kid: string): string | undefined => {
    if (!Object.prototype.hasOwnProperty.call(certs, kid)) return undefined;
    const candidate = certs[kid];
    return typeof candidate === 'string' && candidate ? candidate : undefined;
  };

  let certPem: string | undefined;
  if (opts?.certs) {
    certPem = readOwnCert(opts.certs, header.kid);
  } else {
    let certs = await fetchFirebaseCerts(false);
    certPem = readOwnCert(certs, header.kid);
    if (!certPem) {
      certs = await fetchFirebaseCerts(true);
      certPem = readOwnCert(certs, header.kid);
    }
  }

  if (!certPem) {
    throw new Error('Unknown Firebase signing key.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signatureOk = verifier.verify(certPem, Buffer.from(signatureB64, 'base64url'));
  if (!signatureOk) {
    throw new Error('Invalid Firebase ID token signature.');
  }

  const nowSec = opts?.nowSec ?? Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp <= nowSec) {
    throw new Error('Firebase ID token has expired.');
  }
  if (
    typeof payload.iat !== 'number' ||
    !Number.isFinite(payload.iat) ||
    payload.iat > nowSec + CLOCK_SKEW_SECONDS
  ) {
    throw new Error('Firebase ID token issued in the future.');
  }
  if (
    typeof payload.auth_time !== 'number' ||
    !Number.isFinite(payload.auth_time) ||
    payload.auth_time > nowSec + CLOCK_SKEW_SECONDS
  ) {
    throw new Error('Firebase ID token auth_time is invalid.');
  }
  if (payload.aud !== projectId) {
    throw new Error('Firebase ID token audience mismatch.');
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Firebase ID token issuer mismatch.');
  }
  if (typeof payload.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
    throw new Error('Firebase ID token subject is invalid.');
  }
  if (payload.email_verified !== true || typeof payload.email !== 'string') {
    throw new Error('Google account email is not verified.');
  }

  const email = payload.email.trim().toLowerCase();
  if (!email.includes('@')) {
    throw new Error('Google account email is invalid.');
  }

  const name =
    typeof payload.name === 'string' && payload.name.trim().length > 0
      ? payload.name.trim()
      : email;

  return { email, name, uid: payload.sub };
}

export async function getAuthenticatedUser(): Promise<AuthCheckResult> {
  const devUser = getDevBypassUser();
  if (devUser) {
    return { status: 'authenticated', user: devUser };
  }

  const secret = getSessionSecret();
  if (!secret) {
    return { status: 'unauthenticated' };
  }

  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = verifySessionToken(rawToken, secret);
  if (!session) {
    return { status: 'unauthenticated' };
  }

  // Re-check allow-list on every request so removing a Gmail takes effect immediately on redeploy
  if (!isEmailAllowed(session.email)) {
    return { status: 'forbidden', email: session.email };
  }

  return {
    status: 'authenticated',
    user: {
      email: session.email,
      name: session.name,
      uid: session.uid,
    },
  };
}

export async function requireAllowedUser(): Promise<
  { ok: true; user: AuthenticatedUser } | { ok: false; response: NextResponse }
> {
  const result = await getAuthenticatedUser();
  if (result.status === 'authenticated') {
    return { ok: true, user: result.user };
  }
  if (result.status === 'forbidden') {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Your Google account is not on the household allow-list.', code: 'FORBIDDEN' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } }
      ),
    };
  }
  return {
    ok: false,
    response: NextResponse.json(
      { error: 'Please sign in to use FridgeKeeper.', code: 'UNAUTHORIZED' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    ),
  };
}
