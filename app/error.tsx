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
    <div className="min-h-screen flex items-center justify-center bg-[#F6F8F9] p-4">
      <div
        role="alert"
        className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-4"
      >
        <div className="w-12 h-12 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6 text-red-600" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h1 className="text-lg font-bold text-slate-900">{t(locale, 'error.title')}</h1>
          <p className="text-sm text-slate-600">{t(locale, 'error.body')}</p>
        </div>
        <div className="flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={reset}
            className="min-h-[44px] px-4 py-2 text-sm font-semibold rounded-xl bg-teal-700 text-white hover:bg-teal-800 inline-flex items-center gap-2 transition-colors"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            {t(locale, 'error.tryAgain')}
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-[44px] px-4 py-2 text-sm font-semibold rounded-xl border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors"
          >
            {t(locale, 'error.reloadPage')}
          </button>
        </div>
      </div>
    </div>
  );
}
