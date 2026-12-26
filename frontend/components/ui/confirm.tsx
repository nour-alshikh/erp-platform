'use client';

import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { AlertDialog } from '@base-ui/react/alert-dialog';

import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { Button } from './button';
import { backdropStyles, fromPress, popupMotion } from './dialog-styles';
import { Icon, type IconName } from './icon';

export interface Question {
  /** The question itself, with the name of what it is about. */
  title: string;
  /** What will happen. Lines are kept. */
  text?: string;
  /** What the button does, in a word or two: "Delete", not "Yes". */
  action: string;
  icon: IconName;
  /** It deletes or cancels something: red, and Enter does not do it by accident. */
  danger?: boolean;
}

interface State {
  asked: (Question & { origin: ReturnType<typeof fromPress>; answer: (yes: boolean) => void }) | null;
  hosts: string[];
}

let state: State = { asked: null, hosts: [] };
const listeners = new Set<() => void>();
const change = (next: Partial<State>) => { state = { ...state, ...next }; listeners.forEach((listener) => listener()); };
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const getState = () => state;

/** Asks before doing something: `if (!(await confirm({ … }))) return;` */
export function confirm(question: Question): Promise<boolean> {
  state.asked?.answer(false);
  return new Promise((resolve) => {
    change({ asked: { ...question, origin: fromPress(), answer: (yes) => { change({ asked: null }); resolve(yes); } } });
  });
}

/** Where the questions show. One is in the layout, and each dialog has its own, so that a question opens on top of it. */
export function ConfirmHost() {
  const id = useId();
  const { asked, hosts } = useSyncExternalStore(subscribe, getState, getState);
  const mine = hosts[hosts.length - 1] === id ? asked : null;
  // Stays while the dialog leaves.
  const [last, setLast] = useState(mine);
  if (mine && mine !== last) setLast(mine);

  const back = useRef<HTMLButtonElement>(null);
  const go = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    change({ hosts: [...state.hosts, id] });
    return () => change({ hosts: state.hosts.filter((host) => host !== id) });
  }, [id]);

  return (
    <AlertDialog.Root open={!!mine} onOpenChange={(open) => { if (!open) mine?.answer(false); }}>
      {last && (
        <AlertDialog.Portal>
          <AlertDialog.Backdrop forceRender className={cn(backdropStyles)} />
          <AlertDialog.Viewport className="fixed inset-0 z-50 grid place-items-center p-4">
            <AlertDialog.Popup
              data-slot="confirm" style={last.origin} initialFocus={last.danger ? back : go}
              className={cn(popupMotion, 'w-full max-w-md rounded-xl border bg-popover p-6 text-popover-foreground shadow-xl outline-none starting:scale-90 data-ending-style:scale-95 data-starting-style:scale-90')}
            >
              <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:items-start sm:text-start">
                <span className={cn('grid size-11 shrink-0 place-items-center rounded-full [&>svg]:size-6',
                  last.danger ? 'bg-destructive/10 text-destructive' : 'bg-tertiary-container text-tertiary-container-foreground')}>
                  <Icon name={last.icon} />
                </span>
                <div className="min-w-0 space-y-1.5 sm:pt-2">
                  <AlertDialog.Title className="text-base font-semibold break-words">{last.title}</AlertDialog.Title>
                  {last.text && <AlertDialog.Description className="text-sm break-words whitespace-pre-line text-muted-foreground">{last.text}</AlertDialog.Description>}
                </div>
              </div>
              <div className="mt-6 flex gap-2 *:flex-1 sm:justify-end sm:*:flex-none">
                <Button ref={back} type="button" variant="outline" onClick={() => mine?.answer(false)}><Icon name="undo" />{t('Go back')}</Button>
                <Button ref={go} type="button" variant={last.danger ? 'destructive' : 'default'} onClick={() => mine?.answer(true)}><Icon name={last.icon} />{last.action}</Button>
              </div>
            </AlertDialog.Popup>
          </AlertDialog.Viewport>
        </AlertDialog.Portal>
      )}
    </AlertDialog.Root>
  );
}
