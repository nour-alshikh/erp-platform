'use client';

import type { ReactNode } from 'react';
import { Dialog } from '@base-ui/react/dialog';

import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { backdropStyles } from './dialog-styles';
import { IconButton } from './icon-button';

/** The bottom sheet of Material 3, for phones: it slides up from the edge the thumb is at. */
export function Sheet({ open, onOpenChange, title, footer, flush, children }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  footer?: ReactNode;
  /** The content reaches the edges, and scrolls by itself. */
  flush?: boolean;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className={cn(backdropStyles)} />
        <Dialog.Popup
          data-slot="sheet"
          className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col rounded-t-xl border-t bg-popover text-popover-foreground shadow-lg outline-none transition-transform duration-250 ease-in-out data-ending-style:translate-y-full data-starting-style:translate-y-full motion-reduce:transition-none"
        >
          <div className="flex items-center justify-between gap-2 border-b py-2 ps-4 pe-2">
            <Dialog.Title className="font-semibold">{title}</Dialog.Title>
            <IconButton icon="close" label={t('Close')} onClick={() => onOpenChange(false)} />
          </div>
          <div className={cn('min-h-0 flex-1', flush ? 'flex flex-col' : 'overflow-y-auto overscroll-contain p-4')}>{children}</div>
          {footer && <div className="flex gap-2 border-t p-4 *:flex-1">{footer}</div>}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
