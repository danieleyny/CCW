"use client"

import { useEffect, useRef } from "react"
import styles from "./range.module.css"

export interface Lesson {
  title: string
  line: string
  /** How many of the 18 rings are filled once this step is reached. */
  rings: number
}

const COUNT = 18
const OUTER = 100
const GAP = 4.75

/**
 * A target with 18 rings, one for each hour of the course. They fill from the
 * outside in as the steps go by: sixteen blue for the classroom, then two gold
 * for the range. Without motion every ring is already filled.
 */
export function Hours({ lessons }: { lessons: Lesson[] }) {
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = root.current!
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const steps = [...el.querySelectorAll<HTMLElement>("[data-lesson]")]
    const paper = el.querySelector<HTMLElement>("[data-paper]")!
    const rings = [...el.querySelectorAll<SVGCircleElement>("[data-ring]")]
    const total = el.querySelector<HTMLElement>("[data-total]")!
    let shown = 0
    let goal = 0
    let timer: ReturnType<typeof setTimeout> | null = null
    let frame = 0

    // One ring at a time, so the count can be read as it climbs.
    const fill = () => {
      timer = null
      if (shown === goal) return
      shown += Math.sign(goal - shown)
      rings.forEach((ring, i) => ring.toggleAttribute("data-on", i < shown))
      total.textContent = String(shown)
      el.toggleAttribute("data-range", shown > 16)
      timer = setTimeout(fill, 62)
    }
    const update = () => {
      frame = 0
      const wide = innerWidth >= 900
      const reached = steps.filter((step) => step.getBoundingClientRect().top < innerHeight * (wide ? 0.62 : 0.8)).length
      steps.forEach((step, i) => step.toggleAttribute("data-on", i < reached))
      const box = paper.getBoundingClientRect()
      if (wide) goal = reached ? lessons[reached - 1].rings : 0
      else {
        // On a phone the target sits above the steps, so it fills on its own way up.
        const seen = Math.min(1, Math.max(0, (innerHeight * 0.86 - box.top) / (innerHeight * 0.52)))
        goal = Math.round(seen * COUNT)
      }
      el.toggleAttribute("data-done", reached === steps.length)
      if (!timer && shown !== goal) fill()
    }
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    el.dataset.live = ""
    total.textContent = "0"
    update()
    addEventListener("scroll", queue, { passive: true })
    addEventListener("resize", queue)
    return () => {
      if (timer) clearTimeout(timer)
      cancelAnimationFrame(frame)
      removeEventListener("scroll", queue)
      removeEventListener("resize", queue)
      delete el.dataset.live
      total.textContent = String(COUNT)
    }
  }, [lessons])

  return (
    <div ref={root} className={styles.hours}>
      <div className={styles.paperWrap}>
        <div className={styles.paper} data-paper="">
          <svg viewBox="-106 -106 212 212" aria-hidden="true">
            {Array.from({ length: COUNT }, (_, i) => (
              <circle key={i} data-ring="" className={i < 16 ? styles.classRing : styles.rangeRing} r={(OUTER - i * GAP).toFixed(2)} pathLength={1} style={{ "--turn": `${(i * 47) % 360}deg` } as React.CSSProperties} />
            ))}
          </svg>
          <p className={styles.total}>
            <b data-total="">{COUNT}</b>
          </p>
          <p className={styles.key}>
            <span>16 in class</span>
            <span>2 at the range</span>
          </p>
        </div>
      </div>
      <ol className={styles.lessons}>
        {lessons.map((lesson) => (
          <li key={lesson.title} data-lesson="">
            <h3>{lesson.title}</h3>
            <p>{lesson.line}</p>
          </li>
        ))}
      </ol>
    </div>
  )
}
