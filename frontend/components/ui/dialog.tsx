'use client';

import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Dialog as Primitive } from '@base-ui/react/dialog';

import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { Button } from './button';
import { ConfirmHost, confirm } from './confirm';
import { backdropStyles, fromPress, popupMotion } from './dialog-styles';
import { Icon, type IconName } from './icon';
import { IconButton } from './icon-button';
import { usePresence } from './presence';

const FIELDS = 'input:not([type=hidden], [aria-hidden=true], :disabled), textarea:not(:disabled), [role=combobox]:not(:disabled)';

/**
 * A window over the page: in the middle, and on a phone up from the bottom edge. It is open as long as it is drawn,
 * so put it inside a `Presence`, or it will leave without its animation.
 */
export function Dialog({ title, onClose, wide, children }: {
  title: ReactNode;
  /** The cross, Escape and a press beside it. */
  onClose: () => void;
  /** For a table with fields. */
  wide?: boolean;
  children: ReactNode;
}) {
  const { open, onClosed } = usePresence();
  const [origin] = useState(fromPress);
  const popup = useRef<HTMLDivElement>(null);

  /** The first field and not the cross. A finger has to ask for the keyboard, which would cover half of the form. */
  const focusFirst = () => (window.matchMedia('(pointer: coarse)').matches ? popup.current : popup.current?.querySelector<HTMLElement>(FIELDS) ?? popup.current);

  return (
    <Primitive.Root open={open} onOpenChange={(next) => { if (!next) onClose(); }} onOpenChangeComplete={(next) => { if (!next) onClosed(); }}>
      <Primitive.Portal>
        <Primitive.Backdrop className={cn(backdropStyles, 'print:hidden')} />
        <Primitive.Viewport className="fixed inset-0 z-50 flex items-end justify-center overflow-hidden sm:items-center sm:p-6 print:hidden">
          <Primitive.Popup
            ref={popup} data-slot="dialog" initialFocus={focusFirst} style={origin}
            className={cn(popupMotion, 'flex max-h-[92dvh] w-full flex-col rounded-t-xl border bg-popover text-popover-foreground shadow-xl outline-none sm:max-h-full sm:rounded-xl',
              'max-sm:starting:translate-y-full max-sm:data-ending-style:translate-y-full max-sm:data-starting-style:translate-y-full',
              'sm:starting:scale-90 sm:data-ending-style:scale-95 sm:data-starting-style:scale-90',
              wide ? 'sm:max-w-4xl' : 'sm:max-w-2xl')}
          >
            <div className="flex min-h-14 shrink-0 items-center justify-between gap-3 border-b py-2 ps-5 pe-3">
              <Primitive.Title className="min-w-0 font-semibold break-words">{title}</Primitive.Title>
              <IconButton icon="close" label={t('Close')} onClick={onClose} />
            </div>
            {children}
            <ConfirmHost />
          </Primitive.Popup>
        </Primitive.Viewport>
      </Primitive.Portal>
    </Primitive.Root>
  );
}

/** The part of a dialog that scrolls. */
export const dialogBody = 'min-h-0 flex-1 overflow-y-auto overscroll-contain p-5';

/** What is written and chosen in a form, to notice a change. */
const contentOf = (form: HTMLFormElement | null) => JSON.stringify(
  Array.from(form?.querySelectorAll<HTMLElement>('input:not([aria-hidden=true]), textarea, [data-slot=select-value]') ?? [])
    .map((el) => (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio') ? el.checked : 'value' in el ? el.value : el.textContent)),
);

/** A form in a dialog. Closing it asks first when something was written in it. */
export function FormDialog({ title, onSubmit, onCancel, submitLabel = t('Save'), submitIcon = 'save', pending, danger, wide, children }: {
  title: ReactNode;
  onSubmit: (e: FormEvent) => void;
  onCancel: () => void;
  submitLabel?: string;
  submitIcon?: IconName;
  pending?: boolean;
  /** Sending it cancels something. */
  danger?: boolean;
  wide?: boolean;
  children: ReactNode;
}) {
  const form = useRef<HTMLFormElement>(null);
  // Before the first touch, as some values arrive after the form opens.
  const before = useRef<string | null>(null);
  const remember = () => { before.current ??= contentOf(form.current); };

  async function close() {
    if (pending) return;
    if (before.current !== null && before.current !== contentOf(form.current) && !(await confirm({
      title: t('Close without saving?'), text: t('What you wrote here will be lost.'), action: t('Close it'), icon: 'close', danger: true,
    }))) return;
    onCancel();
  }

  return (
    <Dialog title={title} onClose={close} wide={wide}>
      <form ref={form} onSubmit={onSubmit} onPointerDownCapture={remember} onKeyDownCapture={remember} className="flex min-h-0 flex-1 flex-col">
        <div className={cn(dialogBody, 'grid grid-cols-1 content-start gap-4 sm:grid-cols-2')}>{children}</div>
        <div className="flex shrink-0 gap-2 border-t px-5 py-3 *:flex-1 sm:justify-end sm:*:flex-none">
          <Button type="button" variant="outline" onClick={close}><Icon name="close" />{t('Cancel')}</Button>
          <Button type="submit" variant={danger ? 'destructive' : 'default'} loading={pending}><Icon name={submitIcon} />{submitLabel}</Button>
        </div>
      </form>
    </Dialog>
  );
}
