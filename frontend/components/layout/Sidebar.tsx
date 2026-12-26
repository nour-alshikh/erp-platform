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
import { NativeSelect, apiError } from '@/components/forms';
import { ChevronDown, X } from 'lucide-react';

const row = 'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors';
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
          <NativeSelect className="min-w-0 bg-card font-semibold px-2 truncate" aria-label={t('Company')} value={user.company_id}
            onChange={(e) => switchCompany(Number(e.target.value)).catch((err) => toast.error(apiError(err)))}>
            {user.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </NativeSelect>
        ) : (
          <h2 className="min-w-0 font-bold text-lg truncate">{company?.name ?? user?.companies[0]?.name ?? t('ERP System')}</h2>
        )}
        {onClose && (
          <button onClick={onClose} className="p-1 rounded hover:bg-sidebar-accent shrink-0" aria-label={t('Close menu')}>
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {groups.map(({ label, icon: Icon, links }) => {
          const active = label === current;

          // A group of one screen is that screen.
          if (links.length === 1) {
            return (
              <Link key={label} href={links[0].href} onClick={onClose} aria-current={active ? 'page' : undefined} className={cn(row, active ? chosen : idle)}>
                <Icon className="h-4 w-4 shrink-0" />
                {t(links[0].label)}
              </Link>
            );
          }

          const expanded = open.includes(label);
          return (
            <div key={label}>
              <button type="button" aria-expanded={expanded} onClick={() => toggle(label)} className={cn(row, active ? chosen : idle)}>
                <Icon className="h-4 w-4 shrink-0" />
                <span className="flex-1 text-start">{t(label)}</span>
                <ChevronDown className={cn('h-4 w-4 shrink-0 transition-transform', !expanded && 'ltr:-rotate-90 rtl:rotate-90')} />
              </button>
              {expanded && (
                <ul className="my-1 ms-5 border-s ps-2">
                  {links.map((item) => {
                    const here = isUnder(pathname, item.href);
                    return (
                      <li key={item.href}>
                        <Link href={item.href} onClick={onClose} aria-current={here ? 'page' : undefined}
                          className={cn('block rounded-md px-3 py-1.5 text-sm transition-colors', here ? 'bg-tertiary-container font-medium text-tertiary-container-foreground' : idle)}>
                          {t(item.label)}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}
