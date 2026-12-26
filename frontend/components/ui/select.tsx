"use client"

import * as React from "react"
import { Select as SelectPrimitive } from "@base-ui/react/select"

import { cn } from "@/lib/utils"
import { fieldStyles } from "@/components/ui/field-styles"
import { Icon } from "@/components/ui/icon"

/** Between the field and its list. */
const GAP = 4

/** Where the field was pressed, measured from its edges. Null when it was opened from the keyboard. */
type Press = { left: number; right: number; top: number; bottom: number; rtl: boolean } | null

const PressContext = React.createContext<{ press: Press; setPress: (press: Press) => void }>({ press: null, setPress: () => {} })

/** The rest of the page stays usable while the list is open, so that opening it never moves the page. */
function Select<Value, Multiple extends boolean | undefined = false>({ modal = false, ...props }: SelectPrimitive.Root.Props<Value, Multiple>) {
  const [press, setPress] = React.useState<Press>(null)
  const context = React.useMemo(() => ({ press, setPress }), [press])

  return (
    <PressContext.Provider value={context}>
      <SelectPrimitive.Root modal={modal} {...props} />
    </PressContext.Provider>
  )
}

function SelectValue({ className, ...props }: SelectPrimitive.Value.Props) {
  return <SelectPrimitive.Value data-slot="select-value" className={cn("min-w-0 flex-1 truncate text-start", className)} {...props} />
}

function SelectTrigger({ className, children, ...props }: SelectPrimitive.Trigger.Props) {
  const { setPress } = React.useContext(PressContext)

  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      onPointerDown={(e) => {
        const box = e.currentTarget.getBoundingClientRect()
        setPress({
          left: e.clientX - box.left, right: box.right - e.clientX, top: e.clientY - box.top, bottom: box.bottom - e.clientY,
          rtl: getComputedStyle(e.currentTarget).direction === "rtl",
        })
      }}
      onKeyDown={() => setPress(null)}
      className={cn(
        fieldStyles,
        "flex h-10 cursor-pointer items-center justify-between gap-1.5 ps-3 pe-2 whitespace-nowrap select-none data-placeholder:text-muted-foreground",
        "data-popup-open:border-ring data-popup-open:ring-3 data-popup-open:ring-ring/25 data-readonly:cursor-default data-readonly:border-transparent data-readonly:bg-muted",
        "[&>svg]:size-5 [&>svg]:shrink-0 [&>svg]:text-muted-foreground disabled:[&>svg]:text-foreground/30",
        className
      )}
      {...props}
    >
      {children}
      <Icon name="expand_more" />
    </SelectPrimitive.Trigger>
  )
}

/** The list. It grows out of the point that was pressed and shrinks back into it. */
function SelectContent({ className, children, ...props }: SelectPrimitive.Popup.Props) {
  const { press } = React.useContext(PressContext)

  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Positioner sideOffset={GAP} align="start" alignItemWithTrigger={false} className="z-50 print:hidden">
        <SelectPrimitive.Popup
          data-slot="select-content"
          style={({ side }) => ({
            transformOrigin: press
              ? `${press.rtl ? `calc(100% - ${press.right}px)` : `${press.left}px`} ${side === "top" ? `calc(100% + ${press.top + GAP}px)` : `${-press.bottom - GAP}px`}`
              : "var(--transform-origin)",
          })}
          className={cn(
            "max-h-[min(var(--available-height),20rem)] w-max max-w-[min(var(--available-width),28rem)] min-w-(--anchor-width) overflow-y-auto overscroll-contain rounded-xl border bg-popover p-1 text-popover-foreground shadow-lg outline-none",
            "transition-[opacity,scale] duration-150 data-starting-style:scale-50 data-starting-style:opacity-0 data-ending-style:scale-75 data-ending-style:opacity-0 data-ending-style:duration-100 motion-reduce:transition-none",
            className
          )}
          {...props}
        >
          {children}
        </SelectPrimitive.Popup>
      </SelectPrimitive.Positioner>
    </SelectPrimitive.Portal>
  )
}

const SelectGroup = SelectPrimitive.Group

function SelectLabel({ className, ...props }: SelectPrimitive.GroupLabel.Props) {
  return <SelectPrimitive.GroupLabel data-slot="select-label" className={cn("px-2.5 pt-2 pb-1 text-xs font-medium text-muted-foreground", className)} {...props} />
}

function SelectItem({ className, children, ...props }: SelectPrimitive.Item.Props) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        "flex min-h-9 cursor-pointer scroll-my-1 items-center gap-3 rounded-md px-2.5 py-1.5 text-sm outline-none select-none",
        "data-highlighted:bg-accent data-highlighted:text-accent-foreground data-selected:bg-tertiary-container data-selected:font-medium data-selected:text-tertiary-container-foreground data-disabled:cursor-not-allowed data-disabled:text-foreground/40",
        className
      )}
      {...props}
    >
      <SelectPrimitive.ItemText className="min-w-0 flex-1 text-start break-words">{children}</SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator className="[&>svg]:size-4.5">
        <Icon name="check" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  )
}

export { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue }
