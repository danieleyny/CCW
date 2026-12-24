import Link from "next/link";
import { TrackView } from "@/components/analytics/track-view";
import { getPublicPackages, getPublicFees } from "@/lib/public-data";
import { getTrustStats } from "@/lib/stats";
import { buildMetadata } from "@/lib/seo";
import Image from "next/image";
import { brand } from "@/config/brand";
import { refilePromise } from "@/config/policy";
import { Receipt } from "@/components/marketing/pricing-page/Receipt";
import styles from "@/components/marketing/pricing-page/pricing.module.css";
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

/** The gold seal that lands on the finished receipt. */
function Stamp() {
  return (
    <div className={styles.stamp} aria-hidden="true">
      <svg viewBox="0 0 100 100">
        <defs>
          <linearGradient id="receipt-seal" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#B97F22" />
            <stop offset=".35" stopColor="#F7DE9A" />
            <stop offset=".6" stopColor="#D49B38" />
            <stop offset="1" stopColor="#A86F1A" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r="42" fill="url(#receipt-seal)" />
        <circle cx="50" cy="50" r="41" fill="none" stroke="url(#receipt-seal)" strokeWidth="13" strokeLinecap="round" pathLength={22} strokeDasharray="0.01 0.99" />
        <circle cx="50" cy="50" r="32" fill="none" stroke="#FFF3CF" strokeWidth="2" />
        <path d="M35 51l11 11 20-25" fill="none" stroke="#FFF8E2" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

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
  // The all-in range is worked out for our standard fee only.
  const allIn = main && main.priceCents === OUR_FEE * 100 ? ALL_IN : null;
  return (
    <div className={styles.page}>
      <TrackView event="pricing_viewed" />
      {/* The Service + live Offers belong on the canonical pricing page too, not
          only the home page — every Offer's url already points here. */}
      <JsonLd data={serviceSchemaWithOffers(packages)} />
      <div className={styles.top}>
        <div className={styles.crumbs}>
          <Breadcrumbs
            items={[
              { name: "Home", path: "/" },
              { name: "Pricing", path: "/pricing" },
            ]}
          />
        </div>

        <div className={`${styles.wrap} ${styles.grid}`}>
          <header className={styles.head}>
            <p className={styles.tag}>Pricing</p>
            <h1>{only ? "One price. Every dollar on the receipt." : "Every dollar on the receipt."}</h1>
            <p className={styles.lede}>
              {main ? `${main.priceLabel} to us, once. ` : ""}Everything else is paid at cost, with no markup.
            </p>
          </header>

          <Receipt>
            <Image className={styles.printer} src="/pricing/printer.webp" alt="" width={900} height={615} sizes="(min-width: 900px) 400px, 330px" priority />
            <div className={styles.feed}>
              <div className={styles.paper} data-paper="">
                <h2>Your license, itemized</h2>
                <dl>
                  {main ? (
                    <div className={styles.line}>
                      <dt>
                        {main.name}
                        <small>Paid to us, once</small>
                      </dt>
                      <dd className={styles.ours}>{main.priceLabel}</dd>
                    </div>
                  ) : null}
                  {costs.map((cost) => (
                    <div key={cost.title} className={styles.line}>
                      <dt>
                        {cost.title}
                        <small>{cost.paidTo}</small>
                      </dt>
                      <dd>{cost.value}</dd>
                    </div>
                  ))}
                  {allIn ? (
                    <div className={styles.total}>
                      <dt>ALL IN</dt>
                      <dd data-total="">{allIn}</dd>
                    </div>
                  ) : null}
                </dl>
                <p className={styles.note}>No markup on what you pay others.</p>
              </div>
            </div>
            <Stamp />
          </Receipt>

          <div className={styles.plans}>
            {packages.map((p) => (
              <div key={p.key} data-testid="pricing-plan" className={styles.plan}>
                <h2>
                  {p.name} <span>{p.priceLabel}</span>
                </h2>
                <p className={styles.blurb}>{p.blurb}</p>
                <ul className={styles.checks}>
                  {(FEATURES[p.key] ?? []).map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
                <Link className={styles.btn} href={`/portal/enroll?package=${p.key}`}>
                  {p.priceCents > 0 ? "Get started" : "Talk to us"}
                </Link>
                {p === main ? (
                  <Link className={styles.quiet} href="/eligibility">
                    Not sure you qualify? Check in 2 minutes
                  </Link>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      </div>

      <section className={styles.below}>
        <div className={styles.narrow}>
          <div className={styles.card}>
            <h2>{refilePromise.name}</h2>
            <p>{refilePromise.body}</p>
          </div>
          <p className={styles.fine}>{brand.disclaimer}</p>
        </div>
        <TrustStats stats={stats} />
        <RelatedLinks
          links={[
            { label: "What the whole thing costs, all-in", href: "/cost" },
            { label: "Do I even need to pay for help?", href: "/do-i-need-a-lawyer" },
            { label: "Everything a NYC gun license requires", href: "/requirements" },
            { label: "How the process works, step by step", href: "/how-it-works" },
          ]}
        />
      </section>
    </div>
  );
}
