'use client';

import { Toaster as Primitive } from 'sonner';

import { t } from '@/lib/i18n';
import { useIsPhone } from '@/lib/hooks/usePreference';
import { cn } from '@/lib/utils';
import { Icon, type IconName } from './icon';

const look = (icon: IconName, tone: string) => (
  <span className={cn('flex size-8 items-center justify-center rounded-lg [&>svg]:size-5', tone)}><Icon name={icon} /></span>
);

/** The short messages after an action: `toast.success(…)` and `toast.error(…)` from `sonner`. On the left at the bottom; on a phone at the top, where no sheet or keyboard covers them. */
export function Toaster() {
  const phone = useIsPhone();
  return (
    <Primitive
      position={phone ? 'top-center' : 'bottom-left'} duration={5000} closeButton containerAriaLabel={t('Notifications')}
      icons={{
        success: look('check_circle', 'bg-success/10 text-success'),
        error: look('error', 'bg-destructive/10 text-destructive'),
        warning: look('warning', 'bg-warning/10 text-warning'),
        info: look('info', 'bg-info/10 text-info'),
        close: <Icon name="close" className="size-4.5" />,
      }}
      toastOptions={{
        unstyled: true,
        closeButtonAriaLabel: t('Close'),
        classNames: {
          toast: 'pointer-events-auto flex w-(--width) items-start gap-3 rounded-xl border bg-popover p-3 font-sans text-sm text-popover-foreground shadow-lg',
          error: 'border-destructive/40!',
          icon: 'shrink-0',
          content: 'min-w-0 flex-1 space-y-0.5 py-1.5',
          title: 'font-medium break-words whitespace-pre-line',
          description: 'text-muted-foreground',
          closeButton: 'state-layer order-last flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
        },
      }}
    />
  );
}
