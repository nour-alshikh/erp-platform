/**
 * What text fields, dropdowns and text areas share, in all their states. The others live here too:
 * `wrong` (see globals.css) is a value that was refused, `[readonly]` one that can be read and copied only.
 */
export const fieldStyles = [
  "w-full min-w-0 rounded-lg border border-input bg-card text-base outline-none md:text-sm dark:bg-input/25",
  "transition-[border-color,box-shadow,background-color] duration-150 ease-in-out motion-reduce:transition-none",
  "placeholder:text-muted-foreground hover:border-outline",
  "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25",
  "disabled:cursor-not-allowed disabled:border-foreground/10 disabled:bg-foreground/5 disabled:text-foreground/40 disabled:placeholder:text-foreground/30",
  "[&[readonly]]:border-transparent [&[readonly]]:bg-muted",
  "wrong:border-destructive wrong:focus-visible:ring-destructive/25",
]
