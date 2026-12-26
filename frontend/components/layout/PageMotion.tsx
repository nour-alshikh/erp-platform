'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';

import { cn } from '@/lib/utils';

/** Where a page comes from: deeper ones from the end of the line, their list from its start, all others from below. */
function wayTo(next: string, last: string) {
  if (next.startsWith(`${last}/`)) return 'deeper';
  return last.startsWith(`${next}/`) ? 'back' : 'beside';
}

/** The page a click leads to, or null when it opens none in this tab. */
function targetOf(e: MouseEvent) {
  const link = e.target instanceof Element ? e.target.closest('a') : null;
  if (!link?.href || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || link.hasAttribute('download')) return null;
  if ((link.target && link.target !== '_self') || link.origin !== window.location.origin) return null;
  return link.pathname;
}

/** Moves each new page into its place, and shows a line at the top while a page that was clicked is still on its way. */
export function PageMotion({ className, children }: { className?: string; children: ReactNode }) {
  const pathname = usePathname();
  const page = useRef<HTMLDivElement>(null);
  const last = useRef<string | null>(null);
  /** The page it was clicked on. Once another one is open, the wait is over. */
  const [leaving, setLeaving] = useState<string | null>(null);

  useLayoutEffect(() => {
    const from = last.current;
    last.current = pathname;
    if (from === pathname) return;

    // Next stops at the page itself, below the line that says the module.
    if (from && !window.location.hash) page.current?.closest('main')?.scrollTo(0, 0);

    const way = from ? wayTo(pathname, from) : null;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const side = document.documentElement.dir === 'rtl' ? -16 : 16;
    const start = !way || still ? 'none' : way === 'beside' ? 'translateY(12px)' : `translateX(${way === 'deeper' ? side : -side}px)`;
    page.current?.animate?.(
      [{ opacity: 0, transform: start }, { opacity: 1, transform: 'none' }],
      { duration: still ? 120 : 280, easing: 'cubic-bezier(0.05, 0.7, 0.1, 1)' },
    );
  }, [pathname]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    // Before the link itself, which stops the click from going on.
    const onClick = (e: MouseEvent) => {
      const target = targetOf(e);
      if (!target || target === window.location.pathname) return;
      setLeaving(window.location.pathname);
      clearTimeout(timer);
      timer = setTimeout(() => setLeaving(null), 10_000);
    };
    document.addEventListener('click', onClick, true);
    return () => { document.removeEventListener('click', onClick, true); clearTimeout(timer); };
  }, []);

  return (
    <>
      {leaving === pathname && <div aria-hidden data-slot="page-progress" className="page-progress fixed inset-x-0 top-0 z-50 h-0.75 overflow-hidden print:hidden"><span className="block h-full bg-tertiary" /></div>}
      <div ref={page} data-slot="page" className={cn(className)}>{children}</div>
    </>
  );
}
