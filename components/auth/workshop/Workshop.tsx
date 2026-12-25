"use client"

import { usePathname } from "next/navigation"
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { Bench, type Mode } from "./bench"
import styles from "./workshop.module.css"

type Work = {
  /** Teeth cut so far, 0 to 6. */
  cut: (teeth: number) => void
  /** 0 outside the lock, 1 halfway, 2 home. */
  insert: (depth: 0 | 1 | 2) => void
  engrave: (name: string) => void
  /** The form is being sent. */
  work: (busy: boolean) => void
  /** The form came back with a problem. */
  refuse: () => void
}

const noop = () => {}
const WorkContext = createContext<Work>({ cut: noop, insert: noop, engrave: noop, work: noop, refuse: noop })

/** Lets a form move the picture beside it. */
export const useWorkshop = () => useContext(WorkContext)

/**
 * Frames the account pages: the key being cut, or the lock on the sign-in page,
 * with the form beside it.
 */
export function Workshop({ logo, footer, children }: { logo: ReactNode; footer: ReactNode; children: ReactNode }) {
  const mode: Mode = usePathname() === "/auth/login" ? "lock" : "cut"
  const canvas = useRef<HTMLCanvasElement>(null)
  const bench = useRef<Bench | null>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [typing, setTyping] = useState(false)

  // Forms set the picture as they mount, before this runs, so keep the calls until it is up.
  const waiting = useRef<((bench: Bench) => void)[]>([])
  const work = useMemo<Work>(() => {
    // Returns nothing on purpose: forms call these straight from an effect.
    const send = (order: (bench: Bench) => void) => {
      if (bench.current) order(bench.current)
      else waiting.current.push(order)
    }
    return {
      cut: (teeth) => send((b) => b.cut(teeth)),
      insert: (depth) => send((b) => b.insert(depth)),
      engrave: (name) => send((b) => b.engrave(name)),
      work: (busy) => send((b) => b.work(busy)),
      refuse: () => send((b) => b.refuse()),
    }
  }, [])

  useEffect(() => {
    const el = canvas.current!
    const made = new Bench(el, getComputedStyle(el).fontFamily)
    bench.current = made
    // Without its pictures the form still works.
    made.show(mode).catch(() => {})
    waiting.current.splice(0).forEach((order) => order(made))
    return () => {
      made.stop()
      bench.current = null
    }
  }, [mode])

  // With a phone's keyboard up, tuck the picture in so it and the field both show.
  useEffect(() => {
    const view = window.visualViewport
    if (!view) return
    let timer = 0
    const check = () => {
      const field = document.activeElement
      const covered = innerWidth < 900 && view.height < screen.height * 0.62 && field instanceof HTMLInputElement && Boolean(panel.current?.contains(field))
      setTyping(covered)
      if (!covered) return
      clearTimeout(timer)
      timer = window.setTimeout(() => {
        const under = field.getBoundingClientRect().bottom + 14 - (view.offsetTop + view.height)
        scrollTo({ top: Math.max(0, scrollY + under), behavior: "instant" })
      }, 60)
    }
    view.addEventListener("resize", check)
    document.addEventListener("focusin", check)
    document.addEventListener("focusout", check)
    return () => {
      clearTimeout(timer)
      view.removeEventListener("resize", check)
      document.removeEventListener("focusin", check)
      document.removeEventListener("focusout", check)
    }
  }, [])

  return (
    <div className={styles.page} data-typing={typing ? "" : undefined}>
      <header className={styles.logo}>{logo}</header>
      <canvas key={mode} ref={canvas} className={styles.scene} data-workshop={mode} aria-hidden="true" />
      <div ref={panel} className={styles.panel}>
        <main className={styles.form}>
          <WorkContext.Provider value={work}>{children}</WorkContext.Provider>
        </main>
        {footer}
      </div>
    </div>
  )
}
