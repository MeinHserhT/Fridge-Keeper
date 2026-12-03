import { NextRequest, NextResponse } from 'next/server';
import {
  buildSessionCookieOptions,
  createSessionToken,
  getFirebaseProjectId,
  getSessionSecret,
  isEmailAllowed,
  SESSION_TTL_SECONDS,
  verifyFirebaseIdToken,
} from '@/lib/auth';

export async function POST(request: NextRequest) {
  const projectId = getFirebaseProjectId();
  const secret = getSessionSecret();

  if (!projectId || !secret) {
    console.error('[auth/session] Missing FIREBASE_PROJECT_ID or AUTH_SESSION_SECRET');
    return NextResponse.json(
      { error: 'Server authentication is not configured.', code: 'AUTH_CONFIG_MISSING' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let body: { idToken?: unknown };
  try {
    body = (await request.json()) as { idToken?: unknown };
  } catch {
    return NextResponse.json(
      { error: 'Invalid request body.', code: 'INVALID_BODY' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const idToken = typeof body.idToken === 'string' ? body.idToken.trim() : '';
  if (!idToken) {
    return NextResponse.json(
      { error: 'Missing Firebase ID token.', code: 'MISSING_TOKEN' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let verified;
  try {
    verified = await verifyFirebaseIdToken(idToken, projectId);
  } catch (err) {
    console.warn(
      '[auth/session] Token verification failed:',
      err instanceof Error ? err.message : 'unknown'
    );
    return NextResponse.json(
      { error: 'Google sign-in could not be verified.', code: 'INVALID_TOKEN' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  if (!isEmailAllowed(verified.email)) {
    const res = NextResponse.json(
      { authenticated: false, reason: 'forbidden', email: verified.email },
      { status: 403, headers: { 'Cache-Control': 'no-store' } }
    );
    res.cookies.set({ ...buildSessionCookieOptions(0), value: '' });
    return res;
  }

  const sessionToken = createSessionToken(verified, secret);
  const res = NextResponse.json(
    {
      authenticated: true,
      user: { email: verified.email, name: verified.name, uid: verified.uid },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
  res.cookies.set({
    ...buildSessionCookieOptions(SESSION_TTL_SECONDS),
    value: sessionToken,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json(
    { ok: true },
    { headers: { 'Cache-Control': 'no-store' } }
  );
  res.cookies.set({ ...buildSessionCookieOptions(0), value: '' });
  return res;
}
