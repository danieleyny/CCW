import { redirect } from "next/navigation"
import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { YAD_LOCATION, YAD_LOCATIONS, YAD_NAME } from "@/content/training/yad"
import { brand } from "@/config/brand"
import {
  partnerConsultationPath,
  partnerFullName,
  partnerPath,
  partnershipStatement,
  previewablePartners,
  publishedPartners,
  type Partner,
} from "@/config/partners"
import {
  publishedTrainingPartners,
  previewableTrainingPartners,
  type TrainingPartner,
} from "@/config/training-partners"
import { buildMetadata } from "@/lib/seo"
import { hasPreviewAccess } from "@/lib/partners/preview"
import { Breadcrumbs } from "@/components/marketing/breadcrumbs"
import { JsonLd, attorneyDirectorySchema } from "@/components/marketing/json-ld"
import { RelatedLinks } from "@/components/marketing/page-blocks"
import { INDEPENDENCE_DISCLAIMER } from "@/components/marketing/partner-card"
import { Switchboard, type BoardLine, type BoardPartner } from "@/components/marketing/partners-page/Switchboard"
import { Lit } from "@/components/marketing/partners-page/Lit"
import styles from "@/components/marketing/partners-page/partners.module.css"
import { PartnerAdvertisingFooter } from "@/components/marketing/partner-advertising-footer"
import { TrainingPartnerCard } from "@/components/marketing/training-partner-card"
import { PartnerComingSoon } from "@/components/marketing/partner-coming-soon"
import { PartnerPreviewChip } from "@/components/marketing/partner-preview-chip"

export function generateMetadata(): Metadata {
  // Indexed only once a partner is public; a coming-soon directory is noindex.
  return buildMetadata({
    title: "Independent Professionals — legal & training",
    description: "Independent legal and training professionals we make available to NYC gun-license applicants.",
    path: "/partners",
    noIndex: publishedPartners().length === 0 && publishedTrainingPartners().length === 0,
  })
}

/**
 * The attorney-referral directory. Live (indexed, static) once a partner is public;
 * a coming-soon screen behind the preview cookie until then; the honest empty state if
 * no partner exists at all (kept for the case a partner is ever unpublished).
 */
export default async function PartnersPage({ searchParams }: { searchParams: Promise<{ preview?: string }> }) {
  const publicAttorneys = publishedPartners()
  const publicTrainers = publishedTrainingPartners()

  // Public directory: static, indexed, never reads cookies/searchParams.
  if (publicAttorneys.length > 0 || publicTrainers.length > 0) {
    return <Directory attorneys={publicAttorneys} trainers={publicTrainers} indexed />
  }

  // Coming-soon / empty mode (dynamic is fine — not indexed).
  const previewableAttorneys = previewablePartners()
  const previewableTrainers = previewableTrainingPartners()
  if (previewableAttorneys.length === 0 && previewableTrainers.length === 0) {
    return <Directory attorneys={[]} trainers={[]} indexed={false} />
  }

  const { preview } = await searchParams
  if (preview) {
    redirect(
      preview === "off"
        ? `/partner-preview?to=%2Fpartners&off=1`
        : `/partner-preview?to=%2Fpartners&code=${encodeURIComponent(preview)}`,
    )
  }

  if (await hasPreviewAccess()) {
    return (
      <>
        <Directory attorneys={previewableAttorneys} trainers={previewableTrainers} indexed={false} />
        <PartnerPreviewChip path="/partners" />
      </>
    )
  }
  return <PartnerComingSoon path="/partners" />
}

const CLASS: BoardPartner = {
  plate: ["YAD Tactical", "Academy"],
  kind: "Carry classes",
  name: YAD_NAME,
  facts: ["Manhattan", "Brooklyn", "New Jersey", "Your place"],
  cta: "Find my class",
  href: "/yad",
  small: "Independent training academy. It sets its own prices and you pay it directly.",
}

