"use client"

import { Herr_Von_Muellerhoff } from "next/font/google"
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type PointerEvent, type Ref } from "react"
import styles from "./desk.module.css"

const script = Herr_Von_Muellerhoff({ weight: "400", subsets: ["latin", "latin-ext"], display: "swap", preload: false })

/** Twice the size of the older signature pads, in the same shape, so it stays crisp when stamped on a document. */
const WIDE = 1040
const HIGH = 300
/** Same ink as every other signature we stamp. */
const INK = "#0E1015"

export interface SignatureHandle {
  /** The signature as a PNG in base64, or null while the line is empty. */
  read: () => string | null
}

/** Sign by drawing on the line, or by having the typed name written in script. */
export function SignatureLine({ ref, name, onPen }: { ref: Ref<SignatureHandle>; name: string; onPen: (x: number, y: number, down: boolean) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const last = useRef<{ x: number; y: number } | null>(null)
  const ink = useRef(0)
  const [typing, setTyping] = useState(false)
  const [empty, setEmpty] = useState(true)

  const clear = useCallback(() => {
    canvas.current!.getContext("2d")!.clearRect(0, 0, WIDE, HIGH)
    ink.current = 0
    setEmpty(true)
  }, [])

  useImperativeHandle(ref, () => ({ read: () => (ink.current > 60 ? canvas.current!.toDataURL("image/png").split(",")[1] : null) }))

  useEffect(() => {
    if (!typing) return
    let stale = false
    const text = name.trim()
    // Only the script itself: waiting for its stand-in too would fail wherever that one is missing.
    const family = script.style.fontFamily.split(",")[0]
    const write = () => {
      if (stale || !canvas.current) return
      const g = canvas.current.getContext("2d")!
      g.clearRect(0, 0, WIDE, HIGH)
      let size = 190
      do g.font = `${(size -= 6)}px ${family}, Georgia, serif`
      while (g.measureText(text).width > WIDE - 120 && size > 40)
      g.fillStyle = INK
      g.textBaseline = "alphabetic"
      g.fillText(text, 50, 215)
      ink.current = text.length > 1 ? Infinity : 0
      setEmpty(!text)
    }
    document.fonts.load(`100px ${family}`, text || "a").then(write, write)
    return () => {
      stale = true
    }
  }, [typing, name])

  const point = (event: { clientX: number; clientY: number }) => {
    const box = canvas.current!.getBoundingClientRect()
    return { x: ((event.clientX - box.left) / box.width) * WIDE, y: ((event.clientY - box.top) / box.height) * HIGH }
  }
  const down = (event: PointerEvent<HTMLCanvasElement>) => {
    if (typing) return
    event.currentTarget.setPointerCapture(event.pointerId)
    last.current = point(event)
    onPen(event.clientX, event.clientY, true)
  }
  const move = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!last.current) return
    const g = canvas.current!.getContext("2d")!
    g.lineWidth = 5
    g.lineCap = g.lineJoin = "round"
    g.strokeStyle = INK
    const steps = event.nativeEvent.getCoalescedEvents?.() ?? []
    for (const step of steps.length ? steps : [event.nativeEvent]) {
      const to = point(step)
      g.beginPath()
      g.moveTo(last.current.x, last.current.y)
      g.lineTo(to.x, to.y)
      g.stroke()
      ink.current += Math.hypot(to.x - last.current.x, to.y - last.current.y)
      last.current = to
    }
    if (empty) setEmpty(false)
    onPen(event.clientX, event.clientY, true)
  }
  const up = (event: PointerEvent) => {
    if (!last.current) return
    last.current = null
    onPen(event.clientX, event.clientY, false)
  }
  const choose = (type: boolean) => {
    if (type === typing) return
    clear()
    setTyping(type)
  }

  return (
    <div className={styles.signature}>
      <div className={styles.how} role="group" aria-label="How to sign">
        <button type="button" aria-pressed={!typing} onClick={() => choose(false)}>
          Draw it
        </button>
        <button type="button" aria-pressed={typing} onClick={() => choose(true)}>
          Type it
        </button>
        {!typing && !empty ? (
          <button type="button" className={styles.plain} onClick={clear}>
            Clear
          </button>
        ) : null}
      </div>
      <div className={styles.line}>
        <canvas
          ref={canvas}
          width={WIDE}
          height={HIGH}
          role="img"
          aria-label={empty ? "Signature line, empty" : "Your signature"}
          data-typing={typing ? "" : undefined}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        />
        {empty ? <span aria-hidden="true">{typing ? "Enter your name below" : "Sign here with your finger or mouse"}</span> : null}
      </div>
    </div>
  )
}
