"use client"

import Link from "next/link"
import { useCallback, useEffect, useRef, useState, useTransition } from "react"
import { signAgreements } from "@/app/portal/concierge/actions"
import { sendMessage } from "@/app/portal/actions"
import { AGREEMENTS, AGREEMENTS_CONSENT } from "@/config/agreements"
import { Pen, type Spot } from "./pen"
import { SignatureLine, type SignatureHandle } from "./SignatureLine"
import styles from "./desk.module.css"

const TOTAL = AGREEMENTS.length
const COUNT = ["None", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"]
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches

/**
 * The agreements, laid out on a desk: one sheet at a time, checked by the pen and
 * slid onto the pile, then one signature. The concierge page stays closed until
 * every sheet is agreed to and signed. The wording comes from config/agreements
 * and is always shown in full.
 */
export function SigningDesk({ caseId, defaultName }: { caseId: string; defaultName: string }) {
  const [page, setPage] = useState(0)
  /** The sheet on its way to the pile, still drawn while the next one lands. */
  const [leaving, setLeaving] = useState<{ index: number; scrolled: number } | null>(null)
  const [back, setBack] = useState(false)
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)
  const [name, setName] = useState(defaultName)
  const [error, setError] = useState("")
  const [signing, startSigning] = useTransition()

  const desk = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const nameField = useRef<HTMLInputElement>(null)
  const penImage = useRef<HTMLImageElement>(null)
  const pen = useRef<Pen | null>(null)
  const signature = useRef<SignatureHandle>(null)

  const atSignature = page === TOTAL
  const headline = atSignature
    ? "Now sign once."
    : page === 0
      ? `${COUNT[TOTAL]} pages, then one signature.`
      : `${COUNT[page]} agreed, ${COUNT[TOTAL - page].toLowerCase()} to go.`

  /** Beside the sheet on a wide desk; along its bottom edge on a phone. */
  const rest = useCallback((): Spot => {
    const paper = sheet.current!
    const left = paper.offsetLeft
    const right = left + paper.offsetWidth
    const bottom = paper.offsetTop + paper.offsetHeight
    return desk.current!.offsetWidth >= 1000 ? { x: right + 34, y: bottom - 26, angle: -52 } : { x: left + paper.offsetWidth * 0.14, y: bottom + 1, angle: -4 }
  }, [])

  useEffect(() => {
    const tool = new Pen(penImage.current!)
    pen.current = tool
    const place = () => tool.set(rest())
    place()
    const size = new ResizeObserver(place)
    size.observe(desk.current!)
    return () => {
      size.disconnect()
      tool.stop()
    }
  }, [rest])

  /** Moves to another sheet and puts the reader, and a screen reader, at its top. */
  const show = (next: number) => {
    setBack(next < page)
    setPage(next)
    setError("")
    requestAnimationFrame(() => {
      sheet.current?.querySelector("[data-scroll]")?.scrollTo(0, 0)
      title.current?.focus({ preventScroll: true })
      const top = desk.current!.getBoundingClientRect().top
      if (top < 0) window.scrollBy({ top: top - 70 })
    })
  }

  const agree = async () => {
    if (busy) return
    if (calm()) return show(page + 1)
    setBusy(true)
    const check = sheet.current!.querySelector<SVGPathElement>("[data-check] path")!
    const start = check.getPointAtLength(0).matrixTransform(check.getScreenCTM()!)
    const origin = desk.current!.getBoundingClientRect()
    const angle = desk.current!.offsetWidth >= 1000 ? -30 : -46
    await pen.current!.moveTo({ x: start.x - origin.left, y: start.y - origin.top, angle }, 380)
    check.parentElement!.dataset.check = "on"
    await pen.current!.trace(check, desk.current!, angle, 300)
    setLeaving({ index: page, scrolled: sheet.current!.querySelector("[data-scroll]")!.scrollTop })
    show(page + 1)
    await Promise.all([pen.current!.moveTo(rest(), 560), wait(620)])
    setLeaving(null)
    setBusy(false)
  }

  /** While someone draws, the pen writes with them. */
  const write = (x: number, y: number, down: boolean) => {
    if (calm()) return
    const origin = desk.current!.getBoundingClientRect()
    if (down) pen.current!.set({ x: x - origin.left, y: y - origin.top, angle: -48 })
    else void pen.current!.moveTo(rest(), 700)
  }

  const sign = () => {
    if (name.trim().length < 2) {
      setError("Enter your full legal name.")
      nameField.current?.focus()
      return
    }
    const png = signature.current!.read()
    if (!png) return setError("Draw or type your signature first.")
    setError("")
    startSigning(async () => {
      // Long enough to see the sheets come together, while nothing is lost if saving is slow.
      if (!calm()) await wait(700)
      const form = new FormData()
      form.set("signerName", name)
      form.set("base64Png", png)
      form.set("openedKinds", AGREEMENTS.map((agreement) => agreement.kind).join(","))
      const result = await signAgreements({}, form).catch(() => ({ error: "We couldn’t save that. Check your connection and try again." }))
      if (result.error) setError(result.error)
    })
  }

  return (
    <div ref={desk} className={styles.desk} data-desk={signing ? "closing" : ""}>
      <div className={styles.top} aria-hidden="true">
        <span className={styles.light} />
      </div>
      <h1 className={styles.headline}>{headline}</h1>

      <ol className={styles.pile} aria-label="Agreed so far">
        {AGREEMENTS.slice(0, leaving?.index ?? page).map((agreement, i) => (
          <li key={agreement.kind} style={{ "--i": i, "--deep": page - i } as React.CSSProperties}>
            <span>{agreement.title}</span>
            <Check done />
          </li>
        ))}
      </ol>

      {leaving ? (
        <div className={`${styles.sheet} ${styles.leaving}`} aria-hidden="true" inert>
          <div className={styles.meta}>
            Page {leaving.index + 1} of {TOTAL}
          </div>
          <Words index={leaving.index} scrolled={leaving.scrolled} />
          <Check done />
        </div>
      ) : null}

      <section key={page} ref={sheet} className={styles.sheet} data-back={back ? "" : undefined} data-first={page === 0 && !back ? "" : undefined}>
        <div className={styles.meta}>
          <span>{atSignature ? "All six agreed" : `Page ${page + 1} of ${TOTAL}`}</span>
          {page > 0 ? (
            <button type="button" onClick={() => show(page - 1)} disabled={busy || signing}>
              Back
            </button>
          ) : null}
        </div>
        {atSignature ? (
          <div className={styles.scroll} data-scroll="">
            <h2 ref={title} tabIndex={-1}>
              Your signature
            </h2>
            <SignatureLine ref={signature} name={name} onPen={write} />
            <label className={styles.name}>
              Your full legal name
              <input ref={nameField} value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" maxLength={120} />
            </label>
            <p className={styles.consent}>{AGREEMENTS_CONSENT}</p>
            <ul className={styles.agreed}>
              {AGREEMENTS.map((agreement) => (
                <li key={agreement.kind}>{agreement.title}</li>
              ))}
            </ul>
          </div>
        ) : (
          <>
            <Words index={page} titleRef={title} />
            <Check />
          </>
        )}
      </section>

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={penImage} className={styles.pen} src="/portal/desk/pen.webp" alt="" width={1312} height={122} />

      <div className={styles.actions}>
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        {atSignature ? (
          <button type="button" className={styles.yes} onClick={sign} disabled={signing} aria-busy={signing}>
            {signing ? "Opening your concierge…" : "Sign and go in"}
          </button>
        ) : (
          <>
            <button type="button" className={styles.yes} onClick={agree} aria-disabled={busy}>
              I agree
            </button>
            <button type="button" className={styles.no} onClick={() => setAsking(true)} disabled={busy}>
              I don’t agree
            </button>
          </>
        )}
      </div>

      {asking ? <Ask caseId={caseId} index={page} close={() => setAsking(false)} /> : null}
    </div>
  )
}

