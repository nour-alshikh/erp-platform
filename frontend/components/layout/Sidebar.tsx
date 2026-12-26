'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import { useCompany } from '@/lib/hooks/useSettings';
import { t } from '@/lib/i18n';
import { isUnder, useNav } from '@/lib/nav';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { SelectField, apiError } from '@/components/forms';
import { Collapsible } from '@base-ui/react/collapsible';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';

const row = 'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium outline-none transition-colors duration-200 ease-in-out focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset';
const idle = 'text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground';
const chosen = 'bg-sidebar-primary text-sidebar-primary-foreground';

export function Sidebar({ onClose }: { onClose?: () => void }) {
  const pathname = usePathname();
  const { user, switchCompany } = useAuth();
  const { data: company } = useCompany();
  const groups = useNav();
  const current = groups.find((group) => group.paths.some((path) => isUnder(pathname, path)))?.label;

  /** The open groups. The one of the current screen opens by itself; the others stay as the user left them. */
  const [open, setOpen] = useState<string[]>([]);
  useEffect(() => {
    if (current) setOpen((labels) => (labels.includes(current) ? labels : [...labels, current]));
  }, [current]);

  const toggle = (label: string) =>
    setOpen((labels) => (labels.includes(label) ? labels.filter((l) => l !== label) : [...labels, label]));

  return (
    <aside className="w-60 h-full bg-sidebar text-sidebar-foreground border-e flex flex-col">
      <div className="h-14 shrink-0 px-4 border-b flex items-center justify-between gap-2">
        {user && user.companies.length > 1 ? (
          <SelectField className="font-semibold" aria-label={t('Company')} value={user.company_id}
            onChange={(e) => switchCompany(Number(e.target.value)).catch((err) => toast.error(apiError(err)))}>
            {user.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </SelectField>
        ) : (
          <h2 className="min-w-0 font-bold text-lg truncate">{company?.name ?? user?.companies[0]?.name ?? t('ERP System')}</h2>
        )}
        {onClose && (
          <IconButton icon="close" label={t('Close menu')} onClick={onClose} />
        )}
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {groups.map(({ label, icon: GroupIcon, links }) => {
          const active = label === current;

          // A group of one screen is that screen.
          if (links.length === 1) {
            return (
              <Link key={label} href={links[0].href} onClick={onClose} aria-current={active ? 'page' : undefined} className={cn(row, active ? chosen : idle)}>
                <GroupIcon className="h-4 w-4 shrink-0" />
                {t(links[0].label)}
              </Link>
            );
          }

          const expanded = open.includes(label);
          return (
            <Collapsible.Root key={label} open={expanded} onOpenChange={() => toggle(label)}>
              <Collapsible.Trigger className={cn(row, 'cursor-pointer', active ? chosen : idle)}>
                <GroupIcon className="h-4 w-4 shrink-0" />
                <span className="flex-1 text-start">{t(label)}</span>
                <Icon name="expand_more" className="size-5 shrink-0" />
              </Collapsible.Trigger>
              <Collapsible.Panel className="h-(--collapsible-panel-height) overflow-hidden transition-[height,opacity] duration-200 ease-in-out data-ending-style:h-0 data-ending-style:opacity-0 data-starting-style:h-0 data-starting-style:opacity-0 motion-reduce:transition-none">
                <ul className="my-1 ms-5 border-s ps-2">
                  {links.map((item) => {
                    const here = isUnder(pathname, item.href);
                    return (
                      <li key={item.href}>
                        <Link href={item.href} onClick={onClose} aria-current={here ? 'page' : undefined}
                          className={cn('block rounded-md px-3 py-1.5 text-sm outline-none transition-colors duration-200 ease-in-out focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset', here ? 'bg-tertiary-container font-medium text-tertiary-container-foreground' : idle)}>
                          {t(item.label)}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </Collapsible.Panel>
            </Collapsible.Root>
          );
        })}
      </nav>
    </aside>
  );
}
