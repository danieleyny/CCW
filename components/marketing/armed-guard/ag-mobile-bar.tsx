"use client"
import { useEffect, useState } from "react"
import styles from "./armed-guard.module.css"

export function AgMobileBar() {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const signup = document.getElementById("signup")
    if (!signup) return
    const observer = new IntersectionObserver(([entry]) => setVisible(!entry.isIntersecting), { threshold: 0 })
    observer.observe(signup)
    return () => observer.disconnect()
  }, [])
  if (!visible) return null
  function goToSignup() {
    document.getElementById("signup")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" })
    document.getElementById("guard-return-email")?.focus({ preventScroll: true })
  }
  return <div className={styles.mobileBar}><div><span>Service fee</span><strong>$1,000</strong></div><button type="button" onClick={goToSignup}>Create account <span aria-hidden="true">→</span></button></div>
}
