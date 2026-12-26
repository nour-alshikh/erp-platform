"use client"

import { useEffect } from "react"

import { setSentForm } from "@/lib/api/refused"

/**
 * Follows the forms of the page. Marks the values that the browser refuses, for the `wrong` variant in globals.css:
 * its own `:user-invalid` will not do, as a form that empties itself after saving would turn red.
 * A `Field` explains the refusal under itself, so the bubble of the browser is left to controls outside of one.
 */
export function InvalidMarks() {
  useEffect(() => {
    /** The first refused control of the form that is being checked. */
    let first: HTMLElement | null = null
    const onInvalid = (e: Event) => {
      const control = e.target as HTMLElement
      control.setAttribute("data-refused", "")
      if (!first) {
        first = control
        setTimeout(() => {
          if (first?.closest("[data-slot=field]")) first.focus()
          first = null
        })
      }
      if (first.closest("[data-slot=field]")) e.preventDefault()
    }
    const onSubmit = (e: Event) => {
      const form = e.target as HTMLElement
      form.querySelectorAll("[data-refused]").forEach((el) => el.removeAttribute("data-refused"))
      setSentForm(form)
    }
    // An action outside of the form: what the API says about it is not about the fields.
    const onClick = (e: Event) => {
      const button = (e.target as HTMLElement).closest?.("button")
      // The answer to a question about the form that was just sent.
      if (button?.closest("[data-slot=confirm]")) return
      if (button && button.type !== "submit") setSentForm(null)
    }
    document.addEventListener("invalid", onInvalid, true)
    document.addEventListener("submit", onSubmit, true)
    document.addEventListener("click", onClick, true)
    return () => {
      document.removeEventListener("invalid", onInvalid, true)
      document.removeEventListener("submit", onSubmit, true)
      document.removeEventListener("click", onClick, true)
    }
  }, [])

  return null
}
