"use client"

import * as React from "react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

/**
 * The buttons of Material 3. One `default` on a screen, for its main action; `secondary` for the next step of a record;
 * `outline` beside them; `ghost` for the least important. `danger` asks to delete or cancel, `destructive` does it.
 */
const variants = cva(
  "group/button state-layer inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg border border-transparent text-sm font-medium whitespace-nowrap button-motion outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:border-transparent aria-pressed:bg-tertiary-container aria-pressed:text-tertiary-container-foreground disabled:cursor-not-allowed aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4.5",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:shadow-sm",
        secondary: "bg-tertiary-container text-tertiary-container-foreground hover:shadow-sm",
        outline: "border-outline text-foreground",
        ghost: "text-foreground",
        danger: "text-destructive focus-visible:ring-destructive/40",
        destructive: "bg-destructive text-destructive-foreground hover:shadow-sm focus-visible:ring-destructive/40",
        link: "rounded-sm bg-none text-brand underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 gap-2 px-4 has-[>svg:first-child]:ps-3 has-[>svg:last-child]:pe-3",
        xs: "h-7 gap-1 rounded-md px-2.5 text-xs [&_svg:not([class*='size-'])]:size-3",
        sm: "h-9 gap-1.5 px-3 text-[0.8rem] has-[>svg:first-child]:ps-2.5 has-[>svg:last-child]:pe-2.5 [&_svg:not([class*='size-'])]:size-4",
        lg: "h-11 gap-2 px-6 has-[>svg:first-child]:ps-4 has-[>svg:last-child]:pe-4",
        icon: "size-10",
        "icon-xs": "size-7 rounded-md [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-9",
        "icon-lg": "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

/** Merged, so that a variant wins over the base: `cva` alone leaves both border colours on a link. */
const buttonVariants = (props?: Parameters<typeof variants>[0]) => cn(variants(props))

/** Material 3 greys a disabled button instead of fading it, so it cannot be taken for a light one. */
const greyed = "border-transparent bg-foreground/10 text-foreground/40 bg-none hover:text-foreground/40 hover:shadow-none hover:no-underline"
const greyedText = "bg-transparent"

type ButtonProps = ButtonPrimitive.Props & VariantProps<typeof variants> & {
  /** Its work is going on: disabled, with a spinner in the place of its icon. */
  loading?: boolean
  /** The same for buttons that share one piece of work, as in the rows of a table: only the one that was pressed spins. */
  pending?: boolean
}

/** The button pressed last, of all on the page. */
let pressed: string | null = null

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button({
  className,
  variant = "default",
  size = "default",
  loading = false,
  pending = false,
  disabled = false,
  onClickCapture,
  children,
  ...props
}, ref) {
  const id = React.useId()
  const [mine, setMine] = React.useState(false)
  React.useEffect(() => setMine(pending && pressed === id), [pending, id])

  const spinning = loading || (pending && mine)
  const off = disabled || loading || pending
  const text = variant === "ghost" || variant === "danger" || variant === "outline" || variant === "link"

  return (
    <ButtonPrimitive
      ref={ref}
      data-slot="button"
      aria-busy={spinning || undefined}
      disabled={off}
      onClickCapture={(e) => {
        pressed = id
        onClickCapture?.(e)
      }}
      className={buttonVariants({
        variant,
        size,
        className: cn(
          className,
          off && !spinning && !props["aria-pressed"] && [greyed, text && greyedText, variant === "outline" && "border-foreground/15"],
          spinning && "cursor-progress bg-none [&_[data-slot=icon]]:hidden"
        ),
      })}
      {...props}
    >
      {spinning && <Spinner />}
      {children}
    </ButtonPrimitive>
  )
})

/** The circular progress of Material 3: the arc grows and shrinks while it turns. */
const Spinner = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" aria-hidden className="spinner">
    <circle cx="12" cy="12" r="9" pathLength={100} />
  </svg>
)

export { Button, buttonVariants, type ButtonProps }
