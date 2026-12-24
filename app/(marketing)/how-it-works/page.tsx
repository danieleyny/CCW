import Image from "next/image"
import Link from "next/link"
import type { CSSProperties } from "react"
import { brand } from "@/config/brand"
import { refilePromise } from "@/config/policy"
import type { CaseStageKey } from "@/config/stages"
import { JOURNEY } from "@/content/journey"
import { buildMetadata } from "@/lib/seo"
import { Breadcrumbs } from "@/components/marketing/breadcrumbs"
import { RelatedLinks } from "@/components/marketing/page-blocks"
import { CaseFile } from "@/components/marketing/how/CaseFile"
import styles from "@/components/marketing/how/case-file.module.css"
import { REQUIREMENT_GROUPS } from "@/components/marketing/showcase/requirements-data"

export const metadata = buildMetadata({
  title: "How to Get a Gun License in NYC",
  description:
    "The NYC gun license process end to end — eligibility, the 18-hour course, documents, notarization, filing, the investigation, and the interview.",
  path: "/how-it-works",
  hreflang: "/how-it-works",
})

const ART = "/how-it-works"

/**
 * The five phases a client sees, the same five as the homepage. Each puts one
 * paper in the folder, and folds open to its stages in the public words from
 * content/journey.ts. A paper sits at x, y (its top left) and width w, as
 * shares of the folder picture; z stacks it and r tilts it.
 */
const PHASES: {
  title: string
  line: string
  goes: string
  stages: CaseStageKey[]
  link?: { href: string; label: string }
  doc: { file: string; width: number; height: number; x: number; y: number; w: number; z: number; r: number }
}[] = [
  {
    title: "Qualify",
    line: "We check your age, address and history.",
    goes: "Your eligibility result",
    stages: ["lead", "eligibility_screened", "signed_up_paid"],
    doc: { file: "id", width: 745, height: 900, x: 6.6, y: 47, w: 15, z: 3, r: -5 },
  },
  {
    title: "Train",
    line: "18 hours, booked near you.",
    goes: "Your training certificate",
    stages: ["training_scheduled", "training_complete"],
    link: { href: "/instructors", label: "See carry classes" },
    doc: { file: "certificate", width: 900, height: 702, x: 9.5, y: 37, w: 35.5, z: 2, r: 2 },
  },
  {
    title: "Assemble",
    line: "We gather and notarize every document.",
    goes: "Four notarized references",
    stages: ["document_collection", "notarization"],
    doc: { file: "letters", width: 860, height: 900, x: 53.5, y: 39, w: 27, z: 3, r: -3 },
  },
  {
    title: "Review",
    line: "We check it. Then you check it.",
    goes: "Your completed checklist",
    stages: ["application_assembled"],
    doc: { file: "checklist", width: 624, height: 900, x: 76.5, y: 44, w: 17.5, z: 4, r: 4 },
  },
  {
    title: "You submit",
    line: "You file. We guide you to the decision.",
    goes: "Your signed application",
    stages: ["filed", "fingerprinting_booked", "under_investigation", "decision", "licensed"],
    doc: { file: "form", width: 746, height: 900, x: 63, y: 20, w: 22, z: 2, r: 3 },
  },
]
const DOCUMENTS = REQUIREMENT_GROUPS.reduce((count, group) => count + group.items.length, 0)

export default function HowItWorks() {
  return (
    <div className={styles.page}>
      <div className={styles.crumbs}>
        <Breadcrumbs items={[{ name: "Home", path: "/" }, { name: "How it works", path: "/how-it-works" }]} />
      </div>

      <CaseFile>
        <div className={`${styles.wrap} ${styles.grid}`}>
          <div className={styles.left}>
            <header className={styles.head} data-head="">
              <p className={styles.tag}>How it works</p>
              <h1>We build your file. You sign and send.</h1>
              <p className={styles.lede}>Five steps. Watch your case file fill up as we go.</p>
            </header>

            <div className={styles.sticky}>
              {/* Beside the folder once it has folded down on a phone. */}
              <div className={styles.beside} aria-hidden="true">
                <b data-now="">{PHASES[0].title}</b>
                <span data-count="">
                  {PHASES.length} of {PHASES.length} in your file
                </span>
                <span className={styles.bar}>
                  <i />
                </span>
              </div>
              <div className={styles.stage} aria-hidden="true">
                <Image className={styles.folder} src={`${ART}/folder-open.webp`} alt="" width={1500} height={1000} sizes="(min-width: 900px) 600px, 100vw" priority />
                {PHASES.map(({ doc }) => (
                  <Image
                    key={doc.file}
                    data-doc=""
                    className={styles.doc}
                    style={{ "--x": `${doc.x}%`, "--y": `${doc.y}%`, "--w": `${doc.w}%`, "--z": doc.z, "--r": `${doc.r}deg` } as CSSProperties}
                    src={`${ART}/${doc.file}.webp`}
                    alt=""
                    width={doc.width}
                    height={doc.height}
                    sizes="(min-width: 900px) 220px, 36vw"
                  />
                ))}
                <Image className={styles.front} src={`${ART}/folder-open.webp`} alt="" width={1500} height={1000} sizes="(min-width: 900px) 600px, 100vw" />
                <Image className={styles.sealed} src={`${ART}/folder-sealed.webp`} alt="" width={1500} height={1000} sizes="(min-width: 900px) 600px, 100vw" loading="lazy" />
                <i className={styles.ring} />
                <i className={styles.ring} />
              </div>
              <div className={styles.count}>
                <span data-count="">
                  {PHASES.length} of {PHASES.length} in your file
                </span>
                <span className={styles.bar} aria-hidden="true">
                  <i />
                </span>
              </div>
            </div>
          </div>

          <div>
            <ol className={styles.steps}>
              {PHASES.map((phase, i) => (
                <li key={phase.title} className={styles.step} data-step="">
                  <span className={styles.num}>{i + 1}</span>
                  <div>
                    <h2>{phase.title}</h2>
                    <p>{phase.line}</p>
                    <span className={styles.goes}>{phase.goes}</span>
                    {phase.link ? (
                      <p>
                        <Link href={phase.link.href}>{phase.link.label}</Link>
                      </p>
                    ) : null}
                    <details className={styles.more}>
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
            </ol>
            <div className={styles.end} data-end="">
              <h2>Your file is ready.</h2>
              <p>Start with a two-minute check. No card.</p>
              <Link className={styles.btn} href="/eligibility">
                Check eligibility
              </Link>
            </div>
          </div>
        </div>
      </CaseFile>

      <section className={styles.paper}>
        <div className={styles.narrow}>
          <div className={styles.card}>
            <h2>The {DOCUMENTS} documents</h2>
            <p>Every piece the License Division asks for, with the rule behind it.</p>
            <details className={styles.more}>
              <summary>See the full list</summary>
              <div className={styles.docs}>
                {REQUIREMENT_GROUPS.map((group) => (
                  <div key={group.phase}>
                    <h3>{group.phase}</h3>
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
          <div className={styles.card}>
            <h2>{refilePromise.name}</h2>
            <p>{refilePromise.body}</p>
          </div>
          <p className={styles.fine}>{brand.disclaimer}</p>
        </div>
        <RelatedLinks
          links={[
            { label: "Everything a NYC gun license requires", href: "/requirements" },
            { label: "What it costs, all-in", href: "/cost" },
            { label: "How long it takes", href: "/timeline" },
            { label: "Your borough's page", href: "/gun-license" },
          ]}
        />
      </section>
    </div>
  )
}
