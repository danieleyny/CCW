"use client"

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import type { GuideKey } from "./objects"
import styles from "./guide.module.css"

const FRAMES = 20
const [WIDE, TALL] = [560, 467]
/** How long each picture of the film stays up, and how the object starts over. */
const HOW: Record<GuideKey, { pace: number; again: "back" | "fade" | "straight" }> = {
  cost: { pace: 44, again: "back" },
  timeline: { pace: 48, again: "fade" },
  requirements: { pace: 66, again: "fade" },
  disqualifiers: { pace: 42, again: "straight" },
  premises: { pace: 44, again: "back" },
  boroughs: { pace: 74, again: "back" },
  manhattan: { pace: 88, again: "fade" },
  brooklyn: { pace: 92, again: "fade" },
  queens: { pace: 72, again: "fade" },
  bronx: { pace: 62, again: "fade" },
  staten: { pace: 92, again: "fade" },
  fees: { pace: 92, again: "fade" },
  renewal: { pace: 84, again: "fade" },
  reciprocity: { pace: 84, again: "fade" },
  retired: { pace: 66, again: "fade" },
  business: { pace: 78, again: "back" },
  denied: { pace: 100, again: "fade" },
}
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches

/**
 * A guide's object. It moves once when the page opens, and again when tapped.
 * With `open` it follows that instead, as the front door does.
 */
export function GuideObject({ name, open, onTap, children }: { name: GuideKey; open?: boolean; onTap?: () => void; children?: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const film = useRef<HTMLImageElement | null>(null)
  const raf = useRef(0)
  const at = useRef(0)
  const [state, setState] = useState<"start" | "moving" | "end">("start")
  const [ready, setReady] = useState(false)

  /** Runs the film to its end or back to its start, from wherever it is. */
  const run = useCallback(
    (forward: boolean, pace = HOW[name].pace) =>
      new Promise<void>((done) => {
        cancelAnimationFrame(raf.current)
        const last = FRAMES - 1
        const ctx = canvas.current?.getContext("2d")
        const settle = () => {
          at.current = forward ? last : 0
          setState(forward ? "end" : "start")
          done()
        }
        if (still() || !ctx || !film.current) return settle()
        const from = at.current
        const began = performance.now()
        const draw = (now: number) => {
          const frame = from + (forward ? 1 : -1) * Math.max(0, Math.floor((now - began) / pace))
          if (forward ? frame >= last : frame <= 0) return settle()
          at.current = frame
          ctx.drawImage(film.current!, (frame % 4) * WIDE, Math.floor(frame / 4) * TALL, WIDE, TALL, 0, 0, WIDE, TALL)
          setState("moving")
          raf.current = requestAnimationFrame(draw)
        }
        draw(began)
      }),
    [name]
  )

  // The film waits until the page itself has loaded.
  useEffect(() => {
    let gone = false
    const sources = [`/guides/${name}-film.webp`, `/guides/${name}-end.webp`]
    Promise.all(
      sources.map((src) => {
        const image = new Image()
        image.src = src
        return image.decode().then(() => image)
      })
    )
      .then(([reel]) => {
        if (gone) return
        film.current = reel
        setReady(true)
      })
      .catch(() => {})
    return () => {
      gone = true
      cancelAnimationFrame(raf.current)
    }
  }, [name])

  useEffect(() => {
    if (!ready) return
    const forward = open ?? true
    if (forward === at.current > 0) return
    const timer = setTimeout(() => void run(forward), open === undefined ? 450 : 0)
    return () => clearTimeout(timer)
  }, [ready, open, run])

  const again = async () => {
    if (onTap) return onTap()
    if (state !== "end" || !ready) return
    const { again } = HOW[name]
    if (again === "back") await run(false, 24)
    else {
      at.current = 0
      setState("start")
      if (again === "fade") await new Promise((done) => setTimeout(done, still() ? 0 : 420))
    }
    void run(true)
  }

  // Only a flourish: everything it shows is also in the words beside it.
  return (
    <div className={styles.object} data-object={name} data-state={state} aria-hidden="true" onClick={() => void again()}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/guides/${name}-start.webp`} alt="" width={1280} height={1067} fetchPriority="high" draggable={false} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {ready && <img src={`/guides/${name}-end.webp`} alt="" width={1280} height={1067} draggable={false} data-end="" />}
      <canvas ref={canvas} width={WIDE} height={TALL} />
      {children}
    </div>
  )
}
