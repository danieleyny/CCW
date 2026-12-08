"use client"

import { useEffect, useRef } from "react"
import styles from "./stage.module.css"

type Clock = { seed: number; epoch: number }
type Particle = { x: number; y: number; radius: number; speed: number; phase: number; sway: number; twinkle: number; bokeh: boolean }
const CLOCK_KEY = "gln-ag-clock"
function clock(): Clock {
  try {
    const stored = JSON.parse(sessionStorage.getItem(CLOCK_KEY) || "null") as Clock | null
    if (stored && Number.isFinite(stored.seed) && Number.isFinite(stored.epoch) && stored.epoch <= Date.now()) return stored
    const value = { seed: Math.floor(Math.random() * 0xffffffff), epoch: Date.now() }
    sessionStorage.setItem(CLOCK_KEY, JSON.stringify(value))
    return value
  } catch { return { seed: 1979, epoch: Date.now() } }
}
function randomGenerator(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const mod = (n: number, m: number) => ((n % m) + m) % m

export function AgGoldDust() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = canvasRef.current
    const wrap = canvas?.parentElement
    const stage = wrap?.parentElement
    const context = canvas?.getContext("2d")
    if (!canvas || !wrap || !stage || !context) return
    const { seed, epoch } = clock()
    stage.style.setProperty("--beam-delay", `-${((Date.now() - epoch) % 24000) / 1000}s`)
    stage.style.setProperty("--shimmer-delay", `-${((Date.now() - epoch) % 7000) / 1000}s`)
    const motion = matchMedia("(prefers-reduced-motion: reduce)")
    let width = 0, height = 0, frame = 0, last = 0, visible = false
    let particles: Particle[] = []
    const glow = document.createElement("canvas")
    glow.width = glow.height = 64
    const gc = glow.getContext("2d")
    if (gc) {
      const gradient = gc.createRadialGradient(32, 32, 0, 32, 32, 32)
      gradient.addColorStop(0, "rgba(232,205,140,1)"); gradient.addColorStop(.18, "rgba(232,205,140,.9)"); gradient.addColorStop(1, "rgba(232,205,140,0)")
      gc.fillStyle = gradient; gc.fillRect(0, 0, 64, 64)
    }
    function draw() {
      if (!context) return
      const t = motion.matches ? 0 : (Date.now() - epoch) / 16.67
      context.clearRect(0, 0, width, height)
      for (const p of particles) {
        const x = p.x + Math.sin(t * .01 + p.phase) * p.sway * 12
        const y = mod(p.y - p.speed * t + 10, height + 20) - 10
        const alpha = (.35 + .65 * Math.abs(Math.sin(t * .012 * p.twinkle + p.phase))) * (p.bokeh ? .5 : 1)
        if (p.bokeh && gc) {
          const size = p.radius * 7; context.globalAlpha = alpha; context.drawImage(glow, x - size / 2, y - size / 2, size, size); context.globalAlpha = 1
        } else {
          context.beginPath(); context.arc(x, y, p.radius, 0, Math.PI * 2); context.fillStyle = `rgba(232,205,140,${alpha})`; context.fill()
        }
      }
    }
    function animate(now: number) {
      frame = 0
      if (!visible || document.hidden || motion.matches) return
      if (now - last >= 33) { draw(); last = now }
      frame = requestAnimationFrame(animate)
    }
    function sync() {
      if (frame) cancelAnimationFrame(frame)
      frame = 0
      if (motion.matches) draw()
      else if (visible && !document.hidden) frame = requestAnimationFrame(animate)
    }
    function resize() {
      if (!canvas || !context) return
      width = canvas.clientWidth; height = canvas.clientHeight
      if (!width || !height) return
      const dpr = Math.min(2, devicePixelRatio || 1)
      canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr); context.setTransform(dpr, 0, 0, dpr, 0, 0)
      const random = randomGenerator(seed)
      const range = (min: number, max: number) => min + random() * (max - min)
      particles = Array.from({ length: Math.min(520, Math.floor(width * height / 2600)) }, () => {
        const bokeh = random() < .14
        return { x: range(0, width), y: range(0, height), radius: bokeh ? range(2.4, 5.5) : range(.7, 2.1), speed: range(.12, .5), phase: range(0, Math.PI * 2), sway: range(.2, .7), twinkle: range(.6, 2), bokeh }
      })
      draw()
    }
    const ro = new ResizeObserver(resize)
    const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync() })
    ro.observe(canvas); io.observe(stage)
    document.addEventListener("visibilitychange", sync); motion.addEventListener("change", sync); resize()
    return () => { if (frame) cancelAnimationFrame(frame); ro.disconnect(); io.disconnect(); document.removeEventListener("visibilitychange", sync); motion.removeEventListener("change", sync) }
  }, [])
  return <div className={styles.fxWrap} aria-hidden="true"><canvas ref={canvasRef} className={styles.dust} /></div>
}
