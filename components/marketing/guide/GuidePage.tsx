import Link from "next/link"
import { Fragment, type ReactNode } from "react"
import { breadcrumbSchema, faqSchema, JsonLd } from "@/components/marketing/json-ld"
import { NextQuestions } from "@/components/marketing/next-questions/NextQuestions"
import { GuideHero, type Answer } from "./GuideHero"
import type { GuideKey } from "./objects"
import styles from "./guide.module.css"

export type GuideSection = {
  /** In-page anchor. */
  id: string
  heading: string
  /** A shorter name for the links at the top. */
  label?: string
  body: ReactNode
}

/**
 * A guide: its own object and the short answer first, then the full story. The
 * breadcrumb and FAQ schema come from the same arrays as the words on the page,
 * so the two can't disagree. Everything reads without JavaScript.
 */
export function GuidePage({
  name,
  title,
  crumb,
  under,
  answer,
  notes,
  intro,
  sections,
  faqs,
  cta,
  related,
}: {
  name: GuideKey
  title: string
  crumb: { name: string; path: string }
  /** The guide this one sits under, if any. */
  under?: { name: string; path: string }
  answer: Answer
  /** When it was reviewed, and what it is. */
  notes: string[]
  intro?: ReactNode
  sections: GuideSection[]
  faqs: { q: string; a: string }[]
  cta: { note: string; label: string; href: string }
  related: { label: string; href: string }[]
}) {
  const trail = [{ name: "Home", path: "/" }, ...(under ? [under] : []), crumb]
  const links = [...sections.map(({ id, heading, label }) => ({ id, label: label ?? heading })), { id: "questions", label: "Common questions" }]
  return (
    <article className={styles.page} data-guide={name}>
      <JsonLd data={breadcrumbSchema(trail)} />
      <JsonLd data={faqSchema(faqs)} />
      <GuideHero name={name} title={title} answer={answer} links={links} />

      <div className={styles.sheet}>
        <div className={styles.about}>
          <nav aria-label="Breadcrumb">
            {trail.map((item, i) => (
              <Fragment key={item.path}>
                {i > 0 && <span aria-hidden="true"> / </span>}
                {i === trail.length - 1 ? <span aria-current="page">{item.name}</span> : <Link href={item.path}>{item.name}</Link>}
              </Fragment>
            ))}
          </nav>
          {notes.map((note) => (
            <span key={note}>{note}</span>
          ))}
        </div>
        {intro && <p className={styles.intro}>{intro}</p>}
        {sections.map(({ id, heading, body }) => (
          <section key={id} id={id} className={styles.section}>
            <h2>{heading}</h2>
            {body}
          </section>
        ))}
        <section id="questions" className={styles.section}>
          <h2>Common questions</h2>
          <div className={styles.questions}>
            {faqs.map(({ q, a }) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
        <aside className={styles.next}>
          <p>{cta.note}</p>
          <Link href={cta.href}>{cta.label}</Link>
        </aside>
      </div>
      <NextQuestions links={related} />
    </article>
  )
}
