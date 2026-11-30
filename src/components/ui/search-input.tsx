"use client"
import * as React from "react"
import { MagnifyingGlass, X } from "@phosphor-icons/react"
import { cn } from "cn"
import { Input } from "./input"

/** Text input with a leading search icon and a clear button once something is typed. */
function SearchInput({ className, value, onChange, ...props }: Omit<React.ComponentProps<"input">, "type">) {
  const ref = React.useRef<HTMLInputElement>(null)
  const filled = typeof value === "string" ? value.length > 0 : false
  function clear() {
    const input = ref.current
    if (!input) return
    // Fire a real input event so the caller's onChange runs with an empty value.
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set
    setter?.call(input, "")
    input.dispatchEvent(new Event("input", { bubbles: true }))
    input.focus()
  }
  return (
    <div data-slot="search-input" className={cn("relative w-full", className)}>
      <MagnifyingGlass aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input ref={ref} type="search" value={value} onChange={onChange} className="h-10 bg-white pr-9 pl-9 [&::-webkit-search-cancel-button]:hidden" {...props} />
      {filled && (
        <button type="button" onClick={clear} aria-label="Clear search" className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
          <X className="size-3.5" />
        </button>
      )}
    </div>
  )
}

export { SearchInput }
