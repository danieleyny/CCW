"use client"

import { useEffect, useRef, useState } from "react"
import { BookCall } from "./BookCall"
import { Telephone } from "./Telephone"
import { Typewriter, type TypewriterHandle } from "./Typewriter"
import { WriteToUs } from "./WriteToUs"
import styles from "./desk.module.css"

export type Contact = { name: string; phone: string; email: string }
export type Way = "call" | "write"

/** The contact page: a telephone to book a call with, or a typewriter to write to us. */
export function Desk({ start, contact }: { start: Way; contact: Contact }) {
  const [way, setWay] = useState(start)
  const [both, setBoth] = useState(false)
  const [time, setTime] = useState<string | null>(null)
  const [booked, setBooked] = useState(false)
  const [letter, setLetter] = useState({ name: "", message: "" })
  const [sent, setSent] = useState(false)
  const [typing, setTyping] = useState(false)
  const keys = useRef<TypewriterHandle>(null)
  const panel = useRef<HTMLDivElement>(null)
  const page = useRef<HTMLElement>(null)

  // The other picture can wait until this one is in place.
  useEffect(() => {
    const timer = setTimeout(() => setBoth(true), 1800)
    return () => clearTimeout(timer)
  }, [])

  // With a phone's keyboard up, tuck the picture in so it and the field both show.
  useEffect(() => {
    const view = window.visualViewport
    if (!view) return
    let timer = 0
    const check = () => {
      const field = document.activeElement
      const covered = innerWidth < 900 && view.height < screen.height * 0.62 && field instanceof HTMLElement && field.matches("input, textarea") && Boolean(panel.current?.contains(field))
      setTyping(covered)
      if (!covered) return
      clearTimeout(timer)
      timer = window.setTimeout(() => {
        const under = field.getBoundingClientRect().bottom + 12 - (view.offsetTop + view.height)
        scrollTo({ top: Math.max(0, scrollY + under), behavior: "instant" })
      }, 60)
    }
    // Safari can slide the page up behind the keyboard; keep the paper in sight.
    const follow = () => page.current?.style.setProperty("--pan", `${Math.max(0, view.offsetTop)}px`)
    view.addEventListener("resize", check)
    view.addEventListener("scroll", follow)
    document.addEventListener("focusin", check)
    document.addEventListener("focusout", check)
    return () => {
      clearTimeout(timer)
      view.removeEventListener("resize", check)
      view.removeEventListener("scroll", follow)
      document.removeEventListener("focusin", check)
      document.removeEventListener("focusout", check)
    }
  }, [])

  const choose = (next: Way) => {
    setBoth(true)
    setWay(next)
  }

  return (
    <section ref={page} className={styles.page} data-way={way} data-booked={booked ? "" : undefined} data-typing={typing ? way : undefined}>
      <div className={styles.art}>
        {(both || way === "call") && <Telephone on={way === "call"} time={time} booked={booked} />}
        {(both || way === "write") && <Typewriter ref={keys} on={way === "write"} letterhead={contact.name} name={letter.name} message={letter.message} sent={sent} />}
      </div>
      <div ref={panel} className={styles.panel}>
        <div className={styles.ways} role="group" aria-label="How would you like to reach us?">
          <button type="button" aria-pressed={way === "call"} onClick={() => choose("call")}>
            Book a call
          </button>
          <button type="button" aria-pressed={way === "write"} onClick={() => choose("write")}>
            Write to us
          </button>
        </div>
        <div hidden={way !== "call"}>
          <BookCall contact={contact} onTime={setTime} onBooked={() => setBooked(true)} />
        </div>
        <div hidden={way !== "write"}>
          <WriteToUs contact={contact} onLetter={setLetter} onSent={() => setSent(true)} onKey={(character, ink) => keys.current?.press(character, ink)} />
        </div>
      </div>
    </section>
  )
}
