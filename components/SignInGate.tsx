'use client';

import React, { useState } from 'react';
import { AlertTriangle, ExternalLink, Loader2, LogIn, LogOut, Refrigerator } from 'lucide-react';
import { t, type Locale } from '@/lib/i18n';

interface SignInGateProps {
  status: 'checking' | 'unauthenticated' | 'forbidden';
  locale: Locale;
  onChangeLocale: (locale: Locale) => void;
  deniedEmail?: string | null;
  authErrorCode?: string | null;
  onSignOut?: () => Promise<void>;
}

/**
 * Posts directly to NextAuth's server routes using a fetched CSRF token
 * so no next-auth client library is downloaded to the browser.
 */
async function submitAuthPost(
  actionPath: string,
  callbackUrl: string,
  locale: Locale
): Promise<void> {
  const res = await fetch('/api/auth/csrf', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(t(locale, 'auth.errStartSignIn'));
  }
  const data = (await res.json()) as { csrfToken?: string };
  if (!data.csrfToken) {
    throw new Error(t(locale, 'auth.errMissingToken'));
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

export async function triggerGoogleSignIn(locale: Locale = 'en'): Promise<void> {
  await submitAuthPost('/api/auth/signin/google', '/', locale);
}

export async function triggerSignOut(locale: Locale = 'en'): Promise<void> {
  await submitAuthPost('/api/auth/signout', '/', locale);
}

export default function SignInGate({
  status,
  locale,
  onChangeLocale,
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
      await triggerGoogleSignIn(locale);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t(locale, 'auth.errStartSignIn'));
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
        await triggerSignOut(locale);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t(locale, 'auth.errSignOut'));
      setSubmitting(false);
    }
  };

  const isAccessDenied = status === 'forbidden' || authErrorCode === 'AccessDenied';

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F9]">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <span className="text-lg font-extrabold tracking-tight text-slate-900 font-display">
            {t(locale, 'app.name')}
          </span>
          <div
            role="group"
            aria-label={t(locale, 'settings.languageTitle')}
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
          >
            <button
              type="button"
              aria-pressed={locale === 'en'}
              onClick={() => onChangeLocale('en')}
              className={`min-h-[44px] min-w-[44px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                locale === 'en'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              aria-pressed={locale === 'vi'}
              onClick={() => onChangeLocale('vi')}
              className={`min-h-[44px] min-w-[44px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                locale === 'vi'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              VI
            </button>
          </div>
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
                {t(locale, 'app.name')}
              </h1>
              <p className="text-xs text-slate-600">{t(locale, 'app.tagline')}</p>
            </div>
          </div>

          {status === 'checking' ? (
            <div
              role="status"
              className="flex items-center gap-2.5 py-6 justify-center text-sm font-medium text-slate-600"
            >
              <Loader2 className="w-4 h-4 animate-spin text-teal-700" aria-hidden="true" />
              <span>{t(locale, 'auth.checking')}</span>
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
                    <p className="font-semibold">{t(locale, 'auth.deniedTitle')}</p>
                    <p>
                      {deniedEmail
                        ? t(locale, 'auth.deniedWithEmail', { email: deniedEmail })
                        : t(locale, 'auth.deniedGeneric')}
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
                  <span>{t(locale, 'auth.errorGeneric', { code: authErrorCode })}</span>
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
                    {t(locale, 'auth.signOutSwitch')}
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
                    {t(locale, 'auth.signInGoogle')}
                  </button>
                )}
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600 flex items-start gap-2">
                <ExternalLink className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {t(locale, 'auth.browserTipPrefix')}
                  <strong>Safari</strong>
                  {t(locale, 'auth.browserTipMiddle')}
                  <strong>Chrome</strong>
                  {t(locale, 'auth.browserTipSuffix')}
                </span>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
