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

/** The gold seal's center and size on license-in-hand-2.webp, as shares of its width and height. */
const SEAL = { x: 0.2125, y: 0.3515, size: 0.079 }
/** Where the phone's path slips under the card's right edge. */
const EDGE = { x: 0.585, y: 0.16 }
/** The path arrives here on --p, and the seal is stamped. */
const ARRIVED = REACHED[3]
/** The path waits at the certificate until the card can be seen, then plays to the end by itself. */
const WAIT = REACHED[2]

const clamp = (value: number) => Math.min(1, Math.max(0, value))

/** A dotted line that draws itself while --p goes from one value to the other. The effect aims its end at the card. */
function Trail({ id, wide, box, d, from, to }: { id: string; wide?: boolean; box: string; d: string; from: number; to: number }) {
  return (
    <svg className={wide ? styles.trailWide : styles.trailTall} data-from={from} data-to={to} viewBox={box} preserveAspectRatio="none" aria-hidden="true">
      <mask id={id} maskUnits="userSpaceOnUse" x="-20" y="-20" width="1240" height="900">
        <path className={styles.reveal} style={{ "--from": from, "--to": to } as CSSProperties} d={d} pathLength={1} />
      </mask>
      <path className={styles.dots} d={d} mask={`url(#${id})`} />
    </svg>
  )
}

function Seal() {
  return (
    <div className={styles.seal}>
      <i className={styles.ring} />
      <i className={styles.ring} />
      {Array.from({ length: 12 }, (_, i) => (
        <i key={i} className={styles.ray} style={{ "--turn": `${i * 30}deg` } as CSSProperties} />
      ))}
      <svg viewBox="0 0 100 100">
        <defs>
          <linearGradient id="license-seal" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#B97F22" />
            <stop offset=".35" stopColor="#F7DE9A" />
            <stop offset=".6" stopColor="#D49B38" />
            <stop offset="1" stopColor="#A86F1A" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r="42" fill="url(#license-seal)" />
        {/* The scalloped edge: 22 round beads. */}
        <circle
          cx="50"
          cy="50"
          r="41"
          fill="none"
          stroke="url(#license-seal)"
          strokeWidth="13"
          strokeLinecap="round"
          pathLength={22}
          strokeDasharray="0.01 0.99"
        />
        <circle cx="50" cy="50" r="32" fill="none" stroke="#FFF3CF" strokeWidth="2" />
        <path d="M35 51l11 11 20-25" fill="none" stroke="#FFF8E2" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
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
    const stage = section.querySelector<HTMLElement>(`.${styles.stage}`)!
    const hand = section.querySelector<HTMLElement>(`.${styles.hand}`)!
    const picture = hand.querySelector("img")!
    const spark = section.querySelector<HTMLElement>(`.${styles.spark}`)!
    const trails = [...section.querySelectorAll<SVGSVGElement>("svg[data-to]")].map((svg) => ({
      svg,
      line: svg.querySelector<SVGPathElement>("mask path")!,
      from: Number(svg.dataset.from),
      to: Number(svg.dataset.to),
      left: 0,
      top: 0,
      scale: 1,
      length: 0,
    }))

    /** Aim the end of the path at the card, wherever this screen puts it. */
    const aim = () => {
      const [, last, wide] = trails
      const area = stage.getBoundingClientRect()
      for (const trail of trails) {
        const box = trail.svg.getBoundingClientRect()
        if (!box.width) {
          trail.length = 0
          continue
        }
        trail.left = box.left - area.left
        trail.top = box.top - area.top
        trail.scale = box.width / trail.svg.viewBox.baseVal.width
      }
      const on = (trail: (typeof trails)[number], at: { x: number; y: number }) => [
        (hand.offsetLeft + at.x * picture.offsetWidth - trail.left) / trail.scale,
        hand.offsetTop + at.y * picture.offsetHeight - trail.top,
      ]
      const trail = wide.svg.getBoundingClientRect().width ? wide : last
      const [x, y] = on(trail, SEAL)
      let d: string
      if (trail === wide) {
        // Out of the certificate, a dip, then up into the seal from below.
        const end = y + (SEAL.size / 2) * picture.offsetWidth + 7
        d = `M90 200C170 120 240 280 320 200S470 110 550 196C590 246 ${x - 34} 300 ${x - 6} 190C${x + 12} 120 ${x + 6} ${end + 60} ${x} ${end}`
      } else {
        // Down from the certificate and under the card. Only the spark is seen crossing it.
        const [edgeX, edgeY] = on(trail, EDGE)
        d = `M334 146C348 ${edgeY - 4} ${edgeX + 40} ${edgeY + 14} ${edgeX} ${edgeY}C${edgeX - 60} ${edgeY - 20} ${x + 60} ${y - 24} ${x} ${y}`
      }
      trail.svg.querySelectorAll("path").forEach((path) => path.setAttribute("d", d))
      for (const each of trails) if (each.svg.getBoundingClientRect().width) each.length = each.line.getTotalLength()
    }
    const sized = new ResizeObserver(aim)
    sized.observe(stage)
    const calm = matchMedia("(prefers-reduced-motion: reduce)")
    if (calm.matches) return () => sized.disconnect()
    let shown = 0
    let goal = 0
    let frame = 0
    let near = false
    let last = 0

    /** The light at the head of the path. */
    const lead = () => {
      const trail = trails.find(({ from, to, length }) => length && shown > from && shown < to)
      spark.style.opacity = trail ? "1" : "0"
      if (!trail) return
      const at = trail.line.getPointAtLength(((shown - trail.from) / (trail.to - trail.from)) * trail.length)
      spark.style.transform = `translate(${trail.left + at.x * trail.scale}px, ${trail.top + at.y}px)`
    }
    const draw = (now: number) => {
      const seconds = last ? Math.min(0.05, (now - last) / 1000) : 0.016
      last = now
      const pace = shown < WAIT ? Math.min(0.55, Math.max(0.16, (goal - shown) * 3.3)) : 0.32
      shown = Math.min(goal, shown + pace * seconds)
      section.style.setProperty("--p", shown.toFixed(4))
      section.dataset.step = String(REACHED.filter((at) => shown >= at).length)
      if (shown >= ARRIVED) section.dataset.landed = ""
      lead()
      frame = near && shown < goal ? requestAnimationFrame(draw) : 0
      if (!frame) last = 0
    }
    const measure = () => {
      const { top, height } = section.getBoundingClientRect()
      const scrolled = clamp((innerHeight * 0.8 - top) / Math.min(height * 0.72, innerHeight * 0.72))
      const seal = hand.offsetTop + SEAL.y * picture.offsetHeight
      const inView = stage.getBoundingClientRect().top + Math.max(seal + 40, 150) < innerHeight * 0.86
      goal = inView ? 1 : Math.max(goal, Math.min(scrolled, WAIT))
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
      sized.disconnect()
      watch.disconnect()
      removeEventListener("scroll", measure)
      removeEventListener("resize", measure)
      section.removeEventListener("pointermove", lean)
      section.style.removeProperty("--p")
      delete section.dataset.step
      delete section.dataset.landed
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
          <Trail id="trail-tall-2" from={0.6} to={ARRIVED} box="0 0 358 250" d="M334 146C344 176 316 200 262 204" />
          <Trail
            id="trail-wide"
            wide
            from={0}
            to={ARRIVED}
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
            <Image src={`${ART}/license-in-hand-2.webp`} alt="" width={1200} height={1092} sizes="(min-width: 900px) 58vw, 450px" />
            <Seal />
            <span className={styles.shine} />
          </div>
          <i className={styles.spark} aria-hidden="true" />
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
