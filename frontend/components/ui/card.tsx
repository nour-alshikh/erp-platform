import type { ComponentProps, ReactNode } from 'react';

import { cn } from '@/lib/utils';

/** The surface of every card. Use it by itself for a `form` or a list that is a card. */
export const cardStyles = 'rounded-xl border bg-card text-card-foreground';

/** A card that is a button: it answers the mouse, and shows when it is the chosen one (`aria-pressed`). */
export const cardButtonStyles = cn(
  cardStyles,
  'cursor-pointer text-start outline-none transition-[border-color,background-color,box-shadow,scale] duration-150 ease-in-out',
  'hover:border-tertiary/60 hover:shadow-md focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.98]',
  'aria-pressed:border-tertiary aria-pressed:bg-accent aria-pressed:text-accent-foreground',
);

/** `title` puts a header above the content, and `action` is what stands at its other end. */
export function Card({ title, action, className, children, ...props }: Omit<ComponentProps<'section'>, 'title'> & { title?: ReactNode; action?: ReactNode }) {
  if (!title) return <section data-slot="card" className={cn(cardStyles, 'scroll-mt-20 p-5', className)} {...props}>{children}</section>;

  return (
    <section data-slot="card" className={cn(cardStyles, 'scroll-mt-20')} {...props}>
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b px-5 py-2">
        <h2 className="font-semibold">{title}</h2>
        {action}
      </div>
      <div className={cn('p-5', className)}>{children}</div>
    </section>
  );
}
