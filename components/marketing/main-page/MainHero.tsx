import Image from "next/image"
import type { ReactNode } from "react"
import styles from "./main.module.css"

const TRAIL = "M8 250C120 250 96 96 220 112S330 236 410 150S470 44 512 30"

/** The dotted path from the homepage, with a light travelling along it. */
function Trail() {
  return (
    <svg className={styles.trail} viewBox="0 0 520 280" preserveAspectRatio="none" aria-hidden="true">
      <path d={TRAIL} />
      <circle className={styles.stop} cx="8" cy="250" r="7" />
      <circle className={styles.stop} cx="512" cy="30" r="7" />
      <circle className={styles.spark} r="6">
        <animateMotion dur="7s" repeatCount="indefinite" path={TRAIL} keyPoints="0;1;1" keyTimes="0;0.7;1" calcMode="linear" />
      </circle>
    </svg>
  )
}

/**
 * The light opening shared by the four main pages. It matches the homepage:
 * a small gold tag, a serif headline, and either the city or the dotted path.
 */
export function MainHero({
  tag,
  title,
  lede,
  art = "trail",
}: {
  tag: string
  title: string
  lede: ReactNode
  art?: "city" | "trail"
}) {
  return (
    <header className={styles.hero}>
      <div className={`${styles.wrap} ${styles.heroGrid}`}>
        <div>
          <p className={styles.tag}>{tag}</p>
          <h1>{title}</h1>
          <p className={styles.lede}>{lede}</p>
        </div>
        {art === "city" ? (
          <Image
            className={styles.city}
            src="/images/marketing/hero-nyc-guided-path-v2.webp"
            alt=""
            width={1200}
            height={960}
            sizes="(min-width: 800px) 46vw, 108vw"
            priority
          />
        ) : (
          <Trail />
        )}
      </div>
    </header>
  )
}
