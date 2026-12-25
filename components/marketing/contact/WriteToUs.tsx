"use client"

import { useActionState, useEffect, useRef, useState } from "react"
import { captureLead, type LeadState } from "@/app/(marketing)/actions"
import { HoneypotField } from "@/components/shared/honeypot-field"
import { trackEvent } from "@/lib/analytics"
import type { Contact } from "./Desk"
import { Area, email as emailLink, Field, Meanwhile, telephone } from "./fields"
import styles from "./desk.module.css"

type Letter = { name: string; message: string }

export function WriteToUs({ contact, onLetter, onSent, onKey }: { contact: Contact; onLetter: (letter: Letter) => void; onSent: () => void; onKey: (character: string, ink: boolean) => void }) {
  const [state, action, pending] = useActionState<LeadState, FormData>(captureLead, {})
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [phone, setPhone] = useState("")
  const [message, setMessage] = useState("")
  const heading = useRef<HTMLHeadingElement>(null)

  const sent = useRef(onSent)
  useEffect(() => {
    if (!state.ok) return
    trackEvent("contact_submitted", { source: "contact" })
    trackEvent("generate_lead", { source: "contact" })
    sent.current()
    heading.current?.focus({ preventScroll: true })
    heading.current?.scrollIntoView({ block: "center" })
  }, [state.ok])

  /** Keeps a field, and types what was added to it. */
  const write = (before: string, set: (text: string) => void, ink: boolean) => (text: string) => {
    set(text)
    if (text.length > before.length) onKey(text[text.length - 1], ink)
  }

  if (state.ok) {
    return (
      <div className={styles.done}>
        <h2 ref={heading} tabIndex={-1}>
          It’s on its way.
        </h2>
        <div>
          <p>
            Thank you, {name.trim().split(/\s+/)[0]}. We’ll reply to {email} within one business day.
          </p>
          <Meanwhile />
        </div>
      </div>
    )
  }

  return (
    <form action={action} className={styles.form}>
      <h1>Type it out.</h1>
      <input type="hidden" name="source" value="contact" />
      <HoneypotField />
      <div className={styles.pair}>
        <Field
          label="Name"
          name="name"
          autoComplete="name"
          value={name}
          onText={(text) => {
            write(name, setName, !message)(text)
            onLetter({ name: text, message })
          }}
        />
        <Field label="Phone" optional name="phone" type="tel" autoComplete="tel" value={phone} onText={write(phone, setPhone, false)} />
      </div>
      <Field label="Email" name="email" type="email" autoComplete="email" value={email} onText={write(email, setEmail, false)} />
      <Area
        label="What’s on your mind?"
        name="message"
        rows={3}
        maxLength={2000}
        value={message}
        onText={(text) => {
          write(message, setMessage, true)(text)
          onLetter({ name, message: text })
        }}
      />
      {state.error && (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      )}
      <button type="submit" className={styles.go} disabled={pending}>
        {pending ? "Sending…" : "Send message"}
      </button>
      <p className={styles.note}>
        We reply within one business day. Or call {telephone(contact)}, or email {emailLink(contact)}.
      </p>
    </form>
  )
}
