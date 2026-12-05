'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { getInitialLocale, t, type Locale } from '@/lib/i18n';

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [locale, setLocale] = useState<Locale>('en');

  useEffect(() => {
    const timer = window.setTimeout(() => setLocale(getInitialLocale()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--bg-page)] p-4">
      <div
        role="alert"
        className="w-full max-w-md bg-[var(--bg-surface)] rounded-[var(--radius-panel)] border border-[var(--border-subtle)] shadow-[0_1px_3px_rgba(15,23,42,0.05),0_8px_24px_-8px_rgba(15,23,42,0.07)] p-6 sm:p-7 text-center space-y-5"
      >
        <div className="w-12 h-12 rounded-[var(--radius-control)] bg-red-50 border border-red-200 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6 text-red-700" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-2xl font-extrabold tracking-tight text-balance text-[var(--text-primary)]">
            {t(locale, 'error.title')}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            {t(locale, 'error.body')}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={reset}
            className="min-h-[44px] px-4 py-2 text-sm font-semibold rounded-[var(--radius-control)] bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] inline-flex items-center gap-2 fk-press ui-ease focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            {t(locale, 'error.tryAgain')}
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-[44px] px-4 py-2 text-sm font-semibold rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] fk-press ui-ease focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2"
          >
            {t(locale, 'error.reloadPage')}
          </button>
        </div>
      </div>
    </div>
  );
}

