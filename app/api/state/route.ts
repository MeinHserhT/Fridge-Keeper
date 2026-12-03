import { NextRequest, NextResponse } from 'next/server';
import { requireAllowedUser } from '@/lib/auth';
import { parseImportedJsonState } from '@/lib/inventory-logic';
import {
  getCloudStorageBackend,
  readKitchenState,
  readKitchenVersion,
  writeKitchenState,
} from '@/lib/kitchen-store';
import type { FridgeKeeperState } from '@/lib/types';

export const dynamic = 'force-dynamic';

const MAX_USAGE_LOG_ENTRIES = 1000;
// Stay safely below Firestore's 1 MiB per-document size limit (wrapper fields + JSON overhead)
const MAX_STATE_PAYLOAD_BYTES = 900 * 1024; // 900 KB
const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

function resolveUserUid(user: { uid?: string; email: string }): string {
  return user.uid?.trim() || user.email.trim().toLowerCase();
}

function parseSinceVersionParam(raw: string | null): { ok: true; value: number | null } | { ok: false } {
  if (raw === null || raw === '') {
    return { ok: true, value: null };
  }
  if (!/^\d+$/.test(raw)) {
    return { ok: false };
  }
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    return { ok: false };
  }
  return { ok: true, value: parsed };
}

export async function GET(req: NextRequest) {
  const auth = await requireAllowedUser();
  if (!auth.ok) {
    auth.response.headers.set('Cache-Control', 'no-store');
    return auth.response;
  }

  const sinceParsed = parseSinceVersionParam(req.nextUrl.searchParams.get('sinceVersion'));
  if (!sinceParsed.ok) {
    return NextResponse.json(
      { error: 'sinceVersion must be a non-negative integer.', code: 'INVALID_SINCE_VERSION' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const uid = resolveUserUid(auth.user);
  const storage = getCloudStorageBackend();

  try {
    // Firestore bills per full document read regardless of field count, so read once and check version
    if (sinceParsed.value !== null && storage !== 'firestore') {
      const currentVersion = await readKitchenVersion(uid);
      if (currentVersion === sinceParsed.value) {
        return new NextResponse(null, {
          status: 304,
          headers: NO_STORE_HEADERS,
        });
      }
    }

    const snapshot = await readKitchenState(uid);
    if (sinceParsed.value !== null && snapshot.version === sinceParsed.value) {
      return new NextResponse(null, {
        status: 304,
        headers: NO_STORE_HEADERS,
      });
    }

    return NextResponse.json(
      {
        version: snapshot.version,
        state: snapshot.state,
        updatedAt: snapshot.updatedAt,
        storage,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    console.error('[api/state] GET failed:', message);
    return NextResponse.json(
      { error: 'Cloud storage is temporarily unavailable.', code: 'CLOUD_STORAGE_UNAVAILABLE' },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
}

export async function PUT(req: NextRequest) {
  const auth = await requireAllowedUser();
  if (!auth.ok) {
    auth.response.headers.set('Cache-Control', 'no-store');
    return auth.response;
  }

  const contentLengthHeader = req.headers.get('content-length');
  if (contentLengthHeader) {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > MAX_STATE_PAYLOAD_BYTES) {
      return NextResponse.json(
        { error: 'Kitchen state payload is too large (max 900 KB).', code: 'PAYLOAD_TOO_LARGE' },
        { status: 413, headers: NO_STORE_HEADERS }
      );
    }
  }

  let body: { expectedVersion?: unknown; state?: unknown };
  try {
    const rawBody = await req.text();
    if (Buffer.byteLength(rawBody, 'utf8') > MAX_STATE_PAYLOAD_BYTES) {
      return NextResponse.json(
        { error: 'Kitchen state payload is too large (max 900 KB).', code: 'PAYLOAD_TOO_LARGE' },
        { status: 413, headers: NO_STORE_HEADERS }
      );
    }
    const parsedBody = JSON.parse(rawBody) as unknown;
    if (!parsedBody || typeof parsedBody !== 'object' || Array.isArray(parsedBody)) {
      return NextResponse.json(
        { error: 'Request body must be a JSON object.', code: 'INVALID_BODY' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    body = parsedBody as { expectedVersion?: unknown; state?: unknown };
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON request body.', code: 'INVALID_JSON' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (
    typeof body.expectedVersion !== 'number' ||
    !Number.isSafeInteger(body.expectedVersion) ||
    body.expectedVersion < 0
  ) {
    return NextResponse.json(
      { error: 'expectedVersion must be a non-negative integer.', code: 'INVALID_VERSION' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (!body.state || typeof body.state !== 'object' || Array.isArray(body.state)) {
    return NextResponse.json(
      { error: 'state must be a valid FridgeKeeperState object.', code: 'INVALID_STATE' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const parsedState = parseImportedJsonState(JSON.stringify(body.state));
  if (!parsedState.ok) {
    return NextResponse.json(
      { error: parsedState.error, code: 'INVALID_STATE' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const sanitizedState: FridgeKeeperState =
    parsedState.state.usageLog.length > MAX_USAGE_LOG_ENTRIES
      ? {
          ...parsedState.state,
          usageLog: parsedState.state.usageLog.slice(0, MAX_USAGE_LOG_ENTRIES),
        }
      : parsedState.state;

  const uid = resolveUserUid(auth.user);
  const storage = getCloudStorageBackend();

  try {
    const result = await writeKitchenState(uid, body.expectedVersion, sanitizedState);

    if (!result.ok) {
      return NextResponse.json(
        {
          error: 'VERSION_CONFLICT',
          version: result.version,
          state: result.state,
          updatedAt: result.updatedAt,
          storage,
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        version: result.version,
        state: result.state,
        updatedAt: result.updatedAt,
        storage,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    console.error('[api/state] PUT failed:', message);
    return NextResponse.json(
      { error: 'Cloud storage is temporarily unavailable.', code: 'CLOUD_STORAGE_UNAVAILABLE' },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
}
