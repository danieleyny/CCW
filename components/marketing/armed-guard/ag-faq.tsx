import Link from "next/link"
import { faqs, officialSources } from "@/content/armed-guard"
import styles from "./armed-guard.module.css"

export function AgFaq({ compact = false }: { compact?: boolean }) {
  return <section className={compact ? styles.compactSection : `${styles.wrap} ${styles.section} ${styles.last}`}>
    {!compact && <><p className={styles.eyebrow}>FAQ</p><h2 className={styles.sectionTitle}>Before you start.</h2></>}
    <div className={styles.faq}>{faqs.map((faq, index) => <details key={faq.question} open={!compact && index === 0 ? true : undefined}><summary>{faq.question}</summary><p>{faq.answer} {"link" in faq && <Link href={faq.link}>{faq.linkText} →</Link>}</p></details>)}</div>
    <p className={styles.sources}>Information based on {officialSources.map((source, index) => <span key={source.href}>{index > 0 && " · "}<a href={source.href} target="_blank" rel="noopener noreferrer">{source.label}</a></span>)}. Rules change; confirm current requirements with the agency.</p>
    <p className={styles.disclaimer}>Gun License NYC is a private document-preparation and case-management service, not a law firm or government agency. You control and submit your own application. The licensing authorities make all decisions.</p>
  </section>
}
