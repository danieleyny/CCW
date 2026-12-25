"use client"

import Link from "next/link"
import { ArrowLeft, ExternalLink } from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"
import { useBrand } from "@/components/brand/brand-provider"
import { FACTS } from "@/content/facts"
import { trackEvent } from "@/lib/analytics"
import { getStatus, normalizeAnswers, QUESTIONS, type Answer, type Question } from "@/lib/eligibility/questions"
import { eligibilityKey } from "@/lib/eligibility/saved"
import { Certificate } from "./eligibility/Certificate"
import { BOLTS, Door } from "./eligibility/door"
import { LicenseForm, type Name } from "./eligibility/LicenseForm"
import { Sparks } from "./eligibility/sparks"
import styles from "./eligibility/eligibility.module.css"

type Answers = Record<string, Answer>
/** shut: answering. opening: the door is swinging. open: the license is out. */
type Vault = "shut" | "opening" | "open"

const COUNT = ["No", "One", "Two", "Three", "Four", "Five", "Six"]
const progress = (back: number) =>
  back === 0
    ? "Six bolts, six questions."
    : back === BOLTS - 1
      ? "One bolt left."
      : `${COUNT[back]} ${back === 1 ? "bolt" : "bolts"} back, ${COUNT[BOLTS - back].toLowerCase()} to go.`

const TRACKS: Record<string, string> = {
  resident: "NYC resident",
  business: "NYC business owner",
  non_resident: "Special Carry",
}

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

/**
 * Six questions, six bolts. Each answer draws one back, and after the last the
 * vault opens on a blank license that fills in as the visitor types their name.
 */
