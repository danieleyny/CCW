"use client"

import Link from "next/link"
import { useEffect, useState, type ReactNode } from "react"
import { paymentLanded } from "@/app/portal/enroll/actions"
import { Vault } from "./Vault"
import styles from "./vault.module.css"

/**
 * After paying. The door opens when our own records show the payment, which can be
 * a few seconds after Stripe takes it. Until then we say it arrived, and never
 * show a button to pay again.
 */
export function Opened({ name, recorded, children }: { name: string; recorded: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    let tries = 0
    let timer = setTimeout(async function check() {
      if (recorded || (await paymentLanded().catch(() => false))) return setOpen(true)
      if (++tries === 8) setSlow(true)
      timer = setTimeout(check, tries < 8 ? 2000 : 6000)
    }, 1100)
    return () => clearTimeout(timer)
  }, [recorded])

  const first = name.split(" ")[0]
  return (
    <Vault name={name} state={open ? "open" : "ready"}>
      <div role="status">
        <h1 key={String(open)}>{open ? "It’s open. Come on in." : "Payment received."}</h1>
      </div>
      <div className={styles.card}>
        {open ? (
          <>
            <p className={styles.thanks}>Thank you, {first}. Your file is open and our team can start on it.</p>
            {/* A full load, so the portal's menu replaces this page's plain header. */}
            <a className={styles.pay} href="/portal">
              Go to my file
            </a>
          </>
        ) : (
          <p className={styles.thanks}>
            {slow
              ? "Opening your file is taking longer than usual. Your payment went through, so please don’t pay again. "
              : "Thank you. We’re opening your file now."}
            {slow ? <Link href="/contact">Contact us</Link> : null}
          </p>
        )}
      </div>
      {children}
    </Vault>
  )
}
