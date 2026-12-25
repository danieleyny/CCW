"use client"

import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react"
import { SLOTS } from "./slots"
import styles from "./case.module.css"

export type CaseHandle = {
  /** Sends a document from where someone tapped to its slot, or back again. */
  move: (slot: string, from: DOMRect, into: boolean) => void
}

const FRAMES = 16
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches

/** The fitted case. Every document has its own slot; when all are in, the lid closes. */
export function Case({ ref, have, all, saved }: { ref: Ref<CaseHandle>; have: string[]; all: string[]; saved: boolean }) {
  const picture = useRef<HTMLDivElement>(null)
  const air = useRef<HTMLDivElement>(null)
  const film = useRef<HTMLCanvasElement>(null)
  const reel = useRef<HTMLImageElement>(null)
  /** Documents on their way in. Their slot stays empty until they land. */
  const [flying, setFlying] = useState<string[]>([])
  const [landed, setLanded] = useState("")
  const [lid, setLid] = useState<"open" | "moving" | "shut">("open")
  const full = all.length > 0 && have.length === all.length

  const move = useCallback((slot: string, from: DOMRect, into: boolean) => {
    const place = SLOTS[slot]
    if (!place || still()) return
    const frame = picture.current!.getBoundingClientRect()
    const [left, top, width, height] = place.box.map((share) => (share / 100) * frame.width)
    const target = { x: frame.left + left + width / 2, y: frame.top + top + height / 2 }
    const start = { x: from.left + from.width / 2, y: from.top + from.height / 2 }
    const paper = document.createElement("img")
    paper.src = `/case/doc-${slot}.webp`
    paper.alt = ""
    paper.className = styles.flying
    paper.style.width = `${width}px`
    air.current!.append(paper)
    // The slots are seen at an angle, so a paper flattens as it settles into one.
    const flat = Math.min(1, height / ((paper.naturalHeight / paper.naturalWidth || 1) * width))
    const at = (x: number, y: number, scale: number, turn: number, squash = 1) => `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${turn}deg) scale(${scale}, ${scale * squash})`
    const lean = start.x < target.x ? -9 : 9
    const high = Math.max(frame.top + frame.height * 0.3, 96)
    const path = [
      { transform: at(start.x, start.y, 0.35, 0), opacity: 0, easing: "cubic-bezier(.2,.7,.4,1)" },
      { transform: at(start.x + (target.x - start.x) * 0.35, start.y + (high - start.y) * 0.7, 1.9, lean), opacity: 1, offset: 0.4, easing: "cubic-bezier(.4,0,.6,1)" },
      { transform: at(target.x, target.y - height * 0.9, 1.45, lean * 0.4, (1 + flat) / 2), opacity: 1, offset: 0.76, easing: "cubic-bezier(.5,0,.9,.5)" },
      { transform: at(target.x, target.y, 1, 0, flat), opacity: 1 },
    ]
    if (into) setFlying((now) => [...now, slot])
    const flight = paper.animate(path, { duration: into ? 760 : 460, direction: into ? "normal" : "reverse", fill: "both" })
    const done = () => {
      paper.remove()
      if (!into) return
      setFlying((now) => now.filter((other) => other !== slot))
      setLanded(slot)
    }
    flight.onfinish = done
    flight.oncancel = done
  }, [])
  useImperativeHandle(ref, () => ({ move }), [move])

  // The film of the lid is only fetched once it is likely to be needed.
  const nearly = all.length > 0 && have.length >= all.length * 0.6

  const first = useRef(true)
  const closed = useRef(false)
  useEffect(() => {
    const wait = full && flying.length > 0
    if (!saved || wait || full === closed.current) {
      if (saved) first.current = false
      return
    }
    closed.current = full
    let raf = 0
    const cut = still() || first.current
    first.current = false
    const settle = () => setLid(full ? "shut" : "open")
    const timer = setTimeout(
      () => {
        const ctx = film.current?.getContext("2d")
        const frames = reel.current
        if (cut || !ctx || !frames?.naturalWidth) return settle()
        const began = performance.now()
        const draw = (now: number) => {
          const step = Math.max(0, Math.floor((now - began) / 46))
          if (step >= FRAMES) return settle()
          const frame = full ? step : FRAMES - 1 - step
          ctx.drawImage(frames, (frame % 4) * 640, Math.floor(frame / 4) * 640, 640, 640, 0, 0, 640, 640)
          setLid("moving")
          raf = requestAnimationFrame(draw)
        }
        draw(began)
      },
      cut || !full ? 0 : 420
    )
    return () => {
      clearTimeout(timer)
      cancelAnimationFrame(raf)
    }
  }, [full, flying.length, saved])

  return (
    <>
      <div ref={picture} className={styles.picture} data-lid={lid} aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/case/empty.webp" alt="" fetchPriority="high" />
        {all.map((slot) => {
          const { box, clip } = SLOTS[slot]
          const [left, top, width, height] = box
          return (
            <i
              key={slot}
              data-slot={slot}
              data-in={have.includes(slot) && !flying.includes(slot) ? "" : undefined}
              data-landed={landed === slot ? "" : undefined}
              style={{
                left: `${left}%`,
                top: `${top}%`,
                width: `${width}%`,
                height: `${height}%`,
                clipPath: `polygon(${clip})`,
                backgroundSize: `${10000 / width}% ${10000 / height}%`,
                backgroundPosition: `${(left / (100 - width)) * 100}% ${(top / (100 - height)) * 100}%`,
              }}
            />
          )
        })}
        <canvas ref={film} width={640} height={640} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {nearly && <img ref={reel} src="/case/lid.webp" alt="" hidden />}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {nearly && <img src="/case/shut.webp" alt="" className={styles.shut} />}
      </div>
      <div ref={air} className={styles.air} aria-hidden="true" />
    </>
  )
}