/** One agreement, word for word. */
function Words({ index, titleRef, scrolled }: { index: number; titleRef?: React.Ref<HTMLHeadingElement>; scrolled?: number }) {
  const { title, summary, body } = AGREEMENTS[index]
  return (
    <div ref={(node) => void (node && scrolled && (node.scrollTop = scrolled))} className={styles.scroll} data-scroll="" tabIndex={titleRef ? 0 : undefined} role={titleRef ? "region" : undefined} aria-label={titleRef ? title : undefined}>
      <h2 ref={titleRef} tabIndex={titleRef ? -1 : undefined}>
        {title}
      </h2>
      <p className={styles.summary}>{summary}</p>
      <p>{body}</p>
    </div>
  )
}

/** The pen's check mark. A mark for "agreed", never the client's own initials. */
function Check({ done }: { done?: boolean }) {
  return (
    <svg className={styles.check} data-check={done ? "on" : ""} viewBox="0 0 60 50" aria-hidden="true">
      <path pathLength={1} d="M5 27c6 3 11 9 15 17C27 26 40 11 56 4" />
    </svg>
  )
}

/** Someone who doesn't agree gets a person, not a dead end. */
function Ask({ caseId, index, close }: { caseId: string; index: number; close: () => void }) {
  const box = useRef<HTMLDialogElement>(null)
  const [text, setText] = useState("")
  const [state, setState] = useState<"" | "sent" | "failed">("")
  const [sending, start] = useTransition()

  useEffect(() => {
    box.current!.showModal()
  }, [])
  const send = () =>
    start(async () => {
      try {
        await sendMessage(caseId, `About the agreement “${AGREEMENTS[index].title}”: ${text.trim()}`)
        setState("sent")
      } catch {
        setState("failed")
      }
    })

  return (
    <dialog ref={box} className={styles.ask} aria-labelledby="ask-title" onClose={close}>
      {state === "sent" ? (
        <>
          <h2 id="ask-title">We’ve got your message.</h2>
          <p>
            We reply within one business day, in <Link href="/portal/messages">your messages</Link>. Nothing has been signed, and you can come back to this page any time.
          </p>
        </>
      ) : (
        <>
          <h2 id="ask-title">Let’s talk about it.</h2>
          <p>We can only start once you’ve agreed to all six. Tell us what’s holding you back on this one, and our team will get back to you.</p>
          <textarea aria-label="Your message" rows={4} maxLength={2000} value={text} onChange={(event) => setText(event.target.value)} />
          {state === "failed" ? (
            <p className={styles.error} role="alert">
              We couldn’t send that. Please try again.
            </p>
          ) : null}
          <button type="button" className={styles.yes} onClick={send} disabled={sending || !text.trim()}>
            {sending ? "Sending…" : "Send to our team"}
          </button>
        </>
      )}
      <button type="button" className={styles.no} onClick={() => box.current!.close()}>
        Back to the page
      </button>
    </dialog>
  )
}
