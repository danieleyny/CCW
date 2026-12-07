import Link from "next/link"
import { GuardSignInForm } from "@/components/marketing/guard-signin-form"
import styles from "./armed-guard.module.css"

export function AgSignupCard() {
  return <section id="signup" className={styles.signup} aria-labelledby="signup-title">
    <div className={styles.priceRow}>
      <div className={styles.price}><strong>$1,000</strong><span>Service fee<br />paid upfront</span></div>
      <ul className={styles.priceBenefits}><li>Checklist, prep and review</li><li>Employer paperwork coordinated</li><li>Tracking through every step</li></ul>
    </div>
    <div className={styles.progress} aria-label="Enrollment steps"><span data-active="true"><b>1</b>Create account</span><i aria-hidden="true" /><span><b>2</b>Pay</span><i aria-hidden="true" /><span><b>3</b>Start intake</span></div>
    <h2 id="signup-title">Create your account</h2>
    <p className={styles.signupIntro}>About a minute. Payment is the next screen. Have a code? Enter it at checkout.</p>
    {process.env.ARMED_GUARD_TEST_ONLY === "true" && <p className={styles.testNotice}>Checkout is currently in limited testing. Please contact us before enrolling.</p>}
    <GuardSignInForm />
    <div className={styles.signupLinks}><span>Have an account? <Link href="/auth/login?redirect=%2Fportal%2Farmed-guard">Sign in</Link></span><span>Employer? <Link href="/contact">Contact us</Link></span></div>
    <p className={styles.secureCheckout}>Secure checkout by Stripe on the next step</p>
  </section>
}
