import { GuardSignInForm } from "@/components/marketing/guard-signin-form"
import { getRequestBrandKey } from "@/lib/brand/server"
import { notFound } from "next/navigation"

export const metadata = {
  title: "Armed Guard Enrollment · Gun License NYC",
  robots: { index: false, follow: false },
}

export default async function ArmedGuardInterestPage() {
  if ((await getRequestBrandKey()) !== "gln") notFound()
  return (
    <main className="mx-auto max-w-3xl px-4 py-14 sm:px-6 sm:py-20">
      <p className="font-mono text-xs uppercase tracking-widest text-brass-deep">Gun License NYC · Armed guard</p>
      <h1 className="mt-4 font-display text-4xl leading-tight sm:text-5xl">Start your armed guard application.</h1>
      <p className="mt-5 max-w-2xl text-lg text-text-mid">Create your account, complete payment, and continue to your personal application workspace.</p>
      <div className="my-8 rounded-xl border border-brass/30 bg-brass/5 p-5">
        <p className="font-semibold">Service fee: $1,000, paid upfront</p>
        <p className="mt-1 text-sm text-text-mid">Government, training, and other third-party fees are separate. We&apos;ll email you a secure link to set up your account and continue to payment.</p>
      </div>
      <section className="rounded-xl border border-hairline bg-card p-5 sm:p-8">
        <h2 className="font-display text-2xl">Create your account</h2>
        <p className="mb-4 mt-2 text-sm text-text-mid">Enter your email to receive a secure verification link. You&apos;ll set your password next.</p>
        <GuardSignInForm />
        <p className="mt-5 text-sm">Already have an account? <a className="underline" href="/auth/login?redirect=%2Fportal%2Farmed-guard">Sign in</a>.</p>
      </section>
      <p className="mt-8 text-xs leading-relaxed text-text-mid">Gun License NYC is a private document-preparation and case-management service, not a law firm or government agency. You control and submit your own application. The licensing authorities make all decisions.</p>
    </main>
  )
}
