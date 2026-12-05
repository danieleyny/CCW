import Link from "next/link"
import { requireRole } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { hasRecentOtp } from "@/lib/armed-guard/identity"
import { GuardEnrollmentForm } from "@/components/portal/guard-enrollment-form"
import { GuardCheckoutCard } from "@/components/portal/armed-guard/guard-checkout-card"
import styles from "@/components/portal/armed-guard/guard-checkout.module.css"
import { GuardResumeButton } from "@/components/portal/guard-resume-button"

export const metadata = { title: "Armed guard enrollment" }

export default async function ArmedGuardPage({ searchParams }: { searchParams: Promise<{ checkout?: string }> }) {
  const auth = await requireRole(["client"])
  const query = await searchParams
  const db = await createClient()
  const { data: enrollment } = await db.from("armed_guard_enrollments")
    .select("id, case_id, payment_id, status, employer_name, discount_price_cents")
    .eq("profile_id", auth.userId).order("created_at", { ascending: false }).limit(1).maybeSingle()

  if (!enrollment) {
    const [{ data: user }, { data: claims }] = await Promise.all([db.auth.getUser(), db.auth.getClaims()])
    const verified = user.user?.id === auth.userId && !!user.user.email && !user.user.phone &&
      claims?.claims.sub === auth.userId && hasRecentOtp(claims?.claims.amr)
    if (!verified) return <div className="mx-auto max-w-xl space-y-4"><h1 className="font-display text-3xl">Armed guard enrollment</h1>
      <p>Continue setting up your armed guard account and payment. Government and training fees are separate.</p>
      <GuardResumeButton /></div>
    return <div className="mx-auto max-w-xl space-y-6"><h1 className="font-display text-3xl">Set up your armed guard account</h1>
      <p>Enter your name and choose a password, then continue to secure payment. The service fee is $1,000; government and training fees are separate.</p>
      <p className="text-sm text-text-mid">We&apos;ll review employer support and the appropriate application path. You submit your own application.</p>
      <GuardEnrollmentForm /></div>
  }

  if (enrollment.status === "paid") {
    const { data: intake } = await db.from("intake_sessions").select("completed_at").eq("case_id", enrollment.case_id).maybeSingle()
    return <div className="mx-auto max-w-xl space-y-4">
      <h1 className="font-display text-3xl">Welcome to your armed guard workspace</h1>
      <p>{enrollment.discount_price_cents === 0 ? "Your service fee has been waived. No payment was collected." : "Your service payment is confirmed."} {intake?.completed_at
        ? "Your intake is saved. Our team will review the employer paperwork and confirm the appropriate application category before preparing your checklist."
        : "Start your personal intake while our team reviews the employer paperwork and the appropriate application category."}</p>
      <p className="text-sm text-text-mid">Your employer cannot access your private information without the required consent. You submit your own application.</p>
      <div className="flex flex-wrap gap-4">
        <Link href="/portal/intake" className="inline-flex rounded-md bg-brass px-5 py-3 font-medium text-ink">{intake?.completed_at ? "Review your intake" : "Start your intake"}</Link>
        {intake?.completed_at && <Link href="/portal/messages" className="inline-flex items-center underline">Message our team</Link>}
      </div>
    </div>
  }

  if (enrollment.status === "review") return <div className="mx-auto max-w-xl space-y-4">
    <h1 className="font-display text-3xl">Your payment needs a review</h1>
    <p>Our team needs to check the payment before you continue. Please contact us and we&apos;ll help you with the next step.</p>
    <a href="mailto:gunlicensenyc@gmail.com" className="underline">Email Gun License NYC</a>
  </div>

  const testMode = process.env.ARMED_GUARD_TEST_ONLY === "true"
  const reservedPrice = enrollment.status === "checkout_started" ? enrollment.discount_price_cents ?? 100000 : null
  return <div className={styles.page}>
    <nav aria-label="Enrollment progress" className={styles.stepper}>
      <span className={`${styles.step} ${styles.stepDone}`}><i>✓</i> Account</span><span className={styles.connector} />
      <span className={`${styles.step} ${styles.stepNow}`} aria-current="step"><i>2</i> Payment</span><span className={styles.connector} />
      <span className={styles.step}><i>3</i> Intake</span><span className={styles.connector} />
      <span className={styles.step}><i>4</i> Checklist</span>
    </nav>
    <h1>Complete your armed guard enrollment</h1>
    <p className={styles.lead}>One payment unlocks your armed guard workspace. After payment is confirmed, you can start your intake while our team reviews the employer paperwork.</p>
    {testMode && <div role="status" className={styles.banner}><strong>Limited test checkout</strong>This checkout is open for a limited test. Enter the test code you were given.</div>}
    {query.checkout === "canceled" && <div role="status" className={`${styles.banner} ${styles.bannerNeutral}`}><strong>Checkout canceled</strong>No payment was taken. You can try again whenever you&apos;re ready.</div>}
    {query.checkout === "return" && <div role="status" className={`${styles.banner} ${styles.bannerInfo}`}><strong>Confirming your payment</strong>We&apos;re confirming your payment. Refresh this page in a minute if it hasn&apos;t updated.</div>}
    <GuardCheckoutCard testMode={testMode} processing={query.checkout === "return"} reservedPrice={reservedPrice} />
  </div>
}
