import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
  type App,
  type ServiceAccount,
} from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

const ADMIN_APP_NAME = 'fridge-keeper-admin';
const INIT_RETRY_COOLDOWN_MS = 30_000;

interface AdminSingletonState {
  app: App | null;
  db: Firestore | null;
  lastInitFailedAtMs: number;
}

const globalForAdmin = globalThis as unknown as {
  __fridgeKeeperAdmin?: AdminSingletonState;
};

function getSingletonState(): AdminSingletonState {
  if (!globalForAdmin.__fridgeKeeperAdmin) {
    globalForAdmin.__fridgeKeeperAdmin = {
      app: null,
      db: null,
      lastInitFailedAtMs: 0,
    };
  }
  return globalForAdmin.__fridgeKeeperAdmin;
}

export function parseServiceAccountJson(raw: string | undefined): ServiceAccount | null {
  const trimmed = raw?.trim() || '';
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    const projectId =
      typeof parsed.project_id === 'string'
        ? parsed.project_id.trim()
        : typeof parsed.projectId === 'string'
          ? parsed.projectId.trim()
          : '';
    const clientEmail =
      typeof parsed.client_email === 'string'
        ? parsed.client_email.trim()
        : typeof parsed.clientEmail === 'string'
          ? parsed.clientEmail.trim()
          : '';
    const rawPrivateKey =
      typeof parsed.private_key === 'string'
        ? parsed.private_key
        : typeof parsed.privateKey === 'string'
          ? parsed.privateKey
          : '';
    const privateKey = rawPrivateKey.replace(/\\n/g, '\n').trim();

    if (!projectId || !clientEmail || !privateKey) {
      return null;
    }

    return {
      projectId,
      clientEmail,
      privateKey,
    };
  } catch {
    return null;
  }
}

export function isFirebaseAdminConfigured(
  env: Record<string, string | undefined> = process.env
): boolean {
  if (parseServiceAccountJson(env.FIREBASE_SERVICE_ACCOUNT_JSON) !== null) {
    return true;
  }
  return Boolean(env.GOOGLE_APPLICATION_CREDENTIALS?.trim());
}

export function resolveAdminProjectId(
  env: Record<string, string | undefined> = process.env,
  serviceAccount: ServiceAccount | null = parseServiceAccountJson(
    env.FIREBASE_SERVICE_ACCOUNT_JSON
  )
): string | undefined {
  const fromSa = serviceAccount?.projectId?.trim();
  if (fromSa) return fromSa;
  const fromEnv =
    env.FIREBASE_PROJECT_ID?.trim() || env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() || '';
  return fromEnv || undefined;
}

export function resolveAdminDatabaseId(
  env: Record<string, string | undefined> = process.env
): string | undefined {
  const raw =
    env.FIREBASE_DATABASE_ID?.trim() || env.NEXT_PUBLIC_FIREBASE_DATABASE_ID?.trim() || '';
  if (!raw || raw === '(default)') {
    return undefined;
  }
  return raw;
}

/**
 * Returns the lazily initialized Firebase Admin Firestore instance for server-side
 * FridgeKeeper collections (`fridge_users`, `fridge_scan_quotas`, `fridge_scan_cache`),
 * or null when Admin credentials are not configured (local dev / unit tests).
 */
export function getAdminFirestore(
  env: Record<string, string | undefined> = process.env
): Firestore | null {
  if (!isFirebaseAdminConfigured(env)) {
    return null;
  }

  const state = getSingletonState();
  if (state.db) {
    return state.db;
  }
  if (
    state.lastInitFailedAtMs > 0 &&
    Date.now() - state.lastInitFailedAtMs < INIT_RETRY_COOLDOWN_MS
  ) {
    return null;
  }

  try {
    const existingApp = getApps().find((candidate) => candidate.name === ADMIN_APP_NAME);
    const serviceAccount = parseServiceAccountJson(env.FIREBASE_SERVICE_ACCOUNT_JSON);
    const projectId = resolveAdminProjectId(env, serviceAccount);

    const app =
      existingApp ??
      initializeApp(
        {
          credential: serviceAccount ? cert(serviceAccount) : applicationDefault(),
          ...(projectId ? { projectId } : {}),
        },
        ADMIN_APP_NAME
      );

    const databaseId = resolveAdminDatabaseId(env);
    const db = databaseId ? getFirestore(app, databaseId) : getFirestore(app);

    state.app = app;
    state.db = db;
    state.lastInitFailedAtMs = 0;
    return db;
  } catch (err: unknown) {
    state.lastInitFailedAtMs = Date.now();
    const message = err instanceof Error ? err.message : String(err);
    console.error('[firebase-admin] Failed to initialize Firestore Admin client:', message);
    return null;
  }
}
