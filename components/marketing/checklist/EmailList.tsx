"use client"

import { useEffect, useId, useRef, useState, type FormEvent } from "react"
import type { You } from "@/lib/checklist"
import styles from "./case.module.css"

/** Emails the list, with what they already have marked. */
export function EmailList({ you, have }: { you: You; have: string[] }) {
  const id = useId()
  const [email, setEmail] = useState("")
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle")
  const note = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    if (state === "sent") note.current?.focus()
  }, [state])

  const send = async (event: FormEvent) => {
    event.preventDefault()
    setState("sending")
    try {
      const response = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, offer: "checklist", from: "carry:checklist", jurisdiction: "ny", payload: { ...you, have } }),
      })
      const result = (await response.json()) as { ok?: boolean; emailed?: boolean }
      setState(result.ok && result.emailed ? "sent" : "failed")
    } catch {
      setState("failed")
    }
  }

  if (state === "sent") {
    return (
      <p ref={note} tabIndex={-1} className={styles.sent}>
        Sent. Check {email}.
      </p>
    )
  }
  return (
    <form onSubmit={send} className={styles.email}>
      <label htmlFor={id}>Your email</label>
      <div>
        <input id={id} type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
        <button type="submit" disabled={state === "sending"}>
          {state === "sending" ? "Sending…" : "Email me this list"}
        </button>
      </div>
      {state === "failed" && <p role="alert">We couldn’t send it just now. Your list is still saved on this device.</p>}
    </form>
  )
}
