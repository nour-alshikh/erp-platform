"use client"

import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"

import { cn } from "@/lib/utils"
import { useFieldControl } from "@/components/ui/field"
import { fieldStyles } from "@/components/ui/field-styles"

/** React 18 hands a ref only to a component made with forwardRef. */
const Input = React.forwardRef<HTMLInputElement, React.ComponentPropsWithoutRef<"input">>(function Input({ className, type, id, ...props }, ref) {
  const { control } = useFieldControl(id)

  return (
    <InputPrimitive
      ref={ref}
      type={type}
      // Scrolling the page over a number that was just typed would change it.
      onWheel={type === "number" ? (e) => e.currentTarget.blur() : undefined}
      {...control}
      data-slot="input"
      className={cn(
        fieldStyles,
        "h-10 px-3 py-1 file:me-3 file:inline-flex file:h-7 file:cursor-pointer file:rounded-md file:border-0 file:bg-tertiary-container file:px-3 file:text-sm file:font-medium file:text-tertiary-container-foreground",
        className
      )}
      {...props}
    />
  )
})

export { Input }
