"use client"

import Image from "next/image"
import Link from "next/link"
import { useEffect, useRef, type CSSProperties } from "react"
import { YAD_LOCATION, YAD_LOCATIONS, YAD_NAME } from "@/content/training/yad"
import { trackEvent } from "@/lib/analytics"
import styles from "./LicensePath.module.css"

const ART = "/home/license-path"
const STEPS = [
  { title: "16 hours", detail: "In the classroom", art: "classroom", width: 480, height: 427 },
  { title: "2 hours", detail: "On the range", art: "range", width: 433, height: 480 },
  { title: "Certificate", detail: "Course complete", art: "certificate", width: 480, height: 339 },
  { title: "Your license", detail: "You apply, we guide you" },
] as const
/** How far along the path each step lights up. */
const REACHED = [0.06, 0.3, 0.54, 0.9]

const clamp = (value: number) => Math.min(1, Math.max(0, value))

/** A dotted line that draws itself while --p goes from one value to the other. */
function Trail({ id, wide, box, d, from, to }: { id: string; wide?: boolean; box: string; d: string; from: number; to: number }) {
  return (
    <svg className={wide ? styles.trailWide : styles.trailTall} viewBox={box} preserveAspectRatio="none" aria-hidden="true">
      <mask id={id} maskUnits="userSpaceOnUse" x="-20" y="-20" width="1240" height="900">
        <path className={styles.reveal} style={{ "--from": from, "--to": to } as CSSProperties} d={d} pathLength={1} />
      </mask>
      <path className={styles.dots} d={d} mask={`url(#${id})`} />
    </svg>
  )
}

/**
 * How the training becomes a license, and the way into the YAD class finder.
 * Everything is readable without JavaScript. With it, the path draws itself
 * once as the section scrolls into view; it never rewinds.
 */
export default function LicensePath({ id = "training" }: { id?: string }) {
  const root = useRef<HTMLElement>(null)

  useEffect(() => {
    const section = root.current!
    const calm = matchMedia("(prefers-reduced-motion: reduce)")
    if (calm.matches) return
    let shown = 0
    let goal = 0
    let frame = 0
    let near = false

    const draw = () => {
      shown += (goal - shown) * 0.055
      if (goal - shown < 0.002) shown = goal
      section.style.setProperty("--p", shown.toFixed(4))
      section.dataset.step = String(REACHED.filter((at) => shown >= at).length)
      frame = near && shown < goal ? requestAnimationFrame(draw) : 0
    }
    const measure = () => {
      const { top, height } = section.getBoundingClientRect()
      goal = Math.max(goal, clamp((innerHeight * 0.8 - top) / Math.min(height * 0.72, innerHeight * 0.72)))
      if (near && !frame && shown < goal) frame = requestAnimationFrame(draw)
    }
    const watch = new IntersectionObserver((entries) => {
      // A fast scroll can deliver "left" and "arrived" together. The last one is true.
      near = entries[entries.length - 1].isIntersecting
      section.toggleAttribute("data-live", near)
      measure()
    })
    const lean = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return
      const area = section.getBoundingClientRect()
      section.style.setProperty("--mx", ((event.clientX - area.left) / area.width - 0.5).toFixed(3))
      section.style.setProperty("--my", ((event.clientY - area.top) / area.height - 0.5).toFixed(3))
    }
    section.style.setProperty("--p", "0")
    section.dataset.step = "0"
    watch.observe(section)
    addEventListener("scroll", measure, { passive: true })
    addEventListener("resize", measure)
    section.addEventListener("pointermove", lean)
    return () => {
      cancelAnimationFrame(frame)
      watch.disconnect()
      removeEventListener("scroll", measure)
      removeEventListener("resize", measure)
      section.removeEventListener("pointermove", lean)
      section.style.removeProperty("--p")
      delete section.dataset.step
    }
  }, [])

  return (
    <section
      ref={root}
      id={id}
      className={styles.section}
      data-header="dark"
      data-step="4"
      aria-labelledby="license-path-title"
    >
      <picture className={styles.city}>
        <source media="(min-width: 900px)" srcSet={`${ART}/city-wide.webp`} />
        {/* Two crops of one picture, so next/image does not fit. */}
        <img src={`${ART}/city-tall.webp`} alt="" loading="lazy" decoding="async" />
      </picture>
      <div className={styles.shade} aria-hidden="true" />
      <div className={styles.motes} aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => (
          <i key={i} />
        ))}
      </div>

      <div className={styles.inner}>
        <header className={styles.head}>
          <p className={styles.partners}>
            Gun License NYC <i aria-hidden="true" /> <b>{YAD_NAME}</b>
          </p>
          <h2 id="license-path-title">From first class to carry license.</h2>
          <p className={styles.lede}>The 18-hour concealed carry course New York asks for, taught near you.</p>
        </header>

        <div className={styles.stage}>
          <Trail
            id="trail-tall-1"
            from={0}
            to={0.55}
            box="0 0 358 250"
            d="M50 44C90 20 130 82 179 58S270 20 305 44"
          />
          <Trail id="trail-tall-2" from={0.6} to={0.9} box="0 0 358 250" d="M334 146C344 176 316 200 262 204" />
          <Trail
            id="trail-wide"
            wide
            from={0}
            to={0.92}
            box="0 0 1100 400"
            d="M90 200C170 120 240 280 320 200S470 110 550 196C606 256 650 196 640 92"
          />
          <ol className={styles.steps}>
            {STEPS.map((step, i) => (
              <li key={step.title} data-n={i + 1}>
                {"art" in step ? (
                  <Image src={`${ART}/${step.art}.webp`} alt="" width={step.width} height={step.height} sizes="200px" />
                ) : null}
                <b>{step.title}</b>
                <span>{step.detail}</span>
              </li>
            ))}
          </ol>
          <div className={styles.hand} aria-hidden="true">
            <Image src={`${ART}/license-in-hand.webp`} alt="" width={1200} height={1092} sizes="(min-width: 900px) 58vw, 450px" />
            <span className={styles.shine} />
          </div>
        </div>

        <div className={styles.go} data-own-cta>
          <nav aria-labelledby={`${id}-where`}>
            <p id={`${id}-where`}>Choose where to train</p>
            <ul>
              {YAD_LOCATIONS.filter((key) => YAD_LOCATION[key].enabled).map((key) => (
                <li key={key}>
                  <Link href={`/yad?train=${key}`} onClick={() => trackEvent("yad_promo_clicked", { to: key })}>
                    <Image src={`${ART}/place-${key}.webp`} alt="" width={480} height={400} sizes="200px" />
                    <span>
                      <b>{key === "yours" ? "Your place" : YAD_LOCATION[key].name}</b>
                      <small>{key === "yours" ? "Home or office" : YAD_LOCATION[key].detail}</small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <Link className={styles.cta} href="/yad" onClick={() => trackEvent("yad_promo_clicked", { to: "any" })}>
            Find my class
          </Link>
          <p className={styles.fine}>The class is one step. The NYPD decides on NYC licenses.</p>
        </div>
      </div>
    </section>
  )
}
