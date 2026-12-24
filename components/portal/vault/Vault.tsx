"use client"

import { useEffect, useRef, type ReactNode } from "react"
import { Motes } from "./motes"
import { corners, quad, SPRITES, type Sprite } from "./film"
import styles from "./vault.module.css"

/** shut: waiting to be paid. turning: on the way to checkout. ready: paid, key turned. open: come in. */
export type VaultState = "shut" | "turning" | "ready" | "open"

/** Longest line sets the size, so any name fits the plate. */
function plate(name: string) {
  const words = name.trim().split(/\s+/)
  let lines = [words.join(" ")]
  if (lines[0].length > 15 && words.length > 1) lines = [words.slice(0, -1).join(" "), words.at(-1)!]
  const longest = Math.max(...lines.map((line) => line.length))
  return { lines, size: Math.min(lines.length > 1 ? 0.024 : 0.032, 0.37 / longest) }
}

/**
 * A wall of deposit boxes with one that carries the client's name. The wall is a
 * picture; the key and the door are short films played over it. With less motion
 * asked for, or before the films load, the pictures simply change.
 */
export function Vault({ name, state, children }: { name: string; state: VaultState; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  const key = useRef<HTMLCanvasElement>(null)
  const door = useRef<HTMLCanvasElement>(null)
  const label = useRef<HTMLSpanElement>(null)
  const dust = useRef<HTMLCanvasElement>(null)
  const motes = useRef<Motes | null>(null)
  const keyAt = useRef(-1)
  const { lines, size } = plate(name)

  // Fetch the films once the page has settled, so they never slow down the picture.
  useEffect(() => {
    const timer = setTimeout(() => Object.values(SPRITES).forEach((sprite) => void load(sprite)), 600)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const engine = new Motes(dust.current!, root.current!)
    motes.current = engine
    return () => {
      engine.stop()
      motes.current = null
    }
  }, [])

  useEffect(() => {
    let stopped = false
    let frame = 0
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches
    const run = (from: number, to: number, fps: number, draw: (at: number) => void) =>
      new Promise<void>((done) => {
        if (still || from === to) {
          draw(to)
          return done()
        }
        const begun = performance.now()
        const step = (now: number) => {
          if (stopped) return
          const gone = Math.min(Math.abs(to - from), Math.floor(((now - begun) / 1000) * fps))
          draw(from + Math.sign(to - from) * gone)
          if (gone >= Math.abs(to - from)) return done()
          frame = requestAnimationFrame(step)
        }
        frame = requestAnimationFrame(step)
      })

    const showKey = async (to: number) => {
      const film = await load(SPRITES.key)
      if (stopped) return
      const from = keyAt.current < 0 ? 0 : keyAt.current
      if (to >= 0 || keyAt.current >= 0) key.current!.dataset.on = ""
      await run(from, Math.max(0, to), 26, (at) => {
        keyAt.current = at
        paint(key.current!, film, SPRITES.key, at)
      })
      if (!stopped && to < 0) {
        keyAt.current = -1
        delete key.current!.dataset.on
      }
    }
    const showDoor = async (to: number) => {
      const film = await load(SPRITES.door)
      if (stopped) return
      const wall = root.current!.querySelector<HTMLElement>("[data-wall]")!
      await run(0, to, 17, (at) => {
        paint(door.current!, film, SPRITES.door, at)
        door.current!.dataset.on = ""
        // The name rides on the door until the key and the edge hide it.
        label.current!.style.transform = quad(corners[at], wall.offsetWidth, wall.offsetHeight)
        label.current!.style.opacity = String(Math.max(0, Math.min(1, 1 - (at - 5) / 4)))
        if (at === 4) motes.current?.burst()
      })
    }

    const last = SPRITES.key.frames - 1
    if (state === "shut" && keyAt.current >= 0) void showKey(-1)
    if (state === "turning") void showKey(last)
    if (state === "ready") void showDoor(0)
    if (state === "open") void showDoor(SPRITES.door.frames - 1)
    return () => {
      stopped = true
      cancelAnimationFrame(frame)
    }
  }, [state])

  return (
    <div ref={root} className={styles.vault} data-vault={state}>
      <div className={styles.stage} aria-hidden="true">
        <div className={styles.camera}>
          <div className={styles.wall} data-wall="">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/portal/vault/wall.webp" alt="" width={1600} height={1778} fetchPriority="high" />
            <span className={styles.keyhole} />
            <canvas ref={key} className={styles.key} width={SPRITES.key.width} height={SPRITES.key.height} />
            <canvas ref={door} className={styles.door} width={SPRITES.door.width} height={SPRITES.door.height} />
            {/* Above both films, or their soft edges would fade the name. */}
            <span ref={label} className={styles.name} style={{ fontSize: `calc(var(--w) * ${size.toFixed(4)})` }}>
              {lines.map((line) => (
                <span key={line}>{line}</span>
              ))}
            </span>
            <span className={styles.glow} />
          </div>
        </div>
        <span className={styles.shade} />
        <span className={styles.sweep} />
        <canvas ref={dust} className={styles.dust} />
      </div>
      <div className={styles.content}>{children}</div>
    </div>
  )
}

const films = new Map<string, Promise<HTMLImageElement>>()
function load({ src }: Sprite) {
  let film = films.get(src)
  if (!film) {
    film = new Promise((done, fail) => {
      const img = new Image()
      img.onload = () => img.decode().then(() => done(img), () => done(img))
      img.onerror = () => {
        films.delete(src)
        fail(new Error(`Could not load ${src}`))
      }
      img.src = src
    })
    // The page works without the films; the pictures and words carry it.
    film.catch(() => {})
    films.set(src, film)
  }
  return film
}

function paint(canvas: HTMLCanvasElement, film: HTMLImageElement, { width, height, columns }: Sprite, at: number) {
  canvas.getContext("2d")!.drawImage(film, (at % columns) * width, Math.floor(at / columns) * height, width, height, 0, 0, width, height)
}
