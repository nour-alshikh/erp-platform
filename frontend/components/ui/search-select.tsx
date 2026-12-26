"use client"

import * as React from "react"
import { Combobox } from "@base-ui/react/combobox"

import { cn } from "@/lib/utils"
import { found } from "@/lib/utils/search"
import { Icon } from "@/components/ui/icon"
import { GAP, itemStyles, labelStyles, popupStyles, triggerStyles, usePress } from "@/components/ui/select"

type Choice = { value: string; label: string; disabled?: boolean }

/** A dropdown with more choices than this gets a search box. The twelve months do without. */
export const SEARCH_ABOVE = 12

/** The same dropdown as `Select` with a search box above its list, for long lists. */
export function SearchSelect({ groups, value, onValueChange, name, required, disabled, searchText, emptyText, className, children, ...props }: {
  groups: { title?: string; choices: Choice[] }[]
  value: string
  onValueChange: (value: string) => void
  name?: string
  required?: boolean
  /** What the search box says while it is empty. */
  searchText: string
  /** What the list says when nothing matches. */
  emptyText: string
  /** What the closed field shows. */
  children: React.ReactNode
} & Omit<React.ComponentPropsWithoutRef<"button">, "value" | "name" | "children">) {
  const { origin, pressProps } = usePress()
  const all = groups.flatMap((group) => group.choices)
  const longest = all.reduce((text, choice) => (choice.label.length > text.length ? choice.label : text), "")

  return (
    <Combobox.Root
      items={groups.map((group) => ({ title: group.title, items: group.choices }))}
      value={all.find((choice) => choice.value === value) ?? null}
      onValueChange={(choice: Choice | null) => { if (choice) onValueChange(choice.value) }}
      isItemEqualToValue={(a: Choice, b: Choice) => a.value === b.value}
      filter={(choice: Choice, text) => found(text, choice.label)}
      autoHighlight name={name} required={required} disabled={disabled}
    >
      <Combobox.Trigger data-slot="select-trigger" {...pressProps} className={cn(triggerStyles, !value && "text-muted-foreground", className)} {...props}>
        {children}
        <Icon name="expand_more" />
      </Combobox.Trigger>
      <Combobox.Portal>
        <Combobox.Positioner sideOffset={GAP} align="start" className="z-50 print:hidden">
          {/* Above the field, the search box stays next to it and the list grows upwards. */}
          <Combobox.Popup data-slot="select-content" style={origin} className={cn(popupStyles, "flex flex-col overflow-hidden data-[side=top]:flex-col-reverse")}>
            <div className="flex shrink-0 items-center gap-2 px-2.5 text-muted-foreground">
              <Icon name="search" className="size-4.5 shrink-0" />
              <Combobox.Input placeholder={searchText} aria-label={searchText}
                className="h-10 w-full min-w-0 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground md:text-sm" />
            </div>
            <div aria-hidden className="mx-1 h-px shrink-0 bg-border" />
            {/* Keeps the width of the longest choice while the list gets shorter. */}
            <span aria-hidden className="invisible block h-0 shrink-0 ps-2.5 pe-12 text-sm font-medium">{longest}</span>
            <Combobox.Empty className="text-sm text-muted-foreground not-empty:px-2.5 not-empty:py-3">{emptyText}</Combobox.Empty>
            <Combobox.List className="min-h-0 overflow-y-auto overscroll-contain py-1 empty:hidden">
              {(group: { title?: string; items: Choice[] }) => (
                <Combobox.Group key={group.title ?? ""} items={group.items}>
                  {group.title && <Combobox.GroupLabel className={labelStyles}>{group.title}</Combobox.GroupLabel>}
                  <Combobox.Collection>
                    {(choice: Choice) => (
                      <Combobox.Item key={choice.value} value={choice} disabled={choice.disabled} data-slot="select-item" className={itemStyles}>
                        <span className="min-w-0 flex-1 text-start break-words">{choice.label}</span>
                        <Combobox.ItemIndicator className="[&>svg]:size-4.5"><Icon name="check" /></Combobox.ItemIndicator>
                      </Combobox.Item>
                    )}
                  </Combobox.Collection>
                </Combobox.Group>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  )
}
