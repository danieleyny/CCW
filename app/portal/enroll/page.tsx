import Link from "next/link"
import { createClient } from "@/lib/supabase/server"
import { getMyCase } from "@/lib/portal"
import { getActivePackagesForBrand } from "@/lib/packages"
import { getFees } from "@/lib/fees"
import { STRIPE_ENABLED } from "@/lib/stripe"
import { paidAtStripe } from "@/lib/portal/checkout-return"
import { accessCodesEnabled } from "@/lib/access-codes"
import { APPLICATION_TYPE_LABELS, applicationTypeNeedsCarryTraining, type ApplicationType } from "@/lib/application-types"
import { TRAINING_PRICE_RANGE } from "@/content/training/config"
import { AccessCodeField } from "@/components/portal/access-code-field"
import { Checkout } from "@/components/portal/vault/Checkout"
import { Opened } from "@/components/portal/vault/Opened"
import styles from "@/components/portal/vault/vault.module.css"
import type { BrandKey } from "@/config/brands"

export const metadata = { title: "Open your file" }

/** What the fee covers. The applicant always submits their own application. */
const INSIDE: Record<string, string[]> = {
  full_concierge: [
    "Your forms and papers, prepared and organized",
    "Help with your references and affidavits",
    "A full check of your packet before you submit it",
    "Unlimited support from our team",
  ],
  self_guided: [
    "Your own checklist, built for your license",
    "Your forms prepared, and your process questions answered",
    "Missing items flagged before you submit",
  ],
}

/**
 * The payment page, and the only page an unpaid applicant can use (see
 * lib/portal/payment-lock). People also land here from /pricing after signing up,
 * and come back here from Stripe once they have paid.
 */
export default async function EnrollPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [sp, myCase, supabase] = await Promise.all([searchParams, getMyCase(), createClient()])
  if (!myCase) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <h1 className="font-display text-3xl font-semibold">We’re still setting up your file.</h1>
        <p className="mt-3 text-text-mid">Refresh in a minute. If this doesn’t change, contact us and we’ll sort it out.</p>
      </div>
    )
  }

  const [packages, fees, payments] = await Promise.all([
    getActivePackagesForBrand(supabase, myCase.brand as BrandKey),
    getFees(supabase),
    supabase
      .from("payments")
      .select("package_key, status, stripe_session_id, hosted_invoice_url")
      .eq("case_id", myCase.id)
      .in("status", ["paid", "pending"])
      .order("created_at", { ascending: false }),
  ])
  if (payments.error) throw new Error(`Could not load payments: ${payments.error.message}`)
  const paid = payments.data.filter((p) => p.status === "paid")
  const pending = payments.data.filter((p) => p.status === "pending")

  const type = myCase.application_type as ApplicationType | null
  const offer = packages.find((p) => p.key === sp.package) ?? packages.find((p) => p.featured) ?? packages[0]
  const inside = offer ? INSIDE[offer.key] ?? [offer.blurb] : []
  const details = (
    <div className={styles.details}>
      <section>
        <h2>What’s inside</h2>
        <ul>
          {inside.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>
      <section>
        <h2>Paid later, and not to us</h2>
        <dl>
          {applicationTypeNeedsCarryTraining(type) ? (
            <div>
              <dt>Your class, paid to the school</dt>
              <dd>{TRAINING_PRICE_RANGE}</dd>
            </div>
          ) : null}
          <div>
            <dt>NYPD application</dt>
            <dd>{fees.applicationFee}</dd>
          </div>
          <div>
            <dt>Fingerprints</dt>
            <dd>{fees.fingerprintFee}</dd>
          </div>
        </dl>
      </section>
    </div>
  )

  // Paid already, or back from Stripe before its webhook has reached us.
  const landed = paid.some((p) => p.package_key) || (paid.length > 0 && !!sp.session_id)
  const name = myCase.client.full_name.trim() || "Your file"
  if (landed || (await paidAtStripe(myCase.id, [sp.session_id, ...pending.slice(0, 3).map((p) => p.stripe_session_id)]))) {
    return (
      <Opened name={name} recorded={paid.length > 0}>
        {offer?.key === "full_concierge" ? (
          <div className={styles.details}>
            <section>
              <h2>What happens next</h2>
              <ul>
                <li>Read and sign your service agreement</li>
                <li>Book your intro call with our team</li>
                <li>Send us your documents, one at a time</li>
              </ul>
            </section>
          </div>
        ) : null}
      </Opened>
    )
  }

  if (!offer) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <h1 className="font-display text-3xl font-semibold">We can’t take payment right now.</h1>
        <p className="mt-3 text-text-mid">
          <Link href="/contact" className="font-semibold underline">
            Contact us
          </Link>{" "}
          and we’ll get you started.
        </p>
      </div>
    )
  }

  const canceled = sp.canceled === "1"
  const invoiced = pending.some((p) => p.hosted_invoice_url)
  return (
    <Checkout
      name={name}
      license={type ? APPLICATION_TYPE_LABELS[type] : null}
      offer={{ key: offer.key, name: offer.name, priceLabel: offer.priceLabel, priceCents: offer.priceCents }}
      stripeOn={STRIPE_ENABLED}
      notice={
        canceled || invoiced ? (
          <p className={styles.notice}>
            {canceled ? "You left checkout, and you weren’t charged. " : null}
            {invoiced ? (
              <>
                We’ve sent you an invoice. <Link href="/portal/payments">Pay your invoice</Link>
              </>
            ) : null}
          </p>
        ) : null
      }
      code={accessCodesEnabled(myCase.brand) ? <AccessCodeField packageKey={offer.key} planName={offer.name} /> : null}
    >
      {details}
    </Checkout>
  )
}
