import Link from "next/link";
import { TrackView } from "@/components/analytics/track-view";
import { getPublicPackages, getPublicFees } from "@/lib/public-data";
import { getTrustStats } from "@/lib/stats";
import { buildMetadata } from "@/lib/seo";
import { brand } from "@/config/brand";
import { refilePromise } from "@/config/policy";
import { MainHero } from "@/components/marketing/main-page/MainHero";
import styles from "@/components/marketing/main-page/main.module.css";
import { ALL_IN, AT_COST_FEES, OUR_FEE } from "@/components/marketing/pricing/pricingData";
import { TrustStats } from "@/components/marketing/trust-stats";
import { Breadcrumbs } from "@/components/marketing/breadcrumbs";
import { RelatedLinks } from "@/components/marketing/page-blocks";
import { JsonLd, serviceSchemaWithOffers } from "@/components/marketing/json-ld";

export const metadata = buildMetadata({
  title: "NYC Gun License Service Pricing",
  description:
    "What our NYC gun license concierge service costs. Government fees are paid directly and are never marked up.",
  path: "/pricing",
});

const FEATURES: Record<string, string[]> = {
  full_concierge: [
    "Personalized client portal and document checklist",
    "Training coordination",
    "Document prep + notarization help",
    "Application assembly + filing guidance",
    "Interview preparation",
    "Priority concierge support",
  ],
  non_resident: [
    "Dedicated Special Carry track",
    "Out-of-area logistics",
    "Document preparation + filing guide",
  ],
  renewal: ["Discounted 3-year renewal", "Document refresh", "Re-filing support"],
};

/** Who each outside cost is paid to, in the order of AT_COST_FEES. */
const PAID_TO = ["Paid to the City", "Paid to the State", "Paid to your instructor", "Paid to the notary"];

export default async function Pricing() {
  // V3-P3.1 — pricing comes from the DB; a price change is a data edit.
  // Cookieless + cached → static render (see lib/public-data).
  const [packages, fees, stats] = await Promise.all([
    getPublicPackages(),
    getPublicFees(),
    getTrustStats(),
  ]);
  const main = packages.find((p) => p.featured) ?? packages[0];
  const only = packages.length === 1;
  // The outside costs. The two government fees come from the fees table.
  const costs = AT_COST_FEES.map((fee, i) => ({
    title: fee.mobileTitle ?? fee.title,
    value: i === 0 ? fees.applicationFee : i === 1 ? fees.fingerprintFee : fee.value,
    paidTo: PAID_TO[i],
  }));
  return (
    <div className={styles.page}>
      <TrackView event="pricing_viewed" />
      {/* The Service + live Offers belong on the canonical pricing page too, not
          only the home page — every Offer's url already points here. */}
      <JsonLd data={serviceSchemaWithOffers(packages)} />
      <Breadcrumbs
        items={[
          { name: "Home", path: "/" },
          { name: "Pricing", path: "/pricing" },
        ]}
      />
      <MainHero
        tag="Pricing"
        title={only ? "One price. We handle the paperwork." : "Simple pricing. We handle the paperwork."}
        lede={
          only && main
            ? `${main.priceLabel}, paid once. Here’s the rest of what a license costs.`
            : "Our fee is paid once. Here’s the rest of what a license costs."
        }
      />

      <section className={styles.body}>
        <div className={styles.wrap}>
          <div className={styles.two}>
            {packages.map((p) => (
              <div key={p.key} data-testid="pricing-plan" className={`${styles.card} ${styles.plan}`}>
                <h2>{p.name}</h2>
                <div className={styles.price}>{p.priceLabel}</div>
                <p className={styles.blurb}>{p.blurb}</p>
                <ul className={styles.checks}>
                  {(FEATURES[p.key] ?? []).map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
                <Link className={`${styles.btn} ${styles.wide}`} href={`/portal/enroll?package=${p.key}`}>
                  {p.priceCents > 0 ? "Get started" : "Talk to us"}
                </Link>
                {p === main ? (
                  <Link className={styles.quiet} href="/eligibility">
                    Not sure you qualify? Check in 2 minutes
                  </Link>
                ) : null}
              </div>
            ))}

            <div className={`${styles.card} ${styles.tint}`}>
              <h2>What you’ll pay others</h2>
              {costs.map((cost) => (
                <div key={cost.title} className={styles.row}>
                  <span>
                    {cost.title}
                    <small>{cost.paidTo}</small>
                  </span>
                  <b>{cost.value}</b>
                </div>
              ))}
              {main && main.priceCents === OUR_FEE * 100 ? (
                <div className={`${styles.row} ${styles.total}`}>
                  <b>All in, with us</b>
                  <span>{ALL_IN}</span>
                </div>
              ) : null}
            </div>
          </div>

          <div className={`${styles.card} ${styles.promise}`}>
            <h2>{refilePromise.name}</h2>
            <p>{refilePromise.body}</p>
          </div>
          <p className={styles.fine}>{brand.disclaimer}</p>
        </div>
      </section>

      <TrustStats stats={stats} />

      <RelatedLinks
        links={[
          { label: "What the whole thing costs, all-in", href: "/cost" },
          { label: "Do I even need to pay for help?", href: "/do-i-need-a-lawyer" },
          { label: "Everything a NYC gun license requires", href: "/requirements" },
          { label: "How the process works, step by step", href: "/how-it-works" },
        ]}
      />
    </div>
  );
}
