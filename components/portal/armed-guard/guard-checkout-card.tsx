"use client"

import { useState, useTransition } from "react"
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
  return <button className={styles.pay} disabled={disabled || pending} type="submit"><LockKeyhole size={17} aria-hidden="true" />
    {pending ? (amount === 0 ? "Completing enrollment…" : "Opening secure checkout…") : amount === 0 ? "Complete enrollment — $0" : `Pay ${money(amount)} securely`}</button>
}

export function GuardCheckoutCard({ testMode, processing, reservedPrice }: { testMode: boolean; processing: boolean; reservedPrice: number | null }) {
  const [expanded, setExpanded] = useState(testMode)
  const [code, setCode] = useState("")
  const [applied, setApplied] = useState<{ price: number; label: string } | null>(null)
  const [error, setError] = useState("")
  const [checkoutError, setCheckoutError] = useState("")
  const [checking, startChecking] = useTransition()
  const [restarting, startRestarting] = useTransition()
  const amount = reservedPrice ?? applied?.price ?? BASE

  function applyCode(form: FormData) {
    setError("")
    setCheckoutError("")
    startChecking(async () => {
      try {
        const result = await previewGuardDiscount({}, form)
        if (result.ok && result.priceCents != null && result.label) setApplied({ price: result.priceCents, label: result.label })
        else { setApplied(null); setError(result.error ?? "We couldn't check that code. Please try again.") }
      } catch {
        setApplied(null)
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
        setApplied(null)
        setExpanded(true)
        setError("That code is no longer available. Please try another code or contact our team.")
      }
    }
  }

  return <div className={styles.grid}>
    <div className={styles.card}>
    <h2>Your order</h2><p className={styles.cardIntro}>One payment. Government and training fees are paid separately to each agency.</p>
    <div className={styles.line}><span>Armed guard application preparation</span><strong>{money(BASE, true)}</strong></div>
    <div className={styles.line}><span>Government, fingerprint and course fees</span><span className={styles.separate}>Paid separately<br />to each agency</span></div>
    {amount < BASE && <div className={`${styles.line} ${styles.discount}`}><span>Discount{applied ? ` · ${applied.label}` : " · reserved"} {applied && <button type="button" onClick={() => { setApplied(null); setCode(""); setError("") }}>Remove</button>}</span><strong>−{money(BASE - amount, true)}</strong></div>}
    <div className={styles.total}><span>Due today</span><div>{amount < BASE && <del>{money(BASE)}</del>} <strong>{money(amount)}</strong></div></div>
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
      <PayButton amount={amount} disabled={processing || checking || restarting || (testMode && !applied)} />
    </form>
    <p className={styles.stripe}>{amount === 0 ? "The service fee is fully covered. No card or payment is required." : <>Secure payment by <strong>Stripe</strong>. You&apos;ll confirm the amount before you pay.</>}</p>
    <ul className={styles.reassurance}>{["You'll start your intake after payment is confirmed", "Your employer can't see your information without your consent", "You submit your own application"].map(x => <li key={x}><Check size={16} aria-hidden="true" />{x}</li>)}</ul>
    </div>
    <div className={styles.next}><GuardPaymentSteps amount={amount} /></div>
  </div>
}

export function GuardPaymentSteps({ amount = BASE }: { amount?: number }) {
  const steps = [
    ["✓", "DONE", "Account created", "You're signed in."],
    ["2", "NOW", "Service fee", amount === 0 ? "$0 — covered by your discount code." : `${money(amount)}, one time, through Stripe.`],
    ["3", "NEXT", "Start your intake", "Your details, address history and employer."],
    ["4", "THEN", "Our team reviews", "We review employer paperwork and the appropriate application category."],
    ["5", "THEN", "Your checklist opens", "Documents for your path, organized in order."],
  ]
  return <div><p className={styles.eyebrow}>What happens next</p><ol className={styles.timeline}>{steps.map(([number, tag, title, text], index) => <li key={title}>
    <span className={`${styles.tile} ${index === 0 ? styles.done : index === 1 ? styles.current : ""}`}>{number}</span>
    <div><small>{tag}</small><strong>{title}</strong><p>{text}</p></div></li>)}</ol>
    <p className={styles.disclaimer}>Gun License NYC is a private document-preparation and case-management service, not a law firm or government agency. You submit your own application; licensing authorities make all decisions.</p></div>
}
