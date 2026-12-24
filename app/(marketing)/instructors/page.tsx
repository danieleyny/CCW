import Link from "next/link"
import TrainingSection from "@/components/marketing/training/TrainingSection"
import { getNextTrainingClass } from "@/lib/training/server"
import { YAD_NAME, yadPriceCents, type YadGroup, type YadPlace } from "@/content/training/yad"
import { buildMetadata } from "@/lib/seo"
import { Breadcrumbs } from "@/components/marketing/breadcrumbs"
import { JsonLd, faqSchema } from "@/components/marketing/json-ld"
import { RelatedLinks } from "@/components/marketing/page-blocks"
import { Hours, type Lesson } from "@/components/marketing/range/Hours"
import { Prices, type PriceRow } from "@/components/marketing/range/Prices"
import { Range, type Place } from "@/components/marketing/range/Range"
import styles from "@/components/marketing/range/range.module.css"

export const metadata = buildMetadata({
  title: "NYC Concealed Carry Classes",
  description:
    "The 18-hour NYC concealed carry course in Manhattan, Brooklyn, New Jersey or at your home or office, with YAD Tactical Academy.",
  path: "/instructors",
})

/** Our own calendar appears only while one of our classes is open. */
export const revalidate = 60

/** The keys are YAD's own location names, so /yad?train= opens on the right one. */
const PLACES: Place[] = [
  { key: "fidi", name: "Manhattan", detail: "Financial District", title: "Train in Manhattan", line: `In the Financial District, with ${YAD_NAME}. Tell us what you need and we’ll introduce you.` },
  { key: "midwood", name: "Brooklyn", detail: "Midwood", title: "Train in Brooklyn", line: `In Midwood, with ${YAD_NAME}. Tell us what you need and we’ll introduce you.` },
  { key: "longbranch", name: "New Jersey", detail: "Long Branch", title: "Train in New Jersey", line: `In Long Branch, with ${YAD_NAME}. Tell us what you need and we’ll introduce you.` },
  { key: "yours", name: "Your place", detail: "We come to you", title: "Train at your place", line: `An instructor from ${YAD_NAME} comes to your home or office. Bring friends and learn together.` },
]

const LESSONS: Lesson[] = [
  { title: "16 hours in the classroom", line: "New York’s rules for owning and carrying, safe handling and storage, and when force is and isn’t lawful.", rings: 16 },
  { title: "A written test", line: "Pass with 80% or more. It covers what you were just taught.", rings: 16 },
  { title: "2 hours at the range", line: "Live fire, in person. You show that you can handle a handgun safely.", rings: 18 },
  { title: "Your certificate", line: "It goes in your file. The date on it has to be within 6 months of when you apply, so time your class with the rest of your paperwork.", rings: 18 },
]

const GROUPS: YadGroup[] = ["1", "2", "3-4"]
const each = (place: YadPlace) => GROUPS.map((group) => (yadPriceCents(place, "first", group) ?? 0) / 100)
const PRICES: PriceRow[] = [
  { title: "New York City", line: "The class for a NYC license.", each: each("nyc") },
  { title: "New Jersey", line: "The class for a New Jersey permit.", each: each("nj") },
  { title: "Both together", line: "One combined class for both.", each: each("both") },
]
const RENEWAL = `$${(yadPriceCents("nyc", "renew", null) ?? 0) / 100}`

const FAQS = [
  {
    q: "What is the 18-hour course NYC requires?",
    a: "New York's Concealed Carry Improvement Act requires 18 hours of firearms-safety training — 16 hours of classroom instruction plus 2 hours of live-fire — with a state-approved instructor, plus a written test passed at 80% or higher. It is taken in person.",
  },
  {
    q: "How do I pick a date?",
    a: "Tell us where you want to train and which class you need. We introduce you to YAD Tactical Academy by email, and you agree on a date together. You pay YAD directly.",
  },
  {
    q: "When should I take the class?",
    a: "Once the slower parts of your file are moving, like your references and household forms. Your certificate has to be dated within 6 months of when you file, so taking the class too early can mean taking it again.",
  },
]

export default async function InstructorsPage() {
  const course = await getNextTrainingClass()

  return (
    <div className={styles.page}>
      {/* The section that owns #training is whichever comes first. */}
      {course ? <TrainingSection /> : null}
      <section id={course ? "places" : "training"} style={{ position: "relative" }} data-quiet-nudge="">
        <div className={styles.crumbs}>
          <Breadcrumbs items={[{ name: "Home", path: "/" }, { name: "Carry classes", path: "/instructors" }]} />
        </div>
        <Range
          places={PLACES}
          heading={
            <>
              <p className={styles.tag}>NYC carry classes</p>
              <h1>Pick where you’ll train.</h1>
              <p className={styles.lede}>18 hours, close to home or at it.</p>
            </>
          }
        />
      </section>

      <section className={styles.course}>
        <div className={styles.wrap}>
          <h2 className={styles.title}>One ring for every hour.</h2>
          <p className={styles.sub}>
            The 18-hour concealed carry course includes 16 hours of classroom instruction and 2 hours of live-fire
            training in person.
          </p>
          <Hours lessons={LESSONS} />
        </div>
      </section>

      <section className={styles.cost}>
        <div className={styles.wrap}>
          <h2 className={styles.title}>Bring friends. Pay less each.</h2>
          <p className={styles.sub}>How many of you are training?</p>
          <Prices groups={["Just me", "Two of us", "Three or four"]} rows={PRICES} />
          <p className={styles.note}>
            Five or more? YAD will quote you. Renewing? That class is {RENEWAL}. YAD sets these prices and you pay
            them directly.
          </p>
          <Link className={styles.btn} href="/yad">
            Find my class
          </Link>
        </div>
      </section>

      <section className={styles.faq}>
        <div className={styles.wrap}>
          <JsonLd data={faqSchema(FAQS)} />
          <h2 className={styles.title}>Before you book.</h2>
          {FAQS.map((faq) => (
            <details key={faq.q}>
              <summary>{faq.q}</summary>
              <p>{faq.a}</p>
            </details>
          ))}
        </div>
      </section>

      <RelatedLinks
        links={[
          { label: "The 18-hour CCIA course, explained", href: "/blog/18-hour-ccia-course-nyc" },
          { label: "Everything a NYC gun license requires", href: "/requirements" },
          { label: "How the whole process works", href: "/how-it-works" },
          { label: "What it costs", href: "/cost" },
        ]}
      />
    </div>
  )
}
