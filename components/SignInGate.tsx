'use client';

import React, { useState } from 'react';
import { AlertTriangle, ExternalLink, Loader2, LogIn, LogOut, Refrigerator } from 'lucide-react';
import { t, type Locale } from '@/lib/i18n';
import {
  FirebaseAuthUiError,
  signInWithFirebaseGoogle,
  signOutFirebaseSession,
} from '@/lib/firebase-client';

interface SignInGateProps {
  status: 'checking' | 'unauthenticated' | 'forbidden';
  locale: Locale;
  onChangeLocale: (locale: Locale) => void;
  deniedEmail?: string | null;
  authErrorCode?: string | null;
  onSignedIn?: (user: { email: string; name: string; uid?: string }) => void;
  onForbidden?: (email: string | null) => void;
  onSignOut?: () => Promise<void>;
}

function mapFirebaseError(err: unknown, locale: Locale): string {
  if (err instanceof FirebaseAuthUiError) {
    if (err.code === 'auth/popup-blocked') {
      return t(locale, 'auth.errPopupBlocked');
    }
    if (err.code === 'auth/unauthorized-domain') {
      return t(locale, 'auth.errUnauthorizedDomain');
    }
    if (err.code === 'FIREBASE_CONFIG_MISSING') {
      return t(locale, 'auth.errNotConfigured');
    }
    if (err.code === 'AUTH_CONFIG_MISSING') {
      return t(locale, 'auth.errServerNotConfigured');
    }
    return t(locale, 'auth.errorGeneric', { code: err.code });
  }
  return t(locale, 'auth.errStartSignIn');
}

export async function triggerSignOut(): Promise<void> {
  await signOutFirebaseSession();
}

export default function SignInGate({
  status,
  locale,
  onChangeLocale,
  deniedEmail,
  authErrorCode,
  onSignedIn,
  onForbidden,
  onSignOut,
}: SignInGateProps) {
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const result = await signInWithFirebaseGoogle();
      if (result.status === 'authenticated' && result.user) {
        if (onSignedIn) {
          onSignedIn(result.user);
        } else {
          window.location.reload();
        }
        return;
      }
      if (result.status === 'forbidden') {
        if (onForbidden) {
          onForbidden(result.email ?? null);
        }
        setSubmitting(false);
        return;
      }
      // User closed the popup before completing sign-in
      setSubmitting(false);
    } catch (err) {
      setErrorMsg(mapFirebaseError(err, locale));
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
      setSubmitting(false);
    } catch {
      setErrorMsg(t(locale, 'auth.errSignOut'));
      setSubmitting(false);
    }
  };

  const isAccessDenied = status === 'forbidden' || authErrorCode === 'AccessDenied';

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)]">
      <header className="bg-[var(--bg-surface)] border-b border-[var(--border-subtle)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <span className="text-xl font-extrabold tracking-tight text-[var(--text-primary)] font-display">
            {t(locale, 'app.name')}
          </span>
          <div
            role="group"
            aria-label={t(locale, 'settings.languageTitle')}
            className="inline-flex items-center gap-1 p-1 bg-[var(--bg-subtle)] border border-[var(--border-subtle)] rounded-[12px]"
          >
            <button
              type="button"
              aria-pressed={locale === 'en'}
              onClick={() => onChangeLocale('en')}
              className={`min-h-[44px] min-w-[44px] px-3 py-1.5 text-[13px] font-semibold rounded-[8px] fk-press ui-ease focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1 ${
                locale === 'en'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              aria-pressed={locale === 'vi'}
              onClick={() => onChangeLocale('vi')}
              className={`min-h-[44px] min-w-[44px] px-3 py-1.5 text-[13px] font-semibold rounded-[8px] fk-press ui-ease focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1 ${
                locale === 'vi'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              VI
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-[var(--bg-surface)] rounded-[var(--radius-panel)] border border-[var(--border-subtle)] shadow-[0_1px_3px_rgba(15,23,42,0.05),0_8px_24px_-8px_rgba(15,23,42,0.07)] p-6 sm:p-7 space-y-5">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-[var(--radius-control)] bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center shrink-0">
              <Refrigerator className="w-6 h-6 text-[var(--accent)]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl font-extrabold text-[var(--text-primary)] tracking-tight text-balance font-display">
                {t(locale, 'app.name')}
              </h1>
              <p className="text-sm text-[var(--text-secondary)] mt-0.5">
                {t(locale, 'app.tagline')}
              </p>
            </div>
          </div>

          {status === 'checking' ? (
            <div role="status" aria-live="polite" className="space-y-4 pt-1">
              <div className="h-[46px] w-full rounded-[var(--radius-control)] fk-skeleton" aria-hidden="true" />
              <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2" aria-hidden="true">
                <div className="h-3.5 w-full rounded-[var(--radius-inner)] fk-skeleton" />
                <div className="h-3.5 w-3/4 rounded-[var(--radius-inner)] fk-skeleton" />
              </div>
              <div className="flex items-center justify-center gap-2 text-[13px] font-medium text-[var(--text-secondary)]">
                <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" aria-hidden="true" />
                <span>{t(locale, 'auth.checking')}</span>
              </div>
            </div>
          ) : (
            <>
              {isAccessDenied && (
                <div
                  role="alert"
                  className="rounded-[var(--radius-control)] bg-amber-50 border border-amber-200 p-3.5 text-[13px] leading-relaxed text-amber-950 flex items-start gap-2.5"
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
                  className="rounded-[var(--radius-control)] bg-red-50 border border-red-200 p-3.5 text-[13px] leading-relaxed text-red-900 flex items-start gap-2.5"
                >
                  <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{t(locale, 'auth.errorGeneric', { code: authErrorCode })}</span>
                </div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-[var(--radius-control)] bg-red-50 border border-red-200 p-3.5 text-[13px] leading-relaxed text-red-900"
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
                    className="w-full min-h-[44px] px-4 py-2.5 text-sm font-semibold rounded-[var(--radius-control)] bg-[var(--text-primary)] text-white hover:bg-slate-800 disabled:opacity-50 inline-flex items-center justify-center gap-2 fk-press ui-ease focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2"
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
                    className="w-full min-h-[44px] px-4 py-2.5 text-sm font-semibold rounded-[var(--radius-control)] bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 inline-flex items-center justify-center gap-2 fk-press ui-ease focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2"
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

              <div className="pt-4 border-t border-[var(--border-subtle)] text-[13px] leading-relaxed text-[var(--text-secondary)] flex items-start gap-2.5">
                <ExternalLink className="w-4 h-4 text-[var(--text-muted)] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {t(locale, 'auth.browserTipPrefix')}
                  <strong className="font-semibold text-[var(--text-primary)]">Safari</strong>
                  {t(locale, 'auth.browserTipMiddle')}
                  <strong className="font-semibold text-[var(--text-primary)]">Chrome</strong>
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

