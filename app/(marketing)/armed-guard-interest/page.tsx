import { ArmedGuardInterestForm } from "@/components/marketing/armed-guard-interest-form"
import { GuardSignInForm } from "@/components/marketing/guard-signin-form"
import { getRequestBrandKey } from "@/lib/brand/server"
import { notFound } from "next/navigation"

export const metadata = {
  title: "Armed Guard Licensing Interest · Gun License NYC",
  robots: { index: false, follow: false },
}

export default async function ArmedGuardInterestPage() {
  if ((await getRequestBrandKey()) !== "gln") notFound()
  return (
    <main className="mx-auto max-w-3xl px-4 py-14 sm:px-6 sm:py-20">
      <p className="font-mono text-xs uppercase tracking-widest text-brass-deep">Gun License NYC · Armed guard</p>
      <h1 className="mt-4 font-display text-4xl leading-tight sm:text-5xl">Let’s plan your next step.</h1>
      <p className="mt-5 max-w-2xl text-lg text-text-mid">Tell us a little about your security work so our team can review the appropriate licensing path and explain the process.</p>
      <div className="my-8 rounded-xl border border-brass/30 bg-brass/5 p-5">
        <p className="font-semibold">Service fee: $1,000, paid upfront</p>
        <p className="mt-1 text-sm text-text-mid">Government, training, and other third-party fees are separate. After you submit this form, we&apos;ll email you a secure link to continue to enrollment and payment.</p>
      </div>
      <section className="rounded-xl border border-hairline bg-card p-5 sm:p-8">
        <h2 className="font-display text-2xl">Start with a few details</h2>
        <p className="mb-6 mt-2 text-sm text-text-mid">Submitting this form does not charge you or create an NYPD application.</p>
        <ArmedGuardInterestForm />
      </section>
      <section className="mt-6 rounded-xl border border-hairline bg-card p-5 sm:p-8">
        <h2 className="font-display text-2xl">Already started?</h2>
        <p className="mb-4 mt-2 text-sm text-text-mid">Get a fresh secure sign-in link to return to your guard enrollment.</p>
        <GuardSignInForm />
      </section>
      <p className="mt-8 text-xs leading-relaxed text-text-mid">Gun License NYC is a private document-preparation and case-management service, not a law firm or government agency. You control and submit your own application. The licensing authorities make all decisions.</p>
    </main>
  )
}
