'use client';

import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip';

/** Around the app: once one tooltip is open, its neighbours open at once. */
export const TooltipProvider = ({ children }: { children: React.ReactNode }) => (
  <TooltipPrimitive.Provider delay={250}>{children}</TooltipPrimitive.Provider>
);

/** The plain tooltip of Material 3. It grows out of its button and shrinks back into it. */
export function Tooltip({ text, children }: { text: string; children: React.ReactElement }) {
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger render={children} />
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Positioner sideOffset={6} className="z-50">
          <TooltipPrimitive.Popup className="pointer-events-none origin-(--transform-origin) rounded-md bg-foreground px-2 py-1 text-xs font-medium text-background shadow-sm transition-[opacity,scale,translate] duration-200 ease-in-out data-ending-style:translate-y-1 data-ending-style:scale-75 data-ending-style:opacity-0 data-instant:duration-0 data-starting-style:translate-y-1 data-starting-style:scale-75 data-starting-style:opacity-0 motion-reduce:transition-none print:hidden">
            {text}
          </TooltipPrimitive.Popup>
        </TooltipPrimitive.Positioner>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}
