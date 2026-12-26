'use client';

import { Fragment, createContext, isValidElement, useContext, useMemo, useState, type ReactElement, type ReactNode } from 'react';

const PresenceContext = createContext({ open: true, onClosed: () => {} });

/** For what opens inside a `Presence`: whether it still should be, and what to call when it is out of sight. */
export const usePresence = () => useContext(PresenceContext);

/**
 * Lets a dialog leave with its animation: `<Presence>{editing && <FormDialog … />}</Presence>`. Once the condition is
 * false, the dialog stays as it last was until it is out of sight. Opened again, it starts anew.
 */
export function Presence({ children }: { children: ReactNode }) {
  const child = isValidElement(children) ? children : null;
  const [state, setState] = useState<{ child: ReactElement | null; open: boolean; count: number }>({ child, open: !!child, count: 0 });

  if (child ? child !== state.child || !state.open : state.open) {
    setState({ child: child ?? state.child, open: !!child, count: child && !state.open ? state.count + 1 : state.count });
  }

  const context = useMemo(() => ({
    open: state.open,
    onClosed: () => setState((now) => (now.open ? now : { ...now, child: null })),
  }), [state.open]);

  return state.child && <PresenceContext.Provider value={context}><Fragment key={state.count}>{state.child}</Fragment></PresenceContext.Provider>;
}
