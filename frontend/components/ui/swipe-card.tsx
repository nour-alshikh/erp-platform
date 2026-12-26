'use client';

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';

import { cn } from '@/lib/utils';
import { cardStyles } from './card';
import { Icon } from './icon';
import type { Action } from './action-menu';

type Side = 'right' | 'left';

/** How wide the button is while it waits to be pressed. */
const REVEALED = 104;
/** Less than this is a shaky finger, not a swipe. */
const SLOP = 8;
/** A swipe over this part of the card is a hard one. A fast one needs less. */
const HARD = 0.55;
const HARD_FAST = 0.3;
/** Pixels per millisecond. */
const FAST = 1.2;

/**
 * A card that a finger can move: `right` is behind it when it is swiped to the right, `left` when to the left.
 * A swipe shows the button, to be pressed. A hard swipe, far or fast, does it at once.
 * The same actions must also be in the menu of the card, for those who cannot swipe.
 */
export function SwipeCard({ right, left, onSwipe, className, children }: {
  right?: Action;
  left?: Action;
  /** The user has found out about swiping. */
  onSwipe?: () => void;
  className?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; from: number; at: number; time: number; speed: number; moving: boolean } | null>(null);
  const offset = useRef(0);
  const [side, setSide] = useState<Side | null>(null);
  const [open, setOpen] = useState(false);
  const [armed, setArmed] = useState(false);
  const [dragging, setDragging] = useState(false);

  const moveTo = (x: number) => {
    offset.current = x;
    root.current?.style.setProperty('--swipe', `${x}px`);
    if (x) setSide(x > 0 ? 'right' : 'left');
  };
  const rest = (x: number) => { setOpen(x !== 0); setArmed(false); moveTo(x); };

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => { if (!root.current?.contains(e.target as Node)) rest(0); };
    document.addEventListener('pointerdown', close, true);
    return () => document.removeEventListener('pointerdown', close, true);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps -- `rest` only writes to refs and state

  function run(action: Action) {
    rest(0);
    if (action.href) router.push(action.href);
    else action.onSelect?.();
  }

  function onPointerDown(e: PointerEvent) {
    if (e.pointerType === 'mouse' || !e.isPrimary) return;
    drag.current = { x: e.clientX, y: e.clientY, from: offset.current, at: e.clientX, time: e.timeStamp, speed: 0, moving: false };
  }

  function onPointerMove(e: PointerEvent) {
    const d = drag.current;
    if (!d || !root.current) return;
    const [dx, dy] = [e.clientX - d.x, e.clientY - d.y];
    if (!d.moving) {
      if (Math.abs(dy) > SLOP && Math.abs(dy) > Math.abs(dx)) { drag.current = null; return; }
      if (Math.abs(dx) < SLOP) return;
      d.moving = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragging(true);
    }
    const passed = e.timeStamp - d.time;
    if (passed > 0) d.speed = 0.6 * ((e.clientX - d.at) / passed) + 0.4 * d.speed;
    [d.at, d.time] = [e.clientX, e.timeStamp];

    let x = d.from + dx;
    // Nothing on that side: it gives a little, and no more.
    if (x > 0 ? !right : !left) x *= 0.12;
    moveTo(x);
    const far = Math.abs(x) > root.current.offsetWidth * HARD;
    if (far !== armed) {
      setArmed(far);
      if (far) navigator.vibrate?.(12);
    }
  }

  function onPointerEnd(e: PointerEvent) {
    const d = drag.current;
    drag.current = null;
    if (!d?.moving || !root.current) return;
    setDragging(false);
    const [x, width] = [offset.current, root.current.offsetWidth];
    const action = x > 0 ? right : left;
    // The browser took the finger over, or there is nothing there.
    if (!action || e.type === 'pointercancel') return rest(0);

    onSwipe?.();
    const speed = e.timeStamp - d.time > 100 ? 0 : d.speed * Math.sign(x);
    if (Math.abs(x) > width * HARD || (speed > FAST && Math.abs(x) > width * HARD_FAST)) return run(action);
    // Back towards the middle closes it, even when it is still far from it.
    const opening = Math.abs(x) >= Math.abs(d.from);
    rest(opening && Math.abs(x) > REVEALED / 2 ? Math.sign(x) * REVEALED : 0);
  }

  const action = side === 'right' ? right : side === 'left' ? left : undefined;

  return (
    <div ref={root} data-slot="swipe-card" data-open={open || undefined} className="group relative overflow-hidden rounded-xl">
      {action && (
        <button
          type="button" tabIndex={open ? 0 : -1} aria-hidden={!open} onClick={() => run(action)}
          className={cn('absolute inset-0 flex outline-none', side === 'left' && 'justify-end',
            action.danger ? 'bg-destructive text-destructive-foreground' : side === 'right' ? 'bg-primary text-primary-foreground' : 'bg-tertiary text-tertiary-foreground')}
          dir="ltr"
        >
          <span
            className={cn('flex h-full max-w-full flex-col items-center justify-center gap-1 overflow-hidden px-1 text-center text-xs font-medium', !dragging && 'transition-[width] duration-200 ease-in-out')}
            style={{ width: side === 'right' ? 'var(--swipe)' : 'calc(-1 * var(--swipe))' }}
          >
            <span className={cn('transition-[scale] duration-150 ease-in-out [&_svg]:size-6', armed && 'scale-135')}><Icon name={action.icon} /></span>
            <span dir="auto" className="line-clamp-2">{action.label}</span>
          </span>
        </button>
      )}
      <div
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}
        onClickCapture={(e) => { if (open) { e.preventDefault(); e.stopPropagation(); rest(0); } }}
        onTransitionEnd={(e) => { if (e.target === e.currentTarget && !offset.current && !drag.current) setSide(null); }}
        style={{ transform: 'translateX(var(--swipe, 0px))' }}
        className={cn(cardStyles, 'relative h-full touch-pan-y', !dragging && 'transition-transform duration-200 ease-in-out motion-reduce:transition-none', className)}
      >
        {children}
      </div>
    </div>
  );
}
