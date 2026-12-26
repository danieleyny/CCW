import Link from "next/link"
import type { ReactNode } from "react"
import type { Fact } from "@/content/facts"
import type { FeeTableRow } from "@/lib/fees"
import styles from "./guide.module.css"

const date = (day: string) => new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" }).format(Date.parse(`${day}T12:00Z`))

/** The full answer in a few sentences, for people and search engines to quote. */
export function FullAnswer({ children }: { children: ReactNode }) {
  return <p className={styles.full}>{children}</p>
}

/** Something people must not miss. */
export function Note({ children }: { children: ReactNode }) {
  return <div className={styles.note}>{children}</div>
}

/** Rules, each with who sets it, where to read it and when we last checked. */
export function Rules({ facts }: { facts: Fact[] }) {
  return (
    <ul className={styles.rules}>
      {facts.map((fact) => (
        <li key={fact.claim}>
          <p>{fact.claim}</p>
          <footer>
            <span>Set by {fact.authority}</span>
            <span>
              <a href={fact.href} target="_blank" rel="noopener noreferrer" aria-label={`Read the source: ${fact.authority}`}>
                Read the source
              </a>
              . Checked {date(fact.verifiedOn)}.
            </span>
          </footer>
        </li>
      ))}
    </ul>
  )
}

export function Cards({ items }: { items: { title: string; body: string; href?: string }[] }) {
  return (
    <ul className={styles.cards}>
      {items.map(({ title, body, href }) => (
        <li key={title}>
          <h3>{href ? <Link href={href}>{title}</Link> : title}</h3>
          <p>{body}</p>
        </li>
      ))}
    </ul>
  )
}

/** What each government fee is, in our words. The amount beside it comes from the database. */
const FEE_WORDS: Record<string, { name: string; pay: string; by: string; note: string }> = {
  nypd_application: {
    name: "Application fee",
    pay: "The NYPD, when you file online",
    by: "NYPD License Division",
    note: "The same for a new application and a renewal. The NYPD doesn’t take cash or personal checks.",
  },
  dcjs_fingerprint: {
    name: "Fingerprint fee",
    pay: "At your fingerprint appointment with the NYPD",
    by: "New York State",
    note: "This one has been changing. Confirm the amount when the NYPD schedules you.",
  },
}

/**
 * Government fees with today's amounts. It never prints a record's own notes,
 * payee or authority: staff write those for each other.
 */
export function FeeList({ rows }: { rows: FeeTableRow[] }) {
  return (
    <ul className={styles.fees}>
      {rows.map(({ key, label, amount }) => {
        const words = FEE_WORDS[key]
        return (
          <li key={key}>
            <p className={styles.amount}>{amount}</p>
            <h3>{words?.name ?? label}</h3>
            {words && (
              <>
                <dl>
                  <div>
                    <dt>You pay</dt>
                    <dd>{words.pay}</dd>
                  </div>
                  <div>
                    <dt>Set by</dt>
                    <dd>{words.by}</dd>
                  </div>
                </dl>
                <p>{words.note}</p>
              </>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** Stages in order. The line beside them fills as they go by. */
export function Stages({ items }: { items: { title: string; when: string; body: string }[] }) {
  return (
    <ol className={styles.stages}>
      {items.map(({ title, when, body }) => (
        <li key={title}>
          <h3>{title}</h3>
          <p className={styles.when}>{when}</p>
          <p>{body}</p>
        </li>
      ))}
    </ol>
  )
}
