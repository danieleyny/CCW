"use client"

import Image from "next/image"
import Link from "next/link"
import { useCallback, useEffect, useRef, useState } from "react"
import { Cord, type Side } from "./cord"
import styles from "./partners.module.css"

export interface BoardPartner {
  /** Two short lines, as written on the board. */
  plate: [string, string]
  kind: string
  name: string
  facts: string[]
  cta: string
  href: string
  photo?: { src: string; alt: string }
  more?: { label: string; href: string }
  small?: string
}
export interface BoardLine {
  side: Side
  row: number
  /** What the visitor says. */
  need: string
  /** What the partner does about it. */
  answer: string
  /** When this line should open somewhere more exact than the partner's own link. */
  href?: string
}

const ART = "/partners/switchboard"
const CALL_AFTER = 5200

const picture = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new window.Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })

/**
 * Tap what you need and the cord plugs you in to the partner who handles it.
 * The buttons and the card work on their own. The cord, the lamps and the light
 * are drawn on top, and stay still for anyone who asked for less motion.
 */
export function Switchboard({ heading, left, right, lines }: { heading: React.ReactNode; left: BoardPartner; right: BoardPartner; lines: BoardLine[] }) {
  const [picked, setPicked] = useState(0)
  const [shown, setShown] = useState(0)
  const [calling, setCalling] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const board = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const comet = useRef<HTMLSpanElement>(null)
  const cord = useRef<Cord | null>(null)
  const latest = useRef(0)
  const touched = useRef(false)

  const lamp = (name: string, on: boolean) => board.current?.querySelector(`[data-lamp="${name}"]`)?.toggleAttribute("data-on", on)

  const arrive = useCallback(() => {
    const line = lines[latest.current]
    lamp(`p${line.side}`, true)
    // The light leaves the board and lands on the partner's card.
    const from = board.current?.querySelector(`[data-lamp="p${line.side}"]`)?.getBoundingClientRect()
    const to = card.current?.getBoundingClientRect()
    const home = root.current?.getBoundingClientRect()
    const show = () => {
      setShown(latest.current)
      setCalling(false)
    }
    if (!from || !to || !home || !comet.current) return show()
    const x = from.left + from.width / 2 - home.left
    const y = from.top + from.height / 2 - home.top
    const tx = Math.min(to.right - 60, Math.max(to.left + 60, from.left)) - home.left
    const ty = to.top - home.top
    comet.current.animate(
      [
        { transform: `translate(${x}px, ${y}px) scale(.4)`, opacity: 0 },
        { transform: `translate(${(x + tx) / 2}px, ${Math.min(y, ty) - 34}px) scale(1.15)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${tx}px, ${ty}px) scale(.7)`, opacity: 1, offset: 0.92 },
        { transform: `translate(${tx}px, ${ty}px) scale(2.4)`, opacity: 0 },
      ],
      { duration: 430, easing: "cubic-bezier(.5,.05,.4,1)" },
    ).onfinish = () => {
      show()
      const box = card.current?.getBoundingClientRect()
      // On a phone the card can sit under the fold. Bring it up once, after a tap.
      if (touched.current && box && box.bottom > innerHeight - 12) {
        scrollBy({ top: Math.min(box.bottom - innerHeight + 24, box.top - 110), behavior: "smooth" })
      }
    }
  }, [lines])

  const pick = (index: number) => {
    touched.current = true
    if (index === latest.current && !calling) return
    latest.current = index
    setPicked(index)
    const line = lines[index]
    if (!cord.current) return setShown(index)
    lines.forEach((l) => lamp(`${l.side}${l.row}`, false))
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      cord.current.place(line.side, line.row)
      for (const side of [-1, 1]) lamp(`p${side}`, side === line.side)
      lamp(`${line.side}${line.row}`, true)
      return setShown(index)
    }
    lamp(`p${-line.side}`, false)
    setCalling(true)
    cord.current.connect(line.side, line.row)
  }

  useEffect(() => {
    let gone = false
    let seen = false
    const timers: ReturnType<typeof setTimeout>[] = []
    const later = (ms: number, run: () => void) => timers.push(setTimeout(() => !gone && run(), ms))
    const el = board.current!
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches
    const watchers: { disconnect: () => void }[] = []

    Promise.all([picture(`${ART}/plug.webp`), picture(`${ART}/rope.webp`)])
      .then(([plug, rope]) => {
        if (gone) return
        const engine = new Cord(
          canvas.current!,
          { plug, rope, plugCell: plug.naturalWidth / 5, ropeSize: [rope.naturalWidth / 2, rope.naturalHeight] },
          {
            onPlug: (end, inn) => {
              const line = lines[latest.current]
              if (end === "line") lamp(`${line.side}${line.row}`, inn)
              if (!inn) return
              navigator.vibrate?.(end === "line" ? 14 : 8)
              el.animate([{ translate: "0 0" }, { translate: `${line.side * 1.5}px 2.5px` }, { translate: `${line.side * -0.8}px -1px` }, { translate: "0 0" }], {
                duration: 230,
                easing: "ease-out",
              })
            },
            onArrive: arrive,
          },
        )
        cord.current = engine
        const size = new ResizeObserver(() => engine.resize())
        size.observe(canvas.current!)
        watchers.push(size)
        const start = () => {
          const line = lines[latest.current]
          if (still) {
            engine.place(line.side, line.row)
            lamp(`${line.side}${line.row}`, true)
            lamp(`p${line.side}`, true)
            return
          }
          // The board wakes up: every lamp blinks in turn, then the cord drops in.
          const all = [...el.querySelectorAll("[data-lamp]")]
          all.forEach((node, i) => {
            later(i * 75, () => node.toggleAttribute("data-on", true))
            later(i * 75 + 260, () => node.toggleAttribute("data-on", false))
          })
          later(touched.current ? 0 : 520, () => engine.connect(lines[latest.current].side, lines[latest.current].row))
        }
        const inView = new IntersectionObserver(
          ([entry]) => {
            if (!entry.isIntersecting) return engine.stop()
            if (!seen) {
              seen = true
              start()
            } else engine.wake()
          },
          { threshold: 0.2 },
        )
        inView.observe(el)
        watchers.push(inView)
        if (still) return

        // Now and then a line that isn't in use rings, until someone taps one.
        let turn = 0
        const ring = () => {
          if (!document.hidden && seen) {
            engine.beat()
            if (!touched.current) {
              turn += 1
              const line = lines[(turn * 4) % lines.length]
              if (line !== lines[latest.current]) {
                const name = `${line.side}${line.row}`
                ;[0, 260, 520].forEach((ms) => {
                  later(ms, () => !touched.current && lamp(name, true))
                  later(ms + 150, () => line !== lines[latest.current] && lamp(name, false))
                })
              }
            }
          }
          later(3400, ring)
        }
        later(CALL_AFTER, ring)
      })
      // Without the pictures the buttons and the card still do the whole job.
      .catch(() => {})

    // The board leans toward the pointer. Touch screens don't have one to follow.
    const lean = (event: PointerEvent) => {
      const box = el.getBoundingClientRect()
      const x = Math.max(-1, Math.min(1, (event.clientX - box.left - box.width / 2) / box.width))
      const y = Math.max(-1, Math.min(1, (event.clientY - box.top - box.height / 2) / box.height))
      el.style.setProperty("--ry", `${(x * 5).toFixed(2)}deg`)
      el.style.setProperty("--rx", `${(y * -4).toFixed(2)}deg`)
      el.style.setProperty("--mx", `${(50 + x * 60).toFixed(1)}%`)
    }
    const follow = !still && matchMedia("(hover: hover) and (min-width: 900px)").matches
    if (follow) addEventListener("pointermove", lean, { passive: true })

    return () => {
      gone = true
      timers.forEach(clearTimeout)
      watchers.forEach((w) => w.disconnect())
      cord.current?.stop()
      cord.current = null
      removeEventListener("pointermove", lean)
    }
  }, [arrive, lines])

  const line = lines[shown]
  const partner = line.side < 0 ? left : right
  return (
    <div ref={root} className={styles.console}>
      <div className={styles.head}>{heading}</div>

      <div className={styles.boardWrap}>
        <div ref={board} className={styles.board}>
          <Image className={styles.face} src={`${ART}/board.webp`} alt="" width={1500} height={1680} sizes="(min-width: 900px) 540px, 100vw" priority />
          <div className={styles.lamps} aria-hidden="true">
            {[-1, 1].map((side) => (
              <span key={side}>
                <i className={styles.lamp} data-lamp={`p${side}`} style={{ "--x": side * 3.72, "--y": 4.7, "--s": 1.2 } as React.CSSProperties} />
                {[0, 1, 2].map((row) => (
                  <i
                    key={row}
                    className={styles.lamp}
                    data-lamp={`${side}${row}`}
                    style={{ "--x": side * 3.82, "--y": 1.58 - row * 2.35, "--s": 1 } as React.CSSProperties}
                  />
                ))}
              </span>
            ))}
          </div>
          {(
            [
              [-1, left],
              [1, right],
            ] as const
          ).map(([side, who]) => (
            <p key={side} className={styles.who} data-side={side} data-live={!calling && line.side === side ? "" : undefined}>
              <span>{who.plate[0]}</span> <span>{who.plate[1]}</span>
              <small>{who.kind}</small>
            </p>
          ))}
          <div role="group" aria-label="What do you need?">
            {lines.map((l, i) => (
              <button
                key={l.need}
                type="button"
                className={styles.line}
                data-side={l.side}
                style={{ "--row": l.row } as React.CSSProperties}
                aria-pressed={picked === i}
                onClick={() => pick(i)}
              >
                <span>{l.need}</span>
              </button>
            ))}
          </div>
          <span className={styles.sheen} aria-hidden="true" />
          <canvas ref={canvas} className={styles.cord} aria-hidden="true" />
        </div>
      </div>

      <div ref={card} className={styles.card} data-calling={calling ? "" : undefined}>
        <p className={styles.status} aria-hidden="true">
          {calling ? "Connecting you" : "You’re connected to"}
        </p>
        <div aria-live="polite">
          <div key={shown} className={styles.slip}>
            <div className={styles.name}>
              {partner.photo ? <Image src={partner.photo.src} alt={partner.photo.alt} width={168} height={210} /> : null}
              <div>
                <h2>{partner.name}</h2>
                <p className={styles.facts}>{partner.facts.join(" · ")}</p>
              </div>
            </div>
            <p className={styles.answer}>{line.answer}</p>
            <div className={styles.actions}>
              <Link className={styles.btn} href={line.href ?? partner.href}>
                {partner.cta}
              </Link>
              {partner.more ? (
                <Link className={styles.quiet} href={partner.more.href}>
                  {partner.more.label}
                </Link>
              ) : null}
            </div>
            {partner.small ? <p className={styles.small}>{partner.small}</p> : null}
          </div>
        </div>
      </div>
      <span ref={comet} className={styles.comet} aria-hidden="true" />
    </div>
  )
}
