'use client';

import React, { useState } from 'react';
import { AlertTriangle, ExternalLink, Loader2, LogIn, LogOut, Refrigerator } from 'lucide-react';

interface SignInGateProps {
  status: 'checking' | 'unauthenticated' | 'forbidden';
  deniedEmail?: string | null;
  authErrorCode?: string | null;
  onSignOut?: () => Promise<void>;
}

/**
 * Posts directly to NextAuth's server routes using a fetched CSRF token
 * so no next-auth client library is downloaded to the browser.
 */
async function submitAuthPost(actionPath: string, callbackUrl: string): Promise<void> {
  const res = await fetch('/api/auth/csrf', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('Could not start sign-in. Please try again.');
  }
  const data = (await res.json()) as { csrfToken?: string };
  if (!data.csrfToken) {
    throw new Error('Missing sign-in security token. Please try again.');
  }

  const form = document.createElement('form');
  form.method = 'POST';
  form.action = actionPath;

  const csrfInput = document.createElement('input');
  csrfInput.type = 'hidden';
  csrfInput.name = 'csrfToken';
  csrfInput.value = data.csrfToken;
  form.appendChild(csrfInput);

  const cbInput = document.createElement('input');
  cbInput.type = 'hidden';
  cbInput.name = 'callbackUrl';
  cbInput.value = callbackUrl;
  form.appendChild(cbInput);

  document.body.appendChild(form);
  form.submit();
}

export async function triggerGoogleSignIn(): Promise<void> {
  await submitAuthPost('/api/auth/signin/google', '/');
}

export async function triggerSignOut(): Promise<void> {
  await submitAuthPost('/api/auth/signout', '/');
}

export default function SignInGate({
  status,
  deniedEmail,
  authErrorCode,
  onSignOut,
}: SignInGateProps) {
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await triggerGoogleSignIn();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not start Google sign-in.');
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      if (onSignOut) {
        await onSignOut();
      } else {
        await triggerSignOut();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not sign out.');
      setSubmitting(false);
    }
  };

  const isAccessDenied = status === 'forbidden' || authErrorCode === 'AccessDenied';

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F9]">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <span className="text-lg font-extrabold tracking-tight text-slate-900 font-display">
            FridgeKeeper
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 sm:p-7 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
              <Refrigerator className="w-6 h-6 text-teal-700" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900 tracking-tight font-display">
                FridgeKeeper
              </h1>
              <p className="text-xs text-slate-600">
                Shared household fridge and pantry tracker
              </p>
            </div>
          </div>

          {status === 'checking' ? (
            <div
              role="status"
              className="flex items-center gap-2.5 py-6 justify-center text-sm font-medium text-slate-600"
            >
              <Loader2 className="w-4 h-4 animate-spin text-teal-700" aria-hidden="true" />
              <span>Checking sign-in status...</span>
            </div>
          ) : (
            <>
              {isAccessDenied && (
                <div
                  role="alert"
                  className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-950 flex items-start gap-2.5"
                >
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-1">
                    <p className="font-semibold">Account not on the household allow-list</p>
                    <p>
                      {deniedEmail
                        ? `${deniedEmail} is not allowed to open this kitchen. Ask the owner to add this Gmail address in Vercel settings.`
                        : 'That Google account is not allowed to open this kitchen. Ask the owner to add your Gmail address in Vercel settings, or sign in with an approved account.'}
                    </p>
                  </div>
                </div>
              )}

              {authErrorCode && authErrorCode !== 'AccessDenied' && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 border border-red-200 p-3.5 text-xs text-red-900 flex items-start gap-2.5"
                >
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Sign-in could not be completed ({authErrorCode}). Please try again.</span>
                </div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-900"
                >
                  {errorMsg}
                </div>
              )}

              <div className="space-y-2.5">
                {status === 'forbidden' ? (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleSignOut}
                    className="w-full min-h-[44px] px-4 py-2.5 text-sm font-semibold rounded-xl bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <LogOut className="w-4 h-4" aria-hidden="true" />
                    )}
                    Sign out and switch account
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleGoogleSignIn}
                    className="w-full min-h-[44px] px-4 py-2.5 text-sm font-semibold rounded-xl bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <LogIn className="w-4 h-4" aria-hidden="true" />
                    )}
                    Sign in with Google
                  </button>
                )}
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600 flex items-start gap-2">
                <ExternalLink className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Open this page in <strong>Safari</strong> or <strong>Chrome</strong>. Google
                  blocks sign-in inside built-in browsers of chat apps like Zalo or Messenger.
                </span>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
