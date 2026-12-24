"use client"

import { useEffect, useRef, type ReactNode } from "react"
import styles from "./main.module.css"

/** Reveals each step, and draws the dotted line to the next, as it scrolls into view. */
export function StepPath({ children }: { children: ReactNode }) {
  const list = useRef<HTMLOListElement>(null)

  useEffect(() => {
    const root = list.current!
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
    root.dataset.live = ""
    const watch = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          ;(entry.target as HTMLElement).dataset.seen = ""
          watch.unobserve(entry.target)
        }
      },
      { rootMargin: "0px 0px -12% 0px" },
    )
    ;[...root.children].forEach((step) => watch.observe(step))
    return () => {
      watch.disconnect()
      delete root.dataset.live
    }
  }, [])

  return (
    <ol ref={list} className={styles.steps}>
      {children}
    </ol>
  )
}