const lawyer = (partner: Partner): BoardPartner => {
  const words = partner.name.split(" ")
  const last = words.pop()
  return {
    plate: [words.join(" "), `${last}, ${partner.credentialsSuffix}`],
    kind: "Attorney",
    name: partnerFullName(partner),
    facts: [
      `${partner.yearsInPractice} years in practice`,
      `$${partner.rate.amount} an ${partner.rate.unit}, billed by his office`,
    ],
    cta: "Request a consultation",
    href: partnerConsultationPath(partner),
    photo: { src: partner.photo.src, alt: partner.photo.alt },
    more: { label: "His background", href: partnerPath(partner) },
    small: `Independent attorney. We receive no share of his fees. ${partner.advertisingDisclaimer}`,
  }
}

/** Used only while no attorney is listed. */
const FIND_A_LAWYER: BoardPartner = {
  plate: ["A New York", "attorney"],
  kind: "Legal help",
  name: "A New York-licensed attorney",
  facts: ["Independent of us"],
  cta: "Contact our team",
  href: "/contact",
  small: "Tell us you need a lawyer and we’ll point you to a New York-licensed attorney.",
}

const LINES: BoardLine[] = [
  {
    side: -1,
    row: 0,
    need: "I need my carry class",
    answer:
      "The full 18-hour New York course: 16 hours in the classroom and 2 at the range. Tell us where you want to train and we’ll introduce you.",
  },
  {
    side: -1,
    row: 1,
    need: "I want it taught at my place",
    answer: "An instructor can teach you at your home or office. Bring friends or family and learn together.",
    href: "/yad?train=yours",
  },
  {
    side: -1,
    row: 2,
    need: "I want to carry in New Jersey",
    answer: "Train for New Jersey, or for New York and New Jersey together in one combined class.",
  },
  {
    side: 1,
    row: 0,
    need: "I was denied",
    answer:
      "He challenges denials through the License Division’s internal appeal, and in court where that is available. Don’t wait: appeals have a deadline.",
  },
  {
    side: 1,
    row: 1,
    need: "My application is stuck",
    answer: "He can write to the License Division and ask it to move a stalled application forward.",
  },
  {
    side: 1,
    row: 2,
    need: "I have an old arrest",
    answer: "Ask him what an arrest in your past means for your application, even one that was sealed or dismissed.",
  },
]

