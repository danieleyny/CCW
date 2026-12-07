import { included, onlyYou } from "@/content/armed-guard"
import styles from "./armed-guard.module.css"

export function AgIncluded({ compact = false }: { compact?: boolean }) {
  return <section className={compact ? styles.compactSection : `${styles.wrap} ${styles.section}`}>{!compact && <><p className={styles.eyebrow}>What you get</p><h2 className={styles.sectionTitle}>What&apos;s included, and what isn&apos;t.</h2></>}<p className={styles.sectionLead}>One service fee, paid upfront. Agency and training fees are separate.</p>
    <div className={styles.includedGrid}>{[{ label: "What we do · Included in the $1,000", items: included }, { label: "Only you can do", items: onlyYou }].map((group, index) => <article key={group.label} className={styles.includedCard} data-alt={index === 1}>
      <h3>{group.label}</h3><ul>{group.items.map((item) => <li key={item.title}><strong>{item.title}</strong><span>{item.body}</span></li>)}</ul>
      {index === 1 && <p className={styles.note}>Your employer signs its own company forms. We help coordinate them; we do not sign for anyone.</p>}
    </article>)}</div>
  </section>
}
