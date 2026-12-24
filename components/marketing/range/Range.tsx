"use client"

import Link from "next/link"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { Carousel, ROWS } from "./carousel"
import styles from "./range.module.css"

export interface Place {
  key: string
  name: string
  detail: string
  title: string
  line: string
}

const RINGS = [2.45, 1.99, 1.53, 1.07, 0.61]

/**
 * Pick a place to train and its target rides the rail to the front of the range.
 * The buttons and the card do the whole job on their own. The hall, the rail and
 * the swinging are drawn on top, and hold still for anyone who asked for less motion.
 */
export function Range({ heading, places }: { heading: ReactNode; places: Place[] }) {
  const [picked, setPicked] = useState(0)
  const hall = useRef<HTMLDivElement>(null)
  const lit = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const ride = useRef<Carousel | null>(null)

  const pick = (index: number) => {
    setPicked(index)
    if (!ride.current) return
    hall.current?.querySelector("[data-hit]")?.removeAttribute("data-hit")
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) ride.current.rest(index)
    else ride.current.go(index)
  }

  useEffect(() => {
    const room = hall.current!
    const lamps = lit.current!
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches
    const els = [...room.querySelectorAll<HTMLElement>("[data-target]")]
    const timers: ReturnType<typeof setTimeout>[] = []
    const later = (ms: number, run: () => void) => timers.push(setTimeout(run, ms))
    const engine = new Carousel(room, canvas.current!, els, (index) => {
      els.forEach((el, i) => el.toggleAttribute("data-hit", i === index))
      navigator.vibrate?.(12)
    })
    ride.current = engine
    const size = new ResizeObserver(() => engine.resize())
    size.observe(room)
    engine.resize()
    room.dataset.live = ""

    if (still) {
      engine.rest(0)
      return () => {
        size.disconnect()
        ride.current = null
        delete room.dataset.live
      }
    }

    // The lamps come on a row at a time from the far end, then the rail starts up.
    const wake = () => {
      ROWS.forEach((z, i) => {
        later(i * 135, () => {
          lamps.style.clipPath = engine.beyond(z)
          engine.light((i + 1) / (ROWS.length + 1))
          lamps.animate([{ opacity: 0.45 }, { opacity: 1, offset: 0.25 }, { opacity: 0.6, offset: 0.45 }, { opacity: 1 }], { duration: 150 })
        })
      })
      later(ROWS.length * 135, () => {
        lamps.style.clipPath = ""
        engine.light(1)
      })
      later(260, () => {
        engine.go(0)
        room.dataset.on = ""
      })
    }
    lamps.style.clipPath = "inset(50%)"
    engine.light(0)
    let begun = false
    const watch = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return engine.stop()
      engine.wake()
      if (begun) return
      begun = true
      wake()
    })
    watch.observe(room)

    // Drag or swipe the rail round. Up and down still scrolls the page.
    let from: { x: number; turn: number; at: number; dragging: boolean } | null = null
    const down = (event: PointerEvent) => {
      from = { x: event.clientX, turn: engine.turn, at: event.timeStamp, dragging: false }
    }
    const move = (event: PointerEvent) => {
      if (!from) return
      const moved = event.clientX - from.x
      if (!from.dragging && Math.abs(moved) < 9) return
      if (!from.dragging) {
        from.dragging = true
        room.setPointerCapture(event.pointerId)
        room.querySelector("[data-hit]")?.removeAttribute("data-hit")
      }
      engine.hold(from.turn - moved / (Math.min(room.clientWidth, 900) * 0.42))
    }
    const up = (event: PointerEvent) => {
      if (from?.dragging) {
        const speed = (event.clientX - from.x) / Math.max(60, event.timeStamp - from.at)
        setPicked(engine.release(Math.max(-0.45, Math.min(0.45, -speed * 0.55))))
        room.dataset.dragged = ""
        later(60, () => delete room.dataset.dragged)
      }
      from = null
    }
    room.addEventListener("pointerdown", down)
    room.addEventListener("pointermove", move)
    room.addEventListener("pointerup", up)
    room.addEventListener("pointercancel", up)

    return () => {
      timers.forEach(clearTimeout)
      size.disconnect()
      watch.disconnect()
      engine.stop()
      ride.current = null
      room.removeEventListener("pointerdown", down)
      room.removeEventListener("pointermove", move)
      room.removeEventListener("pointerup", up)
      room.removeEventListener("pointercancel", up)
      lamps.style.clipPath = ""
      delete room.dataset.live
      delete room.dataset.on
    }
  }, [])

  const place = places[picked]
  return (
    <div className={styles.range}>
      <div ref={hall} className={styles.hall}>
        <div className={styles.dark} />
        <div ref={lit} className={styles.lit} />
        <div className={styles.heading}>{heading}</div>
        <div className={styles.targets} aria-hidden="true">
          {places.map((p, i) => (
            <div key={p.key} data-target="" className={styles.target} onClick={() => !hall.current?.dataset.dragged && pick(i)}>
              <svg viewBox="-3 -3 6 6" className={styles.rings}>
                {RINGS.map((r, n) => (
                  <circle key={r} r={r - 0.1} style={{ "--n": n } as React.CSSProperties} />
                ))}
                <circle className={styles.bull} r="0.42" />
              </svg>
              <p className={styles.label}>
                {p.name}
                <small>{p.detail}</small>
              </p>
              <i data-shade="" className={styles.shade} />
            </div>
          ))}
        </div>
        <canvas ref={canvas} className={styles.dust} aria-hidden="true" />
      </div>

      <div className={styles.desk}>
        <div className={styles.pick} role="group" aria-label="Where do you want to train?" style={{ "--at": picked } as React.CSSProperties}>
          {places.map((p, i) => (
            <button key={p.key} type="button" aria-pressed={picked === i} onClick={() => pick(i)}>
              {p.name}
            </button>
          ))}
        </div>
        <div className={styles.card} aria-live="polite">
          <div key={place.key} className={styles.slip}>
            <h2>{place.title}</h2>
            <p>{place.line}</p>
          </div>
          <Link className={styles.btn} href={`/yad?train=${place.key}`}>
            Find my class
          </Link>
        </div>
      </div>
    </div>
  )
}
