"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import styles from "./desk.module.css"

/** Pictures are laid out on a square this many pixels wide, then scaled to fit. */
export const STAGE = 1000

/** One of the two pictures: the square everything in it is placed on. */
export function Stage({ name, on, children, onReady }: { name: string; on: boolean; children: ReactNode; onReady?: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const square = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const fit = () => {
      square.current!.style.transform = `scale(${box.current!.clientWidth / STAGE})`
    }
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(box.current!)
    return () => watch.disconnect()
  }, [])

  // Show the whole picture at once, not layer by layer.
  useEffect(() => {
    let gone = false
    const images = [...box.current!.querySelectorAll<HTMLImageElement>("img:not([data-extra])")]
    Promise.allSettled(images.map((image) => image.decode())).then(() => {
      if (gone) return
      setReady(true)
      onReady?.()
    })
    return () => {
      gone = true
    }
    // Only once, when the picture first appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div ref={box} className={styles.stage} data-stage={name} data-on={on ? "" : undefined} data-ready={ready ? "" : undefined} aria-hidden="true">
      <div ref={square} className={styles.square}>
        {children}
      </div>
    </div>
  )
}

/** A picture layer, placed by its box in thousandths of the stage. */
export function Layer({ src, box, className, extra }: { src: string; box?: readonly number[]; className?: string; extra?: boolean }) {
  const [left, top, width, height] = box ?? [0, 0, STAGE, STAGE]
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`/desk/${src}.webp`} alt="" draggable={false} data-extra={extra ? "" : undefined} className={className} style={{ left, top, width, height }} />
  )
}

export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches
