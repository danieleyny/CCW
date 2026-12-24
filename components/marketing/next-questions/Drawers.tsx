"use client"

import Image from "next/image"
import Link from "next/link"
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react"
import type { NextQuestion } from "@/content/next-questions"
import styles from "./drawers.module.css"

const ART = "/marketing/drawers"
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches
const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect

/** The pull ring swings on its knob, and each swing is smaller than the last. */
const swing = (ring: Element | null | undefined, reach: number, delay = 0) =>
  ring?.animate(
    [0, 1, -0.32, 0.42, -0.16, 0.14, 0].map((part) => ({ transform: `rotateX(${(part * reach).toFixed(1)}deg)` })),
    { duration: 950, delay, easing: "ease-in-out" },
  )

/**
 * A cabinet of card drawers. Pull one and its answer rises out on a card.
 * One is always open. Every answer and link is in the page from the start, so it
 * works before the script arrives and search engines can read all of it.
 */
export function Drawers({
  questions,
  title,
  lead,
  cardTitle,
}: {
  questions: (NextQuestion & { href: string })[]
  title: string
  lead: string
  cardTitle: string
}) {
  const [open, setOpen] = useState(0)
  const cabinet = useRef<HTMLUListElement>(null)
  const heights = useRef<number[]>([])
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null)
  const id = useId()

  const slots = () => [...cabinet.current!.querySelectorAll<HTMLElement>("[data-slot-row]")]
  const drawers = () => [...cabinet.current!.children] as HTMLElement[]

  const pull = (index: number) => {
    if (index === open) return
    heights.current = slots().map((slot) => slot.offsetHeight)
    setOpen(index)
    if (still()) return
    const all = drawers()
    swing(all[index].querySelector("[data-ring]"), 74)
    swing(all[open].querySelector("[data-ring]"), 34, 260)
    navigator.vibrate?.(10)
    // Keep the card and its drawer on screen once they have stopped moving.
    if (settle.current) clearTimeout(settle.current)
    settle.current = setTimeout(() => {
      const box = all[index].getBoundingClientRect()
      const top = box.top - 104
      const under = box.bottom - innerHeight + 34
      if (top < 0) scrollBy({ top, behavior: "smooth" })
      else if (under > 0) scrollBy({ top: Math.min(under, top), behavior: "smooth" })
    }, 620)
  }

  // Make room above the drawer that opens, and close up above the one that shuts.
  useBrowserLayoutEffect(() => {
    const before = heights.current
    heights.current = []
    if (!before.length || still()) return
    const now = slots()
    const row = (i: number) => drawers()[i].getBoundingClientRect().bottom
    now.forEach((slot, i) => {
      const from = before[i]
      const to = slot.offsetHeight
      if (Math.abs(from - to) < 1) return
      // A neighbour in the same row holds its space until the new card is in.
      const beside = to === 0 && Math.abs(row(i) - row(open)) < 60
      slot.animate(
        beside ? [{ height: `${from}px` }, { height: `${from}px`, offset: 0.72 }, { height: 0 }] : [{ height: `${from}px` }, { height: `${to}px` }],
        { duration: beside ? 620 : 460, easing: beside ? "linear" : "cubic-bezier(.3,.7,.2,1)" },
      )
    })
  }, [open])

  // The first drawer waits, shut, until the reader gets here. Then the rings
  // rattle along the cabinet and it opens.
  useEffect(() => {
    const el = cabinet.current!
    if (still() || el.getBoundingClientRect().top < innerHeight) return
    el.dataset.waiting = ""
    let timer: ReturnType<typeof setTimeout>
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        watch.disconnect()
        const all = [...el.querySelectorAll("[data-ring]")]
        all.forEach((ring, i) => swing(ring, 46, i * 85))
        timer = setTimeout(() => {
          delete el.dataset.waiting
          swing(all[0], 74)
        }, all.length * 85 + 160)
      },
      { rootMargin: "0px 0px -32% 0px" },
    )
    watch.observe(el)
    return () => {
      watch.disconnect()
      clearTimeout(timer)
      if (settle.current) clearTimeout(settle.current)
      delete el.dataset.waiting
    }
  }, [])

  return (
    // The floating eligibility bar steps aside for anything marked data-quiet-nudge.
    <section className={styles.section} data-quiet-nudge="" aria-labelledby={`${id}-title`}>
      <div className={styles.wrap}>
        <h2 id={`${id}-title`} className={styles.title}>{title}</h2>
        <p className={styles.lead}>{lead}</p>
        <ul ref={cabinet} className={styles.cabinet}>
          {questions.map((question, i) => (
            <li key={question.href} className={styles.item} data-open={open === i ? "" : undefined}>
              <div className={styles.slot} data-slot-row="">
                <div className={styles.card} id={`${id}-${i}`}>
                  <div className={styles.sheet}>
                    <p className={styles.cardTitle}>{cardTitle}</p>
                    {question.answer ? <p className={styles.answer}>{question.answer}</p> : null}
                    <Link className={styles.go} href={question.href}>
                      {question.cta}
                    </Link>
                  </div>
                </div>
              </div>
              <div className={styles.drawer}>
                <span className={styles.inside} aria-hidden="true" />
                <div className={styles.pull}>
                  <Image className={styles.front} src={`${ART}/front.webp`} alt="" width={1060} height={480} sizes="(min-width: 800px) 520px, 100vw" />
                  <h3 className={styles.label}>
                    <button type="button" aria-expanded={open === i} aria-controls={`${id}-${i}`} onClick={() => pull(i)}>
                      <span>{question.ask}</span>
                      {question.short ? <small>{question.short}</small> : null}
                    </button>
                  </h3>
                  <span className={styles.ring} data-ring="" aria-hidden="true" />
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
