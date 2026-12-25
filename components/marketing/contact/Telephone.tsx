"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { clock } from "@/lib/consult-slots"
import { BOX, DIAL } from "./geometry"
import { Layer, Stage, STAGE, still } from "./Stage"
import { warp } from "./warp"
import styles from "./desk.module.css"

const DIAL_SIZE = 600
const dial = warp(DIAL_SIZE, DIAL_SIZE, DIAL)
/** Degrees the wheel turns to bring an hour's hole round to the finger stop. */
const turn = (hour: number) => 32 + 28 * (hour - 9)
const FRAMES = 14
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

/**
 * The telephone. Picking a time dials its hour; booking it makes the phone ring
 * and the handset lift.
 */
export function Telephone({ on, time, booked }: { on: boolean; time: string | null; booked: boolean }) {
  const phone = useRef<HTMLDivElement>(null)
  const wheel = useRef<HTMLImageElement>(null)
  const film = useRef<HTMLCanvasElement>(null)
  const reel = useRef<HTMLImageElement>(null)
  const [label, setLabel] = useState("Call")
  const [ringing, setRinging] = useState(false)
  const [hand, setHand] = useState<"down" | "lifting" | "up">("down")
  const [ready, setReady] = useState(false)

  const ring = useCallback(async () => {
    if (still()) return
    setRinging(true)
    await wait(820)
    setRinging(false)
  }, [])

  // It rings once to say hello.
  const greeted = useRef(false)
  useEffect(() => {
    if (!on || !ready || greeted.current) return
    greeted.current = true
    const timer = setTimeout(ring, 500)
    return () => clearTimeout(timer)
  }, [on, ready, ring])

  useEffect(() => {
    if (!time) return
    const next = clock(time).replace(/ .M$/, "")
    const degrees = turn(Number(time.slice(0, 2)))
    if (still()) {
      const timer = setTimeout(() => setLabel(next))
      return () => clearTimeout(timer)
    }
    const out = 260 + degrees * 1.5
    const back = 160 + degrees * 2.1
    const spin = wheel.current!.animate(
      [
        { transform: "none", easing: "cubic-bezier(.35,0,.3,1)" },
        { transform: `rotate(${degrees}deg)`, offset: out / (out + back), easing: "cubic-bezier(.4,.1,.7,.9)" },
        { transform: "none" },
      ],
      { duration: out + back }
    )
    const timer = setTimeout(() => setLabel(next), out)
    return () => {
      clearTimeout(timer)
      spin.cancel()
    }
  }, [time])

  useEffect(() => {
    if (!booked) return
    let live = true
    let raf = 0
    ;(async () => {
      if (!still()) {
        await ring()
        const ctx = film.current?.getContext("2d")
        const picture = reel.current
        if (live && ctx && picture?.naturalWidth) {
          const size = ctx.canvas.width
          const start = performance.now()
          await new Promise<void>((done) => {
            const draw = (now: number) => {
              const frame = Math.floor((now - start) / 42)
              if (!live || frame >= FRAMES) return done()
              ctx.clearRect(0, 0, size, size)
              ctx.drawImage(picture, (Math.max(0, frame) % 4) * size, Math.floor(Math.max(0, frame) / 4) * size, size, size, 0, 0, size, size)
              setHand("lifting")
              raf = requestAnimationFrame(draw)
            }
            draw(start)
          })
        }
      }
      if (live) setHand("up")
    })()
    return () => {
      live = false
      cancelAnimationFrame(raf)
    }
  }, [booked, ring])

  return (
    <Stage name="phone" on={on} onReady={() => setReady(true)}>
      <div ref={phone} className={styles.phone} data-ringing={ringing ? "" : undefined} data-hand={hand}>
        <Layer src="phone" />
        <Layer src="phone-up" extra className={styles.phoneUp} />
        <div className={styles.dial} style={{ width: DIAL_SIZE, height: DIAL_SIZE, transform: dial }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img ref={wheel} src="/desk/wheel.webp" alt="" />
          <i />
        </div>
        <Layer src="cap" box={BOX.cap} />
        <div className={styles.dial} style={{ width: DIAL_SIZE, height: DIAL_SIZE, transform: dial }}>
          <span key={label} data-dial-label="">
            {label}
          </span>
        </div>
        <Layer src="down" box={BOX.down} className={styles.down} />
        <canvas ref={film} width={640} height={640} className={styles.film} style={{ width: STAGE, height: STAGE }} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={reel} src="/desk/lift.webp" alt="" data-extra="" hidden />
        <Layer src="up" box={BOX.up} extra className={styles.up} />
      </div>
      <svg className={styles.waves} viewBox="0 0 1000 1000" data-ringing={ringing ? "" : undefined}>
        {[0, 1, 2].map((i) => (
          <g key={i} style={{ animationDelay: `${i * 90}ms` }}>
            <path d={`M${168 - i * 44} ${96 - i * 26}q${-46 - i * 14} ${74 + i * 22} 0 ${150 + i * 46}`} />
            <path d={`M${832 + i * 44} ${96 - i * 26}q${46 + i * 14} ${74 + i * 22} 0 ${150 + i * 46}`} />
          </g>
        ))}
      </svg>
    </Stage>
  )
}
