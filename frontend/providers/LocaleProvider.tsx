'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { AppLoader } from '@/components/ui/app-loader';
import { setLocale, t, type Locale } from '@/lib/i18n';

const LocaleContext = createContext<{ locale: Locale; toggle: () => void }>({ locale: 'en', toggle: () => {} });

function apply(locale: Locale) {
  setLocale(locale);
  document.documentElement.setAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
  document.documentElement.setAttribute('lang', locale);
  document.title = t('ERP System');
}

/** The language, and with it the direction. Everything below waits for it, and is drawn again when it changes. */
export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, setCurrent] = useState<Locale | null>(null);

  function change(next: Locale) {
    apply(next);
    setCurrent(next);
  }

  // Saved as a direction, from when that was all the button changed.
  useEffect(() => change(localStorage.getItem('dir') === 'rtl' ? 'ar' : 'en'), []);

  if (!locale) return <AppLoader />;

  const toggle = () => {
    const next = locale === 'ar' ? 'en' : 'ar';
    localStorage.setItem('dir', next === 'ar' ? 'rtl' : 'ltr');
    change(next);
  };

  return <LocaleContext.Provider key={locale} value={{ locale, toggle }}>{children}</LocaleContext.Provider>;
}

export const useLocale = () => useContext(LocaleContext);
