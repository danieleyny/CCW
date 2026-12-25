"use client"

import { Pinyon_Script } from "next/font/google"
import { useEffect, useRef, useState } from "react"
import styles from "./eligibility.module.css"

const script = Pinyon_Script({ weight: "400", subsets: ["latin"], display: "swap", preload: false })

/** Engraving, drawn by formula like the border on a banknote. */
const rosette = (turns: number, inner: number, outer: number) => {
  const points = Array.from({ length: 361 }, (_, i) => {
    const a = (i / 360) * Math.PI * 2
    const r = inner + (outer - inner) * (0.5 + 0.5 * Math.cos(a * turns))
    return `${(50 + r * Math.cos(a)).toFixed(1)} ${(50 + r * Math.sin(a)).toFixed(1)}`
  })
  return `M${points.join("L")}Z`
}
const ROSETTES = [rosette(24, 27, 46), rosette(18, 24, 40), rosette(12, 20, 33)]

/** Three interlaced waves around a 580 by 400 sheet. */
const WAVES = [0, 1, 2].map((phase) => {
  const side = (length: number, waves: number, place: (along: number, off: number) => [number, number]) =>
    Array.from({ length: waves * 8 + 1 }, (_, i) => {
      const [x, y] = place((i / (waves * 8)) * length, 4.5 * Math.sin((i / 8) * Math.PI * 2 + (phase * Math.PI * 2) / 3))
      return `${x.toFixed(1)} ${y.toFixed(1)}`
    })
  return [
    `M${side(536, 38, (along, off) => [22 + along, 22 + off]).join("L")}`,
    `M${side(536, 38, (along, off) => [22 + along, 378 + off]).join("L")}`,
    `M${side(356, 25, (along, off) => [22 + off, 22 + along]).join("L")}`,
    `M${side(356, 25, (along, off) => [558 + off, 22 + along]).join("L")}`,
  ].join("")
})

/**
 * A blank license that fills in as someone types their name. It is plainly a
 * sample: only the NYPD License Division issues a real one.
 */
export function Certificate({
  first,
  last,
  applyingAs,
  writing,
  onInk,
}: {
  first: string
  last: string
  applyingAs: string
  /** Which line the pen is on. */
  writing: "first" | "last" | null
  /** Called with the place on the screen where a letter just landed. */
  onInk: (x: number, y: number) => void
}) {
  return (
    <div className={`${styles.license} ${script.className}`} data-license="" data-named={first && last ? "" : undefined} aria-hidden="true">
      <svg viewBox="0 0 580 400" className={styles.engraving}>
        {WAVES.map((wave) => (
          <path key={wave.slice(0, 24)} d={wave} />
        ))}
        <rect x="11" y="11" width="558" height="378" rx="9" />
        <rect x="33" y="33" width="514" height="334" rx="3" />
      </svg>
      <svg viewBox="0 0 100 100" className={styles.watermark}>
        {ROSETTES.map((d) => (
          <path key={d.slice(0, 20)} d={d} />
        ))}
      </svg>
      <div className={styles.licenseHead}>
        <b>Gun License</b>
        <span>New York City</span>
      </div>
      <Line label="First name" text={first} active={writing === "first"} onInk={onInk} />
      <Line label="Last name" text={last} active={writing === "last"} onInk={onInk} />
      <p className={styles.track}>
        Applying as <b>{applyingAs}</b>
      </p>
      <p className={styles.sample}>Sample only. The NYPD License Division issues the real one.</p>
      <svg viewBox="0 0 100 100" className={styles.licenseSeal}>
        <circle cx="50" cy="50" r="48" />
        {ROSETTES.map((d) => (
          <path key={d.slice(0, 20)} d={d} />
        ))}
        <circle cx="50" cy="50" r="19" />
        <path d="M50 39a7 7 0 0 0-3.6 13L44 62h12l-2.4-10A7 7 0 0 0 50 39Z" />
      </svg>
      <i className={styles.foil} />
    </div>
  )
}

function Line({ label, text, active, onInk }: { label: string; text: string; active: boolean; onInk: (x: number, y: number) => void }) {
  const line = useRef<HTMLSpanElement>(null)
  // Letters already on the page stay put; new ones are written one after another.
  const [shown, setShown] = useState({ text: "", kept: 0 })
  if (shown.text !== text) {
    let kept = 0
    while (kept < text.length && text[kept] === shown.text[kept]) kept++
    setShown({ text, kept })
  }

  useEffect(() => {
    const letters = [...(line.current?.querySelectorAll<HTMLElement>("[data-letter]") ?? [])].slice(shown.kept)
    letters.forEach((letter, i) =>
      window.setTimeout(() => {
        if (!letter.isConnected || !letter.textContent!.trim()) return
        const box = letter.getBoundingClientRect()
        onInk(box.right, box.top + box.height * 0.55)
      }, 120 + i * 60)
    )
  }, [shown, onInk])

  const letters = [...text]
  return (
    <div className={styles.licenseLine} data-active={active ? "" : undefined} data-written={text ? "" : undefined}>
      {/* Longer names are written smaller, so any name fits the line. */}
      <span ref={line} className={styles.written} style={{ fontSize: `${Math.max(4, Math.min(11.5, 132 / Math.max(1, letters.length))).toFixed(2)}cqw` }}>
        {letters.map((letter, i) => (
          <span key={`${i}${letter}`} data-letter="" style={{ animationDelay: `${Math.max(0, i - shown.kept) * 60}ms` }}>
            {letter}
          </span>
        ))}
        <i className={styles.nib} />
      </span>
      <small>{label}</small>
    </div>
  )
}
