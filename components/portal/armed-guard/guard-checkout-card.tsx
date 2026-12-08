"use client"

import { useCallback, useEffect, useRef, useState, useTransition } from "react"
import { useFormStatus } from "react-dom"
import { LockKeyhole, Check } from "lucide-react"
import { previewGuardDiscount, restartGuardCheckout, startGuardCheckout } from "@/app/portal/armed-guard/actions"
import styles from "./guard-checkout.module.css"

const BASE = 100000
function money(cents: number, exact = false) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: exact || cents % 100 ? 2 : 0 }).format(cents / 100)
}

function PayButton({ amount, disabled }: { amount: number; disabled: boolean }) {
  const { pending } = useFormStatus()
  return <button className={styles.pay} data-morph-cta disabled={disabled || pending} type="submit"><LockKeyhole size={17} aria-hidden="true" />
    {pending ? (amount === 0 ? "Completing enrollment…" : "Opening secure checkout…") : amount === 0 ? "Complete enrollment — $0" : `Pay ${money(amount)} securely`}</button>
}

function AnimatedAmount({ amount, onSettled }: { amount: number; onSettled: () => void }) {
  const element = useRef<HTMLElement>(null)
  const previous = useRef(amount)
  useEffect(() => {
    const node = element.current
    const from = previous.current
    previous.current = amount
    if (!node || from === amount || matchMedia("(prefers-reduced-motion: reduce)").matches) return
    let frame = 0
    const start = performance.now()
    const draw = (now: number) => {
      const t = Math.min(1, (now - start) / 700)
      const current = Math.round(from + (amount - from) * (1 - (1 - t) ** 3))
      node.textContent = money(current)
      if (t < 1) frame = requestAnimationFrame(draw)
      else { node.animate([{ transform: "scale(1)", color: "#14254a" }, { transform: "scale(1.08)", color: "#13795b", offset: .4 }, { transform: "scale(1)", color: "#14254a" }], { duration: 500 }); onSettled() }
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [amount, onSettled])
  return <strong ref={element}>{money(amount)}</strong>
}

export function GuardCheckoutCard({ testMode, processing, reservedPrice, email, canceled = false }: { testMode: boolean; processing: boolean; reservedPrice: number | null; email: string; canceled?: boolean }) {
  const [expanded, setExpanded] = useState(testMode)
  const [code, setCode] = useState("")
  const [applied, setApplied] = useState<{ price: number; label: string } | null>(null)
  const [error, setError] = useState("")
  const [checkoutError, setCheckoutError] = useState("")
  const [checking, startChecking] = useTransition()
  const [restarting, startRestarting] = useTransition()
  const [settling, setSettling] = useState(false)
  const finishAmountAnimation = useCallback(() => setSettling(false), [])
  const amount = reservedPrice ?? applied?.price ?? BASE

  function changeApplied(next: { price: number; label: string } | null) {
    const nextAmount = reservedPrice ?? next?.price ?? BASE
    setSettling(nextAmount !== amount && !matchMedia("(prefers-reduced-motion: reduce)").matches)
    setApplied(next)
  }

  function applyCode(form: FormData) {
    setError("")
    setCheckoutError("")
    startChecking(async () => {
      try {
        const result = await previewGuardDiscount({}, form)
        if (result.ok && result.priceCents != null && result.label) changeApplied({ price: result.priceCents, label: result.label })
        else { changeApplied(null); setError(result.error ?? "We couldn't check that code. Please try again.") }
      } catch {
        changeApplied(null)
        setError("We couldn't check that code. Please try again.")
      }
    })
  }
  async function checkout(form: FormData) {
    setCheckoutError("")
    const result = await startGuardCheckout({}, form)
    if (result.error) {
      setCheckoutError(result.error)
      if (result.error === "That checkout or discount code isn't available. Please contact our team.") {
        changeApplied(null)
        setExpanded(true)
        setError("That code is no longer available. Please try another code or contact our team.")
      }
    }
  }

  return <div className={styles.embedded}>
    <div className={styles.signedIn}><span>{email.slice(0, 1).toUpperCase()}</span>Signed in as <strong>{email}</strong></div>
    {testMode && <div role="status" className={styles.notice}><strong>Limited test checkout</strong><br />Enter the test code you were given.</div>}
    {canceled && <div role="status" className={styles.notice}><strong>Checkout canceled</strong><br />No payment was taken. You can pay whenever you&apos;re ready.</div>}
    <h2>Pay and start your intake</h2><p className={styles.cardIntro}>Government, fingerprint and training fees are paid separately to each agency.</p>
    <div className={styles.orderBox}>
    <div className={styles.line}><span>Armed guard application preparation</span><strong>{money(BASE, true)}</strong></div>
    {amount < BASE && <div className={`${styles.line} ${styles.discount}`}><span>Discount{applied ? ` · ${applied.label}` : " · reserved"} {applied && <button type="button" onClick={() => { changeApplied(null); setCode(""); setError("") }}>Remove</button>}</span><strong>−{money(BASE - amount, true)}</strong></div>}
    <div className={styles.line}><span>Government, fingerprint and course fees</span><span className={styles.separate}>Paid separately<br />to each agency</span></div>
    </div>
    <div className={styles.total}><span>Due today</span><div>{amount < BASE && <del>{money(BASE)}</del>} <AnimatedAmount amount={amount} onSettled={finishAmountAnimation} /></div></div>
    {reservedPrice !== null && <div className={styles.hint}>
      <p>Your checkout amount is reserved from your previous attempt.{testMode ? " Re-enter your test code to continue." : ""}</p>
      {reservedPrice === BASE && <button type="button" className={styles.toggle} disabled={restarting} onClick={() => {
        setCheckoutError("")
        startRestarting(async () => {
          const result = await restartGuardCheckout()
          if (result.ok) setExpanded(true)
          else setCheckoutError(result.error ?? "We couldn't restart checkout. Please contact our team.")
        })
      }}>{restarting ? "Preparing…" : "Change or add a discount code"}</button>}
      {reservedPrice !== BASE && <p>Contact our team if this amount needs to change.</p>}
    </div>}
    {(reservedPrice === null || testMode) && <div className={styles.codeArea}>
      <button type="button" className={styles.toggle} aria-expanded={expanded} aria-controls="guard-code" onClick={() => setExpanded(!expanded)}>Have a discount code?</button>
      {expanded && <form id="guard-code" action={applyCode} className={styles.codeForm}>
        <label htmlFor="discount-preview">Discount code</label>
        <div className={styles.codeRow}><input id="discount-preview" name="discountCode" value={code} onChange={e => { setCode(e.target.value); setError("") }} readOnly={!!applied || checking} maxLength={64} autoComplete="off" placeholder="ENTER CODE" aria-invalid={!!error} aria-describedby={error ? "guard-code-error" : undefined} />
          {!applied && <button type="submit" disabled={checking || !code.trim()}>{checking ? "Checking…" : "Apply"}</button>}</div>
        {error && <p role="alert" id="guard-code-error" className={styles.error}>{error}</p>}
        {applied && <p role="status" className={styles.success}>✓ Code applied</p>}
      </form>}
    </div>}
    <form action={checkout}>
      <input type="hidden" name="discountCode" value={applied ? code : ""} />
      {checkoutError && <p role="alert" className={styles.errorBox}>{checkoutError}</p>}
      <PayButton amount={amount} disabled={processing || checking || restarting || settling || (testMode && !applied)} />
    </form>
    <p className={styles.stripe}>{amount === 0 ? "The service fee is fully covered. No card or payment is required." : <>Secure payment by <strong>Stripe</strong>. You&apos;ll confirm the amount before you pay.</>}</p>
    <ul className={styles.reassurance}>{["You'll start your intake after payment is confirmed", "Your employer can't see your information without your consent", "You submit your own application"].map(x => <li key={x}><Check size={16} aria-hidden="true" />{x}</li>)}</ul>
  </div>
}
