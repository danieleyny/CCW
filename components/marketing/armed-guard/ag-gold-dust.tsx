"use client"

import { useEffect, useRef } from "react"
import styles from "./armed-guard.module.css"

type Particle = { x: number; y: number; radius: number; speed: number; phase: number; sway: number; twinkle: number; bokeh: boolean }

export function AgGoldDust() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const hero = canvas?.parentElement
    const context = canvas?.getContext("2d")
    if (!canvas || !hero || !context) return
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)")
    let width = 0, height = 0, frame = 0, tick = 0, lastDraw = 0
    let visible = false
    let particles: Particle[] = []
    const random = (min: number, max: number) => min + Math.random() * (max - min)
    // Pre-render the glow once: a blur on every particle on every frame is
    // particularly expensive on mobile GPUs.
    const glow = document.createElement("canvas")
    glow.width = 64; glow.height = 64
    const glowContext = glow.getContext("2d")
    if (glowContext) {
      const gradient = glowContext.createRadialGradient(32, 32, 0, 32, 32, 32)
      gradient.addColorStop(0, "rgba(232,205,140,1)")
      gradient.addColorStop(.18, "rgba(232,205,140,.9)")
      gradient.addColorStop(1, "rgba(232,205,140,0)")
      glowContext.fillStyle = gradient
      glowContext.fillRect(0, 0, 64, 64)
    }

    function draw(move: boolean) {
      if (!context) return
      context.clearRect(0, 0, width, height)
      if (move) tick++
      for (const particle of particles) {
        if (move) {
          particle.y -= particle.speed
          if (particle.y < -10) { particle.y = height + 10; particle.x = random(0, width) }
        }
        const x = particle.x + Math.sin(tick * .01 + particle.phase) * particle.sway * 12
        const alpha = (.35 + .65 * Math.abs(Math.sin(tick * .012 * particle.twinkle + particle.phase))) * (particle.bokeh ? .5 : 1)
        if (particle.bokeh && glowContext) {
          const size = particle.radius * 7
          context.globalAlpha = alpha
          context.drawImage(glow, x - size / 2, particle.y - size / 2, size, size)
          context.globalAlpha = 1
        } else {
          context.beginPath()
          context.arc(x, particle.y, particle.radius, 0, Math.PI * 2)
          context.fillStyle = `rgba(232, 205, 140, ${alpha})`
          context.fill()
        }
      }
    }
    function animate(now: number) {
      frame = 0
      if (!visible || document.hidden || motion.matches) return
      if (now - lastDraw >= 33) { draw(true); lastDraw = now }
      frame = requestAnimationFrame(animate)
    }
    function syncAnimation() {
      if (frame) cancelAnimationFrame(frame)
      frame = 0
      if (motion.matches) draw(false)
      else if (visible && !document.hidden) frame = requestAnimationFrame(animate)
    }
    function resize() {
      if (!canvas || !hero || !context) return
      width = hero.clientWidth; height = hero.clientHeight
      if (!width || !height) return
      const dpr = Math.min(width <= 760 ? 1 : 2, window.devicePixelRatio || 1)
      canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr)
      context.setTransform(dpr, 0, 0, dpr, 0, 0)
      particles = Array.from({ length: Math.min(520, Math.floor(width * height / 2600)) }, () => {
        const bokeh = Math.random() < .14
        return { x: random(0, width), y: random(0, height), radius: bokeh ? random(2.4, 5.5) : random(.7, 2.1), speed: random(.12, .5), phase: random(0, Math.PI * 2), sway: random(.2, .7), twinkle: random(.6, 2), bokeh }
      })
      draw(false)
    }
    const resizeObserver = new ResizeObserver(resize)
    const intersectionObserver = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; syncAnimation() })
    resizeObserver.observe(hero)
    intersectionObserver.observe(hero)
    document.addEventListener("visibilitychange", syncAnimation)
    motion.addEventListener("change", syncAnimation)
    resize()
    return () => {
      if (frame) cancelAnimationFrame(frame)
      resizeObserver.disconnect(); intersectionObserver.disconnect()
      document.removeEventListener("visibilitychange", syncAnimation)
      motion.removeEventListener("change", syncAnimation)
    }
  }, [])

  return <canvas ref={canvasRef} className={styles.goldDust} aria-hidden="true" />
}
