import Link from "next/link"
import { GuardSignInForm } from "@/components/marketing/guard-signin-form"
import styles from "./armed-guard.module.css"

export function AgSignupCard() {
  return <section id="signup" className={styles.signup} aria-labelledby="signup-title">
    <div className={styles.price}><strong>$1,000</strong><span>Service fee<br />paid upfront</span></div>
    <h2 id="signup-title">Create your account</h2>
    <p className={styles.signupIntro}>Next you&apos;ll pay, then start your intake. Have a code? Enter it at checkout.</p>
    {process.env.ARMED_GUARD_TEST_ONLY === "true" && <p className={styles.testNotice}>Checkout is currently in limited testing. Please contact us before enrolling.</p>}
    <GuardSignInForm />
    <div className={styles.signupLinks}><span>Have an account? <Link href="/auth/login?redirect=%2Fportal%2Farmed-guard">Sign in</Link></span><span>Employer? <Link href="/contact">Contact us</Link></span></div>
    <ul className={styles.trust}><li>Check your employer has an NYPD gun custodian first</li><li>Agency and training fees are paid separately</li><li>You submit your own applications</li><li>Not affiliated with the NYPD or NYS</li></ul>
  </section>
}
