"use client"

import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"

import { cn } from "@/lib/utils"
import { useFieldControl } from "@/components/ui/field"
import { fieldStyles } from "@/components/ui/field-styles"
import { NumberInput } from "@/components/ui/number-input"

/** React 18 hands a ref only to a component made with forwardRef. */
const Input = React.forwardRef<HTMLInputElement, React.ComponentPropsWithoutRef<"input">>(function Input({ className, type, id, ...props }, ref) {
  const { control } = useFieldControl(id)

  if (type === "number") return <NumberInput ref={ref} id={id} className={className} {...props} />

  return (
    <InputPrimitive
      ref={ref}
      type={type}
      {...control}
      data-slot="input"
      className={cn(
        fieldStyles,
        "h-10 px-3 py-1",
        className
      )}
      {...props}
    />
  )
})

export { Input }
