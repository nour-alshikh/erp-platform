'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';

/** A box of a dashboard. `href` is the screen with the whole list, for those who may open it. */
export function Panel({ title, href, permission, children }: { title: string; href?: string; permission?: string; children: ReactNode }) {
  const { hasPermission } = usePermissions();

  return (
    <Card title={title} action={href && (!permission || hasPermission(permission)) && (
      <Link href={href} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'shrink-0')}>
        {t('View all')}<Icon name="arrow_forward" />
      </Link>
    )}>
      {children}
    </Card>
  );
}
