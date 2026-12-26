'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import { useTheme } from '@/providers/ThemeProvider';
import { useLocale } from '@/providers/LocaleProvider';
import { t } from '@/lib/i18n';
import { guideUrl } from '@/lib/guide';
import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';
import { ActionMenu } from '@/components/ui/action-menu';
import { NotificationBell } from './NotificationBell';
import { ScreenSearch } from './ScreenSearch';
import { Icon } from '@/components/ui/icon';

/** On a phone the theme, the language and the help move into the menu of the user. */
export function TopBar({ onMenu }: { onMenu: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const { theme, toggle: toggleTheme } = useTheme();
  const { locale, toggle: toggleLocale } = useLocale();

  const help = guideUrl(pathname, locale);
  const otherLanguage = locale === 'en' ? 'العربية' : t('English');
  const tool = cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'hidden sm:inline-flex');

  const avatar = <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-tertiary-container font-semibold text-tertiary-container-foreground">{user?.name.trim().charAt(0).toUpperCase()}</span>;

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b bg-sidebar px-4 md:px-6 print:hidden">
      <button onClick={onMenu} className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'md:hidden')} aria-label={t('Open menu')}>
        <Icon name="menu" className="size-5" />
      </button>

      <ScreenSearch className="min-w-0 flex-1 sm:max-w-xs" />

      <div className="ms-auto flex shrink-0 items-center gap-1">
        <button onClick={toggleTheme} role="switch" aria-checked={theme === 'dark'} aria-label={t('Dark')} title={theme === 'dark' ? t('Light') : t('Dark')}
          className="relative me-1 hidden cursor-pointer items-center rounded-lg border bg-card p-0.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:flex">
          <span aria-hidden className={cn('absolute start-0.5 size-7 rounded-md bg-tertiary-container transition-transform duration-200 ease-in-out motion-reduce:transition-none',
            theme === 'dark' && 'ltr:translate-x-full rtl:-translate-x-full')} />
          {(['light', 'dark'] as const).map((name) => (
            <span key={name} className={cn('relative flex size-7 items-center justify-center transition-colors duration-200', theme === name ? 'text-tertiary-container-foreground' : 'text-muted-foreground')}>
              <Icon name={name === 'light' ? 'light_mode' : 'dark_mode'} className="size-4.5" />
            </span>
          ))}
        </button>
        <button onClick={toggleLocale} className={tool}><Icon name="translate" />{otherLanguage}</button>
        <a href={help} target="_blank" rel="noopener" title={t('Explains this screen')} className={tool}><Icon name="help" />{t('Help')}</a>
        <NotificationBell />

        <ActionMenu
          label={t('My Account')} variant="ghost" className="ms-1 h-10 gap-2 px-1"
          header={(
            <div className="flex items-center gap-3">
              {avatar}
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold"><bdi>{user?.name}</bdi></p>
                <p className="truncate text-xs text-muted-foreground"><bdi>{user?.email}</bdi></p>
              </div>
            </div>
          )}
          actions={[
            { icon: 'person', label: t('My Account'), onSelect: () => router.push('/account') },
            { icon: theme === 'dark' ? 'light_mode' : 'dark_mode', label: theme === 'dark' ? t('Light') : t('Dark'), className: 'sm:hidden', onSelect: toggleTheme },
            { icon: 'translate', label: otherLanguage, className: 'sm:hidden', onSelect: toggleLocale },
            { icon: 'help', label: t('Help'), className: 'sm:hidden', onSelect: () => window.open(help, '_blank', 'noopener') },
            { icon: 'logout', label: t('Sign Out'), apart: true, onSelect: logout },
          ]}
        >
          {avatar}
          <span className="hidden max-w-36 truncate lg:block">{user?.name}</span>
          <Icon name="expand_more" className="hidden size-5 text-muted-foreground lg:block" />
        </ActionMenu>
      </div>
    </header>
  );
}
