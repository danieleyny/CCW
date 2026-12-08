import Link from "next/link"
import { GuardSignInForm } from "@/components/marketing/guard-signin-form"
import { MorphBody } from "@/components/armed-guard/stage/morph-body"
import styles from "./armed-guard.module.css"

export function AgSignupCard() {
  return <MorphBody stateKey="signup">
    <h2 id="signup-title">Create your account</h2>
    <p className={styles.signupIntro}>About a minute. Payment is the next screen. Have a code? Enter it at checkout.</p>
    {process.env.ARMED_GUARD_TEST_ONLY === "true" && <p className={styles.testNotice}>Checkout is currently in limited testing. Please contact us before enrolling.</p>}
    <GuardSignInForm />
    <div data-fade-leave className={styles.signupLinks}><span>Have an account? <Link href="/auth/login?redirect=%2Fportal%2Farmed-guard">Sign in</Link></span><span>Employer? <Link href="/contact">Contact us</Link></span></div>
    <p data-fade-leave className={styles.secureCheckout}>Secure checkout by Stripe on the next step</p>
  </MorphBody>
}
