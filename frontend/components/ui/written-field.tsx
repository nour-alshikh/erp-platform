'use client';

import { forwardRef, useId, useImperativeHandle, useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactNode } from 'react';
import { Popover } from '@base-ui/react/popover';

import { useIsPhone } from '@/lib/hooks/usePreference';
import { cn } from '@/lib/utils';
import { useFieldControl } from '@/components/ui/field';
import { fieldStyles } from '@/components/ui/field-styles';
import { Icon, type IconName } from '@/components/ui/icon';
import { GAP, popupStyles, usePress } from '@/components/ui/select';
import { Sheet } from '@/components/ui/sheet';

/** What a `DateField` and a `TimeField` take, as any field does. */
export interface WrittenProps {
  value: string;
  onChange: (e: { target: { value: string } }) => void;
  required?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  id?: string;
  name?: string;
  title?: string;
  className?: string;
  onBlur?: () => void;
  'aria-label'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}

/** What is given to the part that opens under the field. */
export interface PanelProps {
  id: string;
  /** Bigger targets, for a finger. */
  large: boolean;
  /** It takes the keyboard. */
  autoFocus: boolean;
  onPick: (value: string) => void;
}

const Panel = ({ show, ...props }: PanelProps & { show: (props: PanelProps) => ReactNode }) => show(props);

/**
 * A value that is written in many ways or chosen from what opens under it, and in a sheet on a phone. What is written
 * is read when the field is left, or as soon as it is whole. The arrow down goes into the choices.
 */
export const WrittenField = forwardRef<HTMLInputElement, WrittenProps & {
  /** The text of a value. */
  write: (value: string) => string;
  /** The value of a text, or null for what cannot be read. */
  read: (text: string) => string | null;
  /** True for a text that needs nothing more, and so is taken while the keyboard is still in the field. */
  isWhole: (text: string) => boolean;
  /** Why a text that is not empty is refused, or an empty text. */
  problemOf: (text: string) => string;
  icon: IconName;
  /** What the button at the end does. */
  openText: string;
  /** The name of what opens, for a field without a label. */
  heading: string;
  placeholder: string;
  popupClassName?: string;
  children: (props: PanelProps) => ReactNode;
}>(function WrittenField({
  value, onChange, write, read, isWhole, problemOf, icon, openText, heading, placeholder, popupClassName, children,
  required, disabled, className, onBlur, id, ...props
}, ref) {
  const { control, accept, label } = useFieldControl(id);
  const { origin, pressProps } = usePress();
  const phone = useIsPhone();
  const panelId = useId();
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  /** With the keyboard in the choices, or still in the field. */
  const [open, setOpen] = useState<'field' | 'panel' | null>(null);
  /** What is being written. Null shows the value. */
  const [draft, setDraft] = useState<string | null>(null);
  const [told, setTold] = useState(value);

  useImperativeHandle(ref, () => input.current!, []);

  // Changed from outside, and not by what is written here.
  if (value !== told) {
    setTold(value);
    setDraft(null);
  }

  const text = draft ?? write(value);
  /** A missing value is left to `required`. */
  const refusal = (written: string) => (written.trim() ? problemOf(written) : '');
  const problem = refusal(text);
  useLayoutEffect(() => { input.current?.setCustomValidity(problem); }, [problem]);

  function tell(next: string) {
    if (next === value) return;
    setTold(next);
    onChange({ target: { value: next } });
  }

  function type(element: HTMLInputElement) {
    const written = element.value;
    // Now and not after drawing: the `Field` around it asks about it right after this.
    element.setCustomValidity(refusal(written));
    setDraft(written);
    const next = isWhole(written) ? read(written) : null;
    if (next) tell(next);
    else if (!written.trim()) tell('');
  }

  /** Done writing: what can be read becomes the value, and the rest stays to be corrected. */
  function finish() {
    if (draft === null) return;
    const next = read(draft);
    if (next || !draft.trim()) setDraft(null);
    tell(next ?? '');
  }

  function choose(next: string) {
    input.current?.setCustomValidity('');
    setDraft(null);
    setOpen(null);
    accept?.();
    tell(next);
    input.current?.focus();
  }

  /** Closes the choices and nothing else: a dialog around the field listens for the same key. */
  function onEscape(e: KeyboardEvent) {
    if (e.key !== 'Escape' || !open) return;
    e.stopPropagation();
    setOpen(null);
    input.current?.focus();
  }

  /** The first press opens it and takes all of the text, so that writing replaces it. The next one puts the cursor where it is. */
  function press() {
    if (open) return;
    input.current?.select();
    setOpen('field');
  }

  function onKeyDown(e: KeyboardEvent) {
    onEscape(e);
    if (e.key === 'ArrowDown') { e.preventDefault(); finish(); setOpen('panel'); }
    if (e.key === 'Enter') { finish(); setOpen(null); }
    if (e.key === 'Tab') setOpen(null);
  }

  function leave(e: FocusEvent) {
    if (box.current?.contains(e.relatedTarget)) return;
    finish();
    onBlur?.();
  }

  const title = props['aria-label'] ?? label ?? heading;
  const panel = <Panel show={children} id={panelId} large={phone} autoFocus={open === 'panel' || phone} onPick={choose} />;

  return (
    <>
      <div ref={box} data-slot="written-field" className={cn('relative w-full min-w-0', className)} {...pressProps} onBlur={leave}>
        <input
          ref={input} type="text" autoComplete="off" dir="ltr" role="combobox" aria-haspopup="dialog" aria-expanded={!!open} aria-controls={open ? panelId : undefined}
          {...control} {...props} required={required} disabled={disabled} value={text} placeholder={placeholder}
          // A phone opens the choices in place of its keyboard.
          inputMode={phone ? 'none' : 'numeric'}
          onChange={(e) => type(e.target)} onKeyDown={onKeyDown} onClick={press}
          // Reached with Tab, its text is selected already, and the browser would take that away after the click.
          onMouseDown={(e) => { if (!open && document.activeElement === e.currentTarget) e.preventDefault(); }}
          className={cn(fieldStyles, 'h-10 py-1 ps-3 pe-9 tabular-nums rtl:ps-9 rtl:pe-3 rtl:text-right')}
        />
        <button type="button" tabIndex={-1} disabled={disabled} aria-label={openText} onClick={() => setOpen(open ? null : 'panel')}
          className="absolute inset-y-0 end-0 grid w-9 cursor-pointer place-items-center rounded-e-lg text-muted-foreground outline-none transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:text-foreground/30 [&>svg]:size-5">
          <Icon name={icon} />
        </button>
      </div>

      {phone ? <Sheet open={!!open} onOpenChange={(next) => { if (!next) setOpen(null); }} title={title}>{panel}</Sheet> : (
        <Popover.Root open={!!open} onOpenChange={(next, { reason, event }) => {
          // A press on the field itself is for the field.
          if (!next && !(reason === 'outside-press' && box.current?.contains(event.target as Node))) setOpen(null);
        }}>
          <Popover.Portal>
            <Popover.Positioner anchor={box} sideOffset={GAP} align="start" className="z-50 print:hidden">
              <Popover.Popup data-slot="written-popup" aria-label={title} style={origin} initialFocus={false} finalFocus={false} onKeyDown={onEscape}
                className={cn(popupStyles, popupClassName)}>
                {panel}
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      )}
    </>
  );
});
