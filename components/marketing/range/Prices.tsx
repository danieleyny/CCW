"use client"

import { useEffect, useRef, useState } from "react"
import styles from "./range.module.css"

export interface PriceRow {
  title: string
  line: string
  /** Dollars a person, in the same order as the group sizes. */
  each: number[]
}

/** The amount rolls to its new value whenever the size of the group changes. */
function Amount({ value }: { value: number }) {
  const [shown, setShown] = useState(value)
  const from = useRef(value)
  useEffect(() => {
    if (from.current === value) return
    const start = from.current
    let frame = 0
    let first = 0
    const step = (now: number) => {
      first ||= now
      const t = matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : Math.min(1, (now - first) / 520)
      const at = Math.round(start + (value - start) * (1 - Math.pow(1 - t, 3)))
      from.current = at
      setShown(at)
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [value])
  return <>${shown.toLocaleString("en-US")}</>
}

export function Prices({ groups, rows }: { groups: string[]; rows: PriceRow[] }) {
  const [group, setGroup] = useState(0)
  return (
    <>
      <div className={`${styles.pick} ${styles.groups}`} role="group" aria-label="How many of you?" style={{ "--at": group, "--of": groups.length } as React.CSSProperties}>
        {groups.map((name, i) => (
          <button key={name} type="button" aria-pressed={group === i} onClick={() => setGroup(i)}>
            {name}
          </button>
        ))}
      </div>
      <ul className={styles.prices}>
        {rows.map((row) => (
          <li key={row.title}>
            <h3>{row.title}</h3>
            <p>{row.line}</p>
            <b>
              <Amount value={row.each[group]} />
              <small>{group ? "each" : "for one person"}</small>
            </b>
          </li>
        ))}
      </ul>
    </>
  )
}
