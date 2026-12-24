import Link from "next/link"
import { brand } from "@/config/brand"
import { refilePromise } from "@/config/policy"
import type { CaseStageKey } from "@/config/stages"
import { JOURNEY } from "@/content/journey"
import { buildMetadata } from "@/lib/seo"
import { Breadcrumbs } from "@/components/marketing/breadcrumbs"
import { RelatedLinks } from "@/components/marketing/page-blocks"
import { MainHero } from "@/components/marketing/main-page/MainHero"
import { StepPath } from "@/components/marketing/main-page/StepPath"
import styles from "@/components/marketing/main-page/main.module.css"
import { REQUIREMENT_GROUPS } from "@/components/marketing/showcase/requirements-data"

export const metadata = buildMetadata({
  title: "How to Get a Gun License in NYC",
  description:
    "The NYC gun license process end to end — eligibility, the 18-hour course, documents, notarization, filing, the investigation, and the interview.",
  path: "/how-it-works",
  hreflang: "/how-it-works",
})

/**
 * The five phases a client sees, the same five as the homepage. Each folds open
 * to the stages inside it, told in the public words from content/journey.ts.
 */
const PHASES: { title: string; line: string; stages: CaseStageKey[]; link?: { href: string; label: string } }[] = [
  { title: "Qualify", line: "We check your age, address and history.", stages: ["lead", "eligibility_screened", "signed_up_paid"] },
  {
    title: "Train",
    line: "18 hours, booked near you.",
    stages: ["training_scheduled", "training_complete"],
    link: { href: "/instructors", label: "See carry classes" },
  },
  { title: "Assemble", line: "We gather and notarize every document.", stages: ["document_collection", "notarization"] },
  { title: "Review", line: "We check it. Then you check it.", stages: ["application_assembled"] },
  {
    title: "You submit",
    line: "You file. We guide you to the decision.",
    stages: ["filed", "fingerprinting_booked", "under_investigation", "decision", "licensed"],
  },
]
const DOCUMENTS = REQUIREMENT_GROUPS.reduce((count, group) => count + group.items.length, 0)

export default function HowItWorks() {
  return (
    <div className={styles.page}>
      <Breadcrumbs items={[{ name: "Home", path: "/" }, { name: "How it works", path: "/how-it-works" }]} />
      <MainHero
        tag="How it works"
        title="Five steps to your license."
        lede="We handle the paperwork. You always know what’s next."
        art="city"
      />

      <section className={styles.body}>
        <div className={styles.narrow}>
          <StepPath>
            {PHASES.map((phase, i) => (
              <li key={phase.title} className={styles.step}>
                <span className={styles.num}>{i + 1}</span>
                <div className={styles.card}>
                  <h2>{phase.title}</h2>
                  <p>{phase.line}</p>
                  {phase.link ? (
                    <p>
                      <Link className={styles.quiet} href={phase.link.href}>
                        {phase.link.label}
                      </Link>
                    </p>
                  ) : null}
                  <details className={styles.more} open={i === 0}>
                    <summary>What happens</summary>
                    <dl>
                      {phase.stages.map((key) => (
                        <div key={key}>
                          <dt>{JOURNEY[key].label}</dt>
                          <dd>{JOURNEY[key].description}</dd>
                        </div>
                      ))}
                    </dl>
                  </details>
                </div>
              </li>
            ))}
            <li className={`${styles.step} ${styles.last}`}>
              <span className={styles.num} aria-hidden="true">
                ✓
              </span>
              <div className={styles.cta}>
                <Link className={styles.btn} href="/eligibility">
                  Check eligibility
                </Link>
                <span>2 minutes. No card.</span>
              </div>
            </li>
          </StepPath>
        </div>
      </section>

      <section className={styles.body}>
        <div className={styles.narrow}>
          <div className={styles.card}>
            <h2>The {DOCUMENTS} documents</h2>
            <p className={styles.blurb}>Every piece the License Division asks for, with the rule behind it.</p>
            <details className={styles.more}>
              <summary>See the full list</summary>
              <div className={styles.docs}>
                {REQUIREMENT_GROUPS.map((group) => (
                  <div key={group.phase}>
                    <h4>{group.phase}</h4>
                    <ul>
                      {group.items.map((item) => (
                        <li key={item.label}>
                          {item.label}
                          <small>{item.cite}</small>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </details>
          </div>

          <div className={`${styles.card} ${styles.promise}`}>
            <h2>{refilePromise.name}</h2>
            <p>{refilePromise.body}</p>
          </div>
          <p className={styles.fine}>{brand.disclaimer}</p>
        </div>
      </section>

      <RelatedLinks
        links={[
          { label: "Everything a NYC gun license requires", href: "/requirements" },
          { label: "What it costs, all-in", href: "/cost" },
          { label: "How long it takes", href: "/timeline" },
          { label: "Your borough's page", href: "/gun-license" },
        ]}
      />
    </div>
  )
}
