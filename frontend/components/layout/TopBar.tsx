'use client';

import { usePathname, useRouter } from 'next/navigation';
import { ChevronDown, CircleHelp, Languages, LogOut, Moon, Sun, UserRound } from 'lucide-react';
import { useAuth } from '@/lib/hooks/useAuth';
import { useTheme } from '@/providers/ThemeProvider';
import { useLocale } from '@/providers/LocaleProvider';
import { t } from '@/lib/i18n';
import { guideUrl } from '@/lib/guide';
import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b bg-sidebar px-4 md:px-6 print:hidden">
      <button onClick={onMenu} className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'md:hidden')} aria-label={t('Open menu')}>
        <Icon name="menu" className="size-5" />
      </button>

      <ScreenSearch className="min-w-0 flex-1 sm:max-w-xs" />

      <div className="ms-auto flex shrink-0 items-center gap-1">
        <button onClick={toggleTheme} role="switch" aria-checked={theme === 'dark'} aria-label={t('Dark')} title={theme === 'dark' ? t('Light') : t('Dark')}
          className="me-1 hidden items-center gap-0.5 rounded-lg border bg-card p-0.5 sm:flex">
          {([['light', Sun], ['dark', Moon]] as const).map(([name, Icon]) => (
            <span key={name} className={cn('rounded-md p-1', theme === name ? 'bg-sidebar-primary text-sidebar-primary-foreground' : 'text-muted-foreground')}>
              <Icon className="h-4 w-4" />
            </span>
          ))}
        </button>
        <button onClick={toggleLocale} className={tool}><Icon name="translate" />{otherLanguage}</button>
        <a href={help} target="_blank" rel="noopener" title={t('Explains this screen')} className={tool}><Icon name="help" />{t('Help')}</a>
        <NotificationBell />

        <DropdownMenu>
          <DropdownMenuTrigger aria-label={t('My Account')} className="ms-1 flex items-center gap-2 rounded-lg p-1 text-sm font-medium hover:bg-muted">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-tertiary-container font-semibold text-tertiary-container-foreground">{user?.name.trim().charAt(0).toUpperCase()}</span>
            <span className="hidden max-w-36 truncate lg:block">{user?.name}</span>
            <ChevronDown className="hidden h-4 w-4 text-muted-foreground lg:block" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <p className="truncate px-1.5 py-1 text-xs text-muted-foreground">{user?.name}</p>
            <DropdownMenuItem onClick={() => router.push('/account')}><UserRound className="h-4 w-4" />{t('My Account')}</DropdownMenuItem>
            <DropdownMenuItem className="sm:hidden" onClick={toggleTheme}>
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}{theme === 'dark' ? t('Light') : t('Dark')}
            </DropdownMenuItem>
            <DropdownMenuItem className="sm:hidden" onClick={toggleLocale}><Languages className="h-4 w-4" />{otherLanguage}</DropdownMenuItem>
            <DropdownMenuItem className="sm:hidden" onClick={() => window.open(help, '_blank', 'noopener')}><CircleHelp className="h-4 w-4" />{t('Help')}</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={logout}><LogOut className="h-4 w-4 rtl:rotate-180" />{t('Sign Out')}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
