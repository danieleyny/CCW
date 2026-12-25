"use client"

import Link from "next/link"
import { useEffect, useMemo, useRef, useState } from "react"
import { useBrand } from "@/components/brand/brand-provider"
import { trackEvent } from "@/lib/analytics"
import { checklistFor, itemsIn, ONLY_IF, type ChecklistItem, type You } from "@/lib/checklist"
import { savedTrack, type Track } from "@/lib/eligibility/saved"
import type { RegistryItem } from "@/lib/requirements/preview"
import { Case, type CaseHandle } from "./Case"
import { EmailList } from "./EmailList"
import styles from "./case.module.css"

const TRACKS: { value: Track; label: string }[] = [
  { value: "resident", label: "I live in NYC" },
  { value: "business", label: "I run a business in NYC" },
  { value: "non_resident", label: "I live outside NYC" },
]

type Saved = { you: You; have: string[] }
const keyFor = (brand: string) => `carry_checklist_${brand}`

/** The free checklist: two questions, then a case to pack. Progress stays in this browser. */
export function Checklist({ registry }: { registry: RegistryItem[] }) {
  const { key: brand } = useBrand()
  const [you, setYou] = useState<You>({ track: "resident", adults: false })
  const [have, setHave] = useState<string[]>([])
  const [loaded, setLoaded] = useState(false)
  const [packing, setPacking] = useState(false)
  const theCase = useRef<CaseHandle>(null)
  const list = useRef<HTMLDivElement>(null)

  // Pick up where they left off, or start from their eligibility check.
  useEffect(() => {
    let saved: Saved | null = null
    try {
      saved = JSON.parse(localStorage.getItem(keyFor(brand)) ?? "null")
    } catch {}
    const track = savedTrack(brand)
    /* eslint-disable react-hooks/set-state-in-effect -- one-time restore from this browser after hydration */
    if (saved?.you && Array.isArray(saved.have)) {
      setYou({ track: TRACKS.some(({ value }) => value === saved.you.track) ? saved.you.track : "resident", adults: Boolean(saved.you.adults) })
      setHave(saved.have.filter((code) => typeof code === "string"))
    } else if (track) setYou((now) => ({ ...now, track }))
    setLoaded(true)
    /* eslint-enable react-hooks/set-state-in-effect */
    trackEvent("checklist_generated")
  }, [brand])

  useEffect(() => {
    if (!loaded) return
    try {
      localStorage.setItem(keyFor(brand), JSON.stringify({ you, have } satisfies Saved))
    } catch {}
  }, [brand, loaded, you, have])

  // Once the list is up, the case shows how much is packed.
  useEffect(() => {
    const check = () => setPacking(list.current!.getBoundingClientRect().top < innerHeight * 0.62)
    check()
    addEventListener("scroll", check, { passive: true })
    addEventListener("resize", check)
    return () => {
      removeEventListener("scroll", check)
      removeEventListener("resize", check)
    }
  }, [])

  const groups = useMemo(() => checklistFor(registry, you), [registry, you])
  const items = useMemo(() => itemsIn(groups), [groups])
  const packed = items.filter((item) => have.includes(item.code))
  const done = packed.length === items.length
  const slots = (some: ChecklistItem[]) => some.flatMap((item) => (item.slot ? [item.slot] : []))

  const toggle = (item: ChecklistItem, box: HTMLInputElement) => {
    const into = box.checked
    setHave((now) => (into ? [...now, item.code] : now.filter((code) => code !== item.code)))
    if (item.slot) theCase.current?.move(item.slot, box.getBoundingClientRect(), into)
  }

  const outside = you.track === "non_resident"
  const count = (
    <>
      <span data-testid="checklist-count">{items.length}</span> things
    </>
  )

  return (
    <section className={styles.page} data-packing={packing ? "" : undefined}>
      <div className={styles.wall} aria-hidden="true" />
      <div className={styles.art}>
        <Case ref={theCase} have={slots(packed)} all={slots(items)} saved={loaded} />
        <div className={styles.progress}>
          <p role="status">
            {done ? "Ready to file" : `${packed.length} of ${items.length} packed`}
          </p>
          <span aria-hidden="true">
            <i style={{ transform: `scaleX(${packed.length / items.length})` }} />
          </span>
        </div>
      </div>

      <div className={styles.side}>
        <header>
          <h1>Pack your case.</h1>
          <p className={styles.sub}>{count} to gather for your NYC gun license. Tap each one when you have it.</p>
          <fieldset>
            <legend>Which is you?</legend>
            {TRACKS.map(({ value, label }) => (
              <button key={value} type="button" aria-pressed={you.track === value} onClick={() => setYou((now) => ({ ...now, track: value }))}>
                {label}
              </button>
            ))}
          </fieldset>
          <fieldset className={styles.two}>
            <legend>Does another adult live with you?</legend>
            {[true, false].map((adults) => (
              <button key={String(adults)} type="button" aria-pressed={you.adults === adults} onClick={() => setYou((now) => ({ ...now, adults }))}>
                {adults ? "Yes" : "No"}
              </button>
            ))}
          </fieldset>
          <button type="button" className={styles.go} onClick={() => list.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}>
            {packed.length ? "Keep packing" : "Start packing"}
          </button>
        </header>

        <div ref={list} className={styles.list}>
          {groups.map((group) => {
            const got = group.items.filter((item) => have.includes(item.code)).length
            return (
              <section key={group.title}>
                <h2>
                  {group.title}
                  <small>
                    {got} of {group.items.length}
                  </small>
                </h2>
                <ul>
                  {group.items.map((item) => (
                    <li key={item.code} data-testid="checklist-item">
                      <label>
                        <input type="checkbox" checked={have.includes(item.code)} onChange={(event) => toggle(item, event.target)} />
                        <span>
                          {item.name}
                          {item.hint && <small>{item.hint}</small>}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
        </div>

        <section className={styles.finish} data-done={done ? "" : undefined}>
          <h2>{done ? "You’re packed." : "Take the list with you."}</h2>
          <p>
            {done
              ? "You have everything on the list. You review and submit your own application to the NYPD."
              : "We’ll email you the full list, with what you’ve packed so far. This page also remembers it on this device."}
          </p>
          <EmailList you={you} have={packed.map((item) => item.code)} />
        </section>

        <section className={styles.help}>
          <h2>Want us to handle it?</h2>
          <p>We prepare your forms, follow up with your references and check every document. You review and submit your own application.</p>
          <Link href="/pricing" className={styles.go}>
            See plans and prices
          </Link>
          <p>
            Have a question first? <Link href="/book">Book a free call</Link>
          </p>
        </section>

        <div className={styles.more}>
          <details>
            <summary>Only if it applies to you</summary>
            <p>Some people need a few more records. You need these if:</p>
            <ul>
              {ONLY_IF.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <p>
              Past arrests or orders of protection? Talk to an attorney before you file. We don’t give legal advice.
            </p>
          </details>
          <details>
            <summary>Before you start</summary>
            <ul>
              <li>You must be 21 or older.</li>
              <li>{outside ? "You need a carry license from your own New York county first." : "You need to live in New York City, or have your main place of business here."}</li>
              <li>
                Some things in your past can rule you out by law. <Link href="/eligibility">Check if you qualify</Link> in two minutes.
              </li>
              <li>You can also ask to keep your record private. That form is optional.</li>
              <li>The form about your social media accounts is optional too. A court order has that rule on hold.</li>
            </ul>
          </details>
          <details>
            <summary>The rules behind this list</summary>
            <dl>
              {items.map((item) =>
                item.rule ? (
                  <div key={item.code}>
                    <dt>{item.name}</dt>
                    <dd>
                      {item.source ? (
                        <a href={item.source} target="_blank" rel="noopener noreferrer">
                          {item.rule}
                        </a>
                      ) : (
                        item.rule
                      )}
                    </dd>
                  </div>
                ) : null
              )}
            </dl>
          </details>
        </div>
      </div>
    </section>
  )
}
