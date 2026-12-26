'use client';

import { useLayoutEffect, useRef } from 'react';

import { t } from '@/lib/i18n';

/** One tile for each module, in its colour. */
const modules = ['sales', 'purchasing', 'inventory', 'accounting', 'dashboard', 'hr', 'crm', 'pos', 'manufacturing'];

/** The whole screen while the app opens: before it knows its language and who is signed in, there is no page to outline. */
export function AppLoader() {
  const box = useRef<HTMLDivElement>(null);

  // The app draws it more than once while it opens. Counted from one moment, the wave goes on instead of starting again.
  useLayoutEffect(() => {
    box.current?.getAnimations?.({ subtree: true }).forEach((animation) => { animation.startTime = 0; });
  }, []);

  return (
    <div ref={box} role="status" data-slot="app-loader" className="fixed inset-0 z-50 flex items-center justify-center bg-background print:hidden">
      <span className="sr-only">{t('Loading…')}</span>
      <div aria-hidden dir="ltr" className="grid grid-cols-3 gap-1.5">
        {modules.map((module, i) => (
          <span key={module} data-module={module} className="app-loader-tile size-4 rounded-[5px] bg-module" style={{ animationDelay: `${((i % 3) + Math.floor(i / 3)) * 110}ms` }} />
        ))}
      </div>
    </div>
  );
}
