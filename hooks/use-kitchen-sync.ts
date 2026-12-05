'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { FridgeKeeperState } from '@/lib/types';
import { capUsageLog, createEmptyState, MAX_USAGE_LOG_ENTRIES } from '@/lib/inventory-logic';
import { mergeKitchenState } from '@/lib/merge';
import {
  clearLegacyLocalState,
  clearUserSyncEnvelope,
  hasKitchenUserData,
  loadLegacyLocalState,
  loadUserSyncEnvelope,
  saveUserSyncEnvelope,
} from '@/lib/storage';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'pending' | 'error';

export type SyncErrorCode = 'PAYLOAD_TOO_LARGE' | null;

export type StorageWarningKey =
  | 'kitchen.corruptBackupWarning'
  | 'kitchen.saveFailedWarning';

export interface LegacyMigrationPrompt {
  localState: FridgeKeeperState;
  cloudState: FridgeKeeperState | null;
  cloudVersion: number;
}

export interface UseKitchenSyncOptions {
  uid: string | null;
  onAuthRevoked: (statusCode: 401 | 403) => void;
}

export interface UseKitchenSyncResult {
  state: FridgeKeeperState;
  hydrated: boolean;
  syncStatus: SyncStatus;
  syncErrorCode: SyncErrorCode;
  lastSyncedAt: string | null;
  hasUnsyncedChanges: boolean;
  storageWarningKey: StorageWarningKey | null;
  clearStorageWarning: () => void;
  legacyPrompt: LegacyMigrationPrompt | null;
  updateState: (
    updater: FridgeKeeperState | ((prev: FridgeKeeperState) => FridgeKeeperState)
  ) => void;
  triggerSyncNow: () => void;
  resolveLegacyMergeOrUpload: () => void;
  resolveLegacyUseCloudOrDiscard: () => void;
  clearLocalForSignOut: () => void;
}

const POLL_INTERVAL_MS = 20_000;
const MAX_ERROR_BACKOFF_MS = 160_000;
const PUT_DEBOUNCE_MS = 700;
const FOCUS_DEBOUNCE_MS = 1_500;
const MAX_CONFLICT_RETRIES = 3;
const KEEPALIVE_MAX_BYTES = 60_000;

interface StateGetResponse {
  version: number;
  state: FridgeKeeperState | null;
  updatedAt: string | null;
}

interface StatePutSuccessResponse {
  version: number;
  state: FridgeKeeperState;
  updatedAt: string;
}

interface StatePutConflictResponse {
  error: 'VERSION_CONFLICT';
  version: number;
  state: FridgeKeeperState | null;
  updatedAt: string | null;
}

function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function isValidVersion(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function getUtf8ByteLength(str: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).byteLength;
  }
  return str.length * 3;
}

function statesDiffer(a: FridgeKeeperState, b: FridgeKeeperState | null): boolean {
  if (!b) return hasKitchenUserData(a);
  try {
    return JSON.stringify(a) !== JSON.stringify(b);
  } catch {
    return true;
  }
}

