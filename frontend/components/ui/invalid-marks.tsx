"use client"

import { useEffect } from "react"

/**
 * Marks the fields a form refused, for the `wrong` variant in globals.css. The browser's own `:user-invalid`
 * will not do: a form that empties itself after saving would turn red.
 */
export function InvalidMarks() {
  useEffect(() => {
    const mark = (e: Event) => (e.target as HTMLElement).setAttribute("data-refused", "")
    const clear = (e: Event) => (e.target as HTMLElement).querySelectorAll("[data-refused]").forEach((el) => el.removeAttribute("data-refused"))
    document.addEventListener("invalid", mark, true)
    document.addEventListener("submit", clear, true)
    return () => {
      document.removeEventListener("invalid", mark, true)
      document.removeEventListener("submit", clear, true)
    }
  }, [])

  return null
}
