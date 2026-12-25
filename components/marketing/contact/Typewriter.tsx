"use client"

import { Special_Elite } from "next/font/google"
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react"
import { BOX, KEYS, KEY_ROWS, PAPER, UNIT } from "./geometry"
import { Layer, Stage, STAGE, still } from "./Stage"
import { typeset } from "./typeset"
import { warp } from "./warp"
import styles from "./desk.module.css"

const type = Special_Elite({ weight: "400", subsets: ["latin"], display: "swap" })

const PAPER_WIDTH = 560
const PAPER_HEIGHT = 400
const paper = warp(PAPER_WIDTH, PAPER_HEIGHT, PAPER)
/** Letters to a line, and how much of the stage a full line covers. */
const ACROSS = 26
const LINE = 4.42 * UNIT
const LETTERS = KEY_ROWS.join("")
const SPACE = LETTERS.length

/** The key that types a character. Digits and marks we have no key for borrow one. */
function keyFor(character: string) {
  if (/\s/.test(character)) return SPACE
  const at = LETTERS.indexOf(character.toUpperCase())
  return at >= 0 ? at : /\d/.test(character) ? Number(character) : LETTERS.length - 1
}

export type TypewriterHandle = {
  /** Press the key for a character. `ink` is false for fields that stay off the paper. */
  press: (character: string, ink: boolean) => void
}

/** The typewriter: what people write in the form is typed on its paper. */
export function Typewriter({ ref, on, letterhead, name, message, sent }: { ref: Ref<TypewriterHandle>; on: boolean; letterhead: string; name: string; message: string; sent: boolean }) {
  const [ready, setReady] = useState(false)
  const [date, setDate] = useState("")
  const [typed, setTyped] = useState(0)
  const pressed = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const timer = useRef(0)

  const lines = useMemo(() => {
    const said = message ? typeset(message, ACROSS) : []
    return [date.slice(0, typed), ...(name ? [`From ${name}`.slice(0, ACROSS)] : []), ...(said.length ? ["", ...said] : [])]
  }, [date, typed, name, message])
  // Halfway across, the carriage sits in the middle.
  const across = Math.min(1, lines[lines.length - 1].length / ACROSS) - 0.5
  const shift = -across * LINE * 0.45

  const press = useCallback((character: string, ink: boolean) => {
    if (still() || !pressed.current) return
    const [x, y] = KEYS[keyFor(character)]
    const space = keyFor(character) === SPACE
    const [left, top] = BOX.pressed
    const reach = KEYS[1][0] - KEYS[0][0]
    pressed.current.style.clipPath = space
      ? `inset(${y - top - reach * 0.36}px ${BOX.pressed[2] - (x - left) - reach * 3.3}px ${BOX.pressed[3] - (y - top) - reach * 0.42}px ${x - left - reach * 3.3}px round 14px)`
      : `ellipse(${reach * 0.49}px ${reach * 0.46}px at ${x - left}px ${y - top + reach * 0.05}px)`
    pressed.current.dataset.down = ""
    if (ink && !space) bar.current!.dataset.down = ""
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      delete pressed.current?.dataset.down
      delete bar.current?.dataset.down
    }, 85)
  }, [])
  useImperativeHandle(ref, () => ({ press }), [press])
  useEffect(() => () => clearTimeout(timer.current), [])

  // Paper goes in, then today's date is typed, like any letter.
  const started = useRef(false)
  useEffect(() => {
    if (!on || !ready || started.current) return
    started.current = true
    const today = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "America/New_York" }).format(new Date())
    let clock = 0
    clock = window.setTimeout(() => {
      setDate(today)
      if (still()) return setTyped(today.length)
      let at = 0
      clock = window.setInterval(() => {
        press(today[at], true)
        setTyped(++at)
        if (at >= today.length) clearInterval(clock)
      }, 62)
    }, still() ? 0 : 950)
  }, [on, ready, press])

  // Each new line feeds the paper up one notch.
  const count = useRef(lines.length)
  useEffect(() => {
    if (lines.length > count.current && !still()) sheet.current?.animate([{ transform: "translateY(38px)" }, { transform: "none" }], { duration: 150, easing: "steps(3, end)" })
    count.current = lines.length
  }, [lines.length])

  return (
    <Stage name="typewriter" on={on} onReady={() => setReady(true)}>
      <Layer src="typer" />
      <div ref={pressed} className={styles.pressed} style={{ left: BOX.pressed[0], top: BOX.pressed[1], width: BOX.pressed[2], height: BOX.pressed[3], backgroundImage: "url(/desk/pressed.webp)" }} />
      <div className={styles.carriage} style={{ transform: `translateX(${shift.toFixed(1)}px)` }}>
        <Layer src="platen" box={BOX.platen} />
        <div className={styles.feed} style={{ width: PAPER_WIDTH, height: PAPER_HEIGHT, transform: paper }}>
          <div className={styles.paper} data-in={ready && on ? "" : undefined} data-sent={sent ? "" : undefined}>
            <div ref={sheet} className={type.className} data-paper="">
              <b>{letterhead}</b>
              {lines.map((line, i) => (
                <p key={i}>{line || "\u00a0"}</p>
              ))}
            </div>
          </div>
        </div>
        <Layer src="bail" box={BOX.bail} />
      </div>
      <div ref={bar} className={styles.strike} style={{ width: STAGE, height: STAGE, translate: `${(across * LINE + shift).toFixed(1)}px -${(UNIT * 0.3).toFixed(1)}px` }}>
        <Layer src="strike" box={BOX.strike} />
      </div>
    </Stage>
  )
}