export function useKitchenSync({
  uid,
  onAuthRevoked,
}: UseKitchenSyncOptions): UseKitchenSyncResult {
  const [state, setState] = useState<FridgeKeeperState>(() => createEmptyState());
  const [hydrated, setHydrated] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [syncErrorCode, setSyncErrorCode] = useState<SyncErrorCode>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [hasUnsyncedChanges, setHasUnsyncedChanges] = useState(false);
  const [storageWarningKey, setStorageWarningKey] = useState<StorageWarningKey | null>(null);
  const [legacyPrompt, setLegacyPrompt] = useState<LegacyMigrationPrompt | null>(null);

  const onAuthRevokedRef = useRef(onAuthRevoked);
  useEffect(() => {
    onAuthRevokedRef.current = onAuthRevoked;
  }, [onAuthRevoked]);

  const activeUidRef = useRef<string | null>(null);
  const generationRef = useRef(0);
  const currentRef = useRef<FridgeKeeperState>(createEmptyState());
  const syncedBaseRef = useRef<FridgeKeeperState | null>(null);
  const versionRef = useRef<number>(0);
  const dirtyRef = useRef<boolean>(false);
  const mutationSeqRef = useRef<number>(0);
  const inFlightRef = useRef<boolean>(false);
  const pendingFlushRef = useRef<boolean>(false);
  const legacyPromptRef = useRef<LegacyMigrationPrompt | null>(null);
  const lastFocusSyncMsRef = useRef<number>(0);
  const debounceTimerRef = useRef<number | null>(null);
  const consecutiveErrorsRef = useRef<number>(0);
  const nextAllowedPollAtMsRef = useRef<number>(0);

  const clearDebounceTimer = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  const recordSyncError = useCallback((code: SyncErrorCode = null) => {
    consecutiveErrorsRef.current = Math.min(consecutiveErrorsRef.current + 1, 4);
    const delayMs = Math.min(
      MAX_ERROR_BACKOFF_MS,
      POLL_INTERVAL_MS * 2 ** (consecutiveErrorsRef.current - 1)
    );
    nextAllowedPollAtMsRef.current = Date.now() + delayMs;
    setSyncErrorCode(code);
    setSyncStatus(isBrowserOffline() ? 'offline' : 'error');
  }, []);

  const clearSyncErrorBackoff = useCallback(() => {
    consecutiveErrorsRef.current = 0;
    nextAllowedPollAtMsRef.current = 0;
    setSyncErrorCode(null);
  }, []);

  const persistEnvelope = useCallback(
    (
      targetUid: string,
      nextCurrent: FridgeKeeperState,
      nextBase: FridgeKeeperState | null,
      nextVersion: number
    ) => {
      const ok = saveUserSyncEnvelope(targetUid, {
        current: nextCurrent,
        syncedBase: nextBase,
        version: nextVersion,
      });
      if (!ok) {
        setStorageWarningKey('kitchen.saveFailedWarning');
      }
    },
    []
  );

  const handleRevokedSession = useCallback(
    (targetUid: string, status: 401 | 403) => {
      clearDebounceTimer();
      clearUserSyncEnvelope(targetUid);
      generationRef.current += 1;
      activeUidRef.current = null;
      dirtyRef.current = false;
      setHasUnsyncedChanges(false);
      pendingFlushRef.current = false;
      inFlightRef.current = false;
      legacyPromptRef.current = null;
      setLegacyPrompt(null);
      clearSyncErrorBackoff();
      onAuthRevokedRef.current(status);
    },
    [clearDebounceTimer, clearSyncErrorBackoff]
  );

  const runSyncCycle = useCallback(
    async (opts?: { forceFullPull?: boolean; keepalive?: boolean }) => {
      const targetUid = activeUidRef.current;
      if (!targetUid) return;

      clearDebounceTimer();

      if (isBrowserOffline()) {
        setSyncStatus('offline');
        return;
      }

      if (inFlightRef.current) {
        pendingFlushRef.current = true;
        return;
      }

      const gen = generationRef.current;
      inFlightRef.current = true;
      setSyncStatus('syncing');

      const isStale = () => generationRef.current !== gen || activeUidRef.current !== targetUid;

      try {
        let shouldContinue = true;
        let forceFullPull = Boolean(opts?.forceFullPull);
        while (shouldContinue) {
          shouldContinue = false;
          pendingFlushRef.current = false;
          clearDebounceTimer();

          if (isStale()) return;

          if (isBrowserOffline()) {
            setSyncStatus('offline');
            return;
          }

          // Pause automatic background pulls/pushes while user resolves legacy local data prompt
          if (legacyPromptRef.current) {
            setSyncStatus('pending');
            return;
          }

          // 1. Check for unsynced legacy fridgekeeper_state_v1 before overwriting local state
          const legacyState = loadLegacyLocalState();
          if (legacyState && !dirtyRef.current) {
            const res = await fetch('/api/state', { cache: 'no-store' });
            if (isStale()) return;

            if (res.status === 401 || res.status === 403) {
              handleRevokedSession(targetUid, res.status);
              return;
            }
            if (!res.ok) {
              recordSyncError(null);
              return;
            }

            const data = (await res.json()) as StateGetResponse;
            if (isStale()) return;

            const cloudVersion = isValidVersion(data.version) ? data.version : 0;
            const cloudState = data.state ?? null;

            const prompt: LegacyMigrationPrompt = {
              localState: legacyState,
              cloudState,
              cloudVersion,
            };
            legacyPromptRef.current = prompt;
            setLegacyPrompt(prompt);

            // Show the user's legacy local items until they decide (nothing silently overwritten)
            currentRef.current = legacyState;
            setState(legacyState);
            setHasUnsyncedChanges(true);
            setSyncStatus('pending');
            return;
          }

          // 2. If we have local mutations, push them via serialized CAS PUT
          if (dirtyRef.current) {
            let pushSucceeded = false;

            for (let attempt = 0; attempt < MAX_CONFLICT_RETRIES; attempt++) {
              if (isStale()) return;

              const sentSeq = mutationSeqRef.current;
              const payloadState = currentRef.current;
              const expectedVersion = versionRef.current;
              const serializedBody = JSON.stringify({
                expectedVersion,
                state: payloadState,
              });
              const canUseKeepalive =
                Boolean(opts?.keepalive) &&
                getUtf8ByteLength(serializedBody) < KEEPALIVE_MAX_BYTES;

              const res = await fetch('/api/state', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                cache: 'no-store',
                ...(canUseKeepalive ? { keepalive: true } : {}),
                body: serializedBody,
              });

              if (isStale()) return;

              if (res.status === 401 || res.status === 403) {
                handleRevokedSession(targetUid, res.status);
                return;
              }

              if (res.ok) {
                const data = (await res.json()) as StatePutSuccessResponse;
                if (isStale()) return;

                const nextVersion = isValidVersion(data.version)
                  ? data.version
                  : expectedVersion + 1;
                const canonicalState = data.state ?? payloadState;

                versionRef.current = nextVersion;
                syncedBaseRef.current = canonicalState;
                clearSyncErrorBackoff();

                if (mutationSeqRef.current !== sentSeq) {
                  // More local edits occurred while PUT was in flight; keep them and loop
                  persistEnvelope(targetUid, currentRef.current, canonicalState, nextVersion);
                  dirtyRef.current = true;
                  setHasUnsyncedChanges(true);
                  pendingFlushRef.current = true;
                } else {
                  currentRef.current = canonicalState;
                  dirtyRef.current = false;
                  setHasUnsyncedChanges(false);
                  persistEnvelope(targetUid, canonicalState, canonicalState, nextVersion);
                  setState(canonicalState);
                  setLastSyncedAt(data.updatedAt ?? new Date().toISOString());
                  setSyncStatus('synced');
                }
                pushSucceeded = true;
                break;
              }

              if (res.status === 409) {
                const conflict = (await res.json()) as StatePutConflictResponse;
                if (isStale()) return;

                const remoteVersion = isValidVersion(conflict.version)
                  ? conflict.version
                  : versionRef.current;
                const remoteState = conflict.state ?? null;

                if (remoteState) {
                  const merged = mergeKitchenState(
                    syncedBaseRef.current,
                    currentRef.current,
                    remoteState
                  );
                  currentRef.current = merged;
                  syncedBaseRef.current = remoteState;
                  versionRef.current = remoteVersion;
                } else {
                  syncedBaseRef.current = null;
                  versionRef.current = remoteVersion;
                }

                persistEnvelope(
                  targetUid,
                  currentRef.current,
                  syncedBaseRef.current,
                  versionRef.current
                );
                setState(currentRef.current);
                // Retry PUT on next loop iteration against updated remoteVersion
                continue;
              }

              if (res.status === 413) {
                recordSyncError('PAYLOAD_TOO_LARGE');
                return;
              }

              // Non-conflict error (503, 500, 400): stop retrying immediately and back off
              recordSyncError(null);
              return;
            }

            if (!pushSucceeded) {
              recordSyncError(null);
              return;
            }

            if (pendingFlushRef.current || dirtyRef.current) {
              shouldContinue = true;
            }
            continue;
          }

          // 3. Clean locally: pull latest state from cloud (NEVER echo pulled state back to PUT)
          const useSinceVersion =
            !forceFullPull && syncedBaseRef.current !== null && versionRef.current > 0;
          forceFullPull = false;
          const url = useSinceVersion
            ? `/api/state?sinceVersion=${versionRef.current}`
            : '/api/state';

          const res = await fetch(url, { cache: 'no-store' });
          if (isStale()) return;

          if (res.status === 401 || res.status === 403) {
            handleRevokedSession(targetUid, res.status);
            return;
          }

          if (res.status === 304) {
            clearSyncErrorBackoff();
            setLastSyncedAt(new Date().toISOString());
            setSyncStatus(dirtyRef.current ? 'pending' : 'synced');
            if (dirtyRef.current || pendingFlushRef.current) {
              shouldContinue = true;
            }
            continue;
          }

          if (!res.ok) {
            recordSyncError(null);
            return;
          }

          const data = (await res.json()) as StateGetResponse;
          if (isStale()) return;

          clearSyncErrorBackoff();
          const remoteVersion = isValidVersion(data.version) ? data.version : 0;
          const remoteState = data.state ?? null;

          // Re-check dirty flag in case user edited while GET was in flight
          if (dirtyRef.current) {
            if (remoteState && remoteVersion > versionRef.current) {
              const merged = mergeKitchenState(
                syncedBaseRef.current,
                currentRef.current,
                remoteState
              );
              currentRef.current = merged;
              syncedBaseRef.current = remoteState;
              versionRef.current = remoteVersion;
              persistEnvelope(targetUid, merged, remoteState, remoteVersion);
              setState(merged);
            }
            shouldContinue = true;
            continue;
          }

          if (remoteState) {
            currentRef.current = remoteState;
            syncedBaseRef.current = remoteState;
            versionRef.current = remoteVersion;
            dirtyRef.current = false;
            setHasUnsyncedChanges(false);
            persistEnvelope(targetUid, remoteState, remoteState, remoteVersion);
            setState(remoteState);
            setLastSyncedAt(data.updatedAt ?? new Date().toISOString());
            setSyncStatus('synced');
          } else {
            // Cloud has no saved state yet (version 0)
            versionRef.current = 0;
            syncedBaseRef.current = null;
            if (hasKitchenUserData(currentRef.current)) {
              // Local cached user data exists for this uid; push it up
              dirtyRef.current = true;
              setHasUnsyncedChanges(true);
              shouldContinue = true;
              continue;
            }
            setLastSyncedAt(new Date().toISOString());
            setSyncStatus('synced');
          }

          if (pendingFlushRef.current || dirtyRef.current) {
            shouldContinue = true;
          }
        }
      } catch {
        if (!isStale()) {
          recordSyncError(null);
        }
      } finally {
        if (!isStale()) {
          inFlightRef.current = false;
        }
      }
    },
    [
      clearDebounceTimer,
      clearSyncErrorBackoff,
      handleRevokedSession,
      persistEnvelope,
      recordSyncError,
    ]
  );

  // Hydrate per-uid local envelope & bind all sync triggers when uid changes
  useEffect(() => {
    clearDebounceTimer();
    generationRef.current += 1;
    inFlightRef.current = false;
    pendingFlushRef.current = false;
    legacyPromptRef.current = null;
    consecutiveErrorsRef.current = 0;
    nextAllowedPollAtMsRef.current = 0;

    if (!uid) {
      activeUidRef.current = null;
      const empty = createEmptyState();
      currentRef.current = empty;
      syncedBaseRef.current = null;
      versionRef.current = 0;
      dirtyRef.current = false;
      const resetTimer = window.setTimeout(() => {
        setState(empty);
        setHydrated(false);
        setSyncStatus('idle');
        setSyncErrorCode(null);
        setHasUnsyncedChanges(false);
        setLastSyncedAt(null);
        setStorageWarningKey(null);
        setLegacyPrompt(null);
      }, 0);
      return () => window.clearTimeout(resetTimer);
    }

    const cleanUid = uid.trim();
    activeUidRef.current = cleanUid;

    const loaded = loadUserSyncEnvelope(cleanUid);
    const initialState = loaded.envelope ? loaded.envelope.current : createEmptyState();
    const initialBase = loaded.envelope ? loaded.envelope.syncedBase : null;
    const initialVersion = loaded.envelope ? loaded.envelope.version : 0;
    const initialDirty = loaded.envelope ? statesDiffer(initialState, initialBase) : false;

    currentRef.current = initialState;
    syncedBaseRef.current = initialBase;
    versionRef.current = initialVersion;
    dirtyRef.current = initialDirty;

    const initTimer = window.setTimeout(() => {
      setState(initialState);
      setHasUnsyncedChanges(initialDirty);
      setSyncErrorCode(null);
      if (loaded.hadCorruptData) {
        setStorageWarningKey('kitchen.corruptBackupWarning');
      }
      setLegacyPrompt(null);
      setHydrated(true);
      if (isBrowserOffline()) {
        setSyncStatus('offline');
      } else {
        void runSyncCycle({ forceFullPull: true });
      }
    }, 0);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'hidden') {
        if (dirtyRef.current && !isBrowserOffline()) {
          void runSyncCycle({ keepalive: true });
        }
        return;
      }
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastFocusSyncMsRef.current < FOCUS_DEBOUNCE_MS) return;
      lastFocusSyncMsRef.current = now;
      void runSyncCycle();
    };

    const handlePageHide = () => {
      if (dirtyRef.current && !isBrowserOffline()) {
        void runSyncCycle({ keepalive: true });
      }
    };

    const handleOnline = () => {
      clearSyncErrorBackoff();
      void runSyncCycle();
    };

    const handleOffline = () => {
      clearDebounceTimer();
      setSyncStatus('offline');
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const pollId = window.setInterval(() => {
      if (document.visibilityState !== 'visible' || isBrowserOffline()) return;
      if (Date.now() < nextAllowedPollAtMsRef.current) return;
      void runSyncCycle();
    }, POLL_INTERVAL_MS);

    return () => {
      clearDebounceTimer();
      generationRef.current += 1;
      window.clearTimeout(initTimer);
      window.clearInterval(pollId);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [uid, runSyncCycle, clearDebounceTimer, clearSyncErrorBackoff]);

  const updateState = useCallback(
    (updater: FridgeKeeperState | ((prev: FridgeKeeperState) => FridgeKeeperState)) => {
      const targetUid = activeUidRef.current;
      const prev = currentRef.current;
      const rawNext = typeof updater === 'function' ? updater(prev) : updater;
      if (rawNext === prev) return;
      const next: FridgeKeeperState =
        rawNext.usageLog.length > MAX_USAGE_LOG_ENTRIES
          ? { ...rawNext, usageLog: capUsageLog(rawNext.usageLog) }
          : rawNext;

      currentRef.current = next;
      setState(next);

      if (!targetUid) return;

      // If user edits while the legacy migration banner is open, keep their edits inside the legacy snapshot
      if (legacyPromptRef.current) {
        const updatedPrompt: LegacyMigrationPrompt = {
          ...legacyPromptRef.current,
          localState: next,
        };
        legacyPromptRef.current = updatedPrompt;
        setLegacyPrompt(updatedPrompt);
        setHasUnsyncedChanges(true);
        setSyncStatus('pending');
        return;
      }

      dirtyRef.current = true;
      setHasUnsyncedChanges(true);
      mutationSeqRef.current += 1;
      clearSyncErrorBackoff();
      persistEnvelope(targetUid, next, syncedBaseRef.current, versionRef.current);

      if (isBrowserOffline()) {
        clearDebounceTimer();
        setSyncStatus('offline');
      } else {
        setSyncStatus(inFlightRef.current ? 'syncing' : 'pending');
        clearDebounceTimer();
        debounceTimerRef.current = window.setTimeout(() => {
          debounceTimerRef.current = null;
          void runSyncCycle();
        }, PUT_DEBOUNCE_MS);
      }
    },
    [clearDebounceTimer, clearSyncErrorBackoff, persistEnvelope, runSyncCycle]
  );

  const triggerSyncNow = useCallback(() => {
    if (!activeUidRef.current) return;
    if (isBrowserOffline()) {
      setSyncStatus('offline');
      return;
    }
    clearSyncErrorBackoff();
    void runSyncCycle({ forceFullPull: !dirtyRef.current });
  }, [clearSyncErrorBackoff, runSyncCycle]);

  const resolveLegacyMergeOrUpload = useCallback(() => {
    const targetUid = activeUidRef.current;
    const prompt = legacyPromptRef.current;
    if (!targetUid || !prompt) return;

    const nextState = prompt.cloudState
      ? mergeKitchenState(null, prompt.localState, prompt.cloudState)
      : prompt.localState;

    currentRef.current = nextState;
    syncedBaseRef.current = prompt.cloudState;
    versionRef.current = prompt.cloudVersion;
    dirtyRef.current = true;
    setHasUnsyncedChanges(true);
    mutationSeqRef.current += 1;
    legacyPromptRef.current = null;

    clearLegacyLocalState();
    persistEnvelope(targetUid, nextState, prompt.cloudState, prompt.cloudVersion);
    setLegacyPrompt(null);
    setState(nextState);

    if (isBrowserOffline()) {
      setSyncStatus('offline');
    } else {
      void runSyncCycle();
    }
  }, [persistEnvelope, runSyncCycle]);

  const resolveLegacyUseCloudOrDiscard = useCallback(() => {
    const targetUid = activeUidRef.current;
    const prompt = legacyPromptRef.current;
    if (!targetUid || !prompt) return;

    const nextState = prompt.cloudState ?? createEmptyState();
    currentRef.current = nextState;
    syncedBaseRef.current = prompt.cloudState;
    versionRef.current = prompt.cloudVersion;
    dirtyRef.current = false;
    setHasUnsyncedChanges(false);
    legacyPromptRef.current = null;

    clearLegacyLocalState();
    persistEnvelope(targetUid, nextState, prompt.cloudState, prompt.cloudVersion);
    setLegacyPrompt(null);
    setState(nextState);
    setLastSyncedAt(new Date().toISOString());
    setSyncStatus('synced');
  }, [persistEnvelope]);

  const clearLocalForSignOut = useCallback(() => {
    clearDebounceTimer();
    const targetUid = activeUidRef.current;
    if (targetUid) {
      clearUserSyncEnvelope(targetUid);
    }
    generationRef.current += 1;
    activeUidRef.current = null;
    const empty = createEmptyState();
    currentRef.current = empty;
    syncedBaseRef.current = null;
    versionRef.current = 0;
    dirtyRef.current = false;
    setHasUnsyncedChanges(false);
    pendingFlushRef.current = false;
    inFlightRef.current = false;
    legacyPromptRef.current = null;
    clearSyncErrorBackoff();
    setLegacyPrompt(null);
    setState(empty);
    setSyncStatus('idle');
    setLastSyncedAt(null);
  }, [clearDebounceTimer, clearSyncErrorBackoff]);

  const clearStorageWarning = useCallback(() => {
    setStorageWarningKey(null);
  }, []);

  return {
    state,
    hydrated,
    syncStatus,
    syncErrorCode,
    lastSyncedAt,
    hasUnsyncedChanges,
    storageWarningKey,
    clearStorageWarning,
    legacyPrompt,
    updateState,
    triggerSyncNow,
    resolveLegacyMergeOrUpload,
    resolveLegacyUseCloudOrDiscard,
    clearLocalForSignOut,
  };
}
