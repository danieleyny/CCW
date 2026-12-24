import Link from "next/link"
import { CheckCircle2 } from "lucide-react"
import { createClient } from "@/lib/supabase/server"
import { getMyCase } from "@/lib/portal"
import { getActivePackagesForBrand } from "@/lib/packages"
import { getFees } from "@/lib/fees"
import { STRIPE_ENABLED } from "@/lib/stripe"
import { EnrollButtons } from "@/components/portal/enroll-buttons"
import { PaymentReceived } from "@/components/portal/payment-received"
import { paidAtStripe } from "@/lib/portal/checkout-return"
import { AccessCodeField } from "@/components/portal/access-code-field"
import { accessCodesEnabled } from "@/lib/access-codes"
import { Card, CardContent } from "@/components/ui/card"
import type { BrandKey } from "@/config/brands"

export const metadata = { title: "Choose your package" }

/**
 * V3-P3.1 — self-serve enrollment. A stranger can land here from /pricing:
 * unauthenticated visitors are bounced through login/signup by the portal
 * gate, then complete the purchase without talking to anyone.
 */
export default async function EnrollPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const sp = await searchParams
  const myCase = await getMyCase()
  const supabase = await createClient()
  const packages = myCase
    ? await getActivePackagesForBrand(supabase, myCase.brand as BrandKey)
    : []
  const fees = await getFees(supabase)
  const codesEnabled = accessCodesEnabled()

  const { data: payments, error } = myCase
    ? await supabase
        .from("payments")
        .select("package_key, description, status, stripe_session_id, hosted_invoice_url")
        .eq("case_id", myCase.id)
        .in("status", ["paid", "pending"])
        .order("created_at", { ascending: false })
    : { data: [], error: null }
  if (error) throw new Error(`Could not load payments: ${error.message}`)
  // Already paid for a package? Show that instead of selling again.
  const paid = (payments ?? []).filter((p) => p.status === "paid")
  const purchased = paid.find((p) => p.package_key)
  const pending = (payments ?? []).filter((p) => p.status === "pending")
  const invoice = pending.some((p) => p.hosted_invoice_url)

  // Back from Stripe, or returning before its webhook has reached us.
  if (myCase && (sp.session_id || !paid.length)) {
    const received = await paidAtStripe(myCase.id, [sp.session_id, ...pending.slice(0, 3).map((p) => p.stripe_session_id)])
    if (received) return <PaymentReceived recorded={paid.length > 0} />
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Choose your package</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Service fees only — the NYPD&apos;s {fees.applicationFee} application fee and the {fees.fingerprintFee} DCJS
          fingerprint fee are paid separately at filing and are never collected by us.
        </p>
      </div>

      {sp.canceled === "1" && (
        <p className="rounded-md border border-warn/30 bg-warn/10 p-3 text-sm text-warn">
          Checkout was canceled — no charge was made. Pick up where you left off whenever you&apos;re ready.
        </p>
      )}

      {invoice && !purchased && (
        <p className="rounded-md border border-hairline bg-card p-3 text-sm">
          Our team has sent you an invoice.{" "}
          <Link href="/portal/payments" className="font-semibold underline">
            Pay your invoice
          </Link>
        </p>
      )}

      {purchased && (
        <div className="rounded-lg border border-ok/30 bg-ok/8 p-4 text-sm">
          <CheckCircle2 className="mr-1 inline size-4 text-ok" /> You&apos;re enrolled:{" "}
          <b>{purchased.description}</b>. Anything else here would be an add-on — message us with questions.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {packages.map((p) => (
          <Card key={p.key} className={p.featured ? "brass-edge" : ""}>
            <CardContent className="flex h-full flex-col p-5">
              {p.featured && <div className="engraved mb-1 text-brass">Most chosen</div>}
              <h3 className="font-display text-lg font-semibold">{p.name}</h3>
              <div className="mt-1 font-display text-2xl font-bold tabular-nums">{p.priceLabel}</div>
              <p className="mt-2 flex-1 text-sm text-text-mid">{p.blurb}</p>
              <EnrollButtons
                packageKey={p.key}
                priceCents={p.priceCents}
                stripeOn={STRIPE_ENABLED}
                featured={p.featured}
              />
              {codesEnabled && (p.key === "self_guided" || p.key === "full_concierge") && (
                <AccessCodeField packageKey={p.key} />
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {!STRIPE_ENABLED && (
        <p className="text-xs text-text-low">
          Card checkout is being finalized — requesting a package records it instantly and we send
          your invoice within one business day.
        </p>
      )}
    </div>
  )
}
