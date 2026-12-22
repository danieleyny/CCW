import Link from "next/link"
import { TrackView } from "@/components/analytics/track-view"
import { getPublicPackages, getPublicFees } from "@/lib/public-data"
import { buildMetadata } from "@/lib/seo"
import { JsonLd, serviceSchemaWithOffers } from "@/components/marketing/json-ld"
import { Invitation } from "@/components/marketing/invitation/invitation"
import { refilePromise } from "@/config/policy"
import { brand } from "@/config/brand"
import { TRAINING_PAYMENT_COPY } from "@/content/training/config"

export const metadata = buildMetadata({
  title: "NYC Gun License Service Pricing",
  description:
    "What our NYC gun license concierge service costs. Government fees are paid directly and are never marked up.",
  path: "/pricing",
})

const features = [
  "Personalized client portal and document checklist",
  "Training coordination",
  "Document prep + notarization help",
  "Application assembly + filing guidance",
  "Interview preparation",
  "Priority concierge support",
]

export default async function Pricing() {
  const [packages, fees] = await Promise.all([
    getPublicPackages(),
    getPublicFees(),
  ])
  const offer = packages.find((p) => p.key === "full_concierge")
  if (!offer)
    return (
      <p>
        Pricing is temporarily unavailable.{" "}
        <Link href="/contact">Talk to us</Link>
      </p>
    )
  return (
    <>
      <TrackView event="pricing_viewed" />
      <JsonLd data={serviceSchemaWithOffers([offer])} />
      <Invitation priceLabel={offer.priceLabel} priceCents={offer.priceCents}>
        <ul>
          {features.map((feature) => (
            <li key={feature}>{feature}</li>
          ))}
        </ul>
        <h3>{refilePromise.name}</h3>
        <p>{refilePromise.body}</p>
        <p>{brand.disclaimer}</p>
        <h3>Separate costs</h3>
        <p>
          NYPD application fee {fees.applicationFee} · Fingerprinting{" "}
          {fees.fingerprintFee}. Training and notary fees are separate.{" "}
          {TRAINING_PAYMENT_COPY}
        </p>
        <p>
          <Link href="/cost">Cost breakdown</Link> ·{" "}
          <Link href="/requirements">Requirements</Link> ·{" "}
          <Link href="/how-it-works">How it works</Link>
        </p>
      </Invitation>
    </>
  )
}
