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
    const counts = [...el.querySelectorAll<HTMLElement>("[data-count]")]
    const now = el.querySelector<HTMLElement>("[data-now]")!
    const names = steps.map((step) => step.querySelector("h2")?.textContent ?? "")
    const head = el.querySelector<HTMLElement>("[data-head]")!
    const say = (reached: number) => counts.forEach((count) => (count.textContent = `${reached} of ${steps.length} in your file`))
    let frame = 0
    /** How many papers are in the folder, and the timer that adds the next. */
    let filed = 0
    let filing = 0
    let goal = 0
    // A fast scroll can pass several steps at once. The papers still land one by one.
    const file = () => {
      filing = 0
      if (filed === goal) return
      filed = filed < goal ? filed + 1 : goal
      docs.forEach((doc, i) => doc.toggleAttribute("data-in", i < filed))
      el.style.setProperty("--filled", String(filed / steps.length))
      say(filed)
      settle()
      if (filed !== goal) filing = window.setTimeout(file, 260)
    }
    let ended = false
    // The folder is only sealed once every paper is in it.
    const settle = () => {
      const sealed = ended && filed === steps.length
      el.toggleAttribute("data-sealed", sealed)
    }

    const update = () => {
      frame = 0
      // A step counts once its top passes this line.
      const line = innerHeight * (innerWidth < 900 ? 0.74 : 0.6)
      // The folder is empty until they start to scroll, however tall the screen.
      const reached = scrollY < 4 ? 0 : steps.filter((step) => step.getBoundingClientRect().top < line).length
      steps.forEach((step, i) => {
        step.dataset.state = i + 1 < reached ? "done" : i + 1 === reached ? "now" : "next"
      })
      goal = reached
      if (!filing) file()
      ended = end.getBoundingClientRect().top < line
      settle()
      // On a phone the folder folds down to a strip once it is stuck to the top, so
      // the steps have the screen. It opens back up to be sealed.
      const stuck = Math.min(1, Math.max(0, -head.getBoundingClientRect().bottom / 190))
      el.style.setProperty("--small", ended ? "0" : stuck.toFixed(3))
      now.textContent = names[Math.max(0, reached - 1)]
    }
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    el.dataset.live = ""
    el.style.setProperty("--filled", "0")
    say(0)
    update()
    addEventListener("scroll", queue, { passive: true })
    addEventListener("resize", queue)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(filing)
      removeEventListener("scroll", queue)
      removeEventListener("resize", queue)
      delete el.dataset.live
      el.removeAttribute("data-sealed")
      el.style.removeProperty("--filled")
      el.style.removeProperty("--small")
      steps.forEach((step) => delete step.dataset.state)
      docs.forEach((doc) => doc.removeAttribute("data-in"))
      say(steps.length)
    }
  }, [])

  return (
    <div ref={root} className={styles.file} data-quiet-nudge="">
      {children}
    </div>
  )
}
