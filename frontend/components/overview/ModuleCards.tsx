'use client';

import Link from 'next/link';
import { t } from '@/lib/i18n';
import { useNav } from '@/lib/nav';
import { cn } from '@/lib/utils';
import { ModuleTile } from '@/components/layout/ModuleTile';
import { cardButtonStyles } from '@/components/ui/card';

/** The modules the user may open, each in its colour. */
export function ModuleCards() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {useNav().filter((group) => group.module !== 'dashboard').map((group) => (
        <Link key={group.module} data-module={group.module} href={group.links[0].href}
          className={cn(cardButtonStyles, 'flex items-start gap-3 bg-linear-to-bl from-module/10 to-transparent to-60% p-4 rtl:bg-linear-to-br')}>
          <ModuleTile icon={group.icon} filled className="size-10 rounded-lg [&>svg]:size-6" />
          <span className="min-w-0">
            <span className="block font-semibold">{t(group.label)}</span>
            <span className="mt-0.5 block text-sm text-muted-foreground">{group.links.filter((l) => !l.exact).map((l) => t(l.label)).join(t(', '))}</span>
          </span>
        </Link>
      ))}
    </div>
  );
}
