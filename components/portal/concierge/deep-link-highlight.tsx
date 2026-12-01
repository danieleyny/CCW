"use client"

import { useEffect } from "react"

export function resolveDeepLinkId(hash: string, search: string): string | null {
  return hash.slice(1) || new URLSearchParams(search).get("focus")
}

/**
 * Deep-link handling for portal task pages. A task link can use a normal hash
 * (`#vault`) or a `focus` query parameter (`?focus=history`). Native hash
 * scrolling is unreliable across an App-Router route change into an async server
 * component, while `focus` survives a signed-out user's login redirect. This
 * runs after hydration, scrolls the section into view, and pulses a blue ring so
 * the eye lands where the click meant to go.
 */
export function DeepLinkHighlight() {
  useEffect(() => {
    if (typeof window === "undefined") return

    const flash = () => {
      const id = resolveDeepLinkId(window.location.hash, window.location.search)
      if (!id) return
      const el = document.getElementById(id)
      if (!el) return
      el.scrollIntoView({ behavior: "smooth", block: "start" })
      // Restart the animation if it's already been applied.
      el.classList.remove("deep-link-flash")
      void el.offsetWidth // force reflow
      el.classList.add("deep-link-flash")
      const clear = () => el.classList.remove("deep-link-flash")
      el.addEventListener("animationend", clear, { once: true })
    }

    // A short delay lets the streamed server content settle before we scroll.
    const t = window.setTimeout(flash, 150)
    window.addEventListener("hashchange", flash)
    window.addEventListener("popstate", flash)
    return () => {
      window.clearTimeout(t)
      window.removeEventListener("hashchange", flash)
      window.removeEventListener("popstate", flash)
    }
  }, [])

  return null
}
