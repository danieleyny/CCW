"use client"

import Link from "next/link"
import { useActionState, type ReactNode } from "react"
import { startCheckout, type EnrollResult } from "@/app/portal/enroll/actions"
import { trackEvent } from "@/lib/analytics"
import { Vault } from "./Vault"
import styles from "./vault.module.css"

export interface Offer {
  key: string
  name: string
  priceLabel: string
  priceCents: number
}

/** The payment page. Paying turns the key; Stripe takes over from there. */
export function Checkout({ name, license, offer, stripeOn, notice, code, children }: {
  name: string
  license: string | null
  offer: Offer
  stripeOn: boolean
  notice: ReactNode
  code: ReactNode
  children: ReactNode
}) {
  const [result, pay, paying] = useActionState<EnrollResult, FormData>(startCheckout, {})
  const quote = offer.priceCents <= 0
  const label = quote ? "Ask for a quote" : stripeOn ? `Pay ${offer.priceLabel} and open it` : "Request my invoice"

  return (
    <Vault name={name} state={paying ? "turning" : "shut"}>
      <h1>Your file is ready to open.</h1>
      <div className={styles.card}>
        {notice}
        <div className={styles.offer}>
          <div>
            <h2>{offer.name}</h2>
            {license ? (
              <p>
                {license} <Link href="/portal/license-path">Change</Link>
              </p>
            ) : null}
          </div>
          <strong>{offer.priceLabel}</strong>
        </div>
        {result.requested ? (
          <p className={styles.sent} role="status">
            Request received. We’ll email your {quote ? "quote" : "invoice"} within one business day.
          </p>
        ) : (
          <form
            action={pay}
            onSubmit={() => trackEvent("begin_checkout", { package_key: offer.key, payment_mode: "full", transport_type: "beacon" })}
          >
            <input type="hidden" name="packageKey" value={offer.key} />
            <input type="hidden" name="mode" value="full" />
            <button type="submit" className={styles.pay} disabled={paying} aria-busy={paying}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="5" y="11" width="14" height="9.5" rx="2.2" />
                <path d="M8 11V8a4 4 0 0 1 8 0v3" />
              </svg>
              {paying ? (stripeOn && !quote ? "Opening secure checkout…" : "Sending…") : label}
            </button>
          </form>
        )}
        {result.error ? (
          <p className={styles.error} role="alert">
            {result.error}
          </p>
        ) : null}
        {quote || result.requested ? null : (
          <p className={styles.small}>{stripeOn ? "Paid once. Secure checkout by Stripe." : "Paid once. We’ll email your invoice within one business day."}</p>
        )}
        {result.requested ? null : <div className={styles.code}>{code}</div>}
      </div>
      {children}
    </Vault>
  )
}
