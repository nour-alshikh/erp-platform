'use client';

import { useState, type ReactNode } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import { Tabs as Primitive } from '@base-ui/react/tabs';

import { formatNumber } from '@/lib/utils/money';
import { cn } from '@/lib/utils';
import { useLocale } from '@/providers/LocaleProvider';
import { Icon, type IconName } from './icon';

export interface Tab {
  name: string;
  label: string;
  icon?: IconName;
  /** How many records are inside. */
  count?: number;
  content: ReactNode;
}

interface Props {
  /** What the tabs are parts of, for screen readers. */
  label: string;
  /** `condition && tab` leaves out the ones that do not apply. */
  tabs: (Tab | false | null | undefined)[];
  className?: string;
}

/**
 * The tabs of Material 3: a line that slides to the chosen one. The closed ones stay on the page, hidden, so nothing
 * written in them is lost, and paper shows them all.
 */
export function Tabs({ label, tabs, value, onChange, className }: Props & { value?: string; onChange?: (name: string) => void }) {
  const { locale } = useLocale();
  const [own, setOwn] = useState<string>();
  const shown = tabs.filter((tab): tab is Tab => !!tab);
  const wanted = value ?? own;
  const chosen = shown.find((tab) => tab.name === wanted) ?? shown[0];
  if (!chosen) return null;

  return (
    <DirectionProvider direction={locale === 'ar' ? 'rtl' : 'ltr'}>
      <Primitive.Root data-slot="tabs" value={chosen.name} onValueChange={(name: string) => { setOwn(name); onChange?.(name); }} className={cn('min-w-0', className)}>
        <Primitive.List aria-label={label} activateOnFocus className="relative flex overflow-x-auto border-b [scrollbar-width:none] print:hidden">
          {shown.map((tab) => (
            <Primitive.Tab
              key={tab.name} value={tab.name} onFocus={(e) => e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' })}
              className={cn(
                'state-layer flex h-12 shrink-0 cursor-pointer items-center gap-2 rounded-t-lg px-4 text-sm font-medium whitespace-nowrap text-muted-foreground outline-none select-none',
                'transition-[color,--state] duration-200 ease-in-out hover:text-foreground data-active:text-tertiary',
                'focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset max-sm:flex-1 max-sm:justify-center max-sm:px-3 [&>svg]:size-5 [&>svg]:shrink-0',
              )}
            >
              {tab.icon && <Icon name={tab.icon} />}
              {tab.label}
              {!!tab.count && <span className="min-w-5 rounded-md bg-tertiary-container px-1.5 text-center text-xs leading-5 text-tertiary-container-foreground">{formatNumber(tab.count)}</span>}
            </Primitive.Tab>
          ))}
          <Primitive.Indicator className="absolute bottom-0 left-(--active-tab-left) h-0.75 w-(--active-tab-width) rounded-t-full bg-tertiary transition-[left,width] duration-250 ease-in-out motion-reduce:transition-none" />
        </Primitive.List>
        {shown.map((tab) => (
          <Primitive.Panel
            key={tab.name} value={tab.name} keepMounted data-slot="tab-panel"
            className={cn(
              'pt-5 outline-none transition-[opacity,translate] duration-200 ease-in-out focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none starting:opacity-0',
              'data-[activation-direction=left]:starting:-translate-x-3 data-[activation-direction=right]:starting:translate-x-3',
            )}
          >
            <h2 className="mb-3 hidden font-semibold print:block">{tab.label}</h2>
            {tab.content}
          </Primitive.Panel>
        ))}
      </Primitive.Root>
    </DirectionProvider>
  );
}

/** The parts of a page. The open one is in the address, so a link can open it and going back finds it as it was. */
export function PageTabs(props: Props) {
  const params = useSearchParams();
  const pathname = usePathname();

  function choose(name: string) {
    const next = new URLSearchParams(window.location.search);
    next.set('tab', name);
    window.history.replaceState(null, '', `${pathname}?${next}`);
  }

  return <Tabs {...props} value={params.get('tab') ?? ''} onChange={choose} />;
}
