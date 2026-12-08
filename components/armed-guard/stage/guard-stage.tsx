import type { ReactNode } from "react"
import Link from "next/link"
import BrandLogo from "@/components/brand/BrandLogo"
import { AgGoldDust } from "./gold-dust"
import { CardHead } from "./card-head"
import styles from "./stage.module.css"

export function GuardStage({ headerRight, headline, accent, lede, step, children }: {
  headerRight: ReactNode; headline: string; accent: string; lede: string; step: 1 | 2 | 3; children: ReactNode
}) {
  return <section className={styles.stage} data-guard-stage>
    <AgGoldDust />
    <header className={styles.miniHeader}><div>
      <BrandLogo tone="light" size="md" motion="none" />
      <div className={styles.headerRight}>{headerRight}</div>
    </div></header>
    <div className={styles.heroContent}>
      <h1>{headline} <span>{accent}</span></h1>
      <p className={styles.lede}>{lede}</p>
      <div className={styles.cardWrap}>
        <section id="signup" className={styles.card}>
          <CardHead step={step} />
          {children}
        </section>
        <div className={styles.glass}>
          {step === 1 ? <><h2>Before you pay, check</h2><ul className={styles.checkList}>
            <li>Your NYS security guard registration is current</li>
            <li>Your employer has an NYPD gun custodian who will sponsor you. Unsure? <Link href="/contact">Ask us first</Link></li>
          </ul></> : <><h2>{step === 3 ? "What happens now" : "After you pay"}</h2><ol className={styles.nextList} start={3}>
            <li><span><strong>Start your intake</strong> · your details, address history and employer</span></li>
            <li><span><strong>Our team reviews</strong> · your employer paperwork and the right application category</span></li>
            <li><span><strong>Your checklist opens</strong> · documents for your path, in order</span></li>
          </ol></>}
        </div>
      </div>
      <ul className={styles.trust}><li>Secure checkout by Stripe</li><li>Agency and training fees are separate</li><li>You submit your own application</li><li>Not affiliated with the NYPD or NYS</li></ul>
    </div>
  </section>
}
