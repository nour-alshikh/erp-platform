"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { useFieldControl } from "@/components/ui/field"

/** The checkbox of Material 3. The tick draws itself. Put it in a `<label>` with its text, or in a `Field`. */
export function Checkbox({ className, id, ...props }: Omit<React.ComponentPropsWithoutRef<"input">, "type">) {
  const { control } = useFieldControl(id)

  return (
    <span className={cn("relative inline-flex size-4.5 shrink-0", className)}>
      <input
        type="checkbox"
        data-slot="checkbox"
        {...control}
        className="size-full cursor-pointer appearance-none rounded-[5px] border-[1.5px] border-outline bg-card transition-[background-color,border-color,box-shadow] duration-150 ease-in-out outline-none hover:border-tertiary focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 checked:border-tertiary checked:bg-tertiary disabled:cursor-not-allowed disabled:border-foreground/20 disabled:bg-foreground/5 disabled:checked:border-transparent disabled:checked:bg-foreground/25 wrong:border-destructive motion-reduce:transition-none dark:bg-input/25 dark:checked:bg-tertiary"
        {...props}
      />
      <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden
        className="tick pointer-events-none absolute inset-0 text-tertiary-foreground">
        <path d="m4.8 9.4 2.8 2.8 5.6-6" pathLength={1} />
      </svg>
    </span>
  )
}
