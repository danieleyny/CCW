import Link from "next/link"
import { requireRole } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { hasRecentOtp } from "@/lib/armed-guard/identity"
import { GuardEnrollmentForm } from "@/components/portal/guard-enrollment-form"
import { GuardCheckoutButton } from "@/components/portal/guard-checkout-button"

export const metadata = { title: "Armed guard enrollment" }

export default async function ArmedGuardPage({ searchParams }: { searchParams: Promise<{ checkout?: string }> }) {
  const auth = await requireRole(["client"])
  const query = await searchParams
  const db = await createClient()
  const { data: enrollment } = await db.from("armed_guard_enrollments")
    .select("id, case_id, payment_id, status, employer_name")
    .eq("profile_id", auth.userId).order("created_at", { ascending: false }).limit(1).maybeSingle()

  if (!enrollment) {
    const [{ data: user }, { data: claims }] = await Promise.all([db.auth.getUser(), db.auth.getClaims()])
    const verified = user.user?.id === auth.userId && !!user.user.email && !user.user.phone &&
      claims?.claims.sub === auth.userId && hasRecentOtp(claims?.claims.amr)
    if (!verified) return <div className="space-y-4"><h1 className="text-2xl font-semibold">Armed guard enrollment</h1>
      <p>Please use the secure email link from your interest request to start enrollment.</p>
      <Link className="underline" href="/armed-guard-interest">Request a new sign-in link</Link></div>
    const admin = createAdminClient()
    const { data: lead } = await admin.from("clients").select("eligibility")
      .eq("email", user.user!.email!.trim().toLowerCase()).eq("signup_brand", "gln")
      .or(`profile_id.is.null,profile_id.eq.${auth.userId}`)
      .order("created_at", { ascending: false }).limit(1).maybeSingle()
    const payload = lead?.eligibility && typeof lead.eligibility === "object" && !Array.isArray(lead.eligibility)
      ? lead.eligibility.guard_interest : null
    const initial = payload && typeof payload === "object" && !Array.isArray(payload)
      ? Object.fromEntries(Object.entries(payload).filter((entry): entry is [string, string] => typeof entry[1] === "string")) : {}
    return <div className="mx-auto max-w-xl space-y-6"><h1 className="font-display text-3xl">Continue your armed guard request</h1>
      <p>Confirm these details, then continue to secure payment. The service fee is $1,000; government and training fees are separate.</p>
      <p className="text-sm text-text-mid">We&apos;ll review employer support and the appropriate application path. You submit your own application.</p>
      <GuardEnrollmentForm initial={initial} /></div>
  }

  if (enrollment.status === "paid") {
    const { data: intake } = await db.from("intake_sessions").select("completed_at").eq("case_id", enrollment.case_id).maybeSingle()
    return <div className="mx-auto max-w-xl space-y-4">
      <h1 className="font-display text-3xl">Welcome to your armed guard workspace</h1>
      <p>Your service payment is confirmed. {intake?.completed_at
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

  return <div className="mx-auto max-w-xl space-y-5">
    <h1 className="font-display text-3xl">Complete your armed guard enrollment</h1>
    <p>Service fee: <strong>$1,000</strong>, paid in full. Government and training fees are separate.</p>
    {query.checkout === "canceled" && <p>Checkout was canceled. No payment was taken.</p>}
    {query.checkout === "return" && <p role="status">We&apos;re confirming your payment. If it is still processing, please check back shortly.</p>}
    <p className="text-sm text-text-mid">Employer support and the correct application category may require review. You submit your own application.</p>
    <GuardCheckoutButton />
  </div>
}
