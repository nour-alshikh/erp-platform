'use client';

import Link from 'next/link';
import { Button, buttonVariants, type ButtonProps } from './button';
import { Icon, type IconName } from './icon';
import { Tooltip } from './tooltip';

type Props = Omit<ButtonProps, 'children' | 'size' | 'aria-label' | 'title'> & {
  icon: IconName;
  /** Says what it does: shown in the tooltip and read by screen readers. */
  label: string;
  /** Makes it a link. */
  href?: string;
};

/** A button that is only an icon, as in the rows of a table. */
export function IconButton({ icon, label, href, variant = 'ghost', className, ...props }: Props) {
  const look = { variant, size: 'icon-sm' as const, className };
  return (
    <Tooltip text={label}>
      {href
        ? <Link href={href} aria-label={label} className={buttonVariants(look)}><Icon name={icon} /></Link>
        : <Button type="button" aria-label={label} {...look} {...props}><Icon name={icon} /></Button>}
    </Tooltip>
  );
}
