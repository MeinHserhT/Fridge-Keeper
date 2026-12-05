'use client';

export interface FirebaseSignInResult {
  status: 'authenticated' | 'forbidden' | 'cancelled';
  user?: { email: string; name: string; uid?: string };
  email?: string | null;
}

export class FirebaseAuthUiError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

function readPublicFirebaseConfig() {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() || '';
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() || '';
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() || '';
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim() || undefined;

  if (!apiKey || !authDomain || !projectId) {
    return null;
  }
  return { apiKey, authDomain, projectId, ...(appId ? { appId } : {}) };
}

/**
 * Dynamically loads Firebase Auth only when the user clicks Sign In or Sign Out,
 * keeping the initial bundle of `/` free of Firebase SDK weight.
 */
async function getLazyFirebaseAuth() {
  const config = readPublicFirebaseConfig();
  if (!config) {
    throw new FirebaseAuthUiError('FIREBASE_CONFIG_MISSING', 'Firebase Auth is not configured.');
  }
  const [appMod, authMod] = await Promise.all([
    import('firebase/app'),
    import('firebase/auth'),
  ]);
  const app =
    appMod.getApps().length > 0 ? appMod.getApp() : appMod.initializeApp(config);
  const auth = authMod.getAuth(app);
  return { auth, authMod };
}

export async function signInWithFirebaseGoogle(): Promise<FirebaseSignInResult> {
  const { auth, authMod } = await getLazyFirebaseAuth();
  const provider = new authMod.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  let idToken: string;
  try {
    const credential = await authMod.signInWithPopup(auth, provider);
    idToken = await credential.user.getIdToken(true);
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : 'UNKNOWN';

    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return { status: 'cancelled' };
    }
    throw new FirebaseAuthUiError(code, err instanceof Error ? err.message : code);
  }

  let res: Response;
  try {
    res = await fetch('/api/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify({ idToken }),
    });
  } catch (err) {
    await authMod.signOut(auth).catch(() => {});
    throw new FirebaseAuthUiError(
      'NETWORK_ERROR',
      err instanceof Error ? err.message : 'Network error during sign-in.'
    );
  }

  const data = (await res.json().catch(() => ({}))) as {
    authenticated?: boolean;
    user?: { email: string; name: string; uid?: string };
    reason?: string;
    email?: string;
    code?: string;
  };

  if (res.ok && data.authenticated && data.user) {
    return { status: 'authenticated', user: data.user };
  }

  // Clear client Firebase session so switching accounts starts fresh
  await authMod.signOut(auth).catch(() => {});

  if (res.status === 403 || data.reason === 'forbidden') {
    return { status: 'forbidden', email: data.email ?? null };
  }

  throw new FirebaseAuthUiError(data.code || `HTTP_${res.status}`, 'Session creation failed.');
}

export async function signOutFirebaseSession(): Promise<void> {
  const res = await fetch('/api/auth/session', {
    method: 'DELETE',
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new FirebaseAuthUiError(`HTTP_${res.status}`, 'Sign out failed.');
  }

  // Best-effort Firebase client sign-out without blocking logout
  if (readPublicFirebaseConfig()) {
    try {
      const { auth, authMod } = await getLazyFirebaseAuth();
      await authMod.signOut(auth);
    } catch {
      // Ignore client Firebase sign-out errors once the server cookie is cleared
    }
  }
}
