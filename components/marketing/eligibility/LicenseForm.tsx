"use client"

import Link from "next/link"
import { useActionState, useEffect, useRef, useState } from "react"
import { ArrowRight } from "lucide-react"
import { captureLead, type LeadState } from "@/app/(marketing)/actions"
import { SIGNUP_PREFILL_KEY } from "@/components/marketing/lead-form"
import { HoneypotField } from "@/components/shared/honeypot-field"
import { trackEvent } from "@/lib/analytics"
import { hasPhoneDigits, PHONE_MESSAGE } from "@/lib/eligibility/phone"
import styles from "./eligibility.module.css"

export type Name = { first: string; last: string }

/** Contact details after the eligibility check. The name is held by the page, which writes it on the license. */
export function LicenseForm({
  name,
  onName,
  onWriting,
  hidden,
  submitLabel,
  accountHref,
  onSuccess,
}: {
  name: Name
  onName: (name: Name) => void
  onWriting: (field: keyof Name | null) => void
  hidden: Record<string, string>
  submitLabel: string
  accountHref: string
  onSuccess: () => void
}) {
  const [state, action, pending] = useActionState<LeadState, FormData>(captureLead, {})
  const [email, setEmail] = useState("")
  const [phone, setPhone] = useState("")
  const phoneInput = useRef<HTMLInputElement>(null)
  const announced = useRef(false)
  const fullName = `${name.first.trim()} ${name.last.trim()}`.trim()

  // The browser's own message, so a short number is caught before it is sent.
  useEffect(() => {
    phoneInput.current?.setCustomValidity(!phone || hasPhoneDigits(phone) ? "" : PHONE_MESSAGE)
  }, [phone])

  useEffect(() => {
    if (!state.ok || announced.current) return
    announced.current = true
    trackEvent("contact_submitted", { source: "eligibility_quiz" })
    trackEvent("generate_lead", { source: "eligibility_quiz" })
    try {
      // Sign-up starts with these filled in, and nothing personal goes in the address.
      sessionStorage.setItem(SIGNUP_PREFILL_KEY, JSON.stringify({ name: fullName, email }))
    } catch {
      // Storage is blocked; sign-up starts blank.
    }
    onSuccess()
  }, [state.ok, fullName, email, onSuccess])

  if (state.ok) {
    return (
      <div className={styles.sent} data-lead-form="success" role="status">
        <h3>You’re all set{name.first ? `, ${name.first.trim()}` : ""}.</h3>
        <p>We’ve saved your answers. Create your free account to start now, or we’ll reach out within one business day.</p>
        <Link href={accountHref} className={styles.go}>
          Create your account <ArrowRight aria-hidden="true" />
        </Link>
      </div>
    )
  }

  const nameField = (field: keyof Name, label: string, autoComplete: string) => (
    <label className={styles.field}>
      <span>{label}</span>
      <input
        value={name[field]}
        onChange={(event) => onName({ ...name, [field]: event.target.value })}
        onFocus={() => onWriting(field)}
        onBlur={() => onWriting(null)}
        autoComplete={autoComplete}
        autoCapitalize="words"
        spellCheck={false}
        maxLength={40}
        required
        data-name={field}
      />
    </label>
  )

  return (
    <form action={action} className={styles.form} data-lead-form="form">
      <input type="hidden" name="source" value="eligibility_quiz" />
      <input type="hidden" name="name" value={fullName} />
      {Object.entries(hidden).map(([key, value]) => (
        <input key={key} type="hidden" name={key} value={value} />
      ))}
      <HoneypotField />
      <div className={styles.names}>
        {nameField("first", "First name", "given-name")}
        {nameField("last", "Last name", "family-name")}
      </div>
      <label className={styles.field}>
        <span>Email</span>
        <input name="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
      </label>
      <label className={styles.field}>
        <span>Phone number</span>
        <input ref={phoneInput} name="phone" type="tel" inputMode="tel" autoComplete="tel" required value={phone} onChange={(event) => setPhone(event.target.value)} />
      </label>
      {state.error ? (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      ) : null}
      <button type="submit" className={styles.go} disabled={pending}>
        {pending ? "Sending…" : submitLabel}
      </button>
    </form>
  )
}
