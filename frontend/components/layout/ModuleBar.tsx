import Link from 'next/link';
import { t } from '@/lib/i18n';
import { isUnder, type NavGroup } from '@/lib/nav';
import { Icon } from '@/components/ui/icon';
import { ModuleTile } from './ModuleTile';

const link = 'rounded-sm outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50';

/** Says above every page which module it is in. On the page of one record it also leads back to its list. */
export function ModuleBar({ group, pathname }: { group: NavGroup; pathname: string }) {
  // Pages that say it themselves, and the terminal, which needs the whole screen.
  if (pathname === group.overview || pathname === '/dashboard' || pathname === '/pos/terminal') return null;

  const list = group.links.find((l) => !l.exact && l.href !== pathname && isUnder(pathname, l.href));

  return (
    <nav aria-label={t('Module')} className="mb-3 flex items-center gap-2 text-sm font-medium print:hidden">
      <ModuleTile icon={group.icon} filled />
      {group.overview ? <Link href={group.overview} className={link}>{t(group.label)}</Link> : <span>{t(group.label)}</span>}
      {list && (
        <>
          <Icon name="chevron_right" className="size-4 text-muted-foreground" />
          <Link href={list.href} className={link}>{t(list.label)}</Link>
        </>
      )}
    </nav>
  );
}
