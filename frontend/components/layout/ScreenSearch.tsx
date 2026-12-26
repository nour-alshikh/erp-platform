'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { msg, t } from '@/lib/i18n';
import { useNav } from '@/lib/nav';
import { cn } from '@/lib/utils';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { Input } from '@/components/ui/input';

/** Lists that can be opened already searched. */
const lists = [
  { label: msg('Search products for “{text}”'),  href: '/inventory/products', permission: 'view-inventory' },
  { label: msg('Search customers for “{text}”'), href: '/sales/customers',    permission: 'view-sales' },
  { label: msg('Search invoices for “{text}”'),  href: '/sales/invoices',     permission: 'view-sales' },
  { label: msg('Search vendors for “{text}”'),   href: '/purchasing/vendors', permission: 'view-purchasing' },
];

/** The same letter is written in more than one way in Arabic. */
const plain = (text: string) => text.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');

/** Goes to a screen by its name, in either language, or searches one of the main lists. Ctrl+K opens it. */
export function ScreenSearch({ className }: { className?: string }) {
  const router = useRouter();
  const groups = useNav();
  const { hasPermission } = usePermissions();
  const box = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') {
        e.preventDefault();
        box.current?.focus();
        box.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const wanted = plain(text.trim());
  const choices = wanted ? [
    ...groups.flatMap((group) => group.links
      .filter((link) => [link.label, t(link.label), group.label, t(group.label)].some((name) => plain(name).includes(wanted)))
      .map((link) => ({ href: link.href, label: t(link.label), group: link.label === group.label ? '' : t(group.label) })))
      .slice(0, 8),
    ...lists.filter((list) => hasPermission(list.permission))
      .map((list) => ({ href: `${list.href}?search=${encodeURIComponent(text.trim())}`, label: t(list.label, { text: text.trim() }), group: '' })),
  ] : [];
  const shown = open && choices.length > 0;

  function go(href: string) {
    setText('');
    setOpen(false);
    box.current?.blur();
    router.push(href);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') { setOpen(false); return; }
    if (!shown || e.nativeEvent.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setIndex((index + (e.key === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      go(choices[index].href);
    }
  }

  return (
    <div className={cn('relative', className)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <Search className="pointer-events-none absolute start-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input ref={box} className="h-9 bg-card ps-8 sm:pe-16" placeholder={t('Search')} aria-label={t('Search')} autoComplete="off"
        role="combobox" aria-expanded={shown} aria-controls="screen-search" aria-autocomplete="list"
        aria-activedescendant={shown ? `screen-search-${index}` : undefined}
        value={text} onFocus={() => setOpen(true)} onKeyDown={onKeyDown}
        onChange={(e) => { setText(e.target.value); setIndex(0); setOpen(true); }} />
      <kbd className="pointer-events-none absolute end-2.5 top-1/2 hidden -translate-y-1/2 rounded border bg-muted px-1.5 font-sans text-[11px] text-muted-foreground sm:block">Ctrl K</kbd>

      {shown && (
        <ul id="screen-search" role="listbox" aria-label={t('Search')} className="absolute start-0 top-full z-50 mt-1 max-h-96 w-full min-w-64 overflow-y-auto rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg">
          {choices.map((choice, i) => (
            <li key={choice.href} id={`screen-search-${i}`} role="option" aria-selected={i === index}
              className={cn('flex cursor-pointer items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-sm', i === index && 'bg-accent text-accent-foreground')}
              onMouseEnter={() => setIndex(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => go(choice.href)}>
              <span className="min-w-0 truncate">{choice.label}</span>
              {choice.group && <span className="shrink-0 text-xs text-muted-foreground">{choice.group}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
