"use client"
import Link from "next/link"
import { useEffect, useRef, type ReactNode } from "react"
import styles from "./invitation.module.css"

type Props =
  | { sealed: true }
  | {
      sealed?: false
      priceLabel: string
      priceCents: number
      children: ReactNode
    }

export function Invitation(props: Props) {
  const root = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDialogElement>(null)
  const sealed = !!props.sealed
  useEffect(() => {
    if (
      matchMedia("(prefers-reduced-motion: reduce), (max-height: 520px)")
        .matches
    )
      return
    let disposed = false
    let stop: (() => void) | undefined
    const node = root.current!
    async function start() {
      const family = getComputedStyle(node.querySelector(".amt")!).fontFamily
      const [scene] = await Promise.all([
        import("./scene"),
        document.fonts.load("600 80px " + family),
        document.fonts.load("500 40px " + family),
        document.fonts.ready,
      ])
      if (!disposed) stop = scene.mount(node, sealed)
    }
    start().catch(() => {})
    return () => {
      disposed = true
      stop?.()
    }
  }, [sealed])
  return (
    <div className={styles.scene} ref={root} data-sealed={sealed}>
      <canvas id="gl" aria-hidden="true" />
      <header className="top">
        <Link className="lg" href="/" aria-label="Gun License NYC home">
          <svg
            viewBox="0 0 48 48"
            width="32"
            height="32"
            fill="none"
            aria-hidden="true"
          >
            <path
              fill="currentColor"
              d="M5.64 25.92H7.8Q8.16 25.92 8.16 26.28V31.2Q8.16 39.84 16.8 39.84H31.2Q39.84 39.84 39.84 31.2V26.28Q39.84 25.92 40.2 25.92H42.36Q42.72 25.92 42.72 26.28V31.2Q42.72 42.72 31.2 42.72H16.8Q5.28 42.72 5.28 31.2V26.28Q5.28 25.92 5.64 25.92ZM5.64 22.08H7.8Q8.16 22.08 8.16 21.72V16.8Q8.16 8.16 16.8 8.16H31.2Q39.84 8.16 39.84 16.8V21.72Q39.84 22.08 40.2 22.08H42.36Q42.72 22.08 42.72 21.72V16.8Q42.72 5.28 31.2 5.28H16.8Q5.28 5.28 5.28 16.8V21.72Q5.28 22.08 5.64 22.08Z"
            ></path>
            <g stroke="#D3B36B" strokeWidth="2.4" strokeLinecap="round">
              <path d="M26.15 12.93A11.28 11.28 0 0 1 33.87 18.53"></path>
              <path d="M35.2 22.62A11.28 11.28 0 0 1 32.25 31.69"></path>
              <path d="M28.77 34.22A11.28 11.28 0 0 1 19.23 34.22"></path>
              <path d="M15.75 31.69A11.28 11.28 0 0 1 12.8 22.62"></path>
              <path d="M14.13 18.53A11.28 11.28 0 0 1 21.85 12.93"></path>
            </g>
            <g stroke="currentColor" strokeWidth="1.34" strokeLinecap="round">
              <circle cx="24" cy="24" r="4.8"></circle>
              <path d="M24 15.84V21.36M32.16 24H26.64M24 32.16V26.64M15.84 24H21.36"></path>
            </g>
            <circle cx="24" cy="24" r="1.1" fill="#D3B36B"></circle>
          </svg>
          <span>Gun License NYC</span>
        </Link>
        <Link href="/contact">Talk to us</Link>
      </header>

      {props.sealed ? (
        <>
          <section className="face" id="paid" aria-hidden="true">
            <div className="in">
              <p className="amt">Paid</p>
              <h2 id="head2">
                <span>Thank you.</span>
              </h2>
            </div>
          </section>
          <section className="end" id="end" aria-live="polite">
            <h2>
              Sealed. Your case
              <br />
              is open.
            </h2>
            <a className="solid" href="/portal">
              Open my case
            </a>
          </section>
        </>
      ) : (
        <>
          <section
            className="face"
            id="face"
            data-testid="pricing-plan"
            data-cents={props.priceCents}
          >
            <div className="in">
              <p className="amt">{props.priceLabel}</p>
              <h1 id="head">
                Full concierge, from first form to final interview.
              </h1>
              <Link
                prefetch
                className="cta"
                id="cta"
                href="/portal/enroll?package=full_concierge"
              >
                Continue to payment
              </Link>
              <p className="sub">
                Paid once, in full.{" "}
                <button
                  type="button"
                  onClick={() => sheet.current?.showModal()}
                >
                  What’s included
                </button>
              </p>
            </div>
          </section>
          <dialog
            ref={sheet}
            aria-labelledby="included-title"
            className="sheet"
          >
            <button
              className="x"
              aria-label="Close"
              onClick={() => sheet.current?.close()}
            >
              ×
            </button>
            <h2 id="included-title">What’s included</h2>
            {props.children}
          </dialog>
        </>
      )}
      <p className="law" id="law">
        City, State, course and notary fees are separate. You submit your own
        application. We are not a law firm or part of the NYPD.
      </p>
    </div>
  )
}