function Directory({
  attorneys,
  trainers,
  indexed,
}: {
  attorneys: Partner[]
  trainers: TrainingPartner[]
  indexed: boolean
}) {
  const [attorney] = attorneys
  return (
    <div className={styles.page}>
      {indexed && attorneys.length > 0 && <JsonLd data={attorneyDirectorySchema(attorneys)} />}
      <div className={styles.top} data-quiet-nudge="">
        <Breadcrumbs
          items={[
            { name: "Home", path: "/" },
            { name: "Independent Professionals", path: "/partners" },
          ]}
        />
        <div className={styles.wrap}>
          <Switchboard
            left={CLASS}
            right={attorney ? lawyer(attorney) : FIND_A_LAWYER}
            lines={LINES}
            heading={
              <>
                <p className={styles.tag}>Independent Professionals</p>
                <h1>Tell us what you need. We’ll connect you.</h1>
                <p className={styles.lede}>Tap a line and we’ll plug you in to the right person.</p>
              </>
            }
          />
        </div>
      </div>

      <section className={styles.below}>
        <div className={styles.wrap}>
          <h2>Independent, both of them.</h2>
          <p className={styles.plain}>
            We prepare application materials. We are <strong>not a law firm</strong> and do not represent anyone before
            the NYPD License Division. Attorneys and training academies set their own fees, and you pay them directly.
          </p>

          <Lit className={styles.panel}>
            <ul className={styles.places}>
              {YAD_LOCATIONS.filter((key) => YAD_LOCATION[key].enabled).map((key) => (
                <li key={key}>
                  <Link href={`/yad?train=${key}`}>
                    <span>
                      {YAD_LOCATION[key].name}
                      <small>{YAD_LOCATION[key].detail}</small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <div>
              <h3>{YAD_NAME}</h3>
              <p className={styles.role}>Carry classes</p>
              <p className={styles.body}>
                The 18-hour concealed carry course in Manhattan, Brooklyn, New Jersey, or at your place. Pick where
                you’d like to train, tell us what you need, and we’ll introduce you.
              </p>
              <div className={styles.actions}>
                <Link className={styles.btn} href="/yad">
                  Find my class
                </Link>
              </div>
            </div>
          </Lit>

          {attorneys.map((partner) => (
            <div key={partner.slug}>
              <Lit className={styles.panel}>
                <Image
                  className={styles.portrait}
                  src={partner.photo.src}
                  alt={partner.photo.alt}
                  width={720}
                  height={900}
                  sizes="(min-width: 900px) 320px, 100vw"
                />
                <div>
                  <h3>{partnerFullName(partner)}</h3>
                  <p className={styles.role}>
                    {partner.firm}, {partner.role}
                  </p>
                  <p className={styles.body}>{partnershipStatement(partner)}</p>
                  <p className={styles.body}>{partner.bio[0]}</p>
                  <ul className={styles.badges}>
                    {partner.honors
                      .filter((honor) => honor.showInSummary !== false)
                      .map((honor) => (
                        <li key={honor.label}>
                          {honor.href ? (
                            <a href={honor.href} target="_blank" rel="noopener">
                              {honor.label}
                            </a>
                          ) : (
                            honor.label
                          )}
                        </li>
                      ))}
                  </ul>
                  <details className={styles.fold}>
                    <summary>What he handles</summary>
                    <dl>
                      {partner.services.map((service) => (
                        <div key={service.title}>
                          <dt>{service.title}</dt>
                          <dd>{service.detail}</dd>
                        </div>
                      ))}
                    </dl>
                  </details>
                  <details className={styles.fold}>
                    <summary>Education and admissions</summary>
                    <dl>
                      {partner.education.map((item) => (
                        <div key={item.term}>
                          <dt>{item.term}</dt>
                          <dd>{[item.value, item.detail].filter(Boolean).join(", ")}</dd>
                        </div>
                      ))}
                      <div>
                        <dt>Admitted</dt>
                        <dd>{partner.admissions.join(", ")}</dd>
                      </div>
                      <div>
                        <dt>Serves</dt>
                        <dd>{partner.serves.join(", ")}</dd>
                      </div>
                    </dl>
                  </details>
                  <div className={styles.actions}>
                    <Link className={styles.btn} href={partnerConsultationPath(partner)}>
                      Request a consultation
                    </Link>
                    <Link className={styles.quiet} href={partnerPath(partner)}>
                      Read his background
                    </Link>
                  </div>
                </div>
              </Lit>
              <div className={styles.notes}>
                <p className={styles.fine}>{INDEPENDENCE_DISCLAIMER}</p>
                <PartnerAdvertisingFooter partner={partner} />
              </div>
            </div>
          ))}

          {trainers.length > 0 && (
            <div className="mt-12 space-y-8">
              <h2>Independent training providers</h2>
              {trainers.map((partner) => (
                <TrainingPartnerCard key={partner.slug} partner={partner} />
              ))}
            </div>
          )}

          <p className={styles.fine} style={{ marginTop: 40 }}>
            {brand.disclaimer}
          </p>
        </div>

        <RelatedLinks
          links={[
            { label: "Do I need a lawyer?", href: "/do-i-need-a-lawyer" },
            { label: "If your NYC gun license is denied", href: "/denied-appeal" },
            { label: "What disqualifies you", href: "/disqualifiers" },
            { label: "Contact our team", href: "/contact" },
          ]}
        />
      </section>
    </div>
  )
}
