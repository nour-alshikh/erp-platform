'use client';

import { forwardRef, useImperativeHandle, useRef, useState, type ComponentPropsWithoutRef } from 'react';

import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Tooltip } from '@/components/ui/tooltip';

type InputProps = ComponentPropsWithoutRef<'input'>;

const insideButton = 'absolute inset-y-1 end-1 grid w-8 cursor-pointer place-items-center rounded-md text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [&>svg]:size-5';
/** Pressing a button inside a field leaves the keyboard in the field. */
const stay = (e: { preventDefault: () => void }) => e.preventDefault();

/** A password, hidden until its eye is pressed. */
export const PasswordInput = forwardRef<HTMLInputElement, Omit<InputProps, 'type'>>(function PasswordInput({ className, ...props }, ref) {
  const [shown, setShown] = useState(false);
  const label = shown ? t('Hide the password') : t('Show the password');
  return (
    <div className={cn('relative w-full min-w-0', className)}>
      {/* The browser of Windows draws an eye of its own. */}
      <Input ref={ref} type={shown ? 'text' : 'password'} spellCheck={false} autoCapitalize="none" className="pe-10 [&::-ms-reveal]:hidden" {...props} />
      <Tooltip text={label}>
        <button type="button" aria-label={label} disabled={props.disabled} onMouseDown={stay} onClick={() => setShown(!shown)} className={insideButton}>
          <Icon name={shown ? 'visibility_off' : 'visibility'} />
        </button>
      </Tooltip>
    </div>
  );
});

/** A search box, with a button that empties it. `Esc` empties it too. */
export const SearchInput = forwardRef<HTMLInputElement, Omit<InputProps, 'type' | 'value'> & { value: string; onClear: () => void }>(function SearchInput({ className, value, onClear, onKeyDown, ...props }, ref) {
  const input = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => input.current!, []);
  return (
    <div className={cn('relative w-full min-w-0', className)}>
      <Icon name="search" className="pointer-events-none absolute start-2.5 top-1/2 size-4.5 -translate-y-1/2 text-muted-foreground" />
      <Input ref={input} type="search" value={value} className="ps-9 pe-10 [&::-webkit-search-cancel-button]:hidden" {...props}
        onKeyDown={(e) => {
          // The first press is for the text. A dialog around it closes with the next one.
          if (e.key === 'Escape' && value) { e.preventDefault(); e.stopPropagation(); onClear(); }
          onKeyDown?.(e);
        }} />
      {value && (
        <button type="button" aria-label={t('Clear the search')} onMouseDown={stay} onClick={() => { onClear(); input.current?.focus(); }}
          className={cn(insideButton, 'animate-in fade-in-0 zoom-in-75 duration-150 motion-reduce:animate-none')}>
          <Icon name="close" />
        </button>
      )}
    </div>
  );
});

/** A field that says what its number is counted in, such as EGP. */
export const UnitInput = forwardRef<HTMLInputElement, InputProps & { unit?: string | null }>(function UnitInput({ unit, className, style, ...props }, ref) {
  return (
    <div className={cn('relative w-full min-w-0', className)}>
      <Input ref={ref} type="number" style={unit ? { paddingInlineEnd: `calc(${unit.length}ch + 1.75rem)`, ...style } : style}
        className="[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" {...props} />
      {unit && <span className="pointer-events-none absolute inset-y-0 end-3 flex items-center text-sm text-muted-foreground select-none">{unit}</span>}
    </div>
  );
});
