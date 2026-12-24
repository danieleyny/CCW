"use client"

import { useEffect, useRef, type ReactNode } from "react"
import { brand } from "@/config/brand"
import { YAD_CONSENT, YAD_NAME, YAD_STATES, type YadLocation } from "@/content/training/yad"
import { startFlow } from "./flow"
import "./yad.css"

const SEAL =
  "M24 3l4.6 3.5 5.7-.8 2.3 5.3 5.3 2.3-.8 5.7L44.600 24l-3.500 4.600.8 5.700-5.300 2.300-2.300 5.300-5.700-.8L24 45l-4.600-3.900-5.700.8-2.300-5.300-5.300-2.300.8-5.700L3.400 24l3.500-5-.8-5.700 5.300-2.300 2.300-5.300 5.700.8z"
const SEALS: { title: string; detail: string; icon: ReactNode }[] = [
  {
    title: "Certified",
    detail: "Instructors",
    icon: (
      <>
        <circle cx="24" cy="24" r="9" />
        <circle cx="24" cy="24" r="4" />
        <path d="M24 12v5M24 31v5M12 24h5M31 24h5" />
      </>
    ),
  },
  {
    title: "Safety first",
    detail: "In every class",
    icon: (
      <>
        <path d="M24 14l9 3.500v7c0 5.500-4 8.500-9 10.500-5-2-9-5-9-10.500v-7z" />
        <path d="M20 24.500l3 3 5.500-6" />
      </>
    ),
  },
  {
    title: "Licensed",
    detail: "And insured",
    icon: (
      <>
        <rect x="14" y="16" width="20" height="16" rx="2.500" />
        <path d="M18 21.500h12M18 26.500h6" />
        <circle cx="29.500" cy="27" r="1.800" />
      </>
    ),
  },
  {
    title: "Compliant",
    detail: "By the book",
    icon: (
      <>
        <path d="M24 14v20M17 34h14M15 18h18M15 18l-3.500 8h7zM33 18l-3.500 8h7z" />
      </>
    ),
  },
]
const INCLUDED: { title: string; icon: ReactNode }[] = [
  {
    title: "Range fees",
    icon: (
      <>
        <path d="M8 40V14l16-7 16 7v26M8 22h32M16 40V29h16v11" />
      </>
    ),
  },
  {
    title: "Firearm use",
    icon: (
      <>
        <rect x="7" y="16" width="34" height="23" rx="4" />
        <path d="M18 16v-5h12v5M7 27h34M15 25v5M33 25v5" />
      </>
    ),
  },
  {
    title: "Ammunition",
    icon: (
      <>
        <path d="M10 40V22c0-6 2-9 4-12 2 3 4 6 4 12v18zM20 40V22c0-6 2-9 4-12 2 3 4 6 4 12v18zM30 40V22c0-6 2-9 4-12 2 3 4 6 4 12v18zM10 32h8M20 32h8M30 32h8" />
      </>
    ),
  },
  {
    title: "Targets",
    icon: (
      <>
        <circle cx="24" cy="24" r="16" />
        <circle cx="24" cy="24" r="9.500" />
        <circle className="f" cx="24" cy="24" r="3" />
      </>
    ),
  },
  {
    title: "Ear protection",
    icon: (
      <>
        <path d="M11 27v-4a13 13 0 0126 0v4" />
        <rect x="7" y="25" width="9" height="15" rx="4" />
        <rect x="32" y="25" width="9" height="15" rx="4" />
      </>
    ),
  },
  {
    title: "Eye protection",
    icon: (
      <>
        <rect x="5" y="18" width="16" height="13" rx="5" />
        <rect x="27" y="18" width="16" height="13" rx="5" />
        <path d="M21 22c2-1.500 4-1.500 6 0" />
      </>
    ),
  },
]
const PLACES = [
  { art: "manhattan", name: "Manhattan", detail: "Financial District" },
  { art: "brooklyn", name: "Brooklyn", detail: "Midwood" },
  { art: "shore", name: "New Jersey", detail: "Long Branch" },
  { art: "door", name: "Your place", detail: "No extra cost" },
]
const TABS = [
  ["ab1", "The academy"],
  ["ab2", "Included"],
  ["ab3", "Where"],
] as const

function Back() {
  return (
    <button type="button" className="tx bk" data-back>
      Back
    </button>
  )
}

