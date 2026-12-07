import Link from "next/link"
import BrandLogo from "@/components/brand/BrandLogo"
import { AgGoldDust } from "./ag-gold-dust"
import { AgSignupCard } from "./ag-signup-card"
import styles from "./armed-guard.module.css"

export function AgCheckoutHero() {
  return <section className={styles.checkoutHero}>
    <AgGoldDust />
    <header className={styles.miniHeader}><div>
      <BrandLogo tone="light" size="md" motion="none" />
      <span>Have an account? <Link href="/auth/login?redirect=%2Fportal%2Farmed-guard">Sign in</Link></span>
    </div></header>
    <div className={styles.heroContent}>
      <h1>Start your armed guard <span>application.</span></h1>
      <p className={styles.heroLead}>Create your account, pay, and start your intake today. Our team takes it from there with you.</p>
      <div className={styles.cardWrap}>
        <AgSignupCard />
        <div className={styles.beforePay}>
          <h2>Before you pay, check</h2>
          <ul><li><span>Your NYS security guard registration is current</span></li><li><span>Your employer has an NYPD gun custodian who will sponsor you. Unsure? <Link href="/contact">Ask us first</Link></span></li></ul>
        </div>
      </div>
      <ul className={styles.heroTrust}><li>Secure checkout by Stripe</li><li>Agency and training fees are separate</li><li>You submit your own application</li><li>Not affiliated with the NYPD or NYS</li></ul>
    </div>
  </section>
}
