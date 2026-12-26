'use client';

import type { ReactNode } from 'react';
import { Dialog } from '@base-ui/react/dialog';

import { cn } from '@/lib/utils';
import { backdropStyles } from './dialog-styles';

/** The menu of a phone, from the side where a line begins. */
export function SideDrawer({ open, onClose, label, children }: { open: boolean; onClose: () => void; label: string; children: ReactNode }) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Backdrop className={cn(backdropStyles, 'md:hidden print:hidden')} />
        <Dialog.Popup
          data-slot="side-drawer" aria-label={label}
          className={cn('fixed inset-y-0 start-0 z-50 shadow-lg outline-none transition-transform duration-250 ease-in-out motion-reduce:transition-none md:hidden print:hidden',
            'ltr:data-ending-style:-translate-x-full ltr:data-starting-style:-translate-x-full rtl:data-ending-style:translate-x-full rtl:data-starting-style:translate-x-full')}
        >
          {children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
