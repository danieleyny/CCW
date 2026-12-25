"use client"

import { useActionState, useCallback, useEffect, useRef, useState } from "react"
import { captureLead, type LeadState } from "@/app/(marketing)/actions"
import { HoneypotField } from "@/components/shared/honeypot-field"
import { CALL_HOURS } from "@/config/call-hours"
import { trackEvent } from "@/lib/analytics"
import { generateIcs } from "@/lib/calendar/ics"
import { clock, dayName, type OpenDay } from "@/lib/consult-slots"
import { newYorkTime } from "@/lib/consult-time"
import type { Contact } from "./Desk"
import { Area, email as emailLink, Field, Meanwhile, telephone } from "./fields"
import styles from "./desk.module.css"

const weekday = (day: string, weekday: "long" | "short" = "long") => dayName(day, { weekday })
const date = (day: string) => dayName(day, { month: "short", day: "numeric" })

export function BookCall({ contact, onTime, onBooked }: { contact: Contact; onTime: (time: string | null) => void; onBooked: () => void }) {
  const [days, setDays] = useState<OpenDay[] | "loading" | "unavailable">("loading")
  const [day, setDay] = useState("")
  const [time, setTime] = useState("")
  const [step, setStep] = useState<"time" | "details">("time")
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [phone, setPhone] = useState("")
  const [message, setMessage] = useState("")
  const [notice, setNotice] = useState("")
  const heading = useRef<HTMLHeadingElement>(null)
  const times = useRef<HTMLDivElement>(null)

  const load = useCallback(
    () =>
      fetch("/api/public/call-times", { cache: "no-store" })
        .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
        .then(({ days }: { days: OpenDay[] }) => {
          setDays(days.length ? days : "unavailable")
          setDay((now) => (days.some((open) => open.day === now) ? now : (days[0]?.day ?? "")))
        })
        .catch(() => setDays("unavailable")),
    []
  )
  useEffect(() => {
    void load()
  }, [load])

  const [state, action, pending] = useActionState<LeadState, FormData>(async (before, form) => {
    const result = await captureLead(before, form)
    if (result.ok) {
      trackEvent("contact_submitted", { source: "book" })
      trackEvent("generate_lead", { source: "book" })
      onBooked()
    }
    if (result.taken) {
      setNotice(result.error ?? "")
      setTime("")
      setStep("time")
      await load()
    }
    return result
  }, {})

  // Each step starts at its heading, for people who can't see the change.
  const moved = useRef(false)
  useEffect(() => {
    if (!moved.current) {
      moved.current = true
      return
    }
    heading.current?.focus({ preventScroll: true })
  }, [step, state.ok])

  const pick = (next: string) => {
    setTime(next)
    setNotice("")
    onTime(next)
  }

  const addToCalendar = () => {
    const at = newYorkTime(`${day}T${time}`)!
    const file = generateIcs({
      uid: `call-${day}-${time.replace(":", "")}@gunlicensenyc.com`,
      start: at,
      end: new Date(at.getTime() + CALL_HOURS.length * 60_000),
      summary: `Call with ${contact.name}`,
      description: `We’ll call you at ${phone}. Our number is ${contact.phone}.`,
      location: "Phone",
    }).replace("METHOD:REQUEST", "METHOD:PUBLISH")
    const link = document.createElement("a")
    link.href = URL.createObjectURL(new Blob([file], { type: "text/calendar" }))
    link.download = "gun-license-nyc-call.ics"
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
  }

  if (state.ok) {
    return (
      <div className={styles.done}>
        <h2 ref={heading} tabIndex={-1}>
          We’ll call you.
        </h2>
        <div>
          <p>
            <strong>
              {dayName(day)} at {clock(time)}
            </strong>
            , New York time. We’ll call {phone}.{state.emailed ? ` We’ve emailed the details to ${email}.` : ""}
          </p>
          <button type="button" className={styles.link} onClick={addToCalendar}>
            Add it to my calendar
          </button>
          <Meanwhile />
        </div>
      </div>
    )
  }

  const or = (
    <p className={styles.note}>
      Rather call now? {telephone(contact)}
    </p>
  )

  if (step === "details") {
    return (
      <form action={action} className={styles.form}>
        <h2 ref={heading} tabIndex={-1}>
          Who do we call?
        </h2>
        <p className={styles.sub}>
          {weekday(day)}, {date(day)} at {clock(time)}{" "}
          <button type="button" className={styles.link} onClick={() => setStep("time")}>
            Change
          </button>
        </p>
        <input type="hidden" name="source" value="book" />
        <input type="hidden" name="consultAt" value={`${day}T${time}`} />
        <HoneypotField />
        <div className={styles.pair}>
          <Field label="Name" name="name" autoComplete="name" value={name} onText={setName} />
          <Field label="Phone" name="phone" type="tel" autoComplete="tel" value={phone} onText={setPhone} />
        </div>
        <Field label="Email" name="email" type="email" autoComplete="email" value={email} onText={setEmail} />
        <Area label="Anything we should know?" optional name="message" rows={2} maxLength={2000} value={message} onText={setMessage} />
        {state.error && !state.taken && (
          <p className={styles.error} role="alert">
            {state.error}
          </p>
        )}
        <button type="submit" className={styles.go} disabled={pending}>
          {pending ? "Booking…" : "Book my call"}
        </button>
      </form>
    )
  }

  const open = Array.isArray(days) ? days.find((option) => option.day === day) : undefined
  return (
    <div className={styles.form}>
      <h1 ref={heading} tabIndex={-1}>
        Give us a ring.
      </h1>
      <p className={styles.sub}>A free {CALL_HOURS.length}-minute call, in New York time.</p>
      {days === "unavailable" ? (
        <div className={styles.closed}>
          <p>We can’t show our open times right now.</p>
          <p>
            Call us at {telephone(contact)} or email {emailLink(contact)} and we’ll set one up.
          </p>
        </div>
      ) : (
        <>
          <div className={styles.days} role="group" aria-label="Day" aria-busy={days === "loading"}>
            {days === "loading"
              ? Array.from({ length: 5 }, (_, i) => <span key={i} />)
              : days.map((option) => (
                  <button
                    key={option.day}
                    type="button"
                    aria-pressed={option.day === day}
                    aria-label={dayName(option.day)}
                    onClick={() => {
                      setDay(option.day)
                      if (!option.times.includes(time)) setTime("")
                      times.current?.scrollTo({ left: 0, behavior: "smooth" })
                    }}
                  >
                    {weekday(option.day, "short")}
                    <small>{date(option.day)}</small>
                  </button>
                ))}
          </div>
          <div ref={times} className={styles.times} role="group" aria-label="Time">
            {open
              ? open.times.map((option) => (
                  <button key={option} type="button" aria-pressed={option === time} onClick={() => pick(option)}>
                    {clock(option)}
                  </button>
                ))
              : Array.from({ length: 8 }, (_, i) => <span key={i} />)}
          </div>
          {notice && (
            <p className={styles.error} role="alert">
              {notice}
            </p>
          )}
          <button type="button" className={styles.go} disabled={!time} onClick={() => setStep("details")}>
            {time ? `Book ${weekday(day)} at ${clock(time)}` : "Choose a time"}
          </button>
        </>
      )}
      {or}
    </div>
  )
}