/** One question: a heading and a list the flow fills in. */
function Question({
  step,
  title,
  grid = false,
  first = false,
  children,
}: {
  step: string
  title: string
  grid?: boolean
  first?: boolean
  children?: ReactNode
}) {
  return (
    <section className={first ? "s on in" : "s"} data-s={step}>
      <div className="pn">
        <h2 tabIndex={-1}>{title}</h2>
        {children}
        <div className="op" id={`yad-${step}`} data-g={grid || undefined} />
        <Back />
      </div>
    </section>
  )
}

function About({ step, title, children }: { step: (typeof TABS)[number][0]; title: string; children: ReactNode }) {
  return (
    <section className="s ab" data-s={step}>
      <div className="pn">
        <div className="tb" role="group" aria-label="About YAD">
          {TABS.map(([id, label]) => (
            <button key={id} type="button" data-tab={id} aria-current={id === step ? "true" : undefined}>
              {label}
            </button>
          ))}
        </div>
        <h2 tabIndex={-1}>{title}</h2>
        {children}
        <button type="button" className="btn abk" data-back>
          Back to my class
        </button>
      </div>
    </section>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="fl">
      <span>{label}</span>
      {children}
    </label>
  )
}

/**
 * The YAD class finder: one question per screen, each with its own picture.
 * React renders the words once; flow.ts runs the questions and scene.ts draws
 * the pictures, so nothing here re-renders while the camera is moving.
 */
