"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import type { ExternalCostEstimates } from "@/config/brand"
import type { Fees } from "@/lib/fees"
import type { ServicePackage } from "@/lib/packages"
import styles from "./guide.module.css"

const usd = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`
const range = (low: number, high: number) => (low === high ? usd(low) : `${usd(low)} to ${usd(high)}`)
const round50 = (cents: number) => Math.round(cents / 5000) * 5000

/** Counts from the last total to the new one, like a register would. */
function Total({ low, high }: { low: number; high: number }) {
  const [shown, setShown] = useState({ low, high })
  const from = useRef({ low, high })
  useEffect(() => {
    const start = from.current
    from.current = { low, high }
    const quiet = matchMedia("(prefers-reduced-motion: reduce)").matches
    const began = performance.now()
    let raf = requestAnimationFrame(function step(now) {
      const t = quiet ? 1 : Math.min(1, (now - began) / 520)
      const ease = 1 - (1 - t) ** 3
      const at = (a: number, b: number) => round50(a + (b - a) * ease)
      setShown({ low: at(start.low, low), high: at(start.high, high) })
      if (t < 1) raf = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(raf)
  }, [low, high])
  return (
    <p className={styles.total}>
      <span aria-hidden="true">{range(shown.low, shown.high)}</span>
      <span className={styles.only} role="status">
        Your total: {range(low, high)}
      </span>
    </p>
  )
}

/**
 * Adds up someone's own total. It introduces no numbers of its own: our plans and
 * the government fees come from the database, and the ranges from the brand config.
 */
export function CostTotal({ packages, fees, estimates }: { packages: ServicePackage[]; fees: Fees; estimates: ExternalCostEstimates }) {
  const [plan, setPlan] = useState((packages.find((option) => option.featured) ?? packages[0])?.key ?? "")
  const [course, setCourse] = useState(true)
  const picked = packages.find((option) => option.key === plan)
  const ours = picked?.priceCents ?? 0
  const { training, notary } = estimates
  const city = fees.applicationCents + fees.fingerprintCents
  const low = round50(ours + (course ? training.lowCents : 0) + city + notary.lowCents)
  const high = round50(ours + (course ? training.highCents : 0) + city + notary.highCents)

  const rows = [
    ...(picked ? [{ label: picked.name, note: "Our fee, the only part paid to us", amount: usd(ours) }] : []),
    ...(course ? [{ label: training.label, note: training.note, amount: range(training.lowCents, training.highCents) }] : []),
    { label: "NYPD application fee", note: "Paid to the NYPD, not refundable", amount: fees.applicationFee },
    { label: "Fingerprints", note: "Paid to New York State", amount: fees.fingerprintFee },
    { label: notary.label, note: "References and affidavits", amount: range(notary.lowCents, notary.highCents) },
  ]

  return (
    <div className={styles.adder}>
      <div>
        <fieldset>
          <legend>Do you want our help?</legend>
          {packages.map((option) => (
            <button key={option.key} type="button" aria-pressed={plan === option.key} onClick={() => setPlan(option.key)}>
              {option.name} <small>{option.priceLabel}</small>
            </button>
          ))}
          <button type="button" aria-pressed={!picked} onClick={() => setPlan("")}>
            I’ll do it myself
          </button>
        </fieldset>
        <fieldset>
          <legend>Have you taken the 18-hour course?</legend>
          <button type="button" aria-pressed={course} onClick={() => setCourse(true)}>
            Not yet
          </button>
          <button type="button" aria-pressed={!course} onClick={() => setCourse(false)}>
            Yes, already done
          </button>
        </fieldset>
      </div>
      <div className={styles.bill}>
        <p>Your total</p>
        <Total low={low} high={high} />
        <dl>
          {rows.map(({ label, note, amount }) => (
            <div key={label}>
              <dt>
                {label}
                <small>{note}</small>
              </dt>
              <dd>{amount}</dd>
            </div>
          ))}
        </dl>
        <p className={styles.small}>
          {estimates.sourceNote} <Link href="/pricing">See what our fee covers</Link>
        </p>
      </div>
    </div>
  )
}
