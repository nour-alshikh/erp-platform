'use client';

import { useState, type ComponentPropsWithoutRef } from 'react';

import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';
import { useFieldControl } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';

/**
 * Chooses a file, in the language of the app: the button of the browser speaks its own. The real one lies over ours
 * without being seen, so a file can still be dropped on it, and the keyboard reaches it.
 */
export function FileInput({ text, className, id, onChange, ...props }: Omit<ComponentPropsWithoutRef<'input'>, 'type' | 'value'> & {
  /** What the button says. */
  text: string;
}) {
  const { control, accept, label } = useFieldControl(id);
  const [name, setName] = useState('');

  return (
    <div className={cn('flex min-w-0 items-center gap-3', className)}>
      <div className="relative shrink-0">
        <input
          type="file" aria-label={label ? `${label}: ${text}` : text} {...control} {...props}
          onChange={(e) => {
            onChange?.(e);
            // Empty again when the file was sent right away.
            setName(e.target.files?.[0]?.name ?? '');
            if (e.target.files?.length) accept?.();
          }}
          className="peer absolute inset-0 z-10 cursor-pointer opacity-0 file:cursor-pointer disabled:cursor-not-allowed file:disabled:cursor-not-allowed"
        />
        <span aria-hidden className={cn(buttonVariants({ variant: 'outline' }),
          'peer-hover:[--state:8%] peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50 peer-aria-invalid:border-destructive peer-disabled:border-transparent peer-disabled:bg-none peer-disabled:bg-foreground/10 peer-disabled:text-foreground/40')}>
          <Icon name="upload_file" />{text}
        </span>
      </div>
      {name && <span className="min-w-0 truncate text-sm text-muted-foreground"><bdi>{name}</bdi></span>}
    </div>
  );
}
