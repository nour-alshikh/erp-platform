'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { Menu } from '@base-ui/react/menu';

import { cn } from '@/lib/utils';
import { Button, type ButtonProps } from './button';
import { Icon, type IconName } from './icon';
import { itemStyles, popupStyles } from './select';
import { Tooltip } from './tooltip';

export interface Action {
  icon: IconName;
  label: string;
  onSelect?: () => void;
  /** Makes it a link. */
  href?: string;
  /** It deletes or cancels something: last in the menu, in red. */
  danger?: boolean;
  /** This row is being worked on. */
  loading?: boolean;
  /** The same work is going on in one of the rows. */
  pending?: boolean;
  /** The chosen one, in a menu that chooses. */
  selected?: boolean;
  /** Last in the menu, behind a line, without being a danger. */
  apart?: boolean;
  className?: string;
}

/** Actions as they are written in a screen: `condition && action` leaves out the ones that do not apply. */
export type Actions = (Action | false | null | undefined)[];

export const isAction = (action: Actions[number]): action is Action => !!action;

/** A list of actions that grows out of its button. */
export function ActionMenu({ actions, label, header, children, ...button }: {
  actions: Actions;
  /** Says what the button opens. Without text in `children`, it is also its tooltip. */
  label: string;
  /** Stands above the actions. */
  header?: ReactNode;
  children: ReactNode;
} & Omit<ButtonProps, 'children'>) {
  const all = actions.filter(isAction);
  const last = (action: Action) => !!(action.danger || action.apart);
  const items = [...all.filter((action) => !last(action)), ...all.filter(last)];
  const firstLast = items.findIndex(last);

  return (
    <Menu.Root modal={false}>
      <Tooltip text={label}>
        <Menu.Trigger render={<Button type="button" aria-label={label} {...button} />}>{children}</Menu.Trigger>
      </Tooltip>
      <Menu.Portal>
        <Menu.Positioner sideOffset={4} align="end" className="z-50 print:hidden">
          <Menu.Popup data-slot="action-menu" className={cn(popupStyles, 'min-w-44 origin-(--transform-origin) overflow-y-auto')}>
            {header && <div className="mb-1 border-b px-2.5 pt-1.5 pb-2.5">{header}</div>}
            {items.map((action, i) => {
              const look = cn(itemStyles, '[&_svg]:size-4.5 [&_svg]:shrink-0 [&_svg]:text-muted-foreground',
                action.selected && 'bg-tertiary-container font-medium text-tertiary-container-foreground [&_svg]:text-current',
                action.danger && 'text-destructive data-highlighted:bg-destructive/10 data-highlighted:text-destructive [&_svg]:text-current', action.className);
              const inside = <><Icon name={action.icon} />{action.label}</>;
              return (
                <div key={action.label} role="none">
                  {i === firstLast && i > 0 && <Menu.Separator className="mx-1 my-1 h-px bg-border" />}
                  {action.href
                    ? <Menu.LinkItem closeOnClick className={look} render={<Link href={action.href} />}>{inside}</Menu.LinkItem>
                    : <Menu.Item className={look} disabled={action.pending || action.loading} onClick={action.onSelect}>{inside}</Menu.Item>}
                </div>
              );
            })}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
