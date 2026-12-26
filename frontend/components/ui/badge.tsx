import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';

/** The colours of a badge. A status takes its colour from `StatusBadge`; the other badges are `neutral` or `outline`. */
const badgeVariants = cva(
  'inline-flex h-6 w-fit shrink-0 items-center justify-center gap-1 rounded-md border px-2 align-middle font-sans text-xs font-medium whitespace-nowrap [&>svg]:size-3.5 [&>svg]:shrink-0',
  {
    variants: {
      variant: {
        neutral: 'border-transparent bg-secondary text-secondary-foreground',
        outline: 'border-border text-muted-foreground',
        success: 'border-success/20 bg-success/10 text-success',
        warning: 'border-warning/20 bg-warning/10 text-warning',
        info: 'border-info/20 bg-info/10 text-info',
        destructive: 'border-destructive/20 bg-destructive/10 text-destructive',
      },
    },
    defaultVariants: { variant: 'neutral' },
  },
);

export type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>['variant']>;

export function Badge({ className, variant, ...props }: React.ComponentProps<'span'> & { variant?: BadgeVariant }) {
  return <span data-slot="badge" data-variant={variant ?? 'neutral'} className={cn(badgeVariants({ variant }), className)} {...props} />;
}
