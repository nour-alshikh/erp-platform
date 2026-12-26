import type { CSSProperties } from 'react';

/** The page behind a dialog. */
export const backdropStyles = [
  'fixed inset-0 z-50 bg-black/40 dark:bg-black/60 transition-opacity duration-200 ease-in-out motion-reduce:transition-none',
  'starting:opacity-0 data-starting-style:opacity-0 data-ending-style:opacity-0',
];

/** The dialog itself: quick, and a little quicker when it leaves. */
export const popupMotion = [
  'transition-[opacity,scale,translate] duration-200 ease-in-out data-ending-style:pointer-events-none data-ending-style:duration-150 motion-reduce:transition-none',
  'starting:opacity-0 data-starting-style:opacity-0 data-ending-style:opacity-0',
];

let press: { x: number; y: number } | null = null;

if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', (e) => { press = { x: e.clientX, y: e.clientY }; }, true);
  document.addEventListener('keydown', () => { press = null; }, true);
}

/** Makes what is in the middle of the screen grow from the place that was pressed. */
export const fromPress = (): CSSProperties | undefined => (press
  ? { transformOrigin: `calc(50% + ${Math.round(press.x - window.innerWidth / 2)}px) calc(50% + ${Math.round(press.y - window.innerHeight / 2)}px)` }
  : undefined);
