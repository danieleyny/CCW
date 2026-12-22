"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { BellRing, CalendarDays, Check, ChevronRight, Clock3, FileCheck2, GraduationCap, MapPin, ShieldCheck, UserRound, X } from "lucide-react"
import type { PublicTrainingClass } from "@/lib/training/types"
import { TrainingParticles } from "./TrainingParticles"
import { usePrefersReducedMotion } from "../shared/usePrefersReducedMotion"
import { formatSessionTime, formatTrainingPrice } from "@/lib/training/format"
import { TRAINING_CLASS_PRICE_CENTS, REQUEST_RECEIVED, TRAINING_PAYMENT_COPY } from "@/content/training/config"
import styles from "./TrainingSection.module.css"

type Draft = Record<string, string | boolean>
const DRAFT_KEY = "glnyc_training_draft"

function fmtDate(date: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", ...options }).format(new Date(`${date}T12:00:00Z`))
}
function classTitle(count: number) { return count === 1 ? "One day. One certificate." : count === 2 ? "Two evenings. One certificate." : `${["", "", "", "Three", "Four", "Five"][count] ?? count} evenings. One certificate.` }
function input(draft: Draft, name: string) { return String(draft[name] ?? "") }

export default function TrainingSection() {
  const [course, setCourse] = useState<PublicTrainingClass | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [mode, setMode] = useState<"ticket" | "form" | "done" | "waitlist">("ticket")
  const [draft,setDraft] = useState<Draft>({})
  const [busy,setBusy] = useState(false)
  useEffect(() => {
    try { sessionStorage.removeItem(DRAFT_KEY) } catch {}
    try { localStorage.removeItem(DRAFT_KEY) } catch {}
  }, [])
  const [error, setError] = useState("")
  const [waitlistEmail, setWaitlistEmail] = useState("")
  const [waitlisted, setWaitlisted] = useState(false)
  const cardRef = useRef<HTMLDivElement>(null)
  const reserveRef = useRef<HTMLButtonElement>(null)
  const firstInput = useRef<HTMLInputElement>(null)
  const reduced = usePrefersReducedMotion()

  useEffect(() => { fetch("/api/training/next").then((r) => r.ok ? r.json() : null).then((data) => setCourse(data?.class ?? null)).finally(() => setLoaded(true)) }, [])
  useEffect(() => { if (mode === "form") { const timer = window.setTimeout(() => firstInput.current?.focus({ preventScroll: true }), reduced ? 0 : 800); cardRef.current?.scrollIntoView({ block: "start", behavior: reduced ? "auto" : "smooth" }); return () => clearTimeout(timer) } }, [mode, reduced])
  useEffect(() => {
    if (mode !== "form") return
    document.body.dataset.bookingOpen = "true"
    return () => { delete document.body.dataset.bookingOpen }
  }, [mode])

  const status = !course ? "closed" : course.status
  const empty = loaded && !course
  const priceCents = course?.priceCents ?? TRAINING_CLASS_PRICE_CENTS
  const priceLabel = formatTrainingPrice(priceCents)
  const statusLabel = status === "almost_full" ? `Only ${course?.seatsLeft} seats left` : status === "sold_out" ? "Sold out" : status === "open" ? "Registration open" : "Next class announced soon"
  const availabilityLine = course
    ? [
        course.capacity != null && course.seatsLeft !== 0
          ? course.seatsLeft != null && course.seatsLeft <= 3 ? `Only ${course.seatsLeft} seats left` : "Seats are limited"
          : null,
        course.nextAfter ? `Next class: ${course.nextAfter}` : null,
      ].filter(Boolean).join(" · ")
    : ""
  function update(name: string, value: string | boolean) { setDraft((old) => ({ ...old, [name]: value })) }
  function close() { setMode("ticket"); setError(""); window.setTimeout(() => reserveRef.current?.focus(), reduced ? 0 : 300) }
  function open() {
    if (!course || status === "closed" || status === "sold_out") { setMode("waitlist"); return }
    setMode("form"); setError("")
  }

  async function requestSeat(event: React.FormEvent) {
    event.preventDefault()
    if (!course || busy) return
    if (course.slug === "sample-only" && course.id === "00000000-0000-4000-8000-000000000001") { setMode("done"); setDraft({}); return }
    setBusy(true)
    setError("")
    try {
      const response = await fetch("/api/training/register", {
        method: "POST", headers: {"Content-Type":"application/json"},
        body: JSON.stringify({...draft, classId: course.id}),
      })
      if (!response.ok) return setError((await response.json()).error || "Please try again.")
      setDraft({})
      setMode("done")
    } catch {
      setError("Check your connection and try again.")
    } finally { setBusy(false) }
  }
  async function joinWaitlist(event: React.FormEvent) {
    event.preventDefault(); if (!waitlistEmail) return
    const response = await fetch("/api/training/waitlist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ classId: course?.id ?? null, email: waitlistEmail }) })
    if (response.ok) setWaitlisted(true); else setError("We could not save your request. Please try again.")
  }

  return <section id="training" className={styles.training} data-reduced={reduced} aria-labelledby="training-title">
    <TrainingParticles className={styles.particles} />
    <div className={styles.inner}>
      <header className={styles.header}>
        <div><p className={styles.eyebrow}>Upcoming training class</p><h2 id="training-title">Your required training,<br />one simple request.</h2><p>{TRAINING_PAYMENT_COPY} The $1,000 concierge fee excludes training.</p></div>
        {course?.sessions[0] && <div className={styles.next}><span>Next class</span><strong>{fmtDate(course.sessions[0].date, { weekday: "short", month: "short", day: "numeric" })}</strong></div>}
      </header>
      <div ref={cardRef} className={styles.card} data-mode={mode} id="training-form">
        <i className={styles.flare} aria-hidden /><i className={styles.glowA} data-allow-overflow aria-hidden /><i className={styles.glowB} data-allow-overflow aria-hidden />
        {course?.slug === "sample-only" && <p className={styles.kicker} style={{gridColumn:"1/-1",padding:"12px"}}>Preview only · Sample dates · No requests saved or emailed</p>}
        {mode === "ticket" && <>
          <div className={styles.ticketMain} data-empty={empty || undefined}>
            <div className={styles.cardTop}><p className={styles.kicker}>NYS CCW Licensing Class</p><span className={styles.status} data-state={status}><i />{loaded ? statusLabel : "Checking availability"}</span></div>
            <h3>{course ? classTitle(course.sessions.length) : "Your next class, announced soon."}</h3>
            {empty && <>
              <p className={styles.emptyLede}>We&apos;re lining up the next session with our certified instructor in Manhattan. Get on the list and you&apos;ll hear the moment dates are posted, before seats fill.</p>
              <div className={styles.tiles} data-empty="true" aria-label="Next class date to be announced">
                <div className={styles.tile}><span>MONTH</span><strong>TBA</strong><small>Being scheduled</small></div>
                <div className={styles.tile}><span>DATES</span><strong>TBA</strong><small>Posted with dates</small></div>
                <div className={styles.tile}><span>SEATS</span><strong>TBA</strong><small>Limited per class</small></div>
              </div>
              <div className={styles.benefits}>
                <Benefit icon={<GraduationCap />} title="The required NYS course" text="The concealed-carry licensing course your application needs." />
                <Benefit icon={<MapPin />} title="Taught in Manhattan" text="By a certified instructor, in person." />
                <Benefit icon={<CalendarDays />} title="Timed to your filing" text="We help you plan around the six-month certificate window." />
                <Benefit icon={<BellRing />} title="First to know" text="One email when dates go live. Nothing else." />
              </div>
              <div className={styles.emptyWait}>
                <p><b>Don&apos;t wait on training to start your file.</b> References, records and documents can all be in motion now.</p>
                <Link href="/eligibility">Start your application →</Link>
              </div>
            </>}
            {course && <><div className={styles.tiles}>{course.sessions.map((session, index) => <div className={styles.tile} key={session.date} data-tile={index}><span>{fmtDate(session.date, { month: "short" }).toUpperCase()} · {fmtDate(session.date, { weekday: "short" }).toUpperCase()}</span><strong>{fmtDate(session.date, { day: "2-digit" })}</strong><small>{formatSessionTime(session.start, session.end)}</small></div>)}</div>
            <p className={styles.meta}><MapPin size={15} /> {course.locationPublic} · exact address sent after you register <span /> <Clock3 size={15} /> {course.hoursCopy} · attend all sessions</p>
            <div className={styles.benefits}><Benefit icon={<FileCheck2 />} title="NYS training certificate" text="Issued by the instructor on completion. It’s the certificate your CCW application requires." /><Benefit icon={<UserRound />} title={course.instructorName ?? "Certified NYS instructor"} text="Taught in person by a certified instructor." /><Benefit icon={<ShieldCheck />} title="Email introduction" text="We connect you with the provider." /><Benefit icon={<CalendarDays />} title="Provider confirmation" text="The provider collects any required documents and confirms availability." /></div></>}
          </div>
          <div className={styles.perf} aria-hidden />
          <aside className={styles.stub}>
            <p>Class fee</p>
            {course ? <div><strong>{priceLabel}</strong>, paid directly to the training provider</div> : <p>Price available with dates</p>}
            <ul><li><Check />Request by email and mobile</li><li><Check />No card or ID needed here</li></ul>
            <button ref={reserveRef} type="button" className={styles.reserve} onClick={open} disabled={!loaded}>
              {!course || status === "closed" || status === "sold_out" ? "Get notified about the next class →" : "Request my seat"}
            </button>
            {availabilityLine && <small className={styles.under}>{availabilityLine}</small>}
          </aside>
        </>}
        {mode === "waitlist" && <div className={styles.waitlist}><button type="button" className={styles.close} disabled={busy} onClick={close} aria-label="Close sign-up and return to class details"><X /></button><p className={styles.kicker}>Next NYS CCW class</p><h3>{waitlisted ? "You’re on the list." : "Get first notice."}</h3><p>{waitlisted ? "We’ll email you when the next class opens." : "Leave your email and we’ll let you know when the next Manhattan class is available."}</p>{error && <p role="alert">{error}</p>}{!waitlisted && <form onSubmit={joinWaitlist}><label>Email<input type="email" required value={waitlistEmail} onChange={(e) => setWaitlistEmail(e.target.value)} /></label><button className={styles.reserve}>Notify me →</button></form>}</div>}
        {mode === "form" && course && <div className={styles.formShell} role="region" aria-label="Request a seat">
          <header className={styles.bookingHeader}>
            <div className={styles.bookingEyebrowRow}><p>Request a seat</p><button type="button" disabled={busy} onClick={close} aria-label="Close sign-up and return to class details"><X /></button></div>
            <div className={styles.bookingTitleRow}><h3>NYS CCW class</h3><p><strong>{priceLabel}</strong><span>paid to provider</span></p></div>
            <div className={styles.bookingDates}>
              <div className={styles.dateChips}>{course.sessions.slice(0, 3).map((session, index) => <span className={styles.dateChip} data-chip={index} key={session.date}><small>{fmtDate(session.date, { weekday: "short" })}</small><b>{fmtDate(session.date, { day: "numeric" })}</b></span>)}</div>
              <p className={styles.bookingMeta}><span>{fmtDate(course.sessions[0]!.date, { month: "short" })} · {formatSessionTime(course.sessions[0]!.start, course.sessions[0]!.end)}</span><span>{course.locationPublic}</span></p>
            </div>
          </header>
          <form onSubmit={requestSeat}>
            <div className={styles.fields}>
              <Field label="First name" name="firstName" draft={draft} update={update} firstInput={firstInput} autoComplete="given-name" />
              <Field label="Last name" name="lastName" draft={draft} update={update} autoComplete="family-name" />
              <Field label="Email" name="email" draft={draft} update={update} type="email" autoComplete="email" />
              <Field label="Mobile" name="mobilePhone" draft={draft} update={update} type="tel" autoComplete="tel" />
              <label className={styles.full}>Note (optional)
                <textarea className={styles.input} maxLength={500} placeholder="Scheduling questions only. Leave out sensitive details." onChange={e=>update("note",e.target.value)} />
              </label>
            </div>
            <div className={styles.agreements}><label><input type="checkbox" onChange={e=>update("smsOptIn",e.target.checked)} />Send me text reminders (optional)</label></div>
            {error && <p role="alert">{error}</p>}
            <footer className={styles.formFoot}><button type="button" disabled={busy} onClick={close}>← Class details</button><button disabled={busy} className={styles.continue}>{busy ? "Sending…" : "Request my seat"}<ChevronRight /></button></footer>
          </form>
        </div>}
        {mode === "done" && <div role="status" className={styles.done}><div><Check /></div><p>{REQUEST_RECEIVED}</p></div>}
      </div>
    </div>
  </section>
}

function Benefit({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) { return <div className={styles.benefit}><i>{icon}</i><div><strong>{title}</strong><p>{text}</p></div></div> }
function Field({ label, name, draft, update, type = "text", firstInput, required = true, autoComplete, full = false }: { label: string; name: string; draft: Draft; update: (key: string, value: string) => void; type?: string; firstInput?: React.RefObject<HTMLInputElement | null>; required?: boolean; autoComplete?: string; full?: boolean }) { return <label className={`${styles.field} ${full ? styles.full : ""}`}><span className={styles.label}>{label}{required ? <span className={styles.req} aria-hidden="true">*</span> : <span className={styles.optional}>Optional</span>}</span><input className={styles.input} ref={firstInput} required={required} aria-required={required} type={type} value={input(draft, name)} autoComplete={autoComplete} onChange={(e) => update(name, e.target.value)} /></label> }
