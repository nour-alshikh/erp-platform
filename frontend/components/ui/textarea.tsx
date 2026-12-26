import * as React from "react"

import { cn } from "@/lib/utils"
import { fieldStyles } from "@/components/ui/field-styles"

/** Grows with its text. */
const Textarea = React.forwardRef<HTMLTextAreaElement, React.ComponentPropsWithoutRef<"textarea">>(function Textarea({ className, ...props }, ref) {
  return <textarea ref={ref} data-slot="textarea" className={cn(fieldStyles, "block field-sizing-content min-h-16 px-3 py-2", className)} {...props} />
})

export { Textarea }
