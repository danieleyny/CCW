"use client"

import { useEffect, useState } from "react"
import { GuideObject } from "./GuideObject"
import { LOOKS, type GuideKey } from "./objects"
import styles from "./guide.module.css"

export type Answer = {
  /** The answer in a few words. */
  big: string
  sub: string
  /** Up to four short facts, name first. */
  facts: [string, string][]
  /** Turns the first two facts into a choice that opens and shuts the front door. */
  choice?: boolean
}

/** The top of a guide: its object, its question and the short answer. */
export function GuideHero({ name, title, answer, links }: { name: GuideKey; title: string; answer: Answer; links: { id: string; label: string }[] }) {
  const look = LOOKS[name]
  const [picked, setPicked] = useState(0)

  // Show once that the door opens, then leave it to them.
  useEffect(() => {
    if (!answer.choice) return
    const timer = setTimeout(() => setPicked(1), 1500)
    return () => clearTimeout(timer)
  }, [answer.choice])

  return (
    <header className={styles.hero} style={{ "--wall": look.wall, "--floor": look.floor } as React.CSSProperties}>
      <div className={styles.art}>
        <GuideObject name={name} open={answer.choice ? picked === 1 : undefined} onTap={answer.choice ? () => setPicked((now) => 1 - now) : undefined}>
          {name === "cost" && (
            <svg viewBox="0 0 1000 834">
              {look.tabs!.map(({ matrix }, i) => (
                <text key={i} transform={`matrix(${matrix})`} textAnchor="middle" fontSize={answer.facts[i][0].length > 5 ? 56 : 68} y={answer.facts[i][0].length > 5 ? 19 : 23}>
                  {answer.facts[i][0]}
                </text>
              ))}
            </svg>
          )}
          {name === "timeline" && (
            <svg viewBox="0 0 1000 834" className={styles.sand}>
              <path d={look.stream} />
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <circle key={i} cx={look.pile![0]} cy={look.pile![1]} r="2.4" style={{ "--to": `${[-34, 26, -16, 38, 9, -26][i]}px`, animationDelay: `${i * -0.19}s` } as React.CSSProperties} />
              ))}
            </svg>
          )}
        </GuideObject>
      </div>
      <div className={styles.words}>
        <h1>{title}</h1>
        <div className={styles.answer}>
          <p className={styles.big}>{answer.big}</p>
          <p className={styles.sub}>{answer.sub}</p>
          {answer.choice ? (
            <div className={styles.choice} role="group" aria-label="Compare the two licenses">
              {answer.facts.map(([label, text], i) => (
                <button key={label} type="button" aria-pressed={picked === i} onClick={() => setPicked(i)}>
                  <strong>{label}</strong>
                  {text}
                </button>
              ))}
            </div>
          ) : (
            <dl>
              {answer.facts.map(([label, text]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        <nav className={styles.jump} aria-label="On this page">
          {links.map(({ id, label }) => (
            <a key={id} href={`#${id}`}>
              {label}
            </a>
          ))}
        </nav>
      </div>
    </header>
  )
}
