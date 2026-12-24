"use client"

import Link from "next/link"
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react"
import { mark, search, type Faq } from "./match"
import styles from "./faq.module.css"

const TOPICS = ["Cost", "Time", "Class", "Documents"]
/** Typed into the empty box, one after another, to show what it can do. */
const EXAMPLES = ["references", "how long does it take", "sealed arrest", "cost", "I live outside NYC"]

/**
 * A search box over the questions. Every question and answer is in the page from
 * the start, so the list works, and can be found by search engines, without it.
 */
export function FaqSearch({ faqs, crumbs }: { faqs: Faq[]; crumbs: ReactNode }) {
  const [text, setText] = useState("")
  const box = useRef<HTMLInputElement>(null)
  const form = useRef<HTMLFormElement>(null)
  const hint = useRef<HTMLSpanElement>(null)
  const list = useRef<HTMLDivElement>(null)

  const found = useMemo(() => search(faqs, text), [faqs, text])
  const searching = text.trim() !== ""
  const only = searching && found.length === 1 ? found[0] : -1

  // When a single question is left, open it: that is the answer.
  useEffect(() => {
    if (only < 0) return
    const item = list.current?.querySelectorAll("details")[only]
    if (!item || item.open) return
    item.open = true
    return () => {
      item.open = false
    }
  }, [only])

  // Types examples into the empty box until someone uses it.
  useEffect(() => {
    const el = hint.current
    if (searching || !el || matchMedia("(prefers-reduced-motion: reduce)").matches) return
    let example = 0
    let length = EXAMPLES[0].length
    let step = -1
    let timer = setTimeout(function type() {
      length += step
      const word = EXAMPLES[example]
      el.textContent = word.slice(0, length)
      let wait = step > 0 ? 62 : 26
      if (step > 0 && length >= word.length) {
        step = -1
        wait = 2100
      } else if (step < 0 && length <= 0) {
        example = (example + 1) % EXAMPLES.length
        step = 1
        wait = 320
      }
      timer = setTimeout(type, wait)
    }, 2400)
    return () => {
      clearTimeout(timer)
      el.textContent = EXAMPLES[0]
    }
  }, [searching])

  /** On a phone the keyboard takes half the screen, so bring the box up to the menu. */
  const lift = () => {
    const at = form.current!.getBoundingClientRect().top
    if (innerWidth < 800 && at > 130) scrollBy({ top: at - 100, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!searching || !found.length) return
    const item = list.current!.querySelectorAll("details")[found[0]]
    item.open = true
    item.querySelector("summary")!.focus()
  }
  const clear = () => {
    setText("")
    box.current?.focus()
  }

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <div className={styles.crumbs}>{crumbs}</div>
        <div className={styles.wrap}>
          <h1>What do you want to know?</h1>
          <form ref={form} className={styles.box} role="search" onSubmit={submit}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="10.5" cy="10.5" r="7" />
              <path d="M16 16l5 5" />
            </svg>
            <input
              ref={box}
              type="text"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              aria-label="Search the questions"
              aria-controls="faq-list"
              value={text}
              onFocus={lift}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => event.key === "Escape" && setText("")}
            />
            {searching ? (
              <button type="button" className={styles.clear} onClick={clear} aria-label="Clear the search">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            ) : (
              <span className={styles.hint} aria-hidden="true">
                Try <b ref={hint}>{EXAMPLES[0]}</b>
              </span>
            )}
          </form>
          <div className={styles.topics} role="group" aria-label="Common topics">
            {TOPICS.map((topic) => {
              const on = text.trim().toLowerCase() === topic.toLowerCase()
              return (
                <button key={topic} type="button" aria-pressed={on} onClick={() => setText(on ? "" : topic)}>
                  {topic}
                </button>
              )
            })}
          </div>
        </div>
      </header>

      <section className={styles.body}>
        <p className={styles.count} role="status">
          {searching && found.length ? (found.length === 1 ? "1 answer" : `${found.length} answers`) : ""}
        </p>
        <div ref={list} id="faq-list" className="faq-block" style={{ marginTop: 0, borderTop: "none", paddingTop: 0 }}>
          {faqs.map((faq, i) => {
            const shown = found.includes(i)
            return (
              <div key={faq.q} className={styles.fold} data-out={shown ? undefined : ""} inert={!shown}>
                <div>
                  <details className="faq-item">
                    <summary>
                      <span>
                        {mark(faq.q, shown ? text : "").map((part, n) => (part.hit ? <mark key={n}>{part.text}</mark> : part.text))}
                      </span>
                    </summary>
                    <p>{faq.a}</p>
                  </details>
                </div>
              </div>
            )
          })}
        </div>
        {searching && !found.length ? (
          <div className={styles.none}>
            <h2>We don’t have that one here yet.</h2>
            <p>Ask us directly. We reply within one business day.</p>
            <Link href="/contact">Ask our team</Link>
          </div>
        ) : null}
      </section>
    </div>
  )
}
