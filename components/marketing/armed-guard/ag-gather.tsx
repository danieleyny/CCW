import { gatherGroups } from "@/content/armed-guard"
import styles from "./armed-guard.module.css"

export function AgGather({ compact = false }: { compact?: boolean }) {
  return <section className={compact ? styles.compactSection : `${styles.wrap} ${styles.section}`}>
    {!compact && <><p className={styles.eyebrow}>What you&apos;ll gather</p><h2 className={styles.sectionTitle}>Mostly what you&apos;d expect, plus your employer&apos;s packet.</h2></>}
    <p className={styles.sectionLead}>Your checklist depends on your situation and the current agency requirements. Here&apos;s the shape of it.</p>
    <div className={styles.gatherGrid}>{gatherGroups.map((group) => <article key={group.heading} className={styles.gatherCard}><h3>{group.heading}</h3><ul>{group.items.map((item) => <li key={item}>{item}</li>)}</ul></article>)}</div>
  </section>
}