export function YadFlow({ train }: { train?: YadLocation }) {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => startFlow(root.current!), [])

  return (
    <div ref={root} className={train ? "yad is-still" : "yad no-about is-still"} data-train={train}>
      <div data-still aria-hidden="true">
        <div />
      </div>
      <canvas data-scene aria-hidden="true" />
      <canvas data-overlay aria-hidden="true" />
      <header>
        {/* A full page load: it also frees the picture memory. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a className="lg" href="/">
          <svg viewBox="0 0 48 48" width="32" height="32" fill="none" aria-hidden="true">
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
          <span>{brand.name}</span>
        </a>
        <button type="button" className="tx hb" data-about>
          About YAD
        </button>
      </header>
      <main>
        <section className={train ? "s land" : "s land on in"} data-s="land">
          <div className="hd">
            <h1 tabIndex={-1}>Your carry class, sorted.</h1>
            <p className="yd">
              with <b>{YAD_NAME}</b>
            </p>
          </div>
          <div className="pn">
            <button type="button" className="btn" data-start>
              Find my class
            </button>
            <button type="button" className="tx c" data-about>
              About {YAD_NAME}
            </button>
          </div>
        </section>

        <Question step="place" title="Where do you want to carry?" first={Boolean(train)}>
          <p className="at" id="yad-at" />
        </Question>
        <Question step="live" title="Where do you live?" />
        <Question step="kind" title="What do you need?" />
        <Question step="many" title="Who’s coming?" grid />
        <Question step="site" title="Where should we train you?" grid />

        <section className="s" data-s="addr">
          <form className="pn fa" noValidate>
            <h2 tabIndex={-1}>What’s the address?</h2>
            <p className="sub">YAD comes to you at no extra cost.</p>
            <Field label="Street address">
              <input
                id="yad-line1"
                autoComplete="address-line1"
                maxLength={160}
                required
                aria-describedby="yad-address-error"
              />
            </Field>
            <div className="g2">
              <Field label="Apt or floor">
                <input id="yad-line2" autoComplete="address-line2" maxLength={80} />
              </Field>
              <Field label="ZIP code">
                <input
                  id="yad-zip"
                  inputMode="numeric"
                  autoComplete="postal-code"
                  maxLength={5}
                  required
                  aria-describedby="yad-address-error"
                />
              </Field>
            </div>
            <div className="g2 w">
              <Field label="City">
                <input
                  id="yad-city"
                  autoComplete="address-level2"
                  maxLength={80}
                  required
                  aria-describedby="yad-address-error"
                />
              </Field>
              <Field label="State">
                <select id="yad-state" autoComplete="address-level1">
                  {YAD_STATES.map((state) => (
                    <option key={state}>{state}</option>
                  ))}
                </select>
              </Field>
            </div>
            <p className="er" id="yad-address-error" role="alert" />
            <button className="btn gd">Use this address</button>
            <p className="fine">Range time takes place at a range. YAD will confirm where.</p>
            <Back />
          </form>
        </section>

        <section className="s" data-s="form">
          <form className="pn" noValidate>
            <div className="sum">
              <h2 tabIndex={-1} id="yad-class">
                Your class
              </h2>
              <strong id="yad-price" />
              <p id="yad-summary" />
              <button type="button" className="tx in bk" data-back>
                Change
              </button>
            </div>
            <Field label="Name">
              <input id="yad-name" autoComplete="name" maxLength={120} required aria-describedby="yad-details-error" />
            </Field>
            <Field label="Email">
              <input
                id="yad-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                maxLength={254}
                required
                aria-describedby="yad-details-error"
              />
            </Field>
            <Field label="Mobile">
              <input
                id="yad-mobile"
                type="tel"
                autoComplete="tel"
                maxLength={40}
                required
                aria-describedby="yad-details-error"
              />
            </Field>
            <div className="trap" aria-hidden="true">
              <input id="yad-website" name="website" tabIndex={-1} autoComplete="off" />
            </div>
            <label className="ck">
              <input type="checkbox" id="yad-consent" required aria-describedby="yad-details-error" />
              <i />
              <span>{YAD_CONSENT}</span>
            </label>
            <p className="er" id="yad-details-error" role="alert" />
            <button className="btn gd">Send my request</button>
            <p className="fine">
              Free. You pay YAD directly for the class.{" "}
              <a href="/privacy" target="_blank">
                Privacy policy
              </a>
            </p>
          </form>
        </section>

        <section className="s done" data-s="done">
          <div className="pn">
            <svg className="ok" viewBox="0 0 64 64" aria-hidden="true">
              <circle cx="32" cy="32" r="29" />
              <path d="M19 33l9 9 18-20" />
            </svg>
            <h2 tabIndex={-1}>You’re all set.</h2>
            <p className="sub">
              We’ll introduce you to YAD by email. You’ll pick a date together and pay them directly.
            </p>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a className="btn" href="/">
              Done
            </a>
          </div>
        </section>

        <About step="ab1" title={YAD_NAME}>
          <p className="sub">Professional firearms training for New York City, Long Island and New Jersey</p>
          <div className="yr">
            <strong>30+</strong>
            <span>years of firearms experience, from the lead instructor</span>
          </div>
          <ul className="cr">
            {SEALS.map(({ title, detail, icon }) => (
              <li key={title}>
                <svg viewBox="0 0 48 48" aria-hidden="true">
                  <path className="sl" d={SEAL} />
                  <g>{icon}</g>
                </svg>
                <span>
                  <b>{title}</b>
                  <small>{detail}</small>
                </span>
              </li>
            ))}
          </ul>
          <p className="nt ld">
            <b>Lead instructor:</b> NRA certified, Range Safety Officer, NYPD dually qualified and NJ State Police
            qualified.
          </p>
        </About>

        <About step="ab2" title="It’s all in the price">
          <p className="sub">No experience needed.</p>
          <ul className="inc">
            {INCLUDED.map(({ title, icon }) => (
              <li key={title}>
                <svg viewBox="0 0 48 48" aria-hidden="true">
                  {icon}
                </svg>
                <b>{title}</b>
              </li>
            ))}
          </ul>
          <p className="nt">
            <b>You bring</b> your ID and closed-toe shoes.
          </p>
        </About>

        <About step="ab3" title="Train where it suits you">
          <ul className="wh">
            {PLACES.map(({ art, name, detail }) => (
              <li key={art}>
                <i>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img alt="" src={`/yad/spot-${art}.webp`} width={240} height={240} loading="lazy" />
                </i>
                <b>{name}</b>
                <small>{detail}</small>
              </li>
            ))}
          </ul>
          <p className="nt">
            <b>Plans change?</b> Refundable up to 48 hours before class, and easy to reschedule.
          </p>
          <p className="fine dis">
            {YAD_NAME} is an independent, licensed and insured training provider. You book with them and pay them
            directly. A class doesn’t mean a license will be issued: that decision belongs to the NYPD or New Jersey
            authorities.
          </p>
          <details className="legal">
            <summary>About {brand.name}</summary>
            <p>{brand.disclaimer}</p>
          </details>
        </About>
      </main>
    </div>
  )
}
