"use client"

import { useEffect, useRef, type ReactNode } from "react"
import styles from "./pricing.module.css"

/**
 * Prints the receipt. The markup is a finished receipt without this. With it,
 * the paper feeds out of the slot as far as the reader has scrolled, the total
 * counts up when it arrives, and the stamp lands.
 */
export function Receipt({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = root.current!
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const paper = el.querySelector<HTMLElement>("[data-paper]")!
    const total = el.querySelector<HTMLElement>("[data-total]")
    const finalText = total?.textContent ?? ""
    let shown = 0
    let frame = 0
    let last = 0
    let counting = 0

    /** How much of the paper is above the print line, 0 to 1. */
    const goal = () => {
      const area = paper.getBoundingClientRect()
      return Math.min(1, Math.max(0, (innerHeight * 0.86 - area.top) / area.height))
    }
    /** Roll every number in the total up to its real value. */
    const count = (start: number) => (now: number) => {
      const t = Math.min(1, (now - start) / 900)
      const eased = 1 - Math.pow(1 - t, 3)
      total!.textContent = finalText.replace(/\d[\d,]*/g, (digits) =>
        Math.round(Number(digits.replace(/,/g, "")) * eased).toLocaleString("en-US"),
      )
      counting = t < 1 ? requestAnimationFrame(count(start)) : 0
    }
    const draw = (now: number) => {
      const seconds = last ? Math.min(0.05, (now - last) / 1000) : 0.016
      last = now
      const target = goal()
      // The paper feeds at a steady pace and never rolls back in.
      shown = Math.min(target, shown + Math.max(0.35, (target - shown) * 3) * seconds)
      el.style.setProperty("--printed", shown.toFixed(4))
      if (shown >= 0.995 && !el.hasAttribute("data-done")) {
        el.setAttribute("data-done", "")
        if (total) counting = requestAnimationFrame(count(now))
      }
      frame = shown < target ? requestAnimationFrame(draw) : 0
      if (!frame) last = 0
    }
    const queue = () => {
      if (!frame && shown < goal()) frame = requestAnimationFrame(draw)
    }
    el.dataset.live = ""
    el.style.setProperty("--printed", "0")
    if (total) total.textContent = finalText.replace(/\d/g, "0")
    queue()
    addEventListener("scroll", queue, { passive: true })
    addEventListener("resize", queue)
    return () => {
      cancelAnimationFrame(frame)
      cancelAnimationFrame(counting)
      removeEventListener("scroll", queue)
      removeEventListener("resize", queue)
      delete el.dataset.live
      el.removeAttribute("data-done")
      el.style.removeProperty("--printed")
      if (total) total.textContent = finalText
    }
  }, [])

  return (
    <div ref={root} className={styles.receipt}>
      {children}
    </div>
  )
}
