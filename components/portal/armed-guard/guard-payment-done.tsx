"use client"

import { useEffect, useRef } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import styles from "./guard-payment-state.module.css"

export function GuardPaymentDone({ waived, amount, email }: { waived: boolean; amount: number; email: string }) {
  const router = useRouter()
  const burst = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let pendingAt = 0
    try { pendingAt = Number(sessionStorage.getItem("gln-ag-pending")); sessionStorage.removeItem("gln-ag-pending") } catch { /* storage may be disabled */ }
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
    let frame = 0
    const canvas = burst.current
    const ctx = canvas?.getContext("2d")
    if (canvas && ctx && pendingAt > 0 && Date.now() - pendingAt < 120000) {
      const dpr = Math.min(devicePixelRatio || 1, 2)
      const width = canvas.clientWidth, height = canvas.clientHeight
      canvas.width = width * dpr; canvas.height = height * dpr; ctx.scale(dpr, dpr)
      const particles = Array.from({ length: 140 }, () => {
        const angle = Math.random() * Math.PI * 2, speed = 2 + Math.random() * 7
        return { x: width / 2, y: 8, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 4, life: 1, r: 1 + Math.random() * 2.2 }
      })
      const draw = () => {
        ctx.clearRect(0, 0, width, height)
        for (const p of particles) {
          p.x += p.vx; p.y += p.vy; p.vy += .06; p.vx *= .985; p.life -= .012
          if (p.life <= 0) continue
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fillStyle = `rgba(211,179,107,${p.life})`; ctx.fill()
        }
        if (particles.some(p => p.life > 0)) frame = requestAnimationFrame(draw)
      }
      frame = requestAnimationFrame(draw)
    }
    const timer = window.setTimeout(() => router.push("/portal/intake"), 4000)
    return () => { window.clearTimeout(timer); if (frame) cancelAnimationFrame(frame) }
  }, [router])
  const total = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount / 100)
  return <div className={styles.state} role="status">
    <canvas className={styles.burst} ref={burst} aria-hidden="true" />
    <div className={styles.medallion} aria-hidden="true">✓</div>
    <h2>{waived ? "You're enrolled" : "Payment received"}</h2>
    <p>{waived ? "Your code covered the service fee. Your intake is ready." : "Your payment is confirmed. Your intake is ready."}</p>
    <div className={styles.receipt}><strong>{waived ? "Code · $0" : `Paid · ${total}`}</strong><span>{email}</span></div>
    <Link href="/portal/intake" className={`${styles.button} ${styles.continue}`} data-morph-cta>Start your intake →</Link>
    <p className={styles.small}>Your details, address history and employer · you can save and come back</p>
  </div>
}