export function EligibilityExperience() {
  const { key: brandKey } = useBrand()
  const storageKey = eligibilityKey(brandKey)
  const [step, setStep] = useState(0)
  const [answers, setAnswers] = useState<Answers>({})
  const [done, setDone] = useState(false)
  const [vault, setVault] = useState<Vault>("shut")
  const [picked, setPicked] = useState<string | null>(null)
  /** Bolts drawn back, as counted on the hub of the wheel. */
  const [back, setBack] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const [name, setName] = useState<Name>({ first: "", last: "" })
  const [writing, setWriting] = useState<keyof Name | null>(null)
  /** A phone's keyboard is up while they type their name. */
  const [keyboard, setKeyboard] = useState(false)

  const busy = useRef(false)
  const visit = useRef(0)
  const door = useRef<Door | null>(null)
  const sparks = useRef<Sparks | null>(null)
  const doorCanvas = useRef<HTMLCanvasElement>(null)
  const sparkCanvas = useRef<HTMLCanvasElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const license = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const trips = visit
    const glitter = new Sparks(sparkCanvas.current!)
    const canvas = doorCanvas.current!
    const engine = new Door(canvas, (x, y) => {
      const box = canvas.getBoundingClientRect()
      glitter.burst(box.left + x * box.width, box.top + y * box.height, 20, 190)
    })
    sparks.current = glitter
    door.current = engine
    // Without its pictures the page still works; a still of the shut door stays up.
    engine.load().catch(() => {})
    return () => {
      trips.current++
      engine.stop()
      glitter.stop()
    }
  }, [])

  // Pick up where they left off.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null") as {
        step?: number
        answers?: Record<string, { value?: string }>
        done?: boolean
      } | null
      if (!saved) return
      const at = Math.min(Math.max(Math.trunc(Number(saved.step) || 0), 0), QUESTIONS.length - 1)
      const kept = normalizeAnswers(saved.answers ?? {})
      const finished = Boolean(saved.done)
      const opened = finished && getStatus(kept) === "likely"
      /* eslint-disable react-hooks/set-state-in-effect -- one-time restore from localStorage */
      setStep(at)
      setAnswers(kept)
      setDone(finished)
      setPicked(finished ? null : (kept[QUESTIONS[at].key]?.value ?? null))
      setVault(opened ? "open" : "shut")
      setBack(opened ? BOLTS : at)
      /* eslint-enable react-hooks/set-state-in-effect */
      door.current?.set(opened ? BOLTS : at, true)
    } catch {
      // Nothing saved, or storage is blocked: start fresh.
    }
  }, [storageKey])

  function save(next: { step: number; answers: Answers; done: boolean }) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
    } catch {
      // Storage may be blocked in a private window.
    }
  }

  /** After a change of screen, keyboards and screen readers start at the new heading. */
  function settle() {
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true })
      if (scrollY > 60) scrollTo({ top: 0, behavior: still() ? "auto" : "smooth" })
    })
  }

  async function choose(option: Answer) {
    if (busy.current) return
    busy.current = true
    const mine = visit.current
    const quick = still()
    const question = QUESTIONS[step]
    if (Object.keys(answers).length === 0) trackEvent("eligibility_start")
    const next = { ...answers, [question.key]: option }
    const last = step === QUESTIONS.length - 1
    // A flag ends the check at once.
    const finished = last || Boolean(option.flag)
    const status = finished ? getStatus(next) : "likely"
    setPicked(option.value)
    save({ step: finished ? step : step + 1, answers: next, done: finished })
    if (finished) trackEvent("eligibility_complete")

    if (!option.flag) {
      door.current?.set(step + 1, quick)
      setBack(step + 1)
    }
    if (!finished) void door.current?.preload().catch(() => {})
    if (!quick) {
      await wait(option.flag ? 260 : 400)
      setLeaving(true)
      await wait(220)
    }
    if (mine !== visit.current) return

    setAnswers(next)
    if (finished && status === "likely") {
      if (!quick) {
        scrollTo({ top: 0, behavior: "smooth" })
        setVault("opening")
        await door.current?.open().catch(() => {})
        if (mine !== visit.current) return
        const box = doorCanvas.current!.getBoundingClientRect()
        sparks.current?.burst(box.left + box.width / 2, box.top + box.height / 2, 90, 520, 1.3)
      }
      setVault("open")
      if (!quick) await wait(420)
      if (mine !== visit.current) return
    }
    if (finished) setDone(true)
    else {
      setStep(step + 1)
      setPicked(next[QUESTIONS[step + 1].key]?.value ?? null)
    }
    setLeaving(false)
    busy.current = false
    settle()
  }

  async function goTo(target: number) {
    if (busy.current) return
    busy.current = true
    const mine = visit.current
    if (!still()) {
      setLeaving(true)
      await wait(220)
      if (mine !== visit.current) return
    }
    door.current?.shut()
    door.current?.set(target, still())
    setBack(target)
    setVault("shut")
    setStep(target)
    setDone(false)
    setPicked(answers[QUESTIONS[target].key]?.value ?? null)
    save({ step: target, answers, done: false })
    setLeaving(false)
    busy.current = false
    settle()
  }

  function reset() {
    try {
      localStorage.removeItem(storageKey)
    } catch {
      // Storage is blocked.
    }
    door.current?.shut()
    door.current?.set(0, still())
    setBack(0)
    setVault("shut")
    setAnswers({})
    setName({ first: "", last: "" })
    setStep(0)
    setDone(false)
    setPicked(null)
    settle()
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (done || event.metaKey || event.ctrlKey || event.altKey) return
      if (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable='true']")) return
      const key = event.key.toLowerCase()
      const index = key.length === 1 ? Math.max("abc".indexOf(key), "123".indexOf(key)) : -1
      const option = QUESTIONS[step].options[index]
      if (option) {
        event.preventDefault()
        void choose(option)
      } else if (event.key === "Backspace" && step > 0) {
        event.preventDefault()
        void goTo(step - 1)
      }
    }
    addEventListener("keydown", onKey)
    return () => removeEventListener("keydown", onKey)
  })

  // On a phone, keep the license in view: rest the name fields just above the keyboard.
  useEffect(() => {
    const view = window.visualViewport
    if (!writing || !view || innerWidth >= 1000) return
    const rest = () => {
      const field = document.activeElement?.getBoundingClientRect()
      const covered = view.height < screen.height * 0.62
      setKeyboard(covered)
      if (!field || !covered) return
      scrollBy({ top: field.bottom + 12 - (view.offsetTop + view.height), behavior: still() ? "auto" : "smooth" })
    }
    const timer = setTimeout(rest, 350)
    view.addEventListener("resize", rest)
    return () => {
      clearTimeout(timer)
      setKeyboard(false)
      view.removeEventListener("resize", rest)
    }
  }, [writing])

  const onInk = useCallback((x: number, y: number) => sparks.current?.burst(x, y, 7, 70, 0.55), [])
  const onSuccess = useCallback(() => {
    const box = license.current?.getBoundingClientRect()
    if (box) sparks.current?.burst(box.left + box.width / 2, box.top + box.height / 2, 110, 560, 1.4)
  }, [])

  const status = getStatus(answers)
  const calm = done && status !== "likely"

  return (
    <section className={styles.page} data-vault={vault} data-calm={calm ? "" : undefined} data-keyboard={keyboard ? "" : undefined} data-brand={brandKey}>
      <div className={styles.scene}>
        <div className={styles.vault}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={styles.room} src="/eligibility/room.webp" alt="" width={1600} height={1467} />
          <div ref={license} className={styles.licenseAt}>
            {vault === "shut" ? null : (
              <Certificate first={name.first} last={name.last} applyingAs={TRACKS[answers.location?.track ?? "resident"]} writing={writing} onInk={onInk} />
            )}
          </div>
          {/* The picture shows until the canvas has drawn the same door. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={styles.poster} src="/eligibility/shut.webp" alt="" width={1600} height={1467} fetchPriority="high" />
          <canvas ref={doorCanvas} className={styles.door} aria-hidden="true" />
          <span className={styles.shade} />
          <span className={styles.hub} aria-hidden="true">
            {back}/{BOLTS}
          </span>
        </div>
        <canvas ref={sparkCanvas} className={styles.sparks} aria-hidden="true" />
      </div>

      <div className={styles.panel} data-leaving={leaving ? "" : undefined}>
        {done ? (
          <Result
            answers={answers}
            heading={heading}
            name={name}
            onName={setName}
            onWriting={setWriting}
            onChange={goTo}
            onReset={reset}
            onSuccess={onSuccess}
          />
        ) : (
          <Ask key={step} question={QUESTIONS[step]} step={step} picked={picked} heading={heading} onPick={choose} onBack={() => goTo(step - 1)} />
        )}
        <p className={styles.trust}>Not affiliated with the NYPD. Based on published New York rules. Not legal advice.</p>
      </div>
    </section>
  )
}

/** Kept as an alias for existing imports. */
export const EligibilityQuiz = EligibilityExperience

function Ask({
  question,
  step,
  picked,
  heading,
  onPick,
  onBack,
}: {
  question: Question
  step: number
  picked: string | null
  heading: React.RefObject<HTMLHeadingElement | null>
  onPick: (option: Answer) => void
  onBack: () => void
}) {
  const { key: brandKey } = useBrand()
  const explain = (option: Answer) => {
    if (brandKey === "fl" && question.key === "training" && option.value === "not_yet") return "You can book with any DCJS-approved instructor."
    if (brandKey === "fl" && option.flag === "review") return "Speak with an independent New York-licensed attorney before proceeding."
    return option.desc
  }
  return (
    <div className={styles.view}>
      <h1 className={styles.status}>
        Do you qualify? <span>{progress(step)}</span>
      </h1>
      <h2 ref={heading} tabIndex={-1} id="eligibility-question">
        {question.prompt}
      </h2>
      <p className={styles.note}>{question.note}</p>
      <div className={styles.options} role="group" aria-labelledby="eligibility-question">
        {question.options.map((option) => (
          <button key={option.value} type="button" className={styles.option} data-eligibility-option aria-pressed={picked === option.value} onClick={() => onPick(option)}>
            <strong>{option.label}</strong>
            {explain(option) ? <small>{explain(option)}</small> : null}
          </button>
        ))}
      </div>
      {step > 0 ? (
        <button type="button" className={styles.quiet} onClick={onBack}>
          <ArrowLeft aria-hidden="true" /> Back
        </button>
      ) : null}
    </div>
  )
}

function Result({
  answers,
  heading,
  name,
  onName,
  onWriting,
  onChange,
  onReset,
  onSuccess,
}: {
  answers: Answers
  heading: React.RefObject<HTMLHeadingElement | null>
  name: Name
  onName: (name: Name) => void
  onWriting: (field: keyof Name | null) => void
  onChange: (step: number) => void
  onReset: () => void
  onSuccess: () => void
}) {
  const { key: brandKey } = useBrand()
  const status = getStatus(answers)
  const explain = Object.values(answers).find((answer) => answer.flag)?.explain
  const fact = explain ? FACTS[explain.factKey] : null
  const form = status === "likely" || (status === "review" && brandKey === "gln")
  const hidden = {
    track: answers.location?.track ?? "resident",
    eligibility: JSON.stringify(Object.fromEntries(Object.entries(answers).map(([key, answer]) => [key, answer.value]))),
  }

  return (
    <div className={`${styles.view} ${status === "likely" ? styles.likely : ""}`}>
      <h1 className={styles.status}>
        {status === "likely" ? "The door’s open." : status === "review" ? "Speak with an attorney first." : "Not yet."}
      </h1>
      <h2 ref={heading} tabIndex={-1}>
        {explain?.headline ?? "You likely qualify"}
      </h2>
      <p className={styles.note}>
        {brandKey === "fl" && status === "review"
          ? "This answer may affect eligibility. Only a New York-licensed attorney can advise you about your situation. Speak with one independently before you spend money or continue."
          : (explain?.body ?? "Based on your answers. Now put your name on it.")}
      </p>

      {status === "review" && brandKey === "gln" ? (
        <>
          <p className={styles.note}>
            Want to understand how this is treated in general? Read <Link href="/do-i-need-a-lawyer">Do I need a lawyer?</Link>
          </p>
          <h3 className={styles.formTitle}>Request a confidential review</h3>
        </>
      ) : null}

      {form ? (
        <LicenseForm
          name={name}
          onName={onName}
          onWriting={onWriting}
          hidden={hidden}
          submitLabel={status === "review" ? "Request a confidential review" : "Start my application"}
          accountHref={brandKey === "fl" ? "/auth/sign-up?plan=self_guided" : "/auth/sign-up"}
          onSuccess={onSuccess}
        />
      ) : null}
      {status === "likely" ? <p className={styles.fine}>Free to start, no card needed. We reach out within one business day.</p> : null}
      {status === "ineligible" ? (
        <Link className={styles.go} href="/">
          Back to home
        </Link>
      ) : null}

      <div className={styles.more}>
        {fact ? (
          <details open>
            <summary>Where this rule comes from</summary>
            <p>{fact.claim}</p>
            <p>
              Set by {fact.authority}. We last checked {fact.verifiedOn}.{" "}
              <a href={fact.href} target="_blank" rel="noopener noreferrer">
                Read the source <ExternalLink aria-hidden="true" />
              </a>
            </p>
          </details>
        ) : null}
        <details open={status !== "likely"}>
          <summary>Your answers</summary>
          <dl>
            {QUESTIONS.map((question, index) =>
              answers[question.key] ? (
                <div key={question.key}>
                  <dt>{question.rail}</dt>
                  <dd>{answers[question.key].label}</dd>
                  <dd>
                    <button type="button" onClick={() => onChange(index)}>
                      Change
                    </button>
                  </dd>
                </div>
              ) : null
            )}
          </dl>
        </details>
        {status === "likely" ? (
          <details>
            <summary>What happens next</summary>
            <ol>
              <li>We map the requirements for your license track into a checklist.</li>
              <li>We keep your documents, references, training and disclosures in one place.</li>
              <li>You review and submit your own application.</li>
            </ol>
          </details>
        ) : null}
      </div>
      <button type="button" className={styles.quiet} onClick={onReset}>
        Start over
      </button>
      <p className={styles.fine}>This is a service-fit result, not legal advice or a prediction of any NYPD decision.</p>
    </div>
  )
}
