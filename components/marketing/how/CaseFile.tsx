"use client"

import { useEffect, useRef, type ReactNode } from "react"
import styles from "./case-file.module.css"

/**
 * Fills the case file as the steps scroll past. The markup is complete without
 * this: every document is already in the folder. With it, the folder starts
 * empty, each step slides its document in, and the folder is sealed at the end.
 */
export function CaseFile({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = root.current!
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const steps = [...el.querySelectorAll<HTMLElement>("[data-step]")]
    const docs = [...el.querySelectorAll<HTMLElement>("[data-doc]")]
    const end = el.querySelector<HTMLElement>("[data-end]")!
    const count = el.querySelector<HTMLElement>("[data-count]")!
    let frame = 0

    const update = () => {
      frame = 0
      // A step counts once its top passes this line.
      const line = innerHeight * (innerWidth < 900 ? 0.74 : 0.6)
      // The folder is empty until they start to scroll, however tall the screen.
      const reached = scrollY < 4 ? 0 : steps.filter((step) => step.getBoundingClientRect().top < line).length
      steps.forEach((step, i) => {
        step.dataset.state = i + 1 < reached ? "done" : i + 1 === reached ? "now" : "next"
      })
      docs.forEach((doc, i) => doc.toggleAttribute("data-in", i < reached))
      el.toggleAttribute("data-sealed", end.getBoundingClientRect().top < line)
      el.style.setProperty("--filled", String(reached / steps.length))
      count.textContent = `${reached} of ${steps.length} in your file`
    }
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    el.dataset.live = ""
    update()
    addEventListener("scroll", queue, { passive: true })
    addEventListener("resize", queue)
    return () => {
      cancelAnimationFrame(frame)
      removeEventListener("scroll", queue)
      removeEventListener("resize", queue)
      delete el.dataset.live
      el.removeAttribute("data-sealed")
      el.style.removeProperty("--filled")
      steps.forEach((step) => delete step.dataset.state)
      docs.forEach((doc) => doc.removeAttribute("data-in"))
      count.textContent = `${steps.length} of ${steps.length} in your file`
    }
  }, [])

  return (
    <div ref={root} className={styles.file}>
      {children}
    </div>
  )
}
